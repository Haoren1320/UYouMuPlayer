package com.umovie.core

import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.EncodeHintType
import com.google.zxing.MultiFormatReader
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeWriter
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.util.EnumSet
import java.util.zip.CRC32
import java.util.zip.DeflaterOutputStream

/**
 * Cross-platform QR / barcode core (pure ZXing core + pure Kotlin PNG encoder).
 * Works on Android, Windows desktop JVM, macOS and Linux. No native .so required.
 */
object QrCore {

    fun handle(method: String, p: JSONObject): JSONObject = try {
        when (method) {
            "qr.generate", "device.generateQr" -> generate(p)
            "qr.decodeImage", "device.decodeQrImage" -> decodeImage(p)
            else -> JSONObject().put("ok", false).put("error", "Unknown QR method: $method")
        }
    } catch (e: Throwable) {
        JSONObject().put("ok", false).put("error", e.message ?: e.javaClass.simpleName)
    }

    /** Real Dalvik/ART VM check — desktop App includes android.os.Build stubs with SDK_INT=33 for plugins. */
    private fun isAndroidVm(): Boolean {
        val vm = System.getProperty("java.vm.name").orEmpty()
        return vm.contains("Dalvik", ignoreCase = true) || vm.equals("ART", ignoreCase = true)
    }

    private fun str(p: JSONObject, key: String, def: String = ""): String =
        if (p.has(key) && !p.isNull(key)) p.optString(key, def) else def

    private fun parseColorHex(raw: String, fallback: Int): Int {
        val s = raw.trim()
        if (s.equals("transparent", ignoreCase = true)) return 0
        if (!s.startsWith("#")) return fallback
        return try {
            val hex = s.substring(1)
            when (hex.length) {
                6 -> (0xFF000000.toInt() or Integer.parseInt(hex, 16))
                8 -> Integer.parseUnsignedInt(hex, 16).toInt()
                else -> fallback
            }
        } catch (_: Throwable) { fallback }
    }

    fun generate(p: JSONObject): JSONObject {
        val text = str(p, "text").ifBlank { str(p, "content") }
        require(text.isNotEmpty()) { "请提供要生成二维码的 text 内容" }
        require(text.length <= 2048) { "二维码文本过长（最多 2048 字符）" }
        val size = p.optInt("size", 360).coerceIn(96, 1024)
        val margin = p.optInt("margin", 2).coerceIn(0, 8)
        val fg = parseColorHex(str(p, "foreground", str(p, "color", "#1F2430")), 0xFF1F2430.toInt())
        val bg = parseColorHex(str(p, "background", "#FFFFFF"), 0xFFFFFFFF.toInt())

        val hints = HashMap<EncodeHintType, Any>()
        hints[EncodeHintType.CHARACTER_SET] = "UTF-8"
        hints[EncodeHintType.MARGIN] = margin
        val matrix = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, size, size, hints)
        val w = matrix.width
        val h = matrix.height
        val pixels = IntArray(w * h)
        for (y in 0 until h) {
            val row = y * w
            for (x in 0 until w) {
                pixels[row + x] = if (matrix.get(x, y)) fg else bg
            }
        }
        val pngBytes = encodePng(w, h, pixels)
        val b64 = Compat.b64Encode(pngBytes)

        // Always write a temp preview copy so callers can immediately feed it to qr.decodeImage.
        var filePath = ""
        try {
            val tmpDir = System.getProperty("java.io.tmpdir") ?: "."
            val tmp = File(tmpDir, "um_qr_preview.png")
            FileOutputStream(tmp).use { it.write(pngBytes) }
            filePath = tmp.absolutePath
        } catch (_: Throwable) {}

        var savedPath = ""
        val customPath = str(p, "savePath")
        if (customPath.isNotBlank()) {
            val f = File(customPath)
            f.parentFile?.mkdirs()
            FileOutputStream(f).use { it.write(pngBytes) }
            savedPath = f.absolutePath
        }

        var albumUri = ""
        if (p.optBoolean("saveToAlbum", false) && isAndroidVm()) {
            albumUri = saveToGalleryAndroid(pngBytes, "UM_QR_${System.currentTimeMillis()}.png")
        }

        val out = JSONObject()
            .put("ok", true)
            .put("text", text)
            .put("width", w)
            .put("height", h)
            .put("sizeRequested", size)
            .put("format", "PNG")
            .put("base64", b64)
            .put("dataUrl", "data:image/png;base64,$b64")
            .put("svg", toSvg(matrix, "#${String.format("%06X", (fg and 0xFFFFFF))}"))
            .put("filePath", filePath)
            .put("fileSize", pngBytes.size.toLong())
        if (savedPath.isNotEmpty()) out.put("savedPath", savedPath)
        if (albumUri.isNotEmpty()) { out.put("albumPath", albumUri); out.put("savedPath", albumUri) }
        out.put("display", "二维码已生成（${w}×${h}，${pngBytes.size} 字节 PNG）")
        return out
    }

    private fun toSvg(matrix: com.google.zxing.common.BitMatrix, hexColor: String): String {
        val w = matrix.width
        val h = matrix.height
        val sb = StringBuilder()
        sb.append("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"").append(w)
            .append("\" height=\"").append(h).append("\" viewBox=\"0 0 ").append(w).append(' ').append(h).append("\"><path fill=\"")
            .append(hexColor).append("\" d=\"")
        for (y in 0 until h) {
            var x = 0
            while (x < w) {
                if (matrix.get(x, y)) {
                    val start = x
                    while (x < w && matrix.get(x, y)) x++
                    sb.append('M').append(start).append(' ').append(y).append("h").append(x - start).append("v1h-").append(x - start).append('z')
                } else x++
            }
        }
        sb.append("\" shape-rendering=\"crispEdges\"/></svg>")
        return sb.toString()
    }
    /** Minimal pure-JVM PNG encoder (RGBA 8-bit, non-interlaced). */
    private fun encodePng(w: Int, h: Int, argb: IntArray): ByteArray {
        val raw = ByteArray((w * 4 + 1) * h)
        var pos = 0
        for (y in 0 until h) {
            raw[pos++] = 0 // filter type 0 (None)
            val row = y * w
            for (x in 0 until w) {
                val px = argb[row + x]
                raw[pos++] = ((px shr 16) and 0xFF).toByte()
                raw[pos++] = ((px shr 8) and 0xFF).toByte()
                raw[pos++] = (px and 0xFF).toByte()
                raw[pos++] = ((px ushr 24) and 0xFF).toByte()
            }
        }
        val idatBuf = ByteArrayOutputStream()
        DeflaterOutputStream(idatBuf).use { it.write(raw) }
        val out = ByteArrayOutputStream()
        out.write(byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A))
        val ihdr = ByteArray(13)
        writeIntBE(ihdr, 0, w)
        writeIntBE(ihdr, 4, h)
        ihdr[8] = 8 // bit depth
        ihdr[9] = 6 // color type RGBA
        writeChunk(out, "IHDR", ihdr)
        writeChunk(out, "IDAT", idatBuf.toByteArray())
        writeChunk(out, "IEND", ByteArray(0))
        return out.toByteArray()
    }

    private fun writeIntBE(target: ByteArray, off: Int, v: Int) {
        target[off] = ((v ushr 24) and 0xFF).toByte()
        target[off + 1] = ((v ushr 16) and 0xFF).toByte()
        target[off + 2] = ((v ushr 8) and 0xFF).toByte()
        target[off + 3] = (v and 0xFF).toByte()
    }

    private fun writeChunk(out: ByteArrayOutputStream, type: String, data: ByteArray) {
        val lenBytes = ByteArray(4)
        writeIntBE(lenBytes, 0, data.size)
        out.write(lenBytes)
        val typeBytes = type.toByteArray(Charsets.US_ASCII)
        out.write(typeBytes)
        out.write(data)
        val crc = CRC32()
        crc.update(typeBytes)
        crc.update(data)
        val crcBytes = ByteArray(4)
        writeIntBE(crcBytes, 0, crc.value.toLong().toInt())
        out.write(crcBytes)
    }

    private class Pixels(val w: Int, val h: Int, val data: IntArray)

    private fun decodeByteArray(bytes: ByteArray): Pixels? {
        if (bytes.isEmpty()) return null
        return if (isAndroidVm()) {
            decodeBitmapBytesAndroid(bytes)
        } else {
            decodeImageIo(ByteArrayInputStream(bytes))
        }
    }

    private fun decodeBitmapBytesAndroid(bytes: ByteArray): Pixels? {
        return try { bitmapToPixels(android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size)) } catch (_: Throwable) { null }
    }

    private fun decodeStreamAndroid(input: java.io.InputStream): Pixels? {
        return try { bitmapToPixels(android.graphics.BitmapFactory.decodeStream(input)) } catch (_: Throwable) { null }
    }

    private fun decodeFilePixels(file: File): Pixels? {
        return try {
            if (isAndroidVm()) bitmapToPixels(android.graphics.BitmapFactory.decodeFile(file.absolutePath))
            else decodeImageIo(file.inputStream())
        } catch (_: Throwable) { null }
    }

    private fun decodeImageIo(input: java.io.InputStream): Pixels? = try {
        input.use { stream ->
            val imgIo = Class.forName("javax.imageio.ImageIO")
            val readM = imgIo.getMethod("read", java.io.InputStream::class.java)
            val img = readM.invoke(null, stream) ?: return@use null
            val imgCls = img.javaClass
            val w = imgCls.getMethod("getWidth").invoke(img) as Int
            val h = imgCls.getMethod("getHeight").invoke(img) as Int
            val arr = IntArray(w * h)
            val getRgb = imgCls.getMethod("getRGB", Int::class.javaPrimitiveType!!, Int::class.javaPrimitiveType!!)
            var idx = 0
            for (y in 0 until h) for (x in 0 until w) arr[idx++] = getRgb.invoke(img, x, y) as Int
            Pixels(w, h, arr)
        }
    } catch (t: Throwable) { null }

    fun decodeAndroidUri(context: android.content.Context, uri: android.net.Uri, formats: String = ""): JSONObject = try {
        val cr = try { context.javaClass.getMethod("getContentResolver").invoke(context) } catch (_: Throwable) { context.contentResolver }
        val stream = openContentStream(cr, uri)
        val pixels = stream?.use { decodeStreamAndroid(it) }
        if (pixels == null) JSONObject().put("ok", false).put("error", "无法读取所选图片")
        else decodePixels(pixels, formats)
    } catch (t: Throwable) {
        JSONObject().put("ok", false).put("error", t.message ?: "读取图片失败")
    }

    fun decodeImage(p: JSONObject): JSONObject {
        val b64 = str(p, "base64").ifBlank { str(p, "dataUrl") }
        var pixels: Pixels? = null
        if (b64.isNotBlank()) {
            val clean = if (b64.contains(",")) b64.substringAfter(',') else b64
            val bytes = try { Compat.b64Decode(clean.replace("\\s".toRegex(), "")) } catch (_: Throwable) { ByteArray(0) }
            if (bytes.isNotEmpty()) pixels = decodeByteArray(bytes)
        }
        if (pixels == null) {
            val path = str(p, "path").ifBlank { str(p, "filePath").ifBlank { str(p, "url") } }
            if (path.isNotBlank()) {
                when {
                    path.startsWith("data:image/") -> {
                        val clean = path.substringAfter(',')
                        pixels = decodeByteArray(Compat.b64Decode(clean))
                    }
                    path.startsWith("content://") && isAndroidVm() -> {
                        val ctx = currentAppContextAndroid()
                        if (ctx != null) {
                            val cr = try { ctx.javaClass.getMethod("getContentResolver").invoke(ctx) } catch (_: Throwable) { ctx.contentResolver }
                            openContentStream(cr, android.net.Uri.parse(path))?.use { pixels = decodeStreamAndroid(it) }
                        }
                    }
                    else -> {
                        val clean = if (path.startsWith("file://")) {
                            try { java.net.URI(path).let { File(it) } } catch (_: Throwable) { File(path.removePrefix("file://")) }
                        } else File(path)
                        if (clean.exists()) pixels = decodeFilePixels(clean)
                    }
                }
            }
        }
        if (pixels == null) {
            return JSONObject().put("ok", false).put("error", "无法加载图片：请提供存在的本地 path / filePath 路径，或有效的 base64 图片数据")
        }
        return decodePixels(pixels, str(p, "formats"))
    }

    private fun rotate90cw(src: IntArray, w: Int, h: Int): IntArray {
        val out = IntArray(w * h)
        for (y in 0 until h) {
            for (x in 0 until w) {
                out[x * h + (h - 1 - y)] = src[y * w + x]
            }
        }
        return out
    }

    private fun invertRgb(argb: IntArray): IntArray {
        val out = IntArray(argb.size)
        for (i in argb.indices) out[i] = (argb[i].inv() and 0x00FFFFFF) or 0xFF000000.toInt()
        return out
    }

    private fun tryDecode(w: Int, h: Int, data: IntArray, formats: Set<BarcodeFormat>, invert: Boolean): com.google.zxing.Result? {
        return try {
            val srcData = if (invert) invertRgb(data) else data
            val src = RGBLuminanceSource(w, h, srcData)
            val bitmap = BinaryBitmap(HybridBinarizer(src))
            val hints = HashMap<DecodeHintType, Any>()
            hints[DecodeHintType.TRY_HARDER] = true
            hints[DecodeHintType.CHARACTER_SET] = "UTF-8"
            hints[DecodeHintType.POSSIBLE_FORMATS] = formats
            MultiFormatReader().decode(bitmap, hints)
        } catch (_: Throwable) { null }
    }

    private fun decodePixels(pixels: Pixels, formatsParam: String): JSONObject {
        val formats: Set<BarcodeFormat> = if (formatsParam.isNotBlank()) {
            val s = EnumSet.noneOf(BarcodeFormat::class.java)
            formatsParam.split(',', ';', ' ').forEach { part ->
                if (part.isNotBlank()) runCatching { s.add(BarcodeFormat.valueOf(part.trim().uppercase())) }
            }
            if (s.isEmpty()) EnumSet.allOf(BarcodeFormat::class.java) else s
        } else EnumSet.allOf(BarcodeFormat::class.java)

        val w0 = pixels.w
        val h0 = pixels.h
        var curData = pixels.data
        var curW = w0
        var curH = h0
        val rotations = listOf(0, 90, 180, 270)
        for (idx in rotations.indices) {
            if (idx > 0) {
                // Rotate from original for accuracy
                var tmp = pixels.data
                repeat(idx) { tmp = rotate90cw(tmp, curW, curH); val nw = curH; curH = curW; curW = nw }
                curData = tmp
            }
            for (invert in listOf(false, true)) {
                val res = tryDecode(curW, curH, curData, formats, invert) ?: continue
                val text = res.text ?: ""
                val fmt = res.barcodeFormat?.toString() ?: "UNKNOWN"
                val out = JSONObject()
                    .put("ok", true)
                    .put("found", true)
                    .put("text", text)
                    .put("content", text)
                    .put("barcodeFormat", fmt)
                    .put("formatName", fmt)
                    .put("rotation", rotations[idx])
                    .put("inverted", invert)
                    .put("imageWidth", w0)
                    .put("imageHeight", h0)
                    .put("source", "image")
                res.rawBytes?.let { out.put("rawBase64", Compat.b64Encode(it)) }
                out.put("display", "识别成功（$fmt）：$text")
                return out
            }
            curW = w0; curH = h0
        }
        return JSONObject()
            .put("ok", true)
            .put("found", false)
            .put("text", "")
            .put("message", "图片中未识别到二维码或条形码（已尝试 4 个方向及反色识别）")
            .put("imageWidth", w0)
            .put("imageHeight", h0)
            .put("source", "image")
            .put("display", "未识别到图片中的二维码或条形码")
    }

    private fun bitmapToPixels(bmp: Any?): Pixels? {
        if (bmp == null) return null
        return try {
            val cls = bmp.javaClass
            val w = cls.getMethod("getWidth").invoke(bmp) as Int
            val h = cls.getMethod("getHeight").invoke(bmp) as Int
            val arr = IntArray(w * h)
            val ip = Int::class.javaPrimitiveType!!
            cls.getMethod("getPixels", IntArray::class.java, ip, ip, ip, ip, ip, ip)
                .invoke(bmp, arr, 0, w, 0, 0, w, h)
            runCatching { cls.getMethod("recycle").invoke(bmp) }
            Pixels(w, h, arr)
        } catch (_: Throwable) { null }
    }

    private fun openContentStream(cr: Any?, uri: android.net.Uri): java.io.InputStream? {
        if (cr == null) return null
        return try {
            cr.javaClass.getMethod("openInputStream", android.net.Uri::class.java)
                .invoke(cr, uri) as? java.io.InputStream
        } catch (_: Throwable) { null }
    }

    private fun currentAppContextAndroid(): android.content.Context? = try {
        val at = Class.forName("android.app.ActivityThread")
        val app = at.getMethod("currentApplication").invoke(null) as? android.app.Application
        app ?: null
    } catch (_: Throwable) { null }

    private fun saveToGalleryAndroid(png: ByteArray, name: String): String = try {
        val ctx = currentAppContextAndroid() ?: return ""
        val extDir = try {
            ctx.javaClass.getMethod("getExternalFilesDir", String::class.java).invoke(ctx, "Pictures") as? File
        } catch (_: Throwable) { null }
        val dir = File(extDir ?: ctx.filesDir, "优幕")
        dir.mkdirs()
        val out = File(dir, name)
        FileOutputStream(out).use { it.write(png) }
        out.absolutePath
    } catch (_: Throwable) { "" }
}
