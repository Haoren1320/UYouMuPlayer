package com.umovie.core

import org.json.JSONArray
import org.json.JSONObject
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File

class Core(dataDir: File, val platformName: String) {
    /** Retry transient module startup / bridge warm-up errors up to 3 times before surfacing failure to UI. */
    private fun callModuleTransientRetry(source: String, tag: String, block: () -> Any?): Any? {
        var attempt = 0
        while (true) {
            try {
                val r = block()
                if (r != null) return r
                // null can be a valid empty result for some sources; only retry plugin modules on null.
                val isPluginSrc = pluginCenter.isPluginManagedSource(source) || (store.settings().optString("activePluginId", "") == source) || pluginCenter.isPluginManagedSource(source)
                if (!isPluginSrc || attempt >= 2) return r
            } catch (e: Throwable) {
                if (e is ModuleLoginRequired || attempt >= 2) throw e
            }
            attempt++
            try { Thread.sleep(450L * attempt) } catch (_: InterruptedException) {}
        }
    }

    val store = Store(dataDir)
    val themes = ThemeStore(store)
    val liveSources = LiveSourceData(store)
    val remoteApp = RemoteAppConfig(store, platformName, themes)
    private val noticeImages = NoticeImageCache(File(dataDir,"notice-images"))
    val modules = ModuleStore(store)
    val runtime = ModuleRuntime(store, modules)
    val proxy = ProxyServer(platformName == "android")
    private val kernels = if(platformName=="windows") WindowsKernels(File(dataDir,"windows-kernels"),proxy) else null
    val danmaku = Danmaku(runtime, modules, store)
    val logvar = LogVarRuntime(store, platformName)
    private val autoDanmaku = AutoDanmaku(logvar)
    val cloudBackup = CloudBackup(store, modules, liveSources)
    val downloads: DownloadCenter
    private val mediaCache: MediaCacheManager
    private val lan: LanTransfer
    private val watch: LanTransfer
    private val migrationLanLock=Any()
    private val dlna= DlnaController(proxy,platformName=="macos")
    /** Platform supplied headless browser sniffer: (url, headers, timeoutMs) -> {"url": mediaUrl} or null. */
    @Volatile var webSniffer: ((String, Map<String, String>, Long) -> JSONObject?)? = null
    /** Platform supplied event emitter: (event, json) -> Unit. */
    @Volatile var eventSink: ((String, String) -> Unit)? = null
    val tvboxEngine = TvboxSpiderEngine(File(dataDir,"tvbox"))
    private val bridgeManager = HongguoBridgeManager(store, modules, platformName) { ev, data -> runCatching { eventSink?.invoke(ev, data.toString()) } }
    private val pluginCenter = PluginCenterManager(store, modules, bridgeManager) { ev, data -> runCatching { eventSink?.invoke(ev, data.toString()) } }
    val expand = ExpandManager(store) { ev, data -> runCatching { eventSink?.invoke(ev, data.toString()) } }

    init {
        proxy.expandReader = { key, rel -> expand.readProxyAsset(key, rel) }
        cloudBackup.pluginCenter = pluginCenter
        cloudBackup.onProgress = { ev -> runCatching { eventSink?.invoke("cloudBackupProgress", ev.toString()) } }
        bridgeManager.androidNodeResolver = { logvar.androidNode }
        bridgeManager.androidAbiResolver = { logvar.androidAbi }
        proxy.start()
        kernels?.let { k -> proxy.kernelReader = { id -> k.script(id) } }
        downloads = DownloadCenter(store,runtime,proxy)
        mediaCache = MediaCacheManager(dataDir, runtime, tvboxEngine, proxy)
        proxy.extraCachedOpen = { id, name -> mediaCache.openCached(id, name) }
        downloads.tvboxResolveHook = { src, d, c -> resolveTvboxVideoForCache(src, d, c) }
        lan = LanTransfer(store,downloads,platformName,moduleStore=modules)
        watch = LanTransfer(store,downloads,platformName,39453,true,proxy)
        Thread({
            try {
                Thread.sleep(600)
                pluginCenter.restoreActivePluginOnStartup()
            } catch (_: Throwable) {}
        }, "plugin-restore").apply { isDaemon = true; start() }
    }
    fun manualAppleCast(location:String):JSONArray { require(platformName=="macos");return dlna.manualApple(location) }
    fun discoverAppleCast(candidates:JSONArray):JSONArray { require(platformName=="macos");return dlna.discoverApple(candidates) }
    fun stopLan(){lan.close();watch.close()}
    fun stopLanUi(){lan.detach(true);watch.close()}
    fun hasBackgroundWork()=downloads.hasActive()||lan.cacheActive()||mediaCache.hasActive()
    fun close(){runCatching{mediaCache.close()};runCatching{expand.close()};runCatching{pluginCenter.close()};runCatching{bridgeManager.shutdownBridge()};logvar.close();lan.close();watch.close();dlna.close();downloads.close();proxy.close()}

    private fun resolveTvboxVideoForCache(source: String, drama: JSONObject, chapter: JSONObject): JSONObject? {
        val direct = chapter.optString("directUrl").ifBlank { chapter.optString("playUrl") }
        if (direct.startsWith("http")) return JSONObject().put("url", direct).put("hls", direct.contains(".m3u8"))
        val site = chapter.optJSONObject("tvboxSite") ?: return null
        val lines = chapter.optJSONArray("playLines") ?: return null
        if (lines.length() == 0) return null
        val li = chapter.optInt("tvboxLine", 0).coerceIn(0, lines.length() - 1)
        val line = lines.optJSONObject(li) ?: return null
        val eps = line.optJSONArray("episodes") ?: return null
        if (eps.length() == 0) return null
        val ei = chapter.optInt("tvboxEp", chapter.optInt("currentEpisode", 1) - 1).coerceIn(0, eps.length() - 1)
        val flag = line.optString("name", line.optString("flag", "播放"))
        val epUrl = eps.optJSONObject(ei)?.optString("url").orEmpty()
        if (epUrl.isBlank()) return null
        val kind = site.optString("kind", "jar")
        val args = JSONArray().put(flag).put(epUrl).put(JSONArray())
        val api = site.optString("api")
        var extRaw: Any? = site.opt("extRaw")
        if (extRaw == null || extRaw == JSONObject.NULL) extRaw = site.opt("ext")
        var ext = if (extRaw == null || extRaw == JSONObject.NULL) "" else extRaw.toString()
        val cachedText = site.optString("extText", "").trim()
        if (cachedText.isNotEmpty() && (api.contains("xbpq", true) || cachedText.startsWith("{") || cachedText.startsWith("["))) ext = cachedText
        val headers = HashMap<String, String>()
        site.optJSONObject("header")?.let { h -> for (k in h.keys()) headers[k] = h.optString(k) }
        fun absorbHeaders(jp: JSONObject?) {
            jp ?: return
            listOf("header", "headers").forEach { hk -> jp.optJSONObject(hk)?.let { h -> for (k in h.keys()) headers[k] = h.optString(k) } }
        }
        fun urlFrom(jp: Any?): String {
            if (jp is JSONObject) {
                val raw = jp.opt("url") ?: jp.opt("playUrl")
                if (raw is String && raw.startsWith("http")) return raw
                if (raw is JSONArray) { for (i in 0 until raw.length()) { val s = raw.optString(i); if (s.startsWith("http")) return s } }
            }
            if (jp is String && jp.startsWith("http")) return jp
            return ""
        }
        var url = ""
        if (kind != "cms") {
            val jar = site.optString("jarUrl").ifBlank { site.optString("rootSpider", "") }
            val cp = JSONObject().put("api", api).put("siteKey", site.optString("key").ifBlank { api }).put("siteName", site.optString("name", ""))
                .put("spider", site.optString("rootSpider", "")).put("jarUrl", jar).put("kind", kind).put("type", site.optInt("type", 3))
                .put("ext", ext).apply { site.optJSONObject("header")?.let { put("header", it) } }
                .put("action", "play").put("args", args).put("timeoutMs", 35000L)
            val r = runCatching { callTvboxGuarded(cp) }.getOrNull()
            url = urlFrom(r)
            if (r is JSONObject) absorbHeaders(r)
            if (url.isBlank() && kind == "js") {
                val jp = JSONObject().put("jsFile", site.optString("jsFile")).put("coreFile", site.optString("coreFile"))
                    .put("extFile", site.optString("extFile")).put("extText", site.optString("extText")).put("extUrl", site.optString("extUrl"))
                    .put("siteKey", (site.optString("linkId") + ":" + site.optInt("idx") + ":" + site.optString("key").ifBlank { api }))
                    .put("action", "play").put("args", args)
                val r2 = runCatching { tvboxEngine.jsCall(jp) }.getOrNull()
                url = urlFrom(r2)
                if (r2 is JSONObject) absorbHeaders(r2)
            }
        }
        if (url.isBlank() && epUrl.startsWith("http")) url = epUrl
        if (url.isBlank()) return null
        headers["Referer"] = headers["Referer"] ?: headers["referer"] ?: site.optString("baseUrl").ifBlank { site.optString("apiUrl") }
        return JSONObject().put("url", url).put("headers", JSONObject(headers.toMap())).put("hls", url.contains(".m3u8"))
    }

    private val nativeSpiderLocks = java.util.concurrent.ConcurrentHashMap<String, Any>()
    private fun callTvboxGuarded(p: JSONObject): Any {
        val api = p.optString("api")
        val kind = p.optString("kind")
        if (api.contains("Amns") || kind.equals("so", ignoreCase = true)) {
            val key = p.optString("jarUrl", p.optString("spider")) + "|" + api + "|" + p.optString("action")
            val lk = nativeSpiderLocks.computeIfAbsent(key) { Any() }
            return synchronized(lk) { tvboxEngine.call(p) }
        }
        return tvboxEngine.call(p)
    }

    /** Strip BBCode-like "[a=cr: {...} / ]name[ / a]" residues commonly returned by native music spiders. */
    private fun cleanMetaText(s: String): String {
        if (!s.contains("[a") && !s.contains("[ / a]")) return s
        var out = Regex("\\[a\\s*=\\s*[^\\]]*\\]\\s*([^\\[\\]]*?)\\s*\\[\\s*/\\s*a\\s*\\]").replace(s) { m -> m.groupValues[1] }
        out = out.replace(Regex("\\[a\\s*=[^\\]]*\\]"), "").replace(Regex("\\[\\s*/\\s*a\\s*\\]"), "").replace(Regex("\\[/?\\s*a\\s*\\]"), "")
        return out.replace(Regex("\\s{2,}"), " ").trim()
    }

    private fun cleanMediaMetaString(key: String, raw: String): String {
        var s = cleanMetaText(raw)
        if (s.contains("专辑：") && (key == "vod_director" || key == "director" || key == "author" || key == "artist")) {
            val idx = s.indexOf("专辑：")
            val head = s.substring(0, idx).replace(Regex("^(艺人|歌手|作者|演员)[:：]\\s*"), "").trim(' ', '/', '、', '·')
            return head.ifBlank { s }
        }
        s = s.replace(Regex("^(艺人|歌手)[:：]\\s*"), "")
        if (s.length > 220) s = s.take(220)
        return s
    }

        private fun customUiModuleId(p: JSONObject): String {
        val direct = p.optString("id").trim()
        if (direct.isNotEmpty()) return direct
        val st = store.settings()
        val cs = st.optString("currentSource").trim()
        val ap = st.optString("activePluginId").trim()
        // 1) 当前源本身就是启用了自定义 UI 的插件模块，直接命中（不依赖额外标记匹配）
        if (cs.isNotEmpty() && customUiInfoFor(cs, true) != null) return cs
        // 2) 后端激活插件 activePluginId 指向带 UI 插件，且当前源未明确切到普通规则源时，回退到激活插件 UI
        if (ap.isNotEmpty() && customUiInfoFor(ap, true) != null) {
            if (cs.isEmpty() || cs == ap || pluginCenter.isPluginManagedSource(cs)) return ap
            // TVBOX 虚拟源切换若未清掉 activePluginId（旧版本残留），仍以激活的带 UI 插件为准
            if (cs.startsWith("tvbox:")) return ap
        }
        return ""
    }

    private fun customUiInfoFor(mid: String, allowDisabled: Boolean = false): JSONObject? {
        if (platformName == "windows") return null
        if (mid.isBlank()) return null
        val mf = modules.manifest(mid) ?: return null
        if (!allowDisabled && store.obj("modules-meta.json").optJSONObject("enabled")?.optBoolean(mid, true) == false) return null
        val dir = PluginUiSupport.moduleDir(store, mid) ?: return null
        val meta = PluginUiSupport.meta(dir, mf, pluginCenter.bizTypeForModule(mid)) ?: return null
        return meta.put("moduleId", mid)
    }

    private fun cleanTvboxResult(r: Any?): Any? {
        when (r) {
            is JSONObject -> {
                for (k in r.keys()) {
                    val v = r.opt(k)
                    if (v is String) {
                        if (k in listOf("vod_director", "vod_actor", "vod_author", "vod_album", "vod_content", "vod_des", "vod_name", "vod_remarks", "director", "actors", "author", "artist", "album", "desc", "description", "title", "name")) {
                            val cleaned = cleanMediaMetaString(k, v)
                            if (k == "vod_director" && cleaned != cleanMetaText(v) && v.contains("专辑")) {
                                val idx = v.indexOf("专辑")
                                // keep album name in vod_album when absent
                                if (!r.has("vod_album")) {
                                    val alb = cleanMetaText(v).substringAfter("专辑：", "").trim()
                                    if (alb.isNotBlank()) r.put("vod_album", alb.take(120))
                                }
                            }
                            r.put(k, cleaned)
                        } else if (v.contains("[a=")) {
                            r.put(k, cleanMetaText(v))
                        }
                    } else if (v is JSONObject || v is JSONArray) cleanTvboxResult(v)
                }
            }
            is JSONArray -> for (i in 0 until r.length()) { val v = r.opt(i); if (v is JSONObject || v is JSONArray) cleanTvboxResult(v) }
        }
        return r
    }

    private fun stampBizType(item: JSONObject) {
        val src = item.optString("source").trim()
        if (src.isEmpty()) return
        val bt = pluginCenter.bizTypeForModule(src)
        if (bt.isEmpty()) return
        if (item.optString("bizType").isBlank() && item.optString("contentType").isBlank()) item.put("bizType", bt)
        if (bt == "小说" && !item.optBoolean("isNovel", false)) item.put("isNovel", true)
        if (bt == "漫画" && !item.optBoolean("isComic", false)) item.put("isComic", true)
    }
    fun dispatch(method: String, paramsJson: String): String {
        return try {
            val p = if (paramsJson.isBlank()) JSONObject() else JSONObject(paramsJson)
            val data = handle(method, p)
            JSONObject().put("ok", true).put("data", data ?: JSONObject.NULL).toString()
        } catch (e: ModuleLoginRequired) {
            JSONObject().put("ok", false).put("error", e.message ?: "需要登录").put("loginRequired", true).toString()
        } catch (e: Throwable) {
            JSONObject().put("ok", false).put("error", e.message ?: e.javaClass.simpleName).toString()
        }
    }

    private val ygHttpLock = Any()
    private val ygActiveCalls = HashMap<String, MutableSet<okhttp3.Call>>()
    private val ygCancelledKeys = java.util.concurrent.ConcurrentHashMap.newKeySet<String>()
    private val ygStreamStats = java.util.concurrent.ConcurrentHashMap<String, JSONObject>()
    private val ygTasksLock = Any()

    private fun registerYgCall(cancelKey: String, call: okhttp3.Call): Boolean {
        if (cancelKey.isBlank()) return !ygCancelledKeys.contains(cancelKey)
        synchronized(ygHttpLock) {
            if (ygCancelledKeys.contains(cancelKey)) return false
            ygActiveCalls.getOrPut(cancelKey) { HashSet() }.add(call)
            return true
        }
    }
    private fun unregisterYgCall(cancelKey: String, call: okhttp3.Call) {
        if (cancelKey.isBlank()) return
        synchronized(ygHttpLock) {
            ygActiveCalls[cancelKey]?.let { set ->
                set.remove(call)
                if (set.isEmpty()) ygActiveCalls.remove(cancelKey)
            }
        }
    }

    private fun extractNonStreamUsage(j: JSONObject): JSONObject? {
        val u = j.optJSONObject("usage") ?: j.optJSONObject("usageMetadata")
        if (u != null) {
            val pt = u.optLong("prompt_tokens", u.optLong("promptTokenCount", u.optLong("input_tokens", 0L)))
            val ct = u.optLong("completion_tokens", u.optLong("candidatesTokenCount", u.optLong("output_tokens", 0L)))
            val tot = u.optLong("total_tokens", u.optLong("totalTokenCount", pt + ct))
            return JSONObject().put("prompt_tokens", pt).put("completion_tokens", ct).put("total_tokens", tot)
        }
        return null
    }

    private fun detectHtmlCharset(contentType: String, body: ByteArray): java.nio.charset.Charset {
        val fromHeader = Regex("charset=\\s*[\"']?([\\w-]+)", RegexOption.IGNORE_CASE).find(contentType)?.groupValues?.get(1)
        val fromMeta = runCatching {
            val head = String(body, 0, minOf(body.size, 8192), Charsets.ISO_8859_1)
            Regex("<meta[^>]*charset\\s*=\\s*[\"']?([\\w-]+)", RegexOption.IGNORE_CASE).find(head)?.groupValues?.get(1)
        }.getOrNull()
        val name = (fromHeader ?: fromMeta ?: "utf-8").lowercase()
        return try {
            when {
                name.contains("gb2312") || name == "gbk" || name == "gb18030" -> java.nio.charset.Charset.forName("GBK")
                else -> java.nio.charset.Charset.forName(name)
            }
        } catch (_: Throwable) { Charsets.UTF_8 }
    }

    private fun ygPlainHttpFetch(
        url: String,
        httpMethod: String,
        effHeaders: Map<String, String>,
        bodyBytes: ByteArray?,
        timeoutMs: Long,
        maxBytes: Long,
        cancelKey: String
    ): JSONObject {
        if (cancelKey.isNotBlank() && ygCancelledKeys.contains(cancelKey)) {
            return JSONObject().put("status", -1).put("cancelled", true).put("error", "已手动终止").put("body", "")
        }
        val outcome = Http.ygOkHttpFetch(httpMethod, url, effHeaders, bodyBytes, timeoutMs.coerceIn(4000L, 30000L), maxBytes)
        if (cancelKey.isNotBlank() && ygCancelledKeys.contains(cancelKey)) {
            return JSONObject().put("status", -1).put("cancelled", true).put("error", "已手动终止").put("body", "")
        }
        val result = outcome.result
        if (result != null) {
            val hs = JSONObject()
            var ctHeader = ""
            for ((k, vs) in result.headers) {
                val joined = vs.joinToString(", ")
                hs.put(k, joined)
                if (k.equals("Content-Type", true)) ctHeader = joined
            }
            val charset = detectHtmlCharset(ctHeader, result.body)
            val bodyStr = try { String(result.body, charset) } catch (_: Throwable) { String(result.body, Charsets.UTF_8) }
            val ok = result.status in 200..399
            val out = JSONObject()
                .put("status", result.status)
                .put("url", result.finalUrl)
                .put("headers", hs)
                .put("body", bodyStr)
                .put("text", bodyStr)
                .put("okHttp", true)
                .put("fallbackOkHttp", outcome.channel == "doh")
                .put("channel", outcome.channel)
                .put("mirrorOrigin", outcome.mirrorOrigin)
                .put("attempt", outcome.attempt)
                .put("elapsedMs", outcome.elapsedMs)
            if (!ok) out.put("error", "HTTP " + result.status)
            return out
        }
        val errMsg = outcome.error ?: "网络连接失败"
        val nice = if (errMsg.contains("timeout", true) || errMsg.contains("timed out", true)) "连接超时（timeout）" else errMsg
        return JSONObject().put("status", -1).put("url", url).put("error", nice)
            .put("body", "").put("okHttp", true).put("fallbackOkHttp", outcome.usedFallbackOkHttp)
            .put("attempt", outcome.attempt).put("elapsedMs", outcome.elapsedMs)
    }

    private fun ygHttpHandle(p: JSONObject): JSONObject {
        val url = p.optString("url").trim()
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
            return JSONObject().put("status", -1).put("error", "仅支持 http/https 地址").put("body", "")
        }
        val httpMethod = p.optString("method", "GET").uppercase()
        val timeoutMs = p.optLong("timeoutMs", 60000L).coerceIn(2000L, 840000L)
        val idleTimeoutMs = p.optLong("idleTimeoutMs", 200000L).coerceIn(10000L, 600000L)
        val maxBytes = p.optLong("maxBodyBytes", 6L * 1024 * 1024).coerceIn(4096L, 32L * 1024 * 1024)
        val wantSse = p.optBoolean("sse", false)
        val cancelKey = p.optString("cancelKey", "")
        val hdrs = LinkedHashMap<String, String>()
        p.optJSONObject("headers")?.let { ho -> ho.keys().forEach { k -> hdrs[k] = ho.optString(k) } }
        val bodyBytes = if (p.has("body") && !p.isNull("body")) p.optString("body").toByteArray(Charsets.UTF_8) else null

        if (!wantSse) {
            return ygPlainHttpFetch(url, httpMethod, hdrs, bodyBytes, timeoutMs, maxBytes, cancelKey)
        }

        val effHeaders = LinkedHashMap(hdrs)
        val reqBuilder = okhttp3.Request.Builder().url(url)
        var hasUA = false
        for ((k, v) in effHeaders) {
            if (k.equals("User-Agent", true)) hasUA = true
            reqBuilder.header(k, v)
        }
        if (!hasUA) reqBuilder.header("User-Agent", Http.DEFAULT_UA)
        val ct = effHeaders.entries.firstOrNull { it.key.equals("Content-Type", true) }?.value
            ?: "application/json; charset=utf-8"
        if (bodyBytes != null || httpMethod in listOf("POST", "PUT", "PATCH")) {
            reqBuilder.method(httpMethod, (bodyBytes ?: ByteArray(0)).toRequestBody(ct.toMediaTypeOrNull()))
        } else {
            reqBuilder.method(httpMethod, null)
        }
        val c = Http.client.newBuilder()
            .connectTimeout(minOf(timeoutMs, 25000L), java.util.concurrent.TimeUnit.MILLISECONDS)
            .readTimeout(if (wantSse) idleTimeoutMs else timeoutMs, java.util.concurrent.TimeUnit.MILLISECONDS)
            .writeTimeout(minOf(timeoutMs, 60000L), java.util.concurrent.TimeUnit.MILLISECONDS)
            .callTimeout(timeoutMs, java.util.concurrent.TimeUnit.MILLISECONDS)
            .followRedirects(true)
            .followSslRedirects(true)
            .build()
        val call = c.newCall(reqBuilder.build())
        if (!registerYgCall(cancelKey, call)) {
            call.cancel()
            return JSONObject().put("status", -1).put("cancelled", true).put("error", "已手动终止").put("body", "")
        }
        val startAt = System.currentTimeMillis()
        if (cancelKey.isNotBlank()) {
            ygStreamStats[cancelKey] = JSONObject().put("chars", 0).put("startedAt", startAt).put("firstTokenMs", -1L).put("done", false)
        }
        try {
            call.execute().use { resp ->
                val rct = resp.header("Content-Type", "") ?: ""
                val isEventStream = wantSse && (rct.contains("text/event-stream", true) || p.optBoolean("forceSse", false))
                val hs = JSONObject()
                for (k in resp.headers.names()) hs.put(k, resp.headers.values(k).joinToString(", "))

                fun extractTextVal(v: Any?): String {
                    if (v == null || v === JSONObject.NULL) return ""
                    if (v is String) return v
                    if (v is org.json.JSONArray) {
                        val sbT = StringBuilder()
                        for (i in 0 until v.length()) {
                            val it = v.optJSONObject(i)
                            if (it != null) { val tx = it.optString("text", ""); if (tx.isNotEmpty()) sbT.append(tx) }
                        }
                        return sbT.toString()
                    }
                    if (v is JSONObject) return v.optString("text", "")
                    return ""
                }
                if (isEventStream && resp.body != null) {
                    val sb = StringBuilder()
                    var reasonChars = 0L
                    var finishReason = ""
                    var firstTokenMs = -1L
                    var promptT = 0L
                    var compT = 0L
                    var totalT = 0L
                    var reader = java.io.BufferedReader(java.io.InputStreamReader(resp.body!!.byteStream(), Charsets.UTF_8))
                    var sawDone = false
                    var sawFinish = false
                    var lineCount = 0
                    var nonSseFirstLine: String? = null
                    val nonSseSb = StringBuilder()
                    while (true) {
                        val line = reader.readLine() ?: break
                        lineCount++
                        if (cancelKey.isNotBlank() && ygCancelledKeys.contains(cancelKey)) {
                            call.cancel()
                            return JSONObject().put("status", -1).put("cancelled", true).put("error", "已手动终止").put("body", sb.toString())
                        }
                        val trimmed = line.trim()
                        if (trimmed.isEmpty() || trimmed.startsWith(":") || trimmed.startsWith("event:")) continue
                        if (!trimmed.startsWith("data:")) {
                            nonSseSb.append(line).append('\n')
                            continue
                        }
                        if (nonSseFirstLine == null) nonSseFirstLine = "sse"
                        val dataStr = trimmed.substring(5).trim()
                        if (dataStr == "[DONE]") { sawDone = true; break }
                        try {
                            val j = JSONObject(dataStr)
                            if (j.optString("type") == "message_stop") sawFinish = true
                            if ((j.optJSONObject("delta")?.optString("stop_reason") ?: "").isNotBlank()) sawFinish = true
                            if ((j.optJSONArray("candidates")?.optJSONObject(0)?.optString("finishReason") ?: "").isNotBlank()) sawFinish = true
                            val uObj = extractNonStreamUsage(j)
                            if (uObj != null) {
                                promptT = maxOf(promptT, uObj.optLong("prompt_tokens"))
                                compT = maxOf(compT, uObj.optLong("completion_tokens"))
                                totalT = maxOf(totalT, uObj.optLong("total_tokens"))
                            }
                            val um = j.optJSONObject("message")?.optJSONObject("usage")
                            if (um != null) {
                                promptT = maxOf(promptT, um.optLong("input_tokens"))
                            }
                            val mdU = j.optJSONObject("usage")
                            if (mdU != null && j.optString("type").startsWith("message_delta")) {
                                compT = maxOf(compT, mdU.optLong("output_tokens"))
                            }
                            val errObj = j.optJSONObject("error")
                            if (errObj != null && errObj.optString("message", "").isNotEmpty()) {
                                val emsg = errObj.optString("message")
                                val ecode = errObj.opt("code")
                                throw java.io.IOException("AI 服务端返回错误（" + ecode + "）：" + emsg.take(180))
                            }
                            var piece = ""
                            var reasonPiece = ""
                            val choices = j.optJSONArray("choices")
                            if (choices != null && choices.length() > 0) {
                                val ch0 = choices.optJSONObject(0)
                                val delta = ch0?.optJSONObject("delta")
                                val fr = ch0?.opt("finish_reason")
                                if (fr != null && fr.toString() != "null" && fr.toString().isNotBlank()) { sawFinish = true; finishReason = fr.toString() }
                                if (delta != null) {
                                    piece = extractTextVal(delta.opt("content"))
                                    val rv = delta.opt("reasoning_content") ?: delta.opt("reasoning")
                                    reasonPiece = extractTextVal(rv)
                                }
                                if (piece.isEmpty() && ch0?.has("text") == true) piece = ch0.optString("text")
                            }
                            if (j.optString("type") == "content_block_delta") {
                                val cd = j.optJSONObject("delta")
                                if (cd != null) {
                                    if (cd.optString("type") == "thinking_delta") reasonPiece += cd.optString("thinking")
                                    if (piece.isEmpty()) piece = cd.optString("text", "")
                                }
                            }
                            if (piece.isEmpty() && j.has("candidates")) {
                                val c0 = j.optJSONArray("candidates")?.optJSONObject(0)
                                val frg = c0?.optString("finishReason") ?: ""
                                if (frg.isNotBlank()) { sawFinish = true; finishReason = frg }
                                val parts = c0?.optJSONObject("content")?.optJSONArray("parts")
                                if (parts != null) {
                                    for (pi in 0 until parts.length()) {
                                        val po = parts.optJSONObject(pi)
                                        if (po != null) {
                                            if (po.optBoolean("thought", false)) reasonPiece += po.optString("text")
                                            else piece += po.optString("text")
                                        }
                                    }
                                }
                            }
                            if (reasonPiece.isNotEmpty()) {
                                if (firstTokenMs < 0) firstTokenMs = System.currentTimeMillis() - startAt
                                reasonChars += reasonPiece.length
                            }
                            if (piece.isNotEmpty()) {
                                if (firstTokenMs < 0) firstTokenMs = System.currentTimeMillis() - startAt
                                sb.append(piece)
                            }
                            if ((piece.isNotEmpty() || reasonPiece.isNotEmpty()) && cancelKey.isNotBlank()) {
                                ygStreamStats[cancelKey] = JSONObject()
                                    .put("chars", sb.length + reasonChars)
                                    .put("bodyChars", sb.length)
                                    .put("reasonChars", reasonChars)
                                    .put("startedAt", startAt)
                                    .put("firstTokenMs", firstTokenMs)
                                    .put("done", false)
                            }
                        } catch (sseEx: Throwable) {
                            // 服务端流内 error 异常需要向外抛出；仅忽略非 JSON 的 ping 行
                            if (sseEx is java.io.IOException) throw sseEx
                        }
                    }
                    if (sb.isNotEmpty() && !sawDone && !sawFinish) {
                        // 流式中途被掐断（EOF 前未收到 [DONE] 或 finish_reason），视为断流异常交由前端自动重连而非代码修复
                        throw java.io.IOException("AI 流式连接中途断开（服务端提前关闭连接，内容未生成完整）")
                    }
                    if (cancelKey.isNotBlank()) {
                        ygStreamStats[cancelKey] = JSONObject().put("chars", sb.length + reasonChars).put("bodyChars", sb.length).put("reasonChars", reasonChars).put("startedAt", startAt).put("firstTokenMs", firstTokenMs).put("done", true)
                    }
                    if (sb.isEmpty() && nonSseSb.isNotEmpty()) {
                        // 服务端忽略 stream=true 返回了普通 JSON：从完整 body 中提取文本
                        val rawText = nonSseSb.toString().trim()
                        try {
                            val j = JSONObject(rawText)
                            var txt = ""
                            val ch = j.optJSONArray("choices")
                            if (ch != null && ch.length() > 0) txt = ch.optJSONObject(0)?.optJSONObject("message")?.optString("content") ?: ""
                            if (txt.isEmpty() && j.has("content")) {
                                val arr = j.optJSONArray("content")
                                if (arr != null) for (i in 0 until arr.length()) txt += (arr.optJSONObject(i)?.optString("text") ?: "")
                            }
                            if (txt.isEmpty() && j.has("candidates")) {
                                val parts = j.optJSONArray("candidates")?.optJSONObject(0)?.optJSONObject("content")?.optJSONArray("parts")
                                if (parts != null) for (pi in 0 until parts.length()) txt += (parts.optJSONObject(pi)?.optString("text") ?: "")
                            }
                            val u = extractNonStreamUsage(j)
                            return JSONObject().put("status", resp.code).put("url", resp.request.url.toString()).put("headers", hs)
                                .put("body", txt).put("text", txt).put("sseFallback", true).put("usage", u ?: JSONObject.NULL)
                                .put("elapsedMs", System.currentTimeMillis() - startAt)
                        } catch (_: Throwable) {
                            return JSONObject().put("status", resp.code).put("url", resp.request.url.toString()).put("headers", hs)
                                .put("body", rawText).put("text", rawText).put("elapsedMs", System.currentTimeMillis() - startAt)
                        }
                    }
                    val uOut = JSONObject().put("prompt_tokens", promptT).put("completion_tokens", compT).put("total_tokens", if (totalT > 0) totalT else promptT + compT)
                    return JSONObject().put("status", resp.code).put("url", resp.request.url.toString()).put("headers", hs)
                        .put("body", sb.toString()).put("text", sb.toString()).put("sse", true)
                        .put("usage", uOut).put("reasonChars", reasonChars).put("finishReason", finishReason).put("firstTokenMs", firstTokenMs).put("elapsedMs", System.currentTimeMillis() - startAt)
                }

                val bodyObj = resp.body
                val bytes = if (bodyObj != null) {
                    val out = java.io.ByteArrayOutputStream()
                    val ins = bodyObj.byteStream()
                    val buf = ByteArray(16384)
                    var total = 0L
                    while (true) {
                        if (cancelKey.isNotBlank() && ygCancelledKeys.contains(cancelKey)) {
                            call.cancel()
                            return JSONObject().put("status", -1).put("cancelled", true).put("error", "已手动终止").put("body", "")
                        }
                        val n = ins.read(buf)
                        if (n < 0) break
                        total += n
                        if (total > maxBytes) break
                        out.write(buf, 0, n)
                    }
                    out.toByteArray()
                } else ByteArray(0)
                var charset = Charsets.UTF_8
                for (hk in resp.headers.names()) {
                    if (hk.equals("Content-Type", true)) {
                        val m = Regex("charset=\\s*([\\w-]+)", RegexOption.IGNORE_CASE).find(resp.headers.values(hk).joinToString(", "))
                        if (m != null) charset = runCatching { java.nio.charset.Charset.forName(m.groupValues[1]) }.getOrDefault(Charsets.UTF_8)
                    }
                }
                val txt = try { String(bytes, charset) } catch (_: Throwable) { String(bytes, Charsets.UTF_8) }
                val outJ = JSONObject().put("status", resp.code).put("url", resp.request.url.toString()).put("headers", hs).put("body", txt)
                    .put("elapsedMs", System.currentTimeMillis() - startAt)
                // 非流式响应统一尝试提取纯文本与 usage（非流式降级重试时同样累计真实 Token）
                run {
                    try {
                        val j = JSONObject(txt)
                        val msg0 = j.optJSONArray("choices")?.optJSONObject(0)
                        var t = extractTextVal(msg0?.optJSONObject("message")?.opt("content"))
                        var finishReason = msg0?.optString("finish_reason", "") ?: ""
                        if (finishReason == "null") finishReason = ""
                        var rc = 0L
                        val mObj = msg0?.optJSONObject("message")
                        if (mObj != null) {
                            val rv = mObj.opt("reasoning_content") ?: mObj.opt("reasoning")
                            rc = extractTextVal(rv).length.toLong()
                        }
                        if (t.isEmpty() && j.has("content")) {
                            val arr = j.optJSONArray("content")
                            if (arr != null) for (i in 0 until arr.length()) {
                                val co = arr.optJSONObject(i)
                                if (co != null) { if (co.optString("type") == "thinking") rc += co.optString("thinking", "").length else t += co.optString("text", "") }
                            }
                        }
                        if (t.isEmpty() && j.has("candidates")) {
                            val parts = j.optJSONArray("candidates")?.optJSONObject(0)?.optJSONObject("content")?.optJSONArray("parts")
                            if (parts != null) for (pi in 0 until parts.length()) t += (parts.optJSONObject(pi)?.optString("text") ?: "")
                        }
                        if (t.isNotEmpty()) outJ.put("text", t)
                        outJ.put("reasonChars", rc)
                        if (finishReason.isNotEmpty()) outJ.put("finishReason", finishReason)
                        val u = extractNonStreamUsage(j)
                        if (u != null) outJ.put("usage", u)
                    } catch (_: Throwable) {}
                }
                return outJ
            }
        } catch (e: Throwable) {
            val wasCancelled = (cancelKey.isNotBlank() && ygCancelledKeys.contains(cancelKey)) || call.isCanceled()
            if (cancelKey.isNotBlank()) ygStreamStats.remove(cancelKey)
            if (wasCancelled) {
                return JSONObject().put("status", -1).put("cancelled", true).put("error", "已手动终止").put("body", "")
            }
            val em = e.message ?: e.javaClass.simpleName
            val nice = if (em.contains("timeout", true)) "连接超时或长时间无响应（timeout）" else em
            return JSONObject().put("status", -1).put("url", url).put("error", nice).put("body", "")
                .put("elapsedMs", System.currentTimeMillis() - startAt)
        } finally {
            unregisterYgCall(cancelKey, call)
        }
    }

    private val ygWsLock = Any()

    private fun ygWsSafeFile(dir: String, rel: String): File {
        val base = File(dir).canonicalFile
        val cleanRel = (rel ?: "").trim().replace('\\', '/').removePrefix("/")
        val target = if (cleanRel.isEmpty() || cleanRel == ".") base else File(base, cleanRel).canonicalFile
        val bp = base.canonicalPath
        val tp = target.canonicalPath
        require(tp == bp || tp.startsWith(bp + File.separator)) { "非法路径（禁止访问工作目录之外的文件）：$rel" }
        return target
    }

    private fun ygWsAtomicWrite(f: File, bytes: ByteArray) {
        f.parentFile?.mkdirs()
        val tmp = File(f.parentFile, f.name + ".tmp_" + System.nanoTime())
        tmp.writeBytes(bytes)
        Compat.atomicMove(tmp, f)
    }

    private fun ygWsRootDir(p: JSONObject): File {
        val custom = p.optString("workspaceRoot", "").trim()
        if (custom.isNotEmpty()) return File(custom)
        if (platformName == "android") return File(store.dir, "YuanGouWorkspaces")
        val home = System.getProperty("user.home") ?: store.dir.absolutePath
        val docs = File(home, "Documents")
        val baseOk = runCatching { if (!docs.exists()) docs.mkdirs(); docs.exists() && docs.canWrite() }.getOrDefault(false)
        return if (baseOk) File(docs, "UYouMu-YuanGou") else File(store.dir, "YuanGouWorkspaces")
    }

    private fun ygWsHandle(method: String, p: JSONObject): JSONObject {
        when (method) {
            "yg.wsInit" -> {
                val taskId = p.optString("taskId", "task_" + System.currentTimeMillis()).replace(Regex("[^A-Za-z0-9_-]"), "").take(24).ifBlank { "task" }
                val rawTitle = p.optString("title", "untitled")
                val safeTitle = rawTitle.replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "_").trim().take(24).ifBlank { "rule" }
                val folderName = "${taskId}_${safeTitle}"
                val root = ygWsRootDir(p)
                val dir = File(root, folderName)
                synchronized(ygWsLock) {
                    dir.mkdirs()
                    File(dir, "samples").mkdirs()
                    File(dir, "images").mkdirs()
                    File(dir, "history").mkdirs()
                    val readme = File(dir, "README.txt")
                    if (!readme.exists()) {
                        readme.writeText("优幕 · 源构工坊本地工作文件夹\n\n" +
                            "这个文件夹由源构工坊自动创建和管理（工作模式与豆包办公模式相同）。\n" +
                            "- requirement.md：你的原始需求与历次补充修改要求\n" +
                            "- main.js / manifest.json：AI 正在编写与实测的源/插件代码与清单\n" +
                            "- skeleton.js：官方契约参考骨架\n" +
                            "- notes.md：AI 记录的分析笔记与已确认接口规律\n" +
                            "- samples/：本地抓取的真实网页样本 HTML（未删减）与样本索引 index.json\n" +
                            "- images/：你上传/粘贴的参考图片\n" +
                            "- history/：每次实测前的历史代码快照（出错可回溯）\n" +
                            "- report.json：最近一次本地沙箱实测门禁报告\n" +
                            "- task.json：当前任务进度、Token 与用时统计\n" +
                            "- session.json：AI 多轮工作上下文（重启软件后可断点继续）\n" +
                            "- agent.log：完整工作日志\n\n" +
                            "任务 ID：$taskId\n", Charsets.UTF_8)
                    }
                }
                return JSONObject().put("ok", true).put("dir", dir.canonicalPath).put("root", root.canonicalPath)
            }
            "yg.wsWrite" -> {
                val f = ygWsSafeFile(p.optString("dir"), p.optString("path"))
                val append = p.optBoolean("append", false)
                synchronized(ygWsLock) {
                    if (append) {
                        f.parentFile?.mkdirs()
                        val bytes = if (p.has("base64") && p.optString("base64").isNotEmpty()) Compat.b64Decode(p.optString("base64"))
                            else p.optString("text", "").toByteArray(Charsets.UTF_8)
                        f.appendBytes(bytes)
                    } else {
                        val bytes = if (p.has("base64") && p.optString("base64").isNotEmpty()) Compat.b64Decode(p.optString("base64"))
                            else p.optString("text", "").toByteArray(Charsets.UTF_8)
                        ygWsAtomicWrite(f, bytes)
                    }
                }
                return JSONObject().put("ok", true).put("path", f.canonicalPath).put("size", f.length())
            }
            "yg.wsRead" -> {
                val f = ygWsSafeFile(p.optString("dir"), p.optString("path"))
                if (!f.exists() || f.isDirectory) return JSONObject().put("ok", false).put("error", "文件不存在：" + p.optString("path")).put("text", "")
                if (p.optBoolean("asBase64", false)) {
                    val bytes = f.readBytes()
                    if (bytes.size > 6 * 1024 * 1024) return JSONObject().put("ok", false).put("error", "图片文件过大")
                    return JSONObject().put("ok", true).put("base64", Compat.b64Encode(bytes)).put("size", bytes.size)
                }
                val text = String(f.readBytes(), Charsets.UTF_8)
                val total = text.length
                val off = p.optInt("offset", 0).coerceIn(0, total)
                val len = p.optInt("length", 8000).coerceIn(1, 80000)
                val end = minOf(total, off + len)
                return JSONObject().put("ok", true).put("text", text.substring(off, end)).put("offset", off).put("totalChars", total).put("eof", end >= total).put("size", f.length())
            }
            "yg.wsList" -> {
                val base = ygWsSafeFile(p.optString("dir"), p.optString("path", ""))
                val arr = JSONArray()
                if (base.exists()) {
                    val baseCanon = base.canonicalPath
                    val list = ArrayList<File>()
                    fun walk(d: File, depth: Int) {
                        if (depth > 4 || list.size > 600) return
                        val ch = d.listFiles() ?: return
                        for (c in ch) {
                            if (list.size > 600) break
                            list.add(c)
                            if (c.isDirectory) walk(c, depth + 1)
                        }
                    }
                    if (base.isDirectory) walk(base, 0) else list.add(base)
                    list.sortBy { it.name }
                    for (c in list.sortedBy { it.canonicalPath }) {
                        val rel = c.canonicalPath.removePrefix(baseCanon).trimStart('\\', '/').replace('\\', '/')
                        arr.put(JSONObject().put("path", rel).put("size", if (c.isDirectory) 0 else c.length()).put("isDir", c.isDirectory).put("mtime", c.lastModified()))
                    }
                }
                return JSONObject().put("ok", true).put("files", arr)
            }
            "yg.wsDelete" -> {
                val f = ygWsSafeFile(p.optString("dir"), p.optString("path", ""))
                if (f.canonicalPath == File(p.optString("dir")).canonicalPath && !p.optBoolean("deleteRoot", false)) {
                    return JSONObject().put("ok", false).put("error", "拒绝删除整个工作区（未指定 deleteRoot）")
                }
                synchronized(ygWsLock) {
                    fun rm(x: File) { if (x.isDirectory) x.listFiles()?.forEach { rm(it) }; x.delete() }
                    if (f.exists()) rm(f)
                }
                return JSONObject().put("ok", true)
            }
            "yg.wsOpen" -> {
                val dir = p.optString("dir")
                if (dir.isBlank() || !File(dir).exists()) return JSONObject().put("ok", false).put("error", "工作目录不存在")
                val canOpen = platformName != "android"
                if (canOpen) {
                    runCatching {
                        when (platformName) {
                            "windows" -> ProcessBuilder("explorer.exe", dir).start()
                            "macos" -> ProcessBuilder("open", dir).start()
                            else -> ProcessBuilder("xdg-open", dir).start()
                        }
                    }
                }
                return JSONObject().put("ok", true).put("supported", canOpen).put("dir", dir)
            }
        }
        return JSONObject().put("ok", false).put("error", "unknown yg.ws method: $method")
    }

    private fun handle(method: String, p: JSONObject): Any? {
        if (method.startsWith("native.")) return NativeReflector.handle(method, p)
        if (method.startsWith("qr.") || method == "device.decodeQrImage") return QrCore.handle(method, p)
        return when (method) {
            "yg.http" -> return ygHttpHandle(p)
            "yg.renderPage" -> return WebRenderBridge.render(p)
            "yg.httpProgress" -> {
                val key = p.optString("cancelKey", "")
                val st = ygStreamStats[key]
                return JSONObject().put("chars", st?.optLong("chars", 0L) ?: 0L)
                    .put("bodyChars", st?.optLong("bodyChars", st?.optLong("chars", 0L) ?: 0L) ?: 0L)
                    .put("reasonChars", st?.optLong("reasonChars", 0L) ?: 0L)
                    .put("startedAt", st?.optLong("startedAt", 0L) ?: 0L)
                    .put("firstTokenMs", st?.optLong("firstTokenMs", -1L) ?: -1L)
                    .put("done", st?.optBoolean("done", false) ?: false)
            }
            "yg.cancelHttp" -> {
                val key = p.optString("cancelKey", "").trim()
                if (key.isNotBlank()) {
                    ygCancelledKeys.add(key)
                    synchronized(ygHttpLock) {
                        ygActiveCalls[key]?.forEach { runCatching { it.cancel() } }
                        ygActiveCalls.remove(key)
                    }
                    ygStreamStats.remove(key)
                    // 60 秒后清理取消标记，避免内存累积；同 key 若稍后重发由前端重新生成新 runKey 避免冲突
                    Thread({
                        try { Thread.sleep(60000L); ygCancelledKeys.remove(key) } catch (_: Throwable) {}
                    }, "yg-cancel-clean").apply { isDaemon = true; start() }
                }
                return JSONObject().put("cancelled", true)
            }
            "yg.packZip" -> {
                val mfRaw = p.optString("manifest")
                val mfObj = runCatching { JSONObject(mfRaw) }.getOrDefault(JSONObject())
                val uiHtml = p.optString("ui", "")
                if (uiHtml.isNotBlank()) {
                    val cu = mfObj.optJSONObject("customUi") ?: JSONObject().put("enabled", true)
                    if (!cu.has("entry")) cu.put("entry", "ui/index.html")
                    cu.put("themeAdaptive", cu.optBoolean("themeAdaptive", true))
                    mfObj.put("customUi", cu)
                    val tagsArr = mfObj.optJSONArray("tags") ?: JSONArray()
                    val hasTag = (0 until tagsArr.length()).any { tagsArr.optString(it).replace(" ", "") == "UI布局" }
                    if (!hasTag) tagsArr.put("UI 布局")
                    mfObj.put("tags", tagsArr)
                }
                val mf = if (mfObj.length() > 0) mfObj.toString() else mfRaw
                val mj = p.optString("main")
                val bos = java.io.ByteArrayOutputStream()
                java.util.zip.ZipOutputStream(bos).use { z ->
                    z.putNextEntry(java.util.zip.ZipEntry("manifest.json")); z.write(mf.toByteArray(Charsets.UTF_8)); z.closeEntry()
                    z.putNextEntry(java.util.zip.ZipEntry("main.js")); z.write(mj.toByteArray(Charsets.UTF_8)); z.closeEntry()
                    if (uiHtml.isNotBlank()) {
                        z.putNextEntry(java.util.zip.ZipEntry("ui/index.html")); z.write(uiHtml.toByteArray(Charsets.UTF_8)); z.closeEntry()
                    }
                }
                return JSONObject().put("base64", Compat.b64Encode(bos.toByteArray()))
            }
            "yg.tasksSave" -> {
                val arr = p.optJSONArray("tasks") ?: JSONArray()
                val imgs = p.optJSONObject("images") ?: JSONObject()
                val rootJ = JSONObject().put("version", 2).put("savedAt", System.currentTimeMillis()).put("tasks", arr).put("images", imgs)
                synchronized(ygTasksLock) { store.saveObj("yg_tasks.json", rootJ) }
                return JSONObject().put("ok", true).put("count", arr.length())
            }
            "yg.tasksLoad" -> {
                val o = synchronized(ygTasksLock) { store.obj("yg_tasks.json") }
                return JSONObject().put("tasks", o.optJSONArray("tasks") ?: JSONArray())
                    .put("images", o.optJSONObject("images") ?: JSONObject())
                    .put("savedAt", o.optLong("savedAt", 0L))
            }
            "yg.wsInit", "yg.wsWrite", "yg.wsRead", "yg.wsList", "yg.wsDelete", "yg.wsOpen" -> {
                return ygWsHandle(method, p)
            }
            "yg.testModule" -> {
                val id = p.optString("id")
                val fn = p.optString("fn")
                val args = p.optJSONArray("args") ?: JSONArray()
                val raw = runtime.call(id, fn, args)
                return JSONObject().put("resultJson", raw)
            }
            "app.info" -> {
                val o = JSONObject()
                o.put("platform", platformName)
                o.put("nativeWindowDecorations",false)
                o.put("version", AppTransfer.VERSION)
                o.put("name", "优幕")
                o.put("proxyBase", proxy.base)
                o.put("proxyToken", proxy.accessToken)
                o.put("dataDir", store.dir.absolutePath)
                return o
            }

            "watch.start" -> return watch.start()
            "watch.poll" -> return watch.watchPoll()
            "watch.discover" -> return watch.discover(p.optString("ip"))
            "watch.connect" -> return watch.send(JSONObject().put("peer",p.getString("peer")).put("kind","watch"))
            "watch.confirm" -> return watch.confirm(p)
            "watch.publish" -> return watch.watchPublish(p)
            "watch.media" -> return watch.watchMedia(p)
            "watch.releaseMedia" -> {watch.releaseMedia();return true}
            "watch.stop" -> {watch.close();return true}
            "lan.start" -> return lan.start()
            "lan.status" -> return lan.status()
            "lan.discover" -> return lan.discover(p.optString("ip"))
            "lan.send" -> return synchronized(migrationLanLock){require(p.optString("kind")!="cache"||!downloads.migrationActive()){ "请先结束本地迁移" };lan.send(p)}
            "lan.confirm" -> return lan.confirm(p)
            "lan.action" -> return lan.action(p)
            "lan.cancel" -> {lan.cancel();return true}
            "lan.stop" -> {lan.close();return true}
            "lan.detach" -> {lan.detach(true);return true}
            "data.export" -> return store.exportViewingData()
            "data.backup" -> return store.backupViewingData()
            "data.backups" -> return store.listViewingBackups()
            "data.readBackup" -> return store.readViewingBackup(p.getString("name"))
            "data.import" -> return store.importViewingData(p.getString("text"),p.optBoolean("replace"))
            "data.fetch" -> return AppTransfer.fetch(p.getString("url"))
            "data.upload" -> return AppTransfer.upload(p.getString("url"),store.exportViewingData().toString(2))
            "app.remoteConfig" -> return remoteApp.check()
            "noticeImage.read" -> return JSONObject().put("png",noticeImages.read(p.getInt("slot"),p.getString("url")) ?: JSONObject.NULL)
            "noticeImage.write" -> return noticeImages.write(p.getInt("slot"),p.getString("url"),p.getString("png"))
            "app.updateLog" -> {
                val url = "https://pub-eb04bc07615c478999ef6ea4cc366e3b.r2.dev/json/%E4%BC%98%E5%B9%95/update_log.json"
                val response = Http.request("GET", url, mapOf("Accept" to "application/json", "Cache-Control" to "no-cache"), null, 15000, true, 2L * 1024 * 1024)
                require(response.status in 200..299) { "HTTP ${response.status}" }
                return JSONArray(String(response.body, Charsets.UTF_8).removePrefix("\uFEFF"))
            }
            "layout.export" -> return store.exportLayout()
            "layout.import" -> return store.importLayout(p.getJSONObject("data").toString())
            "layout.backup" -> return store.backupLayout()
            "layout.backups" -> return store.listLayoutBackups()
            "layout.restore" -> return store.restoreLayout(p.getString("name"))
            "settings.all" -> return store.settings()
            "settings.get" -> return store.settings().opt(p.optString("key"))
            "cast.discover" -> return dlna.discover()
            "cast.load" -> {
                if(p.optString("cacheId").isNotBlank()) {
                    val cached=downloads.play(p.getString("cacheId"))
                    p.put("localProxyUrl",cached.getString("url")).put("hls",cached.getBoolean("hls"))
                } else if(p.optBoolean("relay")) {
                    val media=p.optJSONObject("media")?:error("缺少投屏媒体信息")
                    require(!media.has("cencKey")&&!media.has("hlsKey")){"电视不支持该媒体保护协议"}
                    val headers=HashMap<String,String>()
                    media.optJSONObject("headers")?.let{h->for(k in h.keys())headers[k]=h.optString(k)}
                    val prepared=proxy.prepare(media.getString("url"),media.optString("referer"),headers,media.optString("playlist").takeIf{it.isNotBlank()},media.optBoolean("hls"))
                    p.put("localProxyUrl",prepared.getString("url")).put("hls",prepared.getBoolean("hls"))
                }else p.remove("localProxyUrl")
                return dlna.load(p)
            }
            "cast.status" -> return dlna.status()
            "cast.command" -> return dlna.command(p)
            "downloads.list" -> return downloads.list()
            "mcache.list" -> return mediaCache.list()
            "mcache.add" -> return mediaCache.add(p)
            "mcache.action" -> return mediaCache.action(p)
            "mcache.novelChapter" -> return mediaCache.novelChapter(p)
            "mcache.comicPages" -> return mediaCache.comicPages(p)
            "mcache.matchStatus" -> return mediaCache.matchStatus(p)
            "downloads.merge" -> return downloads.merge(p)
            "home.snapshot.get" -> return store.obj("home-snapshot.json")
            "home.snapshot.save" -> { val data=p.getJSONObject("snapshot");require(data.toString().toByteArray(Charsets.UTF_8).size<=2*1024*1024);store.saveObj("home-snapshot.json",data);return true }
            "downloads.path" -> return downloads.path()
            "downloads.migration.status" -> return downloads.migrationStatus()
            "downloads.migration.start" -> return synchronized(migrationLanLock){
                require(platformName=="windows"){"仅 Windows 支持本地迁移"}
                val status=lan.status();require(status.optString("phase")=="idle"||status.optBoolean("finished")){"请先结束局域网传输"}
                downloads.migrationStart()
            }
            "downloads.migration.action" -> return downloads.migrationAction(p.getString("action"))
            "downloads.add" -> return downloads.add(p)
            "downloads.action" -> return downloads.action(p)
            "downloads.play" -> return downloads.play(p.getString("id"))
            "source.switch" -> {
                val id = p.optString("id").trim()
                if (id.isBlank()) throw IllegalArgumentException("目标源不能为空")
                val prevCs = store.settings().optString("currentSource", "")
                val prevAp = store.settings().optString("activePluginId", "")
                val isPlg = if (p.has("isPlugin") && !p.isNull("isPlugin")) p.optBoolean("isPlugin", false) else pluginCenter.isPluginManagedSource(id)
                store.updateSettings { st ->
                    st.put("currentSource", id)
                    if (isPlg) {
                        st.put("activePluginId", id)
                        if (prevCs.isNotBlank() && prevCs != id && !pluginCenter.isPluginManagedSource(prevCs)) {
                            st.put("prevSourceBeforePlugin", prevCs)
                            st.put("lastNonPluginSource", prevCs)
                        }
                    } else {
                        st.put("activePluginId", "")
                        st.put("lastNonPluginSource", id)
                    }
                }
                runCatching { if (modules.manifest(id) != null && !modules.isEnabled(id)) modules.setEnabled(id, true) }
                val mfT = modules.manifest(id)
                if (isPlg && (id == "hongguo" || mfT?.optString("bridgeManaged") == "hongguo" || mfT?.optBoolean("youmuExclusive", false) == true)) {
                    runCatching { bridgeManager.startAsync() }
                }
                runCatching { eventSink?.invoke("sourceChanged", JSONObject().put("source", id).put("currentSource", id).put("activePluginId", store.settings().optString("activePluginId")).toString()) }
                return JSONObject().put("ok", true).put("currentSource", id).put("activePluginId", store.settings().optString("activePluginId"))
            }
            "settings.set" -> {
                val key=p.optString("key");val value=p.opt("value")
                store.setSetting(key, value)
                if (key == "currentSource" && value is String && value.isNotBlank()) {
                    if (pluginCenter.isPluginManagedSource(value)) {
                        store.setSetting("activePluginId", value)
                        runCatching { if (modules.manifest(value) != null) modules.setEnabled(value, true) }
                    } else {
                        store.setSetting("lastNonPluginSource", value)
                        if (store.settings().optString("activePluginId", "").isNotBlank()) store.setSetting("activePluginId", "")
                        runCatching { if (modules.manifest(value) != null && !modules.isEnabled(value)) modules.setEnabled(value, true) }
                    }
                }
                remoteApp.noteUserThemeSetting(key, value)
                if(key=="downloadThreads")downloads.pump()
                return true
            }
            "themes.list" -> return themes.list()
            "themes.css" -> return themes.css(p.optString("id"))
            "themes.install" -> {
                val bytes = Compat.b64Decode(p.optString("base64"))
                return themes.installZip(bytes, null, null, "local")
            }
            "themes.installUrl" -> return themes.installFromUrl(p.optString("url"), null, null)
            "themes.remoteCatalog" -> return themes.remoteCatalog()
            "themes.previewCss" -> return themes.previewRemoteCss(p.optString("url"), p.optString("localId").ifBlank { null })
            "themes.installRemote" -> return themes.installFromRemote(p.optString("url"), p.optString("title"), p.optString("desc"), p.optString("localId").ifBlank { null }) { recv, total ->
                runCatching { eventSink?.invoke("themeDownload", JSONObject().put("id", p.optString("localId")).put("received", recv).put("total", total).toString()) }
            }
            "themes.export" -> {
                val built = if(p.optString("css").isNotBlank()) {
                    val pair = themes.buildThemeZip(p.optString("name"), p.optString("css"))
                    val safe = (p.optString("name").ifBlank { "优幕外观主题" }).replace(Regex("[\\\\/:*?\"<>|]"), "_")
                    Pair(pair.first, (if(safe.endsWith(".zip", true)) safe else safe + ".zip"))
                } else themes.exportZip(p.optString("id"))
                return JSONObject().put("name", built.second).put("base64", Compat.b64Encode(built.first))
            }
            "themes.installCss" -> {
                val pair = themes.buildThemeZip(p.optString("name"), p.optString("css"))
                return themes.installZip(pair.first, pair.second, p.optString("name"), "local")
            }
            "themes.delete" -> {
                val id = ThemeStore.normalizeId(p.optString("id")) ?: error("主题 ID 无效")
                themes.delete(id)
                if (store.settings().optString("appearance") == id) {
                    store.setSetting("appearance", "studio")
                    remoteApp.noteUserThemeSetting("appearance", "studio")
                }
                return true
            }

            "liveSources.list" -> return liveSources.list()
            "liveSources.save" -> return liveSources.save(p)
            "liveSources.delete" -> return liveSources.delete(p.getJSONArray("ids").let{a->(0 until a.length()).map{a.getString(it)}.toSet()})
            "liveSources.import" -> return liveSources.importText(p.getString("text"))
            "liveSources.importZip" -> return liveSources.importZip(Compat.b64Decode(p.getString("base64")))
            "liveSources.export" -> return liveSources.export(p.getJSONArray("ids").let{a->(0 until a.length()).map{a.getString(it)}.toSet()})
            "category.filters" -> return CategoryCatalog.filters()
            "category.list" -> return CategoryCatalog.list(p)
            "index.list" -> return modules.indexWithState(true)
            "modules.list" -> {
                val arr = modules.installed()
                val outArr = org.json.JSONArray()
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val cp = org.json.JSONObject(o.toString())
                    cp.put("pluginManaged", runCatching { pluginCenter.isPluginManagedSource(cp.optString("id")) }.getOrDefault(false))
                    cp.put("customUi", runCatching { customUiInfoFor(cp.optString("id")) != null }.getOrDefault(false))
                    outArr.put(cp)
                }
                return outArr
            }
            "modules.installUrl" -> return modules.installUrl(p.optString("url"))
            "modules.importBundle" -> return modules.importBundle(Compat.b64Decode(p.getString("base64")))
            "modules.installZip" -> {
                val bytes = Compat.b64Decode(p.optString("base64"))
                return modules.installZip(bytes)
            }
            "modules.installText" -> return modules.installText(p.optString("text"))
            "modules.installFiles" -> return modules.installFiles(p.optString("manifest"), p.optString("main"))
            "modules.enable" -> { modules.setEnabled(p.optString("id"), p.optBoolean("enabled", true)); return true }
            "modules.uninstall" -> { modules.uninstall(p.optString("id")); return true }
            "pluginCenter.list" -> return pluginCenter.list(p.optBoolean("force", false))
            "pluginCenter.updates" -> return pluginCenter.updates()
            "pluginCenter.download" -> { pluginCenter.download(p.optString("key"), p.optBoolean("activate", true)); return true }
            "pluginCenter.pause" -> { pluginCenter.pause(p.optString("key")); return true }
            "pluginCenter.resume" -> { pluginCenter.resume(p.optString("key")); return true }
            "pluginCenter.cancel" -> { pluginCenter.cancel(p.optString("key")); return true }
            "pluginCenter.clearTask" -> { pluginCenter.clearTask(p.optString("key")); return true }
            "pluginCenter.activate" -> { val mid = p.optString("moduleId").ifBlank { p.optString("id") }; pluginCenter.activate(mid); return JSONObject().put("ok", true).put("moduleId", mid).put("needsBridge", pluginCenter.needsBridgeFor(mid)) }
            "pluginCenter.deactivate" -> return pluginCenter.deactivate()
            "pluginCenter.uninstall" -> return pluginCenter.uninstall(p.optString("key"), p.optString("moduleId"))
            "pluginCenter.installLocal" -> return pluginCenter.installLocal(p.optString("base64"), p.optString("name"), p.optBoolean("activate", true))
                        "pluginCustomUi.status" -> {
                val directId = p.optString("id").trim()
                val mid = if (directId.isNotEmpty()) directId else customUiModuleId(p)
                val info = customUiInfoFor(mid, true) ?: JSONObject().put("enabled", false)
                info.put("currentSource", store.settings().optString("currentSource"))
                info.put("activeModuleId", store.settings().optString("activePluginId"))
                return info
            }
            "pluginCustomUi.info" -> { val did = p.optString("id").trim(); return customUiInfoFor(if (did.isNotEmpty()) did else customUiModuleId(p), true) ?: JSONObject().put("enabled", false) }
            "pluginCustomUi.html" -> {
                val mid = customUiModuleId(p)
                val info = customUiInfoFor(mid, true) ?: throw IllegalStateException("该插件没有自定义 UI 布局")
                val dir = PluginUiSupport.moduleDir(store, mid) ?: throw IllegalStateException("插件目录不存在")
                val entry = info.optString("entry", "ui/index.html")
                val reqPage = p.optString("page").trim()
                val rel = if (reqPage.isNotEmpty()) reqPage else entry
                val html = PluginUiSupport.readHtmlInline(dir, rel)
                return JSONObject().put("html", html).put("entry", rel).put("moduleId", mid).put("title", info.optString("title"))
            }
            "pluginCustomUi.call" -> {
                val mid = p.optString("id").trim().ifEmpty { customUiModuleId(p) }
                customUiInfoFor(mid, true) ?: throw IllegalStateException("该插件没有自定义 UI 布局")
                val fn = p.optString("fn").trim()
                require(Regex("^[A-Za-z_$][A-Za-z0-9_$]{0,48}$").matches(fn)) { "非法的插件函数名" }
                val args = p.optJSONArray("args") ?: JSONArray()
                return runtime.callResult(mid, fn, args, emptySet(), true)
            }
            "pluginCustomUi.asset" -> {
                val mid = p.optString("id").trim().ifEmpty { customUiModuleId(p) }
                val dir = PluginUiSupport.moduleDir(store, mid) ?: throw IllegalStateException("插件目录不存在")
                return PluginUiSupport.readAssetDataUri(dir, p.optString("path")) ?: JSONObject().put("error", "资源不存在")
            }
            "pluginCustomUi.proxyImg" -> {
                val u = p.optString("url").trim()
                val ref = p.optString("referer").trim().ifEmpty { null }
                val hs = HashMap<String, String>()
                p.optJSONObject("headers")?.let { jo -> for (k in jo.keys()) hs[k] = jo.optString(k) }
                return proxy.urlFor(u, ref, hs) + "&img=1"
            }
            "pluginCustomUi.check" -> {
                val mid = p.optString("id").trim()
                val mf = modules.manifest(mid) ?: return JSONObject().put("ok", false).put("error", "临时模块不存在")
                val cu = mf.optJSONObject("customUi") ?: JSONObject()
                val info = customUiInfoFor(mid)
                if (!PluginUiSupport.hasCustomUiEnabled(mf) || info == null) return JSONObject().put("ok", false).put("error", "manifest 未声明 customUi（或缺少「UI 布局」标识）或模块内缺少 ui/index.html 自定义 UI 文件")
                if (!cu.optBoolean("enabled", true)) return JSONObject().put("ok", false).put("error", "manifest.customUi.enabled 被设为 false，请启用自定义 UI")
                val dir = PluginUiSupport.moduleDir(store, mid)
                val html = if (dir != null) PluginUiSupport.readHtmlInline(dir, info.optString("entry")) else ""
                if (html.length < 1500 || (!html.contains("<div") && !html.contains("<section") && !html.contains("<main"))) {
                    return JSONObject().put("ok", false).put("error", "自定义 UI HTML 内容过于简陋或不完整（仅 " + html.length + " 字符），请编写完整精美的页面布局与交互脚本")
                }
                if (cu.optString("type").isBlank() && cu.optString("bizType").isBlank()) {
                    return JSONObject().put("ok", false).put("error", "manifest.customUi 缺少类型声明 type（如 \"视频\"/\"音乐\"/\"漫画\"/\"小说\" 或其他自定义类型）")
                }
                return JSONObject().put("ok", true).put("entry", info.optString("entry")).put("size", html.length).put("contentType", info.optString("contentType")).put("bizType", info.optString("bizType"))
            }
            "pluginCenter.moduleTypes" -> return pluginCenter.moduleTypes()
            "pluginCenter.bridgeState" -> return bridgeManager.stateJson()
            "pluginCenter.bridgeStart" -> { bridgeManager.startLocalAsync(); return bridgeManager.stateJson() }
            "pluginCenter.bridgeStop" -> return bridgeManager.stopLocal()
            "pluginCenter.bridgeConfig" -> { bridgeManager.configureCustom(p.optString("url"), p.optString("key"), p.optBoolean("lanEnabled", false)); return bridgeManager.stateJson() }
            "pluginCenter.bridgePairing" -> return bridgeManager.pairingInfo()
            "expand.list" -> return expand.list(p.optBoolean("force", false), p.optString("url").takeIf { it.startsWith("http") })
            "expand.updates" -> return expand.updates()
            "expand.download" -> { expand.download(p.optString("key")); return true }
            "expand.pause" -> { expand.pause(p.optString("key")); return true }
            "expand.resume" -> { expand.resume(p.optString("key")); return true }
            "expand.cancel" -> { expand.cancel(p.optString("key")); return true }
            "expand.clearTask" -> { expand.clearTask(p.optString("key")); return true }
            "expand.uninstall" -> { expand.uninstall(p.optString("key")); return true }
            "expand.open" -> return expand.openPayload(p.optString("key"))
            "expand.readAsset" -> return expand.readAssetJson(p.optString("key"), p.optString("path"))
            "expand.http" -> return expand.httpProxy(p)
            "expand.serviceHttp" -> return expand.serviceHttp(p)
            "expand.serviceStart" -> return expand.serviceStart(p.optString("key"))
            "expand.serviceStop" -> { expand.serviceStop(p.optString("key")); return true }
            "expand.importLocal" -> return expand.installLocal(p.optString("base64"), p.optString("name", "本地拓展.zip"))
            "expand.exportBase64" -> {
                val ka = p.optJSONArray("keys")
                val keys = if (ka != null) (0 until ka.length()).map { ka.optString(it) } else listOf(p.optString("key"))
                return expand.exportZipBase64(keys)
            }
            "modules.probe" -> { val id=p.getString("id");return SourceProbe.run(id,modules.manifest(id)?:error("模块未安装"),runtime) }
            "kernels.list" -> return kernels?.list() ?: JSONArray()
            "kernels.status" -> return kernels?.status() ?: JSONObject()
            "kernels.install" -> { require(p.optBoolean("trusted")){"请确认信任下载源"};return (kernels?:error("仅 Windows 支持")).install(p.getString("id")) }
            "kernels.url" -> return (kernels?:error("仅 Windows 支持")).url(p.getString("id"))
            "modules.reorder" -> { modules.reorder(p.optJSONArray("ids") ?: JSONArray()); return true }
            "modules.readFiles" -> {
                val id = p.optString("id")
                val manifest = modules.manifest(id) ?: error("模块未安装")
                return JSONObject().put("manifest", manifest.toString(2)).put("main", modules.mainJs(id))
            }
            "modules.replaceFiles" -> {
                val id = p.optString("id")
                require(modules.manifest(id) != null) { "模块未安装" }
                val manifest = JSONObject(p.optString("manifest"))
                require(manifest.optString("id") == id) { "编辑时不能修改模块 ID" }
                return modules.install(manifest, p.optString("main"))
            }
            "modules.edit" -> { modules.edit(p.optString("id"), p.optString("name")); return true }
            "modules.update" -> return modules.update(p.optString("id"))
            "modules.installIndex" -> return modules.update(p.optString("id"), false, false, p.optString("version"))
            "modules.reinstallIndex" -> return modules.update(p.optString("id"), true, true, p.optString("version"))
            "modules.checkUpdates" -> {
                if (modules.installed().length() == 0) return JSONArray()
                if (p.optBoolean("force", false)) modules.index(true)
                return modules.updates()
            }

            "source.categories" -> {
                val source = p.optString("source")
                runCatching { if (modules.manifest(source) != null && !modules.isEnabled(source)) modules.setEnabled(source, true) }
                return callModuleTransientRetry(source, "categories") {
                    runtime.callResult(source, "categories", JSONArray().put(p.optBoolean("force", false)))
                }
            }
            "source.catalog" -> {
                val source = p.optString("source")
                runCatching { if (modules.manifest(source) != null && !modules.isEnabled(source)) modules.setEnabled(source, true) }
                val catArgs = JSONArray().put(p.optInt("page", 1)).put(p.optString("category")).let { args -> val filters=p.optJSONObject("filters");if(filters!=null&&filters.length()>0)args.put(filters) else args }
                val catIds = (p.optJSONArray("knownIds") ?: JSONArray()).let { ids -> (0 until minOf(ids.length(), 10000)).map { ids.optString(it) }.toSet() }
                return callModuleTransientRetry(source, "catalog") {
                    runtime.callResult(source, "catalogPage", catArgs, catIds)
                }
            }
            "source.search" -> {
                val source = p.optString("source")
                runCatching { if (modules.manifest(source) != null && !modules.isEnabled(source)) modules.setEnabled(source, true) }
                val q = p.optString("query")
                if (q.isNotBlank()) store.addSearchHistory(q)
                return runtime.callResult(source, "search", JSONArray().put(p.optInt("page", 1)).put(q))
            }
            "source.detail" -> {
                val source = p.optString("source")
                runCatching { if (modules.manifest(source) != null && !modules.isEnabled(source)) modules.setEnabled(source, true) }
                val r = runtime.callResult(source, "detail", JSONArray().put(p.optString("sourceId")).put(p.optInt("lineIndex", 0)))
                cleanTvboxResult(r)
                return pluginCenter.decorateDetail(r, source)
            }
            "source.comicPages" -> {
                val source = p.optString("source")
                val chRef = p.optString("chapterUrl").ifBlank { p.optString("sourceId") }
                try {
                    return runtime.callResult(source, "comicPages", JSONArray().put(chRef))
                } catch (e: Throwable) {
                    val m = e.message ?: ""
                    if (!m.contains("comicPages") && !m.contains("未导出")) throw e
                }
                return runtime.comicPagesFallback(source, chRef)
            }
            "source.novelContent" -> {
                val source = p.optString("source")
                val chObj = p.optJSONObject("chapter") ?: JSONObject().put("url", p.optString("chapterUrl")).put("chapterUrl", p.optString("chapterUrl")).put("sourceId", p.optString("sourceId")).put("cid", p.optString("cid")).put("title", p.optString("title"))
                val args = JSONArray().put(chObj)
                val first = runCatching { runtime.callResult(source, "readChapter", args) }.getOrNull()
                if (first != null && first.toString().isNotBlank() && first.toString() != "null") return first
                val second = runCatching { runtime.callResult(source, "chapterContent", args) }.getOrNull()
                if (second != null && second.toString().isNotBlank() && second.toString() != "null") return second
                return runCatching { runtime.callResult(source, "resolveMedia", JSONArray().put(JSONObject().put("source", source).put("chapter", chObj).put("dramaId", p.optString("dramaId")))) }.getOrNull()
            }
            "source.resolve" -> {
                val source = p.optString("source")
                val task = JSONObject()
                task.put("dramaId", p.optString("dramaId"))
                task.put("chapter", p.optJSONObject("chapter") ?: JSONObject())
                task.put("source", source)
                task.put("dramaTitle", p.optString("dramaTitle"))
                task.put("index", p.optJSONObject("chapter")?.optInt("currentEpisode", p.optInt("index", 1)) ?: p.optInt("index", 1))
                if (p.has("lineIndex")) task.put("lineIndex", p.optInt("lineIndex", -1))
                task.put("downloadQuality", 0)
                task.put("definition", p.optString("definition", ""))
                task.put("quality", p.optString("quality", ""))
                return runtime.callResult(source, "resolveMedia", JSONArray().put(task))
            }
            "source.cover" -> {
                val source = p.optString("source")
                val drama = p.optJSONObject("drama") ?: JSONObject()
                val mf = modules.manifest(source) ?: return JSONObject.NULL
                val caps = mf.optJSONArray("capabilities") ?: JSONArray()
                if ((0 until caps.length()).none { caps.optString(it) == "cover" }) return JSONObject.NULL
                val sourceId = p.optString("sourceId").ifBlank { drama.optString("sourceId").ifBlank { drama.optString("id").substringAfter(':') } }
                return runtime.callResult(source, "coverAddress", JSONArray().put(drama).put(sourceId))
            }
            "source.hasCapability" -> {
                val mf = modules.manifest(p.optString("source")) ?: return false
                val caps = mf.optJSONArray("capabilities") ?: return false
                for (i in 0 until caps.length()) if (caps.optString(i) == p.optString("capability")) return true
                return false
            }
            "source.account" -> {
                val source = p.optString("source")
                val command = p.optString("command", "")
                val input = p.optJSONObject("input") ?: JSONObject()
                try {
                    return runtime.callResult(source, "account", JSONArray().put(command).put(input))
                } catch (e: ModuleLoginRequired) {
                    throw e
                } catch (e: RuntimeException) {
                    if (e.message?.contains("未导出") == true) return JSONObject().put("supported", false)
                    throw e
                }
            }

            "history.list" -> return store.list("history.json", p.optString("query"))
            "history.upsert" -> {
                val item = p.optJSONObject("item") ?: JSONObject()
                item.put("updatedAt", System.currentTimeMillis())
                stampBizType(item)
                store.upsert("history.json", item, "dramaId", true)
                return true
            }
            "history.remove" -> { store.remove("history.json", p.optJSONArray("ids") ?: JSONArray(), "dramaId"); return true }
            "history.clear" -> { store.clear("history.json"); return true }
            "history.reorder" -> { store.reorder("history.json", p.optJSONArray("ids") ?: JSONArray(), "dramaId"); return true }

            "fav.list" -> return store.list("favorites.json", p.optString("query"))
            "fav.add" -> {
                val item = p.optJSONObject("item") ?: JSONObject()
                item.put("addedAt", System.currentTimeMillis())
                stampBizType(item)
                store.upsert("favorites.json", item, "dramaId", true)
                return true
            }
            "fav.remove" -> { store.remove("favorites.json", p.optJSONArray("ids") ?: JSONArray(), "dramaId"); return true }
            "fav.clear" -> { store.clear("favorites.json"); return true }
            "fav.reorder" -> { store.reorder("favorites.json", p.optJSONArray("ids") ?: JSONArray(), "dramaId"); return true }
            "fav.contains" -> return store.contains("favorites.json", p.optString("dramaId"), "dramaId")

            "progress.get" -> return store.progressGet(p.optString("key"))
            "progress.set" -> {
                store.progressSet(p.optString("key"), p.optJSONObject("value") ?: JSONObject())
                return true
            }
            "progress.all" -> return store.progressAll()

            "searchHistory.list" -> return store.searchHistory()
            "searchHistory.add" -> { store.addSearchHistory(p.optString("query")); return true }
            "searchHistory.remove" -> { store.removeSearchHistory(p.optString("query")); return true }
            "searchHistory.clear" -> { store.clearSearchHistory(); return true }

            "logvar.settings" -> return logvar.settings()
            "logvar.configure" -> return logvar.configure(p)
            "logvar.status" -> return logvar.status()
            "logvar.download" -> return logvar.download()
            "logvar.importZip" -> return logvar.importZip(p)
            "logvar.importChunk" -> return logvar.importChunk(p)
            "logvar.importUrl" -> return logvar.importUrl(p.optString("url"))
            "logvar.cancel" -> return logvar.cancel()
            "logvar.start" -> return logvar.ensureStarted(p.optBoolean("force"))
            "logvar.stop" -> return logvar.stop()
            "logvar.search" -> return logvar.search(p)
            "logvar.episodes" -> return logvar.episodes(p)
            "logvar.comments" -> return logvar.comments(p)
            "logvar.episodeStats" -> return logvar.episodeStats(p)
            "logvar.match" -> return logvar.match(p)
            "cloudBackup.status" -> return cloudBackup.status()
            "cloudBackup.login" -> return cloudBackup.login(p.optString("username"), p.optString("password"), p.optString("captcha"))
            "cloudBackup.loginByCookie" -> return cloudBackup.loginByCookie(p.optString("cookie"))
            "cloudBackup.logout" -> return cloudBackup.logout()
            "cloudBackup.list" -> return cloudBackup.list()
            "cloudBackup.backup" -> return cloudBackup.backup(p.optJSONObject("selected") ?: JSONObject(), p.optBoolean("overwrite", true))
            "cloudBackup.restore" -> return cloudBackup.restore(p.optString("fileId").takeIf { it.isNotBlank() })
            "cloudBackup.delete" -> return cloudBackup.delete(p.optString("fileId").takeIf { it.isNotBlank() })
            "cloudBackup.setAuto" -> return cloudBackup.setAuto(p.optBoolean("enabled", false))
            "cloudBackup.autoBackup" -> return cloudBackup.autoBackup()
            "danmaku.fetch" -> return danmaku.fetch(p)
            "danmaku.autoMatch" -> return autoDanmaku.match(p)

            "proxy.speed" -> return proxy.speed(p.optString("meter"))
            "proxy.prepare" -> {
                val headers = HashMap<String, String>()
                p.optJSONObject("headers")?.let { hs -> for (k in hs.keys()) headers[k] = hs.optString(k) }
                return proxy.prepare(p.optString("url"), p.optString("referer"), headers,
                    p.optString("playlist").takeIf { it.isNotBlank() }, p.optBoolean("hls", false),p.optBoolean("measure"))
            }
            "proxy.url" -> {
                val headers = HashMap<String, String>()
                p.optJSONObject("headers")?.let { hs -> for (k in hs.keys()) headers[k] = hs.optString(k) }
                return proxy.urlFor(p.optString("url"), p.optString("referer"), headers,
                    p.optString("playlist").takeIf { it.isNotBlank() }, p.optBoolean("hls", false))
            }

            "web.sniff" -> {
                val sniffer = webSniffer ?: throw IllegalStateException("当前平台不支持网页嗅探")
                val headers = HashMap<String, String>()
                p.optJSONObject("headers")?.let { hs -> for (k in hs.keys()) headers[k] = hs.optString(k) }
                val res = sniffer(p.optString("url"), headers, p.optLong("timeoutMs", 15000))
                return res ?: JSONObject()
            }

            "tvbox.call" -> return cleanTvboxResult(callTvboxGuarded(p))
            "tvbox.cookieStatus" -> return tvboxEngine.cookieStatus()
            "tvbox.spGet" -> return tvboxEngine.spGet(p)
            "tvbox.spPut" -> return tvboxEngine.spPut(p)
            "tvbox.panLogin" -> return tvboxEngine.panLoginManager.handle(p.optString("op", "status"), p)
            "tvbox.proxyLocal" -> {
                val pm = HashMap<String, String>()
                p.optJSONObject("params")?.let { po -> for (k in po.keys()) pm[k] = po.optString(k) }
                if (!pm.containsKey("siteKey") && p.optString("siteKey").isNotEmpty()) pm["siteKey"] = p.optString("siteKey")
                val r = runCatching { TvboxProxyRouter.proxyLocal(pm) }.getOrNull()
                if (r != null && r.size >= 2) {
                    val bytes = r[1] as? ByteArray
                    val b64 = if (bytes != null) Compat.b64Encode(bytes) else ""
                    JSONObject().put("ok", true).put("code", r[0] ?: 200).put("bodyBase64", b64).put("mime", (r.getOrNull(2)?.toString() ?: "text/html"))
                } else JSONObject().put("ok", false)
            }
            "tvbox.cacheSite" -> return tvboxEngine.cacheSite(p) { ev ->
                runCatching { eventSink?.invoke("tvboxDownload", ev.toString()) }
            }
            "tvbox.jsCall" -> return tvboxEngine.jsCall(p)
            "tvbox.decodeConfig" -> {
                val raw = p.optString("text").ifBlank { p.optString("config") }
                val decoded = ConfigDecoder.decode(raw)
                JSONObject().put("text", decoded)
            }
            "tvbox.parse" -> {
                val parsArr = p.optJSONArray("parses")
                if (parsArr != null) {
                    val list = ArrayList<com.github.avbox.osc.bean.ParseBean>()
                    for (i in 0 until parsArr.length()) {
                        val o = parsArr.optJSONObject(i) ?: continue
                        val b = com.github.avbox.osc.bean.ParseBean()
                        b.name = if (o.isNull("name")) null else o.optString("name")
                        b.url = if (o.optString("url").isEmpty()) null else o.optString("url")
                        b.ext = if (o.optString("ext").isEmpty()) null else o.optString("ext")
                        b.type = o.optInt("type", 0)
                        b.isDefault = o.optBoolean("default", false)
                        list.add(b)
                    }
                    TvboxProxyRouter.globalParses = list
                }
                PlayResultSupport.parse(p)
            }
            "tvbox.registerConfig" -> {
                val flagArr = p.optJSONArray("flags")
                val flags = ArrayList<String>()
                if (flagArr != null) for (i in 0 until flagArr.length()) flags.add(flagArr.optString(i))
                TvboxProxyRouter.globalFlags = flags
                val sitesArr = p.optJSONArray("sites")
                if (sitesArr != null) {
                    for (i in 0 until sitesArr.length()) {
                        val s = sitesArr.optJSONObject(i) ?: continue
                        val key = s.optString("key").ifEmpty { s.optString("api") }
                        TvboxProxyRouter.register(
                            TvboxProxyRouter.SiteInfo(
                                key = key, name = s.optString("name"), api = s.optString("api"),
                                ext = s.opt("ext")?.toString() ?: "", type = s.optInt("type", 3),
                                jar = s.optString("jar").ifBlank { s.optString("spider") }
                            )
                        )
                    }
                }
                val proxyPort = p.optInt("proxyPort", -1)
                if (proxyPort > 0) com.github.catvod.Proxy.set(proxyPort)
                val r = JSONObject().put("proxyUrl", LocalAddressHelper.get())
                return r
            }

            "logs.list" -> return AppLogs.list(store.dir, platformName)
            "logs.read" -> return AppLogs.read(store.dir, platformName, p.optString("id"))
            "logs.clear" -> return AppLogs.clear(store.dir, platformName)
            "logs.append" -> { AppLogs.append(store.dir, platformName, p.optString("file", "app.log"), p.optString("text")); return true }

            "net.request" -> {
                val headers = HashMap<String, String>()
                p.optJSONObject("headers")?.let { hs -> for (k in hs.keys()) headers[k] = hs.optString(k) }
                val body = p.optString("body").takeIf { it.isNotEmpty() }?.toByteArray(Charsets.UTF_8)
                val r = Http.request(
                    p.optString("method", "GET"), p.optString("url"), headers, body,
                    p.optLong("timeoutMs", 15000), true
                )
                val o = JSONObject()
                o.put("status", r.status)
                o.put("body", Http.decodeText(r))
                o.put("finalUrl", r.finalUrl)
                return o
            }

            else -> throw IllegalArgumentException("未知方法: $method")
        }
    }
}
private object LocalAddressHelper { fun get(): String = com.github.avbox.osc.util.LocalAddress.get() }
