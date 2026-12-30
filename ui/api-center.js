/* UMExpandAPI runtime + API Center page (search, inspect code, run, single/multi/all export) */
(function () {
  "use strict";
  var registry = window.UM_API_REGISTRY || { categories: [], items: [] };
  var impls = window.UM_API_IMPLS || {};
  var compiled = {};

  function applyNavPrefs() {
    try {
      var orderRaw = localStorage.getItem("ym_ext_nav_order_v1");
      if (orderRaw) {
        var ids = JSON.parse(orderRaw) || [];
        ["#tabbar", "#sidebar"].forEach(function (sel) {
          var box = document.querySelector(sel);
          if (!box) return;
          ids.forEach(function (id) {
            var b = box.querySelector('[data-nav="' + id + '"]');
            if (b) box.appendChild(b);
          });
        });
      }
      var labels = JSON.parse(localStorage.getItem("ym_ext_nav_labels_v1") || "{}") || {};
      Object.keys(labels).forEach(function (navId) {
        document.querySelectorAll('[data-nav="' + navId + '"]').forEach(function (b) {
          var s = b.querySelector("span");
          if (s) s.textContent = labels[navId];
        });
      });
    } catch (_) {}
  }
  function applyPersistentUiExtensions() {
    try {
      var cssMap = JSON.parse(localStorage.getItem("ym_ext_css_v1") || "{}") || {};
      Object.keys(cssMap).forEach(function (id) {
        var st = document.getElementById("ym-ext-css-" + id) || document.createElement("style");
        st.id = "ym-ext-css-" + id;
        st.textContent = cssMap[id];
        document.head.appendChild(st);
      });
      var vars = JSON.parse(localStorage.getItem("ym_ext_vars_v1") || "{}") || {};
      Object.keys(vars).forEach(function (k) { document.documentElement.style.setProperty(k, String(vars[k])); });
    } catch (_) {}
    applyNavPrefs();
  }

  window.UMExpandAPI = {
    version: "1.0.0",
    registry: registry,
    applyPersistentUiExtensions: applyPersistentUiExtensions,
    list: function () { return registry.items.slice(); },
    get: function (id) {
      for (var i = 0; i < registry.items.length; i++) if (registry.items[i].id === id) return registry.items[i];
      return null;
    },
    run: function (cmd, params) {
      params = params || {};
      if (typeof cmd === "string" && cmd.indexOf("bridge:") === 0) return call(cmd.substring(7), params);
      var src = impls[cmd];
      var fn = impls[cmd];
      if (typeof fn !== "function") return Promise.reject(new Error("未知 UMExpandAPI 指令：" + cmd));
      try {
        var out = fn(params || {});
        return Promise.resolve(out);
      } catch (e) {
        return Promise.reject(e);
      }
    },
    call: function (method, params) { return call(method, params || {}); },
    invokeNative: function (params) { return call("native.invoke", params || {}); },
    scanQr: function (params) { return call("device.scanQr", params || {}); },
    getCameraPermission: function () { return call("device.getCameraPermission", {}); },
    requestCameraPermission: function () { return call("device.requestCameraPermission", {}); },
    scanQrFromAlbum: function (params) { return call("device.scanQrFromAlbum", params || {}); },
    generateQr: function (params) { return call("qr.generate", params || {}); },
    decodeQrImage: function (params) { return call("qr.decodeImage", params || {}); },
    loadNativeSo: function (name) { return call("native.loadSo", { name: name }); }
  };
  window.UmExpandHost = window.UMExpandAPI;

  function bootExtensions() {
    applyPersistentUiExtensions();
    if (typeof window.renderNav === "function" && !window.__ymExtNavWrapped) {
      var orig = window.renderNav;
      window.__ymExtNavWrapped = true;
      window.renderNav = function (active) {
        var r = orig.apply(this, arguments);
        try { applyNavPrefs(); } catch (_) {}
        return r;
      };
    }
  }
  bootExtensions();

  // ---------------- Page ----------------
  var CATS = registry.categories || [];

  // Ensure QR / barcode scanner API cards exist in both registry and category dropdown.
  var QR_API_ITEMS = [
  {
    "id": "device.getCameraPermission",
    "category": "扫码与二维码 API",
    "name": "qr.cameraPermissionStatus",
    "title": "【安卓】获取扫码相机权限状态（查询是否已授权、是否曾申请、是否被永久拒绝，不弹窗）",
    "kind": "bridge",
    "method": "device.getCameraPermission",
    "params": {},
    "runnable": true,
    "platform": "android",
    "returns": "{ ok, granted, permission, requestedBefore, shouldShowRequestPermissionRationale, permanentlyDenied, needOpenSettings, message }",
    "code": "// 只查询状态不弹系统授权窗；别名 device.checkCameraPermission 同样可用\nfunction(){\n  return Bridge.call(\"device.getCameraPermission\", {});\n}"
  },
  {
    "id": "device.requestCameraPermission",
    "category": "扫码与二维码 API",
    "name": "qr.requestCameraPermission",
    "title": "【安卓】申请扫码相机权限（弹出系统授权框；已授权直接返回 granted:true，用户点拒绝/拒绝且不再询问也会正常返回结果）",
    "kind": "bridge",
    "method": "device.requestCameraPermission",
    "params": {},
    "runnable": true,
    "platform": "android",
    "returns": "{ ok, granted, permanentlyDenied, needOpenSettings, message }（若 granted:false 且 permanentlyDenied:true，可接着调用 device.openAppSettings）",
    "code": "// 先申请相机权限，通过后再调 device.scanQr 扫码\nasync function(){\n  const p = await Bridge.call(\"device.requestCameraPermission\", {});\n  if (p.granted) return await Bridge.call(\"device.scanQr\", { prompt: \"对准二维码\" });\n  return p;\n}"
  },
  {
    "id": "device.openAppSettings",
    "category": "扫码与二维码 API",
    "name": "device.openAppSettings",
    "title": "【安卓】跳转系统应用详情设置页（相机权限被永久拒绝、系统不再弹窗时手动开启相机权限）",
    "kind": "bridge",
    "method": "device.openAppSettings",
    "params": {},
    "runnable": true,
    "platform": "android",
    "returns": "{ opened, message }",
    "code": "// 在系统设置里找到「权限管理 → 相机」开启后返回软件即可扫码\nfunction(){\n  return Bridge.call(\"device.openAppSettings\", {});\n}"
  },
  {
    "id": "device.scanQr",
    "category": "扫码与二维码 API",
    "name": "qr.scanCamera",
    "title": "【安卓】调用原生相机扫码（ZXing Embedded，支持二维码与一维条形码、闪光灯、提示语、格式过滤）",
    "kind": "bridge",
    "method": "device.scanQr",
    "params": {
      "prompt": "对准二维码或条形码，自动识别",
      "formats": "",
      "beep": true,
      "torchOn": false,
      "lockOrientation": true
    },
    "runnable": true,
    "platform": "android",
    "returns": "{ text, barcodeFormat, formatName, cancelled, message, display }（用户取消返回 cancelled:true，不抛异常）",
    "code": "// 打开相机扫码页；formats 留空支持全部格式，也可填 \"QR_CODE,EAN_13,CODE_128\"\nfunction(params){\n  return Bridge.call(\"device.scanQr\", params);\n}"
  },
  {
    "id": "device.scanQrFromAlbum",
    "category": "扫码与二维码 API",
    "name": "qr.scanFromAlbum",
    "title": "【安卓】从相册选图识别二维码/条形码（自动旋转与反色容错识别）",
    "kind": "bridge",
    "method": "device.scanQrFromAlbum",
    "params": {
      "formats": ""
    },
    "runnable": true,
    "platform": "android",
    "returns": "{ ok, found, text, barcodeFormat, cancelled, message, display }",
    "code": "// 弹出系统相册选择图片，自动识别其中的二维码或条形码\nfunction(params){\n  return Bridge.call(\"device.scanQrFromAlbum\", params || {});\n}"
  },
  {
    "id": "qr.generate",
    "category": "扫码与二维码 API",
    "name": "qr.generate",
    "title": "【全平台】生成二维码（ZXing core 纯 Java 编码，返回 PNG base64 / dataUrl / SVG / 临时文件路径，可存相册）",
    "kind": "bridge",
    "method": "qr.generate",
    "params": {
      "text": "https://www.bilibili.com",
      "size": 360,
      "margin": 2,
      "foreground": "#1F2430",
      "background": "#FFFFFF",
      "savePath": "",
      "saveToAlbum": false
    },
    "runnable": true,
    "platform": "all",
    "returns": "{ ok, text, width, height, base64, dataUrl, svg, filePath, savedPath?, albumUri?, fileSize }",
    "code": "// 生成二维码 PNG（结果弹窗会直接预览图片，filePath 可用于 qr.decodeImage 往返验证）\nfunction(params){\n  return Bridge.call(\"qr.generate\", params);\n}"
  },
  {
    "id": "qr.decodeImage",
    "category": "扫码与二维码 API",
    "name": "qr.decodeImage",
    "title": "【全平台】识别图片中的二维码/条形码（支持本地 path / filePath / content:// 路径或 base64 / dataUrl）",
    "kind": "bridge",
    "method": "qr.decodeImage",
    "params": {
      "path": "",
      "base64": "",
      "formats": ""
    },
    "runnable": true,
    "platform": "all",
    "returns": "{ ok, found, text, barcodeFormat, formatName, rotation, inverted, display }",
    "code": "// 传入 path（本地路径或 content:// URI）或 base64 图片数据即可解码\nfunction(params){\n  return Bridge.call(\"qr.decodeImage\", params);\n}"
  }
];
  function ensureQrApiItems() {
    try {
      if (CATS.indexOf("扫码与二维码 API") < 0) CATS.unshift("扫码与二维码 API");
      QR_API_ITEMS.forEach(function (qi, idx) {
        var found = false;
        for (var i = 0; i < registry.items.length; i++) {
          if (registry.items[i].id === qi.id) { found = true; break; }
        }
        if (!found) registry.items.unshift(qi);
      });
    } catch (_) {}
  }
  ensureQrApiItems();
  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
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
  function copyTextSafe(txt) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).then(function () { toast("已复制实现代码"); }, function () { legacyCopy(txt); }); return; }
    } catch (_) {}
    legacyCopy(txt);
  }
  function legacyCopy(txt) {
    var ta = document.createElement("textarea");
    ta.value = txt; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); toast("已复制"); } catch (_) { toast("复制失败，请手动选择"); }
    ta.remove();
  }

  function toMarkdown(list) {
    var out = ["# 优幕 API 接口导出文档", "", "> 导出时间：" + new Date().toLocaleString() + " ｜ 数量：" + list.length + " 项", ""];
    list.forEach(function (it, idx) {
      out.push("## " + (idx + 1) + ". " + it.name);
      out.push("- 标题：" + it.title);
      out.push("- 分类：" + it.category);
      out.push("- 类型：" + it.kind + (it.method ? " ｜ 方法：`" + it.method + "`" : ""));
      if (it.signature) out.push("- 签名：`" + it.signature + "`");
      out.push("- 参数：\n```json\n" + JSON.stringify(it.params || {}, null, 2) + "\n```");
      out.push("- 实现代码：\n```\n" + (it.code || "") + "\n```\n");
    });
    return out.join("\n");
  }

  Pages.apiCenter = function (root) {
    root.__alive = true;
    root.classList.add("api-page");
    var baseItems = (registry.items || []).slice();
    var items = baseItems.slice();
    var itemById = Object.create(null);
    items.forEach(function (it) { itemById[it.id] = it; });
    var nativeMerged = false;
    var lastNativeHandle = "";
    var nativeCacheObj = window.__umNativeApiCache = window.__umNativeApiCache || {};
    function calcRunCount() { var n = 0; for (var i = 0; i < items.length; i++) if (items[i].runnable) n++; return n; }
    function calcCatCount() { return (CATS && CATS.length) || 0; }
    var selected = {};
    var keyword = "";
    var catFilter = "";
    var onlyRun = false;
    var format = "json";
    var PAGE = 24;
    var limit = PAGE;
    var openCards = {};
    var loadingMore = false;

    var searchSvg = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>';
    var codeSvg = '<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5M13.5 5l-3 14"/></svg>';
    var filterSvg = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>';
    var docSvg = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6.5A1.5 1.5 0 005 4.5v15A1.5 1.5 0 006.5 21h11a1.5 1.5 0 001.5-1.5V8z"/><path d="M14 3v5h4.5"/></svg>';
    var chevSvg = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 9.5l5.5 5.5 5.5-5.5"/></svg>';
    var tickSvg = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5L19.5 7"/></svg>';

    root.innerHTML =
      '<div class="topbar api-v2-topbar"><button type="button" class="icon-btn" id="api-back" aria-label="返回">' + icon("back") + '</button><span class="topbar-title">API 接口</span><span class="sp"></span>' +
      '<div class="api-v2-top-actions"><button type="button" class="api-v2-export-top" id="api-top-export">导出全部</button></div></div>' +
      '<div class="api-v2-wrap">' +
        '<div class="api-v2-summary">' +
          '<div class="api-v2-sum-head"><div class="api-v2-sum-icon">' + codeSvg + '</div>' +
          '<div style="flex:1;min-width:0"><div class="api-v2-sum-title">全功能与组件开放接口</div><div class="api-v2-sum-sub" id="api-sum-sub">Bridge · UI 组件布局 · 拓展运行时 · 原生库参考，支持在线调试与批量导出</div></div></div>' +
          '<div class="api-v2-stats">' +
            '<div class="api-v2-stat"><b id="api-stat-total">' + items.length + '</b><span>全部接口</span></div>' +
            '<div class="api-v2-stat accent"><b id="api-stat-run">' + calcRunCount() + '</b><span>可直接运行</span></div>' +
            '<div class="api-v2-stat"><b id="api-stat-cat">' + calcCatCount() + '</b><span>接口分类</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="api-v2-toolbar">' +
          '<div class="api-v2-search"><span class="api-v2-search-ic">' + searchSvg + '</span>' +
            '<input type="text" id="api-kw" placeholder="搜索接口、方法、组件类名（如 Button）或依赖库…" autocomplete="off">' +
            '<button type="button" class="api-v2-search-clear" id="api-kw-clear" aria-label="清空搜索">×</button></div>' +
          '<div class="api-v2-filter-row">' +
            '<div class="api-v2-filter-left"><div id="api-cat-slot"></div>' +
              '<button type="button" class="api-v2-run-chip" id="api-only-run">仅看可运行</button></div>' +
            '<span class="api-v2-match" id="api-match-cnt"></span>' +
          '</div>' +
          '<div class="api-v2-exp-panel">' +
            '<div class="api-v2-exp-top">' +
              '<span class="api-v2-exp-lbl">导出格式</span>' +
              '<div id="api-fmt-slot"></div>' +
              '<span class="api-v2-exp-selcnt" id="api-sel-cnt">未勾选接口</span>' +
            '</div>' +
            '<div class="api-v2-exp-btns">' +
              '<button type="button" class="api-v2-exp-btn" id="api-sel-page">全选当前</button>' +
              '<button type="button" class="api-v2-exp-btn" id="api-sel-clear">清空勾选</button>' +
              '<button type="button" class="api-v2-exp-btn" id="api-export-filter">导出筛选结果</button>' +
              '<button type="button" class="api-v2-exp-btn primary muted-sel" id="api-export-sel">导出已选 (0)</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="api-v2-list" id="api-list"></div>' +
        '<div class="api-v2-foot-wrap" id="api-more-box" style="text-align:center"></div>' +
      '</div>';

    var listEl = root.querySelector("#api-list");
    var moreBox = root.querySelector("#api-more-box");
    var moreFoot = null;
    var kwClearBtn = root.querySelector("#api-kw-clear");

    function buildCatOptions() {
      var cnt = {};
      for (var i = 0; i < items.length; i++) { var c = items[i].category; cnt[c] = (cnt[c] || 0) + 1; }
      var opts = [{ value: "", label: "全部分类（" + items.length + "）", badge: items.length }];
      CATS.forEach(function (c) { opts.push({ value: c, label: c, badge: cnt[c] || 0 }); });
      return opts;
    }
    var catOptions = buildCatOptions();
    var catSel = window.YmSelect ? new window.YmSelect({
      mount: root.querySelector("#api-cat-slot"),
      options: catOptions, value: "", placeholder: "全部分类", icon: filterSvg,
      onChange: function (v) { catFilter = v || ""; limit = PAGE; renderList(false); }
    }) : null;
    var fmtSel = window.YmSelect ? new window.YmSelect({
      mount: root.querySelector("#api-fmt-slot"),
      options: [{ value: "json", label: "JSON 数据" }, { value: "md", label: "Markdown 文档" }],
      value: "json", placeholder: "JSON 数据", icon: docSvg, searchable: false,
      onChange: function (v) { format = v === "md" ? "md" : "json"; }
    }) : null;

    function filtered() {
      var kw = keyword.trim().toLowerCase();
      var out = [];
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (catFilter && it.category !== catFilter) continue;
        if (onlyRun && !it.runnable) continue;
        if (kw) {
          if (!it.__hay) it.__hay = (it.name + " " + it.title + " " + it.category + " " + (it.method || "") + " " + (it.signature || "")).toLowerCase();
          if (it.__hay.indexOf(kw) < 0) continue;
        }
        out.push(it);
      }
      return out;
    }

    function selCount() { return Object.keys(selected).filter(function (k) { return selected[k]; }).length; }
    function syncToolbar(matchCount) {
      var n = selCount();
      root.querySelector("#api-export-sel").textContent = "导出已选 (" + n + ")";
      root.querySelector("#api-export-sel").classList.toggle("muted-sel", n === 0);
      root.querySelector("#api-sel-cnt").textContent = n > 0 ? ("已勾选 " + n + " 项") : "点击左侧圆点勾选";
      root.querySelector("#api-match-cnt").textContent = "匹配 " + matchCount + " 项";
      kwClearBtn.classList.toggle("show", !!keyword);
    }

    function kindBadges(it) {
      var kindPill = it.kind === "nativeClass" ? '<span class="api-v2-pill kind-natcls">原生组件类</span>'
        : it.kind === "nativeSoLib" ? '<span class="api-v2-pill kind-natcls">SO 动态库</span>'
        : it.kind === "nativeJniSym" ? '<span class="api-v2-pill kind-natcls">JNI 原生接口</span>'
        : it.kind === "nativeSoC" ? '<span class="api-v2-pill kind-ref">SO 导出符号</span>'
        : it.kind === "nativeModule" ? '<span class="api-v2-pill kind-ref">依赖模块</span>'
        : it.kind === "umApi" ? '<span class="api-v2-pill kind-um">UMExpandAPI</span>'
        : it.kind === "reference" ? '<span class="api-v2-pill kind-ref">原生库参考</span>'
        : it.method === "native.invoke" ? '<span class="api-v2-pill kind-nat">原生反射调用</span>'
        : '<span class="api-v2-pill kind-bridge">Bridge 接口</span>';
      var tagPill = it.__tag ? '<span class="api-v2-pill tag">' + escHtml(it.__tag) + '</span>' : '';
      var runPill = it.runnable ? '<span class="api-v2-pill kind-run">可运行</span>' : '';
      var metaInfo = it.kind === "nativeClass" && it.cls ? '<span class="api-v2-pill mcnt">' + it.cls.m.length + ' 方法</span>' : '';
      return kindPill + runPill + tagPill + metaInfo;
    }

    function cardHtml(it) {
      if (it.kind === "nativeClass") return nativeClassCardShell(it);
      if (it.kind === "nativeSoLib" || it.kind === "nativeJniSym" || it.kind === "nativeSoC" || it.kind === "nativeModule") return specialNativeCardHtml(it);
      var isSel = !!selected[it.id];
      var isOpen = !!openCards[it.id];
      return '<div class="api-v2-card' + (isSel ? " selected" : "") + (isOpen ? " open" : "") + '" data-api-card="' + escHtml(it.id) + '">' +
        '<div class="api-v2-main">' +
          '<div class="api-v2-check' + (isSel ? " on" : "") + '" data-act="check" role="checkbox" aria-checked="' + (isSel ? "true" : "false") + '">' + tickSvg + '</div>' +
          '<div class="api-v2-card-mid">' +
            '<div class="api-v2-name-row"><span class="api-v2-name" title="' + escHtml(it.name) + '">' + escHtml(it.name) + '</span><span class="api-v2-chev">' + chevSvg + '</span></div>' +
            '<div class="api-v2-desc">' + escHtml(it.title) + '</div>' +
            '<div class="api-v2-meta-row">' + kindBadges(it) +
              (it.runnable ? '<button type="button" class="api-v2-quick-run" data-act="run">▶ 运行</button>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="api-v2-detail">' +
          (it.signature ? '<div class="api-v2-sub-lbl"><span>调用签名</span></div><pre class="api-v2-code params">' + escHtml(it.signature) + '</pre>' : '') +
          '<div class="api-v2-sub-lbl"><span>参数示例（JSON）</span></div><pre class="api-v2-code params">' + escHtml(JSON.stringify(it.params || {}, null, 2)) + '</pre>' +
          '<div class="api-v2-sub-lbl"><span>实现代码</span><button type="button" class="api-v2-mini-btn link" data-act="toggleCode">展开全文</button></div>' +
          '<pre class="api-v2-code">' + escHtml(it.code || "// 见 Kotlin / JS 原生实现") + '</pre>' +
          '<div class="api-v2-det-acts">' +
            (it.runnable
              ? '<button type="button" class="api-v2-mini-btn primary" data-act="run">▶ 在线运行</button>'
              : '<button type="button" class="api-v2-mini-btn primary" data-act="viewImpl">查看调用说明</button>') +
            '<button type="button" class="api-v2-mini-btn" data-act="copy">复制代码</button>' +
            '<button type="button" class="api-v2-mini-btn" data-act="exportOne">导出此接口</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }

    function refreshMoreFoot(total) {
      var shown = Math.min(limit, total);
      if (!total) { moreBox.innerHTML = ""; moreFoot = null; return; }
      if (!moreFoot || !moreFoot.isConnected) {
        moreBox.innerHTML = "";
        moreFoot = document.createElement("button");
        moreFoot.type = "button";
        moreFoot.className = "load-more feed-status";
        moreFoot.id = "api-more-foot";
        moreFoot.addEventListener("click", function () { loadMore(true); });
        moreBox.appendChild(moreFoot);
      }
      if (total <= shown) feedStatus(moreFoot, "done", "已展示全部 " + total + " 项接口", 1);
      else if (!loadingMore) feedStatus(moreFoot, "more", "上拉或点击加载更多（" + shown + " / " + total + "）", 0.3);
      syncToolbar(total);
    }

    function renderList() {
      var list = filtered();
      limit = Math.min(Math.max(PAGE, limit), Math.max(PAGE, list.length));
      listEl.innerHTML = list.length ? list.slice(0, limit).map(cardHtml).join("") : '<div class="api-v2-empty">没有找到匹配的 API 接口<br><span style="font-size:11.5px;display:block;margin-top:6px">试试更换关键词、清空分类或关闭「仅看可运行」</span></div>';
      fillVisibleNativeDetails();
      refreshMoreFoot(list.length);
    }

    function loadMore(userClick) {
      if (loadingMore) return;
      var list = filtered();
      if (limit >= list.length) { refreshMoreFoot(list.length); return; }
      loadingMore = true;
      if (moreFoot) feedStatus(moreFoot, "loading", "正在加载更多…", 0.5);
      setTimeout(function () {
        if (!root.__alive) return;
        var cur = filtered();
        var slice = cur.slice(limit, limit + PAGE);
        listEl.insertAdjacentHTML("beforeend", slice.map(cardHtml).join(""));
        fillVisibleNativeDetails();
        limit += slice.length;
        loadingMore = false;
        refreshMoreFoot(cur.length);
      }, userClick ? 120 : 240);
    }

    var scrollTimer = null;
    root.addEventListener("scroll", function () {
      if (scrollTimer || loadingMore || !root.__alive) return;
      scrollTimer = setTimeout(function () {
        scrollTimer = null;
        if (!root.__alive || loadingMore) return;
        var total = filtered().length;
        if (limit >= total) return;
        var st = root.scrollTop, sh = root.scrollHeight, ch = root.clientHeight || 600;
        if (sh - st - ch < 280) loadMore(false);
      }, 90);
    }, { passive: true });

    if (window.App && App.platform === "android" && typeof pullRefresh === "function") {
      pullRefresh(root, function () {
        return new Promise(function (res) { setTimeout(function () { renderList(); res(true); }, 320); });
      });
    }

    function findItem(id) { return itemById[id] || window.UMExpandAPI.get(id); }

    function runEntry(it, presetParams) {
      var pJson = JSON.stringify(presetParams || it.params || {}, null, 2);
      var natTipHtml = (it.method === "native.invoke" || it.kind === "nativeClass")
        ? '<div class="api-run-nat-tip">宿主真实反射执行：自动注入 Context、空参数自动填默认值，接口监听器参数传 null 自动生成代理。实例方法可填入上一次返回的 instanceHandle 链式调用（例如先 setText 再 getText 验证）。' +
          (lastNativeHandle ? '<button type="button" class="api-run-handle-btn" id="api-fill-last-h" data-h="' + escHtml(lastNativeHandle) + '">填入上次实例句柄 ' + escHtml(lastNativeHandle) + '</button>' : '') +
          '</div>'
        : '';
      var bodyEl = el('<div>' +
        natTipHtml +
        '<div style="font-size:12px;color:var(--text2);margin-bottom:8px;line-height:1.6">' + escHtml(it.title) + '</div>' +
        '<div style="font-size:12px;font-weight:700;margin-bottom:5px">' + (it.kind === "bridge" ? "Bridge 参数（JSON）" : "调用参数（JSON）") + '</div>' +
        '<textarea class="text-input" id="api-run-params" style="width:100%;min-height:130px;font-family:monospace;font-size:12px;box-sizing:border-box">' + escHtml(pJson) + '</textarea>' +
        '<div style="display:flex;gap:8px;margin-top:10px">' +
          '<button type="button" class="btn btn-primary btn-block" id="api-run-go">▶ 执行运行</button>' +
          '<button type="button" class="btn btn-ghost" id="api-run-copycall">复制调用代码</button>' +
        '</div>' +
        '<div class="api-run-meta" id="api-run-meta">点击「执行运行」查看实时返回结果</div>' +
        '<pre class="api-run-output" id="api-run-out" style="display:none"></pre>' +
      '</div>');
      sheet({ title: "运行 API：" + it.name, body: bodyEl, center: true, wide: true, unanchored: true });
      var fillH = bodyEl.querySelector("#api-fill-last-h");
      if (fillH) fillH.onclick = function () {
        try {
          var cur = JSON.parse(bodyEl.querySelector("#api-run-params").value || "{}");
          cur.instanceHandle = this.getAttribute("data-h") || lastNativeHandle;
          bodyEl.querySelector("#api-run-params").value = JSON.stringify(cur, null, 2);
          toast("已填入实例句柄，可直接执行下一次方法调用");
        } catch (e) { toast("JSON 解析失败，请检查参数格式"); }
      };
      bodyEl.querySelector("#api-run-copycall").onclick = function () {
        var callJs = (it.kind === "bridge" || it.method === "native.invoke" || it.method === "native.loadSo")
          ? 'call(' + JSON.stringify(it.method || it.name) + ', ' + (bodyEl.querySelector("#api-run-params").value || "{}") + ').then(console.log).catch(console.error);'
          : 'UMExpandAPI.run(' + JSON.stringify(it.cmd || it.id) + ', ' + (bodyEl.querySelector("#api-run-params").value || "{}") + ').then(console.log).catch(console.error);';
        copyTextSafe(callJs);
      };
      bodyEl.querySelector("#api-run-go").onclick = function () {
        var raw = bodyEl.querySelector("#api-run-params").value.trim();
        var parsed = {};
        try { parsed = raw ? JSON.parse(raw) : {}; } catch (err) { toast("参数 JSON 格式错误：" + err.message); return; }
        var outEl = bodyEl.querySelector("#api-run-out");
        var metaEl = bodyEl.querySelector("#api-run-meta");
        var btn = bodyEl.querySelector("#api-run-go");
        outEl.style.display = "block";
        Array.prototype.forEach.call(bodyEl.querySelectorAll(".api-qr-preview-box"), function (n) { n.remove(); });
        outEl.textContent = "正在执行…";
        metaEl.textContent = "执行中…";
        btn.disabled = true;
        var t0 = Date.now();
        var promise;
        try {
          if (it.kind === "bridge" || it.method === "native.invoke" || it.method === "native.loadSo" || it.method === "native.classMembers" || it.kind === "nativeClass") promise = call(it.method || "native.invoke", parsed);
          else promise = window.UMExpandAPI.run(it.cmd || it.id, parsed);
        } catch (e) { promise = Promise.reject(e); }
        Promise.resolve(promise).then(function (res) {
          btn.disabled = false;
          var dt = Date.now() - t0;
          metaEl.textContent = "✓ 运行成功 · 耗时 " + dt + " ms" + (res && res.display ? " · " + res.display : "");
          metaEl.style.color = "#12b886";
          var hh = res && (res.targetHandle || res.__handle);
          if (hh) {
            lastNativeHandle = String(hh);
            var chainBox = document.createElement("div");
            chainBox.className = "api-run-chain-bar";
            chainBox.innerHTML = '<span>实例句柄：<b>' + escHtml(lastNativeHandle) + '</b></span><button type="button" class="api-run-handle-btn" id="api-chain-next">带入此实例继续调用下一方法 →</button>';
            outEl.parentNode.insertBefore(chainBox, outEl.nextSibling);
            chainBox.querySelector("#api-chain-next").onclick = function () {
              try {
                var cur = JSON.parse(bodyEl.querySelector("#api-run-params").value || "{}");
                cur.instanceHandle = lastNativeHandle;
                if (cur.op === "construct" || cur.methodName === "<init>") { delete cur.op; cur.methodName = "getText"; }
                bodyEl.querySelector("#api-run-params").value = JSON.stringify(cur, null, 2);
                toast("已带入实例句柄，修改 methodName 即可调用该实例的其他方法");
              } catch (e) { toast("修改参数 JSON 时出错"); }
            };
          }
          Array.prototype.forEach.call(bodyEl.querySelectorAll(".api-qr-preview-box"), function (n) { n.remove(); });
          if (res && typeof res.dataUrl === "string" && res.dataUrl.indexOf("data:image/") === 0) {
            var qrBox = document.createElement("div");
            qrBox.className = "api-qr-preview-box";
            qrBox.style.cssText = "margin:12px 0 10px;padding:16px;border-radius:14px;background:rgba(120,130,150,.08);border:1px solid rgba(120,130,150,.18);text-align:center;";
            var qrImg = document.createElement("img");
            qrImg.src = res.dataUrl;
            qrImg.alt = "QR";
            qrImg.style.cssText = "display:block;margin:0 auto;width:min(210px,60vw);height:auto;background:#fff;padding:10px;border-radius:10px;box-shadow:0 6px 22px rgba(0,0,0,.14);";
            var qrCap = document.createElement("div");
            qrCap.style.cssText = "margin-top:10px;font-size:12px;opacity:.75;";
            qrCap.textContent = "二维码预览（可用「扫一扫」相机或相册 API 直接识别上方二维码）";
            qrBox.appendChild(qrImg);
            qrBox.appendChild(qrCap);
            outEl.parentNode.insertBefore(qrBox, outEl);
            var brief = {};
            Object.keys(res).forEach(function (k) {
              var v = res[k];
              if (k === "base64" && typeof v === "string" && v.length > 80) brief[k] = v.slice(0, 48) + "…（共 " + v.length + " 字符）";
              else if (k === "svg" && typeof v === "string" && v.length > 120) brief[k] = v.slice(0, 90) + "…（SVG 共 " + v.length + " 字符）";
              else brief[k] = v;
            });
            outEl.textContent = JSON.stringify(brief, null, 2);
          } else {
            outEl.textContent = typeof res === "string" ? res : JSON.stringify(res === undefined ? null : res, null, 2);
          }
        }).catch(function (err) {
          btn.disabled = false;
          var dt = Date.now() - t0;
          metaEl.textContent = "✕ 运行返回异常 · 耗时 " + dt + " ms";
          metaEl.style.color = "#e03131";
          outEl.textContent = String((err && err.message) || (err && err.error) || err || "未知错误");
        });
      };
    }

    function viewReference(it) {
      var bodyEl = el('<div>' +
        '<div style="font-size:13px;line-height:1.6;color:var(--text2);margin-bottom:10px">' + escHtml(it.title) + '<br>签名：<code style="word-break:break-all">' + escHtml(it.signature || it.name) + '</code></div>' +
        '<div style="font-size:11px;color:var(--text3,var(--text2));margin-bottom:8px">这是原生依赖库 / 系统级 API，需在 Android（Kotlin/Java）或 Windows（JVM/JNA）原生代码中调用；实现代码如下，可复制使用。</div>' +
        '<pre class="api-run-output" style="display:block;max-height:45vh">' + escHtml(it.code || "") + '</pre>' +
        '<button type="button" class="btn btn-primary btn-block" id="api-ref-copy" style="margin-top:12px">复制实现代码</button>' +
      '</div>');
      sheet({ title: it.name, body: bodyEl, center: true, wide: true, unanchored: true });
      bodyEl.querySelector("#api-ref-copy").onclick = function () { copyTextSafe(it.code || ""); };
    }

    function cleanExportRecord(it, includeFullDoc) {
      if (it.kind === "nativeClass" && it.cls) {
        if (includeFullDoc) return buildClassDoc(it.cls);
        return { id: it.id, name: it.name, title: it.title, category: it.category, kind: it.kind, class: it.cls.c, package: it.cls.p, methodCount: it.cls.m.length, runnable: it.runnable, signature: it.signature, params: it.params };
      }
      return { id: it.id, name: it.name, title: it.title, category: it.category, kind: it.kind, runnable: !!it.runnable, method: it.method, signature: it.signature, params: it.params, code: it.code };
    }
    function classDocToMarkdown(d) {
      var lines = ["# " + d["class"], "", d.description || "", "", "- 包名：`" + d["package"] + "`", "- 继承链：`" + (d.inheritance.chain || []).join(" → ") + "`", ""];
      lines.push("## 构造函数 (" + (d.constructors || []).length + ")\n");
      (d.constructors || []).forEach(function (c) { lines.push("- `" + c.signature + "`" + (c.description ? "：" + c.description : "")); });
      var im = d.inherited_methods || {};
      lines.push("\n## 继承方法（按分组）\n");
      Object.keys(im).forEach(function (g) {
        var arr = im[g] || [];
        lines.push("### " + g + " (" + arr.length + ")\n");
        arr.forEach(function (sg) { lines.push("- `" + sg + "`"); });
      });
      var sd = d.self_declared_members || {};
      lines.push("\n## 自身声明方法 (" + (sd.methods || []).length + ")\n");
      (sd.methods || []).forEach(function (sg) { lines.push("- `" + sg + "`"); });
      var ev = d.event_listeners || [];
      lines.push("\n## 事件与回调 (" + ev.length + ")\n");
      ev.forEach(function (e) { lines.push("- **" + e["interface"] + "** `" + e.method + "`：" + (e.description || "")); });
      return lines.join("\n");
    }
    function exportItems(list, label) {
      if (!list || !list.length) { toast("没有可导出的接口"); return; }
      if (list.length === 1 && list[0].kind === "nativeClass" && list[0].cls) {
        var doc = buildClassDoc(list[0].cls);
        var cname = list[0].cls.s || list[0].cls.c;
        var cpl = format === "md" ? classDocToMarkdown(doc) : JSON.stringify(doc, null, 2);
        saveExportText(cpl, list[0].cls.c + "-API接口." + (format === "md" ? "md" : "json"), "已导出 " + cname + " 完整接口 JSON");
        return;
      }
      var payload, fname;
      if (format === "md") {
        payload = toMarkdown(list.map(function (it) {
          if (it.kind === "nativeClass" && it.cls) return { name: it.name, title: it.title, category: it.category, kind: "原生组件类", method: it.cls.c, signature: it.signature, params: it.params, code: it.cls.m.slice(0, 40).map(function (m) { return methodSigText(m[0], m[1]); }).join("\n") };
          return it;
        }));
        fname = "优幕-API接口" + (label ? "-" + label : "") + ".md";
      } else {
        var fullDocs = list.length <= 30;
        var cleanList = list.map(function (it) { return cleanExportRecord(it, fullDocs); });
        payload = JSON.stringify({ exportedAt: new Date().toISOString(), count: list.length, apis: cleanList }, null, 2);
        fname = "优幕-API接口" + (label ? "-" + label : "") + ".json";
      }
      saveExportText(payload, fname, "API 已导出（" + list.length + " 个接口）");
    }
    function saveExportText(payload, fname, okMsg) {
      var timer = null;
      var unSub = watchEvent("backupSaved", function (ev) {
        clearTimeout(timer); unSub();
        if (ev && ev.cancelled) { toast("已取消导出"); return; }
        if (ev && ev.error) { toast("导出失败：" + ev.error); return; }
        toast((okMsg || "已导出") + (ev && ev.path ? "：" + ev.path : ""));
      });
      timer = setTimeout(unSub, 60000);
      call("device.saveBackup", { kind: "api", name: fname, text: payload }).catch(function (e) {
        clearTimeout(timer); unSub();
        try {
          var blob = new Blob([payload], { type: format === "md" ? "text/markdown;charset=utf-8" : "application/json" });
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob); a.download = fname; a.click();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
          toast("已通过浏览器下载导出文件");
        } catch (e2) { toast("导出失败：" + ((e && e.message) || e)); }
      });
    }

    var kwTimer = null;
    root.querySelector("#api-kw").addEventListener("input", function (e) {
      keyword = e.target.value || "";
      kwClearBtn.classList.toggle("show", !!keyword);
      clearTimeout(kwTimer);
      kwTimer = setTimeout(function () { limit = PAGE; renderList(); }, 90);
    });
    kwClearBtn.onclick = function () { root.querySelector("#api-kw").value = ""; keyword = ""; limit = PAGE; renderList(); };

    root.querySelector("#api-only-run").onclick = function () {
      onlyRun = !onlyRun;
      this.classList.toggle("on", onlyRun);
      limit = PAGE; renderList();
    };
    root.querySelector("#api-back").onclick = function () { Router.back(); };
    root.querySelector("#api-top-export").onclick = function () { exportItems(items.slice(), "全部" + items.length + "项"); };
    root.querySelector("#api-export-sel").onclick = function () {
      var sel = items.filter(function (it) { return selected[it.id]; });
      exportItems(sel, "已选" + sel.length + "项");
    };
    root.querySelector("#api-export-filter").onclick = function () { exportItems(filtered(), "筛选结果"); };
    root.querySelector("#api-sel-page").onclick = function () {
      filtered().slice(0, limit).forEach(function (it) { selected[it.id] = true; });
      listEl.querySelectorAll("[data-api-card]").forEach(function (c) {
        if (selected[c.getAttribute("data-api-card")]) {
          c.classList.add("selected");
          var ck = c.querySelector(".api-v2-check"); if (ck) { ck.classList.add("on"); ck.setAttribute("aria-checked", "true"); }
        }
      });
      syncToolbar(filtered().length);
      toast("已勾选当前展示的接口");
    };
    root.querySelector("#api-sel-clear").onclick = function () {
      selected = {};
      listEl.querySelectorAll(".api-v2-card.selected").forEach(function (c) {
        c.classList.remove("selected");
        var ck = c.querySelector(".api-v2-check"); if (ck) { ck.classList.remove("on"); ck.setAttribute("aria-checked", "false"); }
      });
      syncToolbar(filtered().length);
    };

    listEl.addEventListener("input", function (e) {
      if (!e.target || !e.target.classList.contains("nc-filter-input")) return;
      var card = e.target.closest("[data-api-card]");
      if (!card) return;
      var it = findItem(card.getAttribute("data-api-card"));
      if (!it || !it.cls) return;
      it.__view = it.__view || { kw: "", caps: {}, closed: {} };
      it.__view.kw = e.target.value || "";
      refreshClassMethods(card, it);
    });
    listEl.onclick = function (e) {
      var card = e.target.closest("[data-api-card]");
      if (!card) return;
      var id = card.getAttribute("data-api-card");
      var it = findItem(id);
      if (!it) return;
      var t = e.target.closest("[data-act]");
      if (t) {
        var act = t.getAttribute("data-act");
        if (act === "check") {
          e.stopPropagation();
          if (selected[id]) delete selected[id]; else selected[id] = true;
          var on = !!selected[id];
          card.classList.toggle("selected", on);
          var ck = card.querySelector(".api-v2-check");
          ck.classList.toggle("on", on);
          ck.setAttribute("aria-checked", on ? "true" : "false");
          syncToolbar(filtered().length);
        } else if (act === "toggleCode") {
          var pre = card.querySelector("pre.api-v2-code:not(.params)");
          var full = pre ? pre.classList.toggle("full") : false;
          t.textContent = full ? "收起代码" : "展开全文";
        } else if (act === "run") {
          runEntry(it);
        } else if (act === "viewImpl") {
          viewReference(it);
        } else if (act === "copy") {
          copyTextSafe(it.code || "");
        } else if (act === "exportOne" || act === "exportClass") {
          exportItems([it], it.name.replace(/[^a-zA-Z0-9_.\-\u4e00-\u9fa5]/g, "_").slice(0, 32));
        } else if (act === "copyClassJson") {
          copyTextSafe(JSON.stringify(buildClassDoc(it.cls), null, 2));
        } else if (act === "ncMethodQuick") {
          runEntry({ name: it.name + " 自定义方法调用", title: "修改下方 JSON 中的 methodName 为该类任意方法名即可直接调用（static 表示是否静态方法）", kind: "bridge", method: "native.invoke", params: { className: it.cls.c, methodName: "toString", args: [] } });
        } else if (act === "ncCtor") {
          var ci = parseInt(t.getAttribute("data-ci"), 10) || 0;
          var cpt = it.cls.ctors[ci] || [];
          runEntry(it, { className: it.cls.c, op: "construct", paramTypes: cpt, args: defaultArgs("", cpt) });
        } else if (act === "ncMethod") {
          var mi = parseInt(t.getAttribute("data-mi"), 10);
          var mt = it.cls.m[mi];
          if (mt) runEntry(it, { className: it.cls.c, methodName: mt[0], paramTypes: mt[1], args: defaultArgs(mt[0], mt[1]), static: !!(mt[3] & 1) });
        } else if (act === "ncEvent") {
          var ei = parseInt(t.getAttribute("data-ei"), 10) || 0;
          var evT = it.cls.ev[ei];
          if (evT) {
            var regM = String(evT[5] || "").split("(")[0];
            runEntry(it, { className: it.cls.c, methodName: regM || "toString", args: [null] });
          }
        } else if (act === "ncSec") {
          var sec = t.closest(".nc-sec");
          if (sec) sec.classList.toggle("open");
        } else if (act === "ncToggleGroup") {
          var gk = t.getAttribute("data-gk");
          it.__view = it.__view || { kw: "", caps: {}, closed: {} };
          var curOpen = t.closest(".nc-mg").classList.contains("open");
          it.__view.closed[gk] = curOpen;
          refreshClassMethods(card, it);
        } else if (act === "ncMore") {
          var mgk = t.getAttribute("data-mgk");
          it.__view = it.__view || { kw: "", caps: {}, closed: {} };
          var capNow = it.__view.caps[mgk] || 25;
          it.__view.caps[mgk] = capNow + 100;
          refreshClassMethods(card, it);
        } else if (act === "ncFindClass") {
          e.stopPropagation();
          var targetCn = t.getAttribute("data-cn") || "";
          jumpToClassOrMethod(targetCn, catSel, root, function (k, cat) { keyword = k; catFilter = cat; limit = PAGE; });
        } else if (act === "loadSo") {
          var soName = t.getAttribute("data-so") || "";
          loadSoInline(t, soName);
        } else if (act === "jniCall") {
          var jcls = t.getAttribute("data-jcls") || "";
          var jm = t.getAttribute("data-jm") || "";
          if (jcls && jm) runEntry({ name: jcls + "." + jm, title: "JNI 原生方法对应 Java 层反射调用（参数会自动补全，可按需修改）", method: "native.invoke", kind: "bridge", params: { className: jcls, methodName: jm, args: [] } });
        } else if (act === "modSearch") {
          var q = t.getAttribute("data-q") || "";
          root.querySelector("#api-kw").value = q;
          keyword = q; catFilter = ""; if (catSel) { catSel.value = ""; catSel.paintBtn(); }
          limit = PAGE; renderList();
          toast("已筛选相关 API：" + q);
        }
        return;
      }
      if (e.target.closest(".nc-filter-input")) {
        return;
      }
      if (e.target.closest(".nc-sec-h")) {
        var sec2 = e.target.closest(".nc-sec");
        if (sec2) sec2.classList.toggle("open");
        return;
      }
      if (e.target.closest(".api-v2-main")) {
        var open = card.classList.toggle("open");
        if (open) { openCards[id] = true; card.setAttribute("data-filled", "1"); fillCardNativeDetail(card, it); } else delete openCards[id];
      }
    };

    // ---------------- Native dependency / DEX / SO / component catalog engine ----------------
    var nativeSubMap = {};
    var MG_ORDER = ["文本与字体", "可见性与外观", "尺寸与布局", "点击触摸与按键", "焦点与状态", "滚动与滑动", "背景与绘制", "内边距与边距", "动画与变换", "事件监听注册", "无障碍", "窗口与附件", "其他方法"];
    var GROUP_LABEL_MAP = {
      "文本与字体": "text_font", "可见性与外观": "visibility_appearance", "尺寸与布局": "size_layout",
      "点击触摸与按键": "touch_click_key", "焦点与状态": "focus_state", "滚动与滑动": "scroll",
      "背景与绘制": "background_draw", "内边距与边距": "padding_margin", "动画与变换": "animation_transform",
      "事件监听注册": "listener_registration", "无障碍": "accessibility", "窗口与附件": "window_attach", "其他方法": "other"
    };

    function simpleT(pt) {
      if (!pt) return "Object";
      var arr = "";
      while (pt.slice(-2) === "[]") { arr += "[]"; pt = pt.slice(0, -2); }
      var d = pt.indexOf("$");
      if (d > 0) {
        var outer = pt.slice(0, d); outer = outer.slice(outer.lastIndexOf(".") + 1);
        var inner = pt.slice(d + 1).replace(/\$/g, ".");
        return outer + "." + inner + arr;
      }
      return pt.slice(pt.lastIndexOf(".") + 1) + arr;
    }
    function shortOwner(cls) { return simpleT(cls); }
    function paramNameFor(mName, pt, i, used) {
      var mn = (mName || "").toLowerCase();
      var pl = (pt || "").toLowerCase();
      var nm;
      if (pt === "android.content.Context" || pl.slice(-8) === ".context") nm = "context";
      else if (pl === "android.util.attributeset" || pl.indexOf("attributeset") >= 0) nm = "attrs";
      else if (pt === "java.lang.String" || pt === "java.lang.CharSequence" || pt === "android.text.Editable") {
        if (mn.indexOf("text") >= 0) nm = "text"; else if (mn.indexOf("title") >= 0) nm = "title";
        else if (mn.indexOf("hint") >= 0) nm = "hint"; else if (mn.indexOf("tag") >= 0) nm = "tag";
        else if (mn.indexOf("url") >= 0 || mn.indexOf("link") >= 0 || mn.indexOf("uri") >= 0) nm = "url";
        else if (mn.indexOf("path") >= 0 || mn.indexOf("file") >= 0) nm = "path";
        else if (mn.indexOf("key") >= 0) nm = "key"; else if (mn.indexOf("name") >= 0) nm = "name";
        else nm = "str";
      } else if (pt === "int" || pt === "java.lang.Integer") {
        if (mn.indexOf("color") >= 0) nm = "color"; else if (mn.indexOf("visib") >= 0) nm = "visibility";
        else if (mn.indexOf("index") >= 0 || mn.indexOf("pos") >= 0) nm = "index"; else if (mn.indexOf("count") >= 0) nm = "count";
        else if (mn.indexOf("page") >= 0) nm = "page"; else if (mn.indexOf("res") >= 0 || mn.indexOf("id") >= 0) nm = "resId";
        else if (mn.indexOf("width") >= 0) nm = "width"; else if (mn.indexOf("height") >= 0) nm = "height";
        else if (mn.indexOf("mode") >= 0) nm = "mode"; else if (mn.indexOf("type") >= 0 || mn.indexOf("spec") >= 0) nm = "mode";
        else if (mn.indexOf("style") >= 0 || mn.indexOf("attr") >= 0) nm = "defStyleAttr"; else nm = "value";
      } else if (pt === "boolean") {
        nm = mn.indexOf("enabled") >= 0 ? "enabled" : mn.indexOf("checked") >= 0 ? "checked" : mn.indexOf("focus") >= 0 ? "hasFocus" : "flag";
      } else if (pt === "float" || pt === "double") {
        nm = mn.indexOf("alpha") >= 0 ? "alpha" : mn.indexOf("size") >= 0 ? "size" : mn.indexOf("ratio") >= 0 || mn.indexOf("percent") >= 0 ? "ratio" : "value";
      } else if (pt === "long") { nm = mn.indexOf("time") >= 0 ? "timeMs" : "id"; }
      else if (pt === "char") nm = "ch";
      else if (pt.slice(-2) === "[]") nm = "items";
      else {
        var base = simpleT(pt).split(".")[0].replace(/[^A-Za-z0-9]/g, "") || "obj";
        base = base.replace(/Listener$|Callback$/g, "") || base;
        nm = base.charAt(0).toLowerCase() + base.slice(1);
      }
      var b = nm || "arg", n = 2;
      while (used[nm]) { nm = b + n; n++; }
      used[nm] = true;
      return nm;
    }
    function methodSigText(mName, pt) {
      var used = {}, parts = [];
      for (var i = 0; i < pt.length; i++) parts.push(simpleT(pt[i]) + " " + paramNameFor(mName, pt[i], i, used));
      return mName + "(" + parts.join(", ") + ")";
    }
    function methodSigFull(mName, pt, rt, fl) {
      var used = {}, parts = [];
      for (var i = 0; i < pt.length; i++) parts.push(simpleT(pt[i]) + " " + paramNameFor(mName, pt[i], i, used));
      var mods = (fl & 16) ? "protected" : "public";
      if (fl & 1) mods += " static";
      if (fl & 4) mods += " abstract";
      if (fl & 2) mods += " native";
      return mods + " " + simpleT(rt) + " " + mName + "(" + parts.join(", ") + ")";
    }
    function defaultArgs(mName, pt) {
      var mn = (mName || "").toLowerCase();
      return pt.map(function (t) {
        var tl = t.toLowerCase();
        if (t === "android.content.Context" || tl.slice(-8) === ".context") return { "$context": true };
        if (t === "java.lang.String" || t === "java.lang.CharSequence") {
          if (mn.indexOf("url") >= 0) return "https://www.baidu.com";
          if (mn.indexOf("path") >= 0 || mn.indexOf("file") >= 0) return "/sdcard/test.txt";
          if (mn.indexOf("tag") >= 0) return "umovie";
          if (mn.indexOf("title") >= 0) return "优幕标题";
          return "优幕";
        }
        if (t === "boolean") return true;
        if (t === "int" || t === "java.lang.Integer") {
          if (mn.indexOf("color") >= 0) return -65536;
          if (mn.indexOf("visib") >= 0) return 0;
          if (mn.indexOf("size") >= 0) return 18;
          if (mn.indexOf("res") >= 0 || mn.indexOf("id") >= 0) return 0;
          if (mn.indexOf("index") >= 0 || mn.indexOf("start") >= 0) return 0;
          return 1;
        }
        if (t === "long") return 1000;
        if (t === "float") return mn.indexOf("size") >= 0 ? 16 : 1;
        if (t === "double") return 0.5;
        if (t === "char") return "A";
        if (t.slice(-2) === "[]") return [];
        return null;
      });
    }
    function methodGroupKey(mn, pt) {
      var s = (mn + " " + pt.join(" ")).toLowerCase();
      if (/add.*listener|seton.*listener|remov.*listener/.test(s)) return "事件监听注册";
      if (/gettext|settext|textcolor|textsize|typeface|hint|font|ellips|textstyle|compounddraw|maxlines|singleline|textscale|autolinks/.test(s)) return "文本与字体";
      if (/visib|alpha|enabled|elevation|alpha|selected|pressed|activated|soundeffect|haptic|keep_screen/.test(s)) return "可见性与外观";
      if (/width|height|layoutparam|minimum|measure|measured|size|bounds|rect/.test(s)) return "尺寸与布局";
      if (/click|touch|motionevent|keyevent|ontouch|onkey|longclick|focussearch/.test(s)) return "点击触摸与按键";
      if (/focus|selected|checked|state|enabled/.test(s)) return "焦点与状态";
      if (/scroll/.test(s)) return "滚动与滑动";
      if (/background|drawable|draw\(|canvas|paint|tint|colorfilter|layer/.test(s)) return "背景与绘制";
      if (/padding|margin/.test(s)) return "内边距与边距";
      if (/animat|transform|scale|rotation|translation|alpha\(/.test(s)) return "动画与变换";
      if (/accessib|contentdesc|importantfor/.test(s)) return "无障碍";
      if (/window|attach|detach|parent|token|display/.test(s)) return "窗口与附件";
      return "其他方法";
    }

    function ctorParamsObj(c) {
      var pt = (c.ctors && c.ctors[0]) ? c.ctors[0] : [];
      return { className: c.c, op: "construct", paramTypes: pt, args: defaultArgs("", pt) };
    }

    function nativeClassCardShell(it) {
      var isSel = !!selected[it.id], isOpen = !!openCards[it.id];
      return '<div class="api-v2-card nc-card' + (isSel ? " selected" : "") + (isOpen ? " open" : "") + '" data-api-card="' + escHtml(it.id) + '">' +
        '<div class="api-v2-main">' +
          '<div class="api-v2-check' + (isSel ? " on" : "") + '" data-act="check" role="checkbox" aria-checked="' + (isSel ? "true" : "false") + '">' + tickSvg + '</div>' +
          '<div class="api-v2-card-mid">' +
            '<div class="api-v2-name-row"><span class="api-v2-name">' + escHtml(it.name) + '</span><span class="nc-pkg-chip">' + escHtml(it.cls.k || "类") + '</span><span class="api-v2-chev">' + chevSvg + '</span></div>' +
            '<div class="nc-fullname">' + escHtml(it.cls.c) + '</div>' +
            '<div class="api-v2-desc nc-card-desc">' + escHtml(it.title) + '</div>' +
            '<div class="api-v2-meta-row">' + kindBadges(it) +
              '<button type="button" class="api-v2-quick-run" data-act="run">▶ 实例化</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="api-v2-detail"><div class="nc-lazy-slot"></div></div>' +
      '</div>';
    }

    function specialNativeCardHtml(it) {
      var isSel = !!selected[it.id], isOpen = !!openCards[it.id];
      var detail = "";
      if (it.kind === "nativeSoLib") {
        detail = '<div class="api-v2-sub-lbl"><span>SO 动态库加载调用</span></div><pre class="api-v2-code params">' + escHtml(it.signature) + '</pre>' +
          '<div class="api-v2-sub-lbl"><span>库内包含</span></div><div class="nc-chips-wrap">' +
            '<span class="nc-chip">JNI 导出符号：' + it.lib.jni + ' 个</span><span class="nc-chip">全局导出符号：' + it.lib.exports + ' 个</span><span class="nc-chip">文件大小：' + (it.lib.size / 1048576).toFixed(2) + ' MB</span>' +
          '</div>' +
          '<div class="api-v2-det-acts"><button type="button" class="api-v2-mini-btn primary" data-act="loadSo" data-so="' + escHtml(it.lib.short) + '">▶ 加载此 SO 库</button>' +
          '<button type="button" class="api-v2-mini-btn" data-act="copy">复制加载代码</button>' +
          '<button type="button" class="api-v2-mini-btn" data-act="exportOne">导出此接口</button></div><div class="so-load-slot"></div>';
      } else if (it.kind === "nativeJniSym") {
        detail = '<div class="api-v2-sub-lbl"><span>JNI 符号信息</span></div><pre class="api-v2-code params">' + escHtml(it.code) + '</pre>' +
          '<div class="api-v2-det-acts"><button type="button" class="api-v2-mini-btn primary" data-act="loadSo" data-so="' + escHtml(it.__soShort) + '">▶ 加载所属 SO</button>' +
          (it.__jcls && it.__jm ? '<button type="button" class="api-v2-mini-btn primary" data-act="jniCall" data-jcls="' + escHtml(it.__jcls) + '" data-jm="' + escHtml(it.__jm) + '">▶ 反射调用对应 Java 方法</button>' : '') +
          '<button type="button" class="api-v2-mini-btn" data-act="exportOne">导出此符号</button></div><div class="so-load-slot"></div>';
      } else if (it.kind === "nativeSoC") {
        detail = '<div class="api-v2-sub-lbl"><span>SO C 导出函数符号</span></div><pre class="api-v2-code params">' + escHtml(it.code) + '</pre>' +
          '<div style="font-size:11px;color:var(--text2);margin:6px 0;line-height:1.5">纯 C 函数指针需要与原生 ABI 完全匹配的参数签名才能安全直调（盲调会导致原生崩溃），此处可直接加载其所属 SO 动态库，并通过对应 JNI 类方法间接调用。</div>' +
          '<div class="api-v2-det-acts"><button type="button" class="api-v2-mini-btn primary" data-act="loadSo" data-so="' + escHtml(it.__soShort) + '">▶ 加载所属 SO 库</button>' +
          '<button type="button" class="api-v2-mini-btn" data-act="copy">复制符号名</button>' +
          '<button type="button" class="api-v2-mini-btn" data-act="exportOne">导出符号</button></div><div class="so-load-slot"></div>';
      } else {
        detail = '<div class="api-v2-sub-lbl"><span>模块信息</span></div><pre class="api-v2-code params">' + escHtml(it.code) + '</pre>' +
          '<div class="api-v2-det-acts">' + (it.__q ? '<button type="button" class="api-v2-mini-btn primary" data-act="modSearch" data-q="' + escHtml(it.__q) + '">🔍 查看该模块相关类与方法</button>' : '') +
          '<button type="button" class="api-v2-mini-btn" data-act="exportOne">导出模块信息</button></div>';
      }
      return '<div class="api-v2-card' + (isSel ? " selected" : "") + (isOpen ? " open" : "") + '" data-api-card="' + escHtml(it.id) + '">' +
        '<div class="api-v2-main">' +
          '<div class="api-v2-check' + (isSel ? " on" : "") + '" data-act="check" role="checkbox" aria-checked="' + (isSel ? "true" : "false") + '">' + tickSvg + '</div>' +
          '<div class="api-v2-card-mid">' +
            '<div class="api-v2-name-row"><span class="api-v2-name" title="' + escHtml(it.name) + '">' + escHtml(it.name) + '</span><span class="api-v2-chev">' + chevSvg + '</span></div>' +
            '<div class="api-v2-desc">' + escHtml(it.title) + '</div>' +
            '<div class="api-v2-meta-row">' + kindBadges(it) +
              (it.kind === "nativeSoLib" ? '<button type="button" class="api-v2-quick-run" data-act="loadSo" data-so="' + escHtml(it.lib.short) + '">▶ 加载库</button>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="api-v2-detail">' + detail + '</div>' +
      '</div>';
    }

    function fillVisibleNativeDetails() {
      var cards = listEl.querySelectorAll('[data-api-card]');
      for (var i = 0; i < cards.length; i++) {
        var c = cards[i];
        if (c.getAttribute("data-filled") === "1") continue;
        var it = itemById[c.getAttribute("data-api-card")];
        if (it && it.kind === "nativeClass" && (openCards[it.id] || c.classList.contains("open"))) {
          c.classList.add("open");
          fillCardNativeDetail(c, it);
          c.setAttribute("data-filled", "1");
        }
      }
    }

    function methodRowHtml(mi, mt) {
      var fl = mt[3];
      var tags = "";
      if (fl & 1) tags += '<em class="nc-mtag">static</em>';
      if (fl & 2) tags += '<em class="nc-mtag nat">native</em>';
      if (fl & 4) tags += '<em class="nc-mtag abs">abstract</em>';
      return '<div class="nc-mrow"><div class="nc-msig">' + tags + '<code>' + escHtml(methodSigText(mt[0], mt[1])) + '</code><span class="nc-mrt">→ ' + escHtml(simpleT(mt[2])) + '</span></div>' +
        '<button type="button" class="nc-call-btn" data-act="ncMethod" data-mi="' + mi + '" title="直接调用此方法">▶ 调用</button></div>';
    }

    function refreshClassMethods(card, it) {
      var area = card.querySelector(".nc-methods-area");
      if (!area || !it.cls) return;
      var st = it.__view || (it.__view = { kw: "", caps: {}, closed: {} });
      var kw = (st.kw || "").trim().toLowerCase();
      var selfRows = [], groups = {};
      var ms = it.cls.m;
      for (var i = 0; i < ms.length; i++) {
        var mt = ms[i];
        if (kw) {
          var hay = mt[0] + " " + methodSigText(mt[0], mt[1]) + " " + mt[2];
          if (hay.toLowerCase().indexOf(kw) < 0) continue;
        }
        if (mt[3] & 8) selfRows.push([i, mt]);
        else {
          var g = methodGroupKey(mt[0], mt[1]);
          if (!groups[g]) groups[g] = [];
          groups[g].push([i, mt]);
        }
      }
      var html = "";
      function groupBlock(gk, label, rows, defClosed) {
        var cap = st.caps[gk] || (kw ? 80 : 25);
        var closed = kw ? false : (gk in st.closed ? !!st.closed[gk] : defClosed);
        var body = "";
        if (!closed) {
          for (var k = 0; k < Math.min(cap, rows.length); k++) body += methodRowHtml(rows[k][0], rows[k][1]);
          if (rows.length > cap) body += '<button type="button" class="nc-more-btn" data-act="ncMore" data-mgk="' + escHtml(gk) + '">展开更多（剩余 ' + (rows.length - cap) + ' 个，点击再显示 100 个）</button>';
        }
        html += '<div class="nc-mg' + (closed ? "" : " open") + '"><button type="button" class="nc-mg-h" data-act="ncToggleGroup" data-gk="' + escHtml(gk) + '"><span>' + escHtml(label) + '</span><em>' + rows.length + '</em></button>' +
          '<div class="nc-mg-b">' + body + '</div></div>';
      }
      if (selfRows.length) groupBlock("self", "自身声明方法", selfRows, false);
      var openFirst = false;
      for (var gi = 0; gi < MG_ORDER.length; gi++) {
        var gname = MG_ORDER[gi], gr = groups[gname];
        if (!gr || !gr.length) continue;
        var gk = "g_" + GROUP_LABEL_MAP[gname];
        var defC = true;
        if (!openFirst) { defC = false; openFirst = true; }
        groupBlock(gk, "继承方法 · " + gname, gr, defC);
      }
      if (!html) html = '<div class="nc-empty-tip">没有找到匹配“' + escHtml(kw) + '”的方法</div>';
      area.innerHTML = html;
    }

    function buildClassDoc(c) {
      if (c.raw) return c.raw;
      var selfM = [], inh = {}, selfF = [], constF = [];
      for (var i = 0; i < c.m.length; i++) {
        var mt = c.m[i];
        if (mt[3] & 8) selfM.push(methodSigText(mt[0], mt[1]));
        else {
          var g = methodGroupKey(mt[0], mt[1]);
          if (!inh[g]) inh[g] = [];
          inh[g].push(methodSigText(mt[0], mt[1]));
        }
      }
      var inhSorted = {};
      MG_ORDER.forEach(function (g) { if (inh[g] && inh[g].length) inhSorted[g] = inh[g]; });
      Object.keys(inh).forEach(function (g) { if (!inhSorted[g]) inhSorted[g] = inh[g]; });
      var constGroups = {};
      for (var fi = 0; fi < c.f.length; fi++) {
        var f = c.f[fi];
        if (f[3] & 1) {
          var refName = simpleT(f[5] || c.c) + "." + f[0];
          if (f[3] & 2) {
            if (f[3] & 4) selfF.push(f[1] + " " + f[0] + (f[4] !== undefined ? " = " + f[4] : ""));
            var cg = /visib|invisible|gone/i.test(f[0]) ? "visibility" : /gravity/i.test(f[0]) ? "gravity" : /focus/i.test(f[0]) ? "focus_direction" : "other";
            if (!constGroups[cg]) constGroups[cg] = [];
            if (constGroups[cg].indexOf(refName) < 0) constGroups[cg].push(refName);
          } else constF.push(refName);
        } else if (f[3] & 4) selfF.push(f[1] + " " + f[0]);
      }
      var ctors = (c.ctors || []).map(function (pt, idx) {
        var used = {}, ps = [];
        for (var k = 0; k < pt.length; k++) ps.push(simpleT(pt[k]) + " " + paramNameFor("", pt[k], k, used));
        return { signature: (c.s || "Class") + "(" + ps.join(", ") + ")", description: idx === 0 ? "通过代码或 XML 布局创建实例（支持自动注入 Context）。" : "重载构造函数，指定主题样式或属性集创建实例。" };
      });
      var evList = (c.ev || []).map(function (e) {
        var regP = String(e[5] || "").split("(")[0];
        return { "interface": e[0], "full_interface": e[1], method: e[2], description: e[4], example: "obj." + regP + "(listener)", register_signature: e[5] };
      });
      var parentChain = (c.chain || []).slice();
      var refAssign = parentChain.slice(0, -1).map(function (p) { return simpleT(p) + " obj = ...;"; });
      var s = c.s || "Sub";
      var doc = {
        "class": c.c,
        "package": c.p,
        "description": c.desc,
        "inheritance": {
          chain: parentChain,
          direct_parent: parentChain.length > 1 ? parentChain[parentChain.length - 2] : null,
          known_subclasses: (nativeSubMap[c.c] || []).slice(0, 40),
          interfaces: c.if || []
        },
        "constructors": ctors,
        "self_declared_members": {
          methods: selfM, fields: selfF.filter(function (x) { return x.indexOf(" = ") < 0; }),
          constants: selfF.filter(function (x) { return x.indexOf(" = ") >= 0; }),
          enums: (c.n && c.n.enums || []).map(function (x) { return simpleT(x); }),
          inner_classes: (c.n && c.n.inner || []).map(function (x) { return simpleT(x); }),
          interfaces: (c.n && c.n.interfaces || []).map(function (x) { return simpleT(x); }),
          abstract_classes: (c.n && c.n.abstract || []).map(function (x) { return simpleT(x); }),
          note: selfM.length ? "包含 " + selfM.length + " 个自身直接声明的方法，其余业务方法继承自父类与接口。" : "自身无新增声明方法，方法主要来自继承链。"
        },
        "inherited_methods": inhSorted,
        "xml_attributes": (c.x && c.x.xml) || {},
        "event_listeners": evList,
        "constants": constGroups,
        "nested_types": (c.n && c.n.all || []).map(function (x) { return simpleT(x); }),
        "polymorphism_and_callbacks": {
          reference_assignment: refAssign,
          override_example: ["class My" + s.replace(/\W/g, "") + " extends " + simpleT(c.c) + " {", "    // 可重写父类 protected/public 方法实现自定义行为", "}"],
          listener_callback_example: evList.slice(0, 3).map(function (e) { return e.example; }),
          interfaces_implemented: c.if || []
        },
        "states": (c.x && c.x.states) || [],
        "enum_constants": (c.x && c.x.enumVals) || [],
        "verification": {
          bridge_invoke_method: "native.invoke",
          bridge_load_so_method: "native.loadSo",
          official_reference: c.c.indexOf("android.") === 0 || c.c.indexOf("androidx.") === 0 || c.c.indexOf("com.google.android.material") === 0 ? "https://developer.android.google.cn/reference/" + c.c.replace(/\./g, "/").replace("$", ".") : null,
          note: "本页中此类每个方法均可通过「▶ 调用」按钮或 Bridge 的 native.invoke 指令在宿主内直接反射调用。"
        }
      };
      return doc;
    }

    function fillCardNativeDetail(card, it) {
      var slot = card.querySelector(".nc-lazy-slot");
      if (!slot || slot.getAttribute("data-ready") === "1") return;
      var c = it.cls;
      it.__view = it.__view || { kw: "", caps: {}, closed: {} };
      var chainHtml = (c.chain || []).map(function (p) {
        return '<span class="nc-chain-node" title="' + escHtml(p) + '">' + escHtml(simpleT(p)) + '</span>';
      }).join('<span class="nc-chain-arr">›</span>');
      var subs = nativeSubMap[c.c] || [];
      var ctorRows = (c.ctors || []).map(function (pt, ci) {
        var used = {}, ps = [];
        for (var k = 0; k < pt.length; k++) ps.push(simpleT(pt[k]) + " " + paramNameFor("", pt[k], k, used));
        return '<div class="nc-mrow"><div class="nc-msig"><code>' + escHtml(simpleOwnerName(c.c) + "(" + ps.join(", ") + ")") + '</code></div>' +
          '<button type="button" class="nc-call-btn" data-act="ncCtor" data-ci="' + ci + '">▶ 实例化</button></div>';
      }).join("");
      var constRows = c.f.map(function (f) {
        var isConst = (f[3] & 2) && (f[3] & 1);
        return '<div class="nc-frow"><div class="nc-ft"><code>' + escHtml(f[1] + " " + f[0]) + '</code>' +
          (isConst ? '<span class="nc-const-val">= ' + escHtml(f[4] === undefined || f[4] === "" ? "常量" : String(f[4])) + '</span>' : (f[3] & 1 ? '<em class="nc-mtag">static</em>' : "")) + '</div></div>';
      }).join("");
      var evRows = (c.ev || []).map(function (e, ei) {
        return '<div class="nc-ev-row"><div class="nc-ev-top"><b>' + escHtml(e[0]) + '</b><button type="button" class="nc-call-btn" data-act="ncEvent" data-ei="' + ei + '">▶ 注册回调</button></div>' +
          '<code class="nc-ev-sig">' + escHtml(e[2]) + '</code><div class="nc-ev-meta">' + escHtml(e[4] || "") + ' · 注册方式：<code>' + escHtml(e[5]) + '</code></div></div>';
      }).join("");
      var nestedNames = [];
      (c.n && c.n.all || []).forEach(function (x) { var sn = simpleT(x); if (nestedNames.indexOf(sn) < 0) nestedNames.push(sn); });
      var subChips = subs.slice(0, 24).map(function (x) { return '<button type="button" class="nc-chip link" data-act="ncFindClass" data-cn="' + escHtml(x) + '">' + escHtml(simpleT(x)) + '</button>'; }).join("");
      var xmlKeys = c.x && c.x.xml ? Object.keys(c.x.xml) : [];
      var xmlHtml = "";
      xmlKeys.forEach(function (k) {
        (c.x.xml[k] || []).forEach(function (attr) { xmlHtml += '<span class="nc-chip mono">' + escHtml(attr) + '</span>'; });
      });
      var statesHtml = (c.x && c.x.states || []).map(function (st) { return '<span class="nc-chip">' + escHtml(st) + '</span>'; }).join("");
      var enumValsHtml = (c.x && c.x.enumVals || []).map(function (evn) { return '<span class="nc-chip mono">' + escHtml(String(evn)) + '</span>'; }).join("");

      slot.innerHTML =
        '<div class="nc-overview">' +
          '<div class="nc-lbl">继承链（点击左侧分类或搜索可查看父类）</div><div class="nc-chain">' + chainHtml + '</div>' +
          (c.if && c.if.length ? '<div class="nc-lbl" style="margin-top:8px">实现的接口 (' + c.if.length + ')</div><div class="nc-chips-wrap">' + c.if.map(function (i) { return '<span class="nc-chip">' + escHtml(simpleT(i)) + '</span>'; }).join("") + '</div>' : '') +
          (subs.length ? '<div class="nc-lbl" style="margin-top:8px">已知直接/间接子类 (' + subs.length + '，点击跳转)</div><div class="nc-chips-wrap">' + subChips + '</div>' : '') +
        '</div>' +
        '<div class="nc-toolbar">' +
          '<input type="text" class="nc-filter-input" placeholder="筛选本类的方法…" autocomplete="off" value="' + escHtml(it.__view.kw || "") + '">' +
          '<button type="button" class="api-v2-mini-btn primary" data-act="ncCtor" data-ci="0">▶ 创建实例</button>' +
          '<button type="button" class="api-v2-mini-btn" data-act="exportClass">导出完整 JSON</button>' +
        '</div>' +
        (c.ctors && c.ctors.length ? '<div class="nc-sec' + (c.ctors.length <= 6 ? " open" : "") + '"><div class="nc-sec-h"><span>构造函数</span><em>' + c.ctors.length + '</em></div><div class="nc-sec-b">' + ctorRows + '</div></div>' : '') +
        '<div class="nc-sec open"><div class="nc-sec-h"><span>方法（含自身声明与全部继承方法）</span><em>' + c.m.length + '</em></div><div class="nc-sec-b"><div class="nc-methods-area"></div></div></div>' +
        (constRows ? '<div class="nc-sec"><div class="nc-sec-h"><span>字段与常量</span><em>' + c.f.length + '</em></div><div class="nc-sec-b">' + constRows + '</div></div>' : '') +
        (evRows ? '<div class="nc-sec"><div class="nc-sec-h"><span>事件与回调接口</span><em>' + c.ev.length + '</em></div><div class="nc-sec-b">' + evRows + '</div></div>' : '') +
        (nestedNames.length ? '<div class="nc-sec"><div class="nc-sec-h"><span>内部类 / 接口 / 抽象类 / 枚举</span><em>' + nestedNames.length + '</em></div><div class="nc-sec-b"><div class="nc-chips-wrap">' + nestedNames.map(function (nn) { return '<span class="nc-chip">' + escHtml(nn) + '</span>'; }).join("") + '</div></div></div>' : '') +
        (xmlHtml ? '<div class="nc-sec"><div class="nc-sec-h"><span>XML 布局属性</span><em>' + xmlKeys.length + ' 组</em></div><div class="nc-sec-b"><div class="nc-chips-wrap">' + xmlHtml + '</div></div></div>' : '') +
        (statesHtml || enumValsHtml ? '<div class="nc-sec"><div class="nc-sec-h"><span>状态 / 枚举常量</span><em></em></div><div class="nc-sec-b"><div class="nc-chips-wrap">' + statesHtml + enumValsHtml + '</div></div></div>' : '') +
        '<div class="api-v2-det-acts" style="margin-top:10px">' +
          '<button type="button" class="api-v2-mini-btn primary" data-act="ncMethodQuick">▶ 自定义调用本类任意方法</button>' +
          '<button type="button" class="api-v2-mini-btn" data-act="exportClass">导出标准结构 JSON</button>' +
          '<button type="button" class="api-v2-mini-btn" data-act="copyClassJson">复制类 JSON</button>' +
        '</div>';
      slot.setAttribute("data-ready", "1");
      refreshClassMethods(card, it);
    }

    function simpleOwnerName(fullCls) {
      var x = fullCls || "";
      x = x.slice(x.lastIndexOf(".") + 1);
      return x.split("$")[0];
    }

    function jumpToClassOrMethod(targetCn, catSelObj, rootEl, setState) {
      var targetSimple = simpleT(targetCn);
      var found = null;
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (it.cls && (it.cls.c === targetCn || it.cls.c === targetCn.replace(/\$/g, "."))) { found = it; break; }
      }
      var kw = found ? found.name : targetSimple.split(".")[0];
      rootEl.querySelector("#api-kw").value = kw;
      setState(kw, "");
      if (catSelObj) { catSelObj.value = ""; catSelObj.paintBtn(); }
      renderList();
      rootEl.scrollTop = 0;
    }

    function loadSoInline(btn, soName) {
      if (!soName) return;
      btn.disabled = true;
      var oldTxt = btn.textContent;
      btn.textContent = "正在加载…";
      call("native.loadSo", { name: soName }).then(function (res) {
        btn.disabled = false;
        btn.textContent = "✓ 已加载";
        var card = btn.closest(".api-v2-card");
        var slot = card ? card.querySelector(".so-load-slot") : null;
        if (!slot && card) { slot = document.createElement("div"); slot.className = "so-load-slot"; var det = card.querySelector(".api-v2-detail"); if (det) det.appendChild(slot); }
        if (slot) slot.innerHTML = '<pre class="api-v2-code params" style="margin-top:8px;color:#12b886">✓ ' + escHtml((res && res.display) || ("已加载原生库 " + soName)) + '</pre>';
      }).catch(function (err) {
        btn.disabled = false;
        btn.textContent = "重试加载 SO";
        var card = btn.closest(".api-v2-card");
        var slot = card ? card.querySelector(".so-load-slot") : null;
        if (slot) slot.innerHTML = '<pre class="api-v2-code params" style="margin-top:8px;color:#e03131">加载失败：' + escHtml((err && err.message) || String(err)) + '</pre>';
        toast("SO 加载提示：" + ((err && err.message) || err));
      });
    }

    function loadNativeCatalog() {
      var platKey = (window.App && App.platform === "windows") || (!window.App || App.platform !== "android") && /Windows NT/i.test(navigator.userAgent || "") ? "windows" : "android";
      var ndGlobal = platKey === "windows" ? window.UM_NATIVE_WINDOWS : window.UM_NATIVE_ANDROID;

      function applyCached(entry) {
        if (!root.__alive || nativeMerged || !entry) return;
        nativeSubMap = entry.subMap || {};
        items = entry.items.slice();
        itemById = Object.create(null);
        for (var i = 0; i < items.length; i++) itemById[items[i].id] = items[i];
        (entry.cats || []).forEach(function (c) { if (CATS.indexOf(c) < 0) CATS.push(c); });
        nativeMerged = true;
        var totalB = root.querySelector("#api-stat-total"), runB = root.querySelector("#api-stat-run"), catB = root.querySelector("#api-stat-cat");
        if (totalB) totalB.textContent = items.length.toLocaleString();
        if (runB) runB.textContent = calcRunCount().toLocaleString();
        if (catB) catB.textContent = CATS.length;
        var sumSub = root.querySelector("#api-sum-sub");
        if (sumSub) sumSub.textContent = platKey === "windows"
          ? "已整合 Bridge · UI 组件 · JDK / Kotlin / OkHttp / Gson / Skia 等依赖库全部公开方法，支持在线反射直接运行"
          : "已整合 Bridge · Android SDK / AndroidX / Material 组件 · APK DEX 方法 · SO 原生函数，与现有接口一起直接运行";
        catOptions = buildCatOptions();
        if (catSel) catSel.setOptions(catOptions, true);
        renderList();
        try { window.removeEventListener("um-native-api-ready", onNativeReadyEvt); } catch (_) {}
      }
      function onNativeReadyEvt(e) {
        if (!root.__alive) { try { window.removeEventListener('um-native-api-ready', onNativeReadyEvt); } catch (_) {} return; }
        var d = e && e.detail;
        if (d && d.key === platKey) applyCached(d.entry);
      }
      try { window.addEventListener("um-native-api-ready", onNativeReadyEvt); } catch (_) {}

      if (nativeCacheObj[platKey]) {
        setTimeout(function () { applyCached(nativeCacheObj[platKey]); }, 30);
        return;
      }
      root.querySelector("#api-match-cnt").textContent = "正在收录原生依赖与组件目录…";

      window.__umNativeBuilding = window.__umNativeBuilding || {};
      function buildAll() {
        if (nativeCacheObj[platKey]) { applyCached(nativeCacheObj[platKey]); return; }
        var gNow = platKey === "windows" ? window.UM_NATIVE_WINDOWS : window.UM_NATIVE_ANDROID;
        if (!gNow || window.__umNativeBuilding[platKey]) return;
        window.__umNativeBuilding[platKey] = true;
        ndGlobal = gNow;
        setTimeout(function () {
          var nativeItems = [];
          var subMap = {};
          var classes = (ndGlobal.classes || []).slice();
          // Priority classes first (Button at very top, then common components)
          var prioNames = ["android.widget.Button", "android.widget.TextView", "android.widget.EditText", "android.widget.ImageView", "androidx.appcompat.widget.AppCompatButton", "com.google.android.material.button.MaterialButton", "androidx.recyclerview.widget.RecyclerView", "androidx.constraintlayout.widget.ConstraintLayout", "androidx.swiperefreshlayout.widget.SwipeRefreshLayout", "com.google.android.material.snackbar.Snackbar", "android.widget.LinearLayout", "android.widget.FrameLayout", "android.widget.RelativeLayout", "android.widget.ScrollView", "android.widget.Toast"];
          var prioMap = {};
          prioNames.forEach(function (pn, idx) { prioMap[pn] = idx; });
          classes.sort(function (a, b) {
            var pa = prioMap[a.c] !== undefined ? prioMap[a.c] : 9999, pb = prioMap[b.c] !== undefined ? prioMap[b.c] : 9999;
            return pa !== pb ? pa - pb : 0;
          });
          classes.forEach(function (c) {
            (c.chain || []).forEach(function (anc) {
              if (anc === c.c) return;
              if (!subMap[anc]) subMap[anc] = [];
              if (subMap[anc].indexOf(c.c) < 0) subMap[anc].push(c.c);
            });
          });
          classes.forEach(function (c, ci) {
            var shortNm = c.s || simpleOwnerName(c.c);
            var item = {
              id: "ncls_" + platKey.charAt(0) + "_" + ci,
              kind: "nativeClass", name: shortNm, title: c.desc,
              category: c.cat || (platKey === "windows" ? "Windows 依赖组件类库" : "安卓原生组件库"),
              runnable: true, method: "native.invoke",
              cls: c, __tag: c.tag || "原生组件",
              params: ctorParamsObj(c),
              signature: shortNm + " — 构造函数 " + ((c.ctors || []).length) + " 个 / 公开方法 " + c.m.length + " 个"
            };
            item.__hay = (item.name + " " + c.c + " " + shortNm + " " + item.category + " " + (c.tag || "") + " 组件 类 class").toLowerCase();
            nativeItems.push(item);
          });

          var msArr = ndGlobal.methods || [];
          for (var mi = 0; mi < msArr.length; mi++) {
            var row = msArr[mi]; // [cls, mName, ptArr, rt, fl]
            var fl = row[4] || 0;
            var isDex = !!(fl & 32);
            var clsShort = simpleOwnerName(row[0]);
            var sigTxt = methodSigText(row[1], row[2]);
            var rtShort = simpleT(row[3]);
            var tag = fl & 32 ? (row[0].indexOf("com.umovie") === 0 || row[0].indexOf("app.uaoan") === 0 ? "DEX·优幕模块" : "DEX 方法") : (fl & 2 ? "SDK Native 方法" : "AndroidX/SDK");
            if (platKey === "windows") tag = row[0].indexOf("java.") === 0 ? "JDK 方法" : row[0].indexOf("com.umovie") === 0 ? "优幕模块" : "依赖库方法";
            var params = { className: row[0], methodName: row[1], paramTypes: row[2], args: defaultArgs(row[1], row[2]), static: !!(fl & 1) };
            var it = {
              id: "nmth_" + platKey.charAt(0) + "_" + mi,
              kind: "bridge", method: "native.invoke", runnable: true,
              name: clsShort + "." + row[1],
              title: (platKey === "windows" ? "Windows 依赖 / JDK 公开方法" : (isDex ? "APK DEX 类方法" : "Android 公开方法")) + "：" + row[0] + " · 返回 " + rtShort + (fl & 1 ? " · 静态" : " · 实例"),
              category: platKey === "windows" ? "Windows 依赖库 API" : "安卓依赖库 API",
              params: params,
              signature: methodSigFull(row[1], row[2], row[3], fl),
              __tag: tag,
              code: 'call("native.invoke", ' + JSON.stringify(params) + ').then(function(r){ console.log(r.display, r); });'
            };
            it.__hay = (it.name + " " + sigTxt + " " + row[0] + " " + row[1] + " " + row[2].join(" ") + " " + it.category + " " + tag).toLowerCase();
            nativeItems.push(it);
          }

          var extraCats = [];
          if (platKey === "android") {
            (ndGlobal.soLibs || []).forEach(function (lib, li) {
              var it = {
                id: "nso_lib_" + li, kind: "nativeSoLib", runnable: true, method: "native.loadSo",
                name: lib.file, title: "原生 SO 动态链接库 · " + (lib.size / 1048576).toFixed(2) + " MB · JNI 导出 " + lib.jni + " 个 · 全局导出 " + lib.exports + " 个",
                category: "Android SO 原生函数", params: { name: lib.short }, signature: 'call("native.loadSo", { name: "' + lib.short + '" })',
                code: 'call("native.loadSo", { name: "' + lib.short + '" }).then(console.log);',
                lib: lib, __tag: "SO 库"
              };
              it.__hay = (it.name + " " + lib.short + " so so库 原生库").toLowerCase();
              nativeItems.push(it);
            });
            (ndGlobal.so || []).forEach(function (sym, si) {
              var libFile = sym[0], sName = sym[1], sz = sym[2], kindT = sym[3], jcls = sym[4] || "", jm = sym[5] || "";
              var libShort = libFile.replace(/^lib/, "").replace(/\.so$/, "");
              if (kindT === 0) {
                var itj = {
                  id: "nso_j_" + si, kind: "nativeJniSym", runnable: true, method: "native.loadSo",
                  name: sName, title: "JNI 原生导出函数（位于 " + libFile + "，符号大小 " + sz + " 字节）" + (jcls ? " · 对应 " + jcls + "." + jm : ""),
                  category: "Android SO 原生函数", params: { name: libShort },
                  signature: sName + "  [" + libFile + "]",
                  code: "所属库：" + libFile + "\n符号名：" + sName + "\n加载库：call(\"native.loadSo\", { name: \"" + libShort + "\" })" + (jcls ? "\n对应 Java 方法反射：className=" + jcls + ", methodName=" + jm : ""),
                  __soShort: libShort, __jcls: jcls, __jm: jm, __tag: "JNI 导出"
                };
                itj.__hay = (sName + " " + libFile + " " + jcls + " " + jm + " jni so").toLowerCase();
                nativeItems.push(itj);
              } else {
                var itc = {
                  id: "nso_c_" + si, kind: "nativeSoC", runnable: false, method: "native.loadSo",
                  name: sName, title: "SO 导出 C 函数符号（" + libFile + " · 代码大小 " + sz + " 字节）",
                  category: "Android SO 原生函数", params: { name: libShort },
                  signature: sName + "()  // C ABI export in " + libFile,
                  code: "C 导出符号：" + sName + "\n所属 SO：" + libFile + "\n符号地址偏移大小：" + sz + " bytes\n可执行操作：加载所属 SO 库 call(\"native.loadSo\", {name:\"" + libShort + "\"})",
                  __soShort: libShort, __tag: "C 导出函数"
                };
                itc.__hay = (sName + " " + libFile + " " + sName.split("_")[0] + " so c").toLowerCase();
                nativeItems.push(itc);
              }
            });
            extraCats.push("Android SO 原生函数");
          } else {
            (ndGlobal.modules || []).forEach(function (m, mi2) {
              var q = m.name.replace(/[-_]/g, " ").split(" ")[0] || m.name;
              var itm = {
                id: "nmod_" + mi2, kind: "nativeModule", runnable: false,
                name: m.name + (m.version ? " " + m.version : ""),
                title: "Windows 打包依赖模块（JAR）" + (m.version ? " · 版本 " + m.version : "") + " · 内含类库方法已收录在「Windows 依赖组件类库」与「Windows 依赖库 API」",
                category: "Windows 依赖模块与运行时", params: {},
                signature: "模块文件：" + m.file,
                code: "模块名：" + m.name + "\n版本：" + (m.version || "内置") + "\n打包文件：" + m.file,
                __q: m.name.split(".")[0] || m.name, __tag: "JAR 依赖"
              };
              itm.__hay = (m.name + " " + m.file + " " + m.version + " jar 模块 依赖").toLowerCase();
              nativeItems.push(itm);
            });
            (ndGlobal.dlls || []).forEach(function (dll, di) {
              var itd = {
                id: "ndll_" + di, kind: "nativeModule", runnable: false,
                name: dll, title: "Windows 运行时 / 本地依赖动态链接库（DLL）",
                category: "Windows 依赖模块与运行时", params: {}, signature: "Native DLL：" + dll,
                code: "DLL 名称：" + dll + "\n类型：桌面运行时原生动态库（由 JVM / 应用进程自动加载）",
                __q: "", __tag: "本地 DLL"
              };
              itd.__hay = (dll + " dll 动态库 运行时").toLowerCase();
              nativeItems.push(itd);
            });
            extraCats.push("Windows 依赖模块与运行时");
          }

          var entry = { items: baseItems.concat(nativeItems), cats: (ndGlobal.cats || []).concat(extraCats), subMap: subMap };
          // de-duplicate cats
          var cleanCats = [];
          entry.cats.forEach(function (c) { if (cleanCats.indexOf(c) < 0) cleanCats.push(c); });
          entry.cats = cleanCats;
          nativeCacheObj[platKey] = entry;
          try { window.dispatchEvent(new CustomEvent('um-native-api-ready', { detail: { key: platKey, entry: entry } })); } catch (_) {}
          applyCached(entry);
        }, 30);
      }

      if (ndGlobal) { buildAll(); return; }
      var scId = "native-catalog-script-" + platKey;
      var existSc = document.getElementById(scId);
      if (existSc) {
        if (existSc.__nativeDone) { buildAll(); return; }
        if (!existSc.__nativeHooked) {
          existSc.__nativeHooked = true;
          existSc.addEventListener("load", function () { existSc.__nativeDone = true; buildAll(); });
          existSc.addEventListener("error", function () { existSc.__nativeDone = true; });
        }
        return;
      }
      var sc = document.createElement("script");
      sc.id = scId;
      sc.src = (platKey === "windows" ? "native-windows-api.js" : "native-android-api.js") + "?v=1229r67";
      sc.async = true;
      sc.onload = function () { sc.__nativeDone = true; buildAll(); };
      sc.onerror = function () {
        sc.__nativeDone = true;
        if (root.__alive) {
          var mc = root.querySelector("#api-match-cnt");
          if (mc) mc.textContent = "原生目录加载失败（仅显示内置接口）";
        }
      };
      document.head.appendChild(sc);
    }

    renderList();
    loadNativeCatalog();
  };
  Pages.apiDocs = Pages.apiCenter;
})();
