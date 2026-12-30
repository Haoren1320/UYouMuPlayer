package com.umovie.app

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.MimeTypeMap
import androidx.core.content.FileProvider
import java.io.File

/**
 * Wraps the Android Context handed to TVBox spider JARs so that:
 * - file:// URIs are converted to content:// via our FileProvider (avoids IllegalArgumentException
 *   "Unable to find provider" / FileUriExposedException when opening downloaded wallpapers/files);
 * - startActivity intents get read-grant permission and NEW_TASK when launched from non-Activity context;
 * - getApplicationContext() returns this wrapper so spiders holding app context stay protected.
 */
class SpiderSafeContext(base: Context) : ContextWrapper(base) {
    override fun getApplicationContext(): Context = this

    override fun startActivity(intent: Intent?) {
        safeStart(intent, null)
    }

    override fun startActivity(intent: Intent?, options: Bundle?) {
        safeStart(intent, options)
    }

    private fun safeStart(raw: Intent?, options: Bundle?) {
        if (raw == null) return
        val intent = Intent(raw)
        try {
            val rawUri = intent.data
            val isBareFile = rawUri != null && rawUri.scheme.isNullOrEmpty() && rawUri.toString().startsWith("/")
            val uri = if (isBareFile) Uri.fromFile(File(rawUri.toString())) else rawUri
            if (uri != null && uri.scheme.equals("file", ignoreCase = true)) {
                val path = uri.path.orEmpty()
                if (path.isNotBlank()) {
                    val contentUri = FileProvider.getUriForFile(baseContext, packageName + ".fileprovider", File(path))
                    val mime = intent.type ?: guessMime(path)
                    if (intent.action == Intent.ACTION_VIEW || intent.action.isNullOrBlank()) intent.setDataAndType(contentUri, mime)
                    else intent.data = contentUri
                    intent.flags = intent.flags and Intent.FLAG_ACTIVITY_BROUGHT_TO_FRONT.inv()
                }
            }
        } catch (_: Throwable) {}
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        if (baseContext !is Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
            if (options != null) super.startActivity(intent, options) else super.startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            if (intent.type != null && intent.type != "*/*") {
                try {
                    intent.type = "*/*"
                    super.startActivity(intent)
                } catch (_: Throwable) {}
            }
        } catch (_: Throwable) {}
    }

    private fun guessMime(path: String): String {
        val ext = path.substringAfterLast('.', "").lowercase()
        val mapped = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext)
        return mapped ?: when {
            ext in setOf("jpg", "jpeg", "png", "webp", "gif", "bmp", "heic") -> "image/*"
            ext in setOf("mp4", "mkv", "mov", "ts", "m4v") -> "video/*"
            ext in setOf("mp3", "m4a", "aac", "flac", "wav") -> "audio/*"
            ext == "apk" -> "application/vnd.android.package-archive"
            else -> "*/*"
        }
    }

    companion object {
        fun wrap(ctx: Context): Context = if (ctx is SpiderSafeContext) ctx else SpiderSafeContext(ctx)
    }
}
