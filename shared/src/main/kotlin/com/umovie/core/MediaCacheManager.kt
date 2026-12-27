package com.umovie.core

import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.RandomAccessFile
import java.net.URLEncoder
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Offline media cache for non-HLS/non-MP4-collection resources: music, novel chapters,
 * comic chapters (image packs) and standalone images. Video continues to use DownloadCenter.
 * Tasks are persisted and resolved/downloaded in background threads without depending on UI.
 */
class MediaCacheManager(
    private val dataDir: File,
    private val runtime: ModuleRuntime,
    private val tvboxEngine: TvboxSpiderEngine,
    private val proxy: ProxyServer
) {
    private val rootDir = File(dataDir, "media-cache").apply { mkdirs() }
    private val tasksRoot = File(rootDir, "tasks").apply { mkdirs() }
    private val indexFile = File(rootDir, "index.json")
    private val items = LinkedHashMap<String, JSONObject>()
    private val running = ConcurrentHashMap.newKeySet<String>()
    private val pool = Executors.newFixedThreadPool(3) { r -> Thread(r, "umovie-mcache-worker").apply { isDaemon = true } }
    private val client = OkHttpClient.Builder()
        .connectTimeout(18, TimeUnit.SECONDS).readTimeout(30, TimeUnit.SECONDS)
        .followRedirects(true).followSslRedirects(true).build()
    @Volatile private var closed = false
    @Volatile private var lastPersistAt = 0L

    companion object {
        val MEDIA_TYPES = setOf("music", "novel", "comic", "image")
        fun normalizeTitle(s: String): String = s.lowercase().replace(Regex("\\s+"), "")
            .replace(Regex("^(第[0-9一二三四五六七八九十百]+[集话章节]|更新至.*|[0-9]+集)$"), "").trim()
        fun collectionKeyOf(mediaType: String, source: String, drama: JSONObject, explicit: String): String {
            if (explicit.isNotBlank()) return "coll_" + explicit
            val sid = drama.optString("sourceId").ifBlank { drama.optString("id") }.ifBlank { normalizeTitle(drama.optString("title", drama.optString("name"))) }
            val cleanSid = sid.substringAfterLast(':').ifBlank { sid }
            return "mcol_" + mediaType + "_" + Integer.toHexString((source + "|" + cleanSid).hashCode()) + "_" + Integer.toHexString(normalizeTitle(drama.optString("title", drama.optString("name"))).hashCode())
        }
    }

    init {
        try {
            if (indexFile.isFile) {
                val arr = JSONArray(indexFile.readText(Charsets.UTF_8))
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val st = o.optString("status")
                    if (st == "downloading" || st == "queued") o.put("status", if (o.optInt("bytes", 0) > 0) "paused" else "queued")
                    if (st == "downloading") o.put("status", "queued")
                    items.put(o.getString("id"), o)
                }
            }
        } catch (_: Throwable) {}
        persistNow()
        Thread({ while (!closed) { try { schedule(); Thread.sleep(900L) } catch (_: Throwable) {} } }, "umovie-mcache-sched").apply { isDaemon = true; start() }
    }

    fun close() { closed = true; pool.shutdownNow() }
    fun hasActive(): Boolean = synchronized(this) { items.values.any { it.optString("status") in listOf("queued", "downloading") } }

    @Synchronized private fun persistThrottled() {
        if (System.currentTimeMillis() - lastPersistAt > 1500L) persistNow()
    }
    private fun persistNow() {
        lastPersistAt = System.currentTimeMillis()
        try {
            val arr = JSONArray()
            synchronized(this) { items.values.forEach { arr.put(JSONObject(it.toString())) } }
            val tmp = File(rootDir, "index.json.tmp")
            tmp.writeText(arr.toString(), Charsets.UTF_8)
            if (!tmp.renameTo(indexFile)) { tmp.copyTo(indexFile, true); tmp.delete() }
        } catch (_: Throwable) {}
    }

    private fun folder(id: String) = File(tasksRoot, id)
    private val audioExts = setOf("mp3", "m4a", "aac", "flac", "wav", "ogg", "oga", "opus", "mp4")
    private fun extFromUrl(u: String, mime: String, isImage: Boolean = false): String {
        val path = u.substringBefore('?').substringBefore('#')
        val e = path.substringAfterLast('.', "").lowercase()
        if (e in listOf("jpg", "jpeg", "png", "webp", "gif", "bmp")) return e
        if (!isImage && e in audioExts) return e
        if (mime.contains("png")) return "png"
        if (mime.contains("webp")) return "webp"
        if (mime.contains("jpeg") || mime.contains("jpg")) return "jpg"
        if (mime.contains("flac")) return "flac"
        if (mime.contains("mpeg")) return "mp3"
        if (mime.contains("mp4") || mime.contains("m4a") || mime.contains("aac")) return "m4a"
        return if (isImage) "jpg" else "mp3"
    }

    private fun mediaTypeOf(t: JSONObject): String = t.optString("mediaType", "music").lowercase().let { if (it in MEDIA_TYPES) it else "music" }
    private fun chapterKeyOf(t: JSONObject): String {
        val c = t.optJSONObject("chapter") ?: JSONObject()
        val cid = c.optString("id").ifBlank { c.optString("chapterUrl").ifBlank { c.optString("url") } }
        return "${t.optString("source")}|${t.optString("dramaId")}|$cid"
    }

    @Synchronized fun list(): JSONArray {
        val arr = JSONArray()
        items.values.sortedByDescending { it.optLong("addedAt", 0L) }.forEach { t ->
            val copy = JSONObject(t.toString())
            val id = copy.getString("id")
            val f = outputFile(id, copy)
            if (copy.optString("status") == "completed" && f != null && f.isFile) {
                copy.put("localUrl", proxy.cacheUrl("mc_$id", f.name))
                copy.put("bytes", f.length())
            }
            val coverF = File(folder(id), "cover.jpg")
            copy.optJSONObject("drama")?.let { d ->
                if (coverF.isFile) d.put("localCover", proxy.cacheUrl("mc_$id", "cover.jpg"))
            }
            if (copy.optString("mediaType") == "comic" && copy.optString("status") == "completed") {
                try {
                    val metaF = File(folder(id), "pages.json")
                    if (metaF.isFile) {
                        val meta = org.json.JSONObject(metaF.readText(Charsets.UTF_8))
                        val files = meta.optJSONArray("images")
                        if (files != null && files.length() > 0) {
                            copy.put("pagesCount", files.length())
                            copy.put("localPreview", proxy.cacheUrl("mc_$id", files.optString(0)))
                        }
                    }
                } catch (_: Throwable) {}
            }
            copy.put("isMcache", true)
            arr.put(copy)
        }
        return arr
    }

    private fun outputFile(id: String, t: JSONObject): File? {
        val dir = folder(id)
        return when (mediaTypeOf(t)) {
            "novel" -> File(dir, "chapter.json").takeIf { it.isFile }
            "comic" -> File(dir, "pages.json").takeIf { it.isFile }
            else -> {
                val meta = File(dir, "file.json")
                if (meta.isFile) {
                    val fn = runCatching { JSONObject(meta.readText(Charsets.UTF_8)).optString("name") }.getOrDefault("")
                    if (fn.isNotBlank()) File(dir, fn).takeIf { it.isFile } else dir.listFiles()?.firstOrNull { it.isFile && it.name.startsWith("media.") && !it.name.endsWith(".part") }
                } else dir.listFiles()?.firstOrNull { it.isFile && it.name.startsWith("media.") && !it.name.endsWith(".part") }
            }
        }
    }

    fun openCached(rawId: String, name: String): RandomAccessFile? {
        if (!name.matches(Regex("^[A-Za-z0-9_.-]+$")) || name.contains("..")) return null
        val id = rawId.removePrefix("mc_")
        val dir = folder(id)
        if (!dir.isDirectory) return null
        val f = File(dir, name)
        if (!f.isFile || f.canonicalFile.parentFile != dir.canonicalFile) return null
        return runCatching { RandomAccessFile(f, "r") }.getOrNull()
    }

    @Synchronized fun add(p: JSONObject): JSONObject {
        val mediaType = p.optString("mediaType").lowercase().ifBlank {
            val d = p.optJSONObject("drama") ?: JSONObject()
            if (d.optBoolean("isComic")) "comic" else if (d.optBoolean("isNovel")) "novel" else "music"
        }.let { if (it in MEDIA_TYPES) it else "music" }
        val source = p.optString("source")
        val drama = p.optJSONObject("drama") ?: error("缺少作品信息")
        val chs = p.optJSONArray("chapters") ?: JSONArray()
        require(source.isNotBlank() && chs.length() > 0) { "缓存参数不完整" }
        val explicitColl = p.optString("collectionId")
        val collId = collectionKeyOf(mediaType, source, drama, explicitColl)
        val collTitle = drama.optString("title", drama.optString("name")).ifBlank { "离线合集" }
        val dramaId = drama.optString("id").ifBlank { drama.optString("sourceId") }
        val tvboxSite = p.optJSONObject("tvboxSite")
        val playLines = p.optJSONArray("playLines")
        val topReferer = p.optString("referer")
        val topImages = p.optJSONArray("images")
        var added = 0
        var skipped = 0
        val addedIds = JSONArray()
        val baseOrder = p.optInt("startIndex", 0)
        for (i in 0 until chs.length()) {
            val ch = chs.optJSONObject(i) ?: continue
            val cleanCh = JSONObject(ch.toString())
            // avoid persisting huge inline bodies in index
            if (cleanCh.optString("content").length > 20000) cleanCh.remove("content")
            val probe = JSONObject().put("source", source).put("dramaId", dramaId).put("chapter", cleanCh)
            val key = chapterKeyOf(probe)
            val dup = items.values.firstOrNull { chapterKeyOf(it) == key && it.optString("status") != "deleted" }
            if (dup != null && dup.optString("status") != "error") { skipped++; continue }
            val id = "mc" + UUID.randomUUID().toString().replace("-", "").take(20)
            val t = JSONObject()
                .put("id", id).put("key", key).put("isMcache", true).put("mediaType", mediaType)
                .put("source", source).put("drama", JSONObject(drama.toString())).put("dramaId", dramaId)
                .put("chapter", cleanCh).put("index", ch.optInt("currentEpisode", baseOrder + i + 1))
                .put("collectionId", collId).put("collectionTitle", collTitle)
                .put("status", "queued").put("progress", 0).put("bytes", 0L).put("total", 0L).put("speed", 0L)
                .put("addedAt", System.currentTimeMillis() + i).put("updatedAt", System.currentTimeMillis())
            if (tvboxSite != null) t.put("tvboxSite", JSONObject(tvboxSite.toString()))
            if (playLines != null) t.put("playLines", JSONArray(playLines.toString()))
            if (topReferer.isNotBlank()) t.put("referer", topReferer)
            if (topImages != null && topImages.length() > 0) t.put("images", JSONArray(topImages.toString()))
            items[id] = t
            folder(id).mkdirs()
            addedIds.put(id)
            added++
        }
        persistNow()
        schedule()
        return JSONObject().put("added", added).put("skipped", skipped).put("ids", addedIds)
    }

    @Synchronized fun action(p: JSONObject): Boolean {
        val act = p.optString("action").lowercase()
        val idsArr = p.optJSONArray("ids")
        val targets: List<String> = when {
            idsArr != null -> (0 until idsArr.length()).mapNotNull { idsArr.optString(it).removePrefix("mc_") }
            act.endsWith("all") -> items.keys.toList()
            else -> listOfNotNull(p.optString("id").takeIf { it.isNotBlank() }?.removePrefix("mc_"))
        }
        when (act) {
            "pause" -> targets.forEach { id -> items[id]?.let { if (it.optString("status") in listOf("queued", "downloading")) it.put("status", "paused").put("speed", 0L) } }
            "resume", "retry", "restart", "retryAll", "resumeAll" -> targets.forEach { id -> items[id]?.let { if (act.startsWith("retry") || it.optString("status") in listOf("paused", "error")) { it.put("status", "queued").remove("error"); } } }
            "pauseAll" -> items.values.forEach { if (it.optString("status") in listOf("queued", "downloading")) { it.put("status", "paused").put("speed", 0L) } }
            "resumeAll" -> items.values.forEach { if (it.optString("status") == "paused") it.put("status", "queued") }
            "delete", "deleteAll" -> {
                val toDel = if (act == "deleteAll" && idsArr == null) {
                    if (p.optString("mediaType").isNotBlank()) {
                        val mt = p.optString("mediaType")
                        items.values.filter { it.optString("status") !in listOf("queued", "downloading") || p.optBoolean("force", false) }.filter { mt == "all" || it.optString("mediaType") == mt }.map { it.getString("id") }
                    } else items.values.filter { it.optString("status") !in listOf("queued", "downloading") }.map { it.getString("id") }
                } else targets
                toDel.forEach { id -> items.remove(id); folder(id).deleteRecursively() }
            }
            else -> return false
        }
        persistNow()
        schedule()
        return true
    }

    private fun schedule() {
        if (closed) return
        val toRun = synchronized(this) {
            items.values.filter { it.optString("status") == "queued" }.sortedBy { it.optLong("addedAt", 0L) }.map { it.getString("id") }.filter { running.size < 3 || it !in running }.take(6)
        }
        for (id in toRun) {
            if (running.add(id)) {
                pool.execute {
                    try { processTask(id) } catch (_: Throwable) {} finally { running.remove(id) }
                }
            }
        }
    }

    private fun isStillRunning(id: String): Boolean = synchronized(this) { items[id]?.optString("status") == "downloading" }

    private fun updateTask(id: String, block: (JSONObject) -> Unit) {
        synchronized(this) {
            val t = items[id] ?: return
            block(t)
            t.put("updatedAt", System.currentTimeMillis())
        }
        persistThrottled()
    }

    private fun failTask(id: String, msg: String) {
        updateTask(id) { t -> if (t.optString("status") == "downloading") { t.put("status", "error").put("error", msg.take(200)).put("speed", 0L) } }
    }

    private fun completeTask(id: String) {
        updateTask(id) { t ->
            if (t.optString("status") == "downloading") {
                val f = outputFile(id, t)
                t.put("status", "completed").put("progress", 100).put("speed", 0L).put("bytes", f?.length() ?: t.optLong("bytes"))
            }
        }
        // best-effort cover download for offline thumbnails
        runCatching {
            val t = synchronized(this) { items[id]?.let { JSONObject(it.toString()) } } ?: return@runCatching
            val coverF = File(folder(id), "cover.jpg")
            if (!coverF.isFile) {
                val cu = t.optJSONObject("drama")?.optString("cover").orEmpty().ifBlank { t.optJSONObject("drama")?.optString("coverUrl").orEmpty() }
                if (cu.startsWith("http")) fetchBytes(cu, t.optString("referer"), 12000)?.let { if (it.size in 64..8 * 1024 * 1024) coverF.writeBytes(it) }
            }
            if (isStillCompleted(id)) persistNow()
        }
    }
    private fun isStillCompleted(id: String): Boolean = synchronized(this) { items[id]?.optString("status") == "completed" }

    private fun processTask(id: String) {
        updateTask(id) { if (it.optString("status") == "queued") { it.put("status", "downloading").remove("error"); it.put("progress", if (it.optLong("bytes") > 0) it.optInt("progress") else 2) } }
        val t = synchronized(this) { items[id]?.let { JSONObject(it.toString()) } } ?: return
        if (t.optString("status") != "downloading") return
        try {
            when (mediaTypeOf(t)) {
                "novel" -> processNovel(id, t)
                "comic" -> processComic(id, t)
                else -> processBinary(id, t)
            }
        } catch (e: Throwable) {
            failTask(id, e.message ?: e.javaClass.simpleName)
        }
    }

    private fun novelContentResolve(t: JSONObject): JSONObject {
        val source = t.getString("source")
        val ch = t.getJSONObject("chapter")
        val embedded = ch.optString("content").ifBlank { ch.optString("text") }
        if (embedded.isNotBlank() && embedded.length > 20) return JSONObject().put("content", embedded).put("title", ch.optString("title"))
        val chObj = JSONObject(ch.toString())
        if (chObj.optString("url").isBlank() && chObj.optString("chapterUrl").isNotBlank()) chObj.put("url", chObj.optString("chapterUrl"))
        val args = JSONArray().put(chObj)
        for (fn in listOf("readChapter", "chapterContent")) {
            val r = runCatching { runtime.callResult(source, fn, args) }.getOrNull()
            val obj = normalizeNovelObj(r)
            if (obj != null && obj.optString("content").isNotBlank()) return obj
        }
        val r3 = runCatching { runtime.callResult(source, "resolveMedia", JSONArray().put(JSONObject().put("source", source).put("chapter", chObj).put("dramaId", t.optString("dramaId")))) }.getOrNull()
        val obj3 = normalizeNovelObj(r3)
        if (obj3 != null && obj3.optString("content").isNotBlank()) return obj3
        if (source.startsWith("tvbox:")) {
            val sp = buildTvboxCallParams(t, "detail", JSONArray().put(ch.optString("url", ch.optString("chapterUrl"))))
            if (sp != null) {
                val r = runCatching { tvboxEngine.call(sp) as? JSONObject }.getOrNull()
                val list = r?.optJSONArray("list")
                val v = if (list != null && list.length() > 0) list.optJSONObject(0) else null
                val txt = v?.optString("vod_content").orEmpty()
                if (txt.isNotBlank()) return JSONObject().put("content", txt)
            }
        }
        val res = runCatching { runtime.callResult(source, "resolveMedia", JSONArray().put(JSONObject().put("source", source).put("chapter", chObj).put("dramaId", t.optString("dramaId")))) }.getOrNull()
        val obj = normalizeNovelObj(res)
        if (obj != null && obj.optString("content").isNotBlank()) return obj
        throw RuntimeException("未解析到正文内容")
    }

    private fun normalizeNovelObj(r: Any?): JSONObject? {
        if (r == null) return null
        var o: JSONObject = when (r) {
            is JSONObject -> r
            is String -> runCatching { JSONObject(r) }.getOrNull() ?: return JSONObject().put("content", r)
            else -> return null
        }
        if (o.optJSONObject("data") != null && (o.optJSONObject("data").has("content") || o.optJSONObject("data").has("paragraphs"))) o = o.optJSONObject("data")!!
        var text = o.optString("content").ifBlank { o.optString("text") }
        val paras = o.optJSONArray("paragraphs")
        if (text.isBlank() && paras != null) {
            val sb = StringBuilder()
            for (i in 0 until paras.length()) { if (i > 0) sb.append("\n"); sb.append(paras.optString(i)) }
            text = sb.toString()
        }
        return if (text.isNotBlank()) JSONObject().put("content", text).put("title", o.optString("title")) else null
    }

    private fun processNovel(id: String, t: JSONObject) {
        updateTask(id) { it.put("progress", 15) }
        val obj = novelContentResolve(t)
        val out = File(folder(id), "chapter.json")
        obj.put("cachedAt", System.currentTimeMillis())
        out.writeText(obj.toString(), Charsets.UTF_8)
        updateTask(id) { it.put("bytes", out.length()) }
        completeTask(id)
    }

    private fun extractImages(r: Any?): Pair<List<String>, String>? {
        var list: JSONArray? = null
        var referer = ""
        if (r is JSONArray) list = r
        else if (r is JSONObject) {
            list = r.optJSONArray("images") ?: r.optJSONArray("pages") ?: r.optJSONArray("list") ?: r.optJSONArray("urls")
            referer = r.optString("referer").ifBlank { r.optString("ref") }
            r.optJSONObject("headers")?.optString("Referer")?.let { if (it.isNotBlank()) referer = it }
        } else if (r is String && r.trim().startsWith("{")) {
            return extractImages(runCatching { JSONObject(r) }.getOrNull())
        }
        val out = ArrayList<String>()
        if (list != null) {
            for (i in 0 until list.length()) {
                val u = when (val v = list.opt(i)) {
                    is String -> v
                    is JSONObject -> v.optString("url").ifBlank { v.optString("src") }
                    else -> ""
                }.trim()
                if (u.startsWith("//")) out.add("https:$u") else if (u.startsWith("http")) out.add(u)
            }
        }
        return if (out.isEmpty()) null else Pair(out, referer)
    }

    private fun processComic(id: String, t: JSONObject) {
        var images = t.optJSONArray("images")
        var referer = t.optString("referer").ifBlank { t.optJSONObject("chapter")?.optString("referer").orEmpty() }
        var found: Pair<List<String>, String>? = null
        if (images == null || images.length() == 0) {
            val source = t.getString("source")
            val ch = t.getJSONObject("chapter")
            val chUrl = ch.optString("url").ifBlank { ch.optString("chapterUrl").ifBlank { ch.optString("id") } }
            val r1 = runCatching { runtime.callResult(source, "comicPages", JSONArray().put(chUrl)) }.getOrNull()
            found = extractImages(r1)
            if (found == null) {
                val r2 = runCatching { runtime.comicPagesFallback(source, chUrl) }.getOrNull()
                found = extractImages(r2)
            }
        } else {
            found = extractImages(images)
        }
        if (found == null && images != null) found = extractImages(images)
        if (found == null || found.first.isEmpty()) throw RuntimeException("未解析到漫画图片地址")
        val urls = found.first
        if (found.second.isNotBlank()) referer = found.second
        val dir = folder(id)
        val totalCount = urls.size
        val savedFiles = JSONArray()
        var totalBytes = 0L
        for ((idx, u) in urls.withIndex()) {
            if (!isStillRunning(id)) return
            var existing = File(dir, String.format("p_%04d.jpg", idx + 1)).takeIf { it.isFile && it.length() > 128 }
            if (existing == null) {
                val ext = extFromUrl(u, "", isImage = true)
                val target = File(dir, String.format("p_%04d.%s", idx + 1, ext))
                updateTask(id) { it.put("progress", (idx * 92 / totalCount) + 4).put("error", "") }
                downloadWithResume(id, u, target, referer) { p -> updateTask(id) { tt -> if (tt.optString("status") == "downloading") tt.put("progress", minOf(96, (idx * 92 / totalCount) + (p * 92 / (100 * totalCount)))).put("currentFile", idx + 1) } }
                existing = target
            }
            totalBytes += existing.length()
            savedFiles.put(existing.name)
            if (idx % 3 == 0) persistNow()
        }
        val manifest = JSONObject().put("images", savedFiles).put("count", savedFiles.length()).put("referer", referer)
        File(dir, "pages.json").writeText(manifest.toString(), Charsets.UTF_8)
        updateTask(id) { it.put("bytes", totalBytes).put("total", totalBytes) }
        completeTask(id)
    }

    private fun fetchBytes(url: String, referer: String, timeoutMs: Int = 15000): ByteArray? {
        val req = Request.Builder().url(url).header("User-Agent", Http.DEFAULT_UA).apply { if (referer.isNotBlank()) header("Referer", referer) }.build()
        val c = client.newBuilder().callTimeout(timeoutMs.toLong(), TimeUnit.MILLISECONDS).build().newCall(req)
        return c.execute().use { resp -> if (!resp.isSuccessful) null else resp.body?.bytes() }
    }

    private fun resolveMusicOrImage(t: JSONObject): Pair<String, Map<String, String>> {
        val source = t.getString("source")
        val ch = t.getJSONObject("chapter")
        val drama = t.getJSONObject("drama")
        val headers = HashMap<String, String>()
        val pre = t.optString("directUrl").ifBlank { ch.optString("playUrl").ifBlank { ch.optString("mediaUrl") } }
        if (pre.startsWith("http")) return pre to headers

        if (source.startsWith("tvbox:") && (t.has("tvboxSite") || t.has("playLines"))) {
            val site = t.optJSONObject("tvboxSite")
            val kind = site?.optString("kind", "jar") ?: "jar"
            val lines = t.optJSONArray("playLines")
            var flag = ch.optString("flag").ifBlank { "播放" }
            var epUrl = ch.optString("tvboxUrl").ifBlank { ch.optString("playPage") }
            if (lines != null && lines.length() > 0) {
                val li = ch.optInt("tvboxLine", 0).coerceIn(0, lines.length() - 1)
                val line = lines.optJSONObject(li)
                if (line != null) {
                    flag = line.optString("name", line.optString("flag", flag))
                    val eps = line.optJSONArray("episodes")
                    if (eps != null && eps.length() > 0) {
                        val ei = ch.optInt("tvboxEp", ch.optInt("currentEpisode", 1) - 1).coerceIn(0, eps.length() - 1)
                        epUrl = eps.optJSONObject(ei)?.optString("url").orEmpty()
                    }
                }
            }
            val cp: JSONObject? = when (kind) {
                "js" -> buildTvboxJsParams(t, "play", JSONArray().put(flag).put(epUrl).put(JSONArray()))
                "cms" -> null
                else -> buildTvboxCallParams(t, "play", JSONArray().put(flag).put(epUrl).put(JSONArray()))
            }
            if (cp != null) {
                val r = runCatching { if (kind == "js") tvboxEngine.jsCall(cp) else tvboxEngine.call(cp) }.getOrNull()
                    ?: if (kind == "js" || site == null) null else null
                val ju = extractUrlFromAny(r)
                if (!ju.isNullOrBlank() && !ju.startsWith("Parse")) {
                    if (r is JSONObject) r.optJSONObject("headers")?.let { h -> for (k in h.keys()) headers[k] = h.optString(k) }
                    return Pair(ju, headers)
                }
            }
            // cms / js fallback via jsCall for kind js
            if (site != null && kind == "js") {
                val jp = buildTvboxJsParams(t, "play", JSONArray().put(flag).put(epUrl).put(JSONArray()))
                val r2 = runCatching { tvboxEngine.jsCall(jp) }.getOrNull()
                val ju2 = extractUrlFromAny(r2)
                if (!ju2.isNullOrBlank()) return Pair(ju2, headers)
            }
            if (epUrl.startsWith("http")) return epUrl to headers
        }

        val task = JSONObject().put("source", source).put("dramaId", drama.optString("id")).put("dramaTitle", drama.optString("title", drama.optString("name")))
            .put("chapter", ch).put("index", ch.optInt("currentEpisode", 1)).put("downloadQuality", 0)
        val base = runCatching { runtime.callResult(source, "resolveMedia", JSONArray().put(task)) as? JSONObject }.getOrNull()
        val url = extractUrlFromAny(base)
        if (base != null) {
            base.optJSONObject("headers")?.let { h -> for (k in h.keys()) headers[k] = h.optString(k) }
            listOf("userAgent" to "User-Agent", "cookie" to "Cookie", "referer" to "Referer").forEach { (k, h) -> base.optString(k).takeIf { it.isNotBlank() }?.let { headers[h] = it } }
        }
        if (!url.isNullOrBlank()) return Pair(url, headers)
        // last resort: chapter.url if http
        val cu = ch.optString("url")
        if (cu.startsWith("http")) return Pair(cu, headers)
        throw RuntimeException("未能解析到可缓存的音源地址")
    }

    private fun extractUrlFromAny(r: Any?): String? {
        if (r is String && r.startsWith("http")) return r
        if (r is JSONObject) {
            val u = r.optString("url").ifBlank { r.optString("playUrl") }
            if (u.startsWith("http")) return u
            val vs = r.optJSONArray("variants")
            if (vs != null) for (i in 0 until vs.length()) { val v = extractUrlFromAny(vs.opt(i)); if (!v.isNullOrBlank()) return v }
            r.optJSONObject("data")?.let { val v = extractUrlFromAny(it); if (!v.isNullOrBlank()) return v }
        }
        return null
    }

    private fun buildTvboxCallParams(t: JSONObject, action: String, args: JSONArray): JSONObject? {
        val site = t.optJSONObject("tvboxSite") ?: return null
        val api = site.optString("api").ifBlank { t.optString("api") }
        if (api.isBlank()) return null
        var ext = site.opt("extRaw") ?: site.opt("ext") ?: ""
        val extStr = when (ext) { null, JSONObject.NULL -> "" else -> ext.toString() }
        val cachedText = site.optString("extText", "").trim()
        val useExt = if (cachedText.isNotEmpty() && (api.contains("xbpq", true) || cachedText.startsWith("{") || cachedText.startsWith("["))) cachedText else extStr
        val jar = site.optString("jarUrl").ifBlank { site.optString("rootSpider", "") }
        return JSONObject().put("api", api).put("siteKey", site.optString("key").ifBlank { api }).put("siteName", site.optString("name", ""))
            .put("spider", site.optString("rootSpider", "")).put("jarUrl", jar).put("kind", site.optString("kind", "jar")).put("type", site.optInt("type", 3))
            .put("ext", useExt).apply { site.optJSONObject("header")?.let { put("header", it) } }
            .put("action", action).put("args", args).put("timeoutMs", 30000L)
    }

    private fun buildTvboxJsParams(t: JSONObject, action: String, args: JSONArray): JSONObject {
        val site = t.optJSONObject("tvboxSite") ?: JSONObject()
        return JSONObject().put("jsFile", site.optString("jsFile")).put("coreFile", site.optString("coreFile"))
            .put("extFile", site.optString("extFile")).put("extText", site.optString("extText")).put("extUrl", site.optString("extUrl"))
            .put("siteKey", (site.optString("linkId") + ":" + site.optInt("idx") + ":" + site.optString("key").ifBlank { site.optString("api") }))
            .put("action", action).put("args", args)
    }

    private fun processBinary(id: String, t: JSONObject) {
        val isImage = mediaTypeOf(t) == "image"
        val (u0, headers) = resolveMusicOrImage(t)
        var u = u0
        if (u.startsWith("//")) u = "https:$u"
        val referer = headers["Referer"] ?: headers["referer"] ?: t.optString("referer").ifBlank { t.optJSONObject("chapter")?.optString("referer").orEmpty() }
        updateTask(id) { it.put("progress", 4) }
        // Probe extension with a tiny ranged GET or HEAD? DownloadWithResume resolves ext from first response headers.
        val tmpGuess = File(folder(id), "media.probe.part")
        val extHolder = arrayOf("mp3")
        val targetHolder = arrayOf<File?>(null)
        // First attempt using ext from URL, refined from Content-Type inside downloadWithResume via name hint callback.
        val initExt = extFromUrl(u, headers["Content-Type"] ?: "", isImage)
        extHolder[0] = initExt
        val part = File(folder(id), "media.$initExt.part")
        downloadWithResume(id, u, part, referer, headers, true, isImage) { pct -> updateTask(id) { tt -> if (tt.optString("status") == "downloading") tt.put("progress", pct) } }
        if (!isStillRunning(id)) return
        // Rename whichever refined .part file we finished writing into its final non-.part name.
        val dir = folder(id)
        val finishedPart = dir.listFiles { f -> f.isFile && f.name.startsWith("media.") && f.name.endsWith(".part") }?.firstOrNull()
        val finalFile = when {
            finishedPart != null -> File(dir, finishedPart.name.removeSuffix(".part")).also { if (it.exists()) it.delete(); finishedPart.renameTo(it) }
            else -> File(dir, "media.$initExt")
        }
        updateTask(id) { it.put("bytes", finalFile.length()).put("total", finalFile.length()) }
        completeTask(id)
    }

    private fun downloadWithResume(
        id: String, url: String, targetOrPart: File, referer: String,
        extraHeaders: Map<String, String> = emptyMap(), adjustPartName: Boolean = false,
        isImage: Boolean = false, onProgress: (Int) -> Unit
    ) {
        val part = if (targetOrPart.name.endsWith(".part")) targetOrPart else File(targetOrPart.absolutePath + ".part")
        var downloaded = if (part.isFile) part.length() else 0L
        val b = Request.Builder().url(url).header("User-Agent", Http.DEFAULT_UA)
        extraHeaders.forEach { (k, v) -> if (v.isNotBlank()) b.header(k, v) }
        if (referer.isNotBlank() && !extraHeaders.containsKey("Referer")) b.header("Referer", referer)
        if (downloaded > 0L) b.header("Range", "bytes=$downloaded-")
        val call = client.newCall(b.build())
        call.execute().use { resp ->
            if (!isStillRunning(id)) { call.cancel(); return }
            if (resp.code == 416) { part.delete(); downloaded = 0L }
            else if (!resp.isSuccessful) throw RuntimeException("HTTP " + resp.code)
            if (downloaded > 0 && resp.code != 206) { part.delete(); downloaded = 0L }
            val body = resp.body ?: throw RuntimeException("空响应")
            val contentLen = body.contentLength()
            val total = if (contentLen > 0) contentLen + downloaded else 0L
            // refine extension based on mime when adjustPartName
            var actualPart = part
            if (adjustPartName) {
                val realExt = extFromUrl(url, body.contentType()?.toString() ?: "", isImage)
                val wanted = File(part.parentFile, "media.$realExt.part")
                if (wanted != part) { actualPart = wanted; part.renameTo(wanted) }
                downloaded = if (actualPart.isFile) actualPart.length() else 0L
            }
            body.byteStream().use { ins ->
                RandomAccessFile(actualPart, "rw").use { raf ->
                    raf.seek(downloaded)
                    val buf = ByteArray(64 * 1024)
                    var lastTick = System.currentTimeMillis()
                    var lastBytes = downloaded
                    while (true) {
                        if (!isStillRunning(id)) { call.cancel(); return }
                        val n = ins.read(buf)
                        if (n < 0) break
                        raf.write(buf, 0, n)
                        downloaded += n
                        val now = System.currentTimeMillis()
                        if (now - lastTick >= 500) {
                            val speed = (downloaded - lastBytes) * 1000 / maxOf(1L, now - lastTick)
                            val pct = if (total > 0) (downloaded * 100 / total).toInt().coerceIn(1, 99) else 10
                            onProgress(pct)
                            synchronized(this) { items[id]?.put("bytes", downloaded)?.put("total", total)?.put("speed", speed) }
                            lastTick = now; lastBytes = downloaded
                        }
                    }
                }
            }
            if (total > 0 && downloaded < total && contentLen >= 0) throw RuntimeException("下载未完成，已保留进度可继续")
        }
        if (!targetOrPart.name.endsWith(".part")) {
            if (targetOrPart.exists()) targetOrPart.delete()
            part.renameTo(targetOrPart)
        }
    }

    fun novelChapter(p: JSONObject): JSONObject {
        val id = p.getString("id").removePrefix("mc_")
        val f = File(folder(id), "chapter.json")
        require(f.isFile) { "该章节尚未缓存完成" }
        val o = JSONObject(f.readText(Charsets.UTF_8))
        val content = o.optString("content")
        o.put("paragraphs", content.split(Regex("\\n+")).map { it.trim() }.filter { it.isNotEmpty() }.let { arr -> JSONArray().apply { arr.forEach { put(it) } } })
        return o
    }

    fun comicPages(p: JSONObject): JSONObject {
        val id = p.getString("id").removePrefix("mc_")
        val f = File(folder(id), "pages.json")
        require(f.isFile) { "该漫画章节尚未缓存完成" }
        val o = JSONObject(f.readText(Charsets.UTF_8))
        val arr = o.optJSONArray("images") ?: JSONArray()
        val urls = JSONArray()
        for (i in 0 until arr.length()) urls.put(proxy.cacheUrl("mc_$id", arr.getString(i)))
        return JSONObject().put("images", urls).put("count", urls.length()).put("local", true)
    }

    fun matchStatus(p: JSONObject): JSONObject {
        val source = p.optString("source")
        val dramaId = p.optString("dramaId")
        val mediaType = p.optString("mediaType")
        val out = JSONObject()
        synchronized(this) {
            items.values.forEach { t ->
                if (source.isNotBlank() && t.optString("source") != source) return@forEach
                if (dramaId.isNotBlank() && t.optString("dramaId") != dramaId && t.optString("dramaId").substringAfterLast(':') != dramaId.substringAfterLast(':')) return@forEach
                if (mediaType.isNotBlank() && t.optString("mediaType") != mediaType) return@forEach
                val c = t.optJSONObject("chapter") ?: JSONObject()
                val k = c.optString("id").ifBlank { c.optString("chapterUrl").ifBlank { c.optString("url") } }
                out.put(k, JSONObject().put("id", t.getString("id")).put("status", t.optString("status")).put("progress", t.optInt("progress", 0)))
            }
        }
        return out
    }
}
