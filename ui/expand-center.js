/* Expand Center + Android merged (Plugins / Expand) pager + full-screen HTML/CSS/JS Expand Runtime (r62 clean redesign) */
(function () {
  "use strict";
  var _pluginCenterSingle = Pages.pluginCenter;
  Pages._pluginCenterSingle = _pluginCenterSingle;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtBytes(n) {
    n = Number(n) || 0;
    if (n <= 0) return "--";
    var units = ["B", "KB", "MB", "GB"], u = 0;
    while (n >= 1024 && u < units.length - 1) { n /= 1024; u++; }
    return (n >= 100 || u === 0 ? Math.round(n) : n.toFixed(1)) + " " + units[u];
  }
  function fmtSpeed(bps) {
    bps = Number(bps) || 0;
    return bps > 0 ? (fmtBytes(bps) + "/s") : "计算中";
  }
  function safeIcon(name) {
    try { return icon(name || "puzzle"); } catch (_) { return ""; }
  }
  function svgIcon(inner, size) {
    return '<svg viewBox="0 0 24 24" width="' + (size || 16) + '" height="' + (size || 16) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + inner + "</svg>";
  }
  var ICONS = {
    grid: svgIcon('<rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/>', 16),
    list: svgIcon('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2" fill="currentColor"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor"/><circle cx="4.5" cy="18" r="1.2" fill="currentColor"/>', 16),
    search: svgIcon('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>', 15),
    bolt: svgIcon('<path d="M13 2L4.5 13.5H11L10 22l8.5-11.5H12L13 2z"/>', 15),
    puzzle: svgIcon('<path d="M19.4 11.2a2.2 2.2 0 0 0-1.4-3.6V4.6a1.2 1.2 0 0 0-1.2-1.2h-3a2.2 2.2 0 1 0-4.4 0h-3a1.2 1.2 0 0 0-1.2 1.2v3a2.2 2.2 0 1 0 0 4.4v3A1.2 1.2 0 0 0 3.4 17.2h3a2.2 2.2 0 1 1 4.4 0h3a1.2 1.2 0 0 0 1.2-1.2v-3a2.2 2.2 0 0 0 2.4-1.8z"/>', 15)
  };

  function watchEvent(name, fn) {
    Events.on(name, fn);
    return function () {
      try {
        var list = Events.map[name] || [];
        var i = list.indexOf(fn);
        if (i >= 0) { var copy = list.slice(); copy.splice(i, 1); Events.map[name] = copy; }
      } catch (_) {}
    };
  }
  function openSheetSafe(title, html) {
    if (typeof sheet === "function") {
      var sh = sheet({ title: title, body: html, center: true, wide: true, unanchored: true });
      return { close: function () { try { sh.close(); } catch (_) {} }, query: function (sel) { return document.querySelector(sel); } };
    }
    return null;
  }


  var MENU_DOTS_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.85"/><circle cx="12" cy="12" r="1.85"/><circle cx="12" cy="19" r="1.85"/></svg>';
  var HUB_V2_CSS = [
    "html body .hub-merged-page .hub-merged-head{flex:none;background:var(--bg)}",
    "html body .hub-merged-head .hub-topbar-item{display:none!important}",
    "html body .hub-merged-head .hub-topbar-item.is-active{display:flex!important}",
    "html body .hub-merged-head>.topbar{position:relative!important;top:auto!important;padding-top:calc(var(--safe-t,0px) + 8px)!important;padding-bottom:8px!important;border-bottom:0!important;background:var(--bg)!important;box-shadow:none!important}",
    "html body .hub-merged-head .topbar-title{font-size:18px!important;font-weight:700!important;letter-spacing:.01em}",
    "html body .hub-merge-tabs{margin:2px 14px 8px!important}",
    "html body .exp-clean-bar{margin:0 0 10px!important;gap:8px!important}",
    "html body .exp-search-wrap{height:40px!important;border-radius:13px!important}",
    "html body .exp-view-seg{height:40px!important;padding:3px!important;border-radius:13px!important}",
    "html body .exp-view-seg .exp-view-btn{width:34px!important;height:32px!important;min-height:32px!important;border-radius:10px!important}",
    "html body .exp-hub .exp-meta-line{margin:2px 2px 11px!important;font-size:11px!important;color:var(--text2,var(--muted))!important}",
    "html body .exp-grid{margin-top:2px!important;grid-auto-rows:auto!important;align-items:stretch!important}",
    "html body .exp-grid.list{display:flex!important;flex-direction:column!important;gap:10px!important}",

    "html body .exp-hub .exp-card.exp-card-v2{position:relative;display:flex!important;flex-direction:column!important;padding:11px 11px 9px!important;border-radius:16px!important;margin:0!important;border:1px solid var(--border,rgba(128,128,128,.14))!important;background:var(--surface,#fff)!important;box-shadow:0 2px 8px rgba(0,0,0,.03)!important;cursor:pointer;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;box-sizing:border-box;min-width:0;overflow:hidden;animation:phCardIn .26s ease both;transition:transform .15s ease,border-color .18s ease,box-shadow .18s ease}",
    "html body .exp-hub .exp-card.exp-card-v2::before{display:none!important}",
    "@media (hover:hover){html body .exp-hub .exp-card.exp-card-v2:hover{transform:translateY(-2px);box-shadow:0 8px 22px rgba(0,0,0,.08)!important;border-color:var(--primary)!important}}",
    "html body .exp-hub .exp-card.exp-card-v2:active{transform:scale(.985)}",
    "html body .exp-hub .exp-card-top{display:flex!important;align-items:center!important;gap:9px!important;width:100%;min-width:0}",
    "html body .exp-tile-wrap{position:relative;flex:none;width:38px;height:38px}",
    "html body .exp-hub .exp-tile.exp-tile{width:38px!important;height:38px!important;min-width:38px!important;border-radius:11px!important;font-size:16px!important;margin:0!important}",
    "html body .exp-card-dot.exp-card-dot{top:-3px!important;right:-3px!important;width:8px!important;height:8px!important;border:2px solid var(--surface,#fff)!important}",
    "html body .exp-hub .exp-card-head{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}",
    "html body .exp-hub .exp-card-title.exp-card-title{display:block!important;font-size:13.5px!important;font-weight:700!important;line-height:19px!important;max-height:19px!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;margin:0!important}",
    ".exp-subline{display:flex;align-items:center;gap:5px;font-size:10.5px;color:var(--text3,var(--muted));line-height:14px;height:14px;white-space:nowrap;overflow:hidden}",
    "html body .exp-hub .exp-more-btn.exp-more-btn{width:26px!important;height:28px!important;min-width:26px!important;max-width:26px!important;flex:0 0 26px!important;margin:0 -2px 0 0!important;padding:0!important;border:0!important;border-radius:8px!important;background:transparent!important;color:var(--text3,var(--muted))!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;cursor:pointer}",
    "html body .exp-more-btn:active{background:var(--surface2,rgba(128,128,128,.12))!important}",
    "html body .exp-hub .exp-card-desc.exp-card-desc{display:-webkit-box!important;margin:9px 0 0!important;font-size:11.5px!important;line-height:16px!important;height:32px!important;min-height:32px!important;max-height:32px!important;-webkit-line-clamp:2!important;-webkit-box-orient:vertical!important;overflow:hidden!important;color:var(--text2,var(--muted))!important}",
    "html body .exp-foot-v2{margin-top:auto!important;padding-top:8px!important;border-top:1px solid var(--border,rgba(128,128,128,.08));display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:space-between!important;gap:6px;min-height:35px;box-sizing:border-box}",
    ".exp-foot-status{flex:1;min-width:0;display:flex;align-items:center;gap:5px;font-size:10.5px;color:var(--text3,var(--muted));white-space:nowrap;overflow:hidden}",
    ".exp-foot-status>span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}",
    "html body .exp-hub .exp-mini-chip.exp-mini-chip{flex:none!important;width:auto!important;height:26px!important;min-height:26px!important;padding:0 10px!important;border-radius:8px!important;border:0!important;background:var(--primary-soft,rgba(255,92,138,.12))!important;color:var(--primary)!important;font-size:11px!important;font-weight:600!important;line-height:26px!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;cursor:pointer;box-shadow:none!important;white-space:nowrap!important}",
    "html body .exp-mini-chip.warn.exp-mini-chip{background:rgba(235,164,32,.14)!important;color:#d98612!important}",
    "html body .exp-hub .exp-prog-wrap{margin-top:auto!important;padding-top:8px!important;border-top:1px solid var(--border,rgba(128,128,128,.08));min-height:48px;box-sizing:border-box}",
    "html body .exp-prog-wrap .exp-bar-track{height:4px;border-radius:99px;background:var(--surface2,rgba(128,128,128,.14));overflow:hidden;margin-top:6px}",
    "html body .exp-prog-wrap .exp-bar-fill{height:100%;background:var(--primary);border-radius:99px}",
    ".exp-prog-btn{border:0;background:transparent;color:var(--primary);font-size:10.5px;font-weight:600;padding:0 2px;cursor:pointer;line-height:1}",
    ".exp-prog-btn.muted{color:var(--text3,var(--muted))}",
    "html body .exp-page-topbar{flex:none;padding-left:20px!important;padding-right:14px!important;border-bottom:1px solid var(--line,rgba(128,128,128,.08))!important}",

    "html body .exp-grid.list .exp-card.exp-card-v2{display:grid!important;grid-template-columns:minmax(0,1fr) auto!important;grid-template-areas:'top foot' 'desc foot'!important;column-gap:10px!important;align-items:center!important;padding:11px 13px!important}",
    "html body .exp-grid.list .exp-card.exp-card-v2 .exp-card-top{grid-area:top}",
    "html body .exp-grid.list .exp-card.exp-card-v2 .exp-card-desc.exp-card-desc{grid-area:desc;height:17px!important;min-height:17px!important;max-height:17px!important;line-height:17px!important;-webkit-line-clamp:1!important;margin-top:5px!important}",
    "html body .exp-grid.list .exp-card.exp-card-v2 .exp-foot-v2{grid-area:foot;border-top:0!important;padding-top:0!important;min-height:0!important;margin-top:0!important}",
    "html body .exp-grid.list .exp-card.exp-card-v2 .exp-foot-status{display:none!important}",
    "html body .exp-grid.list .exp-card.exp-card-v2 .exp-prog-wrap{grid-area:foot;border-top:0!important;padding-top:0!important;min-height:0!important;width:176px}",
    "html body .exp-page-topbar{flex:none;padding-left:20px!important;padding-right:14px!important;border-bottom:1px solid var(--line,rgba(128,128,128,.08))!important}"
  ].join("\n");
  var EXP_CARD_V3_CSS = [
    'html body .exp-hub .exp-card.exp-card-v2 { padding:10px 11px 9px !important; min-height:0 !important; height:auto !important; animation:phCardIn .24s ease both; }',
    'html body .exp-hub .exp-card.exp-card-v2.exp-no-anim { animation:none !important; }',
    'html body .exp-hub .exp-card-v2 .exp-card-top { display:flex !important; align-items:center !important; gap:8px !important; width:100% !important; }',
    'html body .exp-hub .exp-card-v2 .exp-tile-wrap { width:34px !important; height:34px !important; flex:0 0 34px !important; }',
    'html body .exp-hub .exp-card-v2 .exp-tile { width:34px !important; height:34px !important; font-size:15px !important; border-radius:10px !important; }',
    'html body .exp-hub .exp-card-v2 .exp-card-head { flex:1 1 auto !important; min-width:0 !important; display:block !important; }',
    'html body .exp-hub .exp-card-v2 .exp-card-title { display:block !important; width:auto !important; max-width:100% !important; font-size:13.5px !important; line-height:19px !important; font-weight:700 !important; white-space:nowrap !important; overflow:hidden !important; text-overflow:clip !important; margin:0 !important; }',
    'html body .exp-hub .exp-card-v2 .exp-more-btn { width:22px !important; flex:0 0 22px !important; margin-right:-3px !important; margin-left:0 !important; height:28px !important; padding:0 !important; }',
    'html body .exp-hub .exp-card-v2 .exp-subline { display:flex !important; width:100% !important; max-width:100% !important; margin-top:5px !important; font-size:10.5px !important; line-height:14px !important; height:14px !important; color:var(--text3,var(--muted)) !important; white-space:nowrap !important; overflow:visible !important; align-items:center !important; gap:4px !important; padding:0 !important; }',
    'html body .exp-hub .exp-card-v2 .exp-subline span { flex:none !important; }',
    'html body .exp-hub .exp-card-v2 .exp-card-desc.exp-card-desc { height:30px !important; min-height:30px !important; max-height:30px !important; line-height:15px !important; font-size:11px !important; margin-top:6px !important; -webkit-line-clamp:2 !important; }',
    'html body .exp-grid.list .exp-card.exp-card-v2 { grid-template-areas:"top foot" "sub foot" "desc foot" !important; row-gap:2px !important; }',
    'html body .exp-grid.list .exp-card.exp-card-v2 .exp-subline { grid-area:sub !important; margin-top:0 !important; }',
    'html body .exp-grid.list .exp-card.exp-card-v2 .exp-card-desc.exp-card-desc { margin-top:2px !important; height:16px !important; line-height:16px !important; min-height:16px !important; }',
    'html body .hub-merged-page .ph-grid .ph-card.ph-card-v2 { min-height:0 !important; height:auto !important; }'
  ].join("\n");
  function injectHubCss() {
    if (!document.getElementById("ym-hub-expand-v3-css")) {
      var st3 = document.createElement("style");
      st3.id = "ym-hub-expand-v3-css";
      st3.textContent = EXP_CARD_V3_CSS;
      document.head.appendChild(st3);
    }
    var oldSt = document.getElementById("ym-hub-expand-css-r62");
    if (oldSt) oldSt.remove();
    if (document.getElementById("ym-hub-expand-css-r63")) return;
    var st = document.createElement("style");
    st.id = "ym-hub-expand-css-r63";
    st.textContent = [
      /* ---------- Merged page clean tabs ---------- */
      ".hub-merged-page{display:flex;flex-direction:column;overflow:hidden!important;background:var(--bg,var(--surface2))!important}",
      ".hub-merge-tabs{position:relative;flex:none;display:flex;align-items:center;gap:4px;margin:0 12px 8px;padding:4px;height:42px;border-radius:13px;background:var(--surface,var(--card,#fff));border:1px solid var(--border,rgba(128,128,128,.14));box-shadow:none!important;z-index:3}",
      ".hub-merge-tab{position:relative;flex:1;height:32px;border:0;border-radius:9px;background:transparent;color:var(--text2,var(--muted));display:flex;align-items:center;justify-content:center;gap:6px;font-size:13px;font-weight:600;cursor:pointer;transition:background .2s,color .2s;padding:0 8px;min-width:0}",
      ".hub-merge-tab svg{flex:none}",
      ".hub-merge-tab span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".hub-merge-tab.active{background:var(--primary,#ff5c8a)!important;color:#fff!important;box-shadow:0 3px 10px rgba(255,92,138,.2)!important}",
      ".hub-tab-dot{display:none;position:absolute;top:5px;right:12px;width:7px;height:7px;border-radius:50%;background:#ff3b30;box-shadow:0 0 0 2px var(--surface,#fff)}",
      ".hub-merge-tab.active .hub-tab-dot{box-shadow:0 0 0 2px var(--primary,#ff5c8a)}",
      ".hub-merge-tab.has-dot .hub-tab-dot{display:block}",
      ".hub-pager{flex:1;min-height:0;position:relative;overflow:hidden;touch-action:pan-y}",
      ".hub-track{display:flex;width:100%;height:100%;transition:transform .26s cubic-bezier(.2,.75,.2,1);will-change:transform;touch-action:pan-y}",
      ".hub-track.no-slide{transition:none}",
      ".hub-pane{flex:0 0 100%;width:100%;height:100%;min-width:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;touch-action:pan-y;position:relative;-webkit-overflow-scrolling:touch}",

      /* ---------- Clean toolbars ---------- */
      ".exp-hub{padding:0 12px 24px;box-sizing:border-box;width:100%;max-width:1100px;margin:0 auto}",
      "#exp-page-body .exp-hub{padding-top:8px}",
      ".exp-clean-bar,.ph-clean-bar{display:flex;align-items:center;gap:8px;padding-top:4px;margin-bottom:8px}",
      ".exp-search-wrap,.ph-search-wrap{flex:1;min-width:0;height:38px;display:flex;align-items:center;gap:7px;padding:0 11px;border-radius:12px;background:var(--surface,#fff);border:1px solid var(--border,rgba(128,128,128,.16));box-sizing:border-box;box-shadow:none!important}",
      ".exp-search-wrap:focus-within,.ph-search-wrap:focus-within{border-color:var(--primary)!important}",
      ".exp-search-ic,.ph-search-ic{display:flex;color:var(--text3,var(--muted));flex:none}",
      ".exp-search,.ph-search-input{flex:1;min-width:0;border:0;outline:none;background:transparent;color:var(--text);font-size:13px;height:100%;padding:0;box-shadow:none!important}",
      ".exp-search::-webkit-search-cancel-button,.ph-search-input::-webkit-search-cancel-button{-webkit-appearance:none;appearance:none}",
      ".exp-view-seg,.ph-view-switch{flex:none;display:flex;align-items:center;padding:3px;border-radius:11px;background:var(--surface,#fff);border:1px solid var(--border,rgba(128,128,128,.16));height:38px;box-sizing:border-box;gap:2px;box-shadow:none!important}",
      ".exp-view-btn,.ph-view-switch .ph-view-btn{width:32px;height:30px;border:0;border-radius:8px;background:transparent;color:var(--text2,var(--muted));display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}",
      ".exp-view-btn.on,.ph-view-switch .ph-view-btn.on{background:var(--primary)!important;color:#fff!important}",
      ".exp-chip-row,.ph-chip-row{display:flex;align-items:center;gap:6px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;padding:1px 0 8px}",
      ".exp-chip-row::-webkit-scrollbar,.ph-chip-row::-webkit-scrollbar{display:none}",
      ".exp-chip,.ph-chip-row .ph-chip-btn{flex:none;height:30px;padding:0 11px;border-radius:9px;border:1px solid var(--border,rgba(128,128,128,.15));background:var(--surface,#fff)!important;color:var(--text);font-size:11.5px;font-weight:600;line-height:1;white-space:nowrap;display:inline-flex;align-items:center;gap:4px;cursor:pointer;box-shadow:none!important}",
      ".exp-chip.accent,.ph-chip-row .ph-chip-btn.accent{color:var(--primary)!important;background:var(--primary-soft,rgba(255,92,138,.11))!important;border-color:transparent}",
      ".exp-meta-line{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:var(--text3,var(--muted));padding:0 2px 8px;min-height:16px}",
      ".exp-meta-warn{color:var(--primary);font-weight:600}",

      /* ---------- Expand cards (clean 2-col / list) ---------- */
      ".exp-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:stretch}",
      ".exp-grid.list{grid-template-columns:1fr}",
      ".exp-card{position:relative;display:flex;flex-direction:column;background:var(--surface,#fff);border:1px solid var(--border,rgba(128,128,128,.14))!important;border-radius:16px!important;padding:12px;box-sizing:border-box;min-width:0;overflow:hidden;box-shadow:0 2px 10px rgba(0,0,0,.03)!important}",
      ".exp-card::before{display:none!important}",
      ".exp-card-top{display:flex;align-items:center;gap:9px;min-width:0}",
      ".exp-tile{width:38px;height:38px;flex:none;border-radius:11px;display:flex;align-items:center;justify-content:center;color:#fff;font-size:16px;font-weight:700;overflow:hidden;background:linear-gradient(135deg,#ff7aa8,#ff4f86)}",
      ".exp-tile.t1{background:linear-gradient(135deg,#6c8dff,#4f62f0)}.exp-tile.t2{background:linear-gradient(135deg,#3ec6b8,#1ba396)}.exp-tile.t3{background:linear-gradient(135deg,#ffad5b,#f58426)}.exp-tile.t4{background:linear-gradient(135deg,#a47cff,#7c4dff)}.exp-tile.t5{background:linear-gradient(135deg,#5fb8ff,#3385e6)}",
      ".exp-tile img{width:100%;height:100%;object-fit:cover}",
      ".exp-card-hd-main{flex:1;min-width:0}",
      ".exp-card-title{font-size:13.5px;font-weight:700;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.3}",
      ".exp-card-dot{position:absolute;top:10px;right:10px;width:7px;height:7px;border-radius:50%;background:#ff3b30}",
      ".exp-card-meta{display:flex;align-items:center;flex-wrap:wrap;gap:4px 7px;margin-top:8px;font-size:10.5px;color:var(--text3,var(--muted))}",
      ".exp-ver-pill{padding:1px 6px;border-radius:6px;background:var(--surface2,rgba(128,128,128,.1));color:var(--text2);font-weight:600}",
      ".exp-size-txt{font-weight:600;color:var(--primary)}",
      ".exp-state-txt{font-weight:600}",
      ".exp-state-txt.installed{color:#18a668}.exp-state-txt.upd{color:var(--primary)}.exp-state-txt.none{color:var(--text3,var(--muted))}",
      ".exp-card-desc{margin-top:7px;font-size:11.5px;line-height:1.45;color:var(--text2,var(--muted));display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:33px;word-break:break-word}",
      ".exp-prog-box{margin-top:9px;padding:8px;border-radius:10px;background:var(--surface2,rgba(128,128,128,.08))}",
      ".exp-bar-track{height:5px;border-radius:99px;background:rgba(128,128,128,.18);overflow:hidden;position:relative}",
      ".exp-bar-fill{height:100%;background:var(--primary);border-radius:99px;transition:width .2s ease;position:relative}",
      ".exp-bar-fill.indet{width:40%!important;animation:ymExpIndet 1.05s ease-in-out infinite}",
      "@keyframes ymExpIndet{0%{transform:translateX(-110%)}100%{transform:translateX(270%)}}",
      ".exp-prog-row{display:flex;align-items:center;justify-content:space-between;font-size:10.5px;color:var(--text2);margin-top:6px;gap:6px}",
      ".exp-prog-pct{font-weight:700;color:var(--primary)}",
      ".exp-prog-ctrls{display:flex;gap:6px;margin-top:8px}",
      ".exp-mini-btn{flex:1;height:27px;border-radius:7px;border:1px solid var(--border,rgba(128,128,128,.16));background:var(--surface);color:var(--text);font-size:11px;font-weight:600;cursor:pointer}",
      ".exp-card-foot{margin-top:auto;padding-top:10px;display:flex;flex-direction:column;gap:6px}",
      ".exp-primary{width:100%;height:36px;border-radius:10px;border:0;background:var(--primary)!important;color:#fff!important;font-size:12.5px;font-weight:600;display:flex;align-items:center;justify-content:center;padding:0 8px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:none!important}",
      ".exp-primary.update-pulse{background:var(--primary)!important}",
      ".exp-sub-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px}",
      ".exp-sub-btn{width:100%;height:30px;border-radius:8px;border:1px solid var(--border,rgba(128,128,128,.15))!important;background:var(--surface)!important;color:var(--text2,var(--text))!important;font-size:11.5px;font-weight:600;padding:0 4px;display:flex;align-items:center;justify-content:center;cursor:pointer;white-space:nowrap;overflow:hidden;box-shadow:none!important}",
      ".exp-sub-btn:hover{color:var(--primary)!important}",
      ".exp-lock-note{text-align:center;font-size:10px;color:var(--primary);opacity:.9;line-height:1.2;padding-top:1px}",
      ".exp-grid.list .exp-card{padding:12px 14px}",
      ".exp-grid.list .exp-card-desc{-webkit-line-clamp:1;min-height:0;margin-top:4px}",
      ".exp-grid.list .exp-card-meta{margin-top:4px}",
      ".exp-empty{grid-column:1/-1;text-align:center;color:var(--text3,var(--muted));font-size:12.5px;padding:34px 12px;background:var(--surface);border-radius:14px;border:1px solid var(--border,rgba(128,128,128,.12))}",
      ".exp-btn{height:36px;padding:0 14px;border-radius:10px;border:1px solid var(--border,rgba(128,128,128,.18));background:var(--surface);color:var(--text);font-size:12.5px;font-weight:600;cursor:pointer}",
      ".exp-btn.primary{background:var(--primary)!important;color:#fff!important;border-color:transparent!important}",
      ".exp-btn.sm{height:31px;padding:0 11px;font-size:12px}",
      ".exp-btn.block{flex:1}",
      ".exp-sel-list{max-height:320px;overflow:auto}",
      ".exp-exp-item{display:flex;align-items:center;gap:10px;padding:10px;border-radius:10px;border:1px solid var(--border);margin-bottom:8px;cursor:pointer}",
      ".exp-check{width:18px;height:18px;border-radius:50%;border:2px solid var(--border);flex:none;box-sizing:border-box}",
      ".exp-check.on{background:var(--primary);border-color:var(--primary);box-shadow:inset 0 0 0 3px var(--surface)}",

      /* ---------- Plugin center embedded clean restyle ---------- */
      ".hub-merged-page .ph-embed-wrap{padding:0 12px 20px!important;margin:0!important;max-width:1100px!important}",
      ".hub-merged-page .plugin-center-page .ph-wrap{padding:0 12px 20px!important}",
      ".hub-merged-page .ph-type-tabs{padding:2px 0 9px!important;margin-bottom:0!important;gap:6px!important}",
      ".hub-merged-page .ph-type-pill{padding:5px 12px!important;font-size:12px!important;border-radius:9px!important;background:var(--surface)!important;color:var(--text2)!important;border:1px solid var(--border,rgba(128,128,128,.14))!important;box-shadow:none!important}",
      ".hub-merged-page .ph-type-pill.on{background:var(--primary)!important;color:#fff!important;border-color:transparent!important}",
      ".hub-merged-page .ph-hero{padding:11px 12px!important;border-radius:14px!important;margin-bottom:8px!important;border:1px solid var(--border,rgba(128,128,128,.14))!important;box-shadow:none!important}",
      ".hub-merged-page .ph-hero-icon{width:36px;height:36px!important;border-radius:10px!important;font-size:16px!important}",
      ".hub-merged-page .ph-hero-title{font-size:13.5px!important}",
      ".hub-merged-page .ph-hero-sub{font-size:11px!important}",
      ".hub-merged-page .ph-grid{gap:10px!important}",
      ".plugin-center-page .ph-card-beauty{border:1px solid var(--border,rgba(128,128,128,.14))!important;border-radius:16px!important;box-shadow:0 2px 10px rgba(0,0,0,.03)!important;padding:12px!important}",
      ".plugin-center-page .ph-card-beauty::before{display:none!important}",
      ".plugin-center-page .ph-card-beauty .ph-badge{width:38px!important;height:38px!important;border-radius:11px!important;font-size:16px!important}",
      ".plugin-center-page .ph-card-beauty .ph-title{font-size:13.5px!important}",
      ".plugin-center-page .ph-card-beauty .ph-card-desc{font-size:11.5px!important;-webkit-line-clamp:2!important;min-height:33px}",
      ".plugin-center-page .ph-sub-btnrow{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;gap:6px!important}",
      ".plugin-center-page .ph-card-act{justify-content:center!important;font-size:11.5px!important;height:30px!important;border-radius:8px!important;box-shadow:none!important}",
      ".plugin-center-page .ph-main-row .ph-btn{height:36px!important;border-radius:10px!important;font-size:12.5px!important;box-shadow:none!important}",
      ".plugin-center-page .ph-main-row{display:flex;gap:6px;flex-wrap:nowrap}",
      ".plugin-center-page .ph-main-row .ph-btn{min-width:0;padding:0 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",

      /* ---------- Full-screen Expand Overlay (immersive transparent status bar) ---------- */
      "#ym-expand-overlay{position:fixed;left:0;right:0;top:0;bottom:0;z-index:1000000;display:flex;flex-direction:column;padding:0!important;margin:0!important;border:0!important;background:#ffffff;overflow:hidden}",
      "#ym-expand-head{flex:none;display:flex;flex-direction:column;position:relative;z-index:2;background:#ffffff}",
      "#ym-exp-safe-space{width:100%;height:0;flex:none}",
      ".ym-exp-bar{height:44px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 12px;box-sizing:border-box;flex:none}",
      ".ym-exp-ctrl{height:32px;min-width:32px;padding:0 10px;border-radius:16px;border:0;display:inline-flex;align-items:center;justify-content:center;gap:5px;font-size:12.5px;font-weight:600;cursor:pointer;background:rgba(128,128,128,.14);color:inherit}",
      ".ym-exp-ctrl.circle{width:32px;padding:0;border-radius:50%}",
      ".ym-exp-bar-title{flex:1;min-width:0;text-align:center;font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:.8;pointer-events:none}",
      ".ym-exp-body{flex:1;min-height:0;position:relative;width:100%}",
      "#ym-expand-overlay iframe{position:absolute;left:0;top:0;width:100%;height:100%;border:0;margin:0;padding:0;display:block;background:transparent}",

      "@media (min-width:720px){.exp-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.exp-grid.list{grid-template-columns:1fr}}",
      "@media (min-width:1080px){.exp-grid{grid-template-columns:repeat(4,minmax(0,1fr))}.exp-grid.list{grid-template-columns:1fr}}"
    ].join("\n") + HUB_V2_CSS;
    document.head.appendChild(st);
  }

  function pluginUpdatesCount() {
    try { return Object.keys(YMUpdateDots.pluginKeys || {}).length; } catch (_) { return 0; }
  }

  var hubInstances = [];
  function pruneHubs() {
    hubInstances = hubInstances.filter(function (h) { return h && h.root && document.contains(h.root); });
  }
  function isBusyStatus(s) { return s === "queued" || s === "downloading" || s === "installing" || s === "paused"; }

  // ---------------- Expand Hub View ----------------
  function ExpandHubRender(container, opts) {
    this.container = container;
    this.root = document.createElement("div");
    this.root.className = "exp-hub";
    container.innerHTML = "";
    container.appendChild(this.root);
    container.__expHub = this;
    this.opts = opts || {};
    this.items = [];
    this.kw = "";
    this.viewMode = this.opts.viewMode === "list" ? "list" : "grid";
    try { var saved = Settings.get("expViewModeR62"); if (saved === "list" || saved === "grid") this.viewMode = saved; } catch (_) {}
    this.loadedOnce = false;
    this.busyLoad = false;
    this._doneTimers = {};
    this._pollTimer = null;
    this._pendingUntil = 0;
    hubInstances.push(this);
    var self = this;
    this.mountSkeleton();
    this.bindEvents();
    this.load(false);
  }

  function expSkeletonHtml() {
    var n = window.innerWidth >= 1080 ? 6 : 4, out = "";
    for (var i = 0; i < n; i++) {
      out += '<div class="ph-sk-v2" style="animation-delay:' + (i * 35) + 'ms"><div class="ph-sk-v2-top"><div class="ph-sk-ava"></div><div class="ph-sk-lines"><div class="ph-sk-bar w45"></div><div class="ph-sk-bar w30"></div></div></div><div class="ph-sk-bar full"></div><div class="ph-sk-bar w85"></div><div class="ph-sk-foot"><div class="ph-sk-bar"></div><div class="ph-sk-bar"></div></div></div>';
    }
    return out;
  }
  ExpandHubRender.prototype.mountSkeleton = function () {
    this.root.innerHTML =
      '<div class="exp-clean-bar">' +
        '<div class="exp-search-wrap"><span class="exp-search-ic">' + ICONS.search + '</span>' +
          '<input type="search" class="exp-search" data-role="search" placeholder="搜索拓展名称、简介…" autocomplete="off">' +
        '</div>' +
        '<div class="exp-view-seg" role="group" aria-label="视图切换">' +
          '<button type="button" class="exp-view-btn" data-vm="grid" title="网格视图" aria-label="网格视图">' + ICONS.grid + '</button>' +
          '<button type="button" class="exp-view-btn" data-vm="list" title="列表视图" aria-label="列表视图">' + ICONS.list + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="exp-meta-line"><span data-role="summary">正在加载拓展…</span><span class="exp-meta-warn" data-role="warn"></span></div>' +
      '<div class="exp-grid" data-role="grid">' + expSkeletonHtml() + '</div>';
    this.gridEl = this.root.querySelector('[data-role="grid"]');
    this.searchEl = this.root.querySelector('[data-role="search"]');
    this.summaryEl = this.root.querySelector('[data-role="summary"]');
    this.warnEl = this.root.querySelector('[data-role="warn"]');
    this.syncViewSeg();
  };

  ExpandHubRender.prototype.bindEvents = function () {
    var self = this;
    this.searchEl.addEventListener("input", function () {
      self.kw = String(self.searchEl.value || "").trim().toLowerCase();
      self.renderCards();
    });
    this.root.querySelectorAll("[data-vm]").forEach(function (b) {
      b.onclick = function () {
        var vm = b.getAttribute("data-vm");
        if (vm !== self.viewMode) { self.viewMode = vm; try { Settings.set("expViewModeR62", vm); } catch (_) {} self.syncViewSeg(); self.renderCards(); }
      };
    });
    this.root.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest("[data-eact]") : null;
      if (!btn || btn.disabled) return;
      var act = btn.getAttribute("data-eact");
      var card = btn.closest("[data-exp-key]");
      var key = btn.getAttribute("data-key") || (card && card.getAttribute("data-exp-key")) || "";
      e.preventDefault(); e.stopPropagation();
      if (act === "reload") { self.touchPending(); self.load(true, true); }
      else if (act === "checkUpdate") { self.touchPending(); self.load(true, true); }
      else if (act === "download" || act === "update") { self.startDownload(key); }
      else if (act === "pause") { self.touchPending(); call("expand.pause", { key: key }).catch(function () {}); self.updateLocalTask(key, "paused"); }
      else if (act === "resume") { self.touchPending(); call("expand.resume", { key: key }).catch(function () {}); self.updateLocalTask(key, "downloading"); }
      else if (act === "cancel") { self.touchPending(); call("expand.cancel", { key: key }).catch(function () {}); self.updateLocalTask(key, "cancelled"); }
      else if (act === "open") { self.tryOpen(key); }
      else if (act === "itemMenu") { if (key) self.openItemMenu(btn, key); }
      else if (act === "exportOne") { self.exportKeys([key]); }
      else if (act === "uninstall") { self.uninstallOne(key); }
      else if (act === "importLocal") { self.importLocal(); }
      else if (act === "exportDialog") { self.openExportDialog(); }
    });
    this.gridEl.addEventListener("click", function (e) {
      if (Date.now() < (self._suppressClickUntil || 0)) { e.preventDefault(); return; }
      if (e.target.closest && e.target.closest("button, [data-eact]")) return;
      var card = e.target.closest("[data-exp-key]");
      if (!card) return;
      self.onCardClick(card.getAttribute("data-exp-key"));
    });
    this.gridEl.addEventListener("contextmenu", function (e) {
      var card = e.target.closest ? e.target.closest("[data-exp-key]") : null;
      if (!card) return;
      e.preventDefault();
      self._suppressClickUntil = Date.now() + 650;
      self.openItemMenu({ x: e.clientX, y: e.clientY }, card.getAttribute("data-exp-key"));
    });
    var elp = null;
    function clearElp() { if (elp && elp.timer) clearTimeout(elp.timer); elp = null; }
    this.gridEl.addEventListener("touchstart", function (e) {
      clearElp();
      if (!e.touches || e.touches.length !== 1) return;
      if (e.target.closest && e.target.closest(".exp-more-btn, .exp-prog-btn, .exp-mini-chip")) return;
      var card = e.target.closest ? e.target.closest("[data-exp-key]") : null;
      if (!card) return;
      var t = e.touches[0], x = t.clientX, y = t.clientY, k = card.getAttribute("data-exp-key");
      elp = { x: x, y: y, timer: setTimeout(function () {
        elp = null;
        self._suppressClickUntil = Date.now() + 650;
        try { if (navigator.vibrate) navigator.vibrate(12); } catch (_) {}
        self.openItemMenu({ x: x, y: y }, k);
      }, 470) };
    }, { passive: true });
    this.gridEl.addEventListener("touchmove", function (e) {
      if (!elp || !e.touches || !e.touches.length) return;
      var t = e.touches[0];
      if (Math.abs(t.clientX - elp.x) > 10 || Math.abs(t.clientY - elp.y) > 10) clearElp();
    }, { passive: true });
    this.gridEl.addEventListener("touchend", clearElp, { passive: true });
    this.gridEl.addEventListener("touchcancel", clearElp, { passive: true });
  };

  ExpandHubRender.prototype.tryOpen = function (key) {
    var it = this.find(key);
    if (!it) return;
    var st = (it.task && it.task.status) || "";
    if (isBusyStatus(st)) { toast("拓展包正在下载/处理中，请稍候"); return; }
    if (it.updateAvailable) { toast("该拓展有新版本 v" + it.version + "，请先更新后再打开使用"); return; }
    if (it.canOpen && it.installed) { ExpandRuntime.open(key); }
    else { toast("请先下载拓展包"); }
  };

  ExpandHubRender.prototype.touchPending = function (ms) {
    this._pendingUntil = Date.now() + (ms || 5000);
    this.ensurePolling();
  };

  ExpandHubRender.prototype.updateLocalTask = function (key, status) {
    var it = this.find(key);
    if (!it) return;
    it.task = Object.assign({}, it.task || {}, { status: status });
    this.updateOne(key);
  };

  ExpandHubRender.prototype.ensurePolling = function () {
    var self = this;
    if (self._pollTimer) return;
    self._pollTimer = setInterval(function () {
      if (!document.contains(self.root)) { clearInterval(self._pollTimer); self._pollTimer = null; return; }
      pruneHubs();
      var need = Date.now() < self._pendingUntil;
      if (!need) {
        self.items.forEach(function (it) { if (it.task && (it.task.status === "downloading" || it.task.status === "queued" || it.task.status === "installing")) need = true; });
      }
      if (need) self.load(false);
      else { clearInterval(self._pollTimer); self._pollTimer = null; }
    }, 1200);
  };

  ExpandHubRender.prototype.syncViewSeg = function () {
    var self = this;
    this.root.querySelectorAll("[data-vm]").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-vm") === self.viewMode);
    });
  };

  ExpandHubRender.prototype.find = function (key) {
    for (var i = 0; i < this.items.length; i++) if (this.items[i].key === key) return this.items[i];
    return null;
  };

  ExpandHubRender.prototype.load = function (force, userInitiated) {
    var self = this;
    if (this._inflight) return this._inflight;
    this.mounted = true;
    this.bindEvents();
    if (!this.loadedOnce) {
      if (!this.gridEl) this.mountSkeleton();
      else if (!this.gridEl.querySelector(".exp-card-v2")) this.gridEl.innerHTML = expSkeletonHtml();
    }
    this._inflight = call("expand.list", { force: !!force }).then(function (d) {
      self._lastLoadAt = Date.now();
      self.items = (d && d.items) || [];
      self.loadedOnce = true;
      self.lastMeta = d || {};
      self.renderCards();
      self._inflight = null;
      return d;
    }).catch(function (e) {
      self._inflight = null;
      if (!self.loadedOnce) {
        if (self.gridEl) self.gridEl.innerHTML = '<div class="exp-empty">加载失败：' + esc((e && e.message) || e) + '</div>';
      } else if (userInitiated) {
        toast("刷新失败：" + ((e && e.message) || e));
      }
      throw e;
    });
    return this._inflight;
  };

  ExpandHubRender.prototype.mountSkeleton = function () {
    this.root.innerHTML =
      '<div class="exp-clean-bar">' +
        '<div class="exp-search-wrap"><span class="exp-search-ic">' + ICONS.search + '</span>' +
          '<input type="search" class="exp-search" data-role="search" placeholder="搜索拓展名称、简介…" autocomplete="off">' +
        '</div>' +
        '<div class="exp-view-seg" role="group" aria-label="视图切换">' +
          '<button type="button" class="exp-view-btn" data-vm="grid" title="网格视图" aria-label="网格视图">' + ICONS.grid + '</button>' +
          '<button type="button" class="exp-view-btn" data-vm="list" title="列表视图" aria-label="列表视图">' + ICONS.list + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="exp-meta-line"><span data-role="summary">正在加载拓展…</span><span class="exp-meta-warn" data-role="warn"></span></div>' +
      '<div class="exp-grid" data-role="grid">' + expSkeletonHtml() + '</div>';
    this.gridEl = this.root.querySelector('[data-role="grid"]');
    this.searchEl = this.root.querySelector('[data-role="search"]');
    this.summaryEl = this.root.querySelector('[data-role="summary"]');
    this.warnEl = this.root.querySelector('[data-role="warn"]');
    this.syncViewSeg();
  };

  ExpandHubRender.prototype.bindEvents = function () {
    var self = this;
    this.searchEl.addEventListener("input", function () {
      self.kw = String(self.searchEl.value || "").trim().toLowerCase();
      self.renderCards();
    });
    this.root.querySelectorAll("[data-vm]").forEach(function (b) {
      b.onclick = function () {
        var vm = b.getAttribute("data-vm");
        if (vm !== self.viewMode) { self.viewMode = vm; try { Settings.set("expViewModeR62", vm); } catch (_) {} self.syncViewSeg(); self.renderCards(); }
      };
    });
    this.root.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest("[data-eact]") : null;
      if (!btn || btn.disabled) return;
      var act = btn.getAttribute("data-eact");
      var card = btn.closest("[data-exp-key]");
      var key = btn.getAttribute("data-key") || (card && card.getAttribute("data-exp-key")) || "";
      e.preventDefault(); e.stopPropagation();
      if (act === "reload") { self.touchPending(); self.load(true, true); }
      else if (act === "checkUpdate") { self.touchPending(); self.load(true, true); }
      else if (act === "download" || act === "update") { self.startDownload(key); }
      else if (act === "pause") { self.touchPending(); call("expand.pause", { key: key }).catch(function () {}); self.updateLocalTask(key, "paused"); }
      else if (act === "resume") { self.touchPending(); call("expand.resume", { key: key }).catch(function () {}); self.updateLocalTask(key, "downloading"); }
      else if (act === "cancel") { self.touchPending(); call("expand.cancel", { key: key }).catch(function () {}); self.updateLocalTask(key, "cancelled"); }
      else if (act === "open") { self.tryOpen(key); }
      else if (act === "itemMenu") { if (key) self.openItemMenu(btn, key); }
      else if (act === "exportOne") { self.exportKeys([key]); }
      else if (act === "uninstall") { self.uninstallOne(key); }
      else if (act === "importLocal") { self.importLocal(); }
      else if (act === "exportDialog") { self.openExportDialog(); }
    });
    this.gridEl.addEventListener("click", function (e) {
      if (Date.now() < (self._suppressClickUntil || 0)) { e.preventDefault(); return; }
      if (e.target.closest && e.target.closest("button, [data-eact]")) return;
      var card = e.target.closest("[data-exp-key]");
      if (!card) return;
      self.onCardClick(card.getAttribute("data-exp-key"));
    });
    this.gridEl.addEventListener("contextmenu", function (e) {
      var card = e.target.closest ? e.target.closest("[data-exp-key]") : null;
      if (!card) return;
      e.preventDefault();
      self._suppressClickUntil = Date.now() + 650;
      self.openItemMenu({ x: e.clientX, y: e.clientY }, card.getAttribute("data-exp-key"));
    });
    var elp = null;
    function clearElp() { if (elp && elp.timer) clearTimeout(elp.timer); elp = null; }
    this.gridEl.addEventListener("touchstart", function (e) {
      clearElp();
      if (!e.touches || e.touches.length !== 1) return;
      if (e.target.closest && e.target.closest(".exp-more-btn, .exp-prog-btn, .exp-mini-chip")) return;
      var card = e.target.closest ? e.target.closest("[data-exp-key]") : null;
      if (!card) return;
      var t = e.touches[0], x = t.clientX, y = t.clientY, k = card.getAttribute("data-exp-key");
      elp = { x: x, y: y, timer: setTimeout(function () {
        elp = null;
        self._suppressClickUntil = Date.now() + 650;
        try { if (navigator.vibrate) navigator.vibrate(12); } catch (_) {}
        self.openItemMenu({ x: x, y: y }, k);
      }, 470) };
    }, { passive: true });
    this.gridEl.addEventListener("touchmove", function (e) {
      if (!elp || !e.touches || !e.touches.length) return;
      var t = e.touches[0];
      if (Math.abs(t.clientX - elp.x) > 10 || Math.abs(t.clientY - elp.y) > 10) clearElp();
    }, { passive: true });
    this.gridEl.addEventListener("touchend", clearElp, { passive: true });
    this.gridEl.addEventListener("touchcancel", clearElp, { passive: true });
  };

  ExpandHubRender.prototype.tryOpen = function (key) {
    var it = this.find(key);
    if (!it) return;
    var st = (it.task && it.task.status) || "";
    if (isBusyStatus(st)) { toast("拓展包正在下载/处理中，请稍候"); return; }
    if (it.updateAvailable) { toast("该拓展有新版本 v" + it.version + "，请先更新后再打开使用"); return; }
    if (it.canOpen && it.installed) { ExpandRuntime.open(key); }
    else { toast("请先下载拓展包"); }
  };

  ExpandHubRender.prototype.touchPending = function (ms) {
    this._pendingUntil = Date.now() + (ms || 5000);
    this.ensurePolling();
  };

  ExpandHubRender.prototype.updateLocalTask = function (key, status) {
    var it = this.find(key);
    if (!it) return;
    it.task = Object.assign({}, it.task || {}, { status: status });
    this.updateOne(key);
  };

  ExpandHubRender.prototype.ensurePolling = function () {
    var self = this;
    if (self._pollTimer) return;
    self._pollTimer = setInterval(function () {
      if (!document.contains(self.root)) { clearInterval(self._pollTimer); self._pollTimer = null; return; }
      pruneHubs();
      var need = Date.now() < self._pendingUntil;
      if (!need) {
        self.items.forEach(function (it) { if (it.task && (it.task.status === "downloading" || it.task.status === "queued" || it.task.status === "installing")) need = true; });
      }
      if (need) self.load(false);
      else { clearInterval(self._pollTimer); self._pollTimer = null; }
    }, 650);
  };

  ExpandHubRender.prototype.syncViewSeg = function () {
    var self = this;
    this.root.querySelectorAll("[data-vm]").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-vm") === self.viewMode);
    });
  };

  ExpandHubRender.prototype.find = function (key) {
    for (var i = 0; i < this.items.length; i++) if (this.items[i].key === key) return this.items[i];
    return null;
  };

  ExpandHubRender.prototype.load = function (force, userInitiated) {
    var self = this;
    return call("expand.list", { force: !!force }).then(function (d) {
      self.items = (d && d.items) || [];
      self.loadedOnce = true;
      try { YMUpdateDots.setExpandsFromList(self.items); } catch (_) {}
      self.renderCards();
      self.syncDots();
      if (userInitiated) toast(self.items.length ? ("已刷新，当前 " + self.items.length + " 个拓展") : "暂无可用的拓展包");
      return d;
    }).catch(function (err) {
      if (!self.loadedOnce) self.gridEl.innerHTML = '<div class="exp-empty">加载失败：' + esc((err && err.message) || err || "网络异常") + '<br><br><button type="button" class="exp-btn primary" data-eact="reload">重试</button></div>';
      if (userInitiated) toast("获取拓展列表失败：" + ((err && err.message) || err));
    });
  };

  ExpandHubRender.prototype.syncDots = function () {
    var expCount = 0;
    this.items.forEach(function (it) { if (it.updateAvailable) expCount++; });
    var plCount = pluginUpdatesCount();
    document.querySelectorAll(".hub-merge-tab").forEach(function (t) {
      var idx = t.getAttribute("data-hubtab");
      if (idx === "1") t.classList.toggle("has-dot", expCount > 0);
      if (idx === "0") t.classList.toggle("has-dot", plCount > 0);
    });
  };

  ExpandHubRender.prototype.applyTask = function (ev) {
    var self = this;
    var it = this.find(ev.key);
    if (!it) return;
    var prevStatus = (it.task && it.task.status) || "";
    it.task = {
      status: ev.status || "downloading",
      progress: typeof ev.progress === "number" ? ev.progress : 0,
      downloaded: Number(ev.downloaded) || 0,
      total: Number(ev.total) || 0,
      speedBps: Number(ev.speedBps) || 0,
      error: ev.error || ""
    };
    if (ev.status === "done") {
      // Let tiny packages visibly complete their progress bar before flipping to installed state.
      var elapsed = Date.now() - (it._dlStartAt || 0);
      var wait = it._dlStartAt && elapsed < 700 ? (700 - elapsed) : 0;
      clearTimeout(this._doneTimers[ev.key]);
      it.task.status = "installing";
      it.task.progress = 99;
      this.updateOne(ev.key);
      this._doneTimers[ev.key] = setTimeout(function () {
        it._dlStartAt = 0;
        self.touchPending(1500);
        self.load(false);
      }, Math.max(40, wait + 40));
    } else if (ev.status === "error") {
      this.updateOne(ev.key);
      if (prevStatus !== "error" && ev.error) toast(ev.error);
    } else {
      this.updateOne(ev.key);
    }
    this.ensurePolling();
  };

  ExpandHubRender.prototype.applyMeta = function (ev) {
    var it = this.find(ev.key);
    if (!it) return;
    if (ev.size > 0) it.size = ev.size;
    if (ev.remoteSize > 0) it.remoteSize = ev.remoteSize;
    this.updateOne(ev.key);
  };

  ExpandHubRender.prototype.startDownload = function (key) {
    var self = this;
    var it = this.find(key);
    if (!it) return;
    var st = (it.task && it.task.status) || "";
    if (st === "downloading" || st === "queued" || st === "installing") { toast("正在下载中，请稍候"); return; }
    it._dlStartAt = Date.now();
    it.task = { status: "queued", progress: 0, downloaded: 0, total: it.size || 0, speedBps: 0, error: "" };
    this.updateOne(key);
    this.touchPending(8000);
    call("expand.download", { key: key }).then(function () {
      // Ensure state sync even if events are delayed.
      setTimeout(function () { self.load(false); }, 350);
    }).catch(function (e) {
      it._dlStartAt = 0;
      it.task = { status: "error", progress: 0, downloaded: 0, total: 0, speedBps: 0, error: (e && e.message) || "下载失败" };
      self.updateOne(key);
      toast(it.task.error);
    });
  };

  ExpandHubRender.prototype.uninstallOne = function (key) {
    var self = this;
    var it = this.find(key);
    if (!it) return;
    function doIt() {
      // Optimistic local refresh so the card never gets stuck showing "已安装/打开拓展".
      it.installed = false;
      it.localVersion = "";
      it.canOpen = false;
      it.updateAvailable = false;
      it.task = { status: "idle", progress: 0, downloaded: 0, total: 0, speedBps: 0, error: "" };
      it._dlStartAt = 0;
      self.renderCards();
      self.touchPending(5000);
      call("expand.uninstall", { key: key }).then(function () {
        toast("已卸载拓展「" + (it.title || "") + "」");
        self.load(false);
        try { YMUpdateDots.refreshExpands(); } catch (_) {}
      }).catch(function (e) {
        toast("卸载失败：" + ((e && e.message) || e));
        self.load(false);
      });
    }
    var label = it.title || "该拓展";
    if (typeof confirmDlg === "function") confirmDlg({ title: "卸载拓展？", body: "将从本地删除「" + label + "」的拓展包文件。", okText: "卸载" }).then(function (ok) { if (ok) doIt(); });
    else doIt();
  };

  function expFitTitle(s) {
    s = String(s || "拓展");
    var w = 0, out = "", total = 0;
    for (var i = 0; i < s.length; i++) {
      var cw = s.charCodeAt(i) < 128 ? 0.56 : 1;
      total += cw;
      if (w + cw <= 4.05) { w += cw; out += s[i]; }
    }
    return total > w + 0.01 ? (out + "…") : s;
  }
  function expSig(it) {
    var st = (it.task && it.task.status) || "idle";
    var grp = (isBusyStatus(st) || st === "error") ? st : (it.installed ? (it.updateAvailable ? "upd" : "inst") : "none");
    return [grp, it.title || "", it.version || "", it.localVersion || "", Number(it.size || 0), String(it.desc || "").slice(0, 50)].join("|");
  }
  function expProgLabel(it) {
    var st = (it.task && it.task.status) || "";
    var pct = it.task && typeof it.task.progress === "number" ? Math.max(0, Math.min(100, Number(it.task.progress))) : 0;
    if (st === "installing") pct = 98;
    else if (st === "queued") pct = 3;
    return st === "installing" ? "正在安装…" : (st === "queued" ? "排队下载中…" : (st === "paused" ? "已暂停 · " + pct.toFixed(1) + "%" : (st === "error" ? "下载失败" : pct.toFixed(1) + "%")));
  }
  function patchExpProg(card, it) {
    var st = (it.task && it.task.status) || "idle";
    if (card.getAttribute("data-st") !== st) return false;
    if (st !== "downloading" && st !== "paused" && st !== "queued" && st !== "installing") return false;
    var fill = card.querySelector(".exp-bar-fill");
    var lbl = card.querySelector(".exp-prog-label");
    if (!fill || !lbl) return false;
    var pct = it.task && typeof it.task.progress === "number" ? Math.max(0, Math.min(100, Number(it.task.progress))) : 0;
    if (st === "installing") pct = 98; else if (st === "queued") pct = 3;
    fill.style.width = pct + "%";
    lbl.textContent = expProgLabel(it);
    var spdEl = card.querySelector(".exp-prog-spd");
    if (spdEl) { var spd = (st === "downloading" && it.task.speedBps > 0) ? (" · " + fmtBytes(it.task.speedBps) + "/s") : ""; if (spdEl.textContent !== spd) spdEl.textContent = spd; }
    return true;
  }

  ExpandHubRender.prototype.updateOne = function (key) {
    if (!this.gridEl || !document.contains(this.gridEl)) return;
    var card = this.gridEl.querySelector('[data-exp-key="' + key + '"]');
    var it = this.find(key);
    if (!it) return;
    var matchKw = !this.kw || (String((it.title || "") + " " + (it.desc || "")).toLowerCase().indexOf(this.kw) >= 0);
    if (!matchKw) { if (card) { card.parentNode.removeChild(card); this.renderCards(); } return; }
    if (!card) { this.renderCards(); return; }
    if (patchExpProg(card, it)) return;
    var sig = expSig(it);
    if (card.__expSig === sig) return;
    var tmp = document.createElement("div");
    tmp.innerHTML = this.cardHtml(it);
    var newNode = tmp.firstElementChild;
    if (newNode) { newNode.style.animation = "none"; newNode.classList.add("exp-no-anim"); newNode.__expSig = sig; }
    card.replaceWith(newNode);
    this.updateSummary();
    this.syncDots();
  };

  ExpandHubRender.prototype.updateSummary = function () {
    if (!this.summaryEl) return;
    var n = this.items.length, inst = 0, upd = 0;
    this.items.forEach(function (it) { if (it.installed) inst++; if (it.updateAvailable) upd++; });
    var t1 = "共 " + n + " 个拓展 · 本地已下载 " + inst + " 个";
    if (this.summaryEl.textContent !== t1) this.summaryEl.textContent = t1;
    if (this.warnEl) { var t2 = upd > 0 ? (upd + " 个可更新") : ""; if (this.warnEl.textContent !== t2) this.warnEl.textContent = t2; }
  };

  ExpandHubRender.prototype.renderCards = function () {
    var self = this;
    if (!this.gridEl) return;
    this.gridEl.classList.toggle("list", this.viewMode === "list");
    var items = this.items.filter(function (it) {
      if (!self.kw) return true;
      return (String(it.title || "") + " " + (it.desc || "")).toLowerCase().indexOf(self.kw) >= 0;
    });
    this.updateSummary();
    if (!items.length) {
      var msg = self.kw ? "没有匹配的拓展" : "当前暂无在线拓展";
      var em = this.gridEl.querySelector(".exp-empty");
      if (!em || em.textContent !== msg || this.gridEl.children.length > 1) this.gridEl.innerHTML = '<div class="exp-empty">' + msg + "</div>";
      this.syncDots();
      return;
    }
    var existing = {};
    Array.prototype.slice.call(this.gridEl.children).forEach(function (n) {
      var k = n.getAttribute && n.getAttribute("data-exp-key");
      if (k) existing[k] = n;
    });
    var desired = [];
    items.forEach(function (it) {
      var key = String(it.key);
      var sig = expSig(it);
      var node = existing[key];
      if (node) delete existing[key];
      if (!node) {
        var tmp = document.createElement("div");
        tmp.innerHTML = self.cardHtml(it);
        node = tmp.firstElementChild;
        node.__expSig = sig;
      } else if (!patchExpProg(node, it)) {
        if (node.__expSig !== sig) {
          var tmp2 = document.createElement("div");
          tmp2.innerHTML = self.cardHtml(it);
          var nn = tmp2.firstElementChild;
          nn.style.animation = "none"; nn.classList.add("exp-no-anim"); nn.__expSig = sig;
          node.replaceWith(nn);
          node = nn;
        }
      }
      desired.push(node);
    });
    Array.prototype.slice.call(this.gridEl.children).forEach(function (n) {
      if (desired.indexOf(n) < 0) { try { n.remove(); } catch (_) {} }
    });
    for (var i = 0; i < desired.length; i++) {
      if (this.gridEl.children[i] !== desired[i]) this.gridEl.insertBefore(desired[i], this.gridEl.children[i] || null);
    }
    this.syncDots();
  };

  ExpandHubRender.prototype.onCardClick = function (key) {
    var it = this.find(key);
    if (!it) return;
    var st = (it.task && it.task.status) || "";
    if (isBusyStatus(st)) { toast("拓展包正在下载/处理中，请稍候"); return; }
    if (!it.installed) { this.startDownload(key); return; }
    if (it.updateAvailable) { toast("正在更新「" + (it.title || "") + "」到 v" + it.version + "…"); this.startDownload(key); return; }
    if (it.canOpen || it.installed) ExpandRuntime.open(key);
    else toast("拓展包未就绪，请尝试重新下载");
  };

  ExpandHubRender.prototype.cardHtml = function (it) {
    var st = (it.task && it.task.status) || "idle";
    var busy = isBusyStatus(st);
    var EXP_PALETTE = ["#f59e0b", "#7c5cff", "#22c55e", "#3b82f6", "#ec4899", "#14b8a6"];
    var hIdx = /^\d/.test(it.title || "") ? 0 : 2;
    for (var ci = 0; ci < (it.title || "").length; ci++) hIdx = (hIdx + (it.title || "").charCodeAt(ci)) % EXP_PALETTE.length;
    if (/^\d/.test(it.title || "")) hIdx = 0;
    var color = EXP_PALETTE[hIdx];
    var hasIcon = typeof it.icon === "string" && (it.icon.indexOf("http") === 0 || it.icon.indexOf("data:") === 0 || it.icon.indexOf("/") === 0);
    var tileHtml = hasIcon
      ? '<img src="' + esc(it.icon) + '" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:inherit" onerror="this.style.display=none">'
      : esc((it.title || "拓").slice(0, 1));
    var titleFull = String(it.title || "拓展");

    var tail = "";
    if (busy || st === "error") {
      var pct = it.task && typeof it.task.progress === "number" ? Math.max(0, Math.min(100, Number(it.task.progress))) : 0;
      if (st === "installing") pct = 98;
      else if (st === "queued") pct = 3;
      var spd = (st === "downloading" && it.task.speedBps > 0) ? fmtBytes(it.task.speedBps) + "/s" : "";
      var btns = "";
      if (st === "downloading") btns = '<button type="button" class="exp-prog-btn" data-eact="pause">暂停</button><button type="button" class="exp-prog-btn muted" data-eact="cancel">取消</button>';
      else if (st === "paused") btns = '<button type="button" class="exp-prog-btn" data-eact="resume">继续</button><button type="button" class="exp-prog-btn muted" data-eact="cancel">取消</button>';
      else if (st === "error") btns = '<button type="button" class="exp-prog-btn" data-eact="download">重试</button>';
      tail = '<div class="exp-prog-wrap"><div class="ph-v2-prog-top"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><b class="exp-prog-label">' + esc(expProgLabel(it)) + '</b><span class="exp-prog-spd">' + (spd ? " · " + esc(spd) : "") + '</span></span><div class="ph-v2-prog-btns">' + btns + '</div></div>' +
        '<div class="exp-bar-track"><div class="exp-bar-fill' + ((st === "queued" || st === "installing") ? " indet" : "") + '" style="width:' + pct + '%"></div></div></div>';
    } else {
      var statusTxt = it.updateAvailable && it.installed
        ? ('<span class="ph-v2-sdot" style="background:#e69a18"></span><span style="color:#d98218">可更新 v' + esc(it.version) + '</span>')
        : (it.installed
          ? ('<span class="ph-v2-sdot on"></span><span>已安装 v' + esc(it.localVersion || it.version) + '</span>')
          : ('<span class="ph-v2-sdot"></span><span>未下载</span>'));
      var chip = !it.installed
        ? '<button type="button" class="exp-mini-chip" data-eact="download">下载</button>'
        : (it.updateAvailable
          ? '<button type="button" class="exp-mini-chip warn" data-eact="update">更新</button>'
          : '<button type="button" class="exp-mini-chip" data-eact="open">打开</button>');
      tail = '<div class="exp-foot-v2"><div class="exp-foot-status">' + statusTxt + '</div>' + chip + '</div>';
    }

    return '<div class="exp-card exp-card-v2' + (busy ? " is-busy" : "") + '" data-exp-key="' + esc(it.key) + '" data-st="' + esc(st) + '" role="button" tabindex="0" aria-label="' + esc(titleFull) + '" title="' + esc(titleFull) + '">' +
      '<div class="exp-card-top"><div class="exp-tile-wrap"><div class="exp-tile" style="background:' + color + '">' + tileHtml + '</div>' +
        ((it.updateAvailable && !busy) ? '<i class="exp-card-dot" title="有新版可更新"></i>' : '') + '</div>' +
        '<div class="exp-card-head"><div class="exp-card-title">' + esc(expFitTitle(titleFull)) + '</div></div>' +
        '<button type="button" class="exp-more-btn" data-eact="itemMenu" aria-label="更多操作" title="更多操作（长按卡片也可）"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.85"/><circle cx="12" cy="12" r="1.85"/><circle cx="12" cy="19" r="1.85"/></svg></button>' +
      '</div>' +
      '<div class="exp-subline"><span>v' + esc(it.version || "1.0.0") + '</span><span style="opacity:.4">·</span><span>' + esc(fmtBytes(it.size || 0)) + '</span></div>' +
      '<div class="exp-card-desc" title="' + esc(it.desc || "") + '">' + esc(it.desc || "HTML + CSS + JS 全屏拓展") + '</div>' +
      tail + '</div>';
  };

  ExpandHubRender.prototype.openMainMenu = function (anchor) {
    if (!anchor) return;
    var self = this;
    var hasUpd = false;
    this.items.forEach(function (it) { if (it.updateAvailable) hasUpd = true; });
    var items = [
      { label: "导入拓展", icon: "import", onClick: function () { self.importLocal(); } },
      { label: "导出拓展", icon: "export", onClick: function () { self.openExportDialog(); } },
      { label: "刷新列表", icon: "refresh", onClick: function () { toast("正在刷新列表…"); self.load(true, true).catch(function () {}); } },
      { label: "检查更新", icon: "check", dot: hasUpd, onClick: function () {
        toast("正在检查更新…");
        call("expand.updates", {}).then(function () { return self.load(true, false); }).then(function () { toast("检查更新完成"); }).catch(function () { self.load(true, false).catch(function () {}); });
      } }
    ];
    if (window.YMHubMenu) window.YMHubMenu.open(anchor, items);
  };

  ExpandHubRender.prototype.openItemMenu = function (anchorOrPoint, key) {
    var it = this.find(key);
    if (!it) return;
    var self = this;
    var items = [];
    if (it.installed) {
      items.push({ label: "导出拓展", icon: "export", onClick: function () { self.exportKeys([key]); } });
      items.push({ label: "卸载拓展", icon: "trash", danger: true, onClick: function () { self.uninstallOne(key); } });
      items.push({ sep: true });
      if (it.updateAvailable) items.push({ label: "更新到 v" + it.version, icon: "download", onClick: function () { self.startDownload(key); } });
      else items.push({ label: "打开拓展", icon: "open", onClick: function () { self.tryOpen(key); } });
    } else {
      items.push({ label: "下载拓展", icon: "download", onClick: function () { self.startDownload(key); } });
      items.push({ label: "导入本地拓展包", icon: "import", onClick: function () { self.importLocal(); } });
    }
    if (window.YMHubMenu) window.YMHubMenu.open(anchorOrPoint, items);
  };

  ExpandHubRender.prototype.exportKeys = function (keys) {
    if (!keys || !keys.length) { toast("请选择要导出的拓展"); return; }
    var timer = null;
    var unSub = watchEvent("expandExported", function (ev) {
      clearTimeout(timer); unSub();
      handleExportEvent(ev);
    });
    timer = setTimeout(unSub, 120000);
    call("device.exportExpandZip", { keys: keys }).catch(function (e) {
      clearTimeout(timer); unSub();
      toast("导出失败：" + ((e && e.message) || e));
    });
  };
  function handleExportEvent(ev) {
    if (!ev) return;
    if (ev.cancelled) { toast("已取消导出"); return; }
    if (ev.error) { toast("导出失败：" + ev.error); return; }
    if (ev.ok) toast(ev.path ? ("拓展包已导出到 " + ev.path) : "拓展包已导出");
  }

  ExpandHubRender.prototype.openExportDialog = function () {
    var self = this;
    var installed = this.items.filter(function (it) { return it.installed; });
    if (!installed.length) { toast("当前还没有已下载到本地的拓展，请先下载"); return; }
    var selected = {};
    var html = '<div style="display:flex;gap:8px;margin-bottom:8px;align-items:center">' +
      '<button type="button" class="exp-btn sm" id="exp-sel-all">全选</button>' +
      '<button type="button" class="exp-btn sm" id="exp-sel-none">清空选择</button>' +
      '<span style="flex:1"></span><span style="font-size:12px;color:var(--text2)" id="exp-sel-cnt">已选 0 项</span></div>' +
      '<div class="exp-sel-list" id="exp-sel-list"></div>' +
      '<div style="display:flex;gap:10px;margin-top:14px">' +
      '<button type="button" class="exp-btn primary block" id="exp-export-sel">导出所选</button>' +
      '<button type="button" class="exp-btn block" id="exp-export-all">导出全部</button></div>';
    var sh = openSheetSafe("导出拓展", html);
    function qs(sel) { return document.querySelector(sel); }
    var listBox = qs("#exp-sel-list");
    function drawList() {
      listBox.innerHTML = installed.map(function (it) {
        var on = !!selected[it.key];
        return '<div class="exp-exp-item" data-exp-sel="' + esc(it.key) + '"><span class="exp-check' + (on ? " on" : "") + '"></span>' +
          '<div style="flex:1;min-width:0"><div style="font-size:13px;font-weight:700">' + esc(it.title) + '</div><div style="font-size:11px;color:var(--text2);margin-top:2px">v' + esc(it.localVersion || it.version) + ' · ' + esc(fmtBytes(it.installedSize || it.size)) + '</div></div></div>';
      }).join("");
      var n = Object.keys(selected).length;
      var c = qs("#exp-sel-cnt"); if (c) c.textContent = "已选 " + n + " 项";
    }
    drawList();
    listBox.onclick = function (e) {
      var row = e.target.closest("[data-exp-sel]");
      if (!row) return;
      var k = row.getAttribute("data-exp-sel");
      if (selected[k]) delete selected[k]; else selected[k] = true;
      drawList();
    };
    qs("#exp-sel-all").onclick = function () { installed.forEach(function (it) { selected[it.key] = true; }); drawList(); };
    qs("#exp-sel-none").onclick = function () { selected = {}; drawList(); };
    qs("#exp-export-sel").onclick = function () {
      var ks = Object.keys(selected);
      if (!ks.length) { toast("请先勾选要导出的拓展"); return; }
      self.exportKeys(ks);
      if (sh && sh.close) sh.close();
    };
    qs("#exp-export-all").onclick = function () {
      self.exportKeys(installed.map(function (it) { return it.key; }));
      if (sh && sh.close) sh.close();
    };
  };

  ExpandHubRender.prototype.importLocal = function () {
    var self = this;
    var timer = null;
    var unSub = watchEvent("expandImported", function (ev) {
      clearTimeout(timer); unSub();
      if (ev && ev.cancelled) { toast("已取消导入"); return; }
      if (ev && ev.error) { toast("导入拓展失败：" + ev.error); return; }
      if (ev && ev.ok) {
        toast("已导入拓展「" + (ev.title || "本地拓展") + "」");
        self.touchPending();
        self.load(true);
      }
    });
    timer = setTimeout(unSub, 120000);
    call("device.pickExpandZip", {}).catch(function (e) {
      clearTimeout(timer); unSub();
      toast("无法打开文件选择器：" + ((e && e.message) || e));
    });
  };

  // Global download/meta/list-changed routing to mounted expand hubs
  Events.on("expandDownload", function (ev) {
    if (!ev || !ev.key) return;
    pruneHubs();
    hubInstances.forEach(function (h) { try { h.applyTask(ev); } catch (_) {} });
  });
  Events.on("expandMeta", function (ev) {
    if (!ev || !ev.key) return;
    pruneHubs();
    hubInstances.forEach(function (h) { try { h.applyMeta(ev); } catch (_) {} });
  });
  var _lcTimer = null;
  Events.on("expandListChanged", function () {
    clearTimeout(_lcTimer);
    _lcTimer = setTimeout(function () {
      pruneHubs();
      hubInstances.forEach(function (h) { try { h.touchPending(1200); h.load(false); } catch (_) {} });
      try { YMUpdateDots.refreshExpands(); } catch (_) {}
    }, 180);
  });

  window.ExpandHub = {
    renderInto: function (container, opts) {
      if (container.__expHub) return container.__expHub;
      return new ExpandHubRender(container, opts);
    }
  };

  // ---------------- Full-screen Expand Runtime ----------------
  function buildShim(key, title, version, hasService) {
    var meta = JSON.stringify({ key: key, title: title, version: version, hasService: !!hasService });
    var code = `
(function(){
if(window.__YM_EXP_READY__)return;window.__YM_EXP_READY__=true;
var META=__META__;
window.__YM_EXP_META__=META;
var seq=1,pending={},pushDepth=0,nativeFetch=(window.fetch?window.fetch.bind(window):null);
window.__YM_EXP_NATIVE_FETCH__=nativeFetch;
function rpc(action,payload){return new Promise(function(res,rej){var id="r"+(seq++)+"_"+Date.now();pending[id]={res:res,rej:rej};try{window.parent.postMessage({__ymExpRpc:true,id:id,action:action,payload:payload||{}},"*");}catch(e){delete pending[id];rej(e);}});}
window.addEventListener("message",function(e){var d=e.data;if(d&&d.__ymExpRpcRes&&pending[d.id]){var p=pending[d.id];delete pending[d.id];if(d.ok)p.res(d.data);else p.rej(new Error(d.error||"调用失败"));}});
function b64ToU8(b64){var bin=atob(b64||""),arr=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);return arr;}
function u8ToB64(u8){var s="";for(var i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s);}
function strU8(s){if(window.TextEncoder)return new TextEncoder().encode(String(s));var b=unescape(encodeURIComponent(String(s))),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;}
function decU8(u){if(window.TextDecoder)return new TextDecoder("utf-8").decode(u);var s="";for(var i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);return decodeURIComponent(escape(s));}
window.UmExpand={
 key:META.key,title:META.title,version:META.version,platform:__PLATFORM__,hasService:!!META.hasService,
 call:function(method,params){return rpc("call",{method:method,params:params||{}});},
 api:function(method,params){return rpc("call",{method:method,params:params||{}});},
 ui:function(cmd,params){return rpc("uiApi",{cmd:cmd,params:params||{}});},
 http:function(opts){return rpc("http",opts||{});},
 service:function(opts){return rpc("serviceHttp",opts||{});},
 readAsset:function(path){return rpc("asset",{path:path});},
 close:function(){try{window.parent.__ymExpandClose();}catch(_){}},
 back:function(){return window.__ymExpGoBack();}
};
window.UMExpand=window.UmExpand;
function baseOrigin(){try{if(/^https?:$/.test(location.protocol)&&location.origin&&location.origin!=="null")return location.origin;}catch(_){}return "http://127.0.0.1";}
function absUrl(u){try{return new URL(u,baseOrigin()+"/").href;}catch(_){return String(u||"");}}
function isServiceUrl(raw,url){
 if(!META.hasService)return false;
 var s=String(raw||"");
 if(/^(\\.\\/|\\/)*(api)(\\/|\\?|$)/i.test(s))return true;
 try{
  var pu=new URL(url);
  if(/^(127\\.0\\.0\\.1|localhost)$/.test(pu.hostname)){
   var p=pu.pathname||"/";
   if(p==="/api"||p.indexOf("/api/")===0)return true;
   if(pu.origin!==baseOrigin()&&pu.protocol==="http:")return true;
  }
 }catch(_){}
 return false;
}
function headersObj(h){var o={};if(!h)return o;if(typeof h.forEach==="function"){h.forEach(function(v,k){o[k]=v;});}else if(Object.prototype.toString.call(h)==="[object Object]"){for(var k in h)if(Object.prototype.hasOwnProperty.call(h,k))o[k]=h[k];}return o;}
function bodyPayload(body,hdrs){
 return new Promise(function(res){
  if(body==null){res({bodyBase64:""});return;}
  try{
   if(body instanceof URLSearchParams){if(!hdrs["Content-Type"]&&!hdrs["content-type"])hdrs["Content-Type"]="application/x-www-form-urlencoded;charset=UTF-8";res({bodyBase64:u8ToB64(strU8(body.toString()))});return;}
   if(typeof FormData!=="undefined"&&body instanceof FormData){
    var bd="----UmExpBoundary"+Math.random().toString(36).slice(2);var parts=[];
    hdrs["Content-Type"]="multipart/form-data; boundary="+bd;
    var entries=[];
    if(typeof body.entries==="function"){try{entries=Array.from(body.entries());}catch(_){entries=[];}}
    if(!entries.length&&typeof body.forEach==="function"){body.forEach(function(v,k){entries.push([k,v]);});}
    var chain=Promise.resolve();
    var bufs=[];
    entries.forEach(function(en){
     chain=chain.then(function(){
      var k=en[0],v=en[1];
      var pre=strU8("--"+bd+"\\r\\nContent-Disposition: form-data; name=\\""+String(k).replace(/"/g,"%22")+"\\"");
      if(typeof Blob!=="undefined"&&v instanceof Blob){
       return v.arrayBuffer().then(function(ab){var fn=v.name||"blob";var hdr2=strU8("; filename=\\""+fn+"\\"\\r\\nContent-Type: "+(v.type||"application/octet-stream")+"\\r\\n\\r\\n");bufs.push(concatU8([pre,hdr2,new Uint8Array(ab),strU8("\\r\\n")]));});
      }
      bufs.push(concatU8([pre,strU8("\\r\\n\\r\\n"),strU8(String(v)),strU8("\\r\\n")]));return Promise.resolve();
     });
    });
    chain.then(function(){bufs.push(strU8("--"+bd+"--\\r\\n"));var all=concatU8(bufs);res({bodyBase64:u8ToB64(all)});}).catch(function(){res({bodyBase64:""});});
    return;
   }
   if(typeof Blob!=="undefined"&&body instanceof Blob){body.arrayBuffer().then(function(ab){res({bodyBase64:u8ToB64(new Uint8Array(ab))});},function(){res({bodyBase64:""});});return;}
   if(body instanceof ArrayBuffer){res({bodyBase64:u8ToB64(new Uint8Array(body))});return;}
   if(ArrayBuffer.isView(body)){res({bodyBase64:u8ToB64(new Uint8Array(body.buffer,body.byteOffset,body.byteLength))});return;}
   res({bodyBase64:u8ToB64(strU8(String(body)))});
  }catch(_){res({bodyBase64:""});}
 });
}
function concatU8(list){var n=0,i;for(i=0;i<list.length;i++)if(list[i])n+=list[i].length;var out=new Uint8Array(n),o=0;for(i=0;i<list.length;i++)if(list[i]){out.set(list[i],o);o+=list[i].length;}return out;}
function makeRespBytes(u8,status,headers,finalUrl){
 var resp;
 try{resp=new Response(u8,{status:status||200,headers:headers||{}});}catch(_){return {status:status||200,ok:(status||200)<300,headers:new Headers(headers||{}),text:function(){return Promise.resolve(decU8(u8));},json:function(){return Promise.resolve(JSON.parse(decU8(u8)));}};}
 try{Object.defineProperty(resp,"url",{value:finalUrl||""});}catch(_){}
 return resp;
}
window.fetch=function(input,init){
 init=init||{};
 var raw=(typeof input==="string"||input instanceof URL)?String(input):(input&&input.url?input.url:String(input));
 var url=absUrl(raw);
 var isHttp=/^https?:\\/\\//i.test(url);
 var localProxy=(location.origin&&url.indexOf(location.origin)===0)||/^http:\\/\\/127\\.0\\.0\\.1:\\d+\\//.test(url)&&url.indexOf(baseOrigin())===0;
 var hdrs=headersObj(init.headers||(typeof input!=="string"&&input&&input.headers?input.headers:null));
 var method=String(init.method||(typeof input!=="string"&&input&&input.method?input.method:"GET")).toUpperCase();
 var svcUrl=isServiceUrl(raw,url);
 if(svcUrl){
  return bodyPayload(init.body, hdrs).then(function(bp){
   var pu;try{pu=new URL(url);}catch(_){pu=null;}
   var path=pu?pu.pathname+pu.search:String(raw);
   return rpc("serviceHttp",{path:path,method:method,headers:hdrs,bodyBase64:bp.bodyBase64||"",timeoutMs:init.timeout||95000});
  }).then(function(r){
   return makeRespBytes(b64ToU8(r.base64||r.bodyBase64||""),r.status||200,r.headers||{},url);
  });
 }
 if(isHttp&&!localProxy){
  var bodyP=(init.body!==undefined)?Promise.resolve(init.body):((typeof Request!=="undefined"&&input instanceof Request)?input.clone().arrayBuffer():Promise.resolve(null));
  return bodyP.then(function(b){return bodyPayload(b,hdrs);}).then(function(bp){
   return rpc("http",{url:url,method:method,headers:hdrs,bodyBase64:bp.bodyBase64||"",redirect:init.redirect||"follow",timeoutMs:init.timeout||25000});
  }).then(function(r){
   return makeRespBytes(b64ToU8(r.base64||""),r.status||200,r.headers||{},r.finalUrl||url);
  });
 }
 if(nativeFetch){
  return nativeFetch(url,Object.assign({},init,{headers:hdrs,method:method})).then(function(res){
   if(res.status===404&&localProxy)return fallbackAsset(url,res);
   return res;
  },function(){return fallbackAsset(url,null);});
 }
 return fallbackAsset(url,null);
 function fallbackAsset(u,orig){
  if(!localProxy||/^https?:\\/\\//i.test(u)){if(orig)return Promise.resolve(orig);return Promise.reject(new Error("NetworkError"));}
  var path=u.replace(/^https?:\\/\\/[^/]+\\//,"");
  return rpc("asset",{path:path}).then(function(r){
   var ct=r.mime||"application/octet-stream";
   var bytes=r.text!==undefined&&r.text!==null?strU8(r.text):b64ToU8(r.base64||"");
   return makeRespBytes(bytes,200,{"Content-Type":ct},u);
  }).catch(function(){if(orig)return orig;return makeRespBytes(strU8('{"error":"not found"}'),404,{"Content-Type":"application/json"},u);});
 }
};
var NativeXHR=window.XMLHttpRequest;
function BridgedXHR(){this._xhr=new NativeXHR();this._headers={};this.readyState=0;this.status=0;this.statusText="";this.responseText="";this.response=null;this.responseType="";this.timeout=0;this._listeners={};this._aborted=false;this.withCredentials=false;}
BridgedXHR.prototype.open=function(m,u){this._m=m;this._raw=String(u);this._u=absUrl(u);this.readyState=1;this.status=0;this._fire("readystatechange");};
BridgedXHR.prototype.setRequestHeader=function(k,v){this._headers[k]=v;};
BridgedXHR.prototype.addEventListener=function(t,f){(this._listeners[t]=this._listeners[t]||[]).push(f);};
BridgedXHR.prototype.removeEventListener=function(t,f){var a=this._listeners[t]||[];var i=a.indexOf(f);if(i>=0)a.splice(i,1);};
BridgedXHR.prototype._fire=function(t){var ev={type:t,target:this};if(this["on"+t])try{this["on"+t](ev);}catch(_){} (this._listeners[t]||[]).forEach(function(f){try{f(ev);}catch(_){}});};
BridgedXHR.prototype.getResponseHeader=function(k){var h=this._respH||{};return h[k.toLowerCase()]!=null?h[k.toLowerCase()]:null;};
BridgedXHR.prototype.getAllResponseHeaders=function(){var h=this._respH||{};return Object.keys(h).map(function(k){return k+": "+h[k];}).join("\\r\\n");};
BridgedXHR.prototype.abort=function(){this._aborted=true;try{this._xhr.abort();}catch(_){}this._fire("abort");};
BridgedXHR.prototype._finish=function(status,bytes,hdrs,finalUrl){
 if(this._aborted)return;
 this.status=status||0;this._respH=hdrs||{};this.statusText="";
 var rt=this.responseType;
 if(rt==="arraybuffer"){this.response=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);this.responseText="";}
 else if(rt==="blob"){this.response=new Blob([bytes]);this.responseText="";}
 else{var txt=decU8(bytes);this.responseText=txt;this.response=rt==="json"?(()=>{try{return JSON.parse(txt);}catch(_){return null;}})():txt;}
 this.readyState=4;this._fire("readystatechange");this._fire("load");this._fire("loadend");
};
BridgedXHR.prototype.send=function(body){
 var self=this;
 var svcUrl=isServiceUrl(this._raw||"",this._u||"");
 var isHttp=/^https?:\\/\\//i.test(this._u||"");
 var local=this._u&&location.origin&&this._u.indexOf(location.origin)===0;
 if(svcUrl||(isHttp&&!local)){
  bodyPayload(body,this._headers).then(function(bp){
   var opts={method:self._m||"GET",headers:self._headers,bodyBase64:bp.bodyBase64||"",timeoutMs:self.timeout||95000};
   var action="http";
   if(svcUrl){var pu=new URL(self._u);opts.path=pu.pathname+pu.search;opts.method=opts.method;opts.timeoutMs=self.timeout||95000;action="serviceHttp";}
   else{opts.url=self._u;opts.redirect="follow";}
   rpc(action,opts).then(function(r){
    var b=r.base64?b64ToU8(r.base64):(r.bodyBase64?b64ToU8(r.bodyBase64):strU8(r.body||""));
    self._finish(r.status||200,b,r.headers||{},r.finalUrl||self._u);
   },function(){self._fail();});
  });
  return;
 }
 var o=this,x=this._xhr;
 x.open(this._m||"GET",this._u,true);
 for(var k in this._headers)try{x.setRequestHeader(k,this._headers[k]);}catch(_){}
 if(this.responseType)x.responseType=this.responseType;
 x.onreadystatechange=function(){self.readyState=x.readyState;self.status=x.status;self.statusText=x.statusText;self._respH={};try{self.responseText=x.responseText;}catch(_){}self.response=x.response;self._fire("readystatechange");};
 x.onload=function(){self._fire("load");self._fire("loadend");};
 x.onerror=function(){self._fire("error");self._fire("loadend");};
 x.send(body);
};
BridgedXHR.prototype._fail=function(){if(this._aborted)return;this.status=0;this.readyState=4;this._fire("readystatechange");this._fire("error");this._fire("loadend");};
window.XMLHttpRequest=BridgedXHR;
var origPush=history.pushState?history.pushState.bind(history):null;
if(origPush){history.pushState=function(){pushDepth++;return origPush.apply(null,arguments);};}
window.addEventListener("popstate",function(){if(pushDepth>0)pushDepth--;});
window.__ymExpGoBack=function(){
 try{if(typeof window.ExpandOnBack==="function"&&window.ExpandOnBack())return true;}catch(_){}
 try{if(pushDepth>0){history.back();return true;}if(location.hash&&location.hash.length>1&&window.__ymHashBase){location.hash=window.__ymHashBase;return true;}}catch(_){}
 try{var m=document.querySelector(".modal.show,.modal.open,.modal.active,[class*=modal][style*=block]");if(m){var cb=m.querySelector(".close,.modal-close,[data-dismiss=modal],[class*=close]");if(cb){cb.click();return true;}}}catch(_){}
 return false;
};
try{window.addEventListener("keydown",function(e){if(e.key==="Escape"){e.preventDefault();e.stopPropagation();try{window.parent.__ymExpandEsc();}catch(_){window.parent.postMessage({__ymExpEsc:true},"*");}}},true);}catch(_){}
try{document.addEventListener("click",function(e){var a=e.target&&e.target.closest?e.target.closest("a[target=_blank]"):null;if(a){var h=a.getAttribute("href");if(h&&/^https?:/i.test(h)){e.preventDefault();window.UmExpand.call("device.openExternal",{url:h}).catch(function(){});}}},true);}catch(_){}
})();`;
    code = code.replace("__META__", meta).replace("__PLATFORM__", JSON.stringify(isDesktop() ? "windows" : "android"));
    return "<script id=\"__ym-expand-bridge\">\n" + code + "\n</script>";
  }

  var ExpandRuntime = (function () {
    var overlay = null, iframe = null, headEl = null, safeSpace = null, barEl = null, currentKey = "", loadCount = 0, opening = false;
    var prevSys = { light: false, background: "#ffffff" };
    window.__ymExpandClose = function () { ExpandRuntime.close(); };
    window.__ymExpandEsc = function () { ExpandRuntime.handleBack(); };

    function parseRgb(c) {
      var m = String(c || "").match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
      if (!m) return null;
      var a = m[4] == null ? 1 : parseFloat(m[4]);
      if (a === 0) return null;
      return { r: parseInt(m[1], 10), g: parseInt(m[2], 10), b: parseInt(m[3], 10) };
    }
    function rgbHex(o) {
      function h(n) { return ("0" + Math.max(0, Math.min(255, n)).toString(16)).slice(-2); }
      return "#" + h(o.r) + h(o.g) + h(o.b);
    }
    function luminance(o) { return (0.299 * o.r + 0.587 * o.g + 0.114 * o.b) / 255; }

    function setTopBarTheme(bgCss, rgb) {
      if (!headEl || !barEl) return;
      var light = luminance(rgb) > 0.62;
      headEl.style.background = bgCss;
      if (overlay) overlay.style.background = bgCss;
      barEl.style.color = light ? "#20232d" : "#ffffff";
      headEl.querySelectorAll(".ym-exp-ctrl").forEach(function (b) {
        b.style.background = light ? "rgba(0,0,0,0.07)" : "rgba(255,255,255,0.16)";
      });
      try { if (!isDesktop()) call("device.systemBars", { light: light, background: rgbHex(rgb) }).catch(function () {}); } catch (_) {}
    }

    function sampleIframeTheme() {
      if (!iframe || !headEl) return;
      try {
        var doc = iframe.contentDocument;
        if (!doc) return;
        var candidates = [];
        if (doc.body) { candidates.push(getComputedStyle(doc.body).backgroundColor, doc.body.style.backgroundColor); }
        if (doc.documentElement) candidates.push(getComputedStyle(doc.documentElement).backgroundColor);
        var rgb = null;
        for (var i = 0; i < candidates.length; i++) { var c = parseRgb(candidates[i]); if (c) { rgb = c; break; } }
        if (rgb) {
          setTopBarTheme(rgbHex(rgb), rgb);
          try { iframe.style.background = rgbHex(rgb); } catch (_) {}
        }
      } catch (_) {}
    }

    function currentSafeTopPx() {
      if (isDesktop()) return 0;
      var v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--safe-t")) || 0;
      return v > 0 ? v : 28;
    }

    function applySafeTop(px) {
      if (safeSpace) safeSpace.style.height = Math.max(0, Number(px) || 0) + "px";
    }

    window.addEventListener("message", function (e) {
      var d = e.data;
      if (!d) return;
      if (d.__ymExpEsc) { ExpandRuntime.handleBack(); return; }
      if (!d.__ymExpRpc || !iframe || e.source !== iframe.contentWindow) return;
      var replyId = d.id;
      function reply(ok, data, err) {
        try { iframe.contentWindow.postMessage({ __ymExpRpcRes: true, id: replyId, ok: ok, data: data, error: err || "" }, "*"); } catch (_) {}
      }
      if (d.action === "http") {
        call("expand.http", d.payload || {}).then(function (r) { reply(true, r); }, function (err) { reply(false, null, (err && err.message) || String(err)); });
      } else if (d.action === "serviceHttp") {
        var sp = Object.assign({}, d.payload || {}, { key: currentKey });
        call("expand.serviceHttp", sp).then(function (r) { reply(true, r || {}); }, function (err) {
          // Return a JSON response instead of rejecting so expand fetch never throws NETWORK_ERROR.
          var msg = (err && err.message) || String(err || "服务请求失败");
          try {
            var json = JSON.stringify({ error: { code: "SERVICE_BRIDGE_ERROR", message: msg } });
            reply(true, { status: 503, headers: { "content-type": "application/json; charset=utf-8" }, base64: btoa(unescape(encodeURIComponent(json))) });
          } catch (_) { reply(false, null, msg); }
        });
      } else if (d.action === "asset") {
        call("expand.readAsset", { key: currentKey, path: (d.payload && d.payload.path) || "" }).then(function (r) { reply(true, r); }, function (err) { reply(false, null, (err && err.message) || String(err)); });
      } else if (d.action === "uiApi") {
        var p = (d.payload && d.payload.params) || {};
        Promise.resolve(window.UMExpandAPI ? window.UMExpandAPI.run((d.payload && d.payload.cmd) || "ui.inspectTree", p) : Promise.resolve({ ok: false, error: "UMExpandAPI 尚未加载" })).then(function (r) { reply(true, r); }, function (err) { reply(false, null, (err && err.message) || String(err)); });
      } else {
        var method = (d.payload && d.payload.method) || "";
        var params = (d.payload && d.payload.params) || {};
        if (!method || typeof method !== "string" || method.indexOf("device.pick") === 0 || method === "app.exit") {
          reply(false, null, "该接口不允许在拓展内直接调用：" + method); return;
        }
        call(method, params).then(function (r) { reply(true, r); }, function (err) { reply(false, null, (err && err.message) || String(err)); });
      }
    });

    function onKeydown(e) {
      if (!overlay) return;
      if (e.key === "Escape") {
        e.preventDefault(); e.stopPropagation();
        ExpandRuntime.handleBack();
      }
    }

    function mount(payload) {
      injectHubCss();
      cleanupDom(false);
      currentKey = payload.key || "";
      loadCount = 0;
      try {
        var curBg = parseRgb(getComputedStyle(document.body).backgroundColor) || { r: 244, g: 245, b: 247 };
        prevSys = { light: luminance(curBg) > 0.62, background: rgbHex(curBg) };
      } catch (_) {}

      var html = String(payload.html || "<!doctype html><html><head><meta charset='utf-8'></head><body></body></html>");
      html = html.replace(/<base\b[^>]*>/gi, "");
      var shim = buildShim(currentKey, payload.title || "拓展", payload.version || "1.0.0", !!payload.hasService);
      if (/<head[^>]*>/i.test(html)) html = html.replace(/<head[^>]*>/i, function (m) { return m + shim; });
      else if (/<html[^>]*>/i.test(html)) html = html.replace(/<html[^>]*>/i, function (m) { return m + shim; });
      else html = shim + html;

      overlay = document.createElement("div");
      overlay.id = "ym-expand-overlay";
      overlay.setAttribute("data-expand-key", currentKey);

      headEl = document.createElement("div");
      headEl.id = "ym-expand-head";
      safeSpace = document.createElement("div");
      safeSpace.id = "ym-exp-safe-space";
      applySafeTop(currentSafeTopPx());
      barEl = document.createElement("div");
      barEl.className = "ym-exp-bar";
      barEl.innerHTML =
        '<button type="button" class="ym-exp-ctrl circle" id="ym-exp-back-btn" title="返回上一级" aria-label="返回上一级">' + svgIcon('<path d="M15 18l-6-6 6-6"/>', 19) + '</button>' +
        '<div class="ym-exp-bar-title">' + esc(payload.title || "拓展") + '</div>' +
        '<button type="button" class="ym-exp-ctrl" id="ym-exp-close-btn" title="关闭拓展" aria-label="关闭拓展">' + svgIcon('<path d="M6 6l12 12M18 6L6 18"/>', 14) + '<span>关闭</span></button>';

      var bodyWrap = document.createElement("div");
      bodyWrap.className = "ym-exp-body";
      iframe = document.createElement("iframe");
      iframe.setAttribute("allow", "clipboard-read; clipboard-write; fullscreen; autoplay");
      bodyWrap.appendChild(iframe);

      headEl.appendChild(safeSpace);
      headEl.appendChild(barEl);
      overlay.appendChild(headEl);
      overlay.appendChild(bodyWrap);
      document.body.appendChild(overlay);
      document.body.classList.add("ym-expand-open");

      barEl.querySelector("#ym-exp-close-btn").onclick = function () { ExpandRuntime.close(); };
      barEl.querySelector("#ym-exp-back-btn").onclick = function () { ExpandRuntime.handleBack(); };
      window.addEventListener("keydown", onKeydown, true);

      if (!isDesktop()) {
        call("device.statusInset", {}).then(function (r) { if (r && r.top > 0) applySafeTop(r.top); }).catch(function () {});
      }

      iframe.addEventListener("load", function () {
        loadCount++;
        try {
          var w = iframe.contentWindow;
          if (w && !w.__ymHashBase) w.__ymHashBase = w.location.hash || "";
        } catch (_) {}
        sampleIframeTheme();
        setTimeout(sampleIframeTheme, 120);
        setTimeout(sampleIframeTheme, 400);
      });
      try {
        var blob = new Blob([html], { type: "text/html;charset=utf-8" });
        iframe.src = URL.createObjectURL(blob);
      } catch (_) {
        iframe.srcdoc = html;
      }
    }

    function cleanupDom(restoreSys) {
      window.removeEventListener("keydown", onKeydown, true);
      if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      overlay = null; headEl = null; safeSpace = null; barEl = null; iframe = null;
      currentKey = "";
      try { document.body.classList.remove("ym-expand-open"); } catch (_) {}
      if (restoreSys !== false) {
        try { if (!isDesktop()) call("device.systemBars", { light: !!prevSys.light, background: prevSys.background }).catch(function () {}); } catch (_) {}
      }
    }

    return {
      isOpen: function () { return !!overlay; },
      open: function (key) {
        if (opening) { toast("正在打开拓展，请稍候…"); return; }
        opening = true;
        call("expand.open", { key: key }).then(function (payload) {
          opening = false;
          mount(payload || {});
          if (payload && payload.serviceError) toast("内置服务提示：" + payload.serviceError);
        }).catch(function (e) {
          opening = false;
          toast((e && e.message) || String(e || "无法打开拓展"));
          try { YMUpdateDots.refreshExpands(); } catch (_) {}
        });
      },
      handleBack: function () {
        if (!overlay || !iframe) return false;
        try {
          var w = iframe.contentWindow;
          if (w && typeof w.__ymExpGoBack === "function" && w.__ymExpGoBack()) return true;
          if (loadCount > 1) { try { w.history.back(); return true; } catch (_) {} }
        } catch (_) {}
        ExpandRuntime.close();
        try { handleBack._last = 0; } catch (_) {}
        return true;
      },
      close: function () {
        if (!overlay) return;
        cleanupDom(true);
        try { handleBack._last = 0; } catch (_) {}
        try { YMUpdateDots.refreshExpands(); } catch (_) {}
        pruneHubs();
        hubInstances.forEach(function (h) { try { h.load(false); } catch (_) {} });
      }
    };
  })();
  window.ExpandRuntime = ExpandRuntime;

  // ---------------- Pages ----------------
  Pages.expandCenter = function (root) {
    injectHubCss();
    root.__alive = true;
    root.classList.add("expand-center-page");
    root.style.paddingTop = "0px";
    root.innerHTML = '<div class="topbar exp-page-topbar"><span class="topbar-title">拓展中心</span>' +
      '<button type="button" class="icon-btn ph-top-menu-btn" id="exp-page-menu" aria-label="菜单" title="菜单">' + MENU_DOTS_SVG + '</button></div>' +
      '<div id="exp-page-body" style="overflow-y:auto;flex:1;min-height:0;padding-bottom:24px;-webkit-overflow-scrolling:touch"></div>';
    root.style.display = "flex"; root.style.flexDirection = "column"; root.style.overflow = "hidden";
    var expBodyEl = root.querySelector("#exp-page-body");
    var hub = ExpandHub.renderInto(expBodyEl);
    if (typeof App !== "undefined" && App.platform === "android" && typeof pullRefresh === "function") {
      pullRefresh(expBodyEl, function () { return hub.load(true, false).then(function () { return true; }, function () { return false; }); });
    }
    var mb = root.querySelector("#exp-page-menu");
    if (mb) mb.onclick = function (e) { e.stopPropagation(); hub.openMainMenu(mb); };
  };

  Pages.pluginCenter = function (root, params) {
    injectHubCss();
    if (isDesktop() || (params && params.embeddedSingle)) {
      _pluginCenterSingle(root, params || {});
      return;
    }
    root.__alive = true;
    root.classList.add("plugin-center-page", "library-pager-page", "hub-merged-page");
    root.style.paddingTop = "0px";
    root.innerHTML =
      '<div class="library-merged-head hub-merged-head">' +
        '<div class="topbar library-merged-topbar hub-topbar-item is-active" data-hub-top="0">' +
          '<span class="topbar-title">插件中心</span>' +
          '<button type="button" class="ph-top-deact" data-ph-deact-top style="display:none" title="停用当前插件并恢复原视频源">' + '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="8.5"/><rect x="8.8" y="8.8" width="6.4" height="6.4" rx="1.2"/></svg><span>停用插件</span>' + '</button>' +
          '<button type="button" class="icon-btn ph-top-menu-btn" id="ph-top-menu" aria-label="插件菜单" title="菜单">' + MENU_DOTS_SVG + '</button>' +
        '</div>' +
        '<div class="topbar library-merged-topbar hub-topbar-item" data-hub-top="1">' +
          '<span class="topbar-title">拓展中心</span>' +
          '<button type="button" class="icon-btn ph-top-menu-btn" id="hub-exp-top-menu" aria-label="拓展菜单" title="菜单">' + MENU_DOTS_SVG + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="hub-merge-tabs" role="tablist" id="hub-merge-tabs">' +
        '<button type="button" class="hub-merge-tab active" data-hubtab="0" role="tab">' + ICONS.puzzle + '<span>插件中心</span><i class="hub-tab-dot"></i></button>' +
        '<button type="button" class="hub-merge-tab" data-hubtab="1" role="tab">' + ICONS.bolt + '<span>拓展中心</span><i class="hub-tab-dot"></i></button>' +
      '</div>' +
      '<div class="hub-pager" id="hub-pager"><div class="hub-track" id="hub-track">' +
        '<div class="hub-pane" id="hub-pane-plugin"></div>' +
        '<div class="hub-pane" id="hub-pane-expand"></div>' +
      '</div></div>';

    var idx = (params && (params.tab === "expand" || params.tab === 1)) ? 1 : 0;
    var track = root.querySelector("#hub-track");
    var tabs = Array.prototype.slice.call(root.querySelectorAll(".hub-merge-tab"));
    var panePlugin = root.querySelector("#hub-pane-plugin");
    var paneExpand = root.querySelector("#hub-pane-expand");
    var pager = root.querySelector("#hub-pager");

    function select(i, animate) {
      var prevIdx = idx;
      idx = i === 1 ? 1 : 0;
      track.classList.toggle("no-slide", animate === false);
      track.style.transform = "translate3d(" + (-idx * 100) + "%,0,0)";
      if (prevIdx === idx && root.__hubTabInited) {
        if (animate !== false) setTimeout(function () { track.classList.remove("no-slide"); }, 20);
        return;
      }
      root.__hubTabInited = true;
      tabs.forEach(function (t, j) {
        t.classList.toggle("active", j === idx);
        t.setAttribute("aria-selected", j === idx ? "true" : "false");
      });
      root.querySelectorAll(".hub-topbar-item").forEach(function (tb) {
        tb.classList.toggle("is-active", parseInt(tb.getAttribute("data-hub-top"), 10) === idx);
      });
      try { window.YMHubMenu.close(); } catch (_) {}
      panePlugin.style.pointerEvents = idx === 0 ? "" : "none";
      paneExpand.style.pointerEvents = idx === 1 ? "" : "none";
      if (idx === 0) { try { YMUpdateDots.refreshPlugins(); } catch (_) {} }
      else { var hub = window.ExpandHub.renderInto(paneExpand); if (hub && hub.loadedOnce && Date.now() - (hub._lastLoadAt || 0) > 30000) hub.load(false); }
      try { if (typeof window.syncAllTabDots === "function") window.syncAllTabDots(); } catch (_) {}
      if (animate !== false) { setTimeout(function () { track.classList.remove("no-slide"); }, 300); }
    }

    _pluginCenterSingle(panePlugin, { embedded: true });
    var expHub = window.ExpandHub.renderInto(paneExpand);
    if (typeof App !== "undefined" && App.platform === "android" && typeof pullRefresh === "function") {
      pullRefresh(paneExpand, function () {
        return expHub.load(true, false).then(function () { return true; }, function () { return false; });
      });
    }
    var topPMenu = root.querySelector("#ph-top-menu");
    if (topPMenu) topPMenu.onclick = function (e) {
      e.stopPropagation();
      if (panePlugin.__phHooks && panePlugin.__phHooks.openTopMenu) panePlugin.__phHooks.openTopMenu(topPMenu);
    };
    var topEMenu = root.querySelector("#hub-exp-top-menu");
    if (topEMenu) topEMenu.onclick = function (e) { e.stopPropagation(); expHub.openMainMenu(topEMenu); };

    tabs.forEach(function (t) {
      t.onclick = function () { select(parseInt(t.getAttribute("data-hubtab"), 10) || 0, true); };
    });

    // Internal tab swipe (left/right between Plugin Center and Expand Center only).
    var sw = null;
    pager.addEventListener("touchstart", function (e) {
      e.stopPropagation();
      if (e.touches.length !== 1) { sw = null; return; }
      var tg = e.target;
      if (tg && tg.closest && tg.closest("input,textarea,select,.ph-type-tabs,.exp-prog-ctrls,.exp-chip-row,.ph-chip-row")) { sw = null; return; }
      var t = e.touches[0];
      sw = { x: t.clientX, y: t.clientY, dx: 0, axis: null, t0: Date.now() };
    }, { passive: true });
    pager.addEventListener("touchmove", function (e) {
      if (!sw || !e.touches.length) return;
      var t = e.touches[0];
      var dx = t.clientX - sw.x, dy = t.clientY - sw.y;
      if (sw.axis === null && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) sw.axis = Math.abs(dx) > Math.abs(dy) ? "h" : "v";
      if (sw.axis !== "h") return;
      sw.dx = dx;
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      var off = dx;
      if ((idx === 0 && dx > 0) || (idx === 1 && dx < 0)) off = dx * 0.25;
      track.classList.add("no-slide");
      track.style.transform = "translate3d(calc(" + (-idx * 100) + "% + " + off + "px),0,0)";
    }, { passive: false });
    pager.addEventListener("touchend", function (e) {
      e.stopPropagation();
      if (!sw) return;
      var dx = sw.dx || 0;
      if (e.changedTouches && e.changedTouches[0]) {
        var endDx = e.changedTouches[0].clientX - sw.x;
        if (Math.abs(endDx) > Math.abs(dx)) dx = endDx;
      }
      var dt = Math.max(1, Date.now() - sw.t0);
      var velocity = Math.abs(dx) / dt;
      var axis = sw.axis;
      sw = null;
      track.classList.remove("no-slide");
      if (axis !== "h") {
        track.style.transform = "translate3d(" + (-idx * 100) + "%,0,0)";
        return;
      }
      if (Math.abs(dx) >= 42 || (Math.abs(dx) >= 18 && velocity > 0.45)) {
        if (dx < 0 && idx === 0) { select(1, true); return; }
        if (dx > 0 && idx === 1) { select(0, true); return; }
      }
      track.style.transform = "translate3d(" + (-idx * 100) + "%,0,0)";
    }, { passive: true });
    pager.addEventListener("touchcancel", function (e) {
      e.stopPropagation();
      sw = null;
      track.classList.remove("no-slide");
      select(idx, true);
    }, { passive: true });

    root.__switchHubTab = select;
    window.__ymMergedHub = { root: root, back: function () { if (idx === 1) { select(0, true); return true; } return false; } };
    setTimeout(function () { select(idx, false); }, 0);
  };
})();
