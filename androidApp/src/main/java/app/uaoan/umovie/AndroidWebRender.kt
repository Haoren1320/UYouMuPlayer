package app.uaoan.umovie

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import com.umovie.core.WebRenderBridge
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/** Embedded Android WebView renderer for SPA/dynamic pages, capturing XHR/fetch bodies and media stream URLs. */
class AndroidWebRenderProvider(
    private val appContext: Context,
    private val containerProvider: () -> FrameLayout?
) : WebRenderBridge.Provider {

    private val mainHandler = Handler(Looper.getMainLooper())
    private val renderLock = Any()
    private val DESKTOP_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    private val MEDIA_URL = Regex("""\.(m3u8|mp4|flv|mkv|mov|mpd)(?:[?#&]|$)|mime_type(=|%3D)video|/playlist\.m3u8""", RegexOption.IGNORE_CASE)

    private val hookJs = """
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
""".trimIndent()

    override fun render(opts: JSONObject): JSONObject {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            return JSONObject().put("ok", false).put("error", "WebView 渲染不能在主线程阻塞调用")
        }
        synchronized(renderLock) {
            val batchArr = opts.optJSONArray("urls")
            val targets = ArrayList<String>()
            if (batchArr != null && batchArr.length() > 0) {
                for (i in 0 until minOf(batchArr.length(), 10)) {
                    val u = batchArr.optString(i).trim()
                    if (u.startsWith("http")) targets.add(u)
                }
            } else {
                val u = opts.optString("url").trim()
                if (u.startsWith("http")) targets.add(u)
            }
            if (targets.isEmpty()) return JSONObject().put("ok", false).put("error", "缺少有效的渲染网址")
            val pages = JSONArray()
            for (u in targets) pages.put(renderOne(u, opts))
            val first = pages.optJSONObject(0) ?: JSONObject()
            return JSONObject()
                .put("ok", first.optBoolean("ok", false))
                .put("url", first.optString("url", targets.first()))
                .put("title", first.optString("title", ""))
                .put("html", first.optString("html", ""))
                .put("network", first.optJSONArray("network") ?: JSONArray())
                .put("mediaUrls", first.optJSONArray("mediaUrls") ?: JSONArray())
                .put("pages", pages)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun renderOne(url: String, opts: JSONObject): JSONObject {
        val latch = CountDownLatch(1)
        val resultRef = java.util.concurrent.atomic.AtomicReference<JSONObject?>()
        val finished = AtomicBoolean(false)
        val readyStarted = AtomicBoolean(false)
        val mediaUrls = ConcurrentLinkedQueue<String>()
        val waitMs = opts.optLong("waitMs", 3200L).coerceIn(800L, 18000L)
        val needDom = opts.optBoolean("needDom", true)
        val script = opts.optString("script", "")
        val scriptWaitMs = opts.optLong("scriptWaitMs", 1800L).coerceIn(300L, 12000L)
        val timeoutMs = waitMs + scriptWaitMs + 20000L
        var webView: WebView? = null

        fun decodeEvalStr(raw: String?): String {
            if (raw == null || raw == "null") return ""
            return try { JSONArray("[$raw]").optString(0, "") } catch (_: Throwable) { raw }
        }

        fun cleanup() {
            mainHandler.post {
                runCatching {
                    val wv = webView ?: return@runCatching
                    wv.stopLoading()
                    (wv.parent as? ViewGroup)?.removeView(wv)
                    wv.loadUrl("about:blank")
                    wv.clearHistory()
                    wv.destroy()
                }
            }
            latch.countDown()
        }

        fun finishWith(out: JSONObject) {
            if (!finished.compareAndSet(false, true)) return
            resultRef.set(out)
            cleanup()
        }

        fun extractSnapshot(wv: WebView) {
            runCatching {
                wv.evaluateJavascript("JSON.stringify({url:location.href,title:document.title,html:document.documentElement.outerHTML,net:(window.__ymNetLogs||[])})") { raw ->
                    try {
                        val s = decodeEvalStr(raw)
                        val j = runCatching { JSONObject(s) }.getOrElse { JSONObject().put("html", s) }
                        val curUrlNorm = j.optString("url", url).trim().trimEnd('/')
                        val mediaArr = JSONArray()
                        for (m in mediaUrls.distinct()) {
                            if (m.trim().trimEnd('/') != curUrlNorm && mediaArr.length() < 12) mediaArr.put(m)
                        }
                        val html = j.optString("html", "")
                        finishWith(
                            JSONObject()
                                .put("ok", html.length > 200)
                                .put("url", j.optString("url", url))
                                .put("title", j.optString("title", ""))
                                .put("html", html)
                                .put("network", j.optJSONArray("net") ?: JSONArray())
                                .put("mediaUrls", mediaArr)
                        )
                    } catch (t: Throwable) {
                        finishWith(JSONObject().put("ok", false).put("error", t.message ?: "提取页面失败"))
                    }
                }
            }.onFailure { finishWith(JSONObject().put("ok", false).put("error", it.message ?: "执行页面脚本失败")) }
        }

        fun scheduleReady(wv: WebView) {
            if (!readyStarted.compareAndSet(false, true) || finished.get()) return
            runCatching { wv.evaluateJavascript(hookJs, null) }
            fun runScriptThenExtract() {
                if (finished.get()) return
                if (script.isNotBlank()) {
                    runCatching { wv.evaluateJavascript(script, null) }
                    mainHandler.postDelayed({ if (!finished.get()) extractSnapshot(wv) }, scriptWaitMs)
                } else {
                    mainHandler.postDelayed({ if (!finished.get()) extractSnapshot(wv) }, 600)
                }
            }
            if (!needDom) {
                // Media sniffing mode: wait for stream request then return promptly without long DOM polling
                val mediaDeadline = System.currentTimeMillis() + minOf(waitMs + 1500L, 7000L)
                val firstSeen = longArrayOf(0L)
                fun watchMedia() {
                    if (finished.get()) return
                    if (mediaUrls.isNotEmpty()) {
                        if (firstSeen[0] == 0L) firstSeen[0] = System.currentTimeMillis()
                        else if (System.currentTimeMillis() - firstSeen[0] >= 800L) { runScriptThenExtract(); return }
                    }
                    if (System.currentTimeMillis() >= mediaDeadline) { runScriptThenExtract(); return }
                    mainHandler.postDelayed({ watchMedia() }, 300L)
                }
                mainHandler.postDelayed({ watchMedia() }, minOf(waitMs, 1200L))
                return
            }
            val hardDeadline = System.currentTimeMillis() + waitMs * 2 + 3500L
            fun checkMounted() {
                if (finished.get()) return
                if (System.currentTimeMillis() >= hardDeadline) { runScriptThenExtract(); return }
                runCatching {
                    wv.evaluateJavascript("JSON.stringify({len:document.documentElement.outerHTML.length,links:document.querySelectorAll('a[href]').length})") { raw ->
                        if (finished.get()) return@evaluateJavascript
                        val s = decodeEvalStr(raw)
                        val ok = runCatching {
                            val o = JSONObject(s); o.optInt("len", 0) >= 4500 || o.optInt("links", 0) >= 6
                        }.getOrDefault(true)
                        if (ok) runScriptThenExtract() else mainHandler.postDelayed({ checkMounted() }, 550L)
                    }
                }.onFailure { runScriptThenExtract() }
            }
            mainHandler.postDelayed({ checkMounted() }, minOf(waitMs, 2000L))
        }

        try {
            mainHandler.post {
                if (finished.get()) return@post
                try {
                    val wv = WebView(appContext)
                    webView = wv
                    wv.setBackgroundColor(Color.TRANSPARENT)
                    wv.settings.javaScriptEnabled = true
                    wv.settings.userAgentString = DESKTOP_UA
                    wv.settings.domStorageEnabled = true
                    wv.settings.databaseEnabled = true
                    wv.settings.mediaPlaybackRequiresUserGesture = false
                    wv.settings.loadsImagesAutomatically = true
                    if (android.os.Build.VERSION.SDK_INT >= 21) {
                        wv.settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                        CookieManager.getInstance().setAcceptThirdPartyCookies(wv, true)
                    }
                    CookieManager.getInstance().setAcceptCookie(true)
                    wv.webViewClient = object : WebViewClient() {
                        override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): android.webkit.WebResourceResponse? {
                            val u = request?.url?.toString().orEmpty()
                            if (u.isNotEmpty() && u.trim().trimEnd('/') != url.trim().trimEnd('/') && MEDIA_URL.containsMatchIn(u) && !u.substringBefore("?").endsWith(".ts", ignoreCase = true)) {
                                runCatching { mediaUrls.add(u) }
                            }
                            return super.shouldInterceptRequest(view, request)
                        }
                        override fun onPageStarted(view: WebView?, pageUrl: String?, favicon: android.graphics.Bitmap?) {
                            super.onPageStarted(view, pageUrl, favicon)
                            if (view != null) runCatching { view.evaluateJavascript(hookJs, null) }
                        }
                        override fun onPageFinished(view: WebView?, pageUrl: String?) {
                            super.onPageFinished(view, pageUrl)
                            val cur = view?.url.orEmpty()
                            if (cur.startsWith("chrome-error://")) {
                                finishWith(JSONObject().put("ok", false).put("url", url).put("error", "WebView 网络加载失败（chrome-error）"))
                                return
                            }
                            if (view != null) scheduleReady(view)
                        }
                        override fun onReceivedError(view: WebView?, request: WebResourceRequest?, error: android.webkit.WebResourceError?) {
                            super.onReceivedError(view, request, error)
                            if (request?.isForMainFrame != true || finished.get()) return
                            val code = error?.errorCode ?: 0
                            val desc = error?.description?.toString().orEmpty()
                            finishWith(JSONObject().put("ok", false).put("url", url).put("error", "WebView 网络错误 code=$code $desc"))
                        }
                        @Suppress("DEPRECATION")
                        override fun onReceivedError(view: WebView?, errorCode: Int, description: String?, failingUrl: String?) {
                            super.onReceivedError(view, errorCode, description, failingUrl)
                            if (failingUrl != url && failingUrl != view?.url) return
                            finishWith(JSONObject().put("ok", false).put("url", url).put("error", "WebView 网络错误 code=$errorCode ${description.orEmpty()}"))
                        }
                    }
                    val container = containerProvider()
                    if (container != null) {
                        val lp = FrameLayout.LayoutParams(2, 2, Gravity.TOP or Gravity.START)
                        wv.visibility = View.VISIBLE
                        container.addView(wv, lp)
                    }
                    val headersMap = HashMap<String, String>()
                    val inHdr = opts.optJSONObject("headers")
                    val loadHeaders = HashMap<String, String>()
                    if (inHdr != null) {
                        for (k in inHdr.keys()) {
                            val v = inHdr.optString(k)
                            if (k.equals("Cookie", true)) CookieManager.getInstance().setCookie(url, v)
                            else if (k.equals("Referer", true)) loadHeaders["Referer"] = v
                            else if (k.equals("User-Agent", true)) wv.settings.userAgentString = v
                            else headersMap[k] = v
                        }
                    }
                    wv.loadUrl(url, loadHeaders)
                    // Fallback in case onPageFinished never fires on heavy media pages
                    mainHandler.postDelayed({ if (!finished.get()) scheduleReady(wv) }, 5500L)
                    mainHandler.postDelayed({
                        if (!finished.get()) {
                            finishWith(JSONObject().put("ok", false).put("url", url).put("error", "页面渲染超时"))
                        }
                    }, timeoutMs)
                } catch (t: Throwable) {
                    finishWith(JSONObject().put("ok", false).put("error", t.message ?: "创建浏览器失败"))
                }
            }
            latch.await(timeoutMs + 5000L, TimeUnit.MILLISECONDS)
        } catch (_: Throwable) {
            cleanup()
        }
        if (!finished.get()) {
            finishWith(JSONObject().put("ok", false).put("url", url).put("error", "页面渲染超时"))
        }
        return resultRef.get() ?: JSONObject().put("ok", false).put("url", url).put("error", "渲染结果为空")
    }

}
