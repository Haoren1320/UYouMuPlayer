/* ==========================================================================
 * 优幕原生漫画阅读器（ComicReader）
 * 图片无缝拼接 + 实时加载进度 + 参考样式控制栏/设置面板 + 多阅读模式/背景色/不缩放/点击滚动
 * ========================================================================== */
(function () {
  "use strict";

  var STYLE_ID = "cr-style";
  var SET_KEY = "ym_comic_settings_v1";
  var LAST_KEY = "ym_comic_last_v1";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function loadSettings() {
    var def = { mode: "vertical", bg: "#ffffff", noScale: false, disableTap: false, line: 0, tapFlip: true, volumeFlip: false };
    try {
      var raw = localStorage.getItem(SET_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === "object") {
          if (o.mode === "vertical" || o.mode === "ltr" || o.mode === "rtl") def.mode = o.mode;
          if (typeof o.bg === "string" && /^#[0-9a-fA-F]{3,8}$/.test(o.bg)) def.bg = o.bg;
          def.noScale = !!o.noScale;
          def.disableTap = !!o.disableTap;
          def.tapFlip = (o.tapFlip !== false);
          def.volumeFlip = !!o.volumeFlip;
          if (typeof o.line === "number") def.line = o.line % 3;
        }
      }
    } catch (_) {}
    return def;
  }

  function saveSettings(st) {
    try { localStorage.setItem(SET_KEY, JSON.stringify(st)); } catch (_) {}
  }

  function readLastMap() {
    try { return JSON.parse(localStorage.getItem(LAST_KEY) || "{}") || {}; } catch (_) { return {}; }
  }

  function readLastComic(source, drama) {
    var key = String(source || "") + "|" + String((drama && (drama.id || drama.sourceId)) || "");
    var m = readLastMap();
    return m[key] || null;
  }
  window.readLastComic = readLastComic;

  function writeLastComic(source, drama, info) {
    var key = String(source || "") + "|" + String((drama && (drama.id || drama.sourceId)) || "");
    try {
      var m = readLastMap();
      m[key] = info;
      var keys = Object.keys(m);
      if (keys.length > 120) {
        keys.sort(function (a, b) { return (m[a].ts || 0) - (m[b].ts || 0); });
        for (var i = 0; i < keys.length - 120; i++) delete m[keys[i]];
      }
      localStorage.setItem(LAST_KEY, JSON.stringify(m));
    } catch (_) {}
  }

  function ensureCrR30Css() {
    if (document.getElementById("cr-r30-css")) return;
    var st = document.createElement("style"); st.id = "cr-r30-css";
    st.textContent = [
      "#cr-root .cr-ctrl-row2{grid-template-columns:repeat(auto-fit,minmax(0,1fr))!important;gap:4px!important}",
      "#cr-root .cr-ctrl-row1{margin-bottom:14px!important;gap:10px!important}",
      "#cr-root .cr-controls{padding:14px 14px calc(14px + env(safe-area-inset-bottom,0px))!important}",
      "#cr-root .cr-ctrl-btn{font-size:13px!important;gap:5px!important;padding:8px 4px!important;min-width:0}",
      "#cr-root .cr-ctrl-btn svg{width:23px!important;height:23px!important}",
      "#cr-root .cr-ctrl-btn span{white-space:nowrap}",
      "#cr-root .cr-seek{height:26px!important;margin:0!important}",
      "#cr-root .cr-seek::-webkit-slider-runnable-track{height:6px!important;border-radius:99px!important;background:linear-gradient(to right,#f5c518 0%,#f5c518 var(--p),#efeff1 var(--p),#efeff1 100%)!important}",
      "#cr-root .cr-seek::-webkit-slider-thumb{width:18px!important;height:18px!important;border-radius:50%!important;background:#f5c518!important;border:2.5px solid #ffffff!important;margin-top:-6px!important;box-shadow:0 1px 5px rgba(0,0,0,.25)!important}",
      "#cr-root .cr-seek::-moz-range-track{height:6px;border-radius:99px}",
      "#cr-root .cr-seek::-moz-range-thumb{width:18px;height:18px;background:#f5c518;border:2.5px solid #fff}",
      "#cr-root .cr-seek-cap{font-size:12px!important;color:#8e8e93!important;margin-top:0!important;line-height:1.4}",
      "#cr-root .cr-scroll{position:absolute!important;left:0!important;right:0!important;top:0!important;bottom:0!important;width:100%!important;height:auto!important;max-height:none!important;overflow-y:scroll!important;overflow-x:hidden!important;-webkit-overflow-scrolling:touch!important;touch-action:pan-y!important;overscroll-behavior-y:contain!important;box-sizing:border-box!important}",
      "#cr-root.no-scale .cr-scroll{overflow-x:auto!important;touch-action:pan-x pan-y!important}",
      "#cr-root .cr-stage{touch-action:pan-y pinch-zoom!important}",
      "#cr-root .cr-page.cr-waiting{min-height:0!important;aspect-ratio:0.72!important}",
      "@supports not (aspect-ratio: 1 / 1){#cr-root .cr-page.cr-waiting{min-height:560px!important}}",
      "#cr-root .cr-toc-grid.cr-toc-vlist{display:block!important;padding:0 12px 20px 2px!important;position:relative!important;touch-action:pan-y!important}",
      "#cr-root .cr-toc-grid.cr-toc-vlist .ymv-slot{padding-bottom:6px!important;box-sizing:border-box!important}",
      "#cr-root .cr-toc-grid.cr-toc-vlist .cr-toc-item{height:42px!important;min-height:0!important;padding:0 12px!important;font-size:13px!important;text-align:left!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;display:block!important;line-height:40px!important;box-sizing:border-box!important;border-radius:10px!important}",
      "#cr-root button.cr-bg-custom{display:inline-flex;align-items:center;justify-content:center;padding:0!important;cursor:pointer;background:conic-gradient(#f66,#fc6,#6c6,#6cf,#c6f,#f66)!important;border-radius:50%!important;border:2px solid #ddd!important}",
      "#cr-root button.cr-bg-custom.on{border:2px solid #f5c518!important}"
    ].join("\n");
    document.head.appendChild(st);
  }

  function injectCss() {
    if (document.getElementById(STYLE_ID)) return;
    var st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = `
.cr-root .cr-page { margin: 0 !important; padding: 0 !important; border: 0 !important; box-sizing: border-box; background: transparent !important; }
.cr-root .cr-page > .cr-img { margin: 0 !important; padding: 0 !important; border: 0 !important; outline: none !important; border-radius: 0 !important; box-shadow: none !important; max-width: none !important; }
.cr-root { position: fixed; inset: 0; z-index: 15000; display: flex; flex-direction: column; background: #ffffff; color: #222; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif; -webkit-tap-highlight-color: transparent; user-select: none; -webkit-user-select: none; }
.cr-stage { position: absolute; inset: 0; overflow: hidden; background: inherit; touch-action: pan-y pinch-zoom; }
.cr-scroll { position: relative; width: 100%; height: 100%; overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch; background: inherit; }
.cr-vstrip { position: relative; width: 100%; margin: 0; padding: 0; font-size: 0; line-height: 0; }
.cr-page { position: relative; width: 100%; margin: 0; padding: 0; font-size: 0; line-height: 0; }
.cr-img { display: block; width: 100%; height: auto; margin: 0; padding: 0; border: 0; vertical-align: top; -webkit-user-drag: none; background: transparent; }
.cr-page.cr-waiting { min-height: 340px; background: rgba(128,128,128,.06); position: relative; overflow: hidden; }
.cr-page.cr-failed { min-height: 236px !important; height: auto !important; position: relative; overflow: visible !important; background: rgba(128,128,128,.05); }
.cr-img.cr-img-pending { position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important; height: auto !important; opacity: 0 !important; pointer-events: none; }
.cr-htrack .cr-img.cr-img-pending { position: absolute !important; width: 1px !important; height: 1px !important; }
.cr-page.cr-failed > .cr-img { display: none !important; }
.cr-fail-card { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 26px 16px; min-height: 236px; box-sizing: border-box; font-size: 13px; line-height: 1.45; color: #8b8b8b; pointer-events: auto; text-align: center; z-index: 3; }
.cr-fail-icon { width: 38px; height: 38px; border-radius: 50%; background: rgba(245,197,24,.12); color: #d9a400; display: flex; align-items: center; justify-content: center; font-size: 20px; font-weight: 700; }
.cr-htrack .cr-fail-card { position: absolute; inset: 0; min-height: 0; }
.cr-toc-sb { position: absolute; right: 4px; top: 70px; bottom: 22px; width: 24px; z-index: 6; display: flex; align-items: center; justify-content: center; touch-action: none; user-select: none; }
.cr-toc-sb-track { position: relative; width: 6px; height: 100%; border-radius: 99px; background: rgba(120,120,130,.14); }
.cr-toc-sb-thumb { position: absolute; left: -3px; width: 12px; min-height: 38px; height: 30%; top: 0; border-radius: 99px; background: linear-gradient(180deg,#f5c518,#dfa900); box-shadow: 0 2px 6px rgba(0,0,0,.14); }
.cr-page-ph { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; font-size: 13px; line-height: 1.5; color: #9a9a9a; gap: 8px; pointer-events: none; }
.cr-page-spin { width: 24px; height: 24px; border-radius: 50%; border: 2.5px solid rgba(245,197,24,.25); border-top-color: #f5c518; animation: crSpin .8s linear infinite; }
@keyframes crSpin { to { transform: rotate(360deg); } }
.cr-page-retry { pointer-events: auto; margin-top: 6px; padding: 6px 16px; border-radius: 16px; border: 1px solid #f5c518; background: #fffbe6; color: #b48a00; font-size: 12px; cursor: pointer; }
.cr-pg-bar { width: 128px; max-width: 56%; height: 5px; border-radius: 99px; background: rgba(0,0,0,.08); overflow: hidden; margin-top: 4px; }
.cr-root.cr-dark-bg .cr-pg-bar { background: rgba(255,255,255,.16); }
.cr-pg-fill { height: 100%; width: 0%; background: #f5c518; border-radius: 99px; transition: width .2s ease; }
.cr-pg-pct { font-size: 12px; color: #b48a00; font-weight: 600; font-variant-numeric: tabular-nums; }
.cr-ch-sec { display: block; width: 100%; margin: 0; padding: 0; }
.cr-ch-divider { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 18px 16px 14px; font-size: 14px; font-weight: 600; color: #666; background: inherit; line-height: 1.4; text-align: center; }
.cr-ch-divider::before, .cr-ch-divider::after { content: ""; flex: 0 0 36px; height: 1px; background: rgba(128,128,128,.25); }
.cr-next-sentinel, .cr-ch-loading-box { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 22px 16px; font-size: 12.5px; color: #999; text-align: center; }
.cr-ch-loading-box { min-height: 52vh; flex-direction: column; font-size: 14px; color: #777; }
.cr-root.no-scale .cr-scroll { overflow-x: auto; touch-action: pan-x pan-y; }
.cr-root.no-scale .cr-vstrip { width: max-content; min-width: 100%; }
.cr-root.no-scale .cr-page { width: auto; min-width: 100%; }
.cr-root.no-scale .cr-page.cr-waiting { min-height: 300px; }
.cr-root.no-scale .cr-img { width: auto !important; max-width: none !important; height: auto !important; }

.cr-pager { position: absolute; inset: 0; overflow: hidden; background: inherit; touch-action: pan-y; }
.cr-htrack { display: flex; flex-direction: row; width: 100%; height: 100%; transition: transform .24s cubic-bezier(.2,.8,.2,1); will-change: transform; }
.cr-pager.no-anim .cr-htrack { transition: none !important; }
.cr-htrack .cr-page { flex: 0 0 100%; width: 100%; height: 100%; min-height: 0; display: flex; align-items: center; justify-content: center; overflow: hidden; background: inherit; }
.cr-root .cr-htrack .cr-img { width: auto !important; height: auto !important; max-width: 100% !important; max-height: 100% !important; object-fit: contain; display: block; }
.cr-root.no-scale .cr-pager { touch-action: pan-x pan-y; }
.cr-root.no-scale .cr-htrack .cr-page { display: block; overflow: auto; text-align: center; }
.cr-root.no-scale .cr-htrack .cr-img { max-width: none !important; max-height: none !important; margin: 0 auto; }
.cr-htrack .cr-page.cr-waiting { min-height: 0; }
.cr-htrack .cr-page-ph { pointer-events: none; }

.cr-topbar { position: absolute; top: 0; left: 0; right: 0; height: 54px; z-index: 30; display: flex; align-items: center; gap: 8px; padding: 0 12px 0 8px; background: rgba(255,255,255,.96); backdrop-filter: blur(10px); color: #222; box-shadow: 0 1px 6px rgba(0,0,0,.07); transform: translateY(-105%); transition: transform .2s ease; }
.cr-root.ui-on .cr-topbar { transform: translateY(0); }
.cr-icon-btn { width: 38px; height: 38px; border-radius: 50%; border: none; background: transparent; color: #222; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; }
.cr-icon-btn:active { background: #f0f0f0; }
.cr-ch-title { font-size: 17px; font-weight: 500; color: #222; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1; min-width: 0; }
.cr-page-ind { font-size: 13px; color: #666; font-variant-numeric: tabular-nums; flex-shrink: 0; padding: 3px 9px; border-radius: 12px; background: #f2f2f4; }

.cr-loadbar { display: none !important; position: absolute; top: 10px; left: 50%; transform: translateX(-50%); z-index: 40; width: min(320px, calc(100% - 36px)); background: rgba(255,255,255,.95); backdrop-filter: blur(8px); border-radius: 14px; box-shadow: 0 4px 18px rgba(0,0,0,.14); padding: 8px 12px; transition: opacity .35s ease, transform .35s ease; pointer-events: none; }
.cr-root.ui-on .cr-loadbar { top: 62px; }
.cr-loadbar.cr-hide { opacity: 0; transform: translateX(-50%) translateY(-12px); }
.cr-loadbar-txt { font-size: 11.5px; color: #555; text-align: center; margin-bottom: 6px; font-variant-numeric: tabular-nums; }
.cr-loadbar-track { height: 5px; border-radius: 99px; background: #efefef; overflow: hidden; }
.cr-loadbar-fill { height: 100%; background: #f5c518; border-radius: 99px; width: 0%; transition: width .18s ease; }

.cr-bottom-wrap { position: absolute; inset: 0; z-index: 35; pointer-events: none; }
.cr-scrim { position: absolute; inset: 0; background: rgba(0,0,0,.28); opacity: 0; transition: opacity .2s ease; pointer-events: none; }
.cr-root.panel-open .cr-scrim { opacity: 1; pointer-events: auto; }
.cr-controls { position: absolute; left: 0; right: 0; bottom: 0; background: #ffffff; border-radius: 20px 20px 0 0; padding: 18px 20px calc(20px + env(safe-area-inset-bottom, 0px)); box-shadow: 0 -4px 24px rgba(0,0,0,.1); transform: translateY(110%); transition: transform .22s ease; pointer-events: auto; }
.cr-root.ui-on:not(.panel-open) .cr-controls { transform: translateY(0); }

.cr-ctrl-row1 { display: flex; align-items: center; gap: 14px; margin-bottom: 20px; }
.cr-ch-btn { border: none; background: transparent; color: #222; font-size: 16px; font-weight: 500; padding: 8px 2px; cursor: pointer; flex-shrink: 0; white-space: nowrap; font-family: inherit; }
.cr-ch-btn[disabled] { color: #c4c4c4; cursor: default; }
.cr-seek-wrap { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: stretch; gap: 6px; }
.cr-seek { --p: 0%; -webkit-appearance: none; appearance: none; width: 100%; height: 24px; background: transparent; margin: 0; outline: none; cursor: pointer; }
#cr-root .cr-seek::-webkit-slider-runnable-track { height: 20px !important; border-radius: 99px !important; background: linear-gradient(to right, #f5c518 0%, #f5c518 var(--p), #efeff1 var(--p), #efeff1 100%) !important; }
.cr-seek::-moz-range-track { height: 20px; border-radius: 99px; background: #efeff1; }
#cr-root .cr-seek::-webkit-slider-thumb { -webkit-appearance: none !important; width: 32px !important; height: 32px !important; border-radius: 50% !important; background: #ffffff !important; margin-top: -6px !important; border: none !important; box-shadow: 0 2px 10px rgba(0,0,0,.18), 0 0 1px rgba(0,0,0,.2) !important; }
.cr-seek::-moz-range-thumb { width: 34px; height: 34px; border-radius: 50%; background: #ffffff; border: none; box-shadow: 0 2px 10px rgba(0,0,0,.16); }
.cr-seek-cap { font-size: 11.5px; color: #999; text-align: center; font-variant-numeric: tabular-nums; }

.cr-ctrl-row2 { display: grid; grid-template-columns: repeat(3, 1fr); align-items: center; }
.cr-ctrl-btn { border: none; background: transparent; color: #222; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; padding: 4px 0; cursor: pointer; font-size: 14.5px; font-family: inherit; }
.cr-ctrl-btn:active { opacity: .6; }
.cr-ctrl-btn svg { width: 25px; height: 25px; }

.cr-sheet { position: absolute; left: 0; right: 0; bottom: 0; background: #ffffff; border-radius: 22px 22px 0 0; padding: 24px 22px calc(22px + env(safe-area-inset-bottom, 0px)); box-shadow: 0 -4px 26px rgba(0,0,0,.12); pointer-events: auto; animation: crSheetUp .2s ease-out; }
@keyframes crSheetUp { from { transform: translateY(30%); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
.cr-set-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; margin-bottom: 24px; }
.cr-set-row:last-child { margin-bottom: 0; }
.cr-set-label { font-size: 16px; color: #222; flex-shrink: 0; }
.cr-modes { display: flex; align-items: center; gap: 9px; flex-wrap: nowrap; }
.cr-mode-card { width: 72px; height: 72px; border-radius: 12px; border: 1.5px solid #ececee; background: #fafafa; color: #444; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; cursor: pointer; font-size: 13px; font-family: inherit; padding: 4px; }
.cr-mode-card svg { width: 24px; height: 24px; color: #666; }
.cr-mode-card.on { border-color: #f5c518; background: #fffbe6; color: #d9a400; font-weight: 600; }
.cr-mode-card.on svg { color: #e5b400; }

.cr-bgs { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; justify-content: flex-end; }
.cr-bg-sw { position: relative; width: 46px; height: 46px; border-radius: 10px; border: 1.5px solid #e5e5e8; cursor: pointer; overflow: hidden; padding: 0; box-sizing: border-box; flex-shrink: 0; }
.cr-bg-sw.on { border-color: #f5c518; box-shadow: 0 0 0 1px rgba(245,197,24,.35); }
.cr-bg-sw.on::after { content: "✓"; position: absolute; right: 0; bottom: 0; width: 19px; height: 19px; background: #f5c518; color: #fff; font-size: 12px; font-weight: 700; line-height: 19px; text-align: center; border-top-left-radius: 8px; }
.cr-bg-custom { display: inline-flex; align-items: center; justify-content: center; background: conic-gradient(#ff595e, #ffca3a, #8ac926, #1982c4, #6a4c93, #ff595e); }
.cr-bg-custom input { width: 160%; height: 160%; opacity: 0; cursor: pointer; border: none; padding: 0; }

.cr-switch { width: 52px; height: 30px; border-radius: 99px; background: #f0f0f2; border: none; position: relative; cursor: pointer; padding: 0; transition: background .18s ease; flex-shrink: 0; }
.cr-switch .knob { position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: #ffffff; box-shadow: 0 1px 4px rgba(0,0,0,.16); transition: transform .18s ease; }
.cr-switch.on { background: #f5c518; }
.cr-switch.on .knob { transform: translateX(22px); }
.cr-tap-hint { font-size: 12px; color: #9a9a9a; line-height: 1.5; margin-top: -6px; text-align: right; }

.cr-toc { max-height: 70vh; display: flex; flex-direction: column; padding-top: 16px; }
.cr-toc-head { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
.cr-toc-title { font-size: 16px; font-weight: 600; color: #222; }
.cr-toc-title small { font-size: 12px; color: #999; font-weight: 400; margin-left: 6px; }
.cr-toc-sp { flex: 1; }
.cr-mini-btn { border: 1px solid #e8e8ec; background: #f7f7f9; color: #444; font-size: 12px; padding: 6px 12px; border-radius: 16px; cursor: pointer; font-family: inherit; }
.cr-toc-grid { overflow-y: auto; -webkit-overflow-scrolling: touch; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px; padding: 0 24px 8px 0; scrollbar-width: none; }
.cr-toc-grid::-webkit-scrollbar { display: none; width: 0; }
.cr-toc-item { min-height: 42px; border-radius: 10px; border: 1px solid #efeff2; background: #f8f8fa; color: #333; font-size: 13px; padding: 8px 8px; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-family: inherit; }
.cr-toc-item.on { border-color: #f5c518; background: #fffbe6; color: #c99b00; font-weight: 600; }

.cr-err { position: absolute; inset: 0; z-index: 50; background: #ffffff; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 28px; text-align: center; color: #444; }
.cr-err-t { font-size: 16px; font-weight: 600; color: #222; margin-bottom: 10px; }
.cr-err-s { font-size: 13px; color: #888; line-height: 1.6; margin-bottom: 22px; max-width: 360px; word-break: break-word; }
.cr-err-btns { display: flex; gap: 12px; flex-wrap: wrap; justify-content: center; }
.cr-btn { padding: 10px 22px; border-radius: 22px; border: 1px solid #e5e5e8; background: #f7f7f9; color: #222; font-size: 14px; cursor: pointer; font-family: inherit; }
.cr-btn.primary { background: #f5c518; border-color: #f5c518; color: #222; font-weight: 600; }
@media (max-width: 380px) {
  .cr-mode-card { width: 64px; height: 66px; font-size: 12px; }
  .cr-bgs { gap: 6px; }
  .cr-bg-sw { width: 38px; height: 38px; }
}
`;
    document.head.appendChild(st);
  }

  var SVG = {
    back: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>',
    toc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1" fill="currentColor"/><circle cx="3.5" cy="12" r="1" fill="currentColor"/><circle cx="3.5" cy="18" r="1" fill="currentColor"/></svg>',
    line: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h4l8 10h4"/><path d="M17 4l3 3-3 3"/><path d="M4 17h4l2.5-3"/><path d="M14 10l2-3h4"/><path d="M17 14l3 3-3 3"/></svg>',
    set: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    mVertical: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4"/></svg>',
    mLtr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16M14 6l6 6-6 6"/></svg>',
    mRtl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12H4M10 6l-6 6 6 6"/></svg>'
  };

  var LINES = ["代理加速", "原图直连", "免Referer直连"];

  function ComicReaderOpen(opts) {
    injectCss();
    ensureCrR30Css();
    if (document.getElementById("cr-root")) {
      var old = document.getElementById("cr-root");
      if (old.__crDestroy) old.__crDestroy(true);
      else old.remove();
    }

    var settings = loadSettings();
    var s = {
      source: opts.source || "",
      drama: opts.drama || {},
      chapters: Array.isArray(opts.chapters) ? opts.chapters : [],
      index: Math.max(0, Math.min(opts.index || 0, (opts.chapters || []).length - 1)),
      startPage: Math.max(0, opts.startPage || 0),
      referer: opts.referer || "",
      images: [],
      curPage: 0,
      doneCount: 0,
      okCount: 0,
      errCount: 0,
      gen: 0,
      renderGen: 0,
      line: settings.line || 0,
      settings: settings,
      fromDownloads: !!(opts && (opts.offlineOnly || opts.fromDownloads || opts.cached)),
      controls: true,
      panel: null,
      tocRev: false,
      seeking: false,
      vBlocks: [],
      maxLoadedCh: -1,
      appendingNext: false,
      chCache: new Map(),
      chInflight: {},
      saveTimer: 0,
      loadTimer: 0,
      disposed: false
    };

    var root = document.createElement("div");
    root.className = "cr-root";
    root.id = "cr-root";
    root.innerHTML =
      '<div class="cr-stage" id="cr-stage">' +
        '<div class="cr-scroll" id="cr-scroll"><div class="cr-vstrip" id="cr-vstrip"></div></div>' +
        '<div class="cr-pager" id="cr-pager" style="display:none"><div class="cr-htrack" id="cr-htrack"></div></div>' +
      '</div>' +
      '<div class="cr-topbar" id="cr-topbar">' +
        '<button type="button" class="cr-icon-btn" id="cr-back" aria-label="返回">' + SVG.back + '</button>' +
        '<div class="cr-ch-title" id="cr-ch-title"></div>' +
        '<div class="cr-page-ind" id="cr-page-ind"></div>' +
      '</div>' +
      '<div class="cr-bottom-wrap" id="cr-bottom-wrap">' +
        '<div class="cr-scrim" id="cr-scrim"></div>' +
        '<div class="cr-controls" id="cr-controls">' +
          '<div class="cr-ctrl-row1">' +
            '<button type="button" class="cr-ch-btn" id="cr-prev">上一话</button>' +
            '<div class="cr-seek-wrap"><input type="range" data-custom-slider="1" class="cr-seek" id="cr-seek" min="1" max="1" value="1" aria-label="漫画进度"><div class="cr-seek-cap" id="cr-seek-cap"></div></div>' +
            '<button type="button" class="cr-ch-btn" id="cr-next">下一话</button>' +
          '</div>' +
          '<div class="cr-ctrl-row2">' +
            '<button type="button" class="cr-ctrl-btn" id="cr-btn-toc">' + SVG.toc + '<span>目录</span></button>' +
            '<button type="button" class="cr-ctrl-btn" id="cr-btn-line">' + SVG.line + '<span>换线路</span></button>' +
            '<button type="button" class="cr-ctrl-btn" id="cr-btn-cache">' + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>' + '<span>缓存</span></button>' +
            '<button type="button" class="cr-ctrl-btn" id="cr-btn-set">' + SVG.set + '<span>设置</span></button>' +
          '</div>' +
        '</div>' +
        '<div class="cr-sheet cr-settings" id="cr-settings" style="display:none">' +
          '<div class="cr-set-row"><div class="cr-set-label">阅读模式</div><div class="cr-modes">' +
            '<button type="button" class="cr-mode-card" data-mode="vertical">' + SVG.mVertical + '<span>上下滚动</span></button>' +
            '<button type="button" class="cr-mode-card" data-mode="ltr">' + SVG.mLtr + '<span>普通模式</span></button>' +
            '<button type="button" class="cr-mode-card" data-mode="rtl">' + SVG.mRtl + '<span>日漫模式</span></button>' +
          '</div></div>' +
          '<div class="cr-set-row"><div class="cr-set-label">背景颜色</div><div class="cr-bgs">' +
            '<button type="button" class="cr-bg-sw" data-bg="#ffffff" style="background:#ffffff" aria-label="白色背景"></button>' +
            '<button type="button" class="cr-bg-sw" data-bg="#111111" style="background:#111111" aria-label="黑色背景"></button>' +
            '<button type="button" class="cr-bg-sw" data-bg="#f4ecd8" style="background:#f4ecd8" aria-label="米色背景"></button>' +
            '<button type="button" class="cr-bg-sw" data-bg="#2b2b2b" style="background:#2b2b2b" aria-label="深灰背景"></button>' +
            '<button type="button" class="cr-bg-sw cr-bg-custom" id="cr-bg-open" title="自定义背景颜色" aria-label="自定义背景颜色"></button>' +
          '</div></div>' +
          '<div class="cr-set-row"><div class="cr-set-label">不缩放</div><button type="button" class="cr-switch" id="cr-sw-noscale" role="switch" aria-label="不缩放"><span class="knob"></span></button></div>' +
          '<div class="cr-set-row"><div class="cr-set-label">点击左右两侧翻页</div><button type="button" class="cr-switch" id="cr-sw-tapflip" role="switch" aria-label="点击左右两侧翻页"><span class="knob"></span></button></div>' +
          '<div class="cr-set-row"><div class="cr-set-label">音量键翻页</div><button type="button" class="cr-switch" id="cr-sw-volkey" role="switch" aria-label="音量键翻页"><span class="knob"></span></button></div>' +
          '<div class="cr-set-tip" style="font-size:11px;color:#999;padding:0 4px 6px;line-height:1.5">音量键翻页开启后接管音量键（不再调节音量），关闭后恢复系统音量调节</div>' +
          '<div class="cr-set-row"><div class="cr-set-label">禁用点击滚动</div><button type="button" class="cr-switch" id="cr-sw-tapdis" role="switch" aria-label="禁用点击滚动"><span class="knob"></span></button></div>' +
          '<div class="cr-tap-hint" id="cr-tap-hint"></div>' +
        '</div>' +
        '<div class="cr-sheet cr-toc" id="cr-toc" data-tm="grid" style="display:none">' +
          '<div class="cr-toc-head"><div class="cr-toc-title">目录<small id="cr-toc-cnt"></small></div><span class="cr-toc-sp"></span>' +
          '<button type="button" class="cr-mini-btn" id="cr-toc-rev">倒序</button>' +
          '<button type="button" class="cr-mini-btn" id="cr-toc-close">收起</button></div>' +
          '<div class="cr-toc-bar"><div class="cr-toc-modes" role="tablist" aria-label="目录显示模式">' +
          '<button type="button" class="cr-toc-mode" data-tm="grid">网格</button>' +
          '<button type="button" class="cr-toc-mode" data-tm="list">列表</button>' +
          '</div><span class="cr-toc-mode-tip" id="cr-toc-mode-tip"></span></div>' +
          '<div class="cr-toc-grid" id="cr-toc-grid"></div>' +
          '<div class="cr-toc-sb" id="cr-toc-sb"><div class="cr-toc-sb-track"><div class="cr-toc-sb-thumb" id="cr-toc-sb-thumb"></div></div></div>' +
        '</div>' +
      '</div>' +
      '<div class="cr-err" id="cr-err" style="display:none"></div>';

    document.body.appendChild(root);
    var prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("cr-immersive");
    var crImmOn = false;
    var crIsTv = !!(window.TV && window.TV.booted) || document.body.classList.contains("tv-ui");
    var crIsDesk = typeof isDesktop === "function" && isDesktop();
    if (!crIsTv && !crIsDesk && typeof call === "function") {
      crImmOn = true;
      call("device.fullscreen", { on: true }).catch(function () {});
    }
    if (!document.getElementById("cr-r20-style")) {
      var cst = document.createElement("style"); cst.id = "cr-r20-style";
      cst.textContent = ".cr-root.cr-r20{height:100dvh!important;bottom:0!important}";
      if (!document.getElementById("cr-toc-r32-style")) {
        var tst = document.createElement("style"); tst.id = "cr-toc-r32-style";
        var _tocCss = [
  "#cr-root #cr-toc.cr-toc{max-height:76vh!important;height:min(76vh,680px)!important;padding:16px 0 calc(14px + env(safe-area-inset-bottom,0px))!important;display:flex;flex-direction:column;box-sizing:border-box;overflow:hidden}",
  "#cr-root .cr-toc-head{padding:0 20px;margin-bottom:10px!important;flex-shrink:0;min-height:34px}",
  "#cr-root .cr-toc-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 20px 11px;flex-shrink:0}",
  "#cr-root .cr-toc-modes{display:inline-flex;align-items:center;background:#f2f3f6;border-radius:12px;padding:3px;gap:2px}",
  "#cr-root .cr-toc-mode{border:0;background:transparent;color:#666;font-size:12.5px;line-height:1.35;padding:6px 13px;border-radius:9px;cursor:pointer;font-family:inherit;font-weight:500;transition:background .15s,color .15s}",
  "#cr-root .cr-toc-mode.on{background:#ffffff;color:#c99b00;font-weight:700;box-shadow:0 1px 4px rgba(0,0,0,.09)}",
  "#cr-root .cr-toc-mode-tip{font-size:11.5px;color:#9a9aa2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
  "#cr-root #cr-toc-grid.cr-toc-vlist{display:block!important;position:relative!important;flex:1 1 0!important;min-height:0!important;width:100%!important;box-sizing:border-box!important;padding:0!important;margin:0!important;overflow-y:auto!important;overflow-x:hidden!important;touch-action:pan-y!important;overscroll-behavior:contain;scrollbar-width:none!important;-webkit-overflow-scrolling:touch}",
  "#cr-root #cr-toc-grid.cr-toc-vlist .ymv-slot{left:22px!important;right:22px!important;width:auto!important;padding:0 0 9px 0!important;box-sizing:border-box!important;margin:0!important}",
  "#cr-root #cr-toc-grid.cr-toc-vlist .cr-toc-row{display:grid;gap:9px;width:100%;height:100%;box-sizing:border-box}",
  "#cr-root #cr-toc-grid.cr-toc-vlist .cr-toc-item{width:100%!important;max-width:100%!important;box-sizing:border-box!important;border:1px solid #efeff2;border-radius:11px;background:#f8f8fa;color:#333;font-family:inherit;cursor:pointer;overflow:hidden;text-overflow:ellipsis;margin:0!important;box-shadow:none}",
  "#cr-root #cr-toc-grid.cr-toc-vlist .cr-toc-item[hidden]{display:none!important}",
  "#cr-root #cr-toc[data-tm=\"grid\"] #cr-toc-grid.cr-toc-vlist .cr-toc-item{height:100%!important;display:block!important;text-align:center!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;padding:0 8px!important;font-size:12.5px!important;line-height:41px!important}",
  "#cr-root #cr-toc[data-tm=\"list\"] #cr-toc-grid.cr-toc-vlist .ymv-slot{padding-bottom:8px!important}",
  "#cr-root #cr-toc[data-tm=\"list\"] #cr-toc-grid.cr-toc-vlist .cr-toc-item{height:100%!important;display:block!important;text-align:left!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;padding:0 14px!important;font-size:13px!important;line-height:34px!important;border-radius:10px!important}",
  "#cr-root #cr-toc[data-tm=\"single\"] #cr-toc-grid.cr-toc-vlist .ymv-slot{padding-bottom:10px!important}",
  "#cr-root #cr-toc[data-tm=\"single\"] #cr-toc-grid.cr-toc-vlist .cr-toc-item{height:100%!important;display:block!important;text-align:left!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;padding:0 16px!important;font-size:14px!important;font-weight:500;line-height:48px!important;border-radius:13px!important;background:#f7f8fa!important}",
  "#cr-root #cr-toc-grid.cr-toc-vlist .cr-toc-item.on{border-color:#f5c518!important;background:#fffbe6!important;color:#c99b00!important;font-weight:600!important}",
  "#cr-root #cr-toc-sb.cr-toc-sb{right:3px!important;top:112px!important;bottom:16px!important;width:18px!important;z-index:8!important;touch-action:none!important;user-select:none!important;-webkit-user-select:none!important;display:flex;align-items:center;justify-content:center}",
  "#cr-root #cr-toc-sb .cr-toc-sb-track{width:6px;touch-action:none}",
  "#cr-root #cr-toc-sb .cr-toc-sb-thumb{touch-action:none;cursor:pointer}",
  "#cr-root #cr-toc-sb.dragging .cr-toc-sb-thumb{box-shadow:0 2px 10px rgba(245,197,24,.55)}"
].join("\n");
    tst.textContent = _tocCss;
        document.head.appendChild(tst);
      }
      document.head.appendChild(cst);
    }
    root.classList.add("cr-r20");

    function q(sel) { return root.querySelector(sel); }
    function qa(sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }

    function applyBg() {
      root.style.background = s.settings.bg;
      q("#cr-stage").style.background = s.settings.bg;
      q("#cr-scroll").style.background = s.settings.bg;
      q("#cr-pager").style.background = s.settings.bg;
      root.classList.toggle("cr-dark-bg", isDarkColor(s.settings.bg));
    }

    function applySettingsUi() {
      root.classList.toggle("no-scale", !!s.settings.noScale);
      applyBg();
      qa(".cr-mode-card").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-mode") === s.settings.mode); });
      qa(".cr-bg-sw[data-bg]").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-bg").toLowerCase() === s.settings.bg.toLowerCase()); });
      function syncSw(sel, on) { var el = q(sel); if (el) { el.classList.toggle("on", !!on); el.setAttribute("aria-checked", on ? "true" : "false"); } }
      syncSw("#cr-sw-noscale", s.settings.noScale);
      syncSw("#cr-sw-tapdis", s.settings.disableTap);
      syncSw("#cr-sw-tapflip", s.settings.tapFlip !== false);
      syncSw("#cr-sw-volkey", s.settings.volumeFlip);
      var th = q("#cr-tap-hint");
      if (th) {
        th.textContent = s.settings.mode === "vertical" ? "上下滚动模式：上下滑动翻页，点击屏幕显示/隐藏控制栏" :
          (s.settings.tapFlip !== false ? "普通/日漫模式：点击左/右两侧翻页，也可左右滑动，点中间调出菜单" : "普通/日漫模式：左右滑动翻页，点击中间显示/隐藏菜单");
      }
      q("#cr-scroll").style.display = s.settings.mode === "vertical" ? "" : "none";
      q("#cr-pager").style.display = s.settings.mode === "vertical" ? "none" : "";
      var cbtn = q("#cr-btn-cache"); if (s.fromDownloads) { root.classList.add("cr-r30-from-dl"); if (cbtn) cbtn.style.display = "none"; }
      saveSettings(s.settings);
    }
    function syncUiClasses() {
      root.classList.toggle("ui-on", !!s.controls && !s.panel);
      root.classList.toggle("panel-open", !!s.panel);
      q("#cr-settings").style.display = s.panel === "settings" ? "" : "none";
      q("#cr-toc").style.display = s.panel === "toc" ? "" : "none";
      q("#cr-controls").style.display = s.panel ? "none" : "";
      if (s.panel === "toc") { setupCrTocSb(); syncTocModeUi(); if (!s._tocRendered) renderToc(); else setTimeout(function () { if (window.__crTocUpd) window.__crTocUpd(); }, 30); } else { s._tocRendered = false; }
    }

    function setControls(on) {
      s.controls = !!on;
      if (!s.controls && s.panel) s.panel = null;
      syncUiClasses();
         if (window.TV && typeof window.TV.reconcile === "function") setTimeout(function () { try { window.TV.reconcile(); } catch (_) {} }, 30);
    }

    function openPanel(p) {
      s.panel = (s.panel === p) ? null : p;
      if (s.panel) s.controls = true;
      syncUiClasses();
         if (window.TV && typeof window.TV.reconcile === "function") setTimeout(function () { try { window.TV.reconcile(); } catch (_) {} }, 40);
    }

    function closePanel() {
      s.panel = null;
      syncUiClasses();
    }

    function curChapterTitle() {
      var ch = s.chapters[s.index] || {};
      return ch.title || ch.name || ("第" + (s.index + 1) + "话");
    }

    function updateSeekUi() {
      var n = s.images.length || 1;
      var p = Math.max(0, Math.min(s.curPage, n - 1));
      var seek = q("#cr-seek");
      if (seek.max !== String(n)) seek.max = String(n);
      if (!s.seeking && Number(seek.value) !== p + 1) seek.value = String(p + 1);
      var pct = n > 1 ? Math.round((p / (n - 1)) * 1000) / 10 : 0;
      seek.style.setProperty("--p", pct + "%");
      q("#cr-seek-cap").textContent = "第 " + (p + 1) + " / " + n + " 页";
      q("#cr-page-ind").textContent = (p + 1) + "/" + n;
      q("#cr-ch-title").textContent = curChapterTitle();
      q("#cr-prev").disabled = s.index <= 0;
      q("#cr-next").disabled = s.index >= s.chapters.length - 1;
    }

    var __lastHistAt = 0, __histTimer = 0;
    function persistComicHistory(force) {
      if (s.disposed && !force) return;
      var now = Date.now();
      if (!force && now - __lastHistAt < 2500) {
        clearTimeout(__histTimer);
        __histTimer = setTimeout(function () { persistComicHistory(true); }, 2600);
        return;
      }
      __lastHistAt = now;
      try {
        if (typeof call !== "function") return;
        var ch = s.chapters[s.index] || {}, d = s.drama || {};
        var srcId = String(d.sourceId || d.id || "");
        var did = String(d.id || (s.source + ":" + srcId));
        var item = {
          dramaId: did,
          source: s.source || "",
          sourceId: srcId || did,
          title: d.title || d.name || "",
          cover: d.cover || d.coverUrl || d.pic || "",
          coverReferer: s.referer || d.coverReferer || d.referer || "",
          sourceName: d.sourceName || d.channelName || s.source || "",
          chapterId: ch.id || ch.url || String(s.index),
          chapterTitle: curChapterTitle(),
          episodeIndex: s.index,
          totalEpisode: s.chapters.length,
          position: s.curPage || 0,
          duration: (s.images && s.images.length) || 1,
          cached: false,
          partial: false,
          completed: false,
          isComic: true,
          contentType: "comic",
          bizType: "漫画"
        };
        Promise.resolve(call("history.upsert", { item: item })).catch(function () {});
      } catch (_) {}
    }

    function saveProgress() {
      if (s.disposed) return;
      writeLastComic(s.source, s.drama, { chapterIndex: s.index, pageIndex: s.curPage, title: curChapterTitle() });
      persistComicHistory(false);
    }

    function syncComicVolFlip() {
      try {
        if (!window.YMVolumeFlip) return;
        if (s.settings.volumeFlip) {
          YMVolumeFlip.set(true, function (dir) {
            if (s.disposed || s.panel) return;
            if (s.settings.mode === "vertical") {
              var sc = q("#cr-scroll"); if (sc) sc.scrollTop = (sc.scrollTop || 0) + (dir === "up" ? -1 : 1) * (sc.clientHeight || 500) * 0.72;
            } else {
              stepPage(dir === "up" ? -1 : 1);
            }
          });
        } else {
          YMVolumeFlip.off();
        }
      } catch (_) {}
    }
    function scheduleSave() {
      clearTimeout(s.saveTimer);
      clearTimeout(__histTimer);
      s.saveTimer = setTimeout(saveProgress, 350);
    }

    function updateLoadBar() { var b = q("#cr-loadbar"); if (b) b.classList.add("cr-hide"); }
    function isDarkColor(c) {
      try {
        var h = String(c || "").replace("#", "");
        if (h.length === 3) h = h.charAt(0)+h.charAt(0)+h.charAt(1)+h.charAt(1)+h.charAt(2)+h.charAt(2);
        var r = parseInt(h.substr(0,2),16)||0, g = parseInt(h.substr(2,2),16)||0, b = parseInt(h.substr(4,2),16)||0;
        return (0.299*r + 0.587*g + 0.114*b) < 110;
      } catch (_) { return false; }
    }

    function candidateUrls(u, ref) {
      if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(String(u || ""))) return [u];
      var line = s.line % 3;
      function proxy(uu, rr, noR) {
        try {
          if (typeof rawImageProxy === "function") return rawImageProxy(uu, rr || "", !!noR);
        } catch (_) {}
        return uu;
      }
      function pxSafe(uu, rr) {
        try { if (typeof px === "function") return px(uu, rr || ""); } catch (_) {}
        return proxy(uu, rr, false);
      }
      var pRef = pxSafe(u, ref || s.referer);
      var pNoRef = proxy(u, "", true);
      var arr;
      if (line === 1) arr = [u, pNoRef, pRef]; // 原图直连
      else if (line === 2) arr = [pNoRef, u, pRef]; // 免Referer直连
      else arr = [pRef, u, pNoRef]; // 默认代理加速
      arr = arr.filter(function (x) { return typeof x === "string" && x.trim().length > 4; });
      if (!arr.length && u) arr = [u];
      return Array.from(new Set(arr));
    }

    function fetchChapterImages(chIdx) {
      if (chIdx < 0 || chIdx >= s.chapters.length) return Promise.reject(new Error("没有更多章节"));
      var ch = s.chapters[chIdx] || {};
      var chUrl = ch.url || ch.chapterUrl || ch.id || ch.sourceId || "";
      var cacheKey = String(chUrl || chIdx);
      var cached = s.chCache.get(cacheKey);
      if (cached && cached.images && cached.images.length) return Promise.resolve(cached);
      if (s.chInflight[cacheKey]) return s.chInflight[cacheKey];
      var embedded = ch.images || ch.pics || ch.pageImages;
      var netPromise;
      if (Array.isArray(embedded) && embedded.length) {
        netPromise = Promise.resolve({ images: embedded, referer: ch.referer || s.referer });
      } else {
        function fetchPagesOnce() {
          return Promise.race([
            call("source.comicPages", { source: s.source, chapterUrl: chUrl, sourceId: chUrl }),
            new Promise(function (_, rej) { setTimeout(function () { rej(new Error("漫画图片解析超时，请重试")); }, 32000); })
          ]).catch(function (err1) {
            return new Promise(function (r) { setTimeout(r, 900); }).then(function () {
              return Promise.race([
                call("source.comicPages", { source: s.source, chapterUrl: chUrl, sourceId: chUrl }),
                new Promise(function (_, rej) { setTimeout(function () { rej(new Error("漫画图片解析超时，请重试")); }, 32000); })
              ]);
            });
          });
        }
        netPromise = fetchPagesOnce().then(function (res) {
          var imgs = (res && (res.images || res.pics || res.pagesList)) || [];
          if (typeof imgs === "number") imgs = [];
          if (!Array.isArray(imgs) || !imgs.length) throw new Error((res && res.error) || "未获取到本话图片");
          return { images: imgs.map(function (u) { return String(u || ""); }).filter(Boolean), referer: (res && res.referer) || s.referer || "", title: (res && res.title) || ch.title || ch.name || "" };
        });
      }
      var offlineP = (window.CacheHub ? CacheHub.list().then(function (all) {
        var t = CacheHub.matchForChapter(all, ch, "comic", s.source);
        if (t && t.status === "completed") return call("mcache.comicPages", { id: t.id }).then(function (r) {
          if (r && Array.isArray(r.images) && r.images.length) return { images: r.images, referer: "", title: ch.title || ch.name || "", offline: true };
          return null;
        }).catch(function () { return null; });
        return null;
      }).catch(function () { return null; }) : Promise.resolve(null));
      var p = offlineP.then(function (off) { return off || netPromise; }).then(function (out) {
        delete s.chInflight[cacheKey];
        s.chCache.set(cacheKey, out);
        if (s.chCache.size > 10) s.chCache.delete(s.chCache.keys().next().value);
        return out;
      }, function (err) {
        delete s.chInflight[cacheKey];
        throw err;
      });
      s.chInflight[cacheKey] = p;
      return p;
    }

    /* ---------- R20 robust image pipeline: real byte progress, Blob predecode, instant reveal, true retry ---------- */
    var IMG_CONC = 5, imgRunning = 0;
    var imgQueue = [];
    var blobCache = new Map(); // cu -> { blobUrl, ts, bytes }
    var activeSlots = [];
    var currentImgGen = 0;

    function cachePutBlob(k, blobUrl, bytes) {
      if (blobCache.has(k)) return blobCache.get(k).blobUrl;
      blobCache.set(k, { blobUrl: blobUrl, ts: Date.now(), bytes: bytes || 0 });
      while (blobCache.size > 64) {
        var firstK = blobCache.keys().next().value;
        var ent = blobCache.get(firstK);
        blobCache.delete(firstK);
        try { URL.revokeObjectURL(ent.blobUrl); } catch (_) {}
      }
      return blobUrl;
    }

    function resetImgPipeline() {
      currentImgGen++;
      for (var i = 0; i < activeSlots.length; i++) cancelSlot(activeSlots[i]);
      activeSlots = [];
      imgQueue = [];
      imgRunning = 0;
    }

    function cancelSlot(slot) {
      slot.token++;
      if (slot.ctl) { try { slot.ctl.abort(); } catch (_) {} slot.ctl = null; }
      if (slot.progTimer) { clearInterval(slot.progTimer); slot.progTimer = 0; }
      slot.state = "idle";
      slot.queued = false;
    }

    function slotPriority(slot) {
      if (!slot.page || !slot.page.isConnected) return 1e9;
      var r = slot.page.getBoundingClientRect();
      var vh = window.innerHeight || 800;
      if (r.bottom > 0 && r.top < vh) return 0 + Math.max(0, r.top); // On-screen: highest priority
      if (r.top >= vh && r.top < vh + 1600) return 10000 + r.top;      // Just below viewport (prefetch)
      return 50000 + Math.abs(r.top);                                  // Off-screen far
    }

    function pumpImgQueue() {
      if (s.disposed) return;
      imgQueue = imgQueue.filter(function (x) { return x.gen === currentImgGen && !x.disposed && x.state === "queued"; });
      if (imgQueue.length > 1) {
        imgQueue.sort(function (a, b) { return slotPriority(a) - slotPriority(b); });
      }
      while (imgRunning < IMG_CONC && imgQueue.length) {
        var next = imgQueue.shift();
        if (next.state !== "queued" || next.gen !== currentImgGen) continue;
        next.queued = false;
        next.state = "loading";
        imgRunning++;
        runSlotLoad(next).then(function () { imgRunning = Math.max(0, imgRunning - 1); pumpImgQueue(); }, function () { imgRunning = Math.max(0, imgRunning - 1); pumpImgQueue(); });
      }
    }

    function enqueueSlot(slot, immediate) {
      if (slot.disposed || s.disposed || slot.state === "ok") return;
      cancelSlot(slot);
      slot.state = "queued";
      slot.gen = currentImgGen;
      if (!slot.queued) { slot.queued = true; imgQueue.push(slot); }
      pumpImgQueue();
    }

    function paintSlotProgress(slot, pct, labelText, pctText) {
      if (slot.disposed || !slot.page) return;
      var fill = slot.page.querySelector(".cr-pg-fill"), pctEl = slot.page.querySelector(".cr-pg-pct"), lbl = slot.page.querySelector(".cr-pg-label");
      if (fill) fill.style.width = Math.max(2, Math.min(100, pct)) + "%";
      if (pctEl) pctEl.textContent = pctText || (Math.round(pct) + "%");
      if (lbl && labelText) lbl.textContent = labelText;
    }

    function restoreSlotLoadingDom(slot) {
      slot.page.classList.add("cr-waiting");
      slot.page.classList.remove("cr-failed");
      var ph = slot.page.querySelector(".cr-page-ph");
      if (!ph) {
        ph = document.createElement("div");
        ph.className = "cr-page-ph";
        slot.page.appendChild(ph);
      }
      ph.style.pointerEvents = "none";
      ph.innerHTML = '<div class="cr-page-spin"></div>' +
        '<div class="cr-pg-label">第 ' + (slot.idx + 1) + ' 张 · 加载中</div>' +
        '<div class="cr-pg-bar"><div class="cr-pg-fill"></div></div>' +
        '<div class="cr-pg-pct">0%</div>';
      slot.img.style.display = "";
      slot.img.className = "cr-img cr-img-pending";
    }

    function showSlotImage(slot, fromBlob) {
      if (slot.disposed || s.disposed || slot.gen !== currentImgGen || !slot.page.isConnected) return false;
      if (!slot.img.naturalWidth) return false;
      slot.state = "ok";
      slot.loaded = true;
      if (slot.ctl) { try { slot.ctl.abort(); } catch (_) {} slot.ctl = null; }
      if (slot.progTimer) { clearInterval(slot.progTimer); slot.progTimer = 0; }
      // Show image and remove placeholder synchronously in the same frame: zero 100% overlay linger
      slot.page.classList.remove("cr-waiting", "cr-failed");
      slot.img.className = "cr-img cr-img-ready";
      slot.img.style.opacity = "1";
      slot.img.style.position = "relative";
      var ph = slot.page.querySelector(".cr-page-ph");
      if (ph) ph.remove();
      s.doneCount++; s.okCount++;
      if (s.curPage === slot.idx) updateSeekUi();
      return true;
    }

    function failSlotImage(slot) {
      if (slot.disposed || s.disposed || slot.gen !== currentImgGen || !slot.page.isConnected) return;
      slot.state = "error";
      if (slot.progTimer) { clearInterval(slot.progTimer); slot.progTimer = 0; }
      slot.page.classList.remove("cr-waiting");
      slot.page.classList.add("cr-failed");
      s.doneCount++; s.errCount++;
      var ph = slot.page.querySelector(".cr-page-ph");
      if (!ph) { ph = document.createElement("div"); slot.page.appendChild(ph); }
      ph.style.pointerEvents = "auto";
      ph.className = "cr-fail-card";
      ph.innerHTML = '<div class="cr-fail-icon">!</div>' +
        '<div>第 ' + (slot.idx + 1) + ' 张加载失败</div>' +
        '<button type="button" class="cr-page-retry" style="min-height:42px;padding:9px 26px;font-size:14px;font-weight:600;border-radius:22px;border:1.5px solid #f0b90b;background:#fff6d6;color:#9a7200;cursor:pointer;pointer-events:auto;box-shadow:0 3px 10px rgba(240,185,11,.16)">点击重试</button>';
      var rb = ph.querySelector(".cr-page-retry");
      function doRetry(ev) {
        if (ev) { ev.preventDefault(); ev.stopPropagation(); }
        if (slot.disposed || s.disposed) return;
        slot.attempt = (slot.attempt || 0) + 1;
        s.doneCount--; s.errCount--;
        restoreSlotLoadingDom(slot);
        enqueueSlot(slot, true);
      }
      rb.addEventListener("pointerdown", function (ev) { ev.stopPropagation(); });
      rb.addEventListener("pointerup", function (ev) { ev.stopPropagation(); });
      rb.addEventListener("touchstart", function (ev) { ev.stopPropagation(); }, { passive: true });
      rb.addEventListener("click", doRetry);
      // Also allow tapping anywhere on failure card to retry (bigger hit area)
      ph.onclick = function (ev) { doRetry(ev); };
    }

    function runSlotLoad(slot) {
      return new Promise(function (resolveDone) {
        var myToken = ++slot.token;
        restoreSlotLoadingDom(slot);
        var rawU = slot.url;
        var cands = candidateUrls(rawU, slot.chReferer || s.referer);
        if (!cands.length) cands = [rawU];
        // Rotate starting candidate by attempt count so manual retry tries a fresh route first
        var rot = slot.attempt ? (slot.attempt % cands.length) : 0;
        var order = cands.slice(rot).concat(cands.slice(0, rot));

        function finishOk() { showSlotImage(slot, true); resolveDone(true); }
        function finishFail() { failSlotImage(slot); resolveDone(false); }
        function cancelled() { return slot.disposed || s.disposed || myToken !== slot.token || slot.gen !== currentImgGen; }

        function tryIdx(i) {
          if (cancelled()) { resolveDone(false); return; }
          if (i >= order.length) { finishFail(); return; }
          var cu = order[i];
          if (!cu) { tryIdx(i + 1); return; }

          var cached = blobCache.get(cu);
          if (cached) {
            loadIntoImg(slot, cached.blobUrl, function () { finishOk(); }, function () { tryNextFromImg(cu); });
            return;
          }

          var isProxyOrLocal = (typeof App !== "undefined" && App.proxyBase && cu.indexOf(App.proxyBase + "/") === 0) || (location && location.origin && cu.indexOf(location.origin + "/") === 0);
          if (isProxyOrLocal && typeof fetch === "function") {
            fetchWithStreamProgress(cu, slot, myToken, function (blobUrl, bytes) {
              cachePutBlob(cu, blobUrl, bytes);
              loadIntoImg(slot, blobUrl, function () { finishOk(); }, function () { tryNextFromImg(cu); });
            }, function () {
              tryNextFromImg(cu);
            });
          } else {
            tryNextFromImg(cu);
          }

          function tryNextFromImg(cuLocal) {
            if (cancelled()) { resolveDone(false); return; }
            loadViaImgTag(slot, cuLocal, slot.attempt > 0, myToken, function () {
              finishOk();
            }, function () {
              tryIdx(i + 1);
            });
          }
        }
        tryIdx(0);
      });
    }

    function fetchWithStreamProgress(cu, slot, myToken, onBlob, onErr) {
      var ctl = null;
      try { ctl = new AbortController(); } catch (_) {}
      if (slot.ctl) { try { slot.ctl.abort(); } catch (_) {} }
      slot.ctl = ctl;
      var timeout = setTimeout(function () { if (ctl) try { ctl.abort(); } catch (_) {} }, 16000);
      var settled = false;
      function okOnce(u, sz) { if (!settled) { settled = true; clearTimeout(timeout); onBlob(u, sz); } }
      function errOnce() { if (!settled) { settled = true; clearTimeout(timeout); onErr(); } }
      var opts = ctl ? { signal: ctl.signal, cache: "default" } : { cache: "default" };
      // Do not set custom headers (keeps CORS simple request, avoiding preflight on local proxy)
      fetch(cu, opts).then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        var ct = (res.headers && res.headers.get("content-type")) || "";
        var total = parseInt((res.headers && res.headers.get("content-length")) || "0", 10) || 0;
        if (!res.body || !res.body.getReader) return res.blob().then(function (b) {
          if (!b || b.size < 50) throw new Error("empty");
          paintSlotProgress(slot, 96, "第 " + (slot.idx + 1) + " 张 · 正在解码", "即将显示");
          var bu = URL.createObjectURL(b);
          okOnce(bu, b.size);
        });
        var reader = res.body.getReader();
        var parts = [], received = 0;
        function pump() {
          if (settled || slot.disposed || myToken !== slot.token) { try { reader.cancel(); } catch (_) {} return; }
          reader.read().then(function (r) {
            if (r.done) {
              var b = new Blob(parts, ct && ct.indexOf("image/") === 0 ? { type: ct } : undefined);
              if (!b.size) throw new Error("empty");
              paintSlotProgress(slot, 97, "第 " + (slot.idx + 1) + " 张 · 正在解码", "即将显示");
              var bu = URL.createObjectURL(b);
              okOnce(bu, b.size);
              return;
            }
            parts.push(r.value);
            received += r.value.byteLength || r.value.length || 0;
            if (total > 0) {
              var p = Math.min(94, Math.max(3, (received / total) * 100));
              paintSlotProgress(slot, p, "第 " + (slot.idx + 1) + " 张 · 加载中");
            } else {
              // Indeterminate: gentle progress capped at 88%, never false 100%
              var approx = Math.min(88, 8 + received / (24 * 1024));
              paintSlotProgress(slot, approx, "第 " + (slot.idx + 1) + " 张 · 加载中", (received / 1024).toFixed(0) + " KB");
            }
            pump();
          }).catch(function () { errOnce(); });
        }
        pump();
      }).catch(function () { errOnce(); });
    }

    function loadIntoImg(slot, blobUrl, onOk, onErr) {
      var img = slot.img;
      var myToken = slot.token;
      var timer = setTimeout(function () { if (img) { img.onload = null; img.onerror = null; onErr(); } }, 9000);
      img.onload = function () {
        clearTimeout(timer);
        if (slot.disposed || myToken !== slot.token) return;
        if (img.naturalWidth > 0) {
          if (img.decode) {
            try { img.decode().then(function () { if (myToken === slot.token) onOk(); }).catch(function () { onOk(); }); return; } catch (_) {}
          }
          onOk();
        } else onErr();
      };
      img.onerror = function () { clearTimeout(timer); if (myToken === slot.token) onErr(); };
      try { img.loading = "eager"; } catch (_) {}
      img.src = blobUrl;
    }

    function loadViaImgTag(slot, src, bust, myToken, onOk, onErr) {
      if (!src) { onErr(); return; }
      var img = slot.img;
      img.className = "cr-img cr-img-pending";
      img.style.position = "absolute";
      img.style.opacity = "0";
      var pct = 6, settled = false;
      var finalSrc = src;
      if (bust && src.indexOf("/p?") === -1) finalSrc += (src.indexOf("?") >= 0 ? "&" : "?") + "_ymr=" + Date.now();
      if (slot.progTimer) clearInterval(slot.progTimer);
      paintSlotProgress(slot, pct, "第 " + (slot.idx + 1) + " 张 · 直连加载");
      slot.progTimer = setInterval(function () {
        if (settled || slot.disposed || myToken !== slot.token) { clearInterval(slot.progTimer); return; }
        pct = pct + (86 - pct) * 0.12;
        paintSlotProgress(slot, pct, "第 " + (slot.idx + 1) + " 张 · 直连加载");
      }, 200);
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        clearInterval(slot.progTimer);
        onErr();
      }, 14000);
      img.onload = function () {
        if (settled || myToken !== slot.token) return;
        if (img.naturalWidth <= 0) { settled = true; clearTimeout(timer); clearInterval(slot.progTimer); onErr(); return; }
        settled = true;
        clearTimeout(timer);
        clearInterval(slot.progTimer);
        onOk();
      };
      img.onerror = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearInterval(slot.progTimer);
        onErr();
      };
      try { img.loading = "eager"; img.decoding = "async"; img.referrerPolicy = "no-referrer"; } catch (_) {}
      img.src = finalSrc;
    }

    function buildPageEl(imgIdx, rg, chImgs, chReferer) {
      chImgs = chImgs || s.images;
      var url = chImgs[imgIdx];
      var page = document.createElement("div");
      page.className = "cr-page cr-waiting";
      page.setAttribute("data-pidx", String(imgIdx));
      var img = document.createElement("img");
      img.className = "cr-img cr-img-pending";
      img.decoding = "async";
      try { img.loading = "eager"; } catch (_) {}
      img.alt = "第" + (imgIdx + 1) + "张";
      img.draggable = false;
      var ph = document.createElement("div");
      ph.className = "cr-page-ph";
      ph.innerHTML = '<div class="cr-page-spin"></div>' +
        '<div class="cr-pg-label">第 ' + (imgIdx + 1) + ' 张 · 加载中</div>' +
        '<div class="cr-pg-bar"><div class="cr-pg-fill"></div></div>' +
        '<div class="cr-pg-pct">0%</div>';
      page.appendChild(img);
      page.appendChild(ph);
      var slot = {
        page: page, img: img, idx: imgIdx, url: url, chImgs: chImgs, chReferer: chReferer,
        rg: rg, attempt: 0, token: 0, state: "idle", disposed: false, queued: false, loaded: false, ctl: null, progTimer: 0
      };
      page.__slot = slot;
      activeSlots.push(slot);
      // Start after paint so queue sorting knows accurate positions
      setTimeout(function () { if (!slot.disposed && page.isConnected) enqueueSlot(slot, true); }, 0);
      return page;
    }

    function makeChapterSection(chIdx, images, referer, rg) {
      var ch = s.chapters[chIdx] || {};
      var sec = document.createElement("section");
      sec.className = "cr-ch-sec";
      sec.setAttribute("data-chidx", String(chIdx));
      var title = ch.title || ch.name || ("第" + (chIdx + 1) + "话");
      var div = document.createElement("div");
      div.className = "cr-ch-divider";
      div.textContent = title;
      sec.appendChild(div);
      var frag = document.createDocumentFragment();
      for (var i = 0; i < images.length; i++) frag.appendChild(buildPageEl(i, rg, images, referer));
      sec.appendChild(frag);
      return sec;
    }

    function ensureSentinel() {
      var strip = q("#cr-vstrip");
      var sent = q("#cr-next-sentinel");
      if (!sent) {
        sent = document.createElement("div");
        sent.className = "cr-next-sentinel";
        sent.id = "cr-next-sentinel";
      }
      strip.appendChild(sent);
      return sent;
    }

    function renderPagesDom() {
      resetImgPipeline();
      var n = s.images.length;
      var vstrip = q("#cr-vstrip"), htrack = q("#cr-htrack");
      s.renderGen++;
      var rg = s.renderGen;
      s.doneCount = 0; s.okCount = 0; s.errCount = 0;
      vstrip.innerHTML = "";
      htrack.innerHTML = "";
      s.vBlocks = [];
      s.appendingNext = false;
      if (!n) return;
      if (s.settings.mode === "vertical") {
        var sec = makeChapterSection(s.index, s.images, s.referer, rg);
        vstrip.appendChild(sec);
        s.vBlocks.push({ chIdx: s.index, images: s.images, referer: s.referer, el: sec });
        s.maxLoadedCh = s.index;
        ensureSentinel();
      } else {
        var order = [];
        for (var j = 0; j < n; j++) order.push(s.settings.mode === "rtl" ? (n - 1 - j) : j);
        for (var k = 0; k < order.length; k++) htrack.appendChild(buildPageEl(order[k], rg, s.images, s.referer));
        applyTransform(true);
      }
    }

    function appendNextComic() {
      if (s.disposed || s.appendingNext || s.settings.mode !== "vertical") return Promise.resolve(false);
      var nextCh = s.maxLoadedCh + 1;
      if (nextCh >= s.chapters.length) {
        var sentEnd = q("#cr-next-sentinel");
        if (sentEnd) { sentEnd.textContent = "已读完最后一话"; sentEnd.style.display = ""; }
        return Promise.resolve(false);
      }
      s.appendingNext = true;
      var sent = ensureSentinel();
      sent.style.display = "";
      sent.textContent = "正在加载下一话…";
      var rg = s.renderGen;
      return fetchChapterImages(nextCh).then(function (out) {
        s.appendingNext = false;
        if (s.disposed || s.settings.mode !== "vertical") return false;
        if (rg !== s.renderGen && !s.vBlocks.length) return false;
        // Ensure chapter still follows contiguous maxLoadedCh
        if (nextCh !== s.maxLoadedCh + 1) return false;
        var sec = makeChapterSection(nextCh, out.images, out.referer, rg);
        var st = q("#cr-vstrip");
        var sEl = q("#cr-next-sentinel");
        st.insertBefore(sec, sEl || null);
        s.vBlocks.push({ chIdx: nextCh, images: out.images, referer: out.referer, el: sec });
        s.maxLoadedCh = nextCh;
        if (sEl) { sEl.textContent = "继续下滑自动加载下一话"; sEl.style.display = "none"; }
        pruneTopComicSections();
        return true;
      }).catch(function (e) {
        s.appendingNext = false;
        if (s.disposed) return false;
        var sEl = q("#cr-next-sentinel");
        if (sEl) {
          sEl.style.display = "";
          sEl.innerHTML = '<span style="color:#b48a00">下一话加载失败 · 点击重试</span>';
          sEl.style.cursor = "pointer";
          sEl.onpointerup = function (ev) { ev.stopPropagation(); };
          sEl.onpointerdown = function (ev) { ev.stopPropagation(); };
          sEl.onclick = function (ev) { ev.stopPropagation(); sEl.onclick = null; s.appendingNext = false; appendNextComic(); };
        }
        return false;
      });
    }

    function pruneTopComicSections() {
      var sc = q("#cr-scroll"), strip = q("#cr-vstrip");
      while (s.vBlocks.length > 4 && s.vBlocks[0].chIdx < s.index - 4) {
        var b0 = s.vBlocks[0];
        var hRem = b0.el.getBoundingClientRect().height;
        strip.removeChild(b0.el);
        if (b0.el.querySelectorAll) { var rm = b0.el.querySelectorAll(".cr-page"); for (var ri = 0; ri < rm.length; ri++) { var sl = rm[ri].__slot; if (sl) { sl.disposed = true; cancelSlot(sl); } } }
        sc.scrollTop = Math.max(0, sc.scrollTop - hRem);
        s.vBlocks.shift();
      }
    }

    function applyTransform(instant) {
      if (s.settings.mode === "vertical") return;
      var pager = q("#cr-pager"), htrack = q("#cr-htrack");
      var n = s.images.length || 1;
      var pos = s.settings.mode === "rtl" ? (n - 1 - s.curPage) : s.curPage;
      if (instant) {
        pager.classList.add("no-anim");
        htrack.style.transform = "translate3d(" + (-pos * 100) + "%,0,0)";
        void htrack.offsetWidth;
        requestAnimationFrame(function () { pager.classList.remove("no-anim"); });
      } else {
        htrack.style.transform = "translate3d(" + (-pos * 100) + "%,0,0)";
      }
    }

    function goToPage(p, instant) {
      var index = p;
      var n = s.images.length;
      if (!n) return;
      s.curPage = Math.max(0, Math.min(n - 1, index));
      if (s.settings.mode === "vertical") {
        var all = qa("#cr-vstrip .cr-page"), sc = q("#cr-scroll");
        if (all.length && sc) {
          var i = Math.max(0, Math.min(all.length - 1, s.curPage));
          var target = all[i];
          if (target) {
            var topPos = target.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
            sc.scrollTop = Math.max(0, topPos);
          }
        }
      } else {
        applyTransform(true);
      }
      updateSeekUi();
      saveProgress();
    }
    function stepPage(dir) {
      var n = s.images.length;
      if (!n) return;
      var next = s.curPage + dir;
      if (next < 0 || next >= n) {
        if (next < 0 && s.index > 0) { loadChapter(s.index - 1, 0); return; }
        if (next >= n && s.index < s.chapters.length - 1) { loadChapter(s.index + 1, 0); return; }
        toast(next < 0 ? "已经是第一章了" : "已经是最后一话了", 1400);
        return;
      }
      goToPage(next, false);
    }

    // Vertical scroll tracking -> current chapter/page & seamless next-chapter loading
    var scrollRaf = 0;
    q("#cr-scroll").addEventListener("scroll", function () {
      if (s.settings.mode !== "vertical" || s.seeking) return;
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(function () {
        scrollRaf = 0;
        if (s.disposed || s.settings.mode !== "vertical") return;
        var sc = q("#cr-scroll");
        if (!s.vBlocks.length) return;
        var scRect = sc.getBoundingClientRect();
        var lineInScroll = sc.scrollTop + sc.clientHeight * 0.35;
        var activeBlock = s.vBlocks[0];
        for (var b = 0; b < s.vBlocks.length; b++) {
          var secTop = s.vBlocks[b].el.getBoundingClientRect().top - scRect.top + sc.scrollTop;
          if (secTop <= lineInScroll) activeBlock = s.vBlocks[b];
        }
        var secPages = activeBlock.el.querySelectorAll(".cr-page");
        var found = 0;
        for (var i = 0; i < secPages.length; i++) {
          var top = secPages[i].getBoundingClientRect().top - scRect.top + sc.scrollTop;
          var bot = top + (secPages[i].getBoundingClientRect().height || 240);
          if (lineInScroll >= top && lineInScroll < bot) { found = i; break; }
          if (lineInScroll >= bot) found = i;
        }
        if (activeBlock.chIdx !== s.index || found !== s.curPage) {
          s.index = activeBlock.chIdx;
          s.images = activeBlock.images;
          s.referer = activeBlock.referer || s.referer;
          s.curPage = found;
          updateSeekUi();
          scheduleSave();
        }
        // Check last loaded chapter remaining images (trigger within last ~4 images / near bottom)
        var lastB = s.vBlocks[s.vBlocks.length - 1];
        var lastPages = lastB.el.querySelectorAll(".cr-page");
        var viewBottom = sc.scrollTop + sc.clientHeight;
        var remaining = 0;
        for (var j = 0; j < lastPages.length; j++) {
          var bBot = lastPages[j].getBoundingClientRect().bottom - scRect.top + sc.scrollTop;
          if (bBot > viewBottom - 30) remaining++;
        }
        var lastBottom = lastB.el.getBoundingClientRect().bottom - scRect.top + sc.scrollTop;
        if (remaining <= 4 || (sc.scrollHeight - viewBottom) < sc.clientHeight * 2.2 || (lastBottom - viewBottom < sc.clientHeight * 1.5)) {
          appendNextComic();
        }
      });
    }, { passive: true });

    function loadChapter(chIdx, startPage) {
      resetImgPipeline();
      if (chIdx < 0 || chIdx >= s.chapters.length) {
        toast(chIdx < 0 ? "已经是第一章了" : "已经是最后一话了");
        return;
      }
      s.index = chIdx;
      s.images = [];
      s.curPage = 0;
      s.doneCount = 0; s.okCount = 0; s.errCount = 0;
      s.vBlocks = [];
      s.appendingNext = false;
      var gen = ++s.gen;
      q("#cr-err").style.display = "none";
      q("#cr-vstrip").innerHTML = '<div class="cr-ch-loading-box" id="cr-ch-loading"><div class="cr-page-spin"></div><div>正在解析本话漫画图片…</div></div>';
      q("#cr-htrack").innerHTML = "";
      s.panel = null;
      s.controls = false;
      syncUiClasses();
      updateSeekUi();
      saveProgress();

      var ch = s.chapters[chIdx] || {};
      var chUrl = ch.url || ch.chapterUrl || ch.id || ch.sourceId || "";
      fetchChapterImages(chIdx).then(function (out) {
        if (s.disposed || gen !== s.gen) return;
        var imgs = out.images || [];
        s.referer = out.referer || s.referer || "";
        s.images = imgs;
        if (!s.images.length) throw new Error("未获取到本话图片");
        s.curPage = Math.max(0, Math.min(startPage || 0, s.images.length - 1));
        s.panel = null;
        renderPagesDom();
        applySettingsUi();
        s.controls = false;
        syncUiClasses();
        setTimeout(function () {
          if (s.disposed || gen !== s.gen) return;
          if (s.settings.mode === "vertical") {
            if (s.curPage > 0) goToPage(s.curPage, true);
            // Preload next chapter URLs in background (not appended until near bottom or lazy)
            setTimeout(function () {
              if (!s.disposed && s.index < s.chapters.length - 1) fetchChapterImages(s.index + 1).catch(function () {});
            }, 600);
          } else applyTransform(true);
          updateSeekUi();
        }, 60);
        updateSeekUi();
      }).catch(function (err) {
        if (s.disposed || gen !== s.gen) return;
        q("#cr-vstrip").innerHTML = "";
        var msg = (err && err.message) ? err.message : String(err || "加载失败");
        showError(msg, chUrl);
      });
    }

    function showError(msg, chUrl) {
      var err = q("#cr-err");
      err.style.display = "";
      err.innerHTML =
        '<div class="cr-err-t">本话漫画加载失败</div>' +
        '<div class="cr-err-s">' + esc(msg) + '</div>' +
        '<div class="cr-err-btns">' +
          '<button type="button" class="cr-btn primary" id="cr-err-retry">重新加载</button>' +
          '<button type="button" class="cr-btn" id="cr-err-video">改用翻页视频播放</button>' +
          '<button type="button" class="cr-btn" id="cr-err-back">返回详情</button>' +
        '</div>' +
        '<div class="cr-err-s" style="margin-top:14px;font-size:12px">提示：可先点击「重新加载」，或点击「换线路/返回详情」切换网络线路后再试。</div>';
      err.querySelector("#cr-err-retry").onclick = function () { loadChapter(s.index, s.startPage || 0); };
      err.querySelector("#cr-err-back").onclick = function () { destroy(false); };
      err.querySelector("#cr-err-video").onclick = function () {
        var idx = s.index, chs = s.chapters, src = s.source, drama = s.drama;
        destroy(true);
        try {
          Player.open({ source: src, drama: drama, chapters: chs, index: idx });
        } catch (e) { toast(e && e.message ? e.message : "无法打开视频播放器"); }
      };
    }

    function tocLayoutMode() {
      if (s.tocLayout === "single") s.tocLayout = "list";
      if (s.tocLayout !== "grid" && s.tocLayout !== "list") {
        try {
          var saved = localStorage.getItem("ym_comic_toc_layout_v1");
          if (saved === "grid" || saved === "list") s.tocLayout = saved;
          else s.tocLayout = "grid";
        } catch (_) { s.tocLayout = "grid"; }
      }
      return s.tocLayout;
    }

    function syncTocModeUi() {
      var mode = tocLayoutMode();
      var toc = q("#cr-toc"); if (toc) toc.setAttribute("data-tm", mode);
      qa(".cr-toc-mode").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-tm") === mode); });
      var tip = q("#cr-toc-mode-tip");
      if (tip) tip.textContent = mode === "grid" ? "多列网格视图" : "紧凑列表视图";
    }

    function tocGridCols() {
      var box = q("#cr-toc-grid");
      var bw = (box && box.clientWidth) || (q("#cr-toc") && q("#cr-toc").clientWidth) || (window.innerWidth || 360);
      if (bw < 250) return 2;
      if (bw < 540) return 3;
      if (bw < 820) return 4;
      return 5;
    }

    function setupCrTocSb() {
      var box = q("#cr-toc-grid"), sb = q("#cr-toc-sb"), th = q("#cr-toc-sb-thumb"), toc = q("#cr-toc");
      var track = sb ? sb.querySelector(".cr-toc-sb-track") : null;
      qa(".cr-toc-mode").forEach(function (b) {
        if (b.__bound) return;
        b.__bound = true;
        b.addEventListener("click", function (e) {
          e.stopPropagation();
          applyTocLayout(b.getAttribute("data-tm"));
        });
      });
      if (!box || !sb || !th || !track) return;
      if (!sb.__bound) {
        sb.__bound = true;
        function upd() {
          if (s.disposed) return;
          var tocH = toc ? toc.offsetHeight : 0;
          if (toc && tocH > 0) {
            var offTop = box.offsetTop || 0;
            var botOff = Math.max(0, tocH - offTop - box.offsetHeight);
            sb.style.top = offTop + "px";
            sb.style.bottom = botOff + "px";
          }
          var maxS = box.scrollHeight - box.clientHeight;
          var h = track.clientHeight || 100;
          if (maxS <= 2 || box.clientHeight <= 0) { sb.style.visibility = "hidden"; sb.style.pointerEvents = "none"; return; }
          sb.style.visibility = "visible"; sb.style.pointerEvents = "auto";
          var thH = Math.max(38, Math.min(h, Math.round(h * box.clientHeight / box.scrollHeight)));
          var topPos = Math.round(Math.max(0, Math.min(1, (box.scrollTop || 0) / maxS)) * Math.max(1, h - thH));
          th.style.height = thH + "px";
          th.style.top = topPos + "px";
        }
        window.__crTocUpd = upd;
        box.addEventListener("scroll", upd, { passive: true });
        var drag = null;
        sb.addEventListener("pointerdown", function (e) {
          if (s.disposed) return;
          e.preventDefault(); e.stopPropagation();
          if (e.button !== undefined && e.button !== 0) return;
          var tr = track.getBoundingClientRect(), b = th.getBoundingClientRect();
          var maxS = Math.max(0, box.scrollHeight - box.clientHeight);
          if (maxS <= 1 || tr.height <= 4) return;
          var thH = Math.max(38, b.height || 38), range = Math.max(1, tr.height - thH);
          if (e.clientY < b.top || e.clientY > b.bottom) {
            var r = Math.max(0, Math.min(1, (e.clientY - tr.top - thH / 2) / range));
            box.scrollTop = r * maxS;
          }
          drag = { id: e.pointerId, y: e.clientY, top: box.scrollTop || 0, maxS: maxS, range: range };
          sb.classList.add("dragging");
          try { sb.setPointerCapture(e.pointerId); } catch (_) {}
          if (box.__ymVl) box.__ymVl.refresh(true);
          upd();
        });
        window.addEventListener("pointermove", function (e) {
          if (!drag || s.disposed || (drag.id !== undefined && e.pointerId !== drag.id)) return;
          if (e.cancelable) e.preventDefault();
          var st = drag.top + (e.clientY - drag.y) / drag.range * drag.maxS;
          box.scrollTop = Math.max(0, Math.min(drag.maxS, st));
          if (box.__ymVl) box.__ymVl.refresh(true);
          upd();
        }, { passive: false });
        function endDrag(e) {
          if (!drag) return;
          if (e && e.pointerId !== undefined && e.pointerId !== drag.id) return;
          try { if (e && e.pointerId !== undefined) sb.releasePointerCapture(e.pointerId); } catch (_) {}
          drag = null;
          sb.classList.remove("dragging");
        }
        window.addEventListener("pointerup", endDrag);
        window.addEventListener("pointercancel", endDrag);
        sb.addEventListener("lostpointercapture", function () { drag = null; sb.classList.remove("dragging"); });
        sb.addEventListener("wheel", function (e) {
          e.preventDefault(); e.stopPropagation();
          box.scrollTop += (e.deltaY || 0);
          upd();
        }, { passive: false });
        window.addEventListener("resize", function () { if (!s.disposed && s.panel === "toc") upd(); }, { passive: true });
        setTimeout(upd, 80);
      }
      setTimeout(function () { if (window.__crTocUpd) window.__crTocUpd(); }, 30);
    }

    function applyTocLayout(mode) {
      if (mode === "single") mode = "list";
      if (mode !== "grid" && mode !== "list") return;
      var changed = s.tocLayout !== mode;
      s.tocLayout = mode;
      try { localStorage.setItem("ym_comic_toc_layout_v1", mode); } catch (_) {}
      syncTocModeUi();
      if (changed || !s._tocRendered) {
        s._tocRendered = false;
        renderToc();
      }
    }

    function renderToc() {
      var box = q("#cr-toc-grid"); if (!box) return;
      var mode = tocLayoutMode();
      syncTocModeUi();
      var order = [];
      for (var i = 0; i < s.chapters.length; i++) order.push(s.tocRev ? s.chapters.length - 1 - i : i);
      s._tocOrder = order;
      q("#cr-toc-cnt").textContent = s.chapters.length + " 话";
      var rvBtn = q("#cr-toc-rev"); if (rvBtn) rvBtn.textContent = s.tocRev ? "正序" : "倒序";
      box.classList.add("cr-toc-vlist");
      if (window.YMVirtualList && box.__ymVl) { try { window.YMVirtualList.unmount(box); } catch (_) {} }

      function makeBtn() {
        var b = document.createElement("button");
        b.type = "button"; b.className = "cr-toc-item";
        b.addEventListener("click", function (e) {
          e.stopPropagation();
          var idx = b.__chIdx;
          if (typeof idx !== "number" || idx < 0 || idx >= s.chapters.length) return;
          if (idx === s.index) { setControls(false); return; }
          setControls(false);
          loadChapter(idx, 0);
        });
        return b;
      }
      function fillBtn(b, idx) {
        var ch = s.chapters[idx] || {};
        var t = ch.title || ch.name || ("第 " + (idx + 1) + " 话");
        b.__chIdx = idx;
        b.hidden = false;
        b.textContent = t;
        b.title = t;
        b.classList.toggle("on", idx === s.index);
      }

      var cols = mode === "grid" ? tocGridCols() : 1;
      var rowH = mode === "grid" ? 52 : 44;
      s._tocRowH = rowH; s._tocCols = cols;
      box.scrollTop = 0;

      if (window.YMVirtualList) {
        var count = mode === "grid" ? Math.ceil(order.length / cols) : order.length;
        var vl = window.YMVirtualList.mount(box, {
          rowHeight: rowH,
          count: count,
          overscan: 8,
          createItem: function (slot) {
            if (mode === "grid") {
              var row = document.createElement("div");
              row.className = "cr-toc-row";
              row.style.gridTemplateColumns = "repeat(" + cols + ", minmax(0, 1fr))";
              var btns = [];
              for (var j = 0; j < cols; j++) { var b = makeBtn(); btns.push(b); row.appendChild(b); }
              row.__btns = btns;
              return row;
            }
            return makeBtn();
          },
          renderItem: function (pos, child) {
            if (mode === "grid") {
              var btns = child.__btns || [];
              for (var j = 0; j < btns.length; j++) {
                var cp = pos * cols + j, b = btns[j];
                if (cp < order.length) fillBtn(b, order[cp]);
                else { b.hidden = true; b.__chIdx = -1; }
              }
            } else {
              if (pos < order.length) fillBtn(child, order[pos]);
              else { child.hidden = true; child.__chIdx = -1; }
            }
          }
        });
        s._tocRendered = true;
        var cp = order.indexOf(s.index);
        var rowIdx = cp >= 0 ? Math.floor(cp / cols) : 0;
        setTimeout(function () {
          if (s.disposed || !box.__ymVl) return;
          if (vl) vl.scrollToIndex(rowIdx, "center");
          if (window.__crTocUpd) window.__crTocUpd();
        }, 30);
        setTimeout(function () { if (!s.disposed && window.__crTocUpd) window.__crTocUpd(); }, 200);
        return;
      }
      box.innerHTML = "";
      var limit = Math.min(order.length, 120);
      for (var k = 0; k < limit; k++) {
        var idx = order[k], bb = makeBtn();
        fillBtn(bb, idx);
        box.appendChild(bb);
      }
      s._tocRendered = true;
      if (window.__crTocUpd) setTimeout(window.__crTocUpd, 30);
    }

      if (window.__crTocUpd) setTimeout(window.__crTocUpd, 30);

    // Tap vs Swipe detection on stage (both mouse & touch via pointer events)
    var stage = q("#cr-stage");
    var pStart = null;
    stage.addEventListener("pointerdown", function (e) {
      if (e.target && e.target.closest && e.target.closest("button, a, input, .cr-fail-card, .cr-page-retry")) { pStart = null; return; }
      if (e.button !== undefined && e.button !== 0) return;
      pStart = { x: e.clientX, y: e.clientY, t: Date.now(), st: q("#cr-scroll").scrollTop, sl: q("#cr-scroll").scrollLeft };
    });
    stage.addEventListener("pointerup", function (e) {
      if (e.target && e.target.closest && e.target.closest("button, a, input, .cr-fail-card, .cr-page-retry")) { pStart = null; return; }
      if (!pStart) return;
      var dx = e.clientX - pStart.x, dy = e.clientY - pStart.y;
      var dt = Date.now() - pStart.t;
      pStart = null;
      if (s.panel) return; // scrim handles dismissal when panel open
      // Horizontal swipe in horizontal modes
      if (s.settings.mode !== "vertical" && Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        var dir = dx < 0 ? 1 : -1;
        if (s.settings.mode === "rtl") dir = -dir;
        stepPage(dir);
        return;
      }
      // Tap: small movement & short duration
      if (Math.hypot(dx, dy) < 12 && dt < 500) {
        if (s.panel) { setControls(false); return; }
        var ry = e.clientY / (window.innerHeight || 800);
        var rx = (typeof e.clientX === "number" ? e.clientX : window.innerWidth / 2) / (window.innerWidth || 360);
        if (s.settings.mode === "vertical") { setControls(!s.controls); return; }
        if (s.controls) { setControls(false); return; }
        if (s.settings.disableTap) { if (rx >= 0.30 && rx <= 0.70) setControls(true); return; }
        if (s.settings.tapFlip !== false) {
          if (rx < 0.30) stepPage(s.settings.mode === "rtl" ? 1 : -1);
          else if (rx > 0.70) stepPage(s.settings.mode === "rtl" ? -1 : 1);
          else setControls(true);
          return;
        }
        if (rx >= 0.30 && rx <= 0.70) setControls(true);
      }
    });
    stage.addEventListener("pointercancel", function () { pStart = null; });

    // Bind UI controls
    q("#cr-back").onclick = function (e) { e.stopPropagation(); destroy(false); };
    q("#cr-prev").onclick = function (e) { e.stopPropagation(); if (s.index > 0) loadChapter(s.index - 1, 0); else toast("已经是第一章了"); };
    q("#cr-next").onclick = function (e) { e.stopPropagation(); if (s.index < s.chapters.length - 1) loadChapter(s.index + 1, 0); else toast("已经是最后一话了"); };
    q("#cr-btn-toc").onclick = function (e) { e.stopPropagation(); openPanel("toc"); };
    q("#cr-btn-set").onclick = function (e) { e.stopPropagation(); openPanel("settings"); };
    q("#cr-btn-cache").onclick = function (e) {
      if (e) e.stopPropagation();
      if (window.CacheHub) CacheHub.openSheet({ mediaType: "comic", source: s.source, drama: s.drama, chapters: s.chapters, index: s.index, images: s.images, referer: s.referer });
      else if (window.toast) toast("缓存模块尚未就绪");
    };
    q("#cr-btn-line").onclick = function (e) {
      e.stopPropagation();
      s.line = (s.line + 1) % LINES.length;
      s.settings.line = s.line;
      saveSettings(s.settings);
      toast("已切换至「" + LINES[s.line] + "」线路");
      if (s.images.length) {
        var cur = s.curPage;
        s.doneCount = 0; s.okCount = 0; s.errCount = 0;
        renderPagesDom();
        updateLoadBar();
        setTimeout(function () { goToPage(cur, true); }, 30);
      }
    };
    q("#cr-scrim").addEventListener("click", function () { setControls(false); });

    var seek = q("#cr-seek");
    seek.addEventListener("pointerdown", function () { s.seeking = true; });
    function onGlobalUp() { if (!s.disposed && s.seeking) { s.seeking = false; } }
    window.addEventListener("pointerup", onGlobalUp);
    seek.addEventListener("input", function () { goToPage(Math.max(0, Number(seek.value) - 1), true); });

    qa(".cr-mode-card").forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        var m = b.getAttribute("data-mode");
        if (s.settings.mode !== m) {
          s.settings.mode = m;
          applySettingsUi();
          renderPagesDom();
          goToPage(s.curPage, true);
          updateSeekUi();
        }
      };
    });
    qa(".cr-bg-sw[data-bg]").forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        s.settings.bg = b.getAttribute("data-bg");
        applySettingsUi();
      };
    });
    q("#cr-bg-open").onclick = function (e) {
      e.stopPropagation();
      if (!window.YMColorPalette) return;
      window.YMColorPalette.open(s.settings.bg, function (hex) {
        s.settings.bg = hex; applySettingsUi();
      }, function (hex) {
        s.settings.bg = hex; applySettingsUi();
      });
    };
    q("#cr-sw-noscale").onclick = function (e) {
      e.stopPropagation();
      s.settings.noScale = !s.settings.noScale;
      applySettingsUi();
      goToPage(s.curPage, true);
    };
    q("#cr-sw-tapdis").onclick = function (e) {
      e.stopPropagation();
      s.settings.disableTap = !s.settings.disableTap;
      applySettingsUi();
    };
    q("#cr-sw-tapflip").onclick = function (e) {
      e.stopPropagation();
      s.settings.tapFlip = !(s.settings.tapFlip !== false);
      applySettingsUi();
    };
    q("#cr-sw-volkey").onclick = function (e) {
      e.stopPropagation();
      s.settings.volumeFlip = !s.settings.volumeFlip;
      applySettingsUi();
      syncComicVolFlip();
    };
    q("#cr-toc-rev").onclick = function (e) { e.stopPropagation(); s.tocRev = !s.tocRev; s._tocRendered = false; renderToc(); };
    q("#cr-toc-close").onclick = function (e) { e.stopPropagation(); setControls(false); };

    // Keyboard navigation for desktop
    function onKey(e) {
      if (s.disposed) return;
      if (e.key === "ArrowRight") { e.preventDefault(); stepPage(s.settings.mode === "rtl" ? -1 : 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); stepPage(s.settings.mode === "rtl" ? 1 : -1); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); handleBack(); }
    }
    document.addEventListener("keydown", onKey, true);

    // Back overlay integration
    function handleBack() {
      if (s.panel) { setControls(false); return; }
      if (s.controls) { setControls(false); return; }
      destroy(false);
    }
    if (typeof Overlays !== "undefined") Overlays.push(handleBack);

    // TV remote key capture (D-pad navigation / back / menu)
    var prevTvCap = (window.TV && window.TV.capture) || null;
    function comicTvKey(name) {
      if (s.disposed) return false;
      if (s.panel) return false; // focus engine handles modal items; back handled via Overlays
      if (name === "back") { handleBack(); return true; }
      if (name === "menu") { setControls(!s.controls); return true; }
      if (s.controls) return false; // allow focus navigation in control bar
      if (name === "ok") { setControls(true); return true; }
      if (name === "up") { if (s.settings.mode === "vertical") q("#cr-scroll").scrollTop -= Math.round(q("#cr-scroll").clientHeight * 0.7); else stepPage(-1); return true; }
      if (name === "down") { if (s.settings.mode === "vertical") q("#cr-scroll").scrollTop += Math.round(q("#cr-scroll").clientHeight * 0.7); else stepPage(1); return true; }
      if (name === "left") { stepPage(s.settings.mode === "rtl" ? 1 : -1); return true; }
      if (name === "right") { stepPage(s.settings.mode === "rtl" ? -1 : 1); return true; }
      return false;
    }
    if (window.TV && typeof window.TV.setKeyCapture === "function") {
      try { window.TV.setKeyCapture(comicTvKey); } catch (_) {}
    }

    function destroy(immediate) {
      if (s.disposed) return;
      try { persistComicHistory(true); } catch (_) {}
      try { if (window.YMVolumeFlip) YMVolumeFlip.off(); } catch (_) {}
      s.disposed = true;
      resetImgPipeline();
      blobCache.forEach(function (ent) { try { URL.revokeObjectURL(ent.blobUrl); } catch (_) {} });
      blobCache.clear();
      document.body.classList.remove("cr-immersive");
      if (crImmOn && typeof call === "function") { crImmOn = false; call("device.fullscreen", { on: false }).catch(function () {}); }
      clearTimeout(s.saveTimer);
      clearTimeout(s.loadTimer);
      saveProgress();
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerup", onGlobalUp);
      if (typeof Overlays !== "undefined") {
        var i = Overlays.indexOf(handleBack);
        if (i >= 0) Overlays.splice(i, 1);
      }
      if (window.TV && typeof window.TV.setKeyCapture === "function") {
        try { window.TV.setKeyCapture(prevTvCap || null); } catch (_) {}
      }
      document.body.style.overflow = prevBodyOverflow;
      try { root.remove(); } catch (_) {}
    }
    root.__crDestroy = destroy;

    applySettingsUi();
    syncUiClasses();
    setControls(true);
    syncComicVolFlip();
    setTimeout(function () { if (!s.disposed && !s.panel && s.controls) setControls(false); }, 3400);
    loadChapter(s.index, s.startPage || 0);
    root.__crState = s;
    return root;
  }

  window.ComicReader = {
    open: ComicReaderOpen,
    readLast: readLastComic
  };
})();
