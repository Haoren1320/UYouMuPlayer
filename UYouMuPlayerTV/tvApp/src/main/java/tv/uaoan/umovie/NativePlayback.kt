package tv.uaoan.umovie

import android.app.Activity
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import android.graphics.SurfaceTexture
import android.media.AudioManager
import android.media.audiofx.Equalizer
import android.media.audiofx.LoudnessEnhancer
import android.os.Handler
import android.os.Looper
import android.view.Surface
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.TextureView
import android.view.View
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.VideoSize
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.mediacodec.MediaCodecSelector
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import com.umovie.core.Http
import org.json.JSONObject
import tv.danmaku.ijk.media.player.IMediaPlayer
import tv.danmaku.ijk.media.player.IjkMediaPlayer
import java.io.File

/** Media3 / ijkplayer native decoder, while all controls and gestures remain in HTML. */
@UnstableApi
class NativePlayback(private val activity: Activity, private val frame: FrameLayout, private var web: WebView, private val emit: (JSONObject) -> Unit) {
    private val handler = Handler(Looper.getMainLooper())
    fun updateWebView(w: WebView) { web = w }
    private var opaqueBackground: Int = 0xFF0E1013.toInt()
    fun setOpaqueBackground(color: Int) {
        opaqueBackground = color or 0xFF000000.toInt()
        if (texture == null && surfaceView == null) runCatching { web.setBackgroundColor(opaqueBackground) }
    }
    private var texture: TextureView? = null
    private var surfaceView: SurfaceView? = null
    private var renderMode = "texture"
    private var engine = "exo"
    private var player: ExoPlayer? = null
    private var ijk: IjkMediaPlayer? = null
    private var ijkSurface: Surface? = null
    private var ijkOwnsSurface = false
    private var ijkPrepared = false
    private var ijkState = 2
    private var ijkWantPlay = true
    private var ijkDuration = 0L
    private var ijkWidth = 0
    private var ijkHeight = 0
    private var ijkPendingSeek = -1L
    private var ijkSpeed = 1f
    private var generation = 0L
    private var lastError = ""
    private var renderedFirstFrame = false
    private var noFrameStage = 0
    private var noFrameSince = 0L
    private var lastOpenParams: JSONObject? = null
    private var recoveringLive = false
    private var equalizer: Equalizer? = null
    private var loudness: LoudnessEnhancer? = null
    private var effectSession = 0
    private var effectValues: JSONObject? = null
    private fun activeView(): View? = texture ?: surfaceView
    private fun audioSession(): Int {
        val sid = if (engine == "ijk") runCatching { ijk?.audioSessionId ?: 0 }.getOrDefault(0) else player?.audioSessionId ?: 0
        return if (sid > 0) sid else 0
    }
    private fun releaseAudioEffects(){runCatching{equalizer?.release()};runCatching{loudness?.release()};equalizer=null;loudness=null;effectSession=0}
    private fun effects(v:JSONObject){
        effectValues = JSONObject(v.toString())
        val brightness=v.optDouble("pictureBrightness",100.0).coerceIn(50.0,150.0)/100
        val contrast=v.optDouble("pictureContrast",100.0).coerceIn(50.0,150.0)/100
        val sat=v.optDouble("pictureSaturation",100.0).coerceIn(0.0,200.0)/100
        val temp=v.optDouble("colorTemp",0.0).coerceIn(-100.0,100.0)/100
        val cm=ColorMatrix().apply{setSaturation(sat.toFloat())}
        val f=(brightness*contrast).toFloat();val offset=(128*(1-contrast)).toFloat()
        cm.postConcat(ColorMatrix(floatArrayOf(f*(1+temp*.12).toFloat(),0f,0f,0f,offset,0f,f,0f,0f,offset,0f,0f,f*(1-temp*.12).toFloat(),0f,offset,0f,0f,0f,1f,0f)))
        val neutral = brightness==1.0 && contrast==1.0 && sat==1.0 && temp==0.0
        // Color filters and GPU sharpening need a TextureView; SurfaceView intentionally skips them.
        texture?.setLayerPaint(if(neutral) null else Paint().apply{colorFilter=ColorMatrixColorFilter(cm)})
        val sharp=v.optDouble("sharpen",0.0).coerceIn(0.0,100.0)/100.0
        if(android.os.Build.VERSION.SDK_INT>=33){
            val sr=v.optInt("superRes",0).coerceIn(0,3)
            if(sharp>0 || sr>0){
                val shader=android.graphics.RuntimeShader("""
                    uniform shader content;
                    uniform float strength;
                    uniform float detail;
                    uniform float radius;
                    half4 main(float2 p){
                        half4 c=content.eval(p);
                        half3 l=content.eval(p-float2(radius,0.0)).rgb,r=content.eval(p+float2(radius,0.0)).rgb;
                        half3 u=content.eval(p-float2(0.0,radius)).rgb,d=content.eval(p+float2(0.0,radius)).rgb;
                        half3 avg=(l+r+u+d)*0.25;
                        half3 delta=c.rgb-avg;
                        half edge=max(max(abs(delta.r),abs(delta.g)),abs(delta.b));
                        half weight=smoothstep(0.008,0.10,edge)*(1.0-smoothstep(0.24,0.55,edge));
                        half3 enhanced=c.rgb+delta*(half(strength)+half(detail)*weight);
                        return half4(clamp(enhanced,half3(0.0),half3(c.a)),c.a);
                    }
                """.trimIndent());shader.setFloatUniform("strength",(sharp*2.2).toFloat());shader.setFloatUniform("detail",sr*0.95f);shader.setFloatUniform("radius",when(v.optString("superPrecision")){"smooth"->1f;"quality"->1.8f;else->1.35f})
                texture?.setRenderEffect(android.graphics.RenderEffect.createRuntimeShaderEffect(shader,"content"))
            }else texture?.setRenderEffect(null)
        }
        val mode=v.optString("audioPreset","off");val amount=v.optDouble("audioStrength",50.0).coerceIn(0.0,100.0)/100
        val sid=audioSession()
        if(sid<=0)return
        if(mode=="off"){releaseAudioEffects();return}
        if(effectSession!=sid){releaseAudioEffects();equalizer=runCatching{Equalizer(0,sid)}.getOrNull();loudness=runCatching{LoudnessEnhancer(sid)}.getOrNull();effectSession=sid}
        val profile=when(mode){"voice"->doubleArrayOf(-2.0,7.0,2.0);"bass"->doubleArrayOf(9.0,0.0,0.0);"cinema"->doubleArrayOf(5.0,2.0,4.0);"night"->doubleArrayOf(-4.0,4.0,-1.0);else->doubleArrayOf(0.0,0.0,0.0)}
        val keys=listOf("audioBass","audioVoice","audioTreble")
        equalizer?.let{eq-> val limits=eq.bandLevelRange;for(i in 0 until eq.numberOfBands.toInt()){val band=i.toShort();val hz=eq.getCenterFreq(band)/1000.0;val n=if(hz<250)0 else if(hz<4000)1 else 2;val gain=((profile[n]*1.45+v.optDouble(keys[n],0.0))*amount*100).toInt().coerceIn(limits[0].toInt(),limits[1].toInt());eq.setBandLevel(band,gain.toShort())};eq.setEnabled(true)}
        loudness?.let{it.setTargetGain(((v.optDouble("audioGain",0.0).coerceIn(0.0,6.0)+(if(mode=="night") 3.0 else 1.5))*amount*100).toInt());it.setEnabled(true)}
        if(equalizer==null&&loudness==null)error("设备未提供原生音效接口")
    }
    private val ticker = object : Runnable {
        override fun run() { runCatching { snapshot() }; if (player != null || ijk != null) handler.postDelayed(this, 250) }
    }
    private fun snapshot() { runCatching { snapshotBody() } }
    private fun snapshotBody() {
        if (engine == "ijk") { runCatching { snapshotIjk() }; return }
        val p = player ?: return
        checkNoFrame(p)
        emit(JSONObject().put("generation", generation).put("position", p.currentPosition / 1000.0)
            .put("duration", if (p.duration == C.TIME_UNSET) 0 else p.duration / 1000.0)
            .put("live", !p.currentTimeline.isEmpty && p.isCurrentMediaItemLive)
            .put("timelineKnown", !p.currentTimeline.isEmpty)
            .put("buffered", p.bufferedPosition / 1000.0).put("playing", p.isPlaying)
            .put("paused", !p.playWhenReady).put("state", p.playbackState)
            .put("width", p.videoSize.width).put("height", p.videoSize.height)
            .put("recovering", recoveringLive).put("error", lastError))
    }
    private fun snapshotIjk() {
        val m = ijk ?: return
        val posMs = runCatching { m.currentPosition }.getOrDefault(0L).coerceAtLeast(0L)
        val knownDuration = runCatching { m.duration }.getOrDefault(0L)
        val durMs = (if (knownDuration > 0) knownDuration else ijkDuration).coerceAtLeast(0L)
        val playing = runCatching { m.isPlaying }.getOrDefault(false)
        val cachedMs = runCatching { m.videoCachedDuration }.getOrDefault(0L).coerceAtLeast(0L)
        val bufferedMs = if (durMs > 0) (posMs + cachedMs).coerceAtMost(durMs) else posMs + cachedMs
        val width = if (ijkWidth > 0) ijkWidth else runCatching { m.videoWidth }.getOrDefault(0)
        val height = if (ijkHeight > 0) ijkHeight else runCatching { m.videoHeight }.getOrDefault(0)
        emit(JSONObject().put("generation", generation).put("position", posMs / 1000.0)
            .put("duration", durMs / 1000.0)
            .put("live", ijkPrepared && durMs <= 0)
            .put("timelineKnown", ijkPrepared)
            .put("buffered", bufferedMs / 1000.0).put("playing", playing)
            .put("paused", !ijkWantPlay).put("state", ijkState)
            .put("width", width).put("height", height)
            .put("recovering", false).put("error", lastError))
    }
    private fun layout(p: JSONObject) {
        val v = activeView() ?: return
        val scale = web.width.toDouble() / p.optDouble("viewport", 1.0).coerceAtLeast(1.0)
        val x = (p.optDouble("x") * scale).toInt(); val y = (p.optDouble("y") * scale).toInt()
        val w = (p.optDouble("w") * scale).toInt().coerceAtLeast(1); val h = (p.optDouble("h") * scale).toInt().coerceAtLeast(1)
        v.layoutParams = FrameLayout.LayoutParams(w,h).apply { leftMargin=x; topMargin=y }
        val zoom = p.optDouble("zoom",1.0).coerceIn(.25,12.0).toFloat()
        val tx = (p.optDouble("zoomX",0.0)*scale).toFloat(); val ty = (p.optDouble("zoomY",0.0)*scale).toFloat()
        v.pivotX=w/2f; v.pivotY=h/2f; v.scaleX=zoom; v.scaleY=zoom; v.translationX=tx; v.translationY=ty
        if (v is TextureView) {
            if (p.has("clipW") && p.has("clipH")) {
                val left = p.optDouble("clipX")*scale; val top = p.optDouble("clipY")*scale
                val visualX=x + tx + (w-w*zoom)/2; val visualY=y + ty + (h-h*zoom)/2
                val l = kotlin.math.ceil((left-visualX)/zoom).toInt().coerceIn(0,w)
                val r = kotlin.math.floor((left+p.optDouble("clipW")*scale-visualX)/zoom).toInt().coerceIn(0,w)
                val a = kotlin.math.ceil((top-visualY)/zoom).toInt().coerceIn(0,h)
                val b = kotlin.math.floor((top+p.optDouble("clipH")*scale-visualY)/zoom).toInt().coerceIn(0,h)
                v.clipBounds=android.graphics.Rect(l,a,maxOf(l,r),maxOf(a,b))
            } else v.clipBounds=null
        }
    }
    private var nfPosted = false
    private var nfRunningNow = false
    private fun checkNoFrame(p: ExoPlayer) {
        if (nfPosted || nfRunningNow) return
        nfPosted = true
        handler.post {
            nfPosted = false
            if (player !== p || engine != "exo" || lastError.isNotEmpty()) return@post
            nfRunningNow = true
            runCatching { checkNoFrameBody(p) }
            nfRunningNow = false
        }
    }
    private fun checkNoFrameBody(p: ExoPlayer) {
        if (engine != "exo" || lastError.isNotEmpty()) return
        val now = android.os.SystemClock.elapsedRealtime()
        val hasVideo = runCatching { p.currentTracks.groups.any { it.type == C.TRACK_TYPE_VIDEO } }.getOrDefault(false)
        val activePlay = p.playbackState == Player.STATE_READY && p.isPlaying
        if (renderedFirstFrame || !hasVideo || !activePlay || p.currentPosition < 2000L) { noFrameSince = 0L; return }
        if (noFrameSince == 0L) { noFrameSince = now; return }
        val elapsed = now - noFrameSince
        if (noFrameStage == 0 && elapsed > 4500L) {
            noFrameStage = 1; noFrameSince = now
            android.util.Log.w("UMovieNative", "no first frame after 4.5s, rebinding surface")
            runCatching {
                p.clearVideoSurface()
                when (val v = activeView()) {
                    is SurfaceView -> p.setVideoSurfaceView(v)
                    is TextureView -> p.setVideoTextureView(v)
                }
            }
        } else if (noFrameStage == 1 && elapsed > 4000L) {
            val orig = lastOpenParams?.let { runCatching { JSONObject(it.toString()) }.getOrNull() }
            if (orig == null) { noFrameStage = 3; lastError = "VIDEO_NO_FRAME: 解码器未输出画面"; snapshot(); return }
            noFrameStage = 2; noFrameSince = now
            val resumePos = p.currentPosition.coerceAtLeast(0L)
            android.util.Log.w("UMovieNative", "still no frame after rebind, reopening with software decoder at " + resumePos)
            runCatching {
                val old = player; player = null; runCatching { old?.release() }
                texture?.let { frame.removeView(it) }; texture = null
                surfaceView?.let { frame.removeView(it) }; surfaceView = null
                orig.put("decoder", "software")
                openExo(orig)
                player?.seekTo(resumePos)
            }
        } else if (noFrameStage == 2 && elapsed > 8000L) {
            noFrameStage = 3; lastError = "VIDEO_NO_FRAME: 视频解码器无画面输出"; snapshot()
        }
    }
    private fun collectHeaders(p: JSONObject): HashMap<String, String> {
        val out = LinkedHashMap<String, String>()
        fun putSafe(k: String, v: String) {
            val key = k.trim()
            if (key.isNotEmpty() && v.isNotBlank()) out[key] = v.trim()
        }
        p.optJSONObject("headers")?.let { ho ->
            for (k in ho.keys()) {
                val v = ho.optString(k, "")
                if (v.isNotBlank()) putSafe(k, v)
            }
        }
        val cred = p.optJSONObject("credentials")
        val ref = p.optString("referer").ifBlank { cred?.optString("referer").orEmpty() }
        val ua = p.optString("userAgent").ifBlank { cred?.optString("userAgent").orEmpty() }
        val cookie = p.optString("cookie").ifBlank { cred?.optString("cookie").orEmpty() }
        val origin = p.optString("origin").ifBlank { cred?.optString("origin").orEmpty() }
        if (ref.isNotBlank() && out.keys.none { it.equals("Referer", true) }) putSafe("Referer", ref)
        if (cookie.isNotBlank() && out.keys.none { it.equals("Cookie", true) }) putSafe("Cookie", cookie)
        if (origin.isNotBlank() && out.keys.none { it.equals("Origin", true) }) putSafe("Origin", origin)
        if (ua.isNotBlank()) {
            out.keys.firstOrNull { it.equals("User-Agent", true) }?.let { out.remove(it) }
            out["User-Agent"] = ua
        }
        if (out.keys.none { it.equals("User-Agent", true) }) out["User-Agent"] = Http.DEFAULT_UA
        return HashMap(out)
    }

    private fun openExo(p: JSONObject) {
        renderedFirstFrame = false
        val mode = p.optString("decoder", "auto")
        val selector = MediaCodecSelector { mime, secure, tunneling ->
            val all = MediaCodecSelector.DEFAULT.getDecoderInfos(mime, secure, tunneling)
            // Decoder preference applies to video only. AAC/Opus and other audio
            // codecs are often implemented in software even on hardware-decoding devices.
            if (!MimeTypes.isVideo(mime)) all
            else when (mode) {
                "hardware" -> all.sortedByDescending { it.hardwareAccelerated }
                "software" -> all.sortedByDescending { it.softwareOnly }
                else -> all
            }
        }
        val renderer = DefaultRenderersFactory(activity).setMediaCodecSelector(selector).setEnableDecoderFallback(true)
        val reqHeaders = collectHeaders(p)
        val dsFactory = OkHttpDataSource.Factory(Http.client).setDefaultRequestProperties(reqHeaders)
        val source = DefaultMediaSourceFactory(dsFactory)
        val exo = ExoPlayer.Builder(activity, renderer).setMediaSourceFactory(source)
            .setLoadControl(DefaultLoadControl.Builder().setBufferDurationsMs(15000, 60000, 1000, 2500).build()).build()
        exo.setAudioAttributes(androidx.media3.common.AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build(), true)
        player = exo
        val view: View = if (renderMode == "surface") {
            SurfaceView(activity).also { surfaceView = it }
        } else {
            TextureView(activity).also { texture = it }
        }
        frame.addView(view, 0, FrameLayout.LayoutParams(1,1)); web.setBackgroundColor(Color.TRANSPARENT)
        layout(p)
        if (view is SurfaceView) exo.setVideoSurfaceView(view) else exo.setVideoTextureView(view as TextureView)
        exo.addListener(object : Player.Listener {
            private var liveKnown=false
            private var retries=0
            private var lastRetry=0L
            override fun onPlaybackStateChanged(state: Int) { if(state==Player.STATE_READY){recoveringLive=false;liveKnown=exo.isCurrentMediaItemLive;effectValues?.let{runCatching{effects(it)}}};snapshot() }
            override fun onIsPlayingChanged(isPlaying: Boolean) { snapshot() }
            override fun onRenderedFirstFrame() { renderedFirstFrame = true; noFrameSince = 0L }
            override fun onVideoSizeChanged(videoSize: VideoSize) { snapshot() }
            override fun onPlayerError(error: PlaybackException) {
                if(player!==exo)return
                val now=android.os.SystemClock.elapsedRealtime()
                if(now-lastRetry>60_000)retries=0
                val recoverable=error.errorCode in listOf(PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED,PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT,PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW)
                if((liveKnown||exo.isCurrentMediaItemLive)&&recoverable&&retries<4){
                    retries++;lastRetry=now;recoveringLive=true;lastError="";snapshot()
                    handler.postDelayed({ runCatching { if(player===exo){if(error.errorCode==PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW)exo.seekToDefaultPosition();exo.prepare()} } },(retries*1000L).coerceAtMost(4000L))
                }else{recoveringLive=false;lastError=error.errorCodeName+": "+(error.message?:"");snapshot()}
            }
        })
        val item = MediaItem.Builder().setUri(p.getString("url"))
        if (p.optBoolean("hls")) item.setMimeType(MimeTypes.APPLICATION_M3U8)
        if (p.optBoolean("dash")) item.setMimeType(MimeTypes.APPLICATION_MPD)
        exo.setMediaItem(item.build()); exo.playWhenReady = true; exo.prepare()
    }
    private fun cacheKey(url: String): String {
        val digest = java.security.MessageDigest.getInstance("SHA-256").digest(url.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it.toInt() and 255) }.take(32)
    }
    private fun releaseIjkSurface(target: IjkMediaPlayer? = ijk) {
        if (target != null) runCatching { target.setSurface(null) }
        if (ijkOwnsSurface) runCatching { ijkSurface?.release() }
        ijkSurface = null
        ijkOwnsSurface = false
    }
    private fun bindIjkSurface(target: IjkMediaPlayer, surface: Surface, owned: Boolean) {
        if (ijk !== target) return
        if (ijkSurface === surface) return
        releaseIjkSurface(target)
        ijkSurface = surface
        ijkOwnsSurface = owned
        runCatching { target.setSurface(surface) }
    }
    private fun bindIjkTexture(target: IjkMediaPlayer, st: SurfaceTexture) {
        if (ijk !== target || texture == null) return
        bindIjkSurface(target, Surface(st), true)
    }
    private fun openIjk(p: JSONObject) {
        val mp = IjkMediaPlayer()
        try {
            mp.setLogEnabled(false)
            mp.setAudioStreamType(AudioManager.STREAM_MUSIC)
            val decoder = p.optString("decoder", "auto")
            val hardware = decoder != "software"
            mp.setOption(IjkMediaPlayer.OPT_CATEGORY_PLAYER, "mediacodec", if (hardware) 1L else 0L)
            if (hardware) {
                mp.setOption(IjkMediaPlayer.OPT_CATEGORY_PLAYER, "mediacodec-all-videos", 1L)
                mp.setOption(IjkMediaPlayer.OPT_CATEGORY_PLAYER, "mediacodec-avc", 1L)
                mp.setOption(IjkMediaPlayer.OPT_CATEGORY_PLAYER, "mediacodec-hevc", 1L)
                mp.setOption(IjkMediaPlayer.OPT_CATEGORY_PLAYER, "mediacodec-auto-rotate", 1L)
                mp.setOption(IjkMediaPlayer.OPT_CATEGORY_PLAYER, "mediacodec-handle-resolution-change", 1L)
            }
            mp.setOption(IjkMediaPlayer.OPT_CATEGORY_PLAYER, "start-on-prepared", 0L)
            mp.setOption(IjkMediaPlayer.OPT_CATEGORY_PLAYER, "framedrop", 1L)
            mp.setOption(IjkMediaPlayer.OPT_CATEGORY_PLAYER, "enable-accurate-seek", 1L)
            mp.setOption(IjkMediaPlayer.OPT_CATEGORY_PLAYER, "packet-buffering", if (p.optBoolean("hls")) 0L else 1L)
            val ijkHeaders = collectHeaders(p)
            val hStr = StringBuilder()
            for ((k, v) in ijkHeaders) {
                if (!k.equals("User-Agent", true) && !k.equals("Referer", true)) hStr.append(k).append(": ").append(v).append("\r\n")
            }
            if (hStr.isNotEmpty()) mp.setOption(IjkMediaPlayer.OPT_CATEGORY_FORMAT, "headers", hStr.toString())
            val ijkRef = ijkHeaders.entries.firstOrNull { it.key.equals("Referer", true) }?.value
            if (!ijkRef.isNullOrBlank()) mp.setOption(IjkMediaPlayer.OPT_CATEGORY_FORMAT, "referer", ijkRef)
            val ijkUa = ijkHeaders.entries.firstOrNull { it.key.equals("User-Agent", true) }?.value
            if (!ijkUa.isNullOrBlank()) mp.setOption(IjkMediaPlayer.OPT_CATEGORY_FORMAT, "user-agent", ijkUa)
            val original = p.getString("url")
            var sourceUrl = original
            val useCache = p.optBoolean("ijkCache", false) && !p.optBoolean("hls", false) && (original.startsWith("http://") || original.startsWith("https://"))
            if (useCache) {
                val dir = File(activity.filesDir, "ijk-cache").apply { mkdirs() }
                val key = cacheKey(original)
                mp.setOption(IjkMediaPlayer.OPT_CATEGORY_FORMAT, "cache_file_path", File(dir, "$key.cache").absolutePath)
                mp.setOption(IjkMediaPlayer.OPT_CATEGORY_FORMAT, "cache_map_path", File(dir, "$key.map").absolutePath)
                mp.setOption(IjkMediaPlayer.OPT_CATEGORY_FORMAT, "auto_save_map", 1L)
                mp.setOption(IjkMediaPlayer.OPT_CATEGORY_FORMAT, "cache_max_capacity", 512L * 1024 * 1024)
                mp.setOption(IjkMediaPlayer.OPT_CATEGORY_FORMAT, "cache_file_forwards_capacity", 64L * 1024 * 1024)
                mp.setOption(IjkMediaPlayer.OPT_CATEGORY_FORMAT, "http-detect-range-support", 0L)
                sourceUrl = "ijkio:cache:ffio:$original"
            }
            ijkPrepared = false; ijkState = 2; ijkWantPlay = true; ijkDuration = 0L
            ijkWidth = 0; ijkHeight = 0; ijkPendingSeek = -1L; ijkSpeed = 1f
            mp.setOnPreparedListener { m ->
                if (ijk === mp) {
                    ijkPrepared = true; ijkState = 3
                    ijkDuration = runCatching { m.duration }.getOrDefault(0L).coerceAtLeast(0L)
                    if (ijkPendingSeek >= 0) { val ms = ijkPendingSeek; ijkPendingSeek = -1L; runCatching { mp.seekTo(ms) } }
                    if (ijkSpeed != 1f) runCatching { mp.setSpeed(ijkSpeed) }
                    if (ijkWantPlay) runCatching { mp.start() }
                    effectValues?.let { runCatching { effects(it) } }
                    snapshot()
                }
            }
            mp.setOnInfoListener { m, what, _ ->
                if (ijk === mp) {
                    when (what) {
                        IMediaPlayer.MEDIA_INFO_BUFFERING_START -> { ijkState = 2; snapshot() }
                        IMediaPlayer.MEDIA_INFO_BUFFERING_END -> { if (ijkState == 2) ijkState = 3; snapshot() }
                        IMediaPlayer.MEDIA_INFO_VIDEO_RENDERING_START -> { ijkState = 3; snapshot() }
                    }
                }
                false
            }
            mp.setOnVideoSizeChangedListener { m, width, height, _, _ ->
                if (ijk === mp) { ijkWidth = width; ijkHeight = height; snapshot() }
            }
            mp.setOnCompletionListener { m ->
                if (ijk === mp) { ijkState = 4; ijkWantPlay = false; snapshot() }
            }
            mp.setOnErrorListener { m, what, extra ->
                if (ijk === mp) { lastError = "ijkplayer 播放错误（$what/$extra）"; ijkState = 1; ijkWantPlay = false; snapshot() }
                true
            }
            ijk = mp
            var sourceStarted = false
            var sourceReady = false
            fun prepareSource() {
                if (ijk === mp && sourceReady && !sourceStarted) {
                    sourceStarted = true
                    runCatching { mp.prepareAsync() }.onFailure { lastError = it.message ?: "ijkplayer 准备失败"; snapshot() }
                }
            }
            try { mp.setDataSource(sourceUrl); sourceReady = true } catch (e: Throwable) {
                lastError = e.message ?: "ijkplayer 数据源错误"; ijkState = 1; ijkWantPlay = false; snapshot()
            }
            if (renderMode == "surface") {
                val sv = SurfaceView(activity); surfaceView = sv
                sv.holder.addCallback(object : SurfaceHolder.Callback {
                    override fun surfaceCreated(holder: SurfaceHolder) {
                        if (ijk === mp) { bindIjkSurface(mp, holder.surface, false); prepareSource() }
                    }
                    override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {}
                    override fun surfaceDestroyed(holder: SurfaceHolder) {
                        if (ijk === mp && !ijkOwnsSurface) releaseIjkSurface(mp)
                    }
                })
                frame.addView(sv, 0, FrameLayout.LayoutParams(1,1)); web.setBackgroundColor(Color.TRANSPARENT)
                layout(p)
                handler.postDelayed({
                    if (ijk === mp && ijkSurface == null) {
                        val surface = sv.holder.surface
                        if (surface.isValid) bindIjkSurface(mp, surface, false)
                        prepareSource()
                    }
                }, 350)
            } else {
                val tv = TextureView(activity); texture = tv
                tv.surfaceTextureListener = object : TextureView.SurfaceTextureListener {
                    override fun onSurfaceTextureAvailable(st: SurfaceTexture, width: Int, height: Int) {
                        if (ijk === mp) { bindIjkTexture(mp, st); prepareSource() }
                    }
                    override fun onSurfaceTextureSizeChanged(st: SurfaceTexture, width: Int, height: Int) {}
                    override fun onSurfaceTextureDestroyed(st: SurfaceTexture): Boolean { if (ijk === mp) releaseIjkSurface(mp); return true }
                    override fun onSurfaceTextureUpdated(st: SurfaceTexture) {}
                }
                frame.addView(tv, 0, FrameLayout.LayoutParams(1,1)); web.setBackgroundColor(Color.TRANSPARENT)
                layout(p)
                if (tv.isAvailable) { val st = tv.surfaceTexture; if (st != null) { bindIjkTexture(mp, st); prepareSource() } }
                handler.postDelayed({ if (ijk === mp && ijkSurface == null) prepareSource() }, 350)
            }
        } catch (e: Throwable) {
            ijk = null
            releaseIjkSurface(mp)
            runCatching { mp.release() }
            throw e
        }
    }
    fun command(p: JSONObject): Any {
        when (p.optString("action")) {
            "open" -> {
                lastOpenParams = try { JSONObject(p.toString()) } catch (_: Throwable) { null }
                noFrameStage = 0; noFrameSince = 0L; renderedFirstFrame = false
                close(); generation = p.optLong("generation"); lastError = ""; recoveringLive = false
                engine = if (p.optString("engine", "exo") == "ijk") "ijk" else "exo"
                renderMode = if (p.optString("renderView", "texture") == "surface") "surface" else "texture"
                if (engine == "ijk") {
                    try { openIjk(p) } catch (t: Throwable) {
                        // Non-ARM TV boxes or missing ijk native lib: seamlessly fall back to ExoPlayer
                        runCatching { close() }
                        generation = p.optLong("generation")
                        engine = "exo"
                        openExo(p)
                    }
                } else openExo(p)
                handler.removeCallbacks(ticker); handler.post(ticker)
            }
            "preview" -> {
                // A real frame, only after the requested seek has reached the native decoder.
                val requested = p.optDouble("position", -1.0)
                if (p.optLong("generation") != generation || requested < 0) return JSONObject()
                val current = if (engine == "ijk") {
                    if (ijk == null || !ijkPrepared || ijkState != 3) return JSONObject()
                    runCatching { ijk?.currentPosition ?: 0L }.getOrDefault(0L) / 1000.0
                } else {
                    val active = player ?: return JSONObject()
                    if (active.playbackState != Player.STATE_READY) return JSONObject()
                    active.currentPosition / 1000.0
                }
                if (kotlin.math.abs(current - requested) > 0.8) return JSONObject()
                val bmp = texture?.getBitmap(224, 126) ?: return JSONObject()
                try {
                    val output = java.io.ByteArrayOutputStream()
                    bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG, 78, output)
                    return JSONObject().put("jpeg", android.util.Base64.encodeToString(output.toByteArray(), android.util.Base64.NO_WRAP))
                } finally { bmp.recycle() }
            }
            "effects" -> effects(p.optJSONObject("values")?:JSONObject())
            "layout" -> layout(p)
            "play" -> if (engine == "ijk") {
                ijkWantPlay = true
                if (ijkPrepared) runCatching { if (ijkState == 4) { ijk?.seekTo(0L); ijkState = 3 }; ijk?.start() }
            } else player?.play()
            "pause" -> if (engine == "ijk") {
                ijkWantPlay = false
                runCatching { ijk?.pause() }
            } else player?.pause()
            "seek" -> {
                val ms = (p.optDouble("value",0.0).coerceAtLeast(0.0)*1000).toLong()
                if (engine == "ijk") { if (ijkPrepared) runCatching { ijk?.seekTo(ms) } else ijkPendingSeek = ms }
                else player?.seekTo(ms)
            }
            "speed" -> {
                val speed = p.optDouble("value",1.0).toFloat()
                if (engine == "ijk") { ijkSpeed = speed; if (ijkPrepared) runCatching { ijk?.setSpeed(speed) } }
                else player?.setPlaybackSpeed(speed)
            }
            "close" -> close()
            else -> error("未知原生播放指令")
        }
        return true
    }
    fun close() {
        handler.removeCallbacks(ticker); recoveringLive=false; releaseAudioEffects(); effectValues=null
        val old = player; player = null; runCatching { old?.release() }
        val oldIjk = ijk; ijk = null
        if (oldIjk != null) { releaseIjkSurface(oldIjk); runCatching { oldIjk.release() } } else releaseIjkSurface(null)
        ijkPrepared = false; ijkState = 2; ijkWantPlay = false; ijkDuration = 0L; ijkWidth = 0; ijkHeight = 0; ijkPendingSeek = -1L; ijkSpeed = 1f
        texture?.let { frame.removeView(it) }; texture = null
        surfaceView?.let { frame.removeView(it) }; surfaceView = null
        runCatching { web.setBackgroundColor(opaqueBackground) }
    }
}