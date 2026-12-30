package app.uaoan.umovie

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.PixelFormat
import android.graphics.RectF
import android.graphics.Typeface
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.text.TextPaint
import android.text.TextUtils
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import org.json.JSONObject
import kotlin.math.sin
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap
import kotlin.concurrent.thread

/** 顶部灵动岛（状态栏挖孔贴合胶囊）+ 原生 MediaSession 媒体会话（联动各厂商系统媒体中心/灵动胶囊）。 */
object MusicIslandManager {
    var active = false
    var tempHidden = false
    var title = ""
    var subtitle = ""
    var playing = false
    var offsetY = 0
    var offsetX = 0
    var coverUrl = ""
    var coverBitmap: Bitmap? = null
    private val coverCache = object : LinkedHashMap<String, Bitmap>(24, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Bitmap>?): Boolean = size > 16
    }
    private val mainHandler = Handler(Looper.getMainLooper())

    fun refreshNotificationNow(ctx: Context) {
        if (!active) return
        runCatching {
            val si = Intent(ctx, MusicIslandService::class.java).apply { action = MusicIslandService.ACTION_UPDATE }
            ctx.startService(si)
        }
    }

    fun coverForCurrent(): Bitmap? {
        val cb = coverBitmap
        return cb
    }

    private fun loadCoverAsync(ctx: Context, url: String, referer: String, rawFallback: String) {
        val key = url.ifBlank { rawFallback }
        if (key.isBlank()) { coverBitmap = null; return }
        val appCtx = ctx.applicationContext
        synchronized(coverCache) {
            coverCache[key]?.let { cached ->
                coverBitmap = cached
                mainHandler.post { islandView?.invalidate(); refreshNotificationNow(appCtx) }
                return
            }
        }
        thread(name = "ym-island-cover") {
            var bmp: Bitmap? = null
            for (target in listOf(url, rawFallback)) {
                if (target.isBlank()) continue
                try {
                    val conn = URL(target).openConnection() as HttpURLConnection
                    conn.connectTimeout = 7000; conn.readTimeout = 7000
                    conn.instanceFollowRedirects = true
                    conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36")
                    if (referer.isNotBlank()) conn.setRequestProperty("Referer", referer)
                    conn.connect()
                    if (conn.responseCode in 200..299) {
                        val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                        val bytes = conn.inputStream.use { it.readBytes() }
                        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
                        val w = opts.outWidth.coerceAtLeast(1)
                        val sample = (w / 140).coerceAtLeast(1)
                        val opts2 = BitmapFactory.Options().apply { inSampleSize = sample }
                        val rawBmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts2)
                        if (rawBmp != null) {
                            bmp = Bitmap.createScaledBitmap(rawBmp, 128, 128, true)
                        }
                    }
                    conn.disconnect()
                } catch (_: Throwable) {}
                if (bmp != null) break
            }
            val result = bmp
            if (result != null) {
                synchronized(coverCache) { coverCache[key] = result }
                mainHandler.post {
                    if (coverUrl == key || coverUrl == url) {
                        coverBitmap = result
                        islandView?.invalidate()
                        refreshNotificationNow(appCtx)
                    }
                }
            }
        }
    }

    var onOpenMusic: (() -> Unit)? = null
    var onTogglePlay: (() -> Unit)? = null

    private var islandView: IslandView? = null

    fun brandKey(): String {
        val m = (Build.MANUFACTURER + " " + Build.BRAND).lowercase()
        return when {
            m.contains("xiaomi") || m.contains("redmi") || m.contains("poco") -> "xiaomi"
            m.contains("oppo") || m.contains("oneplus") || m.contains("realme") -> "oppo"
            m.contains("vivo") || m.contains("iqoo") -> "vivo"
            m.contains("honor") -> "honor"
            m.contains("huawei") -> "huawei"
            m.contains("samsung") -> "samsung"
            m.contains("meizu") -> "meizu"
            m.contains("nubia") || m.contains("redmagic") -> "nubia"
            m.contains("lenovo") || m.contains("motorola") -> "motorola"
            else -> "android"
        }
    }

    fun brandLabel(): String {
        val bk = brandKey()
        val raw = if (Build.MODEL.isNullOrBlank()) Build.BRAND else Build.MODEL
        val prefix = when (bk) {
            "xiaomi" -> "小米/红米（HyperOS/MIUI）"
            "oppo" -> "OPPO/一加/realme（ColorOS）"
            "vivo" -> "vivo/iQOO（OriginOS）"
            "honor" -> "荣耀（MagicOS）"
            "huawei" -> "华为（HarmonyOS/EMUI）"
            "samsung" -> "三星（One UI）"
            "meizu" -> "魅族（Flyme）"
            "nubia" -> "努比亚/红魔"
            "motorola" -> "联想/moto"
            else -> Build.MANUFACTURER
        }
        return "$prefix · $raw"
    }

    private fun statusBarHeightPx(ctx: Context): Int {
        val res = ctx.resources
        val id = res.getIdentifier("status_bar_height", "dimen", "android")
        val h = if (id > 0) res.getDimensionPixelSize(id) else 0
        return if (h in 18..90) h else (24f * res.displayMetrics.density + 0.5f).toInt()
    }

    @Synchronized
    fun update(ctx: Context, enabled: Boolean, t: String, s: String, play: Boolean, hideTemp: Boolean, offY: Int, offX: Int = 0, cover: String = "", coverReferer: String = "") {
        active = enabled
        title = t; subtitle = s; playing = play
        tempHidden = hideTemp
        offsetY = offY
        offsetX = offX
        if (cover != coverUrl) {
            coverUrl = cover
            val cached = synchronized(coverCache) { coverCache[cover] }
            coverBitmap = cached
            if (cover.isNotBlank() && cached == null) loadCoverAsync(ctx, cover, coverReferer, "")
        }

        if (!enabled) {
            removeIslandView(ctx)
            runCatching { ctx.stopService(Intent(ctx, MusicIslandService::class.java)) }
            return
        }

        // 前台媒体服务保活：驱动原生 MediaSession 与媒体通知（支持各厂商媒体中心/灵动胶囊识别）
        runCatching {
            val si = Intent(ctx, MusicIslandService::class.java).apply {
                action = MusicIslandService.ACTION_UPDATE
            }
            ctx.startForegroundService(si)
        }

        // 悬浮窗灵动岛已移除：只保留媒体通知与 MediaSession，交由安卓厂商系统自带的灵动岛/灵动胶囊展示。
        removeIslandView(ctx)
    }

    fun stateJson(ctx: Context): JSONObject {
        return JSONObject()
            .put("supported", true)
            .put("overlaySupported", false)
            .put("systemMediaIsland", true)
            .put("active", active)
            .put("showing", false)
            .put("overlayGranted", Settings.canDrawOverlays(ctx))
            .put("playing", playing)
            .put("brand", brandKey())
            .put("manufacturer", brandLabel())
            .put("deviceModel", Build.MODEL ?: "")
            .put("statusBarHeightDp", Math.round(statusBarHeightPx(ctx) / ctx.resources.displayMetrics.density))
    }

    private fun dp(ctx: Context, v: Float): Int = (v * ctx.resources.displayMetrics.density + 0.5f).toInt()

    @Synchronized
    private fun removeIslandView(ctx: Context) {
        val v = islandView
        if (v != null) {
            runCatching { (ctx.getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(v) }
        }
        islandView = null
    }

    private fun ensureIslandView(ctx: Context) {
        val manager = ctx.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val sbH = statusBarHeightPx(ctx)
        // 胶囊高度贴合状态栏高度（约为状态栏高度的 78%，限制在 24~31dp 内）
        val pillH = (sbH * 0.78f).toInt().coerceIn(dp(ctx, 24f), dp(ctx, 31f))
        val screenW = ctx.resources.displayMetrics.widthPixels
        // 胶囊宽度上限约束在屏幕宽度 58% 以内，避免遮挡左上角时间/运营商与右上角信号电量图标
        val pillW = minOf(dp(ctx, 248f), (screenW * 0.58f).toInt()).coerceAtLeast(dp(ctx, 132f))
        // 垂直位置：默认让胶囊中心精确落在状态栏中线（即挖孔中心高度），再加用户微调
        val topY = (((sbH - pillH) / 2f).toInt().coerceAtLeast(0)) + offsetY

        val existing = islandView
        if (existing != null) {
            runCatching {
                val lp = existing.layoutParams as WindowManager.LayoutParams
                lp.width = pillW; lp.height = pillH; lp.y = topY; lp.x = offsetX
                manager.updateViewLayout(existing, lp)
                existing.refreshSize()
            }
            return
        }
        val view = IslandView(ctx)
        val lp = WindowManager.LayoutParams(
            pillW,
            pillH,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            y = topY
            x = offsetX
        }
        try {
            manager.addView(view, lp)
            islandView = view
        } catch (_: Throwable) {
            islandView = null
        }
    }

    internal fun launchMusicPageIntent(ctx: Context) {
        runCatching {
            val it = Intent(ctx, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                putExtra("ym_open_music", true)
            }
            val pi = PendingIntent.getActivity(ctx, 9911, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            pi.send()
        }
        runCatching { onOpenMusic?.invoke() }
    }

    private class IslandView(context: Context) : View(context) {
        private val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(248, 16, 18, 26); style = Paint.Style.FILL }
        private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(52, 255, 255, 255); style = Paint.Style.STROKE; strokeWidth = 1f }
        private val iconBgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(255, 77, 121) }
        private val textPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; textSize = 11f * context.resources.displayMetrics.density; typeface = Typeface.DEFAULT_BOLD }
        private val barPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(255, 96, 146) }
        private val playIconPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
        private val notePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; typeface = Typeface.DEFAULT_BOLD; textAlign = Paint.Align.CENTER }

        private var phase = 0f
        private val handler = Handler(Looper.getMainLooper())
        private val ticker = object : Runnable {
            override fun run() {
                if (playing) {
                    phase += 0.45f
                    invalidate()
                    handler.postDelayed(this, 110L)
                }
            }
        }

        private fun dp(v: Float) = v * resources.displayMetrics.density
        fun refreshSize() { requestLayout(); invalidate() }

        override fun onAttachedToWindow() {
            super.onAttachedToWindow()
            handler.post(ticker)
        }

        override fun onDetachedFromWindow() {
            handler.removeCallbacks(ticker)
            super.onDetachedFromWindow()
        }

        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            val w = width.toFloat(); val h = height.toFloat()
            canvas.drawRoundRect(0f, 0f, w, h, h / 2f, h / 2f, bgPaint)
            canvas.drawRoundRect(0.6f, 0.6f, w - 0.6f, h - 0.6f, h / 2f, h / 2f, strokePaint)

            // 左侧音乐封面圆标（有封面画封面，无封面回退音符圆标）
            val iconR = h * 0.40f
            val cx = h / 2f + dp(2f); val cy = h / 2f
            canvas.drawCircle(cx, cy, iconR, iconBgPaint)
            val bmp = coverBitmap
            if (bmp != null && !bmp.isRecycled) {
                val clip = Path()
                clip.addCircle(cx, cy, iconR, Path.Direction.CW)
                canvas.save()
                canvas.clipPath(clip)
                canvas.drawBitmap(bmp, null, RectF(cx - iconR, cy - iconR, cx + iconR, cy + iconR), Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG))
                canvas.restore()
            } else {
                notePaint.textSize = h * 0.44f
                canvas.drawText("♪", cx, cy + h * 0.155f, notePaint)
            }

            // 右侧预留：声波区 + 播放/暂停键
            val playBtnW = h + dp(4f)
            val barsW = dp(18f)
            val barLeft = w - playBtnW - barsW - dp(4f)
            val textLeft = h + dp(4f)
            val maxTextW = (barLeft - textLeft - dp(6f)).coerceAtLeast(dp(24f))
            val titleEll = TextUtils.ellipsize(if (title.isBlank()) "优幕音乐" else title, textPaint, maxTextW, TextUtils.TruncateAt.END).toString()
            textPaint.textAlign = Paint.Align.LEFT
            canvas.drawText(titleEll, textLeft, h * 0.66f, textPaint)

            // 3 根跳动声波柱
            for (i in 0 until 3) {
                val bx = barLeft + i * dp(5.5f)
                val amp = if (playing) (0.55f + 0.45f * sin(phase + i * 1.5).toFloat()).coerceIn(0.18f, 1f) else 0.3f
                val bh = h * 0.54f * amp
                canvas.drawRoundRect(RectF(bx, cy - bh / 2f, bx + dp(3f), cy + bh / 2f), dp(1.5f), dp(1.5f), barPaint)
            }

            // 右侧播放/暂停图标（最右区域为触控热区）
            val px = w - playBtnW / 2f
            val pr = h * 0.24f
            if (playing) {
                canvas.drawRoundRect(RectF(px - pr, cy - pr, px - pr * 0.25f, cy + pr), 1.5f, 1.5f, playIconPaint)
                canvas.drawRoundRect(RectF(px + pr * 0.25f, cy - pr, px + pr, cy + pr), 1.5f, 1.5f, playIconPaint)
            } else {
                val path = Path()
                path.moveTo(px - pr * 0.7f, cy - pr); path.lineTo(px + pr, cy); path.lineTo(px - pr * 0.7f, cy + pr); path.close()
                canvas.drawPath(path, playIconPaint)
            }
        }

        private var downX = 0f; private var downY = 0f
        override fun onTouchEvent(event: MotionEvent): Boolean {
            when (event.action) {
                MotionEvent.ACTION_DOWN -> { downX = event.x; downY = event.y; return true }
                MotionEvent.ACTION_UP -> {
                    if (kotlin.math.abs(event.x - downX) < dp(12f) && kotlin.math.abs(event.y - downY) < dp(12f)) {
                        if (event.x >= width - dp(34f)) {
                            onTogglePlay?.invoke()
                        } else {
                            launchMusicPageIntent(context)
                        }
                    }
                    return true
                }
            }
            return super.onTouchEvent(event)
        }
    }
}

class MusicIslandService : Service() {
    companion object {
        private const val CH_ID = "ym_music_island"
        private const val NOTIF_ID = 7788
        const val ACTION_UPDATE = "app.uaoan.umovie.musicIsland.UPDATE"
        const val ACTION_TOGGLE = "app.uaoan.umovie.musicIsland.TOGGLE"
    }

    private var mediaSession: MediaSession? = null

    override fun onCreate() {
        super.onCreate()
        if (Build.VERSION.SDK_INT >= 21) {
            runCatching {
                val ms = MediaSession(this, "YouMuMusicIsland")
                ms.setCallback(object : MediaSession.Callback() {
                    override fun onPlay() { MusicIslandManager.onTogglePlay?.invoke() }
                    override fun onPause() { MusicIslandManager.onTogglePlay?.invoke() }
                })
                ms.isActive = true
                mediaSession = ms
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_TOGGLE) {
            MusicIslandManager.onTogglePlay?.invoke()
            return START_STICKY
        }
        val t = MusicIslandManager.title
        val s = MusicIslandManager.subtitle
        runCatching { startForeground(NOTIF_ID, buildNotif(t, s)) }
        return START_STICKY
    }

    override fun onDestroy() {
        runCatching { mediaSession?.isActive = false; mediaSession?.release() }
        mediaSession = null
        super.onDestroy()
    }

    private fun buildNotif(title: String, sub: String): Notification {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= 26) {
            val ch = NotificationChannel(CH_ID, "音乐灵动岛与后台播放", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "在状态栏/媒体中心显示正在播放的音乐与灵动岛控制"
                setShowBadge(false)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
            nm.createNotificationChannel(ch)
        }
        val pi = PendingIntent.getActivity(
            this, 9912,
            Intent(this, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                putExtra("ym_open_music", true)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val togglePi = PendingIntent.getService(
            this, 9913,
            Intent(this, MusicIslandService::class.java).setAction(ACTION_TOGGLE),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        // 更新原生 MediaSession 元数据与播放状态（各厂商媒体胶囊/灵动岛/控制中心识别来源）
        if (Build.VERSION.SDK_INT >= 21) {
            val ms = mediaSession
            if (ms != null) {
                runCatching {
                    val md = MediaMetadata.Builder()
                        .putString(MediaMetadata.METADATA_KEY_TITLE, if (title.isBlank()) "正在播放音乐" else title)
                        .putString(MediaMetadata.METADATA_KEY_ARTIST, if (sub.isBlank()) "优幕音乐" else sub)
                        .putString(MediaMetadata.METADATA_KEY_ALBUM, "优幕音乐")
                        .apply { MusicIslandManager.coverForCurrent()?.let { cb -> putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, cb); putBitmap(MediaMetadata.METADATA_KEY_ART, cb) } }
                        .build()
                    ms.setMetadata(md)
                    val pb = PlaybackState.Builder()
                        .setActions(PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE)
                        .setState(if (MusicIslandManager.playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, 0L, 1f)
                        .build()
                    ms.setPlaybackState(pb)
                }
            }
        }

        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CH_ID) else Notification.Builder(this)
        b.setSmallIcon(applicationInfo.icon)
            .setContentTitle(if (title.isBlank()) "优幕音乐后台播放中" else title)
            .setContentText(if (sub.isBlank()) "点击返回音乐播放页面" else sub)
            .setContentIntent(pi)
            .setOngoing(true)
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(0, if (MusicIslandManager.playing) "暂停" else "播放", togglePi)
        MusicIslandManager.coverForCurrent()?.let { b.setLargeIcon(it) }
        if (Build.VERSION.SDK_INT >= 21 && mediaSession != null) {
            b.setStyle(Notification.MediaStyle().setMediaSession(mediaSession!!.sessionToken).setShowActionsInCompactView(0))
        }
        // 小米 HyperOS / MIUI 焦点通知兼容字段（支持该能力的机型可将音乐显示在状态栏焦点胶囊区域）
        if (MusicIslandManager.brandKey() == "xiaomi" && Build.VERSION.SDK_INT >= 26) {
            runCatching {
                b.addExtras(android.os.Bundle().apply {
                    putString("miui.focus.param.customMusic", JSONObject().put("title", title).put("content", sub).toString())
                })
            }
        }
        return b.build()
    }
}
