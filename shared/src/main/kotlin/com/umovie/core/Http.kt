package com.umovie.core

import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import java.util.concurrent.TimeUnit

data class HttpResult(
    val status: Int,
    val body: ByteArray,
    val headers: Map<String, List<String>>,
    val finalUrl: String
)

object Http {
    private val dohTrustAll = object : javax.net.ssl.X509TrustManager {
        override fun checkClientTrusted(chain: Array<java.security.cert.X509Certificate>, authType: String) {}
        override fun checkServerTrusted(chain: Array<java.security.cert.X509Certificate>, authType: String) {}
        override fun getAcceptedIssuers(): Array<java.security.cert.X509Certificate> = arrayOf()
    }

    private val dohSslContext by lazy {
        javax.net.ssl.SSLContext.getInstance("TLS").apply {
            init(null, arrayOf<javax.net.ssl.TrustManager>(dohTrustAll), java.security.SecureRandom())
        }
    }

    // 纯 IP 直连的 HTTPS 加密 DoH 客户端：不走系统代理、不走系统 DNS（避免递归污染），强制 HTTP/1.1 抗干扰
    private val dohClient: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .connectTimeout(2500, TimeUnit.MILLISECONDS)
            .readTimeout(3200, TimeUnit.MILLISECONDS)
            .callTimeout(3600, TimeUnit.MILLISECONDS)
            .protocols(listOf(okhttp3.Protocol.HTTP_1_1))
            .sslSocketFactory(dohSslContext.socketFactory, dohTrustAll)
            .hostnameVerifier { _, _ -> true }
            .retryOnConnectionFailure(false)
            .proxy(java.net.Proxy.NO_PROXY)
            .build()
    }

    private val dohExecutor = java.util.concurrent.Executors.newCachedThreadPool { r ->
        Thread(r, "ym-doh").apply { isDaemon = true }
    }
    private val dnsCache = java.util.concurrent.ConcurrentHashMap<String, Pair<Long, List<java.net.InetAddress>>>()
    private val dnsLocks = java.util.concurrent.ConcurrentHashMap<String, Any>()

    private fun isProxyFakeOrLanAddr(a: java.net.InetAddress): Boolean {
        val b = a.address
        if (b.size != 4) return false
        val b0 = b[0].toInt() and 0xFF
        val b1 = b[1].toInt() and 0xFF
        if (b0 == 28) return true // 28.0.0.0/8 Fake-IP
        if (b0 == 198 && (b1 == 18 || b1 == 19)) return true // 198.18.0.0/15 Clash Fake-IP
        return a.isSiteLocalAddress || a.isLoopbackAddress || a.isLinkLocalAddress
    }

    // 常见 GFW DNS 投毒黑洞网段/地址（正常影视站不应解析到这些公网段）
    private val POISON_PREFIXES = listOf(
        "0.", "115.126.", "162.125.", "31.13.", "199.59.",
        "108.160.16", "108.160.17", "69.63.178.", "69.63.181.", "69.63.189.",
        "128.121.126.", "104.244.45.", "104.244.46."
    )

    private fun isPoisonedIp(a: java.net.InetAddress): Boolean {
        if (a.isAnyLocalAddress || a.isMulticastAddress) return true
        if (isProxyFakeOrLanAddr(a)) return false
        val host = a.hostAddress.orEmpty()
        for (p in POISON_PREFIXES) {
            if (host.startsWith(p)) return true
        }
        return false
    }

    private fun queryHttpsDoh(url: String): List<java.net.InetAddress> {
        val req = Request.Builder().url(url).header("Accept", "application/dns-json").build()
        val out = LinkedHashSet<java.net.InetAddress>()
        dohClient.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) return emptyList()
            val ans = org.json.JSONObject(resp.body?.string().orEmpty()).optJSONArray("Answer") ?: return emptyList()
            for (i in 0 until ans.length()) {
                val o = ans.optJSONObject(i) ?: continue
                if (o.optInt("type") != 1) continue
                val d = o.optString("data").trim()
                if (!d.matches(Regex("^\\d+\\.\\d+\\.\\d+\\.\\d+$"))) continue
                val addr = runCatching { java.net.InetAddress.getByName(d) }.getOrNull() ?: continue
                if (!isPoisonedIp(addr)) out.add(addr)
            }
        }
        return out.toList()
    }

    // 通过 HTTPS 加密 DoH（Cloudflare 1.1.1.1 / 1.0.0.1 + Google 8.8.8.8 并行）查询真实 IPv4 池
    fun dohLookup(hostname: String): List<java.net.InetAddress> {
        val h = hostname.lowercase().trim()
        val now = System.currentTimeMillis()
        val cached = dnsCache[h]
        if (cached != null && cached.first > now) return cached.second
        val lock = dnsLocks.getOrPut(h) { Any() }
        synchronized(lock) {
            val c2 = dnsCache[h]
            if (c2 != null && c2.first > System.currentTimeMillis()) return c2.second
            val enc = java.net.URLEncoder.encode(h, "UTF-8")
            val endpoints = listOf(
                "https://1.1.1.1/dns-query?name=$enc&type=A",
                "https://1.0.0.1/dns-query?name=$enc&type=A",
                "https://8.8.8.8/resolve?name=$enc&type=A",
                "https://104.16.248.249/dns-query?name=$enc&type=A",
                "https://9.9.9.9/dns-query?name=$enc&type=A",
                "https://149.112.112.112/dns-query?name=$enc&type=A"
            )
            val futures: List<java.util.concurrent.Future<java.util.ArrayList<java.net.InetAddress>>> = endpoints.map { ep ->
                dohExecutor.submit(java.util.concurrent.Callable {
                    java.util.ArrayList<java.net.InetAddress>(queryHttpsDoh(ep))
                })
            }
            val merged = LinkedHashSet<java.net.InetAddress>()
            for (f in futures) {
                try {
                    val r = f.get(3800, TimeUnit.MILLISECONDS)
                    for (a in r) if (a !is java.net.Inet6Address) merged.add(a)
                } catch (_: Throwable) {}
            }
            if (merged.isEmpty()) {
                // 兜底：阿里 HTTPS DoH（IP 直连 223.5.5.5:443），仍过滤已知投毒 IP
                val ali = runCatching { queryHttpsDoh("https://223.5.5.5/resolve?name=$enc&type=A") }.getOrDefault(emptyList())
                for (a in ali) if (a !is java.net.Inet6Address) merged.add(a)
            }
            val res = ArrayList<java.net.InetAddress>(merged)
            val ttl = if (res.isNotEmpty()) 5 * 60 * 1000L else 40 * 1000L
            dnsCache[h] = Pair(System.currentTimeMillis() + ttl, res)
            return res
        }
    }

    val safeDns: okhttp3.Dns = object : okhttp3.Dns {
        override fun lookup(hostname: String): List<java.net.InetAddress> {
            val h = hostname.lowercase().trim()
            if (h == "localhost" || h == "::1" || h.matches(Regex("^\\d+\\.\\d+\\.\\d+\\.\\d+$"))) {
                return okhttp3.Dns.SYSTEM.lookup(hostname)
            }
            val sysRes = runCatching { okhttp3.Dns.SYSTEM.lookup(hostname) }.getOrDefault(emptyList())
            val hasFake = sysRes.any { isProxyFakeOrLanAddr(it) && (it.isSiteLocalAddress.not() && !it.isLoopbackAddress) }
            if (hasFake && sysRes.isNotEmpty()) return sysRes // 代理 Fake-IP 原样交给代理/TUN
            val allLoopback = sysRes.isEmpty() || sysRes.all { it.isLoopbackAddress || it.isAnyLocalAddress }
            val hasPoison = sysRes.any { isPoisonedIp(it) }
            if (allLoopback || hasPoison) {
                val fixed = runCatching { dohLookup(h) }.getOrDefault(emptyList())
                if (fixed.isNotEmpty()) return fixed
            }
            val cleaned = sysRes.filterNot { isPoisonedIp(it) }
            val useList = if (cleaned.isNotEmpty()) cleaned else sysRes
            // IPv4 优先，避免手机网络不可达 IPv6 耗尽每次连接超时
            return useList.sortedBy { if (it is java.net.Inet4Address) 0 else 1 }
        }
    }

    private val memoryCookieJar = object : okhttp3.CookieJar {
        private val store = java.util.concurrent.ConcurrentHashMap<String, okhttp3.Cookie>()
        override fun saveFromResponse(url: okhttp3.HttpUrl, cookies: List<okhttp3.Cookie>) {
            for (c in cookies) {
                val key = (c.domain.lowercase() + "|" + c.name + "|" + c.path).lowercase()
                if (c.expiresAt < System.currentTimeMillis()) store.remove(key) else store[key] = c
            }
        }
        override fun loadForRequest(url: okhttp3.HttpUrl): List<okhttp3.Cookie> {
            val now = System.currentTimeMillis()
            val host = url.host.lowercase()
            val out = ArrayList<okhttp3.Cookie>()
            val it = store.entries.iterator()
            while (it.hasNext()) {
                val e = it.next()
                val c = e.value
                if (c.expiresAt < now) { it.remove(); continue }
                val d = c.domain.lowercase().removePrefix(".")
                if (host == d || host.endsWith(".$d")) out.add(c)
            }
            return out
        }
    }

    interface PhysicalDirectProvider {
        fun request(method: String, url: String, headers: Map<String, String>, body: ByteArray?, timeoutMs: Long, followRedirects: Boolean, maxBodyBytes: Long): HttpResult
        fun isPreferDirect(host: String): Boolean
        fun markPreferDirect(host: String)
    }
    @Volatile var physicalDirectProvider: PhysicalDirectProvider? = null
    @Volatile var androidContext: Any? = null

    private val directDns = object : okhttp3.Dns {
        override fun lookup(hostname: String): List<java.net.InetAddress> {
            val h = hostname.lowercase().trim()
            if (h == "localhost" || h.matches(Regex("^\\d+\\.\\d+\\.\\d+\\.\\d+$"))) return okhttp3.Dns.SYSTEM.lookup(hostname)
            val real = runCatching { dohLookup(h) }.getOrDefault(emptyList())
            if (real.isNotEmpty()) return real
            return safeDns.lookup(hostname)
        }
    }

    private fun isPrivateOrLocalHost(h: String): Boolean {
        val s = h.lowercase().trim()
        if (s == "localhost" || s == "::1" || s.endsWith(".local")) return true
        if (s.startsWith("127.") || s.startsWith("10.") || s.startsWith("192.168.") || s.startsWith("169.254.")) return true
        val m = Regex("^172\\.(\\d+)\\.").find(s)
        if (m != null) { val n = m.groupValues[1].toIntOrNull() ?: 0; if (n in 16..31) return true }
        return false
    }

    private fun buildRawHttp(url: String, method: String, effHeaders: Map<String, String>, body: ByteArray?, timeoutMs: Long, followRedirects: Boolean, maxBodyBytes: Long, baseClient: OkHttpClient): HttpResult {
        var c = baseClient
        if (effHeaders.keys.any { it.equals("Cookie", true) }) c = c.newBuilder().cookieJar(okhttp3.CookieJar.NO_COOKIES).build()
        if (timeoutMs > 0) {
            c = c.newBuilder()
                .callTimeout(timeoutMs, TimeUnit.MILLISECONDS)
                .readTimeout(timeoutMs, TimeUnit.MILLISECONDS)
                .connectTimeout(minOf(timeoutMs, 6000L), TimeUnit.MILLISECONDS)
                .build()
        }
        if (!followRedirects) c = c.newBuilder().followRedirects(false).followSslRedirects(false).build()
        val builder = Request.Builder().url(url)
        var hasUA = false
        for ((k, v) in effHeaders) {
            if (k.equals("User-Agent", true)) hasUA = true
            builder.header(k, v)
        }
        if (!hasUA) builder.header("User-Agent", DEFAULT_UA)
        val m = method.uppercase()
        if (body != null || m == "POST" || m == "PUT" || m == "PATCH") {
            val ct = effHeaders.entries.firstOrNull { it.key.equals("Content-Type", true) }?.value ?: "application/octet-stream"
            builder.method(m, (body ?: ByteArray(0)).toRequestBody(ct.toMediaTypeOrNull()))
        } else builder.method(m, null)
        c.newCall(builder.build()).execute().use { resp: Response ->
            val bytes = resp.body?.let { b ->
                if (b.contentLength() > maxBodyBytes) throw IllegalArgumentException("响应过大")
                b.byteStream().use { input ->
                    val output = java.io.ByteArrayOutputStream()
                    val buf = ByteArray(8192); var total = 0L
                    while (true) { val n = input.read(buf); if (n < 0) break; total += n; if (total > maxBodyBytes) throw IllegalArgumentException("响应过大"); output.write(buf, 0, n) }
                    output.toByteArray()
                }
            } ?: ByteArray(0)
            val hs = HashMap<String, List<String>>()
            for (name in resp.headers.names()) hs[name] = resp.headers.values(name)
            return HttpResult(resp.code, bytes, hs, resp.request.url.toString())
        }
    }


    fun execWithBaseClient(baseClient: OkHttpClient, url: String, method: String, effHeaders: Map<String, String>, body: ByteArray?, timeoutMs: Long, followRedirects: Boolean, maxBodyBytes: Long): HttpResult {
        return buildRawHttp(url, method, effHeaders, body, timeoutMs, followRedirects, maxBodyBytes, baseClient)
    }
    fun rawHeaders(headers: Map<String, String>, url: String): Map<String, String> {
        val k = HongguoBridgeManager.controlKeyForUrl(url)
        return if (k != null && headers.keys.none { it.equals("X-Youmu-Key", true) }) HashMap(headers).apply { put("X-Youmu-Key", k) } else headers
    }

    val client: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .followRedirects(true)
        .followSslRedirects(true)
        .retryOnConnectionFailure(true)
        .dns(safeDns)
        .cookieJar(memoryCookieJar)
        .build()




    /* ---------- 全网自适应容灾传输器（shared 双端共用：直连 OkHttp -> DoH 加强直连 -> 官方同源镜像直连 -> 开源 Jina Reader HTML 中转 -> 公共中继） ---------- */
    class YgFetchOutcome(
        val result: HttpResult?,
        val error: String?,
        val attempt: Int,
        val usedFallbackOkHttp: Boolean,
        val elapsedMs: Long,
        val channel: String = "direct",   // direct | doh | mirror | jina | relay | none
        val mirrorOrigin: String = ""
    )

    private val ygTrustAllManager = object : javax.net.ssl.X509TrustManager {
        override fun checkClientTrusted(chain: Array<java.security.cert.X509Certificate>, authType: String) {}
        override fun checkServerTrusted(chain: Array<java.security.cert.X509Certificate>, authType: String) {}
        override fun getAcceptedIssuers(): Array<java.security.cert.X509Certificate> = arrayOf()
    }

    private val ygSslContext by lazy {
        javax.net.ssl.SSLContext.getInstance("TLS").apply {
            init(null, arrayOf<javax.net.ssl.TrustManager>(ygTrustAllManager), java.security.SecureRandom())
        }
    }

    /* 回退通道 DNS：若系统解析命中 Fake-IP(198.18.0.0/15、28.x) 或局域网地址则保留系统解析交给代理/VPN，否则用 DoH 真实 IP 防 DNS 污染 */
    private val fallbackDns = object : okhttp3.Dns {
        override fun lookup(hostname: String): List<java.net.InetAddress> {
            val h = hostname.lowercase().trim()
            if (h == "localhost" || h.matches(Regex("^\\d+\\.\\d+\\.\\d+\\.\\d+$"))) return okhttp3.Dns.SYSTEM.lookup(hostname)
            val sys = runCatching { okhttp3.Dns.SYSTEM.lookup(hostname) }.getOrDefault(emptyList())
            val proxyOrLan = sys.any { addr -> isProxyFakeOrLanAddr(addr) && !addr.isLoopbackAddress }
            if (proxyOrLan && sys.isNotEmpty()) return sys
            val real = runCatching { dohLookup(h) }.getOrDefault(emptyList())
            val cleanSys = sys.filterNot { isPoisonedIp(it) }
            val merged = LinkedHashSet<java.net.InetAddress>()
            merged.addAll(real)
            merged.addAll(cleanSys)
            if (merged.isNotEmpty()) return merged.sortedBy { if (it is java.net.Inet4Address) 0 else 1 }
            // DoH 也无结果且系统解析全被投毒时，不返回投毒假 IP，交给连接失败进入镜像/中转容灾
            return cleanSys
        }
    }

    private fun buildYgPrimaryClient(): OkHttpClient {
        val b = client.newBuilder()
            .protocols(listOf(okhttp3.Protocol.HTTP_2, okhttp3.Protocol.HTTP_1_1))
            .dns(safeDns)
            .cookieJar(memoryCookieJar)
            .retryOnConnectionFailure(true)
            .connectTimeout(6, TimeUnit.SECONDS)
            .readTimeout(10, TimeUnit.SECONDS)
            .writeTimeout(10, TimeUnit.SECONDS)
            .callTimeout(12, TimeUnit.SECONDS)
        return b.build()
    }

    private val ygPrimaryClient: OkHttpClient by lazy { buildYgPrimaryClient() }

    private val ygFallbackClient: OkHttpClient by lazy {
        ygPrimaryClient.newBuilder()
            .protocols(listOf(okhttp3.Protocol.HTTP_1_1))
            .dns(fallbackDns)
            .sslSocketFactory(ygSslContext.socketFactory, ygTrustAllManager)
            .hostnameVerifier { _, _ -> true }
            .connectionPool(okhttp3.ConnectionPool(0, 1, TimeUnit.MINUTES))
            .retryOnConnectionFailure(true)
            .dispatcher(okhttp3.Dispatcher().apply { maxRequests = 64; maxRequestsPerHost = 16 })
            .build()
    }

    /* r.jina.ai 专用 DNS：优先代理 Fake-IP，其次 HTTPS DoH，DoH 也失败时用 Jina 真实 Cloudflare IP 池保底，绝不走系统投毒假 IP */
    private val jinaDns = object : okhttp3.Dns {
        override fun lookup(hostname: String): List<java.net.InetAddress> {
            val h = hostname.lowercase().trim()
            if (h != "r.jina.ai") return fallbackDns.lookup(hostname)
            val sys = runCatching { okhttp3.Dns.SYSTEM.lookup(h) }.getOrDefault(emptyList())
            val proxyOrLan = sys.any { addr -> isProxyFakeOrLanAddr(addr) && !addr.isLoopbackAddress }
            if (proxyOrLan && sys.isNotEmpty()) return sys
            val real = runCatching { dohLookup(h) }.getOrDefault(emptyList())
            if (real.isNotEmpty()) return real
            val cleanSys = sys.filterNot { isPoisonedIp(it) }
            if (cleanSys.isNotEmpty()) return cleanSys
            return listOf("104.26.10.242", "104.26.11.242", "172.67.70.54", "104.21.38.59").map { java.net.InetAddress.getByName(it) }
        }
    }

    private val jinaClient: OkHttpClient by lazy {
        ygFallbackClient.newBuilder()
            .dns(jinaDns)
            .protocols(listOf(okhttp3.Protocol.HTTP_1_1))
            .connectionPool(okhttp3.ConnectionPool(0, 1, TimeUnit.MINUTES))
            .connectTimeout(6, TimeUnit.SECONDS)
            .readTimeout(28, TimeUnit.SECONDS)
            .callTimeout(30, TimeUnit.SECONDS)
            .build()
    }

    private class MirrorCacheEntry(val origin: String, val expireAt: Long)
    private val ygMirrorCache = java.util.concurrent.ConcurrentHashMap<String, MirrorCacheEntry>()
    private val ygLearnedCandidates = java.util.concurrent.ConcurrentHashMap<String, MutableList<String>>()
    private val ygDirectPenaltyUntil = java.util.concurrent.ConcurrentHashMap<String, Long>()
    private val ygJinaPreferredUntil = java.util.concurrent.ConcurrentHashMap<String, Long>()
    private val ygJinaHtmlCache = java.util.concurrent.ConcurrentHashMap<String, Pair<Long, HttpResult>>()
    private val jinaSemaphore = java.util.concurrent.Semaphore(3, true)
    private val jinaRateWindow = ArrayDeque<Long>()
    private val ygMirrorProbeExecutor = java.util.concurrent.Executors.newCachedThreadPool { r ->
        Thread(r, "ym-yg-mirror").apply { isDaemon = true }
    }

    private fun ygOriginOfUrl(u: String): String {
        return try {
            val uri = java.net.URI(u)
            val scheme = uri.scheme ?: "https"
            val port = if (uri.port > 0 && !(scheme == "https" && uri.port == 443) && !(scheme == "http" && uri.port == 80)) ":${uri.port}" else ""
            "$scheme://${uri.host}$port"
        } catch (_: Throwable) {
            val m = Regex("^(https?://[^/?#]+)", RegexOption.IGNORE_CASE).find(u)
            m?.groupValues?.get(1) ?: u
        }
    }

    private fun rewriteOrigin(targetUrl: String, origin: String): String {
        return try {
            val u = java.net.URI(targetUrl)
            val o = origin.trimEnd('/')
            val p = u.rawPath?.takeIf { it.isNotEmpty() } ?: "/"
            val q = u.rawQuery?.let { "?$it" } ?: ""
            "$o$p$q"
        } catch (_: Throwable) { targetUrl }
    }

    private fun hostStemAndNum(host: String): Triple<String, Int?, String>? {
        val clean = host.lowercase().removePrefix("www.").removePrefix("m.")
        val parts = clean.split('.')
        if (parts.size < 2) return null
        val label = parts.first()
        val m = Regex("^([a-z][a-z0-9-]*?)(\\d+)$").find(label)
        val tld = parts.drop(1).joinToString(".")
        return if (m != null) Triple(m.groupValues[1], m.groupValues[2].toIntOrNull(), tld)
               else Triple(label, null, tld)
    }

    private fun candidateMirrorOrigins(host: String): List<String> {
        val out = LinkedHashSet<String>()
        val sn = hostStemAndNum(host) ?: return emptyList()
        val prefix = "www."
        synchronized(ygLearnedCandidates) {
            ygLearnedCandidates[host]?.forEach { out.add(it) }
            val otherKey = if (host.startsWith("www.")) host.removePrefix("www.") else "www.$host"
            ygLearnedCandidates[otherKey]?.forEach { out.add(it) }
        }
        if (sn.second != null) {
            val cur = sn.second
            val nums = listOf(0, 1, 3, 4, 5, 2, 6, 7, 8, 9)
            for (n in nums) {
                if (n == cur) continue
                out.add("https://" + prefix + sn.first + n + "." + sn.third)
                if (out.size >= 10) break
            }
        }
        return out.take(10).toList()
    }

    private fun learnSiblingMirrors(html: String, host: String) {
        try {
            val sn = hostStemAndNum(host) ?: return
            val found = LinkedHashSet<String>()
            val re = Regex("https?://([a-zA-Z0-9](?:[a-zA-Z0-9-]*\\.)+[a-zA-Z]{2,})")
            val slice = if (html.length > 300000) html.substring(0, 300000) else html
            for (m in re.findAll(slice)) {
                val h = m.groupValues[1].lowercase().trimEnd('.')
                if (h == host || h == "r.jina.ai") continue
                val bare = h.removePrefix("www.")
                if (bare.startsWith("cdn.") || bare.startsWith("img") || bare.startsWith("vres") || bare.startsWith("vf.") || bare.startsWith("dl.") || bare.startsWith("static") || bare.startsWith("js.") || bare.startsWith("css.")) continue
                val otherSn = hostStemAndNum(h) ?: continue
                if (otherSn.first == sn.first && otherSn.third == sn.third && h.contains("www.")) {
                    found.add("https://$h")
                }
            }
            if (found.isNotEmpty()) {
                synchronized(ygLearnedCandidates) {
                    val merged = LinkedHashSet<String>()
                    found.forEach { merged.add(it) }
                    ygLearnedCandidates[host]?.let { merged.addAll(it) }
                    val list = ArrayList(merged).take(10).toMutableList()
                    ygLearnedCandidates[host] = list
                    val altKey = if (host.startsWith("www.")) host.removePrefix("www.") else "www.$host"
                    ygLearnedCandidates[altKey] = ArrayList(list).toMutableList()
                }
            }
        } catch (_: Throwable) {}
    }

    private fun isNonRescueHttpStatus(st: Int): Boolean {
        // 明确的资源不存在/参数类 4xx 不做盲目容灾（省时间且保留真实 404 语义）；403/408/429 与 5xx 可能为封锁或 WAF，允许容灾
        return st in 400..499 && st != 403 && st != 408 && st != 429
    }

    private fun rememberMirror(host: String, origin: String, ttlMs: Long = 15 * 60 * 1000L) {
        val entry = MirrorCacheEntry(origin, System.currentTimeMillis() + ttlMs)
        ygMirrorCache[host] = entry
        val altKey = if (host.startsWith("www.")) host.removePrefix("www.") else "www.$host"
        ygMirrorCache[altKey] = entry
    }

    /* 并发探测候选镜像 origin（当前请求路径直发），返回首个真实 2xx/3xx 可用结果与规范 origin */
    private fun probeMirrorsParallel(
        candidates: List<String>,
        currentUrl: String,
        method: String,
        headers: Map<String, String>,
        body: ByteArray?,
        maxBodyBytes: Long,
        totalBudgetMs: Long,
        perTryMs: Long
    ): Pair<HttpResult, String>? {
        val list = candidates.distinct().take(8)
        if (list.isEmpty()) return null
        val ecs = java.util.concurrent.ExecutorCompletionService<Pair<HttpResult, String>?>(ygMirrorProbeExecutor)
        val futures = ArrayList<java.util.concurrent.Future<Pair<HttpResult, String>?>>()
        val closeH = LinkedHashMap(headers)
        closeH["Connection"] = "close"
        for (origin in list) {
            futures.add(ecs.submit(java.util.concurrent.Callable<Pair<HttpResult, String>?> {
                try {
                    val target = rewriteOrigin(currentUrl, origin)
                    val r = execWithBaseClient(ygFallbackClient, target, method, rawHeaders(closeH, target), body, perTryMs, true, maxBodyBytes)
                    if (r.status in 200..399 && (r.body.isNotEmpty() || r.status == 204)) {
                        Pair(r, ygOriginOfUrl(r.finalUrl))
                    } else null
                } catch (_: Throwable) { null }
            }))
        }
        val deadline = System.currentTimeMillis() + totalBudgetMs
        try {
            while (System.currentTimeMillis() < deadline) {
                val remain = deadline - System.currentTimeMillis()
                if (remain <= 0) break
                val f = ecs.poll(remain, TimeUnit.MILLISECONDS) ?: break
                val v = f.get(50, TimeUnit.MILLISECONDS)
                if (v != null) {
                    for (of in futures) of.cancel(true)
                    return v
                }
            }
        } catch (_: Throwable) {}
        for (of in futures) of.cancel(true)
        return null
    }

    private fun looksLikeHtmlText(text: String): Boolean {
        if (text.length < 300) return false
        val t = text.trimStart()
        if (t.startsWith("{") && !t.contains("<")) return false
        return t.contains("<html", true) || t.contains("<!doctype", true) || t.contains("<body", true) || t.contains("<title", true) || t.contains("<div", true) || t.contains("<meta", true)
    }

    private fun fetchViaJina(targetUrl: String, maxBodyBytes: Long): HttpResult? {
        val cleanTarget = targetUrl.substringBefore('#')
        ygJinaHtmlCache[cleanTarget]?.let { (exp, cached) ->
            if (exp > System.currentTimeMillis()) return cached
            else ygJinaHtmlCache.remove(cleanTarget)
        }
        if (ygJinaHtmlCache.size > 120) {
            val now = System.currentTimeMillis()
            val keys = ygJinaHtmlCache.entries.filter { it.value.first <= now }.map { it.key }
            keys.forEach { ygJinaHtmlCache.remove(it) }
        }
        val jinaUrl = "https://r.jina.ai/" + cleanTarget
        val jh = mapOf(
            "User-Agent" to DEFAULT_UA,
            "Accept" to "text/html,*/*;q=0.8",
            "X-Return-Format" to "html",
            "X-Timeout" to "15"
        )
        jinaSemaphore.acquire()
        try {
            // 滑动窗口平滑限流（每分钟 18 次，避开匿名额度 429 峰值）：仅对真实网络请求计次（缓存命中不计）
            var admitted = false
            while (!admitted) {
                var waitMs = 0L
                synchronized(jinaRateWindow) {
                    val nowMs = System.currentTimeMillis()
                    while (jinaRateWindow.isNotEmpty() && nowMs - jinaRateWindow.first() >= 60000L) jinaRateWindow.removeFirst()
                    if (jinaRateWindow.size < 18) {
                        jinaRateWindow.addLast(nowMs)
                        admitted = true
                    } else {
                        waitMs = (60000L - (nowMs - jinaRateWindow.first())) + 200L
                    }
                }
                if (!admitted && waitMs > 0) Thread.sleep(minOf(waitMs, 10000L))
            }
            var lastErr: Throwable? = null
            for (round in 1..2) {
                try {
                    val r = execWithBaseClient(jinaClient, jinaUrl, "GET", jh, null, 28000L, true, maxBodyBytes)
                    val text = String(r.body, Charsets.UTF_8)
                    if (r.status in 200..299 && looksLikeHtmlText(text)) {
                        val restored = HttpResult(r.status, r.body, r.headers, cleanTarget)
                        ygJinaHtmlCache[cleanTarget] = Pair(System.currentTimeMillis() + 25 * 1000L, restored)
                        return restored
                    }
                    // 429 限流或服务端临时错误：等待退避后重试一次
                    if (round == 1) { Thread.sleep(3500L); continue }
                } catch (e: Throwable) {
                    lastErr = e
                    if (round == 1) { Thread.sleep(2000L); continue }
                }
            }
            if (lastErr != null) throw lastErr
            return null
        } finally {
            jinaSemaphore.release()
        }
    }

    private fun fetchViaAllOrigins(targetUrl: String, maxBodyBytes: Long): HttpResult? {
        return try {
            val cleanTarget = targetUrl.substringBefore('#')
            val u = "https://api.allorigins.win/raw?url=" + java.net.URLEncoder.encode(cleanTarget, "UTF-8")
            val r = execWithBaseClient(ygFallbackClient, u, "GET", mapOf("User-Agent" to DEFAULT_UA, "Accept" to "text/html,*/*"), null, 12000L, true, maxBodyBytes)
            val text = String(r.body, Charsets.UTF_8)
            if (r.status in 200..299 && looksLikeHtmlText(text)) HttpResult(r.status, r.body, r.headers, cleanTarget) else null
        } catch (_: Throwable) { null }
    }

    /* 镜像直连容灾（缓存命中优先 + 并发候选探测） */
    private fun tryMirrorStage(host: String, url: String, method: String, headers: Map<String, String>, body: ByteArray?, timeoutMs: Long, maxBodyBytes: Long): Pair<HttpResult, String>? {
        val now = System.currentTimeMillis()
        val cached = ygMirrorCache[host]
        if (cached != null && cached.expireAt > now) {
            try {
                val target = rewriteOrigin(url, cached.origin)
                val r = execWithBaseClient(ygFallbackClient, target, method, rawHeaders(headers, target), body, minOf(timeoutMs, 9000L).coerceAtLeast(4000L), true, maxBodyBytes)
                if (r.status in 200..399 && (r.body.isNotEmpty() || r.status == 204)) {
                    rememberMirror(host, ygOriginOfUrl(r.finalUrl))
                    return Pair(r, ygOriginOfUrl(r.finalUrl))
                }
            } catch (_: Throwable) {}
            ygMirrorCache.remove(host)
        } else if (cached != null) {
            ygMirrorCache.remove(host)
        }
        val cands = candidateMirrorOrigins(host)
        val probed = probeMirrorsParallel(cands, url, method, headers, body, maxBodyBytes, 7000L, 5500L)
        if (probed != null) {
            val orig = ygOriginOfUrl(probed.first.finalUrl)
            rememberMirror(host, orig)
            return Pair(probed.first, orig)
        }
        return null
    }

    fun ygOkHttpFetch(
        method: String,
        url: String,
        headers: Map<String, String>,
        body: ByteArray?,
        timeoutMs: Long,
        maxBodyBytes: Long
    ): YgFetchOutcome {
        val t0 = System.currentTimeMillis()
        val elapsed = { System.currentTimeMillis() - t0 }
        val host = runCatching { java.net.URI(url).host?.lowercase().orEmpty() }.getOrDefault("")
        val isLoop = host.isEmpty() || host == "localhost" || host == "127.0.0.1" || host == "::1"
        val h = LinkedHashMap(headers)
        if (h.keys.none { it.equals("User-Agent", true) }) h["User-Agent"] = DEFAULT_UA
        if (h.keys.none { it.equals("Accept", true) }) h["Accept"] = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
        if (h.keys.none { it.equals("Accept-Language", true) }) h["Accept-Language"] = "zh-CN,zh;q=0.9"
        val effH = rawHeaders(h, url)

        // 0. 已学习的镜像缓存命中：优先直连同源镜像（最快、最稳）
        if (!isLoop && (ygMirrorCache[host]?.expireAt ?: 0L) > System.currentTimeMillis()) {
            val m = tryMirrorStage(host, url, method, effH, body, timeoutMs, maxBodyBytes)
            if (m != null) return YgFetchOutcome(m.first, null, 1, false, elapsed(), "mirror", m.second)
        }

        // 1. 近期直连+镜像均不可达而 Jina 可用的站点：直接走 Jina（避免每次重试白等超时），同时后台周期性自恢复
        val now = System.currentTimeMillis()
        if (!isLoop && method.equals("GET", true) && (ygJinaPreferredUntil[host] ?: 0L) > now) {
            try {
                val rj = fetchViaJina(url, maxBodyBytes)
                if (rj != null) {
                    learnSiblingMirrors(String(rj.body, Charsets.UTF_8), host)
                    return YgFetchOutcome(rj, null, 1, true, elapsed(), "jina")
                }
            } catch (_: Throwable) {}
            ygJinaPreferredUntil.remove(host)
        }

        val penalized = !isLoop && (ygDirectPenaltyUntil[host] ?: 0L) > now
        // 2. 第一次：标准快速 OkHttp 通道
        var stage1Err: String? = null
        if (!penalized || isLoop) {
            try {
                val t1 = timeoutMs.coerceIn(3000L, 9000L)
                val r1 = execWithBaseClient(ygPrimaryClient, url, method, effH, body, t1, true, maxBodyBytes)
                if (r1.status in 200..399 && (r1.body.isNotEmpty() || r1.status == 204)) {
                    if (!isLoop) {
                        learnSiblingMirrors(String(r1.body, Charsets.UTF_8), host)
                        ygDirectPenaltyUntil.remove(host)
                    }
                    return YgFetchOutcome(r1, null, 1, false, elapsed(), "direct")
                }
                if (isNonRescueHttpStatus(r1.status) || isLoop) {
                    return YgFetchOutcome(r1, null, 1, false, elapsed(), "direct")
                }
                stage1Err = "HTTP " + r1.status
            } catch (e1: Throwable) {
                stage1Err = e1.message ?: e1.javaClass.simpleName
            }
        }

        // 3. 第二次：加强 OkHttp 通道（HTTPS DoH 真 IP + HTTP/1.1 + 全新连接 + 宽松 SSL）
        val h2 = LinkedHashMap(h)
        h2["Connection"] = "close"
        var lastError: String = stage1Err ?: "网络连接失败"
        try {
            val t2 = timeoutMs.coerceIn(5000L, if (penalized) 7000L else 10000L)
            val r2 = execWithBaseClient(ygFallbackClient, url, method, rawHeaders(h2, url), body, t2, true, maxBodyBytes)
            if (r2.status in 200..399 && (r2.body.isNotEmpty() || r2.status == 204)) {
                learnSiblingMirrors(String(r2.body, Charsets.UTF_8), host)
                ygDirectPenaltyUntil.remove(host)
                return YgFetchOutcome(r2, null, 2, true, elapsed(), "doh")
            }
            if (isNonRescueHttpStatus(r2.status) || isLoop) {
                return YgFetchOutcome(r2, null, 2, true, elapsed(), "doh")
            }
            lastError = "HTTP " + r2.status
        } catch (e2: Throwable) {
            lastError = e2.message ?: e2.javaClass.simpleName
        }

        if (isLoop) {
            return YgFetchOutcome(null, lastError, 2, true, elapsed(), "none")
        }

        // 4. 同源镜像直连容灾：并发探测官方备用域名（同词干编号变体 + HTML 学到的官方永久域名），命中后缓存 15 分钟
        try {
            val m = tryMirrorStage(host, url, method, effH, body, timeoutMs, maxBodyBytes)
            if (m != null) {
                ygDirectPenaltyUntil[host] = System.currentTimeMillis() + 2 * 60 * 1000L
                ygJinaPreferredUntil.remove(host)
                return YgFetchOutcome(m.first, null, 3, true, elapsed(), "mirror", m.second)
            }
        } catch (_: Throwable) {}

        // 5. 开源第三方阅读器（jina-ai/reader）HTML 渲染中转：自带无头浏览器池，可绕过国内 DNS 投毒与 IP/SNI 封锁
        if (method.equals("GET", true)) {
            try {
                val rj = fetchViaJina(url, maxBodyBytes)
                if (rj != null) {
                    ygDirectPenaltyUntil[host] = System.currentTimeMillis() + 2 * 60 * 1000L
                    ygJinaPreferredUntil[host] = System.currentTimeMillis() + 4 * 60 * 1000L
                    val htmlStr = String(rj.body, Charsets.UTF_8)
                    learnSiblingMirrors(htmlStr, host)
                    // 异步后台用首页候选镜像复测一次直连：若镜像直连可达，立即清除 Jina 优先状态，后续详情/分类秒切回直连镜像
                    val homeUrl = ygOriginOfUrl(url) + "/"
                    val learned = candidateMirrorOrigins(host)
                    if (learned.isNotEmpty()) {
                        ygMirrorProbeExecutor.submit {
                            try {
                                val pm = probeMirrorsParallel(learned, homeUrl, "GET", effH, null, 1024 * 1024, 6000L, 4500L)
                                if (pm != null) {
                                    rememberMirror(host, ygOriginOfUrl(pm.first.finalUrl))
                                    ygJinaPreferredUntil.remove(host)
                                    ygDirectPenaltyUntil.remove(host)
                                }
                            } catch (_: Throwable) {}
                        }
                    }
                    return YgFetchOutcome(rj, null, 4, true, elapsed(), "jina")
                }
            } catch (e: Throwable) {
                lastError = lastError + "；阅读器中转失败：" + (e.message ?: e.javaClass.simpleName)
            }

            // 6. 开源公共代理中转（AllOrigins raw）最后兜底
            val ra = fetchViaAllOrigins(url, maxBodyBytes)
            if (ra != null) {
                return YgFetchOutcome(ra, null, 5, true, elapsed(), "relay")
            }
        }

        ygDirectPenaltyUntil[host] = System.currentTimeMillis() + 2 * 60 * 1000L
        return YgFetchOutcome(null, lastError, 5, true, elapsed(), "none")
    }

    const val DEFAULT_UA =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"

    private fun requestDefaultImpl(
        method: String,
        url: String,
        headers: Map<String, String>,
        body: ByteArray?,
        timeoutMs: Long,
        followRedirects: Boolean,
        maxBodyBytes: Long = 32L * 1024 * 1024,
        directLAN: Boolean = false
    ): HttpResult {
        val effHeaders: Map<String, String> = run {
            val k = HongguoBridgeManager.controlKeyForUrl(url)
            if (k != null && headers.keys.none { it.equals("X-Youmu-Key", true) }) HashMap(headers).apply { put("X-Youmu-Key", k) } else headers
        }
        if (Compat.isAndroid() && Compat.sdkInt() < 21) return requestViaUrlConnection(method, url, effHeaders, body, timeoutMs, followRedirects, maxBodyBytes)
        var c = if (effHeaders.keys.any { it.equals("Cookie", true) }) client.newBuilder().cookieJar(okhttp3.CookieJar.NO_COOKIES).build() else client
        if (timeoutMs > 0) {
            c = c.newBuilder()
                .callTimeout(timeoutMs, TimeUnit.MILLISECONDS)
                .readTimeout(timeoutMs, TimeUnit.MILLISECONDS)
                .connectTimeout(minOf(timeoutMs, 10000), TimeUnit.MILLISECONDS)
                .build()
        }
        if (!followRedirects) c = c.newBuilder().followRedirects(false).followSslRedirects(false).build()

        val isLoopbackUrl = runCatching {
            val h = java.net.URI(url).host?.lowercase().orEmpty()
            h == "localhost" || h == "127.0.0.1" || h == "::1" || h == "0.0.0.0"
        }.getOrDefault(false)
        if (directLAN || isLoopbackUrl) c = c.newBuilder().proxy(java.net.Proxy.NO_PROXY).build()
        val builder = Request.Builder().url(url)
        var hasUA = false
        for ((k, v) in effHeaders) {
            if (k.equals("User-Agent", true)) hasUA = true
            builder.header(k, v)
        }
        if (!hasUA) builder.header("User-Agent", DEFAULT_UA)

        val m = method.uppercase()
        if (body != null || m == "POST" || m == "PUT" || m == "PATCH") {
            val ct = effHeaders.entries.firstOrNull { it.key.equals("Content-Type", true) }?.value
                ?: "application/octet-stream"
            builder.method(m, (body ?: ByteArray(0)).toRequestBody(ct.toMediaTypeOrNull()))
        } else {
            builder.method(m, null)
        }

        c.newCall(builder.build()).execute().use { resp: Response ->
            val bytes = resp.body?.let { body ->
                if (body.contentLength() > maxBodyBytes) throw IllegalArgumentException("响应过大")
                body.byteStream().use { input ->
                    val output = java.io.ByteArrayOutputStream()
                    val buf = ByteArray(8192)
                    var total = 0L
                    while (true) {
                        val n = input.read(buf)
                        if (n < 0) break
                        total += n
                        if (total > maxBodyBytes) throw IllegalArgumentException("响应过大")
                        output.write(buf, 0, n)
                    }
                    output.toByteArray()
                }
            } ?: ByteArray(0)
            val hs = HashMap<String, List<String>>()
            for (name in resp.headers.names()) hs[name] = resp.headers.values(name)
            return HttpResult(resp.code, bytes, hs, resp.request.url.toString())
        }
    }


    private val directProbeLocks = java.util.concurrent.ConcurrentHashMap<String, Any>()

    fun request(
        method: String,
        url: String,
        headers: Map<String, String>,
        body: ByteArray?,
        timeoutMs: Long,
        followRedirects: Boolean,
        maxBodyBytes: Long = 32L * 1024 * 1024,
        directLAN: Boolean = false
    ): HttpResult {
        val host = runCatching { java.net.URI(url).host?.lowercase().orEmpty() }.getOrDefault("")
        val isLoop = host == "localhost" || host == "127.0.0.1" || host == "::1" || host == "0.0.0.0"
        val effHeaders: Map<String, String> = run {
            val k = HongguoBridgeManager.controlKeyForUrl(url)
            if (k != null && headers.keys.none { it.equals("X-Youmu-Key", true) }) HashMap(headers).apply { put("X-Youmu-Key", k) } else headers
        }
        val canDirect = !directLAN && !isLoop && host.isNotBlank() && !isPrivateOrLocalHost(host)
        val prov = physicalDirectProvider

        fun tryPhysical(tOut: Long): HttpResult? {
            val p = prov ?: return null
            return try {
                val lock = directProbeLocks.computeIfAbsent(host) { Any() }
                synchronized(lock) {
                    p.request(method, url, effHeaders, body, tOut, followRedirects, maxBodyBytes)
                }
            } catch (_: Throwable) { null }
        }

        if (canDirect) {
            val prefer = try { prov?.isPreferDirect(host) == true } catch (_: Throwable) { false }
            if (prefer) {
                val dr = tryPhysical(minOf(if (timeoutMs > 0) timeoutMs else 8000L, 8000L))
                if (dr != null && dr.status in 200..399) return dr
            }
        }

        var origErr: Throwable? = null
        var origRes: HttpResult? = null
        try {
            origRes = requestDefaultImpl(method, url, headers, body, timeoutMs, followRedirects, maxBodyBytes, directLAN)
        } catch (t: Throwable) {
            origErr = t
        }
        if (canDirect) {
            val r = origRes
            val needFallback = origErr != null || (r != null && (r.status == 403 || r.status == 502 || r.status == 503 || r.status == 504))
            if (needFallback) {
                val dr = tryPhysical(minOf(if (timeoutMs > 0) timeoutMs else 8000L, 8000L))
                if (dr != null && dr.status in 200..399) {
                    try {
                        prov?.markPreferDirect(host)
                    } catch (_: Throwable) {}
                    return dr
                }
            }
        }
        if (origErr != null) throw origErr!!
        return origRes!!
    }

    private class CompatSslFactory : javax.net.ssl.SSLSocketFactory() {
        private val inner = try { javax.net.ssl.SSLContext.getInstance("TLS").apply { init(null, null, java.security.SecureRandom()) }.socketFactory } catch (_: Exception) { getDefault() as javax.net.ssl.SSLSocketFactory }
        private fun wrap(s: java.net.Socket): java.net.Socket {
            if (s is javax.net.ssl.SSLSocket) runCatching { s.enabledProtocols = arrayOf("TLSv1.2", "TLSv1.1", "TLSv1").filter { p -> s.supportedProtocols.contains(p) }.toTypedArray() }
            return s
        }
        override fun getDefaultCipherSuites(): Array<String> = inner.defaultCipherSuites
        override fun getSupportedCipherSuites(): Array<String> = inner.supportedCipherSuites
        override fun createSocket(): java.net.Socket = wrap(inner.createSocket())
        override fun createSocket(host: String?, port: Int): java.net.Socket = wrap(inner.createSocket(host, port))
        override fun createSocket(host: String?, port: Int, localHost: java.net.InetAddress?, localPort: Int): java.net.Socket = wrap(inner.createSocket(host, port, localHost, localPort))
        override fun createSocket(host: java.net.InetAddress?, port: Int): java.net.Socket = wrap(inner.createSocket(host, port))
        override fun createSocket(address: java.net.InetAddress?, port: Int, localAddress: java.net.InetAddress?, localPort: Int): java.net.Socket = wrap(inner.createSocket(address, port, localAddress, localPort))
        override fun createSocket(s: java.net.Socket?, host: String?, port: Int, autoClose: Boolean): java.net.Socket = wrap(inner.createSocket(s, host, port, autoClose))
    }

    private fun requestViaUrlConnection(method: String, url: String, headers: Map<String, String>, body: ByteArray?, timeoutMs: Long, followRedirects: Boolean, maxBodyBytes: Long): HttpResult {
        var current = url
        var redirects = 0
        while (true) {
            val uObj = java.net.URL(current)
                val isLoopH = runCatching { val hn = uObj.host?.lowercase().orEmpty(); hn == "localhost" || hn == "127.0.0.1" || hn == "::1" }.getOrDefault(false)
                val conn = (if (isLoopH) uObj.openConnection(java.net.Proxy.NO_PROXY) else uObj.openConnection()) as java.net.HttpURLConnection
            try {
                if (conn is javax.net.ssl.HttpsURLConnection) runCatching { conn.sslSocketFactory = CompatSslFactory() }
                conn.connectTimeout = minOf(if (timeoutMs > 0) timeoutMs else 15000L, 20000L).toInt()
                conn.readTimeout = (if (timeoutMs > 0) timeoutMs else 30000L).toInt()
                conn.instanceFollowRedirects = false
                conn.requestMethod = method.uppercase()
                var hasUa = false
                for ((k, v) in headers) { if (k.equals("User-Agent", true)) hasUa = true; conn.setRequestProperty(k, v) }
                if (!hasUa) conn.setRequestProperty("User-Agent", DEFAULT_UA)
                val m = method.uppercase()
                if (body != null || m == "POST" || m == "PUT" || m == "PATCH") {
                    conn.doOutput = true
                    val os = conn.outputStream; os.write(body ?: ByteArray(0)); os.close()
                }
                val code = conn.responseCode
                if (followRedirects && code in listOf(301, 302, 303, 307, 308) && redirects < 5) {
                    val loc = conn.getHeaderField("Location")
                    if (!loc.isNullOrBlank()) { current = java.net.URI(current).resolve(loc).toString(); redirects++; conn.disconnect(); continue }
                }
                val stream = if (code in 200..399) conn.inputStream else (conn.errorStream ?: conn.inputStream)
                val bos = java.io.ByteArrayOutputStream()
                stream.use { inp -> val buf = ByteArray(8192); var total = 0L; while (true) { val n = inp.read(buf); if (n < 0) break; total += n; if (total > maxBodyBytes) throw IllegalArgumentException("响应过大"); bos.write(buf, 0, n) } }
                val hs = HashMap<String, List<String>>()
                for ((k, v) in conn.headerFields) if (k != null && v != null) hs[k] = v
                return HttpResult(code, bos.toByteArray(), hs, current)
            } finally { conn.disconnect() }
        }
    }

    /** Decode a text response using BOM / Content-Type charset / meta charset, falling back from UTF-8 to GB18030 for legacy Chinese sites. */
    fun decodeText(r: HttpResult): String {
        val b = r.body
        if (b.isEmpty()) return ""
        if (b.size >= 3 && b[0] == 0xEF.toByte() && b[1] == 0xBB.toByte() && b[2] == 0xBF.toByte()) return String(b, 3, b.size - 3, Charsets.UTF_8)
        if (b.size >= 2 && b[0] == 0xFF.toByte() && b[1] == 0xFE.toByte()) return String(b, 2, b.size - 2, Charsets.UTF_16LE)
        if (b.size >= 2 && b[0] == 0xFE.toByte() && b[1] == 0xFF.toByte()) return String(b, 2, b.size - 2, Charsets.UTF_16BE)
        val ct = r.headers.entries.firstOrNull { it.key.equals("Content-Type", true) }?.value?.firstOrNull().orEmpty()
        val rx = Regex("charset\\s*=\\s*[\"']?([\\w-]+)", RegexOption.IGNORE_CASE)
        var cs = rx.find(ct)?.groupValues?.get(1)
        if (cs == null) {
            val head = String(b, 0, minOf(b.size, 4096), Charsets.ISO_8859_1)
            cs = rx.find(head)?.groupValues?.get(1)
        }
        val key = (cs ?: "").lowercase()
        val charset: java.nio.charset.Charset? = when (key) {
            "" -> null
            "gb2312", "gbk", "gb18030", "x-gbk" -> java.nio.charset.Charset.forName("GB18030")
            "utf8", "utf-8" -> Charsets.UTF_8
            else -> try { java.nio.charset.Charset.forName(cs!!) } catch (_: Exception) { null }
        }
        if (charset != null) return String(b, charset)
        return try {
            val dec = Charsets.UTF_8.newDecoder()
                .onMalformedInput(java.nio.charset.CodingErrorAction.REPORT)
                .onUnmappableCharacter(java.nio.charset.CodingErrorAction.REPORT)
            dec.decode(java.nio.ByteBuffer.wrap(b)).toString()
        } catch (_: Exception) {
            String(b, java.nio.charset.Charset.forName("GB18030"))
        }
    }

    fun getString(url: String, timeoutMs: Long = 15000): String {
        val r = request("GET", url, emptyMap(), null, timeoutMs, true)
        if (r.status !in 200..299) throw RuntimeException("HTTP ${r.status}: $url")
        return String(r.body, Charsets.UTF_8)
    }
}