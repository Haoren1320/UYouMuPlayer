package com.umovie.core

import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File

/** Durable private application data. Each announcement image position has one current URL. */
class NoticeImageCache(private val directory: File) {
    private fun file(slot: Int): File {
        require(slot in 0 until 16) { "公告图片数量超出缓存限制" }
        return File(directory, "$slot.bin")
    }
    private fun validUrl(url: String) = url.length <= 8192 && (url.startsWith("https://", true) || url.startsWith("http://", true))
    @Synchronized fun read(slot: Int, url: String): String? {
        val f = file(slot)
        if (!validUrl(url) || !f.isFile || f.length() > 9L * 1024 * 1024) return null
        return runCatching {
            DataInputStream(f.inputStream().buffered()).use { input ->
                if (input.readUTF() != url) return@use null
                val size = input.readInt()
                require(size in 24..(8 * 1024 * 1024))
                val bytes = ByteArray(size)
                input.readFully(bytes)
                Compat.b64Encode(bytes)
            }
        }.getOrNull()
    }
    @Synchronized fun write(slot: Int, url: String, png: String): Boolean {
        val f = file(slot)
        require(validUrl(url)) { "无效图片地址" }
        require(png.length <= 11_184_812) { "图片缓存过大" }
        val data = Compat.b64Decode(png)
        val signature = byteArrayOf(0x89.toByte(), 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
        require(data.size in 24..(8 * 1024 * 1024) && data.copyOfRange(0, 8).contentEquals(signature)) { "无效图片缓存" }
        directory.mkdirs()
        val temp = File.createTempFile("notice-", ".tmp", directory)
        try {
            DataOutputStream(temp.outputStream().buffered()).use { output ->
                output.writeUTF(url)
                output.writeInt(data.size)
                output.write(data)
            }
            Compat.atomicMove(temp, f)
        } finally { temp.delete() }
        return true
    }
}
