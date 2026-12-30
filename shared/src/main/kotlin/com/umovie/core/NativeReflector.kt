package com.umovie.core

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.lang.reflect.Array as ReflectArray
import java.lang.reflect.Constructor
import java.lang.reflect.InvocationHandler
import java.lang.reflect.Method
import java.lang.reflect.Modifier
import java.lang.reflect.Proxy
import java.net.URL
import java.util.LinkedHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/**
 * Universal JVM reflection invoker shared by Android and Windows desktop.
 * Supports static/instance methods, constructors, automatic Context injection on Android,
 * Proxy-based interface callbacks, handle-based object chaining, and safe main-thread execution on Android UI.
 * Uses zero direct Android imports so the same class loads safely on desktop JVM.
 */
object NativeReflector {
    private val lock = Any()
    private val handles = LinkedHashMap<String, Any?>()
    private var seq = 0L

    private val isAndroid: Boolean = runCatching {
        Class.forName("android.app.ActivityThread", false, null); true
    }.getOrDefault(false)

    private fun androidContext(): Any? {
        if (!isAndroid) return null
        return runCatching {
            val at = Class.forName("android.app.ActivityThread")
            at.getMethod("currentApplication").invoke(null)
        }.getOrNull() ?: runCatching {
            val at = Class.forName("android.app.ActivityThread")
            val cur = at.getMethod("currentActivityThread").invoke(null)
            at.getMethod("getApplication").invoke(cur)
        }.getOrNull()
    }

    private fun storeHandle(obj: Any?): String {
        val k = "h" + (++seq)
        synchronized(lock) {
            handles[k] = obj
            while (handles.size > 160) {
                val it = handles.entries.iterator()
                if (it.hasNext()) { it.next(); it.remove() } else break
            }
        }
        return k
    }

    private fun getHandle(k: String): Any? = synchronized(lock) { handles[k] }

    private val primitiveClasses: Map<String, Class<*>> = mapOf(
        "void" to java.lang.Void.TYPE, "boolean" to java.lang.Boolean.TYPE, "byte" to java.lang.Byte.TYPE,
        "short" to java.lang.Short.TYPE, "char" to java.lang.Character.TYPE, "int" to Int::class.javaPrimitiveType!!,
        "long" to java.lang.Long.TYPE, "float" to java.lang.Float.TYPE,
        "double" to java.lang.Double.TYPE
    )

    private fun normalizeTypeName(n: String): String {
        val s = n.trim()
        if (s.endsWith("[]")) return s // handled in resolveType recursively
        return when (s) {
            "Integer" -> "java.lang.Integer"; "Boolean" -> "java.lang.Boolean"; "Long" -> "java.lang.Long"
            "Short" -> "java.lang.Short"; "Byte" -> "java.lang.Byte"; "Float" -> "java.lang.Float"
            "Double" -> "java.lang.Double"; "String" -> "java.lang.String"; "CharSequence" -> "java.lang.CharSequence"
            "Object" -> "java.lang.Object"; "List" -> "java.util.List"; "Map" -> "java.util.Map"; "Set" -> "java.util.Set"
            else -> s
        }
    }

    fun resolveType(typeName: String): Class<*> {
        var name = normalizeTypeName(typeName)
        // generic args like List<String> -> raw type
        val lt = name.indexOf('<')
        if (lt > 0 && name.endsWith(">")) name = name.substring(0, lt).trim()
        if (name.endsWith("[]")) {
            val comp = resolveType(name.substring(0, name.length - 2))
            return ReflectArray.newInstance(comp, 0).javaClass
        }
        primitiveClasses[name]?.let { return it }
        val internalAlias = mapOf("I" to "int", "Z" to "boolean", "J" to "long", "F" to "float", "D" to "double", "B" to "byte", "S" to "short", "C" to "char", "V" to "void")
        internalAlias[name]?.let { primitiveClasses[it]?.let { p -> return p } }
        try {
            return Class.forName(name, false, Thread.currentThread().contextClassLoader ?: javaClass.classLoader)
        } catch (e: ClassNotFoundException) {
            return Class.forName(name)
        }
    }

    private fun primitiveDefault(c: Class<*>): Any = when (c) {
        java.lang.Boolean.TYPE -> false
        Char::class.javaPrimitiveType -> ' '
        Byte::class.javaPrimitiveType -> 0.toByte()
        Short::class.javaPrimitiveType -> 0.toShort()
        Int::class.javaPrimitiveType -> 0
        Long::class.javaPrimitiveType -> 0L
        Float::class.javaPrimitiveType -> 0f
        Double::class.javaPrimitiveType -> 0.0
        else -> 0
    }

    private fun proxyFor(iface: Class<*>, behavior: String? = null): Any {
        return Proxy.newProxyInstance(iface.classLoader, arrayOf(iface)) { proxy, method, args ->
            val n = method.name
            if (n == "toString" && method.parameterCount == 0) return@newProxyInstance "YmProxy(" + iface.simpleName + ")"
            if (n == "hashCode" && method.parameterCount == 0) return@newProxyInstance System.identityHashCode(proxy)
            if (n == "equals" && method.parameterCount == 1) return@newProxyInstance (proxy === args?.get(0))
            if (behavior == "click" && (n.startsWith("on") || n.contains("Click"))) {
                return@newProxyInstance defaultFor(method.returnType, iface.simpleName, n, null)
            }
            defaultFor(method.returnType, iface.simpleName, n, null)
        }
    }

    private fun defaultFor(pt: Class<*>, methodName: String = "", paramName: String = "", ctx: Any?, depth: Int = 0): Any? {
        if (pt.isPrimitive || pt == java.lang.Integer::class.java || pt == java.lang.Long::class.java ||
            pt == java.lang.Boolean::class.java || pt == java.lang.Double::class.java || pt == java.lang.Float::class.java ||
            pt == java.lang.Short::class.java || pt == java.lang.Byte::class.java
        ) {
            return primitiveDefault(pt)
        }
        if (pt == String::class.java || pt.name == "java.lang.CharSequence" || pt.name == "android.text.Editable" || pt.name == "android.text.SpannableString") {
            val mn = methodName.lowercase()
            val pn = paramName.lowercase()
            return when {
                mn.contains("text") || pn.contains("text") || pn == "csq" -> "优幕"
                mn.contains("title") || pn.contains("title") -> "优幕标题"
                mn.contains("tag") || pn.contains("tag") -> "umovie"
                mn.contains("url") || pn.contains("url") -> "https://example.com"
                mn.contains("path") || pn.contains("path") || mn.contains("file") -> "/sdcard/umovie_test"
                else -> "优幕"
            }
        }
        if (pt.name == "android.content.Context" || pt.name.endsWith(".Context")) return ctx ?: androidContext()
        if (pt == java.lang.Boolean::class.java) return true
        if (pt.isEnum) return pt.enumConstants?.firstOrNull()
        if (depth > 3) return null
        if (pt.isInterface) {
            if (pt.name == "java.util.List" || pt.name == "java.util.Collection" || pt.name == "java.lang.Iterable") return ArrayList<Any?>()
            if (pt.name == "java.util.Map") return HashMap<String, Any?>()
            if (pt.name == "java.util.Set") return HashSet<Any?>()
            return proxyFor(pt)
        }
        if (pt == java.util.List::class.java || pt.name == "java.util.ArrayList") return ArrayList<Any?>()
        if (pt == java.util.Map::class.java || pt.name == "java.util.HashMap") return HashMap<String, Any?>()
        // try small-arg constructor with bounded recursion depth
        for (c in pt.constructors.sortedBy { it.parameterCount }) {
            if (c.parameterCount > 4) continue
            val ps = c.parameterTypes
            try {
                val args = Array(ps.size) { defaultFor(ps[it], "", "arg$it", ctx, depth + 1) }
                return c.newInstance(*args)
            } catch (_: Throwable) {}
        }
        return null
    }

    private fun coerce(value: Any?, target: Class<*>, ctx: Any?, paramName: String = ""): Any? {
        if (value == null || value == JSONObject.NULL) return defaultFor(target, "", paramName, ctx)
        if (value is JSONObject) {
            val h = value.optString("\$handle", "")
            if (h.isNotEmpty()) return getHandle(h)
            if (value.optBoolean("\$context", false)) return ctx ?: androidContext()
            val cls = value.optString("\$class", "")
            if (cls.isNotEmpty()) return resolveType(cls)
            val fpath = value.optString("\$file", "")
            if (fpath.isNotEmpty()) return File(fpath)
        }
        if (target.isInstance(value) && !(target == Any::class.java && value is Number)) return value
        if (target.name == "java.lang.CharSequence" || target.name == "android.text.Editable" || target == String::class.java) return value.toString()
        if (target.name == "android.content.Context" || target.name.endsWith(".Context")) return ctx ?: androidContext()
        if (target == java.lang.Integer::class.java || target == Int::class.javaPrimitiveType) {
            return when (value) { is Number -> value.toInt(); is Boolean -> if (value) 1 else 0; else -> value.toString().trim().toDoubleOrNull()?.toInt() ?: 0 }
        }
        if (target == java.lang.Long::class.java || target == Long::class.javaPrimitiveType) {
            return when (value) { is Number -> value.toLong(); is Boolean -> if (value) 1L else 0L; else -> value.toString().trim().toDoubleOrNull()?.toLong() ?: 0L }
        }
        if (target == java.lang.Short::class.java || target == Short::class.javaPrimitiveType) return (value as? Number)?.toShort() ?: value.toString().toShortOrNull() ?: 0.toShort()
        if (target == java.lang.Byte::class.java || target == Byte::class.javaPrimitiveType) return (value as? Number)?.toByte() ?: value.toString().toByteOrNull() ?: 0.toByte()
        if (target == java.lang.Float::class.java || target == Float::class.javaPrimitiveType) return (value as? Number)?.toFloat() ?: value.toString().toFloatOrNull() ?: 0f
        if (target == java.lang.Double::class.java || target == Double::class.javaPrimitiveType) return (value as? Number)?.toDouble() ?: value.toString().toDoubleOrNull() ?: 0.0
        if (target == java.lang.Boolean::class.java || target == Boolean::class.javaPrimitiveType) {
            return when (value) { is Boolean -> value; is Number -> value.toInt() != 0; else -> value.toString().lowercase() in listOf("true", "1", "yes") }
        }
        if (target == Character::class.java || target == Char::class.javaPrimitiveType) return value.toString().firstOrNull() ?: ' '
        if (target == File::class.java) return File(value.toString())
        if (target == java.lang.Class::class.java) return resolveType(value.toString())
        if (target == java.math.BigDecimal::class.java) return java.math.BigDecimal(value.toString())
        if (target == java.math.BigInteger::class.java) return java.math.BigInteger(value.toString())
        if (target.name == "android.net.Uri") {
            return runCatching { Class.forName("android.net.Uri").getMethod("parse", String::class.java).invoke(null, value.toString()) }.getOrNull()
        }
        if (target == java.net.URI::class.java) return java.net.URI(value.toString())
        if (target == URL::class.java) return URL(value.toString())
        if (target.isEnum) {
            val nm = value.toString()
            return target.enumConstants?.firstOrNull { (it as Enum<*>).name.equals(nm, ignoreCase = true) } ?: target.enumConstants?.firstOrNull()
        }
        if (value is JSONArray && target.isArray) {
            val comp = target.componentType ?: Any::class.java
            val arr = ReflectArray.newInstance(comp, value.length())
            for (i in 0 until value.length()) ReflectArray.set(arr, i, coerce(value.opt(i), comp, ctx))
            return arr
        }
        if (value is JSONArray && (target == java.util.List::class.java || target == java.util.Collection::class.java || target.name == "java.util.ArrayList")) {
            val list = ArrayList<Any?>()
            for (i in 0 until value.length()) list.add(value.opt(i))
            return list
        }
        if (value is JSONObject && (target == java.util.Map::class.java || target.name == "java.util.HashMap")) {
            val m = HashMap<String, Any?>()
            val keys = value.keys()
            while (keys.hasNext()) { val k = keys.next(); m[k] = value.opt(k) }
            return m
        }
        if (target.isInterface) return proxyFor(target, if (target.simpleName.contains("Click")) "click" else null)
        if (target.isAssignableFrom(value.javaClass)) return value
        return value
    }

    private fun serializeOut(res: Any?): JSONObject {
        val out = JSONObject()
        when (res) {
            null -> { out.put("type", "null"); out.put("returned", JSONObject.NULL); out.put("display", "void / null（执行成功，无返回值）") }
            is String, is Number, is Boolean -> { out.put("type", res.javaClass.simpleName); out.put("returned", res); out.put("display", res.toString()) }
            is Char -> { out.put("type", "Char"); out.put("returned", res.toString()); out.put("display", res.toString()) }
            else -> {
                if (res.javaClass.isArray) {
                    val len = ReflectArray.getLength(res)
                    val arr = JSONArray()
                    val sb = StringBuilder("[")
                    val cap = minOf(len, 40)
                    for (i in 0 until cap) {
                        val v = ReflectArray.get(res, i)
                        val s = v?.toString() ?: "null"
                        arr.put(s); if (i > 0) sb.append(", "); sb.append(s.take(40))
                    }
                    if (len > cap) sb.append(" … 共 $len 项")
                    sb.append("]")
                    out.put("type", res.javaClass.name).put("returned", arr).put("display", sb.toString())
                } else {
                    val hk = storeHandle(res)
                    val summary = runCatching { res.toString() }.getOrDefault(res.javaClass.name)
                    out.put("type", res.javaClass.name).put("__handle", hk).put("summary", summary.take(500)).put("display", summary.take(500))
                    // Also expose primitive-like properties like text/intValue/stringValue for convenience
                    val getters = res.javaClass.methods.filter { m -> m.parameterCount == 0 && (m.name == "getText" || m.name == "toString" || m.name == "length" || m.name == "size") }
                    for (g in getters.take(2)) runCatching {
                        val gv = g.invoke(res)
                        if (gv is String || gv is Number || gv is Boolean) out.put("preview_" + g.name, gv)
                    }
                }
            }
        }
        return out
    }

    private fun pickMethod(cls: Class<*>, methodName: String, paramTypes: List<String>?, args: JSONArray, staticOnly: Boolean): Method {
        val candidates = LinkedHashMap<String, Method>()
        for (m in cls.methods) if (m.name == methodName) candidates[m.toGenericString()] = m
        for (m in cls.declaredMethods) if (m.name == methodName && !candidates.containsValue(m)) {
            try { m.isAccessible = true; candidates[m.toGenericString()] = m } catch (_: Throwable) {}
        }
        var list = candidates.values.filter { m -> !staticOnly || Modifier.isStatic(m.modifiers) }
        if (paramTypes != null && paramTypes.isNotEmpty()) {
            val exact = list.filter { m ->
                val pt = m.parameterTypes
                pt.size == paramTypes.size && pt.indices.all { i -> pt[i].name == paramTypes[i] || pt[i].simpleName == paramTypes[i] || canonicalParamType(pt[i]) == paramTypes[i] }
            }
            if (exact.isNotEmpty()) list = exact
        }
        if (list.isEmpty()) {
            throw NoSuchMethodException(cls.name + " 中未找到方法 " + methodName + "（参数类型：" + (paramTypes?.joinToString() ?: "任意") + "）")
        }
        // score by parameter count & compatibility with provided args
        val argCount = args.length()
        val scored = list.sortedWith(compareByDescending<Method> { m ->
            var sc = 0.0
            if (m.parameterCount == argCount) sc += 100.0
            else if (m.isVarArgs) sc += 60.0
            else sc -= m.parameterCount * 2.0
            for (i in 0 until minOf(argCount, m.parameterCount)) {
                val pt = m.parameterTypes[i]
                val av = args.opt(i)
                if (av is String && (pt == String::class.java || pt.name == "java.lang.CharSequence")) sc += 5.0
                if (av is Number && (pt.isPrimitive && pt != java.lang.Boolean.TYPE && pt != java.lang.Character.TYPE || Number::class.java.isAssignableFrom(pt))) sc += 5.0
                if (pt.isInstance(av)) sc += 6.0
                if (av == JSONObject.NULL || av == null) sc -= 3.0
            }
            // Prefer public non-bridge methods
            if (!m.isBridge && !m.isSynthetic) sc += 4.0
            if (Modifier.isPublic(m.modifiers)) sc += 3.0
            sc
        })
        return scored.first()
    }

    private fun canonicalParamType(c: Class<*>): String {
        if (c.name == "java.lang.CharSequence") return "java.lang.CharSequence"
        return c.name
    }

    private fun invokeInternal(p: JSONObject): Any? {
        val className = p.optString("className", "").trim()
        if (className.isEmpty()) throw IllegalArgumentException("缺少 className")
        val cls = resolveType(className)
        val ctx = androidContext()
        val op = p.optString("op", "method")
        val methodName = p.optString("methodName", p.optString("method", "")).trim()
        val argsArr = p.optJSONArray("args") ?: JSONArray()
        val ptArr = p.optJSONArray("paramTypes")
        val paramTypes: List<String>? = if (ptArr != null) (0 until ptArr.length()).map { ptArr.optString(it) } else null
        val instanceHandle = p.optString("instanceHandle", "").ifBlank { p.optString("__handle", "") }

        if (methodName == "<init>" || op == "construct") {
            val paramClassList = paramTypes?.map { resolveType(it) }?.toTypedArray() ?: IntArray(argsArr.length()).let {
                arrayOfNulls<Class<*>>(it.size).also { arr -> for (i in arr.indices) arr[i] = Any::class.java }
            }
            val ctor: Constructor<*> = if (paramTypes != null) {
                runCatching { cls.getConstructor(*paramClassList) }.getOrElse {
                    cls.constructors.firstOrNull { c -> c.parameterCount == paramTypes.size } ?: throw it
                }
            } else {
                cls.constructors.sortedBy { it.parameterCount }.firstOrNull { it.parameterCount >= argsArr.length() } ?: cls.constructors.first()
            }
            val cps = ctor.parameterTypes
            val cargs = Array(cps.size) { i -> coerce(if (i < argsArr.length()) argsArr.opt(i) else null, cps[i], ctx, "arg$i") }
            val inst = ctor.newInstance(*cargs)
            val out = serializeOut(inst)
            out.put("constructed", true).put("display", "已创建实例 " + cls.simpleName + " → " + out.optString("display"))
            return out
        }

        if (methodName.isBlank()) throw IllegalArgumentException("缺少 methodName")
        val staticParam = if (p.has("static")) p.optBoolean("static", true) else null
        val method = pickMethod(cls, methodName, paramTypes, argsArr, staticOnly = (staticParam == true))

        fun doInvoke(): Any? {
            val isStatic = Modifier.isStatic(method.modifiers)
            var target: Any? = null
            if (!isStatic) {
                if (instanceHandle.isNotBlank()) {
                    target = getHandle(instanceHandle)
                        ?: throw IllegalArgumentException("对象句柄已失效或不存在：$instanceHandle，请重新创建实例或传 context 自动实例化")
                } else {
                    // create instance: constructor paramTypes if supplied, else best default constructor (auto Context injection)
                    val instSpec = p.optJSONObject("construct")
                    if (instSpec != null) {
                        val cpt = instSpec.optJSONArray("paramTypes")?.let { a -> (0 until a.length()).map { a.optString(it) } }
                        val carg = instSpec.optJSONArray("args") ?: JSONArray()
                        target = constructWith(cls, cpt, carg, ctx)
                    } else {
                        target = defaultConstruct(cls, ctx)
                    }
                }
            }
            val mps = method.parameterTypes
            val margs = Array(mps.size) { i ->
                val av = if (i < argsArr.length()) argsArr.opt(i) else null
                // fill missing params with sensible default when args omitted (e.g. user only passes text for Button.setText)
                coerce(av, mps[i], ctx, if (i < argsArr.length()) "" else methodName)
            }
            val res = method.invoke(target, *margs)
            val out = serializeOut(res)
            // Keep the instance target alive under a handle too for instance chaining (e.g. btn.setText -> btn.getText)
            if (!isStatic && target != null && !out.has("__handle")) {
                val th = instanceHandle.ifBlank { storeHandle(target) }
                out.put("targetHandle", th)
            } else if (!isStatic && target != null) {
                out.put("targetHandle", instanceHandle.ifBlank { storeHandle(target) })
            }
            out.put("invoked", method.toGenericString())
                .put("className", cls.name).put("methodName", method.name)
                .put("usedTarget", target?.javaClass?.name ?: "static")
                .put("paramTypesUsed", JSONArray(mps.map { it.name }))
            return out
        }

        val needsMainThread = isAndroid && (className.startsWith("android.widget.") || className.startsWith("android.view.") || className.startsWith("android.app.") || className.startsWith("androidx."))
        if (!needsMainThread || Looper.isCurrentThreadMain()) return doInvoke()
        return runOnAndroidMain { doInvoke() }
    }

    private fun constructWith(cls: Class<*>, cpt: List<String>?, carg: JSONArray, ctx: Any?): Any {
        if (cpt != null && cpt.isNotEmpty()) {
            val types = cpt.map { resolveType(it) }.toTypedArray()
            val ctor = runCatching { cls.getConstructor(*types) }.getOrElse {
                cls.constructors.firstOrNull { it.parameterCount == types.size } ?: throw it
            }
            val ps = ctor.parameterTypes
            val args = Array(ps.size) { i -> coerce(if (i < carg.length()) carg.opt(i) else null, ps[i], ctx, "") }
            return ctor.newInstance(*args)
        }
        return defaultConstruct(cls, ctx)
    }

    private fun defaultConstruct(cls: Class<*>, ctx: Any?): Any {
        val ctors = cls.constructors.sortedWith(compareBy<Constructor<*>> { c -> c.parameterTypes.count { it.name != "android.content.Context" } }.thenBy { it.parameterCount })
        val errs = StringBuilder()
        for (c in ctors.take(12)) {
            try {
                val ps = c.parameterTypes
                val args = Array(ps.size) { i -> defaultFor(ps[i], "", "arg$i", ctx) }
                return c.newInstance(*args)
            } catch (t: Throwable) {
                errs.append(c.toString()).append(" -> ").append(t.message).append("; ")
            }
        }
        throw IllegalStateException("无法自动实例化 " + cls.name + "（可在 params 中传 construct:{paramTypes,args} 指定构造参数）：" + errs.toString().take(200))
    }

    private fun runOnAndroidMain(block: () -> Any?): Any? {
        if (!isAndroid) return block()
        try {
            val looperCls = Class.forName("android.os.Looper")
            val mainLooper = looperCls.getMethod("getMainLooper").invoke(null) ?: return block()
            val curLooper = looperCls.getMethod("myLooper").invoke(null)
            if (mainLooper == curLooper) return block()
            val handler = Class.forName("android.os.Handler").getConstructor(looperCls).newInstance(mainLooper)
            val latch = CountDownLatch(1)
            val ref = AtomicReference<Any?>(null)
            val err = AtomicReference<Throwable?>(null)
            val task = object : Runnable {
                override fun run() {
                    try { ref.set(block()) } catch (t: Throwable) { err.set(t) } finally { latch.countDown() }
                }
            }
            handler.javaClass.getMethod("post", Runnable::class.java).invoke(handler, task)
            latch.await(20, TimeUnit.SECONDS)
            val e = err.get()
            if (e != null) {
                val cause = (e as? java.lang.reflect.InvocationTargetException)?.targetException ?: e
                throw cause
            }
            return ref.get()
        } catch (e: Throwable) {
            val cause = (e as? java.lang.reflect.InvocationTargetException)?.targetException ?: e
            throw cause
        }
    }

    private object Looper {
        fun isCurrentThreadMain(): Boolean = runCatching {
            val lc = Class.forName("android.os.Looper")
            lc.getMethod("getMainLooper").invoke(null) == lc.getMethod("myLooper").invoke(null)
        }.getOrDefault(false)
    }

    fun handle(cmd: String, p: JSONObject): Any? {
        return when (cmd) {
            "native.invoke" -> invokeInternal(p)
            "native.loadSo" -> {
                val name = p.optString("name", p.optString("library", "")).trim()
                if (name.isEmpty()) throw IllegalArgumentException("缺少 SO 库名称（如 mmkv、quickjs）")
                if (name.startsWith("/") || name.contains(".so")) System.load(name) else System.loadLibrary(name)
                JSONObject().put("loaded", true).put("library", name).put("display", "已加载原生库 $name")
            }
            "native.classMembers" -> {
                val cn = p.optString("className", "").trim()
                val cls = resolveType(cn)
                val methods = JSONArray()
                cls.methods.take(400).forEach { m -> methods.put(JSONObject().put("name", m.name).put("signature", m.toGenericString()).put("static", Modifier.isStatic(m.modifiers)).put("paramTypes", JSONArray(m.parameterTypes.map { it.name }))) }
                val fields = JSONArray()
                cls.fields.forEach { f -> fields.put(JSONObject().put("name", f.name).put("type", f.type.name).put("static", Modifier.isStatic(f.modifiers))) }
                JSONObject().put("className", cls.name).put("methods", methods).put("fields", fields).put("count", cls.methods.size)
            }
            else -> throw IllegalArgumentException("未知原生反射指令: $cmd")
        }
    }
}
