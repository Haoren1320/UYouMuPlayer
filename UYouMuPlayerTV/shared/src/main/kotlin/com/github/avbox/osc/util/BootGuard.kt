package com.github.avbox.osc.util

/** Compatibility stub for TVBox JarLoader hooks. Does not override global crash handlers. */
object BootGuard {
    const val SCOPE_VOD = "vod"
    const val SCOPE_LIVE = "live"

    @JvmStatic fun isJarDisabled(path: String): Boolean = false
    @JvmStatic fun onJarLoadStart(path: String, scope: String) {}
    @JvmStatic fun scheduleStableRunReset() {}
    @JvmStatic fun install() {}
}
