# -*- coding: utf-8 -*-
"""
Generates:
  - ui/api-registry.js          (runtime API catalog used by API Center page and extensions)
  - API接口清单.json             (standalone JSON export of the whole API catalog)
  - API接口文档.md               (full human-readable Markdown API reference)

Data sources are the real project sources so bridge implementation code and native method
signatures match what ships in Android and Windows builds.
"""
import json
import os
import re
import glob
import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def read(p):
    with open(p, "r", encoding="utf-8", errors="replace") as f:
        return f.read()

CORE_KT = read(os.path.join(ROOT, "shared/src/main/kotlin/com/umovie/core/Core.kt"))
AND_MAIN = read(os.path.join(ROOT, "androidApp/src/main/java/app/uaoan/umovie/MainActivity.kt"))
DESK_BRIDGE = read(os.path.join(ROOT, "desktopApp/src/main/kotlin/com/umovie/desktop/DesktopBridge.kt"))

items = []
seen = set()

def add(item):
    iid = item["id"]
    if iid in seen:
        return False
    seen.add(iid)
    item.setdefault("kind", "bridge")
    item.setdefault("params", {})
    item.setdefault("runnable", item["kind"] in ("bridge", "umApi"))
    items.append(item)
    return True

# ---------------- 1. Curated high-level APIs (UMExpandAPI) ----------------
UM_APIS = [
    ("um.importVideoSource", "精选功能 API", "一键导入视频源（自动识别 TVBox JSON / 优幕 JS 或 ZIP）", "source.importVideoSource",
     {"url": "https://", "name": "自定义源"}, "sourceImportVideoSource",
     "async function run(params) {\n  var url = String(params.url || '').trim();\n  var name = String(params.name || '').trim();\n  var text = params.text || '';\n  if (!url && !text) throw new Error('请提供 url 或 text');\n  var isJson = text || /\\.json(\\?|$)/i.test(url) || /aowu|gege|feimao|tvbox/i.test(url);\n  if (isJson) {\n    var t = text;\n    if (!t) { var r = await call('net.request', { method: 'GET', url: url }); t = r.body || r.text || ''; }\n    if (t && t.indexOf('sites') >= 0) return await TvBox.addCustomLink(name, url, t);\n  }\n  return await call('modules.installUrl', { url: url });\n}"),
    ("um.importTvboxJsonUrl", "精选功能 API", "导入 TVBox / 影视仓 JSON 订阅链接（肥猫 / aowu.json 等）", "TvBox.addCustomLink", {"name": "自定义配置", "url": "https://"}, "sourceImportTvboxUrl",
     "async function run(params) {\n  var link = await TvBox.addCustomLink(params.name || '', params.url || '', params.text || null);\n  try { toast('已导入 TVBox 配置：' + (link.name || '')); } catch (_) {}\n  return link;\n}"),
    ("um.importTvboxJsonText", "精选功能 API", "导入 TVBox JSON 文本内容", "TvBox.addCustomLink(text)", {"name": "粘贴配置", "text": "{\"sites\":[]}"}, "sourceImportTvboxText",
     "async function run(params) {\n  return await TvBox.addCustomLink(params.name || '', '', params.text || '');\n}"),
    ("um.importPluginModuleUrl", "精选功能 API", "通过链接导入视频源 JS / ZIP 模块插件", "modules.installUrl", {"url": "https://"}, None,
     "async function run(params) {\n  var res = await call('modules.installUrl', { url: params.url });\n  try { Events.fire('modulesChanged', {}); } catch (_) {}\n  return res;\n}"),
    ("um.searchUi", "精选功能 API", "调用软件全局搜索页面搜索关键词", "Router.push('search', {query})", {"keyword": "斗罗大陆", "source": ""}, "searchUi",
     "function run(params) {\n  var kw = String(params.keyword || params.query || '');\n  var p = { query: kw };\n  if (params.source) p.source = params.source;\n  Router.push('search', p);\n  return { opened: 'search', params: p };\n}"),
    ("um.searchBridge", "精选功能 API", "直接调用指定视频源接口搜索影视并返回结果 JSON", "source.search", {"source": "", "query": "斗罗大陆", "page": 1}, None,
     "async function run(params) {\n  return await call('source.search', { source: params.source || '', query: params.query || params.keyword || '', page: Number(params.page || 1) });\n}"),
    ("um.pluginCenterDownload", "精选功能 API", "下载并安装插件中心插件", "pluginCenter.download", {"key": "", "activate": True}, None,
     "async function run(params) {\n  return await call('pluginCenter.download', { key: params.key || '', activate: params.activate !== false });\n}"),
    ("um.expandOpen", "拓展运行时 API", "按拓展 key 打开全屏拓展包（有更新时拦截并提示更新）", "expand.open + ExpandRuntime", {"key": ""}, None,
     "function run(params) {\n  ExpandRuntime.open(String(params.key || ''));\n  return { opening: params.key };\n}"),
    ("um.expandClose", "拓展运行时 API", "关闭当前全屏拓展页面并恢复软件原界面", "ExpandRuntime.close", {}, None,
     "function run() { ExpandRuntime.close(); return { closed: true }; }"),
]

UM_API_IMPLS = {
    "sourceImportVideoSource": "async function(params){var url=String(params.url||'').trim(),name=String(params.name||'').trim(),text=params.text||'';if(!url&&!text)throw new Error('请提供 url 或 text');var isJson=text||/\\.json(\\?|$)/i.test(url);if(isJson){var t=text;if(!t){var r=await call('net.request',{method:'GET',url:url});t=r.body||r.text||'';}if(t&&t.indexOf('sites')>=0){var link=await TvBox.addCustomLink(name,url,t);try{toast('已导入视频源：'+link.name);}catch(_){}return{mode:'tvbox',result:link};}}var res=await call('modules.installUrl',{url:url});try{Events.fire('modulesChanged',{});}catch(_){}return{mode:'module',result:res};}",
    "sourceImportTvboxUrl": "async function(params){var link=await TvBox.addCustomLink(params.name||'',params.url||'',params.text||null);return link;}",
    "sourceImportTvboxText": "async function(params){return await TvBox.addCustomLink(params.name||'','',params.text||'');}",
    "searchUi": "function(params){var kw=String(params.keyword||params.query||''),p={query:kw};if(params.source)p.source=params.source;Router.push('search',p);return{opened:'search',params:p};}",
}

# ---------------- UI Layout & Component APIs (UMExpandAPI) ----------------
UI_APIS = [
    ("ui.inspectTree", "扫描并导出当前软件页面的 UI 组件树（标签、类名、坐标、排版 order、文本）", {"selector": "#page,#tabbar,#sidebar", "maxDepth": 3},
     "function(params){var roots=document.querySelectorAll(params.selector||'#page,#tabbar,#sidebar');var maxD=Number(params.maxDepth||3);var count=0;function walk(n,d){if(count>1500)return null;var r=n.getBoundingClientRect(),cs=getComputedStyle(n);var node={tag:n.tagName.toLowerCase(),id:n.id||'',cls:Array.from(n.classList||[]).slice(0,5).join('.'),x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),order:cs.order,display:cs.display,text:n.children.length===0?String(n.textContent||'').trim().slice(0,40):'',children:[]};count++;if(d<maxD){Array.from(n.children||[]).forEach(function(c){if(!c.matches('script,style,svg path')){var k=walk(c,d+1);if(k)node.children.push(k);}});}return node;}return Array.from(roots).map(function(r){return walk(r,0);}).filter(Boolean);}"),
    ("ui.injectCss", "向软件注入自定义 CSS 样式（持久化，重启仍生效，可修改任意组件样式与布局）", {"id": "my-theme", "css": ".topbar{border-radius:18px!important;}"},
     "function(params){var id=String(params.id||'custom');var css=String(params.css||'');var st=document.getElementById('ym-ext-css-'+id)||document.createElement('style');st.id='ym-ext-css-'+id;st.textContent=css;document.head.appendChild(st);var map={};try{map=JSON.parse(localStorage.getItem('ym_ext_css_v1')||'{}');}catch(_){}map[id]=css;localStorage.setItem('ym_ext_css_v1',JSON.stringify(map));return{applied:id};}"),
    ("ui.removeCss", "移除通过 API 注入的自定义 CSS", {"id": "my-theme"},
     "function(params){var id=String(params.id||'custom');var st=document.getElementById('ym-ext-css-'+id);if(st)st.remove();var map={};try{map=JSON.parse(localStorage.getItem('ym_ext_css_v1')||'{}');}catch(_){}delete map[id];localStorage.setItem('ym_ext_css_v1',JSON.stringify(map));return{removed:id};}"),
    ("ui.setCssVars", "批量修改全局 CSS 变量（如 --primary 主题色、--bg 背景、--radius 圆角）", {"vars": {"--primary": "#5b8cff"}},
     "function(params){var vars=params.vars||{};Object.keys(vars).forEach(function(k){document.documentElement.style.setProperty(k,String(vars[k]));});try{localStorage.setItem('ym_ext_vars_v1',JSON.stringify(vars));}catch(_){}return vars;}"),
    ("ui.resetCssVars", "清除通过 API 修改的全局 CSS 变量", {},
     "function(){try{var old=JSON.parse(localStorage.getItem('ym_ext_vars_v1')||'{}');Object.keys(old).forEach(function(k){document.documentElement.style.removeProperty(k);});localStorage.removeItem('ym_ext_vars_v1');}catch(_){}return{ok:true};}"),
    ("ui.setStyle", "按 CSS 选择器批量修改组件 inline 样式（颜色、尺寸、边距、排序 order 等）", {"selector": ".ph-card", "style": {"borderRadius": "24px", "order": "1"}},
     "function(params){var nodes=document.querySelectorAll(params.selector||'*');nodes.forEach(function(n){var s=params.style||{};Object.keys(s).forEach(function(k){n.style[k]=s[k];});});return{matched:nodes.length};}"),
    ("ui.setText", "修改组件显示文字", {"selector": ".topbar-title", "text": "自定义标题"},
     "function(params){var nodes=document.querySelectorAll(params.selector||'');nodes.forEach(function(n){n.textContent=String(params.text||'');});return{matched:nodes.length};}"),
    ("ui.setHtml", "替换组件 HTML 结构内容", {"selector": ".exp-meta-line", "html": "<b>拓展运行正常</b>"},
     "function(params){var nodes=document.querySelectorAll(params.selector||'');nodes.forEach(function(n){n.innerHTML=String(params.html||'');});return{matched:nodes.length};}"),
    ("ui.hide", "隐藏指定 UI 组件", {"selector": "#hub-merge-tabs"},
     "function(params){var nodes=document.querySelectorAll(params.selector||'');nodes.forEach(function(n){n.style.setProperty('display','none','important');});return{hidden:nodes.length};}"),
    ("ui.show", "恢复显示指定 UI 组件", {"selector": "#hub-merge-tabs"},
     "function(params){var nodes=document.querySelectorAll(params.selector||'');nodes.forEach(function(n){n.style.removeProperty('display');});return{shown:nodes.length};}"),
    ("ui.move", "移动组件到另一个容器（before / after / prepend / append）", {"selector": ".ph-type-tabs", "targetSelector": "#ph-body", "position": "append"},
     "function(params){var el=document.querySelector(params.selector||''),tg=document.querySelector(params.targetSelector||'');if(!el||!tg)return{moved:false,reason:'元素未找到'};var pos=params.position||'append';if(pos==='before')tg.before(el);else if(pos==='after')tg.after(el);else if(pos==='prepend')tg.prepend(el);else tg.appendChild(el);return{moved:true};}"),
    ("ui.reorderChildren", "对容器内子组件重新排序（按选择器数组或子元素下标数组）", {"selector": "#tabbar", "order": ["[data-nav=\"settings\"]", "[data-nav=\"home\"]", "[data-nav=\"category\"]"]},
     "function(params){var parent=document.querySelector(params.selector||'');if(!parent)return{moved:0};var kids=Array.from(parent.children),done=[];(params.order||[]).forEach(function(k){var found=null;if(typeof k==='number')found=kids[k];else if(typeof k==='string')found=kids.find(function(x){return x.matches&&x.matches(k);});if(found&&done.indexOf(found)<0){done.push(found);parent.appendChild(found);done.forEach(function(n,i){n.style.order=String(i);});}});return{reordered:done.length};}"),
    ("ui.reorderNav", "修改底部导航栏 / Windows 左侧导航栏组件排序（持久保存）", {"order": ["home", "category", "pluginCenter", "library", "settings"]},
     "function(params){var ids=(params.order||[]).map(String);['#tabbar','#sidebar'].forEach(function(sel){var box=document.querySelector(sel);if(!box)return;ids.forEach(function(id){var b=box.querySelector('[data-nav=\"'+id+'\"]');if(b)box.appendChild(b);});});try{localStorage.setItem('ym_ext_nav_order_v1',JSON.stringify(ids));}catch(_){}return{order:ids};}"),
    ("ui.setNavLabel", "修改导航栏按钮标题文字（持久保存）", {"navId": "pluginCenter", "label": "插件/拓展"},
     "function(params){var map={};try{map=JSON.parse(localStorage.getItem('ym_ext_nav_labels_v1')||'{}');}catch(_){}map[params.navId]=String(params.label||'');localStorage.setItem('ym_ext_nav_labels_v1',JSON.stringify(map));document.querySelectorAll('[data-nav=\"'+params.navId+'\"]').forEach(function(b){var s=b.querySelector('span');if(s)s.textContent=params.label;});return map;}"),
    ("ui.click", "模拟点击指定 UI 组件按钮", {"selector": "#ph-top-menu"},
     "function(params){var n=document.querySelector(params.selector||'');if(!n)return{clicked:false};n.click();return{clicked:true};}"),
    ("ui.remove", "删除指定 UI 组件 DOM 节点", {"selector": ".nonexistent-class"},
     "function(params){var nodes=document.querySelectorAll(params.selector||'.__never_match__');nodes.forEach(function(n){n.remove();});return{removed:nodes.length};}"),
    ("ui.layoutProfile", "导出当前「调整界面」布局配置 JSON（LayoutEditor.profile）", {},
     "function(){return window.LayoutEditor?LayoutEditor.profile():null;}"),
    ("ui.saveLayoutProfile", "导入并应用「调整界面」布局配置 JSON（可改全局分组排版与按钮样式）", {"profile": {}},
     "function(params){if(!window.LayoutEditor)throw new Error('LayoutEditor 未加载');return LayoutEditor.save(params.profile||params);}"),
    ("ui.startLayoutEditor", "打开软件内置实时拖拽布局编辑器（拖动、排序、改图标文字）", {},
     "function(){if(!window.LayoutEditor)throw new Error('LayoutEditor 未加载');LayoutEditor.start();return{started:true};}"),
    ("ui.openSettingsModal", "修改音乐/播放器设置项（直接读写 Settings）", {"key": "musicBubble", "value": True},
     "function(params){Settings.set(params.key,params.value);return{key:params.key,value:Settings.get(params.key)};}"),
]
for cid, title, p, code in UI_APIS:
    add({"id": cid, "category": "UI 布局与组件 API", "name": cid, "title": title, "kind": "umApi", "cmd": cid, "params": p, "code": code})
    UM_API_IMPLS[cid] = code

# UM curated entries (use the readable code function directly as the runtime implementation)
for cid, cat, title, method, p, impl_key, code in UM_APIS:
    UM_API_IMPLS[cid] = code
    add({"id": cid, "category": cat, "name": method, "title": title, "kind": "umApi", "cmd": cid, "params": p, "code": code})

# ---------------- Page routes ----------------
page_names = set()
for jsf in glob.glob(os.path.join(ROOT, "ui/*.js")):
    bn = os.path.basename(jsf)
    if ".min." in bn or "bak" in bn or bn.startswith("dash."):
        continue
    txt = read(jsf)
    for m in re.finditer(r"Pages\.([A-Za-z0-9_]+)\s*=", txt):
        page_names.add(m.group(1))
for pn in sorted(page_names):
    p = {}
    if pn == "search":
        p = {"query": "关键词"}
    code = f"function run(params) {{ Router.push('{pn}', params || {{}}); return {{ page: '{pn}' }}; }}"
    add({"id": "page." + pn, "category": "页面路由 API", "name": f"Router.push(\"{pn}\", params)", "title": f"打开软件页面：{pn}", "kind": "umApi", "cmd": "page." + pn, "params": p, "code": code, "targetPage": pn})
    UM_API_IMPLS["page." + pn] = code

# ---------------- Expand runtime APIs ----------------
EXPAND_APIS = [
    ("expand.rt.call", "在拓展包内或 API 页直接调用任意宿主 Bridge API（如导入视频源、搜索、读插件列表）", {"method": "app.info", "params": {}},
     "async function run(params) { return await call(params.method || 'app.info', params.params || {}); }"),
    ("expand.rt.ui", "在拓展包内或 API 页调用 UMExpandAPI 修改主软件 UI 布局/组件（改导航排序、注入 CSS 等）", {"cmd": "ui.setCssVars", "params": {"vars": {"--primary": "#fb7299"}}},
     "async function run(params) { return await window.UMExpandAPI.run(params.cmd || 'ui.inspectTree', params.params || {}); }"),
    ("expand.rt.http", "在拓展包内发起原生 HTTP 请求（绕过浏览器 CORS，支持 GET/POST/Headers）", {"url": "https://example.com", "method": "GET"},
     "async function run(params) { return await call('expand.http', params || {}); }"),
    ("expand.rt.back", "拓展包内逐级返回上一级页面（等同 Android 返回键 / Windows Esc）", {},
     "function run() { if (window.ExpandRuntime && ExpandRuntime.isOpen()) return ExpandRuntime.handleBack(); return { handled: false, hint: '当前没有打开的拓展页面' }; }"),
]
for eid, title, p, impl in EXPAND_APIS:
    UM_API_IMPLS[eid] = impl
    add({"id": eid, "category": "拓展运行时 API", "name": "UmExpand / UMExpand", "title": title, "kind": "umApi", "cmd": eid, "params": p, "code": impl})

# ---------------- Core.kt bridge methods ----------------
# Known params overrides verified from source/UI
KNOWN_PARAMS = {
    "app.info": {},
    "app.init": {"force": False},
    "source.catalog": {"source": "", "category": "", "page": 1},
    "source.search": {"source": "", "query": "关键词", "page": 1},
    "source.detail": {"source": "", "sourceId": "", "lineIndex": 0},
    "source.play": {"source": "", "flag": "", "url": "", "name": ""},
    "modules.installUrl": {"url": "https://"},
    "modules.installText": {"text": "{\"id\":\"demo\",\"name\":\"示例源\"}"},
    "modules.enable": {"id": "", "enabled": True},
    "modules.uninstall": {"id": ""},
    "modules.list": {},
    "modules.probe": {"id": ""},
    "pluginCenter.list": {"force": False},
    "pluginCenter.download": {"key": "", "activate": True},
    "pluginCenter.activate": {"moduleId": ""},
    "pluginCenter.open": {"key": ""},
    "expand.list": {"force": False},
    "expand.download": {"key": ""},
    "expand.pause": {"key": ""},
    "expand.resume": {"key": ""},
    "expand.cancel": {"key": ""},
    "expand.open": {"key": ""},
    "expand.uninstall": {"key": ""},
    "net.request": {"method": "GET", "url": "https://example.com", "headers": {}},
}

def infer_params(body):
    params = {}
    # Match p.optString("key", "default") and p.optString("key") and getString/getInt/etc.
    pat = re.compile(r'p\.(optString|getString|optInt|getInt|optLong|getLong|optBoolean|getBoolean|optDouble|optJSONObject|optJSONArray)\(\s*"([^"]+)"(?:\s*,\s*([^)]+?))?\s*\)')
    for fn, key, default in pat.findall(body):
        if key in params and params[key] not in ("", None):
            continue
        d = default.strip() if default else ""
        if fn in ("optInt", "getInt"):
            params[key] = 1 if key == "page" else 0
        elif fn in ("optLong", "getLong"):
            params[key] = 0
        elif fn in ("optDouble",):
            params[key] = 0.0
        elif fn in ("optBoolean", "getBoolean"):
            params[key] = ("true" in d.lower()) if d else (key in ("enabled", "force") and key == "enabled")
        elif fn in ("optJSONObject",):
            params[key] = {}
        elif fn in ("optJSONArray",):
            params[key] = []
        else:
            m = re.match(r'^"([^"]*)"', d)
            params[key] = m.group(1) if m else ""
        if len(params) >= 10:
            break
    return params

branch_pat = re.compile(r'^([ \t]*)((?:"[a-zA-Z][a-zA-Z0-9_.]*"\s*,\s*)*"[a-zA-Z][a-zA-Z0-9_.]*")\s*->', re.M)
matches = list(branch_pat.finditer(CORE_KT))
core_methods = set()
core_entries = []
for i, m in enumerate(matches):
    names = re.findall(r'"([a-zA-Z][a-zA-Z0-9_.]*)"', m.group(2))
    start = m.start()
    end = matches[i + 1].start() if i + 1 < len(matches) else len(CORE_KT)
    # stop at `else ->` inside when block if found
    sub = CORE_KT[start:end]
    else_m = re.search(r'^\s*else\s*->', sub, re.M)
    if else_m and else_m.start() > 20:
        sub = sub[:else_m.start()]
    code = sub.strip()
    if len(code) > 1600:
        code = code[:1580] + "\n    // ...（其余实现见 Core.kt）"
    for mn in names:
        core_methods.add(mn)
        p = KNOWN_PARAMS.get(mn)
        if p is None:
            p = infer_params(sub)
        core_entries.append((mn, p, code))

bridge_ns_cn = {
    "expand": "拓展中心", "pluginCenter": "插件中心", "pluginCustomUi": "插件自定义界面", "modules": "视频源模块",
    "source": "视频源解析", "tvbox": "TVBox 配置", "downloads": "下载管理", "library": "媒体库", "history": "观看历史",
    "favorites": "我的收藏", "layout": "界面布局", "theme": "主题外观", "themes": "主题外观", "player": "播放器",
    "playback": "原生播放", "app": "应用与系统", "settings": "设置", "net": "网络请求", "proxy": "内置代理",
    "cloud": "云备份", "lan": "局域网互传", "danmaku": "弹幕", "live": "直播", "music": "音乐播放",
}
action_cn = {
    "list": "获取列表", "all": "获取全部", "search": "搜索内容", "catalog": "获取分类目录", "detail": "获取详情",
    "play": "解析播放地址", "parse": "解析链接", "resolve": "解析地址", "info": "获取信息", "status": "查询状态",
    "state": "查询状态", "updates": "获取可更新列表", "update": "执行更新", "check": "检查更新", "download": "下载资源",
    "pause": "暂停任务", "resume": "继续任务", "cancel": "取消任务", "install": "安装", "uninstall": "卸载",
    "add": "新增条目", "import": "导入", "export": "导出", "open": "打开", "close": "关闭", "start": "启动",
    "stop": "停止", "save": "保存", "get": "读取", "set": "设置", "setConfig": "修改配置", "config": "获取/修改配置",
    "delete": "删除", "remove": "移除", "clear": "清除记录", "clearTask": "清除任务记录", "enable": "启用/禁用",
    "disable": "禁用", "sync": "同步数据", "refresh": "刷新数据", "activate": "激活", "deactivate": "停用",
    "query": "查询", "login": "登录", "logout": "退出登录", "verify": "校验", "test": "连通性测试", "probe": "探测测试",
    "read": "读取内容", "write": "写入内容", "readAsset": "读取拓展包内资源文件", "http": "代理发起 HTTP 请求",
    "importLocal": "导入本地 ZIP 包", "exportBase64": "导出拓展包（Base64）",
}
def bridge_title(mn, prefix_label):
    parts = mn.split(".")
    ns_label = bridge_ns_cn.get(parts[0], prefix_label)
    tail = parts[-1]
    a_label = action_cn.get(tail, action_cn.get(tail.split("_")[0], ""))
    return f"{ns_label} · {a_label}（{mn}）" if a_label else f"{ns_label} · 接口 {mn}"

ns_cat = {
    "expand": "拓展中心 Bridge API",
    "pluginCenter": "插件中心 Bridge API",
    "modules": "视频源与插件模块 Bridge API",
    "source": "视频源解析与搜索 Bridge API",
    "tvbox": "TVBox 配置与爬虫 Bridge API",
    "downloads": "下载管理 Bridge API",
    "library": "历史与收藏 Bridge API",
    "history": "历史与收藏 Bridge API",
    "favorites": "历史与收藏 Bridge API",
    "layout": "布局持久化 Bridge API",
    "theme": "主题 Bridge API",
    "themes": "主题 Bridge API",
    "player": "播放器 Bridge API",
    "playback": "播放器 Bridge API",
    "app": "应用与设置 Bridge API",
    "settings": "应用与设置 Bridge API",
    "net": "网络与代理 Bridge API",
    "proxy": "网络与代理 Bridge API",
    "cloud": "云备份与同步 Bridge API",
    "lan": "局域网互传 Bridge API",
    "danmaku": "弹幕 Bridge API",
}
for mn, p, code in core_entries:
    ns = mn.split(".")[0]
    cat = ns_cat.get(ns, "核心后端 Bridge API")
    add({"id": "bridge." + mn, "category": cat, "name": mn, "title": bridge_title(mn, "核心后端"), "method": mn, "kind": "bridge", "params": p, "code": "// Kotlin 实现（Core.kt）：\n" + code})

# ---------------- device.* platform bridge methods ----------------
dev_methods = {}
for label, src in (("Android", AND_MAIN), ("Windows", DESK_BRIDGE)):
    for m in re.finditer(r'"(device\.[a-zA-Z0-9_]+)"', src):
        dev_methods.setdefault(m.group(1), set()).add(label)
for mn in sorted(dev_methods):
    if mn in core_methods:
        continue
    plats = sorted(dev_methods[mn])
    # extract branch snippet
    bm = re.search(re.escape('"' + mn + '"') + r'\s*->[^\n]*(?:\n(?!\s*"[a-zA-Z.]+\s*->).*){0,25}', (AND_MAIN if "Android" in plats else DESK_BRIDGE))
    snippet = bm.group(0)[:1400] if bm else f'"{mn}" -> 平台桥处理（见 MainActivity.kt / DesktopBridge.kt）'
    # better: try find all occurrences branch line
    all_snips = []
    for s in re.finditer(r'[ \t]*"' + re.escape(mn) + r'"\s*->[^\n]*', (AND_MAIN if "Android" in plats else DESK_BRIDGE)):
        all_snips.append(s.group(0).strip())
    code = "支持平台: " + "/".join(plats) + "\n// 平台桥实现片段：\n" + ("\n".join(all_snips[:3]) if all_snips else snippet)
    add({"id": "bridge." + mn, "category": "平台设备 Bridge API", "name": mn, "title": bridge_title(mn, "平台设备"), "method": mn, "kind": "bridge", "params": KNOWN_PARAMS.get(mn, {}), "code": code})

# ---------------- Dependency library APIs ----------------
# Helper to create native library reference entry
def ref(cat, cid, name, title, sig, code, params=None):
    add({"id": cid, "category": cat, "name": name, "title": title, "kind": "reference", "params": params or {}, "signature": sig, "code": code})

# Android: Media3 ExoPlayer
cat = "安卓依赖库 API"
for name, title, sig, code in [
    ("ExoPlayer.Builder#build", "创建 Media3 ExoPlayer 实例（项目 NativePlayback.kt 真实实现）", "ExoPlayer.Builder(activity, renderer).setMediaSourceFactory(source).setLoadControl(...).build()", """val renderer = DefaultRenderersFactory(activity)
    .setMediaCodecSelector(selector).setEnableDecoderFallback(true)
val source = DefaultMediaSourceFactory(OkHttpDataSource.Factory(Http.client))
val exo = ExoPlayer.Builder(activity, renderer).setMediaSourceFactory(source)
    .setLoadControl(DefaultLoadControl.Builder().setBufferDurationsMs(15000, 60000, 1000, 2500).build()).build()"""),
    ("ExoPlayer#setMediaItem", "设置 Media3 媒体项并准备播放", "void setMediaItem(MediaItem mediaItem)", "exo.setMediaItem(MediaItem.fromUri(videoUrl))\nexo.prepare()\nexo.playWhenReady = true"),
    ("ExoPlayer#prepare", "准备 ExoPlayer 解码器与数据源", "void prepare()", "exo.prepare()"),
    ("ExoPlayer#play", "开始播放 / 继续播放", "void play()", "exo.play()"),
    ("ExoPlayer#pause", "暂停播放", "void pause()", "exo.pause()"),
    ("ExoPlayer#stop", "停止播放并复位", "void stop()", "exo.stop()"),
    ("ExoPlayer#seekTo", "跳转到指定毫秒位置", "void seekTo(long positionMs)", "exo.seekTo(positionMs)"),
    ("ExoPlayer#release", "释放 ExoPlayer 内核资源", "void release()", "exo.release()"),
    ("ExoPlayer#setVideoSurfaceView", "绑定 SurfaceView 视频渲染画面", "void setVideoSurfaceView(SurfaceView view)", "exo.setVideoSurfaceView(surfaceView)"),
    ("ExoPlayer#addListener", "监听播放状态/缓冲/错误（实现 Player.Listener）", "void addListener(Player.Listener listener)", "exo.addListener(object : Player.Listener {\n    override fun onPlaybackStateChanged(playbackState: Int) {\n        if (playbackState == Player.STATE_READY) { /* ready */ }\n    }\n    override fun onIsPlayingChanged(isPlaying: Boolean) { /* play/pause */ }\n})"),
    ("DefaultMediaSourceFactory + OkHttpDataSource", "为 ExoPlayer 配置带 OkHttp 与自定义 Header 的 HLS/DASH 数据源", "DefaultMediaSourceFactory(DataSource.Factory)", "val factory = OkHttpDataSource.Factory(okHttpClient)\n    .setDefaultRequestProperties(mapOf('Referer' to referer, 'User-Agent' to ua))\nval source = DefaultMediaSourceFactory(factory)\n    .createMediaSource(MediaItem.fromUri(hlsUrl))\nexo.setMediaSource(source)"),
    ("HlsMediaSource / DashMediaSource", "显式构建 HLS (.m3u8) 或 DASH (.mpd) 媒体源", "HlsMediaSource.Factory(dataSourceFactory).createMediaSource(item)", "val hlsSource = HlsMediaSource.Factory(OkHttpDataSource.Factory(Http.client))\n    .createMediaSource(MediaItem.fromUri(m3u8Url))\nexo.setMediaSource(hlsSource)\nexo.prepare()"),
    ("MediaSession + MediaStyle 通知（系统灵动岛）", "通过 MediaSession 与媒体通知驱动厂商系统自带灵动岛/灵动胶囊", "MediaSession(ctx, 'tag').apply { isActive = true }", """val ms = MediaSession(this, 'YouMuMusicIsland')
ms.setCallback(object : MediaSession.Callback() {
    override fun onPlay() { onTogglePlay?.invoke() }
    override fun onPause() { onTogglePlay?.invoke() }
})
ms.setMetadata(MediaMetadata.Builder()
    .putString(MediaMetadata.METADATA_KEY_TITLE, title)
    .putString(MediaMetadata.METADATA_KEY_ARTIST, subtitle).build())
ms.setPlaybackState(PlaybackState.Builder().setActions(PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE).setState(if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, 0L, 1f).build())
ms.isActive = true
startForeground(NOTIF_ID, Notification.Builder(this, CHANNEL_ID)
    .setContentTitle(title).setContentText(subtitle).setLargeIcon(albumArt)
    .setStyle(androidx.media.app.NotificationCompat.MediaStyle().setMediaSession(ms.sessionToken)).build())"""),
]:
    ref(cat, "dep.android." + name, name, title, sig, code)

# Android: Activity & Core
for name, title, sig, code in [
    ("registerForActivityResult(OpenDocument)", "SAF 选择本地文件（ZIP / JSON），优幕插件与拓展本地导入即采用此方式", "ActivityResultLauncher<String>", """private val expandZipPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
    if (uri != null) { /* read bytes via contentResolver.openInputStream(uri) */ }
}
expandZipPicker.launch('application/zip')"""),
    ("ActivityResultContracts.CreateDocument", "SAF 导出文件到用户指定目录（优幕 API/插件/拓展导出）", "registerForActivityResult(CreateDocument('*/*'))", """private val savePicker = registerForActivityResult(ActivityResultContracts.CreateDocument('*/*')) { uri ->
    uri?.let { contentResolver.openOutputStream(it)?.use { os -> os.write(payloadBytes) } }
}
savePicker.launch('优幕-API接口.json')"""),
    ("OnBackPressedCallback", "拦截安卓物理返回键（优幕 handleBack / ExpandRuntime 入口）", "onBackPressedDispatcher.addCallback(callback)", """onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
    override fun handleOnBackPressed() {
        webView.evaluateJavascript('window.onYmBack && window.onYmBack()', null)
    }
})"""),
    ("WebView#evaluateJavascript", "原生 Activity 调用 Web UI 中的 JS 函数（安卓返回键回调）", "void evaluateJavascript(String script, ValueCallback<String>? resultCallback)", """webView.evaluateJavascript(
    'window.onYmBack && window.onYmBack()', null
)"""),
    ("WebView#addJavascriptInterface", "注册原生 @JavascriptInterface 桥给 JS 调用", "void addJavascriptInterface(Object obj, String name)", """class Bridge {
    @JavascriptInterface
    fun post(method: String, params: String, id: Int) { /* dispatch */ }
}
webView.addJavascriptInterface(Bridge(), 'AndroidBridge')"""),
    ("WindowCompat#setDecorFitsSystemWindows", "开启沉浸式全透明状态栏并获取 WindowInsets 状态栏高度", "static void setDecorFitsSystemWindows(Window window, boolean decorFitsSystemWindows)", """WindowCompat.setDecorFitsSystemWindows(window, false)
ViewCompat.setOnApplyWindowInsetsListener(view) { v, insets ->
    val sb = insets.getInsets(WindowInsetsCompat.Type.statusBars())
    // 头部内容下移 sb.top，背景延伸到状态栏
    v.setPadding(v.paddingLeft, sb.top, v.paddingRight, v.paddingBottom)
    insets
}"""),
]:
    ref(cat, "dep.android." + name, name, title, sig, code)

# QuickJS (wang.harlon / com.whl wrapper) & dokar
for name, title, sig, code in [
    ("QuickJSContext#create", "创建 QuickJS 脚本引擎上下文（优幕 spider JS 插件运行内核，包名 com.whl.quickjs.wrapper）", "static QuickJSContext create()", "import com.whl.quickjs.wrapper.QuickJSContext\nval ctx = QuickJSContext.create()\nctx.evaluate('1 + 2')"),
    ("QuickJSContext#evaluate", "执行 JavaScript 表达式或脚本源码", "Object evaluate(String script)", "val res = ctx.evaluate('(function(){ return { ok: true, n: 42 }; })()')"),
    ("QuickJSContext#call", "调用 JS 全局/导出函数并传参", "Object call(JSFunction func, Object... args)", "val fn = ctx.globalObject.getJSFunction('search')\nval result = ctx.call(fn, '斗罗大陆', 1)"),
    ("QuickJSContext#getGlobalObject", "获取全局对象并挂载原生桥接口", "JSObject getGlobalObject()", "val g = ctx.globalObject\ng.set('__androidHost', hostBridgeObj)"),
    ("JSCallFunction", "Java/Kotlin 回调函数暴露给 JS 异步调用", "interface JSCallFunction { void call(Object... args); }", "import com.whl.quickjs.wrapper.JSCallFunction\nval cb = JSCallFunction { args -> println(args[0]) }"),
    ("JSFunction#call", "调用 JSFunction 对象函数", "Object call(Object... args)", "import com.whl.quickjs.wrapper.JSFunction\nval jsFn: JSFunction = obj.getJSFunction('main')\nval out = jsFn.call(arg1, arg2)"),
    ("JSObject#getString / put", "读写 JS 对象属性", "String getString(String key) / void set(String key, Object val)", "import com.whl.quickjs.wrapper.JSObject\nval obj: JSObject = res as JSObject\nval title = obj.getString('title')\nobj.set('handled', true)"),
]:
    ref(cat, "dep.android." + name, name, title, sig, code)

# IjkPlayer
for name, title, sig, code in [
    ("IjkMediaPlayer#constructor", "创建 ijkplayer 播放实例", "IjkMediaPlayer()", "val mp = IjkMediaPlayer()"),
    ("IjkMediaPlayer#setOption", "设置 ijkplayer 解码/缓冲参数", "void setOption(int category, String name, long value)", "mp.setOption(IjkMediaPlayer.OPT_CATEGORY_PLAYER, 'mediacodec', 1)\nmp.setOption(IjkMediaPlayer.OPT_CATEGORY_FORMAT, 'http-detect-range-support', 1L)"),
    ("IjkMediaPlayer#setDataSource", "设置视频播放地址与请求头", "void setDataSource(Context context, Uri uri, Map<String, String> headers)", "mp.setDataSource(activity, Uri.parse(url), mapOf('Referer' to ref, 'User-Agent' to ua))"),
    ("IjkMediaPlayer#prepareAsync", "异步准备播放", "void prepareAsync()", "mp.prepareAsync()"),
    ("IjkMediaPlayer#start", "开始播放", "void start()", "mp.start()"),
    ("IjkMediaPlayer#pause", "暂停播放", "void pause()", "mp.pause()"),
    ("IjkMediaPlayer#seekTo", "跳转播放进度", "void seekTo(long msec)", "mp.seekTo(posMs)"),
    ("IjkMediaPlayer#getCurrentPosition", "读取当前播放位置", "long getCurrentPosition()", "val pos = mp.currentPosition"),
    ("IjkMediaPlayer#release", "释放 IjkPlayer", "void release()", "mp.release()"),
    ("IjkMediaPlayer#setOnPreparedListener", "监听 prepared 回调", "void setOnPreparedListener(IMediaPlayer.OnPreparedListener listener)", "mp.setOnPreparedListener { it.start() }"),
]:
    ref(cat, "dep.android." + name, name, "ijkplayer：" + title, sig, code)

# Common libraries (Android + Windows JVM): OkHttp, Jsoup, Gson, Rhino, ZXing, NanoHTTPD, etc.
common_libs = [
    ("OkHttpClient#newCall", "OkHttp 4.12 执行 HTTP 请求", "Call OkHttpClient.newCall(Request request)", """val client = OkHttpClient.Builder()
    .connectTimeout(15, TimeUnit.SECONDS)
    .readTimeout(20, TimeUnit.SECONDS).build()
val req = Request.Builder().url(url)
    .header('User-Agent', 'UYouMuPlayer').get().build()
client.newCall(req).execute().use { resp ->
    val text = resp.body?.string() ?: ''
}"""),
    ("Request.Builder#post", "构造 POST JSON 请求体", "Request.Builder post(RequestBody body)", """val body = jsonStr.toRequestBody('application/json; charset=utf-8'.toMediaType())
val req = Request.Builder().url(api).post(body).addHeader('Cookie', cookie).build()"""),
    ("DnsOverHttps#Builder", "OkHttp DNS-over-HTTPS 防 DNS 污染解析（HttpClients.kt 使用）", "DnsOverHttps.Builder(client).url(...).build()", """import okhttp3.dnsoverhttps.DnsOverHttps
val doh = DnsOverHttps.Builder(client)
    .url(HttpUrl.parse('https://dns.alidns.com/dns-query')!!)
    .bootstrapDnsHosts(InetAddress.getByName('223.5.5.5'))
    .build()"""),
    ("Jsoup#connect", "Jsoup 1.18.3 请求并解析 HTML 网页", "Connection Jsoup.connect(String url)", """import org.jsoup.Jsoup
val doc = Jsoup.connect('https://example.com/list')
    .userAgent('Mozilla/5.0').timeout(15000)
    .referrer(referer).get()
val titles = doc.select('.card-title').map { it.text() }
val link = doc.selectFirst('a')?.attr('abs:href')"""),
    ("Gson#fromJson / toJson", "Gson 2.11 JSON 序列化与反序列化", "T fromJson(String json, Class<T>) / String toJson(Object)", """val gson = GsonBuilder().setLenient().create()
val obj = gson.fromJson(jsonText, JsonObject::class.java)
val sites = obj.getAsJsonArray('sites')"""),
    ("Rhino Context#evaluateString", "Rhino 1.8 JS 执行引擎（优幕 ModuleRuntime.kt 用于规则 JS 执行）", "Context.enter() / cx.evaluateString(scope, script, sourceName, lineno, null)", """import org.mozilla.javascript.Context
val cx = Context.enter()
try {
    val scope = cx.initStandardObjects()
    cx.languageVersion = Context.VERSION_ES6
    val result = cx.evaluateString(scope, scriptCode, 'module.js', 1, null)
} finally { Context.exit() }"""),
    ("QRCodeWriter#encode", "ZXing 3.5.4 生成二维码矩阵（优幕扫码/局域网配对码）", "BitMatrix encode(String contents, BarcodeFormat format, int width, int height)", """import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.BarcodeFormat
val matrix = QRCodeWriter().encode(pairingText, BarcodeFormat.QR_CODE, 360, 360)"""),
    ("NanoHTTPD#serve", "NanoHTTPD 2.3.1 本地 HTTP 服务（优幕 ProxyServer / 本地 UI 静态资源服务）", "Response serve(IHTTPSession session)", """override fun serve(session: IHTTPSession): Response {
    return newFixedLengthResponse(Response.Status.OK, 'text/html; charset=utf-8', htmlText)
}
// server.start() 启动端口监听"""),
    ("XStream#fromXML", "XStream 1.4.21 XML 与对象互转（RSS/部分 XML 解析）", "Object fromXML(String xml)", """val xs = XStream()
xs.allowTypesByWildcard(arrayOf('com.umovie.core.**'))
val obj = xs.fromXML(xmlText)"""),
    ("FileUtils#readFileToByteArray", "Commons IO 2.22 文件读取与流拷贝", "byte[] FileUtils.readFileToByteArray(File file)", """import org.apache.commons.io.FileUtils
val bytes = FileUtils.readFileToByteArray(file)
FileUtils.writeByteArrayToFile(outFile, bytes)"""),
    ("UniversalDetector", "juniversalchardet 自动识别网页/文件字符编码（防中文乱码）", "void handleData(byte[], int, int) / String getDetectedCharset()", """val detector = UniversalDetector(null)
detector.handleData(bytes, 0, bytes.size)
detector.dataEnd()
val charset = detector.getDetectedCharset() ?: 'UTF-8'"""),
    ("CoroutineScope#launch (Dispatchers.IO)", "Kotlin Coroutines 1.9 协程并发请求与主线程切换", "launch(Dispatchers.IO) { ... withContext(Dispatchers.Main) { } }", """import kotlinx.coroutines.*
scope.launch(kotlinx.coroutines.Dispatchers.IO) {
    val result = suspendCancellableCoroutine { /* ... */ }
    withContext(kotlinx.coroutines.Dispatchers.Main) {
        updateUi(result)
    }
}"""),
    ("LogManager#getLogger", "Log4j API 2.24 日志记录", "Logger LogManager.getLogger(Class<?> cls)", """val logger = LogManager.getLogger('UYouMu')
logger.info('Module loaded: {}', moduleId)
logger.error('Crash detail', throwable)"""),
    ("UMConfigure#init", "友盟 U-App 统计初始化（AppLog.kt 真实调用）", "UMConfigure.init(Context, String, String, int, String)", """com.umeng.commonsdk.UMConfigure.setLogEnabled(false)
com.umeng.commonsdk.UMConfigure.submitPolicyGrantResult(ctx, true)
com.umeng.commonsdk.UMConfigure.preInit(ctx, APP_KEY, CHANNEL)
com.umeng.commonsdk.UMConfigure.init(ctx, APP_KEY, CHANNEL, com.umeng.commonsdk.UMConfigure.DEVICE_TYPE_PHONE, null)"""),
    ("MMKV#encode / decodeString", "腾讯 MMKV 2.4.3 高性能键值存储（依赖已引入 androidApp）", "boolean encode(String key, String value) / String decodeString(String key, String def)", """import com.tencent.mmkv.MMKV
MMKV.initialize(context)
val mmkv = MMKV.defaultMMKV()
mmkv.encode('expand_last_tab', '1')
val tab = mmkv.decodeString('expand_last_tab', '0')"""),
]
for name, title, sig, code in common_libs:
    ref(cat, "dep.android." + name, name, title, sig, code)
    ref("Windows 依赖库 API", "dep.win." + name, name, title + "（JVM 共享库）", sig, code)

# AVBox / TVBox libraries in Android
avbox_apis = [
    ("com.github.avbox.osc.util.AES", "AVBox AES 加解密工具（so/json 解密链路）", "AES.decrypt(String content, String key)", "// AVBox osc AES 解密调用\nval plain = com.github.avbox.osc.util.AES.decrypt(cipherText, secretKey)"),
    ("com.github.avbox.osc.net.Http", "AVBox 内置 HTTP 请求工具（同步 GET/POST、Headers 构造）", "Http.get(String url, Map<String, String> headers)", "// AVBox osc Http 调用\nval resp = com.github.avbox.osc.net.Http.get(url, mapOf('User-Agent' to ua))"),
    ("com.github.avbox.osc.net.SuperParse", "AVBox 超级解析（第三方解析接口聚合）", "SuperParse.parse(...) / SuperParse.request(...)", "// 项目引用: com.github.avbox.osc.net.SuperParse\n// 用于影视详情中的解析线路兜底"),
    ("com.github.avbox.osc.net.StreamProxy", "AVBox 流媒体代理转发服务", "StreamProxy.get(url, headers)", "// 项目引用: com.github.avbox.osc.net.StreamProxy\n// 用于播放链接代理转发与嗅探"),
    ("com.github.avbox.osc.util.HeaderGuard", "AVBox 请求头防护/参数组装", "HeaderGuard.wrap(...)", "// 项目引用: com.github.avbox.osc.util.HeaderGuard"),
    ("com.github.catvod.crawler.js.Trans", "TVBox / catvod 蜘蛛脚本 JS 转译兼容层", "Trans.translate(...)", "// 项目引用: com.github.catvod.crawler.js.Trans"),
    ("com.github.catvod.crawler.js.Global", "catvod 爬虫 QuickJS 运行环境（Global.kt 项目自带源码）", "Global(executor).getProxy(boolean)", """// shared/src/main/kotlin/com/github/catvod/crawler/js/Global.kt
@Keep @Function
fun getProxy(local: Boolean): String {
    return JsHosts.get().proxyUrl(local) + '?do=js'
}"""),
    ("dex-tools Dex2jar.from", "将 APK 内 dex（TVBox 插件 jar 中的 class/dex）转换为 JVM jar（TvboxJvmLoader.kt 真实调用）", "Dex2jar.from(File dex).to(Path output)", """import com.googlecode.d2j.dex.Dex2jar
// TvboxJvmLoader.kt 第 28 行真实实现：
Dex2jar.from(dex).to(raw.toPath())"""),
]
for name, title, sig, code in avbox_apis:
    c = "安卓依赖库 API" if not name.startswith("dex-tools") else "Windows 依赖库 API"
    ref(c, "dep." + ("android." if "android" in c else "win.") + name, name, title, sig, code)
ref("Windows 依赖库 API", "dep.win.dex2jar", "com.googlecode.d2j.dex.Dex2jar#from", "dex2jar 2.4.28 dex 转 jar（TVBox 插件加载）", "Dex2jar.from(File).to(Path)", "Dex2jar.from(dexFile).to(outJarPath)")

# Thunder download SDK (shared/libs/thunder.jar) & RTMP
for name, title, sig, code in [
    ("com.xunlei.downloadlib.XLDownloadManager", "迅雷下载内核管理器（thunder.jar，磁力/种子下载能力）", "XLDownloadManager.getInstance().startDownload(...) / pauseDownload(...)", "// thunder.jar 内置类：com.xunlei.downloadlib.XLDownloadManager\n// 配合 Daemon.class 守护进程与 XLAppKeyChecker 初始化运行"),
    ("io.antmedia.rtmp_client.RtmpClient", "Ant Media RTMP 推流/拉流客户端（librmtp-client.jar）", "RtmpClient(ConnectCheckerRtmp)", "// librmtp-client.jar 提供 io.antmedia.rtmp_client.RtmpClient 与 RTMPMuxer\n// 支持 RTMP 推流连接、发送音视频包与状态回调"),
]:
    ref(cat, "dep.android." + name, name, title, sig, code)

# Windows specific: SWT Browser, JNA, MPV, libVLC, User32, Compose Desktop
ref("Windows 依赖库 API", "dep.win.swt.Browser", "org.eclipse.swt.browser.Browser", "Windows 软件界面宿主：SWT Browser（Edge WebView2 内核）", "Browser(Composite parent, int style) / setUrl / evaluate", """import org.eclipse.swt.browser.Browser
val browser = Browser(shell, SWT.NONE)
browser.setUrl(core.proxy.uiUrl) // 加载软件主界面
// 原生桥向 JS 返回 Promise 结果：
browser.evaluate('window.__resolve($id, $json)')
// 读取浏览器 Cookie（网盘登录同步）：
val cookie = Browser.getCookie(url, null) ?: browser.evaluate('document.cookie')""")
ref("Windows 依赖库 API", "dep.win.swt.BrowserFunction", "org.eclipse.swt.browser.BrowserFunction", "SWT 原生 JS 桥函数（JS 调用 Windows DesktopBridge.post）", "BrowserFunction(Browser browser, String name) / function(...)", """BrowserFunction(browser, '__ymNativePost') {
    fun function(args: Array<Any?>): Any? { /* bridge handle */ }
}""")
ref("Windows 依赖库 API", "dep.win.jna.Native", "com.sun.jna.Native#load", "JNA 5.19.1 加载原生 DLL 动态库（libvlc.dll / mpv-1.dll / user32）", "T Native.load(String libraryName, Class<T> interfaceClass)", """val l = com.sun.jna.Native.load(f.absolutePath, MpvLib::class.java)
val vlc = com.sun.jna.Native.load('libvlc', LibVlcApi::class.java)""")
ref("Windows 依赖库 API", "dep.win.jna.Pointer", "com.sun.jna.Pointer#getString / getByteArray", "JNA 指针内存读取与释放（mpv 属性读取 / libvlc 回调）", "String getString(long offset) / void write(...)", """val p = l.mpv_get_property_string(h, name) ?: return ''
try { p.getString(0) } finally { l.mpv_free(p) }""")
ref("Windows 依赖库 API", "dep.win.compose", "org.jetbrains.compose.desktop.application.dsl.TargetFormat", "Compose Desktop 桌面打包与窗口运行时（compose.desktop.currentOs 已引入）", "compose.desktop { nativeDistributions { targetFormats(TargetFormat.Exe) } }", """// desktopApp/build.gradle.kts
compose.desktop {
    application {
        mainClass = 'com.umovie.desktop.MainKt'
        nativeDistributions {
            targetFormats(TargetFormat.Exe, TargetFormat.AppImage)
            packageName = '优幕'
            modules('java.desktop', 'java.datatransfer', 'jdk.zipfs')
        }
    }
}""")

# Parse real JNA interfaces in WinNativePlayer.kt and MpvBridge.kt to enumerate all methods
WIN_PLAYER = read(os.path.join(ROOT, "desktopApp/src/main/kotlin/com/umovie/desktop/WinNativePlayer.kt"))
MPV_BRIDGE = read(os.path.join(ROOT, "desktopApp/src/main/kotlin/com/umovie/desktop/MpvBridge.kt"))

def extract_interface(src, name):
    m = re.search(r'interface\s+' + name + r'\b[^\{]*\{(.*?)\n\s*\}', src, re.S)
    return m.group(1) if m else ""

fun_sig_pat = re.compile(r'fun\s+(\w+)\(([^)]*)\)\s*:\s*([\w\?\.]+)')

for fn, args, ret in fun_sig_pat.findall(extract_interface(WIN_PLAYER, "LibVlcApi")):
    first_arg = re.findall(r'\w+:\s*([\w\?\.]+)', args)
    ex_args = []
    for decl in args.split(","):
        decl = decl.strip()
        if not decl:
            continue
        aname, atype = decl.split(":", 1)
        at = atype.strip()
        if at.startswith("String"): v = '"test"'
        elif at == "Int": v = "0"
        elif at == "Long": v = "0L"
        elif at == "Float": v = "1f"
        elif at.startswith("Array"): v = "arrayOf('')"
        else: v = "ptr"
        ex_args.append(v)
    call_ex = f"// 接口声明（WinNativePlayer.kt LibVlcApi）：\nfun {fn}({args}): {ret}\n\n// 调用示例（JNA Native.load(\"libvlc\", LibVlcApi::class.java)）：\nval result = vlc.{fn}({', '.join(ex_args)})"
    ref("Windows 依赖库 API", f"dep.win.libvlc.{fn}", f"libvlc_{fn.removeprefix('libvlc_')}", f"libVLC 内核接口：{fn}", f"{fn}({args}): {ret}", call_ex)

for iface, label, default_lib in (("MpvLib", "MpvBridge.kt MpvLib", "mpv-1.dll"), ("MpvApi", "WinNativePlayer.kt MpvApi", "mpv")):
    body = extract_interface(MPV_BRIDGE if label.startswith("MpvBridge") else WIN_PLAYER, iface)
    for fn, args, ret in fun_sig_pat.findall(body):
        ex_args = []
        for decl in args.split(","):
            decl = decl.strip()
            if not decl: continue
            _, atype = decl.split(":", 1)
            at = atype.strip()
            if at.startswith("String"): v = '"pause"'
            elif at == "Int": v = "0"
            elif at == "Double": v = "0.5"
            elif at.startswith("Array"): v = 'arrayOf("loadfile", "https://")'
            else: v = "h"
            ex_args.append(v)
        code = f"// 接口声明（{label}）：\nfun {fn}({args}): {ret}\n\n// 调用示例：\nlib.{fn}({', '.join(ex_args)})"
        ref("Windows 依赖库 API", f"dep.win.mpv.{iface}.{fn}", f"mpv: {fn}", f"MPV 内核接口：{fn}（{iface}）", f"{fn}({args}): {ret}", code)

for fn, args, ret in fun_sig_pat.findall(extract_interface(MPV_BRIDGE, "User32Lib")):
    ref("Windows 依赖库 API", f"dep.win.user32.{fn}", f"user32: {fn}", f"Windows Win32 窗口接口：{fn}", f"{fn}({args}): {ret}", f"// JNA Native.load('user32', User32Lib::class.java)\nval user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)\nuser32.{fn}(/* args 对应: {args} */)")

# ---------------- Write outputs ----------------
categories_order = [
    "精选功能 API", "拓展中心 Bridge API", "拓展运行时 API", "UI 布局与组件 API", "页面路由 API",
    "视频源与插件模块 Bridge API", "视频源解析与搜索 Bridge API", "插件中心 Bridge API", "TVBox 配置与爬虫 Bridge API",
    "核心后端 Bridge API", "平台设备 Bridge API", "安卓依赖库 API", "Windows 依赖库 API"
]
cats_present = []
for it in items:
    if it["category"] not in cats_present:
        cats_present.append(it["category"])
ordered_cats = [c for c in categories_order if c in cats_present] + [c for c in cats_present if c not in categories_order]

registry = {
    "version": 1,
    "generatedAt": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    "categories": ordered_cats,
    "items": items
}

os.makedirs(os.path.join(ROOT, "ui"), exist_ok=True)
with open(os.path.join(ROOT, "ui/api-registry.js"), "w", encoding="utf-8") as f:
    f.write("/* Auto-generated by tools/generate_api_registry.py. Do not hand-edit. */\n")
    f.write("window.UM_API_REGISTRY = " + json.dumps(registry, ensure_ascii=False, indent=1) + ";\n")

with open(os.path.join(ROOT, "API接口清单.json"), "w", encoding="utf-8") as f:
    json.dump(registry, f, ensure_ascii=False, indent=2)

# Dump UM_API_IMPLS as a JS module loaded by index.html (single source of truth for UMExpandAPI)
with open(os.path.join(ROOT, "ui/um-api-impls.js"), "w", encoding="utf-8") as f:
    f.write("/* Auto-generated by tools/generate_api_registry.py. */\nwindow.UM_API_IMPLS = {\n")
    keys = list(UM_API_IMPLS.keys())
    for idx, k in enumerate(keys):
        comma = "," if idx < len(keys) - 1 else ""
        f.write(" " + json.dumps(k, ensure_ascii=False) + ": " + UM_API_IMPLS[k] + comma + "\n")
    f.write("};\n")

# Build Markdown doc
lines = []
lines.append("# 优幕（UYouMuPlayer）全量 API 接口文档\n")
lines.append(f"> 生成时间：{registry['generatedAt']} ｜ 共收录 **{len(items)}** 个 API / 方法条目（其中可直接在软件「API 接口」页运行 **{sum(1 for i in items if i['runnable'])}** 个）\n")
lines.append("## 目录与总览\n")
lines.append("本软件安卓端（Android WebView）与 Windows 端（SWT Browser / WebView2）共享同一套 HTML/CSS/JS 前端 UI（`ui/`）与 Kotlin `Core` 后端，通过统一 Bridge 调用：\n")
lines.append("```js")
lines.append("// 1. 前端页面或扩展中直接调用（返回 Promise，成功 resolve data，失败 reject {message}）：")
lines.append("const info = await call('app.info', {});")
lines.append("const items = await call('expand.list', { force: true });")
lines.append("```\n")
lines.append("### 常用场景速查\n")
lines.append("- **导入视频源（TVBox JSON 链接 / 优幕源链接）**：`UMExpandAPI.run('um.importVideoSource', { url: 'https://.../肥猫.json', name: '肥猫' })` 或 Bridge `TvBox.addCustomLink(name, url)` / `modules.installUrl`")
lines.append("- **导入插件到插件中心**：Bridge `modules.installUrl`（`{ url }`）、`modules.installZip`、`pluginCenter.download`（`{ key }`）")
lines.append("- **调用搜索**：UI 跳转 `UMExpandAPI.run('um.searchUi', { keyword: '斗罗大陆' })`；直接拿 JSON 结果 `call('source.search', { source: '', query: '斗罗大陆', page: 1 })`")
lines.append("- **修改整体 UI / 排版 / 组件**：`UMExpandAPI.run('ui.injectCss', ...)`、`ui.reorderNav`、`ui.move`、`ui.reorderChildren`、`ui.saveLayoutProfile`")
lines.append("- **拓展内调用宿主 API**：拓展 HTML 内使用全局 `window.UmExpand.api(method, params)` 或 `window.UmExpand.ui(cmd, params)`\n")

lines.append("## 拓展中心与拓展包规范\n")
lines.append("- 数据源：与插件中心同一 JSON 链接的 `expand: []` 数组。Windows 左侧导航「拓展中心」独立加载；安卓底部「插件/拓展」进入双分页左右滑动页（插件中心 / 拓展中心）。")
lines.append("- 红点规则：远程 `version` > 本地已安装版本时，底部「插件/拓展」、左侧「拓展中心」、分页「拓展中心」Tab 以及对应拓展卡片右上角同时显示红点；必须点击「更新」完成后才能打开（后端 `expand.open` 也会强制拦截过期版本）。")
lines.append("- 下载：HTTP Range 断点续传（`.part` 临时文件保留，暂停/失败后续传），实时显示下载速度（KB/s、MB/s）、百分比和已下载/总大小（自动通过 HEAD Content-Length 或响应头探测包大小）。")
lines.append("- 导入/导出：支持本地 ZIP 导入、单个导出、勾选多选导出（打包为合集 ZIP）、导出全部。")
lines.append("- 运行渲染：打开拓展包后全屏覆盖软件界面（右上角悬浮「✕ 关闭」按钮），从 ZIP 内查找入口 HTML（优先 `index.html`、`public/index.html`、`ui/index.html` 等），内联所有本地 `<link rel=stylesheet>`、`<script src>`、CSS `url(...)` 字体图片与 `<img>` data URI，保留原始 CSS 与 JavaScript 行为。")
lines.append("- 返回规则：安卓按返回键、Windows 按 Esc 优先调用拓展内 `history.back()` 或 `window.ExpandOnBack()` 回调（若返回 true 视为已处理），无上一级时才关闭拓展；左上角也有返回上一级按钮。")
lines.append("- 注入给拓展包的全局对象 `window.UmExpand` / `window.UMExpand`：")
lines.append("  - `UmExpand.call(method, params)` / `UmExpand.api(...)`：调用本文档任意 Bridge API（返回 Promise）")
lines.append("  - `UmExpand.ui(cmd, params)`：调用 `UMExpandAPI.run(cmd, params)` 修改宿主 UI 布局、排序、组件")
lines.append("  - `UmExpand.http({ url, method, headers, body })`：原生 HTTP 请求，自动绕过 CORS")
lines.append("  - `UmExpand.readAsset(path)`：读取包内静态资源")
lines.append("  - `UmExpand.close()` / `UmExpand.back()`：关闭拓展 / 返回上一级")
lines.append("- 自动兼容：拓展内的跨域 `fetch` 与跨域 `XMLHttpRequest`（axios / $.ajax）会自动转发到原生 `expand.http` 绕过 CORS 限制。\n")

for cat in ordered_cats:
    cat_items = [it for it in items if it["category"] == cat]
    lines.append(f"\n## {cat}（{len(cat_items)} 项）\n")
    for it in cat_items:
        lines.append(f"### {it['name']} — {it['title']}")
        lines.append(f"- ID：`{it['id']}` ｜ 类型：`{it['kind']}`" + (f" ｜ Bridge 方法：`{it['method']}`" if it.get("method") else ""))
        if it.get("signature"):
            lines.append(f"- 方法签名：`{it['signature']}`")
        if it["params"]:
            lines.append("- 默认参数 / 调用参数：")
            lines.append("```json")
            lines.append(json.dumps(it["params"], ensure_ascii=False, indent=2))
            lines.append("```")
        lines.append("- 实现代码 / 调用代码：")
        lines.append("```" + ("kotlin" if it["kind"] == "bridge" else ("javascript" if it["kind"] in ("umApi",) else "kotlin")))
        lines.append(it["code"])
        lines.append("```\n")

md_text = "\n".join(lines)
with open(os.path.join(ROOT, "API接口文档.md"), "w", encoding="utf-8") as f:
    f.write(md_text)

print(f"Generated {len(items)} items ({sum(1 for i in items if i['runnable'])} runnable), categories={len(ordered_cats)}, md bytes={len(md_text.encode('utf-8'))}")
