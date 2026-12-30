package com.umovie.core

import java.io.File

/** Cross-platform helpers safe on old Android (API 21+) and desktop JVM without direct java.util.Base64 / java.nio.file references. */
object Compat {
    private val b64Chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".toCharArray()
    private val b64Table = IntArray(256) { -1 }.also { t -> for (i in b64Chars.indices) t[b64Chars[i].code] = i }

    @Volatile private var cachedSdk: Int? = null
    fun sdkInt(): Int {
        cachedSdk?.let { return it }
        val v = runCatching { Class.forName("android.os.Build\$VERSION").getField("SDK_INT").getInt(null) }.getOrDefault(0)
        cachedSdk = v
        return v
    }
    fun isAndroid(): Boolean = sdkInt() > 0

    fun b64Encode(data: ByteArray): String {
        val out = StringBuilder((data.size + 2) / 3 * 4)
        var i = 0
        while (i < data.size) {
            val b0 = data[i].toInt() and 0xFF
            val b1 = if (i + 1 < data.size) data[i + 1].toInt() and 0xFF else 0
            val b2 = if (i + 2 < data.size) data[i + 2].toInt() and 0xFF else 0
            out.append(b64Chars[b0 ushr 2]).append(b64Chars[((b0 and 3) shl 4) or (b1 ushr 4)])
            out.append(if (i + 1 < data.size) b64Chars[((b1 and 15) shl 2) or (b2 ushr 6)] else '=')
            out.append(if (i + 2 < data.size) b64Chars[b2 and 63] else '=')
            i += 3
        }
        return out.toString()
    }

    fun b64UrlEncode(data: ByteArray): String =
        b64Encode(data).replace('+', '-').replace('/', '_').trimEnd('=')

    fun b64Decode(text: String): ByteArray {
        val clean = StringBuilder(text.length)
        for (ch in text) {
            val code = ch.code
            if (code < 128 && (b64Table[code] >= 0 || ch == '=')) clean.append(ch)
        }
        val s = clean.toString()
        val out = ArrayList<Byte>(s.length * 3 / 4 + 3)
        var i = 0
        while (i + 1 < s.length) {
            val c0 = b64Table[s[i].code and 0xFF]
            val c1 = b64Table[s[i + 1].code and 0xFF]
            val ch2 = s.getOrNull(i + 2) ?: '='
            val ch3 = s.getOrNull(i + 3) ?: '='
            if (c0 < 0 || c1 < 0 || ch2 == '=' && ch3 != '=') break
            val c2 = if (ch2 == '=') 0 else b64Table[ch2.code and 0xFF]
            val c3 = if (ch3 == '=') 0 else b64Table[ch3.code and 0xFF]
            if (c2 < 0 || c3 < 0) break
            val triple = ((c0 and 63) shl 18) or ((c1 and 63) shl 12) or ((c2 and 63) shl 6) or (c3 and 63)
            out.add(((triple ushr 16) and 0xFF).toByte())
            if (ch2 != '=') out.add(((triple ushr 8) and 0xFF).toByte())
            if (ch3 != '=') out.add((triple and 0xFF).toByte())
            i += 4
        }
        return out.toByteArray()
    }

    fun b64UrlDecode(text: String): ByteArray {
        var s = text.trim().replace('-', '+').replace('_', '/')
        s = s.replace(Regex("\\s+"), "")
        while (s.length % 4 != 0) s += "="
        return b64Decode(s)
    }

    /** Atomic-friendly replace via rename; falls back to copy+delete. Never touches java.nio.file directly. */
    fun atomicMove(tmp: File, target: File) {
        target.parentFile?.mkdirs()
        runCatching {
            if (tmp.renameTo(target)) return
            if (target.exists()) {
                val bak = File(target.parentFile, target.name + ".old_" + System.currentTimeMillis())
                if (target.renameTo(bak)) {
                    try {
                        if (tmp.renameTo(target)) { bak.delete(); return }
                    } finally { bak.delete() }
                } else target.delete()
            }
            if (tmp.renameTo(target)) return
        }
        tmp.copyTo(target, overwrite = true)
        tmp.delete()
    }

    fun moveFile(src: File, dst: File) {
        dst.parentFile?.mkdirs()
        if (src.renameTo(dst)) return
        if (src.isDirectory) {
            dst.mkdirs()
            src.listFiles()?.forEach { moveFile(it, File(dst, it.name)) }
            src.delete()
        } else {
            src.copyTo(dst, overwrite = true)
            src.delete()
        }
    }

    fun createTempDir(parent: File, prefix: String): File {
        parent.mkdirs()
        repeat(50) {
            val f = File(parent, prefix + System.currentTimeMillis() + "_" + (1000..99999).random())
            if (f.mkdir()) return f
        }
        val fallback = File(parent, prefix + System.nanoTime())
        fallback.mkdirs()
        return fallback
    }

    fun createTempFile(parent: File, prefix: String, suffix: String): File {
        parent.mkdirs()
        return File.createTempFile(prefix, suffix, parent)
    }

    fun isSymbolicLink(f: File): Boolean = runCatching {
        f.exists() && f.canonicalPath != f.absolutePath
    }.getOrDefault(false)

    fun enableModernTls(conn: javax.net.ssl.HttpsURLConnection) {
        runCatching {
            val ctx = javax.net.ssl.SSLContext.getInstance("TLS")
            ctx.init(null, null, java.security.SecureRandom())
            val baseFactory = ctx.socketFactory
            val sslFactory = object : javax.net.ssl.SSLSocketFactory() {
                private fun wrap(s: java.net.Socket): java.net.Socket {
                    if (s is javax.net.ssl.SSLSocket) runCatching {
                        val protos = arrayOf("TLSv1.3", "TLSv1.2", "TLSv1.1").filter { s.supportedProtocols.contains(it) }
                        if (protos.isNotEmpty()) s.enabledProtocols = protos.toTypedArray()
                    }
                    return s
                }
                override fun getDefaultCipherSuites(): Array<String> = baseFactory.defaultCipherSuites
                override fun getSupportedCipherSuites(): Array<String> = baseFactory.supportedCipherSuites
                override fun createSocket(): java.net.Socket = wrap(baseFactory.createSocket())
                override fun createSocket(host: String?, port: Int): java.net.Socket = wrap(baseFactory.createSocket(host, port))
                override fun createSocket(host: String?, port: Int, localHost: java.net.InetAddress?, localPort: Int): java.net.Socket = wrap(baseFactory.createSocket(host, port, localHost, localPort))
                override fun createSocket(host: java.net.InetAddress?, port: Int): java.net.Socket = wrap(baseFactory.createSocket(host, port))
                override fun createSocket(address: java.net.InetAddress?, port: Int, localAddress: java.net.InetAddress?, localPort: Int): java.net.Socket = wrap(baseFactory.createSocket(address, port, localAddress, localPort))
                override fun createSocket(s: java.net.Socket?, host: String?, port: Int, autoClose: Boolean): java.net.Socket = wrap(baseFactory.createSocket(s, host, port, autoClose))
            }
            conn.sslSocketFactory = sslFactory
        }
    }

    fun openConnection(url: String, connectMs: Int, readMs: Int, headers: Map<String, String> = emptyMap()): java.net.HttpURLConnection {
        val conn = java.net.URL(url).openConnection() as java.net.HttpURLConnection
        if (conn is javax.net.ssl.HttpsURLConnection) enableModernTls(conn)
        conn.connectTimeout = connectMs.coerceIn(2000, 120000)
        conn.readTimeout = readMs.coerceIn(2000, 180000)
        for ((k, v) in headers) runCatching { conn.setRequestProperty(k, v) }
        return conn
    }
}
