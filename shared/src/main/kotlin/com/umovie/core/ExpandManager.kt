package com.umovie.core

import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.URLDecoder
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

/**
 * Expand center backend. Reads the "expand" array of the same remote JSON used by PluginCenter.
 * Provides size detection, HTTP Range resumable downloads with live speed/progress, pause/resume/cancel,
 * strict version-gated updates (red dot), inline HTML+CSS+JS packaging for the sandboxed expand iframe,
 * local ZIP import and ZIP export. Shared by Android and Windows.
 */
class ExpandManager(
    private val store: Store,
    private val onEvent: (String, JSONObject) -> Unit
) {
    companion object {
        private val MIME_MAP = mapOf(
            "html" to "text/html; charset=utf-8", "htm" to "text/html; charset=utf-8",
            "css" to "text/css; charset=utf-8", "js" to "application/javascript; charset=utf-8",
            "mjs" to "application/javascript; charset=utf-8", "json" to "application/json; charset=utf-8",
            "svg" to "image/svg+xml", "png" to "image/png", "jpg" to "image/jpeg", "jpeg" to "image/jpeg",
            "webp" to "image/webp", "gif" to "image/gif", "ico" to "image/x-icon",
            "woff" to "font/woff", "woff2" to "font/woff2", "ttf" to "font/ttf", "otf" to "font/otf",
            "mp3" to "audio/mpeg", "wav" to "audio/wav", "ogg" to "audio/ogg",
            "mp4" to "video/mp4", "webm" to "video/webm", "txt" to "text/plain; charset=utf-8",
            "wasm" to "application/wasm"
        )
        private val TEXT_EXTS = setOf("html", "htm", "css", "js", "mjs", "json", "svg", "txt", "xml", "map")
    }

    private data class DlTask(
        val key: String,
        val title: String,
        val url: String,
        val remoteVersion: String,
        @Volatile var status: String = "downloading", // queued/downloading/paused/cancelled/installing/done/error
        @Volatile var downloaded: Long = 0L,
        @Volatile var total: Long = -1L,
        @Volatile var speedBps: Double = 0.0,
        @Volatile var error: String = "",
        @Volatile var pauseRequested: Boolean = false,
        @Volatile var cancelRequested: Boolean = false,
        @Volatile var activeStream: java.io.InputStream? = null
    ) {
        fun toJson(): JSONObject {
            val progress = if (total > 0) (downloaded * 100.0 / total).coerceIn(0.0, 100.0) else 0.0
            return JSONObject()
                .put("key", key).put("title", title).put("status", status)
                .put("downloaded", downloaded).put("total", if (total > 0) total else 0L)
                .put("progress", progress).put("speedBps", speedBps).put("error", error)
        }
    }

    private class PausedSignal : Exception()
    private class CancelledSignal : Exception()

    private val lock = Any()
    private val pool = Executors.newCachedThreadPool { r -> Thread(r, "ym-expand-worker").apply { isDaemon = true } }
    private val tasks = LinkedHashMap<String, DlTask>()
    @Volatile private var lastRemote: Map<String, JSONObject> = emptyMap()
    @Volatile private var lastRemoteUrl: String = PluginCenterManager.CATALOG_URL
    private val dlDir = File(store.dir, "expand-downloads").apply { mkdirs() }
    private val pkgRoot = File(store.dir, "expand-packages").apply { mkdirs() }
    private val serviceRunner = ExpandServiceRunner({ k -> safeDirForKey(k) }) { msg -> runCatching { println(msg) } }

    init {
        pool.execute {
            try { Thread.sleep(1200) } catch (_: InterruptedException) { return@execute }
            runCatching {
                val inst = stateObj().optJSONObject("installed") ?: JSONObject()
                for (k in inst.keys()) {
                    val key = k as? String ?: continue
                    if (runCatching { File(safeDirForKey(key), "server.js").isFile }.getOrDefault(false)) {
                        runCatching { serviceRunner.ensureStarted(key) }
                    }
                }
            }
        }
    }

    fun serviceHttp(p: JSONObject): JSONObject = serviceRunner.handleHttp(p.optString("key"), p)
    fun serviceStart(key: String): JSONObject = serviceRunner.ensureStarted(key)
    fun serviceStop(key: String) = serviceRunner.stop(key)

    private fun stateObj(): JSONObject = store.obj("expand_state.json")
    private fun saveState(s: JSONObject) = store.saveObj("expand_state.json", s)
    private fun cacheRaw(): JSONArray = store.arr("expand_cache.json")
    private fun saveRawCache(arr: JSONArray) = store.saveArr("expand_cache.json", arr)

    private fun shaKey(text: String): String {
        val bytes = MessageDigest.getInstance("SHA-256").digest(text.toByteArray(StandardCharsets.UTF_8))
        return bytes.joinToString("") { "%02x".format(it) }.take(16)
    }

    private fun compareVer(a: String, b: String): Int = runCatching { ModuleStore.compareVersions(a, b) }.getOrElse {
        val pa = a.filter { it.isDigit() || it == '.' }.split('.').map { it.toIntOrNull() ?: 0 }
        val pb = b.filter { it.isDigit() || it == '.' }.split('.').map { it.toIntOrNull() ?: 0 }
        for (i in 0 until maxOf(pa.size, pb.size)) {
            val d = pa.getOrElse(i) { 0 } - pb.getOrElse(i) { 0 }
            if (d != 0) return@getOrElse d
        }
        0
    }

    private fun itemKey(o: JSONObject, fallbackTitle: String): String {
        val url = o.optString("url")
        return if (url.isNotBlank()) shaKey("expand-url:" + url) else shaKey("expand-title:" + (o.optString("title").ifBlank { fallbackTitle }))
    }

    private fun parseRemoteSize(o: JSONObject): Long {
        if (o.has("size")) {
            val raw = o.opt("size")
            when (raw) {
                is Number -> { if (raw.toLong() > 0) return raw.toLong() }
                is String -> {
                    val s = raw.trim()
                    s.toLongOrNull()?.let { if (it > 0) return it }
                    val m = Regex("([0-9]+(?:\\.[0-9]+)?)\\s*([KMGT]?)B?", RegexOption.IGNORE_CASE).find(s)
                    if (m != null) {
                        val n = m.groupValues[1].toDoubleOrNull() ?: 0.0
                        val mult = when (m.groupValues[2].uppercase(Locale.ROOT)) { "K" -> 1024.0; "M" -> 1048576.0; "G" -> 1073741824.0; "T" -> 1099511627776.0; else -> 1.0 }
                        return (n * mult).toLong()
                    }
                }
            }
        }
        return 0L
    }

    private fun safeDirForKey(key: String): File {
        require(key.matches(Regex("^[a-z0-9-]{1,64}$"))) { "无效的拓展标识" }
        return File(pkgRoot, key)
    }

    private fun iconOf(o: JSONObject): String = o.optString("icon").ifBlank { o.optString("img").ifBlank { o.optString("cover").ifBlank { o.optString("logo") } } }

    /** List remote expand items merged with installed state, task state, size and update flags. */
    fun list(force: Boolean = false, urlOverride: String? = null): JSONObject {
        val catalogUrl = urlOverride?.takeIf { it.startsWith("http") } ?: lastRemoteUrl
        var arr: JSONArray? = null
        var fromCache = false
        val lastFetchAt = store.obj("expand_fetch.json").optLong("at", 0L)
        val cachedRaw = runCatching { JSONObject(store.readText("expand_raw_full.json") ?: "{}") }.getOrDefault(JSONObject())
        val cacheFresh = cachedRaw.optString("url") == catalogUrl && System.currentTimeMillis() - lastFetchAt < 60_000
        if (!force && cacheFresh && cachedRaw.optJSONArray("items") != null) {
            arr = cachedRaw.optJSONArray("items")
        }
        if (arr == null) {
            try {
                val r = Http.request("GET", catalogUrl, mapOf("Accept" to "application/json", "User-Agent" to "UYouMuPlayer/${AppTransfer.VERSION}"), null, 20000, true)
                if (r.status !in 200..299) throw IllegalStateException("获取拓展列表失败 HTTP ${r.status}")
                val root = JSONObject(Http.decodeText(r))
                val exp = root.optJSONArray("expand") ?: JSONArray()
                arr = exp
                saveRawCache(exp)
                store.writeText("expand_raw_full.json", JSONObject().put("url", catalogUrl).put("items", exp).toString())
                store.saveObj("expand_fetch.json", JSONObject().put("at", System.currentTimeMillis()))
                lastRemoteUrl = catalogUrl
            } catch (e: Throwable) {
                val fallback = cacheRaw()
                if (fallback.length() == 0) throw e
                arr = fallback
                fromCache = true
            }
        }

        val st = stateObj()
        val installed = st.optJSONObject("installed") ?: JSONObject()
        val sizeCache = st.optJSONObject("sizes") ?: JSONObject()
        val outArr = JSONArray()
        val remoteMap = LinkedHashMap<String, JSONObject>()
        val unknownSizeUrls = LinkedHashMap<String, String>()
        val resultList = ArrayList<JSONObject>()

        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val title = o.optString("title").ifBlank { o.optString("name").ifBlank { "未命名拓展" } }
            val version = o.optString("version").ifBlank { "1.0.0" }
            val desc = o.optString("desc").ifBlank { o.optString("description").ifBlank { "HTML + CSS + JavaScript 拓展包" } }
            val url = o.optString("url")
            val key = itemKey(o, title)
            val rec = installed.optJSONObject(key)
            val localVersion = rec?.optString("version") ?: ""
            val isLocalOnly = rec != null && rec.optBoolean("localOnly", false)
            val updateAvailable = if (rec != null && !isLocalOnly && !url.startsWith("local://")) compareVer(version, localVersion) > 0 else false
            var remoteSize = parseRemoteSize(o)
            if (remoteSize <= 0 && url.isNotBlank()) remoteSize = sizeCache.optLong(url, 0L)
            val localSize = rec?.optLong("size", 0L) ?: 0L
            val task = synchronized(lock) { tasks[key] }
            val taskJson = task?.toJson() ?: JSONObject().put("status", if (rec != null) "done" else "idle").put("downloaded", 0L).put("total", 0L).put("progress", 0.0).put("speedBps", 0.0).put("error", "")
            val displaySize = if (remoteSize > 0) remoteSize else if (localSize > 0) localSize else if (task != null && task.total > 0) task.total else taskJson.optLong("downloaded", 0L)

            val pub = JSONObject()
                .put("key", key)
                .put("title", title)
                .put("version", version)
                .put("localVersion", if (rec != null) localVersion else "")
                .put("desc", desc)
                .put("icon", iconOf(o))
                .put("installed", rec != null)
                .put("localOnly", isLocalOnly)
                .put("localVersionInstalled", rec != null)
                .put("updateAvailable", updateAvailable)
                .put("canOpen", rec != null && !updateAvailable)
                .put("size", displaySize)
                .put("remoteSize", remoteSize)
                .put("installedSize", localSize)
                .put("entry", rec?.optString("entry", "") ?: "")
                .put("task", taskJson)
            outArr.put(pub)
            resultList.add(pub)
            if (url.isNotBlank() && !isLocalOnly) {
                remoteMap[key] = JSONObject(o.toString()).put("_key", key)
                if (remoteSize <= 0) unknownSizeUrls[url] = key
            }
        }
        lastRemote = remoteMap

        // Also append locally imported expand packages not present in remote catalog.
        val localKeys = installed.keys()
        while (localKeys.hasNext()) {
            val lk = localKeys.next() as String
            if (resultList.any { it.optString("key") == lk }) continue
            val rec = installed.optJSONObject(lk) ?: continue
            val task = synchronized(lock) { tasks[lk] }
            val taskJson = task?.toJson() ?: JSONObject().put("status", "done").put("downloaded", 0L).put("total", 0L).put("progress", 0.0).put("speedBps", 0.0).put("error", "")
            val sz = rec.optLong("size", 0L)
            outArr.put(JSONObject()
                .put("key", lk).put("title", rec.optString("title", "本地拓展")).put("version", rec.optString("version", "1.0.0"))
                .put("localVersion", rec.optString("version", "1.0.0")).put("desc", rec.optString("desc", "本地导入的拓展包"))
                .put("icon", "").put("installed", true).put("localOnly", true).put("updateAvailable", false)
                .put("canOpen", true).put("size", sz).put("remoteSize", 0L).put("installedSize", sz)
                .put("entry", rec.optString("entry", "")).put("task", taskJson))
        }

        val updates = outArr.length().let { n -> var c = 0; for (i in 0 until n) if (outArr.optJSONObject(i)?.optBoolean("updateAvailable") == true) c++; c }
        if (unknownSizeUrls.isNotEmpty()) probeSizesAsync(unknownSizeUrls)

        return JSONObject()
            .put("items", outArr)
            .put("updateCount", updates)
            .put("hasUpdates", updates > 0)
            .put("cached", fromCache)
            .put("fetchedAt", System.currentTimeMillis())
    }

    @Volatile private var sizeProbeRunning = false
    private fun probeSizesAsync(urls: Map<String, String>) {
        synchronized(this) {
            if (sizeProbeRunning) return
            sizeProbeRunning = true
        }
        pool.execute {
            try {
                for ((url, key) in urls) {
                    runCatching {
                        var len = 0L
                        val c = runCatching { Compat.openConnection(url, 8000, 10000, mapOf("User-Agent" to "UYouMuPlayer/${AppTransfer.VERSION}")).apply { requestMethod = "HEAD" } }.getOrNull()
                        if (c != null) {
                            runCatching {
                                if (c.responseCode in 200..399) len = c.contentLengthLong
                                c.disconnect()
                            }
                        }
                        if (len > 0) {
                            synchronized(this) {
                                val st = stateObj()
                                val sizes = st.optJSONObject("sizes") ?: JSONObject()
                                sizes.put(url, len)
                                st.put("sizes", sizes)
                                saveState(st)
                            }
                            onEvent("expandMeta", JSONObject().put("key", key).put("size", len))
                        }
                    }
                }
            } finally { sizeProbeRunning = false }
        }
    }

    fun updates(): JSONObject {
        val d = list(false)
        val arr = d.optJSONArray("items") ?: JSONArray()
        val ups = JSONArray()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            if (o.optBoolean("updateAvailable")) ups.put(o)
        }
        return JSONObject().put("updates", ups).put("updateCount", ups.length())
    }

    fun download(key: String) {
        val raw = lastRemote[key] ?: run {
            list(true)
            lastRemote[key]
        } ?: throw IllegalStateException("拓展信息不存在，请刷新拓展中心后重试")
        val url = raw.optString("url")
        require(url.isNotBlank()) { "该拓展缺少下载地址" }
        val title = raw.optString("title").ifBlank { "拓展" }
        val version = raw.optString("version").ifBlank { "1.0.0" }
        synchronized(lock) {
            val existing = tasks[key]
            if (existing != null && (existing.status == "downloading" || existing.status == "installing" || existing.status == "queued")) return
            val part = File(dlDir, "$key.zip.part")
            if (existing != null && existing.status == "paused" && part.isFile) {
                existing.pauseRequested = false
                existing.cancelRequested = false
                existing.status = "downloading"
                pool.execute { runDownload(existing) }
                return
            }
            val t = DlTask(key, title, url, version)
            val expected = sizeCacheSize(url)
            if (expected > 0) t.total = expected
            tasks[key] = t
            pool.execute { runDownload(t) }
        }
        emitTask(key)
    }

    private fun sizeCacheSize(url: String): Long = stateObj().optJSONObject("sizes")?.optLong(url, 0L) ?: 0L

    fun pause(key: String) {
        val t = synchronized(lock) { tasks[key] } ?: return
        t.pauseRequested = true
        t.status = "paused"
        t.speedBps = 0.0
        runCatching { t.activeStream?.close() }
        emitTask(key)
    }

    fun resume(key: String) {
        download(key)
    }

    fun cancel(key: String) {
        val t = synchronized(lock) { tasks[key] }
        if (t != null) {
            t.cancelRequested = true
            t.pauseRequested = false
            runCatching { t.activeStream?.close() }
            if (t.status != "done") t.status = "cancelled"
        }
        runCatching { File(dlDir, "$key.zip.part").delete() }
        emitTask(key)
    }

    fun clearTask(key: String) {
        synchronized(lock) { tasks.remove(key) }
        emitTask(key)
    }

    private fun emitTask(key: String) {
        runCatching {
            val t = synchronized(lock) { tasks[key] }
            val obj = t?.toJson() ?: JSONObject().put("key", key).put("status", "idle").put("downloaded", 0L).put("total", 0L).put("progress", 0.0).put("speedBps", 0.0).put("error", "")
            obj.put("key", key)
            runCatching { onEvent("expandDownload", obj) }
            if (t?.status == "done" || t?.status == "error" || t?.status == "paused" || t?.status == "cancelled") {
                runCatching { onEvent("expandListChanged", JSONObject().put("key", key)) }
            }
        }
    }

    private fun runDownload(t: DlTask) {
        val part = File(dlDir, "${t.key}.zip.part")
        var append = part.isFile && part.length() > 0L
        var conn: HttpURLConnection? = null
        try {
            var attempt = 0
            while (attempt < 2) {
                attempt++
                val startAt = if (append) part.length() else 0L
                t.downloaded = startAt
                t.status = "downloading"
                t.error = ""
                emitTask(t.key)
                val c: HttpURLConnection = Compat.openConnection(t.url, 20000, 18000, mapOf(
                    "User-Agent" to "UYouMuPlayer/${AppTransfer.VERSION}",
                    "Accept-Encoding" to "identity",
                    "Range" to "bytes=$startAt-"
                ))
                conn = c
                val code = c.responseCode
                if (code == 416) {
                    c.disconnect()
                    if (part.isFile && part.length() > 0L) break
                    append = false
                    part.delete()
                    continue
                }
                if (code !in 200..299) throw IllegalStateException("下载失败 HTTP $code")
                if (startAt > 0 && code != 206) append = false
                val baseOffset = if (append) startAt else 0L
                val len = c.contentLengthLong
                if (len > 0) t.total = baseOffset + len
                val modeAppend = append && startAt > 0

                c.inputStream.use { input ->
                    t.activeStream = input
                    val raf = RandomAccessFile(part, "rw")
                    try {
                        if (!modeAppend) raf.setLength(0L)
                        raf.seek(if (modeAppend) startAt else 0L)
                        var count = if (modeAppend) startAt else 0L
                        val buf = ByteArray(32768)
                        var winStart = System.currentTimeMillis()
                        var winBytes = 0L
                        var lastEmit = winStart
                        while (true) {
                            if (t.cancelRequested) throw CancelledSignal()
                            if (t.pauseRequested) throw PausedSignal()
                            val n = input.read(buf)
                            if (n < 0) break
                            raf.write(buf, 0, n)
                            count += n
                            winBytes += n
                            t.downloaded = count
                            val now = System.currentTimeMillis()
                            val dt = now - winStart
                            if (dt >= 200) {
                                val inst = winBytes * 1000.0 / dt
                                t.speedBps = if (t.speedBps <= 0.0) inst else (t.speedBps * 0.45 + inst * 0.55)
                                winStart = now; winBytes = 0L
                            }
                            if (now - lastEmit >= 120) { lastEmit = now; emitTask(t.key) }
                        }
                        t.speedBps = 0.0
                    } finally {
                        runCatching { raf.close() }
                        t.activeStream = null
                    }
                }
                c.disconnect(); conn = null
                break
            }
            if (t.cancelRequested) { t.status = "cancelled"; emitTask(t.key); return }
            val bytes = part.readBytes()
            require(bytes.size >= 22 && bytes[0] == 'P'.code.toByte() && bytes[1] == 'K'.code.toByte()) { "下载的文件不是有效的 ZIP 压缩包，请重试" }
            t.status = "installing"
            t.speedBps = 0.0
            emitTask(t.key)
            installExtracted(t.key, bytes, t.title, t.remoteVersion, t.url, localOnly = false)
            part.delete()
            t.status = "done"
            t.downloaded = bytes.size.toLong()
            t.total = bytes.size.toLong()
            t.error = ""
            emitTask(t.key)
            onEvent("expandUpdated", JSONObject().put("key", t.key).put("version", t.remoteVersion))
        } catch (_: PausedSignal) {
            t.status = "paused"; t.speedBps = 0.0
            runCatching { conn?.disconnect() }
            emitTask(t.key)
        } catch (_: CancelledSignal) {
            t.status = "cancelled"; t.speedBps = 0.0
            runCatching { part.delete() }
            runCatching { conn?.disconnect() }
            emitTask(t.key)
        } catch (e: Throwable) {
            runCatching { conn?.disconnect() }
            t.speedBps = 0.0
            if (t.cancelRequested) {
                t.status = "cancelled"
                runCatching { part.delete() }
            } else if (t.pauseRequested) {
                t.status = "paused"
            } else {
                t.status = "error"
                t.error = e.message ?: "下载失败"
                runCatching { part.delete() }
                t.downloaded = 0L
            }
            emitTask(t.key)
        }
    }

    private fun mimeFor(rel: String): String {
        val ext = rel.substringAfterLast('.', "").lowercase(Locale.ROOT)
        return MIME_MAP[ext] ?: "application/octet-stream"
    }

    private fun mimeBase(mime: String): String = mime.substringBefore(';').trim()

    private fun normalizeRel(raw: String): String {
        var s = raw.trim().replace('\\', '/')
        val q = s.indexOf('?'); if (q >= 0) s = s.substring(0, q)
        val h = s.indexOf('#'); if (h >= 0) s = s.substring(0, h)
        s = s.removePrefix("file://").trimStart('/')
        val parts = ArrayList<String>()
        for (seg in s.split('/')) {
            when (seg) {
                "", "." -> Unit
                ".." -> if (parts.isNotEmpty()) parts.removeAt(parts.size - 1)
                else -> parts.add(seg)
            }
        }
        return parts.joinToString("/")
    }

    private fun safeChild(root: File, rel: String): File? {
        val r = root.canonicalFile
        val f = File(r, rel).canonicalFile
        return if (f == r || f.path.startsWith(r.path + File.separator)) f else null
    }

    private fun extractZipSafely(bytes: ByteArray, dest: File) {
        if (dest.exists()) dest.deleteRecursively()
        dest.mkdirs()
        // Windows zip tools often store Chinese entry names in GBK/CP936 without the UTF-8 EFS flag.
        // Passing GB18030 as fallback charset handles both EFS UTF-8 and GBK names cleanly.
        try {
            extractZipWithCharset(bytes, dest, java.nio.charset.Charset.forName("GB18030"))
        } catch (first: Throwable) {
            if (dest.exists()) dest.deleteRecursively()
            dest.mkdirs()
            try {
                extractZipWithCharset(bytes, dest, StandardCharsets.UTF_8)
            } catch (second: Throwable) {
                if (dest.exists()) dest.deleteRecursively()
                dest.mkdirs()
                throw first
            }
        }
    }

    private fun extractZipWithCharset(bytes: ByteArray, dest: File, cs: java.nio.charset.Charset) {
        var total = 0L
        ZipInputStream(ByteArrayInputStream(bytes), cs).use { zin ->
            var e: ZipEntry? = zin.nextEntry
            while (e != null) {
                val en = e!!
                val name = en.name.replace('\\', '/')
                val clean = normalizeRel(name)
                if (name.startsWith("__MACOSX/") || name.startsWith(".git/") || name.contains("/__MACOSX/") || clean.isBlank()) {
                    zin.closeEntry(); e = zin.nextEntry; continue
                }
                val out = safeChild(dest, clean) ?: throw IllegalArgumentException("ZIP 内包含非法路径: $clean")
                if (en.isDirectory || name.endsWith('/')) {
                    out.mkdirs()
                    zin.closeEntry(); e = zin.nextEntry; continue
                }
                out.parentFile?.mkdirs()
                out.outputStream().use { fos ->
                    val buf = ByteArray(32768)
                    var fileBytes = 0L
                    while (true) {
                        val n = zin.read(buf)
                        if (n < 0) break
                        fileBytes += n; total += n
                        require(fileBytes <= 64L * 1024 * 1024) { "ZIP 内单个文件超过 64MB" }
                        require(total <= 320L * 1024 * 1024) { "ZIP 解压后总大小超过 320MB" }
                        fos.write(buf, 0, n)
                    }
                }
                zin.closeEntry()
                e = zin.nextEntry
            }
        }
    }

    private fun allHtmlFiles(dir: File): List<String> {
        val out = ArrayList<Pair<String, Long>>()
        dir.walkTopDown().maxDepth(7).forEach { f ->
            if (!f.isFile) return@forEach
            val rel = f.relativeTo(dir).path.replace('\\', '/')
            if (rel.contains("node_modules/") || rel.contains(".git/") || rel.contains("min.") || rel.endsWith(".min.js")) return@forEach
            if (rel.substringAfterLast('.', "").lowercase(Locale.ROOT) in listOf("html", "htm")) {
                // Penalize deeper paths and backup files
                val depthPenalty = rel.count { it == '/' } * 10000L
                out.add(rel to (depthPenalty + f.length()))
            }
        }
        return out.sortedWith(compareBy({ it.second }, { it.first.length }, { it.first })).map { it.first }
    }

    private fun locateEntry(dir: File, preferred: String = ""): String {
        if (preferred.isNotBlank()) {
            val clean = normalizeRel(preferred)
            val f = safeChild(dir, clean)
            if (f != null && f.isFile) return clean
        }
        for (cand in listOf("index.html", "index.htm", "public/index.html", "ui/index.html", "app/index.html", "src/index.html", "dist/index.html", "build/index.html", "pages/index.html")) {
            val f = safeChild(dir, cand)
            if (f != null && f.isFile) return cand
        }
        val all = allHtmlFiles(dir)
        return all.firstOrNull { it.endsWith("index.html", true) || it.endsWith("index.htm", true) } ?: all.firstOrNull() ?: "index.html"
    }

    private fun versionFromZip(dir: File, entryRel: String): String {
        val entryDir = File(entryRel).parent?.replace('\\', '/')?.trimEnd('/') ?: ""
        val candidates = mutableListOf<String>()
        if (entryDir.isNotBlank()) candidates.add("$entryDir/manifest.json")
        candidates.add("manifest.json"); candidates.add("expand.json")
        if (entryDir.isNotBlank()) candidates.add("$entryDir/package.json")
        candidates.add("package.json")
        for (c in candidates) {
            val f = safeChild(dir, c)
            if (f != null && f.isFile) {
                val j = runCatching { JSONObject(f.readText(Charsets.UTF_8)) }.getOrNull()
                val v = j?.optString("version")?.trim().orEmpty()
                if (v.isNotBlank() && v.length < 32) return v
            }
        }
        return ""
    }

    private fun installExtracted(key: String, bytes: ByteArray, fallbackTitle: String, fallbackVersion: String, remoteUrl: String, localOnly: Boolean): JSONObject {
        val tmpDir = File(pkgRoot, ".tmp-$key-${System.nanoTime()}")
        try {
            extractZipSafely(bytes, tmpDir)
            val entry = locateEntry(tmpDir)
            val htmlFile = safeChild(tmpDir, entry) ?: throw IllegalArgumentException("拓展包中找不到 HTML 页面")
            require(htmlFile.isFile) { "拓展包中找不到入口 HTML 文件（index.html）" }
            var title = fallbackTitle.ifBlank { "本地拓展" }
            var desc = "HTML + CSS + JavaScript 拓展包"
            val entryParent = File(entry).parent?.replace('\\', '/')?.trimEnd('/') ?: ""
            val mfRel = if (entryParent.isNotBlank() && safeChild(tmpDir, "$entryParent/manifest.json")?.isFile == true) "$entryParent/manifest.json" else if (safeChild(tmpDir, "manifest.json")?.isFile == true) "manifest.json" else ""
            if (mfRel.isNotBlank()) {
                val mf = runCatching { JSONObject(safeChild(tmpDir, mfRel)!!.readText(Charsets.UTF_8)) }.getOrNull()
                if (mf != null) {
                    if (mf.optString("title").isNotBlank()) title = mf.optString("title")
                    else if (mf.optString("name").isNotBlank()) title = mf.optString("name")
                    if (mf.optString("desc").isNotBlank()) desc = mf.optString("desc")
                }
            }
            val zipVer = versionFromZip(tmpDir, entry).ifBlank { fallbackVersion }
            val dest = safeDirForKey(key)
            runCatching { serviceRunner.stop(key) }
            if (dest.exists()) dest.deleteRecursively()
            if (!tmpDir.renameTo(dest)) {
                tmpDir.copyRecursively(dest, overwrite = true)
                tmpDir.deleteRecursively()
            }
            val st = stateObj()
            val installed = st.optJSONObject("installed") ?: JSONObject()
            installed.put(key, JSONObject()
                .put("title", title).put("version", zipVer).put("desc", desc)
                .put("size", bytes.size.toLong()).put("installedAt", System.currentTimeMillis())
                .put("entry", entry).put("localOnly", localOnly).put("remoteUrl", remoteUrl))
            st.put("installed", installed)
            saveState(st)
            runCatching {
                val instDir = safeDirForKey(key)
                if (File(instDir, "server.js").isFile) {
                    pool.execute { runCatching { serviceRunner.ensureStarted(key) } }
                }
            }
            return JSONObject().put("key", key).put("title", title).put("version", zipVer).put("entry", entry).put("size", bytes.size.toLong())
        } finally {
            if (tmpDir.exists()) tmpDir.deleteRecursively()
        }
    }

    fun installLocal(base64: String, name: String): JSONObject {
        val bytes = try { Compat.b64Decode(base64) } catch (_: Throwable) { throw IllegalArgumentException("本地文件读取失败") }
        require(bytes.size in 64 until 96 * 1024 * 1024) { "请选择有效的拓展 ZIP 包（小于 96MB）" }
        val cleanName = name.substringAfterLast('/').substringAfterLast('\\').ifBlank { "本地拓展.zip" }
        val stem = cleanName.substringBeforeLast('.').ifBlank { "本地拓展" }
        if (lastRemote.isEmpty()) runCatching { list(false, null) }
        val matchKey = lastRemote.entries.firstOrNull { (_, v) ->
            val u = v.optString("url")
            val t = v.optString("title")
            (t.isNotBlank() && stem.contains(t)) || (u.isNotBlank() && cleanName == u.substringAfterLast('/'))
        }?.key
        val key = matchKey ?: "local-" + shaKey("local-expand:" + cleanName)
        val fallbackVer = if (matchKey != null) (lastRemote[matchKey]?.optString("version")?.ifBlank { "1.0.0" } ?: "1.0.0") else "1.0.0"
        val result = installExtracted(key, bytes, stem, fallbackVer, if (matchKey != null) "remote:$matchKey" else "local://$key", localOnly = matchKey == null)
        onEvent("expandListChanged", JSONObject().put("key", key))
        return result.put("installed", true)
    }

    fun uninstall(key: String) {
        val dir = safeDirForKey(key)
        runCatching { serviceRunner.stop(key) }
        synchronized(lock) { tasks.remove(key) }
        if (dir.exists()) dir.deleteRecursively()
        File(dlDir, "$key.zip.part").delete()
        val st = stateObj()
        val installed = st.optJSONObject("installed") ?: JSONObject()
        installed.remove(key)
        st.put("installed", installed)
        saveState(st)
        runCatching { onEvent("expandListChanged", JSONObject().put("key", key)) }
    }

    private fun buildFolderZip(dir: File, prefix: String = ""): ByteArray {
        val bos = ByteArrayOutputStream()
        ZipOutputStream(bos).use { zos ->
            dir.walkTopDown().forEach { f ->
                if (!f.isFile) return@forEach
                val rel = f.relativeTo(dir).path.replace('\\', '/')
                zos.putNextEntry(ZipEntry(if (prefix.isBlank()) rel else "$prefix$rel"))
                f.inputStream().use { it.copyTo(zos) }
                zos.closeEntry()
            }
        }
        return bos.toByteArray()
    }

    fun exportZipBytes(keys: List<String>): Pair<ByteArray, String> {
        val cleanKeys = keys.filter { it.isNotBlank() }.distinct()
        require(cleanKeys.isNotEmpty() && cleanKeys.size <= 50) { "请选择 1–50 个拓展" }
        val installed = stateObj().optJSONObject("installed") ?: JSONObject()
        if (cleanKeys.size == 1) {
            val k = cleanKeys[0]
            val rec = installed.optJSONObject(k) ?: throw IllegalStateException("该拓展尚未下载到本地")
            val dir = safeDirForKey(k)
            require(dir.isDirectory) { "本地拓展文件缺失，请重新下载" }
            val title = rec.optString("title", k).replace(Regex("[\\\\/:*?\"<>|]"), "_")
            return buildFolderZip(dir) to "$title.zip"
        }
        val bos = ByteArrayOutputStream()
        ZipOutputStream(bos).use { zos ->
            for (k in cleanKeys) {
                val rec = installed.optJSONObject(k) ?: continue
                val dir = safeDirForKey(k)
                if (!dir.isDirectory) continue
                val title = rec.optString("title", k).replace(Regex("[\\\\/:*?\"<>|]"), "_")
                val inner = buildFolderZip(dir)
                zos.putNextEntry(ZipEntry("$title.zip"))
                zos.write(inner)
                zos.closeEntry()
            }
        }
        return bos.toByteArray() to "优幕拓展合集-${cleanKeys.size}个.zip"
    }

    fun exportZipBase64(keys: List<String>): JSONObject {
        val (bytes, fileName) = exportZipBytes(keys)
        return JSONObject().put("base64", Compat.b64Encode(bytes)).put("fileName", fileName).put("size", bytes.size.toLong())
    }

    /** Called by ProxyServer at /expand/<token>/<key>/<path> */
    fun readProxyAsset(key: String, rel: String): Pair<ByteArray, String>? {
        return runCatching {
            val dir = safeDirForKey(key)
            val clean = normalizeRel(URLDecoder.decode(rel, "UTF-8"))
            val f = safeChild(dir, clean) ?: return null
            if (!f.isFile) return null
            val bytes = f.readBytes()
            Pair(bytes, mimeFor(clean))
        }.getOrNull()
    }

    fun readAssetJson(key: String, rel: String): JSONObject {
        val dir = safeDirForKey(key)
        val clean = normalizeRel(rel)
        val f = safeChild(dir, clean) ?: throw IllegalArgumentException("非法资源路径")
        require(f.isFile) { "资源不存在" }
        require(f.length() <= 24L * 1024 * 1024) { "资源过大" }
        val bytes = f.readBytes()
        val mime = mimeFor(clean)
        val o = JSONObject().put("base64", Compat.b64Encode(bytes)).put("mime", mimeBase(mime)).put("size", bytes.size)
        val ext = clean.substringAfterLast('.', "").lowercase(Locale.ROOT)
        if (ext in TEXT_EXTS) o.put("text", String(bytes, StandardCharsets.UTF_8))
        return o
    }

    fun httpProxy(p: JSONObject): JSONObject {
        val headers = LinkedHashMap<String, String>()
        p.optJSONObject("headers")?.let { hs -> for (k in hs.keys()) headers[k] = hs.optString(k) }
        headers.putIfAbsent("User-Agent", "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36")
        val body: ByteArray? = when {
            p.has("bodyBase64") -> Compat.b64Decode(p.optString("bodyBase64"))
            p.has("body") && !p.isNull("body") -> p.optString("body").toByteArray(StandardCharsets.UTF_8)
            else -> null
        }
        val method = p.optString("method", "GET").uppercase(Locale.ROOT)
        val follow = p.optString("redirect", "follow") != "manual"
        val r = Http.request(method, p.optString("url"), headers, body, p.optLong("timeoutMs", 25000), follow, 32L * 1024 * 1024)
        val contentType = r.headers.entries.firstOrNull { it.key.equals("Content-Type", true) }?.value?.firstOrNull().orEmpty()
        val isText = contentType.contains("text", true) || contentType.contains("json", true) || contentType.contains("xml", true) || contentType.contains("javascript", true) || contentType.contains("html", true)
        val out = JSONObject().put("status", r.status).put("finalUrl", r.finalUrl).put("base64", Compat.b64Encode(r.body))
        if (isText || p.optBoolean("asText", false)) out.put("body", Http.decodeText(r))
        val hsObj = JSONObject()
        for ((k, v) in r.headers) hsObj.put(k.lowercase(Locale.ROOT), v.joinToString(", "))
        out.put("headers", hsObj)
        return out
    }

    // ---------------- Inline HTML+CSS+JS packaging ----------------

    private fun resolveAssetFile(htmlDir: File, pkgDir: File, rawRef: String): File? {
        var ref = rawRef.trim()
        if (ref.isBlank() || ref.startsWith("data:", true) || ref.startsWith("http://", true) || ref.startsWith("https://", true) || ref.startsWith("//") || ref.startsWith("#") || ref.startsWith("javascript:", true)) return null
        val decoded = runCatching { URLDecoder.decode(ref, "UTF-8") }.getOrDefault(ref)
        val candidates = LinkedHashSet<File>()
        fun addFrom(base: File, p: String) {
            val clean = normalizeRel(p)
            if (clean.isBlank()) return
            val f = safeChild(base, clean)
            if (f != null) candidates.add(f)
        }
        if (decoded.startsWith("/")) {
            val stripped = decoded.trimStart('/')
            addFrom(htmlDir, stripped)
            addFrom(pkgDir, stripped)
            addFrom(File(pkgDir, "public"), stripped)
            addFrom(File(pkgDir, "src"), stripped)
            addFrom(File(pkgDir, "dist"), stripped)
            addFrom(File(pkgDir, "static"), stripped)
        } else {
            addFrom(htmlDir, decoded)
            addFrom(pkgDir, decoded)
            addFrom(File(pkgDir, "public"), decoded)
        }
        return candidates.firstOrNull { it.isFile }
    }

    private fun toDataUri(file: File): String {
        val bytes = file.readBytes()
        val mime = mimeFor(file.name).substringBefore(';')
        return "data:$mime;base64," + Compat.b64Encode(bytes)
    }

    private fun inlineCssUrls(css: String, cssFile: File, htmlDir: File, pkgDir: File): String {
        return Regex("url\\(\\s*(['\"]?)([^)'\"]+)\\1\\s*\\)", RegexOption.IGNORE_CASE).replace(css) { m ->
            val ref = m.groupValues[2].trim()
            if (ref.startsWith("data:") || ref.startsWith("http://") || ref.startsWith("https://") || ref.startsWith("//") || ref.startsWith("#")) m.value
            else {
                val fromCssDir = cssFile.parentFile?.let { File(it, ref).canonicalFile }?.takeIf { f -> f.isFile && f.path.startsWith(pkgDir.canonicalFile.path + File.separator) }
                val found = fromCssDir ?: resolveAssetFile(htmlDir, pkgDir, ref)
                if (found != null && found.length() <= 6L * 1024 * 1024) "url(\"${toDataUri(found)}\")" else m.value
            }
        }
    }

    private fun escHtmlAttr(s: String): String = s.replace("&", "&amp;").replace("\"", "&quot;").replace("<", "&lt;").replace(">", "&gt;")

    fun readExpandHtmlInline(dir: File, relPath: String): String {
        val root = dir.canonicalFile
        val entryFile = safeChild(root, normalizeRel(relPath)) ?: throw IllegalArgumentException("入口路径无效")
        var html = entryFile.readText(Charsets.UTF_8)
        val htmlDir = entryFile.parentFile ?: root
        val entryRelDir = htmlDir.relativeTo(root).path.replace('\\', '/').trim('/')
        val pkgRootDir = if (entryRelDir == "public" || entryRelDir == "dist" || entryRelDir == "ui") root else htmlDir

        // Strip restrictive meta CSP from the expand template so inline code runs exactly as authored.
        html = html.replace(Regex("<meta[^>]+http-equiv\\s*=\\s*['\"]?Content-Security-Policy['\"]?[^>]*>", RegexOption.IGNORE_CASE), "")

        // Inline stylesheet <link href="...">
        val linkRegex = Regex("<link\\b([^>]*?)>", RegexOption.IGNORE_CASE)
        html = linkRegex.replace(html) { m ->
            val attrs = m.groupValues[1]
            val hm = Regex("href\\s*=\\s*['\"]([^'\"]+)['\"]", RegexOption.IGNORE_CASE).find(attrs)
            val href = hm?.groupValues?.get(1) ?: ""
            val relAttr = Regex("rel\\s*=\\s*['\"]([^'\"]+)['\"]", RegexOption.IGNORE_CASE).find(attrs)?.groupValues?.get(1) ?: ""
            if (href.isNotBlank() && (relAttr.contains("stylesheet", true) || href.substringBefore('?').endsWith(".css", true))) {
                val f = resolveAssetFile(htmlDir, pkgRootDir, href)
                if (f != null) {
                    val css = inlineCssUrls(f.readText(Charsets.UTF_8), f, htmlDir, pkgRootDir)
                    "<style data-expand-src=\"" + escHtmlAttr(href) + "\">\n" + css.replace("</style", "<\\/style") + "\n</style>"
                } else m.value
            } else m.value
        }

        // Inline external local <script src="..."></script> and keep external https scripts
        val scriptRegex = Regex("<script\\b([^>]*?)>(?:\\s*)</script\\s*>", RegexOption.IGNORE_CASE)
        html = scriptRegex.replace(html) { m ->
            val attrs = m.groupValues[1]
            val sm = Regex("src\\s*=\\s*['\"]([^'\"]+)['\"]", RegexOption.IGNORE_CASE).find(attrs)
            val src = sm?.groupValues?.get(1) ?: ""
            if (src.isNotBlank() && !src.startsWith("http://", true) && !src.startsWith("https://", true) && !src.startsWith("//")) {
                val f = resolveAssetFile(htmlDir, pkgRootDir, src)
                if (f != null) {
                    val code = f.readText(Charsets.UTF_8).replace("</script", "<\\/script")
                    "<script data-expand-src=\"" + escHtmlAttr(src) + "\">\n" + code + "\n</script>"
                } else m.value
            } else m.value
        }

        // Inline local <img src>, <source src>, poster attributes as data URIs for offline fidelity
        html = Regex("\\b(src|poster)\\s*=\\s*['\"]([^'\"]+)['\"]", RegexOption.IGNORE_CASE).replace(html) { m ->
            val attr = m.groupValues[1]
            val ref = m.groupValues[2]
            if (attr.equals("src", true) && ref.contains(".js", true)) return@replace m.value
            val f = resolveAssetFile(htmlDir, pkgRootDir, ref)
            if (f != null && f.length() in 1..5L * 1024 * 1024 && !f.name.endsWith(".html")) {
                "$attr=\"" + toDataUri(f) + "\""
            } else m.value
        }

        return html
    }

    /** Prepare HTML for opening in the full-screen expand overlay. Never allows outdated versions to run. */
    fun openPayload(key: String): JSONObject {
        val st = stateObj()
        val installed = st.optJSONObject("installed") ?: JSONObject()
        val rec = installed.optJSONObject(key) ?: throw IllegalStateException("请先在拓展中心下载并安装该拓展")
        val localVer = rec.optString("version", "1.0.0")
        val remote = lastRemote[key]
        if (remote != null) {
            val rVer = remote.optString("version", "1.0.0")
            if (compareVer(rVer, localVer) > 0) {
                throw IllegalStateException("拓展「${rec.optString("title", key)}」有新版本 v$rVer（当前 v$localVer），请先更新后再打开使用")
            }
        }
        val dir = safeDirForKey(key)
        require(dir.isDirectory) { "本地拓展文件不存在，请重新下载" }
        val hasSvc = File(dir, "server.js").isFile
        var svcErr = ""
        if (hasSvc) {
            val sr = serviceRunner.ensureStarted(key)
            if (!sr.optBoolean("ok")) svcErr = sr.optString("error", "")
        }
        val entry = rec.optString("entry").ifBlank { locateEntry(dir) }
        val html = readExpandHtmlInline(dir, entry)
        return JSONObject()
            .put("key", key)
            .put("title", rec.optString("title", "拓展"))
            .put("version", localVer)
            .put("entry", entry)
            .put("size", rec.optLong("size", dir.length()))
            .put("hasService", hasSvc)
            .put("serviceError", svcErr)
            .put("html", html)
    }

    fun close() {
        runCatching { serviceRunner.close() }
        runCatching {
            synchronized(lock) {
                tasks.values.forEach { t -> t.cancelRequested = true; runCatching { t.activeStream?.close() } }
            }
            pool.shutdownNow()
            pool.awaitTermination(1, TimeUnit.SECONDS)
        }
    }
}
