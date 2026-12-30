package com.umovie.core

import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.RandomAccessFile
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/**
 * Plugin Center backend: remote catalog (youmu_plugin.json), resumable downloads with
 * pause/resume/cancel, version-based update detection, exclusive Hongguo merge-install,
 * local ZIP import, and active plugin (source takeover) management.
 * Never returns raw JSON/catalog URLs to the UI.
 */
class PluginCenterManager(
    private val store: Store,
    private val modules: ModuleStore,
    private val bridge: HongguoBridgeManager,
    private val onEvent: (String, JSONObject) -> Unit
) {
    companion object {
        const val CATALOG_URL = "https://pub-eb04bc07615c478999ef6ea4cc366e3b.r2.dev/json/%E4%BC%98%E5%B9%95/youmu_plugin.json"
    }

    private data class DownloadTask(
        val key: String,
        val title: String,
        val url: String,
        val remoteVersion: String,
        @Volatile var status: String = "queued", // queued, downloading, paused, cancelled, installing, done, error
        @Volatile var downloaded: Long = 0L,
        @Volatile var total: Long = -1L,
        @Volatile var speedBps: Double = 0.0,
        @Volatile var error: String = "",
        @Volatile var pauseRequested: Boolean = false,
        @Volatile var cancelRequested: Boolean = false,
        @Volatile var activeStream: java.io.InputStream? = null,
        @Volatile var autoActivate: Boolean = true
    ) {
        fun toJson(): JSONObject = JSONObject()
            .put("status", status).put("downloaded", downloaded).put("total", total)
            .put("speedBps", speedBps.toLong())
            .put("progress", if (total > 0) ((downloaded * 1000L / total) / 10.0) else -1.0)
            .put("error", error)
    }

    private val rootDir = File(store.dir, "plugin-center").apply { mkdirs() }
    private val dlDir = File(rootDir, "downloads").apply { mkdirs() }
    private val stateFile = File(rootDir, "state.json")
    private val catalogCacheFile = File(rootDir, "catalog-cache.json")
    private val pool = Executors.newCachedThreadPool { r -> Thread(r, "plugin-center-dl").apply { isDaemon = true } }
    private val lock = Any()
    private val tasks = ConcurrentHashMap<String, DownloadTask>()
    private val lastCatalog = ConcurrentHashMap<String, JSONObject>() // key -> raw catalog item (keeps url privately)

        fun state(): JSONObject = runCatching { if (stateFile.isFile) JSONObject(stateFile.readText(Charsets.UTF_8)) else JSONObject() }.getOrDefault(JSONObject())

    fun localPluginIds(): List<String> {
        val ids = LinkedHashSet<String>()
        runCatching {
            val im = state().optJSONObject("installedByKey") ?: return@runCatching
            val ks = im.keys()
            while (ks.hasNext()) {
                val k = ks.next()
                val rec = im.optJSONObject(k) ?: continue
                if (rec.optString("url").startsWith("local://")) {
                    val mid = rec.optString("moduleId").trim()
                    if (mid.isNotEmpty() && modules.manifest(mid) != null) ids.add(mid)
                }
            }
        }
        return ids.toList()
    }
    private fun saveState(s: JSONObject) {
        try { stateFile.writeText(s.toString(), Charsets.UTF_8) } catch (_: Throwable) {}
    }

    private fun shaKey(text: String): String {
        val bytes = MessageDigest.getInstance("SHA-256").digest(text.toByteArray(Charsets.UTF_8))
        return bytes.take(12).joinToString("") { "%02x".format(it) }
    }

    private fun isHongguoItem(item: JSONObject): Boolean {
        val t = item.optString("title")
        val u = item.optString("url").lowercase()
        return t.contains("红果") || u.contains("hongguo")
    }

    private fun isEnabledModule(id: String): Boolean {
        return runCatching { store.obj("modules-meta.json").optJSONObject("enabled")?.optBoolean(id, true) ?: true }.getOrDefault(true)
    }

    private fun installedMapForKey(key: String, item: JSONObject): Pair<String, JSONObject?> {
        val st = state().optJSONObject("installedByKey")?.optJSONObject(key)
        val explicitMid = st?.optString("moduleId", "") ?: ""
        if (explicitMid.isNotBlank() && modules.manifest(explicitMid) != null) return explicitMid to st
        // Only recognise Hongguo modules that are our exclusive adapter (never legacy module-library scripts).
        if (isHongguoItem(item) && isExclusiveHongguoInstalled()) {
            val mf = modules.manifest("hongguo")!!
            return "hongguo" to JSONObject().put("moduleId", "hongguo").put("version", mf.optString("version", "1.0.0")).put("title", "红果短剧")
        }
        return "" to st
    }


    private val bizTypeCache = ConcurrentHashMap<String, Pair<Long, String>>()

    private fun normalizeBizType(raw: String): String {
        val t = raw.trim()
        if (t.isEmpty()) return ""
        return when (t.lowercase()) {
            "小说", "novel", "book", "fiction", "text" -> "小说"
            "漫画", "comic", "manga", "manhua" -> "漫画"
            "直播", "live" -> "直播"
            "视频", "影视", "短剧", "video", "movie", "drama", "film" -> "视频"
            "音乐", "music", "song", "audio_music" -> "音乐"
            "听书", "有声", "有声书", "audiobook", "audio_book" -> "听书"
            else -> if (t.length <= 20 && t.none { it.isWhitespace() || it.isISOControl() }) t else ""
        }
    }

    private fun catalogRawItems(): List<JSONObject> {
        val out = ArrayList<JSONObject>()
        val seen = HashSet<String>()
        for (v in lastCatalog.values) {
            val u = v.optString("url")
            if (seen.add(u)) out.add(v)
        }
        runCatching {
            if (catalogCacheFile.isFile) {
                val root = JSONObject(catalogCacheFile.readText(Charsets.UTF_8))
                val arr = root.optJSONArray("pluginList") ?: root.optJSONArray("plugins") ?: JSONArray()
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val u = o.optString("url")
                    if (seen.add(u)) out.add(o)
                }
            }
        }
        return out
    }

    private fun matchCatalogType(title: String, moduleId: String, mainJs: String): String {
        val cleanTitle = title.trim()
        if (cleanTitle.isEmpty() && moduleId.isEmpty()) return ""
        for (item in catalogRawItems()) {
            val bt = normalizeBizType(item.optString("type"))
            if (bt.isEmpty()) continue
            val t = item.optString("title").trim()
            val u = item.optString("url")
            if (cleanTitle.isNotBlank() && (t == cleanTitle || (cleanTitle.length >= 4 && (t.contains(cleanTitle) || cleanTitle.contains(t))))) return bt
            if (moduleId.length >= 5 && (u.contains("/$moduleId-", ignoreCase = true) || u.contains("$moduleId-", ignoreCase = true))) return bt
        }
        return ""
    }

    fun recordModuleType(moduleId: String, type: String) {
        val mid = moduleId.trim()
        val bt = normalizeBizType(type)
        if (mid.isEmpty() || bt.isEmpty()) return
        val st = state()
        val tbm = st.optJSONObject("typeByModule") ?: JSONObject()
        tbm.put(mid, bt)
        st.put("typeByModule", tbm)
        saveState(st)
        bizTypeCache[mid] = (System.currentTimeMillis() to bt)
    }

    fun bizTypeForModule(moduleId: String): String {
        val mid = moduleId.trim()
        if (mid.isEmpty()) return ""
        val cached = bizTypeCache[mid]
        if (cached != null && System.currentTimeMillis() - cached.first < 90_000L) return cached.second
        var result = ""
        val st = state()
        result = normalizeBizType(st.optJSONObject("typeByModule")?.optString(mid) ?: "")
        if (result.isEmpty()) {
            val im = st.optJSONObject("installedByKey")
            if (im != null) {
                val it = im.keys()
                while (it.hasNext() && result.isEmpty()) {
                    val k = it.next()
                    val rec = im.optJSONObject(k) ?: continue
                    if (rec.optString("moduleId") == mid) result = normalizeBizType(rec.optString("type"))
                }
            }
        }
        val mf = modules.manifest(mid)
        if (result.isEmpty() && mf != null) {
            if (mf.optBoolean("isNovel") || mf.optBoolean("novel")) result = "小说"
            else if (mf.optBoolean("isComic") || mf.optBoolean("comic")) result = "漫画"
            else {
                for (k in listOf("contentType", "bizType", "mediaType", "kind", "type")) {
                    result = normalizeBizType(mf.optString(k))
                    if (result.isNotEmpty()) break
                }
                if (result.isEmpty()) {
                    val cats = mf.optJSONArray("categories")
                    if (cats != null) {
                        for (i in 0 until cats.length()) {
                            val cs = cats.optString(i)
                            if (cs.contains("书库") || cs.contains("小说") || cs.contains("书城")) { result = "小说"; break }
                            if (cs.contains("漫画")) { result = "漫画"; break }
                        }
                    }
                    val caps = mf.optJSONArray("capabilities")
                    if (result.isEmpty() && caps != null) {
                        for (i in 0 until caps.length()) {
                            val cs = caps.optString(i).lowercase()
                            if (cs == "novel" || cs == "novelcontent" || cs == "readchapter" || cs == "chaptercontent") { result = "小说"; break }
                            if (cs == "comic" || cs == "comicpages") { result = "漫画"; break }
                        }
                    }
                    if (result.isEmpty()) {
                        val t = mf.optString("title").ifBlank { mf.optString("name") }
                        val desc = mf.optString("description").ifBlank { mf.optString("desc") }
                        when {
                            desc.contains("小说源") || t.contains("小说") || desc.contains("原生小说阅读") -> result = "小说"
                            t.contains("漫画") || desc.contains("漫画源") || desc.contains("原生漫画阅读") -> result = "漫画"
                        }
                    }
                }
            }
        }
        if (result.isEmpty()) {
            val title = mf?.optString("title")?.ifBlank { mf.optString("name") } ?: ""
            val mj = runCatching { modules.mainJs(mid) ?: "" }.getOrDefault("")
            result = matchCatalogType(title, mid, mj)
        }
        if (result.isEmpty()) {
            when (mid) {
                "xbiquwk", "diyibanzhu" -> result = "小说"
                "manhuaku", "kkwebtoon", "benzhu", "manhuahao" -> result = "漫画"
            }
        }
        bizTypeCache[mid] = (System.currentTimeMillis() to result)
        return result
    }

    fun moduleTypes(): JSONObject {
        val out = JSONObject()
        try {
            val tbm = state().optJSONObject("typeByModule")
            if (tbm != null) {
                val keys = tbm.keys()
                while (keys.hasNext()) { val k = keys.next(); out.put(k, tbm.optString(k)) }
            }
            val arr = modules.installed()
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val id = o.optString("id")
                if (id.isNotBlank() && (modules.manifest(id) != null)) {
                    val bt = bizTypeForModule(id)
                    if (bt.isNotEmpty()) out.put(id, bt)
                }
            }
        } catch (_: Throwable) {}
        return out
    }

    fun decorateDetail(res: Any?, source: String): Any? {
        val bt = bizTypeForModule(source)
        if (bt.isEmpty() || res !is JSONObject) return res
        val out = try { JSONObject(res.toString()) } catch (_: Throwable) { res }
        fun tag(o: JSONObject) {
            o.put("bizType", bt)
            when (bt) {
                "小说" -> { o.put("isNovel", true).put("contentType", "novel").put("type", "小说"); if (o.optString("typeName").isBlank()) o.put("typeName", "小说") }
                "漫画" -> { o.put("isComic", true).put("comic", true).put("contentType", "comic").put("type", "漫画"); if (o.optString("typeName").isBlank()) o.put("typeName", "漫画") }
                "直播" -> { o.put("isLive", true).put("contentType", "live").put("type", "直播") }
            }
        }
        tag(out)
        val d = out.optJSONObject("drama")
        if (d != null) {
            tag(d)
            if (d.optJSONArray("chapters") == null && out.optJSONArray("chapters") != null) d.put("chapters", out.optJSONArray("chapters"))
        }
        return out
    }

    @Volatile private var refreshScheduled = false

    fun list(force: Boolean): JSONObject {
        var root: JSONObject? = null
        var offline = false
        var lastError = ""
        if (!force) {
            val cachedFile = runCatching { if (catalogCacheFile.isFile) JSONObject(catalogCacheFile.readText(Charsets.UTF_8)) else null }.getOrNull()
            if (cachedFile != null) {
                root = cachedFile
                val age = System.currentTimeMillis() - catalogCacheFile.lastModified()
                if (age > 2 * 60 * 1000L) {
                    synchronized(this) {
                        if (!refreshScheduled && System.currentTimeMillis() - catalogCacheFile.lastModified() > 2 * 60 * 1000L) {
                            refreshScheduled = true
                            Thread {
                                try {
                                    Thread.sleep(50)
                                    val r = list(true)
                                    onEvent("pluginUpdatedList", r)
                                } catch (_: Throwable) {} finally { refreshScheduled = false }
                            }.apply { isDaemon = true }.start()
                        }
                    }
                }
            }
        }
        if (root == null) {
            try {
                val res = Http.request("GET", CATALOG_URL, mapOf("User-Agent" to "UYouMuPlayer/${AppTransfer.VERSION}"), null, 18000L, true, 8L * 1024 * 1024)
                if (res.status in 200..299) {
                    root = JSONObject(String(res.body, Charsets.UTF_8))
                    runCatching { catalogCacheFile.writeText(root.toString(), Charsets.UTF_8) }
                } else lastError = "插件目录加载失败 (HTTP ${res.status})"
            } catch (e: Throwable) {
                lastError = e.message ?: "网络连接失败"
            }
        }
        if (root == null) {
            root = runCatching { if (catalogCacheFile.isFile) JSONObject(catalogCacheFile.readText(Charsets.UTF_8)) else null }.getOrNull()
            offline = true
        }
        if (root == null) { root = JSONObject().put("title", "插件中心").put("pluginList", JSONArray()); offline = true }

        val rawList = root.optJSONArray("pluginList") ?: root.optJSONArray("plugins") ?: JSONArray()
        val arr = JSONArray()
        val seenMids = HashSet<String>()
        for (i in 0 until rawList.length()) {
            val raw = rawList.optJSONObject(i) ?: continue
            val url = raw.optString("url").trim()
            val title = raw.optString("title").ifBlank { "未命名插件" }
            val remoteVer = raw.optString("version").ifBlank { "1.0.0" }
            val key = shaKey(if (url.isNotBlank()) url else title)
            lastCatalog[key] = raw
            val (mid, rec) = installedMapForKey(key, raw)
            val installed = mid.isNotBlank() && modules.manifest(mid) != null
            if (installed) seenMids.add(mid)
            val localVer = if (installed) {
                if (mid == "hongguo") modules.manifest(mid)?.optString("version", "1.0.0") ?: "1.0.0"
                else (rec?.optString("version", "")?.takeIf { it.isNotBlank() } ?: modules.manifest(mid)?.optString("version", "0")) ?: "0"
            } else "0"
            val updateAvailable = installed && compareVer(remoteVer, localVer) > 0
            val needBridge = (installed && needsBridgeFor(mid)) || isHongguoItem(raw)
            val hasCustomUi = if (installed) {
                runCatching { PluginUiSupport.moduleDir(store, mid)?.let { d -> val mf = modules.manifest(mid); if (mf != null) PluginUiSupport.meta(d, mf, bizTypeForModule(mid)) != null else false } == true }.getOrDefault(false)
            } else raw.optBoolean("customUi", false)
            val card = JSONObject()
                .put("key", key)
                .put("customUi", hasCustomUi)
                .put("type", raw.optString("type").trim().ifEmpty { if (installed) bizTypeForModule(mid) else "" })
                .put("title", title)
                .put("desc", raw.optString("desc").ifBlank { "优幕专属视频源插件" })
                .put("version", remoteVer)
                .put("localVersion", localVer)
                .put("installed", installed)
                .put("enabled", installed && isEnabledModule(mid))
                .put("active", installed && store.settings().optString("activePluginId", "") == mid)
                .put("moduleId", mid)
                .put("icon", raw.optString("icon").ifBlank { raw.optString("logo") })
                .put("updateAvailable", updateAvailable)
                .put("exclusive", isHongguoItem(raw))
                .put("needsBridge", needBridge)
            val task = tasks[key]
            card.put("task", task?.toJson() ?: JSONObject().put("status", "idle").put("downloaded", 0).put("total", -1).put("speedBps", 0).put("progress", -1.0).put("error", ""))
            arr.put(card)
        }
        // Merge in locally imported plugins that do not exist in the remote catalog.
        val installedMap = state().optJSONObject("installedByKey")
        if (installedMap != null) {
            val bestByMid = LinkedHashMap<String, Pair<String, JSONObject>>()
            val kIter = installedMap.keys()
            while (kIter.hasNext()) {
                val k = kIter.next()
                val recObj = installedMap.optJSONObject(k) ?: continue
                val mId = recObj.optString("moduleId", "").trim()
                if (mId.isBlank() || seenMids.contains(mId)) continue
                if (modules.manifest(mId) == null) continue
                val prevPair = bestByMid[mId]
                if (prevPair == null || recObj.optLong("updatedAt", 0L) >= prevPair.second.optLong("updatedAt", 0L)) {
                    bestByMid[mId] = k to recObj
                }
            }
            bestByMid.forEach { (mId, pair) ->
                if (seenMids.contains(mId)) return@forEach
                val mfObj = modules.manifest(mId) ?: return@forEach
                seenMids.add(mId)
                val mVer = mfObj.optString("version", "1.0.0").ifBlank { "1.0.0" }
                val mTitle = mfObj.optString("title").ifBlank { mfObj.optString("name") }.ifBlank { pair.second.optString("title", mId) }.ifBlank { mId }
                val mDesc = mfObj.optString("desc").ifBlank { mfObj.optString("description") }.ifBlank { "本地导入插件" }
                val mIcon = mfObj.optString("icon").ifBlank { mfObj.optString("logo") }
                val caps = mfObj.optJSONArray("capabilities")
                val rawTypeLabel = mfObj.optString("type").trim()
                val typeLabelOk = rawTypeLabel.isNotBlank() && rawTypeLabel != "插件" && rawTypeLabel != "模块" && rawTypeLabel != "视频源"
                var mType = normalizeBizType(mfObj.optString("bizType"))
                    .ifEmpty { if (typeLabelOk) normalizeBizType(rawTypeLabel) else "" }
                    .ifEmpty { normalizeBizType(mfObj.optString("contentType")) }
                val customUiType = mfObj.optJSONObject("customUi")?.optString("type") ?: mfObj.optJSONObject("customUi")?.optString("bizType") ?: ""
                if (mType.isEmpty() && customUiType.isNotBlank()) mType = normalizeBizType(customUiType)
                if (mType.isEmpty() && pair.second.optString("type").isNotBlank()) mType = normalizeBizType(pair.second.optString("type"))
                if (mType.isEmpty()) mType = bizTypeForModule(mId)
                if (mType.isEmpty() && caps != null) {
                    for (ci in 0 until caps.length()) {
                        val cv = caps.optString(ci)
                        if (cv == "novel") { mType = "小说"; break }
                        if (cv == "comic") { mType = "漫画"; break }
                    }
                }
                arr.put(JSONObject()
                    .put("key", pair.first)
                    .put("type", mType)
                    .put("title", mTitle)
                    .put("desc", mDesc)
                    .put("version", mVer)
                    .put("localVersion", mVer)
                    .put("installed", true)
                    .put("enabled", isEnabledModule(mId))
                    .put("active", store.settings().optString("activePluginId", "") == mId)
                    .put("customUi", PluginUiSupport.moduleDir(store, mId)?.let { d -> PluginUiSupport.meta(d, mfObj, mType) != null } == true)
                    .put("uiBadge", if (PluginUiSupport.moduleDir(store, mId)?.let { d -> PluginUiSupport.meta(d, mfObj, mType) != null } == true) "UI 布局" else "")
                    .put("moduleId", mId)
                    .put("icon", mIcon)
                    .put("updateAvailable", false)
                    .put("exclusive", mId == "hongguo" || mfObj.optBoolean("youmuExclusive", false))
                    .put("localOnly", true)
                    .put("needsBridge", needsBridgeFor(mId))
                    .put("task", JSONObject().put("status", "idle").put("downloaded", 0).put("total", -1).put("speedBps", 0).put("progress", -1.0).put("error", "")))
            }
        }
        val typeSet = LinkedHashSet<String>()
        val remoteTl = root.optJSONArray("typeList")
        if (remoteTl != null) {
            for (ti in 0 until remoteTl.length()) {
                val tv = remoteTl.optString(ti).trim()
                if (tv.isNotEmpty()) typeSet.add(tv)
            }
        }
        val baseOrder = listOf("漫画", "视频", "直播", "小说", "音乐")
        for (b0 in baseOrder) typeSet.add(b0)
        // 合并插件声明的自定义/新类型（含本地导入插件类型），实现标签栏动态扩展（严格去重）
        runCatching {
            val extra = LinkedHashSet<String>()
            val stT = state()
            val tbm = stT.optJSONObject("typeByModule")
            if (tbm != null) {
                val ks = tbm.keys()
                while (ks.hasNext()) { val k = ks.next(); val v = normalizeBizType(tbm.optString(k)); if (v.isNotEmpty()) extra.add(v) }
            }
            val im = stT.optJSONObject("installedByKey")
            if (im != null) {
                val ks2 = im.keys()
                while (ks2.hasNext()) {
                    val k = ks2.next(); val rec = im.optJSONObject(k) ?: continue
                    val v = normalizeBizType(rec.optString("type")).ifEmpty { bizTypeForModule(rec.optString("moduleId")) }
                    if (v.isNotEmpty()) extra.add(v)
                }
            }
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val bt = normalizeBizType(o.optString("bizType")).ifEmpty { normalizeBizType(o.optString("type")) }
                if (bt.isNotEmpty()) extra.add(bt)
            }
            for (e in extra) typeSet.add(e)
        }
        val typeListOut = JSONArray()
        for (t in typeSet) typeListOut.put(t)
        return JSONObject()
            .put("typeList", typeListOut)
            .put("title", root.optString("title").ifBlank { "插件中心" })
            .put("pluginSwitch", root.optBoolean("pluginSwitch", true))
            .put("offline", offline)
            .put("message", if (offline) "当前网络不可用，展示本地缓存目录" else "")
            .put("activePluginId", store.settings().optString("activePluginId", ""))
            .put("plugins", arr)
            .put("hasBridgePlugin", activePluginNeedsBridge() || (0 until arr.length()).any { arr.optJSONObject(it)?.optBoolean("installed", false) == true && arr.optJSONObject(it)?.optBoolean("needsBridge", false) == true })
            .put("bridge", bridge.stateJson())
    }

    private fun compareVer(a: String, b: String): Int = runCatching { ModuleStore.compareVersions(a, b) }.getOrElse {
        val pa = a.filter { it.isDigit() || it == '.' }.split('.').map { it.toIntOrNull() ?: 0 }
        val pb = b.filter { it.isDigit() || it == '.' }.split('.').map { it.toIntOrNull() ?: 0 }
        val n = maxOf(pa.size, pb.size)
        for (i in 0 until n) { val d = (pa.getOrElse(i) { 0 }) - (pb.getOrElse(i) { 0 }); if (d != 0) return@getOrElse d }
        0
    }

    /** Return installed plugins that are older than the remote catalog version (for global update popup). */
    fun updates(): JSONObject {
        val data = list(false)
        val list = JSONArray()
        val arr = data.optJSONArray("plugins") ?: JSONArray()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            if (o.optBoolean("updateAvailable")) list.put(o)
        }
        return JSONObject().put("updates", list).put("activePluginId", data.optString("activePluginId"))
    }

    fun download(key: String, autoActivate: Boolean = true) {
        val raw = lastCatalog[key] ?: run {
            // Populate lastCatalog from a fresh fetch before starting download.
            list(true)
            lastCatalog[key] ?: throw IllegalStateException("插件信息不存在，请刷新插件中心后重试")
        }
        val url = raw.optString("url")
        require(url.isNotBlank()) { "该插件缺少下载地址" }
        val title = raw.optString("title").ifBlank { "插件" }
        val remoteVer = raw.optString("version").ifBlank { "1.0.0" }
        synchronized(lock) {
            val existing = tasks[key]
            if (existing != null && (existing.status == "downloading" || existing.status == "installing" || existing.status == "queued")) {
                return // already running
            }
            val part = File(dlDir, "$key.zip.part")
            if (existing != null && existing.status == "paused" && part.isFile) {
                existing.pauseRequested = false
                existing.cancelRequested = false
                existing.autoActivate = existing.autoActivate || autoActivate
                existing.status = "downloading"
                pool.execute { runDownload(existing, autoActivate = false, mergeCatalogRaw = raw) }
                return
            }
            val t = DownloadTask(key, title, url, remoteVer, status = "downloading", autoActivate = autoActivate)
            tasks[key] = t
            pool.execute { runDownload(t, autoActivate = autoActivate, mergeCatalogRaw = raw) }
        }
        emitTask(key)
    }

    fun pause(key: String) {
        val t = tasks[key] ?: return
        t.pauseRequested = true
        t.status = "paused"
        runCatching { t.activeStream?.close() }
        emitTask(key)
    }

    fun resume(key: String) {
        download(key, autoActivate = tasks[key]?.autoActivate ?: true)
    }

    fun cancel(key: String) {
        val t = tasks[key]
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
        tasks.remove(key)
        emitTask(key)
    }

    private fun emitTask(key: String) {
        val t = tasks[key]
        val obj = if (t != null) t.toJson() else JSONObject().put("status", "idle")
        obj.put("key", key)
        runCatching { onEvent("pluginDownload", obj) }
    }

    private fun runDownload(t: DownloadTask, autoActivate: Boolean, mergeCatalogRaw: JSONObject) {
        val part = File(dlDir, "${t.key}.zip.part")
        val finalZip = File(dlDir, "${t.key}.zip")
        var append = part.isFile && part.length() > 0L
        var conn: java.net.HttpURLConnection? = null
        try {
            var attempt = 0
            while (attempt < 2) {
                attempt++
                val startAt = if (append) part.length() else 0L
                t.downloaded = startAt
                t.status = "downloading"
                t.error = ""
                emitTask(t.key)
                conn = Compat.openConnection(t.url, 20000, 15000, mapOf(
                    "User-Agent" to "UYouMuPlayer/${AppTransfer.VERSION}",
                    "Accept-Encoding" to "identity",
                    "Range" to "bytes=$startAt-"
                ))
                val code = conn.responseCode
                if (code == 416) {
                    conn.disconnect()
                    if (part.isFile && part.length() > 0) break // already complete on disk
                    append = false
                    part.delete()
                    continue
                }
                if (code !in 200..299) throw IllegalStateException("下载失败 HTTP $code")
                val serverSupportsRange = (code == 206)
                if (startAt > 0 && !serverSupportsRange) {
                    append = false
                }
                val baseOffset = if (append) startAt else 0L
                val len = conn.contentLengthLong
                t.total = if (len > 0) baseOffset + len else -1L

                val modeAppend = append && startAt > 0
                conn.inputStream.use { input ->
                    t.activeStream = input
                    val raf = RandomAccessFile(part, "rw")
                    try {
                        raf.seek(if (modeAppend) startAt else 0L)
                        var count = if (modeAppend) startAt else 0L
                        val buf = ByteArray(16384)
                        var windowStart = System.currentTimeMillis()
                        var windowBytes = 0L
                        var lastEmit = windowStart
                        while (true) {
                            if (t.cancelRequested) throw DownloadCancelledException()
                            if (t.pauseRequested) throw DownloadPausedException()
                            val n = input.read(buf)
                            if (n < 0) break
                            raf.write(buf, 0, n)
                            count += n
                            windowBytes += n
                            t.downloaded = count
                            val now = System.currentTimeMillis()
                            val dt = now - windowStart
                            if (dt >= 400) {
                                val inst = windowBytes * 1000.0 / dt
                                t.speedBps = if (t.speedBps <= 0.0) inst else (t.speedBps * 0.45 + inst * 0.55)
                                windowStart = now; windowBytes = 0L
                            }
                            if (now - lastEmit >= 200) {
                                lastEmit = now
                                emitTask(t.key)
                            }
                        }
                    } finally {
                        runCatching { raf.close() }
                        t.activeStream = null
                    }
                }
                conn.disconnect(); conn = null
                break
            }

            if (t.cancelRequested) { t.status = "cancelled"; emitTask(t.key); return }
            t.status = "installing"
            t.speedBps = 0.0
            emitTask(t.key)
            val bytes = part.readBytes()
            if (finalZip.exists()) finalZip.delete()
            Compat.atomicMove(part, finalZip)
            val installed = installZipBytes(bytes, t.remoteVersion, t.key, mergeCatalogRaw, autoActivate || t.autoActivate)
            t.status = "done"
            t.downloaded = finalZip.length()
            t.total = finalZip.length()
            t.error = ""
            emitTask(t.key)
            onEvent("pluginInstalled", JSONObject().put("key", t.key).put("title", t.title).put("data", installed))
        } catch (_: DownloadPausedException) {
            t.status = "paused"
            t.speedBps = 0.0
            runCatching { conn?.disconnect() }
            emitTask(t.key)
        } catch (_: DownloadCancelledException) {
            t.status = "cancelled"
            t.speedBps = 0.0
            runCatching { part.delete() }
            runCatching { conn?.disconnect() }
            emitTask(t.key)
        } catch (e: Throwable) {
            runCatching { conn?.disconnect() }
            if (t.pauseRequested && !t.cancelRequested) {
                t.status = "paused"
                t.speedBps = 0.0
                emitTask(t.key)
            } else if (!t.cancelRequested) {
                t.status = "error"
                t.error = e.message ?: e.javaClass.simpleName
                t.speedBps = 0.0
                emitTask(t.key)
            }
        }
    }

    private class DownloadPausedException : Exception()
    private class DownloadCancelledException : Exception()

    private fun inferLocalBizType(mid: String, title: String, mf: JSONObject?): String {
        mf?.let {
            for (k in listOf("contentType", "bizType", "type")) {
                val n = normalizeBizType(it.optString(k))
                if (n.isNotEmpty()) return n
            }
        }
        val fromCat = matchCatalogType(title, mid, "")
        if (fromCat.isNotEmpty()) return fromCat
        if (mf != null) {
            if (mf.optBoolean("isNovel")) return "小说"
            if (mf.optBoolean("isComic")) return "漫画"
            val cats = mf.optJSONArray("categories")
            if (cats != null) {
                for (i in 0 until cats.length()) {
                    val cs = cats.optString(i)
                    if (cs.contains("书库") || cs.contains("小说")) return "小说"
                    if (cs.contains("漫画")) return "漫画"
                }
            }
            val desc = mf.optString("description").ifBlank { mf.optString("desc") }
            if (desc.contains("小说源") || title.contains("小说")) return "小说"
            if (title.contains("漫画") || desc.contains("漫画源")) return "漫画"
        }
        return ""
    }

    fun installLocal(base64: String, name: String, activate: Boolean = true): JSONObject {
        val bytes = try { Compat.b64Decode(base64) } catch (_: Throwable) { throw IllegalArgumentException("本地文件读取失败") }
        require(bytes.size in 64 until 96 * 1024 * 1024) { "请选择有效的插件 ZIP 包（小于 96MB）" }
        val mf = modules.peekManifest(bytes)
        val title = (mf?.optString("title")?.ifBlank { null } ?: mf?.optString("name")?.ifBlank { null }) ?: name.substringBeforeLast('.').ifBlank { "本地插件" }
        val midGuess = mf?.optString("id")?.trim() ?: ""
        val key = if (midGuess.isNotBlank()) shaKey("local-module:$midGuess") else shaKey("local-module:" + name)
        val version = mf?.optString("version") ?: "1.0.0"
        val localDesc = mf?.optString("desc")?.ifBlank { null } ?: mf?.optString("description")?.ifBlank { null } ?: "本地导入插件"
        val midResolved = mf?.optString("id")?.trim().orEmpty()
        val localBiz = inferLocalBizType(midResolved, title, mf)
        val catalogRaw = JSONObject().put("title", title).put("version", version).put("desc", localDesc).put("url", "local://$key").put("type", localBiz)
        val result = installZipBytes(bytes, version, key, catalogRaw, true && activate)
        onEvent("pluginInstalled", JSONObject().put("key", key).put("title", result.optString("title")).put("data", result))
        return result.put("moduleId", result.optString("moduleId")).put("needsBridge", needsBridgeFor(result.optString("moduleId")))
    }

    private fun bizFromRecordOrRaw(raw: JSONObject, moduleId: String, title: String): String {
        val direct = normalizeBizType(raw.optString("type"))
        if (direct.isNotEmpty()) return direct
        val fromCat = matchCatalogType(title, moduleId, "")
        if (fromCat.isNotEmpty()) return fromCat
        return bizTypeForModule(moduleId)
    }

    private fun installZipBytes(bytes: ByteArray, remoteVersion: String, key: String, raw: JSONObject, autoActivate: Boolean): JSONObject {
        val peeked = modules.peekManifest(bytes)
        val installed = modules.installZip(bytes)
        val moduleId = installed.optString("id")
        require(moduleId.isNotBlank()) { "插件包未返回有效模块 ID" }
        modules.setEnabled(moduleId, true)
        val savedVersion = peeked?.optString("version")?.ifBlank { remoteVersion } ?: remoteVersion
        val st = state()
        val map = st.optJSONObject("installedByKey") ?: JSONObject()
        map.put(key, JSONObject()
            .put("moduleId", moduleId)
            .put("version", savedVersion)
            .put("title", raw.optString("title").ifBlank { "插件" })
            .put("url", raw.optString("url"))
            .put("type", bizFromRecordOrRaw(raw, moduleId, raw.optString("title")))
            .put("updatedAt", System.currentTimeMillis()))
        val bizSaved = normalizeBizType(map.optJSONObject(key)?.optString("type") ?: "")
        if (bizSaved.isNotEmpty()) {
            val tbm = st.optJSONObject("typeByModule") ?: JSONObject()
            tbm.put(moduleId, bizSaved)
            st.put("typeByModule", tbm)
            bizTypeCache[moduleId] = (System.currentTimeMillis() to bizSaved)
        }
        // Remove stale duplicate local-import entries for the same module id.
        val dupKeys = ArrayList<String>()
        val itK = map.keys()
        while (itK.hasNext()) {
            val kOld = itK.next()
            if (kOld != key) {
                val o = map.optJSONObject(kOld)
                if (o != null && o.optString("moduleId") == moduleId && o.optString("url").startsWith("local://")) dupKeys.add(kOld)
            }
        }
        dupKeys.forEach { map.remove(it) }
        st.put("installedByKey", map)
        saveState(st)

        if (autoActivate) activateModule(moduleId) else onEvent("pluginUpdatedList", JSONObject())
        return JSONObject().put("moduleId", moduleId).put("version", savedVersion).put("title", raw.optString("title")).put("active", autoActivate).put("needsBridge", needsBridgeFor(moduleId))
    }

    fun activate(moduleId: String) {
        activateModule(moduleId)
    }

    private fun isExclusiveHongguoInstalled(): Boolean {
        val mf = modules.manifest("hongguo") ?: return false
        val bridgeManaged = mf.optString("bridgeManaged") == "hongguo" || mf.optBoolean("bridgeManaged", false) || mf.optBoolean("youmuExclusive", false)
        if (!bridgeManaged) return false
        val mj = runCatching { modules.mainJs("hongguo") }.getOrDefault("")
        return mj?.contains("UYouMu-YOU-MU-HG-V1") == true && mj.contains("/api/seasons-bundle") && mj.contains("__hgBridgeInfoCache")
    }

    private fun moduleNeedsBridge(id: String): Boolean {
        val mf = modules.manifest(id) ?: return false
        return id == "hongguo" || mf.optString("bridgeManaged") == "hongguo" || mf.optBoolean("bridgeManaged", false) || mf.optBoolean("youmuExclusive", false)
    }
    fun needsBridgeFor(id: String): Boolean = moduleNeedsBridge(id) || id == "hongguo"
    fun activePluginNeedsBridge(): Boolean {
        val act = store.settings().optString("activePluginId", "")
        return act.isNotBlank() && needsBridgeFor(act)
    }

    fun restoreActivePluginOnStartup() {
        val st = store.settings()
        val activeId = st.optString("activePluginId", "").trim()
        if (activeId.isBlank()) return
        try {
            val mid = activeId
            val mf = modules.manifest(mid)
            if (mf == null) {
                // Never auto-reinstall a removed plugin; clear stale activePluginId so original source is used.
                store.setSetting("activePluginId", "")
                onEvent("modulesChanged", JSONObject())
                return
            }
            modules.setEnabled(mid, true)
            if (st.optString("currentSource", "") != mid) store.setSetting("currentSource", mid)
            if (moduleNeedsBridge(mid)) bridge.startAsync()
            onEvent("pluginActivated", JSONObject().put("moduleId", mid).put("autoRestored", true))
        } catch (e: Throwable) {
            if (moduleNeedsBridge(activeId)) runCatching { bridge.startAsync() }
        }
    }

    fun isPluginManagedSource(id: String): Boolean {
        if (id.isBlank()) return false
        if (id == "hongguo") return true
        if (store.settings().optString("activePluginId", "") == id) return true
        val pmf = modules.manifest(id)
        if (pmf != null) {
            if (pmf.optString("bridgeManaged").isNotBlank()) return true
            if (pmf.optBoolean("youmuExclusive", false)) return true
            if (pmf.has("pluginBridge") || pmf.has("customUi")) return true
        }
        val map = state().optJSONObject("installedByKey")
        if (map != null) {
            val it = map.keys()
            while (it.hasNext()) {
                if (map.optJSONObject(it.next())?.optString("moduleId") == id) return true
            }
        }
        return false
    }

    private fun isValidRestoreCandidate(id: String, excludedIds: Set<String>): Boolean {
        if (id.isBlank() || id in excludedIds || isPluginManagedSource(id)) return false
        if (modules.manifest(id) != null) return true
        // TVBox sub-source ids are virtual and validated on the front-end.
        return Regex("^[A-Za-z0-9_.:-]{2,140}$").matches(id) && (id.contains(":") || id.startsWith("tvbox") || id.startsWith("tb"))
    }

    private fun activateModule(moduleId: String) {
        val mid = moduleId.trim()
        val mf = modules.manifest(mid) ?: throw IllegalStateException("插件未安装")
        val needBridge = moduleNeedsBridge(mid)
        val prev = store.settings().optString("currentSource", "")
        val curActive = store.settings().optString("activePluginId", "")
        if (prev.isNotBlank() && prev != mid && prev != curActive && !isPluginManagedSource(prev)) {
            store.setSetting("prevSourceBeforePlugin", prev)
            store.setSetting("lastNonPluginSource", prev)
        } else if (prev.isNotBlank() && !isPluginManagedSource(prev)) {
            store.setSetting("lastNonPluginSource", prev)
        }
        val prevWasBridge = curActive.isNotBlank() && needsBridgeFor(curActive)
        modules.setEnabled(mid, true)
        if (needBridge) store.setSetting("hongguoUseRemoteService", false)
        store.setSetting("activePluginId", mid)
        store.setSetting("currentSource", mid)
        if (needBridge) {
            bridge.startAsync()
        }
        onEvent("pluginActivated", JSONObject().put("moduleId", mid).put("title", mf.optString("title")))
    }

    fun deactivate(): JSONObject {
        val settings = store.settings()
        val activeId = settings.optString("activePluginId", "").trim()
        var pluginMid = activeId
        if (pluginMid.isBlank() && settings.optString("currentSource", "") != "") {
            val cs = settings.optString("currentSource", "")
            if (isPluginManagedSource(cs)) pluginMid = cs
        }
        if (pluginMid.isBlank() && isExclusiveHongguoInstalled() && (activeId == "hongguo" || settings.optString("currentSource", "") == "hongguo")) pluginMid = "hongguo"
        val excluded = setOf(activeId, pluginMid, "hongguo").filter { it.isNotBlank() }.toSet()
        val prev1 = settings.optString("prevSourceBeforePlugin", "").trim()
        val prev2 = settings.optString("lastNonPluginSource", "").trim()
        var prev = when {
            isValidRestoreCandidate(prev1, excluded) -> prev1
            isValidRestoreCandidate(prev2, excluded) -> prev2
            else -> ""
        }
        if (prev.isBlank()) {
            val list = modules.installed()
            for (i in 0 until list.length()) {
                val it = list.optJSONObject(i) ?: continue
                val id = it.optString("id")
                if (!it.optBoolean("enabled", true)) continue
                if (isValidRestoreCandidate(id, excluded)) { prev = id; break }
            }
        }
        if (prev.isBlank()) {
            val list = modules.installed()
            for (i in 0 until list.length()) {
                val it = list.optJSONObject(i) ?: continue
                val id = it.optString("id")
                if (isValidRestoreCandidate(id, excluded)) { prev = id; break }
            }
        }
        val curCsNow = settings.optString("currentSource", "").trim()
        val userSwitchedAway = curCsNow.isNotBlank() && curCsNow != activeId && curCsNow != pluginMid && !isPluginManagedSource(curCsNow)
        if (userSwitchedAway) prev = curCsNow
        val disableTargets = setOf(pluginMid, activeId).filter { it.isNotBlank() && modules.manifest(it) != null }
        for (d in disableTargets) runCatching { modules.setEnabled(d, false) }
        if (prev.isNotBlank() && modules.manifest(prev) != null) runCatching { modules.setEnabled(prev, true) }
        store.setSetting("activePluginId", "")
        store.setSetting("currentSource", prev)
        store.setSetting("prevSourceBeforePlugin", "")
        if (prev.isNotBlank()) store.setSetting("lastNonPluginSource", prev)
        store.setSetting("hongguoUseRemoteService", false)
        val result = JSONObject().put("ok", true).put("moduleId", "").put("restoredSource", prev)
        onEvent("pluginActivated", JSONObject(result.toString()))
        onEvent("modulesChanged", JSONObject())
        return result
    }

    fun uninstall(key: String, moduleIdHint: String = ""): JSONObject {
        val st = state()
        val map = st.optJSONObject("installedByKey")
        val rec = map?.optJSONObject(key)
        var mid = rec?.optString("moduleId", "") ?: ""
        if (mid.isBlank() && moduleIdHint.isNotBlank()) mid = moduleIdHint
        if (mid.isBlank() && key.isNotBlank()) {
            val knownMid = lastCatalog[key]?.let { it.optString("moduleId", "") } ?: ""
            if (knownMid.isNotBlank()) mid = knownMid
        }
        if (mid.isBlank() && isExclusiveHongguoInstalled() && key.length in 8..64) {
            // Only fallback for Hongguo when caller passed its catalog key and module exists.
            if (moduleIdHint == "hongguo" || rec != null) mid = "hongguo"
        }
        val wasActive = mid.isNotBlank() && (store.settings().optString("activePluginId", "") == mid || store.settings().optString("currentSource", "") == mid)
        if (mid.isNotBlank()) {
            if (wasActive || mid == "hongguo" && store.settings().optString("currentSource", "") == mid) {
                runCatching { deactivate() }
            } else if (mid == "hongguo") {
                Thread { runCatching { bridge.stopLocal() } }.apply { isDaemon = true }.start()
            }
            runCatching { modules.uninstall(mid) }
        }
        map?.remove(key)
        // Also remove any other mapping entries pointing to this moduleId.
        if (map != null) {
            val keysToRemove = ArrayList<String>()
            val it = map.keys()
            while (it.hasNext()) {
                val k = it.next()
                if (map.optJSONObject(k)?.optString("moduleId") == mid) keysToRemove.add(k)
            }
            for (k in keysToRemove) map.remove(k)
        }
        st.put("installedByKey", map ?: JSONObject())
        saveState(st)
        tasks.remove(key)
        val res = JSONObject().put("removed", mid.isNotBlank() && modules.manifest(mid) == null).put("moduleId", mid).put("restoredSource", store.settings().optString("currentSource", ""))
        onEvent("pluginUninstalled", res)
        onEvent("pluginUpdatedList", JSONObject())
        return res
    }

    fun close() {
        for ((_, t) in tasks) {
            if (t.status == "downloading") { t.pauseRequested = true; runCatching { t.activeStream?.close() } }
        }
    }
}
