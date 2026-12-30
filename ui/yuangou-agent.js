/*
 * 优幕 · 源构工坊本地工作区 Agent（豆包办公模式同款工作方式）
 * - 每个任务拥有本地磁盘工作文件夹（Windows 默认 文档/UYouMu-YuanGou/<任务>；Android 为应用数据目录下 YuanGouWorkspaces/<任务>）
 * - AI 不再一次性输出几万字代码 JSON，而是像本地 Agent 一样一步步调用工具：
 *   查看样本索引 / 正则搜索本地 HTML / 分段读文件 / 按需抓网页 / 局部 patch 或分段 append 写 main.js / 本地沙箱实测 / 完成交付
 * - 每次 AI 输出只需一个短 JSON（通常几百 Token，10~30 秒返回），从根本上避免 34k 输入 + 11k 输出导致的 210s 超时。
 * - 多轮上下文自动压缩、session.json 落盘支持重启断点恢复、所有步骤实时同步到软件日志与本地 agent.log。
 */
(function () {
  "use strict";
  var D = null; // 依赖由首次 execute 时从 window.__YuanGouDeps 绑定

  function deps() {
    if (!D) D = window.__YuanGouDeps || {};
    return D;
  }
  function eng() { return window.YuanGouEngine; }

  function nowTimeStr() {
    var d = new Date();
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
  }
  function shortObj(o, n) {
    var s;
    try { s = JSON.stringify(o); } catch (_) { s = String(o); }
    n = n || 240;
    return s.length > n ? s.slice(0, n) + "…" : s;
  }
  function sigOf(mf, main) {
    var s = JSON.stringify(mf || {}) + "\n@@MAIN@@\n" + String(main || "");
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return s.length + ":" + (h >>> 0).toString(36);
  }
  function checkJsSyntax(code) {
    try {
      /* 仅编译校验语法不执行（生成代码要求同步非模块语法，支持 module/exports/__exports 自由变量） */
      new Function("module", "exports", "__exports", "host", "console", String(code || "") + "\n;true;");
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message || String(e) };
    }
  }

  /* ================= 本地工作区文件桥（原生 yg.ws* 优先；无原生桥环境自动用内存虚拟盘兜底便于测试） ================= */
  var MEM_WS = { dirs: {} }; // dir -> { files: {rel: text}, b64: {rel: base64}, appendBuf: {} }
  var WS_BACKEND = { native: null };

  function normRel(p) {
    var s = String(p || "main.js").replace(/\\/g, "/").trim();
    s = s.replace(/^\/+/, "").replace(/^\.\//, "");
    if (!s || s === ".") s = "main.js";
    if (s.indexOf("..") !== -1 || /^[a-zA-Z]:/.test(s)) throw new Error("禁止访问工作目录之外的路径：" + p);
    return s;
  }

  async function wsInitRaw(task, workspaceRoot) {
    var Engine = eng();
    if (task.workspaceDir) {
      try {
        if (WS_BACKEND.native === false) {
          var m0 = MEM_WS.dirs[task.workspaceDir];
          if (m0) return task.workspaceDir;
        } else {
          var r0 = await D.call("yg.wsList", { dir: task.workspaceDir });
          if (r0 && r0.ok !== false) { WS_BACKEND.native = true; return task.workspaceDir; }
        }
      } catch (_) {}
    }
    try {
      var r = await D.call("yg.wsInit", { taskId: task.id, title: task.title, workspaceRoot: workspaceRoot || "" });
      if (r && r.dir) { WS_BACKEND.native = true; return r.dir; }
      WS_BACKEND.native = false;
    } catch (e) {
      WS_BACKEND.native = false;
    }
    var dir = "MEM_WORKSPACE/" + String(task.id).replace(/[^A-Za-z0-9_-]/g, "");
    if (!MEM_WS.dirs[dir]) MEM_WS.dirs[dir] = { files: {}, b64: {} };
    return dir;
  }

  async function wsWrite(dir, rel, text, append, base64) {
    rel = normRel(rel);
    if (WS_BACKEND.native !== false) {
      try {
        var p = { dir: dir, path: rel, append: !!append };
        if (base64 !== undefined && base64 !== null) p.base64 = base64;
        else p.text = String(text || "");
        var r = await D.call("yg.wsWrite", p);
        if (r && r.ok) return r;
      } catch (e) {
        if (WS_BACKEND.native === null) WS_BACKEND.native = false;
        else throw e;
      }
    }
    var m = MEM_WS.dirs[dir] || (MEM_WS.dirs[dir] = { files: {}, b64: {} });
    if (base64 !== undefined && base64 !== null) {
      m.b64[rel] = append && m.b64[rel] ? m.b64[rel] + base64 : base64;
    } else {
      var val = String(text || "");
      m.files[rel] = append ? (m.files[rel] || "") + val : val;
    }
    return { ok: true, size: (m.files[rel] || "").length };
  }

  async function wsRead(dir, rel, offset, length) {
    rel = normRel(rel);
    if (WS_BACKEND.native !== false) {
      try {
        var r = await D.call("yg.wsRead", { dir: dir, path: rel, offset: offset || 0, length: length || 8000 });
        if (r && r.ok !== undefined) return r;
      } catch (e) {
        if (WS_BACKEND.native === null) WS_BACKEND.native = false;
        else throw e;
      }
    }
    var m = MEM_WS.dirs[dir] || { files: {} };
    if (m.files[rel] === undefined) return { ok: false, error: "文件不存在：" + rel, text: "", totalChars: 0, eof: true };
    var t = m.files[rel], total = t.length, off = Math.max(0, offset || 0), len = length || 8000;
    var end = Math.min(total, off + len);
    return { ok: true, text: t.substring(off, end), offset: off, totalChars: total, eof: end >= total, size: total };
  }

  async function wsReadFull(dir, rel, maxTotal) {
    maxTotal = maxTotal || 1048576;
    var r = await wsRead(dir, rel, 0, 60000);
    if (!r || !r.ok) return r || { ok: false, text: "", totalChars: 0 };
    var txt = r.text || "";
    var guard = 0;
    while (r && typeof r.totalChars === "number" && txt.length < r.totalChars && txt.length < maxTotal && guard < 40) {
      guard++;
      var next = await wsRead(dir, rel, txt.length, 60000);
      if (!next || !next.ok || !(next.text || "").length) break;
      txt += next.text;
      r = next;
    }
    return { ok: true, text: txt, totalChars: txt.length, eof: true };
  }

  function sessionSaveJson(curMsgs, step) {
    var arr = curMsgs;
    var str = JSON.stringify({ updatedAt: new Date().toISOString(), step: step, messages: arr });
    var guard = 0;
    while (str.length > 60000 && arr.length > 4 && guard < 60) {
      guard++;
      // 保留首条简报与最近 N 条，去掉中间部分最老消息
      arr = [arr[0]].concat(arr.slice(2));
      str = JSON.stringify({ updatedAt: new Date().toISOString(), step: step, messages: arr });
    }
    if (str.length > 62000) str = JSON.stringify({ updatedAt: new Date().toISOString(), step: step, messages: [curMsgs[0], curMsgs[curMsgs.length - 1]] });
    return str;
  }

  async function wsReadB64(dir, rel) {
    rel = normRel(rel);
    if (WS_BACKEND.native !== false) {
      try {
        var r = await D.call("yg.wsRead", { dir: dir, path: rel, asBase64: true });
        if (r && r.ok && r.base64) return r.base64;
      } catch (e) {}
    }
    var m = MEM_WS.dirs[dir] || { b64: {} };
    return m.b64[rel] || "";
  }

  async function wsList(dir) {
    if (WS_BACKEND.native !== false) {
      try {
        var r = await D.call("yg.wsList", { dir: dir });
        if (r && r.ok && Array.isArray(r.files)) return r.files;
      } catch (e) {
        if (WS_BACKEND.native === null) WS_BACKEND.native = false;
      }
    }
    var m = MEM_WS.dirs[dir] || { files: {} };
    return Object.keys(m.files).map(function (k) { return { path: k, size: m.files[k].length, isDir: false, mtime: Date.now() }; }).sort(function (a, b) { return a.path < b.path ? -1 : 1; });
  }

  async function wsAppendLog(dir, line) {
    try { await wsWrite(dir, "agent.log", "[" + nowTimeStr() + "] " + line + "\n", true); } catch (_) {}
  }

  /* ================= 工具 JSON 解析（容错围栏、字符串内裸换行、参数平铺） ================= */
  function relaxedJsonParse(str) {
    try { return JSON.parse(str); } catch (_) {}
    var out = "", inStr = false, esc = false;
    for (var i = 0; i < str.length; i++) {
      var ch = str[i];
      if (inStr) {
        if (esc) { out += ch; esc = false; continue; }
        if (ch === "\\") { out += ch; esc = true; continue; }
        if (ch === '"') { inStr = false; out += ch; continue; }
        if (ch === "\n") { out += "\\n"; continue; }
        if (ch === "\r") { out += "\\r"; continue; }
        if (ch === "\t") { out += "\\t"; continue; }
        out += ch;
      } else {
        if (ch === '"') inStr = true;
        out += ch;
      }
    }
    return JSON.parse(out);
  }

  function parseToolCall(text) {
    var s = String(text || "").trim();
    s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    var candidates = [s];
    var depth = 0, start = -1, inS = false, esc = false;
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (inS) {
        if (esc) esc = false;
        else if (c === "\\") esc = true;
        else if (c === '"') inS = false;
        continue;
      }
      if (c === '"') { inS = true; continue; }
      if (c === "{") { if (depth === 0) start = i; depth++; }
      else if (c === "}") {
        if (depth > 0) depth--;
        if (depth === 0 && start >= 0) { candidates.push(s.slice(start, i + 1)); start = -1; }
      }
    }
    for (var k = 0; k < candidates.length; k++) {
      try {
        var o = relaxedJsonParse(candidates[k]);
        if (!o || typeof o !== "object") continue;
        var tool = o.tool || o.action || (typeof o.name === "string" && /^[a-z_]+$/.test(o.name) ? o.name : "");
        if (!tool) continue;
        var args = o.args && typeof o.args === "object" ? o.args : {};
        if (!o.args) {
          Object.keys(o).forEach(function (key) {
            if (key !== "thought" && key !== "tool" && key !== "action" && key !== "name") args[key] = o[key];
          });
        }
        return { thought: String(o.thought || o.message || o.note || ""), tool: String(tool), args: args };
      } catch (_) {}
    }
    return null;
  }

  /* ================= 上下文压缩（保留首条任务简报 + 早期摘要 + 最近完整工具交互） ================= */
  function compactMessages(messages, ctxLimit) {
    var budget = Math.max(36000, Math.min(190000, Math.floor((ctxLimit || 128000) * 1.45)));
    var total = 0;
    messages.forEach(function (m) { total += String(m.content || "").length; });
    if (total <= budget) return messages;
    var head = messages[0];
    var headContent = String(head.content || "");
    if (headContent.length > 20000) headContent = headContent.slice(0, 20000) + "\n（首条简报过长已截断，完整需求在工作区 requirement.md，用 read_file 查看）";
    var recent = [], rSum = 0, limitR = Math.floor(budget * 0.72);
    for (var i = messages.length - 1; i >= 1; i--) {
      var m = messages[i], l = String(m.content || "").length;
      if (recent.length >= 10 && rSum + l > limitR) break;
      if (recent.length < 2 || rSum + l <= limitR) {
        var c = String(m.content || "");
        if (c.length > 14000) c = c.slice(0, 7000) + "\n…（历史单条内容中间省略，原文件已在工作区）…\n" + c.slice(-7000);
        recent.unshift({ role: m.role, content: c });
        rSum += c.length;
      } else break;
    }
    var cutoffIdx = messages.length - recent.length;
    var digests = [];
    for (var j = 1; j < cutoffIdx && j <= 120; j++) {
      var mm = messages[j];
      var txt = String(mm.content || "").replace(/\s+/g, " ");
      digests.push((mm.role === "assistant" ? "[AI动作] " : "[工具结果] ") + txt.slice(0, 150));
    }
    var summary = "【系统自动压缩的早期工作记录摘要（完整笔记见 notes.md、代码见 main.js、报告见 report.json）】\n" +
      (digests.length > 40 ? "（更早 " + (digests.length - 40) + " 条已归档省略）\n" + digests.slice(-40).join("\n") : digests.join("\n"));
    return [{ role: "user", content: headContent }, { role: "user", content: summary }].concat(recent);
  }

  /* ================= 工具执行器 ================= */
  var WRITABLE_DOCS = { "main.js": true, "manifest.json": true, "notes.md": true, "plan.md": true, "requirement_notes.md": true, "ui/index.html": true };

  function assertEditable(rel) {
    if (!WRITABLE_DOCS[rel]) throw new Error("工具仅允许编写 main.js / manifest.json / ui/index.html（插件自定义界面）/ notes.md / plan.md（当前请求：" + rel + "）。样本与系统文件由本地引擎管理，请用 read_file/grep_samples 读取。");
  }

  function makeDefaultManifest(task, baseHint) {
    var kind = task.kind || "vs";
    return {
      id: ("yg_" + kind + "_" + String(task.id).replace(/[^a-zA-Z0-9]/g, "").slice(-8)).slice(0, 40),
      name: String(task.title || "源构规则").slice(0, 24),
      title: String(task.title || "源构规则").slice(0, 24),
      version: "1.0.0",
      type: kind === "vs" ? "video" : "plugin",
      baseUrl: baseHint || "",
      description: task.requirement ? String(task.requirement).slice(0, 60) : "源构工坊生成",
      capabilities: ["categories", "catalogPage", "search", "detail"]
    };
  }

  async function runAgentTool(task, callInfo, st) {
    var tool = String(callInfo.tool || "").trim();
    var a = callInfo.args || {};
    var dir = st.dir;
    if (tool === "write_file" || tool === "append_file" || tool === "patch_file" || tool === "update_notes") st.noEditSteps = 0;
    else st.noEditSteps = (st.noEditSteps || 0) + 1;

    if (tool === "list_files") {
      var files = await wsList(dir);
      var idxR = await wsRead(dir, "samples/index.json", 0, 20000);
      var sampleIdx = "";
      if (idxR.ok) { try { sampleIdx = JSON.stringify(JSON.parse(idxR.text), null, 1); } catch (_) { sampleIdx = idxR.text.slice(0, 4000); } }
      var mainR = await wsRead(dir, "main.js", 0, 1000);
      var mainInfo = "尚未创建 main.js";
      if (mainR.ok) {
        var fullM = (await wsReadFull(dir, "main.js")).text || "";
        var fns = [], re = /function\s+([A-Za-z_$][\w$]*)\s*\(/g, mm;
        while ((mm = re.exec(fullM)) && fns.length < 40) fns.push(mm[1]);
        mainInfo = "main.js 已存在：" + fullM.length + " 字符，函数列表：" + (fns.join(", ") || "未检测到具名 function（请确认导出函数已定义）");
      }
      var notesR = await wsRead(dir, "notes.md", 0, 2600);
      var fl = files.slice(0, 120).map(function (f) { return (f.isDir ? "[目录] " : "") + f.path + (f.isDir ? "" : " (" + f.size + " B)"); }).join("\n");
      return { output: "工作目录：\n" + fl + "\n\n【样本索引 samples/index.json】\n" + (sampleIdx || "（暂无样本索引）") + "\n\n【代码状态】\n" + mainInfo + "\n\n【当前 notes.md 摘要】\n" + (notesR.ok ? notesR.text : "（空）") };
    }

    if (tool === "read_file") {
      var rp = normRel(a.path || "main.js");
      var rFull = await wsRead(dir, rp, 0, 1);
      if (!rFull.ok) return { ok: false, output: "读取失败：" + (rFull.error || ("文件 " + rp + " 不存在，可用 list_files 查看已有文件")) };
      var len0 = a.length !== undefined ? Number(a.length) : 6000;
      len0 = Math.max(200, Math.min(10000, isFinite(len0) ? len0 : 6000));
      var off0 = a.offset !== undefined ? Number(a.offset) : 0;
      if (!isFinite(off0)) off0 = 0;
      var total0 = rFull.totalChars || 0;
      if (off0 < 0) off0 = Math.max(0, total0 + off0);
      if (off0 > total0) off0 = Math.max(0, total0 - 500);
      var rr = await wsRead(dir, rp, Math.floor(off0), Math.floor(len0));
      return { output: "【文件 " + rp + " | 字符位置 " + rr.offset + " ~ " + (rr.offset + rr.text.length) + " / 共 " + rr.totalChars + " 字符" + (rr.eof ? "（已到末尾）" : "（未读完，可继续 read_file 调整 offset）") + "】\n注意：用 patch_file 时 oldText 请原样复制下文内容。\n" + rr.text };
    }

    if (tool === "grep_samples") {
      var pat = String(a.pattern || a.regex || "").trim();
      if (!pat) return { ok: false, output: "缺少 pattern 参数" };
      var re;
      try { re = new RegExp(pat, "gi"); } catch (e1) {
        try { re = new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"); } catch (e2) { return { ok: false, output: "正则无效：" + e1.message + "，请修正 pattern（普通关键词直接写文字即可）" }; }
      }
      var ctxLen = Math.max(40, Math.min(400, Number(a.context) || 160));
      var maxM = Math.max(1, Math.min(25, Number(a.maxMatches) || 10));
      var targetFiles = [];
      if (a.path) targetFiles = [normRel(a.path)];
      else {
        var fls = await wsList(dir);
        fls.forEach(function (f) { if (!f.isDir && f.path.indexOf("samples/") === 0 && /\.(html|htm|json|txt)$/i.test(f.path)) targetFiles.push(f.path); });
      }
      var results = [], totalOut = 0, filesWithMatch = 0;
      for (var fi = 0; fi < targetFiles.length; fi++) {
        if (results.length >= maxM || totalOut > 11000) break;
        var fr = await wsReadFull(dir, targetFiles[fi]);
        if (!fr.ok) continue;
        var content = fr.text, localCount = 0, m;
        re.lastIndex = 0;
        while ((m = re.exec(content)) !== null && localCount < maxM && results.length < maxM && totalOut < 11000) {
          var sIdx = Math.max(0, m.index - ctxLen), eIdx = Math.min(content.length, m.index + m[0].length + ctxLen);
          var snip = content.slice(sIdx, eIdx).replace(/\s+/g, " ");
          var block = "· " + targetFiles[fi] + " @字符 " + m.index + "：…" + snip + "…";
          results.push(block);
          totalOut += block.length;
          localCount++;
          if (m[0].length === 0) re.lastIndex++;
        }
        if (localCount > 0) filesWithMatch++;
      }
      if (!results.length) return { output: "在 " + targetFiles.length + " 个文件中未匹配到正则 /" + pat + "/。建议：换更短的特征词（如 class 名片段、data- 属性名、player、vod、m3u8 等），或先用 list_files 确认样本文件名。" };
      return { output: "共找到至少 " + results.length + " 处匹配（涉及 " + filesWithMatch + " 个文件，展示前 " + results.length + " 处）：\n" + results.join("\n") + (results.length >= maxM ? "\n（已达本次最大返回条数，如需更精确结果请缩小 pattern 范围或限定 path）" : "") };
    }

    if (tool === "http_fetch") {
      var url = String(a.url || "").trim();
      if (!/^https?:\/\//i.test(url)) url = "https://" + url.replace(/^\/+/, "");
      var method = String(a.method || "GET").toUpperCase();
      var ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
      var hs = Object.assign({ "User-Agent": ua, "Accept-Language": "zh-CN,zh;q=0.9", "Referer": st.baseHint.replace(/\/+$/, "") + "/" }, a.headers || {});
      if (task.cookie && !hs.Cookie) hs.Cookie = task.cookie;
      var res = await D.ygHttp({ url: url, method: method, headers: hs, body: a.body ? String(a.body) : undefined, timeoutMs: 28000, maxBodyBytes: 5 * 1024 * 1024 });
      var bodyTxt = String(res.text || res.body || "");
      var fname = String(a.saveAs || ("fetch_" + Date.now().toString(36) + ".html")).replace(/[^A-Za-z0-9._-]/g, "_");
      if (fname.indexOf(".") === -1) fname += ".html";
      var relSave = "samples/" + fname;
      await wsWrite(dir, relSave, bodyTxt, false);
      // 更新样本索引
      var idxArr = [];
      try { var ir = await wsRead(dir, "samples/index.json", 0, 50000); if (ir.ok) idxArr = JSON.parse(ir.text) || []; } catch (_) {}
      if (!Array.isArray(idxArr)) idxArr = [];
      idxArr = idxArr.filter(function (x) { return x && x.file !== relSave; });
      idxArr.push({ file: relSave, label: "AI 按需抓取 (" + method + ")", url: url, status: res.status, chars: bodyTxt.length });
      await wsWrite(dir, "samples/index.json", JSON.stringify(idxArr, null, 2), false);
      var pvLen = Math.max(800, Math.min(8000, Number(a.previewLen) || 4500));
      var ct = "";
      try { var hh = res.headers || {}; Object.keys(hh).forEach(function (k) { if (k.toLowerCase() === "content-type") ct = hh[k]; }); } catch (_) {}
      return { output: "HTTP 状态：" + res.status + " | Content-Type：" + ct + " | 最终 URL：" + (res.url || url) + "\n完整返回已保存到本地工作文件夹：" + relSave + "（共 " + bodyTxt.length + " 字符，之后可用 read_file/grep_samples 读取它）\n内容预览（前 " + Math.min(pvLen, bodyTxt.length) + " 字符）：\n" + bodyTxt.slice(0, pvLen) };
    }

    if (tool === "probe_url") {
      var pu = String(a.url || "").trim();
      if (!/^https?:\/\//i.test(pu)) return { ok: false, output: "请提供完整 http(s):// 地址" };
      var ph = Object.assign({ "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36", "Referer": a.referer || (st.baseHint + "/") }, a.headers || {});
      var pr = await D.ygHttp({ url: pu, method: "GET", headers: ph, timeoutMs: 15000, maxBodyBytes: 262144 });
      var pct = "";
      try { Object.keys(pr.headers || {}).forEach(function (k) { if (k.toLowerCase() === "content-type") pct = pr.headers[k]; }); } catch (_) {}
      return { output: "探测结果：HTTP " + pr.status + " | Content-Type: " + pct + " | 耗时 " + (pr.elapsedMs || "?") + "ms\n前 260 字符内容（图片为二进制时乱码属正常，看 Content-Type 是否为 image/）：\n" + String(pr.text || pr.body || "").slice(0, 260) };
    }

    if (tool === "write_file") {
      var wp = normRel(a.path || "main.js");
      assertEditable(wp);
      if (typeof a.text !== "string" || !a.text.length) return { ok: false, output: "write_file 需要提供非空字符串参数 text（若文件太大请分 2~4 次：先 write_file 写第一段，再用 append_file 逐段追加）。" };
      var existed = (await wsRead(dir, wp, 0, 1)).ok;
      if (existed) {
        var oldR = await wsReadFull(dir, wp);
        await wsWrite(dir, "history/" + wp.replace(/\//g, "_") + ".bak_" + Date.now() + ".txt", oldR.text || "", false);
      }
      if (wp === "manifest.json") {
        try { JSON.parse(a.text); } catch (je) {
          return { ok: false, output: "manifest.json 不是合法 JSON（" + je.message + "），未写入。请检查引号与逗号后重新 write_file。" };
        }
      }
      await wsWrite(dir, wp, a.text, false);
      st.gatePassed = false;
      if (wp === "main.js") {
        var syn = checkJsSyntax(a.text);
        if (!syn.ok) {
          return { output: "已写入 main.js（" + a.text.length + " 字符），但【JS 语法预检未通过】：" + syn.error + "\n文件已保留供你查看。修复建议：小范围错误用 read_file 定位后 patch_file 局部修改；若因文件太长被截断导致末尾括号缺失，请用 append_file 补齐剩余函数与结尾导出语句（module.exports = __exports）。修复后调用 test_module。" };
        }
        return { output: "✅ 已写入 main.js（" + a.text.length + " 字符），JS 语法预检通过。" + (wp !== "main.js" ? "" : " 若还有函数未写完请继续 append_file 追加；完成后调用 test_module 进行本地实测。") };
      }
      return { output: "✅ 已写入 " + wp + "（" + a.text.length + " 字符）。" };
    }

    if (tool === "append_file") {
      var ap = normRel(a.path || "main.js");
      assertEditable(ap);
      if (typeof a.text !== "string" || !a.text) return { ok: false, output: "append_file 需要提供非空 text" };
      var curR = await wsReadFull(dir, ap);
      var curTxt = curR.ok ? (curR.text || "") : "";
      if (ap === "main.js" && curTxt.length + a.text.length > 180000) return { ok: false, output: "main.js 已超过 180KB，建议精简重复代码" };
      await wsWrite(dir, ap, a.text, true);
      st.gatePassed = false;
      if (ap === "main.js") {
        var merged = curTxt + a.text;
        var synA = checkJsSyntax(merged);
        return { output: "✅ 已追加 " + a.text.length + " 字符到 main.js（当前总长 " + merged.length + " 字符）。" + (synA.ok ? "当前整体 JS 语法预检通过！若全部函数已写完，请运行 test_module 实测；若还没写完可继续 append_file。" : "当前文件末尾括号尚未闭合或仍有语法未完成（分段写入中间状态属正常）：" + synA.error + "。若还有代码没写完请继续 append_file；若已写完请检查并用 patch_file 补齐。") };
      }
      return { output: "✅ 已追加到 " + ap };
    }

    if (tool === "patch_file") {
      var pp = normRel(a.path || "main.js");
      assertEditable(pp);
      var oldT = a.oldText !== undefined ? String(a.oldText) : (a.old_text !== undefined ? String(a.old_text) : "");
      var newT = a.newText !== undefined ? String(a.newText) : (a.new_text !== undefined ? String(a.new_text) : "");
      if (!oldT) return { ok: false, output: "patch_file 的 oldText 不能为空（请先用 read_file 读取原文件内容并原样复制要替换的片段）。" };
      var curP = await wsReadFull(dir, pp);
      if (!curP.ok) return { ok: false, output: "文件不存在：" + pp };
      var src = curP.text, cnt = 0, pos = 0;
      while ((pos = src.indexOf(oldT, pos)) !== -1) { cnt++; pos += Math.max(1, oldT.length); }
      if (cnt === 0) {
        var firstLine = oldT.split("\n").map(function (x) { return x.trim(); }).filter(Boolean)[0] || oldT.slice(0, 30);
        var nearIdx = src.indexOf(firstLine.slice(0, 30));
        var hint = nearIdx >= 0 ? "\n文件中相似行附近内容供参考（请严格按文件原文重新复制 oldText，注意缩进/空格/换行完全一致）：\n" + src.slice(Math.max(0, nearIdx - 80), Math.min(src.length, nearIdx + oldT.length + 160)) : "\n未找到相似片段，请先 read_file 该文件对应函数查看最新内容。";
        return { ok: false, output: "❌ patch_file 未找到匹配的 oldText（0 处匹配），未做任何修改。" + hint };
      }
      if (cnt > 1 && !a.replaceAll) {
        return { ok: false, output: "❌ oldText 在 " + pp + " 中匹配到了 " + cnt + " 处（不唯一），未修改。请把 oldText 前后多带几行上下文确保唯一匹配，或确认全部替换时传 replaceAll:true。" };
      }
      await wsWrite(dir, "history/" + pp.replace(/\//g, "_") + ".patch_" + Date.now() + ".txt", src, false);
      var nextSrc = a.replaceAll ? src.split(oldT).join(newT) : src.replace(oldT, newT);
      await wsWrite(dir, pp, nextSrc, false);
      st.gatePassed = false;
      if (pp === "main.js") {
        var synP = checkJsSyntax(nextSrc);
        return { output: "✅ 已成功替换 " + cnt + " 处（main.js 长度 " + src.length + " → " + nextSrc.length + " 字符）。" + (synP.ok ? "JS 语法预检通过。建议调用 test_module 验证修改效果。" : "注意：修改后语法预检报错：" + synP.error + "，请立即用 read_file/patch_file 修复语法。") };
      }
      return { output: "✅ 已成功替换 " + cnt + " 处到 " + pp };
    }

    if (tool === "update_notes") {
      var nc = String(a.content || "");
      await wsWrite(dir, "notes.md", nc, false);
      return { output: "✅ 已更新 notes.md 工作笔记（" + nc.length + " 字）。" };
    }

    if (tool === "view_image") {
      var idxV = Math.max(1, Math.round(Number(a.index) || 1));
      var item = st.imageRefs[idxV - 1];
      if (!item) return { ok: false, output: "没有第 " + idxV + " 张图片（当前共 " + st.imageRefs.length + " 张参考图片）" };
      var b64 = await wsReadB64(dir, item.file);
      if (b64) st.nextImages.push({ base64: b64, mime: item.mime || "image/jpeg", dataUrl: "data:" + (item.mime || "image/jpeg") + ";base64," + b64 });
      else if (item.base64) st.nextImages.push(item);
      return { output: "已将第 " + idxV + " 张参考图片（" + item.file + "）附在本次结果中供你查看。" };
    }

    if (tool === "test_module") {
      var mfR = await wsReadFull(dir, "manifest.json");
      var mainR2 = await wsReadFull(dir, "main.js");
      if (!mainR2.ok || !(mainR2.text || "").trim()) return { ok: false, output: "本地还没有 main.js 代码，请先用 write_file / append_file 编写完整代码后再 test_module。" };
      var mainCode = mainR2.text;
      if (mainCode.length < 1500) return { ok: false, output: "main.js 仅 " + mainCode.length + " 字符，明显是未写完的残缺代码，请用 append_file 继续补齐所有必需函数与导出逻辑后再 test_module。" };
      var synT = checkJsSyntax(mainCode);
      if (!synT.ok) return { ok: false, output: "❌ main.js JS 语法预检失败（未进入沙箱）：" + synT.error + "\n请用 read_file 查看相关位置并用 patch_file 修复语法错误（常见于括号不配对、字符串引号未闭合）。" };
      var mfObj;
      if (mfR.ok && mfR.text.trim()) {
        try { mfObj = JSON.parse(mfR.text); } catch (me) { return { ok: false, output: "❌ manifest.json JSON 格式错误：" + me.message + "，请修正 manifest.json" }; }
      } else {
        mfObj = makeDefaultManifest(task, st.baseHint);
        await wsWrite(dir, "manifest.json", JSON.stringify(mfObj, null, 2), false);
      }
      mfObj = normalizeManifest(mfObj, task, st.baseHint);
      mfObj.name = String(mfObj.name || task.title).slice(0, 24);
      mfObj.title = mfObj.title || mfObj.name;
      await wsWrite(dir, "manifest.json", JSON.stringify(mfObj, null, 2), false);

      st.logFn("🔬 本地沙箱实测：正在临时加载 main.js（" + Math.round(mainCode.length / 1024 * 10) / 10 + " KB）逐项运行分类/列表/封面/搜索/详情/播放链门禁…");
      var tmpId = D.makeTmpId(task);
      await D.uninstallTmpSafe(task.kind, tmpId);
      var repObj = null, installErr = null;
      try {
        var uiCode = "";
        if (task.customUi && task.kind === "plugin") { try { var uR = await wsReadFull(dir, "ui/index.html", 400000); if (uR && uR.ok) uiCode = uR.text || ""; } catch (_) {} }
        var inst = await D.installModule(task.kind, tmpId, mfObj, mainCode, false, uiCode);
        // 注意：沙箱测试时 installModule 内部会临时把 mf.id 改为 tmpId，inst.manifest 仅作沙箱副本参考，不能覆盖本地正式 manifest.json
        task.lastManifest = mfObj;
        var report = await D.runSandboxChecks(tmpId, task.kind, task, function (m) {
          st.logFn("  " + m);
        });
        repObj = report;
      } catch (ie) {
        installErr = ie;
      } finally {
        await D.uninstallTmpSafe(task.kind, tmpId);
      }

      await wsWrite(dir, "history/main_tested_" + Date.now() + ".js", mainCode, false);

      if (installErr) {
        task.lastCodeObj = { manifest: mfObj, main: mainCode, ui: (typeof uiCode === "string" ? uiCode : "") };
        task.lastMain = mainCode;
        st.gatePassed = false;
        st.logFn("✘ 本地沙箱安装/运行异常：" + (installErr.message || installErr));
        return { ok: false, output: "❌ 代码在本地沙箱加载/运行时报错（未通过）：" + (installErr.message || installErr) + "\n请检查是否有语法/运行时错误、未定义函数、async/Promise 或 ES Module 语法，用 read_file 与 patch_file 修复后重新 test_module。" };
      }

      mfObj = normalizeManifest(mfObj, task, st.baseHint);
      // 将沙箱安装规范化后的最终 manifest 同步落盘，确保 finish 读取磁盘文件计算的签名与 testedSig 完全一致
      await wsWrite(dir, "manifest.json", JSON.stringify(mfObj, null, 2), false);
      t_setLast(task, mfObj, mainCode, repObj);
      var stepsTxt = (repObj.steps || []).map(function (s) { return (s.ok ? "✔ " : "✘ ") + s.name + "：" + (s.ok ? (s.info || "通过") : (s.error || "失败")); }).join("\n");
      await wsWrite(dir, "report.json", JSON.stringify({ passed: repObj.passed, steps: repObj.steps, warnings: repObj.warnings, errorMsg: repObj.errorMsg || "", itemsSample: repObj.itemsSample, resolvedUrl: repObj.resolvedUrl, at: new Date().toISOString() }, null, 2), false);

      if (repObj.passed) {
        st.gatePassed = true;
        st.testedSig = sigOf(mfObj, mainCode);
        st.passedBundle = { manifest: mfObj, main: mainCode, report: repObj };
        st.logFn("🎉 本地实测门禁全部通过（" + (repObj.steps || []).length + " 项）！可以 finish 交付导入。");
        return { output: "🎉 本地完整实测门禁全部通过！\n" + stepsTxt + "\n" + (repObj.warnings.length ? "提示（非阻断）：" + repObj.warnings.join("；") + "\n" : "") + "\n现在请立即调用 finish 工具提交（传 summary 简述成果），不要再修改 main.js，系统会自动把它正式导入优幕。" };
      } else {
        st.gatePassed = false;
        var detail = repObj.errorMsg || repObj.steps.filter(function (s) { return !s.ok; }).map(function (s) { return s.name + ": " + s.error; }).join("；");
        st.logFn("✘ 本地实测未全过，待修复：" + String(detail || "").slice(0, 200));
        return { output: "⚠ 本地实测门禁【尚未全部通过】（未达标不会导入软件）：\n" + stepsTxt +
          "\n\n失败汇总：" + String(detail || "").slice(0, 1500) +
          (repObj.warnings.length ? "\n提示：" + repObj.warnings.join("；").slice(0, 400) : "") +
          (repObj.itemsSample ? "\n实测首条样本：" + shortObj(repObj.itemsSample, 300) : "") +
          "\n\n请只针对【失败项】用 grep_samples / read_file 核对本地样本 HTML 的真实结构或接口返回，然后用 patch_file 局部修改 main.js（已通过的函数不要动、严禁全量重写整个文件！），改完再调用 test_module。" };
      }
    }

    if (tool === "finish") {
      var mfCurR = await wsReadFull(dir, "manifest.json");
      var mainCurR = await wsReadFull(dir, "main.js");
      var mfCur = null;
      try { mfCur = mfCurR.ok ? normalizeManifest(JSON.parse(mfCurR.text), task, st.baseHint) : null; } catch (_) {}
      var mainCur = mainCurR.ok ? mainCurR.text : "";
      if (!mfCur || !mainCur || !st.gatePassed || st.testedSig !== sigOf(mfCur, mainCur)) {
        st.gatePassed = false;
        return { ok: false, done: false, output: "⛔ 拒绝 finish：当前 main.js/manifest.json 尚未通过本地完整实测门禁（或测试通过后又修改了代码）。必须先调用 test_module 并得到「全部通过」结果后才能 finish！" };
      }
      return { done: true, output: "已完成并交付。", summary: String(a.summary || "本地工作区任务完成") };
    }

    return { ok: false, output: "未知工具「" + tool + "」。可用工具列表：list_files, read_file, grep_samples, http_fetch, probe_url, write_file, append_file, patch_file, update_notes, view_image, test_module, finish。" };
  }

  function normalizeManifest(mf, task, baseHint) {
    var out = {};
    mf = mf || {};
    Object.keys(mf).forEach(function (k) { out[k] = mf[k]; });
    if (!out.id) out.id = makeSafeId(task);
    if (!out.version) out.version = "1.0.0";
    if (!out.name) out.name = String(task.title || "源构规则").slice(0, 24);
    if (!out.title) out.title = out.name;
    if (!out.baseUrl) out.baseUrl = baseHint || "";
    return out;
  }
  function makeSafeId(task) {
    return ("yg_" + (task.kind || "vs") + "_" + String(task.id).replace(/[^a-zA-Z0-9]/g, "").slice(-8)).slice(0, 40);
  }

  function t_setLast(task, mfObj, mainCode, repObj) {
    task.lastCodeObj = { manifest: mfObj, main: mainCode };
    task.lastMain = mainCode;
    task.lastManifest = mfObj;
    task.lastReportText = JSON.stringify({ steps: repObj.steps, warnings: repObj.warnings, errorMsg: repObj.errorMsg || "" }).slice(0, 6000);
    eng().saveTasks(false);
  }

  /* ================= Agent 系统提示词（简洁明确，强调分步小输出与工具策略） ================= */
  function buildAgentSystemPrompt(task, activeSites) {
    var spec = D.COMMON_CONTRACT + "\n\n" + (task.kind === "vs" ? D.VS_SPEC : D.PLUGIN_SPEC);
    if (task.customUi && task.kind === "plugin" && D.buildCustomUiPrompt) spec += "\n\n" + D.buildCustomUiPrompt("agent");
    return "你是优幕软件「源构工坊」里的本地工程 Agent，工作方式与豆包办公模式完全一样：所有真实网页样本、参考骨架、代码文件、测试报告都已经存放在【本地工作文件夹】里，你通过调用本地工具一步步探索、编写、局部修改、运行测试，直到全部实测通过才交付。\n\n" +
      "【最高输出纪律——必须严格遵守】\n" +
      "每次回复【只能输出一个完整的 JSON 对象】，不要 markdown 代码围栏，不要 JSON 之外的任何解释文字。格式固定为：\n" +
      '{"thought":"一句话告诉用户你现在要做什么（会实时展示给用户看）","tool":"工具名","args":{"参数名":"参数值"}}\n' +
      "严禁一次回复多个 JSON；严禁在 thought 之外闲聊。\n\n" +
      "【可用本地工具】\n" +
      "1. list_files({})：列出本地工作文件夹全部文件、样本索引、main.js 当前大小与函数列表、notes.md 内容。\n" +
      "2. read_file({path, offset, length})：读取工作区任意文件片段（支持 samples/xxx.html、main.js、ui/index.html、notes.md、skeleton.js、report.json 等；offset 默认 0，可为负数读末尾；length 默认 6000，单次最大 10000）。\n" +
      "3. grep_samples({pattern, path?, context?, maxMatches?})：用正则搜索本地 samples/ 下所有网页样本（pattern 是 JS 正则字符串，如 \"data-original|<img[^>]+src\"；path 可选指定单个文件；context 默认 160；maxMatches 默认 10）。找选择器、封面属性、播放配置时【优先用它】，比盲目读全文快得多！\n" +
      "4. http_fetch({url, method?, headers?, body?, saveAs?, previewLen?})：立即在本地抓取指定网页或接口，结果自动保存到本地 samples/ 文件并返回前几千字符预览（用于探索搜索参数、分类接口、详情接口、播放器配置）。\n" +
      "5. probe_url({url, referer?})：轻量探测一个 URL（用于确认 m3u8 是否真实视频流、封面图 content-type 是否为 image）。\n" +
      "6. write_file({path, text})：写入/覆盖 main.js、manifest.json 或 notes.md。\n" +
      "7. append_file({path, text})：向 main.js 末尾追加一段代码。\n" +
      "8. patch_file({path, oldText, newText})：精准替换文件中唯一匹配的片段（修复 bug 首选！只传要改的几行，不要重写全文件）。oldText 必须与文件内容一字不差。\n" +
      "9. update_notes({content})：更新你的工作笔记 notes.md（记录已确认的 URL 规律、参数名、正则结论，防止后续忘记）。\n" +
      "10. view_image({index})：当用户提供了多张参考截图且你需要查看第 index 张时调用（会把该图片附在下一次对话里供你看一次）。\n" +
      "11. test_module({})：在本地优幕沙箱中真实运行当前工作区的 manifest.json + main.js，逐项实测分类、列表、封面（去占位图+探测）、搜索、详情、播放直链/阅读内容，返回详细失败报告并写入本地 report.json。\n" +
      "12. finish({summary})：当且仅当 test_module 全部通过后调用，提交成果并自动正式导入优幕。\n\n" +
      "【高效工作方法——严格照此执行，避免超时与返工】\n" +
      "A. 先 list_files 查看本地有哪些样本文件与底稿，再用 grep_samples 搜关键结构，按需 read_file 读局部 HTML（每次几千字符即可），不要试图一次性把所有样本读完。\n" +
      "B. 编写代码时【分段写文件，严禁一口气吐上万字全文件】：先用 write_file 写 manifest.json（简短清单）；再用 write_file 写 main.js 第一段（公共请求封装、解析辅助函数、categories，长度 ≤ 5000 字符）；随后用 2~4 次 append_file 依次追加 catalogPage、search、detail、resolveMedia（每次 ≤ 5000 字符），确保每次回复简短、完整、JSON 引号转义正确。完整参考骨架存放在本地 skeleton.js，需要时用 read_file 查看。\n" +
      "C. 写完初版后立即调用 test_module 实测。未通过时【只针对失败项用 patch_file 局部修复】（每次只改几行到几十行，几秒钟就能返回），已通过的部分绝不乱动、绝不每次全量重写 main.js。若反复修不好，可用 http_fetch 抓真实页面/接口核对规律并记录到 notes.md。\n" +
      "D. 优幕门禁要点：封面必须真实提取懒加载属性（data-original/data-src 优先，剔除统一占位图，补全绝对 URL 写入 cover/coverUrl，防盗链填 coverReferer）；resolveMedia 必须解析出真实 m3u8/mp4 播放直链而不能把播放网页 URL 当结果返回；所有导出函数同步执行（禁止 async/Promise），末尾 module.exports = __exports 兼容导出。\n\n" +
      "【封面与详情高发事故专项强化——必须遵守】\n" +
      "F1. 封面防 NO POSTER：不同分类/标签页（尤其带「·」的二级标签筛选分类）HTML 结构可能与首页不同，catalogPage 的所有分类分支都必须走验证过封面提取的解析器，或分别核对各分类页面卡片封面属性！封面优先提取 data-original / data-src / data-lazy-src，严禁把 src 上的 loading.gif/placeholder 占位图当封面；URL 用 host.resolveUrl 补全并把 &amp; 还原为 &（保留完整 query 签名如 auth_key 不可截断），每个 item 写 cover、coverUrl 和 coverReferer（站点根地址+'/'）。test_module 门禁会自动抽测多个不同分类的封面覆盖率。\n" +
      "F2. 详情防「详情缺少片名或封面」：detail 必须先用 HTTP 状态码校验（非 2xx 带 Referer/UA/Cookie 重试后再报明确状态码错误），标题提取按 og:title/twitter:title/data-track-*-title/<h1>/<title>(去站名后缀) 多重兜底，封面按 og:image/twitter:image/<link rel=image_src>/详情页主海报 img 的 data-original|data-src|src 多重兜底，drama 和顶层都写非空 cover/coverUrl 与 title/name。严禁正则漏一个选择器就直接 throw「详情缺少片名或封面」。章节 pageUrl 必须用 host.resolveUrl(当前详情页URL, href) 基于该详情页自身域名拼接（尤其多站时严禁拿错别的站 baseUrl）。\n" +
      "F3. 匹配弹幕抓取（网站有弹幕必抓）：源构时检查本地 samples/ 网页源码与播放器配置 JSON（用 grep_samples 搜 danmaku|barrage|弹幕|comment|cid），若有弹幕接口，在 manifest.json 的 capabilities 数组里加上 \"danmaku\"，并用 append_file / patch_file 在 main.js 实现同步导出 danmakuIds(task) → {series, video} 和 danmaku(series, video, cid, durationMs) → [{time:秒数, text:'弹幕内容', mode:1, color:'#ffffff'}]（或 {items:[...]}），且务必把这两个函数加进文件末尾的 module.exports = __exports 导出对象里！接口偶发失败内部 catch 返回 [] 不影响播放；确认无弹幕则不写。\n" +
      "F4. 插件类型自动匹配与对应详情页：插件任务必须根据目标网站真实内容类型自动判定并在 manifest.json 写对 contentType 与 bizType：影视/视频/短剧站 → contentType:\"video\"、bizType:\"影视\"（用 resolveMedia 返回播放流）；小说/文学站 → contentType:\"novel\"、bizType:\"小说\"、isNovel:true，实现 chapters 与 readChapter(ch)（参数兼容对象或字符串，返回 {content:正文} 或字符串，并导出 chapterContent: readChapter），用户点击内容即可进入小说详情和小说阅读器；漫画站 → contentType:\"comic\"、bizType:\"漫画\"、isComic:true，实现 chapters 与 comicPages(ch)（返回 {images:[...]} 或图片URL数组，含 referer），用户点击内容即可进入漫画详情和漫画阅读器。写错类型会导致点击后进入错误的详情页！\n" +
      (activeSites && activeSites.length === 1
        ? "【本次生成范围铁律——单一目标网站】本次交付的模块【只服务于】这一个目标网站：" + activeSites[0] + "\n严禁在 main.js 中引用、判断或混入任何其它网站的域名、接口或分流逻辑！manifest.baseUrl 必须设为该网站的根地址。分类、封面、详情、播放链路全部专注这一个站做到实测全过。\n"
        : (activeSites && activeSites.length > 1
          ? "【合并模式范围约束】用户已明确选择把以下 " + activeSites.length + " 个网站合并为一个模块：" + activeSites.join(" , ") + "\n你必须把每一个网站的列表封面、详情标题/封面、剧集和播放都做到独立正常，严禁偏袒其中一个站而漏掉另一个站！门禁会分别抽测不同来源域名下的条目详情，任何一站缺标题/封面/章节都不予导入。\n"
          : "")) +
      "\n====== 优幕模块开发契约规范（严格遵守字段名与同步返回结构） ======" + spec;
  }

  /* ================= 单目标范围执行器（可被多站分别生成调度多次调用） ================= */
  async function executeSingleScope(taskId, runGen, scope) {
    scope = scope || { sites: null, subDir: null, officialId: "", scopeKey: "all", label: "" };
    deps();
    var Engine = eng();
    var t = Engine.getTask(taskId);
    if (!t) return;
    var cfg = D.resolveTaskCfg(t);
    t.model = (t.model || cfg.model || "").trim();
    var ctxLimit = Number(t.contextLimit) || 128000;
    t.contextLimit = ctxLimit;
    var self = Engine;
    var targetSites = (scope.sites && scope.sites.length) ? scope.sites.map(D.normalizeSiteUrl).filter(Boolean) : (t.sites || []).map(D.normalizeSiteUrl).filter(Boolean);
    t.sites = targetSites.slice();
    var baseHint = D.originOf(targetSites[0] || "https://example.com");
    var scopeLabel = scope.label || "";

    function isCancelledNow() {
      return self.cancelled[taskId] || t.status === "cancelled" || (runGen !== undefined && t._runGen !== runGen);
    }

    self.setProgress(t, Math.max(t.progress || 3, 3), "正在初始化本地工作文件夹…", "本地 Agent 工作模式：正在准备本地工作文件夹与任务目录（跟豆包办公模式一样在本地文件夹中工作）…");

    // 1. 建立/复用本地工作目录（子站可指定独立子目录）
    var customRoot = "";
    try { customRoot = window.Settings ? (Settings.get("ygWorkspaceRoot") || "") : ""; } catch (_) {}
    var dir = scope.subDir ? scope.subDir : await wsInitRaw(t, customRoot);
    if (scope.subDir) {
      await wsWrite(dir, "dir-info.json", JSON.stringify({ taskId: t.id, site: targetSites[0] || "", subDir: true, updatedAt: new Date().toISOString() }, null, 2), false);
    } else {
      t.workspaceDir = dir;
    }
    self.saveTasks(false);

    self.addLog(taskId, "📁 已启用【本地文件夹 Agent 工作模式】，本地工作目录：" + dir + (WS_BACKEND.native === false ? "（当前环境使用内置虚拟盘）" : "（已创建真实磁盘文件夹）"));
    await wsAppendLog(dir, "=== 启动本地 Agent 工作模式 === 任务：" + t.title + " 类型：" + (t.kind === "vs" ? "视频源" : "插件"));

    // 2. 准备样本落盘（已有样本索引则复用，不重复耗时抓取）
    var sampleIndex = [];
    var existingIdx = await wsRead(dir, "samples/index.json", 0, 50000);
    if (existingIdx.ok && existingIdx.text.trim()) {
      try { var pIdx = JSON.parse(existingIdx.text); if (Array.isArray(pIdx)) sampleIndex = pIdx.filter(function (x) { return x && x.file; }); } catch (_) {}
    }
    if (sampleIndex.length < 1) {
      self.setProgress(t, 6, "正在抓取网站样本到本地 samples/ 文件夹…", "正在抓取目标网站首页/列表/详情/搜索/播放页真实 HTML，保存到本地工作文件夹 samples/…");
      try {
        var sres = await D.fetchSamples({ sites: targetSites.slice(), cookie: t.cookie || "" }, function (m) {
          if (!self.cancelled[taskId]) { self.addLog(taskId, m); self.emit(taskId); }
        }, 120000);
        var blocks = (sres && sres.blocks) || [];
        for (var bi = 0; bi < blocks.length; bi++) {
          var b = blocks[bi];
          var headM = /===\s*([^=]+?)\s*URL:\s*(\S+)/.exec(b.head || "");
          var label = b.label || (headM ? headM[1] : "样本" + bi);
          var urlB = b.url || (headM ? headM[2] : "");
          var tag = /首页/.test(label) ? "home" : /搜索/.test(label) ? "search" : /详情/.test(label) ? "detail" : /播放/.test(label) ? "play" : /列表|分类/.test(label) ? "list" : "page";
          var fname = "samples/" + ("0" + (bi + 1)).slice(-2) + "_" + tag + ".html";
          var htmlRaw = (b.raw !== undefined && b.raw !== null) ? b.raw : b.text;
          await wsWrite(dir, fname, htmlRaw, false);
          sampleIndex.push({ file: fname, label: label, url: urlB, chars: (htmlRaw || "").length });
        }
        await wsWrite(dir, "samples/index.json", JSON.stringify(sampleIndex, null, 2), false);
        self.addLog(taskId, "📂 已将 " + sampleIndex.length + " 份原始网页样本保存到本地 samples/ 文件夹（完整未删减 HTML，AI 按需检索读取，不再一次性塞进对话）。");
      } catch (se) {
        if (isCancelledNow()) throw D.mkCancelErr();
        self.addLog(taskId, "样本抓取提示（不阻断，AI 可用 http_fetch 按需抓取）：" + (se.message || se));
      }
    } else {
      self.addLog(taskId, "📂 复用本地工作文件夹中已有的 " + sampleIndex.length + " 份网页样本（samples/ 目录）。");
    }

    // 3. 写入需求、骨架、参考任务说明与图片
    var notesArr = (t.historyNotes || []).slice();
    var reqMd = "# 任务需求\n\n任务标题：" + t.title + "\n任务类型：" + (t.kind === "vs" ? "视频源（video source）" : "插件（plugin）") +
      "\n目标网站：" + targetSites.join(" , ") + "\n建议 baseUrl：" + baseHint +
      "\n\n## 用户原始需求\n" + (t.requirement || "完整抓取标签页/分类筛选、列表、搜索、详情、线路（如有）、播放或阅读链接") +
      (notesArr.length ? "\n\n## 用户历次补充 / 续写要求（按时间顺序，新补充优先级更高）\n" + notesArr.map(function (n, i) { return (i + 1) + ". " + n; }).join("\n") : "") +
      (t.cookie ? "\n\n## 登录 Cookie（仅用于请求头，请勿写入模块对外可见文本）\n" + t.cookie : "");
    await wsWrite(dir, "requirement.md", reqMd, false);
    await wsWrite(dir, "skeleton.js", D.SKELETON_VS, false);

    var refCtx = D.buildRefContext(t, 60000);
    if (refCtx.text) await wsWrite(dir, "refs.md", refCtx.text, false);

    // 图片落盘到 images/
    var imgsRaw = (self.taskImages[taskId] || []).filter(function (im) { return im && (im.base64 || im.dataUrl); });
    var imageRefs = [];
    for (var ii = 0; ii < Math.min(imgsRaw.length, 12); ii++) {
      var im0 = imgsRaw[ii];
      var b64v = im0.base64 || String(im0.dataUrl).split(",")[1] || "";
      var mime0 = im0.mime || "image/jpeg";
      var ext = /png/i.test(mime0) ? ".png" : /webp/i.test(mime0) ? ".webp" : ".jpg";
      var fpath = "images/img_" + (ii + 1) + ext;
      try { await wsWrite(dir, fpath, null, false, b64v); } catch (_) {}
      imageRefs.push({ index: ii + 1, file: fpath, mime: mime0, base64: b64v, dataUrl: im0.dataUrl || ("data:" + mime0 + ";base64," + b64v) });
    }

    // 初始 main.js / manifest.json 底稿（本地已有优先；其次任务已保存代码；其次引用 continue 任务代码）
    var existingMainR = await wsRead(dir, "main.js", 0, 100);
    if (!existingMainR.ok || !existingMainR.text.trim()) {
      var isSubSiteScope = scope.scopeKey !== "all";
      var seedCode = (!isSubSiteScope && t.lastCodeObj && t.lastCodeObj.main) ? t.lastCodeObj : null;
      if (!seedCode && !isSubSiteScope && refCtx.firstContinueCode) seedCode = refCtx.firstContinueCode;
      if (seedCode && seedCode.main) {
        await wsWrite(dir, "main.js", seedCode.main, false);
        await wsWrite(dir, "manifest.json", JSON.stringify(seedCode.manifest || makeDefaultManifest(t, baseHint), null, 2), false);
        self.addLog(taskId, "📝 已将之前保存的代码作为底稿放入本地工作区 main.js，AI 将在其基础上继续完善与修复（不推倒重来）。");
      }
    }

    var notesExist = (await wsRead(dir, "notes.md", 0, 50)).ok;
    if (!notesExist) {
      await wsWrite(dir, "notes.md", "# Agent 工作笔记\n\n- 目标：" + t.title + "（" + (t.kind === "vs" ? "视频源" : "插件") + "）\n- 待办：探索样本规律 → 分段编写 main.js → test_module 实测 → 针对性 patch_file 修复 → 全过后 finish。\n- 注意：封面优先 data-original/data-src；播放解析 player_aaaa 或真实接口，resolveMedia 返回真实 m3u8/mp4。\n", false);
    }

    // 4. 恢复或新建多轮会话上下文（session.json 落盘，重启可断点续跑）
    var sysPrompt = buildAgentSystemPrompt(t, targetSites);
    var messages = null;
    var sessR = await wsRead(dir, "session.json", 0, 80000);
    if (sessR.ok && t.freshSession !== true) {
      try {
        var sess = JSON.parse(sessR.text);
        if (sess && Array.isArray(sess.messages) && sess.messages.length >= 1) messages = sess.messages;
      } catch (_) {}
    }

    if (messages) {
      var resumeTip = "【继续工作指令】软件重新恢复或用户点击了「继续写 / 修复」。当前本地工作区的样本、main.js、manifest.json、notes.md、report.json 均已保留。" +
        (notesArr.length ? "\n用户最新的补充/修改要求：\n" + notesArr.slice(-5).map(function (n, i) { return (i + 1) + ". " + n; }).join("\n") : "\n若之前未通过测试，请先查看 report.json 或调用 test_module 确认当前失败项，继续修复直至全部通过。") +
        "\n请先用 read_file 或 test_module 核对当前进度，然后继续一步一步调用工具直至全过并 finish。每次只输出一个 JSON 工具调用。";
      messages.push({ role: "user", content: resumeTip });
      self.addLog(taskId, "🔄 已从本地 session.json 恢复之前的工作会话上下文（" + (messages.length - 1) + " 条历史消息），继续接着工作。");
    } else {
      var sampleLines = sampleIndex.map(function (s) { return "- " + s.file + " ｜ " + s.label + " ｜ " + (s.chars || 0) + " 字符 ｜ URL: " + (s.url || ""); }).join("\n");
      var hasMainNow = (await wsRead(dir, "main.js", 0, 50)).ok;
      var brief = "【本地工作文件夹已就绪，请开始你的本地 Agent 工作】\n" +
        "任务标题：" + t.title + "\n任务类型：" + (t.kind === "vs" ? "视频源" : "插件") + "（最后要交付到优幕" + (t.kind === "vs" ? "视频源" : "插件") + "页面正常使用）\n" +
        "目标网站：" + targetSites.join(" , ") + "\nmanifest.baseUrl 建议使用：" + baseHint + "\n" +
        "用户需求：" + (t.requirement || "完整抓取网站的标签页面、分类筛选、列表、搜索、详情页、播放线路（如有）与真实播放/阅读链接，保证在优幕里可用") + "\n" +
        (notesArr.length ? "用户补充要求：" + notesArr.join("；") + "\n" : "") +
        (t.cookie ? "登录 Cookie（请求时放入 Cookie 头）：" + t.cookie + "\n" : "") +
        "\n本地 samples/ 中已保存以下原始网页样本文件（请用 grep_samples 正则搜索和 read_file 按需查看，不要一次性全读）：\n" + (sampleLines || "（预抓取样本为空，请用 http_fetch 工具实时抓取目标网站首页与相关页面）") + "\n\n" +
        "其它本地文件：requirement.md（完整需求与历次补充）、skeleton.js（官方代码骨架参考）、notes.md（你的工作笔记）" + (refCtx.text ? "、refs.md（用户引用的参考任务内容）" : "") + "。\n" +
        (hasMainNow ? "\n注意：本地 main.js 中已有一份之前的代码底稿，请先 read_file 查看并用 patch_file 在其基础上改进/修复，不要无故推倒重写。\n" : "") +
        (imageRefs.length ? "\n用户提供了 " + imageRefs.length + " 张参考截图，本轮消息已为你附上前面 " + Math.min(4, imageRefs.length) + " 张；若还需要看后面的图可用 view_image(index) 工具。\n" : "") +
        "\n【交付标准】本地 test_module 的每一项门禁全部通过后调用 finish（未全过系统绝不会导入）。现在开始第一步（建议先 list_files 或直接 grep_samples 分析首页样本）。";
      messages = [{ role: "user", content: brief }];
    }

    var st = {
      dir: dir,
      baseHint: baseHint,
      imageRefs: imageRefs,
      nextImages: [],
      gatePassed: false,
      testedSig: "",
      logFn: function (m) { self.addLog(taskId, m); }
    };

    var maxSteps = t.maxAgentSteps || 90;
    var curMsgs = messages;
    var firstRoundOfThisRun = true;
    var consecutiveAiFails = 0, parseFails = 0;
    var finished = false, deliverBundle = null;

    self.setProgress(t, Math.max(t.progress || 8, 10), "Agent 正在本地文件夹中思考与工作…", "本地 Agent 已开始工作：每步读写本地文件、运行沙箱实测，退出源构页去观看视频/漫画/音乐不受影响，请勿直接关闭软件。");

    for (var step = 1; step <= maxSteps; step++) {
      if (isCancelledNow()) throw D.mkCancelErr();

      curMsgs = compactMessages(curMsgs, ctxLimit);
      var stepImages = [];
      if (firstRoundOfThisRun) { stepImages = imageRefs.slice(0, 4); firstRoundOfThisRun = false; }
      if (st.nextImages.length) { stepImages = st.nextImages.slice(0, 2); st.nextImages = []; }

      var aiRes = null;
      try {
        t.stageText = (scopeLabel ? "[" + scopeLabel + "] " : "") + "Agent 第 " + step + " 步思考中（本地工具模式）…";
        self.emit(taskId);
        aiRes = await Engine.chatWithRetry(t, cfg, sysPrompt, "", {
          messages: curMsgs,
          maxTokens: t.reasoning === "max" ? 8000 : 6500,
          timeoutMs: 240000,
          nonStreamTimeoutMs: 300000,
          idleTimeoutMs: 180000,
          images: stepImages,
          filesText: "",
          maxNetTries: 4
        });
        consecutiveAiFails = 0;
      } catch (ae) {
        if (isCancelledNow() || (ae && ae.__cancelled)) throw D.mkCancelErr();
        if (ae && ae.__fatal) throw ae;
        consecutiveAiFails++;
        self.addLog(taskId, "第 " + step + " 步 AI 网络请求未成功（连续第 " + consecutiveAiFails + " 次）：" + String(ae && ae.message || ae).slice(0, 140));
        if (consecutiveAiFails >= 4) throw D.mkErr("AI 接口连续多步网络异常：" + String(ae && ae.message || ae), false);
        curMsgs = curMsgs.concat([{ role: "user", content: "【系统提示】上一轮网络请求未返回结果（" + String(ae && ae.message || ae).slice(0, 120) + "）。请直接重新输出你当前这一步要做的单个工具调用 JSON（保持简短）。" }]);
        continue;
      }
      if (isCancelledNow()) throw D.mkCancelErr();

      var aiText = aiRes.text || "";
      var callInfo = parseToolCall(aiText);
      if (!callInfo || !callInfo.tool) {
        parseFails++;
        var isTrunc = aiRes.finishReason === "length" || aiRes.finishReason === "max_tokens";
        self.addLog(taskId, "第 " + step + " 步返回格式待修正（" + (isTrunc ? "输出超长被截断" : "未识别到工具 JSON") + "），已自动引导 AI 改用单步小工具调用…");
        await wsAppendLog(dir, "第 " + step + " 步 JSON 解析失败: " + aiText.slice(0, 400));
        curMsgs = curMsgs.concat([
          { role: "assistant", content: aiText.slice(0, 5000) },
          { role: "user", content: "【格式纠正】" + (isTrunc ? "你上一次回复因太长被输出长度上限截断，JSON 未闭合。" : "你上一次的回复无法解析为一个工具调用 JSON。") +
            "\n请立即只输出【一个】简短闭合的 JSON：{\"thought\":\"...\",\"tool\":\"工具名\",\"args\":{...}}，不要 markdown 围栏。" +
            (parseFails >= 2 ? "\n特别提醒：write_file 的 text 参数内所有双引号要转义为 \\\"、换行写 \\n；为避免截断，单次写入 main.js 的长度必须 ≤ 4000 字符，剩余部分分多次 append_file 写入，修改旧代码用 patch_file！" : "") }
        ]);
        continue;
      }
      parseFails = 0;
      var thought = callInfo.thought || ("调用工具 " + callInfo.tool);
      var toolOut;
      try {
        toolOut = await runAgentTool(t, callInfo, st);
      } catch (te) {
        if (isCancelledNow()) throw D.mkCancelErr();
        toolOut = { ok: false, output: "工具执行异常：" + (te.message || String(te)) };
      }
      if (toolOut && !toolOut.done && (st.noEditSteps || 0) >= 4 && callInfo.tool !== "view_image") {
        toolOut.output = (toolOut.output || "") + "\n\n【系统防死循环提醒】你已连续 " + st.noEditSteps + " 步只查看/测试而没有修改任何文件，代码没有产生新变化。请不要再重复 list_files / read_file / test_module 空转！若代码已写完，请直接对照 report.json 的具体失败项用 patch_file 精准修改 main.js；若缺少样本线索，用一次 grep_samples 或 http_fetch 获取关键证据后立即修改代码。";
      }
      if (isCancelledNow()) throw D.mkCancelErr();

      // 组装对话历史（assistant 记录精简后的工具调用，控制单条历史长度防爆上下文）
      var argsForHist = callInfo.args || {};
      var aCopy = {};
      Object.keys(argsForHist).forEach(function (k) {
        var v = argsForHist[k];
        if (typeof v === "string" && v.length > 16000) v = v.slice(0, 16000) + "\n…（参数过长在对话历史中截断，完整内容已写入本地文件）";
        aCopy[k] = v;
      });
      curMsgs.push({ role: "assistant", content: JSON.stringify({ thought: thought, tool: callInfo.tool, args: aCopy }) });
      var toolResTxt = String(toolOut.output || "");
      if (toolResTxt.length > 14000) toolResTxt = toolResTxt.slice(0, 14000) + "\n…（本次工具输出过长已截断，完整内容已保存在本地对应文件中，可用 read_file 指定 offset 分段查看）";
      curMsgs.push({ role: "user", content: "【工具 " + callInfo.tool + " 本地执行结果】\n" + toolResTxt });

      // 同步到软件执行信息日志 + 本地 agent.log + 进度展示
      var briefToolInfo = "";
      if (callInfo.tool === "read_file") briefToolInfo = "读取 " + (callInfo.args.path || "main.js") + (callInfo.args.offset ? " @" + callInfo.args.offset : "");
      else if (callInfo.tool === "grep_samples") briefToolInfo = "本地正则搜索 " + String(callInfo.args.pattern || "").slice(0, 50);
      else if (callInfo.tool === "write_file" || callInfo.tool === "append_file" || callInfo.tool === "patch_file") briefToolInfo = callInfo.tool + " " + (callInfo.args.path || "main.js");
      self.addLog(taskId, "🤖 Agent 第 " + step + " 步｜" + thought + (briefToolInfo ? "（" + briefToolInfo + "）" : ""));
      await wsAppendLog(dir, "第 " + step + " 步 thought: " + thought + "\n  工具: " + callInfo.tool + " " + shortObj(callInfo.args, 300) + "\n  结果摘要: " + toolResTxt.slice(0, 400).replace(/\s+/g, " "));

      var progNow = Number(t.progress) || 10;
      if (callInfo.tool === "list_files" || callInfo.tool === "read_file" || callInfo.tool === "grep_samples" || callInfo.tool === "http_fetch") progNow = Math.min(34, progNow + 1.2);
      else if (callInfo.tool === "write_file" || callInfo.tool === "append_file" || callInfo.tool === "patch_file" || callInfo.tool === "update_notes") progNow = Math.min(62, progNow + 2.5);
      else if (callInfo.tool === "test_module") progNow = st.gatePassed ? 90 : Math.min(76, Math.max(progNow + 3, 40));
      else if (toolOut.done) progNow = 94;
      t.progress = Math.round(progNow * 10) / 10;
      t.stageText = (scopeLabel ? "[" + scopeLabel + "] " : "") + "Agent 第 " + step + " 步：" + thought.slice(0, 70);
      self.emit(taskId);

      curMsgs = compactMessages(curMsgs, ctxLimit);
      if (step % 2 === 0 || toolOut.done || step === maxSteps) {
        try {
          await wsWrite(dir, "session.json", sessionSaveJson(curMsgs, step), false);
          await wsWrite(dir, "task.json", JSON.stringify({ id: t.id, title: t.title, kind: t.kind, status: t.status, progress: t.progress, stageText: t.stageText, step: step, workspaceDir: dir, tokens: t.tokens, aiCalls: t.aiCalls, updatedAt: new Date().toISOString() }, null, 2), false);
        } catch (_) {}
      }

      if (toolOut.done) {
        // 双重保险：从本地文件读取通过门禁的最终代码，并再次核对测试签名
        var mfFin = JSON.parse((await wsReadFull(dir, "manifest.json")).text);
        var mainFin = (await wsReadFull(dir, "main.js")).text;
        deliverBundle = st.passedBundle && st.testedSig === sigOf(mfFin, mainFin) ? { manifest: mfFin, main: mainFin, report: st.passedBundle.report } : null;
        if (deliverBundle) { finished = true; break; }
      }
    }

    // 若达到最大步数但代码处于门禁已通过状态，自动兜底一次本地测试并交付，不浪费成果
    if (!finished) {
      var mfL = await wsReadFull(dir, "manifest.json");
      var mainL = await wsReadFull(dir, "main.js");
      if (mfL.ok && mainL.ok && mainL.text.length >= 1500) {
        self.addLog(taskId, "⏸ 已达到单次最大工作步数，正在做最后一次本地沙箱兜底测试确认当前代码是否已达标…");
        var extraT = await runAgentTool(t, { tool: "test_module", args: {} }, st);
        if (st.gatePassed && st.passedBundle) {
          deliverBundle = st.passedBundle;
          finished = true;
        } else {
          await wsAppendLog(dir, "达到最大步数暂停，最后测试未通过: " + (extraT.output || "").slice(0, 300));
        }
      }
    }

    if (isCancelledNow()) throw D.mkCancelErr();
    self.saveTasks(true);

    if (!finished || !deliverBundle) {
      var errMsg = "本地 Agent 本轮运行达到步数保护上限且实测门禁未全部通过。所有中间代码与上下文已保存到本地文件夹（" + dir + "），点击「继续写 / 修复」会从断点继续工作。";
      self.addLog(taskId, "⏸ 本地 Agent 本轮暂停：" + (scopeLabel || t.title) + " 尚未全部通过实测门禁，严格未导入半成品。工作目录：" + dir);
      await wsAppendLog(dir, "本轮暂停（未全过门禁，未导入）。工作目录：" + dir);
      try { await wsWrite(dir, "task.json", JSON.stringify({ id: t.id, status: "interrupted", workspaceDir: dir, error: errMsg, updatedAt: new Date().toISOString() }, null, 2), false); } catch (_) {}
      self.saveTasks(true);
      return { ok: false, interrupted: true, error: errMsg, dir: dir };
    }

    // ================= 全部实测通过：正式导入优幕 =================
    self.setProgress(t, 96, "全部实测通过，正在正式导入软件…", "🎉 本地 Agent 已完成全部实测门禁，正在正式导入" + (t.kind === "vs" ? "到视频源列表" : "到插件中心") + "…");
    var mfOut = deliverBundle.manifest, mainOut = deliverBundle.main;
    var finalId = mfOut.id || ("yg_" + t.kind + "_" + String(t.id).replace(/[^a-zA-Z0-9]/g, "").slice(-8));
    try {
      var installedList = await D.call("modules.list", {});
      var usedIds = {};
      (installedList || []).forEach(function (m) { if (m && m.id) usedIds[m.id] = true; });
      if (scope.officialId) finalId = scope.officialId;
      else if (scope.scopeKey === "all" && t.officialModuleId) finalId = t.officialModuleId;
      else if (usedIds[finalId]) {
        for (var sfx = 2; sfx <= 20; sfx++) {
          var cand = (String(finalId).replace(/_s\d+$/, "") + "_s" + sfx).slice(0, 40);
          if (!usedIds[cand]) { finalId = cand; break; }
        }
      }
    } catch (_) {}
    if (!finalId || /^yg_tmp_/i.test(finalId)) finalId = "yg_" + t.kind + "_" + String(t.id).replace(/[^a-zA-Z0-9]/g, "").slice(-12);
    mfOut.id = finalId;
    mfOut.name = String(mfOut.name || t.title).slice(0, 24);
    mfOut.title = mfOut.title || mfOut.name;
    if (t.customUi && t.kind === "plugin") {
      mfOut.customUi = Object.assign({ enabled: true, entry: "ui/index.html", themeAdaptive: true, badge: "UI 布局" }, mfOut.customUi || {});
      mfOut.customUi.enabled = true; mfOut.customUi.themeAdaptive = true; mfOut.customUi.badge = "UI 布局";
      var tg = Array.isArray(mfOut.tags) ? mfOut.tags.slice() : [];
      if (!tg.some(function (x) { return String(x).replace(/\s+/g, "") === "UI布局"; })) tg.push("UI 布局");
      mfOut.tags = tg;
    }

    var uiOut = "";
    if (t.customUi && t.kind === "plugin") { try { var uR2 = await wsReadFull(dir, "ui/index.html", 400000); if (uR2 && uR2.ok) uiOut = uR2.text || ""; } catch (_) {} }
    var official = await D.installModule(t.kind, finalId, mfOut, mainOut, t.kind === "plugin", uiOut);
    if (scope.scopeKey === "all") t.officialModuleId = official.moduleId;
    t.finalManifest = official.manifest;
    t.lastMain = mainOut;
    t.lastCodeObj = { manifest: official.manifest, main: mainOut, ui: uiOut };
    t.lastManifest = official.manifest;
    t.imported = true;
    t.moduleId = official.moduleId;
    t.report = deliverBundle.report;
    t.fixNote = "";
    t.errorMsg = "";
    await D.uninstallTmpSafe(t.kind, D.makeTmpId(t));

    // 把正式导入后的最终清单回写工作文件夹（保持磁盘与软件内一致）
    try {
      await wsWrite(dir, "manifest.json", JSON.stringify(official.manifest || mfOut, null, 2), false);
      await wsWrite(dir, "delivery.json", JSON.stringify({ moduleId: official.moduleId, kind: t.kind, importedAt: new Date().toISOString(), summary: t.stageText }, null, 2), false);
      await wsAppendLog(dir, "🎉 任务完成并正式导入软件：模块 ID = " + official.moduleId);
    } catch (_) {}

    var okSteps = ((deliverBundle.report && deliverBundle.report.steps) || []).filter(function (s) { return s.ok; }).length;
    var doneTxt = "🎉 已导入「" + (mfOut.name || t.title) + "」（模块 ID: " + official.moduleId + "），实测通过 " + okSteps + "/" + (((deliverBundle.report || {}).steps || []).length) + " 项。本地工作目录：" + dir;
    self.addLog(taskId, doneTxt);
    self.saveTasks(true);
    self.emit(taskId);
    return { ok: true, moduleId: official.moduleId, name: mfOut.name || t.title, manifest: official.manifest, report: deliverBundle.report, dir: dir, okSteps: okSteps, totalSteps: ((deliverBundle.report || {}).steps || []).length };
  }

  /* ================= 外层总调度：多网站分别生成 / 合并为一个 / 单站 ================= */
  async function execute(taskId, runGen) {
    deps();
    var Engine = eng(), self = Engine;
    var t = Engine.getTask(taskId);
    if (!t) return;
    var rawSites = (t.sites || []).map(D.normalizeSiteUrl).filter(Boolean);
    var sites = [], seenS = {};
    rawSites.forEach(function (u) { if (!seenS[u]) { seenS[u] = true; sites.push(u); } });
    if (!sites.length) sites = [""];

    if (sites.length > 1 && !t.mergeSites) {
      return await executeSeparateSites(taskId, runGen, sites);
    }

    // 单网站 或 用户显式勾选「合并为一个」
    var res = await executeSingleScope(taskId, runGen, { sites: sites, officialId: t.officialModuleId || "", scopeKey: "all", label: "" });
    t.progress = 100;
    if (res && res.ok) {
      t.status = "done";
      t.imported = true;
      t.stageText = "已完成并导入成功（本地工作区模式 · 全部功能实测通过）";
      t.errorMsg = "";
      D.fireModulesChanged();
      if (typeof window.toast === "function") window.toast("源构工坊：「" + (res.name || t.title) + "」已在本地工作区实测通过并导入");
    } else {
      t.status = "interrupted";
      t.imported = false;
      t.stageText = "已暂停（未通过门禁，未导入半成品；代码与进度已保存在本地工作文件夹，点「继续写 / 修复」即可接着跑）";
      t.errorMsg = (res && res.error) || "未通过实测门禁";
    }
    self.saveTasks(true);
    self.emit(taskId);
  }

  async function executeSeparateSites(taskId, runGen, sites) {
    var Engine = eng(), self = Engine;
    var t = Engine.getTask(taskId);
    var customRoot = "";
    try { customRoot = window.Settings ? (Settings.get("ygWorkspaceRoot") || "") : ""; } catch (_) {}
    var rootDir = t.workspaceDir || "";
    if (!rootDir) rootDir = await wsInitRaw(t, customRoot);
    t.workspaceDir = rootDir;
    var kindName = t.kind === "vs" ? "视频源" : "插件";
    self.addLog(taskId, "🗂 多网站分别生成模式（未合并）：共 " + sites.length + " 个目标网站，将依次为每个网站独立生成 1 个" + kindName + "，每个网站拥有独立的本地工作子目录、会话与实测门禁。");

    // 对齐 siteResults
    var oldMap = {};
    (t.siteResults || []).forEach(function (sr) { if (sr && sr.site) oldMap[sr.site] = sr; });
    t.siteResults = sites.map(function (u, i) {
      var host = u.replace(/^https?:\/\//i, "").split(/[\/]/)[0] || ("site" + (i + 1));
      var cleanHost = host.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 32);
      var prev = oldMap[u] || {};
      return {
        site: u,
        status: prev.status || "pending",
        moduleId: prev.moduleId || "",
        name: prev.name || "",
        dir: prev.dir || (rootDir + "/sites/site" + (i + 1) + "_" + cleanHost),
        error: prev.error || ""
      };
    });
    var allPrevDone = t.siteResults.every(function (sr) { return sr.status === "done"; });
    await wsWrite(rootDir, "sites-plan.json", JSON.stringify({ mergeSites: false, totalSites: sites.length, sites: t.siteResults }, null, 2), false);

    for (var i = 0; i < sites.length; i++) {
      if (self.cancelled[taskId] || t.status === "cancelled" || (runGen !== undefined && t._runGen !== runGen)) throw D.mkCancelErr();
      var sr = t.siteResults[i];
      if (sr.status === "done" && !allPrevDone) {
        self.addLog(taskId, "✔ 跳过已完成的网站 " + (i + 1) + "/" + sites.length + "：" + sr.site + "（已生成独立模块「" + (sr.name || sr.moduleId) + "」，继续处理剩余未完成的网站）");
        continue;
      }
      var label = "网站 " + (i + 1) + "/" + sites.length;
      sr.status = "running";
      sr.error = "";
      self.setProgress(t, Math.round(4 + i * (92 / sites.length)), "正在独立生成第 " + (i + 1) + "/" + sites.length + " 个网站：" + sr.site, "【" + label + "】目标网站：" + sr.site + "（独立生成 1 个" + kindName + "）");
      self.saveTasks(true);
      try {
        var res = await executeSingleScope(taskId, runGen, {
          sites: [sites[i]],
          subDir: sr.dir,
          officialId: sr.moduleId || "",
          scopeKey: "site_" + (i + 1),
          label: label
        });
        t.sites = sites.slice();
        if (res && res.ok) {
          sr.status = "done";
          sr.moduleId = res.moduleId || "";
          sr.name = res.name || "";
          sr.error = "";
          self.addLog(taskId, "✔ " + label + " 独立生成成功：" + sr.site + " → 模块「" + sr.name + "」（ID: " + sr.moduleId + "）");
        } else {
          sr.status = "interrupted";
          sr.error = (res && res.error) || "未通过门禁";
          self.addLog(taskId, "⚠ " + label + " 暂未通过门禁：" + sr.site + "（已保存在独立子目录，其余网站继续执行，稍后点「继续写」只重试未完成网站）");
        }
      } catch (e) {
        t.sites = sites.slice();
        if (e && e.__cancelled) throw e;
        sr.status = "error";
        sr.error = String(e && e.message || e);
        self.addLog(taskId, "✘ " + label + " 执行异常：" + sr.error);
      }
      self.saveTasks(true);
      self.emit(taskId);
    }

    t.sites = sites.slice();
    t.workspaceDir = rootDir;
    t.progress = 100;
    var okList = t.siteResults.filter(function (x) { return x.status === "done"; });
    t.officialModuleIds = okList.map(function (x) { return x.moduleId; }).filter(Boolean);
    t.imported = okList.length > 0;
    if (okList.length) {
      t.officialModuleId = okList[0].moduleId || "";
      t.moduleId = t.officialModuleId;
      if (okList[0].manifest) t.finalManifest = okList[0].manifest;
    }
    try { await wsWrite(rootDir, "sites-summary.json", JSON.stringify({ mergeSites: false, okCount: okList.length, total: sites.length, results: t.siteResults, updatedAt: new Date().toISOString() }, null, 2), false); } catch (_) {}

    if (okList.length === sites.length) {
      t.status = "done";
      t.errorMsg = "";
      t.stageText = "已完成：分别为 " + sites.length + " 个网站独立生成了 " + okList.length + " 个" + kindName + "（全部实测通过并导入）";
      if (typeof window.toast === "function") window.toast("源构工坊：" + okList.length + " 个网站已分别生成独立" + kindName + "并全部导入成功");
    } else if (okList.length > 0) {
      t.status = "done";
      var failUrls = t.siteResults.filter(function (x) { return x.status !== "done"; }).map(function (x) { return x.site; }).join("、");
      t.stageText = "部分完成：" + okList.length + "/" + sites.length + " 个网站已生成独立" + kindName + "（点「继续写」可只重跑剩余失败网站）";
      t.errorMsg = "以下网站尚未通过门禁：" + failUrls;
    } else {
      t.status = "interrupted";
      t.stageText = "全部网站暂未通过实测门禁（未导入半成品，点「继续写」从本地断点继续修复）";
      t.errorMsg = "全部目标网站均未通过门禁：" + t.siteResults.map(function (x) { return x.site + "(" + String(x.error || "").slice(0, 60) + ")"; }).join("；");
    }
    D.fireModulesChanged();
    self.saveTasks(true);
    self.emit(taskId);
  }

  window.YuanGouAgent = {
    execute: execute,
    _test: {
      parseToolCall: parseToolCall,
      relaxedJsonParse: relaxedJsonParse,
      compactMessages: compactMessages,
      checkJsSyntax: checkJsSyntax,
      wsWrite: wsWrite,
      wsRead: wsRead,
      wsList: wsList,
      wsInitRaw: wsInitRaw,
      getBackend: function () { return WS_BACKEND.native; },
      MEM_WS: MEM_WS
    }
  };
})();
