/* ==========================================================================
 * 优幕插件中心 + 专属红果插件接管（分类/榜单）
 * 全部组件自定义绘制，跟随全局主题 CSS 变量；不展示任何 JSON 数据链接。
 * ========================================================================== */
(function () {
  "use strict";
  var STYLE_ID = "plugin-hub-style";
  var CSS = `
.ph-wrap { padding: 14px 16px 40px; max-width: 1120px; margin: 0 auto; width: 100%; box-sizing: border-box; }
.ph-hero { position: relative; overflow: hidden; border-radius: 20px; padding: 18px 20px; background: linear-gradient(135deg, var(--primary-soft, rgba(255,90,90,.14)), var(--surface2, #1d1d22)); border: 1px solid var(--border, rgba(128,128,128,.16)); margin-bottom: 14px; }
.ph-hero-top { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
.ph-hero-icon { width: 52px; height: 52px; border-radius: 16px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: 800; color: #fff; background: linear-gradient(135deg, #ff5a4e, #ff8a3d); box-shadow: 0 8px 20px rgba(255,90,78,.25); }
.ph-hero-icon.neutral { background: linear-gradient(135deg, #6b7cff, #9d6bff); }
.ph-hero-title { font-size: 17px; font-weight: 700; color: var(--text); display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ph-hero-sub { font-size: 12.5px; color: var(--text2, var(--muted)); margin-top: 4px; line-height: 1.5; }
.ph-hero-body { flex: 1; min-width: 180px; }
.ph-hero-actions { display: flex; gap: 8px; flex-wrap: wrap; width: 100%; margin-top: 12px; }
.ph-card { background: var(--surface, #1b1b20); border: 1px solid var(--border, rgba(128,128,128,.14)); border-radius: 18px; padding: 16px; margin-bottom: 14px; box-sizing: border-box; min-width: 0; display: flex; flex-direction: column; }
.ph-card-head { display: flex; align-items: flex-start; gap: 13px; min-width: 0; }
.ph-badge { width: 46px; height: 46px; border-radius: 14px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; font-size: 21px; font-weight: 800; color: #fff; background: linear-gradient(135deg, #ff5347, #ff9638); }
.ph-badge.alt { background: linear-gradient(135deg, #4f7cff, #7f5bff); }
.ph-head-main { flex: 1; min-width: 0; }
.ph-title-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
.ph-title { font-size: 15.5px; font-weight: 700; color: var(--text); word-break: break-word; }
.ph-ver { font-size: 11px; font-weight: 600; color: var(--text3, var(--muted)); background: var(--surface3, rgba(128,128,128,.14)); border-radius: 7px; padding: 2px 7px; flex-shrink: 0; }
.ph-tag { font-size: 10.5px; font-weight: 600; border-radius: 7px; padding: 2px 7px; flex-shrink: 0; }
.ph-tag.use { color: #18b26b; background: rgba(24,178,107,.13); }
.ph-tag.upd { color: #d98612; background: rgba(217,134,18,.14); }
.ph-tag.ex { color: var(--primary); background: var(--primary-soft, rgba(255,80,80,.12)); }
.ph-desc { font-size: 12.5px; color: var(--text2, var(--muted)); line-height: 1.5; margin-top: 6px; word-break: break-word; }
.ph-menu-btn { width: 32px; height: 32px; border-radius: 10px; border: 1px solid transparent; background: transparent; color: var(--text2); display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; }
.ph-menu-btn:hover { background: var(--surface3); }
.ph-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--border, rgba(128,128,128,.1)); }
.ph-btn { border: 1px solid var(--border, rgba(128,128,128,.2)); background: var(--surface2); color: var(--text); font-size: 12.5px; font-weight: 600; padding: 7px 14px; border-radius: 11px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px; line-height: 1.2; transition: transform .12s, opacity .15s, background .15s; white-space: nowrap; }
.ph-btn:hover { filter: brightness(1.08); }
.ph-btn:active { transform: scale(.97); }
.ph-btn.primary { background: var(--primary); border-color: transparent; color: #fff; }
.ph-btn.soft { background: var(--primary-soft, rgba(255,80,80,.14)); color: var(--primary); border-color: transparent; }
.ph-btn.ghost { background: transparent; }
.ph-btn.warn { background: rgba(235,164,32,.14); color: #d99016; border-color: rgba(235,164,32,.25); }
.ph-btn.danger { color: #ef5350; background: rgba(239,83,80,.1); border-color: rgba(239,83,80,.2); }
.ph-btn.sm { padding: 6px 11px; font-size: 12px; border-radius: 9px; }
.ph-btn[disabled] { opacity: .55; pointer-events: none; }
.ph-state-line { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text3, var(--muted)); width: 100%; margin-bottom: 2px; }
.ph-dot { width: 8px; height: 8px; border-radius: 50%; background: #9e9e9e; flex-shrink: 0; }
.ph-dot.on { background: #1cc774; box-shadow: 0 0 0 4px rgba(28,199,116,.14); }
.ph-dot.busy { background: #f5a623; box-shadow: 0 0 0 4px rgba(245,166,35,.14); animation: phPulse 1.2s infinite; }
@keyframes phPulse { 50% { opacity: .45; } }
.ph-progress-box { width: 100%; background: var(--surface2); border-radius: 12px; padding: 10px 12px; box-sizing: border-box; }
.ph-bar-track { height: 6px; border-radius: 99px; background: var(--surface3, rgba(128,128,128,.2)); overflow: hidden; width: 100%; }
.ph-bar-fill { height: 100%; border-radius: 99px; background: linear-gradient(90deg, var(--primary), var(--primary2, #ff8a50)); transition: width .22s ease; }
.ph-prog-stats { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11.5px; color: var(--text2); margin-top: 7px; font-variant-numeric: tabular-nums; }
.ph-sec-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 18px 0 11px; flex-wrap: wrap; }
.ph-sec-title { font-size: 15px; font-weight: 700; color: var(--text); display: flex; align-items: center; gap: 8px; }
.ph-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; width: 100%; }
@media (max-width: 760px) { .ph-grid { grid-template-columns: minmax(0, 1fr); } .ph-wrap { padding: 10px 12px 32px; } .ph-card { padding: 14px; } }
.ph-sk { height: 178px; border-radius: 18px; background: linear-gradient(90deg, var(--surface2) 25%, var(--surface3) 50%, var(--surface2) 75%); background-size: 200% 100%; animation: phShimmer 1.4s infinite; }
@keyframes phShimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
.ph-menu-item { display: flex; align-items: center; gap: 10px; width: 100%; padding: 12px 13px; border-radius: 12px; border: none; background: transparent; color: var(--text); font-size: 13.5px; text-align: left; cursor: pointer; box-sizing: border-box; }
.ph-menu-item:hover, .ph-menu-item:active { background: var(--surface2); }
.ph-top-menu-btn { width: 36px; height: 36px; border-radius: 12px; flex-shrink: 0; margin-right: 6px; color: var(--text); display: flex; align-items: center; justify-content: center; background: transparent; border: none; cursor: pointer; }
.ph-top-menu-btn:active, .ph-top-menu-btn:hover { background: var(--surface3, rgba(128,128,128,.14)); }
  .ph-view-switch { display: inline-flex; align-items: center; padding: 3px; gap: 2px; border-radius: 11px; background: var(--surface2, rgba(128,128,128,.12)); border: 1px solid var(--border, rgba(128,128,128,.18)); flex-shrink: 0; }
  .ph-view-btn { width: 32px; height: 28px; border-radius: 8px; border: none; background: transparent; color: var(--text2, var(--muted)); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; transition: background .15s, color .15s; }
  .ph-view-btn.on { background: var(--surface, #fff); color: var(--primary); box-shadow: 0 2px 6px rgba(0,0,0,.12); }
  .ph-grid.view-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; width: 100%; align-items: stretch; }
  .ph-grid.view-list { display: flex; flex-direction: column; gap: 12px; width: 100%; }
  .ph-grid .ph-card { position: relative; overflow: hidden; margin-bottom: 0; border-radius: 20px; padding: 16px 16px 14px; border: 1px solid var(--border, rgba(128,128,128,.14)); background: var(--surface, #1b1b20); box-shadow: 0 4px 16px rgba(0,0,0,.05); transition: transform .16s ease, box-shadow .16s ease, border-color .16s ease; }
  .ph-grid .ph-card::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 3px; background: linear-gradient(90deg, var(--primary), rgba(255,160,80,.55), transparent 92%); opacity: .85; pointer-events: none; }
  @media (hover: hover) { .ph-grid .ph-card:hover { transform: translateY(-2px); box-shadow: 0 12px 28px rgba(0,0,0,.11); border-color: var(--primary-soft, rgba(255,90,80,.35)); } }
  .ph-badge.g0 { background: linear-gradient(135deg, #ff5347, #ff9638); box-shadow: 0 6px 14px rgba(255,83,71,.24); }
  .ph-badge.g1 { background: linear-gradient(135deg, #4f7cff, #9b59ff); box-shadow: 0 6px 14px rgba(79,124,255,.24); }
  .ph-badge.g2 { background: linear-gradient(135deg, #0fb89a, #2fd2b0); box-shadow: 0 6px 14px rgba(15,184,154,.24); }
  .ph-badge.g3 { background: linear-gradient(135deg, #ec4899, #a855f7); box-shadow: 0 6px 14px rgba(236,72,153,.24); }
  .ph-badge.g4 { background: linear-gradient(135deg, #f59e0b, #ef4444); box-shadow: 0 6px 14px rgba(245,158,11,.24); }
  .ph-card-type-pill { font-size: 10.5px; font-weight: 700; padding: 3px 8px; border-radius: 8px; background: var(--surface2, rgba(128,128,128,.12)); color: var(--text2, var(--muted)); flex-shrink: 0; }
  html body #ph-grid .ph-card-desc.ph-card-desc, html body .ph-grid .ph-card-desc.ph-card-desc { display: -webkit-box !important; -webkit-line-clamp: 2 !important; -webkit-box-orient: vertical !important; overflow: hidden !important; text-overflow: ellipsis !important; margin-top: 8px !important; padding-top: 0 !important; padding-bottom: 0 !important; box-sizing: border-box !important; font-size: 12.5px !important; line-height: 18px !important; height: 36px !important; max-height: 36px !important; min-height: 36px !important; word-break: break-all !important; }
  @media (max-width: 760px) { html body #ph-grid .ph-card-desc.ph-card-desc, html body .ph-grid .ph-card-desc.ph-card-desc { font-size: 12px !important; line-height: 17px !important; height: 34px !important; max-height: 34px !important; min-height: 34px !important; } }
  .ph-grid .ph-card-foot { margin-top: auto; }
  .ph-grid .ph-main-row { display: flex; gap: 8px; align-items: stretch; flex-wrap: wrap; }
  .ph-grid .ph-main-row .ph-btn.grow { flex: 1 1 auto; min-width: 0; }
  .ph-grid .ph-btn.primary { background: linear-gradient(135deg, var(--primary), var(--primary2, var(--primary))); box-shadow: 0 5px 14px rgba(255,80,80,.18); border-radius: 12px; padding: 10px 14px; }
  .ph-grid .ph-sub-actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; min-height: 32px; }
  .ph-grid .ph-local-ver { font-size: 11.5px; color: var(--text3, var(--muted)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  .ph-grid .ph-sub-right { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
  .ph-grid .ph-uninstall-btn { padding: 6px 10px; border-radius: 10px; font-size: 12px; }
  .ph-grid .ph-sub-right .ph-uninstall-btn[data-pact="uninstall"] { background: transparent; border: 1px solid var(--border, rgba(128,128,128,.18)); }
  .ph-grid .ph-menu-btn { width: 30px; height: 30px; background: var(--surface2, rgba(128,128,128,.1)); border-radius: 10px; font-size: 16px; }
  @media (max-width: 760px) {
    .ph-grid.view-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .ph-grid.view-grid .ph-card { padding: 12px 11px 10px; border-radius: 16px; }
    .ph-grid.view-grid .ph-badge { width: 36px; height: 36px; font-size: 17px; border-radius: 11px; }
    .ph-grid.view-grid .ph-card-head { gap: 8px; }
    .ph-grid.view-grid .ph-title { font-size: 14px; }

    .ph-grid.view-grid .ph-card-type-pill { display: none; }
    .ph-grid.view-grid .ph-main-row { flex-direction: column; gap: 6px; }
    .ph-grid.view-grid .ph-main-row .ph-btn { width: 100%; padding: 9px 8px; font-size: 12px; }
    .ph-grid.view-grid .ph-local-ver { font-size: 10.5px; }
    .ph-grid.view-grid .ph-uninstall-btn span { display: none; }
    .ph-grid.view-grid .ph-uninstall-btn { padding: 6px 8px; }
  }
.ph-drop-menu { position: fixed; width: 212px; background: var(--surface, #1f1f26); color: var(--text); border: 1px solid var(--border, rgba(128,128,128,.2)); border-radius: 15px; box-shadow: 0 14px 38px rgba(0,0,0,.24); padding: 7px; z-index: 16000; box-sizing: border-box; animation: phMenuIn .14s ease-out; }
@keyframes phMenuIn { from { opacity: 0; transform: translateY(-5px) scale(.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
.ph-drop-item { display: flex; align-items: center; gap: 10px; width: 100%; padding: 11px 12px; border: none; border-radius: 10px; background: transparent; color: var(--text); font-size: 13.5px; font-weight: 600; cursor: pointer; text-align: left; box-sizing: border-box; }
.ph-drop-item:hover, .ph-drop-item:active { background: var(--surface2, rgba(128,128,128,.14)); }
.ph-drop-arrow { margin-left: auto; opacity: .55; font-size: 15px; }

.ph-menu-item.danger { color: #ef5350; }
.ph-field { margin-bottom: 14px; }
.ph-label { display: block; font-size: 12.5px; font-weight: 600; color: var(--text2); margin-bottom: 7px; }
.ph-input { width: 100%; box-sizing: border-box; background: var(--surface2); border: 1px solid var(--border, rgba(128,128,128,.2)); color: var(--text); border-radius: 12px; padding: 11px 13px; font-size: 13.5px; outline: none; }
.ph-input:focus { border-color: var(--primary); }
.ph-switch-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 13px; background: var(--surface2); border-radius: 13px; margin-bottom: 14px; }
.ph-switch { position: relative; width: 42px; height: 24px; border-radius: 99px; background: var(--surface3); border: none; cursor: pointer; flex-shrink: 0; transition: background .2s; }
.ph-switch::after { content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; transition: left .2s; }
.ph-switch.on { background: var(--primary); }
.ph-switch.on::after { left: 21px; }
.ph-modal-btns { display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap; margin-top: 14px; }
.ph-copy-box { background: var(--surface2); border-radius: 13px; padding: 13px; font-size: 13px; color: var(--text); line-height: 1.7; word-break: break-all; margin-bottom: 10px; font-variant-numeric: tabular-nums; }
.ph-up-item { display: flex; align-items: center; justify-content: space-between; gap: 12px; background: var(--surface2); border-radius: 14px; padding: 13px; margin-bottom: 10px; }

/* r50: 网格两列卡片防挤压 —— 标题独立两行、徽标独立换行、底部状态与操作分行 */
.ph-grid.view-grid .ph-title-row { flex-wrap: nowrap !important; align-items: flex-start !important; gap: 4px !important; width: 100% !important; }
.ph-grid.view-grid .ph-title { flex: 1 1 auto !important; min-width: 0 !important; max-width: 100% !important; white-space: normal !important; word-break: break-word !important; overflow-wrap: anywhere !important; display: -webkit-box !important; -webkit-line-clamp: 2 !important; -webkit-box-orient: vertical !important; overflow: hidden !important; text-overflow: clip !important; line-height: 1.35 !important; max-height: 2.7em !important; height: auto !important; }
.ph-badges-row { display: flex !important; flex-wrap: wrap !important; align-items: center !important; gap: 4px !important; margin-top: 5px !important; min-width: 0 !important; width: 100% !important; box-sizing: border-box !important; }
.ph-badges-row .ph-ver, .ph-badges-row .ph-tag { flex-shrink: 0 !important; white-space: nowrap !important; font-size: 10.5px !important; padding: 2px 6px !important; line-height: 1.3 !important; }
.ph-badges-row .ph-card-type-pill { margin-left: auto !important; }
.ph-grid.view-grid .ph-card-desc.ph-card-desc { margin-top: 8px !important; }
.ph-grid.view-grid .ph-sub-actions { flex-direction: column !important; align-items: stretch !important; justify-content: flex-start !important; gap: 7px !important; min-height: 0 !important; }
.ph-grid.view-grid .ph-local-ver { display: block !important; width: 100% !important; min-width: 0 !important; max-width: 100% !important; line-height: 1.4 !important; box-sizing: border-box !important; }
.ph-grid.view-grid .ph-sub-right { display: flex !important; width: 100% !important; align-items: center !important; justify-content: flex-end !important; gap: 6px !important; box-sizing: border-box !important; }
.ph-grid.view-grid .ph-sub-right .ph-uninstall-btn { flex: 1 1 auto !important; min-width: 0 !important; padding: 6px 8px !important; justify-content: center !important; }
.ph-grid.view-grid .ph-sub-right .ph-menu-btn { flex: none !important; width: 32px !important; }

/* r51: 插件中心网格卡片底部按钮组彻底防溢出/防重叠（高优先级抗外部主题） */
html body #ph-grid .ph-card .ph-sub-actions { display: flex !important; flex-direction: column !important; align-items: stretch !important; justify-content: flex-start !important; gap: 8px !important; margin-top: 10px !important; width: 100% !important; min-width: 0 !important; box-sizing: border-box !important; }
html body #ph-grid .ph-card .ph-sub-topline { display: flex !important; flex-direction: row !important; align-items: center !important; justify-content: space-between !important; gap: 6px !important; width: 100% !important; min-width: 0 !important; min-height: 28px !important; box-sizing: border-box !important; }
html body #ph-grid .ph-card .ph-sub-topline .ph-local-ver { flex: 1 1 auto !important; display: block !important; min-width: 0 !important; width: auto !important; font-size: 11px !important; line-height: 1.4 !important; color: var(--text3, var(--muted)) !important; overflow: hidden !important; text-overflow: ellipsis !important; white-space: nowrap !important; }
html body #ph-grid .ph-card .ph-sub-topline .ph-menu-btn, html body #ph-grid .ph-card .ph-sub-more { flex: 0 0 30px !important; width: 30px !important; min-width: 30px !important; max-width: 30px !important; height: 28px !important; min-height: 28px !important; padding: 0 !important; margin: 0 !important; border-radius: 9px !important; display: inline-flex !important; align-items: center !important; justify-content: center !important; font-size: 16px !important; line-height: 1 !important; box-sizing: border-box !important; }
html body #ph-grid .ph-card .ph-sub-btnrow { display: grid !important; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) !important; gap: 8px !important; width: 100% !important; min-width: 0 !important; box-sizing: border-box !important; }
html body #ph-grid .ph-card .ph-sub-btnrow .ph-card-act { display: inline-flex !important; flex: 1 1 auto !important; align-items: center !important; justify-content: center !important; width: 100% !important; min-width: 0 !important; max-width: 100% !important; height: 32px !important; min-height: 32px !important; box-sizing: border-box !important; padding: 0 6px !important; margin: 0 !important; border-radius: 10px !important; font-size: 12px !important; font-weight: 600 !important; line-height: 1 !important; gap: 4px !important; white-space: nowrap !important; overflow: hidden !important; box-shadow: none !important; text-decoration: none !important; transform: none !important; }
html body #ph-grid .ph-card .ph-sub-btnrow .ph-card-act svg { width: 13px !important; height: 13px !important; min-width: 13px !important; max-width: 13px !important; min-height: 13px !important; max-height: 13px !important; flex: 0 0 13px !important; margin: 0 !important; padding: 0 !important; display: block !important; }
html body #ph-grid .ph-card .ph-sub-btnrow .ph-card-act span { display: inline-block !important; flex: 0 1 auto !important; min-width: 0 !important; overflow: hidden !important; text-overflow: clip !important; white-space: nowrap !important; line-height: 1 !important; }
html body #ph-grid .ph-card .ph-sub-btnrow .ph-card-export { color: var(--primary, #5b8cff) !important; background: var(--surface, #ffffff) !important; border: 1px solid var(--primary, #5b8cff) !important; }
html body #ph-grid .ph-card .ph-sub-btnrow .ph-card-uninstall { color: #e5484d !important; background: rgba(229, 72, 77, 0.06) !important; border: 1px solid rgba(229, 72, 77, 0.35) !important; }

@media (max-width: 760px) {
  .ph-grid.view-grid .ph-card-head { gap: 8px !important; align-items: flex-start !important; }
  .ph-grid.view-grid .ph-badge { width: 32px !important; height: 32px !important; font-size: 15px !important; border-radius: 10px !important; }
  .ph-grid.view-grid .ph-title { font-size: 13.5px !important; }
  .ph-grid.view-grid .ph-badges-row .ph-ver, .ph-grid.view-grid .ph-badges-row .ph-tag { font-size: 9.5px !important; padding: 1.5px 5px !important; }
  .ph-grid.view-grid .ph-local-ver { font-size: 10.5px !important; }
  .ph-grid.view-grid .ph-sub-right .ph-uninstall-btn { font-size: 11px !important; padding: 5px 6px !important; gap: 3px !important; }
  .ph-grid.view-grid .ph-uninstall-btn span { display: inline !important; }
}
@media (max-width: 340px) {
  .ph-grid.view-grid .ph-uninstall-btn span { display: none !important; }
  .ph-grid.view-grid .ph-sub-right .ph-uninstall-btn { flex: none !important; }
}

/* 分类 / 榜单 专属接管页 */
.phg-topbar-sub { font-size: 11px; color: var(--primary); background: var(--primary-soft); padding: 3px 9px; border-radius: 99px; font-weight: 600; }
.phg-main-tabs { display: flex; gap: 6px; padding: 10px 14px 4px; }
.phg-seg { display: flex; background: var(--surface2); border-radius: 13px; padding: 3px; gap: 3px; }
.phg-seg button { border: none; background: transparent; color: var(--text2); font-size: 13.5px; font-weight: 600; padding: 8px 22px; border-radius: 10px; cursor: pointer; }
.phg-seg button.on { background: var(--primary); color: #fff; box-shadow: 0 3px 10px rgba(0,0,0,.12); }
.phg-chips { display: flex; gap: 8px; overflow-x: auto; padding: 8px 14px 6px; scrollbar-width: none; -webkit-overflow-scrolling: touch; white-space: nowrap; flex-shrink: 0; }
.phg-chips::-webkit-scrollbar { display: none; }
.phg-chip { flex-shrink: 0; border: 1px solid var(--border, rgba(128,128,128,.14)); background: var(--surface2); color: var(--text2); font-size: 12.5px; padding: 7px 14px; border-radius: 99px; cursor: pointer; }
.phg-chip.on { background: var(--primary); color: #fff; border-color: transparent; font-weight: 600; }
.phg-filters { padding: 0 14px 6px; }
.phg-frow { display: flex; align-items: center; gap: 6px; overflow-x: auto; padding: 3px 0; scrollbar-width: none; white-space: nowrap; }
.phg-frow::-webkit-scrollbar { display: none; }
.phg-flabel { font-size: 11.5px; color: var(--text3); flex-shrink: 0; margin-right: 3px; }
.phg-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; } .phg-grid-wrap { padding: 6px 14px 32px; box-sizing: border-box; }
body.plugin-active .v3-cat-bar .tabs, body.plugin-active .catalog-nav .tabs { gap: 10px !important; }
body.plugin-active .v3-cat-bar .tab, body.plugin-active .catalog-nav .tab { flex: 0 0 auto !important; min-width: 60px !important; padding-left: 14px !important; padding-right: 14px !important; white-space: nowrap !important; box-sizing: border-box !important; font-size: 14px !important; }
.phg-grid { display: grid !important; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)) !important; gap: 14px; width: 100%; }
@media (max-width: 640px) { .phg-grid { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; gap: 9px; } }
.phg-grid .card { min-width: 0; }
.phg-more { display: flex; justify-content: center; padding: 16px 0; }
.ph-topbar { gap: 2px; }
.ph-back-btn { flex: none; margin-left: 2px; }
.ph-btn svg { width: 14px; height: 14px; flex: 0 0 14px; display: block; }
.ph-badge svg { width: 20px; height: 20px; display: block; }
.ph-hero-icon svg { width: 26px; height: 26px; display: block; }
.ph-hero-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.ph-btn.danger-outline { background: rgba(239,83,80,.08); color: #ef5350; border-color: rgba(239,83,80,.26); }
.ph-uninstall-btn { height: 28px !important; min-height: 28px !important; padding: 0 11px !important; border-radius: 9px !important; font-size: 12px !important; font-weight: 500 !important; gap: 5px !important; display: inline-flex !important; align-items: center !important; justify-content: center !important; line-height: 1 !important; white-space: nowrap !important; background: rgba(239,83,80,.07) !important; border: 1px solid rgba(239,83,80,.22) !important; color: #e05252 !important; box-shadow: none !important; vertical-align: middle !important; }
.ph-uninstall-btn:hover { background: rgba(239,83,80,.14) !important; border-color: rgba(239,83,80,.36) !important; }
.ph-uninstall-btn svg, .ph-uninstall-btn svg * { pointer-events: none; }
.ph-uninstall-btn svg { width: 12px !important; height: 12px !important; min-width: 12px !important; max-width: 12px !important; min-height: 12px !important; max-height: 12px !important; flex: 0 0 12px !important; display: block !important; margin: 0 !important; padding: 0 !important; }
.ph-btn.danger-outline:hover { background: rgba(239,83,80,.16); }
.ph-btn.danger-solid { background: linear-gradient(135deg,#ef5350,#ff7a45); border-color: transparent; color: #fff; }
.ph-sub-actions { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 10px; width: 100%; flex-wrap: wrap; }
.ph-local-ver { font-size: 11.5px; color: var(--text3, var(--muted)); display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
.ph-sub-right { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
.ph-main-row { display: flex; align-items: center; gap: 8px; width: 100%; flex-wrap: wrap; }
.ph-main-row .ph-btn.grow { flex: 1; min-width: 120px; }
.ph-guide-box { background: var(--surface2); border: 1px solid var(--border, rgba(128,128,128,.12)); border-radius: 13px; padding: 11px 13px; font-size: 12.5px; line-height: 1.65; color: var(--text2); margin-bottom: 12px; }
.ph-textarea { width: 100%; min-height: 92px; box-sizing: border-box; border-radius: 12px; border: 1px solid var(--border, rgba(128,128,128,.22)); background: var(--surface2); color: var(--text); padding: 10px 12px; font-size: 13px; line-height: 1.5; resize: vertical; outline: none; font-family: inherit; }
.ph-textarea:focus { border-color: var(--primary); }
.ph-spin-ring { width: 38px; height: 38px; border-radius: 50%; border: 3px solid var(--primary-soft, rgba(255,90,90,.2)); border-top-color: var(--primary, #ff5347); animation: phSpinAnim .85s linear infinite; margin: 6px auto 14px; }
@keyframes phSpinAnim { to { transform: rotate(360deg); } }
.ph-launch-title { text-align: center; font-size: 15px; font-weight: 700; color: var(--text); }
.ph-launch-sub { text-align: center; font-size: 12.5px; color: var(--text2); margin-top: 7px; line-height: 1.5; min-height: 18px; }

/* r15: 插件分类页全宽对齐大卡网格 */
body .category-page.phg-page { padding: 0 !important; margin: 0 !important; max-width: none !important; width: 100% !important; box-sizing: border-box !important; }
body .category-page.phg-page > .topbar { padding-left: 12px !important; padding-right: 12px !important; }
body .phg-page .phg-main-tabs { padding: 8px 12px 2px !important; }
body .phg-page .phg-seg { flex: 1 1 auto; display: flex; width: 100%; box-sizing: border-box; }
body .phg-page .phg-seg button { flex: 1 1 0; padding: 8px 12px !important; font-size: 13.5px !important; }
body .phg-page .phg-chips { padding: 8px 12px 4px !important; gap: 7px !important; }
body .phg-page .phg-chip { padding: 7px 13px !important; font-size: 12.5px !important; }
body .phg-page .phg-filters { padding: 0 12px 4px !important; }
body .category-page.phg-page .phg-grid-wrap { padding: 8px 12px calc(96px + var(--safe-b, 0px)) !important; margin: 0 !important; width: 100% !important; max-width: none !important; box-sizing: border-box !important; }
body .category-page.phg-page .phg-grid.card-grid { display: grid !important; padding: 0 !important; margin: 0 !important; width: 100% !important; max-width: none !important; min-width: 0 !important; gap: 13px 10px !important; align-items: start !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
body .category-page.phg-page .phg-grid.card-grid .card { width: 100% !important; min-width: 0 !important; max-width: 100% !important; margin: 0 !important; box-sizing: border-box !important; padding: 6px 6px 7px !important; border-radius: 13px !important; }
body .category-page.phg-page .phg-grid.card-grid .card-title { font-size: 13px !important; line-height: 1.38 !important; margin-top: 6px !important; }
body .category-page.phg-page .phg-grid.card-grid .category-card-meta { font-size: 11px !important; margin-top: 3px !important; }
@media (min-width: 480px) { body .category-page.phg-page .phg-grid.card-grid { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; gap: 15px 12px !important; } }
@media (min-width: 700px) { body .category-page.phg-page .phg-grid.card-grid { grid-template-columns: repeat(4, minmax(0, 1fr)) !important; gap: 16px 14px !important; } }
@media (min-width: 1024px) { body .category-page.phg-page .phg-grid.card-grid { grid-template-columns: repeat(5, minmax(0, 1fr)) !important; gap: 18px 16px !important; } }

/* 插件分类加载骨架：使用全局主题骨架样式 .sk，强制覆盖高度不被 ui-v3 压扁 */
body .category-page.phg-page .phg-sk-item { min-width: 0 !important; width: 100% !important; }
body .category-page.phg-page .phg-sk-item .sk-cover { display: block !important; width: 100% !important; height: 0 !important; padding-bottom: 140% !important; aspect-ratio: auto !important; border-radius: 13px !important; margin: 0 !important; }
body .category-page.phg-page .phg-sk-item .sk-line { height: 11px !important; margin: 8px 0 0 !important; }
body .category-page.phg-page .phg-sk-chip.sk { flex: 0 0 68px !important; width: 68px !important; height: 30px !important; border-radius: 999px !important; }
`;

  function injectStyle() {
    if (!document.getElementById(STYLE_ID)) {
      var st = document.createElement("style");
      st.id = STYLE_ID;
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    if (!document.getElementById("ph-v2-style")) {
      var v2 = document.createElement("style");
      v2.id = "ph-v2-style";
      v2.textContent = V2_CSS;
      document.head.appendChild(v2);
    }
    if (!document.getElementById("ph-card-v3-css")) {
      var v3 = document.createElement("style");
      v3.id = "ph-card-v3-css";
      v3.textContent = PH_CARD_V3_CSS;
      document.head.appendChild(v3);
    }
  }

  var PH_CARD_V3_CSS = [
    'html body .ph-grid .ph-card.ph-card-v2 { padding:10px 11px 9px !important; }',
    'html body .ph-grid .ph-card.ph-card-v2 .ph-v2-top { gap:8px !important; min-height:34px; }',
    'html body .ph-grid .ph-card.ph-card-v2 .ph-v2-badge-wrap { width:34px !important; height:34px !important; flex:0 0 34px !important; }',
    'html body .ph-grid .ph-card.ph-card-v2 .ph-badge { width:34px !important; height:34px !important; font-size:15px !important; border-radius:10px !important; }',
    'html body .ph-grid .ph-card.ph-card-v2 .ph-v2-hd { flex:1 1 auto !important; min-width:0 !important; display:block !important; }',
    'html body .ph-grid .ph-card.ph-card-v2 .ph-title { display:block !important; width:auto !important; max-width:100% !important; flex:none !important; font-size:13.5px !important; line-height:19px !important; font-weight:700 !important; white-space:nowrap !important; overflow:hidden !important; text-overflow:clip !important; letter-spacing:-.1px !important; }',
    'html body .ph-grid .ph-card.ph-card-v2 .ph-card-more-v2 { width:22px !important; flex:0 0 22px !important; margin-right:-3px !important; margin-left:0 !important; height:28px !important; }',
    'html body .ph-grid .ph-card.ph-card-v2 .ph-v2-subline { display:flex !important; width:100% !important; max-width:100% !important; margin-top:5px !important; font-size:10.5px !important; line-height:14px !important; height:14px !important; color:var(--text3,var(--muted)) !important; white-space:nowrap !important; overflow:visible !important; text-overflow:clip !important; align-items:center !important; gap:3px !important; }',
    'html body .ph-grid .ph-card.ph-card-v2 .ph-v2-subline span { flex:none !important; }',
    'html body .ph-grid.view-list .ph-card.ph-card-v2 { grid-template-areas:"top foot" "sub foot" "desc foot" !important; column-gap:12px !important; row-gap:2px !important; padding:10px 13px !important; }',
    'html body .ph-grid.view-list .ph-card.ph-card-v2 .ph-v2-top { grid-area:top !important; }',
    'html body .ph-grid.view-list .ph-card.ph-card-v2 .ph-v2-subline { grid-area:sub !important; margin-top:0 !important; }',
    'html body .ph-grid.view-list .ph-card.ph-card-v2 .ph-desc { grid-area:desc !important; -webkit-line-clamp:1 !important; height:17px !important; line-height:17px !important; margin-top:2px !important; }',
    'html body .ph-grid.view-list .ph-card.ph-card-v2 .ph-v2-foot, html body .ph-grid.view-list .ph-card.ph-card-v2 .ph-v2-prog { grid-area:foot !important; margin-top:0 !important; }',
    '.ph-no-anim, html body .ph-grid .ph-card-v2.ph-no-anim { animation:none !important; transition:none !important; }'
  ].join("\n");

  function dotsVsvg(size) {
    return '<svg viewBox="0 0 24 24" width="' + (size || 18) + '" height="' + (size || 18) + '" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.85"/><circle cx="12" cy="12" r="1.85"/><circle cx="12" cy="19" r="1.85"/></svg>';
  }
  function menuSvg(kind) {
    var paths = {
      import: '<path d="M12 3v11m0 0l-4-4m4 4l4-4M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
      export: '<path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
      refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
      check: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.2l2.3 2.3 4.7-5"/>',
      bridge: '<path d="M5 12.5a10 10 0 0 1 14 0M8.2 15.7a5.5 5.5 0 0 1 7.6 0"/><circle cx="12" cy="19" r="1.2" fill="currentColor"/>',
      trash: '<path d="M3.5 6h17M8.5 6V4h7v2M6 6l.8 14h10.4L18 6M10 10v6M14 10v6"/>',
      stop: '<circle cx="12" cy="12" r="8.5"/><rect x="8.8" y="8.8" width="6.4" height="6.4" rx="1.2"/>',
      download: '<path d="M12 4v10m0 0l-4-4m4 4l4-4M5 19h14"/>',
      open: '<path d="M9 5l7 7-7 7"/>'
    };
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[kind] || paths.open) + '</svg>';
  }

  /* Unified anchored dropdown menu (top-right overflow + card ⋮ + long-press). */
  var dropMenus = [];
  function closeDropMenus() {
    while (dropMenus.length) {
      var m = dropMenus.pop();
      try { m.cleanup(); } catch (_) {}
      try { m.el.remove(); } catch (_) {}
    }
    if (typeof Overlays !== "undefined") {
      for (var i = Overlays.length - 1; i >= 0; i--) {
        if (Overlays[i] && Overlays[i].__ymDropCloser) Overlays.splice(i, 1);
      }
    }
  }
  function openDropMenu(anchorOrPoint, items, opts) {
    opts = opts || {};
    var keepOthers = false;
    closeDropMenus();
    var menu = el('<div class="ph-drop-menu ph-drop-v2" role="menu"></div>');
    var html = "";
    (items || []).forEach(function (it, idx) {
      if (!it) return;
      if (it.sep) { html += '<div class="ph-drop-sep"></div>'; return; }
      var ic = it.iconHtml || (it.icon ? menuSvg(it.icon) : "");
      var dot = it.dot ? '<span class="ph-menu-red-dot"></span>' : '';
      var stDot = it.statusDot ? '<span class="ph-dot ' + esc(it.statusDot) + '"></span>' : '';
      html += '<button type="button" class="ph-drop-item' + (it.danger ? ' danger' : '') + '" role="menuitem" data-idx="' + idx + '">' +
        (stDot || (ic ? '<span class="ph-drop-ico">' + ic + '</span>' : '')) +
        '<span class="ph-drop-lbl">' + esc(it.label) + '</span>' + dot +
        (it.arrow ? '<span class="ph-drop-arrow">›</span>' : '') +
        '</button>';
    });
    menu.innerHTML = html;
    document.body.appendChild(menu);

    var mw = menu.offsetWidth || 208, mh = menu.offsetHeight || 220;
    var left, top;
    if (anchorOrPoint && typeof anchorOrPoint.getBoundingClientRect === "function") {
      var r = anchorOrPoint.getBoundingClientRect();
      left = (opts.align === "left" ? r.left : r.right - mw);
      top = r.bottom + 6;
      if (top + mh > window.innerHeight - 10) top = Math.max(10, r.top - mh - 6);
    } else {
      var px = (anchorOrPoint && anchorOrPoint.x) || window.innerWidth / 2;
      var py = (anchorOrPoint && anchorOrPoint.y) || 140;
      left = px - 24;
      top = py + 8;
      if (top + mh > window.innerHeight - 10) top = Math.max(10, py - mh - 8);
    }
    left = Math.max(10, Math.min(window.innerWidth - mw - 10, left));
    top = Math.max(8, Math.min(window.innerHeight - mh - 8, top));
    menu.style.left = Math.round(left) + "px";
    menu.style.top = Math.round(top) + "px";

    var rec = { el: menu, cleanup: function () {} };
    function onDoc(e) {
      if (!menu.isConnected) { cleanup(); return; }
      if (menu.contains(e.target)) return;
      if (anchorOrPoint && typeof anchorOrPoint.contains === "function" && anchorOrPoint.contains(e.target)) return;
      closeDropMenus();
    }
    function onScroll(e) { if (menu.contains(e.target)) return; closeDropMenus(); }
    function onKey(e) { if (e.key === "Escape") closeDropMenus(); }
    function cleanup() {
      document.removeEventListener("pointerdown", onDoc, true);
      document.removeEventListener("touchstart", onDoc, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll, true);
      window.removeEventListener("keydown", onKey, true);
    }
    rec.cleanup = cleanup;
    dropMenus.push(rec);

    function closer() { closeDropMenus(); }
    closer.__ymDropCloser = true;
    if (typeof Overlays !== "undefined") Overlays.push(closer);

    menu.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest("[data-idx]") : null;
      if (!btn) return;
      e.preventDefault(); e.stopPropagation();
      var idx = Number(btn.getAttribute("data-idx"));
      var item = items[idx];
      closeDropMenus();
      if (item && item.onClick) setTimeout(function () { try { item.onClick(); } catch (err) { toast(err && err.message || "操作失败"); } }, 10);
    });
    setTimeout(function () {
      if (!menu.isConnected) return;
      document.addEventListener("pointerdown", onDoc, true);
      document.addEventListener("touchstart", onDoc, true);
      window.addEventListener("scroll", onScroll, true);
      window.addEventListener("resize", onScroll, true);
      window.addEventListener("keydown", onKey, true);
    }, 0);
    return menu;
  }
  window.YMHubMenu = { open: openDropMenu, close: closeDropMenus };

  var V2_CSS = `
  html body .ph-top-deact { height:30px; padding:0 11px; border-radius:99px; border:1px solid rgba(229,72,77,.2); background:rgba(229,72,77,.08); color:#e5484d; font-size:12px; font-weight:600; display:inline-flex; align-items:center; justify-content:center; gap:5px; cursor:pointer; flex:none; white-space:nowrap; box-shadow:none !important; margin-right:2px; }
  html body .ph-top-deact:active { transform:scale(.96); }
  html body .ph-top-deact svg { width:13px !important; height:13px !important; min-width:13px; display:block; }
  html body .topbar.ph-top-menu-btn, html body .ph-top-menu-btn.icon-btn { width:36px; height:36px; min-width:36px; border-radius:11px; margin-right:2px; flex:none; color:var(--text); background:transparent; display:inline-flex; align-items:center; justify-content:center; }
  html body .ph-drop-menu.ph-drop-v2 { width:212px; padding:6px; border-radius:14px; border:1px solid var(--border,rgba(128,128,128,.16)); background:var(--surface,#fff); color:var(--text); box-shadow:0 14px 36px rgba(0,0,0,.16), 0 2px 8px rgba(0,0,0,.05); z-index:19000; animation:phMenuIn .14s ease-out; box-sizing:border-box; }
  html body .ph-drop-v2 .ph-drop-item { min-height:40px; padding:0 10px; border-radius:9px; font-size:13px; font-weight:500; gap:10px; color:var(--text); display:flex; align-items:center; }
  html body .ph-drop-v2 .ph-drop-item.danger { color:#e5484d !important; }
  html body .ph-drop-v2 .ph-drop-ico { width:18px; height:18px; flex:0 0 18px; display:inline-flex; align-items:center; justify-content:center; opacity:.82; color:inherit; }
  html body .ph-drop-v2 .ph-drop-ico svg { display:block; }
  html body .ph-drop-v2 .ph-drop-lbl { flex:1; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-align:left; }
  html body .ph-drop-v2 .ph-drop-arrow { font-size:16px; opacity:.4; margin-left:4px; }
  html body .ph-drop-v2 .ph-dot { width:7px; height:7px; margin:0 5px; flex:0 0 7px; }
  .ph-drop-sep { height:1px; background:var(--border,rgba(128,128,128,.12)); margin:4px 8px; }
  .ph-menu-red-dot { width:7px; height:7px; border-radius:50%; background:#ff3b30; flex:none; margin-left:6px; }

  /* Clean toolbar & spacing (both Android merged & Windows desktop) */
  html body .ph-clean-bar { display:flex !important; align-items:center; gap:8px; margin:0 0 12px !important; padding:2px 0 0 !important; }
  html body .ph-search-wrap { height:40px !important; border-radius:13px !important; padding:0 12px !important; background:var(--surface,#fff) !important; border:1px solid var(--border,rgba(128,128,128,.15)) !important; }
  html body input.ph-search-input, html body input.exp-search { background:transparent !important; background-color:transparent !important; border:0 !important; box-shadow:none !important; -webkit-appearance:none !important; appearance:none !important; outline:none !important; height:100% !important; flex:1 !important; min-width:0 !important; }
  html body .ph-search-wrap input::-webkit-search-cancel-button, html body .exp-search-wrap input::-webkit-search-cancel-button { -webkit-appearance:none !important; appearance:none !important; display:none !important; }
  html body .ph-view-switch.ph-view-switch { height:40px !important; padding:3px !important; border-radius:13px !important; background:var(--surface,#fff) !important; border:1px solid var(--border,rgba(128,128,128,.15)) !important; display:inline-flex !important; flex-direction:row !important; gap:2px !important; }
  html body .ph-view-switch .ph-view-btn { width:34px !important; height:32px !important; min-width:34px !important; border-radius:10px !important; padding:0 !important; }
  html body .ph-view-switch .ph-view-btn.on { background:var(--primary) !important; color:#fff !important; }
  html body .ph-type-tabs { margin:0 0 10px !important; padding:2px 0 10px !important; gap:7px !important; min-height:42px; }
  html body .ph-type-pill { padding:6px 13px !important; font-size:12px !important; border-radius:10px !important; line-height:1.2 !important; }
  html body .ph-wrap:not(.ph-embed-wrap) { padding:16px 24px 44px !important; max-width:1240px !important; margin:0 auto !important; width:100%; box-sizing:border-box; }
  html body .ph-wrap.ph-embed-wrap { padding:0 12px 26px !important; max-width:none !important; width:100%; box-sizing:border-box; }
  html body .plugin-center-page > .topbar.ph-topbar { padding-left:20px !important; padding-right:14px !important; }
  html body .ph-grid { margin-top:4px !important; width:100%; }
  html body .ph-grid.view-grid { display:grid !important; grid-template-columns:repeat(2,minmax(0,1fr)) !important; gap:10px !important; align-items:stretch !important; grid-auto-rows:auto !important; }
  html body .ph-grid.view-list { display:flex !important; flex-direction:column !important; gap:10px !important; }

  /* Compact uniform v2 plugin cards — zero button stacks, zero blank holes */
  html body .ph-grid .ph-card.ph-card-v2 { position:relative; display:flex !important; flex-direction:column !important; margin:0 !important; padding:11px 11px 9px !important; border-radius:16px !important; background:var(--surface,#fff) !important; border:1px solid var(--border,rgba(128,128,128,.14)) !important; box-shadow:0 2px 8px rgba(0,0,0,.03) !important; min-width:0; overflow:hidden; cursor:pointer; user-select:none; -webkit-user-select:none; -webkit-touch-callout:none; box-sizing:border-box; transition:transform .15s ease, border-color .18s ease, box-shadow .18s ease; animation:phCardIn .26s ease both; }
  html body .ph-grid .ph-card.ph-card-v2::before { display:none !important; }
  html body .ph-grid .ph-card.ph-card-v2.is-active-card { border-color:color-mix(in srgb, var(--primary) 40%, transparent) !important; background:color-mix(in srgb, var(--surface,#fff) 96%, var(--primary) 4%) !important; }
  @media (hover:hover) { html body .ph-grid .ph-card.ph-card-v2:hover { transform:translateY(-2px); box-shadow:0 8px 22px rgba(0,0,0,.08) !important; border-color:var(--primary) !important; } }
  html body .ph-grid .ph-card.ph-card-v2:active { transform:scale(.985); }
  @keyframes phCardIn { from { opacity:0; transform:translateY(6px); } to { opacity:1; transform:translateY(0); } }
  html body .ph-v2-top { display:flex; align-items:center; gap:9px; min-width:0; width:100%; }
  html body .ph-grid .ph-card.ph-card-v2 .ph-badge { width:38px !important; height:38px !important; min-width:38px !important; max-width:38px !important; border-radius:11px !important; font-size:16px !important; flex:none !important; margin:0 !important; padding:0 !important; }
  html body .ph-v2-badge-wrap { position:relative; flex:none; width:38px; height:38px; }
  .ph-card-upd-dot { position:absolute; top:-3px; right:-3px; width:9px; height:9px; border-radius:50%; background:#ff3b30; border:2px solid var(--surface,#fff); box-sizing:content-box; z-index:2; }
  html body .ph-v2-hd { flex:1; min-width:0; display:flex; flex-direction:column; justify-content:center; gap:3px; }
  html body .ph-grid .ph-card.ph-card-v2 .ph-title { display:block !important; width:100% !important; max-width:100% !important; font-size:13.5px !important; font-weight:700 !important; line-height:19px !important; max-height:19px !important; white-space:nowrap !important; overflow:hidden !important; text-overflow:ellipsis !important; word-break:keep-all !important; -webkit-line-clamp:1 !important; }
  html body .ph-v2-subline { display:flex; align-items:center; gap:5px; font-size:10.5px; color:var(--text3,var(--muted)); line-height:14px; height:14px; min-width:0; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
  html body .ph-grid .ph-card.ph-card-v2 .ph-menu-btn.ph-card-more-v2 { width:26px !important; height:28px !important; min-width:26px !important; max-width:26px !important; min-height:28px !important; height:28px !important; flex:0 0 26px !important; margin:0 -2px 0 0 !important; padding:0 !important; border:0 !important; border-radius:8px !important; background:transparent !important; color:var(--text3,var(--muted)) !important; display:inline-flex !important; align-items:center !important; justify-content:center !important; cursor:pointer; font-size:0 !important; }
  html body .ph-card-more-v2:active { background:var(--surface2,rgba(128,128,128,.12)) !important; }
  html body .ph-grid .ph-card.ph-card-v2 .ph-card-desc.ph-card-desc { display:-webkit-box !important; margin:9px 0 0 !important; font-size:11.5px !important; line-height:16px !important; height:32px !important; min-height:32px !important; max-height:32px !important; -webkit-line-clamp:2 !important; -webkit-box-orient:vertical !important; overflow:hidden !important; color:var(--text2,var(--muted)) !important; word-break:break-word !important; }
  html body .ph-v2-foot { margin-top:auto !important; padding-top:8px !important; border-top:1px solid var(--border,rgba(128,128,128,.08)); display:flex !important; flex-direction:row !important; align-items:center !important; justify-content:space-between !important; gap:6px; width:100%; min-height:35px; box-sizing:border-box; }
  html body .ph-v2-status { flex:1; min-width:0; display:flex; align-items:center; gap:5px; font-size:10.5px; color:var(--text3,var(--muted)); white-space:nowrap; overflow:hidden; }
  html body .ph-v2-status > span:last-child { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; min-width:0; }
  .ph-v2-sdot { width:6px; height:6px; border-radius:50%; background:#b9bec8; flex:none; }
  .ph-v2-sdot.on { background:#18b26b; box-shadow:0 0 0 3px rgba(24,178,107,.12); }
  html body .ph-grid .ph-card.ph-card-v2 .ph-v2-chip { flex:none !important; width:auto !important; height:26px !important; min-height:26px !important; padding:0 10px !important; border-radius:8px !important; border:0 !important; background:var(--primary-soft,rgba(255,92,138,.12)) !important; color:var(--primary) !important; font-size:11px !important; font-weight:600 !important; line-height:26px !important; display:inline-flex !important; align-items:center !important; justify-content:center !important; cursor:pointer; box-shadow:none !important; white-space:nowrap !important; }
  html body .ph-grid .ph-card.ph-card-v2 .ph-v2-chip.neutral { background:var(--surface2,rgba(128,128,128,.1)) !important; color:var(--text2,var(--text)) !important; }
  html body .ph-grid .ph-card.ph-card-v2 .ph-v2-chip.warn { background:rgba(235,164,32,.14) !important; color:#d98612 !important; }

  /* Compact in-card download progress (single neat block, fixed height) */
  html body .ph-v2-prog { margin-top:auto; padding-top:8px; border-top:1px solid var(--border,rgba(128,128,128,.08)); min-height:48px; box-sizing:border-box; }
  .ph-v2-prog-top { display:flex; align-items:center; justify-content:space-between; gap:6px; font-size:10.5px; margin-bottom:6px; color:var(--text2,var(--muted)); font-variant-numeric:tabular-nums; }
  .ph-v2-prog-top b { color:var(--primary); font-weight:700; }
  .ph-v2-prog-btns { display:flex; gap:8px; flex:none; }
  .ph-v2-linkbtn { border:0; background:transparent; color:var(--primary); font-size:10.5px; font-weight:600; padding:0 2px; cursor:pointer; }
  .ph-v2-linkbtn.muted { color:var(--text3,var(--muted)); }

  /* List view horizontal compact card */
  html body .ph-grid.view-list .ph-card.ph-card-v2 { display:grid !important; grid-template-columns:minmax(0,1fr) auto !important; grid-template-areas:"top foot" "desc foot" !important; column-gap:10px !important; align-items:center !important; padding:11px 13px !important; }
  html body .ph-grid.view-list .ph-card.ph-card-v2 .ph-v2-top { grid-area:top; }
  html body .ph-grid.view-list .ph-card.ph-card-v2 .ph-card-desc.ph-card-desc { grid-area:desc; height:17px !important; min-height:17px !important; max-height:17px !important; line-height:17px !important; -webkit-line-clamp:1 !important; margin-top:5px !important; }
  html body .ph-grid.view-list .ph-card.ph-card-v2 .ph-v2-foot { grid-area:foot; border-top:0 !important; padding-top:0 !important; min-height:0 !important; margin-top:0 !important; }
  html body .ph-grid.view-list .ph-card.ph-card-v2 .ph-v2-status { display:none !important; }
  html body .ph-grid.view-list .ph-card.ph-card-v2 .ph-v2-prog { grid-area:foot; border-top:0 !important; padding-top:0 !important; min-height:0 !important; width:176px; }
  @media (max-width:380px) { html body .ph-grid.view-list .ph-card.ph-card-v2 .ph-v2-prog { width:140px; } }

  /* Shimmer skeleton loading cards */
  .ph-sk-v2 { border-radius:16px; padding:12px; border:1px solid var(--border,rgba(128,128,128,.1)); background:var(--surface,#fff); box-sizing:border-box; display:flex; flex-direction:column; gap:10px; min-height:150px; animation:phSkFade .3s ease both; }
  .ph-sk-v2-top { display:flex; align-items:center; gap:9px; }
  .ph-sk-ava, .ph-sk-bar { position:relative; overflow:hidden; background:var(--surface2,rgba(128,128,128,.11)); }
  .ph-sk-ava::after, .ph-sk-bar::after { content:""; position:absolute; inset:0; transform:translateX(-100%); background:linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent); animation:phSkSweep 1.35s infinite ease-in-out; }
  .ph-sk-ava { width:38px; height:38px; border-radius:11px; flex:none; }
  .ph-sk-lines { flex:1; display:flex; flex-direction:column; gap:7px; }
  .ph-sk-bar { height:10px; border-radius:99px; }
  .ph-sk-bar.w45 { width:48%; } .ph-sk-bar.w30 { width:30%; }
  .ph-sk-bar.full { width:100%; } .ph-sk-bar.w85 { width:82%; }
  .ph-sk-foot { margin-top:auto; display:flex; justify-content:space-between; align-items:center; padding-top:8px; border-top:1px solid var(--border,rgba(128,128,128,.08)); }
  .ph-sk-foot .ph-sk-bar { height:18px; width:64px; border-radius:8px; } .ph-sk-foot .ph-sk-bar:first-child { width:48px; height:8px; }
  @keyframes phSkSweep { to { transform:translateX(100%); } }
  @keyframes phSkFade { from { opacity:0; } to { opacity:1; } }
  @media (min-width:720px) { html body .ph-grid.view-grid { grid-template-columns:repeat(3,minmax(0,1fr)) !important; gap:14px !important; } }
  @media (min-width:1080px) { html body .plugin-center-page:not(.plugin-center-page[data-embedded="1"]) .ph-grid.view-grid { grid-template-columns:repeat(4,minmax(0,1fr)) !important; } }
  `;

  function fmtBytes(n) {
    if (n == null || n < 0) return "—";
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    return (n / 1048576).toFixed(2) + " MB";
  }
  function fmtSpeed(bps) {
    if (!bps || bps <= 0) return "0 KB/s";
    return fmtBytes(bps) + "/s";
  }

  var PluginHub = {
    listInstalled: function (force) {
      return call("pluginCenter.list", { force: !!force }).then(function (d) {
        var arr = (d && d.plugins) || [];
        return arr.filter(function (p) { return p && p.installed && p.moduleId; });
      });
    },
    activeModuleId: function () {
      try { return Settings.get("activePluginId", "") || ""; } catch (_) { return ""; }
    },
    isPluginActive: function (id) {
      var a = this.activeModuleId();
      return a && (!id || a === id);
    },
    open: function () { Router.push("pluginCenter"); }
  };
  window.PluginHub = PluginHub;
  injectStyle();

  function safeIcon(name) { try { return icon(name) || ""; } catch (_) { return ""; } }

  function exportMiniSvg() {
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="width:12px;height:12px;min-width:12px;max-width:12px;flex:0 0 12px;display:block;margin:0" aria-hidden="true"><path d="M12 3v12m0 0l-4.5-4.5M12 15l4.5-4.5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>';
  }

  function trashSmallSvg() {
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" style="width:12px;height:12px;min-width:12px;max-width:12px;flex:0 0 12px;display:block;margin:0" aria-hidden="true"><path d="M3 6h18M8.5 6V4h7v2M5.5 6l.9 14h11.2l.9-14M10 10.5v5.5M14 10.5v5.5"/></svg>';
  }

  var __lastPluginRestoreKey = "", __lastPluginRestoreAt = 0;
  function applyPluginRestored(restored, opts) {
    opts = opts || {};
    restored = typeof restored === "string" ? restored : (Settings.get("currentSource", "") || "");
    var now = Date.now(), key = restored;
    if (!opts.force && __lastPluginRestoreKey === key && now - __lastPluginRestoreAt < 900) return;
    __lastPluginRestoreKey = key; __lastPluginRestoreAt = now;
    try { Settings.data.activePluginId = ""; Settings.data.currentSource = restored; Settings.data.prevSourceBeforePlugin = ""; } catch (_) {}
    try { Settings.set("activePluginId", ""); } catch (_) {}
    try { Settings.set("currentSource", restored); } catch (_) {}
    try { if (document && document.body) document.body.classList.remove("plugin-active"); } catch (_) {}
    rebuildSourcePages(restored, false);
    try { Events.fire("sourceRestored", { source: restored }); } catch (_) {}
  }

  if (typeof window !== "undefined") window.rebuildSourcePages = rebuildSourcePages;
  function rebuildSourcePages(targetSource, isPluginActive) {
    try { window.HomeStartupSnapshot = null; } catch (_) {}
    try { window.HomeNeedsRefresh = true; } catch (_) {}
    if (window.HomeCache) { HomeCache.cats = null; HomeCache.source = null; HomeCache.data = {}; }
    var pages = { home: 1, category: 1, discover: 1, search: 1 };
    if (!window.Router || !Array.isArray(Router.stack)) return;
    // Capture visibility BEFORE clearing cur.root (otherwise current page never re-renders!)
    var cur = Router.current;
    var curShouldRender = !!(cur && pages[cur.page] && cur.root && cur.root.isConnected && !document.body.classList.contains("player-open"));
    function isLivePluginUiRoot(r) {
      try {
        if (!r || !r.querySelector) return false;
        var fr = r.querySelector("iframe.pcu-frame");
        if (!fr) return false;
        var boundMid = r.__pcuMountedByModule || fr.__pcuModuleId || "";
        return !!((r.classList && r.classList.contains("pcu-root-active")) || r.__pcuKeptHidden || boundMid);
      } catch (_) { return false; }
    }
    for (var i = 0; i < Router.stack.length; i++) {
      var e = Router.stack[i];
      if (!e || !pages[e.page]) continue;
      // Preserve live plugin custom UI DOM (including its hidden kept root) so returning never reloads/jumps
      if (isLivePluginUiRoot(e.root)) continue;
      if (isLivePluginUiRoot(e.__pcuKeptRoot)) continue;
      if (e.root) { try { e.root.__alive = false; } catch (_) {} }
      e.root = null;
      if (e.page === "home" || e.page === "category") {
        e.params = Object.assign({}, e.params || {});
        if (targetSource && e.page === "home") e.params.source = targetSource; else delete e.params.source;
        if (!isPluginActive) e.params.category = "";
      }
    }
    try {
      if (typeof mainTabs !== "undefined" && mainTabs) {
        Object.keys(pages).forEach(function (pk) {
          var me = mainTabs[pk];
          if (!me) return;
          if (isLivePluginUiRoot(me.root) || isLivePluginUiRoot(me.__pcuKeptRoot)) return;
          if (me.root) { try { me.root.__alive = false; } catch (_) {} me.root = null; }
          me.params = Object.assign({}, me.params || {});
          if (targetSource && pk === "home") me.params.source = targetSource; else delete me.params.source;
          if (!isPluginActive) me.params.category = "";
        });
      }
    } catch (_) {}
    if (curShouldRender) {
      try { Router.render(cur, true); } catch (_) {}
    }
  }

  function doDeactivatePlugin(btnEl) {
    if (btnEl && btnEl.__busy) return;
    var oldHtml = btnEl ? btnEl.innerHTML : "";
    if (btnEl) { btnEl.__busy = true; btnEl.disabled = true; btnEl.textContent = "正在恢复…"; }
    return call("pluginCenter.deactivate").then(function (res) {
      var restored = (res && typeof res.restoredSource === "string") ? res.restoredSource : (Settings.get("currentSource", "") || "");
      applyPluginRestored(restored, { force: true });
      if (btnEl) { btnEl.__busy = false; btnEl.disabled = false; btnEl.style.display = "none"; }
      document.querySelectorAll("[data-ph-deact-top]").forEach(function (b) { b.__busy = false; b.disabled = false; b.style.display = "none"; });
      return loadListSafe().then(function () {
        setTimeout(function () { toast(restored ? "已停用插件，并恢复原视频源" : "已停用插件并恢复原视频源"); }, 120);
      });
    }).catch(function (e) {
      if (btnEl) { btnEl.__busy = false; btnEl.disabled = false; btnEl.innerHTML = oldHtml; }
      toast(e.message || "停用失败");
    });
  }
  function loadListSafe() {
    if (typeof window.__phReloadList === "function") return window.__phReloadList(false);
    return Promise.resolve();
  }

  /* -------------------- Plugin Center Page -------------------- */
  var lastPageData = null;

  function needsBridge(p) {
    return !!(p && (p.needsBridge || p.exclusive));
  }

  Pages.pluginCenter = function (root, params) {
    injectStyle();
    root.__alive = true;
    var embedded = !!(params && params.embedded) || !!root.__phEmbedded;
    root.__phEmbedded = embedded;
    root.classList.add("plugin-center-page");
    if (embedded) root.setAttribute("data-embedded", "1");
    var topbarHtml = embedded
      ? ''
      : '<div class="topbar ph-topbar"><span class="topbar-title ym-dot-title" data-ym-dot="plugin">插件中心</span>' +
      '<button type="button" class="ph-top-deact" data-ph-deact-top style="display:none" title="停用当前插件并恢复原视频源">' + menuSvg("stop") + '<span>停用插件</span></button>' +
      '<button type="button" class="icon-btn ph-top-menu-btn" id="ph-top-menu" aria-label="菜单" title="菜单">' + dotsVsvg(20) + '</button></div>';
    var gridSvg = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/></svg>';
    var listSvg = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2" fill="currentColor"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor"/><circle cx="4.5" cy="18" r="1.2" fill="currentColor"/></svg>';
    var searchSvg = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>';
    function skeletonCardsHtml() {
      var n = window.innerWidth >= 1080 ? 6 : (window.innerWidth >= 720 ? 6 : 4), out = '';
      for (var i = 0; i < n; i++) {
        out += '<div class="ph-sk-v2" style="animation-delay:' + (i * 35) + 'ms"><div class="ph-sk-v2-top"><div class="ph-sk-ava"></div><div class="ph-sk-lines"><div class="ph-sk-bar w45"></div><div class="ph-sk-bar w30"></div></div></div><div class="ph-sk-bar full"></div><div class="ph-sk-bar w85"></div><div class="ph-sk-foot"><div class="ph-sk-bar"></div><div class="ph-sk-bar"></div></div></div>';
      }
      return out;
    }
    var bodyInnerHtml = '<div id="ph-hero" style="display:none!important"></div>' +
      '<div class="ph-clean-bar">' +
        '<div class="ph-search-wrap"><span class="ph-search-ic">' + searchSvg + '</span><input type="search" id="ph-search-input" class="ph-search-input" placeholder="搜索插件名称、功能简介…" autocomplete="off"></div>' +
        '<div class="ph-view-switch" id="ph-view-switch" role="group" aria-label="列表显示方式">' +
          '<button type="button" class="ph-view-btn" data-v="grid" title="网格视图" aria-label="网格视图">' + gridSvg + '</button>' +
          '<button type="button" class="ph-view-btn" data-v="list" title="列表视图" aria-label="列表视图">' + listSvg + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="ph-type-tabs" id="ph-type-tabs" role="tablist" aria-label="插件分类" style="display:none"></div>' +
      '<div class="ph-grid" id="ph-grid">' + skeletonCardsHtml() + '</div>';
    root.innerHTML = topbarHtml + '<div class="ph-wrap' + (embedded ? ' ph-embed-wrap' : '') + '" id="ph-body">' + bodyInnerHtml + '</div>';

    var listEl = root.querySelector("#ph-grid");
    bindListDelegation();
    var typeTabsEl = root.querySelector("#ph-type-tabs");
    var onlineViewMode = "grid";
    try { var savedVm = Settings.get("phOnlineViewMode"); if (savedVm === "list" || savedVm === "grid") onlineViewMode = savedVm; } catch (_) {}
    function applyOnlineViewMode(persist) {
      listEl.classList.remove("view-grid", "view-list");
      listEl.classList.add(onlineViewMode === "list" ? "view-list" : "view-grid");
      var vs = root.querySelector("#ph-view-switch");
      if (vs) vs.querySelectorAll(".ph-view-btn").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-v") === onlineViewMode); });
      if (persist) { try { Settings.set("phOnlineViewMode", onlineViewMode); } catch (_) {} }
    }
    applyOnlineViewMode(false);
    var viewSwitchEl = root.querySelector("#ph-view-switch");
    if (viewSwitchEl) viewSwitchEl.querySelectorAll(".ph-view-btn").forEach(function (b) {
      b.onclick = function () {
        var v = b.getAttribute("data-v") === "list" ? "list" : "grid";
        if (v === onlineViewMode) return;
        onlineViewMode = v;
        applyOnlineViewMode(true);
      };
    });
    var onlineTypeFilter = "全部";

    if (!document.getElementById("ph-type-tab-style")) {
      var ts = document.createElement("style");
      ts.id = "ph-type-tab-style";
      ts.textContent =
        ".ph-type-tabs{display:flex;align-items:center;gap:8px;overflow-x:auto;padding:4px 2px 12px;margin-bottom:2px;scrollbar-width:none;-webkit-overflow-scrolling:touch}" +
        ".ph-type-tabs::-webkit-scrollbar{display:none}" +
        ".ph-type-pill{flex:none;padding:7px 16px;border-radius:18px;border:1px solid var(--border, rgba(128,128,128,.18));background:var(--surface);color:var(--text2, var(--text));font-size:13px;font-weight:600;cursor:pointer;transition:all .18s;white-space:nowrap}" +
        ".ph-type-pill.on{background:var(--primary);border-color:var(--primary);color:#fff;box-shadow:0 4px 12px rgba(0,0,0,.12)}";
      document.head.appendChild(ts);
    }

    function typeListOf(data) {
      var tl = (data && Array.isArray(data.typeList) && data.typeList.length) ? data.typeList : ["漫画", "视频", "直播", "小说"];
      var extra = [];
      (data && Array.isArray(data.plugins) ? data.plugins : []).forEach(function (p) {
        var t = String(p && (p.type || p.bizType) || "").trim();
        if (t && t !== "全部" && extra.indexOf(t) === -1) extra.push(t);
      });
      var btMap = window.__pluginBizTypes || {};
      Object.keys(btMap).forEach(function (k) {
        var t = String(btMap[k] || "").trim();
        if (t && t !== "全部" && extra.indexOf(t) === -1) extra.push(t);
      });
      var order = ["全部", "漫画", "视频", "直播", "小说", "音乐", "听书"];
      var out = [];
      order.forEach(function (t) {
        if ((tl.indexOf(t) >= 0 || extra.indexOf(t) >= 0 || t === "全部") && out.indexOf(t) === -1) out.push(t);
      });
      tl.concat(extra).forEach(function (t) {
        t = String(t || "").trim();
        if (t && t !== "全部" && out.indexOf(t) === -1) out.push(t);
      });
      return out;
    }
    var onlineSearchKw = "";
    function matchOnlineType(p) {
      if (onlineTypeFilter !== "全部" && String(p && p.type || "").trim() !== onlineTypeFilter) return false;
      if (onlineSearchKw) {
        var hay = String((p && (p.title || "")) + " " + (p && (p.desc || "")) + " " + (p && (p.key || ""))).toLowerCase();
        if (hay.indexOf(onlineSearchKw) < 0) return false;
      }
      return true;
    }
    function renderTypeTabs(data) {
      var tabs = typeListOf(data);
      if (tabs.indexOf(onlineTypeFilter) === -1) onlineTypeFilter = "全部";
      typeTabsEl.style.display = "flex";
      typeTabsEl.innerHTML = "";
      tabs.forEach(function (t) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "ph-type-pill" + (onlineTypeFilter === t ? " on" : "");
        b.setAttribute("role", "tab");
        b.setAttribute("aria-selected", String(onlineTypeFilter === t));
        b.setAttribute("data-type-tab", t);
        b.textContent = t;
        b.onclick = function () {
          if (onlineTypeFilter === t) return;
          onlineTypeFilter = t;
          if (lastPageData) { renderTypeTabs(lastPageData); renderCards(lastPageData); }
        };
        typeTabsEl.appendChild(b);
      });
    }
    var heroEl = root.querySelector("#ph-hero");
    var bridgeEl = root.querySelector("#ph-bridge");
    var bridgePollTimer = 0;

    function alive() { return !!(root && root.__alive && root.isConnected !== false && document.body.contains(root)); }

    function renderHero(data) {
      if (heroEl) { heroEl.innerHTML = ""; heroEl.style.display = "none"; }
      var d = data || lastPageData || {};
      var activeItem = (d.plugins || []).find(function (p) { return p && p.active; }) || null;
      var hasAct = !!(d.activePluginId || activeItem);
      document.querySelectorAll("[data-ph-deact-top]").forEach(function (b) {
        b.style.display = hasAct ? "inline-flex" : "none";
        if (!b.__busy) b.innerHTML = menuSvg("stop") + '<span>停用插件</span>';
        b.onclick = function (e) { e.stopPropagation(); closeTopMenu(); doDeactivatePlugin(b); };
      });
    }

    function bridgeShouldShow() {
      var d = lastPageData || {};
      if (d.hasBridgePlugin === true) return true;
      if (d.hasBridgePlugin === false) return false;
      return !!(d.activePluginId && (d.plugins || []).some(function (p) { return p.active && needsBridge(p); }));
    }
    var lastBridgeState = null;
    var bridgeModalBody = null;
    var bridgeModalTimer = 0;
    var bridgeModalSh = null;
    var topMenuEl = null;
    var topMenuCloser = null;

    function renderBridge(st) {
      if (st) lastBridgeState = st;
      if (bridgeEl) { bridgeEl.innerHTML = ""; bridgeEl.style.display = "none"; }
      if (bridgeModalBody && bridgeModalBody.isConnected && st) paintBridgeModal(st);
    }

    function paintBridgeModal(st) {
      if (!bridgeModalBody || !bridgeModalBody.isConnected) return;
      var running = !!st.running, starting = !!st.starting;
      var dotCls = running ? "on" : (starting ? "busy" : "");
      var statusTxt = running ? "运行中" : (starting ? "正在启动…" : "未启动");
      var addr = (st.host || "127.0.0.1") + ":" + (st.port || 18877);
      var isPhoneConn = st.canAutoStart === false;
      var subHint = isPhoneConn
        ? (running ? "手机已连接电脑上的本地桥接服务" : "手机端需连接电脑端的桥接服务后才能加载插件内容")
        : (running ? (st.message || "本机桥接服务运行正常，插件内容直接由本机加载") : "在本设备直接运行桥接服务；启用插件或下次打开软件时会自动启动");
      bridgeModalBody.innerHTML =
        '<div class="ph-bridge-modal-card">' +
        '<div class="ph-card-head"><div class="ph-badge alt" style="font-size:18px">' + safeIcon("wifi") + '</div>' +
        '<div class="ph-head-main"><div class="ph-title-row"><span class="ph-title">' + (isPhoneConn ? "电脑桥接服务连接" : "本地桥接服务") + '</span>' +
        '<span class="ph-tag ' + (running ? "use" : "ex") + '">' + statusTxt + '</span></div>' +
        '<div class="ph-desc" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px">' +
        '<span class="ph-dot ' + dotCls + '"></span><span>服务地址 ' + esc(addr) + '</span></div>' +
        '<div class="ph-desc" style="margin-top:4px">' + esc(subHint) + '</div></div></div>' +
        '<div class="ph-actions">' +
        (isPhoneConn
          ? '<button type="button" class="ph-btn primary sm" data-b="cfg">连接电脑服务</button><button type="button" class="ph-btn soft sm" data-b="paste">粘贴配对信息</button>' +
            (running || st.customUrl ? '<button type="button" class="ph-btn ghost sm" data-b="testConn">测试连接</button>' : '')
          : '<button type="button" class="ph-btn primary sm" data-b="start">' + (running ? "重启服务" : "启动服务") + '</button>' +
            (running ? '<button type="button" class="ph-btn ghost sm" data-b="stop">停止服务</button>' : "") +
            '<button type="button" class="ph-btn soft sm" data-b="pair">局域网配对</button>' +
            '<button type="button" class="ph-btn ghost sm" data-b="cfg">连接设置</button>') +
        '</div></div>';

      function bindB(sel, fn) { var btn = bridgeModalBody.querySelector(sel); if (btn) btn.onclick = fn; }
      function pollUntilReady() {
        var tries = 0;
        clearInterval(bridgeModalTimer);
        bridgeModalTimer = setInterval(function () {
          if (!bridgeModalBody || !bridgeModalBody.isConnected) { clearInterval(bridgeModalTimer); return; }
          tries++;
          call("pluginCenter.bridgeState").then(function (s3) {
            if (!bridgeModalBody || !bridgeModalBody.isConnected) return;
            lastBridgeState = s3;
            paintBridgeModal(s3);
            if (s3.running || tries > 30) clearInterval(bridgeModalTimer);
          }).catch(function () {});
        }, 800);
      }
      bindB('[data-b="start"]', function () {
        var b = bridgeModalBody.querySelector('[data-b="start"]');
        if (b) { b.textContent = "正在启动…"; b.disabled = true; }
        call("pluginCenter.bridgeStart").then(function (s2) {
          lastBridgeState = s2;
          paintBridgeModal(s2);
          pollUntilReady();
        }).catch(function (e) { paintBridgeModal(st); toast(e && e.message ? e.message : "启动失败"); });
      });
      bindB('[data-b="stop"]', function () {
        call("pluginCenter.bridgeStop").then(function (s2) { lastBridgeState = s2; paintBridgeModal(s2); }).catch(function () {});
      });
      bindB('[data-b="pair"]', function () { openPairingModal(); });
      bindB('[data-b="cfg"]', function () { openBridgeConfig(st); });
      bindB('[data-b="paste"]', function () { openPastePairModal(); });
      bindB('[data-b="testConn"]', function () {
        var btn = bridgeModalBody.querySelector('[data-b="testConn"]');
        if (btn) { btn.disabled = true; btn.textContent = "检测中…"; }
        call("pluginCenter.bridgeState").then(function (s2) {
          if (!bridgeModalBody || !bridgeModalBody.isConnected) return;
          lastBridgeState = s2;
          paintBridgeModal(s2);
          var card = bridgeModalBody.querySelector(".ph-bridge-modal-card");
          if (card) { card.style.boxShadow = s2.running ? "0 0 0 2px rgba(24,178,107,.35)" : "0 0 0 2px rgba(239,83,80,.3)"; card.style.borderRadius = "14px"; }
        }).catch(function () {});
      });
    }

    function openBridgeModal() {
      closeTopMenu();
      injectStyle();
      bridgeModalBody = el('<div class="ph-bridge-modal"></div>');
      bridgeModalSh = sheet({
        title: "本地桥接服务",
        body: bridgeModalBody,
        center: true,
        unanchored: true,
        onClose: function () {
          clearInterval(bridgeModalTimer);
          bridgeModalBody = null;
          bridgeModalSh = null;
        }
      });
      if (lastBridgeState) paintBridgeModal(lastBridgeState);
      else bridgeModalBody.innerHTML = '<div class="ps-note" style="padding:18px 0">正在获取服务状态…</div>';
      var pollCount = 0;
      function refreshOnce() {
        if (!bridgeModalBody || !bridgeModalBody.isConnected) { clearInterval(bridgeModalTimer); return; }
        call("pluginCenter.bridgeState").then(function (s) {
          if (!bridgeModalBody || !bridgeModalBody.isConnected) return;
          lastBridgeState = s;
          paintBridgeModal(s);
        }).catch(function () {});
      }
      refreshOnce();
      clearInterval(bridgeModalTimer);
      bridgeModalTimer = setInterval(function () {
        pollCount++;
        if (pollCount > 120 || !bridgeModalBody || !bridgeModalBody.isConnected) { clearInterval(bridgeModalTimer); return; }
        refreshOnce();
      }, 2000);
    }

    function closeTopMenu() {
      if (topMenuEl) { try { topMenuEl.remove(); } catch (_) {} topMenuEl = null; }
      if (topMenuCloser && typeof Overlays !== "undefined") {
        var idx = Overlays.indexOf(topMenuCloser);
        if (idx >= 0) Overlays.splice(idx, 1);
      }
      if (topMenuCloser) { var c = topMenuCloser; topMenuCloser = null; if (c.__cleanup) c.__cleanup(); }
    }

    function pluginHasUpdates() {
      var d = lastPageData || {};
      return (d.plugins || []).some(function (p) { return p && p.updateAvailable; });
    }

    function openTopMenu(anchorOverride) {
      injectStyle();
      var anchor = anchorOverride || root.querySelector("#ph-top-menu") || document.querySelector(".hub-merged-page #ph-top-menu");
      if (!anchor) return;
      closeTopMenu();
      var st = lastBridgeState || {};
      var dotCls = st.running ? "on" : (st.starting ? "busy" : "");
      var menu = openDropMenu(anchor, [
        { label: "本地导入", icon: "import", onClick: function () { importLocalZip(); } },
        { label: "检查更新", icon: "check", dot: pluginHasUpdates(), onClick: function () { PluginHub.checkUpdates(true); } },
        { label: "导出插件", icon: "export", onClick: function () { openExportDialog(); } },
        { label: "刷新列表", icon: "refresh", onClick: function () { reload(true); } },
        { sep: true },
        { label: "本地桥接服务", icon: "bridge", statusDot: dotCls, arrow: true, onClick: function () { openBridgeModal(); } }
      ]);
      topMenuEl = menu;
      // Fetch fresh bridge status so bridge dot reflects reality.
      call("pluginCenter.bridgeState").then(function (s) {
        lastBridgeState = s;
        if (topMenuEl === menu && menu.isConnected) {
          var dot = menu.querySelector(".ph-dot");
          if (dot) dot.className = "ph-dot " + (s && s.running ? "on" : (s && s.starting ? "busy" : ""));
        }
      }).catch(function () {});
    }

    function parsePairText(raw) {
      var txt = String(raw || "").trim();
      if (!txt) return { url: "", key: "" };
      var lines = txt.split(/[\r\n]+/).map(function (s) { return s.trim(); }).filter(Boolean);
      if (lines.length >= 2) return { url: lines[0].replace(/[,，]+$/, ""), key: lines[1].replace(/[,，]+$/, "") };
      var m = txt.match(/(https?:\/\/[^\s,，]+)[\s,，]+([A-Za-z0-9_-]{6,})/);
      if (m) return { url: m[1], key: m[2] };
      return { url: txt, key: "" };
    }

    function openPastePairModal() {
      var st = (lastPageData && lastPageData.bridge) || {};
      var body = el('<div>' +
        '<div class="ph-guide-box">在电脑上打开优幕「插件中心 → 局域网配对」，复制生成的两行配对信息（第一行地址、第二行密钥），粘贴到下方即可连接。</div>' +
        '<textarea class="ph-textarea" id="mp-raw" placeholder="在此长按粘贴配对信息，例如：&#10;http://192.168.1.10:18877&#10;访问密钥"></textarea>' +
        '<div class="ph-desc" id="mp-tip" style="min-height:18px">支持直接粘贴两行文本，或单独填写下方地址与密钥</div>' +
        '<div class="ph-field"><label class="ph-label">电脑服务地址</label><input type="text" class="ph-input" id="mp-url" placeholder="http://192.168.x.x:18877" value="' + esc(st.customUrl || "") + '"></div>' +
        '<div class="ph-field"><label class="ph-label">访问密钥</label><input type="text" class="ph-input" id="mp-key" placeholder="粘贴密钥" value="' + esc(st.customKey || "") + '"></div>' +
        '<div class="ph-modal-btns" style="justify-content:space-between"><button type="button" class="ph-btn soft" id="mp-readclip">读取剪贴板</button>' +
        '<div style="display:flex;gap:8px"><button type="button" class="ph-btn ghost" id="mp-cancel">取消</button><button type="button" class="ph-btn primary" id="mp-save">连接并保存</button></div></div></div>');
      var rawEl = body.querySelector("#mp-raw"), urlEl = body.querySelector("#mp-url"), keyEl = body.querySelector("#mp-key"), tipEl = body.querySelector("#mp-tip");
      function applyRaw() {
        var p = parsePairText(rawEl.value);
        if (p.url) urlEl.value = p.url;
        if (p.key) keyEl.value = p.key;
        if (p.url || p.key) tipEl.textContent = "已自动识别并填入地址与密钥";
      }
      rawEl.addEventListener("input", applyRaw);
      body.querySelector("#mp-readclip").onclick = function () {
        function okText(t) { rawEl.value = t || ""; applyRaw(); if (!t) tipEl.textContent = "剪贴板为空，请手动在上方输入框长按粘贴"; }
        if (navigator.clipboard && navigator.clipboard.readText) {
          navigator.clipboard.readText().then(okText, function () { rawEl.focus(); tipEl.textContent = "系统限制自动读取剪贴板，请长按上方输入框手动粘贴"; });
        } else { rawEl.focus(); tipEl.textContent = "请长按上方输入框手动粘贴"; }
      };
      var sh = sheet({ title: "粘贴配对信息", body: body, center: true });
      body.querySelector("#mp-cancel").onclick = function () { sh.close(); };
      body.querySelector("#mp-save").onclick = function () {
        applyRaw();
        var u = urlEl.value.trim(), k = keyEl.value.trim();
        if (!u) { tipEl.textContent = "请填写电脑服务地址"; return; }
        var btn = body.querySelector("#mp-save"); btn.disabled = true; btn.textContent = "正在连接…";
        call("pluginCenter.bridgeConfig", { url: u, key: k, lanEnabled: false }).then(function (s2) {
          return call("pluginCenter.bridgeState");
        }).then(function (s3) {
          sh.close();
          if (alive()) renderBridge(s3);
          Events.fire("tvboxChanged", { fromSwitch: true });
          setTimeout(function () { toast(s3.running ? "已连接电脑红果服务" : "配置已保存，暂时未连上服务，请检查地址与电脑端服务状态"); }, 120);
        }).catch(function (e) {
          btn.disabled = false; btn.textContent = "连接并保存";
          tipEl.textContent = e.message || "保存失败";
        });
      };
    }

    function openPairingModal() {
      call("pluginCenter.bridgeState").then(function (st0) {
        if (st0 && st0.canAutoStart !== false && !st0.lanEnabled) {
          var b0 = el('<div>' +
            '<div class="ph-desc" style="margin-bottom:12px">手机与电脑需连接同一 Wi-Fi。点击下方按钮开启局域网访问并重启本地服务，随后自动生成手机可用的局域网配对信息。</div>' +
            '<div class="ph-modal-btns"><button type="button" class="ph-btn primary" data-a="enableLan">开启局域网访问并生成配对</button></div></div>');
          var sh0 = sheet({ title: "局域网配对手机", body: b0, center: true });
          b0.querySelector('[data-a="enableLan"]').onclick = function () {
            var btn = b0.querySelector('[data-a="enableLan"]'); btn.disabled = true; btn.textContent = "正在开启并重启服务…";
            call("pluginCenter.bridgeConfig", { url: st0.customUrl || "", key: "", lanEnabled: true }).then(function () {
              return call("pluginCenter.bridgeStop");
            }).then(function () {
              return call("pluginCenter.bridgeStart");
            }).then(function () {
              sh0.close();
              setTimeout(openPairingModal, 3500);
            }).catch(function (e) { btn.disabled = false; btn.textContent = "重试开启局域网访问"; });
          };
          return;
        }
        return openPairingInfoModal();
      }).catch(function () { openPairingInfoModal(); });
    }

    function openPairingInfoModal() {
      call("pluginCenter.bridgePairing").then(function (info) {
        var b = el('<div>' +
          '<div class="ph-desc" style="margin-bottom:12px">在安卓手机的「插件中心 → 连接设置」中粘贴下方配对信息，即可连接此电脑上的红果本地服务。</div>' +
          '<div class="ph-label">服务地址（IP 与端口）</div><div class="ph-copy-box">' + esc(info.url) + '</div>' +
          '<div class="ph-label">访问密钥</div><div class="ph-copy-box" style="font-family:monospace">' + esc(info.key) + '</div>' +
          '<div class="ph-modal-btns"><button type="button" class="ph-btn primary" data-a="copy">一键复制配对信息</button></div></div>');
        var sh = sheet({ title: "局域网配对信息", body: b, center: true });
        b.querySelector('[data-a="copy"]').onclick = function () {
          var txt = info.url + "\n" + info.key;
          var done = function () { var cb = b.querySelector('[data-a="copy"]'); cb.textContent = "已复制到剪贴板"; setTimeout(function () { cb.textContent = "一键复制配对信息"; }, 2000); };
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, function () { fallbackCopy(txt, done); });
          else fallbackCopy(txt, done);
        };
      }).catch(function (e) { toast(e.message || "获取失败"); });
    }

    function fallbackCopy(txt, done) {
      try {
        var ta = document.createElement("textarea");
        ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
        done();
      } catch (_) {}
    }

    function openBridgeConfig(st) {
      st = st || (lastPageData && lastPageData.bridge) || {};
      var isPhone = st.canAutoStart === false;
      var customUrl = st.customUrl || "";
      var customKey = st.customKey || "";
      var lanOn = isPhone ? false : !!st.lanEnabled;
      var guideHtml = '<div class="ph-guide-box"><b style="color:var(--text)">本机直接运行（默认推荐，无需电脑）：</b>启用插件时手机会在本机自动启动红果服务。<br><b style="color:var(--text)">可选：连接其他电脑的服务</b>——电脑与手机连接同一 Wi-Fi，电脑端开启「局域网配对」，再把地址与密钥填到下面保存。保存后优先使用所填服务，点击上方「启动服务」可随时切回本机运行。</div>';
      var lanHtml = isPhone ? '' :
        '<div class="ph-switch-row"><div><div style="font-size:13.5px;font-weight:600;color:var(--text)">允许局域网设备访问本机服务</div>' +
        '<div class="ph-desc">开启后手机端可通过局域网 IP 连接电脑上的桥接服务（重启服务生效）</div></div>' +
        '<button type="button" class="ph-switch' + (lanOn ? " on" : "") + '" id="bc-lan" aria-label="允许局域网访问"></button></div>';
      var body = el('<div>' + guideHtml + lanHtml +
        '<div class="ph-field"><label class="ph-label">粘贴两行配对信息（可选，粘贴后自动拆分）</label>' +
        '<textarea class="ph-textarea" id="bc-pairraw" placeholder="第一行：http://电脑局域网IP:端口&#10;第二行：访问密钥"></textarea></div>' +
        '<div class="ph-field"><label class="ph-label">服务地址</label>' +
        '<input type="text" class="ph-input" id="bc-url" placeholder="' + (isPhone ? "http://192.168.x.x:18877" : "留空则使用本机自动服务") + '" value="' + esc(customUrl) + '"></div>' +
        '<div class="ph-field"><label class="ph-label">访问密钥</label>' +
        '<input type="text" class="ph-input" id="bc-key" placeholder="粘贴配对信息时自动填入密钥" value="' + esc(customKey) + '"></div>' +
        '<div class="ph-desc" id="bc-err" style="min-height:18px;color:#ef5350"></div>' +
        '<div class="ph-modal-btns" style="justify-content:space-between">' +
        '<button type="button" class="ph-btn ghost" id="bc-reset">恢复本机自动运行</button>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="ph-btn primary" id="bc-save">保存并连接</button></div></div></div>');
      var lanBtn = body.querySelector("#bc-lan");
      if (lanBtn) lanBtn.onclick = function () { lanOn = !lanOn; lanBtn.classList.toggle("on", lanOn); };
      var urlInput = body.querySelector("#bc-url"), keyInput = body.querySelector("#bc-key"), pairRaw = body.querySelector("#bc-pairraw"), errEl = body.querySelector("#bc-err");
      function applyPairRaw() {
        var p = parsePairText(pairRaw.value);
        if (p.url) urlInput.value = p.url;
        if (p.key) keyInput.value = p.key;
      }
      pairRaw.addEventListener("input", applyPairRaw);
      var clipBtn = body.querySelector("#bc-clip");
      if (clipBtn) clipBtn.onclick = function () {
        var done = function (t) { pairRaw.value = t || ""; applyPairRaw(); };
        if (navigator.clipboard && navigator.clipboard.readText) {
          navigator.clipboard.readText().then(done, function () { pairRaw.focus(); errEl.textContent = "请长按上方文本框手动粘贴"; });
        } else { pairRaw.focus(); errEl.textContent = "请长按上方文本框手动粘贴"; }
      };
      var sh = sheet({ title: isPhone ? "连接电脑服务" : "桥接服务连接设置", body: body, center: true });
      body.querySelector("#bc-save").onclick = function () {
        applyPairRaw();
        var u = urlInput.value.trim(), k = keyInput.value.trim();
        if (isPhone && u && !/^https?:\/\//i.test(u)) { errEl.textContent = "地址需以 http:// 开头"; return; }
        var btn = body.querySelector("#bc-save"); btn.disabled = true; btn.textContent = "正在连接…";
        call("pluginCenter.bridgeConfig", { url: u, key: k, lanEnabled: lanOn })
          .then(function () { return call("pluginCenter.bridgeState"); })
          .then(function (s2) {
            sh.close();
            if (alive()) renderBridge(s2);
            loadList(false);
            setTimeout(function () { toast(s2.running ? "已连接红果服务" : "设置已保存（暂未探测到在线服务，可稍后点测试连接）"); }, 120);
          }).catch(function (e) { btn.disabled = false; btn.textContent = "保存并连接"; errEl.textContent = e.message || "保存失败"; });
      };
      var resetBtn = body.querySelector("#bc-reset");
      if (resetBtn) resetBtn.onclick = function () {
        call("pluginCenter.bridgeConfig", { url: "", key: "", lanEnabled: lanOn })
          .then(function (s2) { sh.close(); if (alive()) renderBridge(s2); }).catch(function () {});
      };
    }

    function progressHtml(p) {
      var t = p.task || {};
      var st = t.status || "idle";
      var trackStyle = 'height:4px;border-radius:99px;background:var(--surface2,rgba(128,128,128,.12));overflow:hidden;margin:0';
      if (st === "downloading" || st === "paused" || st === "queued") {
        var pct = (t.progress !== undefined && t.progress !== null && Number(t.progress) >= 0) ? Math.min(100, Number(t.progress)).toFixed(1) + "%" : "下载中";
        var w = (t.progress !== undefined && Number(t.progress) >= 0) ? Math.max(3, Math.min(100, Number(t.progress))) : (st === "queued" ? 4 : 12);
        var statsRight = st === "paused" ? "已暂停" : (st === "queued" ? "排队中…" : fmtSpeed(t.speedBps));
        var leftTxt = pct + (t.downloaded > 0 ? ' · ' + fmtBytes(t.downloaded) : '');
        var btns = st === "paused"
          ? '<button type="button" class="ph-v2-linkbtn" data-pact="resume">继续</button><button type="button" class="ph-v2-linkbtn muted" data-pact="cancel">取消</button>'
          : (st === "queued" ? '<button type="button" class="ph-v2-linkbtn muted" data-pact="cancel">取消</button>' : '<button type="button" class="ph-v2-linkbtn" data-pact="pause">暂停</button>');
        return '<div class="ph-v2-prog"><div class="ph-v2-prog-top"><span class="ph-v2-prog-txt"><b>' + esc(leftTxt) + '</b> · <span class="ph-v2-prog-spd">' + esc(statsRight) + '</span></span><div class="ph-v2-prog-btns">' + btns + '</div></div>' +
          '<div class="ph-bar-track" style="' + trackStyle + '"><div class="ph-bar-fill" style="height:100%;width:' + w + '%;border-radius:99px;background:var(--primary);transition:width .18s linear"></div></div></div>';
      }
      if (st === "installing") {
        return '<div class="ph-v2-prog"><div class="ph-v2-prog-top"><span style="color:var(--text2)">正在安装并配置插件…</span></div>' +
          '<div class="ph-bar-track" style="' + trackStyle + '"><div class="ph-bar-fill" style="height:100%;width:86%;border-radius:99px;background:var(--primary)"></div></div></div>';
      }
      if (st === "error") {
        return '<div class="ph-v2-foot"><div class="ph-v2-status" style="color:#ef5350"><span>下载失败 · 点击重试</span></div><button type="button" class="ph-v2-chip" data-pact="download">重试</button></div>';
      }
      return "";
    }

    function badgeHtml(p) {
      var pal = ["linear-gradient(135deg,#ff5c6c,#ff8a5b)", "linear-gradient(135deg,#ff6b9d,#c44dff)", "linear-gradient(135deg,#ff8a2b,#ffbe3b)", "linear-gradient(135deg,#5b8cff,#8b5cf6)", "linear-gradient(135deg,#14b8a6,#22c55e)"];
      var s = String(p.title || "插");
      var h = 0;
      for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
      var bg = pal[h % pal.length];
      var ch = esc(s.slice(0, 1));
      var iconUrl = (typeof p.icon === "string" && /^(https?:|data:|\/)/.test(p.icon)) ? p.icon : "";
      return '<div class="ph-badge" style="background:' + bg + ';color:#fff;font-weight:800;position:relative;overflow:hidden">' + ch +
        (iconUrl ? '<img src="' + esc(iconUrl) + '" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:inherit" onerror="this.style.display=\'none\'">' : '') + '</div>';
    }
    function fitTitle4(s) {
      s = String(s || "插件");
      var w = 0, out = "", total = 0;
      for (var i = 0; i < s.length; i++) {
        var cw = s.charCodeAt(i) < 128 ? 0.56 : 1;
        total += cw;
        if (w + cw <= 4.05) { w += cw; out += s[i]; }
      }
      return total > w + 0.01 ? (out + "…") : s;
    }
    function pluginTypeLabel(p) {
      var raw = String(p.type || "").trim();
      var map = { module: "通用", video: "影视", vod: "影视", live: "直播", music: "音乐", read: "阅读", comic: "漫画", audio: "音频", pptv: "影视" };
      var t = map[raw.toLowerCase()] || raw;
      if (!t) t = p.exclusive ? "专属" : "通用";
      return t;
    }
    function cardSig(p) {
      var st = (p.task && p.task.status) || "idle";
      var group = (st === "downloading" || st === "paused" || st === "queued" || st === "installing" || st === "error") ? st
        : ((p.installed && p.active) ? "active" : (p.installed && p.updateAvailable) ? "update" : p.installed ? "local" : "none");
      return [group, p.title || "", p.version || "", p.localVersion || "", pluginTypeLabel(p), p.exclusive ? "1" : "0", (p.chips || []).length ? "c1" : "c0", String(p.desc || p.subtitle || "").slice(0, 60)].join("|");
    }
    function cardHtml(p) {
      var st = (p.task && p.task.status) || "idle";
      var busy = st === "downloading" || st === "paused" || st === "installing" || st === "queued" || st === "error";
      var titleFull = String(p.title || "插件");
      var titleEsc = esc(fitTitle4(titleFull));
      var verTxt = p.localVersion ? ("v" + esc(p.localVersion)) : (p.version ? ("v" + esc(p.version)) : "最新");
      var typeTxt = pluginTypeLabel(p);
      var subHtml = '<span>' + verTxt + '</span><span style="opacity:.45">·</span><span>' + esc(typeTxt) + '</span>' +
        (p.exclusive && typeTxt !== "专属" ? '<span style="opacity:.45">·</span><span>专属</span>' : '');
      var isAct = p.installed && p.active, isUpd = p.installed && p.updateAvailable;
      var dotColor = st === "error" ? "#ef5350" : isAct ? "#22c55e" : isUpd ? "#f59e0b" : (p.installed ? "var(--text3,var(--muted))" : "var(--primary)");
      var statusTxt = st === "error" ? "下载失败" : isAct ? "正在使用" : isUpd ? "有新版本" : p.installed ? "已安装" : "未安装";
      var rightBtn;
      if (busy) rightBtn = "";
      else if (isAct) rightBtn = '<button type="button" class="ph-v2-chip primary" data-pact="enter">进入首页</button>';
      else if (isUpd) rightBtn = '<button type="button" class="ph-v2-chip primary" data-pact="download">更新</button>';
      else if (p.installed) rightBtn = '<button type="button" class="ph-v2-chip primary" data-pact="use">切换插件</button>';
      else rightBtn = '<button type="button" class="ph-v2-chip primary" data-pact="download">' + (p.zip ? "下载" : "获取") + '</button>';
      var bodyPart = busy ? (progressHtml(p) || '<div class="ph-v2-foot"><div class="ph-v2-status">处理中…</div></div>')
        : '<div class="ph-desc ph-card-desc" title="' + esc(p.desc || p.subtitle || "") + '">' + esc(p.desc || p.subtitle || "暂无简介") + '</div>' +
          '<div class="ph-v2-foot"><div class="ph-v2-status"><i class="ph-v2-dot" style="background:' + dotColor + '"></i><span>' + statusTxt + '</span></div>' + rightBtn + '</div>';
      return '<div class="ph-card ph-card-v2' + (isAct ? ' is-active' : '') + (isUpd ? ' has-update' : '') + (busy ? ' is-busy' : '') + '" data-card-key="' + esc(p.key || p.id) + '" data-key="' + esc(p.key || p.id) + '" data-active="' + (isAct ? 1 : 0) + '" data-installed="' + (p.installed ? 1 : 0) + '" data-upd="' + (isUpd ? 1 : 0) + '" title="' + esc(titleFull) + '（点击卡片' + (isAct ? '进入首页' : (p.installed ? '切换此插件' : '下载并安装')) + '）">' +
        '<div class="ph-v2-top">' +
          '<div class="ph-v2-badge-wrap">' + badgeHtml(p) + (isUpd ? '<span class="ph-v2-udot" title="有更新"></span>' : '') + '</div>' +
          '<div class="ph-v2-hd"><span class="ph-title">' + titleEsc + '</span></div>' +
          '<button type="button" class="ph-menu-btn ph-card-more-v2" data-pact="menu" aria-label="更多操作" title="更多操作">' + dotsVsvg(16) + '</button>' +
        '</div>' +
        '<div class="ph-v2-subline">' + subHtml + '</div>' +
        bodyPart +
      '</div>';
    }

    function patchPluginProgressInPlace(oldCard, p) {
      var t = p.task || {};
      if (t.status !== "downloading" && t.status !== "queued" && t.status !== "paused") return false;
      var fill = oldCard.querySelector(".ph-bar-fill");
      var txt = oldCard.querySelector(".ph-v2-prog-txt b");
      if (!fill || !txt) return false;
      var w = (t.progress !== undefined && Number(t.progress) >= 0) ? Math.max(3, Math.min(100, Number(t.progress))) : 4;
      fill.style.width = w + "%";
      var pct = (t.progress !== undefined && t.progress !== null && Number(t.progress) >= 0) ? Math.min(100, Number(t.progress)).toFixed(1) + "%" : "下载中";
      txt.textContent = pct + (t.downloaded > 0 ? ' · ' + fmtBytes(t.downloaded) : '');
      return true;
    }

    function findPluginByKey(key) {
      var list = (lastPageData && lastPageData.plugins) || [];
      for (var i = 0; i < list.length; i++) if (list[i] && list[i].key === key) return list[i];
      return null;
    }

    function doDownloadPlugin(p, activateFlag) {
      p.task = { status: "queued", progress: 0, downloaded: 0, total: -1, speedBps: 0 };
      refreshOneCard(p);
      call("pluginCenter.download", { key: p.key, activate: activateFlag !== false }).catch(function (e) {
        p.task = { status: "error", error: (e && e.message) || "下载失败" };
        refreshOneCard(p);
        toast("下载失败：" + ((e && e.message) || e));
      });
    }

    function handlePact(act, p, elBtn) {
      if (!p) return;
      if (act === "menu") return;
      if (act === "enter") { handlePact("goHome", p, elBtn); return; }
      if (act === "use") { handlePact("activate", p, elBtn); return; }
      if (act === "download") { doDownloadPlugin(p, true); return; }
      if (act === "pause") { call("pluginCenter.pause", { key: p.key }); return; }
      if (act === "resume") { call("pluginCenter.resume", { key: p.key }); return; }
      if (act === "cancel") { call("pluginCenter.cancel", { key: p.key }); p.task = null; refreshOneCard(p); return; }
      if (act === "activate") {
        if (elBtn && elBtn.disabled !== undefined) { elBtn.disabled = true; elBtn.textContent = "启用中…"; }
        launchPluginWithService(function () { return call("pluginCenter.activate", { moduleId: p.moduleId || (p.exclusive ? "hongguo" : "") }); }, p.title || "插件", needsBridge(p));
        return;
      }
      if (act === "export") {
        var emid = p.moduleId || (p.exclusive ? "hongguo" : "");
        if (!emid) { toast("该插件模块 ID 无效"); return; }
        doExportPluginIds([emid]);
        return;
      }
      if (act === "uninstall") { confirmUninstall(p); return; }
      if (act === "deactivate") { doDeactivatePlugin(elBtn || null); return; }
      if (act === "goHome") { try { Settings.set("cat:hongguo", ""); } catch (_) {} Router.reset("home", { category: "" }); return; }
    }

    function onPluginCardClick(p, cardEl) {
      var st = (p.task && p.task.status) || "idle";
      if (st === "downloading" || st === "installing" || st === "queued" || st === "paused") { toast("正在下载/安装中，请稍候…"); return; }
      if (!p.installed) { doDownloadPlugin(p, true); return; }
      if (p.active) { handlePact("goHome", p, cardEl); return; }
      handlePact("activate", p, cardEl);
    }

    function bindCardActions(cardEl, p) {
      cardEl.onkeydown = function (e) {
        if ((e.key === "Enter" || e.key === " ") && e.target === cardEl) { e.preventDefault(); onPluginCardClick(p, cardEl); }
      };
    }

    function bindListDelegation() {
      if (!listEl || listEl.__v2Delegated) return;
      listEl.__v2Delegated = true;
      listEl.addEventListener("click", function (e) {
        if (Date.now() < (listEl.__suppressUntil || 0)) { e.preventDefault(); e.stopPropagation(); return; }
        var btn = e.target.closest ? e.target.closest("[data-pact]") : null;
        if (btn && listEl.contains(btn)) {
          e.stopPropagation();
          var cardB = btn.closest("[data-card-key]");
          var pB = cardB ? findPluginByKey(cardB.getAttribute("data-card-key")) : null;
          if (!pB) return;
          var act = btn.getAttribute("data-pact");
          if (act === "menu") openCardMenu(btn, pB); else handlePact(act, pB, btn);
          return;
        }
        var card = e.target.closest ? e.target.closest("[data-card-key]") : null;
        if (!card || !listEl.contains(card)) return;
        var p = findPluginByKey(card.getAttribute("data-card-key"));
        if (p) onPluginCardClick(p, card);
      });
      listEl.addEventListener("contextmenu", function (e) {
        var card = e.target.closest ? e.target.closest("[data-card-key]") : null;
        if (!card || !listEl.contains(card)) return;
        e.preventDefault();
        var p = findPluginByKey(card.getAttribute("data-card-key"));
        if (!p) return;
        listEl.__suppressUntil = Date.now() + 650;
        openCardMenu({ x: e.clientX, y: e.clientY }, p);
      });
      var lp = null;
      function clearLp() { if (lp && lp.timer) clearTimeout(lp.timer); lp = null; }
      listEl.addEventListener("touchstart", function (e) {
        clearLp();
        if (!e.touches || e.touches.length !== 1) return;
        var card = e.target.closest ? e.target.closest("[data-card-key]") : null;
        if (!card || !listEl.contains(card)) return;
        var t = e.touches[0];
        var x = t.clientX, y = t.clientY, key = card.getAttribute("data-card-key");
        lp = { x: x, y: y, key: key, timer: setTimeout(function () {
          lp = null;
          var p = findPluginByKey(key);
          if (!p) return;
          listEl.__suppressUntil = Date.now() + 650;
          try { if (navigator.vibrate) navigator.vibrate(12); } catch (_) {}
          openCardMenu({ x: x, y: y }, p);
        }, 470) };
      }, { passive: true });
      listEl.addEventListener("touchmove", function (e) {
        if (!lp || !e.touches || !e.touches.length) return;
        var t = e.touches[0];
        if (Math.abs(t.clientX - lp.x) > 10 || Math.abs(t.clientY - lp.y) > 10) clearLp();
      }, { passive: true });
      listEl.addEventListener("touchend", clearLp, { passive: true });
      listEl.addEventListener("touchcancel", clearLp, { passive: true });
    }

    /* -------------------- 插件导出（单个 / 多选 / 全部） -------------------- */
    var exportState = { selected: {} };
    function ensureExportStyle() {
      if (document.getElementById("ph-export-style")) return;
      var st = document.createElement("style");
      st.id = "ph-export-style";
      st.textContent = [
        ".ph-exp-toolbar{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;align-items:center}",
        ".ph-exp-summary{font-size:12.5px;color:var(--text2);margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}",
        ".ph-exp-list{max-height:46vh;overflow-y:auto;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:7px;margin-bottom:12px;border:1px solid var(--line,rgba(128,128,128,.16));border-radius:14px;padding:8px;background:var(--bg,rgba(128,128,128,.04))}",
        ".ph-exp-row{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:11px;background:var(--surface);border:1px solid transparent;cursor:pointer;transition:border-color .15s,background .15s;user-select:none}",
        ".ph-exp-row.sel{border-color:var(--primary);background:var(--primary-dim,rgba(91,140,255,.1))}",
        ".ph-exp-check{width:21px;height:21px;min-width:21px;border-radius:7px;border:2px solid var(--text3,rgba(128,128,128,.5));display:flex;align-items:center;justify-content:center;color:transparent;font-size:13px;font-weight:800;box-sizing:border-box;flex-shrink:0;transition:all .15s}",
        ".ph-exp-row.sel .ph-exp-check{background:var(--primary);border-color:var(--primary);color:#fff}",
        ".ph-exp-ava{width:34px;height:34px;min-width:34px;border-radius:10px;background:linear-gradient(135deg,var(--primary),var(--primary2,#8b6bff));color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center;font-size:15px}",
        ".ph-exp-name{font-size:13.5px;font-weight:700;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
        ".ph-exp-meta{font-size:11px;color:var(--text3);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
        ".ph-exp-ops{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap}",
        ".ph-exp-btn.primary{background:var(--primary);color:#fff;border-color:transparent}.ph-exp-btn.primary:disabled{opacity:.5}"
      ].join("\n");
      document.head.appendChild(st);
    }
    if (!window.__phExportEvBound) {
      window.__phExportEvBound = true;
      Events.on("pluginExported", function (r) {
        if (!r || r.cancelled) return;
        if (r.error) toast("插件导出失败：" + r.error);
        else if (r.ok) toast(r.path ? ("插件已导出：" + r.path) : "插件 ZIP 已导出成功");
      });
    }
    function doExportPluginIds(ids) {
      var uniq = [], seen = {};
      (ids || []).forEach(function (x) { if (x && !seen[x]) { seen[x] = true; uniq.push(String(x)); } });
      if (!uniq.length) { toast("请先选择要导出的插件"); return false; }
      toast("正在打包 " + uniq.length + " 个插件，请稍候…");
      call("device.exportModules", { ids: uniq, kind: "plugin" }).catch(function (e) {
        toast("插件导出失败：" + (e && e.message ? e.message : "当前环境不支持"));
      });
      return true;
    }
    function dedupExportable(list) {
      var out = [], seen = {};
      (list || []).forEach(function (p) {
        if (!p || !p.installed) return;
        var mid = p.moduleId || (p.exclusive ? "hongguo" : "");
        if (!mid || seen[mid]) return;
        seen[mid] = true;
        out.push({ moduleId: mid, title: p.title || p.name || mid, version: (p.localVersion || p.version || "1.0.0"), type: p.type || "" });
      });
      return out;
    }
    function openExportDialog() {
      ensureExportStyle();
      var box = el('<div><div class="yg-exp-loading" style="padding:20px;text-align:center;color:var(--text3);font-size:13px">正在读取已安装插件…</div></div>');
      var dsh = sheet({ title: "导出插件", body: box, center: true, wide: true, unanchored: true });
      var selected = {};
      var items = [];

      function draw() {
        var ids = Object.keys(selected).filter(function (k) { return selected[k]; });
        var allSel = items.length > 0 && ids.length === items.length;
        var html = '<div class="ph-exp-summary"><span>共 <b>' + items.length + '</b> 个已安装插件，已选 <b style="color:var(--primary)">' + ids.length + '</b> 个</span>' +
          '<span style="font-size:11.5px;color:var(--text3)">支持直接导回插件中心</span></div>' +
          '<div class="ph-exp-toolbar">' +
            '<button type="button" class="ph-btn ghost sm" data-e="all">' + (allSel ? "取消全选" : "全选") + '</button>' +
            '<button type="button" class="ph-btn ghost sm" data-e="clear">清空选择</button>' +
            '<span style="flex:1"></span>' +
            '<button type="button" class="ph-btn soft sm" data-e="exportAll">导出全部 (' + items.length + ')</button>' +
            '<button type="button" class="ph-btn primary sm ph-exp-btn" data-e="exportSel"' + (ids.length ? "" : " disabled") + '>导出已选 (' + ids.length + ')</button>' +
          '</div><div class="ph-exp-list">';
        if (!items.length) html += '<div style="padding:24px 10px;text-align:center;color:var(--text3);font-size:13px">暂无已安装的插件可导出</div>';
        items.forEach(function (p) {
          var on = !!selected[p.moduleId];
          html += '<div class="ph-exp-row' + (on ? ' sel' : '') + '" data-mid="' + esc(p.moduleId) + '" role="checkbox" aria-checked="' + on + '">' +
            '<div class="ph-exp-check">✓</div>' +
            '<div class="ph-exp-ava">' + esc(String(p.title || "插").slice(0, 1)) + '</div>' +
            '<div style="flex:1;min-width:0"><div class="ph-exp-name">' + esc(p.title) + '</div><div class="ph-exp-meta">v' + esc(p.version) + (p.type ? (' · ' + esc(p.type)) : '') + ' · ' + esc(p.moduleId) + '</div></div>' +
            '<button type="button" class="ph-btn ghost sm" data-exp-one="' + esc(p.moduleId) + '" style="color:var(--primary);flex-shrink:0">单独导出</button>' +
            '</div>';
        });
        html += '</div>';
        box.innerHTML = html;
        box.querySelectorAll(".ph-exp-row").forEach(function (row) {
          row.onclick = function (e) {
            var btnOne = e.target.closest ? e.target.closest("[data-exp-one]") : null;
            if (btnOne) { e.stopPropagation(); doExportPluginIds([btnOne.getAttribute("data-exp-one")]); return; }
            var mid = row.getAttribute("data-mid");
            selected[mid] = !selected[mid];
            draw();
          };
        });
        box.querySelector('[data-e="all"]').onclick = function () {
          if (allSel) items.forEach(function (p) { selected[p.moduleId] = false; });
          else items.forEach(function (p) { selected[p.moduleId] = true; });
          draw();
        };
        box.querySelector('[data-e="clear"]').onclick = function () { selected = {}; draw(); };
        box.querySelector('[data-e="exportAll"]').onclick = function () {
          if (items.length && doExportPluginIds(items.map(function (p) { return p.moduleId; }))) dsh.close();
        };
        box.querySelector('[data-e="exportSel"]').onclick = function () {
          var selIds = items.filter(function (p) { return selected[p.moduleId]; }).map(function (p) { return p.moduleId; });
          if (selIds.length && doExportPluginIds(selIds)) dsh.close();
        };
      }

      call("pluginCenter.list", { force: false }).then(function (data) {
        if (!box.isConnected) return;
        var arr = (data && data.plugins) || [];
        items = dedupExportable(arr);
        items.forEach(function (p) { selected[p.moduleId] = true; });
        draw();
      }).catch(function (e) {
        if (!box.isConnected) return;
        box.innerHTML = '<div style="padding:20px;text-align:center;color:#ef5350;font-size:13px">读取失败：' + esc(e && e.message || e) + '</div>';
      });
      return dsh;
    }

    function openCardMenu(anchorOrPoint, p) {
      injectStyle();
      var items = [];
      if (p.installed) items.push({ label: "导出插件", icon: "export", onClick: function () {
        var emid = p.moduleId || (p.exclusive ? "hongguo" : "");
        if (!emid) { toast("该插件模块 ID 无效"); return; }
        doExportPluginIds([emid]);
      } });
      if (p.installed) items.push({ label: "卸载插件", icon: "trash", danger: true, onClick: function () { confirmUninstall(p); } });
      if (p.installed) items.push({ sep: true });
      if (p.active) items.push({ label: "停用并恢复原视频源", icon: "stop", onClick: function () { doDeactivatePlugin(null); } });
      if (p.installed) items.push({ label: p.updateAvailable ? ("下载更新 v" + p.version) : "重新下载插件", icon: "download", onClick: function () { call("pluginCenter.download", { key: p.key, activate: false }); } });
      if (!p.installed) items.push({ label: "下载此插件", icon: "download", onClick: function () { doDownloadPlugin(p, true); } });
      items.push({ label: "导入本地插件 ZIP", icon: "import", onClick: function () { importLocalZip(); } });
      openDropMenu(anchorOrPoint, items);
    }

    function confirmUninstall(p) {
      var isAct = !!p.active;
      var cb = el('<div>' +
        '<div style="font-size:13.5px;line-height:1.7;color:var(--text);margin-bottom:6px">确定卸载「<b>' + esc(p.title || "此插件") + '</b>」吗？</div>' +
        '<div class="ph-desc">' + (isAct ? (needsBridge(p) ? '该插件当前正在使用。卸载后会<b style="color:#ef5350">自动停止本地桥接服务并恢复你原来的视频源</b>，然后删除本地插件文件。' : '该插件当前正在使用。卸载后会<b style="color:#ef5350">自动恢复你原来的视频源</b>，然后删除本地插件文件。') : '卸载将删除本地插件文件，不影响你已经保存的历史记录与收藏。') + '</div>' +
        '<div class="ph-modal-btns"><button type="button" class="ph-btn ghost" data-a="no">取消</button><button type="button" class="ph-btn danger-solid" data-a="yes">确认卸载</button></div></div>');
      var dsh = sheet({ title: "卸载插件确认", body: cb, center: true });
      cb.querySelector('[data-a="no"]').onclick = function () { dsh.close(); };
      cb.querySelector('[data-a="yes"]').onclick = function () {
        var yesBtn = cb.querySelector('[data-a="yes"]');
        yesBtn.disabled = true; yesBtn.textContent = "正在卸载…";
        call("pluginCenter.uninstall", { key: p.key, moduleId: p.moduleId || (p.exclusive ? "hongguo" : "") }).then(function (res) {
          var wasCurPlugin = res && res.moduleId && (Settings.get("currentSource", "") === res.moduleId || isAct);
          if (wasCurPlugin || (res && res.moduleId && Settings.get("activePluginId", "") === res.moduleId)) {
            applyPluginRestored((res && typeof res.restoredSource === "string") ? res.restoredSource : "", { force: true });
          }
          dsh.close();
          loadList(true);
          Events.fire("tvboxChanged", { fromSwitch: true });
          setTimeout(function () { toast("插件已卸载" + (wasCurPlugin ? "，已恢复原视频源" : "")); }, 120);
        }).catch(function (e) {
          yesBtn.disabled = false; yesBtn.textContent = "确认卸载";
          toast(e.message || "卸载失败");
        });
      };
    }

    function enterPluginHomeFresh() {
      var p = (window.PluginCustomUI && typeof window.PluginCustomUI.refresh === "function")
        ? window.PluginCustomUI.refresh(true).catch(function () {}) : Promise.resolve();
      return p.then(function () {
        try { Router.reset("home", { category: "" }); } catch (_) { switchMainTab("home"); }
      });
    }
    function launchPluginWithService(activateFn, title, needBridge) {
      var label = title || "插件";
      // Non-bridge plugins (e.g. HaniMu) activate directly without any service modal or polling.
      if (!needBridge) {
        try { window.HomeStartupSnapshot = null; window.HomeNeedsRefresh = true; if (window.HomeCache) { HomeCache.cats = null; HomeCache.data = {}; } if (typeof invalidateSourceHome === "function") invalidateSourceHome(); } catch (_) {}
        return activateFn().then(function (res) {
          var mid = (res && typeof res === "object" && res.moduleId) || "";
          toast("已启用「" + label + "」");
          return enterPluginHomeFresh().then(function () { return { ok: true, moduleId: mid }; });
        }).catch(function (e) {
          toast("启用失败：" + (e && e.message || "未知错误"));
          throw e;
        });
      }
      var finished = false;
      var body = el('<div>' +
        '<div class="ph-guide-box" style="text-align:center;padding:14px 12px"><span class="ph-dot busy" style="display:inline-block;margin-right:8px"></span><span id="lp-step">正在启用「' + esc(label) + '」并启动本地服务…</span></div>' +
        '<div class="ph-desc" style="margin-top:10px">服务就绪后会自动进入首页；你也可以点“后台继续”直接进入首页，服务将在后台继续启动。</div>' +
        '<div class="ph-modal-btns"><button type="button" class="ph-btn ghost" data-a="bg">后台继续</button></div></div>');
      var sh = sheet({ title: "启动插件服务", body: body, center: true, dismissable: true });
      function goHomeBg() {
        if (finished) return;
        finished = true;
        clearInterval(timer); clearTimeout(capTimer);
        sh.close();
        try { window.HomeStartupSnapshot = null; } catch (_) {}
        toast("本地服务正在后台继续启动，正在打开首页");
        enterPluginHomeFresh();
      }
      body.querySelector('[data-a="bg"]').onclick = goHomeBg;
      var timer = 0, capTimer = 0;
      activateFn().then(function () {
        if (finished) return;
        var stepEl = body.querySelector("#lp-step");
        if (stepEl) stepEl.textContent = "正在检测「" + label + "」服务状态…";
        var tries = 0;
        timer = setInterval(function () {
          if (finished) { clearInterval(timer); return; }
          tries++;
          call("pluginCenter.bridgeState").then(function (st) {
            if (finished) return;
            if (st && st.running) {
              finished = true;
              clearInterval(timer); clearTimeout(capTimer);
              sh.close();
              try { window.HomeStartupSnapshot = null; } catch (_) {}
              enterPluginHomeFresh();
            } else if (tries > 40) {
              goHomeBg();
            }
          }).catch(function () {});
        }, 600);
        capTimer = setTimeout(goHomeBg, 15000);
      }).catch(function (e) {
        if (finished) return;
        finished = true;
        clearInterval(timer); clearTimeout(capTimer);
        sh.close();
        toast("启用失败：" + (e && e.message || "未知错误"));
        try { loadList(false); } catch (_) {}
      });
      return new Promise(function () {});
    }

    function refreshOneCard(p) {
      var key = String(p.key || p.id);
      var old = listEl.querySelector('.ph-card-v2[data-card-key="' + key.replace(/"/g, "") + '"]');
      if (!old) return;
      if (patchPluginProgressInPlace(old, p)) return;
      var ns = cardSig(p);
      if (old.__pcSig === ns) return;
      var tmp = document.createElement("div");
      tmp.innerHTML = cardHtml(p);
      var card = tmp.firstElementChild;
      card.style.animation = "none";
      card.classList.add("ph-no-anim");
      card.__pcSig = ns;
      old.replaceWith(card);
    }
    function renderCards(data) {
      if (!data) return;
      lastPageData = data;
      renderTypeTabs(data);
      renderHero(data);
      var items = (data.plugins || []).filter(matchOnlineType);
      listEl.classList.remove("view-grid", "view-list");
      listEl.classList.add("view-" + onlineViewMode);
      if (!items.length) {
        var emptyMsg = keyword ? "没有找到匹配的插件，换个关键词试试" : "当前分类下暂无可用的插件";
        if (!listEl.querySelector(".ph-empty-v2")) listEl.innerHTML = '<div class="ph-empty-v2" style="grid-column:1/-1;padding:38px 16px;text-align:center;color:var(--text3,var(--muted));font-size:13px">' + emptyMsg + '</div>';
        return;
      }
      var existing = {};
      Array.prototype.slice.call(listEl.children).forEach(function (n) {
        var k = n.getAttribute && n.getAttribute("data-card-key");
        if (k) existing[k] = n; else if (n.parentNode === listEl && n.classList.contains("ph-empty-v2")) n.remove();
      });
      var desired = [];
      items.forEach(function (p) {
        var key = String(p.key || p.id);
        var sig = cardSig(p);
        var node = existing[key];
        if (node) delete existing[key];
        if (!node) {
          var tmp = document.createElement("div");
          tmp.innerHTML = cardHtml(p);
          node = tmp.firstElementChild;
          node.__pcSig = sig;
        } else {
          var psig = (node.querySelector(".ph-v2-prog") ? "prog:" : "") + sig;
          var curSig = (node.__pcProg ? "prog:" : "") + node.__pcSig;
          var isBusyNow = node.classList.contains("is-busy");
          if (isBusyNow && p.task && p.task.status === "downloading" && patchPluginProgressInPlace(node, p)) {
            node.__pcSig = sig;
          } else if (node.__pcSig !== sig) {
            var tmp2 = document.createElement("div");
            tmp2.innerHTML = cardHtml(p);
            var nn = tmp2.firstElementChild;
            nn.style.animation = "none"; nn.classList.add("ph-no-anim");
            nn.__pcSig = sig;
            node.replaceWith(nn);
            node = nn;
          }
        }
        desired.push(node);
      });
      Array.prototype.slice.call(listEl.children).forEach(function (n) {
        if (desired.indexOf(n) < 0) { try { n.remove(); } catch (_) {} }
      });
      for (var i = 0; i < desired.length; i++) {
        if (listEl.children[i] !== desired[i]) listEl.insertBefore(desired[i], listEl.children[i] || null);
      }
    }

    function applyListData(data) {
      if (!alive() || !data) return;
      var _keepY = (typeof window.__phSavedScrollY === "number" && window.__phSavedScrollY > 0) ? window.__phSavedScrollY : root.scrollTop;
      lastPageData = data; if (window.YMUpdateDots) try { YMUpdateDots.setPluginsFromList((data && data.plugins) || []); } catch (_) {}
      try {
        window.__pluginBizTypes = window.__pluginBizTypes || {};
        (data.plugins || []).forEach(function (p) {
          if (p.moduleId && p.type) window.__pluginBizTypes[p.moduleId] = p.type;
        });
      } catch (_) {}
      try { renderHero(data); } catch (_) {}
      try { renderBridge(data.bridge); } catch (_) {}
      renderCards(data);
      var mt = root.querySelector("#ph-mode-tag");
      if (mt) mt.textContent = data.offline ? "离线缓存" : (data.title || "在线插件");
      if (_keepY > 0) {
        root.scrollTop = _keepY;
        setTimeout(function () { if (root.isConnected && _keepY > 0) root.scrollTop = _keepY; }, 60);
        setTimeout(function () { if (root.isConnected && _keepY > 0) root.scrollTop = _keepY; }, 220);
      }
    }
    window.__phApplyCatalogData = function (d) { try { if (alive()) applyListData(d); } catch (_) {} };
    function loadList(force) {
      return call("pluginCenter.list", { force: !!force }).then(function (data) {
        applyListData(data);
      }).catch(function (e) {
        if (!alive()) return;
        listEl.innerHTML = "";
        listEl.appendChild(errorView("插件中心加载失败：" + (e.message || "网络错误"), function () { reload(true); }));
      });
    }
    function reload(force) {
      if (!listEl.querySelector(".ph-card-v2")) listEl.innerHTML = skeletonCardsHtml();
      return loadList(force);
    }

    function syncBizTypesMap() {
      return call("pluginCenter.moduleTypes", {}).then(function (m) {
        if (m && typeof m === "object") window.__pluginBizTypes = Object.assign(window.__pluginBizTypes || {}, m);
        return m;
      }).catch(function () { return null; });
    }

    // Pure-JS ZIP central directory scan (no decompression needed) for real stage progress
    function scanZipEntries(base64) {
      var bin = atob(base64), n = bin.length, bytes = new Uint8Array(n);
      for (var i = 0; i < n; i++) bytes[i] = bin.charCodeAt(i);
      function u16(o) { return bytes[o] | (bytes[o + 1] << 8); }
      function u32(o) { return (bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) >>> 0; }
      var eocd = -1, start = Math.max(0, n - 65557);
      for (var j = n - 22; j >= start; j--) {
        if (u32(j) === 0x06054b50) { eocd = j; break; }
      }
      var info = { size: n, count: 0, names: [], uncompressed: 0, hasManifest: false, hasMain: false };
      if (eocd < 0) return info;
      var count = u16(eocd + 10), ptr = u32(eocd + 16);
      for (var k = 0; k < count && ptr + 46 <= n; k++) {
        if (u32(ptr) !== 0x02014b50) break;
        var fnLen = u16(ptr + 28), exLen = u16(ptr + 30), cmLen = u16(ptr + 32);
        var uncomp = u32(ptr + 24);
        var name = "";
        for (var m = 0; m < fnLen; m++) name += String.fromCharCode(bytes[ptr + 46 + m]);
        try { name = decodeURIComponent(escape(name)); } catch (_) {}
        info.count++;
        info.uncompressed += uncomp;
        if (info.names.length < 8) info.names.push(name);
        if (/(^|\/)manifest\.json$/i.test(name)) info.hasManifest = true;
        if (/(^|\/)main\.js$/i.test(name)) info.hasMain = true;
        ptr += 46 + fnLen + exLen + cmLen;
      }
      return info;
    }

    function importProgressModal(fileName, fileSizeText) {
      var stages = [
        { t: "读取本地插件包", s: "读取文件字节并校验大小" },
        { t: "解析插件包结构", s: "扫描 ZIP 目录与 manifest.json 清单" },
        { t: "安装并写入模块库", s: "解压规则脚本并注册视频源/扩展源" },
        { t: "启用插件并同步数据", s: "启用模块、同步类型标签并刷新列表" }
      ];
      var body = el('<div class="imp-box" style="padding:4px 2px 2px">' +
        '<style>' +
          '.imp-pct-row{display:flex;align-items:baseline;justify-content:space-between;margin:2px 0 8px}' +
          '.imp-pct{font-size:28px;font-weight:800;color:var(--primary,#f5c518);font-variant-numeric:tabular-nums}' +
          '.imp-file{font-size:12.5px;color:var(--text2);word-break:break-all;margin-bottom:12px;line-height:1.5}' +
          '.imp-track{height:9px;border-radius:99px;background:var(--surface2,rgba(128,128,128,.14));overflow:hidden;margin-bottom:8px}' +
          '.imp-fill{height:100%;width:0%;border-radius:99px;background:linear-gradient(90deg,#f5c518,#ffd95e);transition:width .22s ease}' +
          '.imp-now{font-size:13px;font-weight:600;color:var(--text);margin-bottom:12px;min-height:18px}' +
          '.imp-steps{display:flex;flex-direction:column;gap:9px}' +
          '.imp-step{display:flex;align-items:center;gap:10px;padding:10px 11px;border-radius:12px;background:var(--surface2,rgba(128,128,128,.07));opacity:.55;transition:opacity .2s,background .2s}' +
          '.imp-step.act{opacity:1;background:rgba(245,197,24,.11)}' +
          '.imp-step.done{opacity:1}' +
          '.imp-ic{width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;flex:none;background:rgba(128,128,128,.18);color:var(--text2)}' +
          '.imp-step.act .imp-ic{background:transparent;border:2px solid rgba(245,197,24,.25);border-top-color:#f5c518;width:18px;height:18px;animation:impSpin .8s linear infinite}' +
          '.imp-step.done .imp-ic{background:#f5c518;color:#222}' +
          '@keyframes impSpin{to{transform:rotate(360deg)}}' +
          '.imp-st-t{font-size:12.5px;font-weight:600;color:var(--text)}' +
          '.imp-st-s{font-size:11px;color:var(--text2);margin-top:2px}' +
          '.imp-err{margin-top:12px;padding:10px 12px;border-radius:10px;background:rgba(255,80,80,.12);color:#e5484d;font-size:12px;line-height:1.5;word-break:break-word;display:none}' +
          '.imp-foot{margin-top:16px;display:flex;justify-content:flex-end;gap:10px}' +
        '</style>' +
        '<div class="imp-pct-row"><span class="imp-pct" id="imp-pct">0%</span><span style="font-size:11.5px;color:var(--text2)" id="imp-badge">准备中</span></div>' +
        '<div class="imp-track"><div class="imp-fill" id="imp-fill"></div></div>' +
        '<div class="imp-file" id="imp-file"></div>' +
        '<div class="imp-now" id="imp-now"></div>' +
        '<div class="imp-steps" id="imp-steps"></div>' +
        '<div class="imp-err" id="imp-err"></div>' +
        '<div class="imp-foot" id="imp-foot" style="display:none"><button type="button" class="ph-btn soft" id="imp-close-btn">关闭</button></div>' +
        '</div>');
      body.querySelector("#imp-file").textContent = (fileName || "plugin.zip") + (fileSizeText ? " · " + fileSizeText : "");
      var sh = sheet({ title: "正在导入插件", body: body, center: true, dismissable: false });
      var pct = 0, curStage = -1, animTimer = 0;
      function setPct(p) {
        pct = Math.max(pct, Math.min(100, Math.round(p)));
        var f = body.querySelector("#imp-fill"), t = body.querySelector("#imp-pct");
        if (f) f.style.width = pct + "%";
        if (t) t.textContent = pct + "%";
      }
      function drawStage(si) {
        curStage = si;
        var box = body.querySelector("#imp-steps");
        if (!box) return;
        box.innerHTML = "";
        stages.forEach(function (st, i) {
          var cls = i < si ? "done" : (i === si ? "act" : "");
          var ic = i < si ? "✓" : (i > si ? String(i + 1) : "");
          box.innerHTML += '<div class="imp-step ' + cls + '"><span class="imp-ic">' + ic + '</span><div><div class="imp-st-t">' + st.t + '</div><div class="imp-st-s">' + st.s + '</div></div></div>';
        });
        var nowEl = body.querySelector("#imp-now");
        if (nowEl && si < stages.length) nowEl.textContent = "当前步骤：" + stages[si].t;
      }
      function animateRange(from, to, durMs) {
        clearInterval(animTimer);
        var t0 = Date.now();
        animTimer = setInterval(function () {
          var r = Math.min(1, (Date.now() - t0) / durMs);
          setPct(from + (to - from) * (r * (2 - r)));
          if (r >= 1) clearInterval(animTimer);
        }, 40);
      }
      setPct(6); drawStage(0);
      return {
        close: function () { clearInterval(animTimer); sh.close(); },
        stage1Done: function (scan) {
          drawStage(0); setPct(22);
          var ft = body.querySelector("#imp-file");
          if (ft && scan) ft.textContent = (fileName || "plugin.zip") + " · 包大小 " + fileSizeText + " · 共 " + scan.count + " 个文件";
          drawStage(1);
          animateRange(22, 42, 260);
        },
        stage2Done: function (scan) {
          clearInterval(animTimer);
          setPct(46); drawStage(2);
          var st = body.querySelectorAll(".imp-st-s");
          if (st[1] && scan) st[1].textContent = "清单校验通过（含 manifest.json" + (scan.hasMain ? " 与 main.js" : "") + "）";
          var badge = body.querySelector("#imp-badge"); if (badge) badge.textContent = "安装中";
          animateRange(46, 83, 3600);
        },
        stage3Done: function (label) {
          clearInterval(animTimer);
          setPct(88); drawStage(3);
          var badge = body.querySelector("#imp-badge"); if (badge) badge.textContent = "即将完成";
          animateRange(88, 97, 500);
        },
        finish: function (titleText) {
          clearInterval(animTimer);
          setPct(100); drawStage(4);
          var nowEl = body.querySelector("#imp-now"); if (nowEl) nowEl.textContent = "导入完成：" + (titleText || fileName || "插件");
          var badge = body.querySelector("#imp-badge"); if (badge) badge.textContent = "已完成 ✓";
          body.querySelectorAll(".imp-step").forEach(function (s) { s.className = "imp-step done"; var ic = s.querySelector(".imp-ic"); if (ic) { ic.textContent = "✓"; } });
          var self = this;
          setTimeout(function () { self.close(); }, 750);
        },
        fail: function (msg) {
          clearInterval(animTimer);
          var nowEl = body.querySelector("#imp-now"); if (nowEl) nowEl.textContent = "插件导入未完成";
          var badge = body.querySelector("#imp-badge"); if (badge) badge.textContent = "失败";
          var e = body.querySelector("#imp-err"); if (e) { e.style.display = "block"; e.textContent = String(msg || "未知错误"); }
          var f = body.querySelector("#imp-foot"); if (f) f.style.display = "flex";
          var cb = body.querySelector("#imp-close-btn"); if (cb) cb.onclick = function () { sh.close(); };
        }
      };
    }

    function importLocalZip() {
      pickFile(".zip,application/zip,application/x-zip-compressed", false, {}).then(function (f) {
        if (!f || !f.base64) return;
        var sizeKb = Math.max(1, Math.round((f.base64.length * 0.75) / 1024));
        var sizeTxt = sizeKb >= 1024 ? (sizeKb / 1024).toFixed(2) + " MB" : sizeKb + " KB";
        var prog = importProgressModal(f.name || "plugin.zip", sizeTxt);
        setTimeout(function () {
          var scan;
          try { scan = scanZipEntries(f.base64); }
          catch (e) { prog.fail("插件包读取失败：" + (e.message || e)); return; }
          prog.stage1Done(scan);
          setTimeout(function () {
            if (!scan.count || !scan.hasManifest) {
              prog.fail("所选 ZIP 压缩包内未找到 manifest.json，请选择有效的优幕插件包（.zip）。");
              return;
            }
            prog.stage2Done(scan);
            call("pluginCenter.installLocal", { base64: f.base64, name: f.name || "plugin.zip" }).then(function (res) {
              prog.stage3Done();
              var mid = res && res.moduleId || "";
              if (mid) {
                Settings.set("activePluginId", mid);
                Settings.set("currentSource", mid);
                if (res.bizType || res.type) {
                  window.__pluginBizTypes = window.__pluginBizTypes || {};
                  window.__pluginBizTypes[mid] = res.bizType || res.type;
                }
              }
              try { window.HomeStartupSnapshot = null; } catch (_) {}
              syncBizTypesMap().then(function () {
                loadList(true);
                prog.finish((res && res.title) || f.name || "本地插件");
                toast("已导入并启用插件");
              });
            }).catch(function (e) {
              prog.fail(e && e.message ? e.message : String(e || "插件安装失败"));
            });
          }, 320);
        }, 60);
      }).catch(function (e) {
        if (e && e.message && e.message !== "cancelled" && e.message !== "canceled") toast("文件选择取消或失败：" + e.message);
      });
    }

    var backBtn = root.querySelector("#ph-back");
    if (backBtn) backBtn.style.display = "none";
    var savedPhY = (typeof window.__phSavedScrollY === "number") ? window.__phSavedScrollY : 0;
    function restorePhScroll(y) {
      var target = (typeof y === "number") ? y : ((typeof window.__phSavedScrollY === "number") ? window.__phSavedScrollY : savedPhY);
      function applyY() { try { if (target > 0) root.scrollTop = target; } catch (_) {} }
      applyY();
      requestAnimationFrame(applyY);
      [40, 120, 260, 480].forEach(function (ms) { setTimeout(applyY, ms); });
    }
    if (!root.__phScrollTracked) {
      root.__phScrollTracked = true;
      root.__phUserActive = false;
      ["wheel", "touchmove"].forEach(function (ev) { root.addEventListener(ev, function () { root.__phUserActive = true; }, { passive: true }); });
      root.addEventListener("scroll", function () {
        if (root.isConnected && root.__alive && root.__phUserActive) {
          window.__phSavedScrollY = root.scrollTop;
          root.__phLastUserY = root.scrollTop;
          try { if (window.Router && Router.current && Router.current.page === "pluginCenter") Router.current.scroll = root.scrollTop; } catch (_) {}
        }
      }, { passive: true });
      root.__suspend = function () {
        var curY = (root.scrollTop > 0) ? root.scrollTop : (window.__phSavedScrollY || 0);
        if (curY > 0) { window.__phSavedScrollY = curY; root.__phLastUserY = curY; }
        if (window.Router && Router.current && Router.current.page === "pluginCenter") Router.current.scroll = curY;
      };
      window.__phRestoreScroll = function () {
        var y = window.__phSavedScrollY || 0;
        if (y > 0 && root.isConnected) {
          root.scrollTop = y;
          setTimeout(function () { if (root.isConnected && !root.__phUserActive) root.scrollTop = y; }, 90);
        }
      };
    }
    root.__resume = function () {
      if (!alive()) return;
      root.__phUserActive = false;
      var targetKeep = root.scrollTop > 0 ? root.scrollTop : (window.__phSavedScrollY || root.scrollTop || 0);
      if (targetKeep > 0) {
        window.__phSavedScrollY = targetKeep;
        function applySavedPh() { try { root.scrollTop = targetKeep; } catch (_) {} }
        applySavedPh();
        requestAnimationFrame(applySavedPh);
        setTimeout(applySavedPh, 60);
        setTimeout(applySavedPh, 180);
      }
      var hasCards = listEl && listEl.querySelector && listEl.querySelectorAll(".ph-card, .ph-item, [data-plugin-key], .ph-grid > *:not(.ph-sk)").length > 0;
      if (!hasCards) {
        loadList(false).then(function () { window.__phRestoreScroll && window.__phRestoreScroll(); });
      } else if (Date.now() - (root.__lastForceAt || 0) > 300000) {
        // Silent refresh without skeleton or scroll jump after 5 minutes idle
        loadList(false).then(function () { window.__phRestoreScroll && window.__phRestoreScroll(); });
      }
      window.__phRestoreScroll && window.__phRestoreScroll();
    };
    var qEl = function (sel) { return root.querySelector(sel); };
    if (qEl("#ph-import")) qEl("#ph-import").onclick = importLocalZip;
    var phTopRefresh = qEl("#ph-refresh-top"); if (phTopRefresh) phTopRefresh.onclick = function () { reload(true); };
    var phSearchInput = qEl("#ph-search-input");
    if (phSearchInput) phSearchInput.oninput = function () { onlineSearchKw = String(phSearchInput.value || "").trim().toLowerCase(); if (lastPageData) renderCards(lastPageData); };
    if (qEl("#ph-refresh")) qEl("#ph-refresh").onclick = function () { reload(true); };
    if (qEl("#ph-check-upd")) qEl("#ph-check-upd").onclick = function () { PluginHub.checkUpdates(true); };

    // Live download progress updates (in-place card replacement, zero full-page re-render).
    function onDl(ev) {
      if (!alive()) return;
      if (!ev || !ev.key) return;
      var cardEl = listEl.querySelector('[data-card-key="' + ev.key + '"]');
      if (!cardEl) { return; }
      // Find model in lastPageData to update just its task state.
      var found = null;
      (lastPageData && lastPageData.plugins || []).forEach(function (p) { if (p.key === ev.key) found = p; });
      if (!found) {
        // New local import or external task — refresh list lazily.
        loadList(false);
        return;
      }
      found.task = {
        status: ev.status, downloaded: ev.downloaded, total: ev.total,
        progress: ev.progress, speedBps: ev.speedBps, error: ev.error
      };
      if (ev.status === "done" || ev.status === "cancelled") {
        call("pluginCenter.list", { force: false }).then(function (data) {
          if (!alive()) return;
          lastPageData = data; if (window.YMUpdateDots) try { YMUpdateDots.setPluginsFromList((data && data.plugins) || []); } catch (_) {}
          renderHero(data); renderBridge(data.bridge); renderCards(data);
        });
        return;
      }
      refreshOneCard(found);
    }
    Events.on("pluginDownload", onDl);
    Events.on("hongguoBridge", function (st) {
      if (!alive() || !st) return;
      var prevRunning = lastPageData && lastPageData.bridge && lastPageData.bridge.running;
      if (lastPageData) lastPageData.bridge = st;
      // Avoid resetting buttons while user hovers/operates menu inside bridge card
      if (!bridgeEl || !bridgeEl.contains(document.activeElement) || bridgeEl.querySelector("input")) renderBridge(st);
      else if (prevRunning !== st.running) renderBridge(st);
    });
    Events.on("pluginActivated", function () {
      if (alive()) loadList(false);
    });
    Events.on("pluginUpdatedList", function () {
      if (alive()) loadList(false);
    });

    window.__phReloadList = function (force) { if (alive()) return loadList(force).then(function () { if (window.__phRestoreScroll) window.__phRestoreScroll(); }); return Promise.resolve(); };
    if (bridgeEl) bridgeEl.style.display = "none";
    var topMenuBtn = root.querySelector("#ph-top-menu") || document.querySelector(".hub-merged-page #ph-top-menu");
    if (topMenuBtn) topMenuBtn.onclick = function (e) { e.stopPropagation(); openTopMenu(topMenuBtn); };
    var expMgrBtn = root.querySelector("#ph-export-mgr");
    if (expMgrBtn) expMgrBtn.onclick = function (e) { e.stopPropagation(); openExportDialog(); };
    document.querySelectorAll("[data-ph-deact-top]").forEach(function (b) {
      if (!b.__boundTop) {
        b.__boundTop = true;
        b.onclick = function (e) { e.stopPropagation(); closeTopMenu(); doDeactivatePlugin(b); };
      }
    });
    root.__phHooks = {
      openTopMenu: function (anchor) { openTopMenu(anchor || topMenuBtn); },
      closeTopMenu: closeTopMenu,
      importLocal: importLocalZip,
      checkUpdates: function () { PluginHub.checkUpdates(true); },
      exportDialog: openExportDialog,
      reload: function () { return reload(true); },
      openBridge: openBridgeModal,
      deactivate: function (b) { doDeactivatePlugin(b); }
    };
    if (typeof App !== "undefined" && App.platform === "android" && typeof pullRefresh === "function") {
      pullRefresh(root, function () {
        return Promise.resolve(loadList(true)).then(function () { return true; }, function () { return false; });
      });
    }
    renderHero(lastPageData || {});
    // Always fetch fresh JSON catalog from remote link on entering plugin center (non-destructive background refresh).
    if (window.__phBootCatalog && window.__phBootCatalog.data) applyListData(window.__phBootCatalog.data);
    root.__lastForceAt = Date.now();
    loadList(true).then(function () { root.__lastForceApplied = true; });
    if (window.__phBootCatalog && window.__phBootCatalog.promise) {
      window.__phBootCatalog.promise.then(function (d) {
        if (d && alive() && !root.__lastForceApplied) applyListData(d);
      }).catch(function () {});
    }
  };

  /* -------------------- Startup forced catalog fetch (every app launch) -------------------- */
  var bootCat = { started: false, promise: null, data: null, at: 0 };
  window.__phBootCatalog = bootCat;
  function startBootCatalogFetch() {
    if (bootCat.promise) return bootCat.promise;
    bootCat.started = true;
    bootCat.promise = call("pluginCenter.list", { force: true }).then(function (data) {
      bootCat.data = data || null;
      bootCat.at = Date.now();
      try { if (window.YMUpdateDots && data) YMUpdateDots.setPluginsFromList(data.plugins || []); } catch (_) {}
      try { if (window.__phApplyCatalogData) window.__phApplyCatalogData(data); } catch (_) {}
      return data;
    }).catch(function (e) {
      bootCat.promise = null;
      throw e;
    });
    return bootCat.promise;
  }
  bootCat.run = startBootCatalogFetch;
  setTimeout(function () {
    try { startBootCatalogFetch().catch(function () {}); } catch (_) {}
  }, 800);
  setTimeout(function () {
    try { if (!bootCat.data) startBootCatalogFetch().catch(function () {}); } catch (_) {}
  }, 3500);

  /* -------------------- Global Plugin Update Prompt -------------------- */
  var updateModalBusy = false;
  PluginHub.checkUpdates = function (manual) {
    call("pluginCenter.updates").then(function (res) { if (window.YMUpdateDots && res && Array.isArray(res.updates)) try { YMUpdateDots.setPluginsFromUpdateList(res.updates); } catch (_) {}
      var list = (res && res.updates) || [];
      if (!manual) list = list.filter(function (u) { return u.active; });
      if (!list.length) {
        if (manual) toast("当前插件均已是最新版本");
        return;
      }
      if (!manual) {
        var fresh = list.filter(function (u) {
          var tag = u.key + "@" + u.version;
          try { return !sessionStorage.getItem("phUpdShown:" + tag); } catch (_) { return true; }
        });
        if (!fresh.length) return;
        fresh.forEach(function (u) { try { sessionStorage.setItem("phUpdShown:" + u.key + "@" + u.version, "1"); } catch (_) {} });
        list = fresh;
      }
      showUpdateModal(list);
    }).catch(function (e) { if (manual) toast(e.message || "检查更新失败"); });
  };

  function showUpdateModal(items) {
    injectStyle();
    var body = el('<div class="ph-up-wrap"></div>');
    var sh = sheet({ title: "插件有新版本可用", body: body, center: true, onClose: function () { updateModalBusy = false; } });

    function renderInitial() {
      var html = '<div class="ph-desc" style="margin-bottom:13px;font-size:13px;color:var(--text2)">检测到以下插件发布了新版本，点击更新后将自动下载并启用。</div>';
      items.forEach(function (u) {
        html += '<div class="ph-up-item"><div style="min-width:0;flex:1"><div class="ph-title-row"><span class="ph-title">' + esc(u.title) + '</span>' +
          '<span class="ph-ver">v' + esc(u.localVersion) + ' → v' + esc(u.version) + '</span></div>' +
          '<div class="ph-desc">' + esc(u.desc || "") + '</div></div>' +
          '<span class="ph-tag upd" style="flex-shrink:0">新版本</span></div>';
      });
      html += '<div class="ph-modal-btns"><button type="button" class="ph-btn ghost" id="up-later">暂不更新</button>' +
        '<button type="button" class="ph-btn primary" id="up-now">立即更新 (' + items.length + ')</button></div>';
      body.innerHTML = html;
      body.querySelector("#up-later").onclick = function () { sh.close(); };
      body.querySelector("#up-now").onclick = startUpdate;
    }

    var states = {};
    function startUpdate() {
      updateModalBusy = true;
      var html = '<div class="ph-desc" style="margin-bottom:12px;color:var(--text2)">正在下载并安装插件更新，请稍候…</div>';
      items.forEach(function (u) {
        states[u.key] = "downloading";
        html += '<div class="ph-card" data-ur="' + esc(u.key) + '" style="margin-bottom:10px;padding:13px"><div class="ph-title" style="font-size:13.5px">' + esc(u.title) + '</div><div class="u-prog"></div></div>';
      });
      body.innerHTML = html;
      items.forEach(function (u) {
        paintUpdateRow(u.key);
        call("pluginCenter.download", { key: u.key, activate: true }).catch(function (e) {
          states[u.key] = "error"; states[u.key + ":err"] = e.message || "更新失败"; paintUpdateRow(u.key);
        });
      });
    }

    function paintUpdateRow(key) {
      var box = body.querySelector('[data-ur="' + key + '"]');
      if (!box || !box.isConnected) return;
      var prog = box.querySelector(".u-prog");
      var s = states[key];
      if (s === "done") { prog.innerHTML = '<div class="ph-state-line" style="margin-top:8px;color:#18b26b"><span class="ph-dot on"></span><span>更新完成，已自动启用新版本</span></div>'; return; }
      if (s === "error") {
        prog.innerHTML = '<div class="ph-state-line" style="margin-top:8px;color:#ef5350"><span>' + esc(states[key + ":err"] || "更新失败") + '</span></div><div style="margin-top:8px"><button type="button" class="ph-btn primary sm" data-re="1">重试</button></div>';
        prog.querySelector("[data-re]").onclick = function () { states[key] = "downloading"; paintUpdateRow(key); call("pluginCenter.download", { key: key, activate: true }); };
        return;
      }
      var d = states[key + ":d"] || 0, tot = states[key + ":t"] || -1, spd = states[key + ":s"] || 0, pr = states[key + ":p"];
      var stTxt = s === "paused" ? "已暂停" : s === "installing" ? "正在安装…" : fmtSpeed(spd);
      var pct = pr >= 0 ? (Number(pr).toFixed(1) + "% · ") : "";
      prog.innerHTML = '<div class="ph-bar-track" style="margin-top:10px"><div class="ph-bar-fill" style="width:' + (pr >= 0 ? Math.max(3, pr) : 6) + '%"></div></div>' +
        '<div class="ph-prog-stats"><span>' + pct + fmtBytes(d) + (tot > 0 ? " / " + fmtBytes(tot) : "") + '</span><span>' + esc(stTxt) + '</span></div>';
    }

    Events.on("pluginDownload", function (ev) {
      if (!body.isConnected || !ev || states[ev.key] === undefined || states[ev.key] === "done") return;
      var map = { downloading: "downloading", paused: "paused", installing: "installing", done: "done", cancelled: "cancelled", error: "error" };
      states[ev.key] = map[ev.status] || "downloading";
      states[ev.key + ":d"] = ev.downloaded; states[ev.key + ":t"] = ev.total;
      states[ev.key + ":s"] = ev.speedBps; states[ev.key + ":p"] = ev.progress;
      states[ev.key + ":err"] = ev.error || "下载中断";
      if (ev.status === "error" || ev.status === "cancelled") states[ev.key] = "error";
      paintUpdateRow(ev.key);
      var allDone = items.every(function (u) { return states[u.key] === "done"; });
      if (allDone) {
        var btnRow = body.querySelector(".ph-modal-btns");
        if (!btnRow) {
          var r = el('<div class="ph-modal-btns"><button type="button" class="ph-btn ghost" id="up-close">关闭</button><button type="button" class="ph-btn primary" id="up-go">立即体验</button></div>');
          body.appendChild(r);
          r.querySelector("#up-close").onclick = function () { sh.close(); };
          r.querySelector("#up-go").onclick = function () { sh.close(); Router.reset("home"); };
        }
        body.querySelector(".ph-desc").textContent = "全部插件已更新到最新版本并启用。";
      }
    });

    renderInitial();
  };

  /* -------------------- Category / Rank Takeover View -------------------- */
  PluginHub.renderCategory = function (root, params) {
    injectStyle();
    var mid = PluginHub.activeModuleId();
    if (!mid) return false;
    root.__alive = true;
    root.classList.add("category-page", "phg-page");
    try { var __cleanPhGrid = function () { root.dataset.gridCustom = "no"; root.dataset.gridGeometry = "no"; root.dataset.gridMode = "grid"; delete root.dataset.gridColumns; }; __cleanPhGrid(); setTimeout(__cleanPhGrid, 80); setTimeout(__cleanPhGrid, 500); } catch (_) {}
    root.style.display = "flex";
    root.style.flexDirection = "column";
    root.style.height = "100%";
    root.style.overflow = "hidden";
    var title = mid === "hongguo" ? "红果短剧" : mid;
    try {
      call("pluginCenter.list", { force: false }).then(function (pd) {
        var arr = (pd && pd.plugins) || [];
        for (var i = 0; i < arr.length; i++) {
          if (arr[i] && arr[i].moduleId === mid) {
            var nm = arr[i].title || arr[i].name || arr[i].displayName;
            if (nm) { title = nm; var subEl = root.querySelector(".phg-topbar-sub"); if (subEl) subEl.textContent = nm; }
            break;
          }
        }
      }).catch(function () {});
    } catch (_) {}

    root.innerHTML =
      '<div class="topbar"><span class="topbar-title">分类</span><span class="sp"></span><span class="phg-topbar-sub" style="margin-right:12px">' + esc(title) + '</span></div>' +
      '<div class="phg-scroll" id="phg-scroll">' +
      '<div class="phg-main-tabs"><div class="phg-seg" role="tablist">' +
      '<button type="button" data-m="cat" class="on">分类</button>' +
      '<button type="button" data-m="rank" class="on2">榜单</button></div></div>' +
      '<div class="phg-chips" id="phg-chips"></div>' +
      '<div class="phg-filters" id="phg-filters"></div>' +
      '<div class="phg-grid-wrap" id="phg-wrap"><div class="card-grid phg-grid" id="phg-grid"></div>' +
      '<div class="phg-more" id="phg-more"></div></div></div>';

    var st = {
      mode: "cat", cats: [], cat: "", filters: {}, rankList: [], rankCat: "",
      page: 1, items: [], hasMore: false, loading: false, req: 0
    };
    var catsReady = false;
    function showCatSkeleton() {
      var box = root.querySelector("#phg-chips");
      if (!box) return;
      box.innerHTML = "";
      for (var i = 0; i < 5; i++) box.appendChild(el('<div class="sk phg-sk-chip"></div>'));
    }
    function showGridSkeleton(n) {
      var g = root.querySelector("#phg-grid");
      if (!g) return;
      var h = "";
      for (var i = 0; i < (n || 10); i++) h += '<div class="phg-sk-item"><div class="sk sk-cover"></div><div class="sk sk-line" style="width:85%"></div><div class="sk sk-line" style="width:55%"></div></div>';
      g.innerHTML = h;
      var moreEl = root.querySelector("#phg-more");
      if (moreEl) moreEl.innerHTML = '<span class="ph-desc">正在加载…</span>';
    }
    showCatSkeleton();
    showGridSkeleton(10);

    function topCats() {
      return st.cats.filter(function (c) { return !c.parentId; });
    }

    function drawChips() {
      var box = root.querySelector("#phg-chips");
      if (!catsReady) { showCatSkeleton(); return; }
      box.innerHTML = "";
      if (st.mode === "cat") {
        var arr = topCats().filter(function (c) { return c.id !== "rank"; });
        arr.forEach(function (c) {
          var b = el('<button type="button" class="phg-chip' + (String(c.id) === String(st.cat) ? " on" : "") + '">' + esc(c.name) + '</button>');
          b.onclick = function () {
            if (String(st.cat) === String(c.id)) return;
            st.cat = String(c.id); st.filters = {}; st.page = 1; st.items = [];
            drawChips(); drawFilters(); load(true);
          };
          box.appendChild(b);
        });
      } else {
        var rl = st.rankList;
        rl.forEach(function (c) {
          var b = el('<button type="button" class="phg-chip' + (String(c.id) === String(st.rankCat) ? " on" : "") + '">' + esc(c.name) + '</button>');
          b.onclick = function () {
            st.rankCat = String(c.id); st.page = 1; st.items = [];
            drawChips(); drawFilters(); load(true);
          };
          box.appendChild(b);
        });
      }
    }

    function drawFilters() {
      var host = root.querySelector("#phg-filters");
      host.innerHTML = "";
      if (st.mode !== "cat") return;
      var cur = st.cats.find(function (c) { return String(c.id) === String(st.cat); });
      var groups = (cur && cur.filters) || [];
      groups.forEach(function (g) {
        var row = el('<div class="phg-frow"><span class="phg-flabel">' + esc(g.name || g.key) + '</span></div>');
        var allB = el('<button type="button" class="phg-chip' + (!st.filters[g.key] ? " on" : "") + '" style="padding:4px 10px;font-size:11.5px">全部</button>');
        allB.onclick = function () { delete st.filters[g.key]; afterFilter(); };
        row.appendChild(allB);
        (g.options || []).forEach(function (o) {
          var val = o.value !== undefined ? o.value : o;
          var lab = o.label || o.name || o;
          var b = el('<button type="button" class="phg-chip' + (String(st.filters[g.key] || "") === String(val) ? " on" : "") + '" style="padding:4px 10px;font-size:11.5px">' + esc(lab) + '</button>');
          b.onclick = function () { st.filters[g.key] = val; afterFilter(); };
          row.appendChild(b);
        });
        host.appendChild(row);
      });
      function afterFilter() { st.page = 1; st.items = []; drawFilters(); load(true); }
    }

    function load(reset) {
      if (st.loading && !reset) return;
      if (!reset && !st.hasMore) return;
      st.loading = true;
      var myReq = ++st.req;
      var category = st.mode === "rank" ? (st.rankCat || "rank") : st.cat;
      var moreEl = root.querySelector("#phg-more");
      if (reset) {
        st.page = 1; st.items = [];
        showGridSkeleton(10);
      } else {
        moreEl.innerHTML = '<span class="ph-desc">正在加载更多…</span>';
      }
      call("source.catalog", { source: mid, page: st.page, category: category, filters: st.filters || {} }).then(function (res) {
        if (!root.__alive || myReq !== st.req) return;
        st.loading = false;
        var items = (res && (res.items || res.list)) || (Array.isArray(res) ? res : []);
        var hm = res && res.hasMore !== undefined ? !!res.hasMore : items.length > 0;
        st.hasMore = hm;
        var g = root.querySelector("#phg-grid");
        if (reset) g.innerHTML = "";
        if (reset && !items.length) {
          g.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:36px 12px;color:var(--text3)">暂无该分类数据，可尝试切换其它分类或重试</div>';
        } else {
          items.forEach(function (d) { g.appendChild(dramaCard(d, mid)); });
        }
        st.items = st.items.concat(items);
        st._netTries = 0;
        if (window.TV && typeof window.TV.reconcile === "function") setTimeout(function () { try { window.TV.reconcile(); } catch (_) {} }, 80);
        if (st.hasMore) {
          st.page += 1;
          moreEl.innerHTML = "";
          var mb = el('<button type="button" class="ph-btn soft sm">加载更多</button>');
          mb.onclick = function () { load(false); };
          moreEl.appendChild(mb);
          // Also auto-load on scroll to bottom
          if (!root.querySelector("#phg-scroll").dataset.autoBound) {
            var scroller = root.querySelector("#phg-scroll");
            scroller.dataset.autoBound = "1";
            scroller.addEventListener("scroll", function () {
              if (st.loading || !st.hasMore) return;
              if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 180) load(false);
            }, { passive: true });
          }
        } else {
          moreEl.innerHTML = '<span class="ph-desc">已加载全部内容</span>';
        }
      }).catch(function (e) {
        if (!root.__alive || myReq !== st.req) return;
        st.loading = false;
        var g = root.querySelector("#phg-grid");
        if (reset && !st.items.length) {
          st._netTries = (st._netTries || 0) + 1;
          if (st._netTries < 3) {
            setTimeout(function () { if (root.__alive && myReq === st.req) load(true); }, 700 * st._netTries);
            moreEl.innerHTML = '<span class="ph-desc">网络波动，正在自动重试…</span>';
            return;
          }
        }
        if (!st.items.length) {
          st._netTries = 0;
          g.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:32px 14px"><div class="ph-desc" style="margin-bottom:12px">加载失败：' + esc(e.message || "网络错误") + '</div></div>';
          var rb = el('<button type="button" class="ph-btn primary sm">点击重试</button>');
          rb.style.margin = "0 auto";
          rb.style.display = "flex";
          rb.onclick = function () { load(true); };
          g.querySelector("div").appendChild(rb);
        }
        moreEl.innerHTML = "";
      });
    }

    root.querySelectorAll(".phg-seg button").forEach(function (b) {
      b.onclick = function () {
        var m = b.getAttribute("data-m");
        if (m === st.mode) return;
        st.mode = m;
        root.querySelectorAll(".phg-seg button").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-m") === m); });
        drawChips(); drawFilters(); load(true);
      };
    });

    var catReqGen = 0;
    function loadCategories() {
      var myCatReq = ++catReqGen;
      showCatSkeleton();
      showGridSkeleton(10);
      st.loading = false;
      call("source.categories", { source: mid, force: false }).then(function (cats) {
        if (!root.__alive || myCatReq !== catReqGen) return;
        var arr = Array.isArray(cats) ? cats : (cats && cats.items) || [];
        st.cats = arr;
        st._catLoadTries = 0;
        catsReady = true;
        st.rankList = arr.filter(function (c) { return c.parentId === "rank" || String(c.id).indexOf("rank:") === 0; });
        if (!st.rankList.length) st.rankList = [{ id: "rank", name: "热播榜" }];
        st.rankCat = String(st.rankList[0].id);
        var tops = topCats().filter(function (c) { return c.id !== "rank"; });
        st.cat = tops.length ? String(tops[0].id) : "";
        drawChips(); drawFilters(); load(true);
      }).catch(function (e) {
        if (!root.__alive || myCatReq !== catReqGen) return;
        st._catLoadTries = (st._catLoadTries || 0) + 1;
        if (st._catLoadTries < 4) {
          setTimeout(function () { if (root.__alive && myCatReq === catReqGen) loadCategories(); }, 750 * st._catLoadTries);
          return;
        }
        catsReady = true;
        drawChips();
        var g = root.querySelector("#phg-grid");
        g.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:32px 14px;color:var(--text3)"><div style="margin-bottom:12px">分类加载失败：' + esc(e.message || "") + '</div><button type="button" class="ph-btn primary sm phg-retry-cats">点击重试</button></div>';
        var rb = root.querySelector(".phg-retry-cats");
        if (rb) rb.onclick = function () { loadCategories(); };
      });
    }
    root.__resume = function () {
      try {
        var nowMid = PluginHub.activeModuleId();
        if (nowMid && nowMid !== mid) { try { PluginHub.renderCategory(root, {}); } catch (_) {} }
      } catch (_) {}
    };
    root.__refresh = function () { loadCategories(); };
    loadCategories();
    return true;
  };

  /* -------------------- Global Lifecycle Events -------------------- */
  Events.on("pluginActivated", function (d) {
    d = d || {};
    try { window.HomeStartupSnapshot = null; window.HomeNeedsRefresh = true; if (window.HomeCache) { HomeCache.cats = null; HomeCache.data = {}; } if (typeof invalidateSourceHome === "function") invalidateSourceHome(); } catch (_) {}
    var mid = d.moduleId || "";
    try {
      if (mid) {
        try { Settings.data.activePluginId = mid; Settings.data.currentSource = mid; } catch (_) {}
        if (document && document.body) document.body.classList.toggle("plugin-active", true);
        if (d.autoRestored) {
          // 重启自动恢复：首页本身已按持久化的 currentSource 在加载该插件，不再清空缓存二次重建。
          return;
        }
        try { Settings.set("activePluginId", mid); Settings.set("currentSource", mid); } catch (_) {}
        if (Date.now() - (window.__lastSheetSwitchAt || 0) < 4000 && (!window.__lastSheetSwitchMid || window.__lastSheetSwitchMid === mid)) {
          try { if (window.HomeCache) { HomeCache.cats = null; HomeCache.source = null; HomeCache.data = {}; } } catch (_) {}
          return;
        }
        if ((typeof isDesktop === "function" && isDesktop())) {
          try {
            if (window.mainTabs) { ["home","category","discover","search"].forEach(function(k){ var e = mainTabs[k]; if (e && e.root) { try { e.root.__alive = false; } catch (_) {} } try { delete mainTabs[k]; } catch (_) {} }); }
            Router.reset("home", { category: "", source: mid });
            try { mainTabs.home = Router.current; } catch (_) {}
          } catch (_) {}
          return;
        }
        rebuildSourcePages(mid, true);
      } else {
        applyPluginRestored(typeof d.restoredSource === "string" ? d.restoredSource : (Settings.get("currentSource", "") || ""));
      }
      Events.fire("homeSoftDirty", { fromSwitch: true });
      Events.fire("tvboxChanged", { fromSwitch: true });
    } catch (_) {}
  });

  /* __initPluginBodyClass */ try { if (document && document.body) document.body.classList.toggle("plugin-active", PluginHub.isPluginActive()); } catch (_) {}
  /* __wrapHomeForPluginClass */
  (function () {
    if (window.Pages && typeof Pages.home === "function" && !Pages.home.__pluginWrapped) {
      var origHome = Pages.home;
      var wrappedHome = function (root, params) {
        var active = PluginHub.isPluginActive();
        try { if (document && document.body) document.body.classList.toggle("plugin-active", !!active); } catch (_) {}
        // 保留 HomeStartupSnapshot，重启时先秒显上次首页内容再后台刷新
        return origHome.apply(this, arguments);
      };
      wrappedHome.__pluginWrapped = true;
      Pages.home = wrappedHome;
    }
    // Retry body class once settings cache is fully populated at startup
    var retries = 0;
    var t = setInterval(function () {
      retries++;
      try { if (document && document.body) document.body.classList.toggle("plugin-active", PluginHub.isPluginActive()); } catch (_) {}
      if (retries >= 8 || PluginHub.isPluginActive()) clearInterval(t);
    }, 800);
  })();
  // Startup version check (silent if no update): active plugin newer version triggers the popup.
  setTimeout(function () {
    try { PluginHub.checkUpdates(false); } catch (_) {}
  }, 6000);
})();
