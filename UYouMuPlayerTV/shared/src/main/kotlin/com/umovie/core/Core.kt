package com.umovie.core

import org.json.JSONArray
import org.json.JSONObject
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

    init {
        cloudBackup.pluginCenter = pluginCenter
        cloudBackup.onProgress = { ev -> runCatching { eventSink?.invoke("cloudBackupProgress", ev.toString()) } }
        bridgeManager.androidNodeResolver = { logvar.androidNode }
        bridgeManager.androidAbiResolver = { logvar.androidAbi }
        proxy.start()
        kernels?.let { k -> proxy.kernelReader = { id -> k.script(id) } }
        downloads = DownloadCenter(store,runtime,proxy)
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

    fun hasBackgroundWork()=downloads.hasActive()||lan.cacheActive()
    fun close(){runCatching{pluginCenter.close()};runCatching{bridgeManager.shutdownBridge()};logvar.close();lan.close();watch.close();dlna.close();downloads.close();proxy.close()}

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

    private fun handle(method: String, p: JSONObject): Any? {
        return when (method) {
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
