/* 优幕 · 插件自带自定义 UI 布局运行时（跨 Android / Windows / TV 通用） */
(function () {
  "use strict";
  // r52: Windows 桌面端统一只使用软件自身原生 UI 展示插件/视频源数据，禁用插件自定义 UI 布局接管。
  // 不影响 Android 手机与 Android TV（TV 使用独立 ui-tv/plugin-ui.js，Android 上 isDesktop() 为 false）。
  var __pcuDesktopOff = false;
  try {
    var __pcuUA = (navigator && navigator.userAgent) || "";
    __pcuDesktopOff = (/Windows NT/i.test(__pcuUA) && !/Android/i.test(__pcuUA)) || !!(typeof isDesktop === "function" && isDesktop() && !/Macintosh|Mac OS X/i.test(__pcuUA));
  } catch (_) {}
  if (__pcuDesktopOff) {
    var __noopStatus = { enabled: false, currentSource: "", moduleId: "", activeModuleId: "" };
    window.PluginCustomUI = {
      status: __noopStatus,
      activeMeta: null,
      mods: [],
      modMap: {},
      htmlCache: {},
      tabRoots: {},
      refresh: function () { this.status = __noopStatus; this.activeMeta = null; return Promise.resolve(__noopStatus); },
      interceptBack: function () { return false; },
      hasUiSource: function () { return false; },
      markSourceChanged: function () {},
      navLabel: function (id, label) { return label; },
      applyNavTitles: function () {},
      reconcileCurrentPage: function () {},
      mountFirstAvailable: function () {},
      ensureNativeSourceSheet: function (cb) { if (typeof cb === "function") cb(); }
    };
    return;
  }
  var PC = {
    status: null,
    loadedAt: 0,
    _inflight: null,
    activeFrame: null,
    activeModuleId: "",
    frames: [],
    _bound: false
  };

  function bridgeCall(method, params, timeoutMs) {
    var p = call(method, params || {});
    if (timeoutMs && p && p.then) {
      // race with timeout so a stuck plugin bridge never freezes the home tab
      return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej(new Error("timeout")); }, timeoutMs); })]);
    }
    return p;
  }

  function clearMainTabCaches() {
    try {
      if (typeof mainTabs !== "undefined") {
        ["home", "category"].forEach(function (k) {
          var e = mainTabs[k];
          if (e && e.root && !(e.root.querySelector && e.root.querySelector("iframe.pcu-frame"))) {
            e.root.__alive = false;
            if (e.root.parentNode) { try { e.root.parentNode.removeChild(e.root); } catch (_) {} }
            delete mainTabs[k];
          }
        });
      }
      if (window.DiscoverPrewarm && DiscoverPrewarm.root) {
        var pr = DiscoverPrewarm.root;
        if (!pr.querySelector || !pr.querySelector("iframe.pcu-frame")) {
          pr.__alive = false;
          if (pr.parentNode) { try { pr.parentNode.removeChild(pr); } catch (_) {} }
          DiscoverPrewarm.root = null;
        }
      }
      if (window.Router && Array.isArray(Router.stack)) {
        Router.stack.forEach(function (e) {
          if (e && (e.page === "home" || e.page === "category") && e.root && !(e.root.querySelector && e.root.querySelector("iframe.pcu-frame")) && e !== Router.current) {
            e.root.__alive = false;
          }
        });
      }
    } catch (_) {}
    try {
      if (window.HomeCache) { HomeCache.cats = null; HomeCache.source = null; HomeCache.data = {}; }
      window.HomeStartupSnapshot = null;
      window.HomeNeedsRefresh = true;
      if (typeof invalidateSourceHome === "function") invalidateSourceHome();
    } catch (_) {}
  }

  PC.effectiveMeta = function () {
    if (PC.activeMeta && PC.activeMeta.enabled && PC.activeMeta.moduleId) return PC.activeMeta;
    if (PC.status && PC.status.enabled && PC.status.moduleId) return PC.status;
    return null;
  };
  PC.htmlCache = PC.htmlCache || {};
  PC.mods = PC.mods || [];
  PC.modMap = PC.modMap || {};

  PC.navLabel = function (id, defaultLabel) {
    var st = PC.effectiveMeta();
    if (st && st.navTitles) {
      var t = st.navTitles[id];
      if (t && String(t).trim()) return String(t).trim();
    }
    return defaultLabel;
  };

  PC.applyNavTitles = function () {
    var st = PC.effectiveMeta();
    var active = !!(st && st.enabled);
    try {
      var items = document.querySelectorAll("#tabbar [data-nav], #sidebar [data-nav]");
      for (var i = 0; i < items.length; i++) {
        var el = items[i];
        var id = el.getAttribute("data-nav");
        if (id !== "home" && id !== "category") continue;
        var sp = el.querySelector("span") || el;
        var defBase = (id === "home") ? "首页" : "分类";
        if (!el.getAttribute("data-ym-base-label")) {
          var curTxt = sp.textContent || "";
          var customVals = st && st.navTitles ? [st.navTitles.home, st.navTitles.category] : [];
          var looksCustom = (customVals[0] && curTxt === String(customVals[0])) || (customVals[1] && curTxt === String(customVals[1]));
          el.setAttribute("data-ym-base-label", (!looksCustom && curTxt) ? curTxt : defBase);
        }
        var base = el.getAttribute("data-ym-base-label") || defBase;
        var next = active ? PC.navLabel(id, base) : base;
        if (sp.textContent !== next) sp.textContent = next;
      }
    } catch (_) {}
    try {
      var tvItems = document.querySelectorAll("#tv-topbar [data-tv-nav]");
      for (var j = 0; j < tvItems.length; j++) {
        var b = tvItems[j];
        var bid = b.getAttribute("data-tv-nav");
        if (bid !== "home" && bid !== "category") continue;
        var tsp = b.querySelector("span") || b;
        var tdef = (bid === "home") ? "首页" : "分类";
        if (!b.getAttribute("data-ym-base-label")) {
          var tcur = tsp.textContent || "";
          var tvCustom = st && st.navTitles ? [st.navTitles.home, st.navTitles.category] : [];
          var tLooksC = (tvCustom[0] && tcur === String(tvCustom[0])) || (tvCustom[1] && tcur === String(tvCustom[1]));
          b.setAttribute("data-ym-base-label", (!tLooksC && tcur) ? tcur : tdef);
        }
        var tbase = b.getAttribute("data-ym-base-label") || tdef;
        var tnext = active ? PC.navLabel(bid, tbase) : tbase;
        if (tsp.textContent !== tnext) tsp.textContent = tnext;
      }
    } catch (_) {}
  };

  function moduleHasUi(m) {
    if (!m) return false;
    if (m.customUi === false) return false;
    if (m.customUi && typeof m.customUi === "object" && m.customUi.enabled === false) return false;
    if (m.customUi && (m.customUi === true || typeof m.customUi === "object")) return true;
    var tags = m.tags;
    if (typeof tags === "string") tags = [tags];
    if (Array.isArray(tags)) {
      for (var i = 0; i < tags.length; i++) {
        if (String(tags[i] || "").replace(/\s+/g, "").indexOf("UI布局") >= 0) return true;
      }
    }
    if (m.bridgeManaged || m.youmuExclusive === true) return true;
    return false;
  }
  PC.moduleHasUi = moduleHasUi;
  PC.hasUiSource = function (id) {
    if (!id) return false;
    var m = PC.modMap && PC.modMap[id];
    if (m && moduleHasUi(m)) return true;
    return false;
  };

  PC.loadMods = function (force) {
    if (!force && PC.modsLoadedAt && Date.now() - PC.modsLoadedAt < 15000) return Promise.resolve(PC.mods);
    if (PC._modsInflight) return PC._modsInflight;
    PC._modsInflight = bridgeCall("modules.list", {}, 8000).then(function (list) {
      PC.mods = Array.isArray(list) ? list : [];
      PC.modMap = {};
      for (var i = 0; i < PC.mods.length; i++) { var m = PC.mods[i]; if (m && m.id) PC.modMap[m.id] = m; }
      PC.modsLoadedAt = Date.now();
      PC._modsInflight = null;
      return PC.mods;
    }, function () { PC._modsInflight = null; return PC.mods || []; });
    return PC._modsInflight;
  };

  /* r53 PCU unified resolver */
  PC.resolveCandidates = function () {
    var cs = "", ap = "";
    try { cs = String(Settings.get("currentSource", "") || "").trim(); } catch (_) {}
    try { ap = String(Settings.get("activePluginId", "") || "").trim(); } catch (_) {}
    var map = PC.modMap || {};
    var mCs = cs ? map[cs] : null;
    var out = [];
    function push(id) { if (id && out.indexOf(id) < 0) out.push(id); }

    // Current source is a known plain non-plugin module (not TVBOX virtual, not plugin-managed): native only
    if (cs && mCs && !moduleHasUi(mCs) && !mCs.pluginManaged && cs.indexOf("tvbox:") !== 0) {
      return [];
    }
    // Explicitly switched to a TVBOX source without a matching active plugin: native (unless backend says this exact cs drives PCU)
    if (cs && cs.indexOf("tvbox:") === 0 && cs !== ap && !(PC.status && PC.status.enabled && PC.status.currentSource === cs)) {
      return [];
    }

    if (PC.activeMeta && PC.activeMeta.enabled && PC.activeMeta.moduleId) {
      var am = PC.activeMeta.moduleId;
      if (!cs || cs === am || (mCs && (mCs.pluginManaged || moduleHasUi(mCs))) || (cs.indexOf("tvbox:") === 0 && ap === am)) push(am);
    }
    if (mCs && moduleHasUi(mCs)) push(cs);
    else if (cs && cs.indexOf("tvbox:") !== 0 && !mCs) push(cs);

    if (PC.status && PC.status.enabled && PC.status.moduleId) {
      var sm = PC.status.moduleId;
      if (!cs || cs === sm || (mCs && (mCs.pluginManaged || moduleHasUi(mCs))) || (cs.indexOf("tvbox:") === 0 && PC.status.currentSource === cs)) push(sm);
    }
    if (ap && map[ap] && moduleHasUi(map[ap])) {
      if (!cs || cs === ap || (mCs && mCs.pluginManaged)) push(ap);
    }
    return out;
  };

  PC.markSourceChanged = function (targetId, isPlg) {
    try {
      if (window.PluginCustomUI) PC.htmlCache = PC.htmlCache || {};
      if (!isPlg && !PC.hasUiSource(targetId)) {
        PC.activeMeta = null;
        PC.status = { enabled: false, currentSource: targetId || "", activeModuleId: "" };
        PC.applyNavTitles();
      } else if (isPlg || PC.hasUiSource(targetId)) {
        // Optimistically prefetch meta for this module so nav titles & mount happen immediately
        PC.prefetchModuleMeta(targetId);
      }
    } catch (_) {}
  };

  PC.prefetchModuleMeta = function (mid) {
    if (!mid) return Promise.resolve(null);
    if (PC.metaCache && PC.metaCache[mid]) return Promise.resolve(PC.metaCache[mid]);
    PC.metaCache = PC.metaCache || {};
    return bridgeCall("pluginCustomUi.info", { id: mid }, 8000).then(function (info) {
      if (info && info.enabled !== false && info.moduleId === mid) PC.metaCache[mid] = info;
      return info;
    }).catch(function () { return null; });
  };

  PC.refresh = function (force) {
    if (PC._inflight && !force) return PC._inflight;
    if (!force && PC.status && Date.now() - PC.loadedAt < 2000) return Promise.resolve(PC.status);
    var seq = (PC._refreshSeq || 0) + 1;
    PC._refreshSeq = seq;
    PC.loadMods(false);
    PC._inflight = bridgeCall("pluginCustomUi.status", {}, 6000).then(function (st) {
      st = (st && typeof st === "object") ? st : { enabled: false };
      if (seq !== PC._refreshSeq) return PC.status || st; // ignore stale out-of-order responses
      var prevKey = PC.status ? (PC.status.enabled + ":" + (PC.status.moduleId || "")) : null;
      var srcChanged = false;
      try {
        var recentlyManualSwitch = !!(window.__ymLastSwitchCallAt && Date.now() - window.__ymLastSwitchCallAt < 3500);
        if (st.currentSource && typeof Settings !== "undefined" && !recentlyManualSwitch) {
          var localCur = Settings.get("currentSource", "");
          if (localCur !== st.currentSource) {
            Settings.data.currentSource = st.currentSource;
            Settings.data.activePluginId = st.activeModuleId || (st.enabled ? (st.moduleId || "") : "");
            srcChanged = true;
          }
        }
      } catch (_) {}
      if (st.enabled) PC.lastGoodStatus = st;
      // Never downgrade activeMeta while a PCU page is currently mounted and healthy
      var curRoot = (window.Router && Router.current) ? Router.current.root : null;
      var liveMounted = !!(curRoot && curRoot.classList && curRoot.classList.contains("pcu-root-active") && curRoot.querySelector && curRoot.querySelector("iframe.pcu-frame"));
      if (!st.enabled && liveMounted) {
        PC.status = Object.assign({}, st, { _degraded: true });
      } else {
        PC.status = st;
      }
      PC.loadedAt = Date.now();
      PC._inflight = null;
      var newKey = PC.status.enabled + ":" + (PC.status.moduleId || "");
      if ((prevKey !== null && prevKey !== newKey) || srcChanged) {
        PC.applyNavTitles();
        setTimeout(function () { PC.reconcileCurrentPage(); }, 120);
      } else {
        PC.applyNavTitles();
      }
      return PC.status;
    }, function () {
      PC._inflight = null;
      if (seq === PC._refreshSeq) PC.status = PC.status || { enabled: false };
      PC.applyNavTitles();
      return PC.status;
    });
    return PC._inflight;
  };

  /* ---------------- 详情分流：视频/小说/漫画/音乐走软件原生页，其他类型交给插件自带页面 ---------------- */
  function normKind(raw) {
    var t = String(raw || "").trim().toLowerCase();
    if (!t) return "";
    if (t === "video" || t === "movie" || t === "drama" || t === "影视" || t === "视频" || t === "短剧") return "video";
    if (t === "novel" || t === "小说" || t === "book" || t === "fiction" || t === "阅读") return "novel";
    if (t === "comic" || t === "manga" || t === "漫画") return "comic";
    if (t === "music" || t === "音乐" || t === "song") return "music";
    if (t === "live" || t === "直播") return "live";
    if (t === "听书" || t === "audiobook") return "book";
    return "other";
  }

  function itemKind(item, st) {
    return normKind(item.contentType) || normKind(item.bizType) || normKind(item.type) || normKind(item.mediaKind) || normKind(st.contentType) || "video";
  }

  PC.openItem = function (item, st) {
    st = st || PC.status || {};
    item = item || {};
    var mid = st.moduleId || item.source || item.moduleId || Settings.get("currentSource", "");
    var rawId = item.sourceId || item.id || item.vodId || item.vod_id || item.url || item.href || "";
    var sourceId = String(rawId);
    if (mid && sourceId.indexOf(mid + ":") === 0) sourceId = sourceId.slice(mid.length + 1);
    var k = itemKind(item, st);
    var usePluginPage = st.detailRoute === "plugin" && (k === "other" || k === "live" || k === "book" || k === "");
    if (k === "other" || k === "book" || usePluginPage) {
      // 软件没有适配的其他类型：交给插件自带的详情/阅读/播放界面
      return false;
    }
    if (k === "novel") {
      ymOpenDetailEntry({ source: mid, sourceId: sourceId, isNovel: true, drama: Object.assign({}, item, { isNovel: true, bizType: "小说", contentType: item.contentType || "novel" }) });
      return true;
    }
    if (k === "comic") {
      ymOpenDetailEntry({ source: mid, sourceId: sourceId, isComic: true, drama: Object.assign({}, item, { isComic: true, bizType: "漫画", contentType: item.contentType || "comic" }) });
      return true;
    }
    if (k === "music") {
      ymOpenDetailEntry({ source: mid, sourceId: sourceId, mediaKind: "music", mediaType: "music", drama: Object.assign({}, item, { mediaKind: "music", mediaType: "music", contentType: "music", bizType: "音乐", typeName: item.typeName || "音乐" }) });
      return true;
    }
    // 视频与直播：默认进入原生详情页；开启“点击列表直接进入播放”后直接进播放页
    ymOpenDetailEntry({ source: mid, sourceId: sourceId, drama: item });
    return true;
  };

  /* ---------------- iframe 内桥注入脚本 ---------------- */
  function buildBridgeScript(st, tabName) {
    return "<script>\n(function(){\n" +
      "var __calls = {}; var __seq = 0;\n" +
      "var MODULE_ID = " + JSON.stringify(st.moduleId || "") + ";\n" +
      "window.__UM_INITIAL_TAB = " + JSON.stringify(tabName || "home") + ";\n" +
      "function send(msg){ try { parent.postMessage(msg, '*'); } catch(_){} }\n" +
      "window.UMPluginUI = {\n" +
      "  moduleId: MODULE_ID,\n" +
      "  initialTab: window.__UM_INITIAL_TAB,\n" +
      "  theme: window.__YM_THEME_VARS__ || {},\n" +
      "  _themeCbs: [],\n" +
      "  onThemeChange: function(cb){ if(typeof cb === 'function') this._themeCbs.push(cb); },\n" +
      "  call: function(fn, args){ return new Promise(function(resolve, reject){ var id = ++__seq; __calls[id] = {resolve:resolve, reject:reject}; send({__ymPcu:true, type:'invoke', callId:id, fn:fn, args:args || []}); }); },\n" +
      "  invoke: function(fn){ return this.call(fn, Array.prototype.slice.call(arguments, 1)); },\n" +
      "  uiQuery: function(action, params){ return this.call('uiQuery', [action, params || {}]); },\n" +
      "  openDetail: function(item, action){ return new Promise(function(resolve){ send({__ymPcu:true, type:'openDetail', item:item || {}, action:action || ''}); if(typeof resolve==='function'){} resolve(true); }); },\n" +
      "  toast: function(t){ send({__ymPcu:true, type:'toast', text:String(t||'')}); },\n" +
      "  switchTab: function(tab){ send({__ymPcu:true, type:'switchTab', tab:String(tab||'')}); },\n" +
      "  proxyImg: function(url, referer){ return this.call('__ymProxyImg', [url, referer || '']); },\n" +
      "  asset: function(relPath){ return new Promise(function(resolve, reject){ var id = ++__seq; __calls[id] = {resolve:resolve, reject:reject}; send({__ymPcu:true, type:'asset', path:relPath, callId:id}); }); }\n" +
      "};\n" +
      "window.addEventListener('message', function(e){\n" +
      "  var d = e.data; if(!d || typeof d !== 'object') return;\n" +
      "  if(d.__ymPcuBack){\n" +
      "    var handled = false;\n" +
      "    try { if(typeof window.onYmBack === 'function') handled = !!window.onYmBack(); } catch(_){}\n" +
      "    if(!handled){\n" +
      "      try {\n" +
      "var sels = '[role=\"dialog\"],.modal,.popup,.dialog,.drawer,.sheet,.ym-modal,.hg-modal,.filter-panel.open,.menu-pop.open,.overlay,.mask,.van-popup,.van-overlay,.el-dialog__wrapper,.ant-modal-wrap,.dialog-mask,.modal-mask,.popup-mask,.sheet-mask,.actionsheet';" +
      "        var cand = document.querySelectorAll(sels);\n" +
      "        var best = null, bestZ = -1;\n" +
      "        for(var i=0;i<cand.length;i++){ var n=cand[i]; if(n.id==='tabbar'||n.classList.contains('tabbar')||n.classList.contains('topbar')||n.tagName==='NAV') continue;\n" +
      "          var cs = getComputedStyle(n); if(cs.display==='none'||cs.visibility==='hidden'||parseFloat(cs.opacity||'1')===0) continue;\n" +
      "          var r = n.getBoundingClientRect(); if(r.width<80||r.height<60) continue; if(cs.position!=='fixed'&&cs.position!=='absolute') continue;\n" +
      "          var z = parseInt(cs.zIndex||'0',10)||0; if(z>=bestZ){ bestZ=z; best=n; } }\n" +
      "        if(best){\n" +
      "          var cb = best.querySelector('[data-close],.close,.modal-close,.close-btn,[aria-label=\"关闭\"],[aria-label=\"Close\"]');\n" +
      "          if(cb && cb.offsetParent!==null){ cb.click(); } else { best.classList.remove('open','show','active','is-open'); if(best.classList.contains('modal')||best.classList.contains('mask')||best.classList.contains('overlay')) best.style.display='none'; else best.style.display='none'; }\n" +
      "          handled = true;\n" +
      "        }\n" +
      "      } catch(_){}\n" +
      "    }\n" +
      "    send({__ymPcu:true, type:'backHandled', reqId:d.reqId, handled:handled});\n" +
      "    return;\n" +
      "  }\n" +
      "  if(d.__ymPcuResp && d.callId && __calls[d.callId]){\n" +
      "    var h = __calls[d.callId]; delete __calls[d.callId];\n" +
      "    if(d.ok) h.resolve(d.data); else h.reject(new Error(d.error || '插件调用失败'));\n" +
      "  } else if(d.type === 'ymPluginDetail'){\n" +
      "    if(typeof window.onYmDetail === 'function'){ try{ window.onYmDetail(d.item || {}); }catch(err){ console.error(err); } }\n" +
      "    try{ window.dispatchEvent(new CustomEvent('ymPluginDetail', { detail: d.item || {} })); }catch(_){}\n" +
      "  } else if(d.type === 'ymThemeVars'){\n" +
      "    window.__YM_THEME_VARS__ = d.vars || {};\n" +
      "    try{ window.UMPluginUI.theme = d.vars || {}; }catch(_){}\n" +
      "    try{ (window.UMPluginUI._themeCbs||[]).forEach(function(cb){ try{ cb(d.vars||{}, d.isLight, d.design); }catch(_){} }); }catch(_){}\n" +
      "    try{ window.dispatchEvent(new CustomEvent('ymThemeChange', { detail: { vars: d.vars || {}, isLight: d.isLight } })); }catch(_){}\n" +
      "  } else if(d.type === 'ymPluginTab'){\n" +
      "    if(typeof window.onYmTab === 'function'){ try{ window.onYmTab(d.tab); }catch(_){} }\n" +
      "  }\n" +
      "});\n" +
      "\n(function(){\n  var cur = null;\n  var curStyle = null;\n  function isVis(el){\n    try {\n      if (!el || !el.isConnected) return false;\n      if (el.tagName === 'HTML' || el.tagName === 'BODY') return false;\n      var cs = getComputedStyle(el);\n      if (!cs || cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') < 0.05) return false;\n      var r = el.getBoundingClientRect();\n      if (r.width < 14 || r.height < 14) return false;\n      var r2 = el.getBoundingClientRect();\n      if (r2.bottom < -20 || r2.top > (window.innerHeight || 800) + 600) return false;\n      return true;\n    } catch(_) { return false; }\n  }\n  function collectItems(){\n    var sels = 'button, a[href], input, select, textarea, [role=\"button\"], [onclick], [tabindex]:not([tabindex=\"-1\"]), .hg-card, .card, .v3-card, .cat-item, .nav-item, .menu-item, .tab, .chip, .pill, .filter-chip, .item-card, .poster-card, .sidebar-item';\n    var list = Array.prototype.slice.call(document.querySelectorAll(sels));\n    var out = [];\n    for (var i=0;i<list.length;i++){\n      var n = list[i];\n      if (!isVis(n)) continue;\n      if (n.disabled || n.getAttribute('aria-disabled') === 'true') continue;\n      if (n.type === 'hidden') continue;\n      out.push(n);\n    }\n    var dedup = [];\n    for (var j=0;j<out.length;j++){\n      var a = out[j], dup = false;\n      for (var k=0;k<out.length;k++){\n        if (j===k) continue;\n        var b = out[k];\n        if (a !== b && b.contains(a)) {\n          var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();\n          if (Math.abs(ra.left-rb.left)<4 && Math.abs(ra.top-rb.top)<4 && ra.width <= rb.width+4 && ra.height <= rb.height+4) { dup = true; break; }\n        }\n      }\n      if (!dup && dedup.indexOf(a)<0) dedup.push(a);\n    }\n    dedup.sort(function(x,y){\n      var rx = x.getBoundingClientRect(), ry = y.getBoundingClientRect();\n      if (Math.abs(rx.top - ry.top) > 16) return rx.top - ry.top;\n      return rx.left - ry.left;\n    });\n    return dedup;\n  }\n  function clearHi(el){\n    if (!el) return;\n    try { el.style.outline = el.__pcuOldOutline || ''; el.style.outlineOffset = el.__pcuOldOutlineOff || ''; el.style.boxShadow = el.__pcuOldShadow || ''; el.classList.remove('pcu-tv-focus'); } catch(_){}\n  }\n  function setHi(el){\n    try {\n      if (cur && cur !== el) clearHi(cur);\n      cur = el;\n      if (!el) return;\n      el.__pcuOldOutline = el.style.outline || '';\n      el.__pcuOldOutlineOff = el.style.outlineOffset || '';\n      el.__pcuOldShadow = el.style.boxShadow || '';\n      el.style.setProperty('outline', '3px solid #ff4d79', 'important');\n      el.style.setProperty('outline-offset', '3px', 'important');\n      el.style.setProperty('box-shadow', '0 0 0 2px rgba(255,255,255,0.92), 0 0 24px rgba(255,77,121,0.55)', 'important');\n      el.classList.add('pcu-tv-focus');\n      try { el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' }); } catch(_){ try { el.scrollIntoView(false); } catch(__){} }\n      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') { try { el.focus(); } catch(_){} }\n    } catch(_){}\n  }\n  function rectOf(el){ var r = el.getBoundingClientRect(); return { l:r.left, t:r.top, r:r.right, b:r.bottom, cx:r.left+r.width/2, cy:r.top+r.height/2, w:r.width, h:r.height }; }\n  function findNext(curEl, list, dir){\n    var cr = rectOf(curEl), best = null, bestScore = 1e12, vertical = (dir === 'up' || dir === 'down');\n    for (var i=0;i<list.length;i++){\n      var c = list[i]; if (c === curEl || curEl.contains(c) || c.contains(curEl)) continue;\n      var r = rectOf(c), score = 1e12;\n      if (dir === 'right') { if (r.cx <= cr.cx + 6) continue; var gap = Math.max(0, r.l - cr.r), ov = Math.max(0, Math.min(r.b, cr.b) - Math.max(r.t, cr.t)), sameRow = ov >= Math.min(r.h, cr.h) * 0.32; score = gap + Math.abs(r.cy - cr.cy) * (sameRow ? 0.7 : 2.6) + (sameRow ? 0 : 420); }\n      else if (dir === 'left') { if (r.cx >= cr.cx - 6) continue; var gapL = Math.max(0, cr.l - r.r), ovL = Math.max(0, Math.min(r.b, cr.b) - Math.max(r.t, cr.t)), sameRowL = ovL >= Math.min(r.h, cr.h) * 0.32; score = gapL + Math.abs(r.cy - cr.cy) * (sameRowL ? 0.7 : 2.6) + (sameRowL ? 0 : 420); }\n      else if (dir === 'down') { if (r.cy <= cr.cy + 6) continue; var gapD = Math.max(0, r.t - cr.b), ovD = Math.max(0, Math.min(r.r, cr.r) - Math.max(r.l, cr.l)), aligned = ovD >= Math.min(r.w, cr.w) * 0.3; score = gapD + Math.abs(r.cx - cr.cx) * (aligned ? 0.16 : 1.5) + Math.abs(r.l - cr.l) * (aligned ? 0.16 : 1) + (aligned ? 0 : 70); }\n      else { if (r.cy >= cr.cy - 6) continue; var gapU = Math.max(0, cr.t - r.b), ovU = Math.max(0, Math.min(r.r, cr.r) - Math.max(r.l, cr.l)), alignedU = ovU >= Math.min(r.w, cr.w) * 0.3; score = gapU + Math.abs(r.cx - cr.cx) * (alignedU ? 0.16 : 1.5) + Math.abs(r.l - cr.l) * (alignedU ? 0.16 : 1) + (alignedU ? 0 : 70); }\n      if (score < bestScore) { bestScore = score; best = c; }\n    }\n    return best;\n  }\n  document.addEventListener('mouseover', function(e){ try { var t = e.target; if (t && t.closest) { var m = t.closest('button, a, [role=\"button\"], [onclick], .hg-card, .card, .cat-item, .nav-item, .tab, .chip'); if (m && m.classList.contains('pcu-tv-focus')) cur = m; } } catch(_){} }, true);\n  window.addEventListener('message', function(e){\n    var d = e.data; if (!d || !d.__ymPcuTvKey) return;\n    var key = d.key;\n    function reply(moved, exitUp){ try { parent.postMessage({ __ymPcu:true, type:'tvKeyAck', moved: !!moved, exitUp: !!exitUp, dir: key }, '*'); } catch(_){} }\n    try {\n      if (key === 'focusIn') {\n        var list = collectItems();\n        if (!cur || !isVis(cur) || list.indexOf(cur) < 0) cur = list[0] || null;\n        if (cur) setHi(cur);\n        reply(!!cur, false);\n        return;\n      }\n      if (key === 'focusOut') {\n        clearHi(cur); reply(true, false); return;\n      }\n      if (key === 'ok') {\n        if (cur && isVis(cur)) {\n          try { cur.click(); } catch(_){ try { cur.dispatchEvent(new MouseEvent('click', {bubbles:true, cancelable:true})); } catch(__){} }\n          reply(true, false);\n        } else { var l0 = collectItems(); if (l0.length) { setHi(l0[0]); reply(true, false); } else reply(false, false); }\n        return;\n      }\n      if (key === 'up' || key === 'down' || key === 'left' || key === 'right') {\n        if (cur && (cur.tagName === 'INPUT' || cur.tagName === 'TEXTAREA') && (key === 'left' || key === 'right') && cur.type !== 'range') {\n          reply(true, false); return;\n        }\n        if (cur && cur.type === 'range') {\n          if (key === 'left') cur.stepDown && cur.stepDown(); else if (key === 'right') cur.stepUp && cur.stepUp();\n          reply(true, false); return;\n        }\n        var all = collectItems();\n        var next = cur ? findNext(cur, all, key) : all[0];\n        if (next) { setHi(next); reply(true, false); }\n        else { reply(false, key === 'up'); }\n        return;\n      }\n      if (key === 'char' && d.text && cur && (cur.tagName === 'INPUT' || cur.tagName === 'TEXTAREA')) {\n        try { cur.value = (cur.value || '') + d.text; cur.dispatchEvent(new Event('input', {bubbles:true})); cur.dispatchEvent(new Event('change', {bubbles:true})); } catch(_){}\n        reply(true, false); return;\n      }\n      if (key === 'backspace' && cur && (cur.tagName === 'INPUT' || cur.tagName === 'TEXTAREA')) {\n        try { var v = cur.value || ''; cur.value = v.slice(0, -1); cur.dispatchEvent(new Event('input', {bubbles:true})); } catch(_){}\n        reply(true, false); return;\n      }\n      if (key === 'submitText' && cur && (cur.tagName === 'INPUT' || cur.tagName === 'TEXTAREA')) {\n        try {\n          cur.dispatchEvent(new KeyboardEvent('keydown', { key:'Enter', keyCode:13, which:13, bubbles:true }));\n          var box = cur.closest('div,form'); var btn = box ? box.querySelector('button,[role=\"button\"]') : null; if (btn) btn.click();\n        } catch(_){}\n        reply(true, false); return;\n      }\n    } catch(_){ reply(false, false); }\n  }, false);\n})();\n" + "\n" +
      "send({__ymPcu:true, type:'ready'});\n" +
      "})();\n</script>";
  }

  function injectScript(html, scriptTag) {
    var s = String(html || "");
    var headIdx = s.search(/<head[^>]*>/i);
    if (headIdx >= 0) {
      var endIdx = s.indexOf(">", headIdx);
      return s.slice(0, endIdx + 1) + scriptTag + s.slice(endIdx + 1);
    }
    var htmlIdx = s.search(/<html[^>]*>/i);
    if (htmlIdx >= 0) {
      var he = s.indexOf(">", htmlIdx);
      return s.slice(0, he + 1) + scriptTag + s.slice(he + 1);
    }
    return "<!DOCTYPE html><html><head><meta charset=\"utf-8\"></head><body>" + scriptTag + s + "</body></html>";
  }

  function resizeFrame(frame) {
    try {
      if (!frame || !frame.parentNode) return;
      var rect = frame.getBoundingClientRect();
      var bottomReserve = 0;
      var tabbar = document.getElementById("tabbar");
      if (tabbar && window.getComputedStyle(tabbar).display !== "none" && !document.body.classList.contains("desktop-ui") && !isDesktopEnv()) {
        var tr = tabbar.getBoundingClientRect();
        if (tr.height > 0) bottomReserve = tr.height + (parseFloat(window.getComputedStyle(tabbar).marginBottom) || 0);
      }
      var h = Math.max(420, window.innerHeight - rect.top - bottomReserve - 4);
      frame.style.height = h + "px";
    } catch (_) {}
  }
  function isDesktopEnv() {
    try { return (typeof isDesktop === "function" && isDesktop()) || (document.body && document.body.classList.contains("desktop-ui")); } catch (_) { return false; }
  }
  window.addEventListener("resize", function () {
    for (var i = 0; i < PC.frames.length; i++) resizeFrame(PC.frames[i]);
  });

  function ensurePcuCss() {
    if (document.getElementById("pcu-host-style")) return;
    var styleTag = document.createElement("style");
    styleTag.id = "pcu-host-style";
    styleTag.textContent = ".pcu-page-host{padding-bottom:0!important;margin-bottom:0!important;overflow:hidden!important}.pcu-root-active>:not(.pcu-inner-host){display:none!important}.pcu-inner-host{display:block;width:100%;position:relative;background:var(--bg,#0f1115)}.pcu-inner-host .topbar:not(.pcu-native-topbar),.pcu-inner-host .catalog-nav{display:none!important}.pcu-native-topbar{display:block!important;position:relative!important;z-index:5;width:100%;background:var(--bg,#f4f5f7);color:var(--text,#17191d);box-shadow:none!important}.pcu-native-topbar .v3-top-row{display:flex;align-items:center;gap:10px;padding:8px 12px;width:100%;box-sizing:border-box}.pcu-native-topbar .pcu-src-btn{flex:0 1 auto;max-width:52%;min-width:0;display:inline-flex;align-items:center;gap:5px}.pcu-native-topbar .pcu-src-btn .v3-src-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pcu-native-topbar .pcu-search-btn{flex:1 1 auto;min-width:0;display:inline-flex;align-items:center}.pcu-kept-root{display:block!important}.pcu-root-active{width:100%!important;max-width:none!important;margin-left:0!important;margin-right:0!important}.pcu-root-active .pcu-inner-host,.pcu-root-active .pcu-frame-wrap,.pcu-root-active iframe.pcu-frame{width:100%!important;max-width:none!important}body:not(.light):not(.tv-light) .pcu-native-topbar .pcu-search-btn,body.tv-ui:not(.light):not(.tv-light) .pcu-native-topbar .pcu-search-btn{background:rgba(255,255,255,.09)!important;background-image:none!important;border:1px solid rgba(255,255,255,.15)!important;color:#e8eefb!important;box-shadow:none!important}body:not(.light):not(.tv-light) .pcu-native-topbar .pcu-search-btn .v3-s-text,body.tv-ui:not(.light):not(.tv-light) .pcu-native-topbar .pcu-search-btn .v3-s-text{color:rgba(232,238,251,.86)!important}body:not(.light):not(.tv-light) .pcu-native-topbar .pcu-search-btn svg,body.tv-ui:not(.light):not(.tv-light) .pcu-native-topbar .pcu-search-btn svg{stroke:#c7d6f5!important}body:not(.light):not(.tv-light) .pcu-native-topbar .pcu-src-btn,body.tv-ui:not(.light):not(.tv-light) .pcu-native-topbar .pcu-src-btn{background:rgba(255,255,255,.1)!important;background-image:none!important;color:#eef2fb!important;box-shadow:none!important}body:not(.light):not(.tv-light) .pcu-native-topbar .pcu-src-btn .v3-src-label,body.tv-ui:not(.light):not(.tv-light) .pcu-native-topbar .pcu-src-btn .v3-src-label{color:#eef2fb!important}";
    document.head.appendChild(styleTag);
  }
  /* ---------------- 主题外观自适应引擎（默认主题与所有外部主题实时同步） ---------------- */
  var BASE_SKIN_CSS = "html,body{background-color:var(--bg,#f4f5f7)!important;color:var(--text,#17191d)!important;}" +
    "body{color:var(--text)!important;font-family:'Segoe UI','Microsoft YaHei',Roboto,'PingFang SC',sans-serif;}" +
    ".ym-card,.pcu-card,.card-panel,.panel,.sidebar-panel,.ym-panel{background-color:var(--surface,#fff);color:var(--text);border-color:var(--line,rgba(128,128,128,.16));}" +
    "body .hg-top .hg-brand,body .hg-mtop-brand{color:var(--text,#17191d)!important;}";

  function collectThemeVars() {
    var vars = {};
    try {
      var cs = window.getComputedStyle(document.body);
      for (var i = 0; i < cs.length; i++) {
        var n = cs[i];
        if (n && n.indexOf("--") === 0) { var v = cs.getPropertyValue(n); if (v) vars[n] = v.trim(); }
      }
      var rcs = window.getComputedStyle(document.documentElement);
      for (var j = 0; j < rcs.length; j++) {
        var rn = rcs[j];
        if (rn && rn.indexOf("--") === 0 && !vars[rn]) { var rv = rcs.getPropertyValue(rn); if (rv) vars[rn] = rv.trim(); }
      }
    } catch (_) {}
    var must = ["--bg","--surface","--surface2","--surface3","--text","--text2","--text3","--primary","--primary2","--primary-dim","--line","--radius","--radius-s","--shadow"];
    must.forEach(function (k) { if (!vars[k]) vars[k] = ""; });
    return vars;
  }

  function isBodyLight(vars) {
    try {
      if (document.body.classList.contains("light")) return true;
      var bg = (vars["--bg"] || "").trim();
      var m = bg.match(/^#([0-9a-f]{6})$/i);
      if (m) {
        var r = parseInt(m[1].slice(0, 2), 16), g = parseInt(m[1].slice(2, 4), 16), b = parseInt(m[1].slice(4, 6), 16);
        return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
      }
    } catch (_) {}
    return false;
  }

  function collectExtThemeCss() {
    var out = [];
    try {
      var styles = document.querySelectorAll('style[data-theme], style[id^="theme-css-"]');
      for (var i = 0; i < styles.length; i++) {
        if (styles[i].id === "ym-plugin-theme-vars" || styles[i].id === "pcu-host-style") continue;
        var txt = styles[i].textContent || "";
        // strip @import remote font urls? keep them, iframe allows remote resources
        if (txt.trim()) out.push(txt);
      }
    } catch (_) {}
    return out.join("\n");
  }

  function buildThemeStyleTag() {
    return '<style id="ym-plugin-theme-vars">' + BASE_SKIN_CSS + "\n" + collectExtThemeCss() + '</style>';
  }

  function bodyThemeClassString() {
    try {
      return Array.prototype.slice.call(document.body.classList).filter(function (c) {
        return c === "light" || c === "dark" || c.indexOf("appearance-") === 0;
      }).join(" ");
    } catch (_) { return ""; }
  }

  function pushThemeToFrame(frame) {
    try {
      if (!frame || !frame.contentWindow || !frame.contentDocument) return;
      var doc = frame.contentDocument;
      var vars = collectThemeVars();
      // 1. ensure style tag exists and up to date
      var stEl = doc.getElementById("ym-plugin-theme-vars");
      var cssText = BASE_SKIN_CSS + "\n" + collectExtThemeCss();
      if (!stEl) {
        stEl = doc.createElement("style");
        stEl.id = "ym-plugin-theme-vars";
        (doc.head || doc.documentElement).appendChild(stEl);
      }
      if (stEl.textContent !== cssText) stEl.textContent = cssText;
      // 2. sync body classes & data-design
      var cls = bodyThemeClassString();
      if (doc.body) {
        var keepClasses = [];
        Array.prototype.slice.call(doc.body.classList).forEach(function (c) {
          if (c !== "light" && c !== "dark" && c.indexOf("appearance-") !== 0) keepClasses.push(c);
        });
        doc.body.className = (keepClasses.join(" ") + " " + cls).trim();
        if (document.body.dataset && document.body.dataset.design) doc.body.setAttribute("data-design", document.body.dataset.design);
        // 3. set all computed CSS vars directly on iframe body inline style (highest priority for var(--xxx))
        for (var k in vars) {
          if (Object.prototype.hasOwnProperty.call(vars, k) && vars[k]) {
            doc.body.style.setProperty(k, vars[k]);
            doc.documentElement.style.setProperty(k, vars[k]);
          }
        }
      }
      // 4. notify plugin scripts (UMPluginUI.onThemeChange / message event)
      var isLight = isBodyLight(vars);
      try {
        frame.contentWindow.postMessage({ type: "ymThemeVars", vars: vars, isLight: isLight, design: (document.body.dataset && document.body.dataset.design) || "" }, "*");
      } catch (_) {}
    } catch (_) {}
  }

  function pushThemeToFrameSoon(frame) {
    [60, 250, 700].forEach(function (ms) {
      setTimeout(function () { if (frame && frame.isConnected) pushThemeToFrame(frame); }, ms);
    });
  }

  PC.pushThemeToAllFrames = function () {
    for (var i = PC.frames.length - 1; i >= 0; i--) {
      var f = PC.frames[i];
      if (!f || !f.isConnected) { PC.frames.splice(i, 1); continue; }
      pushThemeToFrame(f);
    }
  };

  function bindThemeWatcher() {
    if (PC._themeBound) return;
    PC._themeBound = true;
    try {
      if (typeof window.applyTheme === "function" && !window.applyTheme.__pcuWrapped) {
        var origTheme = window.applyTheme;
        var wrappedTheme = function () {
          var r = origTheme.apply(this, arguments);
          setTimeout(function () { PC.pushThemeToAllFrames(); }, 30);
          setTimeout(function () { PC.pushThemeToAllFrames(); }, 220);
          return r;
        };
        wrappedTheme.__pcuWrapped = true;
        window.applyTheme = wrappedTheme;
      }
    } catch (_) {}
    try {
      if (window.MutationObserver) {
        var debTimer = null;
        var mo = new MutationObserver(function () {
          if (debTimer) clearTimeout(debTimer);
          debTimer = setTimeout(function () { PC.pushThemeToAllFrames(); }, 100);
        });
        mo.observe(document.body, { attributes: true, attributeFilter: ["class", "style", "data-design"] });
        mo.observe(document.head, { childList: true, characterData: true, subtree: true });
      }
    } catch (_) {}
    // Ultra-light safety poll on settings appearance changes
    var lastSig = "";
    setInterval(function () {
      try {
        if (!PC.frames.length) return;
        var sig = bodyThemeClassString() + "|" + ((document.body.dataset && document.body.dataset.design) || "") + "|" + JSON.stringify(collectThemeVars());
        if (sig !== lastSig) { lastSig = sig; PC.pushThemeToAllFrames(); }
      } catch (_) {}
    }, 1500);
  }

  function getInnerHost(root, create) {
    for (var i = 0; i < root.children.length; i++) {
      if (root.children[i].classList && root.children[i].classList.contains("pcu-inner-host")) return root.children[i];
    }
    if (!create) return null;
    var d = document.createElement("div");
    d.className = "pcu-inner-host";
    root.appendChild(d);
    return d;
  }
  function restoreDefaultInRoot(root, tabName, forceReload) {
    if (!root) return;
    if (root.__pcuParkedWrap && root.__pcuParkedWrap.parentNode) {
      try { root.__pcuParkedWrap.parentNode.removeChild(root.__pcuParkedWrap); } catch (_) {}
      root.__pcuParkedWrap = null;
    }
    root.__pcuToken = (root.__pcuToken || 0) + 1; // invalidate pending custom UI fetches
    root.classList.remove("pcu-root-active", "pcu-page-host");
    var inners = root.querySelectorAll(".pcu-inner-host");
    for (var k = 0; k < inners.length; k++) { if (inners[k].parentNode) inners[k].parentNode.removeChild(inners[k]); }
    var phs = root.querySelectorAll('[data-pcu-placeholder="1"]');
    for (var p = 0; p < phs.length; p++) { if (phs[p].parentNode) phs[p].parentNode.removeChild(phs[p]); }
    // Also clean legacy single placeholder text div left from older runtime
    if (root.children.length === 1 && root.children[0].tagName === "DIV" &&
        (root.children[0].textContent || "").replace(/\s+/g, "") === "正在加载内容…" &&
        root.children[0].children.length === 0) {
      root.removeChild(root.children[0]);
    }
    var needsReload = forceReload || root.__pcuNeedsReload || root.__pcuMountedByModule || root.children.length === 0;
    root.__pcuNeedsReload = false;
    root.__pcuMountedByModule = "";
    if (needsReload) {
      root.innerHTML = "";
      var orig = (tabName === "category") ? (PC._origCategory || (typeof Pages !== "undefined" ? Pages.category : null))
                                          : (PC._origHome || (typeof Pages !== "undefined" ? Pages.home : null));
      if (typeof orig === "function") {
        try { orig.call(null, root, { __forceDefault: true, source: (typeof Settings !== "undefined" ? Settings.get("currentSource", "") : "") }); } catch (e) { console.error("[PCU] native page reload failed", e); }
      }
    } else if (typeof root.__resume === "function" && !root.__pcuInResume) {
      try { root.__pcuInResume = true; root.__resume(); } catch (e) {} finally { root.__pcuInResume = false; }
    }
  }
  function ensurePcuPark() {
    var park = document.getElementById("pcu-frame-park");
    if (!park) {
      park = document.createElement("div");
      park.id = "pcu-frame-park";
      park.setAttribute("aria-hidden", "true");
      park.style.cssText = "position:fixed;left:-10000px;top:0;width:360px;height:640px;visibility:hidden;pointer-events:none;overflow:hidden;z-index:-1";
      (document.body || document.documentElement).appendChild(park);
    }
    // Garbage-collect parked frames not claimed within 60s
    try {
      var now = Date.now();
      for (var i = park.children.length - 1; i >= 0; i--) {
        var ch = park.children[i];
        if (!ch.__pcuParkedAt || now - ch.__pcuParkedAt > 60000) { park.removeChild(ch); }
      }
    } catch (_) {}
    return park;
  }
  function parkWrapInRoot(root) {
    // r52: 禁止将 iframe 祖先节点 appendChild 搬移到停车场（WebView 会因此重载 iframe 并丢失滚动位置）
    // 改由整页 root 常驻隐藏方案（installRouteKeepAlive / PC.tabRoots）原地保活。
  }
  function unparkWrapToRoot(root, mid, tabName) {
    var inner = getInnerHost(root, true);
    var existing = inner.querySelector("iframe.pcu-frame");
    if (existing && existing.__pcuModuleId === mid && (!existing.__pcuLastTab || existing.__pcuLastTab === tabName)) {
      var ew = existing.closest(".pcu-frame-wrap");
      if (ew) { PC.activeFrame = existing; pushThemeToFrame(existing); setTimeout(function(){ resizeFrame(existing); }, 60); return true; }
    }
    var park = document.getElementById("pcu-frame-park");
    var target = null;
    if (park) {
      if (root.__pcuParkedWrap && root.__pcuParkedWrap.__pcuModuleId === mid && root.__pcuParkedWrap.parentNode === park) {
        target = root.__pcuParkedWrap;
      } else {
        for (var i = 0; i < park.children.length; i++) {
          var c = park.children[i];
          if (c.__pcuModuleId === mid) { target = c; break; }
        }
      }
    }
    if (!target) return false;
    // Detach without destroying inner DOM: move current wrap out cleanly
    var curWraps = inner.querySelectorAll(".pcu-frame-wrap");
    for (var k = 0; k < curWraps.length; k++) { if (curWraps[k].parentNode) curWraps[k].parentNode.removeChild(curWraps[k]); }
    inner.appendChild(target);
    target.__pcuParkedAt = 0;
    root.__pcuParkedWrap = target;
    root.__pcuMountedByModule = mid;
    var fr = target.querySelector("iframe.pcu-frame");
    if (fr && tabName && fr.__pcuLastTab && fr.__pcuLastTab !== tabName) {
      if (target.parentNode) target.parentNode.removeChild(target);
      return false;
    }
    if (fr) {
      fr.__pcuModuleId = mid;
      PC.activeFrame = fr;
      PC.activeModuleId = mid;
      pushThemeToFrame(fr);
      setTimeout(function () { resizeFrame(fr); }, 60);
      setTimeout(function () { resizeFrame(fr); }, 300);
    }
    return true;
  }

  function bindRootResume(root, tabName) {
    root.__pcuTabName = tabName;
    if (root.__pcuResumeBound) return;
    root.__pcuResumeBound = true;
    var origResume = root.__resume;
    var origSuspend = root.__suspend;
    root.__suspend = function () {
      // PCU iframe roots must NEVER be destroyed or detached on tab/route suspend.
      if (root.querySelector("iframe.pcu-frame") || root.classList.contains("pcu-root-active")) {
        try { root.__pcuKeepAlive = true; root.__alive = true; parkPcuRootNode(root); } catch (_) {}
        return;
      }
      if (origSuspend) { try { return origSuspend.apply(root, arguments); } catch (_) {} }
    };
    root.__resume = function () {
      if (root.__pcuInResume) { if (origResume) { try { return origResume.apply(root, arguments); } catch (_) {} } return; }
      var tn = root.__pcuTabName || tabName || "home";
      try {
        var cands = PC.resolveCandidates();
        if (cands.length) {
          var curFr = root.querySelector(".pcu-inner-host iframe.pcu-frame");
          var curMid0 = curFr ? (curFr.__pcuModuleId || root.__pcuMountedByModule) : "";
          if (curFr && curMid0 && cands.indexOf(curMid0) >= 0) {
            root.classList.add("pcu-root-active", "pcu-page-host");
            root.__pcuMountedByModule = curMid0;
            PC.activeFrame = curFr;
            updatePcuSourceLabel(root);
            PC.applyNavTitles();
            try { pushThemeToFrame(curFr); resizeFrame(curFr); } catch (_) {}
            return;
          }
          var stMeta = (PC.activeMeta && PC.activeMeta.enabled) ? PC.activeMeta : ((PC.status && PC.status.enabled) ? PC.status : null);
          var htmlCached = PC.htmlCache[cands[0]];
          if (stMeta && htmlCached && (stMeta.moduleId === cands[0] || cands.length === 1)) {
            var stUse = Object.assign({}, stMeta, { moduleId: stMeta.moduleId || cands[0], enabled: true });
            root.classList.add("pcu-root-active");
            renderPluginUi(root, stUse, tn, htmlCached);
            return;
          }
          // Otherwise re-run wrapFn flow cleanly on this root (preserves entry via reconcile if needed)
          root.__pcuToken = (root.__pcuToken || 0) + 1;
          var myT = root.__pcuToken;
          root.__pcuLoadingMid = cands[0];
          if (window.PC && PC.mountFirstAvailable) PC.mountFirstAvailable(root, cands, tn, myT, PC._origHome || function () {}, []);
          return;
        }
        // Candidates empty -> native should be shown
        if (root.classList.contains("pcu-root-active") || root.querySelector("iframe.pcu-frame")) {
          root.__pcuMountedByModule = "";
          root.__pcuNeedsReload = false;
          root.__pcuLoadingMid = "";
          root.classList.remove("pcu-root-active", "pcu-page-host");
          restoreDefaultInRoot(root, tn, true);
          return;
        }
        if (origResume) { root.__pcuInResume = true; try { return origResume.apply(root, arguments); } catch (_) {} finally { root.__pcuInResume = false; } }
      } catch (e) {
        console.warn("[PCU] __resume fallback", e);
        if (origResume) { try { return origResume.apply(root, arguments); } catch (_) {} }
      }
    };
  }

  function sourceLabelForCurrent() {
    try {
      var cur = Settings.get("currentSource", "") || "";
      if (PC.modMap && PC.modMap[cur]) return PC.modMap[cur].displayName || PC.modMap[cur].name || cur;
      var list = window.__ymAllModules || window.__ymEnabledModules || [];
      for (var i = 0; i < list.length; i++) {
        if (list[i] && (list[i].id === cur || list[i].source === cur)) return list[i].displayName || list[i].name || list[i].title || cur;
      }
      if (PC.status && PC.status.enabled && PC.status.title) return PC.status.title;
      return cur || "切换视频源";
    } catch (_) { return "切换视频源"; }
  }
  function updatePcuSourceLabel(root) {
    try {
      if (!root) return;
      var lab = root.querySelector(".pcu-native-topbar .v3-src-label");
      if (lab) lab.textContent = sourceLabelForCurrent();
    } catch (_) {}
  }
  function ensureNativeSourceSheet(cb) {
    if (typeof window.showSourceSheet === "function") { try { window.showSourceSheet(); } catch (_) {} return; }
    // Prewarm native home binding on an offscreen temporary node to obtain native showSourceSheet closure
    var tmp = document.createElement("div");
    tmp.style.cssText = "position:fixed;left:-99999px;top:0;width:10px;height:10px;overflow:hidden;visibility:hidden";
    tmp.__alive = true;
    document.body.appendChild(tmp);
    try {
      var origHome = PC._origHome || (typeof Pages !== "undefined" ? Pages.home : null);
      if (typeof origHome === "function") origHome(tmp, { __forceDefault: true });
    } catch (_) {}
    var tries = 0;
    var iv = setInterval(function () {
      tries++;
      if (typeof window.showSourceSheet === "function") {
        clearInterval(iv);
        try { tmp.__alive = false; tmp.parentNode && tmp.parentNode.removeChild(tmp); } catch (_) {}
        try { window.showSourceSheet(); } catch (_) {}
      } else if (tries > 40) {
        clearInterval(iv);
        try { tmp.__alive = false; tmp.parentNode && tmp.parentNode.removeChild(tmp); } catch (_) {}
        toastSafe("源列表加载中，请稍后再点切换视频源");
      }
    }, 50);
  }
  function buildNativeTopbar(st, root) {
    var h = document.createElement("header");
    h.className = "topbar v3-topbar pcu-native-topbar";
    h.innerHTML = '<div class="v3-top-row">' +
      '<button type="button" class="v3-src-btn pcu-src-btn" aria-label="切换视频源"><span class="v3-src-label"></span><svg class="v3-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></button>' +
      '<button type="button" class="v3-search-btn pcu-search-btn" aria-label="搜索"><span class="v3-s-icon"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></span><span class="v3-s-text">搜索影视、剧名、演员</span></button>' +
      '</div>';
    h.querySelector(".pcu-src-btn").onclick = function (e) {
      e.preventDefault(); e.stopPropagation();
      ensureNativeSourceSheet();
    };
    h.querySelector(".pcu-search-btn").onclick = function (e) {
      e.preventDefault(); e.stopPropagation();
      try { Router.push("search"); } catch (_) {}
    };
    try { var lab0 = h.querySelector(".v3-src-label"); if (lab0) lab0.textContent = sourceLabelForCurrent(); } catch (_) {}
    return h;
  }

  /* ---------------- 保活路由：插件自定义 UI 页在详情页返回时完全不重载、保持原滚动位置 ---------------- */
  function captureFrameInnerScroll(fr) {
    var info = { winY: 0, contIdx: -1, contY: 0 };
    try {
      if (!fr || !fr.contentWindow) return info;
      info.winY = fr.contentWindow.scrollY || fr.contentWindow.pageYOffset || 0;
      var doc = fr.contentDocument;
      if (doc) {
        var all = doc.querySelectorAll("div, main, section, body");
        var bestIdx = -1, bestArea = 0;
        for (var i = 0; i < all.length; i++) {
          var n = all[i];
          if (!n || n.id === "tabbar") continue;
          if (n.scrollHeight - n.clientHeight < 60 || n.clientHeight < 150) continue;
          var r = n.getBoundingClientRect();
          if (r.height < 120 || r.width < 120) continue;
          var area = r.width * r.height;
          if (area > bestArea) { bestArea = area; bestIdx = i; info.contY = n.scrollTop || 0; }
        }
        info.contIdx = bestIdx;
      }
    } catch (_) {}
    return info;
  }
  function applyFrameInnerScroll(fr, info) {
    if (!info) return;
    try {
      if (fr && fr.contentWindow && (info.winY || 0) > 0) fr.contentWindow.scrollTo(0, info.winY);
      var doc = fr && fr.contentDocument;
      if (doc && info.contIdx >= 0 && info.contY > 0) {
        var all = doc.querySelectorAll("div, main, section, body"), n = all[info.contIdx];
        if (n && n.scrollHeight - n.clientHeight > 40) n.scrollTop = info.contY;
      }
    } catch (_) {}
  }
  function keptRootReferenced(root) {
    try {
      if (typeof mainTabs !== "undefined" && mainTabs) {
        for (var k in mainTabs) { if (mainTabs[k] && (mainTabs[k].__pcuKeptRoot === root || mainTabs[k].root === root)) return true; }
      }
      if (window.Router && Array.isArray(Router.stack)) {
        for (var i = 0; i < Router.stack.length; i++) { if (Router.stack[i] && (Router.stack[i].__pcuKeptRoot === root || Router.stack[i].root === root)) return true; }
      }
      if (PC.keptPool) {
        for (var k in PC.keptPool) { if (PC.keptPool[k] && PC.keptPool[k].root === root) return true; }
      }
    } catch (_) {}
    return false;
  }
  function cleanupOrphanKeptRoots() {
    try {
      var all = document.querySelectorAll(".pcu-kept-root");
      for (var i = 0; i < all.length; i++) {
        var r = all[i];
        // Detach from stale module if plugin UI disabled/changed, or no entry references it
        var mid = r.__pcuMountedByModule || "";
        var st = PC.status || {};
        var poolOwned = false;
        if (PC.keptPool) {
          for (var k in PC.keptPool) {
            var pk = PC.keptPool[k];
            if (pk && pk.root === r) {
              var aliveMod = st && st.enabled && pk.moduleId === st.moduleId;
              if (!aliveMod) { PC.keptPool[k] = null; poolOwned = false; }
              else poolOwned = true;
            }
          }
        }
        if ((!keptRootReferenced(r) && !poolOwned) || (!st.enabled && Date.now() - (PC.loadedAt || 0) < 15000)) {
          try { r.__alive = false; r.__pcuKeepAlive = false; r.parentNode && r.parentNode.removeChild(r); } catch (_) {}
        }
      }
    } catch (_) {}
  }
  function restoreVisiblePcuStyle(root) {
    if (!root) return;
    try {
      root.style.cssText = root.__pcuPrevCss || "";
    } catch (_) { root.style.cssText = ""; }
    try {
      var props = ["position", "left", "top", "right", "bottom", "z-index", "visibility", "pointer-events", "overflow", "width", "height", "max-width", "max-height"];
      for (var i = 0; i < props.length; i++) root.style.removeProperty(props[i]);
      root.style.setProperty("visibility", "visible", "important");
    } catch (_) {}
    root.__pcuIsParked = false;
    root.__pcuKeptHidden = false;
    root.__pcuKeepAlive = false;
  }
  function parkPcuRootNode(root) {
    if (!root || !root.parentNode) return null;
    var fr = root.querySelector ? root.querySelector("iframe.pcu-frame") : null;
    if (!fr) return null;
    var page = root.__pcuTabName || (PC.activeTabMap && PC.activeTabMap[root.__pcuTabUid || ""]) || "";
    if (!page) {
      for (var k in PC.tabRoots || {}) { if (PC.tabRoots[k] && PC.tabRoots[k].root === root) page = k; }
    }
    if (!page) {
      var mt = window.mainTabs || {};
      for (var k2 in mt) { if (mt[k2] && mt[k2].root === root && (k2 === "home" || k2 === "category")) page = k2; }
    }
    if (!page) page = "home";
    // r53 pcuIsParked boolean guard: never overwrite visible snapshot when already parked (CSSOM adds spaces in cssText!)
    if (!root.__pcuIsParked) {
      try { root.__pcuPrevCss = root.style.cssText || ""; } catch (_) { root.__pcuPrevCss = ""; }
      root.__pcuIsParked = true;
    }
    try { if (root.__pcuEntryRef) root.__pcuEntryRef.scroll = root.scrollTop || 0; } catch (_) {}
    try {
      root.__pcuInnerScrollInfo = captureFrameInnerScroll(fr);
      if (root.__pcuEntryRef) root.__pcuEntryRef.__pcuInnerScrollInfo = root.__pcuInnerScrollInfo;
    } catch (_) {}
    root.__pcuKeepAlive = true;
    root.__pcuKeptHidden = true;
    root.__alive = true;
    root.classList.add("pcu-kept-root");
    // 原地改 id 释放 #page 给新页面，节点不脱离文档、不移动位置，iframe 100% 不重载
    var pid = "pcu-parked-" + page;
    var other = document.getElementById(pid);
    if (other && other !== root) { try { other.parentNode.removeChild(other); } catch (_) {} }
    root.id = pid;
    root.style.cssText = "position:fixed!important;left:0!important;top:0!important;width:100%!important;height:100%!important;z-index:-1!important;visibility:hidden!important;pointer-events:none!important;overflow:hidden!important";
    if (!PC.tabRoots) PC.tabRoots = { home: null, category: null };
    try {
      var prevRec = PC.tabRoots[page];
      if (prevRec && prevRec.root && prevRec.root !== root) {
        prevRec.root.__alive = false; prevRec.root.__pcuToken = (prevRec.root.__pcuToken || 0) + 1;
        if (prevRec.root.parentNode) prevRec.root.parentNode.removeChild(prevRec.root);
      }
    } catch (_) {}
    var entryObj = (window.Router && Router.current && Router.current.root === root) ? Router.current : (root.__pcuEntryRef || { page: page, params: {}, scroll: root.scrollTop || 0 });
    entryObj.root = root;
    PC.tabRoots[page] = { root: root, entry: entryObj, moduleId: fr.__pcuModuleId || root.__pcuMountedByModule || "" };
    PC.keptPool[page] = PC.tabRoots[page];
    if (window.mainTabs && entryObj.page === page) mainTabs[page] = entryObj;
    return PC.tabRoots[page];
  }

  function parkOtherPcuExcept(keepPage) {
    try {
      var curP = document.getElementById("page");
      if (!curP || curP.classList.contains("pcu-root-active")) return;
      var curRouteRoot = (window.Router && Router.current && Router.current.root) || null;
      // Hide any stray kept-visible roots belonging to other pages
      var allP = document.querySelectorAll(".pcu-root-active");
      for (var i = 0; i < allP.length; i++) {
        var n = allP[i];
        if (n !== curRouteRoot && n.id !== "page") {
          if (n.querySelector("iframe.pcu-frame")) parkPcuRootNode(n);
        }
      }
    } catch (_) {}
  }
  function parkActivePcuRoot() {
    var curP = document.getElementById("page");
    if (curP && curP.classList && curP.classList.contains("pcu-root-active") && curP.querySelector("iframe.pcu-frame")) {
      parkPcuRootNode(curP);
    }
  }

  function purgePcuRoots(keepMids) {
    // Only remove PCU roots whose module is EXPLICITLY known and NOT in keepMids.
    // Never purge when candidate info is empty/ambiguous -> prevents accidental destruction during switch transitions.
    if (!PC.tabRoots) PC.tabRoots = { home: null, category: null };
    var allow = {};
    if (Array.isArray(keepMids)) keepMids.forEach(function (m) { if (m) allow[m] = true; });
    else if (keepMids) allow[String(keepMids)] = true;
    var allowKeys = Object.keys(allow);
    if (!allowKeys.length) return; // Never wipe everything blindly
    function midOf(r) {
      if (!r) return "";
      var fr = r.querySelector ? r.querySelector("iframe.pcu-frame") : null;
      return (fr && fr.__pcuModuleId) || r.__pcuMountedByModule || "";
    }
    for (var k in PC.tabRoots) {
      var rec = PC.tabRoots[k];
      if (!rec || !rec.root) continue;
      var rmid = rec.moduleId || midOf(rec.root);
      if (rmid && !allow[rmid]) {
        // Only remove roots that are NOT currently on screen and have a DIFFERENT module
        var isCur = (window.Router && Router.current && Router.current.root === rec.root);
        if (!isCur) {
          try {
            rec.root.__pcuKeepAlive = false;
            rec.root.__alive = false;
            if (rec.root.parentNode) rec.root.parentNode.removeChild(rec.root);
          } catch (_) {}
          if (window.mainTabs && mainTabs[k] && mainTabs[k].root === rec.root) { try { delete mainTabs[k]; } catch (_) {} }
          PC.tabRoots[k] = null;
          if (PC.keptPool) PC.keptPool[k] = null;
        }
      }
    }
  }

  function findReusablePcuRec(page, curMid) {
    if (!PC.tabRoots) PC.tabRoots = { home: null, category: null };
    var rec = PC.tabRoots[page];
    function valid(r, mid) {
      return !!(r && r.root && r.root.isConnected && r.moduleId === curMid && r.root.querySelector("iframe.pcu-frame"));
    }
    if (valid(rec, curMid)) return rec;
    // 兜底在 DOM 或 mainTabs 中寻找同页且同模块的存活 root（原地复用，不搬动 DOM）
    var byId = document.getElementById("pcu-parked-" + page);
    if (byId && byId.querySelector("iframe.pcu-frame")) {
      var mid0 = (byId.querySelector("iframe.pcu-frame").__pcuModuleId) || byId.__pcuMountedByModule || "";
      if (mid0 === curMid) {
        rec = { root: byId, entry: (window.mainTabs && mainTabs[page]) || { page: page, params: {}, scroll: 0 }, moduleId: mid0 };
        PC.tabRoots[page] = rec;
        return rec;
      }
    }
    var mt = window.mainTabs && mainTabs[page];
    if (mt && mt.root && mt.root.isConnected && mt.root.classList.contains("pcu-root-active")) {
      var frMt = mt.root.querySelector("iframe.pcu-frame");
      if (frMt && frMt.__pcuModuleId === curMid) {
        rec = { root: mt.root, entry: mt, moduleId: curMid };
        PC.tabRoots[page] = rec;
        return rec;
      }
    }
    PC.tabRoots[page] = null;
    return null;
  }

  function activateKeptPcuRoot(self, entry, rec) {
    var kept = rec.root;
    var savedOuterY = (typeof entry.scroll === "number" && entry.scroll > 0) ? entry.scroll : (kept.scrollTop || (rec.entry && rec.entry.scroll) || 0);
    var savedInner = kept.__pcuInnerScrollInfo || (rec.entry && rec.entry.__pcuInnerScrollInfo) || entry.__pcuInnerScrollInfo || null;
    try { if (window.PC !== undefined) {} } catch (_) {}
    // 先把当前另一个可见 PCU root 原地停放（隐藏而不销毁、不移动节点）
    if (!kept.isConnected) {
      // Disconnected roots cannot be revived without reload; bail out to caller's fresh render path
      return null;
    }
    var curPs = document.querySelectorAll('[id="page"]');
    for (var _pi = 0; _pi < curPs.length; _pi++) {
      var curP = curPs[_pi];
      if (!curP || curP === kept) continue;
      if (curP.classList && curP.classList.contains("pcu-root-active") && curP.querySelector("iframe.pcu-frame")) {
        parkPcuRootNode(curP);
      } else {
        // 非插件页（如详情/原生页）正常销毁并释放 #page id
        try { curP.__pcuToken = (curP.__pcuToken || 0) + 1; curP.__alive = false; if (curP.parentNode) curP.parentNode.removeChild(curP); } catch (_) {}
      }
    }
    kept.__pcuEntryRef = entry;
    entry.__pcuKeptRoot = kept;
    entry.root = kept;
    entry.__alive = true;
    kept.__alive = true;
    kept.id = "page";
    kept.classList.remove("pcu-kept-root");
    kept.classList.add("pcu-root-active", "pcu-page-host");
    restoreVisiblePcuStyle(kept);
    kept.__pcuPrevCss = "";
    self.current = entry;
    if (window.mainTabs) mainTabs[entry.page] = entry;
    if (!PC.tabRoots) PC.tabRoots = { home: null, category: null };
    PC.tabRoots[entry.page] = rec;
    rec.entry = entry;
    try {
      if (entry.page !== "player" && window.Player && Player.active) Player.destroy();
      document.body.classList.toggle("player-open", entry.page === "player");
      var tabRoot = { home: 1, category: 1, library: 1, settings: 1, pluginCenter: 1 };
      document.body.classList.toggle("android-subpage", !tabRoot[entry.page]);
      var tb = document.getElementById("tabbar");
      if (tb) {
        var desk = (typeof isDesktop === "function" && isDesktop());
        tb.style.display = (!desk && tabRoot[entry.page]) ? "flex" : (desk && tabRoot[entry.page] ? "" : "none");
      }
    } catch (_) {}
    try { if (window.renderNav) renderNav(entry.page); } catch (_) {}
    PC.applyNavTitles();
    entry.scroll = savedOuterY || 0;
    entry.__pcuInnerScrollInfo = savedInner;
    kept.__pcuEntryRef = entry;
    kept.__pcuTabName = entry.page;
    PC.activeMeta = (rec.stMeta && rec.stMeta.moduleId) ? rec.stMeta : (PC.activeMeta && PC.activeMeta.moduleId === rec.moduleId ? PC.activeMeta : (PC.status && PC.status.enabled && PC.status.moduleId === rec.moduleId ? PC.status : PC.activeMeta));
    PC.applyNavTitles();
    var userTouched = false;
    function markTouch() { userTouched = true; }
    try { kept.addEventListener("touchstart", markTouch, { once: true, passive: true }); } catch (_) {}
    function restorePos() {
      if (userTouched) return;
      try { kept.scrollTop = savedOuterY || 0; } catch (_) {}
      try {
        var fr = kept.querySelector("iframe.pcu-frame");
        if (fr) {
          PC.activeFrame = fr;
          if (savedInner && ((savedInner.winY || 0) > 0 || (savedInner.contY || 0) > 0)) applyFrameInnerScroll(fr, savedInner);
          resizeFrame(fr);
        }
      } catch (_) {}
      updatePcuSourceLabel(kept);
    }
    restorePos();
    requestAnimationFrame(restorePos);
    setTimeout(restorePos, 120);
    try { if (window.WatchTogether) WatchTogether.route(entry); } catch (_) {}
    try { if (window.UiCheckpoint) UiCheckpoint.save(); } catch (_) {}
  }

  PC.tabRoots = PC.tabRoots || { home: null, category: null };
  PC.keptPool = PC.tabRoots;
  function installRouteKeepAlive() {
    if (!window.Router || Router.__pcuKeepAliveWrapped) return;
    Router.__pcuKeepAliveWrapped = true;
    var origRender = Router.render;
    function parkAllVisibleNonTargetPcuRoots(targetRoot) {
      // Park EVERY node currently carrying id="page" (except targetRoot) if it is a PCU root -> frees id without DOM removal
      var pages = document.querySelectorAll('[id="page"]');
      for (var i = 0; i < pages.length; i++) {
        var n = pages[i];
        if (n !== targetRoot && n.querySelector("iframe.pcu-frame")) {
          try { parkPcuRootNode(n); } catch (_) {}
        }
      }
      // Also ensure any other visible .pcu-root-active nodes not in kept-hidden state are parked
      var act = document.querySelectorAll(".pcu-root-active");
      for (var j = 0; j < act.length; j++) {
        var m = act[j];
        if (m !== targetRoot && m.id !== "pcu-parked-home" && m.id !== "pcu-parked-category" && m.querySelector("iframe.pcu-frame") && m.getBoundingClientRect().height > 0) {
          try { parkPcuRootNode(m); } catch (_) {}
        }
      }
    }
    Router.render = function (entry, forward, restore) {
      var self = this;
      if (!entry) return origRender.apply(this, arguments);
      // r53 never-origRender-for-pcu guard
      try {
        var candsR = PC.resolveCandidates();
        var _em = (typeof PC.effectiveMeta === "function") ? PC.effectiveMeta() : null;
        if (candsR.length) {
          if (!_em || candsR.indexOf(_em.moduleId) < 0) _em = (PC.metaCache && PC.metaCache[candsR[0]]) || { moduleId: candsR[0], title: candsR[0], navTitles: { home: "红果短剧", category: "剧场分类" } };
          purgePcuRoots(candsR);
        }

        if (entry.page === "home" || entry.page === "category") {
          var wantPcu = candsR.length > 0 && !(entry.params && entry.params.__forceDefault);
          if (wantPcu) {
            // A) entry.root itself already owns a live matching PCU iframe -> NEVER pass to core.js origRender!
            var ownFr = (entry.root && entry.root.querySelector) ? entry.root.querySelector("iframe.pcu-frame") : null;
            var ownMid = ownFr ? (ownFr.__pcuModuleId || entry.root.__pcuMountedByModule || "") : "";
            if (entry.root && ownFr && (candsR.indexOf(ownMid) >= 0 || !ownMid)) {
              if (entry.root.id === "page" && self.current && self.current.root === entry.root && !entry.root.__pcuKeptHidden) {
                entry.root.__alive = true;
                restoreVisiblePcuStyle(entry.root);
                try { updatePcuSourceLabel(entry.root); pushThemeToFrame(ownFr); resizeFrame(ownFr); } catch (_) {}
                PC.applyNavTitles();
                try { if (window.renderNav) renderNav(entry.page); } catch (_) {}
                if (window.mainTabs) mainTabs[entry.page] = entry;
                PC.tabRoots[entry.page] = { root: entry.root, entry: entry, moduleId: ownMid || candsR[0], stMeta: _em };
                return entry.root;
              }
              activateKeptPcuRoot(self, entry, { root: entry.root, entry: entry, moduleId: ownMid || candsR[0], stMeta: _em });
              return entry.root;
            }
            // B) Reuse pooled/parked root via pure in-place visibility switch
            var findMid = (candsR.indexOf(_em.moduleId) >= 0) ? _em.moduleId : candsR[0];
            var rec = findReusablePcuRec(entry.page, findMid);
            if (rec && rec.root && rec.root !== entry.root) {
              activateKeptPcuRoot(self, entry, rec);
              return rec.root;
            }
            // C) First-time creation for this tab: park current visible PCU root(s) first so core.js CANNOT replaceChild them
            parkAllVisibleNonTargetPcuRoots(null);
            if (entry.root) {
              try { if (entry.root.parentNode && entry.root.querySelector && !entry.root.querySelector("iframe.pcu-frame")) entry.root.parentNode.removeChild(entry.root); } catch (_) {}
              delete entry.root;
            }
            var rNew = origRender.call(this, entry, forward, false);
            if (entry.root) {
              entry.root.__pcuTabName = entry.page;
              entry.root.__pcuEntryRef = entry;
              if (entry.root.querySelector("iframe.pcu-frame")) {
                var mNow = entry.root.__pcuMountedByModule || findMid;
                PC.tabRoots[entry.page] = { root: entry.root, entry: entry, moduleId: mNow, stMeta: _em };
                PC.keptPool[entry.page] = PC.tabRoots[entry.page];
              }
              if (window.mainTabs) mainTabs[entry.page] = entry;
            }
            return rNew;
          } else {
            // Native view requested: park ALL visible PCU roots first, then render native root cleanly
            parkAllVisibleNonTargetPcuRoots(null);
            if (entry.root && (entry.root.querySelector("iframe.pcu-frame") || (entry.root.classList && entry.root.classList.contains("pcu-root-active")))) {
              // Never let entry.root point to a PCU root when rendering native
              if (entry.root.id === "page" || !entry.root.id) { try { entry.root.id = "pcu-parked-other-" + Date.now(); } catch (_) {} }
              delete entry.root;
            }
            // Clean mainTabs stale PCU reference so switchMainTab won't treat old PCU entry as native cache
            var oldMt = (window.mainTabs && mainTabs[entry.page]) || null;
            if (oldMt && oldMt.root && oldMt.root.querySelector("iframe.pcu-frame")) { try { delete mainTabs[entry.page]; } catch (_) {} }
            // If entry itself was from mainTabs with PCU root, create a fresh plain entry object for Router
            var useEntry = (entry.root && entry.root.querySelector("iframe.pcu-frame")) ? { page: entry.page, params: entry.params || {}, scroll: 0 } : entry;
            var rNat = origRender.call(this, useEntry, forward, !!restore);
            if (window.mainTabs && useEntry.root && !useEntry.root.querySelector("iframe.pcu-frame")) mainTabs[useEntry.page] = useEntry;
            return rNat;
          }
        }
        // Non-home/category pages (detail/search/player/etc.):
        // Park ALL visible PCU roots BEFORE origRender so core.js replaceChild never removes an iframe root!
        parkAllVisibleNonTargetPcuRoots(null);
        return origRender.apply(this, arguments);
      } catch (e) {
        console.warn("[PCU] Router.render guard error, fallback orig", e);
        return origRender.apply(this, arguments);
      }
    };
  }

  function handlePcuBackReply(d) {
    if (__pcuBackPending && d.reqId === __pcuBackPending.reqId) {
      var p = __pcuBackPending;
      clearTimeout(p.timer);
      __pcuBackPending = null;
      if (!d.handled) {
        if (typeof p.nextFn === "function") { try { p.nextFn(); } catch (_) {} }
        else if (typeof handleBack === "function") { handleBack._skipPcu = true; try { handleBack(); } finally { handleBack._skipPcu = false; } }
      }
    }
  }

  function setFrameHtml(frame, html) {
    try {
      if ("srcdoc" in frame) { frame.srcdoc = html; return; }
    } catch (_) {}
    try {
      if (frame.__pcuBlobUrl && window.URL && URL.revokeObjectURL) { try { URL.revokeObjectURL(frame.__pcuBlobUrl); } catch (_) {} }
      var blob = new Blob([html], { type: "text/html;charset=utf-8" });
      if (window.URL && URL.createObjectURL) { var u = URL.createObjectURL(blob); frame.__pcuBlobUrl = u; frame.src = u; return; }
    } catch (_) {}
    try {
      var doc = frame.contentDocument || (frame.contentWindow && frame.contentWindow.document);
      if (doc) { doc.open(); doc.write(html); doc.close(); }
    } catch (_) {}
  }
  function renderPluginUi(root, st, tabName, prefetchedHtml) {
    root.__pcuToken = (root.__pcuToken || 0) + 1;
    var token = root.__pcuToken;
    root.__pcuLoadingMid = "";
    ensurePcuCss();
    root.__pcuNeedsReload = true;
    root.__pcuMountedByModule = st.moduleId || "";
    root.__pcuTabName = tabName;
    root.classList.add("pcu-root-active", "pcu-page-host");
    root.style.width = "100%";
    root.style.maxWidth = "none";
    try {
      var _phs = root.querySelectorAll('[data-pcu-placeholder]');
      for (var _i = 0; _i < _phs.length; _i++) { if (_phs[_i].parentNode) _phs[_i].parentNode.removeChild(_phs[_i]); }
      var _parkedLeftover = root.querySelectorAll('.pcu-frame-park, [data-pcu-park]');
      for (var _j = 0; _j < _parkedLeftover.length; _j++) { if (_parkedLeftover[_j].querySelector('iframe.pcu-frame') == null && _parkedLeftover[_j].parentNode) _parkedLeftover[_j].parentNode.removeChild(_parkedLeftover[_j]); }
    } catch (_) {}
    root.__pcuIsParked = false;
    root.__pcuKeptHidden = false;
    bindRootResume(root, tabName);
    var inner = getInnerHost(root, true);
    inner.innerHTML = "";
    try { if (root.firstElementChild !== inner && inner.parentNode === root) root.insertBefore(inner, root.firstChild); } catch (_) {}
    try { var _phx = root.querySelectorAll('[data-pcu-placeholder]'); for (var _pi2 = 0; _pi2 < _phx.length; _pi2++) { if (_phx[_pi2].parentNode) _phx[_pi2].parentNode.removeChild(_phx[_pi2]); } } catch (_) {}
    inner.appendChild(buildNativeTopbar(st, root));
    updatePcuSourceLabel(root);
    var wrap = document.createElement("div");
    wrap.className = "pcu-frame-wrap";
    wrap.style.cssText = "position:relative;width:100%;max-width:none;overflow:hidden;background:transparent";
    var frame = document.createElement("iframe");
    frame.__pcuLastTab = tabName;
    frame.className = "pcu-frame";
    frame.__pcuModuleId = st.moduleId || "";
    frame.setAttribute("allow", "autoplay; fullscreen");
    frame.setAttribute("tabindex", "0");
    frame.style.cssText = "display:block;width:100%;max-width:none;height:560px;border:0;background:transparent";
    wrap.appendChild(frame);
    inner.appendChild(wrap);
    PC.activeFrame = frame;
    PC.activeModuleId = st.moduleId || "";
    PC.frames.push(frame);
    try {
      PC.tabRoots = PC.tabRoots || { home: null, category: null };
      var prevR = PC.tabRoots[tabName];
      if (!prevR || prevR.root === root) {
        PC.tabRoots[tabName] = { root: root, entry: (window.Router && Router.current && Router.current.root === root) ? Router.current : (root.__pcuEntryRef || { page: tabName, params: {}, scroll: 0 }), moduleId: st.moduleId || "", stMeta: st };
        if (window.mainTabs && Router.current && Router.current.root === root) mainTabs[tabName] = Router.current;
      }
    } catch (_) {}
    try { PC.tvInFrame = false; PC.applyTvFocusRingVisibility && PC.applyTvFocusRingVisibility(true); } catch (_) {}

    function applyHtml(html) {
      PC.htmlCache[st.moduleId] = html;
      var headInject = buildThemeStyleTag() + buildBridgeScript(st, tabName);
      var full = injectScript(html, headInject);
      frame.onload = function () {
        pushThemeToFrame(frame);
        setTimeout(function () { resizeFrame(frame); }, 80);
        setTimeout(function () { resizeFrame(frame); }, 400);
        setTimeout(function () { pushThemeToFrame(frame); }, 500);
      };
      setFrameHtml(frame, full);
      pushThemeToFrameSoon(frame);
      resizeFrame(frame);
    }

    if (prefetchedHtml && String(prefetchedHtml).length >= 200) {
      applyHtml(String(prefetchedHtml));
      return;
    }
    bridgeCall("pluginCustomUi.html", { id: st.moduleId }, 15000).then(function (r) {
      if (root.__pcuToken !== token || !frame.isConnected) return;
      var html = (r && r.html) || "";
      if (!html || html.length < 200) {
        handlePcuHtmlFail(root, st, tabName, wrap);
        return;
      }
      root.__pcuHtmlRetries = 0;
      applyHtml(html);
    }, function (e) {
      if (root.__pcuToken !== token || !root.isConnected) return;
      handlePcuHtmlFail(root, st, tabName, wrap);
    });
  }
  function handlePcuHtmlFail(root, st, tabName, wrap) {
    // r52: 临时拉取 HTML 失败绝不修改全局 PC.status（避免导航栏被打回默认且永久停留在原生页）
    PC.applyNavTitles();
    var tries = root.__pcuHtmlRetries || 0;
    root.__pcuHtmlRetries = tries + 1;
    if (tries < 2) {
      wrap.innerHTML = '<div style="padding:60px 24px;text-align:center;color:var(--text2,#888)">正在连接插件界面…</div>';
      setTimeout(function () {
        if (!root.isConnected || !root.classList.contains("pcu-root-active")) return;
        if (root.__pcuMountedByModule === st.moduleId) renderPluginUi(root, st, tabName);
      }, 900 + tries * 800);
      return;
    }
    wrap.innerHTML = '<div style="padding:56px 24px;text-align:center;color:var(--text2,#888)">' +
      '<div style="margin-bottom:16px">插件界面加载失败，请检查插件运行服务后重试</div>' +
      '<button type="button" class="btn btn-primary pcu-retry-btn" style="margin:0 8px;padding:9px 22px;border-radius:22px;cursor:pointer">重新加载</button>' +
      '<button type="button" class="btn pcu-native-btn" style="margin:0 8px;padding:9px 22px;border-radius:22px;cursor:pointer">本次看默认页</button></div>';
    var rb = wrap.querySelector(".pcu-retry-btn");
    if (rb) rb.onclick = function () { root.__pcuHtmlRetries = 0; renderPluginUi(root, st, tabName); };
    var nb = wrap.querySelector(".pcu-native-btn");
    if (nb) nb.onclick = function () {
      root.__pcuLocalDefault = true;
      root.classList.remove("pcu-root-active");
      if (PC.tabRoots) { for (var k in PC.tabRoots) { if (PC.tabRoots[k] && PC.tabRoots[k].root === root) PC.tabRoots[k] = null; } }
      restoreDefaultInRoot(root, tabName, true);
    };
  }

  function toastSafe(msg) { try { if (typeof toast === "function") toast(msg); } catch (_) {} }

  /* ---------------- 全局消息桥（只注册一次） ---------------- */
  function bindMessageBridge() {
    if (PC._bound) return;
    PC._bound = true;
    window.addEventListener("message", function (e) {
      var d = e.data;
      if (!d || d.__ymPcu !== true) return;
      // find the frame matching sender
      var frame = null;
      for (var i = PC.frames.length - 1; i >= 0; i--) {
        var f = PC.frames[i];
        if (!f || !f.isConnected) { PC.frames.splice(i, 1); continue; }
        try { if (f.contentWindow === e.source) { frame = f; break; } } catch (_) {}
      }
      if (!frame) return;
      var st = PC.status || {};
      function reply(payload) {
        try { frame.contentWindow.postMessage(Object.assign({ __ymPcuResp: true }, payload), "*"); } catch (_) {}
      }
      if (d.type === "ready") { pushThemeToFrame(frame); return; }
      if (d.type === "backHandled") { handlePcuBackReply(d); return; }
      if (d.type === "invoke") {
        if (d.fn === "__ymProxyImg") {
          var args0 = d.args || [];
          bridgeCall("pluginCustomUi.proxyImg", { url: String(args0[0] || ""), referer: String(args0[1] || "") }, 8000)
            .then(function (u) { reply({ callId: d.callId, ok: true, data: u }); }, function (er) { reply({ callId: d.callId, ok: false, error: (er && er.message) || String(er) }); });
          return;
        }
        bridgeCall("pluginCustomUi.call", { id: (frame.__pcuModuleId || (frame.parentElement && frame.parentElement.__pcuModuleId) || st.moduleId || PC.activeModuleId), fn: d.fn, args: d.args || [] }, 28000)
          .then(function (data) { reply({ callId: d.callId, ok: true, data: data }); }, function (err) { reply({ callId: d.callId, ok: false, error: (err && err.message) || String(err) }); });
      } else if (d.type === "asset") {
        bridgeCall("pluginCustomUi.asset", { id: (frame.__pcuModuleId || (frame.parentElement && frame.parentElement.__pcuModuleId) || st.moduleId || PC.activeModuleId), path: d.path }, 20000)
          .then(function (data) {
            var val = (data && typeof data.dataUri === "string") ? data.dataUri : (typeof data === "string" ? data : "");
            reply({ callId: d.callId, ok: true, data: val });
          }, function (err) { reply({ callId: d.callId, ok: false, error: (err && err.message) || String(err) }); });
      } else if (d.type === "openDetail") {
        var handled = false;
        try { handled = PC.openItem(d.item || {}, st); } catch (_) { handled = false; }
        if (!handled) {
          // 其他软件未适配类型 → 回传插件自带详情/阅读/播放页
          try { frame.contentWindow.postMessage({ type: "ymPluginDetail", item: d.item || {} }, "*"); } catch (_) {}
        }
      } else if (d.type === "toast") {
        try { toast(String(d.text || "")); } catch (_) {}
      } else if (d.type === "switchTab") {
        try {
          PC.tvInFrame = false;
          PC.applyTvFocusRingVisibility && PC.applyTvFocusRingVisibility(true);
          if (typeof switchMainTab === "function") switchMainTab(d.tab || "home");
        } catch (_) {}
      } else if (d.type === "tvKeyAck") {
        try {
          if (d.moved === false && d.exitUp && PC.tvInFrame) PC.exitTvFrameFocus(true);
        } catch (_) {}
      }
    });
  }

  /* ---------------- 包装 Pages.home / Pages.category（放在所有业务脚本之后） ---------------- */
  function installPrewarmWrapper() {
    try {
      if (typeof window.prewarmDiscover === "function" && !window.prewarmDiscover.__pcuWrapped) {
        window.__pcuPrewarmNative = window.prewarmDiscover;
        var wp = function () {
          if (PC.status && PC.status.enabled) return;
          if (window.PluginCustomUI) {
            if (!PC.status || !PC.loadedAt) { PC.refresh(false).then(function (st) { if (st && !st.enabled) { try { window.__pcuPrewarmNative(); } catch (_) {} } }); return; }
          }
          return window.__pcuPrewarmNative.apply(this, arguments);
        };
        wp.__pcuWrapped = true;
        window.prewarmDiscover = wp;
      }
    } catch (_) {}
  }
  function installWrappers() {
    installPrewarmWrapper();
    if (typeof Pages === "undefined") return;
    if (typeof Pages.home === "function" && !Pages.home.__pcuWrapped) {
      PC._origHome = Pages.home;
      Pages.home = wrapFn(Pages.home, "home");
    }
    if (typeof Pages.category === "function" && !Pages.category.__pcuWrapped) {
      PC._origCategory = Pages.category;
      Pages.category = wrapFn(Pages.category, "category");
    }
  }
  PC.mountFirstAvailable = function (root, cands, tabName, myToken, origFn, origArgs) {
    root.__pcuLoadingMid = cands[0] || "";
    var idx = 0;
    function next() {
      if (!root.isConnected || root.__pcuToken !== myToken) return;
      if (idx >= cands.length) {
        root.__pcuLoadingMid = "";
        PC.activeMeta = null;
        if (PC.status && PC.status.moduleId && cands.indexOf(PC.status.moduleId) >= 0 && PC.status.currentSource === Settings.get("currentSource", "") && !PC.status._degraded) {
          // keep status only if it still agrees with candidates (none do)
        }
        if (PC.status && PC.status.enabled) PC.status = Object.assign({}, PC.status, { enabled: false, _degraded: true });
        PC.applyNavTitles();
        root.innerHTML = "";
        root.classList.remove("pcu-root-active", "pcu-page-host");
        root.__pcuMountedByModule = "";
        root.__pcuNeedsReload = false;
        try { origFn.apply(null, origArgs); } catch (e) { try { restoreDefaultInRoot(root, tabName, true); } catch (_) {} }
        return;
      }
      var mid = cands[idx++];
      var metaP = PC.prefetchModuleMeta(mid).catch(function () { return null; });
      var htmlP = PC.htmlCache[mid] ? Promise.resolve({ html: PC.htmlCache[mid], title: "" }) : bridgeCall("pluginCustomUi.html", { id: mid }, 15000);
      Promise.all([htmlP, metaP]).then(function (res) {
        if (!root.isConnected || root.__pcuToken !== myToken) return;
        var html = (res[0] && res[0].html) || "";
        if (!html || html.length < 200) { next(); return; }
        PC.htmlCache[mid] = html;
        var info = (res[1] && typeof res[1] === "object" && res[1].enabled !== false) ? res[1] : null;
        var mObj = (PC.modMap && PC.modMap[mid]) || {};
        var title = (info && info.title) || (res[0] && res[0].title) || mObj.displayName || mObj.name || "插件";
        var nt = (info && info.navTitles) || (mObj.customUi && mObj.customUi.navTitles) || null;
        var stLike = {
          enabled: true,
          moduleId: mid,
          title: title,
          entry: (info && info.entry) || "ui/index.html",
          navTitles: {
            home: (nt && nt.home) || title,
            category: (nt && nt.category) || "分类"
          },
          badge: "UI 布局",
          themeAdaptive: info ? info.themeAdaptive !== false : true,
          contentType: (info && info.contentType) || "video",
          bizType: (info && info.bizType) || "视频",
          type: (info && info.type) || "视频",
          detailRoute: (info && info.detailRoute) || "software",
          currentSource: Settings.get("currentSource", ""),
          activeModuleId: mid
        };
        root.__pcuLoadingMid = "";
        PC.status = stLike;
        PC.activeMeta = stLike;
        PC.loadedAt = Date.now();
        PC.applyNavTitles();
        renderPluginUi(root, stLike, tabName, html);
        try { if (window.mainTabs && window.Router && Router.current && Router.current.root === root) mainTabs[tabName] = Router.current; } catch (_) {}
        try { PC.tabRoots[tabName] = { root: root, entry: (window.Router && Router.current) || { page: tabName, params: {} }, moduleId: mid, stMeta: stLike }; } catch (_) {}
      }, function () { next(); });
    }
    next();
  };

  PC.rerenderCurrentTab = function () {
    try {
      if (!window.Router || !Router.current) return;
      var cur = Router.current;
      if (cur.page !== "home" && cur.page !== "category") return;
      var entry = { page: cur.page, params: Object.assign({}, cur.params || {}), scroll: 0 };
      try { if (window.mainTabs) delete mainTabs[cur.page]; } catch (_) {}
      try { if (Array.isArray(Router.stack)) Router.stack = [entry]; } catch (_) {}
      Router.render(entry, false, false);
    } catch (e) { console.warn("[PCU] rerenderCurrentTab failed", e); }
  };

  PC.reconcileCurrentPage = function () {
    clearTimeout(PC._reconcileTimer);
    PC._reconcileTimer = setTimeout(function () {
      try {
        var cur = (window.Router && Router.current) ? Router.current : null;
        PC.applyNavTitles();
        if (!cur || (cur.page !== "home" && cur.page !== "category")) return;
        if (cur.params && cur.params.__forceDefault) return;
        var root = cur.root;
        if (!root || !root.isConnected) return;
        var cands = PC.resolveCandidates();
        if (cands.length) {
          var loadingMid = root.__pcuLoadingMid || "";
          if (loadingMid && cands.indexOf(loadingMid) >= 0) return; // already fetching the right plugin UI
          if (root.id === "page" && root.__pcuTabName === (Router.current && Router.current.page) && getComputedStyle(root).visibility === "hidden") {
            try { root.style.removeProperty("visibility"); root.style.setProperty("visibility", "visible", "important"); root.style.removeProperty("z-index"); } catch (_) {}
          }
          var mountedMid = root.__pcuMountedByModule || "";
          if (root.classList.contains("pcu-root-active") && root.querySelector("iframe.pcu-frame")) {
            if (cands.indexOf(mountedMid) >= 0) return; // healthy and showing a valid candidate; never reload
          }
          // Current DOM is native or wrong module -> render PCU into a fresh page root cleanly
          PC.rerenderCurrentTab();
        } else {
          if (root.classList.contains("pcu-root-active") || root.querySelector("iframe.pcu-frame")) {
            PC.activeMeta = null;
            PC.applyNavTitles();
            PC.rerenderCurrentTab();
          }
        }
      } catch (e) { console.warn("[PCU] reconcile failed", e); }
    }, 40);
  };

  function wrapFn(origFn, tabName) {
    var w = function (root, params) {
      if (params && params.__forceDefault) {
        root.__pcuNeedsReload = false;
        root.__pcuLoadingMid = "";
        root.__pcuMountedByModule = "";
        root.classList.remove("pcu-root-active", "pcu-page-host");
        var ih0 = getInnerHost(root, false);
        if (ih0 && ih0.parentNode) ih0.parentNode.removeChild(ih0);
        return origFn.apply(this, arguments);
      }
      root.__pcuTabName = tabName;
      var origArgs = arguments;
      var myToken = (root.__pcuToken || 0) + 1;
      root.__pcuToken = myToken;
      var cands = PC.resolveCandidates();

      if (cands.length) {
        var mid0 = cands[0];
        // If root already has matching iframe alive, reuse it directly without any reload
        var exIf = root.querySelector("iframe.pcu-frame");
        if (exIf && exIf.__pcuModuleId === mid0 && root.__pcuMountedByModule === mid0 && (!exIf.__pcuLastTab || exIf.__pcuLastTab === tabName) && root.classList.contains("pcu-root-active")) {
          PC.activeFrame = exIf;
          var ihw = getInnerHost(root, true);
          if (!ihw.querySelector(".pcu-native-topbar")) ihw.insertBefore(buildNativeTopbar(PC.activeMeta || PC.status || { moduleId: mid0 }, root), ihw.firstChild);
          updatePcuSourceLabel(root);
          pushThemeToFrame(exIf);
          setTimeout(function () { resizeFrame(exIf); }, 30);
          return;
        }
        // Quick path when meta and html already verified & cached: render synchronously, zero native flash
        var knownMeta = (PC.metaCache && PC.metaCache[mid0]) || (PC.activeMeta && PC.activeMeta.moduleId === mid0 ? PC.activeMeta : null) || (PC.status && PC.status.enabled && PC.status.moduleId === mid0 ? PC.status : null);
        if (knownMeta && PC.htmlCache[mid0]) {
          var stQuick = Object.assign({}, knownMeta, {
            enabled: true,
            moduleId: mid0,
            navTitles: (knownMeta.navTitles && knownMeta.navTitles.home) ? knownMeta.navTitles : { home: knownMeta.title || mid0, category: "分类" }
          });
          PC.status = stQuick; PC.activeMeta = stQuick;
          PC.applyNavTitles();
          renderPluginUi(root, stQuick, tabName, PC.htmlCache[mid0]);
          return;
        }
        root.__pcuNeedsReload = true;
        root.classList.remove("pcu-root-active");
        root.__pcuLoadingMid = mid0;
        root.innerHTML = '<div data-pcu-placeholder="1" style="padding:56px 20px;text-align:center;color:var(--text3,#8a8f98);font-size:14px">正在加载内容…</div>';
        PC.loadMods(true).then(function () {
          if (!root.isConnected || root.__pcuToken !== myToken) return;
          var refreshed = PC.resolveCandidates();
          var useCands = refreshed.length ? refreshed : cands;
          PC.mountFirstAvailable(root, useCands, tabName, myToken, origFn, origArgs);
        });
        return;
      }

      // No local candidate yet; if we never fetched backend status (or status degraded), verify once via backend status
      if (!PC.status || PC.status._degraded) {
        root.__pcuLoadingMid = "__status__";
        root.innerHTML = '<div data-pcu-placeholder="1" style="padding:56px 20px;text-align:center;color:var(--text3,#8a8f98);font-size:14px">正在加载内容…</div>';
        PC.refresh(true).then(function (st) {
          if (!root.isConnected || root.__pcuToken !== myToken) return;
          root.__pcuLoadingMid = "";
          var c2 = PC.resolveCandidates();
          if (c2.length) { PC.mountFirstAvailable(root, c2, tabName, myToken, origFn, origArgs); return; }
          restoreDefaultInRoot(root, tabName, true);
        }, function () {
          if (root.isConnected && root.__pcuToken === myToken) { root.__pcuLoadingMid = ""; restoreDefaultInRoot(root, tabName, true); }
        });
        return;
      }

      root.__pcuNeedsReload = false;
      root.__pcuLoadingMid = "";
      root.__pcuMountedByModule = "";
      root.classList.remove("pcu-root-active", "pcu-page-host");
      var ih1 = getInnerHost(root, false);
      if (ih1 && ih1.parentNode) ih1.parentNode.removeChild(ih1);
      return origFn.apply(this, arguments);
    };
    w.__pcuWrapped = true;
    return w;
  }

  /* r53 pcu cache & switch guard */
  function installMainTabSwitchGuard() {
    try {
      if (typeof window.switchMainTab !== "function" || window.switchMainTab.__pcuGuardWrapped) return;
      var origSwitch = window.switchMainTab;
      var wrapped = function (page, returning) {
        try {
          if (page === "home" || page === "category") {
            var cands = PC.resolveCandidates();
            var mt = window.mainTabs || {};
            var me = mt[page];
            if (cands.length) {
              if (me && me.root) {
                var fr = me.root.querySelector && me.root.querySelector("iframe.pcu-frame");
                var okMid = fr && cands.indexOf(fr.__pcuModuleId || me.root.__pcuMountedByModule) >= 0;
                if (!okMid) {
                  // Non-PCU cached root: do not let switchMainTab retain/revive it
                  try { me.root.__alive = false; } catch (_) {}
                  if (mt[page] === me) { try { delete mt[page]; } catch (_) {} }
                }
              }
              // Also clean Router.stack entries for this page holding plain native roots
              if (window.Router && Array.isArray(Router.stack)) {
                Router.stack.forEach(function (e) {
                  if (e && e.page === page && e !== Router.current && e.root) {
                    var efr = e.root.querySelector && e.root.querySelector("iframe.pcu-frame");
                    var eok = efr && cands.indexOf(efr.__pcuModuleId || e.root.__pcuMountedByModule) >= 0;
                    if (!eok) { try { e.root.__alive = false; e.root = null; } catch (_) {} }
                  }
                });
              }
            } else if (me && me.root && me.root.classList && me.root.classList.contains("pcu-root-active")) {
              if (mt[page] === me) { try { delete mt[page]; } catch (_) {} }
            }
          }
        } catch (_) {}
        var rSw = origSwitch.apply(this, arguments);
        try {
          if (window.mainTabs && (page === "home" || page === "category") && Router.current && Router.current.page === page) {
            mainTabs[page] = Router.current;
          }
        } catch (_) {}
        return rSw;
      };
      wrapped.__pcuGuardWrapped = true;
      window.switchMainTab = wrapped;
    } catch (_) {}
  }

  PC.safeSwitchSource = function (target, opts) {
    try {
      var targetId = (typeof target === "string" || typeof target === "number") ? String(target) : String((target && (target.id || target.source || target.sourceId)) || "");
      if (!targetId) return;
      opts = opts || {};
      var mObj = (typeof target === "object" && target) ? target : ((PC.modMap && PC.modMap[targetId]) || null);
      var isPlg = !!(opts.isPlugin || (mObj && (mObj.pluginManaged || mObj.customUi || mObj.bridgeManaged || mObj.youmuExclusive)) || PC.hasUiSource(targetId));
      window.__ymLastSwitchCallAt = Date.now();
      try { if (window.closeAllYmv3ForRoute) window.closeAllYmv3ForRoute(); } catch (_) {}
      try {
        if (window.Overlays && Array.isArray(Overlays) && Overlays.length) {
          Overlays.slice().reverse().forEach(function (fn) { try { fn(); } catch (_) {} });
          Overlays.length = 0;
        }
      } catch (_) {}
      try { Settings.data.currentSource = targetId; Settings.data.activePluginId = isPlg ? (opts.moduleId || targetId) : ""; } catch (_) {}
      if (typeof window.switchSourceClean === "function") {
        try { window.switchSourceClean(targetId, { isPlugin: isPlg }); } catch (_) {}
      } else {
        try { Settings.set("currentSource", targetId); Settings.set("activePluginId", isPlg ? (opts.moduleId || targetId) : ""); } catch (_) {}
      }
      try { PC.markSourceChanged(targetId, isPlg); } catch (_) {}
      try { if (window.mainTabs) { delete mainTabs.home; if (isPlg) delete mainTabs.category; } } catch (_) {}
      try { Router.reset("home", { source: targetId }); } catch (_) { try { Router.render({ page: "home", params: { source: targetId } }, false, false); } catch (__) {} }
      bridgeCall("modules.enable", { id: targetId, enabled: true }, 6000).catch(function () {});
    } catch (e) { console.warn("[PCU] safeSwitchSource failed", e); }
  };
  function ensureSwitchBridgeAvailable() {
    try {
      if (typeof window.__switchHomeSource !== "function") {
        window.__switchHomeSource = function (t, o) { return PC.safeSwitchSource(t, o); };
      }
    } catch (_) {}
  }

  /* ---------------- TV 遥控器穿透操作插件 iframe 焦点桥 ---------------- */
  PC.applyTvFocusRingVisibility = function (show) {
    try {
      var ring = document.getElementById("tv-focus-ring");
      if (ring) { if (show) ring.style.removeProperty("display"); else ring.style.setProperty("display", "none", "important"); }
    } catch (_) {}
  };
  PC.enterTvFrameFocus = function () {
    try {
      if (!PC.isTvPcuPage()) return;
      var fr = document.querySelector("#page iframe.pcu-frame");
      if (!fr || !fr.contentWindow) return;
      PC.tvInFrame = true;
      PC.applyTvFocusRingVisibility(false);
      if (window.TV && TV.focus) { try { TV.focus.classList.remove("tv-focus"); } catch (_) {} TV.focus = null; }
      try { fr.focus(); } catch (_) {}
      try { fr.contentWindow.focus(); } catch (_) {}
      fr.contentWindow.postMessage({ __ymPcuTvKey: true, key: "focusIn" }, "*");
    } catch (_) {}
  };
  PC.exitTvFrameFocus = function (toTop) {
    try {
      PC.tvInFrame = false;
      PC.applyTvFocusRingVisibility(true);
      var fr = document.querySelector("#page iframe.pcu-frame");
      if (fr && fr.contentWindow) { try { fr.contentWindow.postMessage({ __ymPcuTvKey: true, key: "focusOut" }, "*"); } catch (_) {} }
      if (window.TV) {
        TV.userNav = false;
        if (toTop && typeof TV.focusFirst === "function") TV.focusFirst("#tv-topbar .tv-nav-item.active");
        else if (typeof TV.reconcile === "function") setTimeout(function () { try { TV.reconcile(); } catch (_) {} }, 40);
      }
    } catch (_) {}
  };
  PC.isTvPcuPage = function () {
    try {
      if (!window.TV || typeof window.__tvKey !== "function") return false;
      var cur = window.Router && Router.current;
      if (!cur || (cur.page !== "home" && cur.page !== "category")) return false;
      var fr = document.querySelector("#page iframe.pcu-frame");
      return !!(fr && fr.isConnected);
    } catch (_) { return false; }
  };
  function wrapTvKeyForPcu() {
    try {
      if (typeof window.__tvKey !== "function" || window.__tvKey.__pcuTvWrapped) return;
      var origTvKey = window.__tvKey;
      var wrapped = function (name, repeat) {
        try {
          if (PC.isTvPcuPage()) {
            if (PC.tvInFrame) {
              var fr = document.querySelector("#page iframe.pcu-frame");
              if (fr && fr.contentWindow) {
                if (name === "back") {
                  PC.exitTvFrameFocus(false);
                  return origTvKey.apply(this, arguments);
                }
                if (name === "up" || name === "down" || name === "left" || name === "right" || name === "ok") {
                  fr.contentWindow.postMessage({ __ymPcuTvKey: true, key: name }, "*");
                  return;
                }
                if (name === "enterText" || name === "submitText") {
                  fr.contentWindow.postMessage({ __ymPcuTvKey: true, key: "submitText" }, "*");
                  return;
                }
              }
            } else if (name === "down") {
              var tf = window.TV && TV.focus;
              if (!tf || (tf.closest && (tf.closest("#tv-topbar") || tf.closest(".pcu-native-topbar") || tf.classList.contains("pcu-frame")))) {
                PC.enterTvFrameFocus();
                return;
              }
            } else if (name === "ok") {
              var tf2 = window.TV && TV.focus;
              if (tf2 && tf2.tagName === "IFRAME" && tf2.classList.contains("pcu-frame")) {
                PC.enterTvFrameFocus();
                return;
              }
            }
          } else if (PC.tvInFrame) {
            PC.tvInFrame = false;
            PC.applyTvFocusRingVisibility(true);
          }
        } catch (e) {}
        return origTvKey.apply(this, arguments);
      };
      wrapped.__pcuTvWrapped = true;
      window.__tvKey = wrapped;
    } catch (_) {}
  }

  /* ---------------- 启动初始化与状态同步 ---------------- */
  bindMessageBridge();
  bindThemeWatcher();
  installWrappers();
  try { installMainTabSwitchGuard(); ensureSwitchBridgeAvailable(); } catch (_) {}
  installRouteKeepAlive();
  setTimeout(installRouteKeepAlive, 300);
  setTimeout(function () { installWrappers(); try { installMainTabSwitchGuard(); ensureSwitchBridgeAvailable(); } catch (_) {} }, 350);
  setTimeout(function () { installWrappers(); try { installMainTabSwitchGuard(); ensureSwitchBridgeAvailable(); } catch (_) {} }, 1200);
  [2000, 3500, 6000, 10000].forEach(function (dly) {
    setTimeout(function () { try { installWrappers(); installMainTabSwitchGuard(); ensureSwitchBridgeAvailable(); } catch (_) {} }, dly);
  });
  PC.applyNavTitles();

  // TV 顶栏每次重绘同步一次自定义标题（仅改文本，不触碰焦点与事件绑定）
  try {
    var tb = document.getElementById("tv-topbar");
    if (tb && window.MutationObserver) {
      var mo = new MutationObserver(function () { PC.applyNavTitles(); });
      mo.observe(tb, { childList: true, subtree: true });
    }
  } catch (_) {}

  // 事件驱动刷新：插件安装/启用/切源/设置变化后刷新自定义 UI 状态
  if (typeof Events !== "undefined" && Events.on) {
    ["pluginInstalled", "pluginUpdatedList", "pluginActivated", "sourceChanged"].forEach(function (ev) {
      Events.on(ev, function () {
        clearTimeout(PC._evRefreshTimer);
        PC._evRefreshTimer = setTimeout(function () { PC.loadMods(true).then(function () { PC.refresh(true); }); }, 120);
      });
    });
  }
  // 周期轻量对齐：只同步状态，由 reconcileCurrentPage 保证已正确显示时绝不重载、不跳动
  setInterval(function () {
    try {
      var page = (typeof Router !== "undefined" && Router.current) ? Router.current.page : "";
      if (page === "home" || page === "category") { PC.loadMods(false); PC.refresh(false); }
      else { PC.applyNavTitles(); if (PC.tvInFrame) { PC.tvInFrame = false; PC.applyTvFocusRingVisibility(true); } }
    } catch (_) {}
  }, 10000);
  try { PC.loadMods(true); } catch (_) {}
  wrapTvKeyForPcu();
  setTimeout(wrapTvKeyForPcu, 100);
  setTimeout(wrapTvKeyForPcu, 500);
  setTimeout(wrapTvKeyForPcu, 1500);
  setTimeout(function () { PC.loadMods(true).then(function () { if (!PC.activeMeta) PC.reconcileCurrentPage(); }); }, 2500);

  // 首次预取，使软件启动进入首页时快速判定
  setTimeout(function () { PC.refresh(true); }, 60);

  window.PluginCustomUI = PC;
})();
