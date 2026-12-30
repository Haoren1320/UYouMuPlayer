package com.umovie.core

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.URI
import java.net.http.HttpClient
import java.net.http.WebSocket
import java.util.concurrent.CompletionStage
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

/**
 * Headless browser sniffing fallback for TVBOX play pages whose real media URL is decrypted by page JavaScript
 * (e.g. MacCMS artplayer / smartplay style players). Opens the page in a throw-away headless Edge/Chrome through
 * the DevTools protocol, watches requests/responses and returns the first real video stream URL.
 */
object WebSniff {
    private fun dbg(): Boolean = System.getProperty("umovie.sniff.debug") == "1"
    private val MEDIA = Regex("""\.(m3u8|mp4|flv|mkv|avi|mov|webm|ts|m4v|mp3|m4a|mpd)(?:[?#&]|$)""", RegexOption.IGNORE_CASE)
    private val EXCLUDE = Regex("""\.(js|css|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|map|html?|json|txt)(?:[?#&]|$)""", RegexOption.IGNORE_CASE)
    private val HINT = Regex("""mime_type(=|%3D)video|video_mp4|/playlist\.m3u8|[?&]type=(m3u8|mp4|flv)""", RegexOption.IGNORE_CASE)
    private val VIDEO_MIME = Regex("""^(video/|application/(x-mpegurl|vnd\.apple\.mpegurl|dash\+xml))""", RegexOption.IGNORE_CASE)

    fun isCandidate(url: String): Boolean {
        val u = url.trim()
        if (!u.startsWith("http://", true) && !u.startsWith("https://", true)) return false
        if (EXCLUDE.containsMatchIn(u)) return false
        return MEDIA.containsMatchIn(u) || HINT.containsMatchIn(u)
    }

    fun isVideoMime(mime: String?): Boolean = mime != null && VIDEO_MIME.containsMatchIn(mime.trim())

    private val RENDER_MEDIA = Regex("""\.(m3u8|mp4|flv|mkv|avi|mov|webm|m4v|mpd)(?:[?#&]|$)""", RegexOption.IGNORE_CASE)

    private fun isMainMedia(url: String, mime: String? = null): Boolean {
        val u = url.trim()
        if (!u.startsWith("http://", true) && !u.startsWith("https://", true)) return false
        if (EXCLUDE.containsMatchIn(u)) return false
        if (RENDER_MEDIA.containsMatchIn(u)) return true
        return isVideoMime(mime) && !u.lowercase().substringBefore("?").endsWith(".ts")
    }

    private const val NET_HOOK_JS = """
(function(){
  if (window.__ymNetHooked) return;
  window.__ymNetHooked = true;
  window.__ymNetLogs = [];
  function push(o){ try { if (window.__ymNetLogs.length < 140) window.__ymNetLogs.push(o); } catch(e){} }
  var O = window.XMLHttpRequest.prototype.open, S = window.XMLHttpRequest.prototype.send;
  window.XMLHttpRequest.prototype.open = function(m, u){ this.__ymM = m; this.__ymU = u; return O.apply(this, arguments); };
  window.XMLHttpRequest.prototype.send = function(){
    var self = this;
    this.addEventListener('loadend', function(){
      try { push({type:'xhr', method:self.__ymM||'GET', url:self.responseURL||self.__ymU||'', status:self.status||0, body:String(self.responseText||'').slice(0,200000)}); } catch(e){}
    });
    return S.apply(this, arguments);
  };
  if (window.fetch) {
    var F = window.fetch;
    window.fetch = function(u, o){
      return F.apply(this, arguments).then(function(r){
        try {
          var u2 = (typeof u === 'string') ? u : (u && u.url) || '';
          var m = (o && o.method) || (u && u.method) || 'GET';
          r.clone().text().then(function(t){ push({type:'fetch', method:m, url:r.url||u2, status:r.status, body:t.slice(0,200000)}); });
        } catch(e){}
        return r;
      });
    };
  }
})();
"""

    private object RenderBrowserPool {
        var proc: Process? = null
        var ws: WebSocket? = null
        var dir: File? = null
        val inbox = LinkedBlockingQueue<String>()
        var seq = 0
        var lastUsed = 0L
        var broken = false

        fun kill() {
            runCatching { ws?.abort() }
            runCatching { proc?.destroy() }
            val p = proc
            if (p != null && p.isAlive) {
                runCatching { Thread.sleep(120); p.destroyForcibly() }
            }
            val d = dir
            if (d != null) {
                runCatching { d.deleteRecursively() }
            }
            proc = null; ws = null; dir = null; lastUsed = 0L
            inbox.clear()
        }

        fun ensureLocked(): WebSocket? {
            val curWs = ws
            if (!broken && proc != null && proc!!.isAlive && curWs != null && System.currentTimeMillis() - lastUsed < 30 * 60 * 1000L) {
                while (inbox.poll() != null) { /* drain stale messages */ }
                return curWs
            }
            kill()
            val exe = findBrowser() ?: return null
            val profileRoot = File(System.getProperty("java.io.tmpdir", "."), "ym-yg-render")
            runCatching { profileRoot.mkdirs() }
            val d = File(profileRoot, "pool-" + System.nanoTime())
            d.mkdirs()
            dir = d
            val pb = ProcessBuilder(
                exe.absolutePath, "--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + d.absolutePath,
                "--no-first-run", "--disable-gpu", "--mute-audio", "--window-size=1280,900",
                "--disable-renderer-backgrounding", "--disable-background-timer-throttling",
                "--disable-backgrounding-occluded-windows", "--disable-background-networking",
                "--disable-component-update", "--autoplay-policy=no-user-gesture-required", "about:blank"
            )
            pb.redirectOutput(ProcessBuilder.Redirect.DISCARD)
            pb.redirectError(ProcessBuilder.Redirect.DISCARD)
            val p = pb.start()
            proc = p
            val portFile = File(d, "DevToolsActivePort")
            val waitPort = System.currentTimeMillis() + 10000
            while (!portFile.exists() && System.currentTimeMillis() < waitPort && p.isAlive) Thread.sleep(80)
            if (!portFile.exists()) { broken = true; kill(); return null }
            val port = portFile.readLines().firstOrNull()?.trim()?.toIntOrNull()
            if (port == null) { broken = true; kill(); return null }
            var browserWsUrl: String? = null
            runCatching {
                val r = Http.request("GET", "http://127.0.0.1:$port/json/version", hashMapOf("Accept" to "application/json"), null, 2000, false, 512L * 1024, true)
                if (r.status in 200..299) browserWsUrl = JSONObject(String(r.body, Charsets.UTF_8)).optString("webSocketDebuggerUrl")
            }
            if (browserWsUrl.isNullOrBlank()) {
                // Fallback to page target websocket
                runCatching {
                    val r = Http.request("GET", "http://127.0.0.1:$port/json", hashMapOf("Accept" to "application/json"), null, 2000, false, 2L * 1024 * 1024, true)
                    if (r.status in 200..299) {
                        val arr = JSONArray(String(r.body, Charsets.UTF_8))
                        for (i in 0 until arr.length()) {
                            val o = arr.optJSONObject(i) ?: continue
                            if (o.optString("type") == "page" && o.optString("webSocketDebuggerUrl").isNotEmpty()) { browserWsUrl = o.getString("webSocketDebuggerUrl"); break }
                        }
                    }
                }
            }
            if (browserWsUrl.isNullOrBlank()) { broken = true; kill(); return null }
            val client = HttpClient.newBuilder().connectTimeout(java.time.Duration.ofSeconds(4)).proxy(java.net.ProxySelector.of(null)).build()
            val box = inbox
            return try {
                val w = client.newWebSocketBuilder().buildAsync(URI.create(browserWsUrl), object : WebSocket.Listener {
                    private val sb = StringBuilder()
                    override fun onOpen(webSocket: WebSocket) { webSocket.request(1) }
                    override fun onText(webSocket: WebSocket, data: CharSequence, last: Boolean): CompletionStage<*>? {
                        sb.append(data)
                        if (last) { box.offer(sb.toString()); sb.setLength(0) }
                        webSocket.request(1)
                        return null
                    }
                    override fun onClose(webSocket: WebSocket, statusCode: Int, reason: String): CompletionStage<*>? { broken = true; webSocket.request(1); return null }
                    override fun onError(webSocket: WebSocket, error: Throwable) { broken = true; box.offer("{\"__ymClosed\":true}") }
                }).get(6, TimeUnit.SECONDS)
                ws = w
                lastUsed = System.currentTimeMillis()
                w
            } catch (t: Throwable) {
                broken = true; kill(); null
            }
        }
    }

    @Synchronized
    fun renderWithChromium(opts: JSONObject, lock: Any = this): JSONObject = synchronized(lock) {
        val singleUrl = opts.optString("url").trim()
        val batchArr = opts.optJSONArray("urls")
        val targets = ArrayList<String>()
        if (batchArr != null && batchArr.length() > 0) {
            for (i in 0 until minOf(batchArr.length(), 12)) {
                val u = batchArr.optString(i).trim()
                if (u.startsWith("http://", true) || u.startsWith("https://", true)) targets.add(u)
            }
        } else if (singleUrl.startsWith("http://", true) || singleUrl.startsWith("https://", true)) {
            targets.add(singleUrl)
        }
        if (targets.isEmpty()) return JSONObject().put("ok", false).put("error", "缺少有效的渲染网址")

        val waitMs = opts.optLong("waitMs", 3000L).coerceIn(800L, 20000L)
        val needDom = opts.optBoolean("needDom", true)
        val script = opts.optString("script", "")
        val scriptWaitMs = opts.optLong("scriptWaitMs", 1600L).coerceIn(300L, 15000L)
        val extraHeaders = HashMap<String, String>()
        opts.optJSONObject("headers")?.let { h -> for (k in h.keys()) extraHeaders[k] = h.optString(k) }

        var bcId: String? = null
        var targetId: String? = null
        var pageSessionId: String? = null
        var connWs: WebSocket? = null

        try {
            val wsRef = RenderBrowserPool.ensureLocked()
                ?: return JSONObject().put("ok", false).put("error", "无法启动或连接本机 Edge/Chrome 渲染内核")
            connWs = wsRef
            val childSessions = java.util.LinkedHashSet<String>()
            val sendLock = Any()
            fun sendCdp(method: String, params: JSONObject, sessionId: String? = null): Int {
                return synchronized(sendLock) {
                    val id = ++RenderBrowserPool.seq
                    val payload = JSONObject().put("id", id).put("method", method).put("params", params)
                    if (!sessionId.isNullOrBlank()) payload.put("sessionId", sessionId)
                    wsRef.sendText(payload.toString(), true).get(5, TimeUnit.SECONDS)
                    id
                }
            }

            fun onEvent(jo: JSONObject, mediaUrls: MutableSet<String>, currentPageUrl: String) {
                val method = jo.optString("method")
                val params = jo.optJSONObject("params") ?: return
                val sid = jo.optString("sessionId")
                if (method == "Target.attachedToTarget") {
                    val sess = params.optString("sessionId")
                    if (sess.isNotEmpty() && (sid.isEmpty() || sid == pageSessionId || childSessions.contains(sid))) {
                        childSessions.add(sess)
                        runCatching { sendCdp("Network.enable", JSONObject(), sess) }
                        runCatching { sendCdp("Target.setAutoAttach", JSONObject().put("autoAttach", true).put("waitForDebuggerOnStart", false).put("flatten", true), sess) }
                    }
                    return
                }
                val curNorm = currentPageUrl.trim().trimEnd('/')
                if (method == "Network.requestWillBeSent") {
                    val u = params.optJSONObject("request")?.optString("url") ?: return
                    if (u.trim().trimEnd('/') == curNorm) return
                    if (isMainMedia(u)) mediaUrls.add(u)
                } else if (method == "Network.responseReceived") {
                    val resp = params.optJSONObject("response") ?: return
                    val u = resp.optString("url")
                    if (u.trim().trimEnd('/') == curNorm) return
                    if (isMainMedia(u, resp.optString("mimeType"))) mediaUrls.add(u)
                }
            }

            fun drain(durationMs: Long, mediaUrls: MutableSet<String>, currentPageUrl: String, earlyStopOnMedia: Boolean = false) {
                val end = System.currentTimeMillis() + durationMs
                var firstMediaAt = 0L
                while (System.currentTimeMillis() < end) {
                    if (earlyStopOnMedia && mediaUrls.isNotEmpty()) {
                        if (firstMediaAt == 0L) firstMediaAt = System.currentTimeMillis()
                        else if (System.currentTimeMillis() - firstMediaAt >= 1000L) break
                    }
                    val m = RenderBrowserPool.inbox.poll(120L, TimeUnit.MILLISECONDS) ?: continue
                    if (m.contains("\"__ymClosed\":true")) { RenderBrowserPool.broken = true; throw RuntimeException("浏览器连接已断开") }
                    val jo = runCatching { JSONObject(m) }.getOrNull() ?: continue
                    if (jo.has("method")) onEvent(jo, mediaUrls, currentPageUrl)
                }
            }

            fun callCdp(method: String, params: JSONObject, sessionId: String? = null, timeoutMs: Long = 6000L, mediaUrls: MutableSet<String> = java.util.LinkedHashSet(), currentPageUrl: String = ""): JSONObject? {
                val rid = sendCdp(method, params, sessionId)
                val end = System.currentTimeMillis() + timeoutMs
                while (System.currentTimeMillis() < end) {
                    val m = RenderBrowserPool.inbox.poll(minOf(120L, maxOf(10L, end - System.currentTimeMillis())), TimeUnit.MILLISECONDS) ?: continue
                    if (m.contains("\"__ymClosed\":true")) { RenderBrowserPool.broken = true; throw RuntimeException("浏览器连接已断开") }
                    val jo = runCatching { JSONObject(m) }.getOrNull() ?: continue
                    if (jo.has("method")) { onEvent(jo, mediaUrls, currentPageUrl); continue }
                    if (jo.optInt("id", -1) == rid) {
                        if (jo.has("error")) return null
                        return jo.optJSONObject("result") ?: JSONObject()
                    }
                }
                return null
            }

            fun evalJs(sessionId: String, expression: String, timeoutMs: Long, mediaUrls: MutableSet<String>, currentPageUrl: String): String? {
                val r = callCdp("Runtime.evaluate", JSONObject().put("expression", expression).put("returnByValue", true).put("awaitPromise", true), sessionId, timeoutMs, mediaUrls, currentPageUrl)
                    ?: return null
                val res = r.optJSONObject("result")
                return when (val v = res?.opt("value")) {
                    null, JSONObject.NULL -> null
                    is String -> v
                    else -> v.toString()
                }
            }

            // Create isolated browser context (fresh cookies/storage per render call) on pooled browser process
            val ctxRes = callCdp("Target.createBrowserContext", JSONObject().put("disposeOnDetach", true), null, 4000)
            bcId = ctxRes?.optString("browserContextId")?.takeIf { it.isNotBlank() }
            val tgtParams = JSONObject().put("url", "about:blank")
            if (bcId != null) tgtParams.put("browserContextId", bcId)
            val tgtRes = callCdp("Target.createTarget", tgtParams, null, 5000) ?: return JSONObject().put("ok", false).put("error", "无法创建浏览器标签页")
            targetId = tgtRes.optString("targetId")
            val attRes = callCdp("Target.attachToTarget", JSONObject().put("targetId", targetId).put("flatten", true), null, 5000)
                ?: return JSONObject().put("ok", false).put("error", "无法附加到标签页调试会话")
            val sid = attRes.optString("sessionId")
            pageSessionId = sid

            callCdp("Page.enable", JSONObject(), sid, 4000)
            callCdp("Runtime.enable", JSONObject(), sid, 4000)
            callCdp("Network.enable", JSONObject(), sid, 4000)
            callCdp("Target.setAutoAttach", JSONObject().put("autoAttach", true).put("waitForDebuggerOnStart", false).put("flatten", true), sid, 4000)
            callCdp("Page.addScriptToEvaluateOnNewDocument", JSONObject().put("source", NET_HOOK_JS), sid, 4000)
            val hdr = JSONObject()
            hdr.put("Accept-Language", "zh-CN,zh;q=0.9")
            for ((k, v) in extraHeaders) if (k.isNotBlank() && v.isNotBlank() && !k.equals("Host", true)) hdr.put(k, v)
            if (!hdr.has("Referer") && targets.first().isNotBlank()) {
                val uri = URI(targets.first())
                hdr.put("Referer", uri.scheme + "://" + uri.host + (if (uri.port > 0) ":${uri.port}" else "") + "/")
            }
            callCdp("Network.setExtraHTTPHeaders", JSONObject().put("headers", hdr), sid, 4000)

            val pages = JSONArray()
            for (u in targets) {
                val mediaUrls = java.util.LinkedHashSet<String>()
                evalJs(sid, "try{window.__ymNetLogs=[];}catch(e){}", 1500, mediaUrls, u)
                callCdp("Page.navigate", JSONObject().put("url", u), sid, 5000, mediaUrls, u)
                if (!needDom) {
                    // Media sniffing mode: drain up to waitMs, stop early once real video stream observed
                    drain(waitMs, mediaUrls, u, earlyStopOnMedia = true)
                } else {
                    drain(minOf(waitMs, 2400L), mediaUrls, u)
                    val shellCheckJs = "JSON.stringify({len:document.documentElement.outerHTML.length,links:document.querySelectorAll('a[href]').length})"
                    val hardEnd = System.currentTimeMillis() + 5200L
                    var rounds = 0
                    while (rounds < 8 && System.currentTimeMillis() < hardEnd) {
                        rounds++
                        val snap = evalJs(sid, shellCheckJs, 2000, mediaUrls, u)
                        val mounted = runCatching {
                            val o = JSONObject(snap ?: "{}"); o.optInt("len", 0) >= 4500 || o.optInt("links", 0) >= 6
                        }.getOrDefault(true)
                        if (mounted) break
                        drain(550, mediaUrls, u)
                    }
                }
                if (script.isNotBlank()) {
                    evalJs(sid, script, minOf(8000L, scriptWaitMs * 2 + 2000L), mediaUrls, u)
                    drain(scriptWaitMs, mediaUrls, u, earlyStopOnMedia = !needDom)
                } else {
                    drain(if (needDom) 250 else 200, mediaUrls, u)
                }
                val snapRaw = evalJs(sid, "JSON.stringify({url:location.href,title:document.title,html:document.documentElement.outerHTML,net:(window.__ymNetLogs||[])})", 6000, mediaUrls, u)
                val pageObj = if (snapRaw != null) {
                    runCatching { JSONObject(snapRaw) }.getOrElse { JSONObject().put("html", snapRaw) }
                } else JSONObject()
                val netOut = pageObj.optJSONArray("net") ?: JSONArray()
                val htmlOut = pageObj.optString("html", "")
                val finalUrl = pageObj.optString("url", u).trim().trimEnd('/')
                val cleanMedia = JSONArray()
                for (mu in mediaUrls) if (mu.trim().trimEnd('/') != finalUrl) cleanMedia.put(mu)
                val item = JSONObject()
                    .put("ok", htmlOut.isNotBlank())
                    .put("url", pageObj.optString("url", u))
                    .put("title", pageObj.optString("title", ""))
                    .put("html", htmlOut)
                    .put("network", netOut)
                    .put("mediaUrls", cleanMedia)
                pages.put(item)
            }
            RenderBrowserPool.lastUsed = System.currentTimeMillis()
            return JSONObject()
                .put("ok", pages.length() > 0 && pages.optJSONObject(0)?.optBoolean("ok", false) == true)
                .put("url", pages.optJSONObject(0)?.optString("url") ?: singleUrl)
                .put("title", pages.optJSONObject(0)?.optString("title") ?: "")
                .put("html", pages.optJSONObject(0)?.optString("html") ?: "")
                .put("network", pages.optJSONObject(0)?.optJSONArray("network") ?: JSONArray())
                .put("mediaUrls", pages.optJSONObject(0)?.optJSONArray("mediaUrls") ?: JSONArray())
                .put("pages", pages)
        } catch (t: Throwable) {
            RenderBrowserPool.broken = true
            return JSONObject().put("ok", false).put("error", t.message ?: t.javaClass.simpleName)
        } finally {
            // Dispose isolated context & page but keep the browser process alive for reuse
            val wsKeep = connWs
            if (!RenderBrowserPool.broken && wsKeep != null) {
                runCatching {
                    val b = JSONObject().put("method", if (bcId != null) "Target.disposeBrowserContext" else "Target.closeTarget")
                        .put("params", if (bcId != null) JSONObject().put("browserContextId", bcId) else JSONObject().put("targetId", targetId ?: ""))
                        .put("id", ++RenderBrowserPool.seq).toString()
                    wsKeep.sendText(b, true).get(2, TimeUnit.SECONDS)
                    RenderBrowserPool.lastUsed = System.currentTimeMillis()
                }
            } else {
                RenderBrowserPool.kill()
            }
        }
    }

    private fun findBrowser(): File? {
        val roots = listOfNotNull(
            System.getenv("ProgramFiles(x86)"), System.getenv("ProgramFiles"),
            System.getenv("LOCALAPPDATA"), System.getenv("ProgramW6432")
        )
        val rel = listOf(
            "Microsoft\\Edge\\Application\\msedge.exe",
            "Google\\Chrome\\Application\\chrome.exe"
        )
        for (r in roots) for (p in rel) {
            val f = File(r, p)
            if (f.isFile) return f
        }
        return null
    }

    fun sniffWithChromium(profileRoot: File, url: String, headers: Map<String, String>, timeoutMs: Long): JSONObject? {
        val exe = findBrowser() ?: return null
        runCatching { profileRoot.mkdirs() }
        val dir = File(profileRoot, "sniff-" + System.nanoTime())
        if (!runCatching { dir.mkdirs() }.getOrDefault(false)) return null
        var proc: Process? = null
        try {
            val pb = ProcessBuilder(
                exe.absolutePath, "--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + dir.absolutePath,
                "--no-first-run", "--disable-gpu", "--mute-audio",
                "--blink-settings=imagesEnabled=false", "--disable-renderer-backgrounding",
                "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows",
                "--disable-background-networking", "--disable-component-update",
                "--autoplay-policy=no-user-gesture-required", "about:blank"
            )
            pb.redirectOutput(ProcessBuilder.Redirect.DISCARD)
            pb.redirectError(ProcessBuilder.Redirect.DISCARD)
            proc = pb.start()
            val portFile = File(dir, "DevToolsActivePort")
            val waitPort = System.currentTimeMillis() + 8000
            while (!portFile.exists() && System.currentTimeMillis() < waitPort && proc.isAlive) Thread.sleep(80)
            if (!portFile.exists()) return null
            val port = portFile.readLines().firstOrNull()?.trim()?.toIntOrNull() ?: return null
            var wsUrl: String? = null
            val waitTarget = System.currentTimeMillis() + 4000
            while (wsUrl == null && System.currentTimeMillis() < waitTarget) {
                runCatching {
                    val r = Http.request("GET", "http://127.0.0.1:$port/json", hashMapOf("Accept" to "application/json"), null, 2000, false, 2L * 1024 * 1024, true)
                    if (r.status in 200..299) {
                        val arr = JSONArray(String(r.body, Charsets.UTF_8))
                        for (i in 0 until arr.length()) {
                            val o = arr.optJSONObject(i) ?: continue
                            if (o.optString("type") == "page" && o.optString("webSocketDebuggerUrl").isNotEmpty()) {
                                wsUrl = o.getString("webSocketDebuggerUrl"); break
                            }
                        }
                    }
                }
                if (wsUrl == null) Thread.sleep(120)
            }
            if (wsUrl == null) return null
            if (dbg()) System.err.println("[sniff] ws=" + wsUrl)
            val client = HttpClient.newBuilder()
                .connectTimeout(java.time.Duration.ofSeconds(3))
                .proxy(java.net.ProxySelector.of(null))
                .build()
            val inbox = LinkedBlockingQueue<String>()
            val ws = client.newWebSocketBuilder().buildAsync(URI.create(wsUrl), object : WebSocket.Listener {
                private val sb = StringBuilder()
                override fun onOpen(webSocket: WebSocket) { webSocket.request(1) }
                override fun onText(webSocket: WebSocket, data: CharSequence, last: Boolean): CompletionStage<*>? {
                    sb.append(data)
                    if (last) { inbox.offer(sb.toString()); sb.setLength(0) }
                    webSocket.request(1)
                    return null
                }
                override fun onClose(webSocket: WebSocket, statusCode: Int, reason: String): CompletionStage<*>? {
                    webSocket.request(1); return null
                }
                override fun onError(webSocket: WebSocket, error: Throwable) { inbox.offer("{\"__err\":true}") }
            }).get(5, TimeUnit.SECONDS)
            var seq = 0
            fun send(method: String, params: JSONObject, sessionId: String? = null): Int {
                val id = ++seq
                val payload = JSONObject().put("id", id).put("method", method).put("params", params)
                if (sessionId != null) payload.put("sessionId", sessionId)
                ws.sendText(payload.toString(), true).get(3, TimeUnit.SECONDS)
                return id
            }
            val netId = send("Network.enable", JSONObject())
            val ackEnd = System.currentTimeMillis() + 1500
            while (System.currentTimeMillis() < ackEnd) {
                val m = inbox.poll(50, TimeUnit.MILLISECONDS) ?: continue
                val jo = runCatching { JSONObject(m) }.getOrNull() ?: continue
                if (jo.optInt("id", -1) == netId) break
            }
            val hdr = JSONObject()
            hdr.put("Referer", url)
            hdr.put("Accept-Language", "zh-CN,zh;q=0.9")
            for ((k, v) in headers) {
                if (k.isNotBlank() && v.isNotBlank() && !k.equals("Host", true) && !k.equals("Content-Length", true)) hdr.put(k, v)
            }
            send("Runtime.enable", JSONObject())
            send("Page.enable", JSONObject())
            send("Network.setExtraHTTPHeaders", JSONObject().put("headers", hdr))
            // Child frame network events are enabled through auto-attach below.
            send("Page.navigate", JSONObject().put("url", url))
            var found: String? = null
            val end = System.currentTimeMillis() + maxOf(5000L, timeoutMs)
            while (System.currentTimeMillis() < end && found == null) {
                val m = inbox.poll(120, TimeUnit.MILLISECONDS) ?: continue
                val jo = runCatching { JSONObject(m) }.getOrNull() ?: continue
                val method = jo.optString("method")
                if (dbg()) System.err.println("[sniff] event " + method + " " + (jo.optJSONObject("params")?.let { pr -> (pr.optJSONObject("request")?.optString("url") ?: "") + " " + pr.optString("errorText") + " " + pr.optString("blockedReason") + " " + (pr.optJSONObject("response")?.optString("mimeType") ?: "") } ?: "").take(160))
                val params = jo.optJSONObject("params") ?: continue
                if (method == "Target.attachedToTarget") {
                    val sess = params.optString("sessionId")
                    if (sess.isNotEmpty()) {
                        runCatching { send("Network.enable", JSONObject(), sess) }
                        runCatching { send("Target.setAutoAttach", JSONObject().put("autoAttach", true).put("waitForDebuggerOnStart", false).put("flatten", true), sess) }
                    }
                    continue
                }
                if (method == "Network.requestWillBeSent") {
                    val u = params.optJSONObject("request")?.optString("url") ?: continue
                    if (u.isNotBlank() && u != url && isCandidate(u)) found = u
                } else if (method == "Network.responseReceived") {
                    val resp = params.optJSONObject("response") ?: continue
                    val u = resp.optString("url")
                    val mime = resp.optString("mimeType")
                    if (u.isNotBlank() && u != url && isVideoMime(mime) && !EXCLUDE.containsMatchIn(u)) found = u
                }
            }
            runCatching { ws.sendClose(WebSocket.NORMAL_CLOSURE, "done").get(500, TimeUnit.MILLISECONDS) }
            if (found == null) return null
            return JSONObject().put("url", found)
        } catch (_: Throwable) {
            return null
        } finally {
            runCatching { proc?.destroy() }
            runCatching { if (proc?.isAlive == true) { Thread.sleep(150); proc.destroyForcibly() } }
            runCatching { dir.deleteRecursively() }
        }
    }
}