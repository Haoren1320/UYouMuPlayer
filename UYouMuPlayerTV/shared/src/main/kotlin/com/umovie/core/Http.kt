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
    private val dohClient: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .connectTimeout(3, TimeUnit.SECONDS)
            .readTimeout(4, TimeUnit.SECONDS)
            .proxy(java.net.Proxy.NO_PROXY)
            .build()
    }
    private val dnsCache = java.util.concurrent.ConcurrentHashMap<String, Pair<Long, List<java.net.InetAddress>>>()

    private fun dohLookup(hostname: String): List<java.net.InetAddress> {
        val out = LinkedHashSet<String>()
        // AliDNS JSON over plain IP (avoids recursive DNS lookups)
        try {
            val u = "http://223.5.5.5/resolve?name=" + java.net.URLEncoder.encode(hostname, "UTF-8") + "&type=A"
            val req = Request.Builder().url(u).header("Accept", "application/json").build()
            dohClient.newCall(req).execute().use { resp ->
                if (resp.isSuccessful) {
                    val txt = resp.body?.string().orEmpty()
                    val ans = org.json.JSONObject(txt).optJSONArray("Answer")
                    if (ans != null) {
                        for (i in 0 until ans.length()) {
                            val o = ans.optJSONObject(i) ?: continue
                            if (o.optInt("type") == 1) {
                                val d = o.optString("data").trim()
                                if (d.matches(Regex("^\\d+\\.\\d+\\.\\d+\\.\\d+$"))) out.add(d)
                            }
                        }
                    }
                }
            }
        } catch (_: Throwable) {}
        if (out.isEmpty()) {
            try {
                val u = "http://119.29.29.29/d?dn=" + java.net.URLEncoder.encode(hostname, "UTF-8")
                val req = Request.Builder().url(u).build()
                dohClient.newCall(req).execute().use { resp ->
                    if (resp.isSuccessful) {
                        for (part in resp.body?.string().orEmpty().split(';', ',', '\n', ' ')) {
                            val d = part.trim()
                            if (d.matches(Regex("^\\d+\\.\\d+\\.\\d+\\.\\d+$"))) out.add(d)
                        }
                    }
                }
            } catch (_: Throwable) {}
        }
        val res = ArrayList<java.net.InetAddress>()
        for (ip in out) {
            val addr = runCatching { java.net.InetAddress.getByName(ip) }.getOrNull() ?: continue
            if (!addr.isLoopbackAddress && !addr.isAnyLocalAddress) res.add(addr)
        }
        return res
    }

    val safeDns: okhttp3.Dns = object : okhttp3.Dns {
        override fun lookup(hostname: String): List<java.net.InetAddress> {
            val h = hostname.lowercase().trim()
            if (h == "localhost" || h == "::1" || h.matches(Regex("^\\d+\\.\\d+\\.\\d+\\.\\d+$"))) {
                return okhttp3.Dns.SYSTEM.lookup(hostname)
            }
            val sysRes = runCatching { okhttp3.Dns.SYSTEM.lookup(hostname) }.getOrDefault(emptyList())
            val allLoopback = sysRes.isEmpty() || sysRes.all { it.isLoopbackAddress || it.isAnyLocalAddress }
            if (!allLoopback) return sysRes
            val cached = dnsCache[h]
            if (cached != null && cached.first > System.currentTimeMillis()) return cached.second
            val fixed = runCatching { dohLookup(h) }.getOrDefault(emptyList())
            if (fixed.isNotEmpty()) {
                dnsCache[h] = Pair(System.currentTimeMillis() + 5 * 60 * 1000L, fixed)
                return fixed
            }
            return sysRes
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
                .connectTimeout(minOf(timeoutMs, 10000L), TimeUnit.MILLISECONDS)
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

    val client: OkHttpClient by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        val baseBuilder = OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            .writeTimeout(30, TimeUnit.SECONDS)
            .followRedirects(true)
            .followSslRedirects(true)
            .retryOnConnectionFailure(true)
            .dns(safeDns)
        .cookieJar(memoryCookieJar)
        val withUa = baseBuilder.addInterceptor { chain ->
            val req = chain.request()
            if (req.header("User-Agent") == null) {
                chain.proceed(req.newBuilder().header("User-Agent", DEFAULT_UA).build())
            } else chain.proceed(req)
        }
        runCatching { withUa.build() }
            .recoverCatching { baseBuilder.build() }
            .getOrElse { OkHttpClient() }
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
                val dr = tryPhysical(minOf(if (timeoutMs > 0) timeoutMs else 12000L, 12000L))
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
                val dr = tryPhysical(maxOf(minOf(if (timeoutMs > 0) timeoutMs else 12000L, 15000L), 11000L))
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