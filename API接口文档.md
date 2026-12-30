# 优幕（UYouMuPlayer）全量 API 接口文档

> 生成时间：2026-12-30 06:23:06 ｜ 共收录 **476** 个 API / 方法条目（其中可直接在软件「API 接口」页运行 **350** 个）

## 目录与总览

本软件安卓端（Android WebView）与 Windows 端（SWT Browser / WebView2）共享同一套 HTML/CSS/JS 前端 UI（`ui/`）与 Kotlin `Core` 后端，通过统一 Bridge 调用：

```js
// 1. 前端页面或扩展中直接调用（返回 Promise，成功 resolve data，失败 reject {message}）：
const info = await call('app.info', {});
const items = await call('expand.list', { force: true });
```

### 常用场景速查

- **导入视频源（TVBox JSON 链接 / 优幕源链接）**：`UMExpandAPI.run('um.importVideoSource', { url: 'https://.../肥猫.json', name: '肥猫' })` 或 Bridge `TvBox.addCustomLink(name, url)` / `modules.installUrl`
- **导入插件到插件中心**：Bridge `modules.installUrl`（`{ url }`）、`modules.installZip`、`pluginCenter.download`（`{ key }`）
- **调用搜索**：UI 跳转 `UMExpandAPI.run('um.searchUi', { keyword: '斗罗大陆' })`；直接拿 JSON 结果 `call('source.search', { source: '', query: '斗罗大陆', page: 1 })`
- **修改整体 UI / 排版 / 组件**：`UMExpandAPI.run('ui.injectCss', ...)`、`ui.reorderNav`、`ui.move`、`ui.reorderChildren`、`ui.saveLayoutProfile`
- **拓展内调用宿主 API**：拓展 HTML 内使用全局 `window.UmExpand.api(method, params)` 或 `window.UmExpand.ui(cmd, params)`

## 拓展中心与拓展包规范

- 数据源：与插件中心同一 JSON 链接的 `expand: []` 数组。Windows 左侧导航「拓展中心」独立加载；安卓底部「插件/拓展」进入双分页左右滑动页（插件中心 / 拓展中心）。
- 红点规则：远程 `version` > 本地已安装版本时，底部「插件/拓展」、左侧「拓展中心」、分页「拓展中心」Tab 以及对应拓展卡片右上角同时显示红点；必须点击「更新」完成后才能打开（后端 `expand.open` 也会强制拦截过期版本）。
- 下载：HTTP Range 断点续传（`.part` 临时文件保留，暂停/失败后续传），实时显示下载速度（KB/s、MB/s）、百分比和已下载/总大小（自动通过 HEAD Content-Length 或响应头探测包大小）。
- 导入/导出：支持本地 ZIP 导入、单个导出、勾选多选导出（打包为合集 ZIP）、导出全部。
- 运行渲染：打开拓展包后全屏覆盖软件界面（右上角悬浮「✕ 关闭」按钮），从 ZIP 内查找入口 HTML（优先 `index.html`、`public/index.html`、`ui/index.html` 等），内联所有本地 `<link rel=stylesheet>`、`<script src>`、CSS `url(...)` 字体图片与 `<img>` data URI，保留原始 CSS 与 JavaScript 行为。
- 返回规则：安卓按返回键、Windows 按 Esc 优先调用拓展内 `history.back()` 或 `window.ExpandOnBack()` 回调（若返回 true 视为已处理），无上一级时才关闭拓展；左上角也有返回上一级按钮。
- 注入给拓展包的全局对象 `window.UmExpand` / `window.UMExpand`：
  - `UmExpand.call(method, params)` / `UmExpand.api(...)`：调用本文档任意 Bridge API（返回 Promise）
  - `UmExpand.ui(cmd, params)`：调用 `UMExpandAPI.run(cmd, params)` 修改宿主 UI 布局、排序、组件
  - `UmExpand.http({ url, method, headers, body })`：原生 HTTP 请求，自动绕过 CORS
  - `UmExpand.readAsset(path)`：读取包内静态资源
  - `UmExpand.close()` / `UmExpand.back()`：关闭拓展 / 返回上一级
- 自动兼容：拓展内的跨域 `fetch` 与跨域 `XMLHttpRequest`（axios / $.ajax）会自动转发到原生 `expand.http` 绕过 CORS 限制。


## 精选功能 API（7 项）

### source.importVideoSource — 一键导入视频源（自动识别 TVBox JSON / 优幕 JS 或 ZIP）
- ID：`um.importVideoSource` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "url": "https://",
  "name": "自定义源"
}
```
- 实现代码 / 调用代码：
```javascript
async function run(params) {
  var url = String(params.url || '').trim();
  var name = String(params.name || '').trim();
  var text = params.text || '';
  if (!url && !text) throw new Error('请提供 url 或 text');
  var isJson = text || /\.json(\?|$)/i.test(url) || /aowu|gege|feimao|tvbox/i.test(url);
  if (isJson) {
    var t = text;
    if (!t) { var r = await call('net.request', { method: 'GET', url: url }); t = r.body || r.text || ''; }
    if (t && t.indexOf('sites') >= 0) return await TvBox.addCustomLink(name, url, t);
  }
  return await call('modules.installUrl', { url: url });
}
```

### TvBox.addCustomLink — 导入 TVBox / 影视仓 JSON 订阅链接（肥猫 / aowu.json 等）
- ID：`um.importTvboxJsonUrl` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "name": "自定义配置",
  "url": "https://"
}
```
- 实现代码 / 调用代码：
```javascript
async function run(params) {
  var link = await TvBox.addCustomLink(params.name || '', params.url || '', params.text || null);
  try { toast('已导入 TVBox 配置：' + (link.name || '')); } catch (_) {}
  return link;
}
```

### TvBox.addCustomLink(text) — 导入 TVBox JSON 文本内容
- ID：`um.importTvboxJsonText` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "name": "粘贴配置",
  "text": "{\"sites\":[]}"
}
```
- 实现代码 / 调用代码：
```javascript
async function run(params) {
  return await TvBox.addCustomLink(params.name || '', '', params.text || '');
}
```

### modules.installUrl — 通过链接导入视频源 JS / ZIP 模块插件
- ID：`um.importPluginModuleUrl` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "url": "https://"
}
```
- 实现代码 / 调用代码：
```javascript
async function run(params) {
  var res = await call('modules.installUrl', { url: params.url });
  try { Events.fire('modulesChanged', {}); } catch (_) {}
  return res;
}
```

### Router.push('search', {query}) — 调用软件全局搜索页面搜索关键词
- ID：`um.searchUi` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "keyword": "斗罗大陆",
  "source": ""
}
```
- 实现代码 / 调用代码：
```javascript
function run(params) {
  var kw = String(params.keyword || params.query || '');
  var p = { query: kw };
  if (params.source) p.source = params.source;
  Router.push('search', p);
  return { opened: 'search', params: p };
}
```

### source.search — 直接调用指定视频源接口搜索影视并返回结果 JSON
- ID：`um.searchBridge` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "source": "",
  "query": "斗罗大陆",
  "page": 1
}
```
- 实现代码 / 调用代码：
```javascript
async function run(params) {
  return await call('source.search', { source: params.source || '', query: params.query || params.keyword || '', page: Number(params.page || 1) });
}
```

### pluginCenter.download — 下载并安装插件中心插件
- ID：`um.pluginCenterDownload` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "key": "",
  "activate": true
}
```
- 实现代码 / 调用代码：
```javascript
async function run(params) {
  return await call('pluginCenter.download', { key: params.key || '', activate: params.activate !== false });
}
```


## 拓展中心 Bridge API（16 项）

### expand.list — 拓展中心 · 获取列表（expand.list）
- ID：`bridge.expand.list` ｜ 类型：`bridge` ｜ Bridge 方法：`expand.list`
- 默认参数 / 调用参数：
```json
{
  "force": false
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"expand.list" -> return expand.list(p.optBoolean("force", false), p.optString("url").takeIf { it.startsWith("http") })
```

### expand.updates — 拓展中心 · 获取可更新列表（expand.updates）
- ID：`bridge.expand.updates` ｜ 类型：`bridge` ｜ Bridge 方法：`expand.updates`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"expand.updates" -> return expand.updates()
```

### expand.download — 拓展中心 · 下载资源（expand.download）
- ID：`bridge.expand.download` ｜ 类型：`bridge` ｜ Bridge 方法：`expand.download`
- 默认参数 / 调用参数：
```json
{
  "key": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"expand.download" -> { expand.download(p.optString("key")); return true }
```

### expand.pause — 拓展中心 · 暂停任务（expand.pause）
- ID：`bridge.expand.pause` ｜ 类型：`bridge` ｜ Bridge 方法：`expand.pause`
- 默认参数 / 调用参数：
```json
{
  "key": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"expand.pause" -> { expand.pause(p.optString("key")); return true }
```

### expand.resume — 拓展中心 · 继续任务（expand.resume）
- ID：`bridge.expand.resume` ｜ 类型：`bridge` ｜ Bridge 方法：`expand.resume`
- 默认参数 / 调用参数：
```json
{
  "key": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"expand.resume" -> { expand.resume(p.optString("key")); return true }
```

### expand.cancel — 拓展中心 · 取消任务（expand.cancel）
- ID：`bridge.expand.cancel` ｜ 类型：`bridge` ｜ Bridge 方法：`expand.cancel`
- 默认参数 / 调用参数：
```json
{
  "key": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"expand.cancel" -> { expand.cancel(p.optString("key")); return true }
```

### expand.clearTask — 拓展中心 · 清除任务记录（expand.clearTask）
- ID：`bridge.expand.clearTask` ｜ 类型：`bridge` ｜ Bridge 方法：`expand.clearTask`
- 默认参数 / 调用参数：
```json
{
  "key": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"expand.clearTask" -> { expand.clearTask(p.optString("key")); return true }
```

### expand.uninstall — 拓展中心 · 卸载（expand.uninstall）
- ID：`bridge.expand.uninstall` ｜ 类型：`bridge` ｜ Bridge 方法：`expand.uninstall`
- 默认参数 / 调用参数：
```json
{
  "key": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"expand.uninstall" -> { expand.uninstall(p.optString("key")); return true }
```

### expand.open — 拓展中心 · 打开（expand.open）
- ID：`bridge.expand.open` ｜ 类型：`bridge` ｜ Bridge 方法：`expand.open`
- 默认参数 / 调用参数：
```json
{
  "key": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"expand.open" -> return expand.openPayload(p.optString("key"))
```

### expand.readAsset — 拓展中心 · 读取拓展包内资源文件（expand.readAsset）
- ID：`bridge.expand.readAsset` ｜ 类型：`bridge` ｜ Bridge 方法：`expand.readAsset`
- 默认参数 / 调用参数：
```json
{
  "key": "",
  "path": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"expand.readAsset" -> return expand.readAssetJson(p.optString("key"), p.optString("path"))
```

### expand.http — 拓展中心 · 代理发起 HTTP 请求（expand.http）
- ID：`bridge.expand.http` ｜ 类型：`bridge` ｜ Bridge 方法：`expand.http`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"expand.http" -> return expand.httpProxy(p)
```

### expand.serviceHttp — 拓展中心 · 接口 expand.serviceHttp
- ID：`bridge.expand.serviceHttp` ｜ 类型：`bridge` ｜ Bridge 方法：`expand.serviceHttp`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"expand.serviceHttp" -> return expand.serviceHttp(p)
```

### expand.serviceStart — 拓展中心 · 接口 expand.serviceStart
- ID：`bridge.expand.serviceStart` ｜ 类型：`bridge` ｜ Bridge 方法：`expand.serviceStart`
- 默认参数 / 调用参数：
```json
{
  "key": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"expand.serviceStart" -> return expand.serviceStart(p.optString("key"))
```

### expand.serviceStop — 拓展中心 · 接口 expand.serviceStop
- ID：`bridge.expand.serviceStop` ｜ 类型：`bridge` ｜ Bridge 方法：`expand.serviceStop`
- 默认参数 / 调用参数：
```json
{
  "key": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"expand.serviceStop" -> { expand.serviceStop(p.optString("key")); return true }
```

### expand.importLocal — 拓展中心 · 导入本地 ZIP 包（expand.importLocal）
- ID：`bridge.expand.importLocal` ｜ 类型：`bridge` ｜ Bridge 方法：`expand.importLocal`
- 默认参数 / 调用参数：
```json
{
  "base64": "",
  "name": "本地拓展.zip"
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"expand.importLocal" -> return expand.installLocal(p.optString("base64"), p.optString("name", "本地拓展.zip"))
```

### expand.exportBase64 — 拓展中心 · 导出拓展包（Base64）（expand.exportBase64）
- ID：`bridge.expand.exportBase64` ｜ 类型：`bridge` ｜ Bridge 方法：`expand.exportBase64`
- 默认参数 / 调用参数：
```json
{
  "keys": [],
  "key": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"expand.exportBase64" -> {
                val ka = p.optJSONArray("keys")
                val keys = if (ka != null) (0 until ka.length()).map { ka.optString(it) } else listOf(p.optString("key"))
                return expand.exportZipBase64(keys)
            }
```


## 拓展运行时 API（6 项）

### expand.open + ExpandRuntime — 按拓展 key 打开全屏拓展包（有更新时拦截并提示更新）
- ID：`um.expandOpen` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "key": ""
}
```
- 实现代码 / 调用代码：
```javascript
function run(params) {
  ExpandRuntime.open(String(params.key || ''));
  return { opening: params.key };
}
```

### ExpandRuntime.close — 关闭当前全屏拓展页面并恢复软件原界面
- ID：`um.expandClose` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run() { ExpandRuntime.close(); return { closed: true }; }
```

### UmExpand / UMExpand — 在拓展包内或 API 页直接调用任意宿主 Bridge API（如导入视频源、搜索、读插件列表）
- ID：`expand.rt.call` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "method": "app.info",
  "params": {}
}
```
- 实现代码 / 调用代码：
```javascript
async function run(params) { return await call(params.method || 'app.info', params.params || {}); }
```

### UmExpand / UMExpand — 在拓展包内或 API 页调用 UMExpandAPI 修改主软件 UI 布局/组件（改导航排序、注入 CSS 等）
- ID：`expand.rt.ui` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "cmd": "ui.setCssVars",
  "params": {
    "vars": {
      "--primary": "#fb7299"
    }
  }
}
```
- 实现代码 / 调用代码：
```javascript
async function run(params) { return await window.UMExpandAPI.run(params.cmd || 'ui.inspectTree', params.params || {}); }
```

### UmExpand / UMExpand — 在拓展包内发起原生 HTTP 请求（绕过浏览器 CORS，支持 GET/POST/Headers）
- ID：`expand.rt.http` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "url": "https://example.com",
  "method": "GET"
}
```
- 实现代码 / 调用代码：
```javascript
async function run(params) { return await call('expand.http', params || {}); }
```

### UmExpand / UMExpand — 拓展包内逐级返回上一级页面（等同 Android 返回键 / Windows Esc）
- ID：`expand.rt.back` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run() { if (window.ExpandRuntime && ExpandRuntime.isOpen()) return ExpandRuntime.handleBack(); return { handled: false, hint: '当前没有打开的拓展页面' }; }
```


## UI 布局与组件 API（20 项）

### ui.inspectTree — 扫描并导出当前软件页面的 UI 组件树（标签、类名、坐标、排版 order、文本）
- ID：`ui.inspectTree` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "selector": "#page,#tabbar,#sidebar",
  "maxDepth": 3
}
```
- 实现代码 / 调用代码：
```javascript
function(params){var roots=document.querySelectorAll(params.selector||'#page,#tabbar,#sidebar');var maxD=Number(params.maxDepth||3);var count=0;function walk(n,d){if(count>1500)return null;var r=n.getBoundingClientRect(),cs=getComputedStyle(n);var node={tag:n.tagName.toLowerCase(),id:n.id||'',cls:Array.from(n.classList||[]).slice(0,5).join('.'),x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),order:cs.order,display:cs.display,text:n.children.length===0?String(n.textContent||'').trim().slice(0,40):'',children:[]};count++;if(d<maxD){Array.from(n.children||[]).forEach(function(c){if(!c.matches('script,style,svg path')){var k=walk(c,d+1);if(k)node.children.push(k);}});}return node;}return Array.from(roots).map(function(r){return walk(r,0);}).filter(Boolean);}
```

### ui.injectCss — 向软件注入自定义 CSS 样式（持久化，重启仍生效，可修改任意组件样式与布局）
- ID：`ui.injectCss` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "id": "my-theme",
  "css": ".topbar{border-radius:18px!important;}"
}
```
- 实现代码 / 调用代码：
```javascript
function(params){var id=String(params.id||'custom');var css=String(params.css||'');var st=document.getElementById('ym-ext-css-'+id)||document.createElement('style');st.id='ym-ext-css-'+id;st.textContent=css;document.head.appendChild(st);var map={};try{map=JSON.parse(localStorage.getItem('ym_ext_css_v1')||'{}');}catch(_){}map[id]=css;localStorage.setItem('ym_ext_css_v1',JSON.stringify(map));return{applied:id};}
```

### ui.removeCss — 移除通过 API 注入的自定义 CSS
- ID：`ui.removeCss` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "id": "my-theme"
}
```
- 实现代码 / 调用代码：
```javascript
function(params){var id=String(params.id||'custom');var st=document.getElementById('ym-ext-css-'+id);if(st)st.remove();var map={};try{map=JSON.parse(localStorage.getItem('ym_ext_css_v1')||'{}');}catch(_){}delete map[id];localStorage.setItem('ym_ext_css_v1',JSON.stringify(map));return{removed:id};}
```

### ui.setCssVars — 批量修改全局 CSS 变量（如 --primary 主题色、--bg 背景、--radius 圆角）
- ID：`ui.setCssVars` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "vars": {
    "--primary": "#5b8cff"
  }
}
```
- 实现代码 / 调用代码：
```javascript
function(params){var vars=params.vars||{};Object.keys(vars).forEach(function(k){document.documentElement.style.setProperty(k,String(vars[k]));});try{localStorage.setItem('ym_ext_vars_v1',JSON.stringify(vars));}catch(_){}return vars;}
```

### ui.resetCssVars — 清除通过 API 修改的全局 CSS 变量
- ID：`ui.resetCssVars` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function(){try{var old=JSON.parse(localStorage.getItem('ym_ext_vars_v1')||'{}');Object.keys(old).forEach(function(k){document.documentElement.style.removeProperty(k);});localStorage.removeItem('ym_ext_vars_v1');}catch(_){}return{ok:true};}
```

### ui.setStyle — 按 CSS 选择器批量修改组件 inline 样式（颜色、尺寸、边距、排序 order 等）
- ID：`ui.setStyle` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "selector": ".ph-card",
  "style": {
    "borderRadius": "24px",
    "order": "1"
  }
}
```
- 实现代码 / 调用代码：
```javascript
function(params){var nodes=document.querySelectorAll(params.selector||'*');nodes.forEach(function(n){var s=params.style||{};Object.keys(s).forEach(function(k){n.style[k]=s[k];});});return{matched:nodes.length};}
```

### ui.setText — 修改组件显示文字
- ID：`ui.setText` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "selector": ".topbar-title",
  "text": "自定义标题"
}
```
- 实现代码 / 调用代码：
```javascript
function(params){var nodes=document.querySelectorAll(params.selector||'');nodes.forEach(function(n){n.textContent=String(params.text||'');});return{matched:nodes.length};}
```

### ui.setHtml — 替换组件 HTML 结构内容
- ID：`ui.setHtml` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "selector": ".exp-meta-line",
  "html": "<b>拓展运行正常</b>"
}
```
- 实现代码 / 调用代码：
```javascript
function(params){var nodes=document.querySelectorAll(params.selector||'');nodes.forEach(function(n){n.innerHTML=String(params.html||'');});return{matched:nodes.length};}
```

### ui.hide — 隐藏指定 UI 组件
- ID：`ui.hide` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "selector": "#hub-merge-tabs"
}
```
- 实现代码 / 调用代码：
```javascript
function(params){var nodes=document.querySelectorAll(params.selector||'');nodes.forEach(function(n){n.style.setProperty('display','none','important');});return{hidden:nodes.length};}
```

### ui.show — 恢复显示指定 UI 组件
- ID：`ui.show` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "selector": "#hub-merge-tabs"
}
```
- 实现代码 / 调用代码：
```javascript
function(params){var nodes=document.querySelectorAll(params.selector||'');nodes.forEach(function(n){n.style.removeProperty('display');});return{shown:nodes.length};}
```

### ui.move — 移动组件到另一个容器（before / after / prepend / append）
- ID：`ui.move` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "selector": ".ph-type-tabs",
  "targetSelector": "#ph-body",
  "position": "append"
}
```
- 实现代码 / 调用代码：
```javascript
function(params){var el=document.querySelector(params.selector||''),tg=document.querySelector(params.targetSelector||'');if(!el||!tg)return{moved:false,reason:'元素未找到'};var pos=params.position||'append';if(pos==='before')tg.before(el);else if(pos==='after')tg.after(el);else if(pos==='prepend')tg.prepend(el);else tg.appendChild(el);return{moved:true};}
```

### ui.reorderChildren — 对容器内子组件重新排序（按选择器数组或子元素下标数组）
- ID：`ui.reorderChildren` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "selector": "#tabbar",
  "order": [
    "[data-nav=\"settings\"]",
    "[data-nav=\"home\"]",
    "[data-nav=\"category\"]"
  ]
}
```
- 实现代码 / 调用代码：
```javascript
function(params){var parent=document.querySelector(params.selector||'');if(!parent)return{moved:0};var kids=Array.from(parent.children),done=[];(params.order||[]).forEach(function(k){var found=null;if(typeof k==='number')found=kids[k];else if(typeof k==='string')found=kids.find(function(x){return x.matches&&x.matches(k);});if(found&&done.indexOf(found)<0){done.push(found);parent.appendChild(found);done.forEach(function(n,i){n.style.order=String(i);});}});return{reordered:done.length};}
```

### ui.reorderNav — 修改底部导航栏 / Windows 左侧导航栏组件排序（持久保存）
- ID：`ui.reorderNav` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "order": [
    "home",
    "category",
    "pluginCenter",
    "library",
    "settings"
  ]
}
```
- 实现代码 / 调用代码：
```javascript
function(params){var ids=(params.order||[]).map(String);['#tabbar','#sidebar'].forEach(function(sel){var box=document.querySelector(sel);if(!box)return;ids.forEach(function(id){var b=box.querySelector('[data-nav="'+id+'"]');if(b)box.appendChild(b);});});try{localStorage.setItem('ym_ext_nav_order_v1',JSON.stringify(ids));}catch(_){}return{order:ids};}
```

### ui.setNavLabel — 修改导航栏按钮标题文字（持久保存）
- ID：`ui.setNavLabel` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "navId": "pluginCenter",
  "label": "插件/拓展"
}
```
- 实现代码 / 调用代码：
```javascript
function(params){var map={};try{map=JSON.parse(localStorage.getItem('ym_ext_nav_labels_v1')||'{}');}catch(_){}map[params.navId]=String(params.label||'');localStorage.setItem('ym_ext_nav_labels_v1',JSON.stringify(map));document.querySelectorAll('[data-nav="'+params.navId+'"]').forEach(function(b){var s=b.querySelector('span');if(s)s.textContent=params.label;});return map;}
```

### ui.click — 模拟点击指定 UI 组件按钮
- ID：`ui.click` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "selector": "#ph-top-menu"
}
```
- 实现代码 / 调用代码：
```javascript
function(params){var n=document.querySelector(params.selector||'');if(!n)return{clicked:false};n.click();return{clicked:true};}
```

### ui.remove — 删除指定 UI 组件 DOM 节点
- ID：`ui.remove` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "selector": ".nonexistent-class"
}
```
- 实现代码 / 调用代码：
```javascript
function(params){var nodes=document.querySelectorAll(params.selector||'.__never_match__');nodes.forEach(function(n){n.remove();});return{removed:nodes.length};}
```

### ui.layoutProfile — 导出当前「调整界面」布局配置 JSON（LayoutEditor.profile）
- ID：`ui.layoutProfile` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function(){return window.LayoutEditor?LayoutEditor.profile():null;}
```

### ui.saveLayoutProfile — 导入并应用「调整界面」布局配置 JSON（可改全局分组排版与按钮样式）
- ID：`ui.saveLayoutProfile` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "profile": {}
}
```
- 实现代码 / 调用代码：
```javascript
function(params){if(!window.LayoutEditor)throw new Error('LayoutEditor 未加载');return LayoutEditor.save(params.profile||params);}
```

### ui.startLayoutEditor — 打开软件内置实时拖拽布局编辑器（拖动、排序、改图标文字）
- ID：`ui.startLayoutEditor` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function(){if(!window.LayoutEditor)throw new Error('LayoutEditor 未加载');LayoutEditor.start();return{started:true};}
```

### ui.openSettingsModal — 修改音乐/播放器设置项（直接读写 Settings）
- ID：`ui.openSettingsModal` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "key": "musicBubble",
  "value": true
}
```
- 实现代码 / 调用代码：
```javascript
function(params){Settings.set(params.key,params.value);return{key:params.key,value:Settings.get(params.key)};}
```


## 页面路由 API（45 项）

### Router.push("_pluginCenterSingle", params) — 打开软件页面：_pluginCenterSingle
- ID：`page._pluginCenterSingle` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('_pluginCenterSingle', params || {}); return { page: '_pluginCenterSingle' }; }
```

### Router.push("about", params) — 打开软件页面：about
- ID：`page.about` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('about', params || {}); return { page: 'about' }; }
```

### Router.push("apiCenter", params) — 打开软件页面：apiCenter
- ID：`page.apiCenter` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('apiCenter', params || {}); return { page: 'apiCenter' }; }
```

### Router.push("apiDocs", params) — 打开软件页面：apiDocs
- ID：`page.apiDocs` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('apiDocs', params || {}); return { page: 'apiDocs' }; }
```

### Router.push("appearance", params) — 打开软件页面：appearance
- ID：`page.appearance` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('appearance', params || {}); return { page: 'appearance' }; }
```

### Router.push("category", params) — 打开软件页面：category
- ID：`page.category` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('category', params || {}); return { page: 'category' }; }
```

### Router.push("cloudBackup", params) — 打开软件页面：cloudBackup
- ID：`page.cloudBackup` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('cloudBackup', params || {}); return { page: 'cloudBackup' }; }
```

### Router.push("danmakuSettings", params) — 打开软件页面：danmakuSettings
- ID：`page.danmakuSettings` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('danmakuSettings', params || {}); return { page: 'danmakuSettings' }; }
```

### Router.push("dataManagement", params) — 打开软件页面：dataManagement
- ID：`page.dataManagement` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('dataManagement', params || {}); return { page: 'dataManagement' }; }
```

### Router.push("detail", params) — 打开软件页面：detail
- ID：`page.detail` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('detail', params || {}); return { page: 'detail' }; }
```

### Router.push("discover", params) — 打开软件页面：discover
- ID：`page.discover` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('discover', params || {}); return { page: 'discover' }; }
```

### Router.push("downloads", params) — 打开软件页面：downloads
- ID：`page.downloads` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('downloads', params || {}); return { page: 'downloads' }; }
```

### Router.push("expandCenter", params) — 打开软件页面：expandCenter
- ID：`page.expandCenter` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('expandCenter', params || {}); return { page: 'expandCenter' }; }
```

### Router.push("favorites", params) — 打开软件页面：favorites
- ID：`page.favorites` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('favorites', params || {}); return { page: 'favorites' }; }
```

### Router.push("folder", params) — 打开软件页面：folder
- ID：`page.folder` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('folder', params || {}); return { page: 'folder' }; }
```

### Router.push("gridLayout", params) — 打开软件页面：gridLayout
- ID：`page.gridLayout` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('gridLayout', params || {}); return { page: 'gridLayout' }; }
```

### Router.push("history", params) — 打开软件页面：history
- ID：`page.history` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('history', params || {}); return { page: 'history' }; }
```

### Router.push("home", params) — 打开软件页面：home
- ID：`page.home` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('home', params || {}); return { page: 'home' }; }
```

### Router.push("layoutEditor", params) — 打开软件页面：layoutEditor
- ID：`page.layoutEditor` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('layoutEditor', params || {}); return { page: 'layoutEditor' }; }
```

### Router.push("layoutWidth", params) — 打开软件页面：layoutWidth
- ID：`page.layoutWidth` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('layoutWidth', params || {}); return { page: 'layoutWidth' }; }
```

### Router.push("library", params) — 打开软件页面：library
- ID：`page.library` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('library', params || {}); return { page: 'library' }; }
```

### Router.push("live", params) — 打开软件页面：live
- ID：`page.live` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('live', params || {}); return { page: 'live' }; }
```

### Router.push("liveSources", params) — 打开软件页面：liveSources
- ID：`page.liveSources` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('liveSources', params || {}); return { page: 'liveSources' }; }
```

### Router.push("logs", params) — 打开软件页面：logs
- ID：`page.logs` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('logs', params || {}); return { page: 'logs' }; }
```

### Router.push("playback", params) — 打开软件页面：playback
- ID：`page.playback` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('playback', params || {}); return { page: 'playback' }; }
```

### Router.push("player", params) — 打开软件页面：player
- ID：`page.player` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('player', params || {}); return { page: 'player' }; }
```

### Router.push("pluginCenter", params) — 打开软件页面：pluginCenter
- ID：`page.pluginCenter` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('pluginCenter', params || {}); return { page: 'pluginCenter' }; }
```

### Router.push("search", params) — 打开软件页面：search
- ID：`page.search` ｜ 类型：`umApi`
- 默认参数 / 调用参数：
```json
{
  "query": "关键词"
}
```
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('search', params || {}); return { page: 'search' }; }
```

### Router.push("settings", params) — 打开软件页面：settings
- ID：`page.settings` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('settings', params || {}); return { page: 'settings' }; }
```

### Router.push("shortcuts", params) — 打开软件页面：shortcuts
- ID：`page.shortcuts` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('shortcuts', params || {}); return { page: 'shortcuts' }; }
```

### Router.push("softwareFrameRate", params) — 打开软件页面：softwareFrameRate
- ID：`page.softwareFrameRate` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('softwareFrameRate', params || {}); return { page: 'softwareFrameRate' }; }
```

### Router.push("sourceFilePage", params) — 打开软件页面：sourceFilePage
- ID：`page.sourceFilePage` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('sourceFilePage', params || {}); return { page: 'sourceFilePage' }; }
```

### Router.push("sourceLanPage", params) — 打开软件页面：sourceLanPage
- ID：`page.sourceLanPage` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('sourceLanPage', params || {}); return { page: 'sourceLanPage' }; }
```

### Router.push("sourceManualPage", params) — 打开软件页面：sourceManualPage
- ID：`page.sourceManualPage` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('sourceManualPage', params || {}); return { page: 'sourceManualPage' }; }
```

### Router.push("sourceRepoPage", params) — 打开软件页面：sourceRepoPage
- ID：`page.sourceRepoPage` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('sourceRepoPage', params || {}); return { page: 'sourceRepoPage' }; }
```

### Router.push("sourceTvboxFilePage", params) — 打开软件页面：sourceTvboxFilePage
- ID：`page.sourceTvboxFilePage` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('sourceTvboxFilePage', params || {}); return { page: 'sourceTvboxFilePage' }; }
```

### Router.push("sourceTvboxUrlPage", params) — 打开软件页面：sourceTvboxUrlPage
- ID：`page.sourceTvboxUrlPage` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('sourceTvboxUrlPage', params || {}); return { page: 'sourceTvboxUrlPage' }; }
```

### Router.push("sources", params) — 打开软件页面：sources
- ID：`page.sources` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('sources', params || {}); return { page: 'sources' }; }
```

### Router.push("updateLog", params) — 打开软件页面：updateLog
- ID：`page.updateLog` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('updateLog', params || {}); return { page: 'updateLog' }; }
```

### Router.push("watchTogether", params) — 打开软件页面：watchTogether
- ID：`page.watchTogether` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('watchTogether', params || {}); return { page: 'watchTogether' }; }
```

### Router.push("winKernels", params) — 打开软件页面：winKernels
- ID：`page.winKernels` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('winKernels', params || {}); return { page: 'winKernels' }; }
```

### Router.push("ygAiConfig", params) — 打开软件页面：ygAiConfig
- ID：`page.ygAiConfig` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('ygAiConfig', params || {}); return { page: 'ygAiConfig' }; }
```

### Router.push("yuanGou", params) — 打开软件页面：yuanGou
- ID：`page.yuanGou` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('yuanGou', params || {}); return { page: 'yuanGou' }; }
```

### Router.push("yuanGouCreate", params) — 打开软件页面：yuanGouCreate
- ID：`page.yuanGouCreate` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('yuanGouCreate', params || {}); return { page: 'yuanGouCreate' }; }
```

### Router.push("yuanGouDirect", params) — 打开软件页面：yuanGouDirect
- ID：`page.yuanGouDirect` ｜ 类型：`umApi`
- 实现代码 / 调用代码：
```javascript
function run(params) { Router.push('yuanGouDirect', params || {}); return { page: 'yuanGouDirect' }; }
```


## 视频源与插件模块 Bridge API（17 项）

### modules.list — 视频源模块 · 获取列表（modules.list）
- ID：`bridge.modules.list` ｜ 类型：`bridge` ｜ Bridge 方法：`modules.list`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"modules.list" -> {
                val arr = modules.installed()
                val outArr = org.json.JSONArray()
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val cp = org.json.JSONObject(o.toString())
                    cp.put("pluginManaged", runCatching { pluginCenter.isPluginManagedSource(cp.optString("id")) }.getOrDefault(false))
                    cp.put("customUi", runCatching { customUiInfoFor(cp.optString("id")) != null }.getOrDefault(false))
                    outArr.put(cp)
                }
                return outArr
            }
```

### modules.installUrl — 视频源模块 · 接口 modules.installUrl
- ID：`bridge.modules.installUrl` ｜ 类型：`bridge` ｜ Bridge 方法：`modules.installUrl`
- 默认参数 / 调用参数：
```json
{
  "url": "https://"
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"modules.installUrl" -> return modules.installUrl(p.optString("url"))
```

### modules.importBundle — 视频源模块 · 接口 modules.importBundle
- ID：`bridge.modules.importBundle` ｜ 类型：`bridge` ｜ Bridge 方法：`modules.importBundle`
- 默认参数 / 调用参数：
```json
{
  "base64": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"modules.importBundle" -> return modules.importBundle(Compat.b64Decode(p.getString("base64")))
```

### modules.installZip — 视频源模块 · 接口 modules.installZip
- ID：`bridge.modules.installZip` ｜ 类型：`bridge` ｜ Bridge 方法：`modules.installZip`
- 默认参数 / 调用参数：
```json
{
  "base64": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"modules.installZip" -> {
                val bytes = Compat.b64Decode(p.optString("base64"))
                return modules.installZip(bytes)
            }
```

### modules.installText — 视频源模块 · 接口 modules.installText
- ID：`bridge.modules.installText` ｜ 类型：`bridge` ｜ Bridge 方法：`modules.installText`
- 默认参数 / 调用参数：
```json
{
  "text": "{\"id\":\"demo\",\"name\":\"示例源\"}"
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"modules.installText" -> return modules.installText(p.optString("text"))
```

### modules.installFiles — 视频源模块 · 接口 modules.installFiles
- ID：`bridge.modules.installFiles` ｜ 类型：`bridge` ｜ Bridge 方法：`modules.installFiles`
- 默认参数 / 调用参数：
```json
{
  "manifest": "",
  "main": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"modules.installFiles" -> return modules.installFiles(p.optString("manifest"), p.optString("main"))
```

### modules.enable — 视频源模块 · 启用/禁用（modules.enable）
- ID：`bridge.modules.enable` ｜ 类型：`bridge` ｜ Bridge 方法：`modules.enable`
- 默认参数 / 调用参数：
```json
{
  "id": "",
  "enabled": true
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"modules.enable" -> { modules.setEnabled(p.optString("id"), p.optBoolean("enabled", true)); return true }
```

### modules.uninstall — 视频源模块 · 卸载（modules.uninstall）
- ID：`bridge.modules.uninstall` ｜ 类型：`bridge` ｜ Bridge 方法：`modules.uninstall`
- 默认参数 / 调用参数：
```json
{
  "id": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"modules.uninstall" -> { modules.uninstall(p.optString("id")); return true }
```

### modules.probe — 视频源模块 · 探测测试（modules.probe）
- ID：`bridge.modules.probe` ｜ 类型：`bridge` ｜ Bridge 方法：`modules.probe`
- 默认参数 / 调用参数：
```json
{
  "id": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"modules.probe" -> { val id=p.getString("id");return SourceProbe.run(id,modules.manifest(id)?:error("模块未安装"),runtime) }
```

### modules.reorder — 视频源模块 · 接口 modules.reorder
- ID：`bridge.modules.reorder` ｜ 类型：`bridge` ｜ Bridge 方法：`modules.reorder`
- 默认参数 / 调用参数：
```json
{
  "ids": []
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"modules.reorder" -> { modules.reorder(p.optJSONArray("ids") ?: JSONArray()); return true }
```

### modules.readFiles — 视频源模块 · 接口 modules.readFiles
- ID：`bridge.modules.readFiles` ｜ 类型：`bridge` ｜ Bridge 方法：`modules.readFiles`
- 默认参数 / 调用参数：
```json
{
  "id": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"modules.readFiles" -> {
                val id = p.optString("id")
                val manifest = modules.manifest(id) ?: error("模块未安装")
                return JSONObject().put("manifest", manifest.toString(2)).put("main", modules.mainJs(id))
            }
```

### modules.replaceFiles — 视频源模块 · 接口 modules.replaceFiles
- ID：`bridge.modules.replaceFiles` ｜ 类型：`bridge` ｜ Bridge 方法：`modules.replaceFiles`
- 默认参数 / 调用参数：
```json
{
  "id": "",
  "manifest": "",
  "main": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"modules.replaceFiles" -> {
                val id = p.optString("id")
                require(modules.manifest(id) != null) { "模块未安装" }
                val manifest = JSONObject(p.optString("manifest"))
                require(manifest.optString("id") == id) { "编辑时不能修改模块 ID" }
                return modules.install(manifest, p.optString("main"))
            }
```

### modules.edit — 视频源模块 · 接口 modules.edit
- ID：`bridge.modules.edit` ｜ 类型：`bridge` ｜ Bridge 方法：`modules.edit`
- 默认参数 / 调用参数：
```json
{
  "id": "",
  "name": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"modules.edit" -> { modules.edit(p.optString("id"), p.optString("name")); return true }
```

### modules.update — 视频源模块 · 执行更新（modules.update）
- ID：`bridge.modules.update` ｜ 类型：`bridge` ｜ Bridge 方法：`modules.update`
- 默认参数 / 调用参数：
```json
{
  "id": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"modules.update" -> return modules.update(p.optString("id"))
```

### modules.installIndex — 视频源模块 · 接口 modules.installIndex
- ID：`bridge.modules.installIndex` ｜ 类型：`bridge` ｜ Bridge 方法：`modules.installIndex`
- 默认参数 / 调用参数：
```json
{
  "id": "",
  "version": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"modules.installIndex" -> return modules.update(p.optString("id"), false, false, p.optString("version"))
```

### modules.reinstallIndex — 视频源模块 · 接口 modules.reinstallIndex
- ID：`bridge.modules.reinstallIndex` ｜ 类型：`bridge` ｜ Bridge 方法：`modules.reinstallIndex`
- 默认参数 / 调用参数：
```json
{
  "id": "",
  "version": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"modules.reinstallIndex" -> return modules.update(p.optString("id"), true, true, p.optString("version"))
```

### modules.checkUpdates — 视频源模块 · 接口 modules.checkUpdates
- ID：`bridge.modules.checkUpdates` ｜ 类型：`bridge` ｜ Bridge 方法：`modules.checkUpdates`
- 默认参数 / 调用参数：
```json
{
  "force": false
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"modules.checkUpdates" -> {
                if (modules.installed().length() == 0) return JSONArray()
                if (p.optBoolean("force", false)) modules.index(true)
                return modules.updates()
            }
```


## 视频源解析与搜索 Bridge API（11 项）

### source.switch — 视频源解析 · 接口 source.switch
- ID：`bridge.source.switch` ｜ 类型：`bridge` ｜ Bridge 方法：`source.switch`
- 默认参数 / 调用参数：
```json
{
  "id": "",
  "isPlugin": false
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"source.switch" -> {
                val id = p.optString("id").trim()
                if (id.isBlank()) throw IllegalArgumentException("目标源不能为空")
                val prevCs = store.settings().optString("currentSource", "")
                val prevAp = store.settings().optString("activePluginId", "")
                val isPlg = if (p.has("isPlugin") && !p.isNull("isPlugin")) p.optBoolean("isPlugin", false) else pluginCenter.isPluginManagedSource(id)
                store.updateSettings { st ->
                    st.put("currentSource", id)
                    if (isPlg) {
                        st.put("activePluginId", id)
                        if (prevCs.isNotBlank() && prevCs != id && !pluginCenter.isPluginManagedSource(prevCs)) {
                            st.put("prevSourceBeforePlugin", prevCs)
                            st.put("lastNonPluginSource", prevCs)
                        }
                    } else {
                        st.put("activePluginId", "")
                        st.put("lastNonPluginSource", id)
                    }
                }
                runCatching { if (modules.manifest(id) != null && !modules.isEnabled(id)) modules.setEnabled(id, true) }
                val mfT = modules.manifest(id)
                if (isPlg && (id == "hongguo" || mfT?.optString("bridgeManaged") == "hongguo" || mfT?.optBoolean("youmuExclusive", false) == true)) {
                    runCatching { bridgeManager.startAsync() }
                }
                runCatching { eventSink?.invoke("sourceChanged", JSONObject().put("source", i
    // ...（其余实现见 Core.kt）
```

### source.categories — 视频源解析 · 接口 source.categories
- ID：`bridge.source.categories` ｜ 类型：`bridge` ｜ Bridge 方法：`source.categories`
- 默认参数 / 调用参数：
```json
{
  "source": "",
  "force": false
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"source.categories" -> {
                val source = p.optString("source")
                runCatching { if (modules.manifest(source) != null && !modules.isEnabled(source)) modules.setEnabled(source, true) }
                return callModuleTransientRetry(source, "categories") {
                    runtime.callResult(source, "categories", JSONArray().put(p.optBoolean("force", false)))
                }
            }
```

### source.catalog — 视频源解析 · 获取分类目录（source.catalog）
- ID：`bridge.source.catalog` ｜ 类型：`bridge` ｜ Bridge 方法：`source.catalog`
- 默认参数 / 调用参数：
```json
{
  "source": "",
  "category": "",
  "page": 1
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"source.catalog" -> {
                val source = p.optString("source")
                runCatching { if (modules.manifest(source) != null && !modules.isEnabled(source)) modules.setEnabled(source, true) }
                val catArgs = JSONArray().put(p.optInt("page", 1)).put(p.optString("category")).let { args -> val filters=p.optJSONObject("filters");if(filters!=null&&filters.length()>0)args.put(filters) else args }
                val catIds = (p.optJSONArray("knownIds") ?: JSONArray()).let { ids -> (0 until minOf(ids.length(), 10000)).map { ids.optString(it) }.toSet() }
                return callModuleTransientRetry(source, "catalog") {
                    runtime.callResult(source, "catalogPage", catArgs, catIds)
                }
            }
```

### source.search — 视频源解析 · 搜索内容（source.search）
- ID：`bridge.source.search` ｜ 类型：`bridge` ｜ Bridge 方法：`source.search`
- 默认参数 / 调用参数：
```json
{
  "source": "",
  "query": "关键词",
  "page": 1
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"source.search" -> {
                val source = p.optString("source")
                runCatching { if (modules.manifest(source) != null && !modules.isEnabled(source)) modules.setEnabled(source, true) }
                val q = p.optString("query")
                if (q.isNotBlank()) store.addSearchHistory(q)
                return runtime.callResult(source, "search", JSONArray().put(p.optInt("page", 1)).put(q))
            }
```

### source.detail — 视频源解析 · 获取详情（source.detail）
- ID：`bridge.source.detail` ｜ 类型：`bridge` ｜ Bridge 方法：`source.detail`
- 默认参数 / 调用参数：
```json
{
  "source": "",
  "sourceId": "",
  "lineIndex": 0
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"source.detail" -> {
                val source = p.optString("source")
                runCatching { if (modules.manifest(source) != null && !modules.isEnabled(source)) modules.setEnabled(source, true) }
                val r = runtime.callResult(source, "detail", JSONArray().put(p.optString("sourceId")).put(p.optInt("lineIndex", 0)))
                cleanTvboxResult(r)
                return pluginCenter.decorateDetail(r, source)
            }
```

### source.comicPages — 视频源解析 · 接口 source.comicPages
- ID：`bridge.source.comicPages` ｜ 类型：`bridge` ｜ Bridge 方法：`source.comicPages`
- 默认参数 / 调用参数：
```json
{
  "source": "",
  "chapterUrl": "",
  "sourceId": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"source.comicPages" -> {
                val source = p.optString("source")
                val chRef = p.optString("chapterUrl").ifBlank { p.optString("sourceId") }
                try {
                    return runtime.callResult(source, "comicPages", JSONArray().put(chRef))
                } catch (e: Throwable) {
                    val m = e.message ?: ""
                    if (!m.contains("comicPages") && !m.contains("未导出")) throw e
                }
                return runtime.comicPagesFallback(source, chRef)
            }
```

### source.novelContent — 视频源解析 · 接口 source.novelContent
- ID：`bridge.source.novelContent` ｜ 类型：`bridge` ｜ Bridge 方法：`source.novelContent`
- 默认参数 / 调用参数：
```json
{
  "source": "",
  "chapter": {},
  "chapterUrl": "",
  "sourceId": "",
  "cid": "",
  "title": "",
  "dramaId": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"source.novelContent" -> {
                val source = p.optString("source")
                val chObj = p.optJSONObject("chapter") ?: JSONObject().put("url", p.optString("chapterUrl")).put("chapterUrl", p.optString("chapterUrl")).put("sourceId", p.optString("sourceId")).put("cid", p.optString("cid")).put("title", p.optString("title"))
                val args = JSONArray().put(chObj)
                val first = runCatching { runtime.callResult(source, "readChapter", args) }.getOrNull()
                if (first != null && first.toString().isNotBlank() && first.toString() != "null") return first
                val second = runCatching { runtime.callResult(source, "chapterContent", args) }.getOrNull()
                if (second != null && second.toString().isNotBlank() && second.toString() != "null") return second
                return runCatching { runtime.callResult(source, "resolveMedia", JSONArray().put(JSONObject().put("source", source).put("chapter", chObj).put("dramaId", p.optString("dramaId")))) }.getOrNull()
            }
```

### source.resolve — 视频源解析 · 解析地址（source.resolve）
- ID：`bridge.source.resolve` ｜ 类型：`bridge` ｜ Bridge 方法：`source.resolve`
- 默认参数 / 调用参数：
```json
{
  "source": "",
  "dramaId": "",
  "chapter": {},
  "dramaTitle": "",
  "index": 0,
  "lineIndex": 0,
  "definition": "",
  "quality": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"source.resolve" -> {
                val source = p.optString("source")
                val task = JSONObject()
                task.put("dramaId", p.optString("dramaId"))
                task.put("chapter", p.optJSONObject("chapter") ?: JSONObject())
                task.put("source", source)
                task.put("dramaTitle", p.optString("dramaTitle"))
                task.put("index", p.optJSONObject("chapter")?.optInt("currentEpisode", p.optInt("index", 1)) ?: p.optInt("index", 1))
                if (p.has("lineIndex")) task.put("lineIndex", p.optInt("lineIndex", -1))
                task.put("downloadQuality", 0)
                task.put("definition", p.optString("definition", ""))
                task.put("quality", p.optString("quality", ""))
                return runtime.callResult(source, "resolveMedia", JSONArray().put(task))
            }
```

### source.cover — 视频源解析 · 接口 source.cover
- ID：`bridge.source.cover` ｜ 类型：`bridge` ｜ Bridge 方法：`source.cover`
- 默认参数 / 调用参数：
```json
{
  "source": "",
  "drama": {},
  "sourceId": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"source.cover" -> {
                val source = p.optString("source")
                val drama = p.optJSONObject("drama") ?: JSONObject()
                val mf = modules.manifest(source) ?: return JSONObject.NULL
                val caps = mf.optJSONArray("capabilities") ?: JSONArray()
                if ((0 until caps.length()).none { caps.optString(it) == "cover" }) return JSONObject.NULL
                val sourceId = p.optString("sourceId").ifBlank { drama.optString("sourceId").ifBlank { drama.optString("id").substringAfter(':') } }
                return runtime.callResult(source, "coverAddress", JSONArray().put(drama).put(sourceId))
            }
```

### source.hasCapability — 视频源解析 · 接口 source.hasCapability
- ID：`bridge.source.hasCapability` ｜ 类型：`bridge` ｜ Bridge 方法：`source.hasCapability`
- 默认参数 / 调用参数：
```json
{
  "source": "",
  "capability": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"source.hasCapability" -> {
                val mf = modules.manifest(p.optString("source")) ?: return false
                val caps = mf.optJSONArray("capabilities") ?: return false
                for (i in 0 until caps.length()) if (caps.optString(i) == p.optString("capability")) return true
                return false
            }
```

### source.account — 视频源解析 · 接口 source.account
- ID：`bridge.source.account` ｜ 类型：`bridge` ｜ Bridge 方法：`source.account`
- 默认参数 / 调用参数：
```json
{
  "source": "",
  "command": "",
  "input": {}
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"source.account" -> {
                val source = p.optString("source")
                val command = p.optString("command", "")
                val input = p.optJSONObject("input") ?: JSONObject()
                try {
                    return runtime.callResult(source, "account", JSONArray().put(command).put(input))
                } catch (e: ModuleLoginRequired) {
                    throw e
                } catch (e: RuntimeException) {
                    if (e.message?.contains("未导出") == true) return JSONObject().put("supported", false)
                    throw e
                }
            }
```


## 插件中心 Bridge API（17 项）

### pluginCenter.list — 插件中心 · 获取列表（pluginCenter.list）
- ID：`bridge.pluginCenter.list` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCenter.list`
- 默认参数 / 调用参数：
```json
{
  "force": false
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCenter.list" -> return pluginCenter.list(p.optBoolean("force", false))
```

### pluginCenter.updates — 插件中心 · 获取可更新列表（pluginCenter.updates）
- ID：`bridge.pluginCenter.updates` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCenter.updates`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCenter.updates" -> return pluginCenter.updates()
```

### pluginCenter.download — 插件中心 · 下载资源（pluginCenter.download）
- ID：`bridge.pluginCenter.download` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCenter.download`
- 默认参数 / 调用参数：
```json
{
  "key": "",
  "activate": true
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCenter.download" -> { pluginCenter.download(p.optString("key"), p.optBoolean("activate", true)); return true }
```

### pluginCenter.pause — 插件中心 · 暂停任务（pluginCenter.pause）
- ID：`bridge.pluginCenter.pause` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCenter.pause`
- 默认参数 / 调用参数：
```json
{
  "key": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCenter.pause" -> { pluginCenter.pause(p.optString("key")); return true }
```

### pluginCenter.resume — 插件中心 · 继续任务（pluginCenter.resume）
- ID：`bridge.pluginCenter.resume` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCenter.resume`
- 默认参数 / 调用参数：
```json
{
  "key": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCenter.resume" -> { pluginCenter.resume(p.optString("key")); return true }
```

### pluginCenter.cancel — 插件中心 · 取消任务（pluginCenter.cancel）
- ID：`bridge.pluginCenter.cancel` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCenter.cancel`
- 默认参数 / 调用参数：
```json
{
  "key": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCenter.cancel" -> { pluginCenter.cancel(p.optString("key")); return true }
```

### pluginCenter.clearTask — 插件中心 · 清除任务记录（pluginCenter.clearTask）
- ID：`bridge.pluginCenter.clearTask` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCenter.clearTask`
- 默认参数 / 调用参数：
```json
{
  "key": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCenter.clearTask" -> { pluginCenter.clearTask(p.optString("key")); return true }
```

### pluginCenter.activate — 插件中心 · 激活（pluginCenter.activate）
- ID：`bridge.pluginCenter.activate` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCenter.activate`
- 默认参数 / 调用参数：
```json
{
  "moduleId": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCenter.activate" -> { val mid = p.optString("moduleId").ifBlank { p.optString("id") }; pluginCenter.activate(mid); return JSONObject().put("ok", true).put("moduleId", mid).put("needsBridge", pluginCenter.needsBridgeFor(mid)) }
```

### pluginCenter.deactivate — 插件中心 · 停用（pluginCenter.deactivate）
- ID：`bridge.pluginCenter.deactivate` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCenter.deactivate`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCenter.deactivate" -> return pluginCenter.deactivate()
```

### pluginCenter.uninstall — 插件中心 · 卸载（pluginCenter.uninstall）
- ID：`bridge.pluginCenter.uninstall` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCenter.uninstall`
- 默认参数 / 调用参数：
```json
{
  "key": "",
  "moduleId": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCenter.uninstall" -> return pluginCenter.uninstall(p.optString("key"), p.optString("moduleId"))
```

### pluginCenter.installLocal — 插件中心 · 接口 pluginCenter.installLocal
- ID：`bridge.pluginCenter.installLocal` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCenter.installLocal`
- 默认参数 / 调用参数：
```json
{
  "base64": "",
  "name": "",
  "activate": true
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCenter.installLocal" -> return pluginCenter.installLocal(p.optString("base64"), p.optString("name"), p.optBoolean("activate", true))
```

### pluginCenter.moduleTypes — 插件中心 · 接口 pluginCenter.moduleTypes
- ID：`bridge.pluginCenter.moduleTypes` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCenter.moduleTypes`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCenter.moduleTypes" -> return pluginCenter.moduleTypes()
```

### pluginCenter.bridgeState — 插件中心 · 接口 pluginCenter.bridgeState
- ID：`bridge.pluginCenter.bridgeState` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCenter.bridgeState`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCenter.bridgeState" -> return bridgeManager.stateJson()
```

### pluginCenter.bridgeStart — 插件中心 · 接口 pluginCenter.bridgeStart
- ID：`bridge.pluginCenter.bridgeStart` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCenter.bridgeStart`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCenter.bridgeStart" -> { bridgeManager.startLocalAsync(); return bridgeManager.stateJson() }
```

### pluginCenter.bridgeStop — 插件中心 · 接口 pluginCenter.bridgeStop
- ID：`bridge.pluginCenter.bridgeStop` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCenter.bridgeStop`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCenter.bridgeStop" -> return bridgeManager.stopLocal()
```

### pluginCenter.bridgeConfig — 插件中心 · 接口 pluginCenter.bridgeConfig
- ID：`bridge.pluginCenter.bridgeConfig` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCenter.bridgeConfig`
- 默认参数 / 调用参数：
```json
{
  "url": "",
  "key": "",
  "lanEnabled": false
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCenter.bridgeConfig" -> { bridgeManager.configureCustom(p.optString("url"), p.optString("key"), p.optBoolean("lanEnabled", false)); return bridgeManager.stateJson() }
```

### pluginCenter.bridgePairing — 插件中心 · 接口 pluginCenter.bridgePairing
- ID：`bridge.pluginCenter.bridgePairing` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCenter.bridgePairing`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCenter.bridgePairing" -> return bridgeManager.pairingInfo()
```


## TVBox 配置与爬虫 Bridge API（11 项）

### tvbox.call — TVBox 配置 · 接口 tvbox.call
- ID：`bridge.tvbox.call` ｜ 类型：`bridge` ｜ Bridge 方法：`tvbox.call`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"tvbox.call" -> return cleanTvboxResult(callTvboxGuarded(p))
```

### tvbox.cookieStatus — TVBox 配置 · 接口 tvbox.cookieStatus
- ID：`bridge.tvbox.cookieStatus` ｜ 类型：`bridge` ｜ Bridge 方法：`tvbox.cookieStatus`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"tvbox.cookieStatus" -> return tvboxEngine.cookieStatus()
```

### tvbox.spGet — TVBox 配置 · 接口 tvbox.spGet
- ID：`bridge.tvbox.spGet` ｜ 类型：`bridge` ｜ Bridge 方法：`tvbox.spGet`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"tvbox.spGet" -> return tvboxEngine.spGet(p)
```

### tvbox.spPut — TVBox 配置 · 接口 tvbox.spPut
- ID：`bridge.tvbox.spPut` ｜ 类型：`bridge` ｜ Bridge 方法：`tvbox.spPut`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"tvbox.spPut" -> return tvboxEngine.spPut(p)
```

### tvbox.panLogin — TVBox 配置 · 接口 tvbox.panLogin
- ID：`bridge.tvbox.panLogin` ｜ 类型：`bridge` ｜ Bridge 方法：`tvbox.panLogin`
- 默认参数 / 调用参数：
```json
{
  "op": "status"
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"tvbox.panLogin" -> return tvboxEngine.panLoginManager.handle(p.optString("op", "status"), p)
```

### tvbox.proxyLocal — TVBox 配置 · 接口 tvbox.proxyLocal
- ID：`bridge.tvbox.proxyLocal` ｜ 类型：`bridge` ｜ Bridge 方法：`tvbox.proxyLocal`
- 默认参数 / 调用参数：
```json
{
  "params": {},
  "siteKey": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"tvbox.proxyLocal" -> {
                val pm = HashMap<String, String>()
                p.optJSONObject("params")?.let { po -> for (k in po.keys()) pm[k] = po.optString(k) }
                if (!pm.containsKey("siteKey") && p.optString("siteKey").isNotEmpty()) pm["siteKey"] = p.optString("siteKey")
                val r = runCatching { TvboxProxyRouter.proxyLocal(pm) }.getOrNull()
                if (r != null && r.size >= 2) {
                    val bytes = r[1] as? ByteArray
                    val b64 = if (bytes != null) Compat.b64Encode(bytes) else ""
                    JSONObject().put("ok", true).put("code", r[0] ?: 200).put("bodyBase64", b64).put("mime", (r.getOrNull(2)?.toString() ?: "text/html"))
                } else JSONObject().put("ok", false)
            }
```

### tvbox.cacheSite — TVBox 配置 · 接口 tvbox.cacheSite
- ID：`bridge.tvbox.cacheSite` ｜ 类型：`bridge` ｜ Bridge 方法：`tvbox.cacheSite`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"tvbox.cacheSite" -> return tvboxEngine.cacheSite(p) { ev ->
                runCatching { eventSink?.invoke("tvboxDownload", ev.toString()) }
            }
```

### tvbox.jsCall — TVBox 配置 · 接口 tvbox.jsCall
- ID：`bridge.tvbox.jsCall` ｜ 类型：`bridge` ｜ Bridge 方法：`tvbox.jsCall`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"tvbox.jsCall" -> return tvboxEngine.jsCall(p)
```

### tvbox.decodeConfig — TVBox 配置 · 接口 tvbox.decodeConfig
- ID：`bridge.tvbox.decodeConfig` ｜ 类型：`bridge` ｜ Bridge 方法：`tvbox.decodeConfig`
- 默认参数 / 调用参数：
```json
{
  "text": "",
  "config": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"tvbox.decodeConfig" -> {
                val raw = p.optString("text").ifBlank { p.optString("config") }
                val decoded = ConfigDecoder.decode(raw)
                JSONObject().put("text", decoded)
            }
```

### tvbox.parse — TVBox 配置 · 解析链接（tvbox.parse）
- ID：`bridge.tvbox.parse` ｜ 类型：`bridge` ｜ Bridge 方法：`tvbox.parse`
- 默认参数 / 调用参数：
```json
{
  "parses": []
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"tvbox.parse" -> {
                val parsArr = p.optJSONArray("parses")
                if (parsArr != null) {
                    val list = ArrayList<com.github.avbox.osc.bean.ParseBean>()
                    for (i in 0 until parsArr.length()) {
                        val o = parsArr.optJSONObject(i) ?: continue
                        val b = com.github.avbox.osc.bean.ParseBean()
                        b.name = if (o.isNull("name")) null else o.optString("name")
                        b.url = if (o.optString("url").isEmpty()) null else o.optString("url")
                        b.ext = if (o.optString("ext").isEmpty()) null else o.optString("ext")
                        b.type = o.optInt("type", 0)
                        b.isDefault = o.optBoolean("default", false)
                        list.add(b)
                    }
                    TvboxProxyRouter.globalParses = list
                }
                PlayResultSupport.parse(p)
            }
```

### tvbox.registerConfig — TVBox 配置 · 接口 tvbox.registerConfig
- ID：`bridge.tvbox.registerConfig` ｜ 类型：`bridge` ｜ Bridge 方法：`tvbox.registerConfig`
- 默认参数 / 调用参数：
```json
{
  "flags": [],
  "sites": [],
  "proxyPort": 0
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"tvbox.registerConfig" -> {
                val flagArr = p.optJSONArray("flags")
                val flags = ArrayList<String>()
                if (flagArr != null) for (i in 0 until flagArr.length()) flags.add(flagArr.optString(i))
                TvboxProxyRouter.globalFlags = flags
                val sitesArr = p.optJSONArray("sites")
                if (sitesArr != null) {
                    for (i in 0 until sitesArr.length()) {
                        val s = sitesArr.optJSONObject(i) ?: continue
                        val key = s.optString("key").ifEmpty { s.optString("api") }
                        TvboxProxyRouter.register(
                            TvboxProxyRouter.SiteInfo(
                                key = key, name = s.optString("name"), api = s.optString("api"),
                                ext = s.opt("ext")?.toString() ?: "", type = s.optInt("type", 3),
                                jar = s.optString("jar").ifBlank { s.optString("spider") }
                            )
                        )
                    }
                }
                val proxyPort = p.optInt("proxyPort", -1)
                if (proxyPort > 0) com.github.catvod.Proxy.set(proxyPort)
                val r = JSONObject().put("proxyUrl", LocalAddressHelper.get())
                return r
            }
```


## 核心后端 Bridge API（109 项）

### yg.wsInit — 核心后端 · 接口 yg.wsInit
- ID：`bridge.yg.wsInit` ｜ 类型：`bridge` ｜ Bridge 方法：`yg.wsInit`
- 默认参数 / 调用参数：
```json
{
  "taskId": "task_",
  "title": "untitled"
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"yg.wsInit" -> {
                val taskId = p.optString("taskId", "task_" + System.currentTimeMillis()).replace(Regex("[^A-Za-z0-9_-]"), "").take(24).ifBlank { "task" }
                val rawTitle = p.optString("title", "untitled")
                val safeTitle = rawTitle.replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "_").trim().take(24).ifBlank { "rule" }
                val folderName = "${taskId}_${safeTitle}"
                val root = ygWsRootDir(p)
                val dir = File(root, folderName)
                synchronized(ygWsLock) {
                    dir.mkdirs()
                    File(dir, "samples").mkdirs()
                    File(dir, "images").mkdirs()
                    File(dir, "history").mkdirs()
                    val readme = File(dir, "README.txt")
                    if (!readme.exists()) {
                        readme.writeText("优幕 · 源构工坊本地工作文件夹\n\n" +
                            "这个文件夹由源构工坊自动创建和管理（工作模式与豆包办公模式相同）。\n" +
                            "- requirement.md：你的原始需求与历次补充修改要求\n" +
                            "- main.js / manifest.json：AI 正在编写与实测的源/插件代码与清单\n" +
                            "- skeleton.js：官方契约参考骨架\n" +
                            "- notes.md：AI 记录的分析笔记与已确认接口规律\n" +
                            "- samples/：本地抓取的真实网页样本 HTML（未删减）与样本索引 index.json\n" +
                            "- images/：你上传/粘贴的参考图片\n" +
                            "- history/：每次实测前的历史代码快照（出错可回溯）\n" +
                            "- report.json：最近一次本地沙箱实测门禁报告\n" +
                            "- task.json：当前任务进度、Token 与用时统计\n" +
            
    // ...（其余实现见 Core.kt）
```

### yg.wsWrite — 核心后端 · 接口 yg.wsWrite
- ID：`bridge.yg.wsWrite` ｜ 类型：`bridge` ｜ Bridge 方法：`yg.wsWrite`
- 默认参数 / 调用参数：
```json
{
  "dir": "",
  "path": "",
  "append": false,
  "base64": "",
  "text": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"yg.wsWrite" -> {
                val f = ygWsSafeFile(p.optString("dir"), p.optString("path"))
                val append = p.optBoolean("append", false)
                synchronized(ygWsLock) {
                    if (append) {
                        f.parentFile?.mkdirs()
                        val bytes = if (p.has("base64") && p.optString("base64").isNotEmpty()) Compat.b64Decode(p.optString("base64"))
                            else p.optString("text", "").toByteArray(Charsets.UTF_8)
                        f.appendBytes(bytes)
                    } else {
                        val bytes = if (p.has("base64") && p.optString("base64").isNotEmpty()) Compat.b64Decode(p.optString("base64"))
                            else p.optString("text", "").toByteArray(Charsets.UTF_8)
                        ygWsAtomicWrite(f, bytes)
                    }
                }
                return JSONObject().put("ok", true).put("path", f.canonicalPath).put("size", f.length())
            }
```

### yg.wsRead — 核心后端 · 接口 yg.wsRead
- ID：`bridge.yg.wsRead` ｜ 类型：`bridge` ｜ Bridge 方法：`yg.wsRead`
- 默认参数 / 调用参数：
```json
{
  "dir": "",
  "path": "",
  "asBase64": false,
  "offset": 0,
  "length": 0
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"yg.wsRead" -> {
                val f = ygWsSafeFile(p.optString("dir"), p.optString("path"))
                if (!f.exists() || f.isDirectory) return JSONObject().put("ok", false).put("error", "文件不存在：" + p.optString("path")).put("text", "")
                if (p.optBoolean("asBase64", false)) {
                    val bytes = f.readBytes()
                    if (bytes.size > 6 * 1024 * 1024) return JSONObject().put("ok", false).put("error", "图片文件过大")
                    return JSONObject().put("ok", true).put("base64", Compat.b64Encode(bytes)).put("size", bytes.size)
                }
                val text = String(f.readBytes(), Charsets.UTF_8)
                val total = text.length
                val off = p.optInt("offset", 0).coerceIn(0, total)
                val len = p.optInt("length", 8000).coerceIn(1, 80000)
                val end = minOf(total, off + len)
                return JSONObject().put("ok", true).put("text", text.substring(off, end)).put("offset", off).put("totalChars", total).put("eof", end >= total).put("size", f.length())
            }
```

### yg.wsList — 核心后端 · 接口 yg.wsList
- ID：`bridge.yg.wsList` ｜ 类型：`bridge` ｜ Bridge 方法：`yg.wsList`
- 默认参数 / 调用参数：
```json
{
  "dir": "",
  "path": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"yg.wsList" -> {
                val base = ygWsSafeFile(p.optString("dir"), p.optString("path", ""))
                val arr = JSONArray()
                if (base.exists()) {
                    val baseCanon = base.canonicalPath
                    val list = ArrayList<File>()
                    fun walk(d: File, depth: Int) {
                        if (depth > 4 || list.size > 600) return
                        val ch = d.listFiles() ?: return
                        for (c in ch) {
                            if (list.size > 600) break
                            list.add(c)
                            if (c.isDirectory) walk(c, depth + 1)
                        }
                    }
                    if (base.isDirectory) walk(base, 0) else list.add(base)
                    list.sortBy { it.name }
                    for (c in list.sortedBy { it.canonicalPath }) {
                        val rel = c.canonicalPath.removePrefix(baseCanon).trimStart('\\', '/').replace('\\', '/')
                        arr.put(JSONObject().put("path", rel).put("size", if (c.isDirectory) 0 else c.length()).put("isDir", c.isDirectory).put("mtime", c.lastModified()))
                    }
                }
                return JSONObject().put("ok", true).put("files", arr)
            }
```

### yg.wsDelete — 核心后端 · 接口 yg.wsDelete
- ID：`bridge.yg.wsDelete` ｜ 类型：`bridge` ｜ Bridge 方法：`yg.wsDelete`
- 默认参数 / 调用参数：
```json
{
  "dir": "",
  "path": "",
  "deleteRoot": false
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"yg.wsDelete" -> {
                val f = ygWsSafeFile(p.optString("dir"), p.optString("path", ""))
                if (f.canonicalPath == File(p.optString("dir")).canonicalPath && !p.optBoolean("deleteRoot", false)) {
                    return JSONObject().put("ok", false).put("error", "拒绝删除整个工作区（未指定 deleteRoot）")
                }
                synchronized(ygWsLock) {
                    fun rm(x: File) { if (x.isDirectory) x.listFiles()?.forEach { rm(it) }; x.delete() }
                    if (f.exists()) rm(f)
                }
                return JSONObject().put("ok", true)
            }
```

### yg.wsOpen — 核心后端 · 接口 yg.wsOpen
- ID：`bridge.yg.wsOpen` ｜ 类型：`bridge` ｜ Bridge 方法：`yg.wsOpen`
- 默认参数 / 调用参数：
```json
{
  "dir": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"yg.wsOpen" -> {
                val dir = p.optString("dir")
                if (dir.isBlank() || !File(dir).exists()) return JSONObject().put("ok", false).put("error", "工作目录不存在")
                val canOpen = platformName != "android"
                if (canOpen) {
                    runCatching {
                        when (platformName) {
```

### windows — 核心后端 · 接口 windows
- ID：`bridge.windows` ｜ 类型：`bridge` ｜ Bridge 方法：`windows`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"windows" -> ProcessBuilder("explorer.exe", dir).start()
```

### macos — 核心后端 · 接口 macos
- ID：`bridge.macos` ｜ 类型：`bridge` ｜ Bridge 方法：`macos`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"macos" -> ProcessBuilder("open", dir).start()
```

### yg.http — 核心后端 · 代理发起 HTTP 请求（yg.http）
- ID：`bridge.yg.http` ｜ 类型：`bridge` ｜ Bridge 方法：`yg.http`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"yg.http" -> return ygHttpHandle(p)
```

### yg.renderPage — 核心后端 · 接口 yg.renderPage
- ID：`bridge.yg.renderPage` ｜ 类型：`bridge` ｜ Bridge 方法：`yg.renderPage`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"yg.renderPage" -> return WebRenderBridge.render(p)
```

### yg.httpProgress — 核心后端 · 接口 yg.httpProgress
- ID：`bridge.yg.httpProgress` ｜ 类型：`bridge` ｜ Bridge 方法：`yg.httpProgress`
- 默认参数 / 调用参数：
```json
{
  "cancelKey": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"yg.httpProgress" -> {
                val key = p.optString("cancelKey", "")
                val st = ygStreamStats[key]
                return JSONObject().put("chars", st?.optLong("chars", 0L) ?: 0L)
                    .put("bodyChars", st?.optLong("bodyChars", st?.optLong("chars", 0L) ?: 0L) ?: 0L)
                    .put("reasonChars", st?.optLong("reasonChars", 0L) ?: 0L)
                    .put("startedAt", st?.optLong("startedAt", 0L) ?: 0L)
                    .put("firstTokenMs", st?.optLong("firstTokenMs", -1L) ?: -1L)
                    .put("done", st?.optBoolean("done", false) ?: false)
            }
```

### yg.cancelHttp — 核心后端 · 接口 yg.cancelHttp
- ID：`bridge.yg.cancelHttp` ｜ 类型：`bridge` ｜ Bridge 方法：`yg.cancelHttp`
- 默认参数 / 调用参数：
```json
{
  "cancelKey": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"yg.cancelHttp" -> {
                val key = p.optString("cancelKey", "").trim()
                if (key.isNotBlank()) {
                    ygCancelledKeys.add(key)
                    synchronized(ygHttpLock) {
                        ygActiveCalls[key]?.forEach { runCatching { it.cancel() } }
                        ygActiveCalls.remove(key)
                    }
                    ygStreamStats.remove(key)
                    // 60 秒后清理取消标记，避免内存累积；同 key 若稍后重发由前端重新生成新 runKey 避免冲突
                    Thread({
                        try { Thread.sleep(60000L); ygCancelledKeys.remove(key) } catch (_: Throwable) {}
                    }, "yg-cancel-clean").apply { isDaemon = true; start() }
                }
                return JSONObject().put("cancelled", true)
            }
```

### yg.packZip — 核心后端 · 接口 yg.packZip
- ID：`bridge.yg.packZip` ｜ 类型：`bridge` ｜ Bridge 方法：`yg.packZip`
- 默认参数 / 调用参数：
```json
{
  "manifest": "",
  "ui": "",
  "main": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"yg.packZip" -> {
                val mfRaw = p.optString("manifest")
                val mfObj = runCatching { JSONObject(mfRaw) }.getOrDefault(JSONObject())
                val uiHtml = p.optString("ui", "")
                if (uiHtml.isNotBlank()) {
                    val cu = mfObj.optJSONObject("customUi") ?: JSONObject().put("enabled", true)
                    if (!cu.has("entry")) cu.put("entry", "ui/index.html")
                    cu.put("themeAdaptive", cu.optBoolean("themeAdaptive", true))
                    mfObj.put("customUi", cu)
                    val tagsArr = mfObj.optJSONArray("tags") ?: JSONArray()
                    val hasTag = (0 until tagsArr.length()).any { tagsArr.optString(it).replace(" ", "") == "UI布局" }
                    if (!hasTag) tagsArr.put("UI 布局")
                    mfObj.put("tags", tagsArr)
                }
                val mf = if (mfObj.length() > 0) mfObj.toString() else mfRaw
                val mj = p.optString("main")
                val bos = java.io.ByteArrayOutputStream()
                java.util.zip.ZipOutputStream(bos).use { z ->
                    z.putNextEntry(java.util.zip.ZipEntry("manifest.json")); z.write(mf.toByteArray(Charsets.UTF_8)); z.closeEntry()
                    z.putNextEntry(java.util.zip.ZipEntry("main.js")); z.write(mj.toByteArray(Charsets.UTF_8)); z.closeEntry()
                    if (uiHtml.isNotBlank()) {
                        z.putNextEntry(java.util.zip.ZipEntry("ui/index.html")); z.write(uiHtml.toByteArray(Charsets.UTF_8)); z.closeEntry()
                    }
  
    // ...（其余实现见 Core.kt）
```

### yg.tasksSave — 核心后端 · 接口 yg.tasksSave
- ID：`bridge.yg.tasksSave` ｜ 类型：`bridge` ｜ Bridge 方法：`yg.tasksSave`
- 默认参数 / 调用参数：
```json
{
  "tasks": [],
  "images": {}
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"yg.tasksSave" -> {
                val arr = p.optJSONArray("tasks") ?: JSONArray()
                val imgs = p.optJSONObject("images") ?: JSONObject()
                val rootJ = JSONObject().put("version", 2).put("savedAt", System.currentTimeMillis()).put("tasks", arr).put("images", imgs)
                synchronized(ygTasksLock) { store.saveObj("yg_tasks.json", rootJ) }
                return JSONObject().put("ok", true).put("count", arr.length())
            }
```

### yg.tasksLoad — 核心后端 · 接口 yg.tasksLoad
- ID：`bridge.yg.tasksLoad` ｜ 类型：`bridge` ｜ Bridge 方法：`yg.tasksLoad`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"yg.tasksLoad" -> {
                val o = synchronized(ygTasksLock) { store.obj("yg_tasks.json") }
                return JSONObject().put("tasks", o.optJSONArray("tasks") ?: JSONArray())
                    .put("images", o.optJSONObject("images") ?: JSONObject())
                    .put("savedAt", o.optLong("savedAt", 0L))
            }
```

### yg.testModule — 核心后端 · 接口 yg.testModule
- ID：`bridge.yg.testModule` ｜ 类型：`bridge` ｜ Bridge 方法：`yg.testModule`
- 默认参数 / 调用参数：
```json
{
  "id": "",
  "fn": "",
  "args": []
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"yg.testModule" -> {
                val id = p.optString("id")
                val fn = p.optString("fn")
                val args = p.optJSONArray("args") ?: JSONArray()
                val raw = runtime.call(id, fn, args)
                return JSONObject().put("resultJson", raw)
            }
```

### watch.start — 核心后端 · 启动（watch.start）
- ID：`bridge.watch.start` ｜ 类型：`bridge` ｜ Bridge 方法：`watch.start`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"watch.start" -> return watch.start()
```

### watch.poll — 核心后端 · 接口 watch.poll
- ID：`bridge.watch.poll` ｜ 类型：`bridge` ｜ Bridge 方法：`watch.poll`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"watch.poll" -> return watch.watchPoll()
```

### watch.discover — 核心后端 · 接口 watch.discover
- ID：`bridge.watch.discover` ｜ 类型：`bridge` ｜ Bridge 方法：`watch.discover`
- 默认参数 / 调用参数：
```json
{
  "ip": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"watch.discover" -> return watch.discover(p.optString("ip"))
```

### watch.connect — 核心后端 · 接口 watch.connect
- ID：`bridge.watch.connect` ｜ 类型：`bridge` ｜ Bridge 方法：`watch.connect`
- 默认参数 / 调用参数：
```json
{
  "peer": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"watch.connect" -> return watch.send(JSONObject().put("peer",p.getString("peer")).put("kind","watch"))
```

### watch.confirm — 核心后端 · 接口 watch.confirm
- ID：`bridge.watch.confirm` ｜ 类型：`bridge` ｜ Bridge 方法：`watch.confirm`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"watch.confirm" -> return watch.confirm(p)
```

### watch.publish — 核心后端 · 接口 watch.publish
- ID：`bridge.watch.publish` ｜ 类型：`bridge` ｜ Bridge 方法：`watch.publish`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"watch.publish" -> return watch.watchPublish(p)
```

### watch.media — 核心后端 · 接口 watch.media
- ID：`bridge.watch.media` ｜ 类型：`bridge` ｜ Bridge 方法：`watch.media`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"watch.media" -> return watch.watchMedia(p)
```

### watch.releaseMedia — 核心后端 · 接口 watch.releaseMedia
- ID：`bridge.watch.releaseMedia` ｜ 类型：`bridge` ｜ Bridge 方法：`watch.releaseMedia`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"watch.releaseMedia" -> {watch.releaseMedia();return true}
```

### watch.stop — 核心后端 · 停止（watch.stop）
- ID：`bridge.watch.stop` ｜ 类型：`bridge` ｜ Bridge 方法：`watch.stop`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"watch.stop" -> {watch.close();return true}
```

### data.export — 核心后端 · 导出（data.export）
- ID：`bridge.data.export` ｜ 类型：`bridge` ｜ Bridge 方法：`data.export`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"data.export" -> return store.exportViewingData()
```

### data.backup — 核心后端 · 接口 data.backup
- ID：`bridge.data.backup` ｜ 类型：`bridge` ｜ Bridge 方法：`data.backup`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"data.backup" -> return store.backupViewingData()
```

### data.backups — 核心后端 · 接口 data.backups
- ID：`bridge.data.backups` ｜ 类型：`bridge` ｜ Bridge 方法：`data.backups`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"data.backups" -> return store.listViewingBackups()
```

### data.readBackup — 核心后端 · 接口 data.readBackup
- ID：`bridge.data.readBackup` ｜ 类型：`bridge` ｜ Bridge 方法：`data.readBackup`
- 默认参数 / 调用参数：
```json
{
  "name": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"data.readBackup" -> return store.readViewingBackup(p.getString("name"))
```

### data.import — 核心后端 · 导入（data.import）
- ID：`bridge.data.import` ｜ 类型：`bridge` ｜ Bridge 方法：`data.import`
- 默认参数 / 调用参数：
```json
{
  "text": "",
  "replace": false
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"data.import" -> return store.importViewingData(p.getString("text"),p.optBoolean("replace"))
```

### data.fetch — 核心后端 · 接口 data.fetch
- ID：`bridge.data.fetch` ｜ 类型：`bridge` ｜ Bridge 方法：`data.fetch`
- 默认参数 / 调用参数：
```json
{
  "url": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"data.fetch" -> return AppTransfer.fetch(p.getString("url"))
```

### data.upload — 核心后端 · 接口 data.upload
- ID：`bridge.data.upload` ｜ 类型：`bridge` ｜ Bridge 方法：`data.upload`
- 默认参数 / 调用参数：
```json
{
  "url": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"data.upload" -> return AppTransfer.upload(p.getString("url"),store.exportViewingData().toString(2))
```

### noticeImage.read — 核心后端 · 读取内容（noticeImage.read）
- ID：`bridge.noticeImage.read` ｜ 类型：`bridge` ｜ Bridge 方法：`noticeImage.read`
- 默认参数 / 调用参数：
```json
{
  "slot": 0,
  "url": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"noticeImage.read" -> return JSONObject().put("png",noticeImages.read(p.getInt("slot"),p.getString("url")) ?: JSONObject.NULL)
```

### noticeImage.write — 核心后端 · 写入内容（noticeImage.write）
- ID：`bridge.noticeImage.write` ｜ 类型：`bridge` ｜ Bridge 方法：`noticeImage.write`
- 默认参数 / 调用参数：
```json
{
  "slot": 0,
  "url": "",
  "png": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"noticeImage.write" -> return noticeImages.write(p.getInt("slot"),p.getString("url"),p.getString("png"))
```

### cast.discover — 核心后端 · 接口 cast.discover
- ID：`bridge.cast.discover` ｜ 类型：`bridge` ｜ Bridge 方法：`cast.discover`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"cast.discover" -> return dlna.discover()
```

### cast.load — 核心后端 · 接口 cast.load
- ID：`bridge.cast.load` ｜ 类型：`bridge` ｜ Bridge 方法：`cast.load`
- 默认参数 / 调用参数：
```json
{
  "cacheId": "",
  "relay": false,
  "media": {}
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"cast.load" -> {
                if(p.optString("cacheId").isNotBlank()) {
                    val cached=downloads.play(p.getString("cacheId"))
                    p.put("localProxyUrl",cached.getString("url")).put("hls",cached.getBoolean("hls"))
                } else if(p.optBoolean("relay")) {
                    val media=p.optJSONObject("media")?:error("缺少投屏媒体信息")
                    require(!media.has("cencKey")&&!media.has("hlsKey")){"电视不支持该媒体保护协议"}
                    val headers=HashMap<String,String>()
                    media.optJSONObject("headers")?.let{h->for(k in h.keys())headers[k]=h.optString(k)}
                    val prepared=proxy.prepare(media.getString("url"),media.optString("referer"),headers,media.optString("playlist").takeIf{it.isNotBlank()},media.optBoolean("hls"))
                    p.put("localProxyUrl",prepared.getString("url")).put("hls",prepared.getBoolean("hls"))
                }else p.remove("localProxyUrl")
                return dlna.load(p)
            }
```

### cast.status — 核心后端 · 查询状态（cast.status）
- ID：`bridge.cast.status` ｜ 类型：`bridge` ｜ Bridge 方法：`cast.status`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"cast.status" -> return dlna.status()
```

### cast.command — 核心后端 · 接口 cast.command
- ID：`bridge.cast.command` ｜ 类型：`bridge` ｜ Bridge 方法：`cast.command`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"cast.command" -> return dlna.command(p)
```

### mcache.list — 核心后端 · 获取列表（mcache.list）
- ID：`bridge.mcache.list` ｜ 类型：`bridge` ｜ Bridge 方法：`mcache.list`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"mcache.list" -> return mediaCache.list()
```

### mcache.add — 核心后端 · 新增条目（mcache.add）
- ID：`bridge.mcache.add` ｜ 类型：`bridge` ｜ Bridge 方法：`mcache.add`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"mcache.add" -> return mediaCache.add(p)
```

### mcache.action — 核心后端 · 接口 mcache.action
- ID：`bridge.mcache.action` ｜ 类型：`bridge` ｜ Bridge 方法：`mcache.action`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"mcache.action" -> return mediaCache.action(p)
```

### mcache.novelChapter — 核心后端 · 接口 mcache.novelChapter
- ID：`bridge.mcache.novelChapter` ｜ 类型：`bridge` ｜ Bridge 方法：`mcache.novelChapter`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"mcache.novelChapter" -> return mediaCache.novelChapter(p)
```

### mcache.comicPages — 核心后端 · 接口 mcache.comicPages
- ID：`bridge.mcache.comicPages` ｜ 类型：`bridge` ｜ Bridge 方法：`mcache.comicPages`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"mcache.comicPages" -> return mediaCache.comicPages(p)
```

### mcache.matchStatus — 核心后端 · 接口 mcache.matchStatus
- ID：`bridge.mcache.matchStatus` ｜ 类型：`bridge` ｜ Bridge 方法：`mcache.matchStatus`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"mcache.matchStatus" -> return mediaCache.matchStatus(p)
```

### home.snapshot.get — 核心后端 · 读取（home.snapshot.get）
- ID：`bridge.home.snapshot.get` ｜ 类型：`bridge` ｜ Bridge 方法：`home.snapshot.get`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"home.snapshot.get" -> return store.obj("home-snapshot.json")
```

### home.snapshot.save — 核心后端 · 保存（home.snapshot.save）
- ID：`bridge.home.snapshot.save` ｜ 类型：`bridge` ｜ Bridge 方法：`home.snapshot.save`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"home.snapshot.save" -> { val data=p.getJSONObject("snapshot");require(data.toString().toByteArray(Charsets.UTF_8).size<=2*1024*1024);store.saveObj("home-snapshot.json",data);return true }
```

### liveSources.list — 核心后端 · 获取列表（liveSources.list）
- ID：`bridge.liveSources.list` ｜ 类型：`bridge` ｜ Bridge 方法：`liveSources.list`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"liveSources.list" -> return liveSources.list()
```

### liveSources.save — 核心后端 · 保存（liveSources.save）
- ID：`bridge.liveSources.save` ｜ 类型：`bridge` ｜ Bridge 方法：`liveSources.save`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"liveSources.save" -> return liveSources.save(p)
```

### liveSources.delete — 核心后端 · 删除（liveSources.delete）
- ID：`bridge.liveSources.delete` ｜ 类型：`bridge` ｜ Bridge 方法：`liveSources.delete`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"liveSources.delete" -> return liveSources.delete(p.getJSONArray("ids").let{a->(0 until a.length()).map{a.getString(it)}.toSet()})
```

### liveSources.import — 核心后端 · 导入（liveSources.import）
- ID：`bridge.liveSources.import` ｜ 类型：`bridge` ｜ Bridge 方法：`liveSources.import`
- 默认参数 / 调用参数：
```json
{
  "text": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"liveSources.import" -> return liveSources.importText(p.getString("text"))
```

### liveSources.importZip — 核心后端 · 接口 liveSources.importZip
- ID：`bridge.liveSources.importZip` ｜ 类型：`bridge` ｜ Bridge 方法：`liveSources.importZip`
- 默认参数 / 调用参数：
```json
{
  "base64": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"liveSources.importZip" -> return liveSources.importZip(Compat.b64Decode(p.getString("base64")))
```

### liveSources.export — 核心后端 · 导出（liveSources.export）
- ID：`bridge.liveSources.export` ｜ 类型：`bridge` ｜ Bridge 方法：`liveSources.export`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"liveSources.export" -> return liveSources.export(p.getJSONArray("ids").let{a->(0 until a.length()).map{a.getString(it)}.toSet()})
```

### category.filters — 核心后端 · 接口 category.filters
- ID：`bridge.category.filters` ｜ 类型：`bridge` ｜ Bridge 方法：`category.filters`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"category.filters" -> return CategoryCatalog.filters()
```

### category.list — 核心后端 · 获取列表（category.list）
- ID：`bridge.category.list` ｜ 类型：`bridge` ｜ Bridge 方法：`category.list`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"category.list" -> return CategoryCatalog.list(p)
```

### index.list — 核心后端 · 获取列表（index.list）
- ID：`bridge.index.list` ｜ 类型：`bridge` ｜ Bridge 方法：`index.list`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"index.list" -> return modules.indexWithState(true)
```

### pluginCustomUi.status — 插件自定义界面 · 查询状态（pluginCustomUi.status）
- ID：`bridge.pluginCustomUi.status` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCustomUi.status`
- 默认参数 / 调用参数：
```json
{
  "id": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCustomUi.status" -> {
                val directId = p.optString("id").trim()
                val mid = if (directId.isNotEmpty()) directId else customUiModuleId(p)
                val info = customUiInfoFor(mid, true) ?: JSONObject().put("enabled", false)
                info.put("currentSource", store.settings().optString("currentSource"))
                info.put("activeModuleId", store.settings().optString("activePluginId"))
                return info
            }
```

### pluginCustomUi.info — 插件自定义界面 · 获取信息（pluginCustomUi.info）
- ID：`bridge.pluginCustomUi.info` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCustomUi.info`
- 默认参数 / 调用参数：
```json
{
  "id": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCustomUi.info" -> { val did = p.optString("id").trim(); return customUiInfoFor(if (did.isNotEmpty()) did else customUiModuleId(p), true) ?: JSONObject().put("enabled", false) }
```

### pluginCustomUi.html — 插件自定义界面 · 接口 pluginCustomUi.html
- ID：`bridge.pluginCustomUi.html` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCustomUi.html`
- 默认参数 / 调用参数：
```json
{
  "page": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCustomUi.html" -> {
                val mid = customUiModuleId(p)
                val info = customUiInfoFor(mid, true) ?: throw IllegalStateException("该插件没有自定义 UI 布局")
                val dir = PluginUiSupport.moduleDir(store, mid) ?: throw IllegalStateException("插件目录不存在")
                val entry = info.optString("entry", "ui/index.html")
                val reqPage = p.optString("page").trim()
                val rel = if (reqPage.isNotEmpty()) reqPage else entry
                val html = PluginUiSupport.readHtmlInline(dir, rel)
                return JSONObject().put("html", html).put("entry", rel).put("moduleId", mid).put("title", info.optString("title"))
            }
```

### pluginCustomUi.call — 插件自定义界面 · 接口 pluginCustomUi.call
- ID：`bridge.pluginCustomUi.call` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCustomUi.call`
- 默认参数 / 调用参数：
```json
{
  "id": "",
  "fn": "",
  "args": []
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCustomUi.call" -> {
                val mid = p.optString("id").trim().ifEmpty { customUiModuleId(p) }
                customUiInfoFor(mid, true) ?: throw IllegalStateException("该插件没有自定义 UI 布局")
                val fn = p.optString("fn").trim()
                require(Regex("^[A-Za-z_$][A-Za-z0-9_$]{0,48}$").matches(fn)) { "非法的插件函数名" }
                val args = p.optJSONArray("args") ?: JSONArray()
                return runtime.callResult(mid, fn, args, emptySet(), true)
            }
```

### pluginCustomUi.asset — 插件自定义界面 · 接口 pluginCustomUi.asset
- ID：`bridge.pluginCustomUi.asset` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCustomUi.asset`
- 默认参数 / 调用参数：
```json
{
  "id": "",
  "path": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCustomUi.asset" -> {
                val mid = p.optString("id").trim().ifEmpty { customUiModuleId(p) }
                val dir = PluginUiSupport.moduleDir(store, mid) ?: throw IllegalStateException("插件目录不存在")
                return PluginUiSupport.readAssetDataUri(dir, p.optString("path")) ?: JSONObject().put("error", "资源不存在")
            }
```

### pluginCustomUi.proxyImg — 插件自定义界面 · 接口 pluginCustomUi.proxyImg
- ID：`bridge.pluginCustomUi.proxyImg` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCustomUi.proxyImg`
- 默认参数 / 调用参数：
```json
{
  "url": "",
  "referer": "",
  "headers": {}
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCustomUi.proxyImg" -> {
                val u = p.optString("url").trim()
                val ref = p.optString("referer").trim().ifEmpty { null }
                val hs = HashMap<String, String>()
                p.optJSONObject("headers")?.let { jo -> for (k in jo.keys()) hs[k] = jo.optString(k) }
                return proxy.urlFor(u, ref, hs) + "&img=1"
            }
```

### pluginCustomUi.check — 插件自定义界面 · 检查更新（pluginCustomUi.check）
- ID：`bridge.pluginCustomUi.check` ｜ 类型：`bridge` ｜ Bridge 方法：`pluginCustomUi.check`
- 默认参数 / 调用参数：
```json
{
  "id": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"pluginCustomUi.check" -> {
                val mid = p.optString("id").trim()
                val mf = modules.manifest(mid) ?: return JSONObject().put("ok", false).put("error", "临时模块不存在")
                val cu = mf.optJSONObject("customUi") ?: JSONObject()
                val info = customUiInfoFor(mid)
                if (!PluginUiSupport.hasCustomUiEnabled(mf) || info == null) return JSONObject().put("ok", false).put("error", "manifest 未声明 customUi（或缺少「UI 布局」标识）或模块内缺少 ui/index.html 自定义 UI 文件")
                if (!cu.optBoolean("enabled", true)) return JSONObject().put("ok", false).put("error", "manifest.customUi.enabled 被设为 false，请启用自定义 UI")
                val dir = PluginUiSupport.moduleDir(store, mid)
                val html = if (dir != null) PluginUiSupport.readHtmlInline(dir, info.optString("entry")) else ""
                if (html.length < 1500 || (!html.contains("<div") && !html.contains("<section") && !html.contains("<main"))) {
                    return JSONObject().put("ok", false).put("error", "自定义 UI HTML 内容过于简陋或不完整（仅 " + html.length + " 字符），请编写完整精美的页面布局与交互脚本")
                }
                if (cu.optString("type").isBlank() && cu.optString("bizType").isBlank()) {
                    return JSONObject().put("ok", false).put("error", "manifest.customUi 缺少类型声明 type（如 \"视频\"/\"音乐\"/\"漫画\"/\"小说\" 或其他自定义类型）")
                }
                return JSONObject().put("ok", true).put("entry", info.optString("entry")).put("size", html.length).put("contentType", info.optString("contentType")).put("bizType", info.optString("bizType"))
            }
```

### kernels.list — 核心后端 · 获取列表（kernels.list）
- ID：`bridge.kernels.list` ｜ 类型：`bridge` ｜ Bridge 方法：`kernels.list`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"kernels.list" -> return kernels?.list() ?: JSONArray()
```

### kernels.status — 核心后端 · 查询状态（kernels.status）
- ID：`bridge.kernels.status` ｜ 类型：`bridge` ｜ Bridge 方法：`kernels.status`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"kernels.status" -> return kernels?.status() ?: JSONObject()
```

### kernels.install — 核心后端 · 安装（kernels.install）
- ID：`bridge.kernels.install` ｜ 类型：`bridge` ｜ Bridge 方法：`kernels.install`
- 默认参数 / 调用参数：
```json
{
  "trusted": false,
  "id": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"kernels.install" -> { require(p.optBoolean("trusted")){"请确认信任下载源"};return (kernels?:error("仅 Windows 支持")).install(p.getString("id")) }
```

### kernels.url — 核心后端 · 接口 kernels.url
- ID：`bridge.kernels.url` ｜ 类型：`bridge` ｜ Bridge 方法：`kernels.url`
- 默认参数 / 调用参数：
```json
{
  "id": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"kernels.url" -> return (kernels?:error("仅 Windows 支持")).url(p.getString("id"))
```

### fav.list — 核心后端 · 获取列表（fav.list）
- ID：`bridge.fav.list` ｜ 类型：`bridge` ｜ Bridge 方法：`fav.list`
- 默认参数 / 调用参数：
```json
{
  "query": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"fav.list" -> return store.list("favorites.json", p.optString("query"))
```

### fav.add — 核心后端 · 新增条目（fav.add）
- ID：`bridge.fav.add` ｜ 类型：`bridge` ｜ Bridge 方法：`fav.add`
- 默认参数 / 调用参数：
```json
{
  "item": {}
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"fav.add" -> {
                val item = p.optJSONObject("item") ?: JSONObject()
                item.put("addedAt", System.currentTimeMillis())
                stampBizType(item)
                store.upsert("favorites.json", item, "dramaId", true)
                return true
            }
```

### fav.remove — 核心后端 · 移除（fav.remove）
- ID：`bridge.fav.remove` ｜ 类型：`bridge` ｜ Bridge 方法：`fav.remove`
- 默认参数 / 调用参数：
```json
{
  "ids": []
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"fav.remove" -> { store.remove("favorites.json", p.optJSONArray("ids") ?: JSONArray(), "dramaId"); return true }
```

### fav.clear — 核心后端 · 清除记录（fav.clear）
- ID：`bridge.fav.clear` ｜ 类型：`bridge` ｜ Bridge 方法：`fav.clear`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"fav.clear" -> { store.clear("favorites.json"); return true }
```

### fav.reorder — 核心后端 · 接口 fav.reorder
- ID：`bridge.fav.reorder` ｜ 类型：`bridge` ｜ Bridge 方法：`fav.reorder`
- 默认参数 / 调用参数：
```json
{
  "ids": []
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"fav.reorder" -> { store.reorder("favorites.json", p.optJSONArray("ids") ?: JSONArray(), "dramaId"); return true }
```

### fav.contains — 核心后端 · 接口 fav.contains
- ID：`bridge.fav.contains` ｜ 类型：`bridge` ｜ Bridge 方法：`fav.contains`
- 默认参数 / 调用参数：
```json
{
  "dramaId": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"fav.contains" -> return store.contains("favorites.json", p.optString("dramaId"), "dramaId")
```

### progress.get — 核心后端 · 读取（progress.get）
- ID：`bridge.progress.get` ｜ 类型：`bridge` ｜ Bridge 方法：`progress.get`
- 默认参数 / 调用参数：
```json
{
  "key": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"progress.get" -> return store.progressGet(p.optString("key"))
```

### progress.set — 核心后端 · 设置（progress.set）
- ID：`bridge.progress.set` ｜ 类型：`bridge` ｜ Bridge 方法：`progress.set`
- 默认参数 / 调用参数：
```json
{
  "key": "",
  "value": {}
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"progress.set" -> {
                store.progressSet(p.optString("key"), p.optJSONObject("value") ?: JSONObject())
                return true
            }
```

### progress.all — 核心后端 · 获取全部（progress.all）
- ID：`bridge.progress.all` ｜ 类型：`bridge` ｜ Bridge 方法：`progress.all`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"progress.all" -> return store.progressAll()
```

### searchHistory.list — 核心后端 · 获取列表（searchHistory.list）
- ID：`bridge.searchHistory.list` ｜ 类型：`bridge` ｜ Bridge 方法：`searchHistory.list`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"searchHistory.list" -> return store.searchHistory()
```

### searchHistory.add — 核心后端 · 新增条目（searchHistory.add）
- ID：`bridge.searchHistory.add` ｜ 类型：`bridge` ｜ Bridge 方法：`searchHistory.add`
- 默认参数 / 调用参数：
```json
{
  "query": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"searchHistory.add" -> { store.addSearchHistory(p.optString("query")); return true }
```

### searchHistory.remove — 核心后端 · 移除（searchHistory.remove）
- ID：`bridge.searchHistory.remove` ｜ 类型：`bridge` ｜ Bridge 方法：`searchHistory.remove`
- 默认参数 / 调用参数：
```json
{
  "query": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"searchHistory.remove" -> { store.removeSearchHistory(p.optString("query")); return true }
```

### searchHistory.clear — 核心后端 · 清除记录（searchHistory.clear）
- ID：`bridge.searchHistory.clear` ｜ 类型：`bridge` ｜ Bridge 方法：`searchHistory.clear`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"searchHistory.clear" -> { store.clearSearchHistory(); return true }
```

### logvar.settings — 核心后端 · 接口 logvar.settings
- ID：`bridge.logvar.settings` ｜ 类型：`bridge` ｜ Bridge 方法：`logvar.settings`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logvar.settings" -> return logvar.settings()
```

### logvar.configure — 核心后端 · 接口 logvar.configure
- ID：`bridge.logvar.configure` ｜ 类型：`bridge` ｜ Bridge 方法：`logvar.configure`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logvar.configure" -> return logvar.configure(p)
```

### logvar.status — 核心后端 · 查询状态（logvar.status）
- ID：`bridge.logvar.status` ｜ 类型：`bridge` ｜ Bridge 方法：`logvar.status`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logvar.status" -> return logvar.status()
```

### logvar.download — 核心后端 · 下载资源（logvar.download）
- ID：`bridge.logvar.download` ｜ 类型：`bridge` ｜ Bridge 方法：`logvar.download`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logvar.download" -> return logvar.download()
```

### logvar.importZip — 核心后端 · 接口 logvar.importZip
- ID：`bridge.logvar.importZip` ｜ 类型：`bridge` ｜ Bridge 方法：`logvar.importZip`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logvar.importZip" -> return logvar.importZip(p)
```

### logvar.importChunk — 核心后端 · 接口 logvar.importChunk
- ID：`bridge.logvar.importChunk` ｜ 类型：`bridge` ｜ Bridge 方法：`logvar.importChunk`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logvar.importChunk" -> return logvar.importChunk(p)
```

### logvar.importUrl — 核心后端 · 接口 logvar.importUrl
- ID：`bridge.logvar.importUrl` ｜ 类型：`bridge` ｜ Bridge 方法：`logvar.importUrl`
- 默认参数 / 调用参数：
```json
{
  "url": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logvar.importUrl" -> return logvar.importUrl(p.optString("url"))
```

### logvar.cancel — 核心后端 · 取消任务（logvar.cancel）
- ID：`bridge.logvar.cancel` ｜ 类型：`bridge` ｜ Bridge 方法：`logvar.cancel`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logvar.cancel" -> return logvar.cancel()
```

### logvar.start — 核心后端 · 启动（logvar.start）
- ID：`bridge.logvar.start` ｜ 类型：`bridge` ｜ Bridge 方法：`logvar.start`
- 默认参数 / 调用参数：
```json
{
  "force": false
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logvar.start" -> return logvar.ensureStarted(p.optBoolean("force"))
```

### logvar.stop — 核心后端 · 停止（logvar.stop）
- ID：`bridge.logvar.stop` ｜ 类型：`bridge` ｜ Bridge 方法：`logvar.stop`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logvar.stop" -> return logvar.stop()
```

### logvar.search — 核心后端 · 搜索内容（logvar.search）
- ID：`bridge.logvar.search` ｜ 类型：`bridge` ｜ Bridge 方法：`logvar.search`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logvar.search" -> return logvar.search(p)
```

### logvar.episodes — 核心后端 · 接口 logvar.episodes
- ID：`bridge.logvar.episodes` ｜ 类型：`bridge` ｜ Bridge 方法：`logvar.episodes`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logvar.episodes" -> return logvar.episodes(p)
```

### logvar.comments — 核心后端 · 接口 logvar.comments
- ID：`bridge.logvar.comments` ｜ 类型：`bridge` ｜ Bridge 方法：`logvar.comments`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logvar.comments" -> return logvar.comments(p)
```

### logvar.episodeStats — 核心后端 · 接口 logvar.episodeStats
- ID：`bridge.logvar.episodeStats` ｜ 类型：`bridge` ｜ Bridge 方法：`logvar.episodeStats`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logvar.episodeStats" -> return logvar.episodeStats(p)
```

### logvar.match — 核心后端 · 接口 logvar.match
- ID：`bridge.logvar.match` ｜ 类型：`bridge` ｜ Bridge 方法：`logvar.match`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logvar.match" -> return logvar.match(p)
```

### cloudBackup.status — 核心后端 · 查询状态（cloudBackup.status）
- ID：`bridge.cloudBackup.status` ｜ 类型：`bridge` ｜ Bridge 方法：`cloudBackup.status`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"cloudBackup.status" -> return cloudBackup.status()
```

### cloudBackup.login — 核心后端 · 登录（cloudBackup.login）
- ID：`bridge.cloudBackup.login` ｜ 类型：`bridge` ｜ Bridge 方法：`cloudBackup.login`
- 默认参数 / 调用参数：
```json
{
  "username": "",
  "password": "",
  "captcha": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"cloudBackup.login" -> return cloudBackup.login(p.optString("username"), p.optString("password"), p.optString("captcha"))
```

### cloudBackup.loginByCookie — 核心后端 · 接口 cloudBackup.loginByCookie
- ID：`bridge.cloudBackup.loginByCookie` ｜ 类型：`bridge` ｜ Bridge 方法：`cloudBackup.loginByCookie`
- 默认参数 / 调用参数：
```json
{
  "cookie": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"cloudBackup.loginByCookie" -> return cloudBackup.loginByCookie(p.optString("cookie"))
```

### cloudBackup.logout — 核心后端 · 退出登录（cloudBackup.logout）
- ID：`bridge.cloudBackup.logout` ｜ 类型：`bridge` ｜ Bridge 方法：`cloudBackup.logout`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"cloudBackup.logout" -> return cloudBackup.logout()
```

### cloudBackup.list — 核心后端 · 获取列表（cloudBackup.list）
- ID：`bridge.cloudBackup.list` ｜ 类型：`bridge` ｜ Bridge 方法：`cloudBackup.list`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"cloudBackup.list" -> return cloudBackup.list()
```

### cloudBackup.backup — 核心后端 · 接口 cloudBackup.backup
- ID：`bridge.cloudBackup.backup` ｜ 类型：`bridge` ｜ Bridge 方法：`cloudBackup.backup`
- 默认参数 / 调用参数：
```json
{
  "selected": {},
  "overwrite": true
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"cloudBackup.backup" -> return cloudBackup.backup(p.optJSONObject("selected") ?: JSONObject(), p.optBoolean("overwrite", true))
```

### cloudBackup.restore — 核心后端 · 接口 cloudBackup.restore
- ID：`bridge.cloudBackup.restore` ｜ 类型：`bridge` ｜ Bridge 方法：`cloudBackup.restore`
- 默认参数 / 调用参数：
```json
{
  "fileId": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"cloudBackup.restore" -> return cloudBackup.restore(p.optString("fileId").takeIf { it.isNotBlank() })
```

### cloudBackup.delete — 核心后端 · 删除（cloudBackup.delete）
- ID：`bridge.cloudBackup.delete` ｜ 类型：`bridge` ｜ Bridge 方法：`cloudBackup.delete`
- 默认参数 / 调用参数：
```json
{
  "fileId": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"cloudBackup.delete" -> return cloudBackup.delete(p.optString("fileId").takeIf { it.isNotBlank() })
```

### cloudBackup.setAuto — 核心后端 · 接口 cloudBackup.setAuto
- ID：`bridge.cloudBackup.setAuto` ｜ 类型：`bridge` ｜ Bridge 方法：`cloudBackup.setAuto`
- 默认参数 / 调用参数：
```json
{
  "enabled": false
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"cloudBackup.setAuto" -> return cloudBackup.setAuto(p.optBoolean("enabled", false))
```

### cloudBackup.autoBackup — 核心后端 · 接口 cloudBackup.autoBackup
- ID：`bridge.cloudBackup.autoBackup` ｜ 类型：`bridge` ｜ Bridge 方法：`cloudBackup.autoBackup`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"cloudBackup.autoBackup" -> return cloudBackup.autoBackup()
```

### web.sniff — 核心后端 · 接口 web.sniff
- ID：`bridge.web.sniff` ｜ 类型：`bridge` ｜ Bridge 方法：`web.sniff`
- 默认参数 / 调用参数：
```json
{
  "headers": {},
  "url": "",
  "timeoutMs": 0
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"web.sniff" -> {
                val sniffer = webSniffer ?: throw IllegalStateException("当前平台不支持网页嗅探")
                val headers = HashMap<String, String>()
                p.optJSONObject("headers")?.let { hs -> for (k in hs.keys()) headers[k] = hs.optString(k) }
                val res = sniffer(p.optString("url"), headers, p.optLong("timeoutMs", 15000))
                return res ?: JSONObject()
            }
```

### logs.list — 核心后端 · 获取列表（logs.list）
- ID：`bridge.logs.list` ｜ 类型：`bridge` ｜ Bridge 方法：`logs.list`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logs.list" -> return AppLogs.list(store.dir, platformName)
```

### logs.read — 核心后端 · 读取内容（logs.read）
- ID：`bridge.logs.read` ｜ 类型：`bridge` ｜ Bridge 方法：`logs.read`
- 默认参数 / 调用参数：
```json
{
  "id": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logs.read" -> return AppLogs.read(store.dir, platformName, p.optString("id"))
```

### logs.clear — 核心后端 · 清除记录（logs.clear）
- ID：`bridge.logs.clear` ｜ 类型：`bridge` ｜ Bridge 方法：`logs.clear`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logs.clear" -> return AppLogs.clear(store.dir, platformName)
```

### logs.append — 核心后端 · 接口 logs.append
- ID：`bridge.logs.append` ｜ 类型：`bridge` ｜ Bridge 方法：`logs.append`
- 默认参数 / 调用参数：
```json
{
  "file": "app.log",
  "text": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"logs.append" -> { AppLogs.append(store.dir, platformName, p.optString("file", "app.log"), p.optString("text")); return true }
```


## 平台设备 Bridge API（41 项）

### device.brightness — 平台设备 · 接口 device.brightness
- ID：`bridge.device.brightness` ｜ 类型：`bridge` ｜ Bridge 方法：`device.brightness`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.brightness" -> {
```

### device.chooseDownloadFolder — 平台设备 · 接口 device.chooseDownloadFolder
- ID：`bridge.device.chooseDownloadFolder` ｜ 类型：`bridge` ｜ Bridge 方法：`device.chooseDownloadFolder`
- 实现代码 / 调用代码：
```kotlin
支持平台: Windows
// 平台桥实现片段：
"device.chooseDownloadFolder" -> pool.execute {
```

### device.copy — 平台设备 · 接口 device.copy
- ID：`bridge.device.copy` ｜ 类型：`bridge` ｜ Bridge 方法：`device.copy`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.copy" -> runOnUiThread {
```

### device.downloadUpdate — 平台设备 · 接口 device.downloadUpdate
- ID：`bridge.device.downloadUpdate` ｜ 类型：`bridge` ｜ Bridge 方法：`device.downloadUpdate`
- 实现代码 / 调用代码：
```kotlin
支持平台: Windows
// 平台桥实现片段：
"device.downloadUpdate" -> {
```

### device.exit — 平台设备 · 接口 device.exit
- ID：`bridge.device.exit` ｜ 类型：`bridge` ｜ Bridge 方法：`device.exit`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.exit" -> {
```

### device.exportExpandZip — 平台设备 · 接口 device.exportExpandZip
- ID：`bridge.device.exportExpandZip` ｜ 类型：`bridge` ｜ Bridge 方法：`device.exportExpandZip`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.exportExpandZip" -> {
```

### device.exportLiveSources — 平台设备 · 接口 device.exportLiveSources
- ID：`bridge.device.exportLiveSources` ｜ 类型：`bridge` ｜ Bridge 方法：`device.exportLiveSources`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.exportLiveSources" -> {
```

### device.exportModules — 平台设备 · 接口 device.exportModules
- ID：`bridge.device.exportModules` ｜ 类型：`bridge` ｜ Bridge 方法：`device.exportModules`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.exportModules" -> {
```

### device.exportThemeZip — 平台设备 · 接口 device.exportThemeZip
- ID：`bridge.device.exportThemeZip` ｜ 类型：`bridge` ｜ Bridge 方法：`device.exportThemeZip`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.exportThemeZip" -> {
```

### device.fullscreen — 平台设备 · 接口 device.fullscreen
- ID：`bridge.device.fullscreen` ｜ 类型：`bridge` ｜ Bridge 方法：`device.fullscreen`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.fullscreen" -> {
```

### device.haptic — 平台设备 · 接口 device.haptic
- ID：`bridge.device.haptic` ｜ 类型：`bridge` ｜ Bridge 方法：`device.haptic`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android
// 平台桥实现片段：
"device.haptic" -> runOnUiThread {
```

### device.importModuleFolders — 平台设备 · 接口 device.importModuleFolders
- ID：`bridge.device.importModuleFolders` ｜ 类型：`bridge` ｜ Bridge 方法：`device.importModuleFolders`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.importModuleFolders" -> {
```

### device.importModuleZips — 平台设备 · 接口 device.importModuleZips
- ID：`bridge.device.importModuleZips` ｜ 类型：`bridge` ｜ Bridge 方法：`device.importModuleZips`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.importModuleZips" -> 平台桥处理（见 MainActivity.kt / DesktopBridge.kt）
```

### device.installUpdate — 平台设备 · 接口 device.installUpdate
- ID：`bridge.device.installUpdate` ｜ 类型：`bridge` ｜ Bridge 方法：`device.installUpdate`
- 实现代码 / 调用代码：
```kotlin
支持平台: Windows
// 平台桥实现片段：
"device.installUpdate" -> pool.execute {
```

### device.keepScreenOn — 平台设备 · 接口 device.keepScreenOn
- ID：`bridge.device.keepScreenOn` ｜ 类型：`bridge` ｜ Bridge 方法：`device.keepScreenOn`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.keepScreenOn" -> {
```

### device.logvarPickZip — 平台设备 · 接口 device.logvarPickZip
- ID：`bridge.device.logvarPickZip` ｜ 类型：`bridge` ｜ Bridge 方法：`device.logvarPickZip`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android
// 平台桥实现片段：
"device.logvarPickZip" -> runOnUiThread {
```

### device.musicIsland — 平台设备 · 接口 device.musicIsland
- ID：`bridge.device.musicIsland` ｜ 类型：`bridge` ｜ Bridge 方法：`device.musicIsland`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android
// 平台桥实现片段：
"device.musicIsland" -> runOnUiThread {
```

### device.nativePlayback — 平台设备 · 接口 device.nativePlayback
- ID：`bridge.device.nativePlayback` ｜ 类型：`bridge` ｜ Bridge 方法：`device.nativePlayback`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android
// 平台桥实现片段：
"device.nativePlayback" -> runOnUiThread {
```

### device.openCacheFolder — 平台设备 · 接口 device.openCacheFolder
- ID：`bridge.device.openCacheFolder` ｜ 类型：`bridge` ｜ Bridge 方法：`device.openCacheFolder`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.openCacheFolder" -> runOnUiThread {
```

### device.openExternal — 平台设备 · 接口 device.openExternal
- ID：`bridge.device.openExternal` ｜ 类型：`bridge` ｜ Bridge 方法：`device.openExternal`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.openExternal" -> runOnUiThread {
```

### device.openPanApp — 平台设备 · 接口 device.openPanApp
- ID：`bridge.device.openPanApp` ｜ 类型：`bridge` ｜ Bridge 方法：`device.openPanApp`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android
// 平台桥实现片段：
"device.openPanApp" -> runOnUiThread {
```

### device.orientation — 平台设备 · 接口 device.orientation
- ID：`bridge.device.orientation` ｜ 类型：`bridge` ｜ Bridge 方法：`device.orientation`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.orientation" -> {
```

### device.panWebExchange — 平台设备 · 接口 device.panWebExchange
- ID：`bridge.device.panWebExchange` ｜ 类型：`bridge` ｜ Bridge 方法：`device.panWebExchange`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android
// 平台桥实现片段：
"device.panWebExchange" -> {
```

### device.pickExpandZip — 平台设备 · 接口 device.pickExpandZip
- ID：`bridge.device.pickExpandZip` ｜ 类型：`bridge` ｜ Bridge 方法：`device.pickExpandZip`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.pickExpandZip" -> runOnUiThread {
```

### device.pickFile — 平台设备 · 接口 device.pickFile
- ID：`bridge.device.pickFile` ｜ 类型：`bridge` ｜ Bridge 方法：`device.pickFile`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.pickFile" -> {
```

### device.pickYgFiles — 平台设备 · 接口 device.pickYgFiles
- ID：`bridge.device.pickYgFiles` ｜ 类型：`bridge` ｜ Bridge 方法：`device.pickYgFiles`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android
// 平台桥实现片段：
"device.pickYgFiles" -> runOnUiThread {
```

### device.pipState — 平台设备 · 接口 device.pipState
- ID：`bridge.device.pipState` ｜ 类型：`bridge` ｜ Bridge 方法：`device.pipState`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.pipState" -> runOnUiThread {
```

### device.playerInsets — 平台设备 · 接口 device.playerInsets
- ID：`bridge.device.playerInsets` ｜ 类型：`bridge` ｜ Bridge 方法：`device.playerInsets`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android
// 平台桥实现片段：
"device.playerInsets" -> runOnUiThread {
```

### device.posterDiagnostics — 平台设备 · 接口 device.posterDiagnostics
- ID：`bridge.device.posterDiagnostics` ｜ 类型：`bridge` ｜ Bridge 方法：`device.posterDiagnostics`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android
// 平台桥实现片段：
"device.posterDiagnostics" -> scope.launch {
```

### device.routeChanged — 平台设备 · 接口 device.routeChanged
- ID：`bridge.device.routeChanged` ｜ 类型：`bridge` ｜ Bridge 方法：`device.routeChanged`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android
// 平台桥实现片段：
"device.routeChanged" -> runOnUiThread {
```

### device.saveBackup — 平台设备 · 接口 device.saveBackup
- ID：`bridge.device.saveBackup` ｜ 类型：`bridge` ｜ Bridge 方法：`device.saveBackup`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.saveBackup" -> runOnUiThread {
```

### device.savePoster — 平台设备 · 接口 device.savePoster
- ID：`bridge.device.savePoster` ｜ 类型：`bridge` ｜ Bridge 方法：`device.savePoster`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.savePoster" -> {
```

### device.selectModuleFolders — 平台设备 · 接口 device.selectModuleFolders
- ID：`bridge.device.selectModuleFolders` ｜ 类型：`bridge` ｜ Bridge 方法：`device.selectModuleFolders`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android
// 平台桥实现片段：
"device.selectModuleFolders" -> runOnUiThread {
```

### device.statusInset — 平台设备 · 接口 device.statusInset
- ID：`bridge.device.statusInset` ｜ 类型：`bridge` ｜ Bridge 方法：`device.statusInset`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android
// 平台桥实现片段：
"device.statusInset" -> {
```

### device.systemBars — 平台设备 · 接口 device.systemBars
- ID：`bridge.device.systemBars` ｜ 类型：`bridge` ｜ Bridge 方法：`device.systemBars`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android
// 平台桥实现片段：
"device.systemBars" -> {
```

### device.takeShortcut — 平台设备 · 接口 device.takeShortcut
- ID：`bridge.device.takeShortcut` ｜ 类型：`bridge` ｜ Bridge 方法：`device.takeShortcut`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android
// 平台桥实现片段：
"device.takeShortcut" -> runOnUiThread {
```

### device.uiReady — 平台设备 · 接口 device.uiReady
- ID：`bridge.device.uiReady` ｜ 类型：`bridge` ｜ Bridge 方法：`device.uiReady`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.uiReady" -> runOnUiThread {
```

### device.volume — 平台设备 · 接口 device.volume
- ID：`bridge.device.volume` ｜ 类型：`bridge` ｜ Bridge 方法：`device.volume`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.volume" -> {
```

### device.volumeKeys — 平台设备 · 接口 device.volumeKeys
- ID：`bridge.device.volumeKeys` ｜ 类型：`bridge` ｜ Bridge 方法：`device.volumeKeys`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android
// 平台桥实现片段：
"device.volumeKeys" -> { volumeKeyTakeover = p.optBoolean("on", false); ok(id, true) }
```

### device.webDialog — 平台设备 · 接口 device.webDialog
- ID：`bridge.device.webDialog` ｜ 类型：`bridge` ｜ Bridge 方法：`device.webDialog`
- 实现代码 / 调用代码：
```kotlin
支持平台: Android/Windows
// 平台桥实现片段：
"device.webDialog" -> runOnUiThread {
```

### device.window — 平台设备 · 接口 device.window
- ID：`bridge.device.window` ｜ 类型：`bridge` ｜ Bridge 方法：`device.window`
- 实现代码 / 调用代码：
```kotlin
支持平台: Windows
// 平台桥实现片段：
"device.window" -> onEdt(id, method) {
```


## 安卓依赖库 API（60 项）

### ExoPlayer.Builder#build — 创建 Media3 ExoPlayer 实例（项目 NativePlayback.kt 真实实现）
- ID：`dep.android.ExoPlayer.Builder#build` ｜ 类型：`reference`
- 方法签名：`ExoPlayer.Builder(activity, renderer).setMediaSourceFactory(source).setLoadControl(...).build()`
- 实现代码 / 调用代码：
```kotlin
val renderer = DefaultRenderersFactory(activity)
    .setMediaCodecSelector(selector).setEnableDecoderFallback(true)
val source = DefaultMediaSourceFactory(OkHttpDataSource.Factory(Http.client))
val exo = ExoPlayer.Builder(activity, renderer).setMediaSourceFactory(source)
    .setLoadControl(DefaultLoadControl.Builder().setBufferDurationsMs(15000, 60000, 1000, 2500).build()).build()
```

### ExoPlayer#setMediaItem — 设置 Media3 媒体项并准备播放
- ID：`dep.android.ExoPlayer#setMediaItem` ｜ 类型：`reference`
- 方法签名：`void setMediaItem(MediaItem mediaItem)`
- 实现代码 / 调用代码：
```kotlin
exo.setMediaItem(MediaItem.fromUri(videoUrl))
exo.prepare()
exo.playWhenReady = true
```

### ExoPlayer#prepare — 准备 ExoPlayer 解码器与数据源
- ID：`dep.android.ExoPlayer#prepare` ｜ 类型：`reference`
- 方法签名：`void prepare()`
- 实现代码 / 调用代码：
```kotlin
exo.prepare()
```

### ExoPlayer#play — 开始播放 / 继续播放
- ID：`dep.android.ExoPlayer#play` ｜ 类型：`reference`
- 方法签名：`void play()`
- 实现代码 / 调用代码：
```kotlin
exo.play()
```

### ExoPlayer#pause — 暂停播放
- ID：`dep.android.ExoPlayer#pause` ｜ 类型：`reference`
- 方法签名：`void pause()`
- 实现代码 / 调用代码：
```kotlin
exo.pause()
```

### ExoPlayer#stop — 停止播放并复位
- ID：`dep.android.ExoPlayer#stop` ｜ 类型：`reference`
- 方法签名：`void stop()`
- 实现代码 / 调用代码：
```kotlin
exo.stop()
```

### ExoPlayer#seekTo — 跳转到指定毫秒位置
- ID：`dep.android.ExoPlayer#seekTo` ｜ 类型：`reference`
- 方法签名：`void seekTo(long positionMs)`
- 实现代码 / 调用代码：
```kotlin
exo.seekTo(positionMs)
```

### ExoPlayer#release — 释放 ExoPlayer 内核资源
- ID：`dep.android.ExoPlayer#release` ｜ 类型：`reference`
- 方法签名：`void release()`
- 实现代码 / 调用代码：
```kotlin
exo.release()
```

### ExoPlayer#setVideoSurfaceView — 绑定 SurfaceView 视频渲染画面
- ID：`dep.android.ExoPlayer#setVideoSurfaceView` ｜ 类型：`reference`
- 方法签名：`void setVideoSurfaceView(SurfaceView view)`
- 实现代码 / 调用代码：
```kotlin
exo.setVideoSurfaceView(surfaceView)
```

### ExoPlayer#addListener — 监听播放状态/缓冲/错误（实现 Player.Listener）
- ID：`dep.android.ExoPlayer#addListener` ｜ 类型：`reference`
- 方法签名：`void addListener(Player.Listener listener)`
- 实现代码 / 调用代码：
```kotlin
exo.addListener(object : Player.Listener {
    override fun onPlaybackStateChanged(playbackState: Int) {
        if (playbackState == Player.STATE_READY) { /* ready */ }
    }
    override fun onIsPlayingChanged(isPlaying: Boolean) { /* play/pause */ }
})
```

### DefaultMediaSourceFactory + OkHttpDataSource — 为 ExoPlayer 配置带 OkHttp 与自定义 Header 的 HLS/DASH 数据源
- ID：`dep.android.DefaultMediaSourceFactory + OkHttpDataSource` ｜ 类型：`reference`
- 方法签名：`DefaultMediaSourceFactory(DataSource.Factory)`
- 实现代码 / 调用代码：
```kotlin
val factory = OkHttpDataSource.Factory(okHttpClient)
    .setDefaultRequestProperties(mapOf('Referer' to referer, 'User-Agent' to ua))
val source = DefaultMediaSourceFactory(factory)
    .createMediaSource(MediaItem.fromUri(hlsUrl))
exo.setMediaSource(source)
```

### HlsMediaSource / DashMediaSource — 显式构建 HLS (.m3u8) 或 DASH (.mpd) 媒体源
- ID：`dep.android.HlsMediaSource / DashMediaSource` ｜ 类型：`reference`
- 方法签名：`HlsMediaSource.Factory(dataSourceFactory).createMediaSource(item)`
- 实现代码 / 调用代码：
```kotlin
val hlsSource = HlsMediaSource.Factory(OkHttpDataSource.Factory(Http.client))
    .createMediaSource(MediaItem.fromUri(m3u8Url))
exo.setMediaSource(hlsSource)
exo.prepare()
```

### MediaSession + MediaStyle 通知（系统灵动岛） — 通过 MediaSession 与媒体通知驱动厂商系统自带灵动岛/灵动胶囊
- ID：`dep.android.MediaSession + MediaStyle 通知（系统灵动岛）` ｜ 类型：`reference`
- 方法签名：`MediaSession(ctx, 'tag').apply { isActive = true }`
- 实现代码 / 调用代码：
```kotlin
val ms = MediaSession(this, 'YouMuMusicIsland')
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
    .setStyle(androidx.media.app.NotificationCompat.MediaStyle().setMediaSession(ms.sessionToken)).build())
```

### registerForActivityResult(OpenDocument) — SAF 选择本地文件（ZIP / JSON），优幕插件与拓展本地导入即采用此方式
- ID：`dep.android.registerForActivityResult(OpenDocument)` ｜ 类型：`reference`
- 方法签名：`ActivityResultLauncher<String>`
- 实现代码 / 调用代码：
```kotlin
private val expandZipPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
    if (uri != null) { /* read bytes via contentResolver.openInputStream(uri) */ }
}
expandZipPicker.launch('application/zip')
```

### ActivityResultContracts.CreateDocument — SAF 导出文件到用户指定目录（优幕 API/插件/拓展导出）
- ID：`dep.android.ActivityResultContracts.CreateDocument` ｜ 类型：`reference`
- 方法签名：`registerForActivityResult(CreateDocument('*/*'))`
- 实现代码 / 调用代码：
```kotlin
private val savePicker = registerForActivityResult(ActivityResultContracts.CreateDocument('*/*')) { uri ->
    uri?.let { contentResolver.openOutputStream(it)?.use { os -> os.write(payloadBytes) } }
}
savePicker.launch('优幕-API接口.json')
```

### OnBackPressedCallback — 拦截安卓物理返回键（优幕 handleBack / ExpandRuntime 入口）
- ID：`dep.android.OnBackPressedCallback` ｜ 类型：`reference`
- 方法签名：`onBackPressedDispatcher.addCallback(callback)`
- 实现代码 / 调用代码：
```kotlin
onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
    override fun handleOnBackPressed() {
        webView.evaluateJavascript('window.onYmBack && window.onYmBack()', null)
    }
})
```

### WebView#evaluateJavascript — 原生 Activity 调用 Web UI 中的 JS 函数（安卓返回键回调）
- ID：`dep.android.WebView#evaluateJavascript` ｜ 类型：`reference`
- 方法签名：`void evaluateJavascript(String script, ValueCallback<String>? resultCallback)`
- 实现代码 / 调用代码：
```kotlin
webView.evaluateJavascript(
    'window.onYmBack && window.onYmBack()', null
)
```

### WebView#addJavascriptInterface — 注册原生 @JavascriptInterface 桥给 JS 调用
- ID：`dep.android.WebView#addJavascriptInterface` ｜ 类型：`reference`
- 方法签名：`void addJavascriptInterface(Object obj, String name)`
- 实现代码 / 调用代码：
```kotlin
class Bridge {
    @JavascriptInterface
    fun post(method: String, params: String, id: Int) { /* dispatch */ }
}
webView.addJavascriptInterface(Bridge(), 'AndroidBridge')
```

### WindowCompat#setDecorFitsSystemWindows — 开启沉浸式全透明状态栏并获取 WindowInsets 状态栏高度
- ID：`dep.android.WindowCompat#setDecorFitsSystemWindows` ｜ 类型：`reference`
- 方法签名：`static void setDecorFitsSystemWindows(Window window, boolean decorFitsSystemWindows)`
- 实现代码 / 调用代码：
```kotlin
WindowCompat.setDecorFitsSystemWindows(window, false)
ViewCompat.setOnApplyWindowInsetsListener(view) { v, insets ->
    val sb = insets.getInsets(WindowInsetsCompat.Type.statusBars())
    // 头部内容下移 sb.top，背景延伸到状态栏
    v.setPadding(v.paddingLeft, sb.top, v.paddingRight, v.paddingBottom)
    insets
}
```

### QuickJSContext#create — 创建 QuickJS 脚本引擎上下文（优幕 spider JS 插件运行内核，包名 com.whl.quickjs.wrapper）
- ID：`dep.android.QuickJSContext#create` ｜ 类型：`reference`
- 方法签名：`static QuickJSContext create()`
- 实现代码 / 调用代码：
```kotlin
import com.whl.quickjs.wrapper.QuickJSContext
val ctx = QuickJSContext.create()
ctx.evaluate('1 + 2')
```

### QuickJSContext#evaluate — 执行 JavaScript 表达式或脚本源码
- ID：`dep.android.QuickJSContext#evaluate` ｜ 类型：`reference`
- 方法签名：`Object evaluate(String script)`
- 实现代码 / 调用代码：
```kotlin
val res = ctx.evaluate('(function(){ return { ok: true, n: 42 }; })()')
```

### QuickJSContext#call — 调用 JS 全局/导出函数并传参
- ID：`dep.android.QuickJSContext#call` ｜ 类型：`reference`
- 方法签名：`Object call(JSFunction func, Object... args)`
- 实现代码 / 调用代码：
```kotlin
val fn = ctx.globalObject.getJSFunction('search')
val result = ctx.call(fn, '斗罗大陆', 1)
```

### QuickJSContext#getGlobalObject — 获取全局对象并挂载原生桥接口
- ID：`dep.android.QuickJSContext#getGlobalObject` ｜ 类型：`reference`
- 方法签名：`JSObject getGlobalObject()`
- 实现代码 / 调用代码：
```kotlin
val g = ctx.globalObject
g.set('__androidHost', hostBridgeObj)
```

### JSCallFunction — Java/Kotlin 回调函数暴露给 JS 异步调用
- ID：`dep.android.JSCallFunction` ｜ 类型：`reference`
- 方法签名：`interface JSCallFunction { void call(Object... args); }`
- 实现代码 / 调用代码：
```kotlin
import com.whl.quickjs.wrapper.JSCallFunction
val cb = JSCallFunction { args -> println(args[0]) }
```

### JSFunction#call — 调用 JSFunction 对象函数
- ID：`dep.android.JSFunction#call` ｜ 类型：`reference`
- 方法签名：`Object call(Object... args)`
- 实现代码 / 调用代码：
```kotlin
import com.whl.quickjs.wrapper.JSFunction
val jsFn: JSFunction = obj.getJSFunction('main')
val out = jsFn.call(arg1, arg2)
```

### JSObject#getString / put — 读写 JS 对象属性
- ID：`dep.android.JSObject#getString / put` ｜ 类型：`reference`
- 方法签名：`String getString(String key) / void set(String key, Object val)`
- 实现代码 / 调用代码：
```kotlin
import com.whl.quickjs.wrapper.JSObject
val obj: JSObject = res as JSObject
val title = obj.getString('title')
obj.set('handled', true)
```

### IjkMediaPlayer#constructor — ijkplayer：创建 ijkplayer 播放实例
- ID：`dep.android.IjkMediaPlayer#constructor` ｜ 类型：`reference`
- 方法签名：`IjkMediaPlayer()`
- 实现代码 / 调用代码：
```kotlin
val mp = IjkMediaPlayer()
```

### IjkMediaPlayer#setOption — ijkplayer：设置 ijkplayer 解码/缓冲参数
- ID：`dep.android.IjkMediaPlayer#setOption` ｜ 类型：`reference`
- 方法签名：`void setOption(int category, String name, long value)`
- 实现代码 / 调用代码：
```kotlin
mp.setOption(IjkMediaPlayer.OPT_CATEGORY_PLAYER, 'mediacodec', 1)
mp.setOption(IjkMediaPlayer.OPT_CATEGORY_FORMAT, 'http-detect-range-support', 1L)
```

### IjkMediaPlayer#setDataSource — ijkplayer：设置视频播放地址与请求头
- ID：`dep.android.IjkMediaPlayer#setDataSource` ｜ 类型：`reference`
- 方法签名：`void setDataSource(Context context, Uri uri, Map<String, String> headers)`
- 实现代码 / 调用代码：
```kotlin
mp.setDataSource(activity, Uri.parse(url), mapOf('Referer' to ref, 'User-Agent' to ua))
```

### IjkMediaPlayer#prepareAsync — ijkplayer：异步准备播放
- ID：`dep.android.IjkMediaPlayer#prepareAsync` ｜ 类型：`reference`
- 方法签名：`void prepareAsync()`
- 实现代码 / 调用代码：
```kotlin
mp.prepareAsync()
```

### IjkMediaPlayer#start — ijkplayer：开始播放
- ID：`dep.android.IjkMediaPlayer#start` ｜ 类型：`reference`
- 方法签名：`void start()`
- 实现代码 / 调用代码：
```kotlin
mp.start()
```

### IjkMediaPlayer#pause — ijkplayer：暂停播放
- ID：`dep.android.IjkMediaPlayer#pause` ｜ 类型：`reference`
- 方法签名：`void pause()`
- 实现代码 / 调用代码：
```kotlin
mp.pause()
```

### IjkMediaPlayer#seekTo — ijkplayer：跳转播放进度
- ID：`dep.android.IjkMediaPlayer#seekTo` ｜ 类型：`reference`
- 方法签名：`void seekTo(long msec)`
- 实现代码 / 调用代码：
```kotlin
mp.seekTo(posMs)
```

### IjkMediaPlayer#getCurrentPosition — ijkplayer：读取当前播放位置
- ID：`dep.android.IjkMediaPlayer#getCurrentPosition` ｜ 类型：`reference`
- 方法签名：`long getCurrentPosition()`
- 实现代码 / 调用代码：
```kotlin
val pos = mp.currentPosition
```

### IjkMediaPlayer#release — ijkplayer：释放 IjkPlayer
- ID：`dep.android.IjkMediaPlayer#release` ｜ 类型：`reference`
- 方法签名：`void release()`
- 实现代码 / 调用代码：
```kotlin
mp.release()
```

### IjkMediaPlayer#setOnPreparedListener — ijkplayer：监听 prepared 回调
- ID：`dep.android.IjkMediaPlayer#setOnPreparedListener` ｜ 类型：`reference`
- 方法签名：`void setOnPreparedListener(IMediaPlayer.OnPreparedListener listener)`
- 实现代码 / 调用代码：
```kotlin
mp.setOnPreparedListener { it.start() }
```

### OkHttpClient#newCall — OkHttp 4.12 执行 HTTP 请求
- ID：`dep.android.OkHttpClient#newCall` ｜ 类型：`reference`
- 方法签名：`Call OkHttpClient.newCall(Request request)`
- 实现代码 / 调用代码：
```kotlin
val client = OkHttpClient.Builder()
    .connectTimeout(15, TimeUnit.SECONDS)
    .readTimeout(20, TimeUnit.SECONDS).build()
val req = Request.Builder().url(url)
    .header('User-Agent', 'UYouMuPlayer').get().build()
client.newCall(req).execute().use { resp ->
    val text = resp.body?.string() ?: ''
}
```

### Request.Builder#post — 构造 POST JSON 请求体
- ID：`dep.android.Request.Builder#post` ｜ 类型：`reference`
- 方法签名：`Request.Builder post(RequestBody body)`
- 实现代码 / 调用代码：
```kotlin
val body = jsonStr.toRequestBody('application/json; charset=utf-8'.toMediaType())
val req = Request.Builder().url(api).post(body).addHeader('Cookie', cookie).build()
```

### DnsOverHttps#Builder — OkHttp DNS-over-HTTPS 防 DNS 污染解析（HttpClients.kt 使用）
- ID：`dep.android.DnsOverHttps#Builder` ｜ 类型：`reference`
- 方法签名：`DnsOverHttps.Builder(client).url(...).build()`
- 实现代码 / 调用代码：
```kotlin
import okhttp3.dnsoverhttps.DnsOverHttps
val doh = DnsOverHttps.Builder(client)
    .url(HttpUrl.parse('https://dns.alidns.com/dns-query')!!)
    .bootstrapDnsHosts(InetAddress.getByName('223.5.5.5'))
    .build()
```

### Jsoup#connect — Jsoup 1.18.3 请求并解析 HTML 网页
- ID：`dep.android.Jsoup#connect` ｜ 类型：`reference`
- 方法签名：`Connection Jsoup.connect(String url)`
- 实现代码 / 调用代码：
```kotlin
import org.jsoup.Jsoup
val doc = Jsoup.connect('https://example.com/list')
    .userAgent('Mozilla/5.0').timeout(15000)
    .referrer(referer).get()
val titles = doc.select('.card-title').map { it.text() }
val link = doc.selectFirst('a')?.attr('abs:href')
```

### Gson#fromJson / toJson — Gson 2.11 JSON 序列化与反序列化
- ID：`dep.android.Gson#fromJson / toJson` ｜ 类型：`reference`
- 方法签名：`T fromJson(String json, Class<T>) / String toJson(Object)`
- 实现代码 / 调用代码：
```kotlin
val gson = GsonBuilder().setLenient().create()
val obj = gson.fromJson(jsonText, JsonObject::class.java)
val sites = obj.getAsJsonArray('sites')
```

### Rhino Context#evaluateString — Rhino 1.8 JS 执行引擎（优幕 ModuleRuntime.kt 用于规则 JS 执行）
- ID：`dep.android.Rhino Context#evaluateString` ｜ 类型：`reference`
- 方法签名：`Context.enter() / cx.evaluateString(scope, script, sourceName, lineno, null)`
- 实现代码 / 调用代码：
```kotlin
import org.mozilla.javascript.Context
val cx = Context.enter()
try {
    val scope = cx.initStandardObjects()
    cx.languageVersion = Context.VERSION_ES6
    val result = cx.evaluateString(scope, scriptCode, 'module.js', 1, null)
} finally { Context.exit() }
```

### QRCodeWriter#encode — ZXing 3.5.4 生成二维码矩阵（优幕扫码/局域网配对码）
- ID：`dep.android.QRCodeWriter#encode` ｜ 类型：`reference`
- 方法签名：`BitMatrix encode(String contents, BarcodeFormat format, int width, int height)`
- 实现代码 / 调用代码：
```kotlin
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.BarcodeFormat
val matrix = QRCodeWriter().encode(pairingText, BarcodeFormat.QR_CODE, 360, 360)
```

### NanoHTTPD#serve — NanoHTTPD 2.3.1 本地 HTTP 服务（优幕 ProxyServer / 本地 UI 静态资源服务）
- ID：`dep.android.NanoHTTPD#serve` ｜ 类型：`reference`
- 方法签名：`Response serve(IHTTPSession session)`
- 实现代码 / 调用代码：
```kotlin
override fun serve(session: IHTTPSession): Response {
    return newFixedLengthResponse(Response.Status.OK, 'text/html; charset=utf-8', htmlText)
}
// server.start() 启动端口监听
```

### XStream#fromXML — XStream 1.4.21 XML 与对象互转（RSS/部分 XML 解析）
- ID：`dep.android.XStream#fromXML` ｜ 类型：`reference`
- 方法签名：`Object fromXML(String xml)`
- 实现代码 / 调用代码：
```kotlin
val xs = XStream()
xs.allowTypesByWildcard(arrayOf('com.umovie.core.**'))
val obj = xs.fromXML(xmlText)
```

### FileUtils#readFileToByteArray — Commons IO 2.22 文件读取与流拷贝
- ID：`dep.android.FileUtils#readFileToByteArray` ｜ 类型：`reference`
- 方法签名：`byte[] FileUtils.readFileToByteArray(File file)`
- 实现代码 / 调用代码：
```kotlin
import org.apache.commons.io.FileUtils
val bytes = FileUtils.readFileToByteArray(file)
FileUtils.writeByteArrayToFile(outFile, bytes)
```

### UniversalDetector — juniversalchardet 自动识别网页/文件字符编码（防中文乱码）
- ID：`dep.android.UniversalDetector` ｜ 类型：`reference`
- 方法签名：`void handleData(byte[], int, int) / String getDetectedCharset()`
- 实现代码 / 调用代码：
```kotlin
val detector = UniversalDetector(null)
detector.handleData(bytes, 0, bytes.size)
detector.dataEnd()
val charset = detector.getDetectedCharset() ?: 'UTF-8'
```

### CoroutineScope#launch (Dispatchers.IO) — Kotlin Coroutines 1.9 协程并发请求与主线程切换
- ID：`dep.android.CoroutineScope#launch (Dispatchers.IO)` ｜ 类型：`reference`
- 方法签名：`launch(Dispatchers.IO) { ... withContext(Dispatchers.Main) { } }`
- 实现代码 / 调用代码：
```kotlin
import kotlinx.coroutines.*
scope.launch(kotlinx.coroutines.Dispatchers.IO) {
    val result = suspendCancellableCoroutine { /* ... */ }
    withContext(kotlinx.coroutines.Dispatchers.Main) {
        updateUi(result)
    }
}
```

### LogManager#getLogger — Log4j API 2.24 日志记录
- ID：`dep.android.LogManager#getLogger` ｜ 类型：`reference`
- 方法签名：`Logger LogManager.getLogger(Class<?> cls)`
- 实现代码 / 调用代码：
```kotlin
val logger = LogManager.getLogger('UYouMu')
logger.info('Module loaded: {}', moduleId)
logger.error('Crash detail', throwable)
```

### UMConfigure#init — 友盟 U-App 统计初始化（AppLog.kt 真实调用）
- ID：`dep.android.UMConfigure#init` ｜ 类型：`reference`
- 方法签名：`UMConfigure.init(Context, String, String, int, String)`
- 实现代码 / 调用代码：
```kotlin
com.umeng.commonsdk.UMConfigure.setLogEnabled(false)
com.umeng.commonsdk.UMConfigure.submitPolicyGrantResult(ctx, true)
com.umeng.commonsdk.UMConfigure.preInit(ctx, APP_KEY, CHANNEL)
com.umeng.commonsdk.UMConfigure.init(ctx, APP_KEY, CHANNEL, com.umeng.commonsdk.UMConfigure.DEVICE_TYPE_PHONE, null)
```

### MMKV#encode / decodeString — 腾讯 MMKV 2.4.3 高性能键值存储（依赖已引入 androidApp）
- ID：`dep.android.MMKV#encode / decodeString` ｜ 类型：`reference`
- 方法签名：`boolean encode(String key, String value) / String decodeString(String key, String def)`
- 实现代码 / 调用代码：
```kotlin
import com.tencent.mmkv.MMKV
MMKV.initialize(context)
val mmkv = MMKV.defaultMMKV()
mmkv.encode('expand_last_tab', '1')
val tab = mmkv.decodeString('expand_last_tab', '0')
```

### com.github.avbox.osc.util.AES — AVBox AES 加解密工具（so/json 解密链路）
- ID：`dep.win.com.github.avbox.osc.util.AES` ｜ 类型：`reference`
- 方法签名：`AES.decrypt(String content, String key)`
- 实现代码 / 调用代码：
```kotlin
// AVBox osc AES 解密调用
val plain = com.github.avbox.osc.util.AES.decrypt(cipherText, secretKey)
```

### com.github.avbox.osc.net.Http — AVBox 内置 HTTP 请求工具（同步 GET/POST、Headers 构造）
- ID：`dep.win.com.github.avbox.osc.net.Http` ｜ 类型：`reference`
- 方法签名：`Http.get(String url, Map<String, String> headers)`
- 实现代码 / 调用代码：
```kotlin
// AVBox osc Http 调用
val resp = com.github.avbox.osc.net.Http.get(url, mapOf('User-Agent' to ua))
```

### com.github.avbox.osc.net.SuperParse — AVBox 超级解析（第三方解析接口聚合）
- ID：`dep.win.com.github.avbox.osc.net.SuperParse` ｜ 类型：`reference`
- 方法签名：`SuperParse.parse(...) / SuperParse.request(...)`
- 实现代码 / 调用代码：
```kotlin
// 项目引用: com.github.avbox.osc.net.SuperParse
// 用于影视详情中的解析线路兜底
```

### com.github.avbox.osc.net.StreamProxy — AVBox 流媒体代理转发服务
- ID：`dep.win.com.github.avbox.osc.net.StreamProxy` ｜ 类型：`reference`
- 方法签名：`StreamProxy.get(url, headers)`
- 实现代码 / 调用代码：
```kotlin
// 项目引用: com.github.avbox.osc.net.StreamProxy
// 用于播放链接代理转发与嗅探
```

### com.github.avbox.osc.util.HeaderGuard — AVBox 请求头防护/参数组装
- ID：`dep.win.com.github.avbox.osc.util.HeaderGuard` ｜ 类型：`reference`
- 方法签名：`HeaderGuard.wrap(...)`
- 实现代码 / 调用代码：
```kotlin
// 项目引用: com.github.avbox.osc.util.HeaderGuard
```

### com.github.catvod.crawler.js.Trans — TVBox / catvod 蜘蛛脚本 JS 转译兼容层
- ID：`dep.win.com.github.catvod.crawler.js.Trans` ｜ 类型：`reference`
- 方法签名：`Trans.translate(...)`
- 实现代码 / 调用代码：
```kotlin
// 项目引用: com.github.catvod.crawler.js.Trans
```

### com.github.catvod.crawler.js.Global — catvod 爬虫 QuickJS 运行环境（Global.kt 项目自带源码）
- ID：`dep.win.com.github.catvod.crawler.js.Global` ｜ 类型：`reference`
- 方法签名：`Global(executor).getProxy(boolean)`
- 实现代码 / 调用代码：
```kotlin
// shared/src/main/kotlin/com/github/catvod/crawler/js/Global.kt
@Keep @Function
fun getProxy(local: Boolean): String {
    return JsHosts.get().proxyUrl(local) + '?do=js'
}
```

### com.xunlei.downloadlib.XLDownloadManager — 迅雷下载内核管理器（thunder.jar，磁力/种子下载能力）
- ID：`dep.android.com.xunlei.downloadlib.XLDownloadManager` ｜ 类型：`reference`
- 方法签名：`XLDownloadManager.getInstance().startDownload(...) / pauseDownload(...)`
- 实现代码 / 调用代码：
```kotlin
// thunder.jar 内置类：com.xunlei.downloadlib.XLDownloadManager
// 配合 Daemon.class 守护进程与 XLAppKeyChecker 初始化运行
```

### io.antmedia.rtmp_client.RtmpClient — Ant Media RTMP 推流/拉流客户端（librmtp-client.jar）
- ID：`dep.android.io.antmedia.rtmp_client.RtmpClient` ｜ 类型：`reference`
- 方法签名：`RtmpClient(ConnectCheckerRtmp)`
- 实现代码 / 调用代码：
```kotlin
// librmtp-client.jar 提供 io.antmedia.rtmp_client.RtmpClient 与 RTMPMuxer
// 支持 RTMP 推流连接、发送音视频包与状态回调
```


## Windows 依赖库 API（66 项）

### OkHttpClient#newCall — OkHttp 4.12 执行 HTTP 请求（JVM 共享库）
- ID：`dep.win.OkHttpClient#newCall` ｜ 类型：`reference`
- 方法签名：`Call OkHttpClient.newCall(Request request)`
- 实现代码 / 调用代码：
```kotlin
val client = OkHttpClient.Builder()
    .connectTimeout(15, TimeUnit.SECONDS)
    .readTimeout(20, TimeUnit.SECONDS).build()
val req = Request.Builder().url(url)
    .header('User-Agent', 'UYouMuPlayer').get().build()
client.newCall(req).execute().use { resp ->
    val text = resp.body?.string() ?: ''
}
```

### Request.Builder#post — 构造 POST JSON 请求体（JVM 共享库）
- ID：`dep.win.Request.Builder#post` ｜ 类型：`reference`
- 方法签名：`Request.Builder post(RequestBody body)`
- 实现代码 / 调用代码：
```kotlin
val body = jsonStr.toRequestBody('application/json; charset=utf-8'.toMediaType())
val req = Request.Builder().url(api).post(body).addHeader('Cookie', cookie).build()
```

### DnsOverHttps#Builder — OkHttp DNS-over-HTTPS 防 DNS 污染解析（HttpClients.kt 使用）（JVM 共享库）
- ID：`dep.win.DnsOverHttps#Builder` ｜ 类型：`reference`
- 方法签名：`DnsOverHttps.Builder(client).url(...).build()`
- 实现代码 / 调用代码：
```kotlin
import okhttp3.dnsoverhttps.DnsOverHttps
val doh = DnsOverHttps.Builder(client)
    .url(HttpUrl.parse('https://dns.alidns.com/dns-query')!!)
    .bootstrapDnsHosts(InetAddress.getByName('223.5.5.5'))
    .build()
```

### Jsoup#connect — Jsoup 1.18.3 请求并解析 HTML 网页（JVM 共享库）
- ID：`dep.win.Jsoup#connect` ｜ 类型：`reference`
- 方法签名：`Connection Jsoup.connect(String url)`
- 实现代码 / 调用代码：
```kotlin
import org.jsoup.Jsoup
val doc = Jsoup.connect('https://example.com/list')
    .userAgent('Mozilla/5.0').timeout(15000)
    .referrer(referer).get()
val titles = doc.select('.card-title').map { it.text() }
val link = doc.selectFirst('a')?.attr('abs:href')
```

### Gson#fromJson / toJson — Gson 2.11 JSON 序列化与反序列化（JVM 共享库）
- ID：`dep.win.Gson#fromJson / toJson` ｜ 类型：`reference`
- 方法签名：`T fromJson(String json, Class<T>) / String toJson(Object)`
- 实现代码 / 调用代码：
```kotlin
val gson = GsonBuilder().setLenient().create()
val obj = gson.fromJson(jsonText, JsonObject::class.java)
val sites = obj.getAsJsonArray('sites')
```

### Rhino Context#evaluateString — Rhino 1.8 JS 执行引擎（优幕 ModuleRuntime.kt 用于规则 JS 执行）（JVM 共享库）
- ID：`dep.win.Rhino Context#evaluateString` ｜ 类型：`reference`
- 方法签名：`Context.enter() / cx.evaluateString(scope, script, sourceName, lineno, null)`
- 实现代码 / 调用代码：
```kotlin
import org.mozilla.javascript.Context
val cx = Context.enter()
try {
    val scope = cx.initStandardObjects()
    cx.languageVersion = Context.VERSION_ES6
    val result = cx.evaluateString(scope, scriptCode, 'module.js', 1, null)
} finally { Context.exit() }
```

### QRCodeWriter#encode — ZXing 3.5.4 生成二维码矩阵（优幕扫码/局域网配对码）（JVM 共享库）
- ID：`dep.win.QRCodeWriter#encode` ｜ 类型：`reference`
- 方法签名：`BitMatrix encode(String contents, BarcodeFormat format, int width, int height)`
- 实现代码 / 调用代码：
```kotlin
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.BarcodeFormat
val matrix = QRCodeWriter().encode(pairingText, BarcodeFormat.QR_CODE, 360, 360)
```

### NanoHTTPD#serve — NanoHTTPD 2.3.1 本地 HTTP 服务（优幕 ProxyServer / 本地 UI 静态资源服务）（JVM 共享库）
- ID：`dep.win.NanoHTTPD#serve` ｜ 类型：`reference`
- 方法签名：`Response serve(IHTTPSession session)`
- 实现代码 / 调用代码：
```kotlin
override fun serve(session: IHTTPSession): Response {
    return newFixedLengthResponse(Response.Status.OK, 'text/html; charset=utf-8', htmlText)
}
// server.start() 启动端口监听
```

### XStream#fromXML — XStream 1.4.21 XML 与对象互转（RSS/部分 XML 解析）（JVM 共享库）
- ID：`dep.win.XStream#fromXML` ｜ 类型：`reference`
- 方法签名：`Object fromXML(String xml)`
- 实现代码 / 调用代码：
```kotlin
val xs = XStream()
xs.allowTypesByWildcard(arrayOf('com.umovie.core.**'))
val obj = xs.fromXML(xmlText)
```

### FileUtils#readFileToByteArray — Commons IO 2.22 文件读取与流拷贝（JVM 共享库）
- ID：`dep.win.FileUtils#readFileToByteArray` ｜ 类型：`reference`
- 方法签名：`byte[] FileUtils.readFileToByteArray(File file)`
- 实现代码 / 调用代码：
```kotlin
import org.apache.commons.io.FileUtils
val bytes = FileUtils.readFileToByteArray(file)
FileUtils.writeByteArrayToFile(outFile, bytes)
```

### UniversalDetector — juniversalchardet 自动识别网页/文件字符编码（防中文乱码）（JVM 共享库）
- ID：`dep.win.UniversalDetector` ｜ 类型：`reference`
- 方法签名：`void handleData(byte[], int, int) / String getDetectedCharset()`
- 实现代码 / 调用代码：
```kotlin
val detector = UniversalDetector(null)
detector.handleData(bytes, 0, bytes.size)
detector.dataEnd()
val charset = detector.getDetectedCharset() ?: 'UTF-8'
```

### CoroutineScope#launch (Dispatchers.IO) — Kotlin Coroutines 1.9 协程并发请求与主线程切换（JVM 共享库）
- ID：`dep.win.CoroutineScope#launch (Dispatchers.IO)` ｜ 类型：`reference`
- 方法签名：`launch(Dispatchers.IO) { ... withContext(Dispatchers.Main) { } }`
- 实现代码 / 调用代码：
```kotlin
import kotlinx.coroutines.*
scope.launch(kotlinx.coroutines.Dispatchers.IO) {
    val result = suspendCancellableCoroutine { /* ... */ }
    withContext(kotlinx.coroutines.Dispatchers.Main) {
        updateUi(result)
    }
}
```

### LogManager#getLogger — Log4j API 2.24 日志记录（JVM 共享库）
- ID：`dep.win.LogManager#getLogger` ｜ 类型：`reference`
- 方法签名：`Logger LogManager.getLogger(Class<?> cls)`
- 实现代码 / 调用代码：
```kotlin
val logger = LogManager.getLogger('UYouMu')
logger.info('Module loaded: {}', moduleId)
logger.error('Crash detail', throwable)
```

### UMConfigure#init — 友盟 U-App 统计初始化（AppLog.kt 真实调用）（JVM 共享库）
- ID：`dep.win.UMConfigure#init` ｜ 类型：`reference`
- 方法签名：`UMConfigure.init(Context, String, String, int, String)`
- 实现代码 / 调用代码：
```kotlin
com.umeng.commonsdk.UMConfigure.setLogEnabled(false)
com.umeng.commonsdk.UMConfigure.submitPolicyGrantResult(ctx, true)
com.umeng.commonsdk.UMConfigure.preInit(ctx, APP_KEY, CHANNEL)
com.umeng.commonsdk.UMConfigure.init(ctx, APP_KEY, CHANNEL, com.umeng.commonsdk.UMConfigure.DEVICE_TYPE_PHONE, null)
```

### MMKV#encode / decodeString — 腾讯 MMKV 2.4.3 高性能键值存储（依赖已引入 androidApp）（JVM 共享库）
- ID：`dep.win.MMKV#encode / decodeString` ｜ 类型：`reference`
- 方法签名：`boolean encode(String key, String value) / String decodeString(String key, String def)`
- 实现代码 / 调用代码：
```kotlin
import com.tencent.mmkv.MMKV
MMKV.initialize(context)
val mmkv = MMKV.defaultMMKV()
mmkv.encode('expand_last_tab', '1')
val tab = mmkv.decodeString('expand_last_tab', '0')
```

### dex-tools Dex2jar.from — 将 APK 内 dex（TVBox 插件 jar 中的 class/dex）转换为 JVM jar（TvboxJvmLoader.kt 真实调用）
- ID：`dep.win.dex-tools Dex2jar.from` ｜ 类型：`reference`
- 方法签名：`Dex2jar.from(File dex).to(Path output)`
- 实现代码 / 调用代码：
```kotlin
import com.googlecode.d2j.dex.Dex2jar
// TvboxJvmLoader.kt 第 28 行真实实现：
Dex2jar.from(dex).to(raw.toPath())
```

### com.googlecode.d2j.dex.Dex2jar#from — dex2jar 2.4.28 dex 转 jar（TVBox 插件加载）
- ID：`dep.win.dex2jar` ｜ 类型：`reference`
- 方法签名：`Dex2jar.from(File).to(Path)`
- 实现代码 / 调用代码：
```kotlin
Dex2jar.from(dexFile).to(outJarPath)
```

### org.eclipse.swt.browser.Browser — Windows 软件界面宿主：SWT Browser（Edge WebView2 内核）
- ID：`dep.win.swt.Browser` ｜ 类型：`reference`
- 方法签名：`Browser(Composite parent, int style) / setUrl / evaluate`
- 实现代码 / 调用代码：
```kotlin
import org.eclipse.swt.browser.Browser
val browser = Browser(shell, SWT.NONE)
browser.setUrl(core.proxy.uiUrl) // 加载软件主界面
// 原生桥向 JS 返回 Promise 结果：
browser.evaluate('window.__resolve($id, $json)')
// 读取浏览器 Cookie（网盘登录同步）：
val cookie = Browser.getCookie(url, null) ?: browser.evaluate('document.cookie')
```

### org.eclipse.swt.browser.BrowserFunction — SWT 原生 JS 桥函数（JS 调用 Windows DesktopBridge.post）
- ID：`dep.win.swt.BrowserFunction` ｜ 类型：`reference`
- 方法签名：`BrowserFunction(Browser browser, String name) / function(...)`
- 实现代码 / 调用代码：
```kotlin
BrowserFunction(browser, '__ymNativePost') {
    fun function(args: Array<Any?>): Any? { /* bridge handle */ }
}
```

### com.sun.jna.Native#load — JNA 5.19.1 加载原生 DLL 动态库（libvlc.dll / mpv-1.dll / user32）
- ID：`dep.win.jna.Native` ｜ 类型：`reference`
- 方法签名：`T Native.load(String libraryName, Class<T> interfaceClass)`
- 实现代码 / 调用代码：
```kotlin
val l = com.sun.jna.Native.load(f.absolutePath, MpvLib::class.java)
val vlc = com.sun.jna.Native.load('libvlc', LibVlcApi::class.java)
```

### com.sun.jna.Pointer#getString / getByteArray — JNA 指针内存读取与释放（mpv 属性读取 / libvlc 回调）
- ID：`dep.win.jna.Pointer` ｜ 类型：`reference`
- 方法签名：`String getString(long offset) / void write(...)`
- 实现代码 / 调用代码：
```kotlin
val p = l.mpv_get_property_string(h, name) ?: return ''
try { p.getString(0) } finally { l.mpv_free(p) }
```

### org.jetbrains.compose.desktop.application.dsl.TargetFormat — Compose Desktop 桌面打包与窗口运行时（compose.desktop.currentOs 已引入）
- ID：`dep.win.compose` ｜ 类型：`reference`
- 方法签名：`compose.desktop { nativeDistributions { targetFormats(TargetFormat.Exe) } }`
- 实现代码 / 调用代码：
```kotlin
// desktopApp/build.gradle.kts
compose.desktop {
    application {
        mainClass = 'com.umovie.desktop.MainKt'
        nativeDistributions {
            targetFormats(TargetFormat.Exe, TargetFormat.AppImage)
            packageName = '优幕'
            modules('java.desktop', 'java.datatransfer', 'jdk.zipfs')
        }
    }
}
```

### libvlc_new — libVLC 内核接口：libvlc_new
- ID：`dep.win.libvlc.libvlc_new` ｜ 类型：`reference`
- 方法签名：`libvlc_new(argc: Int, argv: Array<String>): Pointer?`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt LibVlcApi）：
fun libvlc_new(argc: Int, argv: Array<String>): Pointer?

// 调用示例（JNA Native.load("libvlc", LibVlcApi::class.java)）：
val result = vlc.libvlc_new(0, arrayOf(''))
```

### libvlc_errmsg — libVLC 内核接口：libvlc_errmsg
- ID：`dep.win.libvlc.libvlc_errmsg` ｜ 类型：`reference`
- 方法签名：`libvlc_errmsg(inst: Pointer?): String?`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt LibVlcApi）：
fun libvlc_errmsg(inst: Pointer?): String?

// 调用示例（JNA Native.load("libvlc", LibVlcApi::class.java)）：
val result = vlc.libvlc_errmsg(ptr)
```

### libvlc_media_new_location — libVLC 内核接口：libvlc_media_new_location
- ID：`dep.win.libvlc.libvlc_media_new_location` ｜ 类型：`reference`
- 方法签名：`libvlc_media_new_location(inst: Pointer?, uri: String): Pointer?`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt LibVlcApi）：
fun libvlc_media_new_location(inst: Pointer?, uri: String): Pointer?

// 调用示例（JNA Native.load("libvlc", LibVlcApi::class.java)）：
val result = vlc.libvlc_media_new_location(ptr, "test")
```

### libvlc_media_new_path — libVLC 内核接口：libvlc_media_new_path
- ID：`dep.win.libvlc.libvlc_media_new_path` ｜ 类型：`reference`
- 方法签名：`libvlc_media_new_path(inst: Pointer?, path: String): Pointer?`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt LibVlcApi）：
fun libvlc_media_new_path(inst: Pointer?, path: String): Pointer?

// 调用示例（JNA Native.load("libvlc", LibVlcApi::class.java)）：
val result = vlc.libvlc_media_new_path(ptr, "test")
```

### libvlc_media_player_new_from_media — libVLC 内核接口：libvlc_media_player_new_from_media
- ID：`dep.win.libvlc.libvlc_media_player_new_from_media` ｜ 类型：`reference`
- 方法签名：`libvlc_media_player_new_from_media(media: Pointer?): Pointer?`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt LibVlcApi）：
fun libvlc_media_player_new_from_media(media: Pointer?): Pointer?

// 调用示例（JNA Native.load("libvlc", LibVlcApi::class.java)）：
val result = vlc.libvlc_media_player_new_from_media(ptr)
```

### libvlc_media_player_play — libVLC 内核接口：libvlc_media_player_play
- ID：`dep.win.libvlc.libvlc_media_player_play` ｜ 类型：`reference`
- 方法签名：`libvlc_media_player_play(mp: Pointer?): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt LibVlcApi）：
fun libvlc_media_player_play(mp: Pointer?): Int

// 调用示例（JNA Native.load("libvlc", LibVlcApi::class.java)）：
val result = vlc.libvlc_media_player_play(ptr)
```

### libvlc_media_player_is_playing — libVLC 内核接口：libvlc_media_player_is_playing
- ID：`dep.win.libvlc.libvlc_media_player_is_playing` ｜ 类型：`reference`
- 方法签名：`libvlc_media_player_is_playing(mp: Pointer?): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt LibVlcApi）：
fun libvlc_media_player_is_playing(mp: Pointer?): Int

// 调用示例（JNA Native.load("libvlc", LibVlcApi::class.java)）：
val result = vlc.libvlc_media_player_is_playing(ptr)
```

### libvlc_media_player_get_state — libVLC 内核接口：libvlc_media_player_get_state
- ID：`dep.win.libvlc.libvlc_media_player_get_state` ｜ 类型：`reference`
- 方法签名：`libvlc_media_player_get_state(mp: Pointer?): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt LibVlcApi）：
fun libvlc_media_player_get_state(mp: Pointer?): Int

// 调用示例（JNA Native.load("libvlc", LibVlcApi::class.java)）：
val result = vlc.libvlc_media_player_get_state(ptr)
```

### libvlc_media_player_get_time — libVLC 内核接口：libvlc_media_player_get_time
- ID：`dep.win.libvlc.libvlc_media_player_get_time` ｜ 类型：`reference`
- 方法签名：`libvlc_media_player_get_time(mp: Pointer?): Long`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt LibVlcApi）：
fun libvlc_media_player_get_time(mp: Pointer?): Long

// 调用示例（JNA Native.load("libvlc", LibVlcApi::class.java)）：
val result = vlc.libvlc_media_player_get_time(ptr)
```

### libvlc_media_player_set_time — libVLC 内核接口：libvlc_media_player_set_time
- ID：`dep.win.libvlc.libvlc_media_player_set_time` ｜ 类型：`reference`
- 方法签名：`libvlc_media_player_set_time(mp: Pointer?, timeMs: Long): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt LibVlcApi）：
fun libvlc_media_player_set_time(mp: Pointer?, timeMs: Long): Int

// 调用示例（JNA Native.load("libvlc", LibVlcApi::class.java)）：
val result = vlc.libvlc_media_player_set_time(ptr, 0L)
```

### libvlc_media_player_get_length — libVLC 内核接口：libvlc_media_player_get_length
- ID：`dep.win.libvlc.libvlc_media_player_get_length` ｜ 类型：`reference`
- 方法签名：`libvlc_media_player_get_length(mp: Pointer?): Long`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt LibVlcApi）：
fun libvlc_media_player_get_length(mp: Pointer?): Long

// 调用示例（JNA Native.load("libvlc", LibVlcApi::class.java)）：
val result = vlc.libvlc_media_player_get_length(ptr)
```

### libvlc_media_player_set_rate — libVLC 内核接口：libvlc_media_player_set_rate
- ID：`dep.win.libvlc.libvlc_media_player_set_rate` ｜ 类型：`reference`
- 方法签名：`libvlc_media_player_set_rate(mp: Pointer?, rate: Float): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt LibVlcApi）：
fun libvlc_media_player_set_rate(mp: Pointer?, rate: Float): Int

// 调用示例（JNA Native.load("libvlc", LibVlcApi::class.java)）：
val result = vlc.libvlc_media_player_set_rate(ptr, 1f)
```

### libvlc_media_player_get_rate — libVLC 内核接口：libvlc_media_player_get_rate
- ID：`dep.win.libvlc.libvlc_media_player_get_rate` ｜ 类型：`reference`
- 方法签名：`libvlc_media_player_get_rate(mp: Pointer?): Float`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt LibVlcApi）：
fun libvlc_media_player_get_rate(mp: Pointer?): Float

// 调用示例（JNA Native.load("libvlc", LibVlcApi::class.java)）：
val result = vlc.libvlc_media_player_get_rate(ptr)
```

### libvlc_audio_set_volume — libVLC 内核接口：libvlc_audio_set_volume
- ID：`dep.win.libvlc.libvlc_audio_set_volume` ｜ 类型：`reference`
- 方法签名：`libvlc_audio_set_volume(mp: Pointer?, volume: Int): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt LibVlcApi）：
fun libvlc_audio_set_volume(mp: Pointer?, volume: Int): Int

// 调用示例（JNA Native.load("libvlc", LibVlcApi::class.java)）：
val result = vlc.libvlc_audio_set_volume(ptr, 0)
```

### libvlc_audio_equalizer_new — libVLC 内核接口：libvlc_audio_equalizer_new
- ID：`dep.win.libvlc.libvlc_audio_equalizer_new` ｜ 类型：`reference`
- 方法签名：`libvlc_audio_equalizer_new(): Pointer?`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt LibVlcApi）：
fun libvlc_audio_equalizer_new(): Pointer?

// 调用示例（JNA Native.load("libvlc", LibVlcApi::class.java)）：
val result = vlc.libvlc_audio_equalizer_new()
```

### libvlc_audio_equalizer_set_preamp — libVLC 内核接口：libvlc_audio_equalizer_set_preamp
- ID：`dep.win.libvlc.libvlc_audio_equalizer_set_preamp` ｜ 类型：`reference`
- 方法签名：`libvlc_audio_equalizer_set_preamp(eq: Pointer?, preamp: Float): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt LibVlcApi）：
fun libvlc_audio_equalizer_set_preamp(eq: Pointer?, preamp: Float): Int

// 调用示例（JNA Native.load("libvlc", LibVlcApi::class.java)）：
val result = vlc.libvlc_audio_equalizer_set_preamp(ptr, 1f)
```

### libvlc_audio_equalizer_set_amp_at_index — libVLC 内核接口：libvlc_audio_equalizer_set_amp_at_index
- ID：`dep.win.libvlc.libvlc_audio_equalizer_set_amp_at_index` ｜ 类型：`reference`
- 方法签名：`libvlc_audio_equalizer_set_amp_at_index(eq: Pointer?, amp: Float, index: Int): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt LibVlcApi）：
fun libvlc_audio_equalizer_set_amp_at_index(eq: Pointer?, amp: Float, index: Int): Int

// 调用示例（JNA Native.load("libvlc", LibVlcApi::class.java)）：
val result = vlc.libvlc_audio_equalizer_set_amp_at_index(ptr, 1f, 0)
```

### mpv: mpv_create — MPV 内核接口：mpv_create（MpvLib）
- ID：`dep.win.mpv.MpvLib.mpv_create` ｜ 类型：`reference`
- 方法签名：`mpv_create(): Pointer?`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（MpvBridge.kt MpvLib）：
fun mpv_create(): Pointer?

// 调用示例：
lib.mpv_create()
```

### mpv: mpv_initialize — MPV 内核接口：mpv_initialize（MpvLib）
- ID：`dep.win.mpv.MpvLib.mpv_initialize` ｜ 类型：`reference`
- 方法签名：`mpv_initialize(ctx: Pointer?): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（MpvBridge.kt MpvLib）：
fun mpv_initialize(ctx: Pointer?): Int

// 调用示例：
lib.mpv_initialize(h)
```

### mpv: mpv_set_option_string — MPV 内核接口：mpv_set_option_string（MpvLib）
- ID：`dep.win.mpv.MpvLib.mpv_set_option_string` ｜ 类型：`reference`
- 方法签名：`mpv_set_option_string(ctx: Pointer?, name: String?, data: String?): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（MpvBridge.kt MpvLib）：
fun mpv_set_option_string(ctx: Pointer?, name: String?, data: String?): Int

// 调用示例：
lib.mpv_set_option_string(h, "pause", "pause")
```

### mpv: mpv_set_property_string — MPV 内核接口：mpv_set_property_string（MpvLib）
- ID：`dep.win.mpv.MpvLib.mpv_set_property_string` ｜ 类型：`reference`
- 方法签名：`mpv_set_property_string(ctx: Pointer?, name: String?, data: String?): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（MpvBridge.kt MpvLib）：
fun mpv_set_property_string(ctx: Pointer?, name: String?, data: String?): Int

// 调用示例：
lib.mpv_set_property_string(h, "pause", "pause")
```

### mpv: mpv_get_property_string — MPV 内核接口：mpv_get_property_string（MpvLib）
- ID：`dep.win.mpv.MpvLib.mpv_get_property_string` ｜ 类型：`reference`
- 方法签名：`mpv_get_property_string(ctx: Pointer?, name: String?): Pointer?`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（MpvBridge.kt MpvLib）：
fun mpv_get_property_string(ctx: Pointer?, name: String?): Pointer?

// 调用示例：
lib.mpv_get_property_string(h, "pause")
```

### mpv: mpv_command_string — MPV 内核接口：mpv_command_string（MpvLib）
- ID：`dep.win.mpv.MpvLib.mpv_command_string` ｜ 类型：`reference`
- 方法签名：`mpv_command_string(ctx: Pointer?, args: String?): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（MpvBridge.kt MpvLib）：
fun mpv_command_string(ctx: Pointer?, args: String?): Int

// 调用示例：
lib.mpv_command_string(h, "pause")
```

### mpv: mpv_command — MPV 内核接口：mpv_command（MpvLib）
- ID：`dep.win.mpv.MpvLib.mpv_command` ｜ 类型：`reference`
- 方法签名：`mpv_command(ctx: Pointer?, args: Array<String?>): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（MpvBridge.kt MpvLib）：
fun mpv_command(ctx: Pointer?, args: Array<String?>): Int

// 调用示例：
lib.mpv_command(h, arrayOf("loadfile", "https://"))
```

### mpv: mpv_request_log_messages — MPV 内核接口：mpv_request_log_messages（MpvLib）
- ID：`dep.win.mpv.MpvLib.mpv_request_log_messages` ｜ 类型：`reference`
- 方法签名：`mpv_request_log_messages(ctx: Pointer?, minLevel: String?): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（MpvBridge.kt MpvLib）：
fun mpv_request_log_messages(ctx: Pointer?, minLevel: String?): Int

// 调用示例：
lib.mpv_request_log_messages(h, "pause")
```

### mpv: mpv_wait_event — MPV 内核接口：mpv_wait_event（MpvLib）
- ID：`dep.win.mpv.MpvLib.mpv_wait_event` ｜ 类型：`reference`
- 方法签名：`mpv_wait_event(ctx: Pointer?, timeout: Double): Pointer?`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（MpvBridge.kt MpvLib）：
fun mpv_wait_event(ctx: Pointer?, timeout: Double): Pointer?

// 调用示例：
lib.mpv_wait_event(h, 0.5)
```

### mpv: mpv_create — MPV 内核接口：mpv_create（MpvApi）
- ID：`dep.win.mpv.MpvApi.mpv_create` ｜ 类型：`reference`
- 方法签名：`mpv_create(): Pointer?`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt MpvApi）：
fun mpv_create(): Pointer?

// 调用示例：
lib.mpv_create()
```

### mpv: mpv_initialize — MPV 内核接口：mpv_initialize（MpvApi）
- ID：`dep.win.mpv.MpvApi.mpv_initialize` ｜ 类型：`reference`
- 方法签名：`mpv_initialize(h: Pointer?): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt MpvApi）：
fun mpv_initialize(h: Pointer?): Int

// 调用示例：
lib.mpv_initialize(h)
```

### mpv: mpv_set_option_string — MPV 内核接口：mpv_set_option_string（MpvApi）
- ID：`dep.win.mpv.MpvApi.mpv_set_option_string` ｜ 类型：`reference`
- 方法签名：`mpv_set_option_string(h: Pointer?, name: String, value: String): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt MpvApi）：
fun mpv_set_option_string(h: Pointer?, name: String, value: String): Int

// 调用示例：
lib.mpv_set_option_string(h, "pause", "pause")
```

### mpv: mpv_set_property_string — MPV 内核接口：mpv_set_property_string（MpvApi）
- ID：`dep.win.mpv.MpvApi.mpv_set_property_string` ｜ 类型：`reference`
- 方法签名：`mpv_set_property_string(h: Pointer?, name: String, value: String): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt MpvApi）：
fun mpv_set_property_string(h: Pointer?, name: String, value: String): Int

// 调用示例：
lib.mpv_set_property_string(h, "pause", "pause")
```

### mpv: mpv_get_property — MPV 内核接口：mpv_get_property（MpvApi）
- ID：`dep.win.mpv.MpvApi.mpv_get_property` ｜ 类型：`reference`
- 方法签名：`mpv_get_property(h: Pointer?, name: String, format: Int, data: Pointer): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt MpvApi）：
fun mpv_get_property(h: Pointer?, name: String, format: Int, data: Pointer): Int

// 调用示例：
lib.mpv_get_property(h, "pause", 0, h)
```

### mpv: mpv_command — MPV 内核接口：mpv_command（MpvApi）
- ID：`dep.win.mpv.MpvApi.mpv_command` ｜ 类型：`reference`
- 方法签名：`mpv_command(h: Pointer?, args: Array<String>): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt MpvApi）：
fun mpv_command(h: Pointer?, args: Array<String>): Int

// 调用示例：
lib.mpv_command(h, arrayOf("loadfile", "https://"))
```

### mpv: mpv_wait_event — MPV 内核接口：mpv_wait_event（MpvApi）
- ID：`dep.win.mpv.MpvApi.mpv_wait_event` ｜ 类型：`reference`
- 方法签名：`mpv_wait_event(h: Pointer?, timeout: Double): Pointer?`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt MpvApi）：
fun mpv_wait_event(h: Pointer?, timeout: Double): Pointer?

// 调用示例：
lib.mpv_wait_event(h, 0.5)
```

### mpv: mpv_render_context_create — MPV 内核接口：mpv_render_context_create（MpvApi）
- ID：`dep.win.mpv.MpvApi.mpv_render_context_create` ｜ 类型：`reference`
- 方法签名：`mpv_render_context_create(res: PointerByReference, h: Pointer?, params: Pointer): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt MpvApi）：
fun mpv_render_context_create(res: PointerByReference, h: Pointer?, params: Pointer): Int

// 调用示例：
lib.mpv_render_context_create(h, h, h)
```

### mpv: mpv_render_context_render — MPV 内核接口：mpv_render_context_render（MpvApi）
- ID：`dep.win.mpv.MpvApi.mpv_render_context_render` ｜ 类型：`reference`
- 方法签名：`mpv_render_context_render(ctx: Pointer?, params: Pointer): Int`
- 实现代码 / 调用代码：
```kotlin
// 接口声明（WinNativePlayer.kt MpvApi）：
fun mpv_render_context_render(ctx: Pointer?, params: Pointer): Int

// 调用示例：
lib.mpv_render_context_render(h, h)
```

### user32: SetParent — Windows Win32 窗口接口：SetParent
- ID：`dep.win.user32.SetParent` ｜ 类型：`reference`
- 方法签名：`SetParent(hWndChild: com.sun.jna.Pointer?, hWndNewParent: com.sun.jna.Pointer?): com.sun.jna.Pointer?`
- 实现代码 / 调用代码：
```kotlin
// JNA Native.load('user32', User32Lib::class.java)
val user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)
user32.SetParent(/* args 对应: hWndChild: com.sun.jna.Pointer?, hWndNewParent: com.sun.jna.Pointer? */)
```

### user32: SetWindowPos — Windows Win32 窗口接口：SetWindowPos
- ID：`dep.win.user32.SetWindowPos` ｜ 类型：`reference`
- 方法签名：`SetWindowPos(hWnd: com.sun.jna.Pointer?, hWndInsertAfter: com.sun.jna.Pointer?, X: Int, Y: Int, cx: Int, cy: Int, uFlags: Int): Boolean`
- 实现代码 / 调用代码：
```kotlin
// JNA Native.load('user32', User32Lib::class.java)
val user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)
user32.SetWindowPos(/* args 对应: hWnd: com.sun.jna.Pointer?, hWndInsertAfter: com.sun.jna.Pointer?, X: Int, Y: Int, cx: Int, cy: Int, uFlags: Int */)
```

### user32: ScreenToClient — Windows Win32 窗口接口：ScreenToClient
- ID：`dep.win.user32.ScreenToClient` ｜ 类型：`reference`
- 方法签名：`ScreenToClient(hWnd: com.sun.jna.Pointer?, lpPoint: NativePoint): Boolean`
- 实现代码 / 调用代码：
```kotlin
// JNA Native.load('user32', User32Lib::class.java)
val user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)
user32.ScreenToClient(/* args 对应: hWnd: com.sun.jna.Pointer?, lpPoint: NativePoint */)
```

### user32: GetParent — Windows Win32 窗口接口：GetParent
- ID：`dep.win.user32.GetParent` ｜ 类型：`reference`
- 方法签名：`GetParent(hWnd: com.sun.jna.Pointer?): com.sun.jna.Pointer?`
- 实现代码 / 调用代码：
```kotlin
// JNA Native.load('user32', User32Lib::class.java)
val user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)
user32.GetParent(/* args 对应: hWnd: com.sun.jna.Pointer? */)
```

### user32: IsWindowVisible — Windows Win32 窗口接口：IsWindowVisible
- ID：`dep.win.user32.IsWindowVisible` ｜ 类型：`reference`
- 方法签名：`IsWindowVisible(hWnd: com.sun.jna.Pointer?): Boolean`
- 实现代码 / 调用代码：
```kotlin
// JNA Native.load('user32', User32Lib::class.java)
val user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)
user32.IsWindowVisible(/* args 对应: hWnd: com.sun.jna.Pointer? */)
```

### user32: ShowWindow — Windows Win32 窗口接口：ShowWindow
- ID：`dep.win.user32.ShowWindow` ｜ 类型：`reference`
- 方法签名：`ShowWindow(hWnd: com.sun.jna.Pointer?, nCmdShow: Int): Boolean`
- 实现代码 / 调用代码：
```kotlin
// JNA Native.load('user32', User32Lib::class.java)
val user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)
user32.ShowWindow(/* args 对应: hWnd: com.sun.jna.Pointer?, nCmdShow: Int */)
```

### user32: FindWindowA — Windows Win32 窗口接口：FindWindowA
- ID：`dep.win.user32.FindWindowA` ｜ 类型：`reference`
- 方法签名：`FindWindowA(lpClassName: String?, lpWindowName: String?): com.sun.jna.Pointer?`
- 实现代码 / 调用代码：
```kotlin
// JNA Native.load('user32', User32Lib::class.java)
val user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)
user32.FindWindowA(/* args 对应: lpClassName: String?, lpWindowName: String? */)
```

### user32: GetClientRect — Windows Win32 窗口接口：GetClientRect
- ID：`dep.win.user32.GetClientRect` ｜ 类型：`reference`
- 方法签名：`GetClientRect(hWnd: com.sun.jna.Pointer?, lpRect: NativeRect): Boolean`
- 实现代码 / 调用代码：
```kotlin
// JNA Native.load('user32', User32Lib::class.java)
val user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)
user32.GetClientRect(/* args 对应: hWnd: com.sun.jna.Pointer?, lpRect: NativeRect */)
```

### user32: SetThreadDpiAwarenessContext — Windows Win32 窗口接口：SetThreadDpiAwarenessContext
- ID：`dep.win.user32.SetThreadDpiAwarenessContext` ｜ 类型：`reference`
- 方法签名：`SetThreadDpiAwarenessContext(dpiContext: com.sun.jna.Pointer?): com.sun.jna.Pointer?`
- 实现代码 / 调用代码：
```kotlin
// JNA Native.load('user32', User32Lib::class.java)
val user32 = com.sun.jna.Native.load('user32', User32Lib::class.java)
user32.SetThreadDpiAwarenessContext(/* args 对应: dpiContext: com.sun.jna.Pointer? */)
```


## 应用与设置 Bridge API（6 项）

### app.info — 应用与系统 · 获取信息（app.info）
- ID：`bridge.app.info` ｜ 类型：`bridge` ｜ Bridge 方法：`app.info`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"app.info" -> {
                val o = JSONObject()
                o.put("platform", platformName)
                o.put("nativeWindowDecorations",false)
                o.put("version", AppTransfer.VERSION)
                o.put("name", "优幕")
                o.put("proxyBase", proxy.base)
                o.put("proxyToken", proxy.accessToken)
                o.put("dataDir", store.dir.absolutePath)
                return o
            }
```

### app.remoteConfig — 应用与系统 · 接口 app.remoteConfig
- ID：`bridge.app.remoteConfig` ｜ 类型：`bridge` ｜ Bridge 方法：`app.remoteConfig`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"app.remoteConfig" -> return remoteApp.check()
```

### app.updateLog — 应用与系统 · 接口 app.updateLog
- ID：`bridge.app.updateLog` ｜ 类型：`bridge` ｜ Bridge 方法：`app.updateLog`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"app.updateLog" -> {
                val url = "https://pub-eb04bc07615c478999ef6ea4cc366e3b.r2.dev/json/%E4%BC%98%E5%B9%95/update_log.json"
                val response = Http.request("GET", url, mapOf("Accept" to "application/json", "Cache-Control" to "no-cache"), null, 15000, true, 2L * 1024 * 1024)
                require(response.status in 200..299) { "HTTP ${response.status}" }
                return JSONArray(String(response.body, Charsets.UTF_8).removePrefix("\uFEFF"))
            }
```

### settings.all — 设置 · 获取全部（settings.all）
- ID：`bridge.settings.all` ｜ 类型：`bridge` ｜ Bridge 方法：`settings.all`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"settings.all" -> return store.settings()
```

### settings.get — 设置 · 读取（settings.get）
- ID：`bridge.settings.get` ｜ 类型：`bridge` ｜ Bridge 方法：`settings.get`
- 默认参数 / 调用参数：
```json
{
  "key": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"settings.get" -> return store.settings().opt(p.optString("key"))
```

### settings.set — 设置 · 设置（settings.set）
- ID：`bridge.settings.set` ｜ 类型：`bridge` ｜ Bridge 方法：`settings.set`
- 默认参数 / 调用参数：
```json
{
  "key": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"settings.set" -> {
                val key=p.optString("key");val value=p.opt("value")
                store.setSetting(key, value)
                if (key == "currentSource" && value is String && value.isNotBlank()) {
                    if (pluginCenter.isPluginManagedSource(value)) {
                        store.setSetting("activePluginId", value)
                        runCatching { if (modules.manifest(value) != null) modules.setEnabled(value, true) }
                    } else {
                        store.setSetting("lastNonPluginSource", value)
                        if (store.settings().optString("activePluginId", "").isNotBlank()) store.setSetting("activePluginId", "")
                        runCatching { if (modules.manifest(value) != null && !modules.isEnabled(value)) modules.setEnabled(value, true) }
                    }
                }
                remoteApp.noteUserThemeSetting(key, value)
                if(key=="downloadThreads")downloads.pump()
                return true
            }
```


## 局域网互传 Bridge API（9 项）

### lan.start — 局域网互传 · 启动（lan.start）
- ID：`bridge.lan.start` ｜ 类型：`bridge` ｜ Bridge 方法：`lan.start`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"lan.start" -> return lan.start()
```

### lan.status — 局域网互传 · 查询状态（lan.status）
- ID：`bridge.lan.status` ｜ 类型：`bridge` ｜ Bridge 方法：`lan.status`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"lan.status" -> return lan.status()
```

### lan.discover — 局域网互传 · 接口 lan.discover
- ID：`bridge.lan.discover` ｜ 类型：`bridge` ｜ Bridge 方法：`lan.discover`
- 默认参数 / 调用参数：
```json
{
  "ip": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"lan.discover" -> return lan.discover(p.optString("ip"))
```

### lan.send — 局域网互传 · 接口 lan.send
- ID：`bridge.lan.send` ｜ 类型：`bridge` ｜ Bridge 方法：`lan.send`
- 默认参数 / 调用参数：
```json
{
  "kind": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"lan.send" -> return synchronized(migrationLanLock){require(p.optString("kind")!="cache"||!downloads.migrationActive()){ "请先结束本地迁移" };lan.send(p)}
```

### lan.confirm — 局域网互传 · 接口 lan.confirm
- ID：`bridge.lan.confirm` ｜ 类型：`bridge` ｜ Bridge 方法：`lan.confirm`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"lan.confirm" -> return lan.confirm(p)
```

### lan.action — 局域网互传 · 接口 lan.action
- ID：`bridge.lan.action` ｜ 类型：`bridge` ｜ Bridge 方法：`lan.action`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"lan.action" -> return lan.action(p)
```

### lan.cancel — 局域网互传 · 取消任务（lan.cancel）
- ID：`bridge.lan.cancel` ｜ 类型：`bridge` ｜ Bridge 方法：`lan.cancel`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"lan.cancel" -> {lan.cancel();return true}
```

### lan.stop — 局域网互传 · 停止（lan.stop）
- ID：`bridge.lan.stop` ｜ 类型：`bridge` ｜ Bridge 方法：`lan.stop`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"lan.stop" -> {lan.close();return true}
```

### lan.detach — 局域网互传 · 接口 lan.detach
- ID：`bridge.lan.detach` ｜ 类型：`bridge` ｜ Bridge 方法：`lan.detach`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"lan.detach" -> {lan.detach(true);return true}
```


## 布局持久化 Bridge API（5 项）

### layout.export — 界面布局 · 导出（layout.export）
- ID：`bridge.layout.export` ｜ 类型：`bridge` ｜ Bridge 方法：`layout.export`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"layout.export" -> return store.exportLayout()
```

### layout.import — 界面布局 · 导入（layout.import）
- ID：`bridge.layout.import` ｜ 类型：`bridge` ｜ Bridge 方法：`layout.import`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"layout.import" -> return store.importLayout(p.getJSONObject("data").toString())
```

### layout.backup — 界面布局 · 接口 layout.backup
- ID：`bridge.layout.backup` ｜ 类型：`bridge` ｜ Bridge 方法：`layout.backup`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"layout.backup" -> return store.backupLayout()
```

### layout.backups — 界面布局 · 接口 layout.backups
- ID：`bridge.layout.backups` ｜ 类型：`bridge` ｜ Bridge 方法：`layout.backups`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"layout.backups" -> return store.listLayoutBackups()
```

### layout.restore — 界面布局 · 接口 layout.restore
- ID：`bridge.layout.restore` ｜ 类型：`bridge` ｜ Bridge 方法：`layout.restore`
- 默认参数 / 调用参数：
```json
{
  "name": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"layout.restore" -> return store.restoreLayout(p.getString("name"))
```


## 下载管理 Bridge API（9 项）

### downloads.list — 下载管理 · 获取列表（downloads.list）
- ID：`bridge.downloads.list` ｜ 类型：`bridge` ｜ Bridge 方法：`downloads.list`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"downloads.list" -> return downloads.list()
```

### downloads.merge — 下载管理 · 接口 downloads.merge
- ID：`bridge.downloads.merge` ｜ 类型：`bridge` ｜ Bridge 方法：`downloads.merge`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"downloads.merge" -> return downloads.merge(p)
```

### downloads.path — 下载管理 · 接口 downloads.path
- ID：`bridge.downloads.path` ｜ 类型：`bridge` ｜ Bridge 方法：`downloads.path`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"downloads.path" -> return downloads.path()
```

### downloads.migration.status — 下载管理 · 查询状态（downloads.migration.status）
- ID：`bridge.downloads.migration.status` ｜ 类型：`bridge` ｜ Bridge 方法：`downloads.migration.status`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"downloads.migration.status" -> return downloads.migrationStatus()
```

### downloads.migration.start — 下载管理 · 启动（downloads.migration.start）
- ID：`bridge.downloads.migration.start` ｜ 类型：`bridge` ｜ Bridge 方法：`downloads.migration.start`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"downloads.migration.start" -> return synchronized(migrationLanLock){
                require(platformName=="windows"){"仅 Windows 支持本地迁移"}
                val status=lan.status();require(status.optString("phase")=="idle"||status.optBoolean("finished")){"请先结束局域网传输"}
                downloads.migrationStart()
            }
```

### downloads.migration.action — 下载管理 · 接口 downloads.migration.action
- ID：`bridge.downloads.migration.action` ｜ 类型：`bridge` ｜ Bridge 方法：`downloads.migration.action`
- 默认参数 / 调用参数：
```json
{
  "action": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"downloads.migration.action" -> return downloads.migrationAction(p.getString("action"))
```

### downloads.add — 下载管理 · 新增条目（downloads.add）
- ID：`bridge.downloads.add` ｜ 类型：`bridge` ｜ Bridge 方法：`downloads.add`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"downloads.add" -> return downloads.add(p)
```

### downloads.action — 下载管理 · 接口 downloads.action
- ID：`bridge.downloads.action` ｜ 类型：`bridge` ｜ Bridge 方法：`downloads.action`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"downloads.action" -> return downloads.action(p)
```

### downloads.play — 下载管理 · 解析播放地址（downloads.play）
- ID：`bridge.downloads.play` ｜ 类型：`bridge` ｜ Bridge 方法：`downloads.play`
- 默认参数 / 调用参数：
```json
{
  "id": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"downloads.play" -> return downloads.play(p.getString("id"))
```


## 主题 Bridge API（10 项）

### themes.list — 主题外观 · 获取列表（themes.list）
- ID：`bridge.themes.list` ｜ 类型：`bridge` ｜ Bridge 方法：`themes.list`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"themes.list" -> return themes.list()
```

### themes.css — 主题外观 · 接口 themes.css
- ID：`bridge.themes.css` ｜ 类型：`bridge` ｜ Bridge 方法：`themes.css`
- 默认参数 / 调用参数：
```json
{
  "id": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"themes.css" -> return themes.css(p.optString("id"))
```

### themes.install — 主题外观 · 安装（themes.install）
- ID：`bridge.themes.install` ｜ 类型：`bridge` ｜ Bridge 方法：`themes.install`
- 默认参数 / 调用参数：
```json
{
  "base64": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"themes.install" -> {
                val bytes = Compat.b64Decode(p.optString("base64"))
                return themes.installZip(bytes, null, null, "local")
            }
```

### themes.installUrl — 主题外观 · 接口 themes.installUrl
- ID：`bridge.themes.installUrl` ｜ 类型：`bridge` ｜ Bridge 方法：`themes.installUrl`
- 默认参数 / 调用参数：
```json
{
  "url": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"themes.installUrl" -> return themes.installFromUrl(p.optString("url"), null, null)
```

### themes.remoteCatalog — 主题外观 · 接口 themes.remoteCatalog
- ID：`bridge.themes.remoteCatalog` ｜ 类型：`bridge` ｜ Bridge 方法：`themes.remoteCatalog`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"themes.remoteCatalog" -> return themes.remoteCatalog()
```

### themes.previewCss — 主题外观 · 接口 themes.previewCss
- ID：`bridge.themes.previewCss` ｜ 类型：`bridge` ｜ Bridge 方法：`themes.previewCss`
- 默认参数 / 调用参数：
```json
{
  "url": "",
  "localId": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"themes.previewCss" -> return themes.previewRemoteCss(p.optString("url"), p.optString("localId").ifBlank { null })
```

### themes.installRemote — 主题外观 · 接口 themes.installRemote
- ID：`bridge.themes.installRemote` ｜ 类型：`bridge` ｜ Bridge 方法：`themes.installRemote`
- 默认参数 / 调用参数：
```json
{
  "url": "",
  "title": "",
  "desc": "",
  "localId": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"themes.installRemote" -> return themes.installFromRemote(p.optString("url"), p.optString("title"), p.optString("desc"), p.optString("localId").ifBlank { null }) { recv, total ->
                runCatching { eventSink?.invoke("themeDownload", JSONObject().put("id", p.optString("localId")).put("received", recv).put("total", total).toString()) }
            }
```

### themes.export — 主题外观 · 导出（themes.export）
- ID：`bridge.themes.export` ｜ 类型：`bridge` ｜ Bridge 方法：`themes.export`
- 默认参数 / 调用参数：
```json
{
  "css": "",
  "name": "",
  "id": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"themes.export" -> {
                val built = if(p.optString("css").isNotBlank()) {
                    val pair = themes.buildThemeZip(p.optString("name"), p.optString("css"))
                    val safe = (p.optString("name").ifBlank { "优幕外观主题" }).replace(Regex("[\\\\/:*?\"<>|]"), "_")
                    Pair(pair.first, (if(safe.endsWith(".zip", true)) safe else safe + ".zip"))
                } else themes.exportZip(p.optString("id"))
                return JSONObject().put("name", built.second).put("base64", Compat.b64Encode(built.first))
            }
```

### themes.installCss — 主题外观 · 接口 themes.installCss
- ID：`bridge.themes.installCss` ｜ 类型：`bridge` ｜ Bridge 方法：`themes.installCss`
- 默认参数 / 调用参数：
```json
{
  "name": "",
  "css": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"themes.installCss" -> {
                val pair = themes.buildThemeZip(p.optString("name"), p.optString("css"))
                return themes.installZip(pair.first, pair.second, p.optString("name"), "local")
            }
```

### themes.delete — 主题外观 · 删除（themes.delete）
- ID：`bridge.themes.delete` ｜ 类型：`bridge` ｜ Bridge 方法：`themes.delete`
- 默认参数 / 调用参数：
```json
{
  "id": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"themes.delete" -> {
                val id = ThemeStore.normalizeId(p.optString("id")) ?: error("主题 ID 无效")
                themes.delete(id)
                if (store.settings().optString("appearance") == id) {
                    store.setSetting("appearance", "studio")
                    remoteApp.noteUserThemeSetting("appearance", "studio")
                }
                return true
            }
```


## 历史与收藏 Bridge API（5 项）

### history.list — 观看历史 · 获取列表（history.list）
- ID：`bridge.history.list` ｜ 类型：`bridge` ｜ Bridge 方法：`history.list`
- 默认参数 / 调用参数：
```json
{
  "query": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"history.list" -> return store.list("history.json", p.optString("query"))
```

### history.upsert — 观看历史 · 接口 history.upsert
- ID：`bridge.history.upsert` ｜ 类型：`bridge` ｜ Bridge 方法：`history.upsert`
- 默认参数 / 调用参数：
```json
{
  "item": {}
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"history.upsert" -> {
                val item = p.optJSONObject("item") ?: JSONObject()
                item.put("updatedAt", System.currentTimeMillis())
                stampBizType(item)
                store.upsert("history.json", item, "dramaId", true)
                return true
            }
```

### history.remove — 观看历史 · 移除（history.remove）
- ID：`bridge.history.remove` ｜ 类型：`bridge` ｜ Bridge 方法：`history.remove`
- 默认参数 / 调用参数：
```json
{
  "ids": []
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"history.remove" -> { store.remove("history.json", p.optJSONArray("ids") ?: JSONArray(), "dramaId"); return true }
```

### history.clear — 观看历史 · 清除记录（history.clear）
- ID：`bridge.history.clear` ｜ 类型：`bridge` ｜ Bridge 方法：`history.clear`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"history.clear" -> { store.clear("history.json"); return true }
```

### history.reorder — 观看历史 · 接口 history.reorder
- ID：`bridge.history.reorder` ｜ 类型：`bridge` ｜ Bridge 方法：`history.reorder`
- 默认参数 / 调用参数：
```json
{
  "ids": []
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"history.reorder" -> { store.reorder("history.json", p.optJSONArray("ids") ?: JSONArray(), "dramaId"); return true }
```


## 弹幕 Bridge API（2 项）

### danmaku.fetch — 弹幕 · 接口 danmaku.fetch
- ID：`bridge.danmaku.fetch` ｜ 类型：`bridge` ｜ Bridge 方法：`danmaku.fetch`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"danmaku.fetch" -> return danmaku.fetch(p)
```

### danmaku.autoMatch — 弹幕 · 接口 danmaku.autoMatch
- ID：`bridge.danmaku.autoMatch` ｜ 类型：`bridge` ｜ Bridge 方法：`danmaku.autoMatch`
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"danmaku.autoMatch" -> return autoDanmaku.match(p)
```


## 网络与代理 Bridge API（4 项）

### proxy.speed — 内置代理 · 接口 proxy.speed
- ID：`bridge.proxy.speed` ｜ 类型：`bridge` ｜ Bridge 方法：`proxy.speed`
- 默认参数 / 调用参数：
```json
{
  "meter": ""
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"proxy.speed" -> return proxy.speed(p.optString("meter"))
```

### proxy.prepare — 内置代理 · 接口 proxy.prepare
- ID：`bridge.proxy.prepare` ｜ 类型：`bridge` ｜ Bridge 方法：`proxy.prepare`
- 默认参数 / 调用参数：
```json
{
  "headers": {},
  "url": "",
  "referer": "",
  "playlist": "",
  "hls": false,
  "measure": false
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"proxy.prepare" -> {
                val headers = HashMap<String, String>()
                p.optJSONObject("headers")?.let { hs -> for (k in hs.keys()) headers[k] = hs.optString(k) }
                return proxy.prepare(p.optString("url"), p.optString("referer"), headers,
                    p.optString("playlist").takeIf { it.isNotBlank() }, p.optBoolean("hls", false),p.optBoolean("measure"))
            }
```

### proxy.url — 内置代理 · 接口 proxy.url
- ID：`bridge.proxy.url` ｜ 类型：`bridge` ｜ Bridge 方法：`proxy.url`
- 默认参数 / 调用参数：
```json
{
  "headers": {},
  "url": "",
  "referer": "",
  "playlist": "",
  "hls": false
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"proxy.url" -> {
                val headers = HashMap<String, String>()
                p.optJSONObject("headers")?.let { hs -> for (k in hs.keys()) headers[k] = hs.optString(k) }
                return proxy.urlFor(p.optString("url"), p.optString("referer"), headers,
                    p.optString("playlist").takeIf { it.isNotBlank() }, p.optBoolean("hls", false))
            }
```

### net.request — 网络请求 · 接口 net.request
- ID：`bridge.net.request` ｜ 类型：`bridge` ｜ Bridge 方法：`net.request`
- 默认参数 / 调用参数：
```json
{
  "method": "GET",
  "url": "https://example.com",
  "headers": {}
}
```
- 实现代码 / 调用代码：
```kotlin
// Kotlin 实现（Core.kt）：
"net.request" -> {
                val headers = HashMap<String, String>()
                p.optJSONObject("headers")?.let { hs -> for (k in hs.keys()) headers[k] = hs.optString(k) }
                val body = p.optString("body").takeIf { it.isNotEmpty() }?.toByteArray(Charsets.UTF_8)
                val r = Http.request(
                    p.optString("method", "GET"), p.optString("url"), headers, body,
                    p.optLong("timeoutMs", 15000), true
                )
                val o = JSONObject()
                o.put("status", r.status)
                o.put("body", Http.decodeText(r))
                o.put("finalUrl", r.finalUrl)
                return o
            }
```
