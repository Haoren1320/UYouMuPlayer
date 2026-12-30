package com.umovie.core

import org.json.JSONArray
import org.json.JSONObject
import com.whl.quickjs.wrapper.QuickJSContext
import com.whl.quickjs.wrapper.JSCallFunction
import java.io.File
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * 内置拓展后端服务运行器：
 * 为扩展包内的 server.js 启动独立沙箱 QuickJS 环境，注入 Node 兼容层（http/fs/path/crypto/fetch/Buffer/URL/stream），
 * 由原生 Http 引擎执行上游网络请求，使拓展内的相对 API 请求无需用户运行 node server.js 即可使用。
 */
class ExpandServiceRunner(
    private val pkgDirProvider: (String) -> File,
    private val log: (String) -> Unit = {}
) {
    private class Instance(val key: String, val dirPath: String, val executor: ExecutorService, var ctx: QuickJSContext? = null, @Volatile var ready: Boolean = false)

    private val instances = ConcurrentHashMap<String, Instance>()
    private val rand = SecureRandom()
    @Volatile private var shimCache: String? = null

    private fun shimJs(): String {
        shimCache?.let { return it }
        val s = javaClass.classLoader.getResourceAsStream("expand-node-shim.js")?.bufferedReader(StandardCharsets.UTF_8)?.use { it.readText() }
            ?: throw IllegalStateException("找不到拓展服务运行环境 expand-node-shim.js")
        shimCache = s
        return s
    }

    private fun safeResolve(dir: File, rawPath: String): File {
        val base = dir.canonicalFile
        val norm = rawPath.replace('\\', '/')
        val target = if (norm.startsWith("/") || Regex("^[A-Za-z]:/").containsMatchIn(norm)) File(norm) else File(base, norm)
        val canon = target.canonicalFile
        val bPath = base.path
        if (canon.path != bPath && !canon.path.startsWith(bPath + File.separator)) {
            throw IllegalArgumentException("访问越界")
        }
        return canon
    }

    private fun fsBridge(dir: File, jsonStr: String): String {
        return try {
            val o = JSONObject(jsonStr)
            val op = o.optString("op")
            val f = safeResolve(dir, o.optString("path", "."))
            val out = JSONObject().put("ok", true)
            when (op) {
                "exists" -> out.put("exists", f.exists())
                "read" -> {
                    if (!f.isFile) return JSONObject().put("ok", false).put("error", "ENOENT: no such file").put("code", "ENOENT").toString()
                    val bytes = f.readBytes()
                    out.put("base64", Compat.b64Encode(bytes))
                }
                "write" -> {
                    f.parentFile?.mkdirs()
                    val bytes = Compat.b64Decode(o.optString("base64", ""))
                    f.writeBytes(bytes)
                }
                "mkdir" -> { f.mkdirs() }
                "stat" -> {
                    out.put("exists", f.exists()).put("size", f.length()).put("mtime", f.lastModified()).put("isFile", f.isFile).put("isDir", f.isDirectory)
                }
                else -> return JSONObject().put("ok", false).put("error", "unsupported fs op: $op").toString()
            }
            out.toString()
        } catch (e: Exception) {
            JSONObject().put("ok", false).put("error", e.message ?: "fs error").put("code", "EIO").toString()
        }
    }

    private fun httpBridge(jsonStr: String): String {
        return try {
            val o = JSONObject(jsonStr)
            val method = o.optString("method", "GET").uppercase()
            val url = o.optString("url")
            val timeoutMs = o.optLong("timeoutMs", 120000L).coerceIn(3000L, 15 * 60 * 1000L)
            val follow = o.optBoolean("followRedirects", true)
            val headersObj = o.optJSONObject("headers") ?: JSONObject()
            val headers = LinkedHashMap<String, String>()
            val keys = headersObj.keys()
            while (keys.hasNext()) { val k = keys.next(); headers[k] = headersObj.optString(k) }
            headers.putIfAbsent("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36")
            var body: ByteArray? = null
            val formStr = o.optString("formEntries", "")
            if (formStr.isNotEmpty() && formStr != "null") {
                val arr = JSONArray(formStr)
                val boundary = "----YouMuExpandBoundary" + UUID.randomUUID().toString().replace("-", "")
                val chunks = ArrayList<ByteArray>()
                for (i in 0 until arr.length()) {
                    val it = arr.optJSONObject(i) ?: continue
                    val name = it.optString("name")
                    val fnRaw = it.optString("filename", "")
                    val fn = if (fnRaw == "null") "" else fnRaw
                    val ctRaw = it.optString("type", "")
                    val ct = if (ctRaw == "null") "" else ctRaw
                    val data = Compat.b64Decode(it.optString("base64", ""))
                    val sb = StringBuilder("--$boundary\r\nContent-Disposition: form-data; name=\"${name.replace("\"", "%22")}\"")
                    if (it.has("filename") && !it.isNull("filename") && fn.isNotEmpty()) {
                        sb.append("; filename=\"").append(fn.replace("\"", "%22")).append("\"")
                    }
                    sb.append("\r\n")
                    if (ct.isNotEmpty()) sb.append("Content-Type: ").append(ct).append("\r\n")
                    sb.append("\r\n")
                    chunks.add(sb.toString().toByteArray(StandardCharsets.UTF_8))
                    chunks.add(data)
                    chunks.add("\r\n".toByteArray(StandardCharsets.UTF_8))
                }
                chunks.add("--$boundary--\r\n".toByteArray(StandardCharsets.UTF_8))
                var total = 0L; chunks.forEach { total += it.size }
                val merged = ByteArray(total.toInt())
                var pos = 0; chunks.forEach { it.copyInto(merged, pos); pos += it.size }
                body = merged
                val hasCt = headers.keys.any { it.equals("Content-Type", ignoreCase = true) }
                if (!hasCt) headers["Content-Type"] = "multipart/form-data; boundary=$boundary"
            } else {
                val b64 = o.optString("bodyBase64", "")
                if (b64.isNotEmpty() && method != "GET" && method != "HEAD") body = Compat.b64Decode(b64)
            }
            val res = Http.request(method, url, headers, body, timeoutMs, follow, 256L * 1024 * 1024, directLAN = true)
            val hOut = JSONObject()
            val setCookies = JSONArray()
            for ((hk, hv) in res.headers) {
                if (hk.equals("set-cookie", ignoreCase = true)) {
                    hv.forEach { setCookies.put(it) }
                    if (hv.size == 1) hOut.put(hk.lowercase(), hv.first()) else hOut.put(hk.lowercase(), hv.joinToString("\n"))
                } else {
                    hOut.put(hk.lowercase(), hv.joinToString(", "))
                }
            }
            JSONObject().put("ok", true).put("status", res.status).put("url", res.finalUrl)
                .put("headers", hOut).put("setCookies", setCookies)
                .put("bodyBase64", Compat.b64Encode(res.body)).toString()
        } catch (e: Exception) {
            JSONObject().put("ok", false).put("error", e.message ?: "network request failed").toString()
        }
    }

    private fun cryptoBridge(jsonStr: String): String {
        return try {
            val o = JSONObject(jsonStr)
            when (o.optString("op")) {
                "randomBytes" -> {
                    val size = o.optInt("size", 16).coerceIn(1, 65536)
                    val b = ByteArray(size); rand.nextBytes(b)
                    JSONObject().put("base64", Compat.b64Encode(b)).toString()
                }
                "hash" -> {
                    val data = Compat.b64Decode(o.optString("base64", ""))
                    val alg = when (o.optString("algo", "md5").lowercase()) {
                        "sha1" -> "SHA-1"
                        "sha256" -> "SHA-256"
                        "sha512" -> "SHA-512"
                        else -> "MD5"
                    }
                    val d = MessageDigest.getInstance(alg).digest(data)
                    JSONObject().put("base64", Compat.b64Encode(d)).toString()
                }
                else -> JSONObject().put("base64", "").toString()
            }
        } catch (e: Exception) { JSONObject().put("base64", "").toString() }
    }

    private fun getOrCreate(key: String): Instance {
        val dir = pkgDirProvider(key)
        val dirPath = dir.canonicalPath.replace('\\', '/')
        val existing = instances[key]
        if (existing != null && existing.dirPath == dirPath && existing.ctx != null) return existing
        existing?.let { stop(key) }
        val exec = Executors.newSingleThreadExecutor { r -> Thread(r, "ym-expand-svc-${key.take(8)}").apply { isDaemon = true } }
        val inst = Instance(key, dirPath, exec)
        instances[key] = inst
        exec.submit<Unit> {
            SpiderEngineBridge.ensureQuickJs()
            val ctx = QuickJSContext.create()
            inst.ctx = ctx
            ctx.setConsole(object : QuickJSContext.Console {
                override fun log(message: String?) { this@ExpandServiceRunner.log("[svc:$key] ${message.orEmpty()}") }
                override fun info(message: String?) { this@ExpandServiceRunner.log("[svc:$key] ${message.orEmpty()}") }
                override fun warn(message: String?) { this@ExpandServiceRunner.log("[svc:$key:w] ${message.orEmpty()}") }
                override fun error(message: String?) { this@ExpandServiceRunner.log("[svc:$key:e] ${message.orEmpty()}") }
            })
            ctx.getGlobalObject().setProperty("__ymFs", JSCallFunction { args -> fsBridge(File(dirPath), (args.getOrNull(0) as? String) ?: "{}") })
            ctx.getGlobalObject().setProperty("__ymHttp", JSCallFunction { args -> httpBridge((args.getOrNull(0) as? String) ?: "{}") })
            ctx.getGlobalObject().setProperty("__ymCrypto", JSCallFunction { args -> cryptoBridge((args.getOrNull(0) as? String) ?: "{}") })
            ctx.getGlobalObject().setProperty("__ymLog", JSCallFunction { args -> log("[svc:$key] " + ((args.getOrNull(0) as? String) ?: "")); "" })
            ctx.getGlobalObject().setProperty("__YM_PKG_DIR__", dirPath)
            ctx.evaluate(shimJs(), "expand-node-shim.js")
            val started = ctx.evaluate("(function(){try{return __startExpandServer('server.js')?'1':'ERR:'+('server handle missing');}catch(e){return 'ERR:'+(e&&e.message?e.message:e)+' | '+(e&&e.stack?e.stack:'');}})()")?.toString().orEmpty()
            if (!started.startsWith("1")) {
                throw IllegalStateException("拓展 server.js 启动失败: $started")
            }
            inst.ready = true
            Unit
        }.get(40, TimeUnit.SECONDS)
        return inst
    }

    fun ensureStarted(key: String): JSONObject {
        return try {
            val dir = pkgDirProvider(key)
            if (!File(dir, "server.js").isFile) return JSONObject().put("hasService", false).put("ok", false)
            getOrCreate(key)
            JSONObject().put("ok", true).put("hasService", true)
        } catch (e: Throwable) {
            log("expand service $key start error msg=${e.message} cause=${e.cause?.javaClass?.name} stack=" + (e.cause?.stackTrace ?: e.stackTrace).take(30).joinToString("\n"))
            stop(key)
            JSONObject().put("ok", false).put("hasService", false).put("error", e.message ?: "服务启动失败")
        }
    }

    fun hasServiceFile(key: String): Boolean {
        return try { File(pkgDirProvider(key), "server.js").isFile } catch (_: Exception) { false }
    }

    fun handleHttp(key: String, p: JSONObject): JSONObject {
        val started = ensureStarted(key)
        if (!started.optBoolean("ok")) {
            val msg = started.optString("error", "该拓展没有本地 API 服务或服务启动失败")
            return JSONObject().put("ok", false).put("status", 503)
                .put("headers", JSONObject().put("content-type", "application/json; charset=utf-8"))
                .put("base64", Compat.b64Encode(JSONObject().put("error", JSONObject().put("code", "SERVICE_UNAVAILABLE").put("message", msg)).toString().toByteArray(StandardCharsets.UTF_8)))
        }
        val inst = instances[key] ?: return serviceErr("服务实例不存在")
        val req = JSONObject()
            .put("method", p.optString("method", "GET").uppercase())
            .put("path", p.optString("path", "/api/status"))
            .put("headers", p.optJSONObject("headers") ?: JSONObject())
            .put("bodyBase64", p.optString("bodyBase64", ""))
        val timeoutMs = p.optLong("timeoutMs", 95000L).coerceIn(10000L, 600000L)
        return try {
            inst.executor.submit<JSONObject> {
                val ctx = inst.ctx ?: throw IllegalStateException("服务环境已关闭")
                ctx.getGlobalObject().setProperty("__ymSvcReq", req.toString())
                ctx.evaluate("globalThis.__svcOut=null;globalThis.__svcDone=false;__runHttpRequest(globalThis.__ymSvcReq).then(function(s){globalThis.__svcOut=s;globalThis.__svcDone=true;},function(e){globalThis.__svcOut=JSON.stringify({status:500,headers:{'Content-Type':'application/json'},bodyBase64:''});globalThis.__svcDone=true;}); true;")
                val deadline = System.currentTimeMillis() + timeoutMs
                while (System.currentTimeMillis() < deadline) {
                    val done = ctx.evaluate("(function(){try{__pumpTimers();}catch(_){} return globalThis.__svcDone===true?'1':'0';})()")?.toString()
                    if (done == "1") {
                        val outStr = ctx.evaluate("String(globalThis.__svcOut||'')")?.toString().orEmpty()
                        val r = JSONObject(outStr.ifBlank { "{}" })
                        val hObj = r.optJSONObject("headers") ?: JSONObject()
                        val b64 = r.optString("bodyBase64", "")
                        return@submit JSONObject().put("ok", true).put("status", r.optInt("status", 200)).put("headers", hObj).put("base64", b64)
                    }
                    Thread.sleep(6)
                }
                serviceErr("请求超时")
            }.get(timeoutMs + 5000, TimeUnit.MILLISECONDS)
        } catch (e: Exception) {
            serviceErr(e.cause?.message ?: e.message ?: "服务请求异常")
        }
    }

    private fun serviceErr(msg: String): JSONObject {
        val body = JSONObject().put("error", JSONObject().put("code", "SERVICE_ERROR").put("message", msg)).toString()
        return JSONObject().put("ok", true).put("status", 503)
            .put("headers", JSONObject().put("content-type", "application/json; charset=utf-8"))
            .put("base64", Compat.b64Encode(body.toByteArray(StandardCharsets.UTF_8)))
    }

    fun stop(key: String) {
        val inst = instances.remove(key) ?: return
        val ctx = inst.ctx
        inst.ctx = null
        inst.ready = false
        try {
            if (ctx != null) {
                try { inst.executor.submit<Unit> { runCatching { ctx.destroy() }; Unit }.get(3, TimeUnit.SECONDS) } catch (_: Exception) { runCatching { ctx.destroy() } }
            }
        } catch (_: Exception) {}
        inst.executor.shutdownNow()
    }

    fun close() {
        for (k in instances.keys.toList()) stop(k)
    }
}

