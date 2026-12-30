window.UM_API_REGISTRY = {
 "version": 1,
 "generatedAt": "2026-12-30 06:23:06",
 "categories": [
  "精选功能 API",
  "扫码与二维码 API",
  "拓展中心 Bridge API",
  "拓展运行时 API",
  "UI 布局与组件 API",
  "页面路由 API",
  "视频源与插件模块 Bridge API",
  "视频源解析与搜索 Bridge API",
  "插件中心 Bridge API",
  "TVBox 配置与爬虫 Bridge API",
  "核心后端 Bridge API",
  "平台设备 Bridge API",
  "安卓依赖库 API",
  "Windows 依赖库 API",
  "应用与设置 Bridge API",
  "局域网互传 Bridge API",
  "布局持久化 Bridge API",
  "下载管理 Bridge API",
  "主题 Bridge API",
  "历史与收藏 Bridge API",
  "弹幕 Bridge API",
  "网络与代理 Bridge API"
 ],
 "items": [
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
   "id": "ui.inspectTree",
   "category": "UI 布局与组件 API",
   "name": "ui.inspectTree",
   "title": "扫描并导出当前软件页面的 UI 组件树（标签、类名、坐标、排版 order、文本）",
   "kind": "umApi",
   "cmd": "ui.inspectTree",
   "params": {
    "selector": "#page,#tabbar,#sidebar",
    "maxDepth": 3
   },
   "code": "function(params){var roots=document.querySelectorAll(params.selector||'#page,#tabbar,#sidebar');var maxD=Number(params.maxDepth||3);var count=0;function walk(n,d){if(count>1500)return null;var r=n.getBoundingClientRect(),cs=getComputedStyle(n);var node={tag:n.tagName.toLowerCase(),id:n.id||'',cls:Array.from(n.classList||[]).slice(0,5).join('.'),x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),order:cs.order,display:cs.display,text:n.children.length===0?String(n.textContent||'').trim().slice(0,40):'',children:[]};count++;if(d<maxD){Array.from(n.children||[]).forEach(function(c){if(!c.matches('script,style,svg path')){var k=walk(c,d+1);if(k)node.children.push(k);}});}return node;}return Array.from(roots).map(function(r){return walk(r,0);}).filter(Boolean);}",
   "runnable": true
  },
  {
   "id": "ui.injectCss",
   "category": "UI 布局与组件 API",
   "name": "ui.injectCss",
   "title": "向软件注入自定义 CSS 样式（持久化，重启仍生效，可修改任意组件样式与布局）",
   "kind": "umApi",
   "cmd": "ui.injectCss",
   "params": {
    "id": "my-theme",
    "css": ".topbar{border-radius:18px!important;}"
   },
   "code": "function(params){var id=String(params.id||'custom');var css=String(params.css||'');var st=document.getElementById('ym-ext-css-'+id)||document.createElement('style');st.id='ym-ext-css-'+id;st.textContent=css;document.head.appendChild(st);var map={};try{map=JSON.parse(localStorage.getItem('ym_ext_css_v1')||'{}');}catch(_){}map[id]=css;localStorage.setItem('ym_ext_css_v1',JSON.stringify(map));return{applied:id};}",
   "runnable": true
  },
  {
   "id": "ui.removeCss",
   "category": "UI 布局与组件 API",
   "name": "ui.removeCss",
   "title": "移除通过 API 注入的自定义 CSS",
   "kind": "umApi",
   "cmd": "ui.removeCss",
   "params": {
    "id": "my-theme"
   },
   "code": "function(params){var id=String(params.id||'custom');var st=document.getElementById('ym-ext-css-'+id);if(st)st.remove();var map={};try{map=JSON.parse(localStorage.getItem('ym_ext_css_v1')||'{}');}catch(_){}delete map[id];localStorage.setItem('ym_ext_css_v1',JSON.stringify(map));return{removed:id};}",
   "runnable": true
  },
  {
   "id": "ui.setCssVars",
   "category": "UI 布局与组件 API",
   "name": "ui.setCssVars",
   "title": "批量修改全局 CSS 变量（如 --primary 主题色、--bg 背景、--radius 圆角）",
   "kind": "umApi",
   "cmd": "ui.setCssVars",
   "params": {
    "vars": {
     "--primary": "#5b8cff"
    }
   },
   "code": "function(params){var vars=params.vars||{};Object.keys(vars).forEach(function(k){document.documentElement.style.setProperty(k,String(vars[k]));});try{localStorage.setItem('ym_ext_vars_v1',JSON.stringify(vars));}catch(_){}return vars;}",
   "runnable": true
  },
  {
   "id": "ui.resetCssVars",
   "category": "UI 布局与组件 API",
   "name": "ui.resetCssVars",
   "title": "清除通过 API 修改的全局 CSS 变量",
   "kind": "umApi",
   "cmd": "ui.resetCssVars",
   "params": {},
   "code": "function(){try{var old=JSON.parse(localStorage.getItem('ym_ext_vars_v1')||'{}');Object.keys(old).forEach(function(k){document.documentElement.style.removeProperty(k);});localStorage.removeItem('ym_ext_vars_v1');}catch(_){}return{ok:true};}",
   "runnable": true
  },
  {
   "id": "ui.setStyle",
   "category": "UI 布局与组件 API",
   "name": "ui.setStyle",
   "title": "按 CSS 选择器批量修改组件 inline 样式（颜色、尺寸、边距、排序 order 等）",
   "kind": "umApi",
   "cmd": "ui.setStyle",
   "params": {
    "selector": ".ph-card",
    "style": {
     "borderRadius": "24px",
     "order": "1"
    }
   },
   "code": "function(params){var nodes=document.querySelectorAll(params.selector||'*');nodes.forEach(function(n){var s=params.style||{};Object.keys(s).forEach(function(k){n.style[k]=s[k];});});return{matched:nodes.length};}",
   "runnable": true
  },
  {
   "id": "ui.setText",
   "category": "UI 布局与组件 API",
   "name": "ui.setText",
   "title": "修改组件显示文字",
   "kind": "umApi",
   "cmd": "ui.setText",
   "params": {
    "selector": ".topbar-title",
    "text": "自定义标题"
   },
   "code": "function(params){var nodes=document.querySelectorAll(params.selector||'');nodes.forEach(function(n){n.textContent=String(params.text||'');});return{matched:nodes.length};}",
   "runnable": true
  },
  {
   "id": "ui.setHtml",
   "category": "UI 布局与组件 API",
   "name": "ui.setHtml",
   "title": "替换组件 HTML 结构内容",
   "kind": "umApi",
   "cmd": "ui.setHtml",
   "params": {
    "selector": ".exp-meta-line",
    "html": "<b>拓展运行正常</b>"
   },
   "code": "function(params){var nodes=document.querySelectorAll(params.selector||'');nodes.forEach(function(n){n.innerHTML=String(params.html||'');});return{matched:nodes.length};}",
   "runnable": true
  },
  {
   "id": "ui.hide",
   "category": "UI 布局与组件 API",
   "name": "ui.hide",
   "title": "隐藏指定 UI 组件",
   "kind": "umApi",
   "cmd": "ui.hide",
   "params": {
    "selector": "#hub-merge-tabs"
   },
   "code": "function(params){var nodes=document.querySelectorAll(params.selector||'');nodes.forEach(function(n){n.style.setProperty('display','none','important');});return{hidden:nodes.length};}",
   "runnable": true
  },
  {
   "id": "ui.show",
   "category": "UI 布局与组件 API",
   "name": "ui.show",
   "title": "恢复显示指定 UI 组件",
   "kind": "umApi",
   "cmd": "ui.show",
   "params": {
    "selector": "#hub-merge-tabs"
   },
   "code": "function(params){var nodes=document.querySelectorAll(params.selector||'');nodes.forEach(function(n){n.style.removeProperty('display');});return{shown:nodes.length};}",
   "runnable": true
  },
  {
   "id": "ui.move",
   "category": "UI 布局与组件 API",
   "name": "ui.move",
   "title": "移动组件到另一个容器（before / after / prepend / append）",
   "kind": "umApi",
   "cmd": "ui.move",
   "params": {
    "selector": ".ph-type-tabs",
    "targetSelector": "#ph-body",
    "position": "append"
   },
   "code": "function(params){var el=document.querySelector(params.selector||''),tg=document.querySelector(params.targetSelector||'');if(!el||!tg)return{moved:false,reason:'元素未找到'};var pos=params.position||'append';if(pos==='before')tg.before(el);else if(pos==='after')tg.after(el);else if(pos==='prepend')tg.prepend(el);else tg.appendChild(el);return{moved:true};}",
   "runnable": true
  },
  {
   "id": "ui.reorderChildren",
   "category": "UI 布局与组件 API",
   "name": "ui.reorderChildren",
   "title": "对容器内子组件重新排序（按选择器数组或子元素下标数组）",
   "kind": "umApi",
   "cmd": "ui.reorderChildren",
   "params": {
    "selector": "#tabbar",
    "order": [
     "[data-nav=\"settings\"]",
     "[data-nav=\"home\"]",
     "[data-nav=\"category\"]"
    ]
   },
   "code": "function(params){var parent=document.querySelector(params.selector||'');if(!parent)return{moved:0};var kids=Array.from(parent.children),done=[];(params.order||[]).forEach(function(k){var found=null;if(typeof k==='number')found=kids[k];else if(typeof k==='string')found=kids.find(function(x){return x.matches&&x.matches(k);});if(found&&done.indexOf(found)<0){done.push(found);parent.appendChild(found);done.forEach(function(n,i){n.style.order=String(i);});}});return{reordered:done.length};}",
   "runnable": true
  },
  {
   "id": "ui.reorderNav",
   "category": "UI 布局与组件 API",
   "name": "ui.reorderNav",
   "title": "修改底部导航栏 / Windows 左侧导航栏组件排序（持久保存）",
   "kind": "umApi",
   "cmd": "ui.reorderNav",
   "params": {
    "order": [
     "home",
     "category",
     "pluginCenter",
     "library",
     "settings"
    ]
   },
   "code": "function(params){var ids=(params.order||[]).map(String);['#tabbar','#sidebar'].forEach(function(sel){var box=document.querySelector(sel);if(!box)return;ids.forEach(function(id){var b=box.querySelector('[data-nav=\"'+id+'\"]');if(b)box.appendChild(b);});});try{localStorage.setItem('ym_ext_nav_order_v1',JSON.stringify(ids));}catch(_){}return{order:ids};}",
   "runnable": true
  },
  {
   "id": "ui.setNavLabel",
   "category": "UI 布局与组件 API",
   "name": "ui.setNavLabel",
   "title": "修改导航栏按钮标题文字（持久保存）",
   "kind": "umApi",
   "cmd": "ui.setNavLabel",
   "params": {
    "navId": "pluginCenter",
    "label": "插件/拓展"
   },
   "code": "function(params){var map={};try{map=JSON.parse(localStorage.getItem('ym_ext_nav_labels_v1')||'{}');}catch(_){}map[params.navId]=String(params.label||'');localStorage.setItem('ym_ext_nav_labels_v1',JSON.stringify(map));document.querySelectorAll('[data-nav=\"'+params.navId+'\"]').forEach(function(b){var s=b.querySelector('span');if(s)s.textContent=params.label;});return map;}",
   "runnable": true
  },
  {
   "id": "ui.click",
   "category": "UI 布局与组件 API",
   "name": "ui.click",
   "title": "模拟点击指定 UI 组件按钮",
   "kind": "umApi",
   "cmd": "ui.click",
   "params": {
    "selector": "#ph-top-menu"
   },
   "code": "function(params){var n=document.querySelector(params.selector||'');if(!n)return{clicked:false};n.click();return{clicked:true};}",
   "runnable": true
  },
  {
   "id": "ui.remove",
   "category": "UI 布局与组件 API",
   "name": "ui.remove",
   "title": "删除指定 UI 组件 DOM 节点",
   "kind": "umApi",
   "cmd": "ui.remove",
   "params": {
    "selector": ".nonexistent-class"
   },
   "code": "function(params){var nodes=document.querySelectorAll(params.selector||'.__never_match__');nodes.forEach(function(n){n.remove();});return{removed:nodes.length};}",
   "runnable": true
  },
  {
   "id": "ui.layoutProfile",
   "category": "UI 布局与组件 API",
   "name": "ui.layoutProfile",
   "title": "导出当前「调整界面」布局配置 JSON（LayoutEditor.profile）",
   "kind": "umApi",
   "cmd": "ui.layoutProfile",
   "params": {},
   "code": "function(){return window.LayoutEditor?LayoutEditor.profile():null;}",
   "runnable": true
  },
  {
   "id": "ui.saveLayoutProfile",
   "category": "UI 布局与组件 API",
   "name": "ui.saveLayoutProfile",
   "title": "导入并应用「调整界面」布局配置 JSON（可改全局分组排版与按钮样式）",
   "kind": "umApi",
   "cmd": "ui.saveLayoutProfile",
   "params": {
    "profile": {}
   },
   "code": "function(params){if(!window.LayoutEditor)throw new Error('LayoutEditor 未加载');return LayoutEditor.save(params.profile||params);}",
   "runnable": true
  },
  {
   "id": "ui.startLayoutEditor",
   "category": "UI 布局与组件 API",
   "name": "ui.startLayoutEditor",
   "title": "打开软件内置实时拖拽布局编辑器（拖动、排序、改图标文字）",
   "kind": "umApi",
   "cmd": "ui.startLayoutEditor",
   "params": {},
   "code": "function(){if(!window.LayoutEditor)throw new Error('LayoutEditor 未加载');LayoutEditor.start();return{started:true};}",
   "runnable": true
  },
  {
   "id": "ui.openSettingsModal",
   "category": "UI 布局与组件 API",
   "name": "ui.openSettingsModal",
   "title": "修改音乐/播放器设置项（直接读写 Settings）",
   "kind": "umApi",
   "cmd": "ui.openSettingsModal",
   "params": {
    "key": "musicBubble",
    "value": true
   },
   "code": "function(params){Settings.set(params.key,params.value);return{key:params.key,value:Settings.get(params.key)};}",
   "runnable": true
  },
  {
   "id": "um.importVideoSource",
   "category": "精选功能 API",
   "name": "source.importVideoSource",
   "title": "一键导入视频源（自动识别 TVBox JSON / 优幕 JS 或 ZIP）",
   "kind": "umApi",
   "cmd": "um.importVideoSource",
   "params": {
    "url": "https://",
    "name": "自定义源"
   },
   "code": "async function run(params) {\n  var url = String(params.url || '').trim();\n  var name = String(params.name || '').trim();\n  var text = params.text || '';\n  if (!url && !text) throw new Error('请提供 url 或 text');\n  var isJson = text || /\\.json(\\?|$)/i.test(url) || /aowu|gege|feimao|tvbox/i.test(url);\n  if (isJson) {\n    var t = text;\n    if (!t) { var r = await call('net.request', { method: 'GET', url: url }); t = r.body || r.text || ''; }\n    if (t && t.indexOf('sites') >= 0) return await TvBox.addCustomLink(name, url, t);\n  }\n  return await call('modules.installUrl', { url: url });\n}",
   "runnable": true
  },
  {
   "id": "um.importTvboxJsonUrl",
   "category": "精选功能 API",
   "name": "TvBox.addCustomLink",
   "title": "导入 TVBox / 影视仓 JSON 订阅链接（肥猫 / aowu.json 等）",
   "kind": "umApi",
   "cmd": "um.importTvboxJsonUrl",
   "params": {
    "name": "自定义配置",
    "url": "https://"
   },
   "code": "async function run(params) {\n  var link = await TvBox.addCustomLink(params.name || '', params.url || '', params.text || null);\n  try { toast('已导入 TVBox 配置：' + (link.name || '')); } catch (_) {}\n  return link;\n}",
   "runnable": true
  },
  {
   "id": "um.importTvboxJsonText",
   "category": "精选功能 API",
   "name": "TvBox.addCustomLink(text)",
   "title": "导入 TVBox JSON 文本内容",
   "kind": "umApi",
   "cmd": "um.importTvboxJsonText",
   "params": {
    "name": "粘贴配置",
    "text": "{\"sites\":[]}"
   },
   "code": "async function run(params) {\n  return await TvBox.addCustomLink(params.name || '', '', params.text || '');\n}",
   "runnable": true
  },
  {
   "id": "um.importPluginModuleUrl",
   "category": "精选功能 API",
   "name": "modules.installUrl",
   "title": "通过链接导入视频源 JS / ZIP 模块插件",
   "kind": "umApi",
   "cmd": "um.importPluginModuleUrl",
   "params": {
    "url": "https://"
   },
   "code": "async function run(params) {\n  var res = await call('modules.installUrl', { url: params.url });\n  try { Events.fire('modulesChanged', {}); } catch (_) {}\n  return res;\n}",
   "runnable": true
  },
  {
   "id": "um.searchUi",
   "category": "精选功能 API",
   "name": "Router.push('search', {query})",
   "title": "调用软件全局搜索页面搜索关键词",
   "kind": "umApi",
   "cmd": "um.searchUi",
   "params": {
    "keyword": "斗罗大陆",
    "source": ""
   },
   "code": "function run(params) {\n  var kw = String(params.keyword || params.query || '');\n  var p = { query: kw };\n  if (params.source) p.source = params.source;\n  Router.push('search', p);\n  return { opened: 'search', params: p };\n}",
   "runnable": true
  },
  {
   "id": "um.searchBridge",
   "category": "精选功能 API",
   "name": "source.search",
   "title": "直接调用指定视频源接口搜索影视并返回结果 JSON",
   "kind": "umApi",
   "cmd": "um.searchBridge",
   "params": {
    "source": "",
    "query": "斗罗大陆",
    "page": 1
   },
   "code": "async function run(params) {\n  return await call('source.search', { source: params.source || '', query: params.query || params.keyword || '', page: Number(params.page || 1) });\n}",
   "runnable": true
  },
  {
   "id": "um.pluginCenterDownload",
   "category": "精选功能 API",
   "name": "pluginCenter.download",
   "title": "下载并安装插件中心插件",
   "kind": "umApi",
   "cmd": "um.pluginCenterDownload",
   "params": {
    "key": "",
    "activate": true
   },
   "code": "async function run(params) {\n  return await call('pluginCenter.download', { key: params.key || '', activate: params.activate !== false });\n}",
   "runnable": true
  },
  {
   "id": "um.expandOpen",
   "category": "拓展运行时 API",
   "name": "expand.open + ExpandRuntime",
   "title": "按拓展 key 打开全屏拓展包（有更新时拦截并提示更新）",
   "kind": "umApi",
   "cmd": "um.expandOpen",
   "params": {
    "key": ""
   },
   "code": "function run(params) {\n  ExpandRuntime.open(String(params.key || ''));\n  return { opening: params.key };\n}",
   "runnable": true
  },
  {
   "id": "um.expandClose",
   "category": "拓展运行时 API",
   "name": "ExpandRuntime.close",
   "title": "关闭当前全屏拓展页面并恢复软件原界面",
   "kind": "umApi",
   "cmd": "um.expandClose",
   "params": {},
   "code": "function run() { ExpandRuntime.close(); return { closed: true }; }",
   "runnable": true
  },
  {
   "id": "page._pluginCenterSingle",
   "category": "页面路由 API",
   "name": "Router.push(\"_pluginCenterSingle\", params)",
   "title": "打开软件页面：_pluginCenterSingle",
   "kind": "umApi",
   "cmd": "page._pluginCenterSingle",
   "params": {},
   "code": "function run(params) { Router.push('_pluginCenterSingle', params || {}); return { page: '_pluginCenterSingle' }; }",
   "targetPage": "_pluginCenterSingle",
   "runnable": true
  },
  {
   "id": "page.about",
   "category": "页面路由 API",
   "name": "Router.push(\"about\", params)",
   "title": "打开软件页面：about",
   "kind": "umApi",
   "cmd": "page.about",
   "params": {},
   "code": "function run(params) { Router.push('about', params || {}); return { page: 'about' }; }",
   "targetPage": "about",
   "runnable": true
  },
  {
   "id": "page.apiCenter",
   "category": "页面路由 API",
   "name": "Router.push(\"apiCenter\", params)",
   "title": "打开软件页面：apiCenter",
   "kind": "umApi",
   "cmd": "page.apiCenter",
   "params": {},
   "code": "function run(params) { Router.push('apiCenter', params || {}); return { page: 'apiCenter' }; }",
   "targetPage": "apiCenter",
   "runnable": true
  },
  {
   "id": "page.apiDocs",
   "category": "页面路由 API",
   "name": "Router.push(\"apiDocs\", params)",
   "title": "打开软件页面：apiDocs",
   "kind": "umApi",
   "cmd": "page.apiDocs",
   "params": {},
   "code": "function run(params) { Router.push('apiDocs', params || {}); return { page: 'apiDocs' }; }",
   "targetPage": "apiDocs",
   "runnable": true
  },
  {
   "id": "page.appearance",
   "category": "页面路由 API",
   "name": "Router.push(\"appearance\", params)",
   "title": "打开软件页面：appearance",
   "kind": "umApi",
   "cmd": "page.appearance",
   "params": {},
   "code": "function run(params) { Router.push('appearance', params || {}); return { page: 'appearance' }; }",
   "targetPage": "appearance",
   "runnable": true
  },
  {
   "id": "page.category",
   "category": "页面路由 API",
   "name": "Router.push(\"category\", params)",
   "title": "打开软件页面：category",
   "kind": "umApi",
   "cmd": "page.category",
   "params": {},
   "code": "function run(params) { Router.push('category', params || {}); return { page: 'category' }; }",
   "targetPage": "category",
   "runnable": true
  },
  {
   "id": "page.cloudBackup",
   "category": "页面路由 API",
   "name": "Router.push(\"cloudBackup\", params)",
   "title": "打开软件页面：cloudBackup",
   "kind": "umApi",
   "cmd": "page.cloudBackup",
   "params": {},
   "code": "function run(params) { Router.push('cloudBackup', params || {}); return { page: 'cloudBackup' }; }",
   "targetPage": "cloudBackup",
   "runnable": true
  },
  {
   "id": "page.danmakuSettings",
   "category": "页面路由 API",
   "name": "Router.push(\"danmakuSettings\", params)",
   "title": "打开软件页面：danmakuSettings",
   "kind": "umApi",
   "cmd": "page.danmakuSettings",
   "params": {},
   "code": "function run(params) { Router.push('danmakuSettings', params || {}); return { page: 'danmakuSettings' }; }",
   "targetPage": "danmakuSettings",
   "runnable": true
  },
  {
   "id": "page.dataManagement",
   "category": "页面路由 API",
   "name": "Router.push(\"dataManagement\", params)",
   "title": "打开软件页面：dataManagement",
   "kind": "umApi",
   "cmd": "page.dataManagement",
   "params": {},
   "code": "function run(params) { Router.push('dataManagement', params || {}); return { page: 'dataManagement' }; }",
   "targetPage": "dataManagement",
   "runnable": true
  },
  {
   "id": "page.detail",
   "category": "页面路由 API",
   "name": "Router.push(\"detail\", params)",
   "title": "打开软件页面：detail",
   "kind": "umApi",
   "cmd": "page.detail",
   "params": {},
   "code": "function run(params) { Router.push('detail', params || {}); return { page: 'detail' }; }",
   "targetPage": "detail",
   "runnable": true
  },
  {
   "id": "page.discover",
   "category": "页面路由 API",
   "name": "Router.push(\"discover\", params)",
   "title": "打开软件页面：discover",
   "kind": "umApi",
   "cmd": "page.discover",
   "params": {},
   "code": "function run(params) { Router.push('discover', params || {}); return { page: 'discover' }; }",
   "targetPage": "discover",
   "runnable": true
  },
  {
   "id": "page.downloads",
   "category": "页面路由 API",
   "name": "Router.push(\"downloads\", params)",
   "title": "打开软件页面：downloads",
   "kind": "umApi",
   "cmd": "page.downloads",
   "params": {},
   "code": "function run(params) { Router.push('downloads', params || {}); return { page: 'downloads' }; }",
   "targetPage": "downloads",
   "runnable": true
  },
  {
   "id": "page.expandCenter",
   "category": "页面路由 API",
   "name": "Router.push(\"expandCenter\", params)",
   "title": "打开软件页面：expandCenter",
   "kind": "umApi",
   "cmd": "page.expandCenter",
   "params": {},
   "code": "function run(params) { Router.push('expandCenter', params || {}); return { page: 'expandCenter' }; }",
   "targetPage": "expandCenter",
   "runnable": true
  },
  {
   "id": "page.favorites",
   "category": "页面路由 API",
   "name": "Router.push(\"favorites\", params)",
   "title": "打开软件页面：favorites",
   "kind": "umApi",
   "cmd": "page.favorites",
   "params": {},
   "code": "function run(params) { Router.push('favorites', params || {}); return { page: 'favorites' }; }",
   "targetPage": "favorites",
   "runnable": true
  },
  {
   "id": "page.folder",
   "category": "页面路由 API",
   "name": "Router.push(\"folder\", params)",
   "title": "打开软件页面：folder",
   "kind": "umApi",
   "cmd": "page.folder",
   "params": {},
   "code": "function run(params) { Router.push('folder', params || {}); return { page: 'folder' }; }",
   "targetPage": "folder",
   "runnable": true
  },
  {
   "id": "page.gridLayout",
   "category": "页面路由 API",
   "name": "Router.push(\"gridLayout\", params)",
   "title": "打开软件页面：gridLayout",
   "kind": "umApi",
   "cmd": "page.gridLayout",
   "params": {},
   "code": "function run(params) { Router.push('gridLayout', params || {}); return { page: 'gridLayout' }; }",
   "targetPage": "gridLayout",
   "runnable": true
  },
  {
   "id": "page.history",
   "category": "页面路由 API",
   "name": "Router.push(\"history\", params)",
   "title": "打开软件页面：history",
   "kind": "umApi",
   "cmd": "page.history",
   "params": {},
   "code": "function run(params) { Router.push('history', params || {}); return { page: 'history' }; }",
   "targetPage": "history",
   "runnable": true
  },
  {
   "id": "page.home",
   "category": "页面路由 API",
   "name": "Router.push(\"home\", params)",
   "title": "打开软件页面：home",
   "kind": "umApi",
   "cmd": "page.home",
   "params": {},
   "code": "function run(params) { Router.push('home', params || {}); return { page: 'home' }; }",
   "targetPage": "home",
   "runnable": true
  },
  {
   "id": "page.layoutEditor",
   "category": "页面路由 API",
   "name": "Router.push(\"layoutEditor\", params)",
   "title": "打开软件页面：layoutEditor",
   "kind": "umApi",
   "cmd": "page.layoutEditor",
   "params": {},
   "code": "function run(params) { Router.push('layoutEditor', params || {}); return { page: 'layoutEditor' }; }",
   "targetPage": "layoutEditor",
   "runnable": true
  },
  {
   "id": "page.layoutWidth",
   "category": "页面路由 API",
   "name": "Router.push(\"layoutWidth\", params)",
   "title": "打开软件页面：layoutWidth",
   "kind": "umApi",
   "cmd": "page.layoutWidth",
   "params": {},
   "code": "function run(params) { Router.push('layoutWidth', params || {}); return { page: 'layoutWidth' }; }",
   "targetPage": "layoutWidth",
   "runnable": true
  },
  {
   "id": "page.library",
   "category": "页面路由 API",
   "name": "Router.push(\"library\", params)",
   "title": "打开软件页面：library",
   "kind": "umApi",
   "cmd": "page.library",
   "params": {},
   "code": "function run(params) { Router.push('library', params || {}); return { page: 'library' }; }",
   "targetPage": "library",
   "runnable": true
  },
  {
   "id": "page.live",
   "category": "页面路由 API",
   "name": "Router.push(\"live\", params)",
   "title": "打开软件页面：live",
   "kind": "umApi",
   "cmd": "page.live",
   "params": {},
   "code": "function run(params) { Router.push('live', params || {}); return { page: 'live' }; }",
   "targetPage": "live",
   "runnable": true
  },
  {
   "id": "page.liveSources",
   "category": "页面路由 API",
   "name": "Router.push(\"liveSources\", params)",
   "title": "打开软件页面：liveSources",
   "kind": "umApi",
   "cmd": "page.liveSources",
   "params": {},
   "code": "function run(params) { Router.push('liveSources', params || {}); return { page: 'liveSources' }; }",
   "targetPage": "liveSources",
   "runnable": true
  },
  {
   "id": "page.logs",
   "category": "页面路由 API",
   "name": "Router.push(\"logs\", params)",
   "title": "打开软件页面：logs",
   "kind": "umApi",
   "cmd": "page.logs",
   "params": {},
   "code": "function run(params) { Router.push('logs', params || {}); return { page: 'logs' }; }",
   "targetPage": "logs",
   "runnable": true
  },
  {
   "id": "page.playback",
   "category": "页面路由 API",
   "name": "Router.push(\"playback\", params)",
   "title": "打开软件页面：playback",
   "kind": "umApi",
   "cmd": "page.playback",
   "params": {},
   "code": "function run(params) { Router.push('playback', params || {}); return { page: 'playback' }; }",
   "targetPage": "playback",
   "runnable": true
  },
  {
   "id": "page.player",
   "category": "页面路由 API",
   "name": "Router.push(\"player\", params)",
   "title": "打开软件页面：player",
   "kind": "umApi",
   "cmd": "page.player",
   "params": {},
   "code": "function run(params) { Router.push('player', params || {}); return { page: 'player' }; }",
   "targetPage": "player",
   "runnable": true
  },
  {
   "id": "page.pluginCenter",
   "category": "页面路由 API",
   "name": "Router.push(\"pluginCenter\", params)",
   "title": "打开软件页面：pluginCenter",
   "kind": "umApi",
   "cmd": "page.pluginCenter",
   "params": {},
   "code": "function run(params) { Router.push('pluginCenter', params || {}); return { page: 'pluginCenter' }; }",
   "targetPage": "pluginCenter",
   "runnable": true
  },
  {
   "id": "page.search",
   "category": "页面路由 API",
   "name": "Router.push(\"search\", params)",
   "title": "打开软件页面：search",
   "kind": "umApi",
   "cmd": "page.search",
   "params": {
    "query": "关键词"
   },
   "code": "function run(params) { Router.push('search', params || {}); return { page: 'search' }; }",
   "targetPage": "search",
   "runnable": true
  },
  {
   "id": "page.settings",
   "category": "页面路由 API",
   "name": "Router.push(\"settings\", params)",
   "title": "打开软件页面：settings",
   "kind": "umApi",
   "cmd": "page.settings",
   "params": {},
   "code": "function run(params) { Router.push('settings', params || {}); return { page: 'settings' }; }",
   "targetPage": "settings",
   "runnable": true
  },
  {
   "id": "page.shortcuts",
   "category": "页面路由 API",
   "name": "Router.push(\"shortcuts\", params)",
   "title": "打开软件页面：shortcuts",
   "kind": "umApi",
   "cmd": "page.shortcuts",
   "params": {},
   "code": "function run(params) { Router.push('shortcuts', params || {}); return { page: 'shortcuts' }; }",
   "targetPage": "shortcuts",
   "runnable": true
  },
  {
   "id": "page.softwareFrameRate",
   "category": "页面路由 API",
   "name": "Router.push(\"softwareFrameRate\", params)",
   "title": "打开软件页面：softwareFrameRate",
   "kind": "umApi",
   "cmd": "page.softwareFrameRate",
   "params": {},
   "code": "function run(params) { Router.push('softwareFrameRate', params || {}); return { page: 'softwareFrameRate' }; }",
   "targetPage": "softwareFrameRate",
   "runnable": true
  },
  {
   "id": "page.sourceFilePage",
   "category": "页面路由 API",
   "name": "Router.push(\"sourceFilePage\", params)",
   "title": "打开软件页面：sourceFilePage",
   "kind": "umApi",
   "cmd": "page.sourceFilePage",
   "params": {},
   "code": "function run(params) { Router.push('sourceFilePage', params || {}); return { page: 'sourceFilePage' }; }",
   "targetPage": "sourceFilePage",
   "runnable": true
  },
  {
   "id": "page.sourceLanPage",
   "category": "页面路由 API",
   "name": "Router.push(\"sourceLanPage\", params)",
   "title": "打开软件页面：sourceLanPage",
   "kind": "umApi",
   "cmd": "page.sourceLanPage",
   "params": {},
   "code": "function run(params) { Router.push('sourceLanPage', params || {}); return { page: 'sourceLanPage' }; }",
   "targetPage": "sourceLanPage",
   "runnable": true
  },
  {
   "id": "page.sourceManualPage",
   "category": "页面路由 API",
   "name": "Router.push(\"sourceManualPage\", params)",
   "title": "打开软件页面：sourceManualPage",
   "kind": "umApi",
   "cmd": "page.sourceManualPage",
   "params": {},
   "code": "function run(params) { Router.push('sourceManualPage', params || {}); return { page: 'sourceManualPage' }; }",
   "targetPage": "sourceManualPage",
   "runnable": true
  },
  {
   "id": "page.sourceRepoPage",
   "category": "页面路由 API",
   "name": "Router.push(\"sourceRepoPage\", params)",
   "title": "打开软件页面：sourceRepoPage",
   "kind": "umApi",
   "cmd": "page.sourceRepoPage",
   "params": {},
   "code": "function run(params) { Router.push('sourceRepoPage', params || {}); return { page: 'sourceRepoPage' }; }",
   "targetPage": "sourceRepoPage",
   "runnable": true
  },
  {
   "id": "page.sourceTvboxFilePage",
   "category": "页面路由 API",
   "name": "Router.push(\"sourceTvboxFilePage\", params)",
   "title": "打开软件页面：sourceTvboxFilePage",
   "kind": "umApi",
   "cmd": "page.sourceTvboxFilePage",
   "params": {},
   "code": "function run(params) { Router.push('sourceTvboxFilePage', params || {}); return { page: 'sourceTvboxFilePage' }; }",
   "targetPage": "sourceTvboxFilePage",
   "runnable": true
  },
  {
   "id": "page.sourceTvboxUrlPage",
   "category": "页面路由 API",
   "name": "Router.push(\"sourceTvboxUrlPage\", params)",
   "title": "打开软件页面：sourceTvboxUrlPage",
   "kind": "umApi",
   "cmd": "page.sourceTvboxUrlPage",
   "params": {},
   "code": "function run(params) { Router.push('sourceTvboxUrlPage', params || {}); return { page: 'sourceTvboxUrlPage' }; }",
   "targetPage": "sourceTvboxUrlPage",
   "runnable": true
  },
  {
   "id": "page.sources",
   "category": "页面路由 API",
   "name": "Router.push(\"sources\", params)",
   "title": "打开软件页面：sources",
   "kind": "umApi",
   "cmd": "page.sources",
   "params": {},
   "code": "function run(params) { Router.push('sources', params || {}); return { page: 'sources' }; }",
   "targetPage": "sources",
   "runnable": true
  },
  {
   "id": "page.updateLog",
   "category": "页面路由 API",
   "name": "Router.push(\"updateLog\", params)",
   "title": "打开软件页面：updateLog",
   "kind": "umApi",
   "cmd": "page.updateLog",
   "params": {},
   "code": "function run(params) { Router.push('updateLog', params || {}); return { page: 'updateLog' }; }",
   "targetPage": "updateLog",
   "runnable": true
  },
  {
   "id": "page.watchTogether",
   "category": "页面路由 API",
   "name": "Router.push(\"watchTogether\", params)",
   "title": "打开软件页面：watchTogether",
   "kind": "umApi",
   "cmd": "page.watchTogether",
   "params": {},
   "code": "function run(params) { Router.push('watchTogether', params || {}); return { page: 'watchTogether' }; }",
   "targetPage": "watchTogether",
   "runnable": true
  },
  {
   "id": "page.winKernels",
   "category": "页面路由 API",
   "name": "Router.push(\"winKernels\", params)",
   "title": "打开软件页面：winKernels",
   "kind": "umApi",
   "cmd": "page.winKernels",
   "params": {},
   "code": "function run(params) { Router.push('winKernels', params || {}); return { page: 'winKernels' }; }",
   "targetPage": "winKernels",
   "runnable": true
  },
  {
   "id": "page.ygAiConfig",
   "category": "页面路由 API",
   "name": "Router.push(\"ygAiConfig\", params)",
   "title": "打开软件页面：ygAiConfig",
   "kind": "umApi",
   "cmd": "page.ygAiConfig",
   "params": {},
   "code": "function run(params) { Router.push('ygAiConfig', params || {}); return { page: 'ygAiConfig' }; }",
   "targetPage": "ygAiConfig",
   "runnable": true
  },
  {
   "id": "page.yuanGou",
   "category": "页面路由 API",
   "name": "Router.push(\"yuanGou\", params)",
   "title": "打开软件页面：yuanGou",
   "kind": "umApi",
   "cmd": "page.yuanGou",
   "params": {},
   "code": "function run(params) { Router.push('yuanGou', params || {}); return { page: 'yuanGou' }; }",
   "targetPage": "yuanGou",
   "runnable": true
  },
  {
   "id": "page.yuanGouCreate",
   "category": "页面路由 API",
   "name": "Router.push(\"yuanGouCreate\", params)",
   "title": "打开软件页面：yuanGouCreate",
   "kind": "umApi",
   "cmd": "page.yuanGouCreate",
   "params": {},
   "code": "function run(params) { Router.push('yuanGouCreate', params || {}); return { page: 'yuanGouCreate' }; }",
   "targetPage": "yuanGouCreate",
   "runnable": true
  },
  {
   "id": "page.yuanGouDirect",
   "category": "页面路由 API",
   "name": "Router.push(\"yuanGouDirect\", params)",
   "title": "打开软件页面：yuanGouDirect",
   "kind": "umApi",
   "cmd": "page.yuanGouDirect",
   "params": {},
   "code": "function run(params) { Router.push('yuanGouDirect', params || {}); return { page: 'yuanGouDirect' }; }",
   "targetPage": "yuanGouDirect",
   "runnable": true
  },
  {
   "id": "expand.rt.call",
   "category": "拓展运行时 API",
   "name": "UmExpand / UMExpand",
   "title": "在拓展包内或 API 页直接调用任意宿主 Bridge API（如导入视频源、搜索、读插件列表）",
   "kind": "umApi",
   "cmd": "expand.rt.call",
   "params": {
    "method": "app.info",
    "params": {}
   },
   "code": "async function run(params) { return await call(params.method || 'app.info', params.params || {}); }",
   "runnable": true
  },
  {
   "id": "expand.rt.ui",
   "category": "拓展运行时 API",
   "name": "UmExpand / UMExpand",
   "title": "在拓展包内或 API 页调用 UMExpandAPI 修改主软件 UI 布局/组件（改导航排序、注入 CSS 等）",
   "kind": "umApi",
   "cmd": "expand.rt.ui",
   "params": {
    "cmd": "ui.setCssVars",
    "params": {
     "vars": {
      "--primary": "#fb7299"
     }
    }
   },
   "code": "async function run(params) { return await window.UMExpandAPI.run(params.cmd || 'ui.inspectTree', params.params || {}); }",
   "runnable": true
  },
  {
   "id": "expand.rt.http",
   "category": "拓展运行时 API",
   "name": "UmExpand / UMExpand",
   "title": "在拓展包内发起原生 HTTP 请求（绕过浏览器 CORS，支持 GET/POST/Headers）",
   "kind": "umApi",
   "cmd": "expand.rt.http",
   "params": {
    "url": "https://example.com",
    "method": "GET"
   },
   "code": "async function run(params) { return await call('expand.http', params || {}); }",
   "runnable": true
  },
  {
   "id": "expand.rt.back",
   "category": "拓展运行时 API",
   "name": "UmExpand / UMExpand",
   "title": "拓展包内逐级返回上一级页面（等同 Android 返回键 / Windows Esc）",
   "kind": "umApi",
   "cmd": "expand.rt.back",
   "params": {},
   "code": "function run() { if (window.ExpandRuntime && ExpandRuntime.isOpen()) return ExpandRuntime.handleBack(); return { handled: false, hint: '当前没有打开的拓展页面' }; }",
   "runnable": true
  },
  {
   "id": "bridge.yg.wsInit",
   "category": "核心后端 Bridge API",
   "name": "yg.wsInit",
   "title": "核心后端 · 接口 yg.wsInit",
   "method": "yg.wsInit",
   "kind": "bridge",
   "params": {
    "taskId": "task_",
    "title": "untitled"
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"yg.wsInit\" -> {\n                val taskId = p.optString(\"taskId\", \"task_\" + System.currentTimeMillis()).replace(Regex(\"[^A-Za-z0-9_-]\"), \"\").take(24).ifBlank { \"task\" }\n                val rawTitle = p.optString(\"title\", \"untitled\")\n                val safeTitle = rawTitle.replace(Regex(\"[\\\\\\\\/:*?\\\"<>|\\\\p{Cntrl}]\"), \"_\").trim().take(24).ifBlank { \"rule\" }\n                val folderName = \"${taskId}_${safeTitle}\"\n                val root = ygWsRootDir(p)\n                val dir = File(root, folderName)\n                synchronized(ygWsLock) {\n                    dir.mkdirs()\n                    File(dir, \"samples\").mkdirs()\n                    File(dir, \"images\").mkdirs()\n                    File(dir, \"history\").mkdirs()\n                    val readme = File(dir, \"README.txt\")\n                    if (!readme.exists()) {\n                        readme.writeText(\"优幕 · 源构工坊本地工作文件夹\\n\\n\" +\n                            \"这个文件夹由源构工坊自动创建和管理（工作模式与豆包办公模式相同）。\\n\" +\n                            \"- requirement.md：你的原始需求与历次补充修改要求\\n\" +\n                            \"- main.js / manifest.json：AI 正在编写与实测的源/插件代码与清单\\n\" +\n                            \"- skeleton.js：官方契约参考骨架\\n\" +\n                            \"- notes.md：AI 记录的分析笔记与已确认接口规律\\n\" +\n                            \"- samples/：本地抓取的真实网页样本 HTML（未删减）与样本索引 index.json\\n\" +\n                            \"- images/：你上传/粘贴的参考图片\\n\" +\n                            \"- history/：每次实测前的历史代码快照（出错可回溯）\\n\" +\n                            \"- report.json：最近一次本地沙箱实测门禁报告\\n\" +\n                            \"- task.json：当前任务进度、Token 与用时统计\\n\" +\n            \n    // ...（其余实现见 Core.kt）",
   "runnable": true
  },
  {
   "id": "bridge.yg.wsWrite",
   "category": "核心后端 Bridge API",
   "name": "yg.wsWrite",
   "title": "核心后端 · 接口 yg.wsWrite",
   "method": "yg.wsWrite",
   "kind": "bridge",
   "params": {
    "dir": "",
    "path": "",
    "append": false,
    "base64": "",
    "text": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"yg.wsWrite\" -> {\n                val f = ygWsSafeFile(p.optString(\"dir\"), p.optString(\"path\"))\n                val append = p.optBoolean(\"append\", false)\n                synchronized(ygWsLock) {\n                    if (append) {\n                        f.parentFile?.mkdirs()\n                        val bytes = if (p.has(\"base64\") && p.optString(\"base64\").isNotEmpty()) Compat.b64Decode(p.optString(\"base64\"))\n                            else p.optString(\"text\", \"\").toByteArray(Charsets.UTF_8)\n                        f.appendBytes(bytes)\n                    } else {\n                        val bytes = if (p.has(\"base64\") && p.optString(\"base64\").isNotEmpty()) Compat.b64Decode(p.optString(\"base64\"))\n                            else p.optString(\"text\", \"\").toByteArray(Charsets.UTF_8)\n                        ygWsAtomicWrite(f, bytes)\n                    }\n                }\n                return JSONObject().put(\"ok\", true).put(\"path\", f.canonicalPath).put(\"size\", f.length())\n            }",
   "runnable": true
  },
  {
   "id": "bridge.yg.wsRead",
   "category": "核心后端 Bridge API",
   "name": "yg.wsRead",
   "title": "核心后端 · 接口 yg.wsRead",
   "method": "yg.wsRead",
   "kind": "bridge",
   "params": {
    "dir": "",
    "path": "",
    "asBase64": false,
    "offset": 0,
    "length": 0
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"yg.wsRead\" -> {\n                val f = ygWsSafeFile(p.optString(\"dir\"), p.optString(\"path\"))\n                if (!f.exists() || f.isDirectory) return JSONObject().put(\"ok\", false).put(\"error\", \"文件不存在：\" + p.optString(\"path\")).put(\"text\", \"\")\n                if (p.optBoolean(\"asBase64\", false)) {\n                    val bytes = f.readBytes()\n                    if (bytes.size > 6 * 1024 * 1024) return JSONObject().put(\"ok\", false).put(\"error\", \"图片文件过大\")\n                    return JSONObject().put(\"ok\", true).put(\"base64\", Compat.b64Encode(bytes)).put(\"size\", bytes.size)\n                }\n                val text = String(f.readBytes(), Charsets.UTF_8)\n                val total = text.length\n                val off = p.optInt(\"offset\", 0).coerceIn(0, total)\n                val len = p.optInt(\"length\", 8000).coerceIn(1, 80000)\n                val end = minOf(total, off + len)\n                return JSONObject().put(\"ok\", true).put(\"text\", text.substring(off, end)).put(\"offset\", off).put(\"totalChars\", total).put(\"eof\", end >= total).put(\"size\", f.length())\n            }",
   "runnable": true
  },
  {
   "id": "bridge.yg.wsList",
   "category": "核心后端 Bridge API",
   "name": "yg.wsList",
   "title": "核心后端 · 接口 yg.wsList",
   "method": "yg.wsList",
   "kind": "bridge",
   "params": {
    "dir": "",
    "path": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"yg.wsList\" -> {\n                val base = ygWsSafeFile(p.optString(\"dir\"), p.optString(\"path\", \"\"))\n                val arr = JSONArray()\n                if (base.exists()) {\n                    val baseCanon = base.canonicalPath\n                    val list = ArrayList<File>()\n                    fun walk(d: File, depth: Int) {\n                        if (depth > 4 || list.size > 600) return\n                        val ch = d.listFiles() ?: return\n                        for (c in ch) {\n                            if (list.size > 600) break\n                            list.add(c)\n                            if (c.isDirectory) walk(c, depth + 1)\n                        }\n                    }\n                    if (base.isDirectory) walk(base, 0) else list.add(base)\n                    list.sortBy { it.name }\n                    for (c in list.sortedBy { it.canonicalPath }) {\n                        val rel = c.canonicalPath.removePrefix(baseCanon).trimStart('\\\\', '/').replace('\\\\', '/')\n                        arr.put(JSONObject().put(\"path\", rel).put(\"size\", if (c.isDirectory) 0 else c.length()).put(\"isDir\", c.isDirectory).put(\"mtime\", c.lastModified()))\n                    }\n                }\n                return JSONObject().put(\"ok\", true).put(\"files\", arr)\n            }",
   "runnable": true
  },
  {
   "id": "bridge.yg.wsDelete",
   "category": "核心后端 Bridge API",
   "name": "yg.wsDelete",
   "title": "核心后端 · 接口 yg.wsDelete",
   "method": "yg.wsDelete",
   "kind": "bridge",
   "params": {
    "dir": "",
    "path": "",
    "deleteRoot": false
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"yg.wsDelete\" -> {\n                val f = ygWsSafeFile(p.optString(\"dir\"), p.optString(\"path\", \"\"))\n                if (f.canonicalPath == File(p.optString(\"dir\")).canonicalPath && !p.optBoolean(\"deleteRoot\", false)) {\n                    return JSONObject().put(\"ok\", false).put(\"error\", \"拒绝删除整个工作区（未指定 deleteRoot）\")\n                }\n                synchronized(ygWsLock) {\n                    fun rm(x: File) { if (x.isDirectory) x.listFiles()?.forEach { rm(it) }; x.delete() }\n                    if (f.exists()) rm(f)\n                }\n                return JSONObject().put(\"ok\", true)\n            }",
   "runnable": true
  },
  {
   "id": "bridge.yg.wsOpen",
   "category": "核心后端 Bridge API",
   "name": "yg.wsOpen",
   "title": "核心后端 · 接口 yg.wsOpen",
   "method": "yg.wsOpen",
   "kind": "bridge",
   "params": {
    "dir": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"yg.wsOpen\" -> {\n                val dir = p.optString(\"dir\")\n                if (dir.isBlank() || !File(dir).exists()) return JSONObject().put(\"ok\", false).put(\"error\", \"工作目录不存在\")\n                val canOpen = platformName != \"android\"\n                if (canOpen) {\n                    runCatching {\n                        when (platformName) {",
   "runnable": true
  },
  {
   "id": "bridge.windows",
   "category": "核心后端 Bridge API",
   "name": "windows",
   "title": "核心后端 · 接口 windows",
   "method": "windows",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"windows\" -> ProcessBuilder(\"explorer.exe\", dir).start()",
   "runnable": true
  },
  {
   "id": "bridge.macos",
   "category": "核心后端 Bridge API",
   "name": "macos",
   "title": "核心后端 · 接口 macos",
   "method": "macos",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"macos\" -> ProcessBuilder(\"open\", dir).start()",
   "runnable": true
  },
  {
   "id": "bridge.yg.http",
   "category": "核心后端 Bridge API",
   "name": "yg.http",
   "title": "核心后端 · 代理发起 HTTP 请求（yg.http）",
   "method": "yg.http",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"yg.http\" -> return ygHttpHandle(p)",
   "runnable": true
  },
  {
   "id": "bridge.yg.renderPage",
   "category": "核心后端 Bridge API",
   "name": "yg.renderPage",
   "title": "核心后端 · 接口 yg.renderPage",
   "method": "yg.renderPage",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"yg.renderPage\" -> return WebRenderBridge.render(p)",
   "runnable": true
  },
  {
   "id": "bridge.yg.httpProgress",
   "category": "核心后端 Bridge API",
   "name": "yg.httpProgress",
   "title": "核心后端 · 接口 yg.httpProgress",
   "method": "yg.httpProgress",
   "kind": "bridge",
   "params": {
    "cancelKey": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"yg.httpProgress\" -> {\n                val key = p.optString(\"cancelKey\", \"\")\n                val st = ygStreamStats[key]\n                return JSONObject().put(\"chars\", st?.optLong(\"chars\", 0L) ?: 0L)\n                    .put(\"bodyChars\", st?.optLong(\"bodyChars\", st?.optLong(\"chars\", 0L) ?: 0L) ?: 0L)\n                    .put(\"reasonChars\", st?.optLong(\"reasonChars\", 0L) ?: 0L)\n                    .put(\"startedAt\", st?.optLong(\"startedAt\", 0L) ?: 0L)\n                    .put(\"firstTokenMs\", st?.optLong(\"firstTokenMs\", -1L) ?: -1L)\n                    .put(\"done\", st?.optBoolean(\"done\", false) ?: false)\n            }",
   "runnable": true
  },
  {
   "id": "bridge.yg.cancelHttp",
   "category": "核心后端 Bridge API",
   "name": "yg.cancelHttp",
   "title": "核心后端 · 接口 yg.cancelHttp",
   "method": "yg.cancelHttp",
   "kind": "bridge",
   "params": {
    "cancelKey": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"yg.cancelHttp\" -> {\n                val key = p.optString(\"cancelKey\", \"\").trim()\n                if (key.isNotBlank()) {\n                    ygCancelledKeys.add(key)\n                    synchronized(ygHttpLock) {\n                        ygActiveCalls[key]?.forEach { runCatching { it.cancel() } }\n                        ygActiveCalls.remove(key)\n                    }\n                    ygStreamStats.remove(key)\n                    // 60 秒后清理取消标记，避免内存累积；同 key 若稍后重发由前端重新生成新 runKey 避免冲突\n                    Thread({\n                        try { Thread.sleep(60000L); ygCancelledKeys.remove(key) } catch (_: Throwable) {}\n                    }, \"yg-cancel-clean\").apply { isDaemon = true; start() }\n                }\n                return JSONObject().put(\"cancelled\", true)\n            }",
   "runnable": true
  },
  {
   "id": "bridge.yg.packZip",
   "category": "核心后端 Bridge API",
   "name": "yg.packZip",
   "title": "核心后端 · 接口 yg.packZip",
   "method": "yg.packZip",
   "kind": "bridge",
   "params": {
    "manifest": "",
    "ui": "",
    "main": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"yg.packZip\" -> {\n                val mfRaw = p.optString(\"manifest\")\n                val mfObj = runCatching { JSONObject(mfRaw) }.getOrDefault(JSONObject())\n                val uiHtml = p.optString(\"ui\", \"\")\n                if (uiHtml.isNotBlank()) {\n                    val cu = mfObj.optJSONObject(\"customUi\") ?: JSONObject().put(\"enabled\", true)\n                    if (!cu.has(\"entry\")) cu.put(\"entry\", \"ui/index.html\")\n                    cu.put(\"themeAdaptive\", cu.optBoolean(\"themeAdaptive\", true))\n                    mfObj.put(\"customUi\", cu)\n                    val tagsArr = mfObj.optJSONArray(\"tags\") ?: JSONArray()\n                    val hasTag = (0 until tagsArr.length()).any { tagsArr.optString(it).replace(\" \", \"\") == \"UI布局\" }\n                    if (!hasTag) tagsArr.put(\"UI 布局\")\n                    mfObj.put(\"tags\", tagsArr)\n                }\n                val mf = if (mfObj.length() > 0) mfObj.toString() else mfRaw\n                val mj = p.optString(\"main\")\n                val bos = java.io.ByteArrayOutputStream()\n                java.util.zip.ZipOutputStream(bos).use { z ->\n                    z.putNextEntry(java.util.zip.ZipEntry(\"manifest.json\")); z.write(mf.toByteArray(Charsets.UTF_8)); z.closeEntry()\n                    z.putNextEntry(java.util.zip.ZipEntry(\"main.js\")); z.write(mj.toByteArray(Charsets.UTF_8)); z.closeEntry()\n                    if (uiHtml.isNotBlank()) {\n                        z.putNextEntry(java.util.zip.ZipEntry(\"ui/index.html\")); z.write(uiHtml.toByteArray(Charsets.UTF_8)); z.closeEntry()\n                    }\n  \n    // ...（其余实现见 Core.kt）",
   "runnable": true
  },
  {
   "id": "bridge.yg.tasksSave",
   "category": "核心后端 Bridge API",
   "name": "yg.tasksSave",
   "title": "核心后端 · 接口 yg.tasksSave",
   "method": "yg.tasksSave",
   "kind": "bridge",
   "params": {
    "tasks": [],
    "images": {}
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"yg.tasksSave\" -> {\n                val arr = p.optJSONArray(\"tasks\") ?: JSONArray()\n                val imgs = p.optJSONObject(\"images\") ?: JSONObject()\n                val rootJ = JSONObject().put(\"version\", 2).put(\"savedAt\", System.currentTimeMillis()).put(\"tasks\", arr).put(\"images\", imgs)\n                synchronized(ygTasksLock) { store.saveObj(\"yg_tasks.json\", rootJ) }\n                return JSONObject().put(\"ok\", true).put(\"count\", arr.length())\n            }",
   "runnable": true
  },
  {
   "id": "bridge.yg.tasksLoad",
   "category": "核心后端 Bridge API",
   "name": "yg.tasksLoad",
   "title": "核心后端 · 接口 yg.tasksLoad",
   "method": "yg.tasksLoad",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"yg.tasksLoad\" -> {\n                val o = synchronized(ygTasksLock) { store.obj(\"yg_tasks.json\") }\n                return JSONObject().put(\"tasks\", o.optJSONArray(\"tasks\") ?: JSONArray())\n                    .put(\"images\", o.optJSONObject(\"images\") ?: JSONObject())\n                    .put(\"savedAt\", o.optLong(\"savedAt\", 0L))\n            }",
   "runnable": true
  },
  {
   "id": "bridge.yg.testModule",
   "category": "核心后端 Bridge API",
   "name": "yg.testModule",
   "title": "核心后端 · 接口 yg.testModule",
   "method": "yg.testModule",
   "kind": "bridge",
   "params": {
    "id": "",
    "fn": "",
    "args": []
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"yg.testModule\" -> {\n                val id = p.optString(\"id\")\n                val fn = p.optString(\"fn\")\n                val args = p.optJSONArray(\"args\") ?: JSONArray()\n                val raw = runtime.call(id, fn, args)\n                return JSONObject().put(\"resultJson\", raw)\n            }",
   "runnable": true
  },
  {
   "id": "bridge.app.info",
   "category": "应用与设置 Bridge API",
   "name": "app.info",
   "title": "应用与系统 · 获取信息（app.info）",
   "method": "app.info",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"app.info\" -> {\n                val o = JSONObject()\n                o.put(\"platform\", platformName)\n                o.put(\"nativeWindowDecorations\",false)\n                o.put(\"version\", AppTransfer.VERSION)\n                o.put(\"name\", \"优幕\")\n                o.put(\"proxyBase\", proxy.base)\n                o.put(\"proxyToken\", proxy.accessToken)\n                o.put(\"dataDir\", store.dir.absolutePath)\n                return o\n            }",
   "runnable": true
  },
  {
   "id": "bridge.watch.start",
   "category": "核心后端 Bridge API",
   "name": "watch.start",
   "title": "核心后端 · 启动（watch.start）",
   "method": "watch.start",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"watch.start\" -> return watch.start()",
   "runnable": true
  },
  {
   "id": "bridge.watch.poll",
   "category": "核心后端 Bridge API",
   "name": "watch.poll",
   "title": "核心后端 · 接口 watch.poll",
   "method": "watch.poll",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"watch.poll\" -> return watch.watchPoll()",
   "runnable": true
  },
  {
   "id": "bridge.watch.discover",
   "category": "核心后端 Bridge API",
   "name": "watch.discover",
   "title": "核心后端 · 接口 watch.discover",
   "method": "watch.discover",
   "kind": "bridge",
   "params": {
    "ip": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"watch.discover\" -> return watch.discover(p.optString(\"ip\"))",
   "runnable": true
  },
  {
   "id": "bridge.watch.connect",
   "category": "核心后端 Bridge API",
   "name": "watch.connect",
   "title": "核心后端 · 接口 watch.connect",
   "method": "watch.connect",
   "kind": "bridge",
   "params": {
    "peer": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"watch.connect\" -> return watch.send(JSONObject().put(\"peer\",p.getString(\"peer\")).put(\"kind\",\"watch\"))",
   "runnable": true
  },
  {
   "id": "bridge.watch.confirm",
   "category": "核心后端 Bridge API",
   "name": "watch.confirm",
   "title": "核心后端 · 接口 watch.confirm",
   "method": "watch.confirm",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"watch.confirm\" -> return watch.confirm(p)",
   "runnable": true
  },
  {
   "id": "bridge.watch.publish",
   "category": "核心后端 Bridge API",
   "name": "watch.publish",
   "title": "核心后端 · 接口 watch.publish",
   "method": "watch.publish",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"watch.publish\" -> return watch.watchPublish(p)",
   "runnable": true
  },
  {
   "id": "bridge.watch.media",
   "category": "核心后端 Bridge API",
   "name": "watch.media",
   "title": "核心后端 · 接口 watch.media",
   "method": "watch.media",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"watch.media\" -> return watch.watchMedia(p)",
   "runnable": true
  },
  {
   "id": "bridge.watch.releaseMedia",
   "category": "核心后端 Bridge API",
   "name": "watch.releaseMedia",
   "title": "核心后端 · 接口 watch.releaseMedia",
   "method": "watch.releaseMedia",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"watch.releaseMedia\" -> {watch.releaseMedia();return true}",
   "runnable": true
  },
  {
   "id": "bridge.watch.stop",
   "category": "核心后端 Bridge API",
   "name": "watch.stop",
   "title": "核心后端 · 停止（watch.stop）",
   "method": "watch.stop",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"watch.stop\" -> {watch.close();return true}",
   "runnable": true
  },
  {
   "id": "bridge.lan.start",
   "category": "局域网互传 Bridge API",
   "name": "lan.start",
   "title": "局域网互传 · 启动（lan.start）",
   "method": "lan.start",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"lan.start\" -> return lan.start()",
   "runnable": true
  },
  {
   "id": "bridge.lan.status",
   "category": "局域网互传 Bridge API",
   "name": "lan.status",
   "title": "局域网互传 · 查询状态（lan.status）",
   "method": "lan.status",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"lan.status\" -> return lan.status()",
   "runnable": true
  },
  {
   "id": "bridge.lan.discover",
   "category": "局域网互传 Bridge API",
   "name": "lan.discover",
   "title": "局域网互传 · 接口 lan.discover",
   "method": "lan.discover",
   "kind": "bridge",
   "params": {
    "ip": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"lan.discover\" -> return lan.discover(p.optString(\"ip\"))",
   "runnable": true
  },
  {
   "id": "bridge.lan.send",
   "category": "局域网互传 Bridge API",
   "name": "lan.send",
   "title": "局域网互传 · 接口 lan.send",
   "method": "lan.send",
   "kind": "bridge",
   "params": {
    "kind": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"lan.send\" -> return synchronized(migrationLanLock){require(p.optString(\"kind\")!=\"cache\"||!downloads.migrationActive()){ \"请先结束本地迁移\" };lan.send(p)}",
   "runnable": true
  },
  {
   "id": "bridge.lan.confirm",
   "category": "局域网互传 Bridge API",
   "name": "lan.confirm",
   "title": "局域网互传 · 接口 lan.confirm",
   "method": "lan.confirm",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"lan.confirm\" -> return lan.confirm(p)",
   "runnable": true
  },
  {
   "id": "bridge.lan.action",
   "category": "局域网互传 Bridge API",
   "name": "lan.action",
   "title": "局域网互传 · 接口 lan.action",
   "method": "lan.action",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"lan.action\" -> return lan.action(p)",
   "runnable": true
  },
  {
   "id": "bridge.lan.cancel",
   "category": "局域网互传 Bridge API",
   "name": "lan.cancel",
   "title": "局域网互传 · 取消任务（lan.cancel）",
   "method": "lan.cancel",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"lan.cancel\" -> {lan.cancel();return true}",
   "runnable": true
  },
  {
   "id": "bridge.lan.stop",
   "category": "局域网互传 Bridge API",
   "name": "lan.stop",
   "title": "局域网互传 · 停止（lan.stop）",
   "method": "lan.stop",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"lan.stop\" -> {lan.close();return true}",
   "runnable": true
  },
  {
   "id": "bridge.lan.detach",
   "category": "局域网互传 Bridge API",
   "name": "lan.detach",
   "title": "局域网互传 · 接口 lan.detach",
   "method": "lan.detach",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"lan.detach\" -> {lan.detach(true);return true}",
   "runnable": true
  },
  {
   "id": "bridge.data.export",
   "category": "核心后端 Bridge API",
   "name": "data.export",
   "title": "核心后端 · 导出（data.export）",
   "method": "data.export",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"data.export\" -> return store.exportViewingData()",
   "runnable": true
  },
  {
   "id": "bridge.data.backup",
   "category": "核心后端 Bridge API",
   "name": "data.backup",
   "title": "核心后端 · 接口 data.backup",
   "method": "data.backup",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"data.backup\" -> return store.backupViewingData()",
   "runnable": true
  },
  {
   "id": "bridge.data.backups",
   "category": "核心后端 Bridge API",
   "name": "data.backups",
   "title": "核心后端 · 接口 data.backups",
   "method": "data.backups",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"data.backups\" -> return store.listViewingBackups()",
   "runnable": true
  },
  {
   "id": "bridge.data.readBackup",
   "category": "核心后端 Bridge API",
   "name": "data.readBackup",
   "title": "核心后端 · 接口 data.readBackup",
   "method": "data.readBackup",
   "kind": "bridge",
   "params": {
    "name": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"data.readBackup\" -> return store.readViewingBackup(p.getString(\"name\"))",
   "runnable": true
  },
  {
   "id": "bridge.data.import",
   "category": "核心后端 Bridge API",
   "name": "data.import",
   "title": "核心后端 · 导入（data.import）",
   "method": "data.import",
   "kind": "bridge",
   "params": {
    "text": "",
    "replace": false
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"data.import\" -> return store.importViewingData(p.getString(\"text\"),p.optBoolean(\"replace\"))",
   "runnable": true
  },
  {
   "id": "bridge.data.fetch",
   "category": "核心后端 Bridge API",
   "name": "data.fetch",
   "title": "核心后端 · 接口 data.fetch",
   "method": "data.fetch",
   "kind": "bridge",
   "params": {
    "url": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"data.fetch\" -> return AppTransfer.fetch(p.getString(\"url\"))",
   "runnable": true
  },
  {
   "id": "bridge.data.upload",
   "category": "核心后端 Bridge API",
   "name": "data.upload",
   "title": "核心后端 · 接口 data.upload",
   "method": "data.upload",
   "kind": "bridge",
   "params": {
    "url": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"data.upload\" -> return AppTransfer.upload(p.getString(\"url\"),store.exportViewingData().toString(2))",
   "runnable": true
  },
  {
   "id": "bridge.app.remoteConfig",
   "category": "应用与设置 Bridge API",
   "name": "app.remoteConfig",
   "title": "应用与系统 · 接口 app.remoteConfig",
   "method": "app.remoteConfig",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"app.remoteConfig\" -> return remoteApp.check()",
   "runnable": true
  },
  {
   "id": "bridge.noticeImage.read",
   "category": "核心后端 Bridge API",
   "name": "noticeImage.read",
   "title": "核心后端 · 读取内容（noticeImage.read）",
   "method": "noticeImage.read",
   "kind": "bridge",
   "params": {
    "slot": 0,
    "url": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"noticeImage.read\" -> return JSONObject().put(\"png\",noticeImages.read(p.getInt(\"slot\"),p.getString(\"url\")) ?: JSONObject.NULL)",
   "runnable": true
  },
  {
   "id": "bridge.noticeImage.write",
   "category": "核心后端 Bridge API",
   "name": "noticeImage.write",
   "title": "核心后端 · 写入内容（noticeImage.write）",
   "method": "noticeImage.write",
   "kind": "bridge",
   "params": {
    "slot": 0,
    "url": "",
    "png": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"noticeImage.write\" -> return noticeImages.write(p.getInt(\"slot\"),p.getString(\"url\"),p.getString(\"png\"))",
   "runnable": true
  },
  {
   "id": "bridge.app.updateLog",
   "category": "应用与设置 Bridge API",
   "name": "app.updateLog",
   "title": "应用与系统 · 接口 app.updateLog",
   "method": "app.updateLog",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"app.updateLog\" -> {\n                val url = \"https://pub-eb04bc07615c478999ef6ea4cc366e3b.r2.dev/json/%E4%BC%98%E5%B9%95/update_log.json\"\n                val response = Http.request(\"GET\", url, mapOf(\"Accept\" to \"application/json\", \"Cache-Control\" to \"no-cache\"), null, 15000, true, 2L * 1024 * 1024)\n                require(response.status in 200..299) { \"HTTP ${response.status}\" }\n                return JSONArray(String(response.body, Charsets.UTF_8).removePrefix(\"\\uFEFF\"))\n            }",
   "runnable": true
  },
  {
   "id": "bridge.layout.export",
   "category": "布局持久化 Bridge API",
   "name": "layout.export",
   "title": "界面布局 · 导出（layout.export）",
   "method": "layout.export",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"layout.export\" -> return store.exportLayout()",
   "runnable": true
  },
  {
   "id": "bridge.layout.import",
   "category": "布局持久化 Bridge API",
   "name": "layout.import",
   "title": "界面布局 · 导入（layout.import）",
   "method": "layout.import",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"layout.import\" -> return store.importLayout(p.getJSONObject(\"data\").toString())",
   "runnable": true
  },
  {
   "id": "bridge.layout.backup",
   "category": "布局持久化 Bridge API",
   "name": "layout.backup",
   "title": "界面布局 · 接口 layout.backup",
   "method": "layout.backup",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"layout.backup\" -> return store.backupLayout()",
   "runnable": true
  },
  {
   "id": "bridge.layout.backups",
   "category": "布局持久化 Bridge API",
   "name": "layout.backups",
   "title": "界面布局 · 接口 layout.backups",
   "method": "layout.backups",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"layout.backups\" -> return store.listLayoutBackups()",
   "runnable": true
  },
  {
   "id": "bridge.layout.restore",
   "category": "布局持久化 Bridge API",
   "name": "layout.restore",
   "title": "界面布局 · 接口 layout.restore",
   "method": "layout.restore",
   "kind": "bridge",
   "params": {
    "name": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"layout.restore\" -> return store.restoreLayout(p.getString(\"name\"))",
   "runnable": true
  },
  {
   "id": "bridge.settings.all",
   "category": "应用与设置 Bridge API",
   "name": "settings.all",
   "title": "设置 · 获取全部（settings.all）",
   "method": "settings.all",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"settings.all\" -> return store.settings()",
   "runnable": true
  },
  {
   "id": "bridge.settings.get",
   "category": "应用与设置 Bridge API",
   "name": "settings.get",
   "title": "设置 · 读取（settings.get）",
   "method": "settings.get",
   "kind": "bridge",
   "params": {
    "key": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"settings.get\" -> return store.settings().opt(p.optString(\"key\"))",
   "runnable": true
  },
  {
   "id": "bridge.cast.discover",
   "category": "核心后端 Bridge API",
   "name": "cast.discover",
   "title": "核心后端 · 接口 cast.discover",
   "method": "cast.discover",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"cast.discover\" -> return dlna.discover()",
   "runnable": true
  },
  {
   "id": "bridge.cast.load",
   "category": "核心后端 Bridge API",
   "name": "cast.load",
   "title": "核心后端 · 接口 cast.load",
   "method": "cast.load",
   "kind": "bridge",
   "params": {
    "cacheId": "",
    "relay": false,
    "media": {}
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"cast.load\" -> {\n                if(p.optString(\"cacheId\").isNotBlank()) {\n                    val cached=downloads.play(p.getString(\"cacheId\"))\n                    p.put(\"localProxyUrl\",cached.getString(\"url\")).put(\"hls\",cached.getBoolean(\"hls\"))\n                } else if(p.optBoolean(\"relay\")) {\n                    val media=p.optJSONObject(\"media\")?:error(\"缺少投屏媒体信息\")\n                    require(!media.has(\"cencKey\")&&!media.has(\"hlsKey\")){\"电视不支持该媒体保护协议\"}\n                    val headers=HashMap<String,String>()\n                    media.optJSONObject(\"headers\")?.let{h->for(k in h.keys())headers[k]=h.optString(k)}\n                    val prepared=proxy.prepare(media.getString(\"url\"),media.optString(\"referer\"),headers,media.optString(\"playlist\").takeIf{it.isNotBlank()},media.optBoolean(\"hls\"))\n                    p.put(\"localProxyUrl\",prepared.getString(\"url\")).put(\"hls\",prepared.getBoolean(\"hls\"))\n                }else p.remove(\"localProxyUrl\")\n                return dlna.load(p)\n            }",
   "runnable": true
  },
  {
   "id": "bridge.cast.status",
   "category": "核心后端 Bridge API",
   "name": "cast.status",
   "title": "核心后端 · 查询状态（cast.status）",
   "method": "cast.status",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"cast.status\" -> return dlna.status()",
   "runnable": true
  },
  {
   "id": "bridge.cast.command",
   "category": "核心后端 Bridge API",
   "name": "cast.command",
   "title": "核心后端 · 接口 cast.command",
   "method": "cast.command",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"cast.command\" -> return dlna.command(p)",
   "runnable": true
  },
  {
   "id": "bridge.downloads.list",
   "category": "下载管理 Bridge API",
   "name": "downloads.list",
   "title": "下载管理 · 获取列表（downloads.list）",
   "method": "downloads.list",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"downloads.list\" -> return downloads.list()",
   "runnable": true
  },
  {
   "id": "bridge.mcache.list",
   "category": "核心后端 Bridge API",
   "name": "mcache.list",
   "title": "核心后端 · 获取列表（mcache.list）",
   "method": "mcache.list",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"mcache.list\" -> return mediaCache.list()",
   "runnable": true
  },
  {
   "id": "bridge.mcache.add",
   "category": "核心后端 Bridge API",
   "name": "mcache.add",
   "title": "核心后端 · 新增条目（mcache.add）",
   "method": "mcache.add",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"mcache.add\" -> return mediaCache.add(p)",
   "runnable": true
  },
  {
   "id": "bridge.mcache.action",
   "category": "核心后端 Bridge API",
   "name": "mcache.action",
   "title": "核心后端 · 接口 mcache.action",
   "method": "mcache.action",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"mcache.action\" -> return mediaCache.action(p)",
   "runnable": true
  },
  {
   "id": "bridge.mcache.novelChapter",
   "category": "核心后端 Bridge API",
   "name": "mcache.novelChapter",
   "title": "核心后端 · 接口 mcache.novelChapter",
   "method": "mcache.novelChapter",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"mcache.novelChapter\" -> return mediaCache.novelChapter(p)",
   "runnable": true
  },
  {
   "id": "bridge.mcache.comicPages",
   "category": "核心后端 Bridge API",
   "name": "mcache.comicPages",
   "title": "核心后端 · 接口 mcache.comicPages",
   "method": "mcache.comicPages",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"mcache.comicPages\" -> return mediaCache.comicPages(p)",
   "runnable": true
  },
  {
   "id": "bridge.mcache.matchStatus",
   "category": "核心后端 Bridge API",
   "name": "mcache.matchStatus",
   "title": "核心后端 · 接口 mcache.matchStatus",
   "method": "mcache.matchStatus",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"mcache.matchStatus\" -> return mediaCache.matchStatus(p)",
   "runnable": true
  },
  {
   "id": "bridge.downloads.merge",
   "category": "下载管理 Bridge API",
   "name": "downloads.merge",
   "title": "下载管理 · 接口 downloads.merge",
   "method": "downloads.merge",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"downloads.merge\" -> return downloads.merge(p)",
   "runnable": true
  },
  {
   "id": "bridge.home.snapshot.get",
   "category": "核心后端 Bridge API",
   "name": "home.snapshot.get",
   "title": "核心后端 · 读取（home.snapshot.get）",
   "method": "home.snapshot.get",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"home.snapshot.get\" -> return store.obj(\"home-snapshot.json\")",
   "runnable": true
  },
  {
   "id": "bridge.home.snapshot.save",
   "category": "核心后端 Bridge API",
   "name": "home.snapshot.save",
   "title": "核心后端 · 保存（home.snapshot.save）",
   "method": "home.snapshot.save",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"home.snapshot.save\" -> { val data=p.getJSONObject(\"snapshot\");require(data.toString().toByteArray(Charsets.UTF_8).size<=2*1024*1024);store.saveObj(\"home-snapshot.json\",data);return true }",
   "runnable": true
  },
  {
   "id": "bridge.downloads.path",
   "category": "下载管理 Bridge API",
   "name": "downloads.path",
   "title": "下载管理 · 接口 downloads.path",
   "method": "downloads.path",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"downloads.path\" -> return downloads.path()",
   "runnable": true
  },
  {
   "id": "bridge.downloads.migration.status",
   "category": "下载管理 Bridge API",
   "name": "downloads.migration.status",
   "title": "下载管理 · 查询状态（downloads.migration.status）",
   "method": "downloads.migration.status",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"downloads.migration.status\" -> return downloads.migrationStatus()",
   "runnable": true
  },
  {
   "id": "bridge.downloads.migration.start",
   "category": "下载管理 Bridge API",
   "name": "downloads.migration.start",
   "title": "下载管理 · 启动（downloads.migration.start）",
   "method": "downloads.migration.start",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"downloads.migration.start\" -> return synchronized(migrationLanLock){\n                require(platformName==\"windows\"){\"仅 Windows 支持本地迁移\"}\n                val status=lan.status();require(status.optString(\"phase\")==\"idle\"||status.optBoolean(\"finished\")){\"请先结束局域网传输\"}\n                downloads.migrationStart()\n            }",
   "runnable": true
  },
  {
   "id": "bridge.downloads.migration.action",
   "category": "下载管理 Bridge API",
   "name": "downloads.migration.action",
   "title": "下载管理 · 接口 downloads.migration.action",
   "method": "downloads.migration.action",
   "kind": "bridge",
   "params": {
    "action": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"downloads.migration.action\" -> return downloads.migrationAction(p.getString(\"action\"))",
   "runnable": true
  },
  {
   "id": "bridge.downloads.add",
   "category": "下载管理 Bridge API",
   "name": "downloads.add",
   "title": "下载管理 · 新增条目（downloads.add）",
   "method": "downloads.add",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"downloads.add\" -> return downloads.add(p)",
   "runnable": true
  },
  {
   "id": "bridge.downloads.action",
   "category": "下载管理 Bridge API",
   "name": "downloads.action",
   "title": "下载管理 · 接口 downloads.action",
   "method": "downloads.action",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"downloads.action\" -> return downloads.action(p)",
   "runnable": true
  },
  {
   "id": "bridge.downloads.play",
   "category": "下载管理 Bridge API",
   "name": "downloads.play",
   "title": "下载管理 · 解析播放地址（downloads.play）",
   "method": "downloads.play",
   "kind": "bridge",
   "params": {
    "id": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"downloads.play\" -> return downloads.play(p.getString(\"id\"))",
   "runnable": true
  },
  {
   "id": "bridge.source.switch",
   "category": "视频源解析与搜索 Bridge API",
   "name": "source.switch",
   "title": "视频源解析 · 接口 source.switch",
   "method": "source.switch",
   "kind": "bridge",
   "params": {
    "id": "",
    "isPlugin": false
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"source.switch\" -> {\n                val id = p.optString(\"id\").trim()\n                if (id.isBlank()) throw IllegalArgumentException(\"目标源不能为空\")\n                val prevCs = store.settings().optString(\"currentSource\", \"\")\n                val prevAp = store.settings().optString(\"activePluginId\", \"\")\n                val isPlg = if (p.has(\"isPlugin\") && !p.isNull(\"isPlugin\")) p.optBoolean(\"isPlugin\", false) else pluginCenter.isPluginManagedSource(id)\n                store.updateSettings { st ->\n                    st.put(\"currentSource\", id)\n                    if (isPlg) {\n                        st.put(\"activePluginId\", id)\n                        if (prevCs.isNotBlank() && prevCs != id && !pluginCenter.isPluginManagedSource(prevCs)) {\n                            st.put(\"prevSourceBeforePlugin\", prevCs)\n                            st.put(\"lastNonPluginSource\", prevCs)\n                        }\n                    } else {\n                        st.put(\"activePluginId\", \"\")\n                        st.put(\"lastNonPluginSource\", id)\n                    }\n                }\n                runCatching { if (modules.manifest(id) != null && !modules.isEnabled(id)) modules.setEnabled(id, true) }\n                val mfT = modules.manifest(id)\n                if (isPlg && (id == \"hongguo\" || mfT?.optString(\"bridgeManaged\") == \"hongguo\" || mfT?.optBoolean(\"youmuExclusive\", false) == true)) {\n                    runCatching { bridgeManager.startAsync() }\n                }\n                runCatching { eventSink?.invoke(\"sourceChanged\", JSONObject().put(\"source\", i\n    // ...（其余实现见 Core.kt）",
   "runnable": true
  },
  {
   "id": "bridge.settings.set",
   "category": "应用与设置 Bridge API",
   "name": "settings.set",
   "title": "设置 · 设置（settings.set）",
   "method": "settings.set",
   "kind": "bridge",
   "params": {
    "key": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"settings.set\" -> {\n                val key=p.optString(\"key\");val value=p.opt(\"value\")\n                store.setSetting(key, value)\n                if (key == \"currentSource\" && value is String && value.isNotBlank()) {\n                    if (pluginCenter.isPluginManagedSource(value)) {\n                        store.setSetting(\"activePluginId\", value)\n                        runCatching { if (modules.manifest(value) != null) modules.setEnabled(value, true) }\n                    } else {\n                        store.setSetting(\"lastNonPluginSource\", value)\n                        if (store.settings().optString(\"activePluginId\", \"\").isNotBlank()) store.setSetting(\"activePluginId\", \"\")\n                        runCatching { if (modules.manifest(value) != null && !modules.isEnabled(value)) modules.setEnabled(value, true) }\n                    }\n                }\n                remoteApp.noteUserThemeSetting(key, value)\n                if(key==\"downloadThreads\")downloads.pump()\n                return true\n            }",
   "runnable": true
  },
  {
   "id": "bridge.themes.list",
   "category": "主题 Bridge API",
   "name": "themes.list",
   "title": "主题外观 · 获取列表（themes.list）",
   "method": "themes.list",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"themes.list\" -> return themes.list()",
   "runnable": true
  },
  {
   "id": "bridge.themes.css",
   "category": "主题 Bridge API",
   "name": "themes.css",
   "title": "主题外观 · 接口 themes.css",
   "method": "themes.css",
   "kind": "bridge",
   "params": {
    "id": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"themes.css\" -> return themes.css(p.optString(\"id\"))",
   "runnable": true
  },
  {
   "id": "bridge.themes.install",
   "category": "主题 Bridge API",
   "name": "themes.install",
   "title": "主题外观 · 安装（themes.install）",
   "method": "themes.install",
   "kind": "bridge",
   "params": {
    "base64": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"themes.install\" -> {\n                val bytes = Compat.b64Decode(p.optString(\"base64\"))\n                return themes.installZip(bytes, null, null, \"local\")\n            }",
   "runnable": true
  },
  {
   "id": "bridge.themes.installUrl",
   "category": "主题 Bridge API",
   "name": "themes.installUrl",
   "title": "主题外观 · 接口 themes.installUrl",
   "method": "themes.installUrl",
   "kind": "bridge",
   "params": {
    "url": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"themes.installUrl\" -> return themes.installFromUrl(p.optString(\"url\"), null, null)",
   "runnable": true
  },
  {
   "id": "bridge.themes.remoteCatalog",
   "category": "主题 Bridge API",
   "name": "themes.remoteCatalog",
   "title": "主题外观 · 接口 themes.remoteCatalog",
   "method": "themes.remoteCatalog",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"themes.remoteCatalog\" -> return themes.remoteCatalog()",
   "runnable": true
  },
  {
   "id": "bridge.themes.previewCss",
   "category": "主题 Bridge API",
   "name": "themes.previewCss",
   "title": "主题外观 · 接口 themes.previewCss",
   "method": "themes.previewCss",
   "kind": "bridge",
   "params": {
    "url": "",
    "localId": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"themes.previewCss\" -> return themes.previewRemoteCss(p.optString(\"url\"), p.optString(\"localId\").ifBlank { null })",
   "runnable": true
  },
  {
   "id": "bridge.themes.installRemote",
   "category": "主题 Bridge API",
   "name": "themes.installRemote",
   "title": "主题外观 · 接口 themes.installRemote",
   "method": "themes.installRemote",
   "kind": "bridge",
   "params": {
    "url": "",
    "title": "",
    "desc": "",
    "localId": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"themes.installRemote\" -> return themes.installFromRemote(p.optString(\"url\"), p.optString(\"title\"), p.optString(\"desc\"), p.optString(\"localId\").ifBlank { null }) { recv, total ->\n                runCatching { eventSink?.invoke(\"themeDownload\", JSONObject().put(\"id\", p.optString(\"localId\")).put(\"received\", recv).put(\"total\", total).toString()) }\n            }",
   "runnable": true
  },
  {
   "id": "bridge.themes.export",
   "category": "主题 Bridge API",
   "name": "themes.export",
   "title": "主题外观 · 导出（themes.export）",
   "method": "themes.export",
   "kind": "bridge",
   "params": {
    "css": "",
    "name": "",
    "id": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"themes.export\" -> {\n                val built = if(p.optString(\"css\").isNotBlank()) {\n                    val pair = themes.buildThemeZip(p.optString(\"name\"), p.optString(\"css\"))\n                    val safe = (p.optString(\"name\").ifBlank { \"优幕外观主题\" }).replace(Regex(\"[\\\\\\\\/:*?\\\"<>|]\"), \"_\")\n                    Pair(pair.first, (if(safe.endsWith(\".zip\", true)) safe else safe + \".zip\"))\n                } else themes.exportZip(p.optString(\"id\"))\n                return JSONObject().put(\"name\", built.second).put(\"base64\", Compat.b64Encode(built.first))\n            }",
   "runnable": true
  },
  {
   "id": "bridge.themes.installCss",
   "category": "主题 Bridge API",
   "name": "themes.installCss",
   "title": "主题外观 · 接口 themes.installCss",
   "method": "themes.installCss",
   "kind": "bridge",
   "params": {
    "name": "",
    "css": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"themes.installCss\" -> {\n                val pair = themes.buildThemeZip(p.optString(\"name\"), p.optString(\"css\"))\n                return themes.installZip(pair.first, pair.second, p.optString(\"name\"), \"local\")\n            }",
   "runnable": true
  },
  {
   "id": "bridge.themes.delete",
   "category": "主题 Bridge API",
   "name": "themes.delete",
   "title": "主题外观 · 删除（themes.delete）",
   "method": "themes.delete",
   "kind": "bridge",
   "params": {
    "id": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"themes.delete\" -> {\n                val id = ThemeStore.normalizeId(p.optString(\"id\")) ?: error(\"主题 ID 无效\")\n                themes.delete(id)\n                if (store.settings().optString(\"appearance\") == id) {\n                    store.setSetting(\"appearance\", \"studio\")\n                    remoteApp.noteUserThemeSetting(\"appearance\", \"studio\")\n                }\n                return true\n            }",
   "runnable": true
  },
  {
   "id": "bridge.liveSources.list",
   "category": "核心后端 Bridge API",
   "name": "liveSources.list",
   "title": "核心后端 · 获取列表（liveSources.list）",
   "method": "liveSources.list",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"liveSources.list\" -> return liveSources.list()",
   "runnable": true
  },
  {
   "id": "bridge.liveSources.save",
   "category": "核心后端 Bridge API",
   "name": "liveSources.save",
   "title": "核心后端 · 保存（liveSources.save）",
   "method": "liveSources.save",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"liveSources.save\" -> return liveSources.save(p)",
   "runnable": true
  },
  {
   "id": "bridge.liveSources.delete",
   "category": "核心后端 Bridge API",
   "name": "liveSources.delete",
   "title": "核心后端 · 删除（liveSources.delete）",
   "method": "liveSources.delete",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"liveSources.delete\" -> return liveSources.delete(p.getJSONArray(\"ids\").let{a->(0 until a.length()).map{a.getString(it)}.toSet()})",
   "runnable": true
  },
  {
   "id": "bridge.liveSources.import",
   "category": "核心后端 Bridge API",
   "name": "liveSources.import",
   "title": "核心后端 · 导入（liveSources.import）",
   "method": "liveSources.import",
   "kind": "bridge",
   "params": {
    "text": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"liveSources.import\" -> return liveSources.importText(p.getString(\"text\"))",
   "runnable": true
  },
  {
   "id": "bridge.liveSources.importZip",
   "category": "核心后端 Bridge API",
   "name": "liveSources.importZip",
   "title": "核心后端 · 接口 liveSources.importZip",
   "method": "liveSources.importZip",
   "kind": "bridge",
   "params": {
    "base64": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"liveSources.importZip\" -> return liveSources.importZip(Compat.b64Decode(p.getString(\"base64\")))",
   "runnable": true
  },
  {
   "id": "bridge.liveSources.export",
   "category": "核心后端 Bridge API",
   "name": "liveSources.export",
   "title": "核心后端 · 导出（liveSources.export）",
   "method": "liveSources.export",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"liveSources.export\" -> return liveSources.export(p.getJSONArray(\"ids\").let{a->(0 until a.length()).map{a.getString(it)}.toSet()})",
   "runnable": true
  },
  {
   "id": "bridge.category.filters",
   "category": "核心后端 Bridge API",
   "name": "category.filters",
   "title": "核心后端 · 接口 category.filters",
   "method": "category.filters",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"category.filters\" -> return CategoryCatalog.filters()",
   "runnable": true
  },
  {
   "id": "bridge.category.list",
   "category": "核心后端 Bridge API",
   "name": "category.list",
   "title": "核心后端 · 获取列表（category.list）",
   "method": "category.list",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"category.list\" -> return CategoryCatalog.list(p)",
   "runnable": true
  },
  {
   "id": "bridge.index.list",
   "category": "核心后端 Bridge API",
   "name": "index.list",
   "title": "核心后端 · 获取列表（index.list）",
   "method": "index.list",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"index.list\" -> return modules.indexWithState(true)",
   "runnable": true
  },
  {
   "id": "bridge.modules.list",
   "category": "视频源与插件模块 Bridge API",
   "name": "modules.list",
   "title": "视频源模块 · 获取列表（modules.list）",
   "method": "modules.list",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"modules.list\" -> {\n                val arr = modules.installed()\n                val outArr = org.json.JSONArray()\n                for (i in 0 until arr.length()) {\n                    val o = arr.optJSONObject(i) ?: continue\n                    val cp = org.json.JSONObject(o.toString())\n                    cp.put(\"pluginManaged\", runCatching { pluginCenter.isPluginManagedSource(cp.optString(\"id\")) }.getOrDefault(false))\n                    cp.put(\"customUi\", runCatching { customUiInfoFor(cp.optString(\"id\")) != null }.getOrDefault(false))\n                    outArr.put(cp)\n                }\n                return outArr\n            }",
   "runnable": true
  },
  {
   "id": "bridge.modules.installUrl",
   "category": "视频源与插件模块 Bridge API",
   "name": "modules.installUrl",
   "title": "视频源模块 · 接口 modules.installUrl",
   "method": "modules.installUrl",
   "kind": "bridge",
   "params": {
    "url": "https://"
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"modules.installUrl\" -> return modules.installUrl(p.optString(\"url\"))",
   "runnable": true
  },
  {
   "id": "bridge.modules.importBundle",
   "category": "视频源与插件模块 Bridge API",
   "name": "modules.importBundle",
   "title": "视频源模块 · 接口 modules.importBundle",
   "method": "modules.importBundle",
   "kind": "bridge",
   "params": {
    "base64": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"modules.importBundle\" -> return modules.importBundle(Compat.b64Decode(p.getString(\"base64\")))",
   "runnable": true
  },
  {
   "id": "bridge.modules.installZip",
   "category": "视频源与插件模块 Bridge API",
   "name": "modules.installZip",
   "title": "视频源模块 · 接口 modules.installZip",
   "method": "modules.installZip",
   "kind": "bridge",
   "params": {
    "base64": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"modules.installZip\" -> {\n                val bytes = Compat.b64Decode(p.optString(\"base64\"))\n                return modules.installZip(bytes)\n            }",
   "runnable": true
  },
  {
   "id": "bridge.modules.installText",
   "category": "视频源与插件模块 Bridge API",
   "name": "modules.installText",
   "title": "视频源模块 · 接口 modules.installText",
   "method": "modules.installText",
   "kind": "bridge",
   "params": {
    "text": "{\"id\":\"demo\",\"name\":\"示例源\"}"
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"modules.installText\" -> return modules.installText(p.optString(\"text\"))",
   "runnable": true
  },
  {
   "id": "bridge.modules.installFiles",
   "category": "视频源与插件模块 Bridge API",
   "name": "modules.installFiles",
   "title": "视频源模块 · 接口 modules.installFiles",
   "method": "modules.installFiles",
   "kind": "bridge",
   "params": {
    "manifest": "",
    "main": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"modules.installFiles\" -> return modules.installFiles(p.optString(\"manifest\"), p.optString(\"main\"))",
   "runnable": true
  },
  {
   "id": "bridge.modules.enable",
   "category": "视频源与插件模块 Bridge API",
   "name": "modules.enable",
   "title": "视频源模块 · 启用/禁用（modules.enable）",
   "method": "modules.enable",
   "kind": "bridge",
   "params": {
    "id": "",
    "enabled": true
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"modules.enable\" -> { modules.setEnabled(p.optString(\"id\"), p.optBoolean(\"enabled\", true)); return true }",
   "runnable": true
  },
  {
   "id": "bridge.modules.uninstall",
   "category": "视频源与插件模块 Bridge API",
   "name": "modules.uninstall",
   "title": "视频源模块 · 卸载（modules.uninstall）",
   "method": "modules.uninstall",
   "kind": "bridge",
   "params": {
    "id": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"modules.uninstall\" -> { modules.uninstall(p.optString(\"id\")); return true }",
   "runnable": true
  },
  {
   "id": "bridge.pluginCenter.list",
   "category": "插件中心 Bridge API",
   "name": "pluginCenter.list",
   "title": "插件中心 · 获取列表（pluginCenter.list）",
   "method": "pluginCenter.list",
   "kind": "bridge",
   "params": {
    "force": false
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCenter.list\" -> return pluginCenter.list(p.optBoolean(\"force\", false))",
   "runnable": true
  },
  {
   "id": "bridge.pluginCenter.updates",
   "category": "插件中心 Bridge API",
   "name": "pluginCenter.updates",
   "title": "插件中心 · 获取可更新列表（pluginCenter.updates）",
   "method": "pluginCenter.updates",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCenter.updates\" -> return pluginCenter.updates()",
   "runnable": true
  },
  {
   "id": "bridge.pluginCenter.download",
   "category": "插件中心 Bridge API",
   "name": "pluginCenter.download",
   "title": "插件中心 · 下载资源（pluginCenter.download）",
   "method": "pluginCenter.download",
   "kind": "bridge",
   "params": {
    "key": "",
    "activate": true
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCenter.download\" -> { pluginCenter.download(p.optString(\"key\"), p.optBoolean(\"activate\", true)); return true }",
   "runnable": true
  },
  {
   "id": "bridge.pluginCenter.pause",
   "category": "插件中心 Bridge API",
   "name": "pluginCenter.pause",
   "title": "插件中心 · 暂停任务（pluginCenter.pause）",
   "method": "pluginCenter.pause",
   "kind": "bridge",
   "params": {
    "key": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCenter.pause\" -> { pluginCenter.pause(p.optString(\"key\")); return true }",
   "runnable": true
  },
  {
   "id": "bridge.pluginCenter.resume",
   "category": "插件中心 Bridge API",
   "name": "pluginCenter.resume",
   "title": "插件中心 · 继续任务（pluginCenter.resume）",
   "method": "pluginCenter.resume",
   "kind": "bridge",
   "params": {
    "key": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCenter.resume\" -> { pluginCenter.resume(p.optString(\"key\")); return true }",
   "runnable": true
  },
  {
   "id": "bridge.pluginCenter.cancel",
   "category": "插件中心 Bridge API",
   "name": "pluginCenter.cancel",
   "title": "插件中心 · 取消任务（pluginCenter.cancel）",
   "method": "pluginCenter.cancel",
   "kind": "bridge",
   "params": {
    "key": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCenter.cancel\" -> { pluginCenter.cancel(p.optString(\"key\")); return true }",
   "runnable": true
  },
  {
   "id": "bridge.pluginCenter.clearTask",
   "category": "插件中心 Bridge API",
   "name": "pluginCenter.clearTask",
   "title": "插件中心 · 清除任务记录（pluginCenter.clearTask）",
   "method": "pluginCenter.clearTask",
   "kind": "bridge",
   "params": {
    "key": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCenter.clearTask\" -> { pluginCenter.clearTask(p.optString(\"key\")); return true }",
   "runnable": true
  },
  {
   "id": "bridge.pluginCenter.activate",
   "category": "插件中心 Bridge API",
   "name": "pluginCenter.activate",
   "title": "插件中心 · 激活（pluginCenter.activate）",
   "method": "pluginCenter.activate",
   "kind": "bridge",
   "params": {
    "moduleId": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCenter.activate\" -> { val mid = p.optString(\"moduleId\").ifBlank { p.optString(\"id\") }; pluginCenter.activate(mid); return JSONObject().put(\"ok\", true).put(\"moduleId\", mid).put(\"needsBridge\", pluginCenter.needsBridgeFor(mid)) }",
   "runnable": true
  },
  {
   "id": "bridge.pluginCenter.deactivate",
   "category": "插件中心 Bridge API",
   "name": "pluginCenter.deactivate",
   "title": "插件中心 · 停用（pluginCenter.deactivate）",
   "method": "pluginCenter.deactivate",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCenter.deactivate\" -> return pluginCenter.deactivate()",
   "runnable": true
  },
  {
   "id": "bridge.pluginCenter.uninstall",
   "category": "插件中心 Bridge API",
   "name": "pluginCenter.uninstall",
   "title": "插件中心 · 卸载（pluginCenter.uninstall）",
   "method": "pluginCenter.uninstall",
   "kind": "bridge",
   "params": {
    "key": "",
    "moduleId": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCenter.uninstall\" -> return pluginCenter.uninstall(p.optString(\"key\"), p.optString(\"moduleId\"))",
   "runnable": true
  },
  {
   "id": "bridge.pluginCenter.installLocal",
   "category": "插件中心 Bridge API",
   "name": "pluginCenter.installLocal",
   "title": "插件中心 · 接口 pluginCenter.installLocal",
   "method": "pluginCenter.installLocal",
   "kind": "bridge",
   "params": {
    "base64": "",
    "name": "",
    "activate": true
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCenter.installLocal\" -> return pluginCenter.installLocal(p.optString(\"base64\"), p.optString(\"name\"), p.optBoolean(\"activate\", true))",
   "runnable": true
  },
  {
   "id": "bridge.pluginCustomUi.status",
   "category": "核心后端 Bridge API",
   "name": "pluginCustomUi.status",
   "title": "插件自定义界面 · 查询状态（pluginCustomUi.status）",
   "method": "pluginCustomUi.status",
   "kind": "bridge",
   "params": {
    "id": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCustomUi.status\" -> {\n                val directId = p.optString(\"id\").trim()\n                val mid = if (directId.isNotEmpty()) directId else customUiModuleId(p)\n                val info = customUiInfoFor(mid, true) ?: JSONObject().put(\"enabled\", false)\n                info.put(\"currentSource\", store.settings().optString(\"currentSource\"))\n                info.put(\"activeModuleId\", store.settings().optString(\"activePluginId\"))\n                return info\n            }",
   "runnable": true
  },
  {
   "id": "bridge.pluginCustomUi.info",
   "category": "核心后端 Bridge API",
   "name": "pluginCustomUi.info",
   "title": "插件自定义界面 · 获取信息（pluginCustomUi.info）",
   "method": "pluginCustomUi.info",
   "kind": "bridge",
   "params": {
    "id": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCustomUi.info\" -> { val did = p.optString(\"id\").trim(); return customUiInfoFor(if (did.isNotEmpty()) did else customUiModuleId(p), true) ?: JSONObject().put(\"enabled\", false) }",
   "runnable": true
  },
  {
   "id": "bridge.pluginCustomUi.html",
   "category": "核心后端 Bridge API",
   "name": "pluginCustomUi.html",
   "title": "插件自定义界面 · 接口 pluginCustomUi.html",
   "method": "pluginCustomUi.html",
   "kind": "bridge",
   "params": {
    "page": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCustomUi.html\" -> {\n                val mid = customUiModuleId(p)\n                val info = customUiInfoFor(mid, true) ?: throw IllegalStateException(\"该插件没有自定义 UI 布局\")\n                val dir = PluginUiSupport.moduleDir(store, mid) ?: throw IllegalStateException(\"插件目录不存在\")\n                val entry = info.optString(\"entry\", \"ui/index.html\")\n                val reqPage = p.optString(\"page\").trim()\n                val rel = if (reqPage.isNotEmpty()) reqPage else entry\n                val html = PluginUiSupport.readHtmlInline(dir, rel)\n                return JSONObject().put(\"html\", html).put(\"entry\", rel).put(\"moduleId\", mid).put(\"title\", info.optString(\"title\"))\n            }",
   "runnable": true
  },
  {
   "id": "bridge.pluginCustomUi.call",
   "category": "核心后端 Bridge API",
   "name": "pluginCustomUi.call",
   "title": "插件自定义界面 · 接口 pluginCustomUi.call",
   "method": "pluginCustomUi.call",
   "kind": "bridge",
   "params": {
    "id": "",
    "fn": "",
    "args": []
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCustomUi.call\" -> {\n                val mid = p.optString(\"id\").trim().ifEmpty { customUiModuleId(p) }\n                customUiInfoFor(mid, true) ?: throw IllegalStateException(\"该插件没有自定义 UI 布局\")\n                val fn = p.optString(\"fn\").trim()\n                require(Regex(\"^[A-Za-z_$][A-Za-z0-9_$]{0,48}$\").matches(fn)) { \"非法的插件函数名\" }\n                val args = p.optJSONArray(\"args\") ?: JSONArray()\n                return runtime.callResult(mid, fn, args, emptySet(), true)\n            }",
   "runnable": true
  },
  {
   "id": "bridge.pluginCustomUi.asset",
   "category": "核心后端 Bridge API",
   "name": "pluginCustomUi.asset",
   "title": "插件自定义界面 · 接口 pluginCustomUi.asset",
   "method": "pluginCustomUi.asset",
   "kind": "bridge",
   "params": {
    "id": "",
    "path": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCustomUi.asset\" -> {\n                val mid = p.optString(\"id\").trim().ifEmpty { customUiModuleId(p) }\n                val dir = PluginUiSupport.moduleDir(store, mid) ?: throw IllegalStateException(\"插件目录不存在\")\n                return PluginUiSupport.readAssetDataUri(dir, p.optString(\"path\")) ?: JSONObject().put(\"error\", \"资源不存在\")\n            }",
   "runnable": true
  },
  {
   "id": "bridge.pluginCustomUi.proxyImg",
   "category": "核心后端 Bridge API",
   "name": "pluginCustomUi.proxyImg",
   "title": "插件自定义界面 · 接口 pluginCustomUi.proxyImg",
   "method": "pluginCustomUi.proxyImg",
   "kind": "bridge",
   "params": {
    "url": "",
    "referer": "",
    "headers": {}
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCustomUi.proxyImg\" -> {\n                val u = p.optString(\"url\").trim()\n                val ref = p.optString(\"referer\").trim().ifEmpty { null }\n                val hs = HashMap<String, String>()\n                p.optJSONObject(\"headers\")?.let { jo -> for (k in jo.keys()) hs[k] = jo.optString(k) }\n                return proxy.urlFor(u, ref, hs) + \"&img=1\"\n            }",
   "runnable": true
  },
  {
   "id": "bridge.pluginCustomUi.check",
   "category": "核心后端 Bridge API",
   "name": "pluginCustomUi.check",
   "title": "插件自定义界面 · 检查更新（pluginCustomUi.check）",
   "method": "pluginCustomUi.check",
   "kind": "bridge",
   "params": {
    "id": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCustomUi.check\" -> {\n                val mid = p.optString(\"id\").trim()\n                val mf = modules.manifest(mid) ?: return JSONObject().put(\"ok\", false).put(\"error\", \"临时模块不存在\")\n                val cu = mf.optJSONObject(\"customUi\") ?: JSONObject()\n                val info = customUiInfoFor(mid)\n                if (!PluginUiSupport.hasCustomUiEnabled(mf) || info == null) return JSONObject().put(\"ok\", false).put(\"error\", \"manifest 未声明 customUi（或缺少「UI 布局」标识）或模块内缺少 ui/index.html 自定义 UI 文件\")\n                if (!cu.optBoolean(\"enabled\", true)) return JSONObject().put(\"ok\", false).put(\"error\", \"manifest.customUi.enabled 被设为 false，请启用自定义 UI\")\n                val dir = PluginUiSupport.moduleDir(store, mid)\n                val html = if (dir != null) PluginUiSupport.readHtmlInline(dir, info.optString(\"entry\")) else \"\"\n                if (html.length < 1500 || (!html.contains(\"<div\") && !html.contains(\"<section\") && !html.contains(\"<main\"))) {\n                    return JSONObject().put(\"ok\", false).put(\"error\", \"自定义 UI HTML 内容过于简陋或不完整（仅 \" + html.length + \" 字符），请编写完整精美的页面布局与交互脚本\")\n                }\n                if (cu.optString(\"type\").isBlank() && cu.optString(\"bizType\").isBlank()) {\n                    return JSONObject().put(\"ok\", false).put(\"error\", \"manifest.customUi 缺少类型声明 type（如 \\\"视频\\\"/\\\"音乐\\\"/\\\"漫画\\\"/\\\"小说\\\" 或其他自定义类型）\")\n                }\n                return JSONObject().put(\"ok\", true).put(\"entry\", info.optString(\"entry\")).put(\"size\", html.length).put(\"contentType\", info.optString(\"contentType\")).put(\"bizType\", info.optString(\"bizType\"))\n            }",
   "runnable": true
  },
  {
   "id": "bridge.pluginCenter.moduleTypes",
   "category": "插件中心 Bridge API",
   "name": "pluginCenter.moduleTypes",
   "title": "插件中心 · 接口 pluginCenter.moduleTypes",
   "method": "pluginCenter.moduleTypes",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCenter.moduleTypes\" -> return pluginCenter.moduleTypes()",
   "runnable": true
  },
  {
   "id": "bridge.pluginCenter.bridgeState",
   "category": "插件中心 Bridge API",
   "name": "pluginCenter.bridgeState",
   "title": "插件中心 · 接口 pluginCenter.bridgeState",
   "method": "pluginCenter.bridgeState",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCenter.bridgeState\" -> return bridgeManager.stateJson()",
   "runnable": true
  },
  {
   "id": "bridge.pluginCenter.bridgeStart",
   "category": "插件中心 Bridge API",
   "name": "pluginCenter.bridgeStart",
   "title": "插件中心 · 接口 pluginCenter.bridgeStart",
   "method": "pluginCenter.bridgeStart",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCenter.bridgeStart\" -> { bridgeManager.startLocalAsync(); return bridgeManager.stateJson() }",
   "runnable": true
  },
  {
   "id": "bridge.pluginCenter.bridgeStop",
   "category": "插件中心 Bridge API",
   "name": "pluginCenter.bridgeStop",
   "title": "插件中心 · 接口 pluginCenter.bridgeStop",
   "method": "pluginCenter.bridgeStop",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCenter.bridgeStop\" -> return bridgeManager.stopLocal()",
   "runnable": true
  },
  {
   "id": "bridge.pluginCenter.bridgeConfig",
   "category": "插件中心 Bridge API",
   "name": "pluginCenter.bridgeConfig",
   "title": "插件中心 · 接口 pluginCenter.bridgeConfig",
   "method": "pluginCenter.bridgeConfig",
   "kind": "bridge",
   "params": {
    "url": "",
    "key": "",
    "lanEnabled": false
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCenter.bridgeConfig\" -> { bridgeManager.configureCustom(p.optString(\"url\"), p.optString(\"key\"), p.optBoolean(\"lanEnabled\", false)); return bridgeManager.stateJson() }",
   "runnable": true
  },
  {
   "id": "bridge.pluginCenter.bridgePairing",
   "category": "插件中心 Bridge API",
   "name": "pluginCenter.bridgePairing",
   "title": "插件中心 · 接口 pluginCenter.bridgePairing",
   "method": "pluginCenter.bridgePairing",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"pluginCenter.bridgePairing\" -> return bridgeManager.pairingInfo()",
   "runnable": true
  },
  {
   "id": "bridge.expand.list",
   "category": "拓展中心 Bridge API",
   "name": "expand.list",
   "title": "拓展中心 · 获取列表（expand.list）",
   "method": "expand.list",
   "kind": "bridge",
   "params": {
    "force": false
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"expand.list\" -> return expand.list(p.optBoolean(\"force\", false), p.optString(\"url\").takeIf { it.startsWith(\"http\") })",
   "runnable": true
  },
  {
   "id": "bridge.expand.updates",
   "category": "拓展中心 Bridge API",
   "name": "expand.updates",
   "title": "拓展中心 · 获取可更新列表（expand.updates）",
   "method": "expand.updates",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"expand.updates\" -> return expand.updates()",
   "runnable": true
  },
  {
   "id": "bridge.expand.download",
   "category": "拓展中心 Bridge API",
   "name": "expand.download",
   "title": "拓展中心 · 下载资源（expand.download）",
   "method": "expand.download",
   "kind": "bridge",
   "params": {
    "key": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"expand.download\" -> { expand.download(p.optString(\"key\")); return true }",
   "runnable": true
  },
  {
   "id": "bridge.expand.pause",
   "category": "拓展中心 Bridge API",
   "name": "expand.pause",
   "title": "拓展中心 · 暂停任务（expand.pause）",
   "method": "expand.pause",
   "kind": "bridge",
   "params": {
    "key": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"expand.pause\" -> { expand.pause(p.optString(\"key\")); return true }",
   "runnable": true
  },
  {
   "id": "bridge.expand.resume",
   "category": "拓展中心 Bridge API",
   "name": "expand.resume",
   "title": "拓展中心 · 继续任务（expand.resume）",
   "method": "expand.resume",
   "kind": "bridge",
   "params": {
    "key": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"expand.resume\" -> { expand.resume(p.optString(\"key\")); return true }",
   "runnable": true
  },
  {
   "id": "bridge.expand.cancel",
   "category": "拓展中心 Bridge API",
   "name": "expand.cancel",
   "title": "拓展中心 · 取消任务（expand.cancel）",
   "method": "expand.cancel",
   "kind": "bridge",
   "params": {
    "key": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"expand.cancel\" -> { expand.cancel(p.optString(\"key\")); return true }",
   "runnable": true
  },
  {
   "id": "bridge.expand.clearTask",
   "category": "拓展中心 Bridge API",
   "name": "expand.clearTask",
   "title": "拓展中心 · 清除任务记录（expand.clearTask）",
   "method": "expand.clearTask",
   "kind": "bridge",
   "params": {
    "key": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"expand.clearTask\" -> { expand.clearTask(p.optString(\"key\")); return true }",
   "runnable": true
  },
  {
   "id": "bridge.expand.uninstall",
   "category": "拓展中心 Bridge API",
   "name": "expand.uninstall",
   "title": "拓展中心 · 卸载（expand.uninstall）",
   "method": "expand.uninstall",
   "kind": "bridge",
   "params": {
    "key": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"expand.uninstall\" -> { expand.uninstall(p.optString(\"key\")); return true }",
   "runnable": true
  },
  {
   "id": "bridge.expand.open",
   "category": "拓展中心 Bridge API",
   "name": "expand.open",
   "title": "拓展中心 · 打开（expand.open）",
   "method": "expand.open",
   "kind": "bridge",
   "params": {
    "key": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"expand.open\" -> return expand.openPayload(p.optString(\"key\"))",
   "runnable": true
  },
  {
   "id": "bridge.expand.readAsset",
   "category": "拓展中心 Bridge API",
   "name": "expand.readAsset",
   "title": "拓展中心 · 读取拓展包内资源文件（expand.readAsset）",
   "method": "expand.readAsset",
   "kind": "bridge",
   "params": {
    "key": "",
    "path": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"expand.readAsset\" -> return expand.readAssetJson(p.optString(\"key\"), p.optString(\"path\"))",
   "runnable": true
  },
  {
   "id": "bridge.expand.http",
   "category": "拓展中心 Bridge API",
   "name": "expand.http",
   "title": "拓展中心 · 代理发起 HTTP 请求（expand.http）",
   "method": "expand.http",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"expand.http\" -> return expand.httpProxy(p)",
   "runnable": true
  },
  {
   "id": "bridge.expand.serviceHttp",
   "category": "拓展中心 Bridge API",
   "name": "expand.serviceHttp",
   "title": "拓展中心 · 接口 expand.serviceHttp",
   "method": "expand.serviceHttp",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"expand.serviceHttp\" -> return expand.serviceHttp(p)",
   "runnable": true
  },
  {
   "id": "bridge.expand.serviceStart",
   "category": "拓展中心 Bridge API",
   "name": "expand.serviceStart",
   "title": "拓展中心 · 接口 expand.serviceStart",
   "method": "expand.serviceStart",
   "kind": "bridge",
   "params": {
    "key": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"expand.serviceStart\" -> return expand.serviceStart(p.optString(\"key\"))",
   "runnable": true
  },
  {
   "id": "bridge.expand.serviceStop",
   "category": "拓展中心 Bridge API",
   "name": "expand.serviceStop",
   "title": "拓展中心 · 接口 expand.serviceStop",
   "method": "expand.serviceStop",
   "kind": "bridge",
   "params": {
    "key": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"expand.serviceStop\" -> { expand.serviceStop(p.optString(\"key\")); return true }",
   "runnable": true
  },
  {
   "id": "bridge.expand.importLocal",
   "category": "拓展中心 Bridge API",
   "name": "expand.importLocal",
   "title": "拓展中心 · 导入本地 ZIP 包（expand.importLocal）",
   "method": "expand.importLocal",
   "kind": "bridge",
   "params": {
    "base64": "",
    "name": "本地拓展.zip"
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"expand.importLocal\" -> return expand.installLocal(p.optString(\"base64\"), p.optString(\"name\", \"本地拓展.zip\"))",
   "runnable": true
  },
  {
   "id": "bridge.expand.exportBase64",
   "category": "拓展中心 Bridge API",
   "name": "expand.exportBase64",
   "title": "拓展中心 · 导出拓展包（Base64）（expand.exportBase64）",
   "method": "expand.exportBase64",
   "kind": "bridge",
   "params": {
    "keys": [],
    "key": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"expand.exportBase64\" -> {\n                val ka = p.optJSONArray(\"keys\")\n                val keys = if (ka != null) (0 until ka.length()).map { ka.optString(it) } else listOf(p.optString(\"key\"))\n                return expand.exportZipBase64(keys)\n            }",
   "runnable": true
  },
  {
   "id": "bridge.modules.probe",
   "category": "视频源与插件模块 Bridge API",
   "name": "modules.probe",
   "title": "视频源模块 · 探测测试（modules.probe）",
   "method": "modules.probe",
   "kind": "bridge",
   "params": {
    "id": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"modules.probe\" -> { val id=p.getString(\"id\");return SourceProbe.run(id,modules.manifest(id)?:error(\"模块未安装\"),runtime) }",
   "runnable": true
  },
  {
   "id": "bridge.kernels.list",
   "category": "核心后端 Bridge API",
   "name": "kernels.list",
   "title": "核心后端 · 获取列表（kernels.list）",
   "method": "kernels.list",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"kernels.list\" -> return kernels?.list() ?: JSONArray()",
   "runnable": true
  },
  {
   "id": "bridge.kernels.status",
   "category": "核心后端 Bridge API",
   "name": "kernels.status",
   "title": "核心后端 · 查询状态（kernels.status）",
   "method": "kernels.status",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"kernels.status\" -> return kernels?.status() ?: JSONObject()",
   "runnable": true
  },
  {
   "id": "bridge.kernels.install",
   "category": "核心后端 Bridge API",
   "name": "kernels.install",
   "title": "核心后端 · 安装（kernels.install）",
   "method": "kernels.install",
   "kind": "bridge",
   "params": {
    "trusted": false,
    "id": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"kernels.install\" -> { require(p.optBoolean(\"trusted\")){\"请确认信任下载源\"};return (kernels?:error(\"仅 Windows 支持\")).install(p.getString(\"id\")) }",
   "runnable": true
  },
  {
   "id": "bridge.kernels.url",
   "category": "核心后端 Bridge API",
   "name": "kernels.url",
   "title": "核心后端 · 接口 kernels.url",
   "method": "kernels.url",
   "kind": "bridge",
   "params": {
    "id": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"kernels.url\" -> return (kernels?:error(\"仅 Windows 支持\")).url(p.getString(\"id\"))",
   "runnable": true
  },
  {
   "id": "bridge.modules.reorder",
   "category": "视频源与插件模块 Bridge API",
   "name": "modules.reorder",
   "title": "视频源模块 · 接口 modules.reorder",
   "method": "modules.reorder",
   "kind": "bridge",
   "params": {
    "ids": []
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"modules.reorder\" -> { modules.reorder(p.optJSONArray(\"ids\") ?: JSONArray()); return true }",
   "runnable": true
  },
  {
   "id": "bridge.modules.readFiles",
   "category": "视频源与插件模块 Bridge API",
   "name": "modules.readFiles",
   "title": "视频源模块 · 接口 modules.readFiles",
   "method": "modules.readFiles",
   "kind": "bridge",
   "params": {
    "id": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"modules.readFiles\" -> {\n                val id = p.optString(\"id\")\n                val manifest = modules.manifest(id) ?: error(\"模块未安装\")\n                return JSONObject().put(\"manifest\", manifest.toString(2)).put(\"main\", modules.mainJs(id))\n            }",
   "runnable": true
  },
  {
   "id": "bridge.modules.replaceFiles",
   "category": "视频源与插件模块 Bridge API",
   "name": "modules.replaceFiles",
   "title": "视频源模块 · 接口 modules.replaceFiles",
   "method": "modules.replaceFiles",
   "kind": "bridge",
   "params": {
    "id": "",
    "manifest": "",
    "main": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"modules.replaceFiles\" -> {\n                val id = p.optString(\"id\")\n                require(modules.manifest(id) != null) { \"模块未安装\" }\n                val manifest = JSONObject(p.optString(\"manifest\"))\n                require(manifest.optString(\"id\") == id) { \"编辑时不能修改模块 ID\" }\n                return modules.install(manifest, p.optString(\"main\"))\n            }",
   "runnable": true
  },
  {
   "id": "bridge.modules.edit",
   "category": "视频源与插件模块 Bridge API",
   "name": "modules.edit",
   "title": "视频源模块 · 接口 modules.edit",
   "method": "modules.edit",
   "kind": "bridge",
   "params": {
    "id": "",
    "name": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"modules.edit\" -> { modules.edit(p.optString(\"id\"), p.optString(\"name\")); return true }",
   "runnable": true
  },
  {
   "id": "bridge.modules.update",
   "category": "视频源与插件模块 Bridge API",
   "name": "modules.update",
   "title": "视频源模块 · 执行更新（modules.update）",
   "method": "modules.update",
   "kind": "bridge",
   "params": {
    "id": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"modules.update\" -> return modules.update(p.optString(\"id\"))",
   "runnable": true
  },
  {
   "id": "bridge.modules.installIndex",
   "category": "视频源与插件模块 Bridge API",
   "name": "modules.installIndex",
   "title": "视频源模块 · 接口 modules.installIndex",
   "method": "modules.installIndex",
   "kind": "bridge",
   "params": {
    "id": "",
    "version": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"modules.installIndex\" -> return modules.update(p.optString(\"id\"), false, false, p.optString(\"version\"))",
   "runnable": true
  },
  {
   "id": "bridge.modules.reinstallIndex",
   "category": "视频源与插件模块 Bridge API",
   "name": "modules.reinstallIndex",
   "title": "视频源模块 · 接口 modules.reinstallIndex",
   "method": "modules.reinstallIndex",
   "kind": "bridge",
   "params": {
    "id": "",
    "version": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"modules.reinstallIndex\" -> return modules.update(p.optString(\"id\"), true, true, p.optString(\"version\"))",
   "runnable": true
  },
  {
   "id": "bridge.modules.checkUpdates",
   "category": "视频源与插件模块 Bridge API",
   "name": "modules.checkUpdates",
   "title": "视频源模块 · 接口 modules.checkUpdates",
   "method": "modules.checkUpdates",
   "kind": "bridge",
   "params": {
    "force": false
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"modules.checkUpdates\" -> {\n                if (modules.installed().length() == 0) return JSONArray()\n                if (p.optBoolean(\"force\", false)) modules.index(true)\n                return modules.updates()\n            }",
   "runnable": true
  },
  {
   "id": "bridge.source.categories",
   "category": "视频源解析与搜索 Bridge API",
   "name": "source.categories",
   "title": "视频源解析 · 接口 source.categories",
   "method": "source.categories",
   "kind": "bridge",
   "params": {
    "source": "",
    "force": false
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"source.categories\" -> {\n                val source = p.optString(\"source\")\n                runCatching { if (modules.manifest(source) != null && !modules.isEnabled(source)) modules.setEnabled(source, true) }\n                return callModuleTransientRetry(source, \"categories\") {\n                    runtime.callResult(source, \"categories\", JSONArray().put(p.optBoolean(\"force\", false)))\n                }\n            }",
   "runnable": true
  },
  {
   "id": "bridge.source.catalog",
   "category": "视频源解析与搜索 Bridge API",
   "name": "source.catalog",
   "title": "视频源解析 · 获取分类目录（source.catalog）",
   "method": "source.catalog",
   "kind": "bridge",
   "params": {
    "source": "",
    "category": "",
    "page": 1
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"source.catalog\" -> {\n                val source = p.optString(\"source\")\n                runCatching { if (modules.manifest(source) != null && !modules.isEnabled(source)) modules.setEnabled(source, true) }\n                val catArgs = JSONArray().put(p.optInt(\"page\", 1)).put(p.optString(\"category\")).let { args -> val filters=p.optJSONObject(\"filters\");if(filters!=null&&filters.length()>0)args.put(filters) else args }\n                val catIds = (p.optJSONArray(\"knownIds\") ?: JSONArray()).let { ids -> (0 until minOf(ids.length(), 10000)).map { ids.optString(it) }.toSet() }\n                return callModuleTransientRetry(source, \"catalog\") {\n                    runtime.callResult(source, \"catalogPage\", catArgs, catIds)\n                }\n            }",
   "runnable": true
  },
  {
   "id": "bridge.source.search",
   "category": "视频源解析与搜索 Bridge API",
   "name": "source.search",
   "title": "视频源解析 · 搜索内容（source.search）",
   "method": "source.search",
   "kind": "bridge",
   "params": {
    "source": "",
    "query": "关键词",
    "page": 1
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"source.search\" -> {\n                val source = p.optString(\"source\")\n                runCatching { if (modules.manifest(source) != null && !modules.isEnabled(source)) modules.setEnabled(source, true) }\n                val q = p.optString(\"query\")\n                if (q.isNotBlank()) store.addSearchHistory(q)\n                return runtime.callResult(source, \"search\", JSONArray().put(p.optInt(\"page\", 1)).put(q))\n            }",
   "runnable": true
  },
  {
   "id": "bridge.source.detail",
   "category": "视频源解析与搜索 Bridge API",
   "name": "source.detail",
   "title": "视频源解析 · 获取详情（source.detail）",
   "method": "source.detail",
   "kind": "bridge",
   "params": {
    "source": "",
    "sourceId": "",
    "lineIndex": 0
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"source.detail\" -> {\n                val source = p.optString(\"source\")\n                runCatching { if (modules.manifest(source) != null && !modules.isEnabled(source)) modules.setEnabled(source, true) }\n                val r = runtime.callResult(source, \"detail\", JSONArray().put(p.optString(\"sourceId\")).put(p.optInt(\"lineIndex\", 0)))\n                cleanTvboxResult(r)\n                return pluginCenter.decorateDetail(r, source)\n            }",
   "runnable": true
  },
  {
   "id": "bridge.source.comicPages",
   "category": "视频源解析与搜索 Bridge API",
   "name": "source.comicPages",
   "title": "视频源解析 · 接口 source.comicPages",
   "method": "source.comicPages",
   "kind": "bridge",
   "params": {
    "source": "",
    "chapterUrl": "",
    "sourceId": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"source.comicPages\" -> {\n                val source = p.optString(\"source\")\n                val chRef = p.optString(\"chapterUrl\").ifBlank { p.optString(\"sourceId\") }\n                try {\n                    return runtime.callResult(source, \"comicPages\", JSONArray().put(chRef))\n                } catch (e: Throwable) {\n                    val m = e.message ?: \"\"\n                    if (!m.contains(\"comicPages\") && !m.contains(\"未导出\")) throw e\n                }\n                return runtime.comicPagesFallback(source, chRef)\n            }",
   "runnable": true
  },
  {
   "id": "bridge.source.novelContent",
   "category": "视频源解析与搜索 Bridge API",
   "name": "source.novelContent",
   "title": "视频源解析 · 接口 source.novelContent",
   "method": "source.novelContent",
   "kind": "bridge",
   "params": {
    "source": "",
    "chapter": {},
    "chapterUrl": "",
    "sourceId": "",
    "cid": "",
    "title": "",
    "dramaId": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"source.novelContent\" -> {\n                val source = p.optString(\"source\")\n                val chObj = p.optJSONObject(\"chapter\") ?: JSONObject().put(\"url\", p.optString(\"chapterUrl\")).put(\"chapterUrl\", p.optString(\"chapterUrl\")).put(\"sourceId\", p.optString(\"sourceId\")).put(\"cid\", p.optString(\"cid\")).put(\"title\", p.optString(\"title\"))\n                val args = JSONArray().put(chObj)\n                val first = runCatching { runtime.callResult(source, \"readChapter\", args) }.getOrNull()\n                if (first != null && first.toString().isNotBlank() && first.toString() != \"null\") return first\n                val second = runCatching { runtime.callResult(source, \"chapterContent\", args) }.getOrNull()\n                if (second != null && second.toString().isNotBlank() && second.toString() != \"null\") return second\n                return runCatching { runtime.callResult(source, \"resolveMedia\", JSONArray().put(JSONObject().put(\"source\", source).put(\"chapter\", chObj).put(\"dramaId\", p.optString(\"dramaId\")))) }.getOrNull()\n            }",
   "runnable": true
  },
  {
   "id": "bridge.source.resolve",
   "category": "视频源解析与搜索 Bridge API",
   "name": "source.resolve",
   "title": "视频源解析 · 解析地址（source.resolve）",
   "method": "source.resolve",
   "kind": "bridge",
   "params": {
    "source": "",
    "dramaId": "",
    "chapter": {},
    "dramaTitle": "",
    "index": 0,
    "lineIndex": 0,
    "definition": "",
    "quality": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"source.resolve\" -> {\n                val source = p.optString(\"source\")\n                val task = JSONObject()\n                task.put(\"dramaId\", p.optString(\"dramaId\"))\n                task.put(\"chapter\", p.optJSONObject(\"chapter\") ?: JSONObject())\n                task.put(\"source\", source)\n                task.put(\"dramaTitle\", p.optString(\"dramaTitle\"))\n                task.put(\"index\", p.optJSONObject(\"chapter\")?.optInt(\"currentEpisode\", p.optInt(\"index\", 1)) ?: p.optInt(\"index\", 1))\n                if (p.has(\"lineIndex\")) task.put(\"lineIndex\", p.optInt(\"lineIndex\", -1))\n                task.put(\"downloadQuality\", 0)\n                task.put(\"definition\", p.optString(\"definition\", \"\"))\n                task.put(\"quality\", p.optString(\"quality\", \"\"))\n                return runtime.callResult(source, \"resolveMedia\", JSONArray().put(task))\n            }",
   "runnable": true
  },
  {
   "id": "bridge.source.cover",
   "category": "视频源解析与搜索 Bridge API",
   "name": "source.cover",
   "title": "视频源解析 · 接口 source.cover",
   "method": "source.cover",
   "kind": "bridge",
   "params": {
    "source": "",
    "drama": {},
    "sourceId": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"source.cover\" -> {\n                val source = p.optString(\"source\")\n                val drama = p.optJSONObject(\"drama\") ?: JSONObject()\n                val mf = modules.manifest(source) ?: return JSONObject.NULL\n                val caps = mf.optJSONArray(\"capabilities\") ?: JSONArray()\n                if ((0 until caps.length()).none { caps.optString(it) == \"cover\" }) return JSONObject.NULL\n                val sourceId = p.optString(\"sourceId\").ifBlank { drama.optString(\"sourceId\").ifBlank { drama.optString(\"id\").substringAfter(':') } }\n                return runtime.callResult(source, \"coverAddress\", JSONArray().put(drama).put(sourceId))\n            }",
   "runnable": true
  },
  {
   "id": "bridge.source.hasCapability",
   "category": "视频源解析与搜索 Bridge API",
   "name": "source.hasCapability",
   "title": "视频源解析 · 接口 source.hasCapability",
   "method": "source.hasCapability",
   "kind": "bridge",
   "params": {
    "source": "",
    "capability": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"source.hasCapability\" -> {\n                val mf = modules.manifest(p.optString(\"source\")) ?: return false\n                val caps = mf.optJSONArray(\"capabilities\") ?: return false\n                for (i in 0 until caps.length()) if (caps.optString(i) == p.optString(\"capability\")) return true\n                return false\n            }",
   "runnable": true
  },
  {
   "id": "bridge.source.account",
   "category": "视频源解析与搜索 Bridge API",
   "name": "source.account",
   "title": "视频源解析 · 接口 source.account",
   "method": "source.account",
   "kind": "bridge",
   "params": {
    "source": "",
    "command": "",
    "input": {}
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"source.account\" -> {\n                val source = p.optString(\"source\")\n                val command = p.optString(\"command\", \"\")\n                val input = p.optJSONObject(\"input\") ?: JSONObject()\n                try {\n                    return runtime.callResult(source, \"account\", JSONArray().put(command).put(input))\n                } catch (e: ModuleLoginRequired) {\n                    throw e\n                } catch (e: RuntimeException) {\n                    if (e.message?.contains(\"未导出\") == true) return JSONObject().put(\"supported\", false)\n                    throw e\n                }\n            }",
   "runnable": true
  },
  {
   "id": "bridge.history.list",
   "category": "历史与收藏 Bridge API",
   "name": "history.list",
   "title": "观看历史 · 获取列表（history.list）",
   "method": "history.list",
   "kind": "bridge",
   "params": {
    "query": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"history.list\" -> return store.list(\"history.json\", p.optString(\"query\"))",
   "runnable": true
  },
  {
   "id": "bridge.history.upsert",
   "category": "历史与收藏 Bridge API",
   "name": "history.upsert",
   "title": "观看历史 · 接口 history.upsert",
   "method": "history.upsert",
   "kind": "bridge",
   "params": {
    "item": {}
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"history.upsert\" -> {\n                val item = p.optJSONObject(\"item\") ?: JSONObject()\n                item.put(\"updatedAt\", System.currentTimeMillis())\n                stampBizType(item)\n                store.upsert(\"history.json\", item, \"dramaId\", true)\n                return true\n            }",
   "runnable": true
  },
  {
   "id": "bridge.history.remove",
   "category": "历史与收藏 Bridge API",
   "name": "history.remove",
   "title": "观看历史 · 移除（history.remove）",
   "method": "history.remove",
   "kind": "bridge",
   "params": {
    "ids": []
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"history.remove\" -> { store.remove(\"history.json\", p.optJSONArray(\"ids\") ?: JSONArray(), \"dramaId\"); return true }",
   "runnable": true
  },
  {
   "id": "bridge.history.clear",
   "category": "历史与收藏 Bridge API",
   "name": "history.clear",
   "title": "观看历史 · 清除记录（history.clear）",
   "method": "history.clear",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"history.clear\" -> { store.clear(\"history.json\"); return true }",
   "runnable": true
  },
  {
   "id": "bridge.history.reorder",
   "category": "历史与收藏 Bridge API",
   "name": "history.reorder",
   "title": "观看历史 · 接口 history.reorder",
   "method": "history.reorder",
   "kind": "bridge",
   "params": {
    "ids": []
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"history.reorder\" -> { store.reorder(\"history.json\", p.optJSONArray(\"ids\") ?: JSONArray(), \"dramaId\"); return true }",
   "runnable": true
  },
  {
   "id": "bridge.fav.list",
   "category": "核心后端 Bridge API",
   "name": "fav.list",
   "title": "核心后端 · 获取列表（fav.list）",
   "method": "fav.list",
   "kind": "bridge",
   "params": {
    "query": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"fav.list\" -> return store.list(\"favorites.json\", p.optString(\"query\"))",
   "runnable": true
  },
  {
   "id": "bridge.fav.add",
   "category": "核心后端 Bridge API",
   "name": "fav.add",
   "title": "核心后端 · 新增条目（fav.add）",
   "method": "fav.add",
   "kind": "bridge",
   "params": {
    "item": {}
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"fav.add\" -> {\n                val item = p.optJSONObject(\"item\") ?: JSONObject()\n                item.put(\"addedAt\", System.currentTimeMillis())\n                stampBizType(item)\n                store.upsert(\"favorites.json\", item, \"dramaId\", true)\n                return true\n            }",
   "runnable": true
  },
  {
   "id": "bridge.fav.remove",
   "category": "核心后端 Bridge API",
   "name": "fav.remove",
   "title": "核心后端 · 移除（fav.remove）",
   "method": "fav.remove",
   "kind": "bridge",
   "params": {
    "ids": []
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"fav.remove\" -> { store.remove(\"favorites.json\", p.optJSONArray(\"ids\") ?: JSONArray(), \"dramaId\"); return true }",
   "runnable": true
  },
  {
   "id": "bridge.fav.clear",
   "category": "核心后端 Bridge API",
   "name": "fav.clear",
   "title": "核心后端 · 清除记录（fav.clear）",
   "method": "fav.clear",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"fav.clear\" -> { store.clear(\"favorites.json\"); return true }",
   "runnable": true
  },
  {
   "id": "bridge.fav.reorder",
   "category": "核心后端 Bridge API",
   "name": "fav.reorder",
   "title": "核心后端 · 接口 fav.reorder",
   "method": "fav.reorder",
   "kind": "bridge",
   "params": {
    "ids": []
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"fav.reorder\" -> { store.reorder(\"favorites.json\", p.optJSONArray(\"ids\") ?: JSONArray(), \"dramaId\"); return true }",
   "runnable": true
  },
  {
   "id": "bridge.fav.contains",
   "category": "核心后端 Bridge API",
   "name": "fav.contains",
   "title": "核心后端 · 接口 fav.contains",
   "method": "fav.contains",
   "kind": "bridge",
   "params": {
    "dramaId": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"fav.contains\" -> return store.contains(\"favorites.json\", p.optString(\"dramaId\"), \"dramaId\")",
   "runnable": true
  },
  {
   "id": "bridge.progress.get",
   "category": "核心后端 Bridge API",
   "name": "progress.get",
   "title": "核心后端 · 读取（progress.get）",
   "method": "progress.get",
   "kind": "bridge",
   "params": {
    "key": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"progress.get\" -> return store.progressGet(p.optString(\"key\"))",
   "runnable": true
  },
  {
   "id": "bridge.progress.set",
   "category": "核心后端 Bridge API",
   "name": "progress.set",
   "title": "核心后端 · 设置（progress.set）",
   "method": "progress.set",
   "kind": "bridge",
   "params": {
    "key": "",
    "value": {}
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"progress.set\" -> {\n                store.progressSet(p.optString(\"key\"), p.optJSONObject(\"value\") ?: JSONObject())\n                return true\n            }",
   "runnable": true
  },
  {
   "id": "bridge.progress.all",
   "category": "核心后端 Bridge API",
   "name": "progress.all",
   "title": "核心后端 · 获取全部（progress.all）",
   "method": "progress.all",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"progress.all\" -> return store.progressAll()",
   "runnable": true
  },
  {
   "id": "bridge.searchHistory.list",
   "category": "核心后端 Bridge API",
   "name": "searchHistory.list",
   "title": "核心后端 · 获取列表（searchHistory.list）",
   "method": "searchHistory.list",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"searchHistory.list\" -> return store.searchHistory()",
   "runnable": true
  },
  {
   "id": "bridge.searchHistory.add",
   "category": "核心后端 Bridge API",
   "name": "searchHistory.add",
   "title": "核心后端 · 新增条目（searchHistory.add）",
   "method": "searchHistory.add",
   "kind": "bridge",
   "params": {
    "query": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"searchHistory.add\" -> { store.addSearchHistory(p.optString(\"query\")); return true }",
   "runnable": true
  },
  {
   "id": "bridge.searchHistory.remove",
   "category": "核心后端 Bridge API",
   "name": "searchHistory.remove",
   "title": "核心后端 · 移除（searchHistory.remove）",
   "method": "searchHistory.remove",
   "kind": "bridge",
   "params": {
    "query": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"searchHistory.remove\" -> { store.removeSearchHistory(p.optString(\"query\")); return true }",
   "runnable": true
  },
  {
   "id": "bridge.searchHistory.clear",
   "category": "核心后端 Bridge API",
   "name": "searchHistory.clear",
   "title": "核心后端 · 清除记录（searchHistory.clear）",
   "method": "searchHistory.clear",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"searchHistory.clear\" -> { store.clearSearchHistory(); return true }",
   "runnable": true
  },
  {
   "id": "bridge.logvar.settings",
   "category": "核心后端 Bridge API",
   "name": "logvar.settings",
   "title": "核心后端 · 接口 logvar.settings",
   "method": "logvar.settings",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"logvar.settings\" -> return logvar.settings()",
   "runnable": true
  },
  {
   "id": "bridge.logvar.configure",
   "category": "核心后端 Bridge API",
   "name": "logvar.configure",
   "title": "核心后端 · 接口 logvar.configure",
   "method": "logvar.configure",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"logvar.configure\" -> return logvar.configure(p)",
   "runnable": true
  },
  {
   "id": "bridge.logvar.status",
   "category": "核心后端 Bridge API",
   "name": "logvar.status",
   "title": "核心后端 · 查询状态（logvar.status）",
   "method": "logvar.status",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"logvar.status\" -> return logvar.status()",
   "runnable": true
  },
  {
   "id": "bridge.logvar.download",
   "category": "核心后端 Bridge API",
   "name": "logvar.download",
   "title": "核心后端 · 下载资源（logvar.download）",
   "method": "logvar.download",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"logvar.download\" -> return logvar.download()",
   "runnable": true
  },
  {
   "id": "bridge.logvar.importZip",
   "category": "核心后端 Bridge API",
   "name": "logvar.importZip",
   "title": "核心后端 · 接口 logvar.importZip",
   "method": "logvar.importZip",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"logvar.importZip\" -> return logvar.importZip(p)",
   "runnable": true
  },
  {
   "id": "bridge.logvar.importChunk",
   "category": "核心后端 Bridge API",
   "name": "logvar.importChunk",
   "title": "核心后端 · 接口 logvar.importChunk",
   "method": "logvar.importChunk",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"logvar.importChunk\" -> return logvar.importChunk(p)",
   "runnable": true
  },
  {
   "id": "bridge.logvar.importUrl",
   "category": "核心后端 Bridge API",
   "name": "logvar.importUrl",
   "title": "核心后端 · 接口 logvar.importUrl",
   "method": "logvar.importUrl",
   "kind": "bridge",
   "params": {
    "url": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"logvar.importUrl\" -> return logvar.importUrl(p.optString(\"url\"))",
   "runnable": true
  },
  {
   "id": "bridge.logvar.cancel",
   "category": "核心后端 Bridge API",
   "name": "logvar.cancel",
   "title": "核心后端 · 取消任务（logvar.cancel）",
   "method": "logvar.cancel",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"logvar.cancel\" -> return logvar.cancel()",
   "runnable": true
  },
  {
   "id": "bridge.logvar.start",
   "category": "核心后端 Bridge API",
   "name": "logvar.start",
   "title": "核心后端 · 启动（logvar.start）",
   "method": "logvar.start",
   "kind": "bridge",
   "params": {
    "force": false
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"logvar.start\" -> return logvar.ensureStarted(p.optBoolean(\"force\"))",
   "runnable": true
  },
  {
   "id": "bridge.logvar.stop",
   "category": "核心后端 Bridge API",
   "name": "logvar.stop",
   "title": "核心后端 · 停止（logvar.stop）",
   "method": "logvar.stop",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"logvar.stop\" -> return logvar.stop()",
   "runnable": true
  },
  {
   "id": "bridge.logvar.search",
   "category": "核心后端 Bridge API",
   "name": "logvar.search",
   "title": "核心后端 · 搜索内容（logvar.search）",
   "method": "logvar.search",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"logvar.search\" -> return logvar.search(p)",
   "runnable": true
  },
  {
   "id": "bridge.logvar.episodes",
   "category": "核心后端 Bridge API",
   "name": "logvar.episodes",
   "title": "核心后端 · 接口 logvar.episodes",
   "method": "logvar.episodes",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"logvar.episodes\" -> return logvar.episodes(p)",
   "runnable": true
  },
  {
   "id": "bridge.logvar.comments",
   "category": "核心后端 Bridge API",
   "name": "logvar.comments",
   "title": "核心后端 · 接口 logvar.comments",
   "method": "logvar.comments",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"logvar.comments\" -> return logvar.comments(p)",
   "runnable": true
  },
  {
   "id": "bridge.logvar.episodeStats",
   "category": "核心后端 Bridge API",
   "name": "logvar.episodeStats",
   "title": "核心后端 · 接口 logvar.episodeStats",
   "method": "logvar.episodeStats",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"logvar.episodeStats\" -> return logvar.episodeStats(p)",
   "runnable": true
  },
  {
   "id": "bridge.logvar.match",
   "category": "核心后端 Bridge API",
   "name": "logvar.match",
   "title": "核心后端 · 接口 logvar.match",
   "method": "logvar.match",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"logvar.match\" -> return logvar.match(p)",
   "runnable": true
  },
  {
   "id": "bridge.cloudBackup.status",
   "category": "核心后端 Bridge API",
   "name": "cloudBackup.status",
   "title": "核心后端 · 查询状态（cloudBackup.status）",
   "method": "cloudBackup.status",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"cloudBackup.status\" -> return cloudBackup.status()",
   "runnable": true
  },
  {
   "id": "bridge.cloudBackup.login",
   "category": "核心后端 Bridge API",
   "name": "cloudBackup.login",
   "title": "核心后端 · 登录（cloudBackup.login）",
   "method": "cloudBackup.login",
   "kind": "bridge",
   "params": {
    "username": "",
    "password": "",
    "captcha": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"cloudBackup.login\" -> return cloudBackup.login(p.optString(\"username\"), p.optString(\"password\"), p.optString(\"captcha\"))",
   "runnable": true
  },
  {
   "id": "bridge.cloudBackup.loginByCookie",
   "category": "核心后端 Bridge API",
   "name": "cloudBackup.loginByCookie",
   "title": "核心后端 · 接口 cloudBackup.loginByCookie",
   "method": "cloudBackup.loginByCookie",
   "kind": "bridge",
   "params": {
    "cookie": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"cloudBackup.loginByCookie\" -> return cloudBackup.loginByCookie(p.optString(\"cookie\"))",
   "runnable": true
  },
  {
   "id": "bridge.cloudBackup.logout",
   "category": "核心后端 Bridge API",
   "name": "cloudBackup.logout",
   "title": "核心后端 · 退出登录（cloudBackup.logout）",
   "method": "cloudBackup.logout",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"cloudBackup.logout\" -> return cloudBackup.logout()",
   "runnable": true
  },
  {
   "id": "bridge.cloudBackup.list",
   "category": "核心后端 Bridge API",
   "name": "cloudBackup.list",
   "title": "核心后端 · 获取列表（cloudBackup.list）",
   "method": "cloudBackup.list",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"cloudBackup.list\" -> return cloudBackup.list()",
   "runnable": true
  },
  {
   "id": "bridge.cloudBackup.backup",
   "category": "核心后端 Bridge API",
   "name": "cloudBackup.backup",
   "title": "核心后端 · 接口 cloudBackup.backup",
   "method": "cloudBackup.backup",
   "kind": "bridge",
   "params": {
    "selected": {},
    "overwrite": true
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"cloudBackup.backup\" -> return cloudBackup.backup(p.optJSONObject(\"selected\") ?: JSONObject(), p.optBoolean(\"overwrite\", true))",
   "runnable": true
  },
  {
   "id": "bridge.cloudBackup.restore",
   "category": "核心后端 Bridge API",
   "name": "cloudBackup.restore",
   "title": "核心后端 · 接口 cloudBackup.restore",
   "method": "cloudBackup.restore",
   "kind": "bridge",
   "params": {
    "fileId": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"cloudBackup.restore\" -> return cloudBackup.restore(p.optString(\"fileId\").takeIf { it.isNotBlank() })",
   "runnable": true
  },
  {
   "id": "bridge.cloudBackup.delete",
   "category": "核心后端 Bridge API",
   "name": "cloudBackup.delete",
   "title": "核心后端 · 删除（cloudBackup.delete）",
   "method": "cloudBackup.delete",
   "kind": "bridge",
   "params": {
    "fileId": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"cloudBackup.delete\" -> return cloudBackup.delete(p.optString(\"fileId\").takeIf { it.isNotBlank() })",
   "runnable": true
  },
  {
   "id": "bridge.cloudBackup.setAuto",
   "category": "核心后端 Bridge API",
   "name": "cloudBackup.setAuto",
   "title": "核心后端 · 接口 cloudBackup.setAuto",
   "method": "cloudBackup.setAuto",
   "kind": "bridge",
   "params": {
    "enabled": false
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"cloudBackup.setAuto\" -> return cloudBackup.setAuto(p.optBoolean(\"enabled\", false))",
   "runnable": true
  },
  {
   "id": "bridge.cloudBackup.autoBackup",
   "category": "核心后端 Bridge API",
   "name": "cloudBackup.autoBackup",
   "title": "核心后端 · 接口 cloudBackup.autoBackup",
   "method": "cloudBackup.autoBackup",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"cloudBackup.autoBackup\" -> return cloudBackup.autoBackup()",
   "runnable": true
  },
  {
   "id": "bridge.danmaku.fetch",
   "category": "弹幕 Bridge API",
   "name": "danmaku.fetch",
   "title": "弹幕 · 接口 danmaku.fetch",
   "method": "danmaku.fetch",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"danmaku.fetch\" -> return danmaku.fetch(p)",
   "runnable": true
  },
  {
   "id": "bridge.danmaku.autoMatch",
   "category": "弹幕 Bridge API",
   "name": "danmaku.autoMatch",
   "title": "弹幕 · 接口 danmaku.autoMatch",
   "method": "danmaku.autoMatch",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"danmaku.autoMatch\" -> return autoDanmaku.match(p)",
   "runnable": true
  },
  {
   "id": "bridge.proxy.speed",
   "category": "网络与代理 Bridge API",
   "name": "proxy.speed",
   "title": "内置代理 · 接口 proxy.speed",
   "method": "proxy.speed",
   "kind": "bridge",
   "params": {
    "meter": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"proxy.speed\" -> return proxy.speed(p.optString(\"meter\"))",
   "runnable": true
  },
  {
   "id": "bridge.proxy.prepare",
   "category": "网络与代理 Bridge API",
   "name": "proxy.prepare",
   "title": "内置代理 · 接口 proxy.prepare",
   "method": "proxy.prepare",
   "kind": "bridge",
   "params": {
    "headers": {},
    "url": "",
    "referer": "",
    "playlist": "",
    "hls": false,
    "measure": false
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"proxy.prepare\" -> {\n                val headers = HashMap<String, String>()\n                p.optJSONObject(\"headers\")?.let { hs -> for (k in hs.keys()) headers[k] = hs.optString(k) }\n                return proxy.prepare(p.optString(\"url\"), p.optString(\"referer\"), headers,\n                    p.optString(\"playlist\").takeIf { it.isNotBlank() }, p.optBoolean(\"hls\", false),p.optBoolean(\"measure\"))\n            }",
   "runnable": true
  },
  {
   "id": "bridge.proxy.url",
   "category": "网络与代理 Bridge API",
   "name": "proxy.url",
   "title": "内置代理 · 接口 proxy.url",
   "method": "proxy.url",
   "kind": "bridge",
   "params": {
    "headers": {},
    "url": "",
    "referer": "",
    "playlist": "",
    "hls": false
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"proxy.url\" -> {\n                val headers = HashMap<String, String>()\n                p.optJSONObject(\"headers\")?.let { hs -> for (k in hs.keys()) headers[k] = hs.optString(k) }\n                return proxy.urlFor(p.optString(\"url\"), p.optString(\"referer\"), headers,\n                    p.optString(\"playlist\").takeIf { it.isNotBlank() }, p.optBoolean(\"hls\", false))\n            }",
   "runnable": true
  },
  {
   "id": "bridge.web.sniff",
   "category": "核心后端 Bridge API",
   "name": "web.sniff",
   "title": "核心后端 · 接口 web.sniff",
   "method": "web.sniff",
   "kind": "bridge",
   "params": {
    "headers": {},
    "url": "",
    "timeoutMs": 0
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"web.sniff\" -> {\n                val sniffer = webSniffer ?: throw IllegalStateException(\"当前平台不支持网页嗅探\")\n                val headers = HashMap<String, String>()\n                p.optJSONObject(\"headers\")?.let { hs -> for (k in hs.keys()) headers[k] = hs.optString(k) }\n                val res = sniffer(p.optString(\"url\"), headers, p.optLong(\"timeoutMs\", 15000))\n                return res ?: JSONObject()\n            }",
   "runnable": true
  },
  {
   "id": "bridge.tvbox.call",
   "category": "TVBox 配置与爬虫 Bridge API",
   "name": "tvbox.call",
   "title": "TVBox 配置 · 接口 tvbox.call",
   "method": "tvbox.call",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"tvbox.call\" -> return cleanTvboxResult(callTvboxGuarded(p))",
   "runnable": true
  },
  {
   "id": "bridge.tvbox.cookieStatus",
   "category": "TVBox 配置与爬虫 Bridge API",
   "name": "tvbox.cookieStatus",
   "title": "TVBox 配置 · 接口 tvbox.cookieStatus",
   "method": "tvbox.cookieStatus",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"tvbox.cookieStatus\" -> return tvboxEngine.cookieStatus()",
   "runnable": true
  },
  {
   "id": "bridge.tvbox.spGet",
   "category": "TVBox 配置与爬虫 Bridge API",
   "name": "tvbox.spGet",
   "title": "TVBox 配置 · 接口 tvbox.spGet",
   "method": "tvbox.spGet",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"tvbox.spGet\" -> return tvboxEngine.spGet(p)",
   "runnable": true
  },
  {
   "id": "bridge.tvbox.spPut",
   "category": "TVBox 配置与爬虫 Bridge API",
   "name": "tvbox.spPut",
   "title": "TVBox 配置 · 接口 tvbox.spPut",
   "method": "tvbox.spPut",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"tvbox.spPut\" -> return tvboxEngine.spPut(p)",
   "runnable": true
  },
  {
   "id": "bridge.tvbox.panLogin",
   "category": "TVBox 配置与爬虫 Bridge API",
   "name": "tvbox.panLogin",
   "title": "TVBox 配置 · 接口 tvbox.panLogin",
   "method": "tvbox.panLogin",
   "kind": "bridge",
   "params": {
    "op": "status"
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"tvbox.panLogin\" -> return tvboxEngine.panLoginManager.handle(p.optString(\"op\", \"status\"), p)",
   "runnable": true
  },
  {
   "id": "bridge.tvbox.proxyLocal",
   "category": "TVBox 配置与爬虫 Bridge API",
   "name": "tvbox.proxyLocal",
   "title": "TVBox 配置 · 接口 tvbox.proxyLocal",
   "method": "tvbox.proxyLocal",
   "kind": "bridge",
   "params": {
    "params": {},
    "siteKey": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"tvbox.proxyLocal\" -> {\n                val pm = HashMap<String, String>()\n                p.optJSONObject(\"params\")?.let { po -> for (k in po.keys()) pm[k] = po.optString(k) }\n                if (!pm.containsKey(\"siteKey\") && p.optString(\"siteKey\").isNotEmpty()) pm[\"siteKey\"] = p.optString(\"siteKey\")\n                val r = runCatching { TvboxProxyRouter.proxyLocal(pm) }.getOrNull()\n                if (r != null && r.size >= 2) {\n                    val bytes = r[1] as? ByteArray\n                    val b64 = if (bytes != null) Compat.b64Encode(bytes) else \"\"\n                    JSONObject().put(\"ok\", true).put(\"code\", r[0] ?: 200).put(\"bodyBase64\", b64).put(\"mime\", (r.getOrNull(2)?.toString() ?: \"text/html\"))\n                } else JSONObject().put(\"ok\", false)\n            }",
   "runnable": true
  },
  {
   "id": "bridge.tvbox.cacheSite",
   "category": "TVBox 配置与爬虫 Bridge API",
   "name": "tvbox.cacheSite",
   "title": "TVBox 配置 · 接口 tvbox.cacheSite",
   "method": "tvbox.cacheSite",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"tvbox.cacheSite\" -> return tvboxEngine.cacheSite(p) { ev ->\n                runCatching { eventSink?.invoke(\"tvboxDownload\", ev.toString()) }\n            }",
   "runnable": true
  },
  {
   "id": "bridge.tvbox.jsCall",
   "category": "TVBox 配置与爬虫 Bridge API",
   "name": "tvbox.jsCall",
   "title": "TVBox 配置 · 接口 tvbox.jsCall",
   "method": "tvbox.jsCall",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"tvbox.jsCall\" -> return tvboxEngine.jsCall(p)",
   "runnable": true
  },
  {
   "id": "bridge.tvbox.decodeConfig",
   "category": "TVBox 配置与爬虫 Bridge API",
   "name": "tvbox.decodeConfig",
   "title": "TVBox 配置 · 接口 tvbox.decodeConfig",
   "method": "tvbox.decodeConfig",
   "kind": "bridge",
   "params": {
    "text": "",
    "config": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"tvbox.decodeConfig\" -> {\n                val raw = p.optString(\"text\").ifBlank { p.optString(\"config\") }\n                val decoded = ConfigDecoder.decode(raw)\n                JSONObject().put(\"text\", decoded)\n            }",
   "runnable": true
  },
  {
   "id": "bridge.tvbox.parse",
   "category": "TVBox 配置与爬虫 Bridge API",
   "name": "tvbox.parse",
   "title": "TVBox 配置 · 解析链接（tvbox.parse）",
   "method": "tvbox.parse",
   "kind": "bridge",
   "params": {
    "parses": []
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"tvbox.parse\" -> {\n                val parsArr = p.optJSONArray(\"parses\")\n                if (parsArr != null) {\n                    val list = ArrayList<com.github.avbox.osc.bean.ParseBean>()\n                    for (i in 0 until parsArr.length()) {\n                        val o = parsArr.optJSONObject(i) ?: continue\n                        val b = com.github.avbox.osc.bean.ParseBean()\n                        b.name = if (o.isNull(\"name\")) null else o.optString(\"name\")\n                        b.url = if (o.optString(\"url\").isEmpty()) null else o.optString(\"url\")\n                        b.ext = if (o.optString(\"ext\").isEmpty()) null else o.optString(\"ext\")\n                        b.type = o.optInt(\"type\", 0)\n                        b.isDefault = o.optBoolean(\"default\", false)\n                        list.add(b)\n                    }\n                    TvboxProxyRouter.globalParses = list\n                }\n                PlayResultSupport.parse(p)\n            }",
   "runnable": true
  },
  {
   "id": "bridge.tvbox.registerConfig",
   "category": "TVBox 配置与爬虫 Bridge API",
   "name": "tvbox.registerConfig",
   "title": "TVBox 配置 · 接口 tvbox.registerConfig",
   "method": "tvbox.registerConfig",
   "kind": "bridge",
   "params": {
    "flags": [],
    "sites": [],
    "proxyPort": 0
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"tvbox.registerConfig\" -> {\n                val flagArr = p.optJSONArray(\"flags\")\n                val flags = ArrayList<String>()\n                if (flagArr != null) for (i in 0 until flagArr.length()) flags.add(flagArr.optString(i))\n                TvboxProxyRouter.globalFlags = flags\n                val sitesArr = p.optJSONArray(\"sites\")\n                if (sitesArr != null) {\n                    for (i in 0 until sitesArr.length()) {\n                        val s = sitesArr.optJSONObject(i) ?: continue\n                        val key = s.optString(\"key\").ifEmpty { s.optString(\"api\") }\n                        TvboxProxyRouter.register(\n                            TvboxProxyRouter.SiteInfo(\n                                key = key, name = s.optString(\"name\"), api = s.optString(\"api\"),\n                                ext = s.opt(\"ext\")?.toString() ?: \"\", type = s.optInt(\"type\", 3),\n                                jar = s.optString(\"jar\").ifBlank { s.optString(\"spider\") }\n                            )\n                        )\n                    }\n                }\n                val proxyPort = p.optInt(\"proxyPort\", -1)\n                if (proxyPort > 0) com.github.catvod.Proxy.set(proxyPort)\n                val r = JSONObject().put(\"proxyUrl\", LocalAddressHelper.get())\n                return r\n            }",
   "runnable": true
  },
  {
   "id": "bridge.logs.list",
   "category": "核心后端 Bridge API",
   "name": "logs.list",
   "title": "核心后端 · 获取列表（logs.list）",
   "method": "logs.list",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"logs.list\" -> return AppLogs.list(store.dir, platformName)",
   "runnable": true
  },
  {
   "id": "bridge.logs.read",
   "category": "核心后端 Bridge API",
   "name": "logs.read",
   "title": "核心后端 · 读取内容（logs.read）",
   "method": "logs.read",
   "kind": "bridge",
   "params": {
    "id": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"logs.read\" -> return AppLogs.read(store.dir, platformName, p.optString(\"id\"))",
   "runnable": true
  },
  {
   "id": "bridge.logs.clear",
   "category": "核心后端 Bridge API",
   "name": "logs.clear",
   "title": "核心后端 · 清除记录（logs.clear）",
   "method": "logs.clear",
   "kind": "bridge",
   "params": {},
   "code": "// Kotlin 实现（Core.kt）：\n\"logs.clear\" -> return AppLogs.clear(store.dir, platformName)",
   "runnable": true
  },
  {
   "id": "bridge.logs.append",
   "category": "核心后端 Bridge API",
   "name": "logs.append",
   "title": "核心后端 · 接口 logs.append",
   "method": "logs.append",
   "kind": "bridge",
   "params": {
    "file": "app.log",
    "text": ""
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"logs.append\" -> { AppLogs.append(store.dir, platformName, p.optString(\"file\", \"app.log\"), p.optString(\"text\")); return true }",
   "runnable": true
  },
  {
   "id": "bridge.net.request",
   "category": "网络与代理 Bridge API",
   "name": "net.request",
   "title": "网络请求 · 接口 net.request",
   "method": "net.request",
   "kind": "bridge",
   "params": {
    "method": "GET",
    "url": "https://example.com",
    "headers": {}
   },
   "code": "// Kotlin 实现（Core.kt）：\n\"net.request\" -> {\n                val headers = HashMap<String, String>()\n                p.optJSONObject(\"headers\")?.let { hs -> for (k in hs.keys()) headers[k] = hs.optString(k) }\n                val body = p.optString(\"body\").takeIf { it.isNotEmpty() }?.toByteArray(Charsets.UTF_8)\n                val r = Http.request(\n                    p.optString(\"method\", \"GET\"), p.optString(\"url\"), headers, body,\n                    p.optLong(\"timeoutMs\", 15000), true\n                )\n                val o = JSONObject()\n                o.put(\"status\", r.status)\n                o.put(\"body\", Http.decodeText(r))\n                o.put(\"finalUrl\", r.finalUrl)\n                return o\n            }",
   "runnable": true
  },
  {
   "id": "bridge.device.brightness",
   "category": "平台设备 Bridge API",
   "name": "device.brightness",
   "title": "平台设备 · 接口 device.brightness",
   "method": "device.brightness",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.brightness\" -> {",
   "runnable": true
  },
  {
   "id": "bridge.device.chooseDownloadFolder",
   "category": "平台设备 Bridge API",
   "name": "device.chooseDownloadFolder",
   "title": "平台设备 · 接口 device.chooseDownloadFolder",
   "method": "device.chooseDownloadFolder",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Windows\n// 平台桥实现片段：\n\"device.chooseDownloadFolder\" -> pool.execute {",
   "runnable": true
  },
  {
   "id": "bridge.device.copy",
   "category": "平台设备 Bridge API",
   "name": "device.copy",
   "title": "平台设备 · 接口 device.copy",
   "method": "device.copy",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.copy\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.downloadUpdate",
   "category": "平台设备 Bridge API",
   "name": "device.downloadUpdate",
   "title": "平台设备 · 接口 device.downloadUpdate",
   "method": "device.downloadUpdate",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Windows\n// 平台桥实现片段：\n\"device.downloadUpdate\" -> {",
   "runnable": true
  },
  {
   "id": "bridge.device.exit",
   "category": "平台设备 Bridge API",
   "name": "device.exit",
   "title": "平台设备 · 接口 device.exit",
   "method": "device.exit",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.exit\" -> {",
   "runnable": true
  },
  {
   "id": "bridge.device.exportExpandZip",
   "category": "平台设备 Bridge API",
   "name": "device.exportExpandZip",
   "title": "平台设备 · 接口 device.exportExpandZip",
   "method": "device.exportExpandZip",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.exportExpandZip\" -> {",
   "runnable": true
  },
  {
   "id": "bridge.device.exportLiveSources",
   "category": "平台设备 Bridge API",
   "name": "device.exportLiveSources",
   "title": "平台设备 · 接口 device.exportLiveSources",
   "method": "device.exportLiveSources",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.exportLiveSources\" -> {",
   "runnable": true
  },
  {
   "id": "bridge.device.exportModules",
   "category": "平台设备 Bridge API",
   "name": "device.exportModules",
   "title": "平台设备 · 接口 device.exportModules",
   "method": "device.exportModules",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.exportModules\" -> {",
   "runnable": true
  },
  {
   "id": "bridge.device.exportThemeZip",
   "category": "平台设备 Bridge API",
   "name": "device.exportThemeZip",
   "title": "平台设备 · 接口 device.exportThemeZip",
   "method": "device.exportThemeZip",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.exportThemeZip\" -> {",
   "runnable": true
  },
  {
   "id": "bridge.device.fullscreen",
   "category": "平台设备 Bridge API",
   "name": "device.fullscreen",
   "title": "平台设备 · 接口 device.fullscreen",
   "method": "device.fullscreen",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.fullscreen\" -> {",
   "runnable": true
  },
  {
   "id": "bridge.device.haptic",
   "category": "平台设备 Bridge API",
   "name": "device.haptic",
   "title": "平台设备 · 接口 device.haptic",
   "method": "device.haptic",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android\n// 平台桥实现片段：\n\"device.haptic\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.importModuleFolders",
   "category": "平台设备 Bridge API",
   "name": "device.importModuleFolders",
   "title": "平台设备 · 接口 device.importModuleFolders",
   "method": "device.importModuleFolders",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.importModuleFolders\" -> {",
   "runnable": true
  },
  {
   "id": "bridge.device.importModuleZips",
   "category": "平台设备 Bridge API",
   "name": "device.importModuleZips",
   "title": "平台设备 · 接口 device.importModuleZips",
   "method": "device.importModuleZips",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.importModuleZips\" -> 平台桥处理（见 MainActivity.kt / DesktopBridge.kt）",
   "runnable": true
  },
  {
   "id": "bridge.device.installUpdate",
   "category": "平台设备 Bridge API",
   "name": "device.installUpdate",
   "title": "平台设备 · 接口 device.installUpdate",
   "method": "device.installUpdate",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Windows\n// 平台桥实现片段：\n\"device.installUpdate\" -> pool.execute {",
   "runnable": true
  },
  {
   "id": "bridge.device.keepScreenOn",
   "category": "平台设备 Bridge API",
   "name": "device.keepScreenOn",
   "title": "平台设备 · 接口 device.keepScreenOn",
   "method": "device.keepScreenOn",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.keepScreenOn\" -> {",
   "runnable": true
  },
  {
   "id": "bridge.device.logvarPickZip",
   "category": "平台设备 Bridge API",
   "name": "device.logvarPickZip",
   "title": "平台设备 · 接口 device.logvarPickZip",
   "method": "device.logvarPickZip",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android\n// 平台桥实现片段：\n\"device.logvarPickZip\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.musicIsland",
   "category": "平台设备 Bridge API",
   "name": "device.musicIsland",
   "title": "平台设备 · 接口 device.musicIsland",
   "method": "device.musicIsland",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android\n// 平台桥实现片段：\n\"device.musicIsland\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.nativePlayback",
   "category": "平台设备 Bridge API",
   "name": "device.nativePlayback",
   "title": "平台设备 · 接口 device.nativePlayback",
   "method": "device.nativePlayback",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android\n// 平台桥实现片段：\n\"device.nativePlayback\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.openCacheFolder",
   "category": "平台设备 Bridge API",
   "name": "device.openCacheFolder",
   "title": "平台设备 · 接口 device.openCacheFolder",
   "method": "device.openCacheFolder",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.openCacheFolder\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.openExternal",
   "category": "平台设备 Bridge API",
   "name": "device.openExternal",
   "title": "平台设备 · 接口 device.openExternal",
   "method": "device.openExternal",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.openExternal\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.openPanApp",
   "category": "平台设备 Bridge API",
   "name": "device.openPanApp",
   "title": "平台设备 · 接口 device.openPanApp",
   "method": "device.openPanApp",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android\n// 平台桥实现片段：\n\"device.openPanApp\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.orientation",
   "category": "平台设备 Bridge API",
   "name": "device.orientation",
   "title": "平台设备 · 接口 device.orientation",
   "method": "device.orientation",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.orientation\" -> {",
   "runnable": true
  },
  {
   "id": "bridge.device.panWebExchange",
   "category": "平台设备 Bridge API",
   "name": "device.panWebExchange",
   "title": "平台设备 · 接口 device.panWebExchange",
   "method": "device.panWebExchange",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android\n// 平台桥实现片段：\n\"device.panWebExchange\" -> {",
   "runnable": true
  },
  {
   "id": "bridge.device.pickExpandZip",
   "category": "平台设备 Bridge API",
   "name": "device.pickExpandZip",
   "title": "平台设备 · 接口 device.pickExpandZip",
   "method": "device.pickExpandZip",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.pickExpandZip\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.pickFile",
   "category": "平台设备 Bridge API",
   "name": "device.pickFile",
   "title": "平台设备 · 接口 device.pickFile",
   "method": "device.pickFile",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.pickFile\" -> {",
   "runnable": true
  },
  {
   "id": "bridge.device.pickYgFiles",
   "category": "平台设备 Bridge API",
   "name": "device.pickYgFiles",
   "title": "平台设备 · 接口 device.pickYgFiles",
   "method": "device.pickYgFiles",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android\n// 平台桥实现片段：\n\"device.pickYgFiles\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.pipState",
   "category": "平台设备 Bridge API",
   "name": "device.pipState",
   "title": "平台设备 · 接口 device.pipState",
   "method": "device.pipState",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.pipState\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.playerInsets",
   "category": "平台设备 Bridge API",
   "name": "device.playerInsets",
   "title": "平台设备 · 接口 device.playerInsets",
   "method": "device.playerInsets",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android\n// 平台桥实现片段：\n\"device.playerInsets\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.posterDiagnostics",
   "category": "平台设备 Bridge API",
   "name": "device.posterDiagnostics",
   "title": "平台设备 · 接口 device.posterDiagnostics",
   "method": "device.posterDiagnostics",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android\n// 平台桥实现片段：\n\"device.posterDiagnostics\" -> scope.launch {",
   "runnable": true
  },
  {
   "id": "bridge.device.routeChanged",
   "category": "平台设备 Bridge API",
   "name": "device.routeChanged",
   "title": "平台设备 · 接口 device.routeChanged",
   "method": "device.routeChanged",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android\n// 平台桥实现片段：\n\"device.routeChanged\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.saveBackup",
   "category": "平台设备 Bridge API",
   "name": "device.saveBackup",
   "title": "平台设备 · 接口 device.saveBackup",
   "method": "device.saveBackup",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.saveBackup\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.savePoster",
   "category": "平台设备 Bridge API",
   "name": "device.savePoster",
   "title": "平台设备 · 接口 device.savePoster",
   "method": "device.savePoster",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.savePoster\" -> {",
   "runnable": true
  },
  {
   "id": "bridge.device.selectModuleFolders",
   "category": "平台设备 Bridge API",
   "name": "device.selectModuleFolders",
   "title": "平台设备 · 接口 device.selectModuleFolders",
   "method": "device.selectModuleFolders",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android\n// 平台桥实现片段：\n\"device.selectModuleFolders\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.statusInset",
   "category": "平台设备 Bridge API",
   "name": "device.statusInset",
   "title": "平台设备 · 接口 device.statusInset",
   "method": "device.statusInset",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android\n// 平台桥实现片段：\n\"device.statusInset\" -> {",
   "runnable": true
  },
  {
   "id": "bridge.device.systemBars",
   "category": "平台设备 Bridge API",
   "name": "device.systemBars",
   "title": "平台设备 · 接口 device.systemBars",
   "method": "device.systemBars",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android\n// 平台桥实现片段：\n\"device.systemBars\" -> {",
   "runnable": true
  },
  {
   "id": "bridge.device.takeShortcut",
   "category": "平台设备 Bridge API",
   "name": "device.takeShortcut",
   "title": "平台设备 · 接口 device.takeShortcut",
   "method": "device.takeShortcut",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android\n// 平台桥实现片段：\n\"device.takeShortcut\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.uiReady",
   "category": "平台设备 Bridge API",
   "name": "device.uiReady",
   "title": "平台设备 · 接口 device.uiReady",
   "method": "device.uiReady",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.uiReady\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.volume",
   "category": "平台设备 Bridge API",
   "name": "device.volume",
   "title": "平台设备 · 接口 device.volume",
   "method": "device.volume",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.volume\" -> {",
   "runnable": true
  },
  {
   "id": "bridge.device.volumeKeys",
   "category": "平台设备 Bridge API",
   "name": "device.volumeKeys",
   "title": "平台设备 · 接口 device.volumeKeys",
   "method": "device.volumeKeys",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android\n// 平台桥实现片段：\n\"device.volumeKeys\" -> { volumeKeyTakeover = p.optBoolean(\"on\", false); ok(id, true) }",
   "runnable": true
  },
  {
   "id": "bridge.device.webDialog",
   "category": "平台设备 Bridge API",
   "name": "device.webDialog",
   "title": "平台设备 · 接口 device.webDialog",
   "method": "device.webDialog",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Android/Windows\n// 平台桥实现片段：\n\"device.webDialog\" -> runOnUiThread {",
   "runnable": true
  },
  {
   "id": "bridge.device.window",
   "category": "平台设备 Bridge API",
   "name": "device.window",
   "title": "平台设备 · 接口 device.window",
   "method": "device.window",
   "kind": "bridge",
   "params": {},
   "code": "支持平台: Windows\n// 平台桥实现片段：\n\"device.window\" -> onEdt(id, method) {",
   "runnable": true
  },
  {
   "id": "dep.android.ExoPlayer.Builder#build",
   "category": "安卓依赖库 API",
   "name": "ExoPlayer.Builder#build",
   "title": "创建 Media3 ExoPlayer 实例（项目 NativePlayback.kt 真实实现）",
   "kind": "reference",
   "params": {},
   "signature": "ExoPlayer.Builder(activity, renderer).setMediaSourceFactory(source).setLoadControl(...).build()",
   "code": "val renderer = DefaultRenderersFactory(activity)\n    .setMediaCodecSelector(selector).setEnableDecoderFallback(true)\nval source = DefaultMediaSourceFactory(OkHttpDataSource.Factory(Http.client))\nval exo = ExoPlayer.Builder(activity, renderer).setMediaSourceFactory(source)\n    .setLoadControl(DefaultLoadControl.Builder().setBufferDurationsMs(15000, 60000, 1000, 2500).build()).build()",
   "runnable": false
  },
  {
   "id": "dep.android.ExoPlayer#setMediaItem",
   "category": "安卓依赖库 API",
   "name": "ExoPlayer#setMediaItem",
   "title": "设置 Media3 媒体项并准备播放",
   "kind": "reference",
   "params": {},
   "signature": "void setMediaItem(MediaItem mediaItem)",
   "code": "exo.setMediaItem(MediaItem.fromUri(videoUrl))\nexo.prepare()\nexo.playWhenReady = true",
   "runnable": false
  },
  {
   "id": "dep.android.ExoPlayer#prepare",
   "category": "安卓依赖库 API",
   "name": "ExoPlayer#prepare",
   "title": "准备 ExoPlayer 解码器与数据源",
   "kind": "reference",
   "params": {},
   "signature": "void prepare()",
   "code": "exo.prepare()",
   "runnable": false
  },
  {
   "id": "dep.android.ExoPlayer#play",
   "category": "安卓依赖库 API",
   "name": "ExoPlayer#play",
   "title": "开始播放 / 继续播放",
   "kind": "reference",
   "params": {},
   "signature": "void play()",
   "code": "exo.play()",
   "runnable": false
  },
  {
   "id": "dep.android.ExoPlayer#pause",
   "category": "安卓依赖库 API",
   "name": "ExoPlayer#pause",
   "title": "暂停播放",
   "kind": "reference",
   "params": {},
   "signature": "void pause()",
   "code": "exo.pause()",
   "runnable": false
  },
  {
   "id": "dep.android.ExoPlayer#stop",
   "category": "安卓依赖库 API",
   "name": "ExoPlayer#stop",
   "title": "停止播放并复位",
   "kind": "reference",
   "params": {},
   "signature": "void stop()",
   "code": "exo.stop()",
   "runnable": false
  },
  {
   "id": "dep.android.ExoPlayer#seekTo",
   "category": "安卓依赖库 API",
   "name": "ExoPlayer#seekTo",
   "title": "跳转到指定毫秒位置",
   "kind": "reference",
   "params": {},
   "signature": "void seekTo(long positionMs)",
   "code": "exo.seekTo(positionMs)",
   "runnable": false
  },
  {
   "id": "dep.android.ExoPlayer#release",
   "category": "安卓依赖库 API",
   "name": "ExoPlayer#release",
   "title": "释放 ExoPlayer 内核资源",
   "kind": "reference",
   "params": {},
   "signature": "void release()",
   "code": "exo.release()",
   "runnable": false
  },
  {
   "id": "dep.android.ExoPlayer#setVideoSurfaceView",
   "category": "安卓依赖库 API",
   "name": "ExoPlayer#setVideoSurfaceView",
   "title": "绑定 SurfaceView 视频渲染画面",
   "kind": "reference",
   "params": {},
   "signature": "void setVideoSurfaceView(SurfaceView view)",
   "code": "exo.setVideoSurfaceView(surfaceView)",
   "runnable": false
  },
  {
   "id": "dep.android.ExoPlayer#addListener",
   "category": "安卓依赖库 API",
   "name": "ExoPlayer#addListener",
   "title": "监听播放状态/缓冲/错误（实现 Player.Listener）",
   "kind": "reference",
   "params": {},
   "signature": "void addListener(Player.Listener listener)",
   "code": "exo.addListener(object : Player.Listener {\n    override fun onPlaybackStateChanged(playbackState: Int) {\n        if (playbackState == Player.STATE_READY) { /* ready */ }\n    }\n    override fun onIsPlayingChanged(isPlaying: Boolean) { /* play/pause */ }\n})",
   "runnable": false
  },
  {
   "id": "dep.android.DefaultMediaSourceFactory + OkHttpDataSource",
   "category": "安卓依赖库 API",
   "name": "DefaultMediaSourceFactory + OkHttpDataSource",
   "title": "为 ExoPlayer 配置带 OkHttp 与自定义 Header 的 HLS/DASH 数据源",
   "kind": "reference",
   "params": {},
   "signature": "DefaultMediaSourceFactory(DataSource.Factory)",
   "code": "val factory = OkHttpDataSource.Factory(okHttpClient)\n    .setDefaultRequestProperties(mapOf('Referer' to referer, 'User-Agent' to ua))\nval source = DefaultMediaSourceFactory(factory)\n    .createMediaSource(MediaItem.fromUri(hlsUrl))\nexo.setMediaSource(source)",
   "runnable": false
  },
  {
   "id": "dep.android.HlsMediaSource / DashMediaSource",
   "category": "安卓依赖库 API",
   "name": "HlsMediaSource / DashMediaSource",
   "title": "显式构建 HLS (.m3u8) 或 DASH (.mpd) 媒体源",
   "kind": "reference",
   "params": {},
   "signature": "HlsMediaSource.Factory(dataSourceFactory).createMediaSource(item)",
   "code": "val hlsSource = HlsMediaSource.Factory(OkHttpDataSource.Factory(Http.client))\n    .createMediaSource(MediaItem.fromUri(m3u8Url))\nexo.setMediaSource(hlsSource)\nexo.prepare()",
   "runnable": false
  },
  {
   "id": "dep.android.MediaSession + MediaStyle 通知（系统灵动岛）",
   "category": "安卓依赖库 API",
   "name": "MediaSession + MediaStyle 通知（系统灵动岛）",
   "title": "通过 MediaSession 与媒体通知驱动厂商系统自带灵动岛/灵动胶囊",
   "kind": "reference",
   "params": {},
   "signature": "MediaSession(ctx, 'tag').apply { isActive = true }",
   "code": "val ms = MediaSession(this, 'YouMuMusicIsland')\nms.setCallback(object : MediaSession.Callback() {\n    override fun onPlay() { onTogglePlay?.invoke() }\n    override fun onPause() { onTogglePlay?.invoke() }\n})\nms.setMetadata(MediaMetadata.Builder()\n    .putString(MediaMetadata.METADATA_KEY_TITLE, title)\n    .putString(MediaMetadata.METADATA_KEY_ARTIST, subtitle).build())\nms.setPlaybackState(PlaybackState.Builder().setActions(PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE).setState(if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, 0L, 1f).build())\nms.isActive = true\nstartForeground(NOTIF_ID, Notification.Builder(this, CHANNEL_ID)\n    .setContentTitle(title).setContentText(subtitle).setLargeIcon(albumArt)\n    .setStyle(androidx.media.app.NotificationCompat.MediaStyle().setMediaSession(ms.sessionToken)).build())",
   "runnable": false
  },
  {
   "id": "dep.android.registerForActivityResult(OpenDocument)",
   "category": "安卓依赖库 API",
   "name": "registerForActivityResult(OpenDocument)",
   "title": "SAF 选择本地文件（ZIP / JSON），优幕插件与拓展本地导入即采用此方式",
   "kind": "reference",
   "params": {},
   "signature": "ActivityResultLauncher<String>",
   "code": "private val expandZipPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->\n    if (uri != null) { /* read bytes via contentResolver.openInputStream(uri) */ }\n}\nexpandZipPicker.launch('application/zip')",
   "runnable": false
  },
  {
   "id": "dep.android.ActivityResultContracts.CreateDocument",
   "category": "安卓依赖库 API",
   "name": "ActivityResultContracts.CreateDocument",
   "title": "SAF 导出文件到用户指定目录（优幕 API/插件/拓展导出）",
   "kind": "reference",
   "params": {},
   "signature": "registerForActivityResult(CreateDocument('*/*'))",
   "code": "private val savePicker = registerForActivityResult(ActivityResultContracts.CreateDocument('*/*')) { uri ->\n    uri?.let { contentResolver.openOutputStream(it)?.use { os -> os.write(payloadBytes) } }\n}\nsavePicker.launch('优幕-API接口.json')",
   "runnable": false
  },
  {
   "id": "dep.android.OnBackPressedCallback",
   "category": "安卓依赖库 API",
   "name": "OnBackPressedCallback",
   "title": "拦截安卓物理返回键（优幕 handleBack / ExpandRuntime 入口）",
   "kind": "reference",
   "params": {},
   "signature": "onBackPressedDispatcher.addCallback(callback)",
   "code": "onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {\n    override fun handleOnBackPressed() {\n        webView.evaluateJavascript('window.onYmBack && window.onYmBack()', null)\n    }\n})",
   "runnable": false
  },
  {
   "id": "dep.android.WebView#evaluateJavascript",
   "category": "安卓依赖库 API",
   "name": "WebView#evaluateJavascript",
   "title": "原生 Activity 调用 Web UI 中的 JS 函数（安卓返回键回调）",
   "kind": "reference",
   "params": {},
   "signature": "void evaluateJavascript(String script, ValueCallback<String>? resultCallback)",
   "code": "webView.evaluateJavascript(\n    'window.onYmBack && window.onYmBack()', null\n)",
   "runnable": false
  },
  {
   "id": "dep.android.WebView#addJavascriptInterface",
   "category": "安卓依赖库 API",
   "name": "WebView#addJavascriptInterface",
   "title": "注册原生 @JavascriptInterface 桥给 JS 调用",
   "kind": "reference",
   "params": {},
   "signature": "void addJavascriptInterface(Object obj, String name)",
   "code": "class Bridge {\n    @JavascriptInterface\n    fun post(method: String, params: String, id: Int) { /* dispatch */ }\n}\nwebView.addJavascriptInterface(Bridge(), 'AndroidBridge')",
   "runnable": false
  },
  {
   "id": "dep.android.WindowCompat#setDecorFitsSystemWindows",
   "category": "安卓依赖库 API",
   "name": "WindowCompat#setDecorFitsSystemWindows",
   "title": "开启沉浸式全透明状态栏并获取 WindowInsets 状态栏高度",
   "kind": "reference",
   "params": {},
   "signature": "static void setDecorFitsSystemWindows(Window window, boolean decorFitsSystemWindows)",
   "code": "WindowCompat.setDecorFitsSystemWindows(window, false)\nViewCompat.setOnApplyWindowInsetsListener(view) { v, insets ->\n    val sb = insets.getInsets(WindowInsetsCompat.Type.statusBars())\n    // 头部内容下移 sb.top，背景延伸到状态栏\n    v.setPadding(v.paddingLeft, sb.top, v.paddingRight, v.paddingBottom)\n    insets\n}",
   "runnable": false
  },
  {
   "id": "dep.android.QuickJSContext#create",
   "category": "安卓依赖库 API",
   "name": "QuickJSContext#create",
   "title": "创建 QuickJS 脚本引擎上下文（优幕 spider JS 插件运行内核，包名 com.whl.quickjs.wrapper）",
   "kind": "reference",
   "params": {},
   "signature": "static QuickJSContext create()",
   "code": "import com.whl.quickjs.wrapper.QuickJSContext\nval ctx = QuickJSContext.create()\nctx.evaluate('1 + 2')",
   "runnable": false
  },
  {
   "id": "dep.android.QuickJSContext#evaluate",
   "category": "安卓依赖库 API",
   "name": "QuickJSContext#evaluate",
   "title": "执行 JavaScript 表达式或脚本源码",
   "kind": "reference",
   "params": {},
   "signature": "Object evaluate(String script)",
   "code": "val res = ctx.evaluate('(function(){ return { ok: true, n: 42 }; })()')",
   "runnable": false
  },
  {
   "id": "dep.android.QuickJSContext#call",
   "category": "安卓依赖库 API",
   "name": "QuickJSContext#call",
   "title": "调用 JS 全局/导出函数并传参",
   "kind": "reference",
   "params": {},
   "signature": "Object call(JSFunction func, Object... args)",
   "code": "val fn = ctx.globalObject.getJSFunction('search')\nval result = ctx.call(fn, '斗罗大陆', 1)",
   "runnable": false
  },
  {
   "id": "dep.android.QuickJSContext#getGlobalObject",
   "category": "安卓依赖库 API",
   "name": "QuickJSContext#getGlobalObject",
   "title": "获取全局对象并挂载原生桥接口",
   "kind": "reference",
   "params": {},
   "signature": "JSObject getGlobalObject()",
   "code": "val g = ctx.globalObject\ng.set('__androidHost', hostBridgeObj)",
   "runnable": false
  },
  {
   "id": "dep.android.JSCallFunction",
   "category": "安卓依赖库 API",
   "name": "JSCallFunction",
   "title": "Java/Kotlin 回调函数暴露给 JS 异步调用",
   "kind": "reference",
   "params": {},
   "signature": "interface JSCallFunction { void call(Object... args); }",
   "code": "import com.whl.quickjs.wrapper.JSCallFunction\nval cb = JSCallFunction { args -> println(args[0]) }",
   "runnable": false
  },
  {
   "id": "dep.android.JSFunction#call",
   "category": "安卓依赖库 API",
   "name": "JSFunction#call",
   "title": "调用 JSFunction 对象函数",
   "kind": "reference",
   "params": {},
   "signature": "Object call(Object... args)",
   "code": "import com.whl.quickjs.wrapper.JSFunction\nval jsFn: JSFunction = obj.getJSFunction('main')\nval out = jsFn.call(arg1, arg2)",
   "runnable": false
  },
  {
   "id": "dep.android.JSObject#getString / put",
   "category": "安卓依赖库 API",
   "name": "JSObject#getString / put",
   "title": "读写 JS 对象属性",
   "kind": "reference",
   "params": {},
   "signature": "String getString(String key) / void set(String key, Object val)",
   "code": "import com.whl.quickjs.wrapper.JSObject\nval obj: JSObject = res as JSObject\nval title = obj.getString('title')\nobj.set('handled', true)",
   "runnable": false
  },
  {
   "id": "dep.android.IjkMediaPlayer#constructor",
   "category": "安卓依赖库 API",
   "name": "IjkMediaPlayer#constructor",
   "title": "ijkplayer：创建 ijkplayer 播放实例",
   "kind": "reference",
   "params": {},
   "signature": "IjkMediaPlayer()",
   "code": "val mp = IjkMediaPlayer()",
   "runnable": false
  },
  {
   "id": "dep.android.IjkMediaPlayer#setOption",
   "category": "安卓依赖库 API",
   "name": "IjkMediaPlayer#setOption",
   "title": "ijkplayer：设置 ijkplayer 解码/缓冲参数",
   "kind": "reference",
   "params": {},
   "signature": "void setOption(int category, String name, long value)",
   "code": "mp.setOption(IjkMediaPlayer.OPT_CATEGORY_PLAYER, 'mediacodec', 1)\nmp.setOption(IjkMediaPlayer.OPT_CATEGORY_FORMAT, 'http-detect-range-support', 1L)",
   "runnable": false
  },
  {
   "id": "dep.android.IjkMediaPlayer#setDataSource",
   "category": "安卓依赖库 API",
   "name": "IjkMediaPlayer#setDataSource",
   "title": "ijkplayer：设置视频播放地址与请求头",
   "kind": "reference",
   "params": {},
   "signature": "void setDataSource(Context context, Uri uri, Map<String, String> headers)",
   "code": "mp.setDataSource(activity, Uri.parse(url), mapOf('Referer' to ref, 'User-Agent' to ua))",
   "runnable": false
  },
  {
   "id": "dep.android.IjkMediaPlayer#prepareAsync",
   "category": "安卓依赖库 API",
   "name": "IjkMediaPlayer#prepareAsync",
   "title": "ijkplayer：异步准备播放",
   "kind": "reference",
   "params": {},
   "signature": "void prepareAsync()",
   "code": "mp.prepareAsync()",
   "runnable": false
  },
  {
   "id": "dep.android.IjkMediaPlayer#start",
   "category": "安卓依赖库 API",
   "name": "IjkMediaPlayer#start",
   "title": "ijkplayer：开始播放",
   "kind": "reference",
   "params": {},
   "signature": "void start()",
   "code": "mp.start()",
   "runnable": false
  },
  {
   "id": "dep.android.IjkMediaPlayer#pause",
   "category": "安卓依赖库 API",
   "name": "IjkMediaPlayer#pause",
   "title": "ijkplayer：暂停播放",
   "kind": "reference",
   "params": {},
   "signature": "void pause()",
   "code": "mp.pause()",
   "runnable": false
  },
  {
   "id": "dep.android.IjkMediaPlayer#seekTo",
   "category": "安卓依赖库 API",
   "name": "IjkMediaPlayer#seekTo",
   "title": "ijkplayer：跳转播放进度",
   "kind": "reference",
   "params": {},
   "signature": "void seekTo(long msec)",
   "code": "mp.seekTo(posMs)",
   "runnable": false
  },
  {
   "id": "dep.android.IjkMediaPlayer#getCurrentPosition",
   "category": "安卓依赖库 API",
   "name": "IjkMediaPlayer#getCurrentPosition",
   "title": "ijkplayer：读取当前播放位置",
   "kind": "reference",
   "params": {},
   "signature": "long getCurrentPosition()",
   "code": "val pos = mp.currentPosition",
   "runnable": false
  },
  {
   "id": "dep.android.IjkMediaPlayer#release",
   "category": "安卓依赖库 API",
   "name": "IjkMediaPlayer#release",
   "title": "ijkplayer：释放 IjkPlayer",
   "kind": "reference",
   "params": {},
   "signature": "void release()",
   "code": "mp.release()",
   "runnable": false
  },
  {
   "id": "dep.android.IjkMediaPlayer#setOnPreparedListener",
   "category": "安卓依赖库 API",
   "name": "IjkMediaPlayer#setOnPreparedListener",
   "title": "ijkplayer：监听 prepared 回调",
   "kind": "reference",
   "params": {},
   "signature": "void setOnPreparedListener(IMediaPlayer.OnPreparedListener listener)",
   "code": "mp.setOnPreparedListener { it.start() }",
   "runnable": false
  },
  {
   "id": "dep.android.OkHttpClient#newCall",
   "category": "安卓依赖库 API",
   "name": "OkHttpClient#newCall",
   "title": "OkHttp 4.12 执行 HTTP 请求",
   "kind": "reference",
   "params": {},
   "signature": "Call OkHttpClient.newCall(Request request)",
   "code": "val client = OkHttpClient.Builder()\n    .connectTimeout(15, TimeUnit.SECONDS)\n    .readTimeout(20, TimeUnit.SECONDS).build()\nval req = Request.Builder().url(url)\n    .header('User-Agent', 'UYouMuPlayer').get().build()\nclient.newCall(req).execute().use { resp ->\n    val text = resp.body?.string() ?: ''\n}",
   "runnable": false
  },
  {
   "id": "dep.win.OkHttpClient#newCall",
   "category": "Windows 依赖库 API",
   "name": "OkHttpClient#newCall",
   "title": "OkHttp 4.12 执行 HTTP 请求（JVM 共享库）",
   "kind": "reference",
   "params": {},
   "signature": "Call OkHttpClient.newCall(Request request)",
   "code": "val client = OkHttpClient.Builder()\n    .connectTimeout(15, TimeUnit.SECONDS)\n    .readTimeout(20, TimeUnit.SECONDS).build()\nval req = Request.Builder().url(url)\n    .header('User-Agent', 'UYouMuPlayer').get().build()\nclient.newCall(req).execute().use { resp ->\n    val text = resp.body?.string() ?: ''\n}",
   "runnable": false
  },
  {
   "id": "dep.android.Request.Builder#post",
   "category": "安卓依赖库 API",
   "name": "Request.Builder#post",
   "title": "构造 POST JSON 请求体",
   "kind": "reference",
   "params": {},
   "signature": "Request.Builder post(RequestBody body)",
   "code": "val body = jsonStr.toRequestBody('application/json; charset=utf-8'.toMediaType())\nval req = Request.Builder().url(api).post(body).addHeader('Cookie', cookie).build()",
   "runnable": false
  },
  {
   "id": "dep.win.Request.Builder#post",
   "category": "Windows 依赖库 API",
   "name": "Request.Builder#post",
   "title": "构造 POST JSON 请求体（JVM 共享库）",
   "kind": "reference",
   "params": {},
   "signature": "Request.Builder post(RequestBody body)",
   "code": "val body = jsonStr.toRequestBody('application/json; charset=utf-8'.toMediaType())\nval req = Request.Builder().url(api).post(body).addHeader('Cookie', cookie).build()",
   "runnable": false
  },
  {
   "id": "dep.android.DnsOverHttps#Builder",
   "category": "安卓依赖库 API",
   "name": "DnsOverHttps#Builder",
   "title": "OkHttp DNS-over-HTTPS 防 DNS 污染解析（HttpClients.kt 使用）",
   "kind": "reference",
   "params": {},
   "signature": "DnsOverHttps.Builder(client).url(...).build()",
   "code": "import okhttp3.dnsoverhttps.DnsOverHttps\nval doh = DnsOverHttps.Builder(client)\n    .url(HttpUrl.parse('https://dns.alidns.com/dns-query')!!)\n    .bootstrapDnsHosts(InetAddress.getByName('223.5.5.5'))\n    .build()",
   "runnable": false
  },
  {
   "id": "dep.win.DnsOverHttps#Builder",
   "category": "Windows 依赖库 API",
   "name": "DnsOverHttps#Builder",
   "title": "OkHttp DNS-over-HTTPS 防 DNS 污染解析（HttpClients.kt 使用）（JVM 共享库）",
   "kind": "reference",
   "params": {},
   "signature": "DnsOverHttps.Builder(client).url(...).build()",
   "code": "import okhttp3.dnsoverhttps.DnsOverHttps\nval doh = DnsOverHttps.Builder(client)\n    .url(HttpUrl.parse('https://dns.alidns.com/dns-query')!!)\n    .bootstrapDnsHosts(InetAddress.getByName('223.5.5.5'))\n    .build()",
   "runnable": false
  },
  {
   "id": "dep.android.Jsoup#connect",
   "category": "安卓依赖库 API",
   "name": "Jsoup#connect",
   "title": "Jsoup 1.18.3 请求并解析 HTML 网页",
   "kind": "reference",
   "params": {},
   "signature": "Connection Jsoup.connect(String url)",
   "code": "import org.jsoup.Jsoup\nval doc = Jsoup.connect('https://example.com/list')\n    .userAgent('Mozilla/5.0').timeout(15000)\n    .referrer(referer).get()\nval titles = doc.select('.card-title').map { it.text() }\nval link = doc.selectFirst('a')?.attr('abs:href')",
   "runnable": false
  },
  {
   "id": "dep.win.Jsoup#connect",
   "category": "Windows 依赖库 API",
   "name": "Jsoup#connect",
   "title": "Jsoup 1.18.3 请求并解析 HTML 网页（JVM 共享库）",
   "kind": "reference",
   "params": {},
   "signature": "Connection Jsoup.connect(String url)",
   "code": "import org.jsoup.Jsoup\nval doc = Jsoup.connect('https://example.com/list')\n    .userAgent('Mozilla/5.0').timeout(15000)\n    .referrer(referer).get()\nval titles = doc.select('.card-title').map { it.text() }\nval link = doc.selectFirst('a')?.attr('abs:href')",
   "runnable": false
  },
  {
   "id": "dep.android.Gson#fromJson / toJson",
   "category": "安卓依赖库 API",
   "name": "Gson#fromJson / toJson",
   "title": "Gson 2.11 JSON 序列化与反序列化",
   "kind": "reference",
   "params": {},
   "signature": "T fromJson(String json, Class<T>) / String toJson(Object)",
   "code": "val gson = GsonBuilder().setLenient().create()\nval obj = gson.fromJson(jsonText, JsonObject::class.java)\nval sites = obj.getAsJsonArray('sites')",
   "runnable": false
  },
  {
   "id": "dep.win.Gson#fromJson / toJson",
   "category": "Windows 依赖库 API",
   "name": "Gson#fromJson / toJson",
   "title": "Gson 2.11 JSON 序列化与反序列化（JVM 共享库）",
   "kind": "reference",
   "params": {},
   "signature": "T fromJson(String json, Class<T>) / String toJson(Object)",
   "code": "val gson = GsonBuilder().setLenient().create()\nval obj = gson.fromJson(jsonText, JsonObject::class.java)\nval sites = obj.getAsJsonArray('sites')",
   "runnable": false
  },
  {
   "id": "dep.android.Rhino Context#evaluateString",
   "category": "安卓依赖库 API",
   "name": "Rhino Context#evaluateString",
   "title": "Rhino 1.8 JS 执行引擎（优幕 ModuleRuntime.kt 用于规则 JS 执行）",
   "kind": "reference",
   "params": {},
   "signature": "Context.enter() / cx.evaluateString(scope, script, sourceName, lineno, null)",
   "code": "import org.mozilla.javascript.Context\nval cx = Context.enter()\ntry {\n    val scope = cx.initStandardObjects()\n    cx.languageVersion = Context.VERSION_ES6\n    val result = cx.evaluateString(scope, scriptCode, 'module.js', 1, null)\n} finally { Context.exit() }",
   "runnable": false
  },
  {
   "id": "dep.win.Rhino Context#evaluateString",
   "category": "Windows 依赖库 API",
   "name": "Rhino Context#evaluateString",
   "title": "Rhino 1.8 JS 执行引擎（优幕 ModuleRuntime.kt 用于规则 JS 执行）（JVM 共享库）",
   "kind": "reference",
   "params": {},
   "signature": "Context.enter() / cx.evaluateString(scope, script, sourceName, lineno, null)",
   "code": "import org.mozilla.javascript.Context\nval cx = Context.enter()\ntry {\n    val scope = cx.initStandardObjects()\n    cx.languageVersion = Context.VERSION_ES6\n    val result = cx.evaluateString(scope, scriptCode, 'module.js', 1, null)\n} finally { Context.exit() }",
   "runnable": false
  },
  {
   "id": "dep.android.QRCodeWriter#encode",
   "category": "安卓依赖库 API",
   "name": "QRCodeWriter#encode",
   "title": "ZXing 3.5.4 生成二维码矩阵（优幕扫码/局域网配对码）",
   "kind": "reference",
   "params": {},
   "signature": "BitMatrix encode(String contents, BarcodeFormat format, int width, int height)",
   "code": "import com.google.zxing.qrcode.QRCodeWriter\nimport com.google.zxing.BarcodeFormat\nval matrix = QRCodeWriter().encode(pairingText, BarcodeFormat.QR_CODE, 360, 360)",
   "runnable": false
  },
  {
   "id": "dep.win.QRCodeWriter#encode",
   "category": "Windows 依赖库 API",
   "name": "QRCodeWriter#encode",
   "title": "ZXing 3.5.4 生成二维码矩阵（优幕扫码/局域网配对码）（JVM 共享库）",
   "kind": "reference",
   "params": {},
   "signature": "BitMatrix encode(String contents, BarcodeFormat format, int width, int height)",
   "code": "import com.google.zxing.qrcode.QRCodeWriter\nimport com.google.zxing.BarcodeFormat\nval matrix = QRCodeWriter().encode(pairingText, BarcodeFormat.QR_CODE, 360, 360)",
   "runnable": false
  },
  {
   "id": "dep.android.NanoHTTPD#serve",
   "category": "安卓依赖库 API",
   "name": "NanoHTTPD#serve",
   "title": "NanoHTTPD 2.3.1 本地 HTTP 服务（优幕 ProxyServer / 本地 UI 静态资源服务）",
   "kind": "reference",
   "params": {},
   "signature": "Response serve(IHTTPSession session)",
   "code": "override fun serve(session: IHTTPSession): Response {\n    return newFixedLengthResponse(Response.Status.OK, 'text/html; charset=utf-8', htmlText)\n}\n// server.start() 启动端口监听",
   "runnable": false
  },
  {
   "id": "dep.win.NanoHTTPD#serve",
   "category": "Windows 依赖库 API",
   "name": "NanoHTTPD#serve",
   "title": "NanoHTTPD 2.3.1 本地 HTTP 服务（优幕 ProxyServer / 本地 UI 静态资源服务）（JVM 共享库）",
   "kind": "reference",
   "params": {},
   "signature": "Response serve(IHTTPSession session)",
   "code": "override fun serve(session: IHTTPSession): Response {\n    return newFixedLengthResponse(Response.Status.OK, 'text/html; charset=utf-8', htmlText)\n}\n// server.start() 启动端口监听",
   "runnable": false
  },
  {
   "id": "dep.android.XStream#fromXML",
   "category": "安卓依赖库 API",
   "name": "XStream#fromXML",
   "title": "XStream 1.4.21 XML 与对象互转（RSS/部分 XML 解析）",
   "kind": "reference",
   "params": {},
   "signature": "Object fromXML(String xml)",
   "code": "val xs = XStream()\nxs.allowTypesByWildcard(arrayOf('com.umovie.core.**'))\nval obj = xs.fromXML(xmlText)",
   "runnable": false
  },
  {
   "id": "dep.win.XStream#fromXML",
   "category": "Windows 依赖库 API",
   "name": "XStream#fromXML",
   "title": "XStream 1.4.21 XML 与对象互转（RSS/部分 XML 解析）（JVM 共享库）",
   "kind": "reference",
   "params": {},
   "signature": "Object fromXML(String xml)",
   "code": "val xs = XStream()\nxs.allowTypesByWildcard(arrayOf('com.umovie.core.**'))\nval obj = xs.fromXML(xmlText)",
   "runnable": false
  },
  {
   "id": "dep.android.FileUtils#readFileToByteArray",
   "category": "安卓依赖库 API",
   "name": "FileUtils#readFileToByteArray",
   "title": "Commons IO 2.22 文件读取与流拷贝",
   "kind": "reference",
   "params": {},
   "signature": "byte[] FileUtils.readFileToByteArray(File file)",
   "code": "import org.apache.commons.io.FileUtils\nval bytes = FileUtils.readFileToByteArray(file)\nFileUtils.writeByteArrayToFile(outFile, bytes)",
   "runnable": false
  },
  {
   "id": "dep.win.FileUtils#readFileToByteArray",
   "category": "Windows 依赖库 API",
   "name": "FileUtils#readFileToByteArray",
   "title": "Commons IO 2.22 文件读取与流拷贝（JVM 共享库）",
   "kind": "reference",
   "params": {},
   "signature": "byte[] FileUtils.readFileToByteArray(File file)",
   "code": "import org.apache.commons.io.FileUtils\nval bytes = FileUtils.readFileToByteArray(file)\nFileUtils.writeByteArrayToFile(outFile, bytes)",
   "runnable": false
  },
  {
   "id": "dep.android.UniversalDetector",
   "category": "安卓依赖库 API",
   "name": "UniversalDetector",
   "title": "juniversalchardet 自动识别网页/文件字符编码（防中文乱码）",
   "kind": "reference",
   "params": {},
   "signature": "void handleData(byte[], int, int) / String getDetectedCharset()",
   "code": "val detector = UniversalDetector(null)\ndetector.handleData(bytes, 0, bytes.size)\ndetector.dataEnd()\nval charset = detector.getDetectedCharset() ?: 'UTF-8'",
   "runnable": false
  },
  {
   "id": "dep.win.UniversalDetector",
   "category": "Windows 依赖库 API",
   "name": "UniversalDetector",
   "title": "juniversalchardet 自动识别网页/文件字符编码（防中文乱码）（JVM 共享库）",
   "kind": "reference",
   "params": {},
   "signature": "void handleData(byte[], int, int) / String getDetectedCharset()",
   "code": "val detector = UniversalDetector(null)\ndetector.handleData(bytes, 0, bytes.size)\ndetector.dataEnd()\nval charset = detector.getDetectedCharset() ?: 'UTF-8'",
   "runnable": false
  },
  {
   "id": "dep.android.CoroutineScope#launch (Dispatchers.IO)",
   "category": "安卓依赖库 API",
   "name": "CoroutineScope#launch (Dispatchers.IO)",
   "title": "Kotlin Coroutines 1.9 协程并发请求与主线程切换",
   "kind": "reference",
   "params": {},
   "signature": "launch(Dispatchers.IO) { ... withContext(Dispatchers.Main) { } }",
   "code": "import kotlinx.coroutines.*\nscope.launch(kotlinx.coroutines.Dispatchers.IO) {\n    val result = suspendCancellableCoroutine { /* ... */ }\n    withContext(kotlinx.coroutines.Dispatchers.Main) {\n        updateUi(result)\n    }\n}",
   "runnable": false
  },
  {
   "id": "dep.win.CoroutineScope#launch (Dispatchers.IO)",
   "category": "Windows 依赖库 API",
   "name": "CoroutineScope#launch (Dispatchers.IO)",
   "title": "Kotlin Coroutines 1.9 协程并发请求与主线程切换（JVM 共享库）",
   "kind": "reference",
   "params": {},
   "signature": "launch(Dispatchers.IO) { ... withContext(Dispatchers.Main) { } }",
   "code": "import kotlinx.coroutines.*\nscope.launch(kotlinx.coroutines.Dispatchers.IO) {\n    val result = suspendCancellableCoroutine { /* ... */ }\n    withContext(kotlinx.coroutines.Dispatchers.Main) {\n        updateUi(result)\n    }\n}",
   "runnable": false
  },
  {
   "id": "dep.android.LogManager#getLogger",
   "category": "安卓依赖库 API",
   "name": "LogManager#getLogger",
   "title": "Log4j API 2.24 日志记录",
   "kind": "reference",
   "params": {},
   "signature": "Logger LogManager.getLogger(Class<?> cls)",
   "code": "val logger = LogManager.getLogger('UYouMu')\nlogger.info('Module loaded: {}', moduleId)\nlogger.error('Crash detail', throwable)",
   "runnable": false
  },
  {
   "id": "dep.win.LogManager#getLogger",
   "category": "Windows 依赖库 API",
   "name": "LogManager#getLogger",
   "title": "Log4j API 2.24 日志记录（JVM 共享库）",
   "kind": "reference",
   "params": {},
   "signature": "Logger LogManager.getLogger(Class<?> cls)",
   "code": "val logger = LogManager.getLogger('UYouMu')\nlogger.info('Module loaded: {}', moduleId)\nlogger.error('Crash detail', throwable)",
   "runnable": false
  },
  {
   "id": "dep.android.UMConfigure#init",
   "category": "安卓依赖库 API",
   "name": "UMConfigure#init",
   "title": "友盟 U-App 统计初始化（AppLog.kt 真实调用）",
   "kind": "reference",
   "params": {},
   "signature": "UMConfigure.init(Context, String, String, int, String)",
   "code": "com.umeng.commonsdk.UMConfigure.setLogEnabled(false)\ncom.umeng.commonsdk.UMConfigure.submitPolicyGrantResult(ctx, true)\ncom.umeng.commonsdk.UMConfigure.preInit(ctx, APP_KEY, CHANNEL)\ncom.umeng.commonsdk.UMConfigure.init(ctx, APP_KEY, CHANNEL, com.umeng.commonsdk.UMConfigure.DEVICE_TYPE_PHONE, null)",
   "runnable": false
  },
  {
   "id": "dep.win.UMConfigure#init",
   "category": "Windows 依赖库 API",
   "name": "UMConfigure#init",
   "title": "友盟 U-App 统计初始化（AppLog.kt 真实调用）（JVM 共享库）",
   "kind": "reference",
   "params": {},
   "signature": "UMConfigure.init(Context, String, String, int, String)",
   "code": "com.umeng.commonsdk.UMConfigure.setLogEnabled(false)\ncom.umeng.commonsdk.UMConfigure.submitPolicyGrantResult(ctx, true)\ncom.umeng.commonsdk.UMConfigure.preInit(ctx, APP_KEY, CHANNEL)\ncom.umeng.commonsdk.UMConfigure.init(ctx, APP_KEY, CHANNEL, com.umeng.commonsdk.UMConfigure.DEVICE_TYPE_PHONE, null)",
   "runnable": false
  },
  {
   "id": "dep.android.MMKV#encode / decodeString",
   "category": "安卓依赖库 API",
   "name": "MMKV#encode / decodeString",
   "title": "腾讯 MMKV 2.4.3 高性能键值存储（依赖已引入 androidApp）",
   "kind": "reference",
   "params": {},
   "signature": "boolean encode(String key, String value) / String decodeString(String key, String def)",
   "code": "import com.tencent.mmkv.MMKV\nMMKV.initialize(context)\nval mmkv = MMKV.defaultMMKV()\nmmkv.encode('expand_last_tab', '1')\nval tab = mmkv.decodeString('expand_last_tab', '0')",
   "runnable": false
  },
  {
   "id": "dep.win.MMKV#encode / decodeString",
   "category": "Windows 依赖库 API",
   "name": "MMKV#encode / decodeString",
   "title": "腾讯 MMKV 2.4.3 高性能键值存储（依赖已引入 androidApp）（JVM 共享库）",
   "kind": "reference",
   "params": {},
   "signature": "boolean encode(String key, String value) / String decodeString(String key, String def)",
   "code": "import com.tencent.mmkv.MMKV\nMMKV.initialize(context)\nval mmkv = MMKV.defaultMMKV()\nmmkv.encode('expand_last_tab', '1')\nval tab = mmkv.decodeString('expand_last_tab', '0')",
   "runnable": false
  },
  {
   "id": "dep.win.com.github.avbox.osc.util.AES",
   "category": "安卓依赖库 API",
   "name": "com.github.avbox.osc.util.AES",
   "title": "AVBox AES 加解密工具（so/json 解密链路）",
   "kind": "reference",
   "params": {},
   "signature": "AES.decrypt(String content, String key)",
   "code": "// AVBox osc AES 解密调用\nval plain = com.github.avbox.osc.util.AES.decrypt(cipherText, secretKey)",
   "runnable": false
  },
  {
   "id": "dep.win.com.github.avbox.osc.net.Http",
   "category": "安卓依赖库 API",
   "name": "com.github.avbox.osc.net.Http",
   "title": "AVBox 内置 HTTP 请求工具（同步 GET/POST、Headers 构造）",
   "kind": "reference",
   "params": {},
   "signature": "Http.get(String url, Map<String, String> headers)",
   "code": "// AVBox osc Http 调用\nval resp = com.github.avbox.osc.net.Http.get(url, mapOf('User-Agent' to ua))",
   "runnable": false
  },
  {
   "id": "dep.win.com.github.avbox.osc.net.SuperParse",
   "category": "安卓依赖库 API",
   "name": "com.github.avbox.osc.net.SuperParse",
   "title": "AVBox 超级解析（第三方解析接口聚合）",
   "kind": "reference",
   "params": {},
   "signature": "SuperParse.parse(...) / SuperParse.request(...)",
   "code": "// 项目引用: com.github.avbox.osc.net.SuperParse\n// 用于影视详情中的解析线路兜底",
   "runnable": false
  },
  {
   "id": "dep.win.com.github.avbox.osc.net.StreamProxy",
   "category": "安卓依赖库 API",
   "name": "com.github.avbox.osc.net.StreamProxy",
   "title": "AVBox 流媒体代理转发服务",
   "kind": "reference",
   "params": {},
   "signature": "StreamProxy.get(url, headers)",
   "code": "// 项目引用: com.github.avbox.osc.net.StreamProxy\n// 用于播放链接代理转发与嗅探",
   "runnable": false
  },
  {
   "id": "dep.win.com.github.avbox.osc.util.HeaderGuard",
   "category": "安卓依赖库 API",
   "name": "com.github.avbox.osc.util.HeaderGuard",
   "title": "AVBox 请求头防护/参数组装",
   "kind": "reference",
   "params": {},
   "signature": "HeaderGuard.wrap(...)",
   "code": "// 项目引用: com.github.avbox.osc.util.HeaderGuard",
   "runnable": false
  },
  {
   "id": "dep.win.com.github.catvod.crawler.js.Trans",
   "category": "安卓依赖库 API",
   "name": "com.github.catvod.crawler.js.Trans",
   "title": "TVBox / catvod 蜘蛛脚本 JS 转译兼容层",
   "kind": "reference",
   "params": {},
   "signature": "Trans.translate(...)",
   "code": "// 项目引用: com.github.catvod.crawler.js.Trans",
   "runnable": false
  },
  {
   "id": "dep.win.com.github.catvod.crawler.js.Global",
   "category": "安卓依赖库 API",
   "name": "com.github.catvod.crawler.js.Global",
   "title": "catvod 爬虫 QuickJS 运行环境（Global.kt 项目自带源码）",
   "kind": "reference",
   "params": {},
   "signature": "Global(executor).getProxy(boolean)",
   "code": "// shared/src/main/kotlin/com/github/catvod/crawler/js/Global.kt\n@Keep @Function\nfun getProxy(local: Boolean): String {\n    return JsHosts.get().proxyUrl(local) + '?do=js'\n}",
   "runnable": false
  },
  {
   "id": "dep.win.dex-tools Dex2jar.from",
   "category": "Windows 依赖库 API",
   "name": "dex-tools Dex2jar.from",
   "title": "将 APK 内 dex（TVBox 插件 jar 中的 class/dex）转换为 JVM jar（TvboxJvmLoader.kt 真实调用）",
   "kind": "reference",
   "params": {},
   "signature": "Dex2jar.from(File dex).to(Path output)",
   "code": "import com.googlecode.d2j.dex.Dex2jar\n// TvboxJvmLoader.kt 第 28 行真实实现：\nDex2jar.from(dex).to(raw.toPath())",
   "runnable": false
  },
  {
   "id": "dep.win.dex2jar",
   "category": "Windows 依赖库 API",
   "name": "com.googlecode.d2j.dex.Dex2jar#from",
   "title": "dex2jar 2.4.28 dex 转 jar（TVBox 插件加载）",
   "kind": "reference",
   "params": {},
   "signature": "Dex2jar.from(File).to(Path)",
   "code": "Dex2jar.from(dexFile).to(outJarPath)",
   "runnable": false
  },
  {
   "id": "dep.android.com.xunlei.downloadlib.XLDownloadManager",
   "category": "安卓依赖库 API",
   "name": "com.xunlei.downloadlib.XLDownloadManager",
   "title": "迅雷下载内核管理器（thunder.jar，磁力/种子下载能力）",
   "kind": "reference",
   "params": {},
   "signature": "XLDownloadManager.getInstance().startDownload(...) / pauseDownload(...)",
   "code": "// thunder.jar 内置类：com.xunlei.downloadlib.XLDownloadManager\n// 配合 Daemon.class 守护进程与 XLAppKeyChecker 初始化运行",
   "runnable": false
  },
  {
   "id": "dep.android.io.antmedia.rtmp_client.RtmpClient",
   "category": "安卓依赖库 API",
   "name": "io.antmedia.rtmp_client.RtmpClient",
   "title": "Ant Media RTMP 推流/拉流客户端（librmtp-client.jar）",
   "kind": "reference",
   "params": {},
   "signature": "RtmpClient(ConnectCheckerRtmp)",
   "code": "// librmtp-client.jar 提供 io.antmedia.rtmp_client.RtmpClient 与 RTMPMuxer\n// 支持 RTMP 推流连接、发送音视频包与状态回调",
   "runnable": false
  },
  {
   "id": "dep.win.swt.Browser",
   "category": "Windows 依赖库 API",
   "name": "org.eclipse.swt.browser.Browser",
   "title": "Windows 软件界面宿主：SWT Browser（Edge WebView2 内核）",
   "kind": "reference",
   "params": {},
   "signature": "Browser(Composite parent, int style) / setUrl / evaluate",
   "code": "import org.eclipse.swt.browser.Browser\nval browser = Browser(shell, SWT.NONE)\nbrowser.setUrl(core.proxy.uiUrl) // 加载软件主界面\n// 原生桥向 JS 返回 Promise 结果：\nbrowser.evaluate('window.__resolve($id, $json)')\n// 读取浏览器 Cookie（网盘登录同步）：\nval cookie = Browser.getCookie(url, null) ?: browser.evaluate('document.cookie')",
   "runnable": false
  },
  {
   "id": "dep.win.swt.BrowserFunction",
   "category": "Windows 依赖库 API",
   "name": "org.eclipse.swt.browser.BrowserFunction",
   "title": "SWT 原生 JS 桥函数（JS 调用 Windows DesktopBridge.post）",
   "kind": "reference",
   "params": {},
   "signature": "BrowserFunction(Browser browser, String name) / function(...)",
   "code": "BrowserFunction(browser, '__ymNativePost') {\n    fun function(args: Array<Any?>): Any? { /* bridge handle */ }\n}",
   "runnable": false
  },
  {
   "id": "dep.win.jna.Native",
   "category": "Windows 依赖库 API",
   "name": "com.sun.jna.Native#load",
   "title": "JNA 5.19.1 加载原生 DLL 动态库（libvlc.dll / mpv-1.dll / user32）",
   "kind": "reference",
   "params": {},
   "signature": "T Native.load(String libraryName, Class<T> interfaceClass)",
   "code": "val l = com.sun.jna.Native.load(f.absolutePath, MpvLib::class.java)\nval vlc = com.sun.jna.Native.load('libvlc', LibVlcApi::class.java)",
   "runnable": false
  },
  {
   "id": "dep.win.jna.Pointer",
   "category": "Windows 依赖库 API",
   "name": "com.sun.jna.Pointer#getString / getByteArray",
   "title": "JNA 指针内存读取与释放（mpv 属性读取 / libvlc 回调）",
   "kind": "reference",
   "params": {},
   "signature": "String getString(long offset) / void write(...)",
   "code": "val p = l.mpv_get_property_string(h, name) ?: return ''\ntry { p.getString(0) } finally { l.mpv_free(p) }",
   "runnable": false
  },
  {
   "id": "dep.win.compose",
   "category": "Windows 依赖库 API",
   "name": "org.jetbrains.compose.desktop.application.dsl.TargetFormat",
   "title": "Compose Desktop 桌面打包与窗口运行时（compose.desktop.currentOs 已引入）",
   "kind": "reference",
   "params": {},
   "signature": "compose.desktop { nativeDistributions { targetFormats(TargetFormat.Exe) } }",
   "code": "// desktopApp/build.gradle.kts\ncompose.desktop {\n    application {\n        mainClass = 'com.umovie.desktop.MainKt'\n        nativeDistributions {\n            targetFormats(TargetFormat.Exe, TargetFormat.AppImage)\n            packageName = '优幕'\n            modules('java.desktop', 'java.datatransfer', 'jdk.zipfs')\n        }\n    }\n}",
   "runnable": false
  },
  {
   "id": "dep.win.libvlc.libvlc_new",
   "category": "Windows 依赖库 API",
   "name": "libvlc_new",
   "title": "libVLC 内核接口：libvlc_new",
   "kind": "reference",
   "params": {},
   "signature": "libvlc_new(argc: Int, argv: Array<String>): Pointer?",
   "code": "// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun libvlc_new(argc: Int, argv: Array<String>): Pointer?\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.libvlc_new(0, arrayOf(''))",
   "runnable": false
  },
  {
   "id": "dep.win.libvlc.libvlc_errmsg",
   "category": "Windows 依赖库 API",
   "name": "libvlc_errmsg",
   "title": "libVLC 内核接口：libvlc_errmsg",
   "kind": "reference",
   "params": {},
   "signature": "libvlc_errmsg(inst: Pointer?): String?",
   "code": "// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun libvlc_errmsg(inst: Pointer?): String?\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.libvlc_errmsg(ptr)",
   "runnable": false
  },
  {
   "id": "dep.win.libvlc.libvlc_media_new_location",
   "category": "Windows 依赖库 API",
   "name": "libvlc_media_new_location",
   "title": "libVLC 内核接口：libvlc_media_new_location",
   "kind": "reference",
   "params": {},
   "signature": "libvlc_media_new_location(inst: Pointer?, uri: String): Pointer?",
   "code": "// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun libvlc_media_new_location(inst: Pointer?, uri: String): Pointer?\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.libvlc_media_new_location(ptr, \"test\")",
   "runnable": false
  },
  {
   "id": "dep.win.libvlc.libvlc_media_new_path",
   "category": "Windows 依赖库 API",
   "name": "libvlc_media_new_path",
   "title": "libVLC 内核接口：libvlc_media_new_path",
   "kind": "reference",
   "params": {},
   "signature": "libvlc_media_new_path(inst: Pointer?, path: String): Pointer?",
   "code": "// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun libvlc_media_new_path(inst: Pointer?, path: String): Pointer?\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.libvlc_media_new_path(ptr, \"test\")",
   "runnable": false
  },
  {
   "id": "dep.win.libvlc.libvlc_media_player_new_from_media",
   "category": "Windows 依赖库 API",
   "name": "libvlc_media_player_new_from_media",
   "title": "libVLC 内核接口：libvlc_media_player_new_from_media",
   "kind": "reference",
   "params": {},
   "signature": "libvlc_media_player_new_from_media(media: Pointer?): Pointer?",
   "code": "// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun libvlc_media_player_new_from_media(media: Pointer?): Pointer?\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.libvlc_media_player_new_from_media(ptr)",
   "runnable": false
  },
  {
   "id": "dep.win.libvlc.libvlc_media_player_play",
   "category": "Windows 依赖库 API",
   "name": "libvlc_media_player_play",
   "title": "libVLC 内核接口：libvlc_media_player_play",
   "kind": "reference",
   "params": {},
   "signature": "libvlc_media_player_play(mp: Pointer?): Int",
   "code": "// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun libvlc_media_player_play(mp: Pointer?): Int\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.libvlc_media_player_play(ptr)",
   "runnable": false
  },
  {
   "id": "dep.win.libvlc.libvlc_media_player_is_playing",
   "category": "Windows 依赖库 API",
   "name": "libvlc_media_player_is_playing",
   "title": "libVLC 内核接口：libvlc_media_player_is_playing",
   "kind": "reference",
   "params": {},
   "signature": "libvlc_media_player_is_playing(mp: Pointer?): Int",
   "code": "// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun libvlc_media_player_is_playing(mp: Pointer?): Int\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.libvlc_media_player_is_playing(ptr)",
   "runnable": false
  },
  {
   "id": "dep.win.libvlc.libvlc_media_player_get_state",
   "category": "Windows 依赖库 API",
   "name": "libvlc_media_player_get_state",
   "title": "libVLC 内核接口：libvlc_media_player_get_state",
   "kind": "reference",
   "params": {},
   "signature": "libvlc_media_player_get_state(mp: Pointer?): Int",
   "code": "// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun libvlc_media_player_get_state(mp: Pointer?): Int\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.libvlc_media_player_get_state(ptr)",
   "runnable": false
  },
  {
   "id": "dep.win.libvlc.libvlc_media_player_get_time",
   "category": "Windows 依赖库 API",
   "name": "libvlc_media_player_get_time",
   "title": "libVLC 内核接口：libvlc_media_player_get_time",
   "kind": "reference",
   "params": {},
   "signature": "libvlc_media_player_get_time(mp: Pointer?): Long",
   "code": "// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun libvlc_media_player_get_time(mp: Pointer?): Long\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.libvlc_media_player_get_time(ptr)",
   "runnable": false
  },
  {
   "id": "dep.win.libvlc.libvlc_media_player_set_time",
   "category": "Windows 依赖库 API",
   "name": "libvlc_media_player_set_time",
   "title": "libVLC 内核接口：libvlc_media_player_set_time",
   "kind": "reference",
   "params": {},
   "signature": "libvlc_media_player_set_time(mp: Pointer?, timeMs: Long): Int",
   "code": "// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun libvlc_media_player_set_time(mp: Pointer?, timeMs: Long): Int\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.libvlc_media_player_set_time(ptr, 0L)",
   "runnable": false
  },
  {
   "id": "dep.win.libvlc.libvlc_media_player_get_length",
   "category": "Windows 依赖库 API",
   "name": "libvlc_media_player_get_length",
   "title": "libVLC 内核接口：libvlc_media_player_get_length",
   "kind": "reference",
   "params": {},
   "signature": "libvlc_media_player_get_length(mp: Pointer?): Long",
   "code": "// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun libvlc_media_player_get_length(mp: Pointer?): Long\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.libvlc_media_player_get_length(ptr)",
   "runnable": false
  },
  {
   "id": "dep.win.libvlc.libvlc_media_player_set_rate",
   "category": "Windows 依赖库 API",
   "name": "libvlc_media_player_set_rate",
   "title": "libVLC 内核接口：libvlc_media_player_set_rate",
   "kind": "reference",
   "params": {},
   "signature": "libvlc_media_player_set_rate(mp: Pointer?, rate: Float): Int",
   "code": "// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun libvlc_media_player_set_rate(mp: Pointer?, rate: Float): Int\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.libvlc_media_player_set_rate(ptr, 1f)",
   "runnable": false
  },
  {
   "id": "dep.win.libvlc.libvlc_media_player_get_rate",
   "category": "Windows 依赖库 API",
   "name": "libvlc_media_player_get_rate",
   "title": "libVLC 内核接口：libvlc_media_player_get_rate",
   "kind": "reference",
   "params": {},
   "signature": "libvlc_media_player_get_rate(mp: Pointer?): Float",
   "code": "// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun libvlc_media_player_get_rate(mp: Pointer?): Float\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.libvlc_media_player_get_rate(ptr)",
   "runnable": false
  },
  {
   "id": "dep.win.libvlc.libvlc_audio_set_volume",
   "category": "Windows 依赖库 API",
   "name": "libvlc_audio_set_volume",
   "title": "libVLC 内核接口：libvlc_audio_set_volume",
   "kind": "reference",
   "params": {},
   "signature": "libvlc_audio_set_volume(mp: Pointer?, volume: Int): Int",
   "code": "// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun libvlc_audio_set_volume(mp: Pointer?, volume: Int): Int\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.libvlc_audio_set_volume(ptr, 0)",
   "runnable": false
  },
  {
   "id": "dep.win.libvlc.libvlc_audio_equalizer_new",
   "category": "Windows 依赖库 API",
   "name": "libvlc_audio_equalizer_new",
   "title": "libVLC 内核接口：libvlc_audio_equalizer_new",
   "kind": "reference",
   "params": {},
   "signature": "libvlc_audio_equalizer_new(): Pointer?",
   "code": "// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun libvlc_audio_equalizer_new(): Pointer?\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.libvlc_audio_equalizer_new()",
   "runnable": false
  },
  {
   "id": "dep.win.libvlc.libvlc_audio_equalizer_set_preamp",
   "category": "Windows 依赖库 API",
   "name": "libvlc_audio_equalizer_set_preamp",
   "title": "libVLC 内核接口：libvlc_audio_equalizer_set_preamp",
   "kind": "reference",
   "params": {},
   "signature": "libvlc_audio_equalizer_set_preamp(eq: Pointer?, preamp: Float): Int",
   "code": "// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun libvlc_audio_equalizer_set_preamp(eq: Pointer?, preamp: Float): Int\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.libvlc_audio_equalizer_set_preamp(ptr, 1f)",
   "runnable": false
  },
  {
   "id": "dep.win.libvlc.libvlc_audio_equalizer_set_amp_at_index",
   "category": "Windows 依赖库 API",
   "name": "libvlc_audio_equalizer_set_amp_at_index",
   "title": "libVLC 内核接口：libvlc_audio_equalizer_set_amp_at_index",
   "kind": "reference",
   "params": {},
   "signature": "libvlc_audio_equalizer_set_amp_at_index(eq: Pointer?, amp: Float, index: Int): Int",
   "code": "// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun libvlc_audio_equalizer_set_amp_at_index(eq: Pointer?, amp: Float, index: Int): Int\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.libvlc_audio_equalizer_set_amp_at_index(ptr, 1f, 0)",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvLib.mpv_create",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_create",
   "title": "MPV 内核接口：mpv_create（MpvLib）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_create(): Pointer?",
   "code": "// 接口声明（MpvBridge.kt MpvLib）：\nfun mpv_create(): Pointer?\n\n// 调用示例：\nlib.mpv_create()",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvLib.mpv_initialize",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_initialize",
   "title": "MPV 内核接口：mpv_initialize（MpvLib）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_initialize(ctx: Pointer?): Int",
   "code": "// 接口声明（MpvBridge.kt MpvLib）：\nfun mpv_initialize(ctx: Pointer?): Int\n\n// 调用示例：\nlib.mpv_initialize(h)",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvLib.mpv_set_option_string",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_set_option_string",
   "title": "MPV 内核接口：mpv_set_option_string（MpvLib）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_set_option_string(ctx: Pointer?, name: String?, data: String?): Int",
   "code": "// 接口声明（MpvBridge.kt MpvLib）：\nfun mpv_set_option_string(ctx: Pointer?, name: String?, data: String?): Int\n\n// 调用示例：\nlib.mpv_set_option_string(h, \"pause\", \"pause\")",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvLib.mpv_set_property_string",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_set_property_string",
   "title": "MPV 内核接口：mpv_set_property_string（MpvLib）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_set_property_string(ctx: Pointer?, name: String?, data: String?): Int",
   "code": "// 接口声明（MpvBridge.kt MpvLib）：\nfun mpv_set_property_string(ctx: Pointer?, name: String?, data: String?): Int\n\n// 调用示例：\nlib.mpv_set_property_string(h, \"pause\", \"pause\")",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvLib.mpv_get_property_string",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_get_property_string",
   "title": "MPV 内核接口：mpv_get_property_string（MpvLib）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_get_property_string(ctx: Pointer?, name: String?): Pointer?",
   "code": "// 接口声明（MpvBridge.kt MpvLib）：\nfun mpv_get_property_string(ctx: Pointer?, name: String?): Pointer?\n\n// 调用示例：\nlib.mpv_get_property_string(h, \"pause\")",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvLib.mpv_command_string",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_command_string",
   "title": "MPV 内核接口：mpv_command_string（MpvLib）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_command_string(ctx: Pointer?, args: String?): Int",
   "code": "// 接口声明（MpvBridge.kt MpvLib）：\nfun mpv_command_string(ctx: Pointer?, args: String?): Int\n\n// 调用示例：\nlib.mpv_command_string(h, \"pause\")",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvLib.mpv_command",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_command",
   "title": "MPV 内核接口：mpv_command（MpvLib）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_command(ctx: Pointer?, args: Array<String?>): Int",
   "code": "// 接口声明（MpvBridge.kt MpvLib）：\nfun mpv_command(ctx: Pointer?, args: Array<String?>): Int\n\n// 调用示例：\nlib.mpv_command(h, arrayOf(\"loadfile\", \"https://\"))",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvLib.mpv_request_log_messages",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_request_log_messages",
   "title": "MPV 内核接口：mpv_request_log_messages（MpvLib）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_request_log_messages(ctx: Pointer?, minLevel: String?): Int",
   "code": "// 接口声明（MpvBridge.kt MpvLib）：\nfun mpv_request_log_messages(ctx: Pointer?, minLevel: String?): Int\n\n// 调用示例：\nlib.mpv_request_log_messages(h, \"pause\")",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvLib.mpv_wait_event",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_wait_event",
   "title": "MPV 内核接口：mpv_wait_event（MpvLib）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_wait_event(ctx: Pointer?, timeout: Double): Pointer?",
   "code": "// 接口声明（MpvBridge.kt MpvLib）：\nfun mpv_wait_event(ctx: Pointer?, timeout: Double): Pointer?\n\n// 调用示例：\nlib.mpv_wait_event(h, 0.5)",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvApi.mpv_create",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_create",
   "title": "MPV 内核接口：mpv_create（MpvApi）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_create(): Pointer?",
   "code": "// 接口声明（WinNativePlayer.kt MpvApi）：\nfun mpv_create(): Pointer?\n\n// 调用示例：\nlib.mpv_create()",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvApi.mpv_initialize",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_initialize",
   "title": "MPV 内核接口：mpv_initialize（MpvApi）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_initialize(h: Pointer?): Int",
   "code": "// 接口声明（WinNativePlayer.kt MpvApi）：\nfun mpv_initialize(h: Pointer?): Int\n\n// 调用示例：\nlib.mpv_initialize(h)",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvApi.mpv_set_option_string",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_set_option_string",
   "title": "MPV 内核接口：mpv_set_option_string（MpvApi）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_set_option_string(h: Pointer?, name: String, value: String): Int",
   "code": "// 接口声明（WinNativePlayer.kt MpvApi）：\nfun mpv_set_option_string(h: Pointer?, name: String, value: String): Int\n\n// 调用示例：\nlib.mpv_set_option_string(h, \"pause\", \"pause\")",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvApi.mpv_set_property_string",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_set_property_string",
   "title": "MPV 内核接口：mpv_set_property_string（MpvApi）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_set_property_string(h: Pointer?, name: String, value: String): Int",
   "code": "// 接口声明（WinNativePlayer.kt MpvApi）：\nfun mpv_set_property_string(h: Pointer?, name: String, value: String): Int\n\n// 调用示例：\nlib.mpv_set_property_string(h, \"pause\", \"pause\")",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvApi.mpv_get_property",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_get_property",
   "title": "MPV 内核接口：mpv_get_property（MpvApi）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_get_property(h: Pointer?, name: String, format: Int, data: Pointer): Int",
   "code": "// 接口声明（WinNativePlayer.kt MpvApi）：\nfun mpv_get_property(h: Pointer?, name: String, format: Int, data: Pointer): Int\n\n// 调用示例：\nlib.mpv_get_property(h, \"pause\", 0, h)",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvApi.mpv_command",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_command",
   "title": "MPV 内核接口：mpv_command（MpvApi）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_command(h: Pointer?, args: Array<String>): Int",
   "code": "// 接口声明（WinNativePlayer.kt MpvApi）：\nfun mpv_command(h: Pointer?, args: Array<String>): Int\n\n// 调用示例：\nlib.mpv_command(h, arrayOf(\"loadfile\", \"https://\"))",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvApi.mpv_wait_event",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_wait_event",
   "title": "MPV 内核接口：mpv_wait_event（MpvApi）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_wait_event(h: Pointer?, timeout: Double): Pointer?",
   "code": "// 接口声明（WinNativePlayer.kt MpvApi）：\nfun mpv_wait_event(h: Pointer?, timeout: Double): Pointer?\n\n// 调用示例：\nlib.mpv_wait_event(h, 0.5)",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvApi.mpv_render_context_create",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_render_context_create",
   "title": "MPV 内核接口：mpv_render_context_create（MpvApi）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_render_context_create(res: PointerByReference, h: Pointer?, params: Pointer): Int",
   "code": "// 接口声明（WinNativePlayer.kt MpvApi）：\nfun mpv_render_context_create(res: PointerByReference, h: Pointer?, params: Pointer): Int\n\n// 调用示例：\nlib.mpv_render_context_create(h, h, h)",
   "runnable": false
  },
  {
   "id": "dep.win.mpv.MpvApi.mpv_render_context_render",
   "category": "Windows 依赖库 API",
   "name": "mpv: mpv_render_context_render",
   "title": "MPV 内核接口：mpv_render_context_render（MpvApi）",
   "kind": "reference",
   "params": {},
   "signature": "mpv_render_context_render(ctx: Pointer?, params: Pointer): Int",
   "code": "// 接口声明（WinNativePlayer.kt MpvApi）：\nfun mpv_render_context_render(ctx: Pointer?, params: Pointer): Int\n\n// 调用示例：\nlib.mpv_render_context_render(h, h)",
   "runnable": false
  },
  {
   "id": "dep.win.user32.SetParent",
   "category": "Windows 依赖库 API",
   "name": "user32: SetParent",
   "title": "Windows Win32 窗口接口：SetParent",
   "kind": "reference",
   "params": {},
   "signature": "SetParent(hWndChild: com.sun.jna.Pointer?, hWndNewParent: com.sun.jna.Pointer?): com.sun.jna.Pointer?",
   "code": "// JNA Native.load('user32', User32Lib::class.java)\nval user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)\nuser32.SetParent(/* args 对应: hWndChild: com.sun.jna.Pointer?, hWndNewParent: com.sun.jna.Pointer? */)",
   "runnable": false
  },
  {
   "id": "dep.win.user32.SetWindowPos",
   "category": "Windows 依赖库 API",
   "name": "user32: SetWindowPos",
   "title": "Windows Win32 窗口接口：SetWindowPos",
   "kind": "reference",
   "params": {},
   "signature": "SetWindowPos(hWnd: com.sun.jna.Pointer?, hWndInsertAfter: com.sun.jna.Pointer?, X: Int, Y: Int, cx: Int, cy: Int, uFlags: Int): Boolean",
   "code": "// JNA Native.load('user32', User32Lib::class.java)\nval user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)\nuser32.SetWindowPos(/* args 对应: hWnd: com.sun.jna.Pointer?, hWndInsertAfter: com.sun.jna.Pointer?, X: Int, Y: Int, cx: Int, cy: Int, uFlags: Int */)",
   "runnable": false
  },
  {
   "id": "dep.win.user32.ScreenToClient",
   "category": "Windows 依赖库 API",
   "name": "user32: ScreenToClient",
   "title": "Windows Win32 窗口接口：ScreenToClient",
   "kind": "reference",
   "params": {},
   "signature": "ScreenToClient(hWnd: com.sun.jna.Pointer?, lpPoint: NativePoint): Boolean",
   "code": "// JNA Native.load('user32', User32Lib::class.java)\nval user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)\nuser32.ScreenToClient(/* args 对应: hWnd: com.sun.jna.Pointer?, lpPoint: NativePoint */)",
   "runnable": false
  },
  {
   "id": "dep.win.user32.GetParent",
   "category": "Windows 依赖库 API",
   "name": "user32: GetParent",
   "title": "Windows Win32 窗口接口：GetParent",
   "kind": "reference",
   "params": {},
   "signature": "GetParent(hWnd: com.sun.jna.Pointer?): com.sun.jna.Pointer?",
   "code": "// JNA Native.load('user32', User32Lib::class.java)\nval user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)\nuser32.GetParent(/* args 对应: hWnd: com.sun.jna.Pointer? */)",
   "runnable": false
  },
  {
   "id": "dep.win.user32.IsWindowVisible",
   "category": "Windows 依赖库 API",
   "name": "user32: IsWindowVisible",
   "title": "Windows Win32 窗口接口：IsWindowVisible",
   "kind": "reference",
   "params": {},
   "signature": "IsWindowVisible(hWnd: com.sun.jna.Pointer?): Boolean",
   "code": "// JNA Native.load('user32', User32Lib::class.java)\nval user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)\nuser32.IsWindowVisible(/* args 对应: hWnd: com.sun.jna.Pointer? */)",
   "runnable": false
  },
  {
   "id": "dep.win.user32.ShowWindow",
   "category": "Windows 依赖库 API",
   "name": "user32: ShowWindow",
   "title": "Windows Win32 窗口接口：ShowWindow",
   "kind": "reference",
   "params": {},
   "signature": "ShowWindow(hWnd: com.sun.jna.Pointer?, nCmdShow: Int): Boolean",
   "code": "// JNA Native.load('user32', User32Lib::class.java)\nval user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)\nuser32.ShowWindow(/* args 对应: hWnd: com.sun.jna.Pointer?, nCmdShow: Int */)",
   "runnable": false
  },
  {
   "id": "dep.win.user32.FindWindowA",
   "category": "Windows 依赖库 API",
   "name": "user32: FindWindowA",
   "title": "Windows Win32 窗口接口：FindWindowA",
   "kind": "reference",
   "params": {},
   "signature": "FindWindowA(lpClassName: String?, lpWindowName: String?): com.sun.jna.Pointer?",
   "code": "// JNA Native.load('user32', User32Lib::class.java)\nval user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)\nuser32.FindWindowA(/* args 对应: lpClassName: String?, lpWindowName: String? */)",
   "runnable": false
  },
  {
   "id": "dep.win.user32.GetClientRect",
   "category": "Windows 依赖库 API",
   "name": "user32: GetClientRect",
   "title": "Windows Win32 窗口接口：GetClientRect",
   "kind": "reference",
   "params": {},
   "signature": "GetClientRect(hWnd: com.sun.jna.Pointer?, lpRect: NativeRect): Boolean",
   "code": "// JNA Native.load('user32', User32Lib::class.java)\nval user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)\nuser32.GetClientRect(/* args 对应: hWnd: com.sun.jna.Pointer?, lpRect: NativeRect */)",
   "runnable": false
  },
  {
   "id": "dep.win.user32.SetThreadDpiAwarenessContext",
   "category": "Windows 依赖库 API",
   "name": "user32: SetThreadDpiAwarenessContext",
   "title": "Windows Win32 窗口接口：SetThreadDpiAwarenessContext",
   "kind": "reference",
   "params": {},
   "signature": "SetThreadDpiAwarenessContext(dpiContext: com.sun.jna.Pointer?): com.sun.jna.Pointer?",
   "code": "// JNA Native.load('user32', User32Lib::class.java)\nval user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)\nuser32.SetThreadDpiAwarenessContext(/* args 对应: dpiContext: com.sun.jna.Pointer? */)",
   "runnable": false
  }
 ]
};
