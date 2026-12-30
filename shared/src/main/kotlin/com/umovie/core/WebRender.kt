package com.umovie.core

import org.json.JSONObject

/**
 * Cross-platform headless browser rendering bridge.
 * Android injects an embedded WebView provider; desktop falls back to WebSniff's CDP Edge/Chrome renderer.
 */
object WebRenderBridge {
    interface Provider {
        fun render(opts: JSONObject): JSONObject
    }

    @Volatile
    var provider: Provider? = null

    private val desktopLock = Any()

    fun render(opts: JSONObject): JSONObject {
        val p = provider
        if (p != null) {
            return try {
                p.render(opts)
            } catch (t: Throwable) {
                JSONObject().put("ok", false).put("error", t.message ?: t.javaClass.simpleName)
            }
        }
        return try {
            WebSniff.renderWithChromium(opts, desktopLock)
        } catch (t: Throwable) {
            JSONObject().put("ok", false).put("error", t.message ?: t.javaClass.simpleName)
        }
    }
}
