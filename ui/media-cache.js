/* UYouMuPlayer r28: metadata cleaner, unified media cache hub & Windows TVBOX helper (non-protected UI layer) */
(function () {
  "use strict";
  if (window.CacheHub && window.ymExtractArtistAlbum && window.WinTvbox) return;

  function ensureCss() {
    if (document.getElementById("mcv-style")) return;
    var st = document.createElement("style");
    st.id = "mcv-style";
    st.textContent =
      ".ym-tb-chip-inner{display:inline-flex;align-items:center;justify-content:center;gap:4px;flex-wrap:wrap;max-width:100%}" +
      ".ym-tb-tag{font-style:normal;font-size:9px;line-height:1;padding:2px 4px;border-radius:5px;font-weight:700;flex-shrink:0}" +
      ".ym-tb-tag.native{background:rgba(245,158,11,.16);color:#d97706}" +
      ".ym-tb-tag.gen{background:rgba(16,185,129,.15);color:#059669}" +
      ".win-tvbox-tip{margin:14px auto;max-width:680px;padding:16px 18px;border-radius:16px;background:var(--surface,#fff);border:1px solid rgba(99,102,241,.22);box-shadow:0 8px 28px rgba(15,23,42,.06);text-align:left}" +
      ".win-tvbox-tip-h{display:flex;align-items:center;gap:8px;font-size:14.5px;font-weight:700;color:var(--text);margin-bottom:6px}" +
      ".win-tvbox-tip-h i{font-style:normal;background:rgba(245,158,11,.16);color:#d97706;font-size:10px;padding:3px 6px;border-radius:6px}" +
      ".win-tvbox-tip-p{font-size:12.5px;line-height:1.65;color:var(--text2);margin-bottom:11px}" +
      ".win-tvbox-list{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}" +
      ".win-tvbox-btn{display:inline-flex;align-items:center;gap:6px;padding:8px 13px;border-radius:11px;border:1px solid rgba(16,185,129,.32);background:rgba(16,185,129,.1);color:var(--text);font-size:12.5px;font-weight:600;cursor:pointer}" +
      ".win-tvbox-btn svg{width:16px!important;height:16px!important;flex:0 0 16px!important;max-width:16px!important;flex-shrink:0}" +
    ".win-tvbox-btn span{max-width:250px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}" +
".win-tvbox-btn small{font-size:10.5px;color:#059669;font-weight:500}" +
      ".win-tvbox-btn:hover{background:rgba(16,185,129,.18)}" +
      ".win-tvbox-acts{display:flex;gap:8px;flex-wrap:wrap}" +
      ".mcv-wrap{display:flex;flex-direction:column;gap:10px}" +
      ".mcv-head{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:14px;background:var(--surface2,rgba(128,128,128,.07))}" +
      ".mcv-head img,.mcv-head .mcv-noimg{width:46px;height:60px;border-radius:9px;object-fit:cover;flex-shrink:0;background:linear-gradient(135deg,#f472b6,#818cf8);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:18px}" +
      ".mcv-head-info{min-width:0;flex:1}.mcv-head-info b{display:block;font-size:14px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".mcv-head-info small{display:block;margin-top:4px;font-size:12px;color:var(--text2)}" +
      ".mcv-quick{display:flex;flex-wrap:wrap;gap:7px}" +
      ".mcv-qbtn{border:1px solid var(--border,rgba(128,128,128,.2));background:var(--surface);color:var(--text2);border-radius:9px;padding:5px 11px;font-size:12px;font-weight:600;cursor:pointer}" +
      ".mcv-qbtn.on{border-color:var(--primary,#fb7299);color:var(--primary,#fb7299);background:rgba(251,114,153,.08)}" +
      ".mcv-list{max-height:46vh;overflow-y:auto;border:1px solid var(--border,rgba(128,128,128,.16));border-radius:13px;padding:4px;display:flex;flex-direction:column;gap:2px}" +
      ".mcv-row{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:9px;cursor:pointer}" +
      ".mcv-row:hover{background:var(--surface2)}" +
      ".mcv-row input{width:16px;height:16px;accent-color:var(--primary,#fb7299);flex-shrink:0}" +
      ".mcv-row-t{flex:1;min-width:0;font-size:13px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".mcv-badge{font-size:11px;padding:2px 8px;border-radius:8px;background:var(--surface2);color:var(--text3,var(--muted));flex-shrink:0}" +
      ".mcv-badge.done{background:rgba(16,185,129,.14);color:#059669;font-weight:600}" +
      ".mcv-badge.ing{background:rgba(59,130,246,.14);color:#2563eb;font-weight:600}" +
      ".mcv-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:2px}" +
      ".mcv-goto{border:0;background:none;color:var(--primary,#fb7299);font-size:12.5px;font-weight:600;cursor:pointer;padding:8px 2px}" +
      ".mcv-img-modal{position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.94);display:flex;align-items:center;justify-content:center;flex-direction:column}" +
      ".mcv-img-modal img{max-width:96vw;max-height:84vh;object-fit:contain}" +
      ".mcv-img-cap{color:#eee;font-size:13px;margin-top:12px}" +
      ".mcv-img-close{position:absolute;top:calc(14px + env(safe-area-inset-top,0px));right:16px;background:rgba(255,255,255,.16);color:#fff;border:0;border-radius:20px;padding:8px 15px;font-size:14px;cursor:pointer}" +
      ".mcv-img-nav{position:absolute;top:50%;transform:translateY(-50%);background:rgba(255,255,255,.16);color:#fff;border:0;border-radius:50%;width:44px;height:44px;font-size:22px;cursor:pointer}" +
      /* Music loading animation */
      ".mp-vinyl-wrap{position:relative}" +
      ".mp-load-veil{position:absolute;inset:0;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:6;pointer-events:none;opacity:0;transition:opacity .22s ease;background:radial-gradient(circle,rgba(18,18,26,.52) 0%,rgba(18,18,26,.16) 68%,transparent 100%)}" +
      ".mp-load-veil.show{opacity:1}" +
      ".mp-load-ring{width:76px;height:76px;border-radius:50%;border:3px solid rgba(255,255,255,.24);border-top-color:#fb7299;border-right-color:#fff;animation:mpSpin 1s cubic-bezier(.55,.15,.45,.85) infinite;position:relative}" +
      ".mp-load-eq{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);display:flex;align-items:flex-end;gap:3px;height:26px}" +
      ".mp-load-eq i{display:block;width:4px;height:8px;border-radius:3px;background:#fff;box-shadow:0 0 8px rgba(251,114,153,.8);animation:mpEq 0.85s ease-in-out infinite}" +
      ".mp-load-eq i:nth-child(2){animation-delay:.14s}.mp-load-eq i:nth-child(3){animation-delay:.28s}.mp-load-eq i:nth-child(4){animation-delay:.42s}.mp-load-eq i:nth-child(5){animation-delay:.56s}" +
      ".mp-load-pill{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:20px;background:rgba(251,114,153,.14);color:#fb7299;font-size:11.5px;font-weight:600;animation:mpFadePulse 1.4s ease-in-out infinite}" +
      ".mp-load-bar{height:3px;border-radius:3px;overflow:hidden;background:rgba(251,114,153,.14);margin:4px 0 6px;opacity:0;transition:opacity .2s}" +
      ".mp-load-bar.show{opacity:1}.mp-load-bar i{display:block;height:100%;width:38%;border-radius:3px;background:linear-gradient(90deg,transparent,#fb7299,#818cf8,transparent);animation:mpSlide 1.1s linear infinite}" +
      "@keyframes mpSpin{to{transform:rotate(360deg)}}" +
      "@keyframes mpEq{0%,100%{height:7px}50%{height:24px}}" +
      "@keyframes mpFadePulse{0%,100%{opacity:.72}50%{opacity:1}}" +
      "@keyframes mpSlide{from{transform:translateX(-110%)}to{transform:translateX(310%)}}" +
      /* Source sheet single-instance safety */
      ".src-v6-kid-chip.has-tb-tag{display:inline-flex;align-items:center;justify-content:center;gap:3px}";
    document.head.appendChild(st);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ensureCss);
  else ensureCss();

  /* ---------------- Metadata cleaner (fix TVBOX [a=cr:{...}] tags) ---------------- */
  function cleanTags(str) {
    var s = String(str == null ? "" : str);
    if (s.indexOf("[") < 0) return s;
    s = s.replace(/\[\s*a\s*=[^\]]*\][\s\S]*?\[\s*\/\s*a\s*\]/gi, function (blk) {
      return blk.replace(/^\[\s*a\s*=[^\]]*\]/i, "").replace(/\[\s*\/\s*a\s*\]$/i, "");
    });
    s = s.replace(/\[\s*a\s*=[^\]]*\]|\[\s*\/\s*a\s*\]|\[\s*\/?\s*cr:[^\]]*\]/gi, "");
    return s.replace(/\s{2,}/g, " ").trim();
  }
  window.ymCleanMeta = function (str) { return cleanTags(str); };

  window.ymExtractArtistAlbum = function (d, fallback) {
    d = d || {};
    function parsePart(raw) {
      var s = cleanTags(raw);
      var album = "";
      var m = s.match(/专辑\s*[：:]\s*([\s\S]*)$/);
      if (m) { album = m[1].trim().replace(/^[\/|·\-\s]+|[\/|·\-\s]+$/g, ""); s = s.slice(0, m.index).trim(); }
      s = s.replace(/^(?:艺人|歌手|演唱者|演唱|作者|配音)\s*[：:]\s*/i, "").trim();
      s = s.replace(/^[\/|·\-]+\s*|\s*[\/|·\-]+$/g, "").trim();
      return { artist: s, album: album };
    }
    var pA = parsePart(d.author || d.artist || "");
    var pD = parsePart(d.director || "");
    var artist = pA.artist || "";
    var album = pA.album || "";
    if (!artist || (d.director && /艺人|歌手|专辑/.test(String(d.director)) && d.director.length > artist.length * 2 && String(d.director).indexOf(artist) >= 0)) {
      if (pD.artist) artist = pD.artist;
    }
    if (!album && pD.album) album = pD.album;
    if (!artist) artist = String(fallback || d.artist || d.channelName || "").trim() || "未知歌手";
    artist = cleanTags(artist).slice(0, 120);
    album = cleanTags(album).slice(0, 120);
    return { artist: artist, album: album };
  };

  function nonEmptyFields(obj) {
    var out = {};
    obj = obj || {};
    Object.keys(obj).forEach(function (k) {
      var v = obj[k];
      if (v == null) return;
      if (typeof v === "string" && !v.trim()) return;
      if (Array.isArray(v) && !v.length) return;
      out[k] = v;
    });
    return out;
  }

  function chapterMatchKey(c) {
    c = c || {};
    return String(c.id || c.chapterUrl || c.url || c.contentUrl || "");
  }
  function taskMatchesChapter(t, ch, mediaType) {
    if (!t || !t.chapter || !ch) return false;
    if (mediaType && (t.mediaType || "video") !== mediaType) return false;
    var tc = t.chapter || {};
    var k1 = chapterMatchKey(ch), k2 = chapterMatchKey(tc);
    if (k1 && k2 && k1 === k2) return true;
    if (ch.chapterUrl && tc.chapterUrl && ch.chapterUrl === tc.chapterUrl) return true;
    if (ch.url && tc.url && ch.url === tc.url) return true;
    var t1 = String(ch.title || ch.name || "").trim(), t2 = String(tc.title || tc.name || "").trim();
    if (t1 && t1 === t2) return true;
    return false;
  }

  /* ---------------- Unified Media Cache Hub ---------------- */
  var _listCache = null, _listAt = 0, _inflight = null;
  function fetchList(force) {
    var now = Date.now();
    if (!force && _listCache && now - _listAt < 2500) return Promise.resolve(_listCache);
    if (!force && _inflight) return _inflight;
    _inflight = call("mcache.list").then(function (arr) {
      _listCache = Array.isArray(arr) ? arr : [];
      _listAt = Date.now(); _inflight = null;
      return _listCache;
    }).catch(function (e) { _inflight = null; throw e; });
    return _inflight;
  }

  function findTbPlayLines(source, drama) {
    try {
      if (typeof TvBox === "undefined" || !TvBox.detailCache) return null;
      var srcId = String((drama && (drama.sourceId || drama.id)) || "");
      var keys = Object.keys(TvBox.detailCache);
      var best = null;
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (k.indexOf(source + "|") !== 0) continue;
        var entry = TvBox.detailCache[k];
        if (!entry || !Array.isArray(entry.lines) || !entry.lines.length) continue;
        if (!srcId || k.indexOf(srcId) >= 0) return entry.lines;
        best = entry.lines;
      }
      return best;
    } catch (_) { return null; }
  }

  function buildTvboxExtras(source, drama) {
    var out = { playLines: findTbPlayLines(source, drama) || undefined };
    if (String(source || "").indexOf("tvbox:") !== 0 || typeof tbSourceContext !== "function") return Promise.resolve(out);
    return Promise.resolve(tbSourceContext(source)).then(function (ctx) {
      if (ctx && typeof ctx === "object") {
        // Strip functions/unserializable values just in case
        try { out.tvboxSite = JSON.parse(JSON.stringify(ctx)); } catch (_) {}
      }
      return out;
    }).catch(function () { return out; });
  }

  var TYPE_LABELS = { video: "视频", music: "音乐", novel: "小说", comic: "漫画", image: "图片", book: "音乐" };

  function openPicker(opts) {
    opts = opts || {};
    var mt = String(opts.mediaType || "music").toLowerCase();
    if (mt === "book") mt = "music";
    if (mt === "video") {
      if (typeof cacheEpisodeSheet === "function") cacheEpisodeSheet(opts.source, opts.drama, opts.chapters, opts.index != null ? opts.index : -1, null, opts.collectionId);
      return;
    }
    var unit = mt === "music" ? "首" : mt === "novel" ? "章" : mt === "comic" ? "话" : "张";
    var typeTxt = TYPE_LABELS[mt] || "内容";
    var chapters = (Array.isArray(opts.chapters) ? opts.chapters : []).filter(Boolean);
    var drama = opts.drama || {};
    var dCover = drama.cover || drama.coverUrl || drama.poster || drama.pic || opts.cover || "";
    var dTitle = String(drama.title || drama.name || opts.title || "缓存内容");
    var source = String(opts.source || "");
    var curIdx = Math.max(0, Number(opts.index) || 0);
    if (!chapters.length) { if (typeof toast === "function") toast("暂无可缓存的" + typeTxt + "列表"); return; }
    if (!document.getElementById("mcv-r30-css")) {
      var rst = document.createElement("style"); rst.id = "mcv-r30-css";
      rst.textContent = ".mcv-list.mcv-vlist{display:block!important;height:min(44vh,400px)!important;max-height:none!important;min-height:150px!important;overflow-y:auto!important;overflow-x:hidden!important;padding:4px!important;position:relative!important;touch-action:pan-y!important;overscroll-behavior-y:contain!important;-webkit-overflow-scrolling:touch!important}" +
        ".mcv-list.mcv-vlist .ymv-slot{padding:0!important}.mcv-list.mcv-vlist .mcv-row{height:42px!important;padding:0 10px!important;box-sizing:border-box!important}" +
        ".mcv-row-t{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}";
      document.head.appendChild(rst);
    }
    var N = chapters.length;
    var body = el('<div class="mcv-wrap">' +
      '<div class="mcv-head"><div class="mcv-head-info"><b></b><small></small></div></div>' +
      '<div class="mcv-quick">' +
        '<button type="button" class="mcv-qbtn" data-q="all">全选未缓存</button>' +
        '<button type="button" class="mcv-qbtn" data-q="cur">仅当前这' + unit + '</button>' +
        '<button type="button" class="mcv-qbtn" data-q="next">往后 5 ' + unit + '</button>' +
        '<button type="button" class="mcv-qbtn" data-q="none">清空</button>' +
      '</div>' +
      '<div class="mcv-list mcv-vlist"></div>' +
      '<div class="mcv-foot"><button type="button" class="mcv-goto">前往下载管理</button><button type="button" class="btn btn-primary mcv-submit">开始缓存</button></div>' +
    '</div>');
    var coverWrap = body.querySelector(".mcv-head");
    var cHtml = (typeof window.coverImg === "function") ? window.coverImg(dCover, drama.coverReferer || drama.referer || "", dTitle) : "";
    var hEl = el('<div></div>'); hEl.style.width = "46px"; hEl.style.height = "60px"; hEl.style.flexShrink = "0";
    if (cHtml) { hEl.innerHTML = cHtml; var im = hEl.querySelector("img"); if (im) { im.style.width = "46px"; im.style.height = "60px"; im.style.borderRadius = "9px"; im.style.objectFit = "cover"; } }
    if (!hEl.firstChild) hEl.innerHTML = '<div class="mcv-noimg">' + esc(dTitle.charAt(0) || "媒") + '</div>';
    coverWrap.insertBefore(hEl, coverWrap.firstChild);
    body.querySelector(".mcv-head-info b").textContent = dTitle;
    var listBox = body.querySelector(".mcv-list"), submitBtn = body.querySelector(".mcv-submit"), subEl = body.querySelector(".mcv-head-info small");
    var sh = null;

    // r30: state lives in JS arrays, rows are virtualized -> O(1) DOM no matter how many chapters
    var sel = new Array(N), dis = new Array(N), stat = new Array(N), vl = null;
    for (var i0 = 0; i0 < N; i0++) {
      sel[i0] = N <= 20 ? (i0 < 20) : (i0 >= curIdx && i0 < curIdx + 5);
      dis[i0] = false;
      stat[i0] = { text: "未缓存", cls: "mcv-badge" };
    }

    function keysOf(ch) {
      ch = ch || {};
      var out = [], k = chapterMatchKey(ch);
      if (k) out.push("k:" + k);
      if (ch.chapterUrl) out.push("u:" + ch.chapterUrl);
      if (ch.url) out.push("u:" + ch.url);
      var t = String(ch.title || ch.name || "").trim();
      if (t) out.push("t:" + t);
      return out;
    }

    function applyTasks(tasks) {
      var map = Object.create(null);
      (tasks || []).forEach(function (t) {
        if (!t || !t.chapter) return;
        if ((t.mediaType || "") !== mt || t.source !== source || t.status === "deleted") return;
        var ks = keysOf(t.chapter);
        for (var k = 0; k < ks.length; k++) {
          var prev = map[ks[k]];
          if (!prev || (t.status === "completed" && prev.status !== "completed")) map[ks[k]] = t;
        }
      });
      for (var i = 0; i < N; i++) {
        var ch = chapters[i], matched = null, ks = keysOf(ch);
        for (var j = 0; j < ks.length; j++) {
          var hit = map[ks[j]];
          if (hit && (!matched || (hit.status === "completed" && matched.status !== "completed"))) matched = hit;
        }
        if (matched && matched.status === "completed") { dis[i] = true; sel[i] = false; stat[i] = { text: "已缓存", cls: "mcv-badge done" }; }
        else if (matched && (matched.status === "downloading" || matched.status === "queued")) { dis[i] = true; sel[i] = false; stat[i] = { text: "下载中 " + Math.round(Number(matched.progress) || 0) + "%", cls: "mcv-badge ing" }; }
        else { dis[i] = false; stat[i] = { text: "未缓存", cls: "mcv-badge" }; }
      }
      if (vl) vl.refresh(true);
      updateSummary();
    }

    function updateSummary() {
      var n = 0;
      for (var i = 0; i < N; i++) if (sel[i] && !dis[i]) n++;
      submitBtn.textContent = n ? "开始缓存（" + n + " " + unit + "）" : "请先勾选要缓存的内容";
      subEl.textContent = "共 " + N + " " + unit + " · 已选 " + n + " " + unit;
    }

    if (window.YMVirtualList) {
      vl = YMVirtualList.mount(listBox, {
        rowHeight: 44,
        count: N,
        overscan: 8,
        createItem: function (slot) {
          var row = document.createElement("label"); row.className = "mcv-row";
          row.innerHTML = '<input type="checkbox"><span class="mcv-row-t"></span><span class="mcv-badge"></span>';
          var cb = row.querySelector("input");
          cb.addEventListener("change", function () {
            var idx = slot.__idx;
            if (idx >= 0) { sel[idx] = !!cb.checked && !dis[idx]; if (cb.checked && dis[idx]) cb.checked = false; updateSummary(); }
          });
          row.addEventListener("click", function (e) { e.stopPropagation(); });
          return row;
        },
        renderItem: function (i, row) {
          var ch = chapters[i] || {};
          row.title = ch.title || ch.name || "";
          row.querySelector(".mcv-row-t").textContent = (ch.title || ch.name || ("第" + (i + 1) + unit));
          var cb = row.querySelector("input"), bg = row.querySelector(".mcv-badge");
          cb.checked = !!sel[i] && !dis[i];
          cb.disabled = !!dis[i];
          bg.textContent = stat[i].text; bg.className = stat[i].cls;
        }
      });
    }
    applyTasks(_listCache || []);
    fetchList(true).then(function (t) { if (sh && sh.root && sh.root.isConnected) applyTasks(t); }).catch(function () {});

    body.querySelectorAll(".mcv-qbtn").forEach(function (b) {
      b.onclick = function () {
        var q = b.getAttribute("data-q");
        for (var i = 0; i < N; i++) {
          if (dis[i]) { sel[i] = false; continue; }
          if (q === "all") sel[i] = true;
          else if (q === "cur") sel[i] = i === curIdx;
          else if (q === "next") sel[i] = i >= curIdx && i < curIdx + 5;
          else sel[i] = false;
        }
        if (vl) vl.refresh(true);
        updateSummary();
      };
    });

    submitBtn.onclick = function () {
      var chosen = [];
      for (var i = 0; i < N; i++) if (sel[i] && !dis[i]) chosen.push({ ch: chapters[i], i: i });
      if (!chosen.length) { toast("请勾选要缓存的" + typeTxt); return; }
      submitBtn.disabled = true; submitBtn.textContent = "正在加入队列…";
      buildTvboxExtras(source, drama).then(function (ex) {
        var payload = {
          mediaType: mt, source: source,
          drama: Object.assign({}, drama, {
            id: drama.id || (source + ":" + (drama.sourceId || "")), sourceId: drama.sourceId || drama.id || "",
            title: dTitle, name: dTitle, cover: dCover,
            author: mt === "music" ? window.ymExtractArtistAlbum(drama, "").artist : (drama.author || drama.artist || ""),
            artist: mt === "music" ? window.ymExtractArtistAlbum(drama, "").artist : undefined
          }),
          chapters: chosen.map(function (x) {
            var cc = Object.assign({}, x.ch, { currentEpisode: x.ch.currentEpisode != null ? x.ch.currentEpisode : (x.i + 1) });
            if (mt === "comic" && x.i === curIdx && Array.isArray(opts.images) && opts.images.length) {
              cc.images = opts.images.slice();
              if (opts.referer) cc.referer = opts.referer;
            }
            return cc;
          }),
          startIndex: chosen[0].i
        };
        if (ex.tvboxSite) payload.tvboxSite = ex.tvboxSite;
        if (ex.playLines) payload.playLines = ex.playLines;
        if (opts.referer) payload.referer = opts.referer;
        return call("mcache.add", payload);
      }).then(function (r) {
        _listAt = 0; _listCache = null;
        if (sh) sh.close();
        var msg = "已加入缓存队列：" + (r.added || 0) + " " + unit;
        if (r.skipped) msg += "（跳过已存在 " + r.skipped + "）";
        if (typeof toast === "function") toast(msg, 2600);
        if (typeof opts.onAdded === "function") opts.onAdded(r);
      }).catch(function (e) {
        submitBtn.disabled = false; updateSummary();
        if (typeof toast === "function") toast("加入缓存失败：" + (e && e.message || e));
      });
    };

    sh = sheet({ title: "离线缓存 · " + typeTxt, body: body, center: true });
    body.querySelector(".mcv-goto").onclick = function () { sh.close(); try { Router.push("downloads"); } catch (_) {} };
  }

  function openImageViewer(urls, idx, title) {
    var old = document.getElementById("mcv-img-modal"); if (old) old.remove();
    urls = (urls || []).filter(Boolean);
    if (!urls.length) { toast("没有可查看的图片"); return; }
    idx = Math.max(0, Math.min(urls.length - 1, idx || 0));
    var box = el('<div class="mcv-img-modal" id="mcv-img-modal">' +
      '<button type="button" class="mcv-img-close">关闭</button>' +
      '<button type="button" class="mcv-img-nav" style="left:12px" data-n="p">‹</button>' +
      '<img alt="预览图"><div class="mcv-img-cap"></div>' +
      '<button type="button" class="mcv-img-nav" style="right:12px" data-n="n">›</button>' +
    '</div>');
    var im = box.querySelector("img"), cap = box.querySelector(".mcv-img-cap");
    function draw() {
      im.src = urls[idx];
      cap.textContent = (title ? title + " · " : "") + (idx + 1) + " / " + urls.length;
      box.querySelectorAll(".mcv-img-nav").forEach(function (b) { b.style.display = urls.length > 1 ? "" : "none"; });
    }
    box.querySelector(".mcv-img-close").onclick = function () { box.remove(); };
    box.querySelectorAll(".mcv-img-nav").forEach(function (b) {
      b.onclick = function (e) { e.stopPropagation(); idx = (idx + (b.getAttribute("data-n") === "n" ? 1 : -1) + urls.length) % urls.length; draw(); };
    });
    im.onclick = function (e) { e.stopPropagation(); };
    box.onclick = function () { box.remove(); };
    document.body.appendChild(box); draw();
  }

  function openOfflineTasks(tasks, startIndex, allTasks) {
    tasks = (tasks || []).filter(function (t) { return t.status === "completed"; });
    if (!tasks.length) { toast("该合集暂无已完成的本地缓存"); return; }
    tasks.sort(function (a, b) {
      var ca = a.chapter || {}, cb = b.chapter || {};
      var ia = ca.tvboxEp != null ? Number(ca.tvboxEp) : (ca.currentEpisode != null ? Number(ca.currentEpisode) - 1 : (a.index != null ? Number(a.index) - 1 : 0));
      var ib = cb.tvboxEp != null ? Number(cb.tvboxEp) : (cb.currentEpisode != null ? Number(cb.currentEpisode) - 1 : (b.index != null ? Number(b.index) - 1 : 0));
      if (ia !== ib) return ia - ib;
      return (Number(a.addedAt) || 0) - (Number(b.addedAt) || 0);
    });
    var mt = String(tasks[0].mediaType || "video");
    var first = tasks[0], d0 = first.drama || {};
    var mergedDrama = Object.assign({}, d0, {
      title: first.collectionTitle || d0.title || d0.name || "本地缓存",
      name: first.collectionTitle || d0.name || d0.title || "本地缓存"
    });
    var chapters = tasks.map(function (t, i) {
      var c = Object.assign({}, t.chapter || {}, { offlineTaskId: t.id, localUrl: t.localUrl || "" });
      if (mt !== "music" && mt !== "novel" && !c.offlineCacheId) c.offlineCacheId = t.id;
      if (mt === "music" || mt === "novel" || mt === "comic" || mt === "image") { delete c.offlineCacheId; c._mcTaskId = t.id; }
      if (c.title == null || !c.title) c.title = "第 " + (i + 1) + " 集";
      return c;
    });
    var idx = Math.max(0, Math.min(chapters.length - 1, Number(startIndex) || 0));
    if (mt === "music" || mt === "book") {
      var offlineMap = {};
      tasks.forEach(function (t, i) {
        if (t.localUrl) { offlineMap[chapterMatchKey(chapters[i])] = t.localUrl; offlineMap["i:" + i] = t.localUrl; }
      });
      Player.open({ source: first.source, drama: mergedDrama, chapters: chapters, index: idx, mediaKind: mt === "book" ? "book" : "music", kind: mt === "book" ? "book" : "music", offlineMap: offlineMap, cached: true, offlineOnly: true, fromDownloads: true });
      return;
    }
    if (mt === "novel") {
      if (window.NovelReader && window.NovelReader.open) window.NovelReader.open({ source: first.source, drama: mergedDrama, chapters: chapters, index: idx, offlineOnly: true, fromDownloads: true });
      else toast("阅读器尚未就绪");
      return;
    }
    if (mt === "comic") {
      if (window.ComicReader && window.ComicReader.open) window.ComicReader.open({ source: first.source, drama: mergedDrama, chapters: chapters, index: idx, startPage: 0, referer: first.referer || (d0.coverReferer || ""), offlineOnly: true, fromDownloads: true });
      else toast("阅读器尚未就绪");
      return;
    }
    if (mt === "image") {
      openImageViewer(tasks.map(function (t) { return t.localUrl; }), idx, mergedDrama.title);
      return;
    }
    // DownloadCenter video offline (reuse existing offlineLibraryOptions builder for full session grouping)
    if (allTasks && typeof offlineLibraryOptions === "function") {
      try { Player.open(Object.assign(offlineLibraryOptions(allTasks, first.id), { cached: true, offlineOnly: true, fromDownloads: true })); return; } catch (_) {}
    }
    Player.open({ source: first.source, drama: mergedDrama, chapters: chapters.map(function (c, i) { return Object.assign({}, tasks[i].chapter || c, { offlineCacheId: tasks[i].id }); }), index: idx, cached: true, offlineOnly: true, fromDownloads: true });
  }

  window.CacheHub = {
    list: fetchList,
    refresh: function () { _listAt = 0; _listCache = null; return fetchList(true); },
    matchForChapter: function (tasks, ch, mediaType, source) {
      var hit = null;
      (tasks || []).forEach(function (t) {
        if ((t.mediaType || "video") !== mediaType) return;
        if (source && t.source !== source) return;
        if (taskMatchesChapter(t, ch, mediaType)) {
          if (!hit || (t.status === "completed" && hit.status !== "completed")) hit = t;
        }
      });
      return hit;
    },
    chapterKey: chapterMatchKey,
    openSheet: openPicker,
    openOfflineTasks: openOfflineTasks,
    openImageViewer: openImageViewer,
    nonEmptyFields: nonEmptyFields
  };

  /* ---------------- Windows TVBOX helper (Amns ARM-only vs universal pure-Java sources) ---------------- */
  function isWin() { return window.App && App.platform === "windows"; }

  function siteApi(lid, idx) {
    try {
      var c = window.TvBox && TvBox.configCache && TvBox.configCache[lid];
      var cfg = c && (c.cfg || c);
      var arr = cfg && cfg.sites;
      if (!Array.isArray(arr) || idx == null || idx < 0 || idx >= arr.length) return "";
      return String((arr[idx] && arr[idx].api) || "");
    } catch (_) { return ""; }
  }
  function isAmnsSite(lid, idx) { return /Amns/i.test(siteApi(lid, idx)); }
  function isCfgApi(api) { return /^csp_Config$/i.test(String(api || "")); }
  function isCfgSite(s, lid) { var k = String((s && s.key) || ""); return k === "config" || k === "设置" || isCfgApi(siteApi(lid, s.idx) || s.api); }

  function tagChip(lid, s, btn) {
    if (!isWin() || !btn || !s) return;
    var api = siteApi(lid, s.idx);
    if (!api) return;
    if (btn.querySelector(".ym-tb-tag")) return;
    btn.classList.add("has-tb-tag");
    var tag = el('<span class="ym-tb-tag ' + (/Amns/i.test(api) ? "native" : "gen") + '">' + (/Amns/i.test(api) ? "原生" : "通用") + '</span>');
    btn.appendChild(tag);
    if (/Amns/i.test(api)) btn.title = (s.name || "") + "（原生 ARM 手机线路，Windows x64 无法运行 .so）";
  }

  function warmConfigs(cb) {
    if (!isWin() || !window.TvBox || typeof TvBox.loadConfig !== "function") { if (cb) cb(); return; }
    var links = [];
    try { links = TvBoxStore.load().customLinks || []; } catch (_) {}
    var jobs = links.slice(0, 8).map(function (l) {
      return TvBox.loadConfig(l.id).catch(function () {});
    });
    Promise.all(jobs).then(function () { if (cb) cb(); }).catch(function () { if (cb) cb(); });
  }

  function preferredSite(lid, sites, desiredIdx) {
    if (!sites || !sites.length) return null;
    var want = sites.filter(function (s) { return Number(s.idx) === Number(desiredIdx); })[0] || sites[0];
    if (!isWin()) return want;
    if (!isAmnsSite(lid, want.idx) && siteApi(lid, want.idx)) return want;
    var good = sites.filter(function (s) { return siteApi(lid, s.idx) && !isAmnsSite(lid, s.idx) && !isCfgSite(s, lid); })[0];
    return good || want;
  }

  var _probePromise = null, _probeAt = 0;
  function probeAvailable(excludeSid, force) {
    if (!isWin() || !window.TvBox) return Promise.resolve([]);
    if (!force && _probePromise && Date.now() - _probeAt < 10 * 60 * 1000) return _probePromise;
    var links = [];
    try { links = TvBoxStore.load().customLinks || []; } catch (_) {}
    _probeAt = Date.now();
    _probePromise = Promise.all(links.map(function (l) {
      return TvBox.loadConfig(l.id).then(function (cfg) {
        var sites = (cfg && cfg.sites) || [];
        return { link: l, sites: sites };
      }).catch(function () { return { link: l, sites: [] }; });
    })).then(function (groups) {
      var cands = [];
      groups.forEach(function (g) {
        g.sites.forEach(function (s, i) {
          if (!s || i < 0) return;
          var api = String(s.api || "");
          if (/Amns/i.test(api) || isCfgApi(api)) return;
          if (Number(s.type) === 4 || s.key === 'config' || s.key === '设置') return;
          var isCsp = /csp_/i.test(api);
          var sid = TvBox.sourceId(g.link.id, i);
          if (excludeSid && sid === excludeSid) return;
          cands.push({ sid: sid, idx: i, lid: g.link.id, name: String(s.name || ("子源" + i)).slice(0, 20), linkName: g.link.name || "TVBOX", prio: isCsp ? 0 : (/\.php|\/api\.php/i.test(api) ? 1 : 2) });
        });
      });
      cands.sort(function (a, b) { return a.prio - b.prio; });
      cands = cands.slice(0, 30);
      var good = [], cursor = 0, stopped = false;
      function worker() {
        if (stopped) return Promise.resolve();
        var c = cands[cursor++];
        if (!c) return Promise.resolve();
        var t0 = Date.now();
        var p = call("source.catalog", { source: c.sid, category: "", page: 1 });
        return Promise.race([
          p,
          new Promise(function (_, rej) { setTimeout(function () { rej(new Error("timeout")); }, 14000); })
        ]).then(function (r) {
          var items = Array.isArray(r) ? r : ((r && (r.items || r.list)) || []);
          if (items.length > 0) {
            good.push(Object.assign({}, c, { ms: Date.now() - t0, count: items.length }));
            good.sort(function (a, b) { return a.ms - b.ms; });
            if (good.length >= 6) stopped = true;
          }
        }).catch(function () {}).then(worker);
      }
      var workers = [];
      for (var i = 0; i < 6; i++) workers.push(worker());
      return Promise.all(workers).then(function () {
        return good.filter(function (g, i, arr) { return arr.findIndex(function (x) { return x.sid === g.sid; }) === i; }).slice(0, 6);
      });
    });
    return _probePromise;
  }

  function attachFailHelper(wrap, currentSid, retryFn, callbacks) {
    callbacks = callbacks || {};
    if (!isWin() || !wrap || !currentSid || String(currentSid).indexOf("tvbox:") !== 0 || typeof TvBox === "undefined") return;
    var card = el('<div class="win-tvbox-tip">' +
      '<div class="win-tvbox-tip-h"><i>Windows 提示</i><span>当前源是手机原生 ARM 线路，Windows 无法运行 .so</span></div>' +
      '<div class="win-tvbox-tip-p">奥唔等链接里带 Amns 的子源（如 🎸酷狗音乐、橙子、部分瓜子）需要手机 CPU 原生库，在 Windows 电脑上加载不出内容属正常限制。下方已自动测试你的 TVBOX 链接中 <b>Windows 可正常加载的通用源</b>，点一下即可立即出片；也可打开右上角切源，选带<span class="ym-tb-tag gen">通用</span>标签的子源。</div>' +
      '<div class="win-tvbox-list"><span style="font-size:12px;color:var(--text2)">正在自动测试可用的 Windows TVBOX 源…</span></div>' +
      '<div class="win-tvbox-acts"><button type="button" class="btn btn-sm win-tvbox-go-sheet">打开切源（查看通用标签）</button><button type="button" class="btn btn-sm win-tvbox-reprobe">重新测试可用源</button></div>' +
    '</div>');
    var box = card.querySelector(".win-tvbox-list");
    wrap.appendChild(card);
    card.querySelector(".win-tvbox-go-sheet").onclick = function () { try { if (callbacks.openSheet) callbacks.openSheet(); } catch (_) {} };
    card.querySelector(".win-tvbox-reprobe").onclick = function () { run(true); };
    function run(force) {
      box.innerHTML = '<span style="font-size:12px;color:var(--text2)">正在自动测试可用的 Windows TVBOX 源…</span>';
      probeAvailable(currentSid, force).then(function (list) {
        if (!card.isConnected) return;
        box.innerHTML = "";
        if (!list.length) {
          box.innerHTML = '<span style="font-size:12px;color:var(--text2)">暂未自动找到可用通用源，请点击“打开切源”添加瓜子等通用 TVBOX 链接或选择带「通用」标签的子源</span>';
          return;
        }
        list.forEach(function (g) {
          var b = el('<button type="button" class="win-tvbox-btn">' + icon("play") + '<span></span><small>实测 ' + (g.ms / 1000).toFixed(1) + 's 出 ' + g.count + ' 部</small></button>');
          b.querySelector("span").textContent = g.name + " · " + g.linkName.slice(0, 8);
          b.onclick = function () {
            if (typeof callbacks.switchSource === "function") callbacks.switchSource(g.sid, { name: g.name });
          };
          box.appendChild(b);
        });
      }).catch(function () { box.innerHTML = ""; });
    }
    run(false);
  }

  window.WinTvbox = {
    isWin: isWin,
    siteApi: siteApi,
    isAmns: isAmnsSite,
    tagChip: tagChip,
    warmConfigs: warmConfigs,
    preferredSite: preferredSite,
    probeAvailable: probeAvailable,
    attachFailHelper: attachFailHelper
  };
})();
