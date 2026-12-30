/* ==========================================================================
 * 优幕原生小说阅读器 r19（连续阅读版）
 * - 上下滚动模式：滑到底部自动加载下一章并无缝衔接（顶部旧章自动回收保持流畅）
 * - 分页模式（覆盖/仿真/平滑/无）：最后一页再翻自动拼接下一章，翻页不中断
 * - 自动翻页：修复开启后不执行问题，按翻页方式自动滚动/翻页，支持 1-10 档调速
 * - 左侧抽屉式章节目录（大卡片、宽松间距），日夜间/亮度/护眼/字号/背景/翻页方式设置
 * - 支持 TV 遥控方向键阅读与返回
 * ========================================================================== */
(function () {
  "use strict";

  var STYLE_ID = "nr-style";
  var CFG_KEY = "ym_novel_settings_v1";
  var LAST_KEY = "ym_novel_last_v1";
  var PAGE_GAP = 32;
  var PAGE_PAD_X = 26;
  function nrPageWidth(rootEl) {
    var vp = rootEl && rootEl.querySelector ? rootEl.querySelector("#nr-viewport") : null;
    var w = (vp ? vp.clientWidth : 360) - PAGE_PAD_X * 2;
    return Math.max(80, w);
  }

  var DEFAULTS = {
    pageMode: "vertical",
    fontSize: 18,
    bg: "#f7efdc",
    night: false,
    eye: false,
    autoFlip: false,
    autoSpeed: 5,
    brightness: 100,
    tapFlip: true,
    volumeFlip: false
  };

  function loadCfg() {
    var o = Object.assign({}, DEFAULTS);
    try {
      var raw = localStorage.getItem(CFG_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && typeof s === "object") Object.assign(o, s);
      }
    } catch (_) {}
    if (["cover", "vertical", "simulation", "smooth", "none"].indexOf(o.pageMode) < 0) o.pageMode = "vertical";
    if (typeof o.tapFlip !== "boolean") o.tapFlip = true;
    o.volumeFlip = !!o.volumeFlip;
    o.fontSize = clamp(Number(o.fontSize) || 18, 13, 34);
    o.autoSpeed = clamp(Number(o.autoSpeed) || 5, 1, 10);
    o.brightness = clamp(Number(o.brightness) || 100, 25, 100);
    return o;
  }
  function saveCfg(cfg) { try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (_) {} }
  function readLastMap() { try { return JSON.parse(localStorage.getItem(LAST_KEY) || "{}") || {}; } catch (_) { return {}; } }
  function dramaKey(source, drama) { return String(source || "") + "|" + String((drama && (drama.id || drama.sourceId)) || ""); }
  function getLast(source, drama) { return readLastMap()[dramaKey(source, drama)] || null; }
  function saveLast(source, drama, data) {
    try {
      var m = readLastMap();
      m[dramaKey(source, drama)] = Object.assign({ ts: Date.now() }, data);
      var keys = Object.keys(m);
      if (keys.length > 300) {
        keys.sort(function (a, b) { return (m[a].ts || 0) - (m[b].ts || 0); });
        keys.slice(0, keys.length - 300).forEach(function (k) { delete m[k]; });
      }
      localStorage.setItem(LAST_KEY, JSON.stringify(m));
    } catch (_) {}
  }
  function clamp(n, a, b) { n = Number(n) || 0; return Math.max(a, Math.min(b, n)); }
  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function iconSvg(name) {
    var paths = {
      back: '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
      toc: '<path d="M4 6h16M4 12h16M4 18h11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
      night: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a7.2 7.2 0 1 0 10.5 10.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
      sun: '<circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      settings: '<circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.88.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.64 8.9a1.7 1.7 0 0 0-.34-1.88l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.88.34h.06a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.88-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.14.6.65 1 1.25 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z" fill="none" stroke="currentColor" stroke-width="1.5"/>',
      auto: '<polygon points="6,4 20,12 6,20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
      close: '<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
      bookmark: '<path d="M6 4h12v17l-6-4-6 4z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>'
    };
    return '<svg viewBox="0 0 24 24" width="20" height="20" style="width:20px;height:20px;display:block;pointer-events:none" aria-hidden="true">' + (paths[name] || paths.toc) + "</svg>";
  }

  function ensureCss() {
    if (document.getElementById(STYLE_ID)) return;
    var st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = [
      ".nr-root{position:fixed;inset:0;z-index:12000;background:#f7efdc;color:#2d2822;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;overflow:hidden;-webkit-tap-highlight-color:transparent;touch-action:manipulation}",
      ".nr-root.nr-night{color:#cfcfcf}",
      ".nr-root button{font-family:inherit;border:0;background:none;color:inherit;cursor:pointer;padding:0}",
      ".nr-top{position:absolute;top:0;left:0;right:0;z-index:30;display:flex;align-items:center;gap:10px;padding:calc(8px + env(safe-area-inset-top,0px)) 14px 8px;background:inherit;border-bottom:1px solid rgba(120,100,70,.10);transform:translateY(-110%);transition:transform .24s ease}",
      ".nr-root.nr-ctrl-on .nr-top{transform:translateY(0)}",
      ".nr-back{width:34px;height:34px;display:flex;align-items:center;justify-content:center;border-radius:50%;flex:none}",
      ".nr-top-title{flex:1;min-width:0;font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.85}",
      ".nr-fav-btn{display:flex;align-items:center;gap:5px;padding:6px 11px;border-radius:16px;background:rgba(127,98,55,.10);font-size:12px;flex:none}",
      ".nr-fav-btn.on{background:rgba(245,193,54,.28);color:#8a6400;font-weight:600}",
      ".nr-fav-btn svg{width:16px!important;height:16px!important}",
      ".nr-stage{position:absolute;inset:0;z-index:2;display:flex;flex-direction:column}",
      ".nr-ch-head{padding:calc(22px + env(safe-area-inset-top,0px)) 24px 10px;font-size:13px;opacity:.56;display:flex;justify-content:space-between;gap:10px;align-items:center}",
      ".nr-ch-head span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}",
      ".nr-viewport{flex:1;min-height:0;position:relative;padding:4px 26px 6px;overflow:hidden}",
      ".nr-pager{width:100%;height:100%;overflow:hidden;position:relative;perspective:1400px}",
      ".nr-flip-wrap{height:100%;transform-origin:left center;position:relative}",
      ".nr-columns{height:100%;font-family:inherit;box-sizing:border-box;margin:0;padding:0;transition-property:transform;transition-duration:280ms;transition-timing-function:cubic-bezier(.22,.8,.24,1)}",
      ".nr-mode-none .nr-columns{transition:none!important}",
      ".nr-mode-smooth .nr-columns{transition:transform .25s ease}",
      ".nr-columns p{margin:0 0 .92em 0;text-indent:2em;line-height:1.95;word-break:break-word;overflow-wrap:break-word}",
      ".nr-columns p.nr-pg-title{font-weight:700;font-size:1.2em;text-indent:0;margin-bottom:.8em;line-height:1.45}",
      ".nr-columns .nr-col-ch + .nr-col-ch p.nr-pg-title{margin-top:.4em}",
      ".nr-scroll{height:100%;overflow-y:auto;padding:2px 26px 120px;-webkit-overflow-scrolling:touch;box-sizing:border-box;scrollbar-width:none;position:relative}",
      ".nr-scroll::-webkit-scrollbar{display:none}",
      ".nr-scroll .nr-flow{position:relative}",
      ".nr-scroll p{margin:0 0 .95em 0;text-indent:2em;line-height:1.95;word-break:break-word}",
      ".nr-ch-block .nr-b-title{font-size:1.24em;font-weight:700;margin:4px 0 18px;line-height:1.45;letter-spacing:.01em}",
      ".nr-ch-block + .nr-ch-block{border-top:1px solid rgba(120,100,70,.14);padding-top:22px;margin-top:26px}",
      ".nr-root.nr-night .nr-ch-block + .nr-ch-block{border-top-color:rgba(255,255,255,.10)}",
      ".nr-tail-tip{text-align:center;font-size:12px;opacity:.55;padding:10px 0 8px;line-height:1.5;user-select:none}",
      ".nr-foot{padding:8px 22px calc(10px + env(safe-area-inset-bottom,0px));font-size:11px;opacity:.5;display:flex;justify-content:space-between;align-items:center;pointer-events:none}",
      ".nr-ctrl{position:absolute;left:0;right:0;bottom:0;z-index:30;background:inherit;border-top:1px solid rgba(120,100,70,.12);padding:14px 22px calc(14px + env(safe-area-inset-bottom,0px));transform:translateY(110%);transition:transform .24s ease;box-shadow:0 -6px 24px rgba(60,40,10,.06)}",
      ".nr-root.nr-ctrl-on .nr-ctrl{transform:translateY(0)}",
      ".nr-seek-row{display:flex;align-items:center;gap:14px;margin-bottom:18px;position:relative}",
      ".nr-seek-btn{font-size:14px;color:inherit;opacity:.88;padding:8px 4px;white-space:nowrap;font-weight:500}",
      ".nr-seek-btn:disabled{opacity:.3;cursor:default}",
      "#nr-seek{flex:1;min-width:0;margin:0}",
      ".nr-seek-tip{position:absolute;top:-28px;left:50%;transform:translateX(-50%);background:rgba(30,25,18,.88);color:#fff;font-size:11px;padding:4px 10px;border-radius:8px;white-space:nowrap;pointer-events:none;z-index:5;max-width:80vw;overflow:hidden;text-overflow:ellipsis}",
      ".nr-tools-row{display:flex;align-items:center;justify-content:space-around;text-align:center}",
      ".nr-tool{display:flex;flex-direction:column;align-items:center;gap:6px;font-size:12px;color:inherit;min-width:0;flex:1;padding:6px 4px;border-radius:12px}",
      ".nr-tool svg{width:22px!important;height:22px!important}",
      ".nr-tool.on{color:#d69a00;font-weight:700;background:rgba(245,193,54,.14)}",
      ".nr-root.nr-night .nr-tool.on{color:#f2c94c}",
      ".nr-dim{position:absolute;inset:0;background:#000;pointer-events:none;z-index:20;opacity:0}",
      ".nr-eye{position:absolute;inset:0;pointer-events:none;z-index:21;opacity:0;background:rgba(219,164,58,.14)}",
      ".nr-af-pill{position:absolute;left:50%;bottom:172px;transform:translateX(-50%);z-index:31;padding:8px 16px;border-radius:22px;background:rgba(30,25,18,.88);color:#fff;font-size:12px;box-shadow:0 4px 16px rgba(0,0,0,.2);cursor:pointer;white-space:nowrap}",
      ".nr-state-msg{position:absolute;left:0;right:0;top:42%;text-align:center;font-size:14px;opacity:.68;z-index:5;padding:0 28px;line-height:1.8}",
      ".nr-corner-tip{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);z-index:26;padding:6px 13px;border-radius:16px;background:rgba(30,25,18,.80);color:#fff;font-size:11.5px;pointer-events:none;white-space:nowrap;box-shadow:0 3px 12px rgba(0,0,0,.18)}",
      ".nr-spin{display:inline-block;width:20px;height:20px;border:2px solid rgba(130,100,50,.22);border-top-color:currentColor;border-radius:50%;animation:nrSpin .8s linear infinite;vertical-align:-5px;margin-right:8px}",
      "@keyframes nrSpin{to{transform:rotate(360deg)}}",
      "@keyframes nrCurlNext{0%{transform:rotateY(-52deg) translateX(6%);opacity:.45;filter:brightness(.72)}100%{transform:rotateY(0deg) translateX(0);opacity:1;filter:brightness(1)}}",
      "@keyframes nrCurlPrev{0%{transform:rotateY(52deg) translateX(-6%);opacity:.45;filter:brightness(.72)}100%{transform:rotateY(0deg) translateX(0);opacity:1;filter:brightness(1)}}",
      "@keyframes nrFadeIn{0%{opacity:.22}100%{opacity:1}}",
      ".nr-anim-curl-next{animation:nrCurlNext .36s cubic-bezier(.2,.75,.25,1)}",
      ".nr-anim-curl-prev{animation:nrCurlPrev .36s cubic-bezier(.2,.75,.25,1)}",
      ".nr-anim-fade{animation:nrFadeIn .24s ease}",
      /* Masks & sheets */
      ".nr-mask{position:absolute;inset:0;background:rgba(0,0,0,.38);z-index:40}",
      ".nr-sheet{position:absolute;left:0;right:0;bottom:0;z-index:41;background:#f6f4f0;border-radius:20px 20px 0 0;max-height:80vh;display:flex;flex-direction:column;box-shadow:0 -8px 32px rgba(0,0,0,.16);color:#2c2c30;animation:nrSheetUp .22s ease}",
      "@keyframes nrSheetUp{from{transform:translateY(100%)}to{transform:translateY(0)}}",
      ".nr-sheet-hd{display:flex;align-items:center;justify-content:space-between;padding:16px 18px 12px;font-size:16px;font-weight:700;color:#222;flex:none;gap:8px}",
      ".nr-sheet-hd .nr-x{margin-left:auto}",
      ".nr-x{width:30px;height:30px;border-radius:50%;background:rgba(0,0,0,.06);display:flex;align-items:center;justify-content:center;color:#444;flex:none}",
      ".nr-sheet-body{overflow-y:auto;padding:2px 16px calc(22px + env(safe-area-inset-bottom,0px));-webkit-overflow-scrolling:touch}",
      ".nr-sec{margin-bottom:15px}",
      ".nr-sec-t{font-size:12.5px;color:#666;margin:0 2px 8px;font-weight:600;display:flex;justify-content:space-between;align-items:center}",
      ".nr-mode-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}",
      ".nr-mode-card{position:relative;background:#fff;border-radius:14px;padding:14px 6px 12px;text-align:center;border:1.5px solid rgba(0,0,0,.03);box-shadow:0 1px 3px rgba(0,0,0,.03);color:#222}",
      ".nr-mode-card b{display:block;font-size:14px;color:#222;font-weight:600}",
      ".nr-mode-card small{display:block;font-size:10px;color:#999;margin-top:4px}",
      ".nr-mode-card.on{border-color:rgba(245,193,54,.85);background:#fffdf5}",
      ".nr-check{position:absolute;top:-6px;right:-5px;width:19px;height:19px;border-radius:50%;background:#f5c538;color:#fff;font-size:12px;display:none;align-items:center;justify-content:center;font-weight:700;box-shadow:0 1px 3px rgba(0,0,0,.15)}",
      ".nr-mode-card.on .nr-check{display:flex}",
      ".nr-swatches{display:flex;flex-wrap:wrap;gap:10px;align-items:center;background:#fff;padding:12px;border-radius:14px}",
      ".nr-sw{position:relative;width:34px;height:34px;border-radius:50%;border:1px solid rgba(0,0,0,.09);cursor:pointer;flex:none}",
      ".nr-sw-custom{width:auto;border-radius:18px;padding:0 10px;font-size:11px;background:#f3f3f3;display:flex;align-items:center;gap:4px;color:#555;overflow:hidden;height:34px}",
      ".nr-sw-custom input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer}",
      ".nr-card{background:#fff;border-radius:14px;padding:12px 14px}",
      ".nr-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 2px}",
      ".nr-row-t{font-size:13.5px;color:#333}",
      ".nr-slider-line{display:flex;align-items:center;gap:10px;padding:6px 0 8px}",
      ".nr-slider-line input[type=range]{flex:1;min-width:0;margin:0}",
      ".nr-slider-val{font-size:12.5px;color:#d69a00;font-weight:700;min-width:42px;text-align:right}",
      ".nr-step-btn{width:32px;height:32px;border-radius:50%;background:#f2f3f5;display:flex;align-items:center;justify-content:center;font-size:16px;color:#333;font-weight:700;flex:none}",
      ".nr-switch{position:relative;width:46px;height:27px;border-radius:14px;background:#e4e5e8;transition:background .2s;flex:none}",
      ".nr-switch::after{content:'';position:absolute;top:3px;left:3px;width:21px;height:21px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.22);transition:left .2s}",
      ".nr-switch.on{background:#f5c538}",
      ".nr-switch.on::after{left:22px}",
      ".nr-root .nr-switch{background:#e4e5e8}",
      ".nr-root .nr-switch.on{background:#f5c538}",
      ".nr-root .nr-mode-card{background:#ffffff}",
      ".nr-root .nr-mode-card.on{background:#fffdf5}",
      ".nr-root .nr-step-btn{background:#f2f3f5}",
      /* Left TOC drawer — roomy, refined cards */
      ".nr-toc-sheet{position:absolute;top:0;bottom:0;left:0;right:auto;width:min(80vw,340px);height:100%;max-height:none;border-radius:0 22px 22px 0;z-index:42;background:#f4f3f0;color:#2c2c30;display:flex;flex-direction:column;box-shadow:8px 0 34px rgba(0,0,0,.2);animation:nrTocSlide .24s cubic-bezier(.2,.8,.2,1)}",
      "@keyframes nrTocSlide{from{transform:translateX(-100%)}to{transform:translateX(0)}}",
      ".nr-toc-head{display:flex;align-items:center;gap:8px;padding:calc(16px + env(safe-area-inset-top,0px)) 16px 14px;border-bottom:1px solid rgba(0,0,0,.06);background:#fff;flex:none}",
      ".nr-toc-title{font-size:17px;font-weight:700;color:#1f1f23}",
      ".nr-toc-cnt{font-size:12px;color:#999;font-weight:400;margin-left:6px}",
      ".nr-toc-sp{flex:1}",
      ".nr-toc-order{padding:7px 12px;border-radius:16px;background:#f4f5f7;font-size:12px;color:#555;font-weight:500;flex:none}",
      ".nr-root .nr-toc-order{background:#f4f5f7}",
      ".nr-toc-list{flex:1;min-height:0;max-height:none;overflow-y:auto;padding:12px 12px 26px;-webkit-overflow-scrolling:touch}",
      ".nr-toc-item{display:flex;align-items:center;gap:11px;padding:13px 13px;margin:0 0 10px;min-height:58px;background:#ffffff;border:1.5px solid rgba(0,0,0,.035);border-radius:14px;box-shadow:0 2px 6px rgba(0,0,0,.03);font-size:14px;line-height:1.45;color:#2c2c30;text-align:left;width:100%;box-sizing:border-box}",
      ".nr-root .nr-toc-item{background:#ffffff;border:1.5px solid rgba(0,0,0,.035)}",
      ".nr-toc-item .tn-idx{flex:none;min-width:32px;height:30px;padding:0 6px;border-radius:9px;background:#f4f2ee;color:#9a948b;font-size:11.5px;font-weight:600;display:flex;align-items:center;justify-content:center;font-variant-numeric:tabular-nums;box-sizing:border-box}",
      ".nr-toc-item span.tn{flex:1;min-width:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:normal;line-height:1.42;font-weight:500}",
      ".nr-toc-item .tn-badge{flex:none;font-size:10.5px;color:#d69a00;background:rgba(245,193,54,.18);border-radius:10px;padding:3px 8px;font-weight:600;display:none}",
      ".nr-root .nr-toc-item.on{background:#fff8e0;border-color:rgba(245,193,54,.75);box-shadow:0 3px 12px rgba(245,193,54,.15)}",
      ".nr-toc-item.on .tn-idx{background:#f5c538;color:#fff}",
      ".nr-toc-item.on span.tn{color:#8a6400;font-weight:700}",
      ".nr-toc-item.on .tn-badge{display:block}",
      ".nr-toc-item:focus{outline:none;border-color:#e0a600;box-shadow:0 0 0 3px rgba(245,193,54,.35)}",
      ".nr-root .nr-ch-nav{display:none}"
    ].join("\n");
    document.head.appendChild(st);
  }

  function cleanParagraphs(arr) {
    var out = [];
    var noise = /本章未完|请点击下一页继续阅读|最新网址|永久网址|笔尖中文|xbiquwk|第一版主|diyibanzhu/i;
    (arr || []).forEach(function (line) {
      var t = String(line || "").replace(/　/g, " ").replace(/ /g, " ").replace(/^\s+|\s+$/g, "");
      if (!t) return;
      if (/\(第\d+\/\d+页\)|（第\d+\/\d+页）/.test(t)) return;
      if (noise.test(t) && t.length < 60) return;
      out.push(t);
    });
    return out;
  }

  function ensureR30Css() {
    var st = document.getElementById("nr-r30-style");
    if (st) return;
    st = document.createElement("style"); st.id = "nr-r30-style";
    st.textContent = [
      "#novel-reader .nr-viewport{position:relative!important;overflow:hidden!important;min-height:0!important;flex:1 1 0!important;box-sizing:border-box!important}",
      "#novel-reader #nr-scroll.nr-scroll{position:absolute!important;left:0!important;right:0!important;top:0!important;bottom:0!important;width:auto!important;height:auto!important;max-height:none!important;overflow-y:scroll!important;overflow-x:hidden!important;-webkit-overflow-scrolling:touch!important;touch-action:pan-y!important;overscroll-behavior-y:contain!important;box-sizing:border-box!important;z-index:2}",
      "#novel-reader #nr-pager.nr-pager{position:absolute!important;left:26px!important;right:26px!important;top:4px!important;bottom:6px!important;width:auto!important;height:auto!important;z-index:1}",
      "#novel-reader [hidden]{display:none!important}",
      "#novel-reader.nr-mode-vertical .nr-top,#novel-reader.nr-mode-vertical .nr-ctrl{z-index:20}",
      "#novel-reader .nr-scroll{touch-action:pan-y!important}",
      "#novel-reader .nr-toc-list{position:relative!important;padding:8px 8px 20px 10px!important;touch-action:pan-y!important;box-sizing:border-box!important}",
      "#novel-reader .nr-toc-list .ymv-slot{padding-bottom:6px!important;box-sizing:border-box!important}",
      "#novel-reader .nr-toc-item.ymv-toc-b{margin:0!important;height:54px!important;min-height:0!important;padding:0 12px!important;border-radius:12px!important;display:flex!important;align-items:center!important;gap:10px!important;box-sizing:border-box!important}",
      "#novel-reader .nr-toc-item.ymv-toc-b span.tn{display:block!important;-webkit-line-clamp:unset!important;-webkit-box-orient:initial!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;flex:1 1 auto!important;min-width:0!important;font-size:13.5px!important;line-height:1.3!important}",
      "#novel-reader .nr-toc-item.ymv-toc-b .tn-idx{flex:0 0 auto!important;min-width:28px!important}",
      "#novel-reader .nr-toc-item.ymv-toc-b .tn-badge{flex:0 0 auto!important;display:none!important}",
      "#novel-reader .nr-toc-item.ymv-toc-b.on .tn-badge{display:inline-block!important;flex:0 0 auto!important}",
      "#novel-reader button.nr-sw-custom{display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:6px!important;border:0!important;cursor:pointer!important;color:inherit!important;font:inherit!important;height:46px!important;padding:0 14px!important;border-radius:12px!important;background:rgba(0,0,0,.05)!important}",
      "#novel-reader button.nr-sw-custom.on{background:rgba(64,160,100,.16)!important;box-shadow:0 0 0 2px rgba(64,160,100,.45)!important}",
      "#novel-reader .nr-sw-dot{width:20px!important;height:20px!important;border-radius:50%!important;display:inline-block!important;border:2px solid rgba(255,255,255,.9)!important;box-shadow:0 0 0 1px rgba(0,0,0,.15)!important;background:conic-gradient(#f66,#fc6,#6c6,#6cf,#c6f,#f66)!important}"
    ].join("\n");
    document.head.appendChild(st);
  }

  function extractParas(r) {
    if (!r) return [];
    if (Array.isArray(r.paragraphs) && r.paragraphs.length) return cleanParagraphs(r.paragraphs);
    if (r.html) {
      try {
        var doc = new DOMParser().parseFromString(String(r.html), "text/html");
        var ps = Array.prototype.map.call(doc.querySelectorAll("p"), function (p) { return p.textContent; });
        if (ps.filter(Boolean).length) return cleanParagraphs(ps);
      } catch (_) {}
    }
    var txt = r.content || r.text || r.chapterText || r.body || r.novelContent || r.chapterContent || "";
    if (!txt && r.data) txt = r.data.content || r.data.text || "";
    if (!txt) return [];
    return cleanParagraphs(String(txt).split(/\r?\n+/));
  }

  var __novelOfflineOnly = false;
  function fetchChapterContent(source, drama, ch, dramaId) {
    if (window.CacheHub) {
      return CacheHub.list().catch(function () { return []; }).then(function (list) {
        var t = CacheHub.matchForChapter(list, ch, "novel", source);
        var tryCache = (t && t.status === "completed") ? call("mcache.novelChapter", { id: t.id }).then(function (r) {
          var paras = extractParas(r);
          if (!paras.length) return null;
          return { paras: paras, title: (r && r.title) || ch.title || ch.name, subPages: 1, offline: true };
        }).catch(function () { return null; }) : Promise.resolve(null);
        return tryCache.then(function (c) {
          if (c) return c;
          if (__novelOfflineOnly) return { paras: ["（本章尚未离线缓存）"], title: ch.title || ch.name, subPages: 1, offline: true };
          return fetchChapterContentNet(source, drama, ch, dramaId);
        });
      }).catch(function () { return fetchChapterContentNet(source, drama, ch, dramaId); });
    }
    if (__novelOfflineOnly) return Promise.resolve({ paras: ["（本章尚未离线缓存）"], title: ch.title || ch.name, subPages: 1, offline: true });
    return fetchChapterContentNet(source, drama, ch, dramaId);
  }
  function fetchChapterContentNet(source, drama, ch, dramaId) {
    var chUrl = (ch && (ch.chapterUrl || ch.url || ch.contentUrl)) || "";
    if (!chUrl && ch && ch.cid) chUrl = "http://www.xbiquwk.com/" + String(ch.bookKey || drama.bookKey || "") + "/" + ch.cid + ".html";
    var params = {
      source: source,
      chapterUrl: chUrl,
      sourceId: chUrl || String(ch.id || ""),
      cid: ch.cid || "",
      title: ch.title || ch.name || "",
      chapter: ch,
      dramaId: dramaId
    };
    return call("source.novelContent", params).then(function (r) {
      var res = (r && r.data && (r.data.content || r.data.paragraphs)) ? r.data : r;
      var paras = extractParas(res);
      if (!paras.length) {
        return call("source.resolve", { source: source, dramaId: dramaId, dramaTitle: drama.title || drama.name || "", index: ch.currentEpisode || 1, chapter: ch }).then(function (r2) {
          var rr = (r2 && r2.variant) ? r2.variant : r2;
          var p2 = extractParas(rr || {});
          return { paras: p2.length ? p2 : ["（本页暂无正文，请尝试下一章）"], title: (rr && (rr.title || rr.chapterTitle)) || ch.title || ch.name, subPages: (rr && rr.subPages) || 1 };
        });
      }
      return { paras: paras, title: (res && (res.title || res.chapterTitle)) || ch.title || ch.name, subPages: (res && (res.fenyePages || res.subPages)) || 1 };
    });
  }

  function Reader(opts) {try{window.__NovelReaderRef=this;}catch(_e){}
    var self = this;
    __novelOfflineOnly = !!(opts && (opts.offlineOnly || opts.fromDownloads || opts.cached));
    this.source = String(opts.source || "");
    this.drama = opts.drama || {};
    this.dramaId = String(this.drama.id || this.drama.sourceId || opts.sourceId || "");
    this.chapters = Array.isArray(opts.chapters) ? opts.chapters.slice() : [];
    if (!this.chapters.length) { if (typeof toast === "function") toast("暂无可读章节"); return null; }
    var last = getLast(this.source, this.drama);
    var initIdx = opts.index != null ? Number(opts.index) : (last ? Number(last.chapterIndex || 0) : 0);
    var initPage = opts.pageIndex != null ? Number(opts.pageIndex) : (last && opts.index == null ? Number(last.pageIndex || 0) : 0);

    this.cfg = loadCfg();
    this.st = {
      idx: clamp(initIdx, 0, this.chapters.length - 1),
      page: Math.max(0, initPage),
      pages: 1,
      minLoaded: clamp(initIdx, 0, this.chapters.length - 1),
      maxLoaded: clamp(initIdx, 0, this.chapters.length - 1),
      paras: [],
      title: "",
      loading: true,
      appending: false,
      prepending: false,
      controls: true,
      destroyed: false,
      touching: false,
      fetchSeq: 0,
      flowSeq: 0,
      tocDesc: false,
      settingsOpen: false,
      tocOpen: false
    };
    this.cache = new Map();
    this.ctrlTimer = 0;
    this.saveTimer = 0;
    this.afTimer = 0;
    this.afLastTick = 0;
    this.scrollRaf = 0;
    this.tipTimer = 0;

    ensureCss();
    this.mountDom();
    this.bindEvents();
    this.applyVisual();

    call("fav.contains", { dramaId: this.dramaId }).then(function (f) {
      if (self.st.destroyed) return;
      self.st.fav = !!f;
      self.updateFavBtn();
    }).catch(function () {});

    this.scheduleCtrlHide(3800);
    if (this.cfg.pageMode === "vertical") this.startVerticalFlow(this.st.idx, 0);
    else this.startPaginatedFlow(this.st.idx, this.st.page);
    this.applyAutoFlipState(true);

    this._ovFn = function () {
      if (self.st.destroyed) return;
      if (self.st.settingsOpen) { self.closeSettings(); return; }
      if (self.st.tocOpen) { self.closeToc(); return; }
      if (self.st.controls) { self.setControls(false); return; }
      self.close();
    };
    if (typeof Overlays !== "undefined") Overlays.push(this._ovFn);

    // TV remote key capture
    if (window.TV && typeof window.TV.setKeyCapture === "function") {
      this._tvPrev = window.TV.capture || null;
      this._tvFn = function (name, repeat) { return self.tvKey(name, repeat); };
      try { window.TV.setKeyCapture(this._tvFn); } catch (_) {}
    }

    window.__activeNovelReader = this;
  }

  Reader.prototype.el = function (id) { return this.root.querySelector("#" + id); };

  Reader.prototype.mountDom = function () {
    var bg = this.cfg.night ? "#16171b" : this.cfg.bg;
    this.root = document.createElement("div");
    this.root.id = "novel-reader";
    this.root.className = "nr-root";
    var MODE_ICONS = {
      cover: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="4" width="13" height="16" rx="2.2"/><path d="M13 8h4M13 11h4"/><rect x="3" y="4" width="4" height="16" rx="1.4" fill="currentColor" fill-opacity=".14"/></svg>',
      vertical: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2.4"/><path d="M9 8.5h6M9 12h6M12 14.8v3.2M10.4 16.6L12 18.2l1.6-1.6"/></svg>',
      simulation: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.5C10 4.9 6.8 4.5 3 5v13.5c3.8-.5 7 0 9 1.5 2-1.5 5.2-2 9-1.5V5c-3.8-.5-7-.1-9 1.5z"/><path d="M12 6.5V20"/><path d="M17.5 8.5c1.4 1.6 2 4 1.4 6.8" opacity=".65"/></svg>',
      smooth: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 14.5c2.2-4.8 5-4.8 7.2 0s5 4.8 7.2 0L21 11"/><path d="M17.5 8.2L21 11l-3.8 2.4" opacity=".75"/></svg>',
      none: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h14M4 12h14M4 17h9"/><path d="M17.5 15.5L20.5 17.5l-3 2"/></svg>'
    };
    var modeCards = [
      ["cover", "翻页覆盖", "纸张覆盖滑动"],
      ["vertical", "上下滚动", "连续无缝阅读"],
      ["simulation", "仿真", "真实书本翻页"],
      ["smooth", "平滑", "柔和淡入切换"],
      ["none", "无", "瞬时直接切换"]
    ].map(function (m) {
      return '<button type="button" class="nr-mode-card" data-nm="' + m[0] + '">' +
        '<span class="nr-mc-icon">' + MODE_ICONS[m[0]] + '</span>' +
        '<span class="nr-mc-text"><b>' + m[1] + '</b><small>' + m[2] + '</small></span>' +
        '<span class="nr-check"><svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6.2l2.5 2.5L10 3.2"/></svg></span></button>';
    }).join("");

    var swatches = [
      ["#f7efdc", "#f7efdc"], ["#ffffff", "#ffffff"], ["#e8f5e9", "#e8f5e9"], ["#e3f2fd", "#e3f2fd"], ["#fce4ec", "#fce4ec"], ["#f3e5f5", "#f3e5f5"]
    ].map(function (c) {
      return '<button type="button" class="nr-sw" data-nbg="' + c[0] + '" style="background:' + c[1] + '" aria-label="背景' + c[0] + '"></button>';
    }).join("");

    this.root.innerHTML =
      '<div class="nr-stage" id="nr-stage">' +
        '<div class="nr-ch-head"><span id="nr-book-line">' + escHtml(this.drama.title || this.drama.name || "") + '</span><span id="nr-ch-pos"></span></div>' +
        '<div class="nr-viewport" id="nr-viewport">' +
          '<div class="nr-pager" id="nr-pager"><div class="nr-flip-wrap" id="nr-flip-wrap"><div class="nr-columns" id="nr-cols"></div></div></div>' +
          '<div class="nr-scroll" id="nr-scroll" hidden><div class="nr-flow" id="nr-flow"></div><div class="nr-tail-tip" id="nr-tail-tip"></div></div>' +
          '<div class="nr-state-msg" id="nr-msg"><span class="nr-spin"></span>正在加载正文…</div>' +
          '<div class="nr-corner-tip" id="nr-corner-tip" style="display:none">正在加载下一章…</div>' +
        '</div>' +
        '<div class="nr-foot"><span>' + escHtml(this.drama.author ? this.drama.author + " 著" : (this.drama.channelName || "优幕小说")) + '</span><span id="nr-foot-pg"></span></div>' +
      '</div>' +
      '<div class="nr-top" id="nr-top">' +
        '<button type="button" class="nr-back" id="nr-back" aria-label="返回">' + iconSvg("back") + '</button>' +
        '<div class="nr-top-title" id="nr-top-title"></div>' +
        '<button type="button" class="nr-fav-btn" id="nr-fav-btn">' + iconSvg("bookmark") + '<span id="nr-fav-txt">加入书架</span></button>' +
      '</div>' +
      '<div class="nr-dim" id="nr-dim"></div>' +
      '<div class="nr-eye" id="nr-eye"></div>' +
      '<div class="nr-ctrl" id="nr-ctrl">' +
        '<div class="nr-seek-row">' +
          '<button type="button" class="nr-seek-btn" id="nr-prev-btn">上一章</button>' +
          '<input type="range" id="nr-seek" data-custom-slider="1" min="0" max="' + (this.chapters.length - 1) + '" step="1" value="' + this.st.idx + '" />' +
          '<button type="button" class="nr-seek-btn" id="nr-next-btn">下一章</button>' +
          '<div class="nr-seek-tip" id="nr-seek-tip" hidden></div>' +
        '</div>' +
        '<div class="nr-tools-row">' +
          '<button type="button" class="nr-tool" data-nr-act="toc">' + iconSvg("toc") + '<span>目录</span></button>' +
          '<button type="button" class="nr-tool" data-nr-act="autoflip" id="nr-tool-auto">' + iconSvg("auto") + '<span>自动翻页</span></button>' +
          '<button type="button" class="nr-tool" data-nr-act="night" id="nr-tool-night">' + iconSvg("night") + '<span>夜间</span></button>' +
          '<button type="button" class="nr-tool" data-nr-act="settings">' + iconSvg("settings") + '<span>阅读设置</span></button>' +
          '<button type="button" class="nr-tool" data-nr-act="cache" style="min-width:0;flex:1;padding:6px 4px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg><span>缓存</span></button>' +
        '</div>' +
      '</div>' +
      '<div class="nr-mask" id="nr-mask" style="display:none"></div>' +
      '<div class="nr-toc-sheet" id="nr-toc-sheet" style="display:none">' +
        '<div class="nr-toc-head"><span class="nr-toc-title">目录</span><span class="nr-toc-cnt" id="nr-toc-cnt">共 ' + this.chapters.length + ' 章</span><span class="nr-toc-sp"></span>' +
          '<button type="button" class="nr-toc-order" id="nr-toc-order">倒序</button>' +
          '<button type="button" class="nr-x" id="nr-toc-close" aria-label="关闭目录">' + iconSvg("close") + '</button>' +
        '</div>' +
        '<div class="nr-toc-list" id="nr-toc-list"></div>' +
        '<div class="nr-toc-sb" id="nr-toc-sb" aria-hidden="true"><div class="nr-toc-sb-track"><div class="nr-toc-sb-thumb" id="nr-toc-sb-thumb"></div></div></div>' +
      '</div>' +
      '<div class="nr-sheet nr-settings-sheet" id="nr-settings-sheet" style="display:none">' +
        '<div class="nr-sheet-hd"><span>阅读设置</span><button type="button" class="nr-x" id="nr-set-close">' + iconSvg("close") + '</button></div>' +
        '<div class="nr-sheet-body">' +
          '<div class="nr-sec"><div class="nr-sec-t"><span>翻页方式</span></div><div class="nr-mode-grid">' + modeCards + '</div></div>' +
          '<div class="nr-sec"><div class="nr-sec-t"><span>阅读背景</span><span>支持自定义</span></div><div class="nr-swatches">' + swatches +
            '<button type="button" class="nr-sw nr-sw-custom" id="nr-custom-bg-btn" aria-label="自定义背景颜色"><i class="nr-sw-dot" id="nr-custom-bg-dot"></i>自定义</button></div></div>' +
          '<div class="nr-sec"><div class="nr-card">' +
            '<div class="nr-row" style="padding-top:0"><span class="nr-row-t">字号大小</span><span class="nr-slider-val" id="nr-fs-val">' + this.cfg.fontSize + 'px</span></div>' +
            '<div class="nr-slider-line"><button type="button" class="nr-step-btn" id="nr-fs-minus">-</button><input type="range" id="nr-fs-range" min="13" max="34" step="1" value="' + this.cfg.fontSize + '" /><button type="button" class="nr-step-btn" id="nr-fs-plus">+</button></div>' +
            '<div class="nr-row" style="border-top:1px solid rgba(0,0,0,.05);margin-top:6px;padding-top:12px"><span class="nr-row-t">阅读亮度</span></div>' +
            '<div class="nr-slider-line"><span style="font-size:12px;color:#999">暗</span><input type="range" id="nr-br-range" min="25" max="100" step="1" value="' + this.cfg.brightness + '" /><span style="font-size:12px;color:#999">亮</span></div>' +
          '</div></div>' +
          '<div class="nr-sec"><div class="nr-card">' +
            '<div class="nr-row" style="padding-top:2px"><span class="nr-row-t">夜间模式</span><button type="button" class="nr-switch" data-nsw="night" aria-label="夜间模式"></button></div>' +
            '<div class="nr-row"><span class="nr-row-t">护眼模式</span><button type="button" class="nr-switch" data-nsw="eye" aria-label="护眼模式"></button></div>' +
            '<div class="nr-row" style="border-top:1px solid rgba(0,0,0,.05);margin-top:4px;padding-top:12px"><div class="nr-row-t"><div>点击左右两侧翻页</div><div style="font-size:11px;color:#999;font-weight:400;margin-top:2px">左右翻页模式下，点屏幕左/右侧翻上一页/下一页</div></div><button type="button" class="nr-switch" data-nsw="tapFlip" aria-label="点击左右两侧翻页"></button></div>' +
            '<div class="nr-row"><div class="nr-row-t"><div>音量键翻页</div><div style="font-size:11px;color:#999;font-weight:400;margin-top:2px">开启后接管音量键（不再调节音量），关闭后恢复</div></div><button type="button" class="nr-switch" data-nsw="volumeFlip" aria-label="音量键翻页"></button></div>' +
            '<div class="nr-row" style="border-top:1px solid rgba(0,0,0,.05);margin-top:4px;padding-top:12px"><span class="nr-row-t">自动翻页</span><button type="button" class="nr-switch" data-nsw="autoFlip" aria-label="自动翻页"></button></div>' +
            '<div style="margin-top:8px;border-top:1px solid rgba(0,0,0,.05);padding-top:12px">' +
              '<div class="nr-row" style="padding:0 0 4px"><span class="nr-row-t">自动翻页速度</span><span class="nr-slider-val" id="nr-speed-val">' + this.cfg.autoSpeed + ' 档</span></div>' +
              '<div class="nr-slider-line"><span style="font-size:12px;color:#999">慢</span><input type="range" id="nr-speed-range" min="1" max="10" step="1" value="' + this.cfg.autoSpeed + '" /><span style="font-size:12px;color:#999">快</span></div>' +
              '<div style="font-size:11.5px;color:#999;line-height:1.5;margin-top:2px">上下滚动按速度平滑滚动；分页模式按间隔自动翻页，读完本章自动衔接下一章</div>' +
            '</div>' +
          '</div></div>' +
        '</div>' +
      '</div>';

    ensureR30Css();
    var __fromDl = !!__novelOfflineOnly;
    document.body.appendChild(this.root);
    if (__fromDl) { var __cb = this.root.querySelector('.nr-tool[data-nr-act="cache"]'); if (__cb) __cb.style.display = 'none'; } if (__fromDl) this.root.classList.add("ym-from-dl-reader");
    this.syncVolumeFlip();
    this.root.style.background = bg;
    this.prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("novel-reader-open");
    ensureR20Css();
    this.enterImmersive();
    this.setupTocScrollbar();
  };

  Reader.prototype.bindEvents = function () {
    var self = this, root = this.root;
    root.querySelector("#nr-back").addEventListener("click", function (e) { e.stopPropagation(); self.close(); });
    root.querySelector("#nr-fav-btn").addEventListener("click", function (e) { e.stopPropagation(); self.toggleFav(); });
    root.querySelector("#nr-prev-btn").addEventListener("click", function (e) { e.stopPropagation(); self.goChapter(self.st.idx - 1); });
    root.querySelector("#nr-next-btn").addEventListener("click", function (e) { e.stopPropagation(); self.goChapter(self.st.idx + 1); });

    var seek = root.querySelector("#nr-seek"), tip = root.querySelector("#nr-seek-tip");
    seek.addEventListener("input", function (e) {
      e.stopPropagation();
      var ti = Number(seek.value);
      var tch = self.chapters[ti];
      tip.textContent = (tch && (tch.title || tch.name)) || ("第" + (ti + 1) + "章");
      tip.hidden = false;
      var pct = self.chapters.length > 1 ? (ti / (self.chapters.length - 1)) * 100 : 0;
      tip.style.left = Math.max(12, Math.min(88, pct)) + "%";
    });
    seek.addEventListener("change", function (e) {
      e.stopPropagation();
      tip.hidden = true;
      self.goChapter(Number(seek.value));
    });
    seek.addEventListener("click", function (e) { e.stopPropagation(); });

    root.querySelectorAll(".nr-tool").forEach(function (b) {
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        var act = b.getAttribute("data-nr-act");
        if (act === "cache") {
          if (window.CacheHub) CacheHub.openSheet({ mediaType: "novel", source: self.source, drama: self.drama, chapters: self.chapters, index: (self.st && self.st.idx) || 0 });
          return;
        }
        if (act === "toc") self.openToc();
        else if (act === "settings") self.openSettings();
        else if (act === "night") {
          self.cfg.night = !self.cfg.night;
          saveCfg(self.cfg);
          self.applyVisual();
          self.refreshPanelControls();
          self.layoutPages(true);
        } else if (act === "autoflip") self.toggleAutoFlip();
      });
    });

    root.querySelector("#nr-mask").addEventListener("click", function () {
      if (self.st.tocOpen) self.closeToc();
      else if (self.st.settingsOpen) self.closeSettings();
    });
    root.querySelector("#nr-toc-close").addEventListener("click", function (e) { e.stopPropagation(); self.closeToc(); });
    root.querySelector("#nr-set-close").addEventListener("click", function (e) { e.stopPropagation(); self.closeSettings(); });
    root.querySelector("#nr-toc-order").addEventListener("click", function (e) {
      e.stopPropagation(); self.st.tocDesc = !self.st.tocDesc; self.renderToc();
    });

    root.querySelectorAll(".nr-mode-card").forEach(function (b) {
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        var m = b.getAttribute("data-nm");
        if (self.cfg.pageMode !== m) {
          self.cfg.pageMode = m;
          saveCfg(self.cfg);
          self.refreshPanelControls();
          self.applyVisual();
          self.switchMode();
        }
      });
    });
    root.querySelectorAll(".nr-sw[data-nbg]").forEach(function (b) {
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        self.cfg.bg = b.getAttribute("data-nbg");
        self.cfg.night = false;
        saveCfg(self.cfg);
        self.applyVisual();
        self.refreshPanelControls();
        self.layoutPages(true);
      });
    });
    root.querySelector("#nr-custom-bg-btn").addEventListener("click", function (e) {
      e.stopPropagation();
      if (!window.YMColorPalette) return;
      window.YMColorPalette.open(self.cfg.bg, function (hex) {
        self.cfg.bg = hex;
        self.cfg.night = false;
        saveCfg(self.cfg);
        self.applyVisual();
        self.refreshPanelControls();
      }, function (hex) {
        self.cfg.bg = hex;
        self.applyVisual();
      });
    });

    function onFs(delta) {
      self.cfg.fontSize = clamp(self.cfg.fontSize + delta, 13, 34);
      saveCfg(self.cfg);
      self.applyVisual();
      self.refreshPanelControls();
      self.reflowAfterFontChange();
    }
    root.querySelector("#nr-fs-minus").addEventListener("click", function (e) { e.stopPropagation(); onFs(-1); });
    root.querySelector("#nr-fs-plus").addEventListener("click", function (e) { e.stopPropagation(); onFs(1); });
    root.querySelector("#nr-fs-range").addEventListener("input", function () {
      self.cfg.fontSize = clamp(Number(this.value) || 18, 13, 34);
      saveCfg(self.cfg);
      self.applyVisual();
      self.refreshPanelControls();
    });
    root.querySelector("#nr-fs-range").addEventListener("change", function () { self.reflowAfterFontChange(); });
    root.querySelector("#nr-br-range").addEventListener("input", function () {
      self.cfg.brightness = clamp(Number(this.value) || 100, 25, 100);
      saveCfg(self.cfg);
      self.applyVisual();
    });
    root.querySelector("#nr-speed-range").addEventListener("input", function () {
      self.cfg.autoSpeed = clamp(Number(this.value) || 5, 1, 10);
      saveCfg(self.cfg);
      self.refreshPanelControls();
      self.afLastTick = performance.now();
    });

    root.querySelectorAll(".nr-switch[data-nsw]").forEach(function (sw) {
      sw.addEventListener("click", function (e) {
        e.stopPropagation();
        var k = sw.getAttribute("data-nsw");
        if (k === "autoFlip") { self.toggleAutoFlip(); return; }
        if (k === "tapFlip") {
          self.cfg.tapFlip = self.cfg.tapFlip === false;
          saveCfg(self.cfg);
          self.refreshPanelControls();
          return;
        }
        if (k === "volumeFlip") {
          self.cfg.volumeFlip = !self.cfg.volumeFlip;
          saveCfg(self.cfg);
          self.refreshPanelControls();
          self.syncVolumeFlip();
          return;
        }
        if (k === "night") self.cfg.night = !self.cfg.night;
        if (k === "eye") self.cfg.eye = !self.cfg.eye;
        saveCfg(self.cfg);
        self.applyVisual();
        self.refreshPanelControls();
        self.layoutPages(true);
      });
    });

    // Touch tracking (pauses vertical auto-scroll while finger is on screen) & follow-finger horizontal page turns
    var touchStartX = 0, touchStartY = 0, touchT = 0, dragSession = null, lastTouchAt = 0;
    var stage = root.querySelector("#nr-stage");

    function computeDragFrac(dx, dy, startX) {
      var vpW = self.el("nr-viewport").clientWidth || 360;
      var dir = dx < 0 ? 1 : -1;
      var travel = dir > 0 ? -dx : dx;
      var fullTravel = Math.max(vpW * 0.36, (dir > 0 ? startX : (vpW - startX)) * 0.9);
      return Math.max(0, Math.min(1, travel / Math.max(60, fullTravel)));
    }
    function ensureDragSession(dx, dy, startX, startY, startClientX, startClientY) {
      if (self.cfg.pageMode === "vertical" || self.st.settingsOpen || self.st.tocOpen) return { edge: true };
      var dir = dx < 0 ? 1 : -1;
      if (dir < 0 && self.st.page <= 0 && self.st.minLoaded <= 0) { self.prevStep(); self._suppressClickUntil = Date.now() + 350; return { edge: true }; }
      var targetP = self.st.page + dir;
      if (targetP < 0 || targetP >= self.st.pages) {
        if (dir > 0 && self.st.maxLoaded < self.chapters.length - 1) {
          self.nextStep(false); self._suppressClickUntil = Date.now() + 450;
        } else if (dir < 0 && self.st.minLoaded > 0) {
          self.prependPrevColumns(); self._suppressClickUntil = Date.now() + 450;
        }
        return { edge: true };
      }
      self._pendingGrip = { x: startClientX, y: startClientY };
      var sess = self.beginTurnPreview(self.st.page, targetP, dir);
      return sess || { edge: true };
    }

    stage.addEventListener("touchstart", function (e) {
      lastTouchAt = Date.now();
      self.st.touching = true;
      if (!e.touches || e.touches.length !== 1) return;
      if (dragSession) { var oldDs = dragSession; dragSession = null; if (oldDs && !oldDs.edge && oldDs.finish) oldDs.finish(false); }
      touchStartX = e.touches[0].clientX; touchStartY = e.touches[0].clientY; touchT = Date.now(); self._touchStartEl = e.target;
      if (self.st.controls) self.scheduleCtrlHide(4500);
    }, { passive: true });

    stage.addEventListener("touchmove", function (e) {
      lastTouchAt = Date.now();
      if (self.cfg.pageMode === "vertical" || self.st.settingsOpen || self.st.tocOpen || !e.touches || !e.touches.length) return;
      var curX = e.touches[0].clientX, curY = e.touches[0].clientY;
      var dx = curX - touchStartX, dy = curY - touchStartY;
      if (!dragSession) {
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.12) {
          dragSession = ensureDragSession(dx, dy, touchStartX, touchStartY, touchStartX, touchStartY);
        }
      }
      if (dragSession && !dragSession.edge && dragSession.update) {
        var frac = computeDragFrac(dx, dy, touchStartX);
        dragSession.frac = frac;
        dragSession.update(frac, curX, curY);
      }
    }, { passive: true });

    function handleStageTap(clientX, clientY, targetEl) {
      if (self.st.settingsOpen || self.st.tocOpen) return false;
      var tgt = targetEl;
      if (tgt && tgt.closest && tgt.closest("button, .nr-tail-tip, input, select, textarea, a, #ymcp-mask-root")) return false;
      if (self.cfg.pageMode !== "vertical" && self.cfg.tapFlip !== false && typeof clientX === "number") {
        var sr = self.root.getBoundingClientRect(), rw = sr.width || window.innerWidth || 360;
        var rx = (clientX - sr.left) / rw;
        if (rx < 0.28) { self.prevStep(); self._suppressClickUntil = Date.now() + 260; return true; }
        if (rx > 0.72) { self.nextStep(false); self._suppressClickUntil = Date.now() + 260; return true; }
      }
      self.setControls(!self.st.controls);
      return true;
    }

    function endTouchDrag(e) {
      lastTouchAt = Date.now();
      self.st.touching = false;
      if (self.afPos != null) { var sc0 = self.el("nr-scroll"); if (sc0) self.afPos = sc0.scrollTop; }
      if (!e.changedTouches || !e.changedTouches.length) return;
      var tch = e.changedTouches[0];
      var dx = tch.clientX - touchStartX, dy = tch.clientY - touchStartY;
      var dt = Date.now() - touchT;
      if (dragSession) {
        var ds = dragSession; dragSession = null;
        self._suppressClickUntil = Date.now() + 420;
        if (!ds.edge && ds.finish) {
          var frac2 = ds.frac || 0;
          var commit = frac2 > 0.25 || (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.15 && dt < 480);
          ds.finish(commit);
        }
        return;
      }
      if (dt < 550 && Math.hypot(dx, dy) < 20) {
        if (handleStageTap(tch.clientX, tch.clientY, self._touchStartEl || e.target)) {
          self._suppressClickUntil = Date.now() + 520;
          return;
        }
      }
      if (self.cfg.pageMode !== "vertical" && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.45 && dt < 700) {
        self._suppressClickUntil = Date.now() + 380;
        if (dx < 0) self.nextStep(false); else self.prevStep();
      }
    }
    stage.addEventListener("touchend", endTouchDrag, { passive: true });
    stage.addEventListener("touchcancel", function (e) {
      lastTouchAt = Date.now();
      self.st.touching = false;
      if (dragSession) { var ds = dragSession; dragSession = null; if (ds.finish) ds.finish(false); }
    }, { passive: true });

    // Windows desktop mouse drag: same follow-finger oblique paper curl from any point
    var mouseDrag = null;
    stage.addEventListener("mousedown", function (e) {
      if (e.button !== 0) return;
      if (Date.now() - lastTouchAt < 700) return;
      if (self.cfg.pageMode === "vertical" || self.st.settingsOpen || self.st.tocOpen) return;
      var tgt = e.target;
      if (tgt && tgt.closest && tgt.closest("button, .nr-tail-tip, input, select, textarea, a, .nr-ctrl, .nr-top")) return;
      mouseDrag = { sx: e.clientX, sy: e.clientY, t0: Date.now(), active: false };
      var onMove = function (ev) {
        if (!mouseDrag) return;
        var dx = ev.clientX - mouseDrag.sx, dy = ev.clientY - mouseDrag.sy;
        if (!dragSession) {
          if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.12) {
            mouseDrag.active = true;
            dragSession = ensureDragSession(dx, dy, mouseDrag.sx, mouseDrag.sy, mouseDrag.sx, mouseDrag.sy);
          }
        }
        if (mouseDrag.active) {
          try { ev.preventDefault(); } catch (_) {}
          if (dragSession && !dragSession.edge && dragSession.update) {
            var frac = computeDragFrac(dx, dy, mouseDrag.sx);
            dragSession.frac = frac;
            dragSession.update(frac, ev.clientX, ev.clientY);
          }
        }
      };
      var onUp = function (ev) {
        window.removeEventListener("mousemove", onMove, true);
        window.removeEventListener("mouseup", onUp, true);
        if (!mouseDrag) return;
        var m = mouseDrag; mouseDrag = null;
        if (dragSession) {
          var ds = dragSession; dragSession = null;
          self._suppressClickUntil = Date.now() + 450;
          if (!ds.edge && ds.finish) {
            var dx2 = ev.clientX - m.sx, dy2 = ev.clientY - m.sy, dt2 = Date.now() - m.t0;
            var f2 = ds.frac || 0;
            ds.finish(f2 > 0.25 || (Math.abs(dx2) > 50 && Math.abs(dx2) > Math.abs(dy2) * 1.15 && dt2 < 500));
          }
        }
      };
      window.addEventListener("mousemove", onMove, true);
      window.addEventListener("mouseup", onUp, true);
    }, { passive: true });

    stage.addEventListener("click", function (e) {
      if (self._suppressClickUntil && Date.now() < self._suppressClickUntil) return;
      handleStageTap(e.clientX, e.clientY, e.target);
    });

    // Vertical scroll tracking for current chapter & bottom auto-append
    root.querySelector("#nr-scroll").addEventListener("scroll", function () {
      if (self.st.destroyed || self.cfg.pageMode !== "vertical" || self.scrollRaf) return;
      self.scrollRaf = requestAnimationFrame(function () {
        self.scrollRaf = 0;
        if (!self.st.destroyed && self.cfg.pageMode === "vertical") self.updateVerticalOnScroll();
      });
    }, { passive: true });

    // Tail click retry on failure
    root.querySelector("#nr-tail-tip").addEventListener("click", function (e) {
      e.stopPropagation();
      if (self.st.tailError) self.appendNextFlow(false);
    });

    this.keyHandler = function (e) {
      if (self.st.destroyed) return;
      if (e.key === "Escape") { self._ovFn(); e.preventDefault(); return; }
      if (self.st.settingsOpen || self.st.tocOpen) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") { self.nextStep(false); e.preventDefault(); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { self.prevStep(); e.preventDefault(); }
      else if (e.key === "ArrowDown" && self.cfg.pageMode === "vertical") { self.scrollByScreen(0.6); e.preventDefault(); }
      else if (e.key === "ArrowUp" && self.cfg.pageMode === "vertical") { self.scrollByScreen(-0.6); e.preventDefault(); }
    };
    window.addEventListener("keydown", this.keyHandler);

    this.resizeHandler = function () {
      if (self.st.destroyed) return;
      if (self.cfg.pageMode !== "vertical") self.layoutPages(true);
    };
    window.addEventListener("resize", this.resizeHandler);
  };

  Reader.prototype.scrollByScreen = function (ratio) {
    var sc = this.el("nr-scroll");
    try { sc.scrollBy({ top: sc.clientHeight * ratio, behavior: "smooth" }); } catch (_) { sc.scrollTop += sc.clientHeight * ratio; }
  };

  Reader.prototype.resetCtrlTimerOnTouch = function () { if (this.st.controls) this.scheduleCtrlHide(3800); };
  Reader.prototype.scheduleCtrlHide = function (ms) {
    var self = this;
    clearTimeout(this.ctrlTimer);
    this.ctrlTimer = setTimeout(function () {
      if (!self.st.destroyed && !self.st.settingsOpen && !self.st.tocOpen && self.st.controls) self.setControls(false);
    }, ms || 3600);
  };

  Reader.prototype.setControls = function (on) {
    this.st.controls = !!on;
    this.root.classList.toggle("nr-ctrl-on", this.st.controls);
    if (this.st.controls) this.scheduleCtrlHide(5000);
    else clearTimeout(this.ctrlTimer);
      var tv = window.TV;
    if (tv && typeof tv.reconcile === "function") setTimeout(function () { try { tv.reconcile(); } catch (_) {} }, 30);
  };

  /* ---------------- Data & DOM blocks ---------------- */
  Reader.prototype.fetchCached = function (idx) {
    var self = this;
    var ch = this.chapters[idx] || {};
    var key = String(ch.id || ch.chapterUrl || ch.url || ch.cid || idx);
    if (this.cache.has(key)) {
      var c = this.cache.get(key);
      if (c && c.paras && c.paras.length) return Promise.resolve(c);
      this.cache.delete(key);
    }
    if (this._inflight && this._inflight[key]) return this._inflight[key];
    this._inflight = this._inflight || {};
    function tryFetch(n) {
      return fetchChapterContent(self.source, self.drama, ch, self.dramaId).catch(function (e) {
        if (n >= 1 || self.st.destroyed) throw e;
        return new Promise(function (r) { setTimeout(r, 650); }).then(function () { return tryFetch(n + 1); });
      });
    }
    var p = tryFetch(0).then(function (res) {
      delete self._inflight[key];
      var data = {
        paras: (res.paras && res.paras.length) ? res.paras : ["（本章暂无正文内容）"],
        title: res.title || ch.title || ch.name || ("第" + (idx + 1) + "章"),
        subPages: res.subPages || 1
      };
      self.cache.set(key, data);
      if (self.cache.size > 24) self.cache.delete(self.cache.keys().next().value);
      return data;
    }, function (err) {
      delete self._inflight[key];
      throw err;
    });
    this._inflight[key] = p;
    return p;
  };

  Reader.prototype.buildVertBlock = function (idx, data) {
    var sec = document.createElement("section");
    sec.className = "nr-ch-block";
    sec.setAttribute("data-bidx", String(idx));
    var html = '<h2 class="nr-b-title">' + escHtml(data.title) + "</h2>";
    for (var i = 0; i < data.paras.length; i++) html += "<p>" + escHtml(data.paras[i]) + "</p>";
    sec.innerHTML = html;
    return sec;
  };

  Reader.prototype.buildColBlock = function (idx, data) {
    var sec = document.createElement("section");
    sec.className = "nr-col-ch";
    sec.setAttribute("data-bidx", String(idx));
    var html = '<p class="nr-pg-title">' + escHtml(data.title) + "</p>";
    for (var i = 0; i < data.paras.length; i++) html += "<p>" + escHtml(data.paras[i]) + "</p>";
    sec.innerHTML = html;
    return sec;
  };

  /* ---------------- Vertical continuous flow ---------------- */
  Reader.prototype.startVerticalFlow = function (startIdx, pageRatio) {
    var self = this;
    startIdx = clamp(startIdx, 0, this.chapters.length - 1);
    var seq = ++this.st.flowSeq;
    this.st.minLoaded = startIdx;
    this.st.maxLoaded = startIdx;
    this.st.idx = startIdx;
    this.st.loading = true;
    this.st.tailError = false;
    this.el("nr-flow").innerHTML = "";
    this.el("nr-tail-tip").textContent = "";
    this.el("nr-msg").innerHTML = '<span class="nr-spin"></span>正在加载正文…';
    this.el("nr-msg").style.display = "block";
    this.syncUiForIdx();

    this.fetchCached(startIdx).then(function (data) {
      if (self.st.destroyed || seq !== self.st.flowSeq || self.cfg.pageMode !== "vertical") return;
      self.st.title = data.title;
      self.st.paras = data.paras;
      self.el("nr-flow").appendChild(self.buildVertBlock(startIdx, data));
      self.st.loading = false;
      self.el("nr-msg").style.display = "none";
      self.applyFontStyles();
      var sc = self.el("nr-scroll");
      sc.scrollTop = 0;
      if (pageRatio > 0) {
        requestAnimationFrame(function () {
          sc.scrollTop = Math.max(0, (sc.scrollHeight - sc.clientHeight) * pageRatio);
        });
      }
      self.syncUiForIdx();
      self.persistProgress();
      // Preload next chapter in background so continuous flow is ready immediately
      setTimeout(function () { if (!self.st.destroyed && seq === self.st.flowSeq) self.appendNextFlow(true); }, 180);
    }).catch(function (err) {
      if (self.st.destroyed || seq !== self.st.flowSeq) return;
      self.st.loading = false;
      self.el("nr-msg").innerHTML = '正文加载失败：' + escHtml((err && err.message) || err || "网络异常") + '<div style="margin-top:14px"><button type="button" class="nr-seek-btn" id="nr-retry-btn" style="padding:8px 22px;border-radius:18px;background:rgba(128,100,60,.16)">重试本章</button></div>';
      self.el("nr-msg").style.display = "block";
      var rb = self.el("nr-retry-btn");
      if (rb) rb.addEventListener("click", function (e) { e.stopPropagation(); self.startVerticalFlow(startIdx, 0); });
    });
  };

  Reader.prototype.appendNextFlow = function (silent) {
    var self = this;
    if (this.cfg.pageMode !== "vertical") return Promise.resolve(false);
    if (this.st.appending) return Promise.resolve(false);
    var nextIdx = this.st.maxLoaded + 1;
    var tip = this.el("nr-tail-tip");
    if (nextIdx >= this.chapters.length) {
      if (tip) tip.textContent = "已读到最后一章";
      return Promise.resolve(false);
    }
    this.st.appending = true;
    this.st.tailError = false;
    if (!silent && tip) tip.textContent = "正在加载下一章…";
    var seq = this.st.flowSeq;
    return this.fetchCached(nextIdx).then(function (data) {
      self.st.appending = false;
      if (self.st.destroyed || seq !== self.st.flowSeq || self.cfg.pageMode !== "vertical") return false;
      var flow = self.el("nr-flow");
      var block = self.buildVertBlock(nextIdx, data);
      // Keep chapters in order (append at end; nextIdx is always maxLoaded+1 so ascending order preserved)
      flow.appendChild(block);
      self.st.maxLoaded = nextIdx;
      if (tip) tip.textContent = "下一章已就绪，继续滑动阅读";
      setTimeout(function () { if (!self.st.destroyed && tip && !self.st.tailError) tip.textContent = ""; }, 1800);
      self.pruneTopBlocks();
      return true;
    }).catch(function (e) {
      self.st.appending = false;
      if (self.st.destroyed) return false;
      self.st.tailError = true;
      if (tip) tip.textContent = "下一章加载失败（点击重试）：" + ((e && e.message) || "网络异常");
      return false;
    });
  };

  Reader.prototype.pruneTopBlocks = function () {
    var flow = this.el("nr-flow"), sc = this.el("nr-scroll");
    while (this.st.minLoaded < this.st.idx - 4 && flow.children.length > 3) {
      var first = flow.querySelector('.nr-ch-block[data-bidx="' + this.st.minLoaded + '"]');
      if (!first) { this.st.minLoaded++; continue; }
      var nextSib = first.nextElementSibling;
      var h1 = first.getBoundingClientRect().height;
      var mTop = parseFloat(getComputedStyle(first).marginBottom || "0") || 0;
      var hRem = h1 + mTop + (nextSib ? (parseFloat(getComputedStyle(nextSib).marginTop || "0") || 0) : 0);
      flow.removeChild(first);
      sc.scrollTop = Math.max(0, sc.scrollTop - hRem);
      this.st.minLoaded++;
    }
  };

  Reader.prototype.updateVerticalOnScroll = function () {
    if (this.st.seekingVert) return;
    var sc = this.el("nr-scroll");
    if (!sc || this.el("nr-scroll").hidden) return;
    var blocks = this.el("nr-flow").querySelectorAll(".nr-ch-block");
    if (!blocks.length) return;
    var scRect = sc.getBoundingClientRect();
    var lineY = sc.scrollTop + sc.clientHeight * 0.28;
    var curIdx = this.st.idx;
    for (var i = 0; i < blocks.length; i++) {
      var topInScroll = blocks[i].getBoundingClientRect().top - scRect.top + sc.scrollTop;
      var bi = Number(blocks[i].getAttribute("data-bidx"));
      if (topInScroll <= lineY) curIdx = bi;
    }
    if (curIdx !== this.st.idx && curIdx >= this.st.minLoaded && curIdx <= this.st.maxLoaded) {
      this.st.idx = curIdx;
      this.syncUiForIdx();
      this.persistProgress();
    }
    var remain = sc.scrollHeight - (sc.scrollTop + sc.clientHeight);
    if (remain < sc.clientHeight * 1.7 || this.st.idx >= this.st.maxLoaded) {
      this.appendNextFlow(remain > sc.clientHeight * 1.4);
    }
  };

  /* ---------------- Horizontal continuous columns ---------------- */
  Reader.prototype.startPaginatedFlow = function (startIdx, targetPage) {
    var self = this;
    startIdx = clamp(startIdx, 0, this.chapters.length - 1);
    var seq = ++this.st.flowSeq;
    this.st.minLoaded = startIdx;
    this.st.maxLoaded = startIdx;
    this.st.idx = startIdx;
    this.st.page = 0;
    this.st.pages = 1;
    this.st.loading = true;
    this.el("nr-cols").innerHTML = "";
    this.el("nr-msg").innerHTML = '<span class="nr-spin"></span>正在加载正文…';
    this.el("nr-msg").style.display = "block";
    this.syncUiForIdx();

    this.fetchCached(startIdx).then(function (data) {
      if (self.st.destroyed || seq !== self.st.flowSeq || self.cfg.pageMode === "vertical") return;
      self.st.paras = data.paras;
      self.st.title = data.title;
      self.el("nr-cols").appendChild(self.buildColBlock(startIdx, data));
      self.st.loading = false;
      self.el("nr-msg").style.display = "none";
      self.applyVisual();
      self.layoutPages(false, targetPage || 0);
      self.appendNextColumns(true);
    }).catch(function (err) {
      if (self.st.destroyed || seq !== self.st.flowSeq) return;
      self.st.loading = false;
      self.el("nr-msg").innerHTML = '正文加载失败：' + escHtml((err && err.message) || err || "网络异常") + '<div style="margin-top:14px"><button type="button" class="nr-seek-btn" id="nr-retry-btn2" style="padding:8px 22px;border-radius:18px;background:rgba(128,100,60,.16)">重试本章</button></div>';
      self.el("nr-msg").style.display = "block";
      var rb = self.el("nr-retry-btn2");
      if (rb) rb.addEventListener("click", function (e) { e.stopPropagation(); self.startPaginatedFlow(startIdx, 0); });
    });
  };

  Reader.prototype.appendNextColumns = function (silent) {
    var self = this;
    if (this.cfg.pageMode === "vertical") return Promise.resolve({ appended: false });
    if (this.st.appending) return Promise.resolve({ appended: false });
    var nextIdx = this.st.maxLoaded + 1;
    if (nextIdx >= this.chapters.length) return Promise.resolve({ appended: false });
    this.st.appending = true;
    if (!silent) this.showCornerTip("正在加载下一章…");
    var seq = this.st.flowSeq;
    var curPage = this.st.page;
    return this.fetchCached(nextIdx).then(function (data) {
      self.st.appending = false;
      if (!silent) self.hideCornerTip();
      if (self.st.destroyed || seq !== self.st.flowSeq || self.cfg.pageMode === "vertical") return { appended: false };
      var cols = self.el("nr-cols");
      var block = self.buildColBlock(nextIdx, data);
      cols.appendChild(block);
      self.st.maxLoaded = nextIdx;
      self.layoutPages(false, curPage);
      var firstPage = self.blockFirstPage(nextIdx);
      return { appended: true, firstPage: firstPage };
    }).catch(function (e) {
      self.st.appending = false;
      if (!silent) self.showCornerTip("下一章加载失败：" + ((e && e.message) || "网络异常"));
      setTimeout(function () { if (!self.st.destroyed) self.hideCornerTip(); }, 2400);
      return { appended: false };
    });
  };

  Reader.prototype.prependPrevColumns = function () {
    var self = this;
    if (this.st.prepending || this.st.minLoaded <= 0 || this.cfg.pageMode === "vertical") return;
    var prevIdx = this.st.minLoaded - 1;
    this.st.prepending = true;
    this.showCornerTip("正在加载上一章…");
    var seq = this.st.flowSeq;
    this.fetchCached(prevIdx).then(function (data) {
      self.st.prepending = false;
      self.hideCornerTip();
      if (self.st.destroyed || seq !== self.st.flowSeq || self.cfg.pageMode === "vertical") return;
      var cols = self.el("nr-cols");
      var block = self.buildColBlock(prevIdx, data);
      cols.insertBefore(block, cols.firstChild);
      self.st.minLoaded = prevIdx;
      self.layoutPages(false, 0);
      // Jump to last page of the newly prepended chapter for natural backward reading
      var nextBlockPage = self.blockFirstPage(self.st.minLoaded + 1);
      var target = Math.max(0, (nextBlockPage != null ? nextBlockPage : 1) - 1);
      self.moveToPage(target, true);
    }).catch(function () {
      self.st.prepending = false;
      self.hideCornerTip();
    });
  };

  Reader.prototype.blockFirstPage = function (bIdx) {
    var cols = this.el("nr-cols");
    var b = cols.querySelector('.nr-col-ch[data-bidx="' + bIdx + '"]');
    if (!b) return null;
    var W = nrPageWidth(this.root);
    var step = W + PAGE_GAP;
    if (step <= 0) return 0;
    // Use first child element inside block to find its exact horizontal position
    var probe = b.firstElementChild || b;
    var contentX = (probe.getBoundingClientRect().left - cols.getBoundingClientRect().left) + this.st.page * step;
    return clamp(Math.floor(contentX / step + 0.08), 0, Math.max(0, this.st.pages - 1));
  };

  Reader.prototype.showCornerTip = function (txt) {
    var t = this.el("nr-corner-tip");
    if (!t) return;
    t.textContent = txt;
    t.style.display = "block";
    clearTimeout(this.tipTimer);
    this.tipTimer = setTimeout(function (t) { t.style.display = "none"; }, 3200, t);
  };
  Reader.prototype.hideCornerTip = function () {
    var t = this.el("nr-corner-tip");
    if (t) t.style.display = "none";
  };

  /* ---------------- Unified navigation ---------------- */
  Reader.prototype.switchMode = function () {
    this.cancelActiveTurn(false);
    var idx = this.st.idx, page = this.st.page;
    if (this.cfg.pageMode === "vertical") {
      this.st.controls = false;
      this.root.classList.remove("nr-ctrl-on");
      this.applyVisual();
      this.startVerticalFlow(idx, 0);
    } else {
      this.applyVisual();
      this.startPaginatedFlow(idx, 0);
    }
  };

  Reader.prototype.rebuildMode = function (keepPage) { this.switchMode(); };

  Reader.prototype.layoutPages = function (keepRatio, explicitPage) {
    if (this.cfg.pageMode === "vertical") return;
    this.cancelActiveTurn(false);
    var cols = this.el("nr-cols"), pager = this.el("nr-pager"), vp = this.el("nr-viewport");
    if (!cols || !pager || pager.hidden || !pager.clientWidth) return;
    vp.style.setProperty("padding-left", PAGE_PAD_X + "px", "important");
    vp.style.setProperty("padding-right", PAGE_PAD_X + "px", "important");
    var W = nrPageWidth(this.root);
    var H = vp.clientHeight - 10;
    if (W < 80 || H < 80) return;
    pager.style.setProperty("left", PAGE_PAD_X + "px", "important");
    pager.style.setProperty("right", PAGE_PAD_X + "px", "important");
    pager.style.setProperty("top", "4px", "important");
    pager.style.setProperty("bottom", "6px", "important");
    pager.style.setProperty("width", W + "px", "important");
    pager.style.setProperty("height", H + "px", "important");
    cols.style.boxSizing = "border-box";
    cols.style.setProperty("width", W + "px", "important");
    cols.style.columnWidth = W + "px";
    cols.style.columnGap = PAGE_GAP + "px";
    cols.style.columnFill = "auto";
    cols.style.position = "relative";
    cols.style.height = H + "px";
    cols.style.lineHeight = "1.95";
    var prevRatio = this.st.pages > 1 ? this.st.page / (this.st.pages - 1) : 0;
    var prevPage = this.st.page;
    cols.style.transform = "translate3d(0px,0,0)";
    var kids = cols.querySelectorAll("p");
    var baseLeft = cols.getBoundingClientRect().left;
    var maxRight = cols.getBoundingClientRect().right;
    for (var i = 0; i < kids.length; i++) {
      var rr = kids[i].getBoundingClientRect();
      if (rr.right > maxRight) maxRight = rr.right;
    }
    var total = Math.max(1, Math.ceil((maxRight - baseLeft - 0.5) / (W + PAGE_GAP)));
    this.st.pages = total;
    if (explicitPage != null) this.st.page = clamp(explicitPage, 0, total - 1);
    else if (keepRatio) this.st.page = clamp(Math.round(prevRatio * (total - 1)), 0, total - 1);
    else this.st.page = clamp(prevPage, 0, total - 1);
    this.moveToPage(this.st.page, false);
  };

  Reader.prototype.setColsPageImmediate = function (p) {
    var cols = this.el("nr-cols"), vp = this.el("nr-viewport");
    if (!cols || !vp) return;
    var step = nrPageWidth(this.root) + PAGE_GAP;
    cols.style.transition = "none";
    cols.style.transform = "translate3d(" + (-p * step) + "px,0,0)";
    // Re-enable stylesheet transition next frame only for non-overlay safety
    var self = this;
    clearTimeout(this._colsTrTimer);
    this._colsTrTimer = setTimeout(function () { if (!self.st.destroyed && cols) cols.style.transition = "none"; }, 40);
  };

  Reader.prototype.cancelActiveTurn = function (landTarget) {
    var t = this._activeTurn;
    this._activeTurn = null;
    if (t) t.cancel(landTarget !== false);
    this.st.turning = false;
  };

  Reader.prototype.updateChapterForPage = function (p) {
    var cols = this.el("nr-cols"), vp = this.el("nr-viewport");
    if (!cols || !vp) return;
    var W = nrPageWidth(this.root);
    var blocks = cols.querySelectorAll(".nr-col-ch");
    var colsLeft = cols.getBoundingClientRect().left;
    var step = W + PAGE_GAP;
    var targetLeft = p * step + step * 0.15;
    var activeIdx = this.st.idx;
    for (var i = 0; i < blocks.length; i++) {
      var probe = blocks[i].firstElementChild || blocks[i];
      var startX = probe.getBoundingClientRect().left - colsLeft;
      if (startX <= targetLeft + step * 0.45) activeIdx = Number(blocks[i].getAttribute("data-bidx"));
    }
    if (activeIdx !== this.st.idx) {
      this.st.idx = activeIdx;
      this.syncUiForIdx();
      this.persistProgress();
    } else {
      this.updateFootInfo();
    }
  };

  /* Build a crisp DOM snapshot of a given page for overlay transitions (no live reflow / text jitter). */
  Reader.prototype.buildPageLeafContent = function (pageIndex, bg) {
    var vp = this.el("nr-viewport"), cols = this.el("nr-cols");
    var W = nrPageWidth(this.root);
    var step = W + PAGE_GAP;
    var holder = document.createElement("div");
    holder.className = "nr-leaf-face";
    holder.style.background = bg;
    var pad = document.createElement("div");
    pad.className = "nr-leaf-pad";
    var cl = cols.cloneNode(true);
    cl.removeAttribute("id");
    cl.querySelectorAll("[id]").forEach(function (n) { n.removeAttribute("id"); });
    cl.style.transition = "none";
    cl.style.width = W + "px";
    cl.style.transform = "translate3d(" + (-pageIndex * step) + "px,0,0)";
    pad.appendChild(cl);
    holder.appendChild(pad);
    return holder;
  };

  /* Build a full-stage page snapshot including top chapter header and bottom footer (r22 full-page turn). */
  Reader.prototype.buildFullPageSnapshot = function (pageIndex, bg, transparentBg) {
    var root = this.root, stage = root.querySelector("#nr-stage"), vp = this.el("nr-viewport");
    var head = root.querySelector(".nr-ch-head"), foot = root.querySelector(".nr-foot");
    var sr = stage.getBoundingClientRect(), vr = vp.getBoundingClientRect();
    var sw = stage.clientWidth || Math.round(sr.width) || vp.clientWidth;
    var sh = stage.clientHeight || Math.round(sr.height) || vp.clientHeight;
    var holder = document.createElement("div");
    holder.className = "nr-page-snap";
    holder.style.cssText = "position:absolute;left:0;top:0;width:" + sw + "px;height:" + sh + "px;overflow:hidden;box-sizing:border-box;background:" + (transparentBg ? "transparent" : bg) + ";color:" + (getComputedStyle(root).color || "#2d2822") + ";";
    function stripIds(el) {
      el.removeAttribute("id");
      el.querySelectorAll("[id]").forEach(function (n) { n.removeAttribute("id"); });
      return el;
    }
    if (head) {
      var hc = stripIds(head.cloneNode(true));
      hc.style.cssText = "position:absolute;left:0;top:0;width:" + sw + "px;height:" + head.offsetHeight + "px;margin:0;right:auto;bottom:auto;box-sizing:border-box;";
      holder.appendChild(hc);
    }
    var bodyLeaf = this.buildPageLeafContent(pageIndex, bg);
    bodyLeaf.style.cssText = "position:absolute;left:" + (vr.left - sr.left) + "px;top:" + (vr.top - sr.top) + "px;width:" + vp.clientWidth + "px;height:" + vp.clientHeight + "px;right:auto;bottom:auto;overflow:hidden;background:" + (transparentBg ? "transparent" : bg) + ";";
    if (transparentBg) {
      bodyLeaf.style.background = "transparent";
      Array.prototype.forEach.call(bodyLeaf.querySelectorAll(".nr-leaf-face"), function (n) { n.style.background = "transparent"; });
    }
    holder.appendChild(bodyLeaf);
    if (foot) {
      var fc = stripIds(foot.cloneNode(true));
      fc.style.cssText = "position:absolute;left:0;bottom:0;width:" + sw + "px;height:" + foot.offsetHeight + "px;margin:0;right:auto;top:auto;box-sizing:border-box;";
      var pct = this.chapters.length > 1 ? Math.round((this.st.idx / (this.chapters.length - 1)) * 100) : 100;
      var pgTxt = "第 " + (this.st.idx + 1) + "/" + this.chapters.length + " 章 · " + pct + "%" + " · 第 " + (pageIndex + 1) + "/" + Math.max(1, this.st.pages) + " 页";
      if (fc.lastElementChild) fc.lastElementChild.textContent = pgTxt;
      holder.appendChild(fc);
    }
    return holder;
  };

  /* Shared frame driver for overlay animation; returns handle with finish/cancel/update. */
  Reader.prototype._driveTurnFrames = function (renderAtFrac, done, durationMs) {
    var self = this, raf = 0, finished = false;
    function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function startAnim(fromF, toF, dur, cb) {
      cancelAnimationFrame(raf);
      var t0 = performance.now();
      function frame(now) {
        if (finished) return;
        var t = Math.min(1, (now - t0) / Math.max(1, dur));
        renderAtFrac(fromF + (toF - fromF) * ease(t));
        if (t < 1) raf = requestAnimationFrame(frame);
        else { finished = true; cb && cb(); }
      }
      raf = requestAnimationFrame(frame);
    }
    startAnim(0, 1, durationMs, done);
    return {
      update: function (f) { if (!finished) { cancelAnimationFrame(raf); renderAtFrac(Math.max(0, Math.min(1, f))); } },
      finish: function (commit, cb) {
        if (finished) return;
        var curT = this._lastF || 0;
        startAnim(curT, commit ? 1 : 0, Math.max(120, Math.round((commit ? (1 - curT) : curT) * durationMs)), cb || done);
      },
      setFrac: function (f) { this._lastF = f; renderAtFrac(f); },
      cancel: function () { finished = true; cancelAnimationFrame(raf); }
    };
  };

  /* Interactive / automatic page transition supporting cover, simulation (true 3D book curl), smooth and none. */
  // Qimao-style 3D oblique-axis paper curl (r21 exact page-space rigid rotation)
  // r22 Qimao-style oblique paper curl: pure 2D two-segment affine fold (no WebGL/3D perspective flicker),
  // full-page snapshot including .nr-ch-head & .nr-foot, 1:1 finger tracking from any start position.
  /* r23 Qimao true simulation curl: pre-rendered bitmap snapshots + single locked crease normal + one 2D canvas compositor.
     Why bitmap snapshots: multi-column DOM clones inside CSS clip-path/matrix caused Chromium column-box repaint offsets,
     sliced text strips and per-frame glyph raster flicker. Bitmaps are rasterized ONCE at session start and only composited
     per frame, so text never reflows, never flickers, and paper back bleed-through is exact mirrored texture. */
  function nrFontShorthand(cs) {
    return (cs.fontStyle || "normal") + " " + (cs.fontWeight || "400") + " " + (cs.fontSize || "18px") + " " + (cs.fontFamily || "sans-serif");
  }
  function nrEffectiveOpacity(el, stopEl) {
    var o = 1, cur = el, guard = 0;
    while (cur && cur !== stopEl && guard < 16) {
      var v = parseFloat(getComputedStyle(cur).opacity);
      if (!isNaN(v)) o *= v;
      cur = cur.parentNode; guard++;
    }
    return clamp(o, 0, 1);
  }
  function nrCollectTextRuns(el, bandMin, bandMax, rootLeft, rootTop, stopOpacityEl, out, ctx, overrideText, alignRightEdge, xShift) {
    var cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return;
    var alpha = nrEffectiveOpacity(el, stopOpacityEl || document.body);
    if (alpha <= 0.01) return;
    var font = nrFontShorthand(cs);
    var fs = parseFloat(cs.fontSize) || 18;
    ctx.save();
    ctx.font = font;
    var m = ctx.measureText("国AgW");
    var asc = m.fontBoundingBoxAscent || fs * 0.88;
    var desc = m.fontBoundingBoxDescent || fs * 0.22;
    var emH = Math.max(1, asc + desc);
    var ls = cs.letterSpacing || "0px";

    function emitRun(text, x, bottom, top) {
      if (!text) return;
      var h = Math.max(1, bottom - top);
      var baseline = top + (h - emH) * 0.5 + asc;
      if (alignRightEdge !== null && alignRightEdge !== undefined) {
        var w = ctx.measureText(text).width;
        x = alignRightEdge - w;
      }
      out.push({ text: text, x: x, baseline: baseline, font: font, color: cs.color || "#2d2822", alpha: alpha, ls: ls });
    }

    if (overrideText !== null && overrideText !== undefined) {
      var sr = el.getBoundingClientRect();
      emitRun(String(overrideText), sr.left - rootLeft, sr.bottom - rootTop, sr.top - rootTop);
      ctx.restore();
      return;
    }

    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    var node, range = document.createRange();
    while ((node = walker.nextNode())) {
      var txt = node.nodeValue || "";
      if (!txt.trim()) continue;
      var runs = [], cur = null;
      for (var i = 0; i < txt.length; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        var r = range.getBoundingClientRect();
        if (!r || (r.width === 0 && r.height === 0)) { cur = null; continue; }
        if (!cur || Math.abs(r.top - cur.top) > 2.5) {
          cur = { left: r.left, right: r.right, top: r.top, bottom: r.bottom, text: txt.charAt(i) };
          runs.push(cur);
        } else {
          cur.text += txt.charAt(i);
          if (r.right > cur.right) cur.right = r.right;
          if (r.bottom > cur.bottom) cur.bottom = r.bottom;
        }
      }
      for (var k = 0; k < runs.length; k++) {
        var run = runs[k];
        if (bandMax !== null && bandMax !== undefined) {
          var midX = (run.left + run.right) * 0.5;
          if (midX < bandMin - 1 || midX > bandMax + 1) continue;
        }
        emitRun(run.text, run.left + (xShift || 0) - rootLeft, run.bottom - rootTop, run.top - rootTop);
      }
    }
    ctx.restore();
  }

  Reader.prototype._renderPageBitmap = function (pageIndex, bg, W, H, dpr) {
    var root = this.root, cols = this.el("nr-cols"), vp = this.el("nr-viewport");
    var head = root.querySelector(".nr-ch-head"), foot = root.querySelector(".nr-foot");
    var cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(W * dpr));
    cv.height = Math.max(1, Math.round(H * dpr));
    var ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    var fg = this.cfg.night ? "#cfcfcf" : "#2d2822";
    var rootRect = root.getBoundingClientRect();
    var rootLeft = rootRect.left, rootTop = rootRect.top;

    // Body text runs from live multi-column DOM for exact line breaks and positions
    var runs = [];
    if (cols && vp && vp.clientWidth > 80) {
      var bandW = nrPageWidth(this.root);
      var step = bandW + PAGE_GAP;
      var colsLeftScreen = cols.getBoundingClientRect().left;
      var bandMin = colsLeftScreen + pageIndex * step;
      var bandMax = bandMin + bandW;
      var vpPadLeft = parseFloat(getComputedStyle(vp).paddingLeft) || 22;
      var shiftX = (vp.getBoundingClientRect().left + vpPadLeft) - bandMin;
      var pEls = cols.querySelectorAll("p");
      for (var i = 0; i < pEls.length; i++) {
        var pEl = pEls[i], pr = pEl.getBoundingClientRect();
        if (pr.width > 0 && pr.right < bandMin - 2) continue;
        if (pr.width > 0 && pr.width <= bandW + 6 && pr.left > bandMax + 2) continue;
        nrCollectTextRuns(pEl, bandMin, bandMax, rootLeft, rootTop, root, runs, ctx, null, null, shiftX);
      }
    }
    for (var r0 = 0; r0 < runs.length; r0++) {
      var it = runs[r0];
      ctx.globalAlpha = it.alpha;
      ctx.fillStyle = it.color || fg;
      ctx.font = it.font;
      try { if (ctx.letterSpacing !== undefined) ctx.letterSpacing = it.ls; } catch (_) {}
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(it.text, it.x, it.baseline);
    }

    // Header (book title + chapter pos) & footer (author + page progress) at exact live positions
    var chromeRuns = [];
    if (head) {
      var spans = head.children;
      if (spans.length) {
        for (var h0 = 0; h0 < spans.length; h0++) nrCollectTextRuns(spans[h0], null, null, rootLeft, rootTop, root, chromeRuns, ctx, null, null);
      } else {
        nrCollectTextRuns(head, null, null, rootLeft, rootTop, root, chromeRuns, ctx, null, null);
      }
    }
    if (foot) {
      var fSpans = foot.children;
      var pct = this.chapters.length > 1 ? Math.round((this.st.idx / (this.chapters.length - 1)) * 100) : 100;
      var pgTxt = "第 " + (this.st.idx + 1) + "/" + this.chapters.length + " 章 · " + pct + "% · 第 " + (pageIndex + 1) + "/" + Math.max(1, this.st.pages) + " 页";
      if (fSpans.length) {
        nrCollectTextRuns(fSpans[0], null, null, rootLeft, rootTop, root, chromeRuns, ctx, null, null);
        nrCollectTextRuns(fSpans[fSpans.length - 1], null, null, rootLeft, rootTop, root, chromeRuns, ctx, pgTxt, null);
      } else {
        nrCollectTextRuns(foot, null, null, rootLeft, rootTop, root, chromeRuns, ctx, pgTxt, null);
      }
    }
    for (var r1 = 0; r1 < chromeRuns.length; r1++) {
      var ci = chromeRuns[r1];
      ctx.globalAlpha = ci.alpha;
      ctx.fillStyle = ci.color || fg;
      ctx.font = ci.font;
      try { if (ctx.letterSpacing !== undefined) ctx.letterSpacing = ci.ls; } catch (_) {}
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(ci.text, ci.x, ci.baseline);
    }
    ctx.globalAlpha = 1;
    return cv;
  };

  Reader.prototype._beginQimaoCurl = function (overlay, oldP, targetP, dir, bg) {
    var self = this;
    overlay.className = "nr-turn-overlay nr-turn-simulation nr-curl2d nr-curl2d-soft";
    var root = this.root;
    var rr = root.getBoundingClientRect();
    var W = root.clientWidth || Math.round(rr.width) || window.innerWidth || 360;
    var H = root.clientHeight || Math.round(rr.height) || window.innerHeight || 640;
    var dpr = Math.min(window.devicePixelRatio || 1, 2.6);
    overlay.style.cssText = "position:absolute;left:0;top:0;width:" + W + "px;height:" + H + "px;right:auto;bottom:auto;z-index:40;margin:0;padding:0;background:" + bg + ";overflow:hidden;pointer-events:none;perspective:none;-webkit-perspective:none;transform-style:flat;transform:none;isolation:isolate;";
    overlay.innerHTML = "";

    if (!document.getElementById("nr-curl2d-r23-style")) {
      var st = document.createElement("style");
      st.id = "nr-curl2d-r23-style";
      st.textContent = "#novel-reader .nr-curl2d{transform-style:flat!important;perspective:none!important;-webkit-perspective:none!important}" +
        "#novel-reader .nr-curl2d canvas{display:block;transform:none!important;backface-visibility:visible!important}" +
        "#novel-reader.nr-curl-active, #novel-reader.nr-curl-active *{scrollbar-width:none!important;-ms-overflow-style:none!important}" +
        "#novel-reader.nr-curl-active ::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}";
      document.head.appendChild(st);
    }
    root.classList.add("nr-curl-active");

    var tStart = (typeof performance !== "undefined" ? performance.now() : Date.now());
    var bmpOld = this._renderPageBitmap(oldP, bg, W, H, dpr);
    var bmpTarget = this._renderPageBitmap(targetP, bg, W, H, dpr);
    var buildMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - tStart;

    var cv = document.createElement("canvas");
    cv.width = bmpOld.width; cv.height = bmpOld.height;
    cv.style.cssText = "display:block;width:" + W + "px;height:" + H + "px;transform:none;";
    overlay.appendChild(cv);
    var ctx = cv.getContext("2d");

    // Offscreen paper-sheet layer: multi-slice arc-length curved surface composed once, shaded via source-atop, then composited.
    var flapCv = document.createElement("canvas");
    flapCv.width = cv.width; flapCv.height = cv.height;
    var fctx = flapCv.getContext("2d");

    // Start grip point (root-local coordinates)
    var pending = this._pendingGrip;
    this._pendingGrip = null;
    var startLocal = pending ? { x: pending.x - rr.left, y: pending.y - rr.top } : { x: dir > 0 ? W - 14 : 14, y: H * 0.85 };
    startLocal.x = clamp(startLocal.x, 0, W);
    startLocal.y = clamp(startLocal.y, 0, H);

    // Locked crease normal n: dir>0 points toward right (lifting side), dir<0 toward left.
    // Vertical slant biased by start corner so bottom-right / top-left corner peels feel natural (Qimao oblique crease).
    var gyNorm = clamp((startLocal.y - H * 0.46) / (H * 0.54), -1, 1);
    var alphaDeg = clamp(Math.abs(gyNorm) * 24 + 14, 14, 36);
    var alphaRad = alphaDeg * Math.PI / 180;
    var nx = (dir > 0 ? 1 : -1) * Math.cos(alphaRad);
    var ny = (gyNorm < -0.04 ? -1 : 1) * Math.sin(alphaRad);
    var lenN = Math.hypot(nx, ny); nx /= lenN; ny /= lenN;

    var pageRect = [[0, 0], [W, 0], [W, H], [0, H]];
    var cMin = Infinity, cMax = -Infinity;
    for (var ci = 0; ci < 4; ci++) {
      var prj = nx * pageRect[ci][0] + ny * pageRect[ci][1];
      if (prj < cMin) cMin = prj;
      if (prj > cMax) cMax = prj;
    }
    var cStart = cMax + 8, cEnd = cMin - 8;
    var spanTotal = cStart - cEnd;

    function clipHalfPlane(pts, keepBelow, limit) {
      var out = [];
      for (var i = 0; i < pts.length; i++) {
        var A = pts[i], B = pts[(i + 1) % pts.length];
        var dA = nx * A[0] + ny * A[1] - limit;
        var dB = nx * B[0] + ny * B[1] - limit;
        var inA = keepBelow ? (dA <= 0.001) : (dA >= -0.001);
        var inB = keepBelow ? (dB <= 0.001) : (dB >= -0.001);
        if (inA) out.push(A);
        if ((inA && !inB) || (!inA && inB)) {
          var t = dA / (dA - dB);
          out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]);
        }
      }
      return out;
    }
    function tracePoly(points) {
      ctx.beginPath();
      for (var i = 0; i < points.length; i++) {
        if (i === 0) ctx.moveTo(points[i][0], points[i][1]);
        else ctx.lineTo(points[i][0], points[i][1]);
      }
      ctx.closePath();
    }

    var lastFrac = 0;
    var isNight = !!this.cfg.night;

    // Finite clipped strip between normal coords c0 and c1 (never uses infinite gradient pad spread)
    function drawShadowStrip(c0, c1, rgbaAtC0, rgbaAtC1) {
      var tx = -ny, ty = nx, far = W + H + 100;
      var poly = [
        [c0 * nx - far * tx, c0 * ny - far * ty],
        [c0 * nx + far * tx, c0 * ny + far * ty],
        [c1 * nx + far * tx, c1 * ny + far * ty],
        [c1 * nx - far * tx, c1 * ny - far * ty]
      ];
      ctx.save();
      tracePoly(poly); ctx.clip();
      var g = ctx.createLinearGradient(c0 * nx, c0 * ny, c1 * nx, c1 * ny);
      g.addColorStop(0, rgbaAtC0);
      g.addColorStop(1, rgbaAtC1);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    // r24-soft-paper-curl: arc-length integrated flexible sheet (soft paper, no rigid hinge plane)
    function sigmaLookup(table, uNorm, L) {
      var r = clamp(uNorm, 0, 1), n = table.length - 1;
      var pos = r * n, idx = Math.min(n - 1, Math.floor(pos)), frac = pos - idx;
      return table[idx] * (1 - frac) + table[idx + 1] * frac;
    }

    function buildBendProfile(L, f) {
      var b0Deg = 5 + 152 * Math.pow(f, 1.8);
      var btDeg = 134 + 44 * Math.sin(Math.min(1, f * 1.1) * Math.PI * 0.5);
      var b0 = b0Deg * Math.PI / 180, bt = btDeg * Math.PI / 180;
      var pExp = 0.88;
      var N = 96;
      var xs = [0], zs = [0], betas = [b0];
      var maxX = 0, minX = 0, maxZ = 0, sumX = 0;
      for (var i = 1; i <= N; i++) {
        var rp = (i - 1) / N, rc = i / N;
        var bp = b0 + (bt - b0) * Math.pow(rp, pExp);
        var bc = b0 + (bt - b0) * Math.pow(rc, pExp);
        var dx = 0.5 * (Math.cos(bp) + Math.cos(bc)) / N * L;
        var dz = 0.5 * (Math.sin(bp) + Math.sin(bc)) / N * L;
        sumX += dx;
        var z = zs[i - 1] + dz;
        xs.push(sumX); zs.push(z); betas.push(bc);
        if (sumX > maxX) maxX = sumX;
        if (sumX < minX) minX = sumX;
        if (z > maxZ) maxZ = z;
      }
      return { xs: xs, zs: zs, b0: b0, bt: bt, p: pExp, maxX: maxX, minX: minX, maxZ: maxZ };
    }

    function drawFrame(f) {
      f = clamp(f, 0, 1);
      lastFrac = f;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      if (f <= 0.0005) {
        ctx.drawImage(bmpOld, 0, 0, W, H);
        return;
      }
      ctx.drawImage(bmpTarget, 0, 0, W, H);
      if (f >= 0.9995) return;

      var u = f * 0.92 + f * f * 0.08;
      var C = cStart - u * spanTotal;
      var L = cMax - C;
      if (L < 2) {
        ctx.drawImage(bmpOld, 0, 0, W, H);
        return;
      }
      var prof = buildBendProfile(L, f);
      var xs = prof.xs;
      var NS = xs.length - 1;

      var sinCurve = Math.sin(Math.min(1, f * 1.15) * Math.PI);

      // 1) Soft shadows cast onto revealed target page (strictly outside stationary reading zone)
      ctx.save();
      tracePoly(pageRect); ctx.clip();
      var crestN = C + prof.maxX;
      if (crestN > C - 20 && crestN < cMax + 120) {
        var swW = 38 + 52 * sinCurve;
        drawShadowStrip(crestN + swW * 0.35, crestN + swW, "rgba(52,35,14,0)", "rgba(52,35,14," + (0.05 + 0.09 * sinCurve).toFixed(3) + ")");
        drawShadowStrip(crestN, crestN + swW * 0.35, "rgba(52,35,14," + (0.08 + 0.11 * sinCurve).toFixed(3) + ")", "rgba(52,35,14,0.03)");
      }
      ctx.restore();

      // 2) Stationary half-plane of current page (n.p <= C), opaque bitmap
      var statPts = clipHalfPlane(pageRect, true, C);
      if (statPts.length >= 3) {
        ctx.save();
        tracePoly(statPts); ctx.clip();
        ctx.drawImage(bmpOld, 0, 0, W, H);
        ctx.restore();
      }

      // 3) Build flexible sheet on offscreen canvas via arc-length slices (ascending arc -> strictly ascending Z depth order)
      fctx.setTransform(1, 0, 0, 1, 0, 0);
      fctx.clearRect(0, 0, flapCv.width, flapCv.height);
      fctx.imageSmoothingEnabled = true;
      try { fctx.imageSmoothingQuality = "medium"; } catch (_) {}

      var ds = L / NS;
      var overlapEps = Math.max(0.65, ds * 0.14);
      var tAnchor = -ny * startLocal.x + nx * startLocal.y;
      // Conical roll taper: real corner peel forms a cone with smaller circumference toward the grabbed corner
      var coneTaper = 0.08 + 0.15 * Math.abs(gyNorm);

      for (var j = 0; j < NS; j++) {
        var u0 = j * ds, u1 = (j + 1) * ds;
        var sA = C + u0, sB = C + u1;
        var sigA = C + xs[j], sigB = C + xs[j + 1];
        var k = (sigB - sigA) / ds;
        var rMid = ((u0 + u1) * 0.5) / L;
        var betaMid = prof.b0 + (prof.bt - prof.b0) * Math.pow(rMid, prof.p);
        var isBack = Math.cos(betaMid) < 0;

        // Tangential scale smoothly tapers along the curl toward the grabbed corner -> curved fan silhouette & rounded tip
        var st = 1 - coneTaper * Math.pow(rMid, 1.15);
        var B0 = sigA - k * sA;
        var B1 = (1 - st) * tAnchor;

        var saDraw = Math.max(cMin - 1, sA - overlapEps);
        var sbDraw = Math.min(cMax + 1, sB + overlapEps);
        var polyMat = clipHalfPlane(clipHalfPlane(pageRect, false, saDraw), true, sbDraw);
        if (polyMat.length < 3) continue;

        // Linear map in (n, T) basis: s' = k*s + B0, t' = st*t + B1 (exact 2x2 affine per slice)
        var a = k * nx * nx + st * ny * ny;
        var b = (k - st) * nx * ny;
        var cm = b;
        var dm = k * ny * ny + st * nx * nx;
        var e = B0 * nx - B1 * ny;
        var ft = B0 * ny + B1 * nx;

        fctx.save();
        fctx.setTransform(dpr * a, dpr * b, dpr * cm, dpr * dm, dpr * e, dpr * ft);
        fctx.beginPath();
        for (var pi = 0; pi < polyMat.length; pi++) {
          if (pi === 0) fctx.moveTo(polyMat[pi][0], polyMat[pi][1]);
          else fctx.lineTo(polyMat[pi][0], polyMat[pi][1]);
        }
        fctx.closePath();
        fctx.clip();

        // Opaque paper substrate (never transparent, never bare background)
        fctx.globalAlpha = 1;
        fctx.fillStyle = bg;
        fctx.fillRect(-W, -H, W * 3, H * 3);

        var absK = Math.abs(k);
        var inkFade = clamp((absK - 0.13) / 0.24, 0, 1);
        inkFade = inkFade * inkFade * (3 - 2 * inkFade);
        if (inkFade > 0.01) {
          if (!isBack) {
            fctx.globalAlpha = inkFade;
            fctx.drawImage(bmpOld, 0, 0, W, H);
          } else {
            // Paper back: warm solid stock with soft mirrored ink bleed-through (smoothly faded near edge-on bend)
            fctx.globalAlpha = (isNight ? 0.20 : 0.26) * inkFade;
            fctx.drawImage(bmpOld, 0, 0, W, H);
          }
        }
        fctx.globalAlpha = 1;
        fctx.fillStyle = isNight ? "rgba(56,60,72,0.20)" : "rgba(236,218,174,0.17)";
        fctx.fillRect(-W, -H, W * 3, H * 3);
        fctx.restore();
      }

      // 4) Smooth cylindrical lighting & paper tint applied once over the sheet's exact alpha union (no slice banding)
      // Use exact min/max screen normal of sampled curve relative to n origin
      var sigLo = C + prof.minX, sigHi = C + prof.maxX;
      if (sigHi - sigLo < 6) sigHi = sigLo + 6;
      fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fctx.globalCompositeOperation = "source-atop";
      fctx.globalAlpha = 1;
      var gx0 = sigHi * nx, gy0 = sigHi * ny, gx1 = sigLo * nx, gy1 = sigLo * ny;
      var gLight = fctx.createLinearGradient(gx0, gy0, gx1, gy1);
      gLight.addColorStop(0, isNight ? "rgba(220,225,245,0.10)" : "rgba(255,252,242,0.40)");
      gLight.addColorStop(0.15, isNight ? "rgba(220,225,245,0.03)" : "rgba(255,249,232,0.15)");
      gLight.addColorStop(0.42, "rgba(110,74,28,0.09)");
      gLight.addColorStop(0.70, isNight ? "rgba(0,0,0,0)" : "rgba(255,250,236,0.07)");
      gLight.addColorStop(1, "rgba(105,72,26,0.13)");
      fctx.fillStyle = gLight;
      fctx.fillRect(0, 0, W, H);

      // Gentle spine/root shadow on the curved bend (reinforces soft radius right where paper peels from page)
      if (C + 70 > C - 10) {
        var gRoot = fctx.createLinearGradient(C * nx, C * ny, (C + 54) * nx, (C + 54) * ny);
        gRoot.addColorStop(0, "rgba(88,60,22,0.11)");
        gRoot.addColorStop(0.4, "rgba(88,60,22,0.03)");
        gRoot.addColorStop(1, "rgba(88,60,22,0)");
        fctx.fillStyle = gRoot;
        fctx.fillRect(0, 0, W, H);
      }
      fctx.globalCompositeOperation = "source-over";
      fctx.globalAlpha = 1;

      // 5) Soft ambient drop shadow cast by the curved sheet onto underlying pages, then composite opaque paper layer
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.shadowColor = "rgba(46,30,10," + (0.20 * Math.max(0.25, sinCurve)).toFixed(3) + ")";
      ctx.shadowBlur = Math.round(18 * dpr);
      ctx.shadowOffsetX = Math.round(11 * nx * dpr);
      ctx.shadowOffsetY = Math.round(11 * ny * dpr);
      ctx.drawImage(flapCv, 0, 0);
      ctx.restore();

      ctx.save();
      ctx.drawImage(flapCv, 0, 0, W, H);
      ctx.restore();

      // Subtle crease ambient shadow on stationary side right next to C (narrow, soft)
      ctx.save();
      tracePoly(pageRect); ctx.clip();
      drawShadowStrip(C + 2, C - 18, "rgba(90,65,30,0.07)", "rgba(90,65,30,0)");
      ctx.restore();

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
    }

    function cleanUpDom() {
      root.classList.remove("nr-curl-active");
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    }

    var api = {
      mode: "simulation",
      frac: 0,
      buildMs: buildMs,
      _raf: 0,
      _done: false,
      update: function (f) {
        if (api._done) return;
        api.frac = clamp(f, 0, 1);
        cancelAnimationFrame(api._raf);
        drawFrame(api.frac);
      },
      finish: function (commit, onDone) {
        if (api._done) return;
        cancelAnimationFrame(api._raf);
        var from = lastFrac, to = commit ? 1 : 0;
        var dur = Math.max(160, Math.min(460, Math.round(Math.abs(to - from) * 380) + 100));
        var t0 = performance.now();
        function ease(t) { return 1 - Math.pow(1 - t, 3); }
        function step(now) {
          if (api._done) return;
          var t = Math.min(1, (now - t0) / dur);
          drawFrame(from + (to - from) * ease(t));
          if (t < 1) { api._raf = requestAnimationFrame(step); return; }
          api._done = true; api._raf = 0;
          var landP = commit ? targetP : oldP;
          self.st.page = landP;
          self.setColsPageImmediate(landP);
          self.st.endChapter = false;
          self.updateChapterForPage(landP);
          if (self.updateFootInfo) self.updateFootInfo();
          self.st.turning = false;
          if (self._activeTurn === api) self._activeTurn = null;
          cleanUpDom();
          if (onDone) onDone();
        }
        api._raf = requestAnimationFrame(step);
      },
      cancel: function () {
        if (api._done) return;
        api._done = true;
        if (api._raf) { cancelAnimationFrame(api._raf); api._raf = 0; }
        self.setColsPageImmediate(self.st.page);
        if (self._activeTurn === api) { self.st.turning = false; self._activeTurn = null; }
        cleanUpDom();
      }
    };
    self.st.turning = true;
    self._activeTurn = api;
    drawFrame(0);
    return api;
  };

  Reader.prototype.beginTurnPreview = function (oldP, targetP, dir) {
    if (this.cfg.pageMode === "vertical" || this.cfg.pageMode === "none" || !dir) return null;
    this.cancelActiveTurn(true);
    var self = this, mode = this.cfg.pageMode, bg = this.cfg.night ? "#16171b" : this.cfg.bg;
    var vp = this.el("nr-viewport"), pager = this.el("nr-pager");
    var overlay = document.createElement("div");
    overlay.className = "nr-turn-overlay nr-turn-" + mode + (mode === "simulation" ? " nr-turn-simulation" : "");
    var veil = document.createElement("div");
    veil.className = "nr-under-veil";
    overlay.appendChild(veil);
    var leaf = document.createElement("div");
    leaf.className = mode === "cover" ? "nr-leaf nr-leaf-cover" : "nr-sim-leaf";
    overlay.appendChild(leaf);
    vp.appendChild(overlay);

    var front = null, back = null, frontShade = null, backShade = null;
    if (mode === "simulation") {
      try { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); } catch (_) {}
      overlay.innerHTML = "";
      this.root.appendChild(overlay);
      if (this.st.controls && typeof this.setControls === "function") this.setControls(false);
      this.st.turning = true;
      var curlApi = this._beginQimaoCurl(overlay, oldP, targetP, dir, bg, veil, leaf);
      this._activeTurn = curlApi;
      return curlApi;
    }
    if (mode === "cover") {
      if (dir > 0) { this.setColsPageImmediate(targetP); leaf.appendChild(this.buildPageLeafContent(oldP, bg)); }
      else { this.setColsPageImmediate(oldP); leaf.appendChild(this.buildPageLeafContent(targetP, bg)); }
    } else if (mode === "simulation") {
      this.setColsPageImmediate(targetP);
      var leafBg = document.createElement("div");
      leafBg.className = "nr-sim-paper-under";
      overlay.insertBefore(leafBg, leaf);
      leaf.style.perspective = "0px";
      var stage3d = document.createElement("div");
      stage3d.className = "nr-sim-3d";
      stage3d.style.transformStyle = "preserve-3d";
      overlay.appendChild(stage3d);
      stage3d.appendChild(leaf);
      leaf.style.position = "absolute";
      leaf.style.inset = "0";
      leaf.style.width = "100%";
      leaf.style.height = "100%";
      leaf.style.transformStyle = "preserve-3d";
      leaf.style.transformOrigin = dir > 0 ? "0% 50%" : "100% 50%";
      // Unified physical leaf: front = current page (oldP) visible at frac 0, rotating 0 -> -180deg to reveal underlying targetP.
      front = this.buildPageLeafContent(oldP, bg);
      front.className += " nr-sim-front";
      leaf.appendChild(front);
      frontShade = document.createElement("div");
      frontShade.className = "nr-leaf-shade";
      front.appendChild(frontShade);

      back = this.buildPageLeafContent(oldP, bg);
      back.className += " nr-sim-back";
      back.style.transform = "rotateY(180deg)";
      var ghost = back.querySelector(".nr-leaf-pad");
      if (ghost) { ghost.style.opacity = "0.07"; ghost.style.transform = "scaleX(-1)"; }
      backShade = document.createElement("div");
      backShade.className = "nr-leaf-shade";
      back.appendChild(backShade);
      leaf.appendChild(back);
    }

    var committedFrac = 0;
    function render(frac) {
      committedFrac = frac;
      if (mode === "cover") {
        if (dir > 0) {
          leaf.style.transform = "translate3d(" + (-frac * 100).toFixed(3) + "%,0,0)";
          veil.style.background = "rgba(0,0,0," + ((1 - frac) * 0.18).toFixed(3) + ")";
        } else {
          leaf.style.transform = "translate3d(" + (-(1 - frac) * 100).toFixed(3) + "%,0,0)";
          veil.style.background = "rgba(0,0,0," + (frac * 0.16).toFixed(3) + ")";
        }
      } else if (mode === "simulation") {
        var angle = dir > 0 ? (-180 * frac) : (180 * frac);
        var tx = dir > 0 ? (frac * 100) : (-frac * 100);
        leaf.style.transform = "translate3d(" + tx.toFixed(3) + "%,0,0) rotateY(" + angle.toFixed(2) + "deg)";
        var rad = Math.abs(angle) * Math.PI / 180;
        var lift = Math.sin(Math.min(Math.PI, rad));
        if (frontShade) { frontShade.style.background = "linear-gradient(90deg, rgba(0,0,0,.14) 0%, rgba(0,0,0,.01) 8%, rgba(0,0,0,.02) 45%, rgba(0,0,0,.24) 96%, rgba(0,0,0,.34) 100%)"; frontShade.style.opacity = String(Math.min(1, 0.55 + lift * 0.45)); }
        if (backShade) { backShade.style.background = "linear-gradient(270deg, rgba(0,0,0,.16) 0%, rgba(0,0,0,.02) 9%, rgba(0,0,0,.02) 50%, rgba(0,0,0,.2) 96%, rgba(0,0,0,.28) 100%)"; backShade.style.opacity = String(Math.min(1, 0.5 + lift * 0.45)); }
        veil.style.background = "rgba(0,0,0," + (Math.sin(rad) * 0.24).toFixed(3) + ")";
      } else if (mode === "smooth") {
        leaf.remove();
        // Smooth crossfade-slide using a lightweight clone layer
        if (!overlay.__smoothLeaf) {
          var sl = self.buildPageLeafContent(oldP, bg);
          sl.className += " nr-smooth-leaf";
          overlay.appendChild(sl);
          overlay.__smoothLeaf = sl;
        }
        var s = overlay.__smoothLeaf;
        s.style.opacity = String(Math.max(0, 1 - frac));
        s.style.transform = "translate3d(" + (-dir * frac * 34).toFixed(1) + "px,0,0)";
      }
    }

    // For smooth mode underlying should already be target page
    if (mode === "smooth") this.setColsPageImmediate(targetP);
    render(0);

    var api = {
      frac: 0,
      _raf: 0,
      update: function (f) {
        api.frac = f; committedFrac = f;
        render(f);
      },
      finish: function (commit, onDone) {
        cancelAnimationFrame(api._raf);
        var from = committedFrac, to = commit ? 1 : 0;
        var dur = Math.max(120, Math.round(Math.abs(to - from) * (mode === "simulation" ? 360 : 290)));
        var t0 = performance.now();
        function ease(t) { return 1 - Math.pow(1 - t, 3); }
        function step(now) {
          var t = Math.min(1, (now - t0) / dur);
          render(from + (to - from) * ease(t));
          if (t < 1) api._raf = requestAnimationFrame(step);
          else {
            if (commit) { self.setColsPageImmediate(targetP); self.st.page = targetP; self.updateChapterForPage(targetP); }
            else { self.setColsPageImmediate(oldP); self.st.page = oldP; self.updateChapterForPage(oldP); }
            overlay.remove();
            if (self._activeTurn === api) { self._activeTurn = null; self.st.turning = false; }
            if (onDone) onDone();
          }
        }
        api._raf = requestAnimationFrame(step);
      },
      cancel: function (landTarget) {
        cancelAnimationFrame(api._raf);
        try { overlay.remove(); } catch (_) {}
      }
    };
    // Fix smooth initial leaf creation: buildPageLeafContent puts pad class on child
    if (mode === "smooth" && overlay.__smoothLeaf) overlay.__smoothLeaf.style.position = "absolute";

    this.st.turning = true;
    this._activeTurn = api;
    return api;
  };

  Reader.prototype.runPageAnimation = function (oldP, targetP, dir, doneCb) {
    var self = this;
    if (this.cfg.pageMode === "none") {
      this.cancelActiveTurn(true);
      this.setColsPageImmediate(targetP);
      doneCb && doneCb();
      return;
    }
    var pv = this.beginTurnPreview(oldP, targetP, dir);
    if (!pv) { this.setColsPageImmediate(targetP); doneCb && doneCb(); return; }
    pv.finish(true, function () {
      self.setColsPageImmediate(targetP);
      doneCb && doneCb();
    });
  };

  Reader.prototype.moveToPage = function (p, animateFx) {
    var cols = this.el("nr-cols"), vp = this.el("nr-viewport");
    if (!cols || !vp) return;
    var mode = this.cfg.pageMode;
    p = clamp(p, 0, Math.max(0, this.st.pages - 1));
    var oldP = this.st.page;
    var dir = p > oldP ? 1 : (p < oldP ? -1 : 0);
    if (animateFx === false || !dir || mode === "vertical") {
      this.cancelActiveTurn(true);
      this.st.page = p;
      this.setColsPageImmediate(p);
    } else {
      this.st.page = p;
      this.runPageAnimation(oldP, p, dir);
    }
    this.updateChapterForPage(p);
    if (this.st.page >= this.st.pages - 2) this.appendNextColumns(true);
  };

  Reader.prototype.nextStep = function (fromAuto) {
    var self = this;
    if (this.st.settingsOpen || this.st.tocOpen || this.st.destroyed) return;
    if (this.cfg.pageMode === "vertical") {
      var sc = this.el("nr-scroll");
      if (sc.scrollHeight - (sc.scrollTop + sc.clientHeight) < sc.clientHeight * 0.6) this.appendNextFlow(false);
      this.scrollByScreen(0.88);
      return;
    }
    if (this.st.page < this.st.pages - 1) {
      this.moveToPage(this.st.page + 1, true);
      return;
    }
    if (this.st.maxLoaded >= this.chapters.length - 1) {
      if (fromAuto) { this.stopAutoFlip(); toast("已读完全部章节"); }
      else toast("已经是最后一章了");
      return;
    }
    if (this.st.appending) return;
    this.appendNextColumns(false).then(function (res) {
      if (self.st.destroyed || res == null || !res.appended) return;
      var target = res.firstPage != null ? res.firstPage : (self.st.page + 1);
      self.moveToPage(target, true);
    });
  };

  Reader.prototype.prevStep = function () {
    if (this.st.settingsOpen || this.st.tocOpen || this.st.destroyed) return;
    if (this.cfg.pageMode === "vertical") {
      this.scrollByScreen(-0.88);
      return;
    }
    if (this.st.page > 0) { this.moveToPage(this.st.page - 1, true); return; }
    if (this.st.minLoaded > 0) this.prependPrevColumns();
  };

  Reader.prototype.goChapter = function (idx) {
    this.cancelActiveTurn(true);
    var self = this;
    idx = clamp(idx, 0, this.chapters.length - 1);
    if (this.cfg.pageMode === "vertical") {
      this.st.idx = idx;
      this.syncUiForIdx();
      var block = this.el("nr-flow").querySelector('.nr-ch-block[data-bidx="' + idx + '"]');
      if (block && idx >= this.st.minLoaded && idx <= this.st.maxLoaded) {
        var sc = this.el("nr-scroll");
        var topInScroll = block.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 6;
        this.st.seekingVert = true;
        try { sc.scrollTo({ top: Math.max(0, topInScroll), behavior: "smooth" }); } catch (_) { sc.scrollTop = Math.max(0, topInScroll); }
        setTimeout(function () { self.st.seekingVert = false; }, 650);
        this.persistProgress();
        return;
      }
      this.startVerticalFlow(idx, 0);
    } else {
      var cols = this.el("nr-cols");
      var cb = cols.querySelector('.nr-col-ch[data-bidx="' + idx + '"]');
      if (cb && idx >= this.st.minLoaded && idx <= this.st.maxLoaded) {
        this.st.idx = idx;
        this.syncUiForIdx();
        var fp = this.blockFirstPage(idx);
        this.moveToPage(fp != null ? fp : 0, true);
        return;
      }
      this.startPaginatedFlow(idx, 0);
    }
    if (this.st.tocOpen) this.closeToc();
  };

  /* ---------------- Visual & UI sync ---------------- */
  Reader.prototype.applyFontStyles = function () {
    var fs = this.cfg.fontSize + "px";
    this.el("nr-cols").style.fontSize = fs;
    this.el("nr-scroll").style.fontSize = fs;
  };

  Reader.prototype.reflowAfterFontChange = function () {
    if (this.cfg.pageMode === "vertical") return;
    // Keep current chapter position roughly stable after font size change
    var curIdx = this.st.idx;
    var self = this;
    setTimeout(function () {
      if (self.st.destroyed || self.cfg.pageMode === "vertical") return;
      var targetP = self.blockFirstPage(curIdx);
      self.layoutPages(false, targetP != null ? targetP : 0);
    }, 30);
  };

  Reader.prototype.applyVisual = function () {
    var bg = this.cfg.night ? "#16171b" : this.cfg.bg;
    this.root.style.background = bg;
    this.root.style.setProperty("--nr-bg", bg);
    this.root.classList.toggle("nr-night", !!this.cfg.night);
    this.root.classList.remove("nr-mode-cover", "nr-mode-vertical", "nr-mode-simulation", "nr-mode-smooth", "nr-mode-none");
    this.root.classList.add("nr-mode-" + this.cfg.pageMode);
    var isVert = this.cfg.pageMode === "vertical";
    this.el("nr-pager").hidden = isVert;
    this.el("nr-scroll").hidden = !isVert;
    this.applyFontStyles();
    this.el("nr-dim").style.opacity = String(Math.max(0, (100 - this.cfg.brightness) / 100 * 0.78));
    this.el("nr-eye").style.opacity = this.cfg.eye ? "1" : "0";
    this.el("nr-tool-night").classList.toggle("on", !!this.cfg.night);
    this.el("nr-tool-night").querySelector("span").textContent = this.cfg.night ? "日间" : "夜间";
    this.el("nr-tool-auto").classList.toggle("on", !!this.cfg.autoFlip);
    this.refreshPanelControls();
    this.syncUiForIdx();
  };

  Reader.prototype.refreshPanelControls = function () {
    var self = this;
    this.root.querySelectorAll(".nr-mode-card").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-nm") === self.cfg.pageMode); });
    this.root.querySelectorAll(".nr-sw[data-nbg]").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-nbg").toLowerCase() === String(self.cfg.bg).toLowerCase()); });
    var dot = this.el("nr-custom-bg-dot"); if (dot && !dot.style.background.includes("conic-gradient")) { dot.style.background = self.cfg.bg; } var cbtn = this.el("nr-custom-bg-btn"); if (cbtn) cbtn.classList.toggle("on", ["#f7efdc","#cce8cf","#f5f2e8","#dcebf7","#fbe4e6","#efe7dc","#e5e8ef","#26272b"].map(function(x){return x.toLowerCase();}).indexOf(String(self.cfg.bg).toLowerCase()) < 0);
    this.el("nr-fs-range").value = String(this.cfg.fontSize);
    this.el("nr-fs-val").textContent = this.cfg.fontSize + "px";
    this.el("nr-br-range").value = String(this.cfg.brightness);
    this.el("nr-speed-range").value = String(this.cfg.autoSpeed);
    this.el("nr-speed-val").textContent = this.cfg.autoSpeed + " 档";
    this.root.querySelectorAll(".nr-switch[data-nsw]").forEach(function (sw) {
      var k = sw.getAttribute("data-nsw");
      var on = k === "night" ? self.cfg.night : (k === "eye" ? self.cfg.eye : (k === "tapFlip" ? self.cfg.tapFlip !== false : (k === "volumeFlip" ? !!self.cfg.volumeFlip : self.cfg.autoFlip)));
      sw.classList.toggle("on", !!on);
      sw.setAttribute("aria-checked", on ? "true" : "false");
    });
  };

  Reader.prototype.syncUiForIdx = function () {
    var idx = this.st.idx;
    var ch = this.chapters[idx] || {};
    var t = this.st.title || ch.title || ch.name || ("第" + (idx + 1) + "章");
    if (ch.title && ch.title.length >= 2) t = ch.title;
    this.el("nr-top-title").textContent = t;
    this.el("nr-ch-pos").textContent = "第 " + (idx + 1) + " / " + this.chapters.length + " 章";
    var seek = this.el("nr-seek");
    seek.max = String(Math.max(0, this.chapters.length - 1));
    seek.value = String(idx);
    seek.style.setProperty("--p", (this.chapters.length > 1 ? (idx / (this.chapters.length - 1)) * 100 : 0) + "%");
    this.el("nr-prev-btn").disabled = idx <= 0;
    this.el("nr-next-btn").disabled = idx >= this.chapters.length - 1;
    this.updateFootInfo();
    if (this.st.tocOpen) {
      var items = this.root.querySelectorAll(".nr-toc-item");
      for (var i = 0; i < items.length; i++) {
        var on = Number(items[i].getAttribute("data-chidx")) === idx;
        items[i].classList.toggle("on", on);
      }
    }
  };

  Reader.prototype.updateFootInfo = function () {
    var pct = this.chapters.length > 1 ? Math.round((this.st.idx / (this.chapters.length - 1)) * 100) : 100;
    var t = "第 " + (this.st.idx + 1) + "/" + this.chapters.length + " 章 · " + pct + "%";
    if (this.cfg.pageMode !== "vertical") t += " · 第 " + (this.st.page + 1) + "/" + this.st.pages + " 页";
    this.el("nr-foot-pg").textContent = t;
  };

  Reader.prototype.persistProgress = function () {
    var self = this;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(function () {
      if (self.st.destroyed) return;
      var chTitle = (self.chapters[self.st.idx] || {}).title || ("第" + (self.st.idx + 1) + "章");
      saveLast(self.source, self.drama, { chapterIndex: self.st.idx, pageIndex: self.st.page, chapterTitle: chTitle });
      try {
        call("history.upsert", { item: {
          dramaId: self.dramaId, source: self.source, sourceId: String(self.drama.sourceId || self.dramaId),
          title: self.drama.title || self.drama.name || "", cover: self.drama.cover || self.drama.coverUrl || "",
          coverReferer: self.drama.coverReferer || self.drama.referer || "",
          sourceName: self.drama.sourceName || self.drama.channelName || self.source,
          chapterId: (self.chapters[self.st.idx] || {}).id || "", chapterTitle: chTitle,
          episodeIndex: self.st.idx, position: 0, duration: 0, cached: false, partial: false, completed: false,
          isNovel: true, contentType: "novel", bizType: "小说"
        } }).catch(function () {});
      } catch (_) {}
    }, 900);
  };

  Reader.prototype.toggleFav = function () {
    var self = this;
    var item = Object.assign({}, this.drama, {
      dramaId: this.dramaId,
      source: this.source,
      title: this.drama.title || this.drama.name,
      name: this.drama.name || this.drama.title,
      contentType: "novel", bizType: "小说", isNovel: true,
      lastChapter: this.st.idx, chapterTitle: (this.chapters[this.st.idx] || {}).title || ""
    });
    if (this.st.fav) {
      call("fav.remove", { ids: [this.dramaId] }).then(function () { self.st.fav = false; self.updateFavBtn(); toast("已移出书架"); });
    } else {
      call("fav.add", { item: item }).then(function () { self.st.fav = true; self.updateFavBtn(); toast("已加入书架"); });
    }
  };
  Reader.prototype.updateFavBtn = function () {
    this.root.querySelector("#nr-fav-btn").classList.toggle("on", !!this.st.fav);
    this.root.querySelector("#nr-fav-txt").textContent = this.st.fav ? "已在书架" : "加入书架";
  };

  /* ---------------- Auto flip (fixed + speed) ---------------- */
  Reader.prototype.toggleAutoFlip = function () {
    this.cfg.autoFlip = !this.cfg.autoFlip;
    saveCfg(this.cfg);
    this.applyAutoFlipState(false);
    toast(this.cfg.autoFlip ? ("已开启自动翻页 · " + this.cfg.autoSpeed + " 档速度") : "已暂停自动翻页");
  };

  Reader.prototype.stopAutoFlip = function () {
    if (!this.cfg.autoFlip) return;
    this.cfg.autoFlip = false;
    saveCfg(this.cfg);
    this.applyAutoFlipState(false);
  };

  Reader.prototype.applyAutoFlipState = function (initial) {
    var self = this;
    var oldPill = this.el("nr-af-pill"); if (oldPill) oldPill.remove();
    this.el("nr-tool-auto").classList.toggle("on", !!this.cfg.autoFlip);
    this.root.querySelectorAll('.nr-switch[data-nsw="autoFlip"]').forEach(function (sw) { sw.classList.toggle("on", !!self.cfg.autoFlip); });
    clearInterval(this.afTimer);
    this.afTimer = 0;
    if (this.afRaf) { cancelAnimationFrame(this.afRaf); this.afRaf = 0; }
    if (!this.cfg.autoFlip) return;
    var lastT = performance.now(), accMs = 0;
    var sc = this.el("nr-scroll");
    this.afPos = sc ? sc.scrollTop : 0;
    // rAF-driven loop: frame-time accumulated, clamped per-frame delta to prevent jumps on dropped frames.
    function tick(now) {
      if (self.st.destroyed || !self.cfg.autoFlip) { self.afRaf = 0; return; }
      self.afRaf = requestAnimationFrame(tick);
      var dtMs = Math.min(64, Math.max(0, now - lastT));
      lastT = now;
      if (self.st.settingsOpen || self.st.tocOpen || self.st.loading || self.st.touching) {
        if (self.cfg.pageMode === "vertical" && sc) self.afPos = sc.scrollTop;
        accMs = Math.min(accMs, 200);
        return;
      }
      var level = clamp(self.cfg.autoSpeed, 1, 10);
      if (self.cfg.pageMode === "vertical") {
        if (!sc) sc = self.el("nr-scroll");
        if (!sc) return;
        var pxPerSec = 22 + level * 20;
        self.afPos = (typeof self.afPos === "number" ? self.afPos : sc.scrollTop) + pxPerSec * (dtMs / 1000);
        // Sync if user manually scrolled via scrollbar or fling
        if (Math.abs(sc.scrollTop - self.afPos) > 40) self.afPos = sc.scrollTop;
        var nextTop = self.afPos;
        sc.scrollTop = nextTop;
        self.afPos = sc.scrollTop; // browser fractional snap sync
        var rem = sc.scrollHeight - (sc.scrollTop + sc.clientHeight);
        if (rem < sc.clientHeight * 0.85 && self.st.maxLoaded < self.chapters.length - 1 && !self.st.appending) {
          self.appendNextFlow(false);
        }
        if (rem < 1.5 && self.st.maxLoaded >= self.chapters.length - 1 && !self.st.appending) self.stopAutoFlip();
      } else {
        var intervalMs = Math.max(680, Math.round(5200 / level));
        accMs += dtMs;
        if (accMs >= intervalMs && !self.st.turning && !self.st.appending) {
          accMs = 0;
          self.nextStep(true);
        }
      }
    }
    this.afRaf = requestAnimationFrame(tick);
  };

  /* ---------------- Left TOC drawer ---------------- */
  Reader.prototype.openToc = function () {
    var self = this; setTimeout(function () { try { window.TV && TV.reconcile && TV.reconcile(); } catch (_) {} }, 40);
    this.st.tocOpen = true;
    this.st.settingsOpen = false;
    this.el("nr-settings-sheet").style.display = "none";
    this.el("nr-mask").style.display = "block";
    this.el("nr-toc-sheet").style.display = "flex";
    this.renderToc();
  };
  Reader.prototype.closeToc = function () {
    this.st.tocOpen = false;
    this.el("nr-toc-sheet").style.display = "none";
    if (!this.st.settingsOpen) this.el("nr-mask").style.display = "none";
  };
  Reader.prototype.openSettings = function () {
    setTimeout(function () { try { window.TV && TV.reconcile && TV.reconcile(); } catch (_) {} }, 40);
    this.st.settingsOpen = true;
    this.st.tocOpen = false;
    this.el("nr-toc-sheet").style.display = "none";
    this.el("nr-mask").style.display = "block";
    this.el("nr-settings-sheet").style.display = "flex";
    this.refreshPanelControls();
  };
  Reader.prototype.closeSettings = function () {
    this.st.settingsOpen = false;
    this.el("nr-settings-sheet").style.display = "none";
    if (!this.st.tocOpen) this.el("nr-mask").style.display = "none";
    this.layoutPages(true);
  };

  Reader.prototype.renderToc = function () {
    var self = this;
    var box = this.el("nr-toc-list");
    this.el("nr-toc-order").textContent = this.st.tocDesc ? "正序" : "倒序";
    this.el("nr-toc-cnt").textContent = "共 " + this.chapters.length + " 章";
    var order = [];
    for (var i = 0; i < this.chapters.length; i++) order.push(this.st.tocDesc ? (this.chapters.length - 1 - i) : i);
    this._tocOrderCache = order;

    if (window.YMVirtualList) {
      var vl = window.YMVirtualList.mount(box, {
        rowHeight: 58,
        count: order.length,
        overscan: 6,
        createItem: function (slot) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "nr-toc-item ymv-toc-b";
          b.innerHTML = '<span class="tn-idx"></span><span class="tn"></span><span class="tn-badge">在读</span>';
          b.addEventListener("click", function (e) {
            e.stopPropagation();
            var o = self._tocOrderCache || [];
            var pos = slot.__idx;
            if (pos < 0 || pos >= o.length) return;
            var idx = o[pos];
            self.closeToc();
            self.goChapter(idx);
          });
          return b;
        },
        renderItem: function (pos, b) {
          var idx = order[pos], ch = self.chapters[idx] || {};
          var num = idx + 1;
          b.classList.toggle("on", idx === self.st.idx);
          b.setAttribute("data-chidx", String(idx));
          b.querySelector(".tn-idx").textContent = num;
          var t = ch.title || ch.name || ("第" + num + "章");
          b.querySelector(".tn").textContent = t;
          b.title = t;
        }
      });
      var curPos = order.indexOf(this.st.idx);
      if (curPos >= 0) setTimeout(function () { if (vl) vl.scrollToIndex(curPos, "center"); if (self.updateTocScrollbar) self.updateTocScrollbar(); }, 30);
      if (this.updateTocScrollbar) this.updateTocScrollbar();
      setTimeout(function () { if (self.updateTocScrollbar) self.updateTocScrollbar(); }, 180);
      return;
    }
    box.innerHTML = "";
    for (var k = 0; k < Math.min(order.length, 120); k++) {
      (function (idx) {
        var ch = self.chapters[idx] || {};
        var b = document.createElement("button"); b.type = "button"; b.className = "nr-toc-item";
        b.textContent = (ch.title || ch.name || ("第" + (idx+1) + "章"));
        b.onclick = function () { self.closeToc(); self.goChapter(idx); };
        box.appendChild(b);
      })(order[k]);
    }
  };

  Reader.prototype.syncVolumeFlip = function () {
    var self = this;
    try {
      if (!window.YMVolumeFlip) return;
      if (this.cfg.volumeFlip) {
        YMVolumeFlip.set(true, function (dir) {
          if (self.st.destroyed || self.st.tocOpen || self.st.settingsOpen) return;
          if (self.cfg.pageMode === "vertical") self.scrollByScreen(dir === "up" ? -0.72 : 0.72);
          else if (dir === "up") self.prevStep();
          else self.nextStep(false);
        });
      } else {
        YMVolumeFlip.off();
      }
    } catch (_) {}
  };

  /* ---------------- TV Remote ---------------- */
  Reader.prototype.tvKey = function (name) {
    if (this.st.destroyed) return false;
    if (this.st.settingsOpen || this.st.tocOpen) return false; // let TV focus engine handle sheets & back
    if (name === "back") {
      if (this.st.controls) { this.setControls(false); return true; }
      this.close(); return true;
    }
    if (name === "menu") { this.setControls(!this.st.controls); return true; }
    if (this.st.controls) return false; // allow D-pad focus navigation & OK click in control bar
    if (name === "ok") { this.setControls(true); return true; }
    if (name === "up") { if (this.cfg.pageMode === "vertical") this.scrollByScreen(-0.7); else this.prevStep(); return true; }
    if (name === "down") { if (this.cfg.pageMode === "vertical") this.scrollByScreen(0.7); else this.nextStep(false); return true; }
    if (name === "left") { this.prevStep(); return true; }
    if (name === "right") { this.nextStep(false); return true; }
    return false;
  };

  Reader.prototype.close = function () {
    if (this.st.destroyed) return;
    this.st.destroyed = true;
    try { if (window.YMVolumeFlip) YMVolumeFlip.off(); } catch (_) {}
    this.cancelActiveTurn(true);
    if (this.afRaf) { cancelAnimationFrame(this.afRaf); this.afRaf = 0; }
    if (this._tocSbCleanup) { try { this._tocSbCleanup(); } catch (_) {} this._tocSbCleanup = null; }
    this.exitImmersive();
    clearInterval(this.afTimer);
    clearTimeout(this.ctrlTimer);
    clearTimeout(this.saveTimer);
    clearTimeout(this.tipTimer);
    this.saveLastNow();
    window.removeEventListener("keydown", this.keyHandler);
    window.removeEventListener("resize", this.resizeHandler);
    if (this._ovFn && typeof Overlays !== "undefined") {
      var i = Overlays.indexOf(this._ovFn);
      if (i >= 0) Overlays.splice(i, 1);
    }
    if (window.TV && typeof window.TV.setKeyCapture === "function" && this._tvFn) {
      try { window.TV.setKeyCapture(this._tvPrev || null); } catch (_) {}
    }
    document.body.style.overflow = this.prevBodyOverflow || "";
    document.body.classList.remove("novel-reader-open");
    try { this.root.remove(); } catch (_) {}
    if (window.__activeNovelReader === this) window.__activeNovelReader = null;
  };
  Reader.prototype.saveLastNow = function () {
    saveLast(this.source, this.drama, { chapterIndex: this.st.idx, pageIndex: this.st.page, chapterTitle: (this.chapters[this.st.idx] || {}).title || "" });
  };


  function ensureR20Css() {
    if (document.getElementById("nr-r20-style")) return;
    var st = document.createElement("style");
    st.id = "nr-r20-style";
    st.textContent = [
      "html.nr-immersive,html.nr-immersive body{background:#0f1012!important;overflow:hidden!important;height:100%!important}",
      "#novel-reader.nr-root{height:100dvh!important;bottom:0!important;padding-bottom:env(safe-area-inset-bottom,0px);box-sizing:border-box}",
      "#novel-reader .nr-stage{height:100%!important;padding-bottom:0!important}",
      "#novel-reader .nr-foot{padding-bottom:calc(8px + env(safe-area-inset-bottom,0px))!important}",
      "#novel-reader .nr-viewport{position:relative!important;overflow:hidden!important}",
      /* Remove column transform transitions completely; all motion rendered via overlay leaves */
      "#novel-reader .nr-columns{transition:none!important}",
      /* TOC custom scroll indicator */
      "#novel-reader #nr-toc-list{padding-right:26px!important;scrollbar-width:none}",
      "#novel-reader #nr-toc-list::-webkit-scrollbar{display:none;width:0}",
      "#novel-reader .nr-toc-sb{position:absolute;right:3px;top:82px;bottom:16px;width:24px;z-index:9;display:flex;align-items:center;justify-content:center;touch-action:none;cursor:grab}",
      "#novel-reader .nr-toc-sb-track{position:relative;width:6px;height:100%;border-radius:99px;background:rgba(120,112,98,.15)}",
      "#novel-reader .nr-toc-sb-thumb{position:absolute;left:-3px;width:12px;min-height:42px;height:30%;top:0;border-radius:99px;background:linear-gradient(180deg,#e2b74b,#cfa03a);box-shadow:0 2px 6px rgba(0,0,0,.14);transition:background .15s}",
      "#novel-reader .nr-toc-sb:active .nr-toc-sb-thumb{background:linear-gradient(180deg,#f5c538,#dca722)}",
      /* Modern mode cards */
      "#novel-reader .nr-mode-grid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:10px!important}",
      "#novel-reader .nr-mode-card:last-child{grid-column:1 / -1!important}",
      "#novel-reader .nr-mode-card{position:relative!important;display:flex!important;align-items:center!important;gap:11px!important;text-align:left!important;padding:12px 12px!important;border-radius:16px!important;background:#fff!important;border:1.5px solid rgba(30,25,15,.055)!important;box-shadow:0 2px 8px rgba(30,25,15,.035)!important;min-height:70px;box-sizing:border-box;transition:transform .14s ease,border-color .18s ease,background .18s ease,box-shadow .18s ease}",
      "#novel-reader .nr-mode-card:active{transform:scale(.975)}",
      "#novel-reader .nr-mode-card .nr-mc-icon{flex:none;width:40px;height:40px;border-radius:12px;background:#f5f3ee;color:#6b6459;display:flex;align-items:center;justify-content:center;transition:background .18s,color .18s}",
      "#novel-reader .nr-mode-card .nr-mc-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;text-align:left}",
      "#novel-reader .nr-mode-card .nr-mc-text b{display:block;font-size:14.5px;font-weight:600;line-height:1.2;color:#26231f}",
      "#novel-reader .nr-mode-card .nr-mc-text small{display:block;font-size:11px;color:#989288;line-height:1.25;margin-top:0}",
      "#novel-reader .nr-mode-card .nr-check{position:static!important;flex:none!important;display:flex!important;width:20px;height:20px!important;border-radius:50%!important;border:1.5px solid #ddd6ca!important;background:transparent!important;color:transparent!important;box-shadow:none!important;margin:0 0 0 4px!important;align-items:center;justify-content:center;transform:none!important}",
      "#novel-reader .nr-mode-card.on{background:linear-gradient(135deg,#fffdf6 0%,#fff8e6 100%)!important;border-color:#eab308!important;box-shadow:0 4px 14px rgba(234,179,8,.14)!important}",
      "#novel-reader .nr-mode-card.on .nr-mc-icon{background:#f5c538!important;color:#fff!important}",
      "#novel-reader .nr-mode-card.on .nr-check{background:#f5c538!important;border-color:#f5c538!important;color:#fff!important}",
      "#novel-reader .nr-mode-card.on .nr-mc-text b{color:#b98400!important}",
      "#novel-reader .nr-root.nr-night .nr-mode-card{background:#24262d!important;border-color:rgba(255,255,255,.07)!important;box-shadow:none!important}",
      "#novel-reader .nr-root.nr-night .nr-mode-card .nr-mc-text b{color:#eee!important}",
      "#novel-reader .nr-root.nr-night .nr-mode-card .nr-mc-text small{color:#9c9c9c!important}",
      "#novel-reader .nr-root.nr-night .nr-mode-card .nr-mc-icon{background:#30323b!important;color:#c8c8c8!important}",
      "#novel-reader .nr-root.nr-night .nr-mode-card .nr-check{border-color:#555!important}",
      "#novel-reader .nr-root.nr-night .nr-mode-card.on{background:#2d2819!important;border-color:#eab308!important}",
      "#novel-reader .nr-root.nr-night .nr-mode-card.on .nr-check{background:#f5c538!important;border-color:#f5c538!important}",
      /* Page turn overlay layers */
      "#novel-reader .nr-turn-overlay{position:absolute;inset:0;z-index:16;pointer-events:none;overflow:hidden;perspective:2000px;transform-style:preserve-3d}",
      "#novel-reader .nr-under-veil{position:absolute;inset:0;pointer-events:none;z-index:1}",
      "#novel-reader .nr-leaf-face{position:absolute;inset:0;overflow:hidden;background:#f7efdc}",
      "#novel-reader .nr-leaf-pad{position:absolute;left:26px;right:26px;top:4px;bottom:6px;overflow:hidden}",
      "#novel-reader .nr-leaf-cover{position:absolute;inset:0;z-index:3;transform-origin:0 50%;will-change:transform;box-shadow:12px 0 30px rgba(0,0,0,.24),4px 0 8px rgba(0,0,0,.12);overflow:hidden}",
      "#novel-reader .nr-sim-leaf{z-index:4;will-change:transform;transform-origin:0% 50%;transform-style:preserve-3d}",
      "#novel-reader .nr-sim-3d{position:absolute;inset:0;z-index:4;perspective:1900px;transform-style:preserve-3d;pointer-events:none}",
      "#novel-reader .nr-sim-front{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;overflow:hidden;border-radius:2px}",
      "#novel-reader .nr-sim-back{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;overflow:hidden}",
      "#novel-reader .nr-leaf-shade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none}",
      "#novel-reader .nr-sim-paper-under{position:absolute;inset:0;z-index:0;pointer-events:none;background:linear-gradient(90deg,rgba(0,0,0,.14) 0%,rgba(0,0,0,0) 9%,rgba(0,0,0,0) 100%)}",
      "#novel-reader .nr-smooth-leaf{position:absolute;inset:0;z-index:4;pointer-events:none;will-change:opacity,transform}",
      "#novel-reader .nr-turn-simulation{transform-style:preserve-3d!important;perspective:1300px;overflow:hidden;background:transparent!important}"
    ].join("");
    document.head.appendChild(st);
  }

  Reader.prototype.enterImmersive = function () {
    if (this._immOn || this.st.destroyed) return;
    document.body.classList.add("nr-immersive");
    var isTv = !!(window.TV && window.TV.booted) || document.body.classList.contains("tv-ui");
    var isDesk = typeof isDesktop === "function" && isDesktop();
    if (!isTv && !isDesk && typeof call === "function") {
      this._immOn = true;
      this._immWasPlayerFs = document.body.classList.contains("fullscreen-player");
      call("device.fullscreen", { on: true }).catch(function () {});
    }
  };

  Reader.prototype.exitImmersive = function () {
    document.body.classList.remove("nr-immersive");
    if (this._immOn) {
      this._immOn = false;
      if (typeof call === "function") {
        call("device.fullscreen", { on: false }).catch(function () {});
        if (this._immWasPlayerFs) setTimeout(function () { call("device.fullscreen", { on: true }).catch(function () {}); }, 90);
      }
      this._immWasPlayerFs = false;
    }
  };

  Reader.prototype.setupTocScrollbar = function () {
    var self = this;
    var list = this.el("nr-toc-list"), sb = this.el("nr-toc-sb"), thumb = this.el("nr-toc-sb-thumb"), track = sb ? sb.querySelector(".nr-toc-sb-track") : null;
    if (!list || !sb || !thumb || !track) return;
    var raf = 0;
    function upd() {
      raf = 0;
      var maxS = list.scrollHeight - list.clientHeight;
      var trackH = track.clientHeight || 100;
      if (maxS <= 2 || list.clientHeight <= 0) { sb.style.display = "none"; return; }
      sb.style.display = "flex";
      var th = Math.max(42, Math.round(trackH * (list.clientHeight / list.scrollHeight)));
      if (th > trackH) th = trackH;
      thumb.style.height = th + "px";
      var maxTop = Math.max(1, trackH - th);
      var ratio = Math.max(0, Math.min(1, list.scrollTop / maxS));
      thumb.style.top = Math.round(ratio * maxTop) + "px";
    }
    this.updateTocScrollbar = function () {
      if (raf) return;
      raf = requestAnimationFrame(upd);
    };
    list.addEventListener("scroll", this.updateTocScrollbar, { passive: true });
    var drag = null;
    function onDown(e) {
      e.preventDefault(); e.stopPropagation();
      var t = (e.touches && e.touches.length) ? e.touches[0] : e;
      var tr = track.getBoundingClientRect(), th = thumb.getBoundingClientRect();
      var maxS = Math.max(1, list.scrollHeight - list.clientHeight), trackRange = Math.max(1, tr.height - th.height);
      var ratio = Math.max(0, Math.min(1, (t.clientY - tr.top - th.height / 2) / trackRange));
      list.scrollTop = ratio * maxS;
      drag = { y: t.clientY, top: list.scrollTop, maxS: maxS, trackRange: trackRange };
      upd();
    }
    function onMove(e) {
      if (!drag) return;
      if (e.cancelable) e.preventDefault();
      var t = (e.touches && e.touches.length) ? e.touches[0] : e;
      var ny = drag.top + ((t.clientY - drag.y) / drag.trackRange) * drag.maxS;
      list.scrollTop = Math.max(0, Math.min(drag.maxS, ny));
      upd();
    }
    function onUp() { drag = null; }
    sb.addEventListener("pointerdown", onDown);
    sb.addEventListener("touchstart", function (e) { if (!e.cancelable || true) onDown(e); }, { passive: false });
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", onUp);
    window.addEventListener("touchcancel", onUp);
    this._tocSbCleanup = function () {
      list.removeEventListener("scroll", self.updateTocScrollbar);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onUp);
      window.removeEventListener("touchcancel", onUp);
      if (raf) cancelAnimationFrame(raf);
    };
    setTimeout(upd, 60);
  };

  window.NovelReader = {
    open: function (opts) { return new Reader(opts || {}); },
    readLast: getLast
  };
})();
