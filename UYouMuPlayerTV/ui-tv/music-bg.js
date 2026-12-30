/* 优幕音乐增强：后台播放、可拖动波浪悬浮球、视频播放互斥、音乐设置、安卓灵动岛 */
(function () {
  if (window.__ymMusicBgLoaded) return;
  window.__ymMusicBgLoaded = true;

  function isSettingsReady() {
    try { return typeof Settings !== "undefined" && Settings && typeof Settings.get === "function"; } catch (_) { return false; }
  }
  function getSet(key, defVal) {
    try {
      if (!isSettingsReady()) return defVal;
      var v = Settings.get(key);
      return v === undefined || v === null || v === "" ? defVal : v;
    } catch (_) { return defVal; }
  }
  function setVal(key, val) {
    try { if (isSettingsReady()) Settings.set(key, val); } catch (_) {}
  }

  function bgEnabled() { return !!getSet("musicBgPlay", false); }
  function bubbleEnabled() { return getSet("musicBubble", true) !== false; }
  function islandEnabled() { return getSet("musicIsland", true) !== false; }

  function ensureCss() {
    if (document.getElementById("ym-music-bg-css")) return;
    var st = document.createElement("style");
    st.id = "ym-music-bg-css";
    st.textContent =
      ".ym-music-bubble{position:fixed;width:60px;height:60px;border-radius:50%;z-index:8800;" +
      "background:linear-gradient(135deg,var(--primary,#ff4d79) 0%,var(--primary2,var(--accent,#8b5cf6)) 100%);" +
      "box-shadow:0 10px 26px rgba(0,0,0,.30),0 0 0 2px rgba(255,255,255,.35) inset;display:none;align-items:center;justify-content:center;" +
      "cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;transition:transform .16s ease,box-shadow .2s ease;}" +
      ".ym-music-bubble:active{cursor:grabbing;transform:scale(1.06)}" +
      ".ym-music-bubble:hover{box-shadow:0 12px 30px rgba(0,0,0,.36),0 0 0 2px rgba(255,255,255,.5) inset}" +
      ".ym-mb-bars{display:flex;align-items:center;justify-content:center;gap:3px;height:26px;pointer-events:none}" +
      ".ym-mb-bars i{display:block;width:3.5px;border-radius:3px;background:#fff;height:12px;animation:ymMbWave 1s ease-in-out infinite}" +
      ".ym-mb-bars i:nth-child(1){animation-delay:0s;height:10px}" +
      ".ym-mb-bars i:nth-child(2){animation-delay:.15s;height:22px}" +
      ".ym-mb-bars i:nth-child(3){animation-delay:.3s;height:16px}" +
      ".ym-mb-bars i:nth-child(4){animation-delay:.45s;height:24px}" +
      ".ym-mb-bars i:nth-child(5){animation-delay:.6s;height:11px}" +
      "@keyframes ymMbWave{0%,100%{transform:scaleY(.35)}50%{transform:scaleY(1)}}" +
      ".ym-music-bubble.is-paused .ym-mb-bars i{animation-play-state:paused;transform:scaleY(.45)}" +
      ".ym-mb-dot{position:absolute;top:3px;right:4px;width:12px;height:12px;border-radius:50%;background:#fff;color:var(--primary,#ff4d79);display:flex;align-items:center;justify-content:center;font-size:8px;box-shadow:0 1px 4px rgba(0,0,0,.2);pointer-events:none}" +
      ".ym-mb-modal-mask{position:fixed;inset:0;background:rgba(0,0,0,.52);z-index:9600;display:flex;align-items:center;justify-content:center;padding:20px;backdrop-filter:blur(3px)}" +
      ".ym-mb-modal-card{width:100%;max-width:430px;max-height:86vh;overflow:auto;background:var(--surface,var(--card,#1c1e26));color:var(--text,#f2f3f5);border-radius:20px;padding:20px;box-shadow:0 24px 60px rgba(0,0,0,.45);border:1px solid var(--border,rgba(255,255,255,.08))}" +
      ".ym-mb-modal-title{font-size:18px;font-weight:700;margin:0 0 6px;display:flex;align-items:center;justify-content:space-between}" +
      ".ym-mb-modal-sub{font-size:12px;opacity:.65;margin:0 0 16px;line-height:1.5}" +
      ".ym-mb-opt-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:13px 0;border-top:1px solid var(--border,rgba(128,128,128,.16))}" +
      ".ym-mb-opt-info{flex:1;min-width:0}" +
      ".ym-mb-opt-name{font-size:15px;font-weight:600}" +
      ".ym-mb-opt-desc{font-size:12px;opacity:.65;margin-top:4px;line-height:1.45}" +
      ".ym-mb-switch{width:48px;height:28px;border-radius:20px;background:rgba(128,128,128,.35);position:relative;flex:none;cursor:pointer;transition:background .2s;border:none;padding:0}" +
      ".ym-mb-switch.on{background:var(--primary,#ff4d79)}" +
      ".ym-mb-switch:after{content:'';position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:transform .2s;box-shadow:0 1px 4px rgba(0,0,0,.25)}" +
      ".ym-mb-switch.on:after{transform:translateX(20px)}" +
      ".ym-mb-perm-btn{margin-top:8px;font-size:12px;padding:6px 12px;border-radius:10px;border:1px solid var(--primary,#ff4d79);color:var(--primary,#ff4d79);background:transparent;cursor:pointer}" +
      ".ym-mb-range-row{padding:8px 0 12px;font-size:13px}" +
      ".ym-mb-range-row input[type=range]{width:100%;accent-color:var(--primary,#ff4d79);margin-top:8px}" +
      ".ym-mb-now-bar{margin-top:14px;padding:12px;border-radius:14px;background:var(--bg,rgba(128,128,128,.08));display:flex;align-items:center;gap:10px;font-size:13px}" +
      ".ym-mb-now-bar button{margin-left:auto;flex:none;padding:7px 12px;border-radius:10px;border:none;background:var(--primary,#ff4d79);color:#fff;cursor:pointer;font-size:12px}";
    (document.head || document.documentElement).appendChild(st);
  }

  var MusicBg = {
    active: null,          // {st, audio, params, root, forceDestroy}
    parked: null,          // {st, audio, params, parkBox, forceDestroy}
    suppressPark: false,
    videoMode: false,
    wasPlayingBeforeVideo: false,
    bubblePos: getSet("musicBubblePos", null),
    _islandStateLast: "",

    ensureParkBox: function () {
      var box = document.getElementById("ym-music-park-box");
      if (!box) {
        box = document.createElement("div");
        box.id = "ym-music-park-box";
        box.style.cssText = "position:fixed;left:-12000px;top:0;width:100%;height:100%;overflow:hidden;visibility:hidden;pointer-events:none;z-index:-1;";
        document.body.appendChild(box);
      }
      return box;
    },

    cur: function () { return this.active || this.parked || null; },

    isParked: function (st) { return !!(this.parked && this.parked.st === st); },

    registerActive: function (st, audio, root, params, forceDestroy) {
      if (this.parked && this.parked.st !== st) {
        try { this.parked.forceDestroy(); } catch (_) {}
        this.parked = null;
      }
      st.audio = audio; st.params = params;
      this.active = { st: st, audio: audio, root: root, params: params, forceDestroy: forceDestroy };
      this._islandStateLast = "";
      this.syncIsland();
      this.updateBubble();
    },

    // 在 music.js 原 destroy() 开头调用：返回 true 表示已转后台播放（不暂停、不销毁）
    interceptDestroy: function (st, root) {
      if (!bgEnabled() || this.suppressPark || st.destroyed) return false;
      var rec = (this.active && this.active.st === st) ? this.active : null;
      if (!rec && !this.isParked(st)) return false;
      if (this.parked && this.parked.st === st) return true; // 已 park

      var wasInVideoBeforeMove = this.videoMode || this.isVideoContext();
      var wasAudPlaying = !!(rec && rec.audio && !rec.audio.paused && !(st && st.userPaused));
      st.__bgParking = true;
      setTimeout(function () { try { st.__bgParking = false; } catch (_) {} }, 180);
      var box = this.ensureParkBox();
      var srcRoot = (rec && rec.root) || root;
      // 关键修复：绝不把 id="page" 的 root 容器本身搬进隐藏 parkBox！否则 Router 后续 getElementById("page") 会找到隐藏容器内的旧节点，
      // 把上一层页面和主页都渲染到 left:-12000px 的隐藏盒子里导致全屏空白。只把音乐页子节点移入游离 holder，原 id="page" 留原位供 Router 正常替换。
      var holder = document.createElement("div");
      holder.className = "ym-mb-park-holder";
      holder.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;transform:translateZ(0);pointer-events:none;";
      try { while (srcRoot && srcRoot.firstChild) holder.appendChild(srcRoot.firstChild); } catch (_) {}
      try { box.appendChild(holder); } catch (_) {}
      if (st._watch) { clearInterval(st._watch); st._watch = null; }
      st.__mbParked = true;
      this.parked = { st: st, audio: st.audio, holder: holder, params: (rec && rec.params) || st.params || {}, parkBox: box, forceDestroy: st.__forceDestroy };
      if (st.__setRoot) { try { st.__setRoot(holder); } catch (_) {} }
      this.active = null;
      document.body.classList.remove("music-player-page");
      if (wasInVideoBeforeMove) {
        this.videoMode = true;
        if (!this.wasPlayingBeforeVideo) this.wasPlayingBeforeVideo = wasAudPlaying;
        try { if (this.parked && this.parked.audio) this.parked.audio.pause(); } catch (_) {}
        if (this.parked) this._hookVideoAudio(this.parked.audio);
        this._islandStateLast = "";
        this.syncIsland(true);
        this.hideBubble();
        return true;
      }
      this.syncIsland();
      this.updateBubble();
      var selfPk = this;
      setTimeout(function () {
        try {
          if (selfPk.parked && selfPk.parked.st === st && !selfPk.videoMode && !selfPk.isVideoContext() && bgEnabled() && !st.userPaused && st.audio && st.audio.paused && st.url) {
            var _prk = st.audio.play(); if (_prk && _prk.catch) _prk.catch(function () {});
          }
        } catch (_) {}
      }, 200);
      return true;
    },

    tryReattach: function (newRoot, params) {
      if (!bgEnabled()) return false;
      if (!this.parked && this.active && newRoot && newRoot !== this.active.root) {
        var ap = this.active.params || {};
        var matchA = !!(params && params.resumeSession);
        if (!matchA && params && params.drama && ap.drama) {
          var a1 = String(params.drama.id || params.drama.dramaId || ""), a2 = String(ap.drama.id || ap.drama.dramaId || "");
          if (a1 && a1 === a2) matchA = true;
        }
        if (matchA) {
          var pa = this.active;
          try { if (pa.root) { while (pa.root.firstChild) newRoot.appendChild(pa.root.firstChild); } } catch (_) {}
          pa.root = newRoot;
          this.active.root = newRoot;
          try { newRoot.__isMusicPlayer = true; } catch (_) {}
          try { if (pa.st && pa.st.__setRoot) pa.st.__setRoot(newRoot); } catch (_) {}
          document.body.classList.add("music-player-page");
          if (pa.st && pa.st.userPaused && pa.audio && !pa.audio.paused) { try { pa.audio.pause(); } catch (_) {} }
          else if (pa.st && !pa.st.userPaused && !this.videoMode && pa.audio && pa.audio.paused && pa.st.url) { try { pa.audio.play(); } catch (_) {} }
          this.hideBubble();
          this.updateBubble();
          return true;
        }
        return false;
      }
      if (!this.parked) return false;
      var p = this.parked;
      var same = params && params.resumeSession;
      if (!same && params && p.params && p.params.drama && params.drama) {
        var id1 = String(params.drama.id || params.drama.dramaId || "");
        var id2 = String(p.params.drama.id || p.params.drama.dramaId || "");
        if (id1 && id1 === id2 && (params.index == null || Number(params.index) === Number(p.st.index))) same = true;
      }
      if (!same) return false;
      // 视频播放模式下，只允许用户近10秒内主动点击悬浮球/灵动岛发起回音乐页时才打断视频；旧的路由迟到渲染不抢回
      if (this.videoMode) {
        var ots = params && params.__mbOpenTs;
        if (!ots || (Date.now() - ots > 10000)) return false;
        this.exitVideoState();
      }

      try { p.st.__bgParking = true; setTimeout(function () { try { p.st.__bgParking = false; } catch (_) {} }, 180); } catch (_) {}
      try { newRoot.__isMusicPlayer = true; } catch (_) {}
      try { if (p.holder) { while (p.holder.firstChild) newRoot.appendChild(p.holder.firstChild); } } catch (_) {}
      p.st.__mbParked = false;
      this.parked = null;
      this.active = { st: p.st, audio: p.audio, root: newRoot, params: p.params, forceDestroy: p.forceDestroy };
      if (p.st.__setRoot) p.st.__setRoot(newRoot);
      document.body.classList.add("music-player-page");
      this.hideBubble();
      if (p.st && p.st.userPaused && p.audio && !p.audio.paused) { try { p.audio.pause(); } catch (_) {} }
      if (p.st && !p.st.userPaused && !this.videoMode && bgEnabled() && p.audio && p.audio.paused && p.st.url) {
        try { var _prt = p.audio.play(); if (_prt && _prt.catch) _prt.catch(function () {}); } catch (_) {}
      }
      this.syncIsland();
      return true;
    },

    forceStopCurrent: function () {
      this.suppressPark = true;
      try {
        if (this.active && this.active.forceDestroy) this.active.forceDestroy();
        else if (window.__ymMusicSession && window.__ymMusicSession.destroy) window.__ymMusicSession.destroy();
      } catch (_) {}
      try { if (this.parked && this.parked.forceDestroy) this.parked.forceDestroy(); } catch (_) {}
      this.suppressPark = false;
      if (this.parked && this.parked.holder) {
        try { this.parked.holder.innerHTML = ""; } catch (_) {}
      }
      var pbClear = document.getElementById("ym-music-park-box");
      if (pbClear) { try { pbClear.innerHTML = ""; } catch (_) {} }
      this.active = null;
      this.parked = null;
      document.body.classList.remove("music-player-page");
      this._islandStateLast = "";
      this.syncIsland();
      this.hideBubble();
    },

    setBgEnabled: function (on) {
      setVal("musicBgPlay", !!on);
      if (!on) {
        // 关闭后台播放：彻底停掉后台音乐；若正在音乐页则只更新悬浮球/灵动岛不中断当前页面播放
        if (this.parked) {
          this.suppressPark = true;
          try { this.parked.forceDestroy(); } catch (_) {}
          this.suppressPark = false;
          this.parked = null;
          this._islandStateLast = "";
        }
        if (this.videoMode) this.wasPlayingBeforeVideo = false;
      } else if (this.active && this.active.st && !this.active.st.destroyed) {
        // 开启时同步灵动岛
      }
      this.syncIsland();
      this.updateBubble();
      try { MusicBg.syncIsland(true); } catch (_) {}
    },

    // 视频播放上下文判定（不只看 videoMode 缓存，实时结合路由与可见音乐页状态）
    isVideoContext: function () {
      if (this.active) return false;
      try { var mr0 = document.getElementById("main"); if (mr0 && mr0.querySelector(".mp-page")) return false; } catch (_) {}
      try {
        if (typeof Router !== "undefined" && Router.current && Router.current.page === "player") {
          var rc = Router.current;
          if (rc.root && rc.root.__isMusicPlayer === true) return false;
          if (rc.params && (rc.params.mediaKind === "music" || rc.params.mediaKind === "book" || rc.params.resumeSession)) return false;
          return true;
        }
      } catch (_) {}
      return false;
    },

    _videoHookAudio: null,
    _videoHookFn: null,
    _unhookVideoAudio: function () {
      if (this._videoHookAudio && this._videoHookFn) {
        try { this._videoHookAudio.removeEventListener("play", this._videoHookFn); } catch (_) {}
      }
      this._videoHookAudio = null; this._videoHookFn = null;
    },
    _hookVideoAudio: function (audio) {
      this._unhookVideoAudio();
      if (!audio || !audio.addEventListener) return;
      var self = this;
      this._videoHookFn = function () {
        // 视频播放期间任何异步切歌/自动续播尝试都让音乐立即回到暂停
        if (self.videoMode || self.isVideoContext()) {
          try { audio.pause(); } catch (_) {}
        }
      };
      this._videoHookAudio = audio;
      audio.addEventListener("play", this._videoHookFn);
    },

    syncVideoMode: function () {
      var inVideo = this.isVideoContext();
      if (inVideo && !this.videoMode) { this.onVideoEnterSync(); return true; }
      if (!inVideo && this.videoMode) { this.exitVideoState(); return false; }
      if (inVideo && this.videoMode) {
        var s0 = this.cur();
        if (s0 && s0.audio && !s0.audio.paused) { try { s0.audio.pause(); } catch (_) {} }
        this.hideBubble();
        return true;
      }
      return inVideo;
    },

    // 同步立即进入视频播放页（由 music.js wp 与轮询共同调用）
    onVideoEnterSync: function () {
      var s = this.cur();
      if (!this.videoMode) {
        this.videoMode = true;
        var playing = !!(s && s.audio && !s.audio.paused);
        this.wasPlayingBeforeVideo = playing && !(s && s.st && s.st.userPaused);
      }
      if (s && s.st) {
        s.st.__bgParking = true;
        setTimeout(function (stRef) { try { stRef.__bgParking = false; } catch (_) {} }.bind(null, s.st), 250);
      }
      if (this.active && bgEnabled()) {
        this.interceptDestroy(this.active.st, this.active.root);
      }
      var s3 = this.cur();
      if (s3 && s3.audio) {
        if (s3.st) s3.st.__bgParking = true;
        try { s3.audio.pause(); } catch (_) {}
        this._hookVideoAudio(s3.audio);
        if (s3.st) setTimeout(function (stRef) { try { stRef.__bgParking = false; } catch (_) {} }.bind(null, s3.st), 250);
      }
      this.hideBubble();
      this._islandStateLast = "";
      this.syncIsland(true);
    },

    exitVideoState: function () {
      if (!this.videoMode && !this.isVideoContext()) return;
      this.videoMode = false;
      this._unhookVideoAudio();
      var s = this.cur();
      if (this.wasPlayingBeforeVideo && !(s && s.st && s.st.userPaused) && s && s.audio && !this.active) {
        try { var pr = s.audio.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (_) {}
      }
      this.wasPlayingBeforeVideo = false;
      this._islandStateLast = "";
      this.syncIsland(true);
      this.updateBubble();
    },

    openMusicPage: function () {
      var _now = Date.now();
      if (this._lastOpenAt && _now - this._lastOpenAt < 600) return;
      this._lastOpenAt = _now;
      var s = this.cur();
      if (!s) { toastSafe("暂无正在播放的音乐"); return; }
      var params = Object.assign({}, s.params || {}, { resumeSession: true, __mbOpenTs: Date.now(), mediaKind: "music" });
      try {
        if (typeof Router !== "undefined" && Router.push) Router.push("player", params);
      } catch (_) {}
      setTimeout(function () { MusicBg.updateBubble(); }, 120);
    },

    songInfo: function () {
      var s = this.cur();
      if (!s || !s.st) return { title: "", sub: "", playing: false, cover: "" };
      var st = s.st, ch = (st.chapters && st.chapters[st.index]) || {};
      var title = ch.title || st.drama && st.drama.title || "正在播放音乐";
      var artist = "";
      try { artist = String((st.drama && st.drama.author) || ""); } catch (_) {}
      if (!artist && st.drama && st.drama.title && st.drama.title !== title) artist = String(st.drama.title);
      var rawCover = ch.cover || ch.pic || (st.drama && (st.drama.cover || st.drama.coverUrl || st.drama.pic)) || "";
      var ref = (st.drama && (st.drama.coverReferer || st.drama.referer)) || "";
      var coverOut = "";
      try { if (rawCover && typeof px === "function") coverOut = px(rawCover, ref); } catch (_) { coverOut = ""; }
      return { title: String(title), sub: artist, playing: !!(s.audio && !s.audio.paused), cover: coverOut || rawCover, rawCover: rawCover, coverReferer: ref };
    },

    syncIsland: function (force) {
      var s = this.cur();
      var inVid = this.videoMode || this.isVideoContext();
      var wantEnabled = bgEnabled() && islandEnabled() && !!s;
      var info = this.songInfo();
      var stJson = JSON.stringify([wantEnabled, inVid, info.title, info.sub, info.playing, info.cover, getSet("musicIslandOffsetY", 0), getSet("musicIslandOffsetX", 0)]);
      if (!force && stJson === this._islandStateLast) return;
      this._islandStateLast = stJson;
      try {
        if (typeof call !== "function") return;
        if (!wantEnabled) {
          call("device.musicIsland", { action: "destroy" }).catch(function () {});
          return;
        }
        call("device.musicIsland", {
          action: inVid ? "videoUpdate" : "update",
          enabled: true,
          tempHidden: inVid,
          title: info.title,
          subtitle: info.sub,
          playing: !inVid && info.playing,
          cover: info.cover || info.rawCover || "",
          coverReferer: info.coverReferer || "",
          offsetY: Number(getSet("musicIslandOffsetY", 0)) || 0,
          offsetX: Number(getSet("musicIslandOffsetX", 0)) || 0
        }).then(function (r) {
          MusicBg._islandState = r || null;
        }).catch(function () {});
      } catch (_) {}
    },

    _islandState: null,
    ensureBubble: function () {
      ensureCss();
      var b = document.getElementById("ymMusicBubble");
      if (b) return b;
      b = document.createElement("div");
      b.id = "ymMusicBubble";
      b.className = "ym-music-bubble";
      b.title = "正在播放 · 点击返回音乐播放（可拖动）";
      b.innerHTML = '<div class="ym-mb-bars"><i></i><i></i><i></i><i></i><i></i></div>';
      document.body.appendChild(b);

      var dragging = false, moved = false, startX = 0, startY = 0, origX = 0, origY = 0;
      function pointOf(ev) {
        if (ev.touches && ev.touches.length) return { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
        return { x: ev.clientX, y: ev.clientY };
      }
      function applyXY(x, y) {
        var w = b.offsetWidth || 60, h = b.offsetHeight || 60;
        var maxX = Math.max(0, (window.innerWidth || 360) - w - 4);
        var maxY = Math.max(0, (window.innerHeight || 640) - h - 4);
        x = Math.max(4, Math.min(maxX, x));
        y = Math.max(8, Math.min(maxY, y));
        b.style.left = x + "px"; b.style.top = y + "px"; b.style.right = "auto"; b.style.bottom = "auto";
        return { x: x, y: y };
      }
      function onStart(ev) {
        dragging = true; moved = false;
        var p = pointOf(ev);
        var r = b.getBoundingClientRect();
        startX = p.x; startY = p.y; origX = r.left; origY = r.top;
        applyXY(origX, origY);
      }
      function onMove(ev) {
        if (!dragging) return;
        var p = pointOf(ev);
        var dx = p.x - startX, dy = p.y - startY;
        if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
        if (moved) {
          ev.preventDefault();
          applyXY(origX + dx, origY + dy);
        }
      }
      function onEnd() {
        if (!dragging) return;
        dragging = false;
        if (moved) {
          var r = b.getBoundingClientRect();
          MusicBg.bubblePos = { x: r.left, y: r.top };
          setVal("musicBubblePos", MusicBg.bubblePos);
        } else if (!window.PointerEvent) {
          MusicBg.openMusicPage();
        }
      }
      if (window.PointerEvent) {
        b.addEventListener("pointerdown", function (e) { try { b.setPointerCapture(e.pointerId); } catch (_) {} onStart(e); });
        b.addEventListener("pointermove", onMove);
        b.addEventListener("pointerup", function (e) { onEnd(e); try { b.releasePointerCapture(e.pointerId); } catch (_) {} });
        b.addEventListener("pointercancel", function () { dragging = false; moved = false; });
      } else {
        b.addEventListener("mousedown", function (e) { e.preventDefault(); onStart(e); });
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onEnd);
      }
      b.addEventListener("click", function (e) {
        e.preventDefault(); e.stopPropagation();
        if (moved) { moved = false; return; }
        MusicBg.openMusicPage();
      });
      window.addEventListener("resize", function () {
        if (MusicBg.bubblePos) applyXY(MusicBg.bubblePos.x, MusicBg.bubblePos.y);
      });
      return b;
    },

    updateBubble: function () {
      var b = document.getElementById("ymMusicBubble") || (bgEnabled() ? this.ensureBubble() : null);
      if (!b) return;
      var inVid = this.videoMode || this.isVideoContext();
      var mainR = document.getElementById("main");
      var onMusicPage = !!this.active || !!(mainR && mainR.querySelector(".mp-page"));
      var show = bgEnabled() && bubbleEnabled() && !inVid && !onMusicPage && !!this.cur();
      b.style.display = show ? "flex" : "none";
      if (show) {
        var s = this.cur();
        var playing = !!(s && s.audio && !s.audio.paused);
        b.classList.toggle("is-paused", !playing);
        if (b.style.left === "" || b.style.right !== "auto") {
          if (this.bubblePos && typeof this.bubblePos.x === "number") {
            var x = this.bubblePos.x, y = this.bubblePos.y;
            b.style.left = x + "px"; b.style.top = y + "px"; b.style.right = "auto"; b.style.bottom = "auto";
          } else {
            b.style.right = "22px"; b.style.bottom = "116px";
          }
        }
      }
    },
    hideBubble: function () {
      var b = document.getElementById("ymMusicBubble");
      if (b) b.style.display = "none";
    }
  };
  window.MusicBg = MusicBg;

  function toastSafe(msg) { try { if (typeof toast === "function") { toast(msg); return; } } catch (_) {} console.log("[MusicBg]", msg); }
  function iconSvg(name) {
    if (name === "close") return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>';
    return "";
  }

  // 音乐设置弹窗（音乐页内与软件「设置-音乐设置」共用）
  window.openMusicSettingsModal = function () {
    ensureCss();
    closeMusicSettingsModal();
    var mask = document.createElement("div");
    mask.className = "ym-mb-modal-mask";
    mask.id = "ymMusicSettingsModal";
    var card = document.createElement("div");
    card.className = "ym-mb-modal-card";
    mask.appendChild(card);
    document.body.appendChild(mask);
    mask.onclick = function (e) { if (e.target === mask) closeMusicSettingsModal(); };

    function row(title, desc, on, onToggle, extraHtml) {
      var r = document.createElement("div");
      r.className = "ym-mb-opt-row";
      r.innerHTML = '<div class="ym-mb-opt-info"><div class="ym-mb-opt-name">' + title + '</div><div class="ym-mb-opt-desc">' + desc + '</div>' + (extraHtml || "") + '</div><button type="button" class="ym-mb-switch' + (on ? " on" : "") + '" aria-checked="' + (on ? "true" : "false") + '"></button>';
      r.querySelector(".ym-mb-switch").onclick = function () { onToggle(!on); closeMusicSettingsModal(); setTimeout(function () { window.openMusicSettingsModal(); }, 20); };
      return r;
    }

    card.innerHTML = '<div class="ym-mb-modal-title"><span>音乐设置</span><button type="button" class="btn btn-sm ym-mb-close" style="padding:4px 8px">' + iconSvg("close") + '</button></div>' +
      '<p class="ym-mb-modal-sub">设置音乐后台播放、右下角悬浮球与安卓灵动岛。设置自动保存并立即生效。</p>';
    card.querySelector(".ym-mb-close").onclick = closeMusicSettingsModal;

    card.appendChild(row("后台播放", "开启后返回或离开音乐播放页面，音乐会继续在后台播放，并在右下角显示可拖动的波浪悬浮球。", bgEnabled(), function (v) { MusicBg.setBgEnabled(v); }));

    card.appendChild(row("音乐悬浮球", "开启后台播放后，在右下角显示正在播放的波浪悬浮球（可自由拖动位置，点击进入音乐播放页面）。", bubbleEnabled(), function (v) { setVal("musicBubble", v); MusicBg.updateBubble(); }));

    // 安卓灵动岛设置（仅在原生桥明确 supported:true 时渲染，避免 TV/桌面显示无效选项）
    var islandBox = document.createElement("div");
    card.appendChild(islandBox);
    function renderIslandOptions(stObj) {
      islandBox.innerHTML = "";
      var on = islandEnabled();
      var permHtml = "";
      if (stObj && stObj.overlayGranted === false) {
        permHtml = '<div style="margin-top:8px;color:var(--primary,#ff4d79);font-size:12px">系统悬浮窗权限未开启：开启后 App 退到后台也能显示灵动岛</div><button type="button" class="ym-mb-perm-btn" id="ym-mb-req-overlay">去开启悬浮窗权限（显示全局灵动岛）</button>';
      }
      var devModel = (stObj && stObj.deviceModel) ? String(stObj.deviceModel).trim() : "";
      if (!devModel && stObj && stObj.manufacturer) devModel = String(stObj.manufacturer).split("·").pop().replace(/[（(].*?[)）]/g, "").trim();
      var iRow = row("顶部灵动岛", devModel || "本机设备", on, function (v) { setVal("musicIsland", v); MusicBg._islandStateLast = ""; MusicBg.syncIsland(true); }, permHtml);
      islandBox.appendChild(iRow);
      var reqBtn = iRow.querySelector("#ym-mb-req-overlay");
      if (reqBtn) reqBtn.onclick = function (ev) { ev.stopPropagation(); try { call("device.musicIsland", { action: "requestOverlayPermission" }).catch(function () {}); } catch (_) {} };
      var offsetRow = document.createElement("div");
      offsetRow.className = "ym-mb-range-row";
      var curOff = Number(getSet("musicIslandOffsetY", 0)) || 0;
      var curOffX = Number(getSet("musicIslandOffsetX", 0)) || 0;
      offsetRow.innerHTML = '<div>顶部对齐微调（自动贴合状态栏挖孔中线；纵向偏移：<b id="ym-mb-off-val">' + curOff + '</b> px）</div><input type="range" id="ym-mb-range-y" min="-20" max="60" step="1" value="' + curOff + '">' +
        '<div style="margin-top:10px">横向偏移（适配非居中挖孔机型：<b id="ym-mb-off-x-val">' + curOffX + '</b> px）</div><input type="range" id="ym-mb-range-x" min="-100" max="100" step="2" value="' + curOffX + '">';
      var rangeY = offsetRow.querySelector("#ym-mb-range-y");
      var rangeX = offsetRow.querySelector("#ym-mb-range-x");
      rangeY.oninput = function () { offsetRow.querySelector("#ym-mb-off-val").textContent = rangeY.value; setVal("musicIslandOffsetY", Number(rangeY.value) || 0); MusicBg._islandStateLast = ""; MusicBg.syncIsland(true); };
      rangeX.oninput = function () { offsetRow.querySelector("#ym-mb-off-x-val").textContent = rangeX.value; setVal("musicIslandOffsetX", Number(rangeX.value) || 0); MusicBg._islandStateLast = ""; MusicBg.syncIsland(true); };
      islandBox.appendChild(offsetRow);
    }
    try {
      if (typeof call === "function") {
        call("device.musicIsland", { action: "query" }).then(function (stObj) {
          if (stObj && stObj.supported) renderIslandOptions(stObj);
        }).catch(function () {});
      }
    } catch (_) {}

    // 当前播放状态与快捷返回
    var info = MusicBg.songInfo();
    var nowBar = document.createElement("div");
    nowBar.className = "ym-mb-now-bar";
    nowBar.innerHTML = '<div style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><span style="opacity:.7">当前音乐：</span><b>' + escapeHtml(info.title || "暂无播放中的音乐") + '</b></div>';
    if (MusicBg.cur()) {
      var goBtn = document.createElement("button");
      goBtn.type = "button"; goBtn.textContent = "回到音乐播放";
      goBtn.onclick = function () { closeMusicSettingsModal(); MusicBg.openMusicPage(); };
      nowBar.appendChild(goBtn);
    }
    card.appendChild(nowBar);

    if (bgEnabled() && MusicBg.cur()) {
      var stopBtn = document.createElement("button");
      stopBtn.type = "button"; stopBtn.className = "btn btn-block"; stopBtn.style.marginTop = "10px";
      stopBtn.textContent = "停止音乐并关闭后台播放";
      stopBtn.onclick = function () { MusicBg.setBgEnabled(false); closeMusicSettingsModal(); };
      card.appendChild(stopBtn);
    }
  };

  function closeMusicSettingsModal() {
    var old = document.getElementById("ymMusicSettingsModal");
    if (old && old.parentNode) old.parentNode.removeChild(old);
  }
  window.__ymCloseMusicSettingsModal = closeMusicSettingsModal;
  window.__ymOpenMusicPage = function () { MusicBg.openMusicPage(); };
  window.__ymToggleMusicPlay = function () {
    var s = MusicBg.cur();
    if (!s || !s.audio) return;
    try {
      if (s.audio.paused) { if (s.st) s.st.userPaused = false; var p = s.audio.play(); if (p && p.catch) p.catch(function () {}); }
      else { if (s.st) s.st.userPaused = true; s.audio.pause(); }
      setTimeout(function () { MusicBg._islandStateLast = ""; MusicBg.syncIsland(true); MusicBg.updateBubble(); }, 120);
    } catch (_) {}
  };

  function escapeHtml(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  // 返回键优先关闭音乐设置弹窗
  try {
    if (typeof window.handleBack === "function" && !window.handleBack.__ymMbWrapped) {
      var origHb = window.handleBack;
      var wrapHb = function () {
        if (document.getElementById("ymMusicSettingsModal")) { closeMusicSettingsModal(); return; }
        return origHb.apply(this, arguments);
      };
      wrapHb.__ymMbWrapped = true;
      window.handleBack = wrapHb;
      try { if (typeof handleBack === "function") handleBack = wrapHb; } catch (_) {}
    }
  } catch (_) {}

  // 状态轮询（视频页互斥兜底、灵动岛歌词进度同步、悬浮球动画状态同步）
  setInterval(function () {
    try {
      MusicBg.syncVideoMode();
      MusicBg.updateBubble();
      MusicBg.syncIsland(false);
    } catch (_) {}
  }, 300);

  // 手机音频焦点/系统暂停恢复时同步灵动岛状态
  document.addEventListener("visibilitychange", function () { setTimeout(function () { MusicBg._islandStateLast = ""; MusicBg.syncIsland(true); MusicBg.updateBubble(); }, 300); });
})();
