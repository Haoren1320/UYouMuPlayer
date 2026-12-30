/* UYouMu MediaKind: music / audiobook auto-detection, dedicated detail & music player */
(function () {
  if (window.MediaKind) return;

  var AUDIO_RE = /\.(mp3|flac|m4a|aac|ogg|wav|ape|opus)(?:[?#]|$)/i;
  var BOOK_RE = /(听书|有声|评书|相声|小品|广播剧|有声小说|有声书|故事会|播客|朗读|电台|说书)/;
  var MUSIC_RE = /(音乐|歌曲|歌手|音乐专辑|歌单|曲库|乐库|华语|流行|民谣|摇滚|说唱|嘻哈|古风歌|儿歌|戏曲|轻音乐|纯音乐|热歌|单曲|专辑|R&B|R＆B|BGM|bgm|music|song|playlist)/i;
  var VIDEO_HARD_RE = /(电影|电视剧|电视剧|剧集|动漫|动画|综艺|纪录片|短剧|少儿|体育|资讯|影视)/;

  function isAudioUrl(u) { return typeof u === "string" && AUDIO_RE.test(u); }

  function textOfFields(obj) {
    if (!obj || typeof obj !== "object") return "";
    var keys = ["typeName", "type_name", "typename", "type", "categoryName", "category_name", "className", "class_name", "vodClass", "channelName", "mediaType", "kind", "contentType", "bizType"];
    var out = [];
    for (var i = 0; i < keys.length; i++) {
      var v = obj[keys[i]];
      if (typeof v === "string" && v) out.push(v);
      else if (Array.isArray(v)) out.push(v.join(" "));
    }
    return out.join(" ");
  }

  function detect(params, drama, chapters) {
    params = params || {}; drama = drama || params.drama || {};
    chapters = chapters || params.chapters || [];
    if (params.liveMedia || params.isLive || params.isLiveMedia) return null;
    if (params.mediaKind === "music" || params.mediaKind === "book") return params.mediaKind;
    if (params.mediaType === "music") return "music";
    if (params.mediaType === "audiobook" || params.mediaType === "book" || params.mediaType === "audio_book") return "book";
    var t = textOfFields(params) + " " + textOfFields(drama);
    var tags = drama.tags || drama.tag || drama.genre || [];
    var tagStr = Array.isArray(tags) ? tags.join(" ") : String(tags || "");
    if (BOOK_RE.test(t) || /(有声小说|听书|评书|广播剧|有声书)/.test(tagStr)) return "book";
    var genreTag = tagStr + " " + String(drama.genre || "");
    if (/(音乐|歌曲|歌手|歌单|曲库|专辑|R&B|R＆B)/.test(genreTag) && !VIDEO_HARD_RE.test(t)) return "music";
    // Audio chapter URLs are strong signals
    if (chapters.length) {
      var c0 = chapters[0] || {};
      if (isAudioUrl(c0.url || c0.playUrl || c0.href || c0.src || "")) return MUSIC_RE.test(t) || /(音乐|歌曲)/.test(t) ? "music" : (isAudioUrl(c0.url || c0.playUrl || "") ? "music" : null);
    }
    var remTxt = String(drama.remark || drama.note || drama.status || params.remark || "");
    if (/歌单|曲库/.test(remTxt) || /\d+\s*首/.test(remTxt)) return "music";
    if (MUSIC_RE.test(t)) {
      // Avoid classifying pure video sources with generic tag "音乐" unless stronger music field present
      if (/(音乐|歌曲|歌手|专辑|儿歌|戏曲|轻音乐|纯音乐)/.test(textOfFields(drama) + " " + textOfFields(params))) return "music";
    }
    return null;
  }

  window.MediaKind = { isAudioUrl: isAudioUrl, detect: detect };

  var SVG_ICONS = {
    prev: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h2v14H6zM20 5v14l-11-7z"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg>',
    repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5"/><path d="M4 20L21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/></svg>'
  };
  function msvg(n) { return SVG_ICONS[n] || icon(n); }


  function mediaProxyUrl(raw, media) {
    try {
      if (!raw) return raw;
      if (raw.indexOf("file:") === 0 || raw.indexOf("blob:") === 0 || raw.indexOf("data:") === 0) return raw;
      if (typeof App === "undefined" || !App.proxyBase) return raw;
      var u = new URL(raw, (media && media.url) || undefined);
      if (u.origin === App.proxyBase) return u.href;
      if (!/^https?:$/.test(u.protocol)) return raw;
      var cred = (media && media.credentials) || {};
      var ref = cred.referer || (media && media.referer) || "";
      var headers = Object.assign({}, (media && media.headers) || {});
      if (cred.userAgent || (media && media.userAgent)) headers["User-Agent"] = cred.userAgent || media.userAgent;
      if (cred.cookie || (media && media.cookie)) headers.Cookie = cred.cookie || media.cookie;
      if (cred.origin || (media && media.origin)) headers.Origin = cred.origin || media.origin;
      if (typeof b64url !== "function") return u.href;
      return App.proxyBase + "/p?t=" + encodeURIComponent((App.info && App.info.proxyToken) || "") + "&u=" + b64url(u.href) + (ref ? "&r=" + b64url(ref) : "") + (Object.keys(headers).length ? "&h=" + b64url(JSON.stringify(headers)) : "");
    } catch (_) { return raw; }
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return h > 0 ? h + ":" + p(m) + ":" + p(s) : p(m) + ":" + p(s);
  }

  function parseLrc(text) {
    var lines = [], re = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
    String(text || "").split(/\r?\n/).forEach(function (row) {
      var ms = [], m;
      re.lastIndex = 0;
      while ((m = re.exec(row))) { ms.push(Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(String(m[3]).slice(0, 2)) / 100 : 0)); }
      var txt = row.replace(/\[[^\]]*\]/g, "").trim();
      if (txt) ms.forEach(function (t) { lines.push({ t: t, text: txt }); });
    });
    lines.sort(function (a, b) { return a.t - b.t; });
    return lines;
  }

  var CSS = `
  .md-page { min-height: 100%; padding-bottom: 40px; background: var(--bg); color: var(--text); }
  .md-hero { position: relative; overflow: hidden; padding: 0 20px 24px; text-align: center; background: radial-gradient(circle at 50% 12%, rgba(251,114,153,.26), transparent 68%), linear-gradient(180deg, rgba(251,114,153,.14), transparent 100%); }
  .md-hero-bg { position: absolute; inset: -40px; background-size: cover; background-position: center; filter: blur(46px); opacity: .32; pointer-events: none; }
  .md-topbar { position: relative; z-index: 2; display: flex; align-items: center; gap: 10px; padding: 12px 0 6px; }
  .md-topbar .md-title-top { flex: 1; text-align: left; font-size: 16px; font-weight: 700; }
  .md-disc-wrap { position: relative; z-index: 1; width: min(56vw, 232px); aspect-ratio: 1; margin: 14px auto 20px; border-radius: 26px; box-shadow: 0 22px 50px rgba(20,10,20,.28); overflow: hidden; }
  .md-disc-wrap img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .md-disc-fallback { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; font-size: 58px; font-weight: 900; color: #fff; background: linear-gradient(135deg, #FB7299, #9b59b6); }
  .md-title { position: relative; z-index: 1; font-size: 22px; font-weight: 800; line-height: 1.35; word-break: break-word; }
  .md-sub { position: relative; z-index: 1; margin-top: 8px; color: var(--text2); font-size: 13.5px; }
  .md-pills { position: relative; z-index: 1; display: flex; justify-content: center; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  .md-pills span { padding: 4px 11px; border-radius: 999px; font-size: 11.5px; background: rgba(251,114,153,.12); color: #FB7299; font-weight: 600; }
  .md-actions { position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; gap: 12px; margin-top: 20px; }
  .md-play-main { flex: 1; max-width: 280px; height: 50px; border-radius: 999px; background: linear-gradient(135deg, #FB7299, #F8578B); color: #fff; font-size: 16px; font-weight: 800; display: flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 10px 26px rgba(251,114,153,.34); border: none; cursor: pointer; }
  .md-play-main svg { width: 20px; height: 20px; }
  .md-act-circle { width: 48px; height: 48px; border-radius: 50%; background: var(--surface); border: 1px solid var(--line); color: var(--text); display: flex; align-items: center; justify-content: center; cursor: pointer; flex: none; }
  .md-act-circle.is-fav { color: #FB7299; border-color: rgba(251,114,153,.4); background: rgba(251,114,153,.1); }
  .md-act-circle svg { width: 21px; height: 21px; }
  .md-body { padding: 0 16px; display: flex; flex-direction: column; gap: 14px; }
  .md-card { background: var(--surface); border: 1px solid var(--line); border-radius: 20px; padding: 15px 16px; }
  .md-card-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
  .md-card-head strong { font-size: 16px; font-weight: 800; }
  .md-card-head small { color: var(--muted); font-size: 12px; margin-left: 6px; font-weight: 500; }
  .md-desc { font-size: 13.5px; line-height: 1.75; color: var(--text2); white-space: pre-wrap; word-break: break-word; }
  .md-tool-btn { border: 1px solid var(--line); background: var(--surface2); color: var(--text2); font-size: 12px; padding: 6px 11px; border-radius: 999px; cursor: pointer; }
  .md-search { width: 100%; height: 38px; border-radius: 12px; border: 1px solid var(--line); background: var(--surface2); padding: 0 12px; font-size: 13px; color: var(--text); outline: none; margin-bottom: 10px; box-sizing: border-box; }
  .md-track-list { display: flex; flex-direction: column; gap: 4px; max-height: 480px; overflow-y: auto; }
  .md-track-row { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; padding: 11px 10px; border-radius: 14px; background: transparent; border: 0; color: var(--text); cursor: pointer; }
  .md-track-row:active { background: rgba(251,114,153,.08); }
  .md-track-row.is-playing { background: rgba(251,114,153,.11); }
  .md-track-idx { flex: none; width: 28px; height: 28px; border-radius: 9px; background: var(--surface2); color: var(--text2); font-size: 12px; font-weight: 700; display: flex; align-items: center; justify-content: center; }
  .md-track-row.is-playing .md-track-idx { background: #FB7299; color: #fff; }
  .md-track-name { flex: 1; min-width: 0; font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  /* Music player page */
  .mp-page { position: relative; min-height: 100dvh; display: flex; flex-direction: column; overflow: hidden; background: radial-gradient(ellipse at 50% 0%, rgba(251,114,153,.22), transparent 62%), var(--bg); color: var(--text); user-select: none; }
  .mp-bg-cover { position: absolute; inset: -60px; background-size: cover; background-position: center; filter: blur(70px); opacity: .22; pointer-events: none; }
  .mp-top { position: relative; z-index: 2; display: flex; align-items: center; gap: 10px; padding: 12px 16px 6px; }
  .mp-top-info { flex: 1; min-width: 0; }
  .mp-top-title { font-size: 16px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mp-top-sub { font-size: 11.5px; color: var(--text2); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mp-icon-btn { width: 38px; height: 38px; border-radius: 50%; border: 0; background: rgba(125,135,155,.1); color: var(--text); display: flex; align-items: center; justify-content: center; flex: none; cursor: pointer; }
  .mp-icon-btn svg { width: 19px; height: 19px; }
  .mp-icon-btn.active { color: #FB7299; background: rgba(251,114,153,.14); }
  .mp-center { position: relative; z-index: 2; flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 170px; padding: 8px 22px; }
  .mp-vinyl-wrap { position: relative; width: min(54vw, 236px); aspect-ratio: 1; display: flex; align-items: center; justify-content: center; }
  .mp-vinyl { position: absolute; inset: 0; border-radius: 50%; background: repeating-radial-gradient(circle, #16161b 0px, #23232b 2px, #15151a 4px); box-shadow: 0 22px 50px rgba(0,0,0,.35), 0 0 0 8px rgba(255,255,255,.03); animation: mpSpin 20s linear infinite; animation-play-state: paused; }
  .mp-page.is-playing .mp-vinyl { animation-play-state: running; }
  @keyframes mpSpin { to { transform: rotate(360deg); } }
  .mp-vinyl-cover { position: relative; width: 62%; height: 62%; border-radius: 50%; overflow: hidden; box-shadow: 0 0 0 4px #141419; z-index: 2; cursor: pointer; background: linear-gradient(135deg,#FB7299,#9b59b6); }
  .mp-vinyl-cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .mp-lyric-panel { width: 100%; max-height: 270px; overflow-y: auto; padding: 100px 0; text-align: center; scroll-behavior: smooth; scrollbar-width: none; mask-image: linear-gradient(180deg, transparent, #000 22%, #000 78%, transparent); -webkit-mask-image: linear-gradient(180deg, transparent, #000 22%, #000 78%, transparent); }
  .mp-lyric-panel::-webkit-scrollbar { display: none; }
  .mp-lyric-line { padding: 10px 6px; font-size: 14.5px; color: var(--text3, var(--muted)); opacity: .52; transition: all .28s cubic-bezier(.2,.8,.2,1); cursor: pointer; line-height: 1.4; }
  .mp-lyric-line.active { color: #FB7299; opacity: 1; font-size: 18px; font-weight: 800; transform: scale(1.06) translateY(0); text-shadow: 0 4px 18px rgba(251,114,153,.25); }
  .mp-no-lyric { text-align: center; color: var(--text2); font-size: 13.5px; padding: 20px; }
  .mp-eq { display: inline-flex; align-items: flex-end; gap: 4px; height: 30px; margin-bottom: 12px; }
  .mp-eq i { width: 5px; height: 10px; border-radius: 4px; background: linear-gradient(180deg, #FB7299, #c66be0); animation: mpEq .9s ease-in-out infinite alternate; animation-play-state: paused; opacity: .4; }
  .mp-page.is-playing .mp-eq i { animation-play-state: running; opacity: 1; }
  .mp-eq i:nth-child(2) { animation-delay: -.3s; } .mp-eq i:nth-child(3) { animation-delay: -.6s; } .mp-eq i:nth-child(4) { animation-delay: -.15s; } .mp-eq i:nth-child(5) { animation-delay: -.45s; }
  @keyframes mpEq { from { height: 6px; } to { height: 30px; } }
  .mp-lyric-toggle { position: relative; z-index: 2; margin: 4px auto 0; border: 0; background: rgba(125,135,155,.1); color: var(--text2); font-size: 12px; padding: 6px 14px; border-radius: 999px; cursor: pointer; }
  .mp-bottom { position: relative; z-index: 2; padding: 10px 24px calc(18px + var(--safe-b, 0px)); width: 100%; max-width: 640px; margin: 0 auto; box-sizing: border-box; }
  .mp-mode-info { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: var(--text2); margin-bottom: 6px; }
  .mp-timer-chip { border: 0; background: transparent; color: var(--text2); font-size: 12px; padding: 4px 6px; cursor: pointer; }
  .mp-timer-chip.on { color: #FB7299; font-weight: 700; }
  .mp-wave-wrap { position: relative; width: 100%; height: 66px; touch-action: none; cursor: pointer; }
  .mp-wave-canvas { width: 100%; height: 100%; display: block; }
  .mp-wave-tip { position: absolute; top: -10px; transform: translateX(-50%); background: #1c1c24; color: #fff; font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 8px; pointer-events: none; opacity: 0; transition: opacity .12s; }
  .mp-wave-wrap.dragging .mp-wave-tip { opacity: 1; }
  .mp-times { display: flex; justify-content: space-between; font-size: 11.5px; color: var(--text2); font-variant-numeric: tabular-nums; margin-top: -2px; }
  .mp-controls { display: flex; align-items: center; justify-content: space-between; margin-top: 12px; gap: 6px; }
  .mp-c-btn { border: 0; background: transparent; color: var(--text); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-width: 48px; height: 56px; cursor: pointer; }
  .mp-c-btn svg { width: 25px; height: 25px; }
  .mp-c-btn small { font-size: 10px; color: var(--text2); }
  .mp-c-btn.mode-pink { color: #FB7299; } .mp-c-btn.mode-pink small { color: #FB7299; }
  .mp-c-btn.skip svg { width: 30px; height: 30px; }
  .mp-play-btn { width: 72px; height: 72px; border-radius: 50%; border: 0; background: linear-gradient(135deg, #FB7299, #F8578B); color: #fff; display: flex; align-items: center; justify-content: center; box-shadow: 0 12px 28px rgba(251,114,153,.38); cursor: pointer; flex: none; }
  .mp-play-btn svg { width: 32px; height: 32px; }
  .mp-features { display: grid; grid-template-columns: repeat(4, 1fr); gap: 9px; margin-top: 14px; }
  .mp-feat { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; padding: 10px 4px; border-radius: 16px; border: 1px solid var(--line); background: rgba(125,135,155,.07); color: var(--text); font-size: 11.5px; cursor: pointer; }
  .mp-feat svg { width: 20px; height: 20px; }
  .mp-feat.active { color: #FB7299; border-color: rgba(251,114,153,.35); background: rgba(251,114,153,.1); }
    .md-page { background: var(--bg); }
  .md-hero { position: relative; overflow: hidden; padding: 0 18px 20px; text-align: center; background: radial-gradient(circle at 50% 0%, rgba(251,114,153,.20), transparent 64%), linear-gradient(180deg, rgba(251,114,153,.09), transparent 100%); }
  .md-hero::after { content:""; position:absolute; left:20px; right:20px; bottom:0; height:1px; background:rgba(125,135,155,.12); }
  .md-topbar { padding: 12px 0 4px; margin-bottom: 4px; }
  .md-disc-wrap { width: min(40vw, 168px); margin: 10px auto 16px; border-radius: 18px; box-shadow: 0 18px 38px rgba(251,114,153,.24), 0 4px 12px rgba(0,0,0,.08); border: 3px solid rgba(255,255,255,.7); }
  .md-title { font-size: 20px; font-weight: 800; line-height: 1.35; padding: 0 4px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .md-sub { margin-top: 6px; font-size: 13.5px; color: var(--text2); font-weight: 500; }
  .md-pills { margin-top: 10px; gap: 7px; }
  .md-pills span { padding: 4px 10px; border-radius: 8px; font-size: 11.5px; background: rgba(251,114,153,.11); color: #d9436f; font-weight: 700; }
  html[data-theme="dark"] .md-pills span, html.dark .md-pills span, body.dark .md-pills span { color: #ff8ab0; background: rgba(251,114,153,.2); }
  .md-actions { margin-top: 16px; gap: 10px; }
  .md-play-main { height: 44px; max-width: 230px; font-size: 15px; border-radius: 22px; box-shadow: 0 8px 20px rgba(251,114,153,.28); }
  .md-act-circle { width: 42px; height: 42px; border-radius: 12px; }
  .md-body { padding: 14px 14px 28px; gap: 12px; }
  .md-card { border-radius: 14px; padding: 14px 15px; border: 1px solid rgba(125,135,155,.12); box-shadow: 0 2px 10px rgba(0,0,0,.02); }
  .md-card-head { margin-bottom: 8px; }
  .md-card-head strong { font-size: 15px; }
  .md-desc { font-size: 13px; line-height: 1.7; color: var(--text2); cursor: pointer; }
  .md-desc.clamp { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; white-space: normal; }
  .md-desc-more { border: 0; background: transparent; color: #FB7299; font-size: 12.5px; font-weight: 700; padding: 4px 8px; border-radius: 8px; cursor: pointer; flex: none; }
  .md-desc-more:active { background: rgba(251,114,153,.1); }
  .md-tool-btn { border-radius: 8px; font-size: 12px; padding: 5px 10px; }
  .md-search { border-radius: 10px; height: 36px; margin-bottom: 8px; background: rgba(125,135,155,.07); border-color: transparent; }
  .md-track-list { max-height: 460px; gap: 2px; }
  .md-track-row { border-radius: 10px; padding: 10px 8px; }
  .md-track-idx { width: 26px; height: 26px; border-radius: 7px; font-size: 11.5px; }

`;
  function ensureCss() {
    if (document.getElementById("ym-music-css")) return;
    var s = document.createElement("style"); s.id = "ym-music-css"; s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ---------------- Music / Audiobook Detail Page ---------------- */
  var MusicDetail = {
    mount: function (root, params) {
      ensureCss();
      var self = this;
      var source = params.source, sourceId = params.sourceId || (params.drama && String(params.drama.id || "").replace(new RegExp("^" + source + ":"), "")) || "";
      var kind = MediaKind.detect(params) || "music";
      var isBook = kind === "book";
      var st = { drama: params.drama || {}, chapters: [], fav: false, descOpen: false, reverse: false, q: "", loading: true, playingIdx: -1 };
      root.__ymIsMusicDetail = true;
      root.__resume = function () {
        if (!root.isConnected || root.__alive === false) return;
        drawActions();
        var dd = st.drama || {}, did = dd.id || (source + ":" + sourceId);
        if (did) call("fav.contains", { dramaId: did }).then(function (f) { st.fav = !!f; drawActions(); }).catch(function () {});
      };

      function playAt(idx) {
        Player.open({
          source: source, drama: st.drama, chapters: st.chapters, index: idx || 0,
          mediaKind: kind, title: st.drama.title || st.drama.name
        });
      }

      function toggleFav() {
        var d = st.drama, id = d.id || (source + ":" + sourceId), next = !st.fav;
        call(next ? "fav.add" : "fav.remove", next ? { item: { dramaId: id, source: source, sourceId: sourceId, title: d.title || d.name, cover: d.cover || d.coverUrl || "", coverReferer: d.coverReferer || d.referer || "", sourceName: d.channelName || source, totalEpisode: st.chapters.length, mediaKind: kind } } : { ids: [id] })
          .then(function () { st.fav = next; drawActions(); toast(next ? "已加入收藏" : "已取消收藏"); }).catch(function (e) { toast(e.message); });
      }

      function drawActions() {
        var box = root.querySelector("#md-actions"); if (!box) return;
        box.innerHTML = "";
        var playB = el('<button type="button" class="md-play-main">' + icon("play") + '<span>' + (isBook ? "开始收听" : "立即播放") + '</span></button>');
        playB.onclick = function () { if (st.chapters.length) playAt(0); else toast("暂无可播放内容"); };
        playB.disabled = !st.chapters.length;
        var favB = el('<button type="button" class="md-act-circle' + (st.fav ? " is-fav" : "") + '" title="收藏">' + icon(st.fav ? "heart" : "heartO") + '</button>');
        favB.onclick = toggleFav;
        var cacheB = el('<button type="button" class="md-act-circle" title="缓存">' + icon("download") + '</button>');
        cacheB.onclick = function () {
          if (!st.chapters.length) return toast("暂无可缓存内容");
          if (typeof cacheEpisodeSheet === "function") cacheEpisodeSheet(source, st.drama, st.chapters, 0);
          else toast("请在播放器内选择缓存");
        };
        box.appendChild(playB); box.appendChild(favB); box.appendChild(cacheB);
      }

      function drawTracks() {
        var host = root.querySelector("#md-tracks"); if (!host) return;
        var rows = st.chapters.map(function (c, i) { return { c: c, i: i }; });
        if (st.q) { var q = st.q.toLowerCase(); rows = rows.filter(function (r) { return String(r.c.title || ("第" + (r.i + 1) + "集")).toLowerCase().indexOf(q) >= 0; }); }
        if (st.reverse) rows.reverse();
        if (!rows.length) { host.innerHTML = '<div style="padding:20px;text-align:center;color:var(--muted);font-size:13px">未找到匹配内容</div>'; return; }
        host.innerHTML = "";
        rows.slice(0, 1000).forEach(function (r) {
          var b = el('<button type="button" class="md-track-row' + (r.i === st.playingIdx ? " is-playing" : "") + '"><span class="md-track-idx">' + (r.i + 1) + '</span><span class="md-track-name">' + esc(r.c.title || (isBook ? "第" + (r.i + 1) + "集" : "第" + (r.i + 1) + "首")) + '</span></button>');
          b.onclick = function () { st.playingIdx = r.i; playAt(r.i); };
          host.appendChild(b);
        });
      }

      function render() {
        var d = st.drama || {}, cover = d.cover || d.coverUrl || d.pic || "";
        var heroTitle = String(d.title || d.name || "音乐详情");
        var _pa = window.ymExtractArtistAlbum ? window.ymExtractArtistAlbum(d, isBook ? "有声主播" : "") : { artist: String(d.author || d.artist || "未知歌手"), album: "" };
        var artist = _pa.artist;
        var subRaw = String(artist || d.subtitle || "").trim();
        var subTxt = (subRaw && subRaw !== heroTitle.trim()) ? subRaw : (isBook ? "有声听书 · 精选内容" : "优幕音乐 · 精选曲库");
        var descTxt = String((window.ymCleanMeta ? ymCleanMeta(d.desc || d.intro || d.summary) : (d.desc || d.intro || d.summary)) || "暂无简介");
        if (descTxt.trim() === heroTitle.trim()) descTxt = "暂无简介";
        root.innerHTML = '<div class="md-page">' +
          '<div class="md-hero">' +
            (cover ? '<div class="md-hero-bg" style="background-image:url(\'' + esc(px(cover, d.coverReferer || "")) + '\');opacity:.18"></div>' : '') +
            '<div class="md-topbar"><button type="button" class="icon-btn" id="md-back">' + icon("back") + '</button><span class="md-title-top">' + (isBook ? "听书详情" : "音乐详情") + '</span></div>' +
            '<div class="md-disc-wrap" id="md-cover"></div>' +
            '<div class="md-title">' + esc(heroTitle) + '</div>' +
            '<div class="md-sub">' + esc(subTxt) + '</div>' +
            '<div class="md-pills">' + (_pa.album ? '<span>专辑：' + esc(_pa.album) + '</span>' : '') + (d.year || d.onlineDate ? '<span>' + esc(d.year || String(d.onlineDate).slice(0, 4)) + '</span>' : '') + (d.area || d.country ? '<span>' + esc(d.area || d.country) + '</span>' : '') + '<span>' + (isBook ? "共 " : "") + (st.loading ? "…" : st.chapters.length) + (isBook ? " 集" : " 首曲目") + '</span><span>' + (isBook ? "有声听书" : "音乐") + '</span></div>' +
            '<div class="md-actions" id="md-actions"></div>' +
          '</div>' +
          '<div class="md-body">' +
            '<div class="md-card"><div class="md-card-head"><strong>简介</strong><button type="button" class="md-desc-more" id="md-desc-more">' + (st.descOpen ? "收起" : "展开全部") + '</button></div><div class="md-desc' + (st.descOpen ? "" : " clamp") + '" id="md-desc-body" title="点击展开 / 收起">' + esc(descTxt) + '</div></div>' +
            '<div class="md-card">' +
              '<div class="md-card-head"><div><strong>' + (isBook ? "剧集选集" : "曲目列表") + '</strong><small id="md-count"></small></div><button type="button" class="md-tool-btn" id="md-rev">' + (st.reverse ? "正序" : "倒序") + '</button></div>' +
              '<input class="md-search" type="search" placeholder="搜索' + (isBook ? "集名" : "曲名") + '…" value="' + esc(st.q) + '">' +
              '<div class="md-track-list" id="md-tracks"></div>' +
            '</div>' +
          '</div></div>';
        var cov = root.querySelector("#md-cover");
        if (cover) { var im = document.createElement("img"); im.src = px(cover, d.coverReferer || ""); im.alt = ""; im.referrerPolicy = "no-referrer"; cov.appendChild(im); }
        else cov.innerHTML = '<div class="md-disc-fallback">' + esc(String(heroTitle).slice(0, 1)) + '</div>';
        root.querySelector("#md-back").onclick = function () { Router.back(); };
        root.querySelector("#md-rev").onclick = function () { st.reverse = !st.reverse; render(); };
        function toggleDesc() {
          st.descOpen = !st.descOpen;
          var b = root.querySelector("#md-desc-body"), btn = root.querySelector("#md-desc-more");
          if (b) b.classList.toggle("clamp", !st.descOpen);
          if (btn) btn.textContent = st.descOpen ? "收起" : "展开全部";
        }
        root.querySelector("#md-desc-more").onclick = function (e) { e.stopPropagation(); toggleDesc(); };
        root.querySelector("#md-desc-body").onclick = function () { toggleDesc(); };
        var si = root.querySelector(".md-search");
        si.oninput = function () { st.q = si.value; drawTracks(); };
        root.querySelector("#md-count").textContent = "共 " + st.chapters.length + (isBook ? " 集" : " 首");
        drawActions();
        drawTracks();
      }

      render();
      root.querySelector("#md-tracks").innerHTML = '<div style="padding:24px;text-align:center"><div class="spinner"></div></div>';

      window.__ymMusicDetailSeq = (window.__ymMusicDetailSeq || 0) + 1; var myDetailSeq = window.__ymMusicDetailSeq;
      var preP = params.__preloaded ? Promise.resolve(params.__preloaded) : call("source.detail", { source: source, sourceId: sourceId, title: (params.drama && (params.drama.title || params.drama.name)) || params.title || "" });
      root.__onDetailLoaded = null;
      preP
        .then(function (res) {
          if (myDetailSeq !== (window.__ymMusicDetailSeq || 0) || !root.isConnected || root.__alive === false) return;
          res = res || {};
          var d = Object.assign({}, st.drama, (window.CacheHub ? CacheHub.nonEmptyFields(res.drama || {}) : (res.drama || {})));
          // Fallback to video detail if backend clearly says video and no audio chapter urls
          var dt = String(d.typeName || d.type_name || d.typename || d.className || "");
          var audioChap = (res.chapters || []).some(function (c) { return isAudioUrl(c.url || c.playUrl || ""); });
          if (!audioChap && !MediaKind.detect({ typeName: dt }) && VIDEO_HARD_RE.test(dt)) {
            if (window.__ymVideoDetail) { window.__ymVideoDetail(root, params); return; }
          }
          if (MediaKind.detect({ typeName: dt, channelName: d.channelName, categoryName: d.categoryName }, d, st.chapters) === "book") { kind = "book"; isBook = true; }
          st.drama = d;
          st.chapters = (Array.isArray(res.chapters) && res.chapters.length) ? res.chapters : (st.chapters && st.chapters.length ? st.chapters : (params.chapters || []));
          if (!st.drama.mediaKind) st.drama.mediaKind = kind === "book" ? "book" : "music";
          st.loading = false;
          render();
          if (params.__autoPlayOnLoad && !params.__autoPlayConsumed && st.chapters.length) {
            params.__autoPlayConsumed = true; params.__autoPlayOnLoad = false;
            setTimeout(function () { if (root.isConnected && root.__alive !== false) playAt(st.playingIdx >= 0 ? st.playingIdx : 0); }, 90);
          }
          if (d.id) call("fav.contains", { dramaId: d.id }).then(function (f) { st.fav = !!f; drawActions(); }).catch(function () {});
        })
        .catch(function (e) {
          if (!root.isConnected || root.__alive === false) return;
          root.querySelector("#md-tracks").innerHTML = "";
          root.querySelector("#md-tracks").appendChild(errorView("加载失败：" + e.message, function () { MusicDetail.mount(root, params); }));
        });
    }
  };
  window.MusicDetail = MusicDetail;

  /* ---------------- Music / Audiobook Player ---------------- */
  var MusicPlayer = {
    mount: function (root, params) {
      ensureCss();
      var self = this;
      var kind = MediaKind.detect(params) || "music";
      var isBook = kind === "book";
      var st = {
        source: params.source, drama: params.drama || {}, chapters: params.chapters || [],
        index: Math.max(0, Math.min((params.chapters || []).length - 1, params.index || 0)),
        mode: "list", media: null, url: "", fav: false, playing: false, destroyed: false,
        view: "cover", lyrics: [], lyricIdx: -1, cur: 0, dur: 0, req: 0,
        timerAt: 0, dragging: false, amp: 0.25, phase: 0,
        offlineMap: params.offlineMap || null, urlCache: {}, loading: false, loadStage: "", _lastStepAt: 0, _pfBusy: false
      };
      if (!st.chapters.length) {
        root.innerHTML = emptyView("暂无可播放曲目", "music", '<button class="btn" id="mpb">返回</button>');
        root.querySelector("#mpb").onclick = function () { Router.back(); };
        return;
      }

      var audio = new Audio();
      audio.preload = "auto";
      Player.active = false; // avoid video Player.destroy being called on route change

      function chapter() { return st.chapters[st.index] || {}; }
      function title() { return chapter().title || ((isBook ? "第" : "第") + (st.index + 1) + (isBook ? "集" : "首")); }
      function artist() { return window.ymExtractArtistAlbum ? window.ymExtractArtistAlbum(st.drama, st.drama.title || "").artist : String(st.drama.author || ""); }
      function coverUrl() { var c = chapter().cover || st.drama.cover || st.drama.coverUrl || st.drama.pic || ""; return c ? px(c, st.drama.coverReferer || "") : ""; }
      function dramaId() { return st.drama.id || (st.source + ":" + (st.drama.sourceId || "")); }

      root.innerHTML = '<div class="mp-page" id="mp-page">' +
        '<div class="mp-bg-cover" id="mp-bgc"></div>' +
        '<div class="mp-top">' +
          '<button type="button" class="mp-icon-btn" id="mp-back">' + icon("back") + '</button>' +
          '<div class="mp-top-info"><div class="mp-top-title" id="mp-title"></div><div class="mp-top-sub" id="mp-sub"></div></div>' +
          '<button type="button" class="mp-icon-btn" id="mp-fav-top" title="收藏">' + icon("heartO") + '</button>' +
          '<button type="button" class="mp-icon-btn" id="mp-cast-top" title="投屏">' + icon("monitor") + '</button>' +
          '<button type="button" class="mp-icon-btn" id="mp-music-settings-top" title="音乐设置" style="width:auto;padding:0 10px;font-size:13px;font-weight:700">设置</button>' +
        '</div>' +
        '<div class="mp-center">' +
          '<div class="mp-vinyl-wrap" id="mp-cover-view"><div class="mp-vinyl"></div><div class="mp-vinyl-cover" id="mp-vc" title="点击切换歌词"></div><div class="mp-load-veil" id="mp-load-veil"><div class="mp-load-ring"><div class="mp-load-eq"><i></i><i></i><i></i><i></i><i></i></div></div></div></div>' +
          '<div class="mp-lyric-panel" id="mp-lyric-view" style="display:none"></div>' +
        '</div>' +
        '<button type="button" class="mp-lyric-toggle" id="mp-view-toggle">显示歌词</button>' +
        '<div class="mp-bottom">' +
          '<div class="mp-mode-info"><span id="mp-status">准备中</span><button type="button" class="mp-timer-chip" id="mp-timer">定时关闭</button></div><div class="mp-load-bar" id="mp-load-bar"><i></i></div>' +
          '<div class="mp-wave-wrap" id="mp-wave"><canvas class="mp-wave-canvas" id="mp-canvas"></canvas><div class="mp-wave-tip" id="mp-wtip">00:00</div></div>' +
          '<div class="mp-times"><span id="mp-cur">00:00</span><span id="mp-dur">00:00</span></div>' +
          '<div class="mp-controls">' +
            '<button type="button" class="mp-c-btn mode-pink" id="mp-mode">' + mpModeIcon("list") + '<small id="mp-mode-txt">顺序播放</small></button>' +
            '<button type="button" class="mp-c-btn skip" id="mp-prev" title="上一首">' + msvg('prev') + '</button>' +
            '<button type="button" class="mp-play-btn" id="mp-play">' + icon("play") + '</button>' +
            '<button type="button" class="mp-c-btn skip" id="mp-next" title="下一首">' + msvg('next') + '</button>' +
            '<button type="button" class="mp-c-btn" id="mp-list">' + icon("list") + '<small>选集</small></button>' +
          '</div>' +
          '<div class="mp-features">' +
            '<button type="button" class="mp-feat" id="mp-fav-feat">' + icon("heartO") + '<span>收藏</span></button>' +
            '<button type="button" class="mp-feat" id="mp-cast-feat">' + icon("monitor") + '<span>投屏</span></button>' +
            '<button type="button" class="mp-feat" id="mp-cache-feat">' + icon("download") + '<span>缓存</span></button>' +
            '<button type="button" class="mp-feat" id="mp-seek-back">' + icon("timer") + '<span>后退15秒</span></button>' +
          '</div>' +
        '</div>' +
      '</div>';

      var $ = function (s) { return root.querySelector(s); };
      var pageEl = $("#mp-page"), waveWrap = $("#mp-wave"), canvas = $("#mp-canvas"), ctx = canvas.getContext("2d"), tipEl = $("#mp-wtip");

  function mpModeIcon(m) {
        if (m === "one") return '<span style="font-size:11px;font-weight:900;border:1.5px solid currentColor;border-radius:4px;padding:0 3px;line-height:1.1;display:inline-block">1</span>';
        if (m === "shuffle") return msvg("shuffle");
        return msvg("repeat");
      }
      function modeLabel(m) { return m === "one" ? "单曲循环" : (m === "shuffle" ? "随机播放" : "顺序播放"); }

      function drawFav() {
        $("#mp-fav-top").innerHTML = icon(st.fav ? "heart" : "heartO");
        $("#mp-fav-top").classList.toggle("active", st.fav);
        var ff = $("#mp-fav-feat"); ff.classList.toggle("active", st.fav);
        ff.innerHTML = icon(st.fav ? "heart" : "heartO") + '<span>' + (st.fav ? "已收藏" : "收藏") + '</span>';
      }
      function toggleFav() {
        var next = !st.fav, d = st.drama, id = dramaId();
        call(next ? "fav.add" : "fav.remove", next ? { item: { dramaId: id, source: st.source, sourceId: String(d.sourceId || String(id).replace(new RegExp("^" + st.source + ":"), "")), title: d.title || d.name, cover: d.cover || d.coverUrl || "", coverReferer: d.coverReferer || "", sourceName: d.channelName || st.source, totalEpisode: st.chapters.length, mediaKind: kind } } : { ids: [id] })
          .then(function () { st.fav = next; drawFav(); toast(next ? "已收藏" : "已取消收藏"); }).catch(function (e) { toast(e.message); });
      }

      function openCast() {
        if (!window.Cast || !st.media) { toast("曲目解析完成后可投屏"); return; }
        Cast.open({ source: st.source, drama: st.drama, chapters: st.chapters, index: st.index, media: st.media, pauseLocal: function () { audio.pause(); } });
      }

      function drawLyrics() {
        var lv = $("#mp-lyric-view");
        if (!st.lyrics.length) {
          lv.innerHTML = '<div class="mp-no-lyric"><div class="mp-eq"><i></i><i></i><i></i><i></i><i></i></div><div>暂无歌词 · 纯享动听</div></div>';
          return;
        }
        lv.innerHTML = st.lyrics.map(function (l, i) { return '<div class="mp-lyric-line' + (i === st.lyricIdx ? " active" : "") + '" data-i="' + i + '">' + esc(l.text) + '</div>'; }).join("");
        Array.prototype.forEach.call(lv.children, function (node, i) {
          node.onclick = function () { if (st.lyrics[i]) { audio.currentTime = st.lyrics[i].t + 0.01; updateLyric(st.lyrics[i].t); } };
        });
        if (st.lyricIdx >= 0) scrollLyric();
      }
      function scrollLyric() {
        var lv = $("#mp-lyric-view"), act = lv && lv.children[st.lyricIdx];
        if (lv && act) { lv.scrollTop = Math.max(0, act.offsetTop - lv.clientHeight / 2 + act.offsetHeight / 2); }
      }
      function updateLyric(t) {
        if (!st.lyrics.length) return;
        var idx = -1;
        for (var i = 0; i < st.lyrics.length; i++) { if (st.lyrics[i].t <= t + 0.18) idx = i; else break; }
        if (idx !== st.lyricIdx) {
          st.lyricIdx = idx;
          if (st.view === "lyric") drawLyrics();
        }
      }

      function loadLyric(media, chap) {
        st.lyrics = []; st.lyricIdx = -1;
        var inline = (media && (media.lyric || media.lrc)) || chap.lyric || chap.lrc || "";
        if (inline) { st.lyrics = parseLrc(inline); drawLyrics(); return; }
        var lrcUrl = (media && (media.lyricUrl || media.lrcUrl)) || chap.lyricUrl || chap.lrcUrl || "";
        if (!lrcUrl && /^https?:/i.test(media && media.url || "")) {
          lrcUrl = String(media.url).split("?")[0].replace(/\.[^./]+$/, ".lrc");
        }
        if (!lrcUrl) { drawLyrics(); return; }
        fetch(mediaProxyUrl(lrcUrl, media)).then(function (r) { return r.ok ? r.text() : ""; }).then(function (txt) {
          if (st.destroyed || !txt || txt.charAt(0) !== "[" && txt.indexOf("[ti:") < 0) { drawLyrics(); return; }
          st.lyrics = parseLrc(txt); drawLyrics();
        }).catch(function () { if (!st.destroyed) drawLyrics(); });
      }

      function saveProgress() {
        if (st.destroyed || !st.dur || !isFinite(st.dur) || st.dur <= 0) return;
        var pos = st.cur, dur = st.dur, c = chapter(), d = st.drama;
        try {
          var pk = typeof episodeProgressKey === "function" ? episodeProgressKey(st.source, d, c) : (st.source + ":" + dramaId() + ":" + (c.id || st.index));
          call("progress.set", { key: pk, value: { position: pos, duration: dur, episodeIndex: st.index, updatedAt: Date.now(), completed: pos >= dur - 1 } }).catch(function () {});
          call("history.upsert", { item: { dramaId: d.id || dramaId(), source: st.source, sourceId: String(d.sourceId || String(dramaId()).replace(new RegExp("^" + st.source + ":"), "")), title: d.title || d.name, cover: d.cover || d.coverUrl || "", coverReferer: d.coverReferer || "", sourceName: d.channelName || st.source, chapterId: c.id, chapterTitle: c.title, episodeIndex: st.index, position: pos, duration: dur, updatedAt: Date.now(), completed: pos >= dur - 1, mediaKind: kind } }).catch(function () {});
        } catch (_) {}
      }

      function stopHls() {
        if (st._hlsInst) { try { st._hlsInst.destroy(); } catch (_) {} st._hlsInst = null; }
      }
      function clearStartWatchdog() {
        if (st._startTimer) { clearTimeout(st._startTimer); st._startTimer = null; }
      }
      function updateLoadAnim() {
        var veil = $("#mp-load-veil"), bar = $("#mp-load-bar");
        if (veil) veil.classList.toggle("show", !!st.loading);
        if (bar) bar.classList.toggle("show", !!st.loading);
      }
      function chapKeyOf(ch) { return String((ch && (ch.id || ch.chapterUrl || ch.url || ch.playUrl)) || ""); }
      function normResolveObj(r, ch) {
        r = r || {};
        var m = r.variant ? Object.assign({}, r.variant) : Object.assign({}, r);
        var u = (m && m.url) || r.url || (r.variant && r.variant.url) || (typeof extractPluginUrl === "function" ? extractPluginUrl(r) : "") || "";
        if (!u) return null;
        return { url: u, headers: (r.headers || (m && m.headers) || {}), referer: r.referer || (m && m.referer) || "", userAgent: r.userAgent || (m && m.userAgent) || "", type: m.type || r.type || "", isProxy: !!(m.isProxy || r.proxy) };
      }
      function resolveMusicOnce(ch, fastSingleLine) {
        if (!fastSingleLine) {
          return resolveEpisodeMedia(st.source, st.drama, ch, st.index, st.req).then(function (m) {
            if (m && m.url && /^https?:/i.test(m.url)) return m;
            return m;
          });
        }
        // TVBOX fast path: resolve ONLY line 0 first (avoids sequential multi-line spider play() calls)
        return Promise.race([
          call("source.resolve", { source: st.source, dramaId: dramaId(), dramaTitle: st.drama.title || st.drama.name || "", index: st.index + 1, chapter: ch, lineIndex: 0, preferPan: st.preferPan || "" }),
          new Promise(function (_, rej) { setTimeout(function () { rej(new Error("tvbox-resolve-timeout")); }, 26000); })
        ]).then(function (r) {
          var m = normResolveObj(r, ch);
          if (!m) throw new Error("empty resolve");
          return m;
        }).catch(function () {
          return resolveEpisodeMedia(st.source, st.drama, ch, st.index, st.req);
        });
      }
      function playStream(m, my, viaProxyAlready) {
        if (st.destroyed || my !== st.req || !m || !m.url) return;
        st.userPaused = false;
        st.media = m;
        st._fallbackProxyActive = !!(viaProxyAlready || m.isProxy);
        st.url = st._fallbackProxyActive ? mediaProxyUrl(m.url, m) : m.url;
        st.headers = m.headers || {};
        st.referer = m.referer || st.drama.referer || st.drama.baseUrl || "";
        $("#mp-title").textContent = title();
        updateHead(); syncPlayUI();
        audio.crossOrigin = null;
        if (audio.dataset.rk) { try { URL.revokeObjectURL(audio.src); } catch (_) {} delete audio.dataset.rk; }
        try { audio.src = st.url; } catch (_) {}
        var playedP = audio.play();
        if (playedP && playedP.catch) playedP.catch(function () {});
        if (m.isProxy || viaProxyAlready) return;
        setTimeout(function () {
          if (st.destroyed || my !== st.req || !st.url || st.url.indexOf("blob:") === 0) return;
          if (st.userPaused || audio.readyState >= 2 && !audio.paused) return;
          var purl = mediaProxyUrl(m.url, m);
          if (purl && purl !== audio.src) {
            st.loadStage = "正在切换加速通道…"; updateLoadAnim(); syncPlayUI();
            try { st._fallbackProxyActive = true; st.url = purl; audio.src = purl; var p2 = audio.play(); if (p2 && p2.catch) p2.catch(function () {}); } catch (_) {}
          }
        }, 2600);
      }
      function schedulePrefetch() {
        clearTimeout(st._pfTimer);
        st._pfTimer = setTimeout(prefetchNext, 1600);
      }
      function prefetchNext() {
        if (st.destroyed || st._pfBusy || (st.offlineMap)) return;
        if (!st.chapters.length) return;
        var ni = st.index + 1;
        if (ni >= st.chapters.length) return;
        var ch = st.chapters[ni] || {}, key = chapKeyOf(ch) || ("i:" + ni);
        var cached = st.urlCache[key];
        if (cached && Date.now() - cached.time < 180000) return;
        st._pfBusy = true;
        resolveMusicOnce(ch, String(st.source).indexOf("tvbox:") === 0 && st.lineIdx == null)
          .then(function (m) {
            if (m && m.url && /^https?:/i.test(m.url)) st.urlCache[key] = { time: Date.now(), m: m };
          }).catch(function () {}).finally(function () { st._pfBusy = false; });
      }
      function updateMusicCacheBtn() {
        var btn0=$("mp-cache-feat");
        if(st.cached||window.__ymPlayerFromDownloads){if(btn0){btn0.hidden=true;btn0.style.display="none";}return;}
        if(btn0){btn0.hidden=false;btn0.style.display="";}
        if (!window.CacheHub) return;
        CacheHub.list().then(function (list) {
          if (st.destroyed) return;
          var ch = chapter(), t = CacheHub.matchForChapter(list, ch, "music", st.source);
          var btn = $("#mp-cache-feat");
          if (btn) {
            btn.classList.toggle("cached-done", !!(t && t.status === "completed"));
            var sp = btn.querySelector("span"); if (sp) sp.textContent = (t && t.status === "completed") ? "已缓存" : "缓存";
          }
        }).catch(function () {});
      }

      function playIndex(i) {
        if (!st.chapters.length) return;
        st.userPaused = false;
        st._fallbackProxyActive = false;
        i = Math.max(0, Math.min(st.chapters.length - 1, i));
        st.index = i;
        var my = ++st.req;
        var ch = chapter(), chapKey = chapKeyOf(ch) || ("i:" + i);
        st.lyrics = []; st.lyricIdx = -1; st.cur = 0; st.dur = 0;
        drawLyrics(); updateHead();
        $("#mp-cur").textContent = "00:00"; $("#mp-dur").textContent = "00:00";
        updateMusicCacheBtn();

        // 1) Offline cached track -> instant local proxy playback, zero network resolve
        var offUrl = (st.offlineMap && (st.offlineMap[chapKey] || st.offlineMap["i:" + i])) || ch.localUrl || "";
        if (offUrl) {
          st.loading = false; updateLoadAnim();
          st.media = { url: offUrl, offline: true }; st.url = offUrl; st.headers = {}; st.referer = "";
          updateHead(); syncPlayUI();
          try { audio.crossOrigin = null; audio.src = offUrl; var p0 = audio.play(); if (p0 && p0.catch) p0.catch(function () {}); } catch (_) {}
          return;
        }

        // 2) Recently resolved URL cache -> start immediately (instant replay / prev / rapid next)
        var cachedR = st.urlCache[chapKey];
        st.loading = true; st.loadStage = cachedR && (Date.now() - cachedR.time < 180000) ? "正在缓冲音频…" : "正在解析音源…";
        updateLoadAnim(); syncPlayUI();
        if (cachedR && Date.now() - cachedR.time < 180000) {
          st.loadStage = "正在缓冲音频…"; updateLoadAnim(); syncPlayUI();
          playStream(cachedR.m, my, false);
          return;
        }

        var isTv = String(st.source).indexOf("tvbox:") === 0;
        resolveMusicOnce(ch, isTv).then(function (m) {
          if (st.destroyed || my !== st.req) return;
          if (m && m.url && /^https?:/i.test(m.url)) {
            st.urlCache[chapKey] = { time: Date.now(), m: m };
            var keys = Object.keys(st.urlCache); if (keys.length > 30) delete st.urlCache[keys[0]];
          }
          st.loadStage = "正在缓冲音频…"; updateLoadAnim(); syncPlayUI();
          playStream(m, my, false);
        }).catch(function (e) {
          if (st.destroyed || my !== st.req) return;
          st.loading = false; st.media = null; st.url = "";
          updateLoadAnim(); syncPlayUI();
          if (typeof toast === "function") toast("音频解析失败：" + (e && e.message || e));
        });
      }
      function stepNext(auto) {
        if (!auto) { var _n = Date.now(); if (_n - st._lastStepAt < 260) return; st._lastStepAt = _n; }
        if (st.mode === "one" && auto) { st.userPaused = false; audio.currentTime = 0; audio.play(); return; }
        if (st.mode === "shuffle" && st.chapters.length > 1) {
          var n = st.index; while (n === st.index) n = Math.floor(Math.random() * st.chapters.length);
          playIndex(n); return;
        }
        var next = st.index + 1;
        if (next >= st.chapters.length) {
          if (auto) { st.playing = false; syncPlayUI(); saveProgress(); return; }
          next = 0;
        }
        playIndex(next);
      }
      function stepPrev() {
        var _n = Date.now(); if (_n - st._lastStepAt < 260) return; st._lastStepAt = _n;
        if (audio.currentTime > 4) { audio.currentTime = 0; return; }
        playIndex(st.index - 1 < 0 ? st.chapters.length - 1 : st.index - 1);
      }

      function syncPlayUI() {
        pageEl.classList.toggle("is-playing", st.playing);
        $("#mp-play").innerHTML = icon(st.playing ? "pause" : "play");
        if (st.loading) $("#mp-status").innerHTML = '<span class="mp-load-pill">' + esc(st.loadStage || "正在加载音乐…") + '</span>';
        else if (!st.url) $("#mp-status").textContent = "准备中";
        else if (st.playing) $("#mp-status").textContent = kind === "book" ? "有声听书 · 播放中" : "音乐播放 · 播放中";
        else $("#mp-status").textContent = "已暂停";
      }

      function updateHead() {
        $("#mp-title").textContent = title();
        $("#mp-sub").textContent = artist() + " · " + (st.index + 1) + "/" + st.chapters.length;
        var cu = coverUrl(), vc = $("#mp-vc"), bg = $("#mp-bgc");
        vc.innerHTML = cu ? '<img src="' + esc(cu) + '" alt="" referrerpolicy="no-referrer">' : '<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#fff;font-size:40px;font-weight:900">♪</div>';
        bg.style.backgroundImage = cu ? 'url("' + cu.replace(/"/g, "%22") + '")' : "none";
        pageEl.dataset.idx = st.index;
      }

      function setView(v) {
        st.view = v;
        $("#mp-cover-view").style.display = v === "cover" ? "flex" : "none";
        $("#mp-lyric-view").style.display = v === "lyric" ? "block" : "none";
        $("#mp-view-toggle").textContent = v === "cover" ? "显示歌词" : "返回封面";
        $("#mp-view-toggle").classList.toggle("active", v === "lyric");
        if (v === "lyric") drawLyrics();
      }

      function openEpisodes() {
        var body = el('<div class="mp-ep-sheet"></div>');
        var sh = sheet({ title: (isBook ? "选集" : "曲目列表") + "（共 " + st.chapters.length + "）", body: body, forceRight: isDesktop() || document.body.classList.contains("fullscreen-player") });
        st.chapters.forEach(function (c, i) {
          var b = el('<button type="button" class="md-track-row' + (i === st.index ? " is-playing" : "") + '" style="width:100%;border-radius:12px"><span class="md-track-idx">' + (i + 1) + '</span><span class="md-track-name">' + esc(c.title || ("第" + (i + 1) + "首")) + '</span></button>');
          b.onclick = function () { sh.close(); playIndex(i); };
          body.appendChild(b);
        });
        setTimeout(function () { var act = body.querySelector(".is-playing"); if (act && act.scrollIntoView) act.scrollIntoView({ block: "center" }); }, 120);
      }

      // Waveform seek bar animation
      var rafId = 0;
      function drawWave() {
        if (st.destroyed) return;
        var rect = waveWrap.getBoundingClientRect();
        var dpr = Math.min(2, window.devicePixelRatio || 1);
        var w = Math.max(10, Math.floor(rect.width)), h = Math.max(10, Math.floor(rect.height));
        if (canvas.width !== w * dpr || canvas.height !== h * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        var targetAmp = st.playing ? (0.55 + 0.35 * Math.sin(st.phase * 0.7)) : 0.14;
        st.amp += (targetAmp - st.amp) * 0.12;
        if (st.playing) st.phase += 0.11;
        var pct = st.dragging && st._dragPct != null ? st._dragPct : (st.dur > 0 ? Math.min(1, Math.max(0, st.cur / st.dur)) : 0);

        function wavePath(alphaPhase, ampScale, freq) {
          ctx.beginPath();
          var mid = h * 0.52;
          for (var x = 0; x <= w; x += 3) {
            var u = x / w;
            var env = Math.sin(Math.PI * Math.min(1, Math.max(0, (u * 6) % 1)) * 0.2 + 0.8);
            var y = mid + Math.sin(u * Math.PI * freq + st.phase * alphaPhase) * (h * 0.38) * st.amp * ampScale + Math.sin(u * Math.PI * (freq * 2.1) - st.phase * alphaPhase * 1.3) * (h * 0.1) * st.amp;
            if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          for (var x2 = w; x2 >= 0; x2 -= 3) {
            var u2 = x2 / w;
            var y2 = h * 0.52 + Math.sin(u2 * Math.PI * freq + st.phase * alphaPhase + 1.2) * (h * 0.3) * st.amp * ampScale;
            ctx.lineTo(x2, y2);
          }
          ctx.closePath();
        }

        // Unplayed wave
        var gradBg = ctx.createLinearGradient(0, 0, w, 0);
        gradBg.addColorStop(0, "rgba(251,114,153,0.18)"); gradBg.addColorStop(1, "rgba(251,114,153,0.08)");
        ctx.fillStyle = gradBg; wavePath(0.9, 0.9, 14); ctx.fill();

        // Played wave clipped to progress width
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, w * pct, h); ctx.clip();
        var grad = ctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0, "#FB7299"); grad.addColorStop(1, "#C86DD7");
        ctx.fillStyle = grad; wavePath(1.0, 1.0, 13); ctx.fill();
        ctx.restore();

        // Playhead dot
        if (st.dur > 0) {
          ctx.beginPath(); ctx.arc(w * pct, h * 0.5, st.dragging ? 6 : 4, 0, Math.PI * 2);
          ctx.fillStyle = "#FB7299"; ctx.fill();
          ctx.beginPath(); ctx.arc(w * pct, h * 0.5, 2, 0, Math.PI * 2);
          ctx.fillStyle = "#fff"; ctx.fill();
        }
        rafId = requestAnimationFrame(drawWave);
      }
      rafId = requestAnimationFrame(drawWave);

      function seekFromEvent(e) {
        var r = waveWrap.getBoundingClientRect(), p = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
        st._dragPct = p;
        tipEl.style.left = (p * r.width) + "px";
        var dur = st.dur || 0;
        tipEl.textContent = fmtTime(p * dur);
        if (!st.dragging && dur > 0) audio.currentTime = p * dur;
        if (st.dragging && dur > 0) { st.cur = p * dur; $("#mp-cur").textContent = fmtTime(st.cur); }
      }
      waveWrap.addEventListener("pointerdown", function (e) {
        st.dragging = true; try { waveWrap.setPointerCapture(e.pointerId); } catch (_) {}
        waveWrap.classList.add("dragging"); seekFromEvent(e);
      });
      waveWrap.addEventListener("pointermove", function (e) { if (st.dragging) seekFromEvent(e); });
      function endWave(e) {
        if (!st.dragging) return;
        seekFromEvent(e);
        if (st.dur > 0 && st._dragPct != null) audio.currentTime = st._dragPct * st.dur;
        st.dragging = false; st._dragPct = null; waveWrap.classList.remove("dragging");
      }
      waveWrap.addEventListener("pointerup", endWave);
      waveWrap.addEventListener("pointercancel", endWave);

      audio.addEventListener("timeupdate", function () {
        if (st.destroyed || st.dragging) return;
        st.cur = audio.currentTime || 0; st.dur = audio.duration || st.dur || 0;
        $("#mp-cur").textContent = fmtTime(st.cur); $("#mp-dur").textContent = fmtTime(st.dur);
        updateLyric(st.cur);
      });
      audio.addEventListener("loadedmetadata", function () { st.dur = audio.duration || 0; $("#mp-dur").textContent = fmtTime(st.dur); });
      audio.addEventListener("play", function () { st.playing = true; st.userPaused = false; syncPlayUI(); });
      audio.addEventListener("playing", function () { st.loading = false; updateLoadAnim(); syncPlayUI(); schedulePrefetch(); });
      audio.addEventListener("canplay", function () { if (st.loading) { st.loading = false; updateLoadAnim(); syncPlayUI(); } schedulePrefetch(); });
      audio.addEventListener("pause", function () { st.playing = false; if (!st.destroyed && !st.__bgParking && !(window.MusicBg && window.MusicBg.videoMode)) st.userPaused = true; syncPlayUI(); saveProgress(); });
      audio.addEventListener("ended", function () { if (!st.mode || st.mode !== "one") stepNext(true); });
      audio.addEventListener("error", function () {
        if (st.destroyed || !st.url) return;
        if (st.userPaused) { st.loading = false; st.playing = false; updateLoadAnim(); syncPlayUI(); return; }
        if (!st._fallbackProxyActive && st.media && st.media.url) {
          st._fallbackProxyActive = true; st.loadStage = "正在切换加速通道…"; updateLoadAnim(); syncPlayUI();
          try { st.url = mediaProxyUrl(st.media.url, st.media); audio.src = st.url; var pz = audio.play(); if (pz && pz.catch) pz.catch(function () {}); } catch (_) {}
        } else { st.loading = false; st.playing = false; updateLoadAnim(); syncPlayUI(); }
      });

      var saveTick = setInterval(saveProgress, 8000);
      var timerTick = setInterval(function () {
        if (st.timerAt && Date.now() >= st.timerAt) { st.timerAt = 0; $("#mp-timer").classList.remove("on"); $("#mp-timer").textContent = "定时关闭"; audio.pause(); toast("定时时间到，已暂停播放"); }
        else if (st.timerAt) { var left = Math.ceil((st.timerAt - Date.now()) / 60000); $("#mp-timer").textContent = "剩 " + left + " 分钟"; }
      }, 10000);

      function forceDestroy() {
        if (st.destroyed) return;
        saveProgress();
        st.destroyed = true;
        cancelAnimationFrame(rafId); clearInterval(saveTick); clearInterval(timerTick); if (st._watch) clearInterval(st._watch);
        clearStartWatchdog(); stopHls();
        try { audio.pause(); audio.removeAttribute("src"); audio.load(); } catch (_) {}
        root.__handleBack = null;
        document.body.classList.remove("music-player-page");
      }
      function destroy() {
        if (st.destroyed) return;
        if (window.MusicBg && window.MusicBg.interceptDestroy(st, root)) return;
        forceDestroy();
      }
      st.destroy = destroy;
      st.__forceDestroy = forceDestroy;
      st.__setRoot = function (nr) {
        if (nr) root = nr;
        root.__handleBack = function () { destroy(); return false; };
        if (st._watch) clearInterval(st._watch);
        st._watch = setInterval(function () { if (!root.isConnected && !(window.MusicBg && window.MusicBg.isParked(st))) { clearInterval(st._watch); destroy(); } }, 300);
        try { updateHead(); drawLyrics(); syncPlayUI(); } catch (_) {}
      };
      root.__handleBack = function () { destroy(); return false; };
      window.__ymMusicSession = st;
      if (window.MusicBg) window.MusicBg.registerActive(st, audio, root, params, forceDestroy);

      // Wire buttons
      $("#mp-back").onclick = function () { destroy(); Router.back(); };
      $("#mp-play").onclick = function () {
        if (!st.url) { st.userPaused = false; playIndex(st.index); return; }
        if (audio.paused) { st.userPaused = false; var _pp = audio.play(); if (_pp && _pp.catch) _pp.catch(function () {}); } else { st.userPaused = true; audio.pause(); }
      };
      $("#mp-prev").onclick = function () { stepPrev(); };
      $("#mp-next").onclick = function () { stepNext(false); };
      $("#mp-list").onclick = openEpisodes;
      $("#mp-mode").onclick = function () {
        st.mode = st.mode === "list" ? "one" : (st.mode === "one" ? "shuffle" : "list");
        audio.loop = st.mode === "one";
        $("#mp-mode").classList.toggle("mode-pink", true);
        $("#mp-mode").innerHTML = mpModeIcon(st.mode) + '<small id="mp-mode-txt">' + modeLabel(st.mode) + '</small>';
        toast("已切换：" + modeLabel(st.mode), 1200);
      };
      $("#mp-fav-top").onclick = toggleFav; $("#mp-fav-feat").onclick = toggleFav;
      $("#mp-music-settings-top").onclick = function () { if (window.openMusicSettingsModal) window.openMusicSettingsModal(); };
      $("#mp-cast-top").onclick = openCast; $("#mp-cast-feat").onclick = openCast;
      $("#mp-cache-feat").onclick = function () {
        if (typeof cacheEpisodeSheet === "function") cacheEpisodeSheet(st.source, st.drama, st.chapters, st.index);
        else toast("请在设置中开启缓存");
      };
      $("#mp-seek-back").onclick = function () { if (st.dur > 0) audio.currentTime = Math.max(0, audio.currentTime - 15); };
      $("#mp-vc").onclick = function () { setView("lyric"); };
      $("#mp-view-toggle").onclick = function () { setView(st.view === "cover" ? "lyric" : "cover"); };
      $("#mp-timer").onclick = function () {
        var body = el('<div style="display:grid;gap:8px;padding:4px 0"></div>');
        var sh = sheet({ title: "定时关闭", body: body });
        [["不开启定时", 0], ["15 分钟后关闭", 15], ["30 分钟后关闭", 30], ["60 分钟后关闭", 60], ["播完当前这首后停止", -1]].forEach(function (o) {
          var b = el('<button type="button" class="btn btn-block">' + o[0] + '</button>');
          b.onclick = function () {
            if (o[1] === -1) { st.timerAt = 0; audio.addEventListener("ended", function once() { audio.pause(); }, { once: true }); }
            else { st.timerAt = o[1] ? Date.now() + o[1] * 60000 : 0; }
            $("#mp-timer").classList.toggle("on", !!st.timerAt || o[1] === -1);
            $("#mp-timer").textContent = o[1] === -1 ? "单集停止" : (o[1] ? "已设定时" : "定时关闭");
            sh.close(); toast(o[0]);
          };
          body.appendChild(b);
        });
      };

      // Resume from history position if given
      if (params.history && Number(params.history.episodeIndex) === st.index && params.history.position > 5) {
        audio.addEventListener("loadedmetadata", function onceSeek() { try { audio.currentTime = Math.min(audio.duration - 1, Number(params.history.position) || 0); } catch (_) {} }, { once: true });
      }

      call("fav.contains", { dramaId: st.drama.id || dramaId() }).then(function (f) { if (!st.destroyed) { st.fav = !!f; drawFav(); } }).catch(function () {});
      updateHead(); drawLyrics(); syncPlayUI();
      playIndex(st.index);

      // Cleanup when root detached externally (e.g., bottom nav switch / reset)
      st._watch = setInterval(function () { if (!root.isConnected && !(window.MusicBg && window.MusicBg.isParked(st))) { clearInterval(st._watch); destroy(); } }, 300);
    }
  };
  window.MusicPlayer = MusicPlayer;

  // Wrap Pages.detail and Pages.player so all entry points auto-route music / audiobook items
  function installHooks() {
    if (typeof Pages === "undefined") return;
    if (Pages.detail && !Pages.detail.__musicWrapped) {
      window.__ymVideoDetail = Pages.detail;
      var origD = Pages.detail;
      var wd = function (root, params) {
        try {
          var k = MediaKind.detect(params || {});
          if (k) { root.__onDetailLoaded = null; return MusicDetail.mount(root, Object.assign({ mediaKind: k }, params || {})); }
          // Fallback after source.detail resolves (for items whose list summary lacked type/category fields)
          root.__onDetailLoaded = function (res) {
            if (params.__musicSwitched || !root.isConnected) return false;
            var d = (res && res.drama) || {}, chs = (res && res.chapters) || [];
            var mk = MediaKind.detect({ typeName: d.typeName || d.type_name || d.typename || d.className, channelName: d.channelName }, d, chs);
            // Strong audio extension signal on chapters even when category field absent
            if (!mk && chs.length && chs.slice(0, 5).some(function (c) { return MediaKind.isAudioUrl(c.url || c.playUrl || c.href || ""); })) mk = "music";
            if (!mk && window.isMusicDetailLike && window.isMusicDetailLike(res, d, chs)) mk = "music";
            if (mk) {
              params.__musicSwitched = true;
              params.mediaKind = mk;
              MusicDetail.mount(root, Object.assign({}, params, { mediaKind: mk, __preloaded: res }));
              return true;
            }
            return false;
          };
        } catch (_) {}
        return origD(root, params);
      };
      wd.__musicWrapped = true; Pages.detail = wd;
    }
    if (Pages.player && !Pages.player.__musicWrapped) {
      window.__ymVideoPlayerPage = Pages.player;
      var origP = Pages.player;
      var wp = function (root, params) {
        params = params || {};
        try {
          var preK = params.mediaKind === "music" || params.mediaKind === "book" ? params.mediaKind : (params.loadHistory ? ((params.history && (params.history.mediaKind === "music" || params.history.mediaKind === "book")) ? params.history.mediaKind : "") : MediaKind.detect(params));
          var isMusicRoute = !!(preK && !params.forceVideo);
          try { root.__isMusicPlayer = isMusicRoute; } catch (_) {}
          if (isMusicRoute && window.MusicBg && window.MusicBg.tryReattach(root, params)) {
            if (window.MusicBg.exitVideoState) window.MusicBg.exitVideoState();
            return;
          }
          if (isMusicRoute && window.MusicBg) {
            window.MusicBg.forceStopCurrent();
          } else if (!isMusicRoute && window.MusicBg) {
            window.MusicBg.onVideoEnterSync();
          }
          if (window.__ymMusicSession && window.__ymMusicSession.destroy) window.__ymMusicSession.destroy();
          if (params.loadHistory) {
            var h = params.history || {};
            if (h.mediaKind === "music" || h.mediaKind === "book" || MediaKind.detect(h)) {
              root.innerHTML = '<div class="player-page history-loading"><div class="spinner"></div></div>';
              call("source.detail", { source: h.source, sourceId: h.sourceId || String(h.dramaId || "").replace(new RegExp("^" + h.source + ":"), "") }).then(function (res) {
                if (!root.isConnected || root.__alive === false) return;
                var chapters = (res && res.chapters) || [], idx = 0;
                chapters.forEach(function (c, i) { if (String(c.id) === String(h.chapterId)) idx = i; });
                MusicPlayer.mount(root, Object.assign({}, params, { loadHistory: false, mediaKind: h.mediaKind || MediaKind.detect(h), drama: Object.assign({}, params.drama, res && res.drama), chapters: chapters, index: idx, history: h }));
              }).catch(function () { origP(root, params); });
              return;
            }
          }
          var k = params.mediaKind === "music" || params.mediaKind === "book" ? params.mediaKind : MediaKind.detect(params);
          if (k && !params.forceVideo) return MusicPlayer.mount(root, Object.assign({}, params, { mediaKind: k }));
        } catch (err) { console.error("MusicPlayer route error", err); }
        return origP(root, params);
      };
      wp.__musicWrapped = true; Pages.player = wp;
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", installHooks);
  else installHooks();
  setTimeout(installHooks, 0);
  window.addEventListener("load", function () { setTimeout(installHooks, 60); });
  window.installMusicHooks = installHooks;
})();


  try {
    var __mpBodyClassObserver = new MutationObserver(function () {
      var mainRoot = document.getElementById("main"); var on = !!(mainRoot && mainRoot.querySelector(".mp-page"));
      if (document.body) document.body.classList.toggle("music-player-page", on);
    });
    if (document.body) __mpBodyClassObserver.observe(document.body, { childList: true, subtree: true });
  } catch (_) {}
