/* 源构工坊：AI 智能构建视频源 / 优幕插件，后台队列执行 + 自动实测修复 + 自动导入 */
(function () {
  "use strict";

  var STORE_KEY = "ygTasksV1";
  var AI_STORE_V2 = "ygAiConfigsV2";
  var AI_STORE_KEY = "ygAiProfilesV1";
  var AI_LAST_PROVIDER = "ygAiLastProvider";
  var LS_TASKS_FALLBACK = "__ym_yg_tasks_fallback";
  var LS_TASKS_META = "__ym_yg_tasks_meta_v2";

  var PROVIDERS = [
    { id: "openai", name: "OpenAI（ChatGPT）", kind: "openai", base: "https://api.openai.com/v1", model: "gpt-4o", ctx: 128000, hot: ["gpt-4o", "gpt-4o-mini", "gpt-4.1", "gpt-4.1-mini", "o4-mini"] },
    { id: "gemini", name: "Google Gemini", kind: "gemini", base: "https://generativelanguage.googleapis.com/v1beta", model: "gemini-2.5-flash", ctx: 1000000, hot: ["gemini-2.5-pro", "gemini-2.5-flash", "gemini-2.0-flash"] },
    { id: "claude", name: "Claude（Anthropic）", kind: "claude", base: "https://api.anthropic.com/v1", model: "claude-sonnet-4-20250514", ctx: 200000, hot: ["claude-sonnet-4-20250514", "claude-opus-4-20250514", "claude-3-7-sonnet-latest", "claude-3-5-sonnet-latest"] },
    { id: "deepseek", name: "DeepSeek（深度求索）", kind: "openai", base: "https://api.deepseek.com/v1", model: "deepseek-chat", ctx: 128000, hot: ["deepseek-chat", "deepseek-reasoner"] },
    { id: "kimi", name: "Kimi（月之暗面）", kind: "openai", base: "https://api.moonshot.cn/v1", model: "kimi-k2-0905-preview", ctx: 131072, hot: ["kimi-k2-0905-preview", "moonshot-v1-128k", "moonshot-v1-32k", "kimi-latest"] },
    { id: "glm", name: "GLM（智谱清言）", kind: "openai", base: "https://open.bigmodel.cn/api/paas/v4", model: "glm-4-plus", ctx: 128000, hot: ["glm-4.5", "glm-4-plus", "glm-4-flash", "glm-4-air"] },
    { id: "qwen", name: "Qwen（通义千问）", kind: "openai", base: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-plus", ctx: 131072, hot: ["qwen-max", "qwen-plus", "qwen-turbo", "qwen3-coder-plus"] },
    { id: "doubao", name: "豆包（火山方舟）", kind: "openai", base: "https://ark.cn-beijing.volces.com/api/v3", model: "", ctx: 128000, hot: [] },
    { id: "grok", name: "Grok（xAI）", kind: "openai", base: "https://api.x.ai/v1", model: "grok-3", ctx: 131072, hot: ["grok-3", "grok-3-mini", "grok-2-latest"] },
    { id: "siliconflow", name: "硅基流动 SiliconFlow", kind: "openai", base: "https://api.siliconflow.cn/v1", model: "deepseek-ai/DeepSeek-V3", ctx: 65536, hot: ["deepseek-ai/DeepSeek-V3", "deepseek-ai/DeepSeek-R1", "Qwen/Qwen2.5-72B-Instruct"] },
    { id: "openrouter", name: "OpenRouter", kind: "openai", base: "https://openrouter.ai/api/v1", model: "openai/gpt-4o", ctx: 200000, hot: ["openai/gpt-4o", "anthropic/claude-sonnet-4", "google/gemini-2.5-pro", "deepseek/deepseek-chat"] },
    { id: "custom", name: "自定义中转站", kind: "openai", base: "", model: "", ctx: 128000, needBase: true, hot: [] }
  ];

  function providerById(id) {
    for (var i = 0; i < PROVIDERS.length; i++) if (PROVIDERS[i].id === id) return PROVIDERS[i];
    return PROVIDERS[0];
  }
  function escH(s) { return typeof esc === "function" ? esc(s) : String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function nowStr() { var d = new Date(); function p(n) { return n < 10 ? "0" + n : "" + n; } return p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds()); }
  function pad2(n) { return n < 10 ? "0" + n : "" + n; }
  function fmtDur(ms) {
    ms = Math.max(0, Math.round(ms || 0));
    var s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return (h > 0 ? h + " 小时 " : "") + (h > 0 || m > 0 ? pad2(m) + " 分 " : "") + pad2(sec) + " 秒";
  }
  function fmtDurShort(ms) {
    ms = Math.max(0, Math.round(ms || 0));
    var s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return (h > 0 ? h + ":" + pad2(m) : pad2(m)) + ":" + pad2(sec);
  }
  function fmtNum(n) {
    n = Math.round(Number(n) || 0);
    if (n >= 1000000) return (n / 1000000).toFixed(2) + "M";
    if (n >= 1000) return (n / 1000).toFixed(1) + "k";
    return String(n);
  }
  function estTokens(text) { return Math.ceil(String(text || "").length / 2.3); }
  function parseContextLimit(v, fallback) {
    if (typeof v === "number" && isFinite(v) && v > 0) return Math.round(v);
    var s = String(v || "").trim().toUpperCase().replace(/,/g, "").replace(/\s+/g, "");
    if (!s) return fallback || 128000;
    var m = s.match(/^([\d.]+)\s*([KM])?$/);
    if (!m) return fallback || 128000;
    var num = parseFloat(m[1]);
    if (m[2] === "M") num *= 1000000;
    else if (m[2] === "K") num *= 1000;
    num = Math.round(num);
    return (num >= 4096 && num <= 10000000) ? num : (fallback || 128000);
  }
  function mkErr(msg, fatal) { var e = new Error(msg); if (fatal) e.__fatal = true; return e; }
  function mkCancelErr() { var e = new Error("已手动终止"); e.__cancelled = true; return e; }

  /* ---------- AI 多套配置存取（同一服务商 / 中转站可无限添加多套） ---------- */
  function normItem(raw) {
    raw = raw || {};
    var pid = providerById(raw.provider || "deepseek").id;
    var p = providerById(pid);
    return {
      uid: String(raw.uid || ("cfg_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7))),
      provider: pid,
      kind: p.kind,
      label: String(raw.label || "").trim(),
      baseUrl: String(raw.baseUrl !== undefined ? raw.baseUrl : p.base || ""),
      apiKey: String(raw.apiKey || ""),
      model: String(raw.model !== undefined ? raw.model : p.model || ""),
      models: Array.isArray(raw.models) ? raw.models.slice(0, 500) : [],
      contextLimit: parseContextLimit(raw.contextLimit, p.ctx || 128000)
    };
  }
  function loadStoreV2() {
    try {
      var v = Settings.get(AI_STORE_V2, null);
      if (v && typeof v === "object" && Array.isArray(v.items)) {
        return { items: v.items.map(normItem), lastUid: String(v.lastUid || "") };
      }
    } catch (_) {}
    // 迁移旧版单配置
    var items = [], lastPid = "deepseek";
    try { lastPid = Settings.get(AI_LAST_PROVIDER, "deepseek") || "deepseek"; } catch (_) {}
    var lastUid = "";
    try {
      var old = Settings.get(AI_STORE_KEY, {});
      if (old && typeof old === "object") {
        PROVIDERS.forEach(function (p) {
          var c = old[p.id];
          if (c && (c.apiKey || c.baseUrl || c.model || (c.models && c.models.length))) {
            var it = normItem({
              uid: "cfg_mig_" + p.id,
              provider: p.id,
              baseUrl: c.baseUrl !== undefined ? c.baseUrl : p.base,
              apiKey: c.apiKey || "",
              model: c.model !== undefined ? c.model : p.model,
              models: c.models || [],
              contextLimit: p.ctx || 128000
            });
            items.push(it);
            if (p.id === lastPid) lastUid = it.uid;
          }
        });
      }
    } catch (_) {}
    if (!items.length && lastPid) {
      items.push(normItem({ uid: "cfg_default_" + lastPid, provider: lastPid, apiKey: "", model: providerById(lastPid).model }));
      lastUid = items[0].uid;
    }
    var st = { items: items, lastUid: lastUid || (items[0] ? items[0].uid : "") };
    // 注意：此处只读迁移，绝不主动 persistStoreV2 写盘——防止 Settings 尚未加载完成时把空配置写入磁盘覆盖用户已保存的配置
    return st;
  }
  function persistStoreV2(st) {
    try { Settings.set(AI_STORE_V2, st); } catch (_) {}
  }
  function listConfigs() { return loadStoreV2().items; }
  function getConfigByUid(uid) {
    var st = loadStoreV2();
    for (var i = 0; i < st.items.length; i++) if (st.items[i].uid === uid) return st.items[i];
    return null;
  }
  function autoLabel(cfg) {
    if (cfg.label) return cfg.label;
    var p = providerById(cfg.provider);
    return p.name + (cfg.model ? " · " + cfg.model : "");
  }
  function saveConfigItem(item, asNew) {
    var st = loadStoreV2();
    var it = normItem(item);
    var foundIdx = -1;
    if (!asNew) for (var i = 0; i < st.items.length; i++) if (st.items[i].uid === it.uid) { foundIdx = i; break; }
    if (foundIdx >= 0) st.items[foundIdx] = it;
    else { it.uid = "cfg_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7); st.items.push(it); }
    st.lastUid = it.uid;
    persistStoreV2(st);
    try { Settings.set(AI_LAST_PROVIDER, it.provider); } catch (_) {}
    return it;
  }
  function deleteConfigItem(uid) {
    var st = loadStoreV2();
    st.items = st.items.filter(function (x) { return x.uid !== uid; });
    if (st.lastUid === uid) st.lastUid = st.items[0] ? st.items[0].uid : "";
    persistStoreV2(st);
  }
  function defaultConfig() {
    var st = loadStoreV2(), i;
    for (i = 0; i < st.items.length; i++) if (st.items[i].uid === st.lastUid && st.items[i].apiKey) return st.items[i];
    for (i = 0; i < st.items.length; i++) if (st.items[i].apiKey) return st.items[i];
    if (st.lastUid) for (i = 0; i < st.items.length; i++) if (st.items[i].uid === st.lastUid) return st.items[i];
    if (st.items.length) return st.items[0];
    return normItem({ provider: "deepseek" });
  }
  function resolveTaskCfg(t) {
    var c = (t.cfgUid && getConfigByUid(t.cfgUid)) || null;
    if (!c) {
      var all = listConfigs();
      for (var i = 0; i < all.length; i++) if (all[i].provider === t.provider) { c = all[i]; break; }
      if (!c) c = defaultConfig();
    }
    var out = normItem(c);
    if (t.model) out.model = t.model;
    return out;
  }
  // 兼容旧外部调用
  function getProviderCfg(id) {
    var st = loadStoreV2();
    for (var i = 0; i < st.items.length; i++) if (st.items[i].provider === id) return st.items[i];
    return normItem({ provider: id || "deepseek" });
  }

  /* ---------- 原生 HTTP 桥（流式聚合，无 CORS） ---------- */
  function ygHttp(opts) {
    return call("yg.http", opts || {}).then(function (r) {
      r = r || { status: -1, body: "", error: "无响应" };
      r.status = Number(r.status || 0);
      r.text = r.text !== undefined && typeof r.text === "string" ? r.text : (r.body == null ? "" : (typeof r.body === "string" ? r.body : String(r.body)));
      return r;
    });
  }
  function absUrlText(base, ref) {
    ref = String(ref || "").trim();
    if (!ref) return "";
    if (/^https?:\/\//i.test(ref)) return ref;
    if (/^\/\//.test(ref)) return (String(base).indexOf("https:") === 0 ? "https:" : "http:") + ref;
    try { return new URL(ref, base).href; } catch (_) {}
    var b = String(base || "");
    if (ref.charAt(0) === "/") return originOf(b) + ref;
    return b.replace(/\/[^/]*$/, "/") + ref;
  }
  function originOf(u) {
    var m = String(u || "").match(/^(https?:\/\/[^/?#]+)/i);
    return m ? m[1] : String(u || "").replace(/\/+$/, "");
  }
  function friendlyChatFatal(e) {
    var msg = String((e && e.message) || e || "接口拒绝访问");
    if (/401|403|Unauthorized|invalid.*key|incorrect.*key|authentication/i.test(msg) && msg.indexOf("密钥") < 0)
      return "API 密钥无效或无权访问该模型：" + msg + "。请检查 AI 配置中的密钥与模型权限（点「编辑」可直接修改已保存配置）。";
    return msg;
  }
  function cleanBaseUrl(base) {
    var b = String(base || "").trim().replace(/\s+/g, "");
    b = b.replace(/\/+$/, "");
    b = b.replace(/\/chat\/completions$/i, "");
    b = b.replace(/\/messages$/i, "");
    b = b.replace(/:streamGenerateContent.*$/i, "");
    b = b.replace(/:generateContent.*$/i, "");
    return b;
  }
  function normalizeSiteUrl(u) {
    u = String(u || "").trim();
    if (!u) return "";
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    return u;
  }
  function friendlyHttpErr(r) {
    var msg = r.error || ("HTTP " + r.status);
    try {
      var j = JSON.parse(r.body || r.text || "");
      var em = (j.error && (j.error.message || j.error.msg || j.error)) || j.message || j.msg;
      if (em) msg = "HTTP " + r.status + "：" + (typeof em === "string" ? em : JSON.stringify(em));
    } catch (_) {
      var raw = r.body || r.text || "";
      if (raw && raw.length < 300 && raw.indexOf("<") !== 0) msg = "HTTP " + r.status + "：" + raw.slice(0, 200);
    }
    return msg;
  }

  function openAiBaseCandidates(base) {
    var rawInput = String(base || "").trim();
    var raw = cleanBaseUrl(rawInput);
    var out = [];
    function push(x) { x = String(x || "").replace(/\/+$/, ""); if (x && out.indexOf(x) < 0) out.push(x); }
    if (!raw) return out;
    if (/\/chat\/completions$/i.test(rawInput.replace(/\/+$/, ""))) { push(raw); return out; }
    var m = raw.match(/^https?:\/\/[^\/]+(\/.*)?$/i);
    var pth = (m && m[1]) ? m[1] : "";
    if (!pth || pth === "/") {
      // 只填了域名根地址（如 https://ai.modelyard.cc）：优先补 /v1，同时保留根地址兜底
      push(raw + "/v1");
      push(raw);
    } else if (/\/v\d+[a-z0-9._-]*$/i.test(pth) || /\/(paas\/v4|compatible-mode\/v1|api\/v\d+)$/i.test(pth)) {
      push(raw);
    } else {
      push(raw);
      push(raw + "/v1");
    }
    return out;
  }

  function looksLikeHtmlBody(txt) {
    return /^\s*<(?:!doctype|html|head|body|meta|script)\b/i.test(String(txt || "").slice(0, 300));
  }

  function extractModelListFromJson(j) {
    var arr = null;
    if (Array.isArray(j)) arr = j;
    else if (j && typeof j === "object") {
      if (Array.isArray(j.data)) arr = j.data;
      else if (j.data && Array.isArray(j.data.data)) arr = j.data.data;
      else if (Array.isArray(j.models)) arr = j.models;
      else if (Array.isArray(j.list)) arr = j.list;
      else if (j.result && Array.isArray(j.result)) arr = j.result;
      else if (j.result && Array.isArray(j.result.data)) arr = j.result.data;
    }
    if (!arr) return null;
    var out = [], seen = {};
    arr.forEach(function (m) {
      var id = typeof m === "string" ? m : (m && (m.id || m.model || m.name)) || "";
      id = String(id || "").replace(/^models\//, "").trim();
      if (id && !seen[id]) { seen[id] = true; out.push(id); }
    });
    return out;
  }

  function aiFetchModels(cfg) {
    var base = cleanBaseUrl(cfg.baseUrl || providerById(cfg.provider).base);
    var key = (cfg.apiKey || "").trim();
    if (!base) return Promise.reject(new Error("请填写 API 地址（中转站地址）"));
    if (!key) return Promise.reject(new Error("请填写 API 密钥"));
    if (cfg.kind === "gemini") {
      var gBases = /\/v1(beta|alpha)?$/.test(base) ? [base] : [base, base + "/v1beta"];
      var gLastErr = "";
      var gTry = function (idx) {
        if (idx >= gBases.length) return Promise.reject(mkErr(gLastErr || "未找到可用的 Gemini 模型接口地址"));
        var b = gBases[idx];
        return ygHttp({ url: b + "/models", method: "GET", headers: { "x-goog-api-key": key }, timeoutMs: 25000 }).then(function (r) {
          if (r.status === 401 || r.status === 403) throw mkErr(friendlyHttpErr(r), true);
          if (r.status >= 200 && r.status < 300 && !looksLikeHtmlBody(r.text)) {
            try { return parseGeminiModels(r.text); } catch (_) {}
          }
          gLastErr = friendlyHttpErr(r);
          return ygHttp({ url: b + "/models?key=" + encodeURIComponent(key), method: "GET", timeoutMs: 25000 }).then(function (r2) {
            if (r2.status >= 200 && r2.status < 300 && !looksLikeHtmlBody(r2.text)) {
              try { return parseGeminiModels(r2.text); } catch (_) {}
            }
            return gTry(idx + 1);
          }).catch(function () { return gTry(idx + 1); });
        }).catch(function (e) { if (e && e.__fatal) throw e; return gTry(idx + 1); });
      };
      var lastErr = "";
      return gTry(0);
    }
    if (cfg.kind === "claude") {
      return ygHttp({ url: base + "/models?limit=100", method: "GET", headers: { "x-api-key": key, "anthropic-version": "2023-06-01" }, timeoutMs: 25000 }).then(function (r) {
        if (r.status >= 200 && r.status < 300 && !looksLikeHtmlBody(r.text)) {
          var list = extractModelListFromJson(JSON.parse(r.text || "{}"));
          if (list && list.length) return list;
        }
        if (r.status === 401 || r.status === 403) throw mkErr(friendlyHttpErr(r), true);
        return ygHttp({ url: base + "/models", method: "GET", headers: { "x-api-key": key, "anthropic-version": "2023-06-01" }, timeoutMs: 25000 }).then(function (r2) {
          if (r2.status < 200 || r2.status >= 300) throw mkErr(friendlyHttpErr(r2), r2.status === 401 || r2.status === 403);
          return extractModelListFromJson(JSON.parse(r2.text || "{}")) || [];
        });
      });
    }
    // OpenAI 兼容：自动尝试 base/v1/models、base/models 等候选路径，遇到 HTML/404 自动回退
    var cands = openAiBaseCandidates(base);
    var urls = [], seenU = {};
    cands.forEach(function (b) { var u = b + "/models"; if (!seenU[u]) { seenU[u] = true; urls.push(u); } });
    var lastErrs = [];
    function tryUrl(i) {
      if (i >= urls.length) {
        var msg = "获取模型失败：接口未在标准模型路径返回 JSON 列表。";
        if (lastErrs.some(function (x) { return /html|网页|非 JSON|<!doctype/i.test(x); })) msg += "你的地址请求到的是网页页面（HTML）而不是接口 JSON，请确认中转站接口前缀（通常需要带 /v1）。";
        if (lastErrs.length) msg += "（详情：" + lastErrs.slice(0, 2).join("；").slice(0, 180) + "）";
        throw mkErr(msg, false);
      }
      var u = urls[i];
      return ygHttp({ url: u, method: "GET", headers: { "Authorization": "Bearer " + key, "Accept": "application/json" }, timeoutMs: 25000 }).then(function (r) {
        if (r.status === 401 || r.status === 403) throw mkErr(friendlyHttpErr(r) + "（密钥未通过验证或无权获取模型，请检查 API 密钥）", true);
        if (r.status >= 200 && r.status < 300 && !looksLikeHtmlBody(r.text)) {
          try {
            var j = JSON.parse(r.text || "");
            var list = extractModelListFromJson(j);
            if (list) {
              if (list.length) { try { list.sourceUrl = u; } catch (_) {} return list; }
              lastErrs.push("接口返回 JSON 但模型列表为空（" + u + "）");
            } else {
              lastErrs.push("接口返回的 JSON 不含 data/models 模型数组字段（" + u + "）");
            }
          } catch (pe) {
            lastErrs.push("返回非 JSON 内容（" + u + "）");
          }
        } else {
          lastErrs.push(r.status === 404 || r.status === 405 ? ("HTTP " + r.status + "（" + u + "）") : (looksLikeHtmlBody(r.text) ? ("返回网页 HTML（" + u + "）") : (friendlyHttpErr(r) + "（" + u + "）")));
        }
        return tryUrl(i + 1);
      }).catch(function (e) {
        if (e && e.__fatal) throw e;
        if (i === urls.length - 1) return tryUrl(i + 1);
        if (e && e.message && lastErrs.indexOf(e.message) < 0 && !/获取模型失败/.test(e.message)) lastErrs.push(e.message.slice(0, 80));
        return tryUrl(i + 1);
      });
    }
    return tryUrl(0);
  }
  function parseGeminiModels(text) {
    var j = JSON.parse(text || "{}");
    return (j.models || []).map(function (m) {
      return String(m.name || "").replace(/^models\//, "");
    }).filter(function (n) { return !!n && /gemini/i.test(n); });
  }

  function buildChatUrl(base, kind) {
    var raw = String(base || "").trim().replace(/\/+$/, "");
    if (kind === "openai" && /\/chat\/completions$/i.test(raw)) return raw;
    if (kind === "claude" && /\/messages$/i.test(raw)) return raw;
    if (kind === "claude") return cleanBaseUrl(raw) + "/messages";
    var cands = openAiBaseCandidates(raw);
    return (cands[0] || cleanBaseUrl(raw)) + "/chat/completions";
  }

  /* ---------- AI 流式对话（支持图片、推理强度、usage 统计、取消、URL 候选回退） ---------- */
  function aiChat(cfg, systemText, userText, opts) {
    opts = opts || {};
    var kind = cfg.kind || "openai";
    var key = (cfg.apiKey || "").trim();
    var model = (opts.model || cfg.model || "").trim();
    var reasoning = opts.reasoning || "high"; // low | high | max
    var timeoutMs = opts.timeoutMs || 720000;
    var idleTimeoutMs = opts.idleTimeoutMs || 200000;
    var maxTokens = opts.maxTokens || 12000;
    var cancelKey = opts.cancelKey || "";
    var onProgress = typeof opts.onProgress === "function" ? opts.onProgress : function () {};
    var isCancelled = typeof opts.isCancelled === "function" ? opts.isCancelled : function () { return false; };
    if (!key) return Promise.reject(mkErr("请先在「AI 配置」填写 API 密钥并保存", true));
    if (!model) return Promise.reject(mkErr("请先在 AI 配置或任务模型选择中填写模型名称", true));
    if (isCancelled()) return Promise.reject(mkCancelErr());

    var images = (opts.images || []).filter(function (im) { return im && (im.base64 || im.dataUrl); });
    var filesText = opts.filesText || "";
    var baseUserText = String(userText || "") + (filesText ? "\n\n【用户上传的本地参考文件内容】：\n" + filesText : "");
    var isOpenAiNative = (cfg.provider === "openai") && /^(o[1-9]|gpt-5)/i.test(model);
    var rawBase = cfg.baseUrl || providerById(cfg.provider).base;
    var chatUrlList = [];
    if (kind === "openai") {
      var trimmedBase = String(rawBase || "").trim().replace(/\/+$/, "");
      if (/\/chat\/completions$/i.test(trimmedBase)) chatUrlList.push(trimmedBase);
      else openAiBaseCandidates(rawBase).forEach(function (b) { chatUrlList.push(b + "/chat/completions"); });
      if (!chatUrlList.length) chatUrlList.push(buildChatUrl(rawBase, "openai"));
    }
    var st = {
      nonStream: !!(opts.forceNonStream || opts.nonStreamHint),
      urlIdx: 0, urlFallbacks: 0,
      dropStreamOpts: false, noReasoning: kind === "openai" ? !isOpenAiNative : false,
      noImage: false, paramTries: 0, capMaxTo: 0,
      useMaxCompletion: isOpenAiNative || /(^|[-_/])gpt-5/i.test(model)
    };

    var hasInputMsgs = Array.isArray(opts.messages) && opts.messages.length > 0;
    function normMsgs() {
      var list = [];
      (hasInputMsgs ? opts.messages : [{ role: "user", content: baseUserText }]).forEach(function (m) {
        if (!m) return;
        var r = (m.role === "assistant" || m.role === "model") ? "assistant" : "user";
        var c = typeof m.content === "string" ? m.content : (m.text !== undefined ? String(m.text) : "");
        if (!c) return;
        var last = list[list.length - 1];
        if (last && last.role === r) last.content += "\n\n" + c;
        else list.push({ role: r, content: c });
      });
      if (!list.length) list.push({ role: "user", content: "请继续执行下一步工作。" });
      if (list[0].role !== "user") list.unshift({ role: "user", content: "请按当前进度继续下一步。" });
      if (filesText) list[0].content += "\n\n【用户上传的本地参考文件内容】：\n" + filesText;
      return list;
    }
    function buildPayload() {
      var url, headers = { "Content-Type": "application/json" }, payload, streamUrl;
      var nMsgs = normMsgs();
      if (kind === "gemini") {
        var b = cleanBaseUrl(rawBase);
        if (!/\/v1(beta|alpha)?$/i.test(b)) b = b + "/v1beta";
        streamUrl = b + "/models/" + encodeURIComponent(model) + ":streamGenerateContent?alt=sse";
        url = b + "/models/" + encodeURIComponent(model) + ":generateContent";
        headers["x-goog-api-key"] = key;
        var contents = nMsgs.map(function (m) { return { role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }; });
        if (images.length && !st.noImage) {
          var targetG = contents;
          for (var gi = targetG.length - 1; gi >= 0; gi--) if (targetG[gi].role === "user") { targetG = targetG[gi].parts; break; }
          if (!Array.isArray(targetG)) targetG = contents[contents.length - 1].parts;
          images.forEach(function (im) { if (im.base64) targetG.push({ inlineData: { mimeType: im.mime || "image/jpeg", data: im.base64 } }); });
        }
        payload = {
          systemInstruction: { parts: [{ text: systemText }] },
          contents: contents,
          generationConfig: { maxOutputTokens: Math.min(65536, Math.max(maxTokens, 16384)) }
        };
        if (!st.noReasoning) {
          var budget = reasoning === "low" ? 1024 : reasoning === "high" ? 8192 : 24576;
          payload.generationConfig.thinkingConfig = { thinkingBudget: budget };
        }
        return { streamUrl: streamUrl, url: url, headers: headers, payload: payload };
      }
      if (kind === "claude") {
        streamUrl = url = buildChatUrl(rawBase, kind);
        headers["x-api-key"] = key;
        headers["anthropic-version"] = "2023-06-01";
        var budgetC = reasoning === "low" ? 2048 : reasoning === "high" ? 8000 : 20000;
        var mt = Math.max(maxTokens, budgetC + 8000);
        var mArrC = nMsgs.map(function (m) { return { role: m.role, content: m.content }; });
        if (images.length && !st.noImage) {
          var contentC = [];
          images.forEach(function (im) { contentC.push({ type: "image", source: { type: "base64", media_type: im.mime || "image/png", data: im.base64 } }); });
          for (var ci = mArrC.length - 1; ci >= 0; ci--) {
            if (mArrC[ci].role === "user") { contentC.push({ type: "text", text: mArrC[ci].content }); mArrC[ci].content = contentC; break; }
          }
        }
        payload = { model: model, max_tokens: mt, system: systemText, messages: mArrC };
        if (!st.noReasoning) payload.thinking = { type: "enabled", budget_tokens: Math.min(budgetC, mt - 1024) };
        return { streamUrl: streamUrl, url: url, headers: headers, payload: payload };
      }
      // OpenAI 兼容（使用解析后的候选端点，支持根地址自动补 /v1）
      streamUrl = url = chatUrlList[st.urlIdx] || chatUrlList[0];
      headers["Authorization"] = "Bearer " + key;
      var mArrO = nMsgs.map(function (m) { return { role: m.role, content: m.content }; });
      if (images.length && !st.noImage) {
        var arr = [];
        for (var oi = mArrO.length - 1; oi >= 0; oi--) {
          if (mArrO[oi].role === "user") {
            arr = [{ type: "text", text: mArrO[oi].content }];
            images.forEach(function (im) {
              var durl = im.dataUrl || ("data:" + (im.mime || "image/jpeg") + ";base64," + im.base64);
              arr.push({ type: "image_url", image_url: { url: durl } });
            });
            mArrO[oi].content = arr;
            break;
          }
        }
      }
      var ml = model.toLowerCase(), safeMax = maxTokens;
      if (/deepseek-reasoner|deepseek-r1|(^|[-_])reasoner/.test(ml)) safeMax = Math.min(32768, Math.max(8192, maxTokens));
      else if (cfg.provider === "deepseek" || ml.indexOf("deepseek-chat") === 0) safeMax = Math.min(8192, Math.max(4096, maxTokens));
      else safeMax = Math.min(16384, Math.max(4096, maxTokens));
      if (st.capMaxTo) safeMax = Math.min(safeMax, st.capMaxTo);
      payload = {
        model: model,
        messages: [{ role: "system", content: systemText }].concat(mArrO)
      };
      if (st.useMaxCompletion) payload.max_completion_tokens = safeMax;
      else payload.max_tokens = safeMax;
      if (!st.noReasoning && (isOpenAiNative || ml.indexOf("reasoner") >= 0)) payload.reasoning_effort = reasoning === "low" ? "low" : "high";
      return { streamUrl: streamUrl, url: url, headers: headers, payload: payload };
    }

    function extractFromJson(j) {
      var txt = "", fr = "";
      if (j.choices && j.choices[0] && j.choices[0].message) {
        txt = j.choices[0].message.content || "";
        if (Array.isArray(txt)) txt = txt.map(function (p) { return p.text || ""; }).join("");
        fr = j.choices[0].finish_reason || "";
      } else if (typeof j.output_text === "string") txt = j.output_text;
      if (!txt && j.content && Array.isArray(j.content)) txt = j.content.map(function (b) { return b.text || ""; }).join("");
      if (!txt && j.candidates && j.candidates[0]) {
        var ps = (j.candidates[0].content && j.candidates[0].content.parts) || [];
        txt = ps.map(function (p) { return p.text || ""; }).join("");
        fr = j.candidates[0].finishReason || "";
      }
      return { text: txt || "", finishReason: fr };
    }

    function attemptSend() {
      if (isCancelled()) return Promise.reject(mkCancelErr());
      var built = buildPayload();
      var useStream = !st.nonStream;
      if (kind === "openai" && !st.dropStreamOpts && useStream) built.payload.stream_options = { include_usage: true };
      if (kind !== "gemini") built.payload.stream = useStream;
      var bodyStr = JSON.stringify(built.payload);
      var progTimer = null;
      if (cancelKey && useStream) {
        progTimer = setInterval(function () {
          if (isCancelled()) { clearInterval(progTimer); return; }
          call("yg.httpProgress", { cancelKey: cancelKey }).then(function (pr) {
            if (pr) onProgress(pr.chars || 0, Date.now(), pr);
          }).catch(function () {});
        }, 2500);
      }
      var reqP = ygHttp({
        url: useStream ? built.streamUrl : built.url,
        method: "POST",
        headers: built.headers,
        body: bodyStr,
        sse: useStream,
        timeoutMs: useStream ? timeoutMs : Math.min(timeoutMs, 780000),
        idleTimeoutMs: idleTimeoutMs,
        maxBodyBytes: 32 * 1024 * 1024,
        cancelKey: cancelKey
      });
      return reqP.then(function (r) {
        if (progTimer) { clearInterval(progTimer); progTimer = null; }
        if (r.cancelled || isCancelled()) throw mkCancelErr();
        var rtext = r.body || "", plainBody = typeof r.body === "string" ? r.body : "";
        // OpenAI 端点候选自动回退：遇到 404/405 或返回 HTML 网页时自动换下一个候选基址（例如根地址补 /v1 后另一个再回退根）
        var looksHtml = looksLikeHtmlBody(plainBody) || (r.status >= 200 && r.status < 300 && looksLikeHtmlBody(r.text || ""));
        if (kind === "openai" && st.urlIdx + 1 < chatUrlList.length && st.urlFallbacks < 3) {
          if (r.status === 404 || r.status === 405 || looksHtml || (r.status === 0 && /404|not found/i.test(r.error || ""))) {
            st.urlIdx++; st.urlFallbacks++;
            if (typeof opts.onUrlFallback === "function") { try { opts.onUrlFallback(chatUrlList[st.urlIdx]); } catch (_) {} }
            return attemptSend();
          }
        }
        var errMsg = friendlyHttpErr(r);
        var low = (rtext + " " + errMsg).toLowerCase();
        if (r.status < 200 || r.status >= 300) {
          if (st.paramTries < 5) {
            if (r.status === 400 || r.status === 422) {
              if (!st.noImage && images.length && /image|vision|modality|multimodal|visual|unsupported.*image/i.test(low)) {
                st.noImage = true; st.paramTries++;
                return attemptSend().then(function (res) { res.droppedImage = true; return res; });
              }
              if (!st.dropStreamOpts && useStream && /stream_options|include_usage/i.test(low)) {
                st.dropStreamOpts = true; st.paramTries++;
                return attemptSend();
              }
              if (!st.nonStream && useStream && /(stream|streaming)\s+(not supported|unsupported)|does not support stream/i.test(low)) {
                st.nonStream = true; st.paramTries++;
                return attemptSend();
              }
              if (!st.noReasoning && /reasoning_effort|thinking|thinkingconfig|budget_tokens/i.test(low)) {
                st.noReasoning = true; st.paramTries++;
                return attemptSend();
              }
              // max_tokens vs max_completion_tokens 参数名自动互换兼容（中转站上的 GPT-5/o 系列模型常见）
              if (/(max_tokens|max_completion_tokens)/i.test(low) && /unsupported|not support|unknown|unrecognized|invalid parameter|extra_forbidden|not permitted/i.test(low) && st.paramTries < 5) {
                st.useMaxCompletion = !st.useMaxCompletion; st.paramTries++;
                return attemptSend();
              }
              if (!st.capMaxTo && /max_tokens|max_completion_tokens/.test(low) && /range|limit|maximum|exceed|valid|must be|<=|8192|4096|16384/i.test(low)) {
                st.capMaxTo = 4096; st.paramTries++;
                return attemptSend();
              }
            }
            if (!st.nonStream && useStream && (r.status === 404 || r.status === 406 || r.status === 501) && !/upstream/i.test(low)) {
              st.nonStream = true; st.paramTries++;
              return attemptSend();
            }
          }
          var fatal = r.status === 401 || r.status === 403 || /invalid.*api.*key|incorrect.*api.*key|authentication failed|unauthorized/i.test(low);
          var e = mkErr(looksHtml ? ("接口返回了网页 HTML 而非 API 响应，请检查接口地址是否正确（可尝试在地址后加 /v1）") : errMsg, fatal);
          e.__status = r.status;
          throw e;
        }
        var txt = "", usage = null, estimated = false, finishReason = String(r.finishReason || ""), reasonChars = Number(r.reasonChars || 0);
        if (r.sse || r.sseFallback) {
          txt = r.text || "";
          usage = r.usage || null;
        } else if (typeof r.text === "string" && r.text && r.text !== r.body) {
          txt = r.text;
          usage = r.usage || null;
        } else {
          try {
            var j = JSON.parse(rtext || "{}");
            if (j.error) {
              var emsg = (j.error.message || j.error.msg || JSON.stringify(j.error)).slice(0, 200);
              throw mkErr("AI 服务端返回错误：" + emsg, false);
            }
            var ex = extractFromJson(j);
            txt = ex.text;
            if (!finishReason && ex.finishReason) finishReason = ex.finishReason;
            usage = r.usage || null;
          } catch (pe) {
            if (pe && pe.message && /^AI 服务端/.test(pe.message)) throw pe;
            txt = "";
          }
          if (!txt && r.text) txt = r.text;
        }
        if (looksHtml || (!r.sse && !r.sseFallback && rtext && looksLikeHtmlBody(rtext) && !txt)) {
          throw mkErr("接口返回了 HTML 网页而非 JSON，正在自动切换兼容接口地址/重试…", false);
        }
        if (usage && (Number(usage.prompt_tokens || 0) > 0 || Number(usage.completion_tokens || 0) > 0 || Number(usage.total_tokens || 0) > 0)) {
          var pt = Number(usage.prompt_tokens || 0), ct = Number(usage.completion_tokens || 0);
          usage = { prompt_tokens: pt, completion_tokens: ct, total_tokens: Number(usage.total_tokens || 0) || (pt + ct) };
          estimated = false;
        } else {
          var ptE = estTokens(systemText + (hasInputMsgs ? JSON.stringify(opts.messages) : baseUserText)) + (images.length && !st.noImage ? images.length * 1100 : 0);
          var ctE = estTokens(txt);
          usage = { prompt_tokens: ptE, completion_tokens: ctE, total_tokens: ptE + ctE };
          estimated = true;
        }
        if (finishReason === "length" || finishReason === "max_tokens") {
          var et = mkErr("AI 本次输出达到长度上限被截断（finish_reason=length，已生成约 " + txt.length + " 字符）", false);
          et.usage = usage; et.estimated = estimated; et.reasonChars = reasonChars; et.finishReason = finishReason;
          et.__truncated = true; et.__aiResponded = true; et.partialText = txt;
          throw et;
        }
        if (!txt || !txt.trim()) {
          var rc = reasonChars, fr = finishReason;
          var isCf = /content_filter|contentfilter|sensitive|safety|moderation/i.test(fr);
          var em;
          if (isCf) em = "模型触发了内容安全过滤（未生成正文），将自动精简网页样本后重试";
          else if (rc > 0 && fr === "length") em = "模型思考过程消耗了全部输出额度（思考 " + Math.round(rc) + " 字）未输出正文，正在自动重试";
          else if (rc > 0) em = "模型仅返回了思考过程未输出正文（思考 " + Math.round(rc) + " 字），正在自动重试";
          else em = "AI 接口本次返回正文为空（中转站排队/上游繁忙或代理未流式回包），正在自动重试";
          var e0 = mkErr(em, false);
          e0.usage = usage; e0.estimated = false; e0.reasonChars = rc; e0.finishReason = fr;
          e0.__emptyContent = true; e0.__contentFilter = isCf; e0.__aiResponded = true;
          throw e0;
        }
        return { text: txt, usage: usage, estimated: estimated, elapsedMs: Number(r.elapsedMs || 0), finishReason: finishReason, droppedImage: st.noImage && images.length > 0 };
      }).catch(function (err) {
        if (progTimer) { clearInterval(progTimer); progTimer = null; }
        if (isCancelled()) throw mkCancelErr();
        throw err;
      });
    }
    return attemptSend();
  }

  function aiTestConnection(cfg) {
    return aiChat(cfg, "你是接口连通性测试助手。", "请只回复两个字：成功", { maxTokens: 2000, timeoutMs: 120000, reasoning: "low", nonStreamHint: true }).then(function (res) {
      return ((res && res.text) || "OK").trim().slice(0, 60);
    }).catch(function (e) {
      if (e && (e.__fatal || e.__cancelled)) throw e;
      // 非流式若中转站不支持或超时，再试一次标准流式连接测试，避免误报「连接失败」
      return aiChat(cfg, "你是接口连通性测试助手。", "请只回复两个字：成功", { maxTokens: 2000, timeoutMs: 120000, reasoning: "low", forceNonStream: false }).then(function (res) {
        return ((res && res.text) || "OK").trim().slice(0, 60);
      });
    });
  }

  function compactSamplesInText(text, maxSampleChars) {
    var s = String(text || "");
    var i1 = s.indexOf("【真实网页样本包"), i2 = s.indexOf("【从目标网站真实抓取的首页");
    var idx = (i1 >= 0 && i2 >= 0) ? Math.min(i1, i2) : (i1 >= 0 ? i1 : i2);
    // 找不到样本块时绝不盲目截断尾部输出指令！直接原样返回
    if (idx < 0) return s;
    var end1 = s.indexOf("\n再次强调：", idx), end2 = s.indexOf("\n【输出格式要求】", idx);
    var ends = [end1, end2].filter(function (x) { return x > idx; });
    var endMark = ends.length ? Math.min.apply(null, ends) : s.length;
    var sampleSection = s.slice(idx, endMark);
    var tailPart = s.slice(endMark);
    if (sampleSection.length <= maxSampleChars) return s;
    var headLen = Math.floor(maxSampleChars * 0.78), tailLen = Math.max(2500, Math.floor(maxSampleChars * 0.22));
    var shortened = sampleSection.slice(0, headLen) + "\n\n…（为避免接口超时/上下文超限，已自动精简样本中部重复卡片与冗余标签）…\n\n" + sampleSection.slice(-tailLen);
    return s.slice(0, idx) + shortened + tailPart;
  }

  /* =====================================================================
     全自绘组件库  /* =====================================================================
     全自绘组件库：下拉框、模型组合框、确认弹窗、输入弹窗（不调用任何系统原生控件）
     ===================================================================== */
  var openPopups = [];
  window.YuanGouCloseTopPopup = function () {
    if (openPopups.length) { var top = openPopups[openPopups.length - 1]; try { top.close(); } catch (_) {} return true; }
    return false;
  };
  function closeAllPopups(except) {
    for (var i = openPopups.length - 1; i >= 0; i--) {
      var p = openPopups[i];
      if (p !== except) { try { p.close(); } catch (_) {} }
    }
  }
  document.addEventListener("pointerdown", function (e) {
    for (var i = openPopups.length - 1; i >= 0; i--) {
      var p = openPopups[i];
      if (p.contains(e.target)) continue;
      p.close();
    }
  }, true);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      var hadPop = openPopups.length > 0;
      closeAllPopups();
      var topDlg = document.querySelector(".yg-dlg-mask[data-top='1']");
      if (topDlg && topDlg.__onEsc) topDlg.__onEsc();
      if (hadPop || topDlg) { e.preventDefault(); e.stopPropagation(); }
    }
  }, true);
  window.addEventListener("scroll", function (e) {
    for (var i = openPopups.length - 1; i >= 0; i--) {
      var p = openPopups[i];
      if (p.pop && p.pop.contains(e.target)) continue;
      p.reposition();
    }
  }, true);
  // 安卓软键盘弹出/收起会触发 window.resize，绝不能因此直接关闭已打开的下拉框，否则用户看到「点了没反应」
  window.addEventListener("resize", function () {
    for (var i = openPopups.length - 1; i >= 0; i--) {
      var p = openPopups[i];
      if (!p.trigger || !p.trigger.isConnected) { try { p.close(); } catch (_) {} }
      else { try { p.reposition(); } catch (_) {} }
    }
  });
  // 弹窗关闭时自动回收仍挂载在下拉列表里的浮层
  setInterval(function () {
    for (var i = openPopups.length - 1; i >= 0; i--) {
      if (!openPopups[i].trigger.isConnected) openPopups[i].close();
    }
  }, 1000);

  function positionPop(trigger, pop) {
    if (!trigger.isConnected) return;
    var r = trigger.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) { pop.style.visibility = "visible"; return; }
    var pw = Math.min(Math.max(r.width, 210), innerWidth - 16);
    pop.style.width = pw + "px";
    pop.style.left = "0px";
    pop.style.top = "-9999px";
    pop.style.visibility = "hidden";
    pop.style.display = "flex";
    var ph = pop.offsetHeight || 200;
    var left = Math.max(8, Math.min(innerWidth - pw - 8, r.left));
    var spaceBelow = innerHeight - r.bottom;
    var top;
    if (spaceBelow >= ph + 14 || spaceBelow >= r.top) top = Math.min(innerHeight - ph - 8, r.bottom + 6);
    else top = Math.max(8, r.top - ph - 6);
    if (top + ph > innerHeight - 8) { ph = innerHeight - top - 8; pop.style.maxHeight = Math.max(140, ph) + "px"; }
    pop.style.left = left + "px";
    pop.style.top = top + "px";
    pop.style.visibility = "visible";
  }

  /**
   * 自绘下拉选择器
   * opts: { items:[{value,label,sub,tag}], value, placeholder, searchable, onChange(val), footer:[{label, onClick}], maxHeight }
   */
  function createSelect(opts) {
    opts = opts || {};
    var items = (opts.items || []).slice();
    var curVal = opts.value !== undefined ? opts.value : (items[0] ? items[0].value : "");
    var el = document.createElement("div");
    el.className = "yg-dd";
    el.innerHTML = '<div class="yg-dd-main"><div class="yg-dd-title"></div><div class="yg-dd-sub"></div></div><span class="yg-dd-caret">▾</span>';
    var titleEl = el.querySelector(".yg-dd-title"), subEl = el.querySelector(".yg-dd-sub"), caretEl = el.querySelector(".yg-dd-caret");
    var pop = null, open = false, curSearch = "";

    function findItem(v) { for (var i = 0; i < items.length; i++) if (String(items[i].value) === String(v)) return items[i]; return null; }
    function drawTrigger() {
      var it = findItem(curVal);
      titleEl.textContent = it ? it.label : (curVal ? String(curVal) : (opts.placeholder || "请选择…"));
      titleEl.classList.toggle("placeholder", !it && !curVal);
      if (it && it.sub) { subEl.textContent = it.sub; subEl.style.display = "block"; }
      else subEl.style.display = "none";
    }
    function renderList() {
      if (!pop) return;
      var listEl = pop.querySelector(".yg-dd-list");
      listEl.innerHTML = "";
      var kw = curSearch.trim().toLowerCase();
      var filtered = items.filter(function (it) {
        if (!kw) return true;
        return String(it.label).toLowerCase().indexOf(kw) >= 0 || String(it.sub || "").toLowerCase().indexOf(kw) >= 0 || String(it.value).toLowerCase().indexOf(kw) >= 0;
      });
      if (!filtered.length) {
        var emp = document.createElement("div"); emp.className = "yg-dd-empty"; emp.textContent = kw ? "没有匹配的选项" : "暂无可选项";
        listEl.appendChild(emp); return;
      }
      filtered.forEach(function (it) {
        var row = document.createElement("div");
        row.className = "yg-dd-item" + (String(it.value) === String(curVal) ? " active" : "");
        var left = document.createElement("div"); left.className = "yg-dd-item-l";
        var tt = document.createElement("div"); tt.className = "yg-dd-item-t"; tt.textContent = it.label;
        left.appendChild(tt);
        if (it.sub) { var sb = document.createElement("div"); sb.className = "yg-dd-item-s"; sb.textContent = it.sub; left.appendChild(sb); }
        row.appendChild(left);
        if (it.tag) { var tg = document.createElement("span"); tg.className = "yg-dd-tag"; tg.textContent = it.tag; row.appendChild(tg); }
        var chk = document.createElement("span"); chk.className = "yg-dd-check"; chk.textContent = String(it.value) === String(curVal) ? "✓" : "";
        row.appendChild(chk);
        row.onclick = function (ev) {
          ev.stopPropagation();
          curVal = it.value;
          drawTrigger();
          close();
          if (opts.onChange) opts.onChange(curVal, it);
        };
        listEl.appendChild(row);
      });
    }
    function openPop() {
      if (open) { close(); return; }
      closeAllPopups();
      open = true;
      el.classList.add("open");
      caretEl.textContent = "▴";
      pop = document.createElement("div");
      pop.className = "yg-dd-pop";
      pop.style.zIndex = "2147483000";
      if (opts.maxHeight) pop.style.maxHeight = opts.maxHeight + "px";
      var needSearch = opts.searchable || items.length > 7;
      if (needSearch) {
        var sw = document.createElement("div"); sw.className = "yg-dd-search";
        var si = document.createElement("input"); si.className = "yg-input yg-dd-search-in"; si.placeholder = opts.searchPlaceholder || "输入关键字搜索筛选…";
        si.oninput = function () { curSearch = si.value; renderList(); };
        si.onclick = function (ev) { ev.stopPropagation(); };
        sw.appendChild(si); pop.appendChild(sw);
      }
      var le = document.createElement("div"); le.className = "yg-dd-list"; pop.appendChild(le);
      if (opts.footer && opts.footer.length) {
        var ft = document.createElement("div"); ft.className = "yg-dd-foot";
        opts.footer.forEach(function (f) {
          var b = document.createElement("button"); b.type = "button"; b.className = "yg-btn soft sm"; b.textContent = f.label;
          b.onclick = function (ev) { ev.stopPropagation(); close(); f.onClick(); };
          ft.appendChild(b);
        });
        pop.appendChild(ft);
      }
      document.body.appendChild(pop);
      renderList();
      var api = { trigger: el, pop: pop, close: close, contains: function (t) { return el.contains(t) || (pop && pop.contains(t)); }, reposition: function () { if (open && pop) positionPop(el, pop); } };
      openPopups.push(api);
      positionPop(el, pop);
      pop.__api = api;
    }
    function close() {
      if (!open) return;
      open = false;
      el.classList.remove("open");
      caretEl.textContent = "▾";
      for (var i = openPopups.length - 1; i >= 0; i--) if (openPopups[i].pop === pop) openPopups.splice(i, 1);
      if (pop && pop.parentNode) pop.parentNode.removeChild(pop);
      pop = null;
    }
    el.style.cursor = "pointer";
    el.style.touchAction = "manipulation";
    el.style.userSelect = "none";
    el.style.webkitUserSelect = "none";
    var lastTglAt = 0;
    el.addEventListener("click", function (e) {
      e.stopPropagation(); e.preventDefault();
      var now = Date.now();
      if (now - lastTglAt < 180) return; // 过滤安卓幽灵点击导致的「刚打开又立刻关掉」
      lastTglAt = now;
      openPop();
    });
    drawTrigger();
    return {
      el: el,
      getValue: function () { return curVal; },
      setValue: function (v) { curVal = v; drawTrigger(); },
      setItems: function (list, keepVal) {
        items = (list || []).slice();
        if (!keepVal || !findItem(curVal)) curVal = items[0] ? items[0].value : "";
        drawTrigger();
        renderList();
      },
      close: close
    };
  }

  /* 自绘组合输入框（用于模型名：可手输任意值，也可展开自绘候选列表选择） */
  function createCombo(opts) {
    opts = opts || {};
    var items = (opts.items || []).slice(); // 字符串数组或 {value,label}
    var wrap = document.createElement("div");
    wrap.className = "yg-combo";
    var input = document.createElement("input");
    input.type = "text"; input.className = "yg-input yg-combo-in";
    input.placeholder = opts.placeholder || "输入或下拉选择…";
    input.autocapitalize = "off"; input.autocomplete = "off"; input.spellcheck = false;
    if (opts.value !== undefined) input.value = opts.value;
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "yg-combo-arrow"; btn.innerHTML = "▾";
    wrap.appendChild(input); wrap.appendChild(btn);
    var pop = null, open = false, filterMode = false;

    function normIt(x) { return typeof x === "string" ? { value: x, label: x } : x; }
    function renderList() {
      if (!pop) return;
      var listEl = pop.querySelector(".yg-dd-list");
      listEl.innerHTML = "";
      var kw = filterMode ? input.value.trim().toLowerCase() : "";
      var all = items.map(normIt).filter(Boolean);
      var shown = all.filter(function (it) { return !kw || String(it.value).toLowerCase().indexOf(kw) >= 0 || String(it.label).toLowerCase().indexOf(kw) >= 0; });
      if (input.value.trim() && !shown.some(function (it) { return String(it.value) === input.value.trim(); })) {
        var customRow = document.createElement("div");
        customRow.className = "yg-dd-item yg-dd-custom";
        customRow.innerHTML = '<div class="yg-dd-item-l"><div class="yg-dd-item-t">使用手动输入的模型</div><div class="yg-dd-item-s"></div></div>';
        customRow.querySelector(".yg-dd-item-s").textContent = input.value.trim();
        customRow.onclick = function (ev) { ev.stopPropagation(); commit(input.value.trim()); };
        listEl.appendChild(customRow);
      }
      shown.slice(0, 200).forEach(function (it) {
        var row = document.createElement("div");
        row.className = "yg-dd-item" + (String(it.value) === input.value.trim() ? " active" : "");
        var l = document.createElement("div"); l.className = "yg-dd-item-l";
        var t = document.createElement("div"); t.className = "yg-dd-item-t"; t.textContent = it.label || it.value; l.appendChild(t);
        row.appendChild(l);
        var chk = document.createElement("span"); chk.className = "yg-dd-check"; chk.textContent = String(it.value) === input.value.trim() ? "✓" : ""; row.appendChild(chk);
        row.onclick = function (ev) { ev.stopPropagation(); commit(it.value); };
        listEl.appendChild(row);
      });
      if (!shown.length && !input.value.trim()) {
        var em = document.createElement("div"); em.className = "yg-dd-empty"; em.textContent = opts.emptyHint || "暂无候选模型，可点「获取模型」拉取或手动输入";
        listEl.appendChild(em);
      }
      if (pop.parentNode) positionPop(wrap, pop);
    }
    function openPop(filter) {
      if (open && filterMode === filter) return;
      closeAllPopups();
      open = true; filterMode = !!filter;
      wrap.classList.add("open");
      pop = document.createElement("div");
      pop.className = "yg-dd-pop";
      pop.style.maxHeight = "290px";
      pop.style.zIndex = "2147483000";
      var le = document.createElement("div"); le.className = "yg-dd-list"; pop.appendChild(le);
      document.body.appendChild(pop);
      renderList();
      openPopups.push({ trigger: wrap, pop: pop, close: close, contains: function (t) { return wrap.contains(t) || (pop && pop.contains(t)); }, reposition: function () { if (open && pop) positionPop(wrap, pop); } });
    }
    function close() {
      if (!open) return;
      open = false; wrap.classList.remove("open");
      for (var i = openPopups.length - 1; i >= 0; i--) if (openPopups[i].pop === pop) openPopups.splice(i, 1);
      if (pop && pop.parentNode) pop.parentNode.removeChild(pop);
      pop = null;
    }
    function commit(v) {
      input.value = v || "";
      close();
      if (opts.onChange) opts.onChange(input.value.trim());
    }
    btn.style.touchAction = "manipulation";
    btn.addEventListener("pointerdown", function (e) { e.preventDefault(); });
    var lastBtnAt = 0;
    btn.onclick = function (e) {
      e.stopPropagation(); e.preventDefault();
      var now = Date.now(); if (now - lastBtnAt < 180) return; lastBtnAt = now;
      if (open && !filterMode) close(); else openPop(false);
    };
    input.style.touchAction = "manipulation";
    input.addEventListener("focus", function () { openPop(false); });
    input.addEventListener("click", function (e) { e.stopPropagation(); if (!open) openPop(false); });
    input.addEventListener("input", function () {
      if (!open) openPop(true); else { filterMode = true; renderList(); }
      if (opts.onChange) opts.onChange(input.value.trim());
    });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); commit(input.value.trim()); }
    });
    return {
      el: wrap,
      input: input,
      getValue: function () { return input.value.trim(); },
      setValue: function (v) { input.value = v || ""; },
      setItems: function (list) { items = (list || []).slice(); if (open) renderList(); },
      close: close
    };
  }

  /* 全自绘确认 / 提示弹窗（替代 window.confirm / alert） */
  function openYgDialog(cfg) {
    closeAllPopups();
    var mask = document.createElement("div");
    mask.className = "yg-dlg-mask";
    mask.setAttribute("data-top", "1");
    var card = document.createElement("div");
    card.className = "yg-dlg-card";
    var title = document.createElement("div"); title.className = "yg-dlg-title"; title.textContent = cfg.title || "提示";
    var msg = document.createElement("div"); msg.className = "yg-dlg-msg";
    if (cfg.html) msg.innerHTML = cfg.html; else msg.textContent = cfg.message || "";
    card.appendChild(title); card.appendChild(msg);
    if (cfg.bodyEl) { var bw = document.createElement("div"); bw.className = "yg-dlg-bodyel"; bw.appendChild(cfg.bodyEl); card.appendChild(bw); }
    var btns = document.createElement("div"); btns.className = "yg-modal-btns";
    var cancelBtn = null;
    if (cfg.cancelText !== null) {
      cancelBtn = document.createElement("button"); cancelBtn.type = "button"; cancelBtn.className = "yg-btn ghost";
      cancelBtn.textContent = cfg.cancelText || "取消";
      btns.appendChild(cancelBtn);
    }
    var okBtn = document.createElement("button"); okBtn.type = "button";
    okBtn.className = "yg-btn " + (cfg.danger ? "danger" : "primary");
    okBtn.textContent = cfg.okText || "确定";
    btns.appendChild(okBtn);
    card.appendChild(btns); mask.appendChild(card); document.body.appendChild(mask);
    function finish(val) {
      mask.__closed = true;
      if (mask.parentNode) mask.parentNode.removeChild(mask);
      if (cfg.onClose) cfg.onClose(val);
    }
    mask.__onEsc = function () { finish(false); };
    mask.onclick = function (e) { if (e.target === mask && cfg.maskClose !== false) finish(false); };
    okBtn.onclick = function () { finish(true); };
    if (cancelBtn) cancelBtn.onclick = function () { finish(false); };
    return { el: mask, close: function (v) { if (!mask.__closed) finish(v); }, okBtn: okBtn, card: card };
  }
  function ygConfirm(title, message, okText, danger) {
    return new Promise(function (resolve) {
      var settled = false;
      var d = openYgDialog({
        title: title, message: message, okText: okText || "确定", cancelText: "取消", danger: !!danger,
        onClose: function (v) { if (!settled) { settled = true; resolve(!!v); } }
      });
    });
  }

  /* 任务代码 JSON 解析（沿用稳定实现） */
  function extractCodeJson(text) {
    var s = String(text || "").trim();
    s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    var tries = [s];
    var a = s.indexOf("{"), b = s.lastIndexOf("}");
    if (a >= 0 && b > a) tries.push(s.slice(a, b + 1));
    var lastErr = null;
    for (var i = 0; i < tries.length; i++) {
      try {
        var obj = JSON.parse(tries[i]);
        if (obj && typeof obj === "object") {
          if (obj.manifest && obj.main) return normalizeCodeObj(obj);
          if (typeof obj.main === "string") return normalizeCodeObj({ manifest: obj.manifest || {}, main: obj.main });
        }
      } catch (e) { lastErr = e; }
    }
    throw new Error("AI 输出未能解析为有效的 JSON 规则对象" + (lastErr && lastErr.message ? "（" + lastErr.message + "）" : "") + "。原文片段：" + s.slice(0, 220));
  }

  function normalizeCodeObj(obj) {
    var mf = obj.manifest;
    if (typeof mf === "string") mf = JSON.parse(mf);
    if (!mf || typeof mf !== "object") mf = {};
    var main = String(obj.main || "");
    if (!main.trim()) throw new Error("AI 未返回 main.js 代码内容");
    mf.id = String(mf.id || "yg_" + Math.random().toString(36).slice(2, 10)).replace(/[^a-zA-Z0-9_.-]/g, "_");
    if (!mf.name && !mf.title) mf.name = "源构工坊源";
    mf.name = mf.name || mf.title;
    mf.title = mf.title || mf.name;
    mf.version = mf.version || "1.0.0";
    mf.api = 1;
    mf.runtime = "js";
    mf.entry = "main.js";


    var ui = typeof obj.ui === "string" ? obj.ui : (obj.ui && typeof obj.ui.html === "string" ? obj.ui.html : "");
    return { manifest: mf, main: main, ui: ui };
  }

  function buildCustomUiPrompt(mode) {
    var isAgent = mode === "agent";
    return [
      "\n【本次特别开启：插件自带自定义 UI 布局（最高优先级专项契约）】",
      isAgent
        ? "1. 你必须在工作文件夹中额外创建并完整编写本地文件 ui/index.html（用 write_file 创建、append_file 分段追加或 patch_file 修改；严禁只写 main.js 而漏掉 ui/index.html），并在 manifest.json 中声明 customUi 对象。"
        : "1. 你本次输出的顶层 JSON 必须包含【三个】字段：{\"manifest\":{...},\"main\":\"...\",\"ui\":\"...\"}。其中 \"ui\" 字段是完整自包含的单文件 HTML 源码字符串（CSS 放在 <style>、JS 放在 <script> 中全部内联），软件打包时会自动写入插件包的 ui/index.html。覆盖前文任何只输出 {manifest, main} 两字段的格式要求！",
      "2. manifest.customUi 字段格式必须为：\"customUi\": {\"enabled\": true, \"entry\": \"ui/index.html\", \"title\": \"插件界面标题\", \"navTitles\": {\"home\": \"首页新标题(≤5字)\", \"category\": \"分类新标题(≤5字)\"}, \"type\": \"插件类型\", \"contentType\": \"类型代码\", \"detailRoute\": \"software\"}。同时在 manifest 顶层同步写上 \"bizType\" 和 \"contentType\" 为该类型（如 \"视频\"/\"video\"、\"小说\"/\"novel\"、\"漫画\"/\"comic\"、\"直播\"/\"live\"、\"音乐\"/\"music\"，软件没适配的其他类型可用自定义中文类型名）。软件开启插件后会自动用 navTitles 替换导航栏「首页」「分类」标题，并将插件自动识别归类到插件中心对应类型标签页（标签栏会自动扩展显示新类型）。",
      "2.1 【「UI 布局」字样标识与严格识别契约】：manifest 顶层必须包含 tags 数组并在其中明确写入 " + JSON.stringify("UI 布局") + " 字样（例如 \"tags\": [\"UI 布局\", \"短剧\"]，若已有其他 tags 则追加保留），同时在 manifest.customUi 中写 \"badge\": \"UI 布局\"、\"themeAdaptive\": true。软件只根据【customUi.enabled=true 或 tags 里的「UI 布局」字样】且【ui/index.html（或 customUi.entry 指定的 ui/ 下 HTML）文件真实存在且完整】两者同时满足才启用自定义 UI。若用户没有勾选生成 UI 布局（普通插件任务），manifest 中严禁出现 customUi 字段和「UI 布局」标签，自定义入口文件也严禁放进包内，确保无 UI 插件继续使用软件原生首页与分类布局。",
      "2.2 【主题外观 100% 适配硬性要求（默认主题与所有外部下载主题通用）】：你生成的 UI 布局必须完整适配软件当前的主题外观——无论主题是默认深色、默认浅色，还是用户下载的漫画、iOS、Material Design 3、MIUIX、新春等任意第三方主题，界面背景、卡片、文字、按钮、边框、侧栏都必须随主题自动变化。软件运行时会自动把当前主题计算后的全部 CSS 变量（--bg、--surface、--surface2、--surface3、--text、--text2、--text3、--primary、--primary2、--primary-dim、--line、--radius、--radius-s、--shadow 等）、外部主题样式表以及 body 上的 light / appearance-* class 实时注入并同步到插件页面中（还会通过 window.UMPluginUI.onThemeChange(cb) 实时通知切换）。因此你必须严格遵守：①html、body、最外层页面容器背景一律使用 background: var(--bg, #f4f5f7)，文字基础色 color: var(--text, #17191d)，严禁在 body 或最外层容器写死 #0e0e16、#121220、#0f1115、#ffffff 等固定深色/浅色背景；②侧边栏、顶栏、搜索框、卡片、面板背景使用 var(--surface, #ffffff) 和 var(--surface2, #f0f1f5)，不要用固定深灰底色；③所有标题、正文、副标题文字颜色分别用 var(--text, #17191d)、var(--text2, #5f6672)、var(--text3, #8a8f98)，严禁全篇写死 color:#fff 导致浅色漫画主题下白字看不见；④主按钮、搜索按钮、选中 tab、高亮强调、徽标用 background: var(--primary, #5b8cff); color: #fff（或主题对比色），浅色高亮底与选中项背景用 var(--primary-dim, rgba(91,140,255,.15))；⑤边框/分割线用 1px solid var(--line, rgba(128,128,128,.18))，圆角用 var(--radius, 14px) 和 var(--radius-s, 9px)，卡片阴影用 var(--shadow)。唯一例外是海报图片上的底部片名遮罩，允许使用 linear-gradient(transparent, rgba(0,0,0,.8)) 配合白色文字以保证图片上可读。做完后请自查一遍 CSS，确保浅色主题下不会出现深黑大色块、深色主题下不会出现刺眼纯白大背景。",
      "3. main.js 必须额外导出一个【同步执行、纯 ES5、禁止 Promise/async】的 uiQuery(action, params) 函数（与模块其他导出函数挂在同一个导出对象上，确保 module.exports 能导出它），支持以下分支并返回普通 JS 对象/数组：",
      "   - action === 'home'：返回 {banner: [前5张精选卡片], sections: [{title:'为你推荐', categoryId:'分类ID', items:[卡片数组]}, ...]}（推荐/热门/最新等板块，各 8~15 条真实数据）；",
      "   - action === 'categories'：直接返回与 categories() 相同的分类数组 [{id, name, filters?}]；",
      "   - action === 'catalog'：params 为 {categoryId, page, filters}，返回 {items: [卡片数组], hasMore: true/false}（内部直接复用你自己的 catalogPage 逻辑，注意把 cursor 与页码兼容好）；",
      "   - action === 'search'：params 为 {keyword, page}，返回 {items: [卡片数组]}（直接复用 search 逻辑）；",
      "   - 每张卡片 item 必须含：id（纯详情 ID）、title、cover 与 coverUrl（完整 http(s) 封面绝对地址或插件本地桥图片 URL）、bizType（中文类型）、contentType（video/novel/comic/music/live 等类型代码），可加 subtitle/remark 副标题与 score/ep 角标。",
      "4. ui/index.html 必须是完整精美的插件原生级界面，【严禁重复渲染软件的底部/侧边/顶部主导航栏】（外层软件导航保留）：",
      "   - 电脑宽屏布局（@media (min-width: 860px)）：左侧 190px 固定分类/剧场侧边栏 + 右侧大焦点横幅轮播 Hero 区 + 顶部搜索框与分类筛选 chips + 4~6 列自适应海报网格（grid-template-columns: repeat(auto-fill, minmax(165px, 1fr))），卡片带悬停放大与光晕效果；",
      "   - 手机竖屏布局（@media (max-width: 859px)）：顶部紧凑品牌栏与圆角搜索框 + 大图海报 Banner 轮播 + 横向可滚动吸顶分类胶囊栏 + 3 列竖版海报网格（普通视频/漫画也可 2 列卡片流），字号 12~14px，标题最多 2 行省略（-webkit-line-clamp:2），留白紧凑适合触控；",
      "   - 若宿主传入的初始标签为分类（window.__UM_INITIAL_TAB === 'category' 或 UMPluginUI.initialTab === 'category'），首次渲染默认展示分类筛选面板与分类列表视图；",
      "   - 配色采用与优幕一致的现代沉浸式风格（深色底 #0f1219/#171b26、高亮主题色 #ff4d4f 或 #4f7cff、圆角 12px、细腻边框与阴影），不要引用任何外部 CDN/在线字体/第三方 JS 库，保证完全离线可用。",
      "5. 界面中【严禁自行写 parent.postMessage 或原生桥字符串调用】，只能使用宿主已注入的全局桥对象 window.UMPluginUI：",
      "   - UMPluginUI.uiQuery(action, params) -> Promise(数据)：调用插件 main.js 的 uiQuery（例如 UMPluginUI.uiQuery('home', {})）；",
      "   - UMPluginUI.invoke(fnName, ...args) -> Promise(结果)：调用插件任意导出函数；",
      "   - UMPluginUI.openDetail(item)：点击任意卡片时调用！宿主会自动按 item 的 contentType/bizType 分流：视频/直播→软件原生详情与播放器页面；小说→软件小说阅读器；漫画→软件漫画阅读器；音乐→软件音乐播放详情页；【如果是软件没有适配的其他类型】，宿主会自动回调你界面里的 window.onYmDetail(item)（若需支持其他类型自带阅读/播放页，请定义 window.onYmDetail = function(item){ ...渲染详情与阅读/播放视图并带返回列表按钮... }）；",
      "   - UMPluginUI.proxyImg(url, referer) -> Promise(代理URL)：封面图加载失败（防盗链/403）时回退用代理地址兜底（建议 <img> 绑定 onerror 调用），确保每张封面都能显示；",
      "   - UMPluginUI.toast(msg)：轻提示。",
      "6. 交互完整性：分类切换即时拉取并渲染对应分类列表、提供分页加载更多（加载下一页按钮或滚动触底）、搜索框回车/点击按钮触发真实搜索、加载中与空结果有友好提示。代码精炼紧凑（HTML 总长建议 9KB~18KB，main.js 建议 14KB~22KB），严禁输出到一半截断！",
      "7. 返回键关闭弹窗契约（必须实现）：软件已内置原生顶栏（含切换视频源与搜索按钮），你无需在自定义 UI 顶部重复写切换源按钮，保留自身页面顶部风格即可；你必须在 <script> 中定义 window.onYmBack = function(){ ... }：当页面内存在已打开的下拉菜单、筛选面板、抽屉、弹窗（modal/dialog/sheet/mask）时，关闭最上层的一个并 return true；若没有任何弹窗或菜单处于打开状态，则不处理并 return false（软件随后执行正常的返回上一层，回到详情或主页面时插件首页 DOM 与滚动位置由软件原生保活，严禁在 visibilitychange/popstate 中主动重置 scrollTop 或重新刷新首页数据）。"
    ].join("\n");
  }


  /* ---------- 参考规范契约提示词（源自指定视频源/插件参考包提炼） ---------- */
  /* ---------- 参考规范契约提示词（严格对齐用户提供的 3 个视频源与 3 个插件官方参考包实现） ---------- */
  var COMMON_CONTRACT = [
    "【优幕沙箱与交付硬约束（以下每一条都对应真实软件运行环境，违反任何一条实测都会失败）】",
    "1. 最终只输出一个严格合法的 JSON 对象：{\"manifest\":{...manifest对象...},\"main\":\"完整 main.js 源码字符串\"}。不要 markdown 围栏、不要代码前后解释文字。main.js 内的双引号、反斜杠、换行必须正确转义进 JSON 字符串。为保证单次输出完整不被 max_tokens 截断，请把 main.js 控制在精炼高质量的范围（建议 14KB～28KB、不超过 900 行，复用辅助函数、注释精简，严禁重复堆砌大段相同代码，严禁留 TODO 或半成品占位函数）。",
    "2. 语法与导出：全篇使用稳妥的 ES5 语法（var、普通 function、字符串 + 拼接或数组 join；禁止 import/export、禁止可选链 ?.、禁止空值合并 ??、禁止 class 私有字段）。main.js 末尾必须写：var __exports = { categories: categories, catalogPage: catalogPage, search: search, detail: detail, resolveMedia: resolveMedia /*, 其它函数 */ }; if (typeof module !== 'undefined' && module.exports) { module.exports = __exports; } if (typeof exports !== 'undefined') { for (var ek in __exports) exports[ek] = __exports[ek]; }。",
    "3. 【绝对同步执行】宿主用 Rhino 同步调用导出函数并立即 JSON.stringify 返回值，绝不等待 Promise！所有导出函数与内部网络请求【严禁 async / await / Promise.then 返回】，必须同步直接 return 普通对象/数组/字符串。",
    "4. 每次调用导出函数都会新建 Rhino 作用域，顶层 var 变量【不会跨调用保留】！登录 Cookie、token、会话状态必须用 host.saveState('session', 字符串) 与 host.loadState('session') 持久化，或用 host.cacheGet(key)/host.cacheSet(key, val, ttlMs) 缓存。",
    "5. 网络请求用同步 host.fetch(req)：{ url:'完整绝对URL', method:'GET'|'POST', headers:{...}, body:可选字符串, timeoutMs:15000, maxBodyBytes:6291456, anyStatus:true, followRedirects:true }，返回 { status:数字, body:字符串, headers:{...} }。封装统一的 requestText(url, opts) 辅助函数：内置浏览器 User-Agent（手机和桌面 UA 至少准备一个）、Referer、超时 15000ms、anyStatus:true、失败自动重试 2 次（host.sleep(800)）、返回字符串前用 typeof r.body==='string'?r.body:host.utf8Decode(r.body) 解码，并合并 set-cookie 到 saveState 会话。请求返回 403/412/503 时检查是否需要完整 Referer、Origin、Cookie 或特定 UA。",
    "6. host API 精确签名（注意返回值类型，用错类型是常见翻车原因）：host.source（当前模块ID字符串）、host.dramaId(sourceId)（返回 '模块ID:sourceId'）、host.chapterId(sourceId, key)、host.resolveUrl(base, ref)（返回相对路径解析后的绝对 URL 字符串，务必用它补全相对链接）、host.parseUrl(raw)、host.loadState(name)（无数据返回空字符串或 null，用前判空）、host.saveState(name, str)、host.cacheGet(key)/host.cacheSet(key, val, ttlMs)、host.sleep(ms)、host.log(msg)、host.youmuBridgeInfo()（返回对象或 JSON 字符串）、host.prepareWebMedia(mediaObj, sourceName)（可包装后返回）、host.base64Encode(strOrBytes)→base64字符串、host.base64Decode(b64)→Uint8Array字节数组（要还原成文本必须写 host.utf8Decode(host.base64Decode(b64))）、host.utf8Encode(str)→Uint8Array、host.utf8Decode(bytes)→字符串、host.md5(str)→Uint8Array（要 32 位 hex 签名必须写 host.hexEncode(host.md5(str))，不要直接 String(host.md5())！）、host.sha256(str)→Uint8Array（同理配 host.hexEncode）、host.hexEncode(bytes)→hex字符串、host.aesCbcEncrypt/aesCbcDecrypt(key,iv,data)→Uint8Array（解密后配 host.utf8Decode 转字符串）。沙箱【没有】window、document、querySelector、DOMParser、原生 fetch、XMLHttpRequest、jQuery！解析 HTML 一律用 JS 正则 + 辅助函数（absUrl、cleanText 解码实体、getAttr 兼容单双引号属性顺序）。",
    "7. 【严禁伪造数据与假链接】：禁止写死固定的假标题列表、假 m3u8 地址、假封面地址、保底假剧集（例如解析不到就 push 一个写死的'第1集'）。解析不到时必须 throw new Error('具体哪一步解析为空') 让实测暴露出来。",
    "8. 【封面图片铁律——优幕首页封面全空 NO POSTER 是最常见事故】：优幕卡片读取封面顺序是 item.cover || item.coverUrl || item.poster || item.pic（详情读 drama.cover || drama.coverUrl）。因此 catalogPage 和 search 的每个 item 以及 detail 的 drama（顶层也同步放一份）都必须写入 cover、coverUrl（插件同时写 poster、pic）为【完整 http(s):// 绝对图片地址】！注意：",
    "   - 大量网站图片用懒加载：真实封面藏在 data-original / data-src / data-lazy-src / data-url / data-lazy 属性里，而 src 属性是灰色占位图 lazyload.gif 或 blank.png！写 pickImg(tagOrBlock) 辅助函数按顺序优先提取 data-original、data-src、data-lazy-src、data-lazy、data-original-src，最后才取 src，并过滤包含 lazy/loading.gif/placeholder/blank.gif 的占位地址；若整个 a 标签内只有背景图 url(...) 也兼容匹配 background-image。",
    "   - 用 absUrl(u, baseUrl) 把 //xxx、/uploads/xxx、相对路径全部转成 http(s):// 绝对地址（// 开头补 https:）。若图片 CDN 有防盗链，给每个 item 同时填 coverReferer: baseUrl + '/'（detail.drama 也填 referer/coverReferer）。",
    "   - 优幕实测门禁会真实 HTTP 请求你返回的首个封面 URL 检查是否 2xx 且返回图片内容，封面为空、是占位图或请求不通都会导致实测不通过、不予导入！",
    "9. 【播放/内容链接铁律】：优幕实测会调用 resolveMedia({ dramaId, chapter, source, index:1, lineIndex:0 }) 并【真实 HTTP 探测返回的 url】——若返回的是 HTML 播放网页地址而不是真实视频流（m3u8/mp4 等），探测到 text/html 会直接判定不通过、不予导入！resolveMedia 必须深入播放页 script 里的播放器配置（player_aaaa、player_data、window.__INITIAL_STATE__、JSON 接口、base64/AES 混淆参数、iframe src 等）解出真实流地址，并返回 { url: 真实流地址, hls: /\\.m3u8(\\?|$)/i.test(url), referer: referer, headers: { 'User-Agent': UA, 'Referer': referer } }。",
    "10. SPA / JSON 接口站适配：如果首页/列表页 HTML 是空壳（只有 <div id=app> 挂载点，卡片由内联 script 的 __NEXT_DATA__/__INITIAL_STATE__ 或 XHR API 渲染），必须从样本提供的内联 JSON 数据脚本、script src 线索或常见接口路径规律中找出真实数据接口（如 /api/...、/index.php/...、带签名参数接口），用 host.fetch 请求 JSON 并 JSON.parse 后映射字段，绝不能去正则匹配不存在的 HTML 卡片。manifest.baseUrl 必须等于用户目标网站根地址。",
    "11. 【多分类/多标签页封面一致性铁律——禁止只在首页有封面】：categories() 返回的每一个分类/标签页（尤其是像「XX·XX原创」这类二级标签筛选 tab）点击进去后都直接调用 catalogPage(page, category.id, filters)，不同分类对应的 URL 模板或 HTML 卡片结构可能与首页推荐列表不同！catalogPage 内部必须对所有 category 分支统一使用同一个健壮的卡片解析函数（支持懒加载 data-original/data-src、背景图、JSON 内嵌字段，若不同分类页面结构差异大则在分支内分别适配后再走统一的 item 字段映射），保证【任意分类、任意分页】返回的每个 item 都有非空且各不相同的真实封面 cover/coverUrl。封面 URL 若带 & 参数必须先解码 HTML 实体（&amp; → &），完整保留 query 签名参数（如 auth_key=... 严禁截断丢弃），并填正确的 coverReferer（值为图片所属站点根地址+'/'）。优幕实测门禁会自动抽测多个不同分类的封面覆盖率，某分类封面大面积为空将直接判定失败不予导入！",
    "12. 【详情解析稳定性铁律——禁止草率 throw「详情缺少片名或封面」】：用户点击任意列表卡片进入详情页时，detail(sourceId) 必须对【所有分类、所有来源域名的详情条目】都能返回非空标题与非空封面。编写 detail 时必须：a) requestText 检查 HTTP status（2xx 才算正常正文；403/412/503 带完整 Referer/Origin/Cookie 重试 2 次，非 2xx 抛出带状态码的明确错误而非拿空 HTML 去解析）；b) 标题多重兜底：og:title / twitter:title / <h1...> / data-track-*-title / <title> 标签清洗（去掉网站后缀如「- xxx影视」）；c) 封面多重兜底：og:image / twitter:image / <link rel='image_src'> / 详情页主海报容器内 img 的 data-original|data-src|src（兼容背景图）→ 若详情页确实无海报可用列表传入封面兜底但不得为空字符串；d) 严禁写了简单正则后就 `if(!title||!cover) throw` 直接放弃，必须穷尽上述选择器与兜底链都试过；e) chapters 的 pageUrl 必须用 host.resolveUrl(当前详情页完整URL, 相对href) 拼成绝对 URL（注意以当前详情页的 origin 为基准，不要错用其它站的 baseUrl）。若任务指定只针对一个目标网站生成，main.js 严禁出现或引用任何其它无关网站的域名与逻辑。",
    "13. 【匹配弹幕契约——网站有弹幕必须把弹幕抓下来】：源构时要主动探测目标网站或播放页是否提供弹幕数据（在 samples/ 网页源码、播放器配置 JSON 或接口响应中搜索 danmaku、barrage、弹幕、cmt、comment、cid、bulletScreen 等线索，或用 http_fetch 探测网站弹幕接口 / 弹弹play公开接口 / 视频站自带弹幕接口）。如果该网站/视频源有可用弹幕接口：a) manifest.json 的 capabilities 数组【必须加入 danmaku 字符串项】（例如 [\"search\",\"categories\",\"catalogPage\",\"detail\",\"danmaku\"]，插件同理）；b) main.js 末尾 __exports 中【必须额外导出两个同步函数】：danmakuIds(task) 与 danmaku(series, video, cid, durationMs)。danmakuIds(task) 接收对象 task={dramaId, chapter, title, dramaTitle, source, index, episode}，返回普通对象 {series: 弹幕番剧或作品ID字符串, video: 弹幕剧集或分段ID字符串}（可用 host.cacheSet 缓存匹配结果以便后续快速取弹幕）；danmaku(series, video, cid, durationMs) 返回弹幕数组或 {items:[...]}，每个弹幕元素格式 {time: 出现秒数(数字，可带小数), text: 弹幕文字, mode: 1(滚动)或4(底部)或5(顶部), color: \"#ffffff\"}（color 也可传整数色值）。c) 若弹幕接口偶发请求失败，函数内部 try/catch 返回空数组 []，严禁抛错影响视频正常播放。如果经过探测确认网站没有任何弹幕，则 capabilities 不加 danmaku，也不导出 danmakuIds/danmaku，并在 notes.md 注明该站无弹幕接口。",
    "14. 【插件类型自动匹配与对应详情/阅读契约——必须一次配对类型与接口】：当任务类型为插件（plugin）时，必须根据目标网站的实际内容属性【自动匹配插件类型】并在 manifest.json 中明确声明：a) 影视/短剧/动漫/综艺视频类 → manifest 写 contentType: \"video\", bizType: \"影视\"，导出 resolveMedia 解析播放直链（点击内容进入影视详情页，点剧集进播放器）；b) 小说/文学/书城文字类 → manifest 写 contentType: \"novel\", bizType: \"小说\", isNovel: true，detail 返回非空 chapters 章节列表（每项含 title/name 与 pageUrl/url），并额外导出 readChapter(ch)（在 __exports 同时映射 chapterContent: readChapter）：参数 ch 可能是章节对象也可能是 URL 字符串，开头必须写 var cu = typeof ch === \"string\" ? ch : ((ch && (ch.pageUrl || ch.url || ch.chapterUrl || ch.sourceId)) || \"\"); 然后抓取章节阅读页提取正文段落，返回 { content: 正文纯文本(段落间用换行符分隔), title: 章节标题 } 或字符串正文，点击内容优幕会自动识别进入小说详情页和小说阅读器；c) 漫画/漫改图片连载类 → manifest 写 contentType: \"comic\", bizType: \"漫画\", isComic: true，detail 返回非空 chapters 话/章节列表，并额外导出 comicPages(ch)（参数 ch 同样兼容对象或 URL 字符串写法）：抓取该话阅读页提取全部原图 URL（注意防盗链，图片用绝对 URL），返回 { images: [\"https://.../1.jpg\"], referer: baseUrl + \"/\" } 或图片 URL 字符串数组，点击内容优幕会自动识别进入漫画详情页和漫画阅读器。禁止把小说站或漫画站错误标成 video，否则点击会进影视详情页导致加载失败。"
  ].join("\n");

  var VS_SPEC = [
    "【视频源任务规范（与优幕参考包内 共青春影院 / 次元城 / 青空 官方视频源同一契约）】",
    "manifest.json：{ id: 小写字母数字下划线, name: 源名称, title: 同name, description: '站点与功能简介', version: '1.0.0', api: 1, runtime: 'js', entry: 'main.js', baseUrl: 网站根地址, hosts: ['域名1','*.域名2', ...图片CDN域名], capabilities: ['search']（若有账号登录加 'account'）, allowEmptyCatalog: false, adult: false }。注意视频源 manifest 不要写 type:'module'。",
    "main.js 必须同步导出以下方法（挂到 __exports 并赋给 module.exports）：",
    "1) categories(force) → [{ id:'分类id（如路径或分类字符串）', name:'分类名', filters:[{ key:'year'|'type'|'area'|'lang'|'sort', name:'年份/剧情/地区/语言/排序', options:[{name:'全部', value:''},{name:'2026', value:'2026'}] }], children: 可选子分类 }]。分类标签页必须尽量覆盖网站顶部导航所有影视/短剧/动漫/标签分类；filters 要按网站真实筛选链接提取。",
    "2) catalogPage(page, category, filters) → 参数顺序 (page, category, filters)，同时兼容首参为对象 {page, category, filters}。根据 category 与 filters 键值拼出正确的筛选分页 URL（把 filters 非空值拼进 URL 参数或路径），请求页面后正则提取卡片。返回 { items: items, list: items, page: page, hasMore: 布尔值, total: 可选总数 }。每个 item 必须含：{ id: host.dramaId(sourceId), source: host.source, sourceId: sourceId, title: 标题, name: 标题, cover: 绝对封面URL, coverUrl: 绝对封面URL, coverReferer: baseUrl+'/', note: '更新至xx集/HD/年份', remark: 同note, typeName: 可选类型名 }。sourceId 是详情页唯一标识（数字ID或去重后的详情路径段），detail(sourceId) 能靠它拼回详情页。",
    "3) search(page, query) → page 在前 query 在后（首参是字符串时兼容 query 在前）。搜索页 URL 按网站真实 form action / input name（如 wd、keyword、q、s）构造，注意有些站搜索是 POST 或需 base64/特殊编码关键词。返回格式同 catalogPage（{items, list, page, hasMore}），同样必须带真实封面。",
    "4) detail(sourceId, lineIndex) → 兼容传入 '模块ID:xxx' 完整 id（若开头是 host.source + ':' 则去掉前缀还原 sourceId）或 drama 对象。lineIndex 默认 0。返回 { drama: { id: host.dramaId(sourceId), source: host.source, sourceId: sourceId, title, name: title, cover, coverUrl, poster: cover, pic: cover, coverReferer: baseUrl+'/', referer: baseUrl+'/', intro, description: intro, desc: intro, author, area, year, typeName, episodeCount: chapters.length, note, remark }, chapters: chapters, lines: [{ name: '线路名', count: 该线路集数 }], activeLine: Number(lineIndex)||0 }。",
    "   - chapters 每项必须含：{ id: host.chapterId(sourceId, '线路' + lineIndex + '_' + idx), source: host.source, title: 集名（如第1集/HD）, currentEpisode: 从1开始的集序, sid: String(线路序号), nid: String(集序号), sourceName: 线路名称, pageUrl: 该集播放页完整 http(s) URL, referer: 播放页Referer }。若详情页自带直链可另存 videoUrl/directUrl，但 pageUrl 也要尽量是真实页面。",
    "   - 多线路处理：解析详情页所有线路名（播放列表 tab 标题/线路按钮名），lines 返回全部 [{name, count}]；lineIndex>0 时切换请求对应线路 URL 或解析对应第 lineIndex 个播放列表 ul/div 块的剧集，返回对应 chapters 并在 chapter.sourceName 写该线路名。只有一个线路时 lines 返回 [{name:'默认线路', count: chapters.length}]。",
    "5) resolveMedia(task) → task.chapter 是本模块 detail 返回的章节对象（也可能外层只传了 chapter 或 pageUrl）。从 task.chapter.pageUrl（或 task.chapter.videoUrl / task.url / task.pageUrl）请求播放页 HTML，按以下优先级稳健提取真实播放地址：",
    "   a) 优先找页面内嵌播放器变量：匹配 /var\\s+player_aaaa\\s*=\\s*(\\{[\\s\\S]*?\\})\\s*<\\/script/ 或 /player_aaaa\\s*=\\s*(\\{[\\s\\S]*?\\})/，宽松解析其 url 字段（兼容 \"url\":\"...\"、'url':'...'、url:'...' 和无引号 key），同时找 player_data、player_ 开头其它变量。",
    "   b) 正则兜底匹配全页 https?:\\\\?/\\\\?/[^\\s'\"<>]+\\.(?:m3u8|mp4)(?:\\?[^\\s'\"<>]*)? 或转义斜杠形式（提取后 replace(/\\\\\\//g,'/').replace(/\\\\u0026/g,'&') 并 decodeURIComponent）。",
    "   c) 若 url 是 base64 字符串（常见 'url':'aHR0c...'）：用 try{ u = host.utf8Decode(host.base64Decode(str)) }catch(e){} 解码（base64 里若有 + 被替换成 -_ 的 urlsafe 变体先还原字符），若返回字段有 encrypt 标志或 base64 解码后不像 http 地址，尝试 AES-CBC（host.aesCbcDecrypt + host.utf8Decode）或常见异或解码，或解析页面内 url_next / parse API（如带 key 的 JSON 接口返回 {url, encrypt}）。",
    "   d) 若页面用 <iframe src=\"播放器或解析地址\"> 加载，取 iframe src 再请求一次 HTML 重复 a~c 提取。若站点提供官方解析 JSON 接口（POST/GET 返回 {code:200, data:{url:'...'}} 或 {url:'...'}），也尝试解析 JSON 里的 url。",
    "   最终验证提取出的地址必须以 http(s):// 开头且包含 .m3u8/.mp4 或是明确可播流地址（不要返回 .html 页面！）；返回 { url: u, hls: /\\.m3u8(\\?|$)/i.test(u), referer: 需要的Referer（防盗链常需播放页或主站地址）, headers: { 'User-Agent': UA, 'Referer': referer } }。仅当穷尽提取仍只能依赖浏览器播放器运行时，才允许返回 { url: 真实播放页URL, web: true, referer: referer }（且绝不能直接把未处理的详情页 URL 塞给 url 交差）。",
    "6) 【登录与验证码规则——目标站需要登录、Cookie 鉴权、图形验证码或滑块拼图验证码时必须实现】：",
    "   - manifest.capabilities 加入 'account'，同步导出 account(command, input)（input 默认 {}）：",
    "   - command === ''（查询状态）：返回 { supported: true, loggedIn: !!持久化有效Cookie, captcha: 'none'|'image'|'slider'（按网站登录接口是否有图形/滑块验证码判定）, fields: [{key:'identifier', label:'用户名/手机号/邮箱', type:'text', required:true}, {key:'password', label:'密码', type:'password', required:true}]（若网站是验证码登录可换 type:'code' 字段并说明）, hint: 说明文字, registerUrl: 注册页或'', guest: true }。无需登录也能正常观看的站返回 { supported: false }。",
    "   - command === 'captcha'（input.scene 为 'login' 或 'register'）：向网站验证码接口请求：图形验证码返回 { id: 验证码key/UUID（从响应 JSON 或 cookie 提取并 saveState 保存会话Cookie）, image: 'data:image/png;base64,' + 图片base64 }（若接口返回 PNG/JPG 二进制，r.body 若是字节数组直接 host.base64Encode(r.body)，若已是字符串包含非ASCII乱码则 host.base64Encode(host.utf8Encode(r.body)) 或让 host.fetch 响应带字节处理；若接口直接返回 data:image... 字符串则原样填）；滑块拼图验证码返回 { id: token, backgroundImage: 背景图dataURL或URL, templateImage: 滑块小图dataURL或URL, backgroundWidth: 像素宽, backgroundHeight: 像素高, templateWidth: 宽, templateHeight: 高 }。",
    "   - command === 'login'：取 input.identifier、input.password、图形码从 input.captchaCode || input.captchaText || input.code || input.captcha 取、验证码会话 input.captchaId，滑块轨迹 input.track（含 trackList 位移 x、起始/结束时间，按网站滑块接口要求构造 pointJson / x 偏移 / 轨迹加密参数）。POST 登录后校验响应成功码与 set-cookie，持久化 Cookie/token 后返回 { loggedIn: true, name: 昵称或账号 }，失败 throw new Error('服务端返回的登录失败原因')。command === 'logout'：清空 saveState 会话返回 { loggedIn: false }。",
    "   - 内容接口遇到未登录限制（跳转登录页或返回未登录错误码）时抛 e.loginRequired = true 的 Error('需要登录后才能查看')。"
  ].join("\n");

  var PLUGIN_SPEC = [
    "【优幕插件任务规范（与参考包内 漫画库 / 虎牙直播 / 红果短剧 官方插件对齐：标签页/分类筛选/搜索/详情/多线路/观看或阅读链接全部可用）】",
    "manifest.json：{ id: 小写字母数字下划线, name: 插件名, title: 与name完全相同, type: 'module', version: '1.0.0', versionCode: 1, api: 1, runtime: 'js', entry: 'main.js', baseUrl: 网站根地址（不带末尾斜杠）, url: 网站首页URL, homepage: 网站首页URL, author: '优幕源构工坊', description: '插件简介（注明支持标签分类/筛选/搜索/详情与观看或阅读）', capabilities: ['categories','catalog','search','detail','resolve']（有账号登录加 'account'，需弹幕可加 'danmaku'） }。",
    "【网络直连与防本地串台（强制硬约束）】：插件必须在纯 JS 沙箱内用 host.fetch 直接请求目标网站的真实公网域名完成抓取，严禁把分类、列表、详情、封面图片、弹幕或播放解析请求拼接、封装或回退到 http://127.0.0.1:8765、localhost:8765 或任何固定第三方本地桥服务端口（多插件共用固定端口会互相抢端口、串数据并导致封面全裂图）。",
    "封面 cover / coverUrl / poster / pic 必须直接填写目标网站的公网图片 URL（严禁返回 http://127.0.0.1 开头的图片代理地址）；防盗链优先通过 coverReferer/referer 字段交给软件原生图片代理处理。播放/阅读地址优先返回网站真实解析出的 URL 或相对路径绝对化后的结果。弹幕直接通过 host.fetch 请求网站真实弹幕接口并解析。",
    "main.js 必须同步导出（统一挂 __exports 赋给 module.exports 和 exports）：",
    "1) categories(force) → [{ id:'分类/标签标识', name:'标签名（对应网站顶部标签栏标签页）', filters:[{ key:'type/year/area/lang/sort/status', name:'筛选名', options:[{name:'全部',value:''}, ...] }] }]。网站标签页（首页推荐/频道 tab）映射成 categories 顶层项；网站筛选栏（年份/地区/类型/排序）映射成 filters.options（value 用网站 URL 参数真实值）。",
    "2) catalogPage(page, category, filters) → 兼容 parseCatalogArgs(a,b,c)（首参对象或数字 page）。按 category+filters 真实 URL/JSON 参数请求并提取列表。返回 { items: items, list: items, page: page, hasMore: 布尔, total: 可选数字 }。每个 item 必须含：{ id: host.dramaId(sourceId), source: host.source, sourceId: sourceId, vid: sourceId, title, name: title, cover: 绝对封面URL, coverUrl: cover, poster: cover, pic: cover, coverReferer: baseUrl + '/', referer: baseUrl + '/', remark: 角标如'更新至xx集/热度xx', subtitle: 副标题, typeName: 类型名 }。封面必须遵守 COMMON_CONTRACT 第 8 条（懒加载 data-original 优先 + 绝对地址 + 写 cover/coverUrl/poster/pic）！",
    "3) search(page, query) → page 在前 query 在后（兼容字符串在前）。同时导出 searchPage: search。返回 { items, list, page, hasMore }，item 字段同 catalogPage（必须带真实封面 cover）。",
    "4) detail(sourceId) → 返回 { id: host.dramaId(sourceId), sourceId: sourceId, vid: sourceId, source: host.source, title, name: title, cover, coverUrl: cover, poster: cover, pic: cover, coverReferer: baseUrl+'/', referer: baseUrl+'/', description, desc: description, intro: description, drama: d（内含同字段 id, sourceId, source:host.source, title, name, cover, coverUrl, intro, description, author, typeName）, chapters: chapters, videos: chapters, episodeList: chapters, episodes: chapters, totalEpisode: chapters.length, episodeCount: chapters.length, hasMore: false, lines: [{name:'线路名', count:集数}]（多线路必须填，且若支持 lineIndex 参数 detail(sourceId, lineIndex) 切换对应线路剧集） }。chapters 每项含 { id: host.chapterId(sourceId, String(idx)), source: host.source, title: 集/章名, currentEpisode: idx（从1开始）, sid: String(idx), nid: String(idx), sourceName: 线路名, pageUrl: 播放页或章节阅读页完整URL, url: 若已是直接内容直链可填, referer: baseUrl+'/' }。",
    "5) resolveMedia(a, b) → 兼容入参 a 为 {chapter, dramaId, ...} 或字符串 URL。视频/直播类插件：必须按 COMMON_CONTRACT 第 9 条解析出真实 m3u8/mp4/flv 流地址并返回 { url, hls, referer, headers:{'User-Agent':UA,'Referer':referer} }（也可 host.prepareWebMedia(media, name) 返回），严禁直接返回 chapter.pageUrl 网页地址糊弄！",
    "6) 内容类型特化：",
    "   - 若目标站是【漫画】：额外同步导出 comicPages(chRef)（接收章节 URL 字符串或 chapter 对象，兼容从参数里提取 URL），请求漫画章节页提取本话所有原图/大图 URL（注意图片可能是懒加载 data-src / data-original，或内嵌 JS 数组图片列表，注意去除封面缩略图与广告图），返回绝对 URL 字符串数组（如 ['https://.../1.jpg', ...]）或 { images: [...] }（推荐直接返回字符串数组）。manifest.capabilities 保持视频通用能力即可，详情页 chapters 的 pageUrl 填漫画章节页 URL。",
    "   - 若目标站是【小说/文本】：额外同步导出 readChapter(arg) 和 chapterContent(arg)（arg 为字符串或含 url/chapterUrl/pageUrl 的对象），请求章节正文页，去掉 <script>/<style>/<广告div>，把 <br>、</p> 替换为 \\n，去标签后用 cleanText 解码 HTML 实体，返回纯正文文本字符串（同时导出成字符串，宿主 source.novelContent 会直接用）。",
    "   - 若目标站是【短视频/短剧 APP 网页】：列表可能在接口 JSON 里，封面可能是相对路径或带签名 webp/heic 地址（原样保留完整 URL，别截断参数），播放接口常返回 JSON {data:{playUrl/videoUrl/url}}，注意完整提取并处理转义。",
    "7) probe() → 同步返回 { ok: true }。",
    "8) 登录/验证码：与视频源完全相同的 account(command, input) 规范（capabilities 加 'account'），需要时完整实现图形验证码与滑块拼图验证码规则。"
  ].join("\n");

  var SKELETON_VS = [
    "// ===== 经过优幕实测验证的代码组织范式参考（请勿照抄占位正则，必须按本次真实样本 HTML/JSON 特征编写精准提取规则） =====",
    "var SITE = '" + "https://example.com" + "';",
    "var UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';",
    "function absUrl(u, base) {",
    "  u = String(u || '').replace(/^\\s+|\\s+$/g, '');",
    "  if (!u || /^javascript:|^#|^data:image\\/gif/i.test(u)) return ''; }",
    "  try { return String(host.resolveUrl(base || SITE, u)); } catch (e) {}",
    "  if (/^https?:\\/\\//i.test(u)) return u; if (u.indexOf('//') === 0) return 'https:' + u; if (u.charAt(0) === '/') return SITE + u; return SITE + '/' + u;",
    "}",
    "function cleanText(h) { return String(h || '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '\"').replace(/&#39;/g, \"'\").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\\s+/g, ' ').replace(/^\\s+|\\s+$/g, ''); }",
    "function getAttr(tag, name) { var m = String(tag || '').match(new RegExp(name + '\\\\s*=\\\\s*(?:\"([^\"]*)\"|\\\\'([^\\']*)\\\\'|([^\\\\s>]+))', 'i')); return m ? (m[1] || m[2] || m[3] || '') : ''; }",
    "function pickImg(block) { var keys = ['data-original','data-src','data-lazy-src','data-lazy','data-original-src','src'], i, v, m; for (i = 0; i < keys.length; i++) { v = getAttr(block, keys[i]); if (v && !/lazyload|loading\\.gif|placeholder|blank\\.gif|nopic/i.test(v)) { var u = absUrl(v, SITE); if (u) return u; } } var mm = String(block || '').match(/background-image\\s*:\\s*url\\(['\"]?([^)'\"]+)/i); if (mm) return absUrl(mm[1], SITE); return ''; }"
  ].join("\n");


  /* ---------- 抓取目标网站真实样本（首页 + 分类/详情/搜索子页） ---------- */  /* ---------- 抓取目标网站真实样本（首页 + 分类/详情/搜索子页） ---------- */
  function cleanHtmlForPrompt(html) {
    var s = String(html || "");
    var hints = [], dataScripts = [];
    // 提取播放器配置与页面内嵌 JSON 数据脚本（SPA 站点的核心数据来源！），其余大段 script 移除以省 Token
    s = s.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, function (m, attrs, inner) {
      var code = String(inner || "").trim();
      var at = String(attrs || "");
      if (code && /__NEXT_DATA__|__INITIAL_STATE__|__NUXT__|application\/json|initialData|window\.pageData/i.test(at + " " + code.slice(0, 200)) && code.length > 20 && dataScripts.length < 3) {
        dataScripts.push(code.slice(0, 3600));
        return '<div data-yg-json-script="1"></div>';
      }
      if (code && /player_aaaa|player_data|vod_play_url|m3u8|playurl|play_url|var\s+player|MacPlayer|\.m3u8|\.mp4/i.test(code) && code.length < 12000 && hints.length < 8) {
        hints.push(code.slice(0, 1800));
      }
      return "";
    });
    // 保留外链 script src 域名线索（帮助 AI 判断播放器 JS 位置）
    var extScripts = [];
    s = s.replace(/<script\b[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi, function (m, src) {
      if (/player|play|hls|video|vod|parse|app|main|api/i.test(src) && extScripts.length < 10) extScripts.push(src);
      return "";
    });
    s = s.replace(/<iframe\b[^>]*src=["']([^"']+)["'][^>]*>[\s\S]*?<\/iframe>/gi, '<div data-yg-iframe="$1"></div>');
    s = s.replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, "");
    s = s.replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, "");
    s = s.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");
    s = s.replace(/<!--[\s\S]*?-->/g, "");
    s = s.replace(/\s+style=["'][^"']*["']/gi, "");
    s = s.replace(/\s+on[a-z]+\s*=\s*["'][^"']*["']/gi, "");
    s = s.replace(/\s+srcset=["'][^"']*["']/gi, "");
    s = s.replace(/[ \t]{2,}/g, " ").replace(/\n\s*\n+/g, "\n");
    var extra = "";
    if (dataScripts.length) extra += "\n<页面内嵌 JSON 数据脚本（列表/详情数据可能就在这里，优先解析）>\n" + dataScripts.join("\n---\n") + "\n</内嵌JSON>\n";
    if (hints.length) extra += "\n<播放器与解析配置线索（来自页面内联脚本提取）>\n" + hints.join("\n---\n") + "\n</播放器配置线索>\n";
    if (extScripts.length) extra += "\n<相关外链脚本地址线索>\n" + extScripts.join("\n") + "\n</外链脚本>\n";
    var bodyS = s.length > 22000 ? (s.slice(0, 17500) + "\n<!--中段同类卡片省略-->\n" + s.slice(-4500)) : s;
    return bodyS + extra;
  }

  function fitSampleBlocks(blocks, budget) {
    budget = budget || 72000;
    if (!blocks.length) return "（未抓取到网页样本）";
    // 按块公平分配预算，保证后面的「播放页样本」不会被前面的首页长 HTML 挤掉！
    var n = blocks.length, out = [], totalUsed = 0;
    for (var i = 0; i < n; i++) {
      var b = blocks[i];
      var share = Math.max(4500, Math.floor(budget / n));
      var remaining = budget - totalUsed;
      var allow = Math.max(3000, Math.min(share, remaining - Math.max(0, (n - 1 - i) * 4500)));
      if (b.text.length <= allow) { out.push(b.head + b.text); totalUsed += b.head.length + b.text.length; }
      else {
        var headL = Math.floor(allow * 0.72), tailL = allow - headL - 60;
        out.push(b.head + b.text.slice(0, headL) + "\n<!--同类重复卡片中部精简-->\n" + b.text.slice(-tailL));
        totalUsed += allow + b.head.length;
      }
    }
    return out.join("\n\n");
  }

  function extractPlayLinkFromHtml(html, detailUrl) {
    var re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]{0,60}?)<\/a>/gi, m, cands = [];
    while ((m = re.exec(html)) !== null) {
      var href = m[1], label = String(m[2] || "").replace(/<[^>]+>/g, "").trim();
      if (/javascript:|#|mailto:/i.test(href)) continue;
      var score = 0;
      if (/play|watch|player|vodplay|\/ep\/|episode/i.test(href)) score = 10;
      else if (/\d+-\d+-\d+\.html|\d+-\d+\.html|play\/\d+/i.test(href)) score = 9;
      if (/立即播放|在线播放|马上观看|播放|第\s*1\s*集|开始阅读|立即阅读/.test(label)) score += 6;
      if (score > 0) {
        var abs = absUrlText(detailUrl, href);
        if (abs !== detailUrl && !/javascript/i.test(abs)) cands.push({ url: abs, score: score });
      }
    }
    cands.sort(function (a, b) { return b.score - a.score; });
    return cands.length ? cands[0].url : "";
  }

  function classifyHomeLinks(homeHtml, base) {
    var lists = [], details = [], seen = {};
    var re = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,60}?)<\/a>/gi, m;
    while ((m = re.exec(homeHtml)) !== null) {
      var raw = m[1].trim(), label = m[2].replace(/<[^>]+>/g, "").trim();
      if (/^(javascript:|mailto:|tel:|#)/i.test(raw)) continue;
      var abs = absUrlText(base, raw);
      if (!abs || abs.indexOf(originOf(base)) !== 0 || seen[abs]) continue;
      if (/login|register|logout|user|passport|verify|captcha|javascript/i.test(abs) || /\.(jpg|png|css|js|ico|gif)$/i.test(abs)) continue;
      seen[abs] = true;
      var lScore = 0, dScore = 0;
      if (/\/(sort|type|list|category|cate|class|fenlei|channel|rank|bangumi|index\.php\?m=vod-type)/i.test(abs) || /^(电影|电视剧|剧集|动漫|短剧|综艺|漫画|小说|分类|频道)/.test(label)) lScore = 8 + (/电影|剧集|电视剧|动漫|短剧/.test(label) ? 3 : 0);
      if (/detail|show|\/v\/|index\.php\?v|vod\/|\/show\/|\/book\/|\/comic\/|\/item\/|\/anime\/|\/\d{2,}\.html|\/\d{3,}(\/|$)/i.test(abs)) dScore = 9;
      if (lScore) lists.push({ url: abs, label: label.slice(0, 16), score: lScore });
      if (dScore) details.push({ url: abs, label: label.slice(0, 16), score: dScore });
    }
    lists.sort(function (a, b) { return b.score - a.score; });
    details.sort(function (a, b) { return b.score - a.score; });
    return { lists: lists.slice(0, 3), details: details.slice(0, 3) };
  }

  function fetchSamples(task, logFn, maxChars) {
    var sites = (task.sites || []).map(normalizeSiteUrl).filter(Boolean);
    var uaMobile = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36";
    var uaPc = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
    var headers = { "User-Agent": uaPc, "Accept-Language": "zh-CN,zh;q=0.9", "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8" };
    if (task.cookie) headers["Cookie"] = task.cookie;
    var blocks = [], resultsSummary = [], homeHtmls = [];

    function fetchOne(url, label, referer, timeoutMs) {
      return ygHttp({ url: url, method: "GET", headers: Object.assign({}, headers, referer ? { Referer: referer } : {}), timeoutMs: timeoutMs || 22000, maxBodyBytes: 3 * 1024 * 1024 }).then(function (r) {
        logFn(label + " 抓取返回 HTTP " + r.status + "（" + Math.round((r.text || "").length / 1024) + " KB）：" + url.slice(0, 90));
        if (r.status >= 200 && r.status < 400 && r.text) {
          blocks.push({ head: "=== " + label + " URL: " + url + " (最终URL: " + (r.url || url) + ", HTTP " + r.status + ") ===\n", text: cleanHtmlForPrompt(r.text), raw: r.text, url: r.url || url, label: label });
          return r.text;
        }
        blocks.push({ head: "=== " + label + " URL: " + url + " (HTTP " + r.status + ") ===\n", text: String(r.text || r.error || "").slice(0, 1500), raw: String(r.text || r.error || ""), url: url, label: label });
        return "";
      }).catch(function (e) {
        logFn(label + " 抓取异常：" + (e.message || e));
        return "";
      });
    }

    var chain = Promise.resolve();
    sites.slice(0, 3).forEach(function (u) {
      chain = chain.then(function () {
        logFn("正在抓取网站首页样本：" + u);
        return ygHttp({ url: u, method: "GET", headers: headers, timeoutMs: 25000, maxBodyBytes: 3 * 1024 * 1024 }).then(function (r) {
          resultsSummary.push({ url: u, status: r.status, finalUrl: r.url || u });
          if (r.status >= 200 && r.status < 400 && r.text) {
            homeHtmls.push({ base: r.url || u, html: r.text });
            blocks.push({ head: "=== 首页样本 URL: " + u + " (最终URL: " + (r.url || u) + ", HTTP " + r.status + ") ===\n", text: cleanHtmlForPrompt(r.text), raw: r.text, url: r.url || u, label: "首页样本" });
            logFn("首页抓取成功（" + (r.text.length / 1024).toFixed(1) + " KB）。");
          } else {
            logFn("首页返回状态码 " + r.status + "，将尝试兼容 UA 重试或直接提交线索给 AI。");
          }
        }).catch(function (e) { logFn("首页抓取异常：" + (e.message || e)); });
      });
    });

    return chain.then(function () {
      var first = homeHtmls[0];
      if (!first) return;
      var base = first.base.replace(/\/+$/, "");
      var cls = classifyHomeLinks(first.html, first.base);
      var jobs = [];
      if (cls.lists.length) jobs.push({ url: cls.lists[0].url, label: "分类/列表页样本", kind: "list" });
      else jobs.push({ url: base + "/index.php?m=vod-type", label: "候选分类页探测", kind: "list" });
      if (cls.details.length) jobs.push({ url: cls.details[0].url, label: "详情页样本", kind: "detail" });
      // 构造真实搜索样本：优先读取 <form action> 与内部 input name
      var fm = first.html.match(/<form\b([^>]*)>([\s\S]{0,2000}?)<\/form>/i);
      var searchUrl = null;
      if (fm) {
        var act = (fm[1].match(/action=["']([^"']+)["']/i) || [])[1] || base;
        var nm = (fm[2].match(/<input[^>]+name=["']([^"']+)["']/i) || [])[1] || "wd";
        searchUrl = absUrlText(first.base, act) + (act.indexOf("?") >= 0 ? "&" : "?") + encodeURIComponent(nm) + "=" + encodeURIComponent("斗罗大陆");
      } else {
        searchUrl = base + "/index.php?m=vod-search&wd=" + encodeURIComponent("斗罗大陆");
      }
      jobs.push({ url: searchUrl, label: "搜索页样本", kind: "search" });

      var seq = Promise.resolve();
      var detailHtml = "", detailUrl = "", playBlockFound = false;
      jobs.forEach(function (j) {
        seq = seq.then(function () {
          return fetchOne(j.url, j.label, originOf(first.base) + "/", 22000).then(function (txt) {
            if (j.kind === "detail" && txt) { detailHtml = txt; detailUrl = j.url; }
          });
        });
      });
      // 关键：从真实详情页追踪「第1集/立即播放」链接并抓取真实播放页 HTML 样本，确保 AI 能写出真实的 resolveMedia 规则
      return seq.then(function () {
        var playUrl = detailHtml ? extractPlayLinkFromHtml(detailHtml, detailUrl) : "";
        if (!playUrl && cls.details.length) playUrl = extractPlayLinkFromHtml(first.html, first.base);
        playBlockFound = !!playUrl;
        if (playUrl) return fetchOne(playUrl, "播放页样本（供解析真实播放流地址）", detailUrl || first.base, 22000);
      }).then(function () {
        // 若第一个详情页没提出播放页，再换第二个候选详情页找一次
        if (!playBlockFound && cls.details.length > 1) {
          return fetchOne(cls.details[1].url, "备用详情页样本", first.base, 20000).then(function (t2) {
            var pu = t2 ? extractPlayLinkFromHtml(t2, cls.details[1].url) : "";
            if (pu) return fetchOne(pu, "播放页样本", cls.details[1].url, 20000);
          });
        }
      });
    }).then(function () {
      return { summary: resultsSummary, text: fitSampleBlocks(blocks, maxChars || 76000), blocks: blocks };
    });
  }


  /* ---------- 沙箱安装测试流水线 ---------- */  /* ---------- 沙箱安装测试流水线 ---------- */
  function callTest(modId, fn, args) {
    return call("yg.testModule", { id: modId, fn: fn, args: args || [] }).then(function (res) {
      var raw = res && res.resultJson;
      if (raw === undefined || raw === null || raw === "" || raw === "undefined") return null;
      if (typeof raw !== "string") return raw;
      try { return JSON.parse(raw); } catch (_) { return raw; }
    }).catch(function (e) {
      var err = new Error(e && e.message ? e.message : String(e));
      err.loginRequired = !!(e && e.loginRequired);
      throw err;
    });
  }

  function summarizeVal(v, maxLen) {
    try { var s = JSON.stringify(v); return s.length > (maxLen || 1800) ? s.slice(0, maxLen || 1800) + "…" : s; } catch (_) { return String(v).slice(0, 1800); }
  }

  function ygHeaderVal(hs, name) {
    if (!hs) return "";
    var ks = Object.keys(hs);
    for (var i = 0; i < ks.length; i++) if (ks[i].toLowerCase() === name.toLowerCase()) return String(hs[ks[i]] || "");
    return "";
  }
  function stripRefTag(u) { return String(u || "").replace(/@(?:[Rr]eferer|[Hh]eader)\s*=\s*[^\s]*$/g, "").replace(/[?&]@referer=.*$/i, "").trim(); }
  function probeUrlHttp(url, headers, timeoutMs) {
    return ygHttp({ url: url, method: "GET", headers: headers || {}, timeoutMs: timeoutMs || 18000, maxBodyBytes: 262144 }).then(function (r) { return r; });
  }

  function runSandboxChecks(modId, kind, task, logFn) {
    logFn = (typeof logFn === "function") ? logFn : function () {};
    var report = { steps: [], warnings: [], passed: false, coreOk: false, detailChapters: 0, itemsSample: null, firstChapter: null, resolvedUrl: "", moduleId: modId };
    var lastCatalogItems = null, catId = "", filtersObj = null, sampleItem = null, detailSourceId = "", firstChapter = null, searchQuery = "斗罗大陆", baseHint = (task.sites && task.sites[0]) || "https://example.com";
    var allCats = [], extraDetailTargets = [];
    var manifestCaps = (task.lastManifest && task.lastManifest.capabilities) || [];
    var mfName = ((task.lastManifest && (task.lastManifest.name || task.lastManifest.title)) || "") + " " + (task.title || "");
    var mfCT = String((task.lastManifest && (task.lastManifest.contentType || task.lastManifest.bizType || task.lastManifest.mediaType)) || "").toLowerCase();
    var mfBiz = String((task.lastManifest && task.lastManifest.bizType) || "");
    var isComicLike = mfCT === "comic" || mfCT === "manga" || mfCT === "漫画" || mfBiz === "漫画" || !!(task.lastManifest && (task.lastManifest.isComic || task.lastManifest.comic)) || (/漫画|manhua|comic/i.test(mfName) && mfCT !== "video" && mfCT !== "novel");
    var isNovelLike = !isComicLike && (mfCT === "novel" || mfCT === "book" || mfCT === "小说" || mfBiz === "小说" || !!(task.lastManifest && (task.lastManifest.isNovel || task.lastManifest.novel)) || (/小说|阅读|novel|book/i.test(mfName) && mfCT !== "video"));
    var isLoginRequiredGlobal = false;

    function step(name, fn, optional) {
      return Promise.resolve().then(fn).then(function (info) {
        report.steps.push({ name: name, ok: true, required: !optional, info: info });
        logFn("✔ 运行实测通过：" + name + (info ? "（" + info + "）" : ""));
      }).catch(function (e) {
        if (e && e.loginRequired) {
          isLoginRequiredGlobal = true;
          report.warnings.push(name + " 需要登录（loginRequired）");
          report.steps.push({ name: name, ok: true, required: !optional, info: "已正确触发登录保护" });
          logFn("ℹ " + name + " 提示需要登录：" + e.message + "（登录保护已生效）");
          return;
        }
        report.steps.push({ name: name, ok: false, required: !optional, error: e.message || String(e) });
        if (optional) {
          report.warnings.push(name + "：" + (e.message || e));
          logFn("⚠ 测试提示（非阻断）：" + name + " → " + (e.message || e));
        } else {
          report.errorStep = report.errorStep || name;
          report.errorMsg = (report.errorMsg ? report.errorMsg + "；" : "") + name + "：" + (e.message || e);
          logFn("✘ 实测未通过：" + name + " → " + (e.message || e) + "（继续检测其余项目，一次性汇总全部问题）");
        }
      });
    }

    function itemCover(it) {
      it = it || {};
      return String(it.cover || it.coverUrl || it.poster || it.pic || (it.drama && (it.drama.cover || it.drama.coverUrl)) || "").trim();
    }
    function isAbsHttp(u) { return /^https?:\/\//i.test(u) || /^\/\//.test(u); }

    var chain = step("categories（分类与标签筛选）", function () {
      return callTest(modId, "categories", [false]).then(function (cats) {
        if (!Array.isArray(cats) || !cats.length) throw new Error("categories 必须返回非空数组");
        allCats = cats.slice();
        catId = String((cats[0] && (cats[0].id || cats[0].key)) || "");
        if (cats[0] && Array.isArray(cats[0].filters) && cats[0].filters.length) {
          filtersObj = {};
          cats[0].filters.forEach(function (f) { if (f && f.key && f.options && f.options.length) filtersObj[f.key] = f.options[0].value; });
        }
        return cats.length + " 个分类/标签";
      });
    }, false).then(function () {
      return step("catalogPage（列表与分页）", function () {
        var args = filtersObj && Object.keys(filtersObj).length ? [1, catId, filtersObj] : [1, catId];
        return callTest(modId, "catalogPage", args).then(function (res) {
          var items = Array.isArray(res) ? res : (res && (res.items || res.list || res.data)) || [];
          if (!Array.isArray(items) || items.length < 1) throw new Error("catalogPage 第1页返回的 items/list 为空（请核对列表页真实 DOM 结构或数据接口路径，不要用匹配不到的假正则）");
          if (items.length < 3) throw new Error("catalogPage 仅解析出 " + items.length + " 条内容（正常列表页应有 10~30 条卡片），极可能卡片容器正则写错或漏了内层标签，请对照 HTML 样本修正");
          sampleItem = items[0] || {};
          lastCatalogItems = items;
          detailSourceId = String(sampleItem.sourceId || sampleItem.vid || sampleItem.id || "");
          if (detailSourceId.indexOf(modId + ":") === 0) detailSourceId = detailSourceId.slice(modId.length + 1);
          report.itemsSample = { count: items.length, firstTitle: sampleItem.title || sampleItem.name || "", firstCover: itemCover(sampleItem).slice(0, 180) };
          if (sampleItem.title || sampleItem.name) {
            var tt = String(sampleItem.title || sampleItem.name).replace(/[（(].*?[）)]/g, "").replace(/[\d+集完结更新全\/\|\s].*$/, "").trim();
            if (tt.length >= 2 && tt.length <= 12) searchQuery = tt;
          }
          var distinctIds = {};
          items.forEach(function (it) { distinctIds[String(it.sourceId || it.id || "")] = true; });
          if (Object.keys(distinctIds).length < 2) throw new Error("列表所有条目的 sourceId/id 完全相同，说明 id 提取写死或正则分组取错字段");
          return items.length + " 条内容，首条「" + (sampleItem.title || sampleItem.name) + "」";
        });
      }, false);
    }).then(function () {
      return step("封面图片校验（cover 字段非空且真实可访问）", function () {
        var coverCheck = function (items) {
          if (!items.length) throw new Error("列表为空无法校验封面");
          var withCover = 0, coverSet = {}, absOk = 0, firstC = "";
          for (var i = 0; i < items.length; i++) {
            var c = itemCover(items[i]);
            if (c) { withCover++; coverSet[c] = true; if (isAbsHttp(c) || /^data:image\//i.test(c)) absOk++; if (!firstC) firstC = c; }
          }
          if (withCover / items.length < 0.7) throw new Error("仅 " + withCover + "/" + items.length + " 条 item 有封面 cover 字段（优幕首页会显示 NO POSTER）！请检查懒加载真实图片属性（data-original/data-src 优先于 src）并给每个 item 写入绝对 URL 到 cover 和 coverUrl");
          if (Object.keys(coverSet).length < 2) throw new Error("所有列表项封面 URL 完全相同（抓到的是统一的懒加载占位图），请改用 data-original / data-src 提取真实封面");
          if (absOk / items.length < 0.7) throw new Error("封面 cover 不是完整的 http(s):// 绝对地址（发现相对路径或非法地址），请用 host.resolveUrl(baseUrl, u) 补全");
          var cleanC = stripRefTag(firstC);
          if (/^https?:\/\//i.test(cleanC)) {
            var refH = (sampleItem && (sampleItem.coverReferer || sampleItem.referer)) || (baseHint.replace(/\/+$/, "") + "/");
            var uObj = task.cookie ? { "Cookie": task.cookie } : {};
            uObj["User-Agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
            uObj["Referer"] = refH;
            uObj["Accept"] = "image/avif,image/webp,image/apng,image/*,*/*;q=0.8";
            function evalCoverResp(pr) {
              var ct = ygHeaderVal(pr.headers, "content-type");
              var bd = String(pr.text || pr.body || "");
              var isImg = /image\//i.test(ct) || /^data:image\//i.test(cleanC);
              if (pr.status >= 200 && pr.status < 300) {
                if (/text\/html/i.test(ct) || (/^\s*</.test(bd) && !isImg)) return { fatal: true, msg: "封面 URL 请求返回的是 HTML 网页而不是图片（可能抓到文章链接或占位页面地址）" };
                return { ok: true, msg: "封面字段齐全，HTTP " + pr.status + " 实测可访问（" + (ct || "image/binary") + "）" };
              }
              if (pr.status === 404 || pr.status === 410) return { notFound: true, msg: "封面地址明确返回 HTTP " + pr.status + "（图片不存在：" + cleanC.slice(0, 80) + "），请修正封面提取正则" };
              return { softFail: true, msg: "封面字段为合法非占位绝对地址（直连探测返回 HTTP " + pr.status + "，属于网络超时/TLS 握手或 CDN 防盗链拦截探测客户端，非 404 资源缺失；已附 coverReferer 放行，请进软件首页确认封面加载）" };
            }
            return probeUrlHttp(cleanC, uObj, 14000).then(function (pr1) {
              var r1 = evalCoverResp(pr1);
              if (!r1.ok) {
                var originUrl = cleanC.replace(/^https?:\/\/i\d+\.wp\.com\//i, function (m) { return m.indexOf("https") === 0 ? "https://" : "http://"; });
                var h2 = Object.assign({}, uObj, { Referer: originUrl.replace(/^(https?:\/\/[^\/]+).*$/, "$1/") });
                return probeUrlHttp(originUrl, h2, 12000).then(function (pr2) { return { r2: evalCoverResp(pr2), triedOrigin: originUrl !== cleanC }; }).catch(function () { return { r2: r1, triedOrigin: false }; });
              }
              return { r2: r1, triedOrigin: false };
            }).then(function (wrap) {
              var rr = wrap.r2;
              if (rr.ok) return rr.msg + (wrap.triedOrigin ? "（源站复核可达）" : "");
              if (rr.notFound || rr.fatal) throw new Error(rr.msg);
              report.warnings.push(rr.msg);
              return rr.msg;
            });
          }
          return "封面字段齐全（data 图片）";
        };
        function quickCatCover(items, catName, catIdx) {
          if (!Array.isArray(items) || !items.length) return { empty: true };
          var withC = 0, cSet = {}, absC = 0, firstIt = null, firstC = "", placeHolders = 0;
          for (var i = 0; i < items.length; i++) {
            var c = String(items[i].cover || items[i].coverUrl || "").trim();
            if (c) {
              withC++;
              if (/lazyload|loading\.gif|placeholder|blank\.gif|nopic|no_poster/i.test(c)) placeHolders++;
              else { cSet[c] = true; if (isAbsHttp(c)) absC++; if (!firstC) { firstC = c; firstIt = items[i]; } }
            }
          }
          if (withC / items.length < 0.7 || placeHolders > items.length * 0.3) {
            throw new Error("分类「" + catName + "」下有封面字段的内容仅 " + (withC - placeHolders) + "/" + items.length + "（首页该分类会大量显示 NO POSTER 暂无封面）！请用 http_fetch 抓取该分类真实 URL 核对卡片结构，封面必须优先取 data-original/data-src 等懒加载属性并过滤占位图，补全绝对 URL 写入 cover/coverUrl");
          }
          if (Object.keys(cSet).length < 2 && items.length >= 4) {
            throw new Error("分类「" + catName + "」下列表封面 URL 全部相同（极可能抓到了统一占位图），请检查该分类分支的封面正则分组");
          }
          if (absC / items.length < 0.7) {
            throw new Error("分类「" + catName + "」下封面不是完整 http(s):// 绝对地址，请用 host.resolveUrl 补全");
          }
          if (firstIt) {
            var sid = String(firstIt.sourceId || firstIt.vid || firstIt.id || "");
            if (sid.indexOf(modId + ":") === 0) sid = sid.slice(modId.length + 1);
            if (sid) extraDetailTargets.push({ id: sid, label: "分类「" + catName + "」首条" });
          }
          return { firstC: stripRefTag(firstC), refH: (firstIt && (firstIt.coverReferer || firstIt.referer)) || "" };
        }
        var extraCats = [];
        var seenCid = {}; seenCid[String(catId)] = true;
        for (var ci = 0; ci < allCats.length && extraCats.length < 3; ci++) {
          var c0 = allCats[ci] || {};
          var cid = String(c0.id || c0.key || "");
          if (!cid || seenCid[cid]) continue;
          seenCid[cid] = true;
          extraCats.push(c0);
        }
        var mainPromise = (lastCatalogItems && lastCatalogItems.length) ? Promise.resolve(lastCatalogItems) : callTest(modId, "catalogPage", filtersObj && Object.keys(filtersObj).length ? [1, catId, filtersObj] : [1, catId]).then(function (res) { return Array.isArray(res) ? res : (res && (res.items || res.list)) || []; });
        var chainC = mainPromise.then(function (items) { return coverCheck(items); });
        var coverMsgs = [];
        extraCats.forEach(function (c0, idx) {
          chainC = chainC.then(function (acc) {
            var cid = String(c0.id || c0.key || "");
            var cname = String(c0.name || c0.title || cid);
            var cfObj = null;
            if (c0 && Array.isArray(c0.filters) && c0.filters.length) {
              cfObj = {}; c0.filters.forEach(function (f) { if (f && f.key && f.options && f.options.length) cfObj[f.key] = f.options[0].value; });
            }
            var args = cfObj && Object.keys(cfObj).length ? [1, cid, cfObj] : [1, cid];
            return callTest(modId, "catalogPage", args).then(function (res) {
              var items = Array.isArray(res) ? res : (res && (res.items || res.list || res.data)) || [];
              var r = quickCatCover(items, cname, idx);
              if (r.empty) return (acc ? acc + "；" : "") + "分类「" + cname + "」列表暂为空";
              if (r.firstC && /^https?:\/\//i.test(r.firstC)) {
                var uObj = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36", "Referer": r.refH || (baseHint.replace(/\/+$/, "") + "/"), "Accept": "image/avif,image/webp,image/*,*/*;q=0.8" };
                if (task.cookie) uObj["Cookie"] = task.cookie;
                return probeUrlHttp(r.firstC, uObj, 10000).then(function (pr) {
                  if (pr.status === 404 || pr.status === 410 || /text\/html/i.test(ygHeaderVal(pr.headers, "content-type"))) throw new Error("分类「" + cname + "」首条封面请求返回异常（HTTP " + pr.status + "），封面地址无效：" + r.firstC.slice(0, 90));
                  return (acc ? acc + "；" : "") + "分类「" + cname + "」封面抽验通过";
                }).catch(function (e) {
                  if (e && (e.notFound || e.fatal)) throw e;
                  if (e && /封面请求返回异常/.test(e.message || "")) throw e;
                  return (acc ? acc + "；" : "") + "分类「" + cname + "」封面字段齐全（直连探测网络异常已容错）";
                });
              }
              return (acc ? acc + "；" : "") + "分类「" + cname + "」封面抽验通过";
            });
          });
        });
        return chainC.catch(function (e) { throw new Error(e.message || String(e)); });
      }, false);
    }).then(function () {
      return step("search（搜索，参数 [page, query]）", function () {
        return callTest(modId, "search", [1, searchQuery]).then(function (res) {
          var items = Array.isArray(res) ? res : (res && (res.items || res.list || res.data)) || [];
          if (!Array.isArray(items) || !items.length) throw new Error("以「" + searchQuery + "」搜索返回 0 条结果（请检查搜索 URL 参数名如 wd/keyword/q、GET/POST 方式与参数顺序 page, query）");
          var sc = 0;
          for (var i = 0; i < Math.min(items.length, 5); i++) if (itemCover(items[i])) sc++;
          if (!sc) throw new Error("搜索结果 item 缺少 cover 封面字段（搜索结果卡片同样需要 cover/coverUrl）");
          return "关键词「" + searchQuery + "」命中 " + items.length + " 条（含封面）";
        });
      }, false);
    }).then(function () {
      if (!detailSourceId) throw new Error("列表未提供有效的 sourceId/id 供详情测试");
      return step("detail（多分类/多来源条目详情、封面与剧集解析）", function () {
        var targets = [{ id: detailSourceId, label: "默认列表首条" }];
        var seenT = {}; seenT[detailSourceId] = true;
        for (var ei = 0; ei < extraDetailTargets.length && targets.length < 5; ei++) {
          var t0 = extraDetailTargets[ei];
          if (!t0 || !t0.id || seenT[t0.id]) continue;
          seenT[t0.id] = true;
          targets.push(t0);
        }
        // 合并多个网站时，按目标站点 host 从已抓列表中匹配各站条目加入必测
        var siteUrlsGate = (task.sites || []).slice();
        if (siteUrlsGate.length > 1 && lastCatalogItems && lastCatalogItems.length) {
          siteUrlsGate.forEach(function (su) {
            var hm = String(su || "").replace(/^https?:\/\//i, "").split("/")[0];
            if (!hm) return;
            var addedForHost = 0;
            for (var li = 0; li < lastCatalogItems.length && targets.length < 8 && addedForHost < 2; li++) {
              var it0 = lastCatalogItems[li] || {};
              var blob = [it0.sourceId, it0.id, it0.pageUrl, it0.url, it0.link, it0.detailUrl].join(" ");
              if (blob.toLowerCase().indexOf(hm.toLowerCase()) !== -1) {
                var sid0 = String(it0.sourceId || it0.vid || it0.id || "");
                if (sid0.indexOf(modId + ":") === 0) sid0 = sid0.slice(modId.length + 1);
                if (sid0 && !seenT[sid0]) { seenT[sid0] = true; targets.push({ id: sid0, label: "目标站[" + hm + "]条目" }); addedForHost++; }
              }
            }
          });
        }
        var fails = [], okCount = 0, okInfos = [];
        var seq = Promise.resolve();
        targets.forEach(function (tg) {
          seq = seq.then(function () {
            return callTest(modId, "detail", [tg.id, 0]).then(function (res) {
              res = res || {};
              var chs = (res.chapters || res.videos || res.episodeList || res.episodes) || [];
              if (!Array.isArray(chs) || chs.length < 1) { fails.push(tg.label + "(id=" + tg.id + ")：chapters 章节列表为空"); return; }
              var dObj = (res.drama && typeof res.drama === "object") ? res.drama : res;
              var dTitle = dObj.title || dObj.name || res.title || res.name || "";
              var dCover = itemCover(dObj) || String(res.cover || res.coverUrl || "").trim();
              var errs = [];
              if (!String(dTitle).trim()) errs.push("标题 title 为空");
              if (!dCover) errs.push("封面 cover/coverUrl 为空（detail 返回的 drama 与顶层都必须填该详情页真实封面绝对URL，不能用占位图或留空）");
              var fc0 = chs[0] || {};
              if (!(fc0.pageUrl || fc0.url || fc0.videoUrl || fc0.id)) errs.push("chapters[0] 缺少 pageUrl/url 定位地址");
              if (errs.length) { fails.push(tg.label + "(id=" + String(tg.id).slice(0, 60) + ")：" + errs.join("、") + "。请用多重选择器兜底（og:image/twitter:image/详情页主图data-src/og:title/<h1>/<title>），严禁正则没匹配上就 throw「详情缺少片名或封面」）"); return; }
              okCount++;
              if (tg === targets[0]) {
                firstChapter = chs[0];
                report.detailChapters = chs.length;
                report.firstChapter = { title: firstChapter.title, pageUrl: firstChapter.pageUrl, url: firstChapter.url };
              }
              okInfos.push((String(dTitle).slice(0, 12) + "·" + chs.length + "集"));
            }).catch(function (e) {
              fails.push(tg.label + "(id=" + String(tg.id).slice(0, 60) + ")：detail 执行抛错「" + (e && e.message || e) + "」。请检查该详情页请求是否因缺少 Referer/UA/状态码拦截返回了非 HTML 内容，或封面/标题提取未做多重兜底");
            });
          });
        });
        return seq.then(function () {
          if (fails.length) throw new Error(fails.join(" ｜ ") + "（以上 " + fails.length + " 个条目详情测试未通过，成功 " + okCount + " 个；请一次性用 patch_file 修复 detail 解析兼容性后重新 test_module）");
          return okCount + " 个跨分类/条目详情全通过（" + okInfos.slice(0, 3).join("，") + "等）";
        });
      }, false);
    });

    chain = chain.then(function () {
      if (!firstChapter) return;
      if (isComicLike || isNovelLike) {
        var fnName = isComicLike ? "comicPages" : "readChapter";
        var chArg = firstChapter.pageUrl || firstChapter.url || firstChapter;
        return step(fnName + "（" + (isComicLike ? "漫画图片列表" : "小说正文内容") + "解析）", function () {
          return callTest(modId, fnName, [chArg]).then(function (r) {
            var arr = Array.isArray(r) ? r : (r && (r.images || r.urls || r.pages));
            var txt = typeof r === "string" ? r : (r && (r.content || r.text));
            if (isComicLike && (!arr || !arr.length)) throw new Error("comicPages 未返回图片数组（检查章节图床列表 JS 数组或 data-src 提取）");
            if (isNovelLike && (!txt || String(txt).replace(/\s+/g, "").length < 20)) throw new Error("readChapter 返回正文过短（少于20字）或为空");
            return isComicLike ? ("提取到 " + arr.length + " 张图片") : ("正文长度 " + String(txt).length + " 字");
          });
        }, false);
      }
      return step("resolveMedia（真实播放地址解析与可播流探测）", function () {
        var taskObj = { dramaId: detailSourceId, chapter: firstChapter, source: modId, dramaTitle: (sampleItem && sampleItem.title) || "", index: 1, lineIndex: 0, downloadQuality: 0, definition: "", quality: "" };
        return callTest(modId, "resolveMedia", [taskObj]).then(function (m) {
          var u = typeof m === "string" ? m : (m && (m.url || m.playUrl || m.src));
          u = u ? String(u).trim() : "";
          if (!u) throw new Error("resolveMedia 未返回 url 播放地址（返回结果：" + summarizeVal(m, 400) + "）");
          if (!/^https?:\/\//i.test(u) && !/^data:/i.test(u)) throw new Error("resolveMedia 返回的 url 不是 http(s) 地址：" + u.slice(0, 100));
          report.resolvedUrl = u.slice(0, 220);
          var pHeaders = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36" };
          var ref = (m && (m.referer || (m.headers && (m.headers.Referer || m.headers.referer)))) || firstChapter.referer || firstChapter.pageUrl || (baseHint + "/");
          pHeaders["Referer"] = ref;
          if (m && m.headers && typeof m.headers === "object") {
            Object.keys(m.headers).forEach(function (k) { if (k && m.headers[k] !== undefined && m.headers[k] !== null) pHeaders[k] = String(m.headers[k]); });
          }
          if (m && m.web === true) {
            return probeUrlHttp(u, pHeaders, 18000).then(function (pr) {
              if (pr.status < 200 || pr.status >= 400) throw new Error("web 模式播放页请求返回 HTTP " + pr.status);
              report.warnings.push("resolveMedia 返回了 web:true 网页嗅探模式播放（非直链 m3u8），建议尽量解析 m3u8 直链以获得更好播放体验");
              return "web 嗅探地址可达：" + u.slice(0, 60);
            });
          }
          var isM3u = /\.m3u8(\?|$)/i.test(u) || (m && m.hls === true);
          return probeUrlHttp(u, pHeaders, 20000).then(function (pr) {
            var ct = ygHeaderVal(pr.headers, "content-type"), bd = String(pr.text || pr.body || "");
            if (pr.status < 200 || pr.status >= 300) {
              throw new Error("播放地址实测请求返回 HTTP " + pr.status + "（" + u.slice(0, 90) + "），返回内容前120字：" + bd.slice(0, 120) + "。请检查 url 是否为真实有效流地址、防盗链 Referer/UA 头是否正确（可在返回 headers 中补 Referer）");
            }
            var looksHtml = /^\s*<(?:!doctype|html|head|body)\b/i.test(bd.slice(0, 300)) || /text\/html/i.test(ct);
            if (looksHtml) {
              throw new Error("resolveMedia 返回的 url 请求到的是 HTML 网页而非视频流！url=" + u.slice(0, 90) + "。严禁把 chapter.pageUrl 网页地址直接当播放地址返回，必须解析出 .m3u8/.mp4 直链（请检查 player_aaaa / base64 编码 url / iframe 二次解析）");
            }
            var hasM3uTag = /#EXTM3U|#EXTINF|#EXT-X-/i.test(bd);
            if (isM3u && !hasM3uTag) {
              throw new Error("标记为 hls 的地址未返回有效的 m3u8 播放列表内容（#EXTM3U），可能返回了跳转脚本或非流接口：" + bd.slice(0, 120));
            }
            if (!isM3u && !hasM3uTag && !/video|audio|octet-stream|mpegurl/i.test(ct) && /\.(m3u8|mp4|flv|ts)(\?|$)/i.test(u) === false && /\.m3u8|\.mp4/i.test(ct) === false) {
              throw new Error("播放地址返回内容既非 m3u8 也非视频流（Content-Type=" + ct + "），请核实提取出的字段是否为真实播放流");
            }
            return "真实播放流验证通过（HTTP " + pr.status + "，" + (hasM3uTag ? "有效 m3u8 播放列表" : (ct || "视频流")) + "）：" + u.slice(0, 55);
          });
        });
      }, false);
    });

    if (manifestCaps.indexOf("account") !== -1) {
      chain = chain.then(function () {
        return step("account（登录/验证码接口契约）", function () {
          return callTest(modId, "account", ["", {}]).then(function (a) {
            if (!a || typeof a !== "object" || a.supported === undefined) throw new Error("account('', {}) 应返回含 supported 字段的对象");
            return "supported=" + a.supported + ", loggedIn=" + !!a.loggedIn + ", captcha=" + (a.captcha || "none");
          });
        }, true);
      });
    }

    // 弹幕契约可选实测：当 manifest.capabilities 声明了 "danmaku" 时，校验导出函数与返回结构
    chain = chain.then(function () {
      var hasDmCap = Array.isArray(manifestCaps) && manifestCaps.some(function (c) { return String(c) === "danmaku"; });
      if (!hasDmCap) return;
      var dmTask = { dramaId: detailSourceId || "test", chapter: firstChapter || { title: "第1集", currentEpisode: 1 }, title: "测试", dramaTitle: task.title || "测试", source: modId, index: 1, episode: 1 };
      return step("弹幕匹配（danmakuIds / danmaku 契约检查）", function () {
        return callTest(modId, "danmakuIds", [dmTask]).then(function (ids) {
          if (!ids || typeof ids !== "object" || (ids.series === undefined && ids.video === undefined)) throw new Error("danmakuIds(task) 应返回 {series, video} 对象（无弹幕可返回 {series:'', video:''}）");
          var ser = ids.series === undefined ? "" : ids.series, vid = ids.video === undefined ? "" : ids.video;
          return callTest(modId, "danmaku", [ser, vid, 0, 90000]).then(function (dm) {
            var arr = Array.isArray(dm) ? dm : (dm && (dm.items || dm.comments)) || [];
            if (!Array.isArray(arr)) throw new Error("danmaku(...) 应返回弹幕数组或 {items:[...]}");
            for (var di = 0; di < Math.min(arr.length, 5); di++) {
              var d = arr[di] || {};
              var txt = d.text || d.content || d.message || d.m;
              if (!txt) throw new Error("弹幕条目缺少 text 字段");
            }
            return arr.length ? ("成功获取 " + arr.length + " 条弹幕，字段格式正常") : "接口调用成功返回空数组（当前测试集无弹幕或需特定片源）";
          });
        });
      }, true);
    });

    var uiCheckP = (task && task.customUi && kind === "plugin")
      ? call("pluginCustomUi.check", { id: modId }).then(function (chk) {
          var ok = !!(chk && chk.ok);
          return { name: "插件自定义 UI 布局实测", ok: ok, required: true, error: ok ? "" : ((chk && chk.error) || "自定义 UI 检查未通过") };
        }, function (err) {
          return { name: "插件自定义 UI 布局实测", ok: false, required: true, error: (err && err.message) || String(err) };
        })
      : Promise.resolve(null);
    return chain.then(function () { return uiCheckP; }, function (chainErr) {
      if (chainErr) { report.error = (chainErr && chainErr.message) || String(chainErr); report.errorMsg = report.errorMsg || report.error; }
      return uiCheckP;
    }).then(function (uiStepObj) {
      if (uiStepObj) report.steps.push(uiStepObj);
    }).then(function () {
      var coreNames = ["categories", "catalogPage", "detail"];
      report.coreOk = report.steps.filter(function (s) { return s.ok && coreNames.some(function (n) { return s.name.indexOf(n) === 0; }); }).length >= 3;
      var reqFailed = report.steps.filter(function (s) { return s.required !== false && !s.ok; });
      report.passed = report.coreOk && reqFailed.length === 0;
      if (!report.errorMsg && reqFailed.length) report.errorMsg = reqFailed.map(function (s) { return s.name + "：" + s.error; }).join("；");
      return report;
    }).catch(function (e) {
      report.error = report.errorMsg || e.message || String(e);
      if (!report.errorMsg) report.errorMsg = report.error;
      var coreNames = ["categories", "catalogPage", "detail"];
      report.coreOk = report.steps.filter(function (s) { return s.ok && coreNames.some(function (n) { return s.name.indexOf(n) === 0; }); }).length >= 3;
      if (isLoginRequiredGlobal && report.detailChapters > 0) { report.coreOk = true; report.passed = false; }
      report.passed = false;
      return report;
    });
  }

  function makeTmpId(task) { return "yg_tmp_" + String(task.id).replace(/[^a-zA-Z0-9]/g, ""); }
  function uninstallTmpSafe(kind, tmpId) { return uninstallTmp(kind, tmpId).catch(function () {}); }

  function installModule(kind, id, mfObj, mainJs, officialPluginInstall, uiHtml) {
    var mf = JSON.parse(JSON.stringify(mfObj));
    var useUi = kind === "plugin" && typeof uiHtml === "string" && uiHtml.trim().length > 300;
    if (useUi) {
      mf.customUi = Object.assign({}, mf.customUi || {}, { enabled: true, entry: "ui/index.html" });
      if (!mf.customUi.type && mf.bizType) mf.customUi.type = mf.bizType;
      if (!mf.bizType && mf.customUi.type) mf.bizType = mf.customUi.type;
    }
    mf.id = id;
    mf.runtime = "js"; mf.api = 1; mf.entry = "main.js";
    if (kind === "plugin") { mf.type = mf.type || "module"; mf.versionCode = mf.versionCode || 1; }
    mf.name = mf.name || mf.title || "优幕规则";
    mf.title = mf.title || mf.name;
    var mfStr = JSON.stringify(mf);
    if (kind === "vs") {
      return call("modules.installFiles", { manifest: mfStr, main: mainJs }).then(function () {
        return call("modules.enable", { id: id, enabled: true }).catch(function () {});
      }).then(function () { return { moduleId: id, manifest: mf }; });
    }
    // plugin
    var base64P = call("yg.packZip", { manifest: mfStr, main: mainJs, ui: useUi ? String(uiHtml) : "" }).then(function (r) { return r.base64; });
    return base64P.then(function (b64) {
      if (officialPluginInstall) {
        return call("pluginCenter.installLocal", { base64: b64, name: (mf.name || id) + ".zip", activate: false }).then(function (res) {
          var mid = (res && res.moduleId) || id;
          return call("modules.enable", { id: mid, enabled: true }).catch(function () {}).then(function () { return { moduleId: mid, manifest: mf, installRes: res }; });
        });
      }
      return call("modules.installZip", { base64: b64 }).then(function () {
        return call("modules.enable", { id: id, enabled: true }).catch(function () {});
      }).then(function () { return { moduleId: id, manifest: mf }; });
    });
  }

  function uninstallTmp(kind, tmpId) {
    return call("modules.uninstall", { id: tmpId }).catch(function () {});
  }


  /* ---------- 全局后台任务队列与执行引擎 ---------- */

  var Engine = {
    tasks: [],
    _loaded: false,
    MAX_CONCURRENT: 2,
    listeners: [],
    cancelled: {},
    runningMap: {},
    activeCancelKeys: {},
    taskImages: {},
    expandedTaskId: undefined,
    _saveTimer: null,

    init: function () {
      if (this._inited) return;
      this._inited = true;
      this.tasks = [];
      this._loaded = false;
      var self = this;
      // 注意：脚本加载时 Settings.data 尚未完成 settings.all 异步填充，绝不能同步读空数组后回写覆盖磁盘！
      // 改为异步从独立存储文件 yg_tasks.json + settings.get + localStorage 三路合并加载完成后才开启落盘。
      this.loadTasksAsync();
      setInterval(function () { self.pump(); }, 2500);
      setInterval(function () { self.tickLiveStats(); }, 1000);
      window.addEventListener("beforeunload", function () { try { self.saveTasks(true); } catch (_) {} });
    },

    _hydrateTask: function (raw) {
      var t = Object.assign({}, raw);
      t.kind = t.kind === "plugin" ? "plugin" : "vs";
      if (!t.title) t.title = (t.kind === "plugin" ? "插件任务 " : "视频源任务 ") + String(t.id || "").slice(-4);
      t.sites = Array.isArray(t.sites) ? t.sites : [];
      t.logs = Array.isArray(t.logs) ? t.logs : [];
      if (typeof t.progress !== "number") t.progress = 0;
      if (!t.stageText) t.stageText = t.status === "done" ? "已完成并导入" : "已恢复保存的任务";
      if (["queued", "running", "done", "warning", "error", "interrupted"].indexOf(t.status) < 0) t.status = "interrupted";
      if (!t.createdAt) t.createdAt = t.updatedAt || Date.now();
      t.updatedAt = t.updatedAt || t.createdAt;
      this.ensureStats(t);
      return t;
    },

    loadTasks: function () { return this.loadTasksAsync(); },

    loadTasksAsync: function () {
      var self = this;
      if (this._loadPromise) return this._loadPromise;
      this._loadPromise = Promise.all([
        call("yg.tasksLoad", {}).catch(function () { return null; }),
        call("settings.get", { key: STORE_KEY }).catch(function () { return null; }),
        Promise.resolve().then(function () {
          try { var r = localStorage.getItem(LS_TASKS_FALLBACK) || localStorage.getItem("ym_store_" + STORE_KEY) || ""; return r ? JSON.parse(r) : null; } catch (_) { return null; }
        }),
        Promise.resolve().then(function () {
          try { var r2 = localStorage.getItem(LS_TASKS_META); return r2 ? JSON.parse(r2) : null; } catch (_) { return null; }
        })
      ]).then(function (arrs) {
        var fObj = arrs[0] || {};
        var fileTasks = Array.isArray(fObj.tasks) ? fObj.tasks : [];
        var sVal = arrs[1] && arrs[1].value;
        var setTasks = Array.isArray(sVal) ? sVal : (window.Settings && Settings.data && Array.isArray(Settings.data[STORE_KEY]) ? Settings.data[STORE_KEY] : []);
        var lsTasks = Array.isArray(arrs[2]) ? arrs[2] : [];
        var lsMeta = (arrs[3] && Array.isArray(arrs[3].tasks)) ? arrs[3].tasks : [];
        var imagesMap = (fObj.images && typeof fObj.images === "object") ? fObj.images : {};

        function pickBetter(a, b) {
          if (!a) return b;
          if (!b) return a;
          var au = a.updatedAt || a.createdAt || 0, bu = b.updatedAt || b.createdAt || 0;
          var merged = au >= bu ? Object.assign({}, a, b) : Object.assign({}, b, a);
          // 代码字段永远取非空且 main 更长的版本，绝不保留半截源码
          var la = (a.lastCodeObj && a.lastCodeObj.main) ? a.lastCodeObj.main.length : 0;
          var lb = (b.lastCodeObj && b.lastCodeObj.main) ? b.lastCodeObj.main.length : 0;
          if (la >= lb && a.lastCodeObj) merged.lastCodeObj = a.lastCodeObj;
          else if (b.lastCodeObj) merged.lastCodeObj = b.lastCodeObj;
          else delete merged.lastCodeObj;
          merged.logs = ((a.logs || []).length >= (b.logs || []).length) ? a.logs : b.logs;
          merged.tokens = (a.tokens && Number(a.tokens.total || 0) >= Number((b.tokens && b.tokens.total) || 0)) ? a.tokens : (b.tokens || a.tokens);
          merged.elapsedMs = Math.max(a.elapsedMs || 0, b.elapsedMs || 0);
          if ((a.lastReportText || "").length >= (b.lastReportText || "").length) merged.lastReportText = a.lastReportText;
          return merged;
        }

        var map = {}, order = [];
        function ingest(list, fromMemory) {
          (list || []).forEach(function (raw) {
            if (!raw || !raw.id) return;
            var t = self._hydrateTask(raw);
            if (!map[t.id]) { map[t.id] = t; order.push(t.id); }
            else if (fromMemory) map[t.id] = t; // 本次会话内存中的最新任务状态优先（刚建/正在跑）
            else map[t.id] = pickBetter(map[t.id], t);
          });
        }
        // 优先级：磁盘最新内存合并 → 专用文件（含完整代码） → 历史 settings 备份 → localStorage 缓存
        ingest(fileTasks);
        ingest(setTasks);
        ingest(lsMeta);
        ingest(lsTasks);
        ingest(self.tasks || [], true);

        Object.keys(imagesMap).forEach(function (tid) {
          if ((!self.taskImages[tid] || !self.taskImages[tid].length) && Array.isArray(imagesMap[tid])) {
            self.taskImages[tid] = imagesMap[tid];
          }
        });
        var merged = [];
        order.forEach(function (id) { if (map[id]) merged.push(map[id]); });
        merged.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });

        merged.forEach(function (t) {
          if (t.status === "running" || t.status === "queued") {
            t.status = "interrupted";
            t.stageText = "上次软件关闭导致任务暂停（任务与代码已完整保存，可点「继续写 / 修复」继续）";
            t.logs.push("[" + nowStr() + "] 【恢复成功】软件重启后已恢复该任务记录与上下文，可点击「继续写 / 修复」接着执行。");
            if (t.logs.length > 300) t.logs = t.logs.slice(-300);
          }
        });
        self.tasks = merged;
        self._loaded = true;
        // 将合并后的完整数据立即落盘到新的专用存储文件并同步旧备份
        self.saveTasks(true);
        self.emit();
        return self.tasks;
      }).catch(function () {
        self._loaded = true;
        return self.tasks;
      });
      return this._loadPromise;
    },

    _compactImagesForStore: function () {
      var out = {}, self = this;
      Object.keys(this.taskImages || {}).forEach(function (tid) {
        var arr = self.taskImages[tid];
        if (!Array.isArray(arr) || !arr.length) return;
        // 最多持久化前 4 张图片（单张 base64 过大时只保留元信息，防止存储文件膨胀）
        out[tid] = arr.slice(0, 4).map(function (im) {
          if (!im) return null;
          if (im.dataUrl && im.dataUrl.length <= 650000) return { dataUrl: im.dataUrl, mime: im.mime || "image/jpeg", name: im.name || "图片" };
          if (im.base64 && im.base64.length <= 500000) return { base64: im.base64, mime: im.mime || "image/jpeg", name: im.name || "图片" };
          return null;
        }).filter(Boolean);
      });
      return out;
    },

    cleanForStore: function (lite) {
      return this.tasks.map(function (t) {
        var o = Object.assign({}, t);
        delete o._runStartAt;
        delete o._callStart;
        delete o._liveChars;
        delete o.lastMain;
        delete o.lastSamples;
        if (o.lastCodeObj && o.lastCodeObj.main) {
          var cap = lite ? 45000 : 160000;
          o.lastCodeObj = { manifest: o.lastCodeObj.manifest, main: o.lastCodeObj.main.slice(0, cap) };
        }
        o.logs = (t.logs || []).slice(lite ? -40 : -260);
        if (lite) {
          o.lastReportText = String(o.lastReportText || "").slice(0, 1500);
          delete o.refContextText;
          // 轻量备份不写代码片段（半截代码若被误当底本会导致续写出错），完整源码统一存于 yg_tasks.json
          delete o.lastCodeObj;
        }
        return o;
      });
    },

    saveTasks: function (immediate) {
      var self = this;
      // 未完成首次异步加载前【绝对禁止】写盘，避免用空 tasks 把用户历史任务覆盖清空
      if (!this._loaded) { this._pendingSave = true; return; }
      var clean = this.cleanForStore(false);
      try { if (window.Settings && Settings.data) Settings.data[STORE_KEY] = clean; } catch (_) {}
      // localStorage 仅作轻量应急备份，严格控制体积避免 QuotaExceededError 静默丢失
      try {
        var lsArr = this.cleanForStore(true).slice(0, 40).map(function (o) {
          if (o.lastCodeObj) o.lastCodeObj = { manifest: o.lastCodeObj.manifest, main: "" };
          return o;
        });
        localStorage.setItem(LS_TASKS_META, JSON.stringify({ savedAt: Date.now(), tasks: lsArr }));
        if (immediate) {
          // 同步 localStorage 备份（含完整代码，前 20 条），用于软件直接关闭、beforeunload 来不及完成原生桥写入时的兜底恢复
          try { localStorage.setItem(LS_TASKS_FALLBACK, JSON.stringify(this.cleanForStore(false).slice(0, 20))); } catch (qerr) {
            try { localStorage.setItem(LS_TASKS_FALLBACK, JSON.stringify(lsArr)); } catch (_) {}
          }
        }
      } catch (_) {}

      var doFlush = function () {
        var tasksSnap = self.cleanForStore(false);
        var imgsSnap = self._compactImagesForStore();
        call("yg.tasksSave", { tasks: tasksSnap, images: imgsSnap }).catch(function (e) {
          if (!self._saveWarnLogged) {
            self._saveWarnLogged = true;
            try { console.warn("[YuanGou] 任务持久化到独立文件失败，已回退 settings 存储：", e && e.message); } catch (_) {}
          }
          // 独立文件接口不可用时兜底回写 settings.json（带代码，设置 get 同样可读）
          try { call("settings.set", { key: STORE_KEY, value: tasksSnap }).catch(function () {}); } catch (_) {}
        });
        // settings.json 轻量备份（去掉大源码，避免 settings.json 过大影响全局设置读写性能；完整代码在 yg_tasks.json）
        try {
          var backup = self.cleanForStore(true);
          if (window.Settings && Settings.data) Settings.data[STORE_KEY] = tasksSnap;
          call("settings.set", { key: STORE_KEY, value: backup }).catch(function () {});
        } catch (_) {}
      };

      clearTimeout(this._saveTimer);
      if (immediate) { this._saveTimer = null; doFlush(); }
      else this._saveTimer = setTimeout(function () { self._saveTimer = null; doFlush(); }, 700);
    },

    onChange: function (fn) { if (this.listeners.indexOf(fn) < 0) this.listeners.push(fn); },
    offChange: function (fn) { this.listeners = this.listeners.filter(function (f) { return f !== fn; }); },
    emit: function (id) { for (var i = 0; i < this.listeners.length; i++) { try { this.listeners[i](id); } catch (_) {} } },

    getTask: function (id) {
      for (var i = 0; i < this.tasks.length; i++) if (this.tasks[i].id === id) return this.tasks[i];
      return null;
    },

    ensureStats: function (t) {
      if (!t.tokens || typeof t.tokens !== "object") t.tokens = { prompt: 0, completion: 0, total: 0, estimated: false };
      if (typeof t.elapsedMs !== "number") t.elapsedMs = 0;
      if (typeof t.aiCalls !== "number") t.aiCalls = 0;
      return t.tokens;
    },

    currentElapsed: function (t) {
      return (t.elapsedMs || 0) + (t._runStartAt ? (Date.now() - t._runStartAt) : 0);
    },

    tickLiveStats: function () {
      for (var i = 0; i < this.tasks.length; i++) {
        var t = this.tasks[i];
        if (t.status !== "running" && t.status !== "queued") continue;
        var el = document.querySelector('[data-live-stats="' + t.id + '"]');
        if (el) el.innerHTML = liveStatsHtml(t);
      }
    },

    addLog: function (id, msg) {
      var t = this.getTask(id);
      if (!t) return;
      t.logs = t.logs || [];
      t.logs.push("[" + nowStr() + "] " + msg);
      if (t.logs.length > 300) t.logs = t.logs.slice(-300);
      t.updatedAt = Date.now();
    },

    setProgress: function (t, pct, stageText, logMsg) {
      if (t.status !== "running" && t.status !== "queued" && t.status !== "done" && t.status !== "warning" && t.status !== "error" && t.status !== "interrupted") return;
      if (t.status !== "running" && t.status !== "queued") pct = Math.max(0, Math.min(100, pct)); else pct = Math.max(0, Math.min(99, pct));
      if (t.status === "done" || t.status === "warning" || t.status === "error") pct = pct >= 100 ? 100 : pct;
      t.progress = Math.round(pct);
      if (stageText) t.stageText = stageText;
      if (logMsg) this.addLog(t.id, logMsg);
      this.saveTasks(false);
      this.emit(t.id);
    },

    createTask: function (data) {
      var self = this;
      var cid = String(Date.now()) + Math.random().toString(36).slice(2, 6);
      var cfg = data.cfgUid ? (getConfigByUid(data.cfgUid) || defaultConfig()) : defaultConfig();
      var model = (data.model || cfg.model || "").trim();
      var t = {
        id: cid,
        kind: data.kind === "plugin" ? "plugin" : "vs",
        agentMode: data.agentMode !== false,
      mergeSites: data.mergeSites === true,
        customUi: data.customUi === true,
        title: (data.title || "").trim() || ((data.kind === "plugin" ? "插件任务" : "视频源任务") + " " + ((data.sites && data.sites[0]) || "").slice(0, 24)),
        sites: data.sites || [],
        requirement: data.requirement || "",
        cookie: data.cookie || "",
        cfgUid: cfg.uid,
        provider: cfg.provider,
        model: model,
        reasoning: data.reasoning || "high",
        contextLimit: parseContextLimit(data.contextLimit, 128000),
        refTasks: data.refTasks || [],
        filesData: data.files || [],
        historyNotes: [],
        status: "queued",
        progress: 0,
        stageText: "排队等待执行中…",
        logs: [],
        retries: 0,
        moduleId: "",
        createdAt: Date.now(),
        updatedAt: Date.now(),
        imported: false,
        maxRoundsOverride: data.maxRoundsOverride || 0,
        tokens: { prompt: 0, completion: 0, total: 0, estimated: false },
        elapsedMs: 0,
        aiCalls: 0
      };
      this.taskImages[cid] = data.images || [];
      if (data.images && data.images.length) t.imageCount = data.images.length;
      this.tasks.unshift(t);
      this.expandedTaskId = t.id;
      this.addLog(t.id, "任务已创建（" + (t.kind === "plugin" ? "插件任务" : "视频源任务") + "），模型：" + providerById(cfg.provider).name + " / " + model + "，推理强度：" + reasoningLabel(t.reasoning) + "，上下文上限：" + t.contextLimit.toLocaleString());
      this.saveTasks(true);
      this.emit(t.id);
      this.pump();
      return t.id;
    },

    // 已完成/失败/中断任务的续写与修复（在原有代码基础上继续）
    continueTask: function (id, patch) {
      var t = this.getTask(id);
      if (!t) return;
      if (t.status === "running" || t.status === "queued") {
        toast("任务正在执行中，如需修改请先终止任务");
        return;
      }
      this.cancelled[id] = false;
      if (patch.title !== undefined && String(patch.title).trim()) t.title = String(patch.title).trim();
      if (patch.sites && patch.sites.length) t.sites = patch.sites;
      if (patch.mergeSites !== undefined) t.mergeSites = !!patch.mergeSites;
      if (patch.customUi !== undefined) t.customUi = !!patch.customUi;
      if (patch.requirement !== undefined && String(patch.requirement).trim()) t.requirement = String(patch.requirement).trim();
      if (patch.cookie !== undefined) t.cookie = String(patch.cookie || "").trim();
      if (patch.cfgUid) {
        t.cfgUid = patch.cfgUid;
        var c = getConfigByUid(patch.cfgUid); if (c) t.provider = c.provider;
      }
      if (patch.model !== undefined) t.model = String(patch.model || "").trim();
      if (patch.reasoning) t.reasoning = patch.reasoning;
      if (patch.contextLimit) t.contextLimit = parseContextLimit(patch.contextLimit, t.contextLimit || 128000);
      if (patch.refTasks) t.refTasks = patch.refTasks;
      if (patch.files) t.filesData = patch.files;
      if (patch.images) {
        this.taskImages[id] = patch.images;
        t.imageCount = patch.images.length;
      }
      var note = String(patch.note || "").trim();
      t.historyNotes = t.historyNotes || [];
      if (note) {
        t.historyNotes.push("[" + nowStr() + "] " + note);
        if (t.historyNotes.length > 10) t.historyNotes = t.historyNotes.slice(-10);
      }
      t.fixNote = note || (t.fixNote || "");
      t.status = "queued";
      t.progress = Math.min(t.progress || 2, 15) || 3;
      t.stageText = "已提交继续任务请求，排队后台执行…";
      t.errorMsg = "";
      this.addLog(id, "用户提交继续写 / 修复任务" + (note ? "，补充要求：" + note.slice(0, 200) : "（按原需求继续优化）") + "。请勿关闭软件。");
      this.saveTasks(true);
      this.emit(id);
      this.pump();
    },

    retryTask: function (id, extraNote) {
      var t = this.getTask(id);
      if (!t) return;
      this.continueTask(id, { note: extraNote || "" });
    },

    // 立即终止任务：断开正在进行的 OkHttp 请求 + 停止所有重试与后续步骤
    cancelTask: function (id) {
      this.cancelled[id] = true;
      var keysObj = this.activeCancelKeys[id] || {};
      Object.keys(keysObj).forEach(function (k) {
        call("yg.cancelHttp", { cancelKey: k }).catch(function () {});
      });
      var t = this.getTask(id);
      if (t && (t.status === "queued" || t.status === "running")) {
        t.status = "interrupted";
        t.stageText = "已手动终止（可随时点击「继续写 / 修复」恢复）";
        this.addLog(id, "⏹ 用户手动终止任务：已断开当前 AI 连接并停止后续自动重试。");
        this.saveTasks(true);
        this.emit(id);
      }
      this.pump();
    },

    pump: function () {
      var runningCount = Object.keys(this.runningMap).length;
      if (runningCount >= this.MAX_CONCURRENT) return;
      for (var i = this.tasks.length - 1; i >= 0; i--) {
        if (runningCount >= this.MAX_CONCURRENT) break;
        var t = this.tasks[i];
        if (t.status === "queued" && !this.runningMap[t.id]) {
          runningCount++;
          this.runOne(t.id);
        }
      }
    },

    _finishRun: function (taskId, err, runGen) {
      var t = this.getTask(taskId);
      if (!t) return;
      // 旧一轮执行（已被终止并被新一轮「继续写」替代）的迟到回调，绝不允许覆盖新任务状态或删除新任务的运行占用
      if (runGen !== undefined && t._runGen && t._runGen !== runGen) return;
      if (t._runStartAt) { t.elapsedMs = (t.elapsedMs || 0) + (Date.now() - t._runStartAt); t._runStartAt = 0; }
      delete this.runningMap[taskId];
      this.activeCancelKeys[taskId] = {};
      if (err) {
        if (this.cancelled[taskId] || err.__cancelled) {
          t.status = "interrupted";
          t.stageText = "已手动终止（可随时点击「继续写 / 修复」恢复）";
          t.errorMsg = "";
        } else {
          t.status = "error";
          t.errorMsg = String(err.message || err);
          t.stageText = "任务执行失败（可点击「继续写 / 修复」处理）";
          this.addLog(taskId, "✘ 任务执行失败：" + t.errorMsg);
          if (typeof toast === "function") toast("源构工坊任务失败：" + (t.errorMsg || "").slice(0, 40));
        }
      }
      // 绝对兜底：任何情况下 runOne 退出后都不允许残留 running / queued
      if (t.status === "running" || t.status === "queued") {
        if (this.cancelled[taskId]) {
          t.status = "interrupted";
          t.stageText = "已手动终止（可随时点击「继续写 / 修复」恢复）";
        } else if (t.imported) {
          t.status = t.status === "done" ? "done" : "warning";
          t.stageText = "已完成并导入";
          t.progress = 100;
        } else {
          t.status = "error";
          t.errorMsg = t.errorMsg || "执行流程提前结束，未完成导入";
          t.stageText = "任务未成功完成（可点击「继续写 / 修复」）";
        }
      }
      uninstallTmp(t.kind, makeTmpId(t));
      this.saveTasks(true);
      this.emit(taskId);
    },

    runOne: function (taskId) {
      var self = this, t = self.getTask(taskId);
      if (!t) return Promise.resolve();
      self.cancelled[taskId] = false;
      self.runningMap[taskId] = true;
      self.activeCancelKeys[taskId] = {};
      t._runGen = (t._runGen || 0) + 1;
      var runGen = t._runGen;
      t._runStartAt = Date.now();
      t.status = "running";
      t.errorMsg = "";
      return self._execute(taskId, runGen).then(function () {
        self._finishRun(taskId, null, runGen);
      }, function (err) {
        self._finishRun(taskId, err || new Error("未知执行异常"), runGen);
      });
    },

    addUsage: function (t, res) {
      var tk = this.ensureStats(t);
      var u = res.usage || { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
      tk.prompt += Number(u.prompt_tokens || 0);
      tk.completion += Number(u.completion_tokens || 0);
      tk.total += Number(u.total_tokens || 0) || (Number(u.prompt_tokens || 0) + Number(u.completion_tokens || 0));
      if (res.estimated) tk.estimated = true;
      t.aiCalls = (t.aiCalls || 0) + 1;
    },

    chatWithRetry: async function (t, cfg, sysPrompt, userText, aiOpts) {
      var self = this;
      var maxNetTries = (aiOpts && aiOpts.maxNetTries) || 6;
      var baseWaits = this.netRetryWaits || [3, 6, 12, 20, 30];
      var origText = String(userText || ""), curText = origText, curImages = (aiOpts && aiOpts.images) || [];
      var origMaxTokens = (aiOpts && aiOpts.maxTokens) || 12000, curMaxTokens = origMaxTokens;
      var attempt = 0, fails = 0, truncHints = 0, startRunGen = t._runGen;
      while (true) {
        attempt++;
        if (this.cancelled[t.id] || t.status === "cancelled" || (startRunGen !== undefined && t._runGen !== startRunGen)) throw mkCancelErr();
        var ck = "yg_ai_" + String(t.id) + "_" + attempt + "_" + Date.now();
        if (!this.activeCancelKeys[t.id]) this.activeCancelKeys[t.id] = {};
        this.activeCancelKeys[t.id][ck] = true;
        // 网络超时/空回第 1 次失败后立即切换非流式请求（中转站常缓冲整条 SSE 到全部生成完才发字节，导致 SSE 150s 无字节超时死循环）
        var useNonStream = !!(aiOpts && aiOpts.forceNonStream) || fails >= 1;
        var opts = Object.assign({}, aiOpts || {}, {
          cancelKey: ck,
          reasoning: t.reasoning || "high",
          forceNonStream: useNonStream,
          stream: !useNonStream,
          maxTokens: curMaxTokens,
          images: curImages,
          timeoutMs: useNonStream ? ((aiOpts && aiOpts.nonStreamTimeoutMs) || 480000) : ((aiOpts && aiOpts.timeoutMs) || 720000),
          idleTimeoutMs: (aiOpts && aiOpts.idleTimeoutMs) || 210000,
          onUrlFallback: function (u) {
            self.addLog(t.id, "当前接口路径返回网页/404，已自动回退兼容接口地址重试：" + u.replace(/\/chat\/completions$/, ""));
          },
          isCancelled: function () { return self.cancelled[t.id] || t.status === "cancelled"; },
          onProgress: function (chars, ts, info) {
            var rchars = (info && info.reasonChars) || 0;
            t._liveChars = chars;
            var waited = Math.max(1, Math.round(((Date.now() - (t._callStart || Date.now())) / 1000)));
            t.stageText = useNonStream
              ? ("非流式生成中（已等待 " + waited + " 秒，正在后台运行，可切去其它页面）…")
              : ("AI 流式生成中（已接收 " + chars + " 字符" + (rchars > 0 ? "，含思考 " + Math.round(rchars) + " 字" : "") + "，用时 " + waited + " 秒）…");
            self.emit(t.id);
          }
        });
        t._callStart = Date.now();
        try {
          var res = await aiChat(cfg, sysPrompt, curText, opts);
          t._callStart = 0; t._liveChars = 0;
          self.addUsage(t, res);
          if (res.droppedImage) self.addLog(t.id, "提示：当前模型不支持图片理解，已自动忽略图片继续执行。");
          try { if (this.activeCancelKeys[t.id]) delete this.activeCancelKeys[t.id][ck]; } catch (_) {}
          self.saveTasks(false);
          self.addLog(t.id, (res.estimated ? "AI 已返回内容（Token 为本地估算）" : "AI 已返回内容，Token 入 " + res.usage.prompt_tokens + " / 出 " + res.usage.completion_tokens));
          self.emit(t.id);
          return res;
        } catch (e) {
          try { if (this.activeCancelKeys[t.id]) delete this.activeCancelKeys[t.id][ck]; } catch (_) {}
          t._callStart = 0;
          if (this.cancelled[t.id] || t.status === "cancelled" || (e && e.__cancelled)) throw mkCancelErr();
          if (e && e.__fatal) throw mkErr(friendlyChatFatal(e), true);
          var eu = e && e.usage;
          if (eu && (Number(eu.prompt_tokens || 0) > 0 || Number(eu.completion_tokens || 0) > 0)) {
            self.addUsage(t, { usage: eu, estimated: false });
          } else if (e && (e.__emptyContent || e.__truncated)) {
            t.aiCalls = (t.aiCalls || 0) + 1;
          }
          fails++;
          if (attempt >= maxNetTries) {
            self.addLog(t.id, "✘ AI 接口连续请求失败 " + attempt + " 次，本次执行终止并如实标记为「失败」（可点「继续写 / 修复」重新发送）：" + (e && e.message || e));
            self.emit(t.id);
            throw mkErr("AI 接口多次请求失败（共尝试 " + attempt + " 次，最后错误：" + (e && e.message || e) + "）", false);
          }
          var em = String((e && e.message) || e || "");
          var isTimeoutErr = /timeout|超时|timed out|read timed out|连接中断/i.test(em);
          // 自适应压缩样本块与减少图片负载，保证后续重试不再因超大载荷超时
          if (curText.length > 26000 && (e && (e.__contentFilter || e.__emptyContent || e.__truncated) || isTimeoutErr || fails >= 2)) {
            curText = compactSamplesInText(origText, (e && e.__contentFilter) || fails >= 3 ? 26000 : 42000);
            if (e && e.__truncated) curText = compactSamplesInText(curText, 34000);
          }
          if (curImages.length > 1 && fails >= 2) {
            var keepN = fails >= 4 ? 1 : 2;
            if (curImages.length > keepN) {
              curImages = curImages.slice(0, keepN);
              self.addLog(t.id, "为降低多模态首字延迟与超时概率，第 " + (attempt + 1) + " 次请求自动精简为附带前 " + keepN + " 张参考截图（文字需求与网页样本完整保留）。");
            }
          }
          if (e && e.__truncated && truncHints < 2) {
            truncHints++;
            curText = compactSamplesInText(origText, 36000) + "\n\n【重要重试约束】你上一次回复因达到模型单次输出 Token 上限被截断（finish_reason=length，JSON 不完整无法使用）！本次请务必大幅压缩篇幅：合并重复辅助函数、精简注释、控制 main.js 总长度在 16000～20000 字符以内，优先用简洁精准的正则完成全部函数，一次性输出完整闭合的纯 JSON（{\"manifest\":{...},\"main\":\"...\"}），确保引号与括号全部闭合。";
            curMaxTokens = origMaxTokens;
          }
          var waitSec = (this.netRetryWaits && this.netRetryWaits.length) ? this.netRetryWaits[(attempt - 1) % this.netRetryWaits.length] : baseWaits[Math.min(attempt - 1, baseWaits.length - 1)];
          var nextNonStream = !!(aiOpts && aiOpts.forceNonStream) || fails >= 1;
          var modeTip = nextNonStream ? "下次切换为非流式请求（适配缓冲型中转站）" : "下次继续使用流式请求";
          if (e && e.__truncated) modeTip = "下次精简代码篇幅完整重生成";
          this.addLog(t.id, "第 " + attempt + " 次 AI 请求未成功：" + em.slice(0, 160) + "（" + modeTip + "，" + waitSec + " 秒后自动重试，也可点「终止任务」停止）");
          t.progress = Math.max(8, Math.min(94, t.progress || 10));
          t.stageText = "AI 请求暂时异常（第 " + attempt + "/" + maxNetTries + " 次重试），" + waitSec + " 秒后自动重连…";
          self.addLog(t.id, "等待 " + waitSec + " 秒后进行第 " + (attempt + 1) + " 次请求（" + (nextNonStream ? "非流式" : "流式") + "模式）…");
          self.saveTasks(false);
          self.emit(t.id);
          await sleepCancellable(t, waitSec * 1000, startRunGen);
        }
      }
    },

    _execute: async function (taskId, runGen) {
      var self = this;
      var t = this.getTask(taskId);
      if (!t) return;
      if (window.YuanGouAgent && t.agentMode !== false) {
        return window.YuanGouAgent.execute(taskId, runGen);
      }
      var cfg = resolveTaskCfg(t);
      t.model = (t.model || cfg.model || "").trim();
      var ctxLimit = parseContextLimit(t.contextLimit, 128000);
      t.contextLimit = ctxLimit;
      this.setProgress(t, Math.max(t.progress || 3, 3), "准备网站样本与上下文…", "开始执行任务：" + t.title + "（模型 " + (t.model || cfg.model) + "，推理强度 " + reasoningLabel(t.reasoning) + "）");

      var sysPrompt = COMMON_CONTRACT + "\n\n" + (t.kind === "vs" ? VS_SPEC : PLUGIN_SPEC) + "\n\n" + SKELETON_VS;
      var targetSites = (t.sites || []).map(normalizeSiteUrl).filter(Boolean);
      var baseUrlHint = originOf(targetSites[0] || "https://example.com");

      // 上下文预算：扣除系统规范、固定内容与输出预留，剩余留给网站样本
      var maxOutputTokens = (t.reasoning === "max" ? 14000 : 12000);
      var fixedReserve = estTokens(sysPrompt) + maxOutputTokens + 10000;
      var sampleTokensBudget = Math.max(9000, Math.min(65000, ctxLimit - fixedReserve));
      var sampleCharBudget = Math.min(76000, Math.max(22000, Math.round(sampleTokensBudget * 1.8)));

      var samples = "", sampleBlocks = [];
      if (true) {
        try {
          var sres = await fetchSamples(t, function (m) {
            if (self.cancelled[taskId]) return;
            self.addLog(taskId, m); self.emit(taskId);
          }, sampleCharBudget);
          samples = sres.text;
          sampleBlocks = sres.blocks || [];
          t.lastSamplesLen = samples.length;
        } catch (e) {
          if (this.cancelled[taskId]) throw mkCancelErr();
          this.addLog(taskId, "样本抓取阶段出现非致命异常：" + (e.message || e));
        }
      }
      if (this.cancelled[taskId]) throw mkCancelErr();

      // 组装引用任务上下文（支持引用单个/多个/全部任务，或仅作参考）
      var refInfo = buildRefContext(t, Math.min(110000, Math.max(20000, Math.round((ctxLimit - fixedReserve) * 2.2))));
      var imagesArr = (this.taskImages[taskId] || []).slice(0, 12);
      var filesText = (t.filesData || []).map(function (f) { return "文件：" + f.name + "\n" + String(f.text || "").slice(0, 30000); }).join("\n\n---\n\n").slice(0, 90000);
      if (imagesArr.length || filesText) {
        this.addLog(taskId, "本次将附带 " + imagesArr.length + " 张图片与 " + (t.filesData || []).length + " 个本地文件文本内容发送给 AI。");
      }

      var maxRounds = t.maxRoundsOverride || 6;
      var lastCode = t.lastCodeObj || (refInfo.firstContinueCode ? refInfo.firstContinueCode : null);
      var lastReportText = t.lastReportText || "";
      var bestReport = null, bestCode = null;
      var notesText = (t.historyNotes && t.historyNotes.length) ? t.historyNotes.map(function (n, i) { return (i + 1) + ". " + n; }).join("\n") : "";
      var isDeepSeekCap = /deepseek-chat/i.test(cfg.model || t.model || "") || (cfg.provider === "deepseek" && !/reasoner|r1/i.test(t.model || cfg.model || ""));

      for (var round = 1; round <= maxRounds; round++) {
        if (this.cancelled[taskId]) throw mkCancelErr();
        t.retries = round - 1;
        this.setProgress(t, 12 + (round - 1) * 5, round === 1
          ? (lastCode ? "AI 正在原有代码基础上续写/完善（可在后台运行）…" : "AI 正在分析网站结构并生成完整代码…")
          : "实测门禁未全过，AI 第 " + (round - 1) + " 轮根据真实报错自动修复中…", round === 1
          ? "正在发送需求、网站真实样本与契约规范给 AI（请勿关闭软件，可退出本页正常使用软件）…"
          : "已把实测失败明细（封面/播放链/列表等）反馈给 AI 进行第 " + round + " 轮代码修复…");

        var userParts = [
          "请帮我生成一个可立即在优幕软件正常运行并【一次性通过完整实测】的" + (t.kind === "vs" ? "【视频源】" : "【插件】") + "。",
          "目标网站地址（共 " + targetSites.length + " 个）：" + targetSites.join(" , "),
          "manifest.baseUrl 请使用：" + baseUrlHint,
          "用户原始需求描述：" + (t.requirement || "无（请把网站所有标签页/分类筛选、列表、搜索、详情、多线路（如有）、播放或阅读链接完整抓下来）"),
          "本次推理深度要求：" + (t.reasoning === "low" ? "低（直接精炼实现核心抓取逻辑，优先快速给出可用完整代码）" : t.reasoning === "max" ? "最高（深入细致分析页面结构、加密参数/鉴权/验证码细节与所有边界情况，输出完整健壮的代码）" : "高（充分分析页面结构与各接口规律，给出高质量完整代码）"),
          "\n【优幕交付硬门禁——未全部实测通过绝不导入，请务必按以下清单一次做完整】：",
          "1. 分类/标签 categories 返回网站真实标签页与筛选 filters；catalogPage 返回 ≥3 条真实不重复内容，条目 id 互不相同。",
          "2. 封面：每个 item 必须有完整 http(s):// 绝对封面地址写入 cover 与 coverUrl（插件同时写 poster/pic），懒加载图片必须优先提取 data-original/data-src 而非 src 占位图，带防盗链 Referer 时填 coverReferer。优幕会真实请求封面地址验证返回的是图片而非 404/HTML。",
          "3. 搜索：search 能搜出结果且结果带封面。",
          "4. 详情与播放/阅读：detail 返回真实剧集/章节（每章带 pageUrl 与 title）与多线路 lines（若有），drama 含标题与封面；resolveMedia 必须解析出【真实 m3u8/mp4 播放直链】，严禁直接返回播放网页 URL（优幕会实际请求 url 检测是否为 m3u8/视频流而非 HTML 网页）。",
          "5. 代码必须同步执行（禁止 async/Promise）、ES5 语法、完整可运行不留 TODO、不伪造假数据；main.js 篇幅精炼（建议 16KB～26KB），确保 JSON 完整闭合不被输出长度截断。"
        ];
        if (isDeepSeekCap) userParts.push("【本模型单次输出上限提示】当前 DeepSeek 模型单次 max_tokens 上限为 8192 tokens，为避免代码写到一半被截断，main.js 务必精炼控制在 15KB～18KB 左右，用简洁函数复用代替大段重复正则字符串！");
        if (notesText) userParts.push("\n【用户后续补充/续写要求（逐条落实，并保留已有正确功能不回归）】：\n" + notesText);
        if (t.customUi && t.kind === "plugin") userParts.push(buildCustomUiPrompt("json"));
        if (isDeepSeekCap && t.customUi && t.kind === "plugin") userParts.push("【DeepSeek 自定义 UI 精简约束】main.js 控制在 11KB 以内（精简函数复用），ui HTML 内联紧凑控制在 13KB 以内（避免多余空格换行），确保整个 JSON 在 8192 tokens 内完整闭合。");
        if (t.cookie) userParts.push("用户提供的 Cookie（写入请求 Cookie 头中；也兼容未登录访客）：" + t.cookie);
        if (refInfo.text) userParts.push("\n" + refInfo.text);

        // 样本预算：首轮与续写轮都提供真实样本，保证修复封面与播放正则时 AI 能核对真实属性名
        var roundSampleBudget = round === 1 ? sampleCharBudget : Math.min(sampleCharBudget, 30000);
        var roundSamples = sampleBlocks.length ? fitSampleBlocks(sampleBlocks, roundSampleBudget) : samples;
        userParts.push("\n【真实网页样本包（首页/分类列表/详情/播放页/搜索结果真实 HTML 与内联脚本，提取正则与字段必须严格据此编写）】：\n" + (roundSamples || "（样本抓取为空，请基于常见站点 URL 与接口结构实现并确保规则健壮）"));

        if (lastCode) {
          var mfStr = JSON.stringify(lastCode.manifest, null, 2);
          var mainStr = String(lastCode.main || "");
          if (mainStr.length > 115000) mainStr = mainStr.slice(0, 115000) + "\n//（超长截断提示）";
          userParts.push("\n【当前最新版本 manifest.json】\n" + mfStr + "\n\n【当前最新版本 main.js 完整源码】\n" + mainStr);
          if (t.customUi && t.kind === "plugin" && lastCode.ui) { var uiStr = String(lastCode.ui).slice(0, 60000); userParts.push("\n【当前最新版本 ui/index.html 自定义界面源码】\n" + uiStr); }
          if (lastReportText) userParts.push("\n【上一轮优幕实测报告/格式错误反馈（重点解决里面的每一项失败原因）】：\n" + String(lastReportText).slice(0, 7000));
          userParts.push("\n请保留当前代码里已经实测正确的部分，针对性修复【上一轮实测报告】指出的失败项并落实用户补充需求，重新输出完整的 {manifest, main} JSON。");
        }
        userParts.push(t.customUi && t.kind === "plugin"
          ? "\n【输出格式要求（自定义 UI 模式，最高优先级）】\n再次强调：所有导出函数（含 uiQuery）必须同步执行直接返回对象/数组（严禁 async/Promise），确保在 module.exports 对象中导出。只输出纯 JSON，必须含三个顶层字段：{\"manifest\":{...},\"main\":\"...\",\"ui\":\"<完整 HTML 源码字符串>\"}（不要 markdown 围栏，不要代码外解释文字，ui 中的双引号与换行必须正确 JSON 转义）。"
          : "\n【输出格式要求】\n再次强调：所有导出函数必须同步执行直接返回对象/数组（严禁 async/Promise），末尾通过 module.exports = __exports 同时兼容 exports 导出。只输出纯 JSON：{\"manifest\":{...},\"main\":\"...\"}（不要 markdown 围栏，不要代码外解释文字）。");

        var aiRes;
        try {
          aiRes = await this.chatWithRetry(t, cfg, sysPrompt, userParts.join("\n"), {
            maxTokens: (t.customUi && t.kind === "plugin") ? 20000 : (t.reasoning === "max" ? 15000 : 13000),
            nonStreamTimeoutMs: 480000,
            idleTimeoutMs: 210000,
            images: round === 1 ? imagesArr : (round <= 3 ? imagesArr.slice(0, 4) : imagesArr.slice(0, 1)),
            filesText: round === 1 ? filesText : (round === 2 ? filesText.slice(0, 20000) : "")
          });
        } catch (ce) {
          if (ce && ce.__cancelled) throw ce;
          throw ce;
        }
        if (runGen !== undefined && t._runGen !== runGen) throw mkCancelErr();
        var aiText = aiRes.text;

        var codeObj;
        try {
          codeObj = extractCodeJson(aiText);
          if (!codeObj || typeof codeObj !== "object" || !codeObj.manifest || typeof codeObj.main !== "string") throw new Error("JSON 缺少 manifest 对象或 main 字符串字段");
          if (codeObj.main.length < 1500) throw new Error("生成的 main.js 仅 " + codeObj.main.length + " 字符，内容过于简陋疑似半成品桩代码，请完整实现全部函数");
        } catch (pe) {
          // 格式解析失败时【保留上一轮已有代码】作为下一轮修改底本，不盲目清空重来
          lastReportText = "【JSON 解析失败】" + pe.message + "。请检查 main 字符串内是否含未转义的双引号/换行、是否缺少闭合大括号、是否被 max_tokens 截断（若截断请大幅精简代码长度到 18KB 以内）。";
          if (!lastCode) lastReportText += "\n你上次输出的开头（供参考修正）：\n" + aiText.slice(0, 2500);
          this.addLog(taskId, "AI 返回内容未能解析为完整代码 JSON：" + pe.message + (round < maxRounds ? "，自动进入下一轮格式修正…" : "。"));
          continue;
        }
        codeObj.manifest.baseUrl = baseUrlHint;
        codeObj.manifest.name = String(codeObj.manifest.name || t.title).slice(0, 24);
        codeObj.manifest.title = codeObj.manifest.name;
        t.lastManifest = codeObj.manifest;
        t.lastCodeObj = { manifest: codeObj.manifest, main: codeObj.main, ui: codeObj.ui || (t.lastCodeObj && t.lastCodeObj.ui) || "" };
        self.saveTasks(false);

        var tmpId = makeTmpId(t);
        if (this.cancelled[taskId]) { await uninstallTmpSafe(t.kind, tmpId); throw mkCancelErr(); }
        this.setProgress(t, 45 + (round - 1) * 6, "已生成代码（" + Math.round(codeObj.main.length / 1024 * 10) / 10 + " KB），正在临时沙箱逐项实测封面与播放链…", "AI 已返回代码，开始运行完整实测门禁（临时模块 ID：" + tmpId + "，不影响你当前正在用的源与插件）…");
        await uninstallTmpSafe(t.kind, tmpId);
        var installed;
        try {
          installed = await installModule(t.kind, tmpId, codeObj.manifest, codeObj.main, false, codeObj.ui || (t.customUi && t.lastCodeObj && t.lastCodeObj.ui) || "");
        } catch (ie) {
          await uninstallTmpSafe(t.kind, tmpId);
          lastReportText = "模块安装阶段失败（代码语法错误？）：" + (ie.message || ie) + "\n请检查 main.js 是否有语法错误、括号不配对、使用了 ES Module import/export 或非 ES5 语法。";
          this.addLog(taskId, "临时安装失败：" + (ie.message || ie));
          lastCode = codeObj;
          continue;
        }
        if (this.cancelled[taskId]) { await uninstallTmpSafe(t.kind, tmpId); throw mkCancelErr(); }
        t.moduleId = tmpId;
        t.lastManifest = installed.manifest;
        var report = await runSandboxChecks(tmpId, t.kind, t, function (m) {
          if (!self.cancelled[taskId]) { self.addLog(taskId, m); self.emit(taskId); }
        });
        await uninstallTmpSafe(t.kind, tmpId);
        if (this.cancelled[taskId] || (runGen !== undefined && t._runGen !== runGen)) throw mkCancelErr();
        t.lastReportText = summarizeVal({ steps: report.steps, warnings: report.warnings, error: report.error || report.errorMsg || "", errorStep: report.errorStep || "" }, 6000);
        lastCode = codeObj;
        // 只把【完整通过所有质量门禁】的代码视为最佳交付版本
        if (report.passed) { bestCode = codeObj; bestReport = report; break; }

        var failSummary = report.errorMsg || report.steps.filter(function (s) { return !s.ok; }).map(function (s) { return s.name + ": " + s.error; }).join("；") || report.warnings.join("；");
        this.setProgress(t, 55, "实测未全项通过（" + (report.errorStep || "部分门禁未达标") + "），继续自动修复…", "第 " + round + " 轮未全项通过（半成品不会导入）：" + failSummary.slice(0, 300));
        lastReportText = t.lastReportText;
      }

      if (this.cancelled[taskId]) throw mkCancelErr();

      if (!bestCode || !bestReport || !bestReport.passed) {
        t.status = "error";
        t.imported = false;
        var lastFailMsg = (lastReportText || t.lastReportText || "").slice(0, 600);
        t.errorMsg = "已生成并实测 " + maxRounds + " 轮，但封面/播放直链/搜索/详情等门禁尚未全部达标。为避免半成品的源或插件混入你的列表，已【拦截未导入】到软件页面。你可以直接点击「继续写 / 修复」（可补充截图说明）让 AI 带着当前代码与测试报告继续修复直至可用。";
        t.stageText = "半成品已拦截（未导入页面，可点「继续写 / 修复」继续完善）";
        t.progress = 100;
        this.addLog(taskId, "⛔ 拦截半成品入库：达到最大修复轮数 " + maxRounds + " 仍未通过全部实测门禁（封面真实可达 / 播放链真实可播等）。本次未向视频源或插件页导入半成品。最后失败明细：" + lastFailMsg);
        this.saveTasks(true);
        this.emit(taskId);
        return;
      }

      var deliverCode = bestCode;
      this.setProgress(t, 88, "核心测试通过，正在正式导入到软件…", "核心功能已通过测试，正在正式导入" + (t.kind === "vs" ? "到视频源列表" : "到插件中心与模块列表（不自动切换你当前的播放源）") + "…");
      var finalId = deliverCode.manifest.id;
      try {
        var installedList = await call("modules.list", {});
        var usedIds = {};
        (installedList || []).forEach(function (m) { if (m && m.id) usedIds[m.id] = true; });
        if (t.officialModuleId) finalId = t.officialModuleId;
        else if (usedIds[finalId]) finalId = (finalId + "_yg").slice(0, 40);
      } catch (_) {}
      if (!finalId || /^yg_tmp_/i.test(finalId)) finalId = "yg_" + t.kind + "_" + String(t.id).replace(/[^a-zA-Z0-9]/g, "").slice(-12);
      deliverCode.manifest.id = finalId;
      deliverCode.manifest.name = deliverCode.manifest.name || t.title;
      deliverCode.manifest.title = deliverCode.manifest.title || deliverCode.manifest.name;
      var deliverUi = deliverCode.ui || (t.lastCodeObj && t.lastCodeObj.ui) || "";
      var official = await installModule(t.kind, finalId, deliverCode.manifest, deliverCode.main, t.kind === "plugin", deliverUi);
      t.lastCodeObj = { manifest: official.manifest || deliverCode.manifest, main: deliverCode.main, ui: deliverUi };
      t.officialModuleId = official.moduleId;
      t.finalManifest = official.manifest;
      t.lastMain = deliverCode.main;
      t.imported = true;
      t.moduleId = official.moduleId;
      t.report = bestReport;
      t.fixNote = "";
      await uninstallTmpSafe(t.kind, makeTmpId(t));

      var hasWarnings = !bestReport.passed;
      t.status = hasWarnings ? "warning" : "done";
      t.progress = 100;
      var okSteps = (bestReport.steps || []).filter(function (s) { return s.ok; }).length;
      t.stageText = hasWarnings ? "已完成并导入（核心可用，部分接口有提示）" : "已完成并导入成功（全部功能实测通过）";
      this.setProgress(t, 100, t.stageText, "🎉 任务完成！已导入：" + deliverCode.manifest.name + "（ID: " + official.moduleId + "）。通过测试 " + okSteps + "/" + (bestReport.steps || []).length + " 项" + (bestReport.warnings.length ? "，提示：" + bestReport.warnings.join("；") : ""));
      try { Events.fire("modulesChangedSoft", {}); Events.fire("pluginCenterChanged", {}); } catch (_) {}
      if (typeof toast === "function") toast("源构工坊：「" + deliverCode.manifest.name + "」已导入");
    }
  };
  window.__YuanGouDeps = {
    call: call, ygHttp: ygHttp, aiChat: aiChat, runSandboxChecks: runSandboxChecks,
    installModule: installModule, uninstallTmpSafe: uninstallTmpSafe, makeTmpId: makeTmpId,
    extractCodeJson: extractCodeJson, summarizeVal: summarizeVal,
    absUrlText: absUrlText, originOf: originOf, normalizeSiteUrl: normalizeSiteUrl,
    sleepCancellable: sleepCancellable, mkCancelErr: mkCancelErr, mkErr: mkErr,
    resolveTaskCfg: resolveTaskCfg, buildRefContext: buildRefContext, estTokens: estTokens, fetchSamples: fetchSamples,
    buildCustomUiPrompt: buildCustomUiPrompt,
    COMMON_CONTRACT: COMMON_CONTRACT, VS_SPEC: VS_SPEC, PLUGIN_SPEC: PLUGIN_SPEC, SKELETON_VS: SKELETON_VS,
    fireModulesChanged: function () { try { Events.fire("modulesChangedSoft", {}); Events.fire("pluginCenterChanged", {}); } catch (_) {} }
  };
  Engine.buildCustomUiPrompt = buildCustomUiPrompt;
  window.YuanGouEngine = Engine;
  Engine.init();

  function reasoningLabel(r) { return r === "low" ? "低（快速省 Token）" : r === "max" ? "最高（深度推理）" : "高（均衡推荐）"; }
  function liveStatsHtml(t) {
    var tk = t.tokens || { prompt: 0, completion: 0, total: 0 };
    var estMark = tk.estimated ? "约 " : "";
    return "⏱ 用时 <b>" + fmtDurShort(Engine.currentElapsed(t)) + "</b> · Token " + estMark + "<b>" + tk.total.toLocaleString() + "</b>" +
      '<span class="yg-muted">（入 ' + fmtNum(tk.prompt) + " / 出 " + fmtNum(tk.completion) + "）</span> · AI 调用 " + (t.aiCalls || 0) + " 次";
  }

  function sleepCancellable(t, ms, gen) {
    return new Promise(function (resolve, reject) {
      var left = ms;
      var timer = setInterval(function () {
        if (Engine.cancelled[t.id] || (gen !== undefined && t._runGen !== gen)) { clearInterval(timer); reject(mkCancelErr()); return; }
        left -= 500;
        if (left <= 0) { clearInterval(timer); resolve(); }
      }, 500);
    });
  }

  /* ---------- 引用任务上下文构建 ---------- */
  function buildRefContext(t, budgetChars) {
    var list = t.refTasks || [];
    var blocks = [], firstContinueCode = null, hasContinue = false;
    var valid = list.map(function (r) { return Engine.getTask(r.id); }).filter(Boolean);
    if (!valid.length) return { text: "", firstContinueCode: null };
    var per = Math.max(3000, Math.floor(budgetChars / valid.length) - 500);
    valid.forEach(function (rt, idx) {
      var mode = (list[idx] && list[idx].mode) || t.refMode || "reference";
      if (mode === "continue") {
        hasContinue = true;
        var codeStr = rt.lastCodeObj ? JSON.stringify({ manifest: rt.lastCodeObj.manifest, main: rt.lastCodeObj.main }) : "";
        if (!firstContinueCode && rt.lastCodeObj) firstContinueCode = rt.lastCodeObj;
        var part = "【引用任务 #" + (idx + 1) + "（继续其内容）】\n标题：" + rt.title + "\n类型：" + (rt.kind === "plugin" ? "插件" : "视频源") + "\n网站：" + (rt.sites || []).join(" , ") + "\n需求：" + (rt.requirement || "默认全量");
        if (rt.historyNotes && rt.historyNotes.length) part += "\n历史补充要求：" + rt.historyNotes.slice(-5).join("；");
        if (codeStr) part += "\n已生成代码（请继承并在此基础上继续，不要丢失原有功能）：\n" + codeStr;
        else part += "\n（该任务暂无生成代码，请根据它的网站和需求一并完成）";
        blocks.push(part.slice(0, per));
      } else {
        var refPart = "【引用任务 #" + (idx + 1) + "（仅作参考，不强制延续其代码）】\n标题：" + rt.title + "\n网站：" + (rt.sites || []).join(" , ") + "\n需求与思路参考：" + (rt.requirement || "");
        if (rt.historyNotes && rt.historyNotes.length) refPart += "\n补充经验：" + rt.historyNotes.slice(-4).join("；");
        if (rt.lastCodeObj && rt.lastCodeObj.main) refPart += "\n实现片段参考（仅供借鉴解析思路，请根据当前任务需求独立生成完整代码）：\n" + rt.lastCodeObj.main.slice(0, 6000);
        blocks.push(refPart.slice(0, Math.min(per, 12000)));
      }
    });
    var head = hasContinue
      ? "\n【用户引用的已有任务内容】：以下任务内容已作为当前任务的起点或重要参考，若标记为「继续其内容」，请务必在其已有成果代码上继续扩展/合并当前新需求：\n"
      : "\n【用户引用的参考任务（仅供参考借鉴，请按当前任务自己的网站与需求独立执行）】：\n";
    return { text: head + blocks.join("\n\n"), firstContinueCode: firstContinueCode };
  }

  /* ---------- 上下文详情估算与展示 ---------- */
  function estimateContextBreakdown(kind, reqText, sitesText, ctxLimit, opts) {
    opts = opts || {};
    var sys = COMMON_CONTRACT + "\n\n" + (kind === "vs" ? VS_SPEC : PLUGIN_SPEC) + "\n\n" + SKELETON_VS;
    var sysT = estTokens(sys);
    var baseT = estTokens((reqText || "") + (sitesText || "") + (opts.extraNote || ""));
    var codeT = opts.codeChars ? estTokens("x".repeat(opts.codeChars)) : 0;
    var refT = opts.refChars ? estTokens("x".repeat(opts.refChars)) : 0;
    var fileT = opts.filesText ? estTokens(opts.filesText) : 0;
    var imgCount = opts.imageCount || 0;
    var imgT = imgCount * 1200;
    var sampleCharsEst = opts.sampleChars ? opts.sampleChars : 90000;
    var sampleT = estTokens("x".repeat(sampleCharsEst));
    var outReserve = 20000;
    var items = [
      { label: "构建规范与格式要求", tokens: sysT },
      { label: "网站地址与需求描述", tokens: baseT },
      { label: "网站页面样本（预估）", tokens: sampleT },
      { label: "当前/引用代码上下文", tokens: codeT + refT },
      { label: "图片附件（" + imgCount + " 张，预估）", tokens: imgT },
      { label: "本地文件文本附件", tokens: fileT },
      { label: "AI 输出预留空间", tokens: outReserve }
    ];
    var used = items.reduce(function (s, x) { return s + x.tokens; }, 0);
    return { items: items, used: used, limit: ctxLimit };
  }

  /* ---------- 本地图片 / 文件附件处理（压缩图片、读取文本、支持粘贴与拖拽） ---------- */
  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onerror = function () { reject(new Error("图片读取失败")); };
      fr.onload = function () {
        var rawUrl = String(fr.result || "");
        var img = new Image();
        img.onload = function () {
          try {
            var maxDim = 1280;
            var w = img.width || 800, h = img.height || 600;
            var scale = Math.min(1, maxDim / Math.max(w, h));
            var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
            var canvas = document.createElement("canvas");
            canvas.width = cw; canvas.height = ch;
            var ctx = canvas.getContext("2d");
            ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cw, ch);
            ctx.drawImage(img, 0, 0, cw, ch);
            var outUrl = canvas.toDataURL("image/jpeg", 0.85);
            var b64 = outUrl.split(",")[1] || "";
            resolve({ kind: "image", name: file.name || ("截图_" + nowStr().replace(/:/g, "") + ".jpg"), mime: "image/jpeg", base64: b64, dataUrl: outUrl, size: Math.round(b64.length * 0.75) });
          } catch (e) {
            var b64raw = rawUrl.split(",")[1] || "";
            resolve({ kind: "image", name: file.name || "图片", mime: file.type || "image/png", base64: b64raw, dataUrl: rawUrl, size: Math.round(b64raw.length * 0.75) });
          }
        };
        img.onerror = function () { reject(new Error("图片解析失败")); };
        img.src = rawUrl;
      };
      fr.readAsDataURL(file);
    });
  }
  function readTextFile(file) {
    return new Promise(function (resolve) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result || "")); };
      fr.onerror = function () { resolve(""); };
      fr.readAsText(file, "utf-8");
    });
  }
  function addFilesToList(fileList, listArr, done) {
    var files = Array.prototype.slice.call(fileList || []);
    var jobs = files.map(function (f) {
      if (listArr.length >= 20) return Promise.resolve();
      if (f.type && f.type.indexOf("image/") === 0) {
        return compressImage(f).then(function (item) { listArr.push(item); }, function (e) { toast(e.message || "图片处理失败"); });
      }
      // 非图片按文本参考文件读取（网页另存 html、需求 md、接口 json 等）
      return readTextFile(f).then(function (txt) {
        var clean = txt.replace(/\u0000/g, "").slice(0, 50000);
        listArr.push({ kind: "file", name: f.name || "附件.txt", text: clean, size: clean.length });
      });
    });
    Promise.all(jobs).then(function () { if (done) done(); });
  }

  function buildAttachmentWidget(initialList) {
    var list = (initialList || []).slice();
    var wrap = document.createElement("div");
    wrap.className = "yg-att-box";
    wrap.innerHTML =
      '<div class="yg-att-dropzone" tabindex="0"><div class="yg-att-dz-icon">🖼️ 📄</div><div class="yg-att-dz-text">点击选择图片或文件，也可直接拖入或 Ctrl+V 粘贴截图</div><div class="yg-muted" style="font-size:11px;margin-top:4px">支持微信 / QQ 截图粘贴、报错页面截图、本地 HTML/TXT/JSON 参考文件；图片会自动压缩并发送给 AI</div></div>' +
      '<input type="file" multiple accept="image/*,.txt,.md,.json,.html,.htm,.js,.csv,.xml,.log" style="display:none">' +
      '<div class="yg-att-list"></div>';
    var dz = wrap.querySelector(".yg-att-dropzone"), fi = wrap.querySelector("input[type=file]"), listEl = wrap.querySelector(".yg-att-list");
    fi.onclick = function (ev) { ev.stopPropagation(); };
    dz.onclick = function (ev) {
      if (ev && ev.target === fi) return;
      var isAndroidNative = !!((window.App && App.platform === "android") || window.__ygForceNativePicker || (/Android/i.test(navigator.userAgent || "")));
      if (!isAndroidNative) { fi.click(); return; }
      toast("正在调起系统图库 / 文件选择器…");
      call("device.pickYgFiles", {}).then(function (res) {
        res = res || {};
        if (res.error && (!res.files || !res.files.length)) {
          if (res.busy) { toast(res.error); return; }
          fi.click(); // 原生桥不可用时的兜底
          return;
        }
        if (res.cancelled || !res.files || !res.files.length) return;
        var fls = [];
        res.files.forEach(function (it) {
          try {
            var bin = atob(it.base64 || ""), u8 = new Uint8Array(bin.length);
            for (var bi = 0; bi < bin.length; bi++) u8[bi] = bin.charCodeAt(bi);
            fls.push(new File([u8], it.name || "附件", { type: it.mime || "application/octet-stream" }));
          } catch (_) {}
        });
        if (fls.length) { addFilesToList(fls, list, drawList); toast("已添加 " + fls.length + " 个附件"); }
      }).catch(function () { fi.click(); });
    };
    fi.onchange = function () {
      if (fi.files && fi.files.length) addFilesToList(fi.files, list, drawList);
      fi.value = "";
    };
    function drawList() {
      listEl.innerHTML = "";
      list.forEach(function (it, idx) {
        var card = document.createElement("div");
        card.className = "yg-att-card";
        if (it.kind === "image") {
          card.innerHTML = '<img class="yg-att-thumb" alt=""><div class="yg-att-meta"><div class="yg-att-name"></div><div class="yg-muted" style="font-size:10.5px">' + Math.round((it.size || 0) / 1024) + ' KB</div></div><button type="button" class="yg-att-del" aria-label="移除">×</button>';
          card.querySelector("img").src = it.dataUrl;
          card.querySelector(".yg-att-name").textContent = it.name || "图片";
        } else {
          card.innerHTML = '<div class="yg-att-ficon">📄</div><div class="yg-att-meta"><div class="yg-att-name"></div><div class="yg-muted" style="font-size:10.5px">' + (it.size || 0) + ' 字符</div></div><button type="button" class="yg-att-del" aria-label="移除">×</button>';
          card.querySelector(".yg-att-name").textContent = it.name || "文件";
        }
        card.querySelector(".yg-att-del").onclick = function (ev) { ev.stopPropagation(); list.splice(idx, 1); drawList(); };
        listEl.appendChild(card);
      });
    }
    drawList();
    return { el: wrap, list: list, drawList: drawList, addFiles: function (fl) { addFilesToList(fl, list, drawList); } };
  }

  function bindPasteAndDrag(shBody, attWidget) {
    var host = shBody.closest(".sheet") || shBody;
    host.classList.add("yg-drop-host");
    function handleFiles(fl) { if (fl && fl.length) { attWidget.addFiles(fl); toast("已添加附件，发送任务时会一起传给 AI"); } }
    shBody.addEventListener("dragover", function (e) { e.preventDefault(); host.classList.add("yg-drag-over"); });
    shBody.addEventListener("dragenter", function (e) { e.preventDefault(); host.classList.add("yg-drag-over"); });
    shBody.addEventListener("dragleave", function (e) { if (!shBody.contains(e.relatedTarget)) host.classList.remove("yg-drag-over"); });
    shBody.addEventListener("drop", function (e) {
      e.preventDefault(); e.stopPropagation();
      host.classList.remove("yg-drag-over");
      if (e.dataTransfer && e.dataTransfer.files) handleFiles(e.dataTransfer.files);
    });
    function onPaste(e) {
      if (!shBody.isConnected) { document.removeEventListener("paste", onPaste, true); return; }
      // 兼容新版 .ymv3-panel 与旧版 .sheet 弹窗容器：只有当前表单弹窗位于所有可见面板最顶层时才接收粘贴
      var panels = [];
      var rawPanels = document.querySelectorAll("#overlay-root .sheet, #overlay-root .ymv3-panel, .yg-dlg-mask[data-top='1']");
      for (var si = 0; si < rawPanels.length; si++) {
        var pEl = rawPanels[si];
        var cs = window.getComputedStyle(pEl);
        if (pEl.getBoundingClientRect().width > 0 && cs.display !== "none" && cs.visibility !== "hidden") {
          panels.push({ el: pEl, z: parseInt(cs.zIndex, 10) || 0, i: si });
        }
      }
      panels.sort(function (a, b) { return a.z === b.z ? (a.i - b.i) : (a.z - b.z); });
      var topPanel = panels.length ? panels[panels.length - 1].el : null;
      var isTop = topPanel ? topPanel.contains(shBody) : !!shBody.isConnected;
      if (!isTop) return;
      var items = (e.clipboardData && e.clipboardData.items) ? Array.prototype.slice.call(e.clipboardData.items) : [];
      var files = [];
      items.forEach(function (it) {
        if (it.kind === "file") { var f = it.getAsFile(); if (f) files.push(f); }
      });
      if (files.length) {
        e.preventDefault();
        handleFiles(files);
      }
    }
    document.addEventListener("paste", onPaste, true);
  }

  /* ---------- 样式注入（含全自绘组件样式） ---------- */
  var styleInjected = false;
  function injectStyle() {
    if (styleInjected || document.getElementById("yg-style")) { styleInjected = true; return; }
    var st = document.createElement("style");
    st.id = "yg-style";
    st.textContent = [
      ".yg-wrap{padding:12px 14px 44px;max-width:980px;margin:0 auto;box-sizing:border-box}",
      ".yg-card{background:var(--surface);border:1px solid var(--border,rgba(128,128,128,.14));border-radius:18px;padding:16px;margin-bottom:14px;box-sizing:border-box}",
      ".yg-hero{background:linear-gradient(135deg,var(--primary-soft,rgba(255,90,90,.12)),var(--surface));border-radius:20px;padding:18px 16px;margin-bottom:12px;border:1px solid var(--border,rgba(128,128,128,.12))}",
      ".yg-hero-title{font-size:19px;font-weight:800;color:var(--text);display:flex;align-items:center;gap:8px}",
      ".yg-hero-sub{font-size:13.5px;color:var(--text2,var(--muted));line-height:1.75;margin-top:9px}",
      ".yg-hero-btns{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}",
      ".yg-btn{border:1px solid var(--border,rgba(128,128,128,.2));background:var(--surface2);color:var(--text);font-size:13px;font-weight:600;padding:9px 15px;border-radius:12px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;line-height:1.3;transition:transform .12s,filter .15s;white-space:nowrap;font-family:inherit}",
      ".yg-btn:active{transform:scale(.97)}.yg-btn:hover{filter:brightness(1.06)}.yg-btn[disabled]{opacity:.55;pointer-events:none}.yg-btn svg{width:15px;height:15px;flex-shrink:0}",
      ".yg-btn.primary{background:var(--primary);color:#fff;border-color:transparent}.yg-btn.soft{background:var(--primary-soft,rgba(255,80,80,.13));color:var(--primary);border-color:transparent}.yg-btn.ghost{background:transparent}.yg-btn.sm{padding:6px 11px;font-size:12px;border-radius:10px}.yg-btn.danger{color:#fff;background:#ef5350;border-color:#ef5350}.yg-btn.dangerText{color:#ef5350;background:rgba(239,83,80,.1);border-color:rgba(239,83,80,.22)}",
      ".yg-notice{background:rgba(245,166,35,.1);border:1px solid rgba(245,166,35,.28);color:var(--text);border-radius:14px;padding:11px 13px;font-size:12px;line-height:1.65;margin-bottom:14px}",
      ".yg-warn-banner{background:rgba(245,166,35,.11);border:1px solid rgba(245,166,35,.3);border-radius:12px;padding:10px 12px;font-size:12px;line-height:1.65;margin:12px 0 4px;color:var(--text)}",
      ".yg-tabs{display:flex;gap:8px;margin:4px 0 12px;flex-wrap:wrap}",
      ".yg-tab{padding:7px 16px;border-radius:18px;font-size:13px;font-weight:600;background:var(--surface);color:var(--text2);border:1px solid var(--border,rgba(128,128,128,.16));cursor:pointer}.yg-tab.active{background:var(--primary);color:#fff;border-color:transparent}",
      ".yg-task{background:var(--surface);border:1px solid var(--border,rgba(128,128,128,.15));border-radius:18px;padding:14px;margin-bottom:12px;box-sizing:border-box}",
      ".yg-task-head{display:flex;align-items:flex-start;gap:8px;justify-content:space-between;flex-wrap:wrap}",
      ".yg-task-title{font-size:15px;font-weight:700;color:var(--text);word-break:break-word}",
      ".yg-badge{font-size:11px;font-weight:700;padding:3px 8px;border-radius:99px;white-space:nowrap}",
      ".yg-badge.vs{background:rgba(66,165,245,.15);color:#42a5f5}.yg-badge.plugin{background:rgba(171,71,188,.15);color:#ab47bc}",
      ".yg-badge.run{background:rgba(245,166,35,.16);color:#e69a2e}.yg-badge.ok{background:rgba(28,199,116,.15);color:#1aa763}.yg-badge.err{background:rgba(239,83,80,.14);color:#ef5350}.yg-badge.idle{background:var(--surface2);color:var(--text2,var(--muted))}",
      ".yg-bar{height:6px;border-radius:99px;background:var(--surface3,rgba(128,128,128,.18));overflow:hidden;margin:10px 0 6px}",
      ".yg-bar>i{display:block;height:100%;background:linear-gradient(90deg,var(--primary),var(--primary2,#ff9a5a));border-radius:99px;transition:width .3s ease}",
      ".yg-stage{font-size:12.5px;color:var(--text2,var(--muted));line-height:1.5;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}",
      ".yg-sites{font-size:11.5px;color:var(--text3,var(--muted));margin-top:6px;word-break:break-all;line-height:1.5}",
      ".yg-live-stats{margin-top:8px;font-size:11.5px;color:var(--text2,var(--muted));background:var(--surface2);border-radius:9px;padding:6px 10px;line-height:1.5;word-break:break-word}",
      ".yg-exec-box{margin-top:10px;border:1px solid var(--border,rgba(128,128,128,.16));border-radius:12px;background:var(--surface2);overflow:hidden}",
      ".yg-exec-head{display:flex;justify-content:space-between;align-items:center;padding:9px 12px;cursor:pointer;font-size:12.5px;font-weight:700;color:var(--text);user-select:none;-webkit-user-select:none}",
      ".yg-exec-head:hover{background:rgba(128,128,128,.05)}",
      ".yg-exec-arrow{font-size:11.5px;color:var(--primary);font-weight:600}",
      ".yg-exec-brief{padding:8px 12px 10px;border-top:1px solid var(--border,rgba(128,128,128,.12));cursor:pointer}",
      ".yg-exec-brief-line{font-size:11px;line-height:1.6;color:var(--text2,var(--muted));font-family:monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".yg-exec-brief-tip{font-size:10.5px;color:var(--primary);opacity:.85;margin-top:4px}",
      ".yg-exec-full{padding:10px 12px;border-top:1px solid var(--border,rgba(128,128,128,.12))}",
      ".yg-stat-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:7px;margin-bottom:9px}",
      ".yg-stat-cell{background:var(--surface);border-radius:9px;padding:7px 9px;font-size:11px;color:var(--muted);line-height:1.45;word-break:break-all}",
      ".yg-stat-cell b{display:block;color:var(--text);font-size:12.5px;margin-top:2px;font-weight:700}",
      ".yg-logs{margin-top:4px;background:var(--surface);border-radius:11px;padding:8px 10px;font-family:monospace;font-size:11px;line-height:1.6;color:var(--text2);max-height:220px;overflow-y:auto;white-space:pre-wrap;word-break:break-all;user-select:text;-webkit-user-select:text;touch-action:pan-y}",
      ".yg-task-ops{display:flex;gap:8px;flex-wrap:wrap;margin-top:11px;align-items:center}",
      ".yg-err{color:#ef5350;font-size:12px;line-height:1.55;margin-top:8px;word-break:break-word;background:rgba(239,83,80,.07);border-radius:9px;padding:8px 10px}",
      ".yg-field{margin-bottom:13px}.yg-label{display:block;font-size:12.5px;font-weight:600;color:var(--text2,var(--text));margin-bottom:7px}",
      ".yg-input{width:100%;box-sizing:border-box;background:var(--surface2);border:1px solid var(--border,rgba(128,128,128,.22));color:var(--text);border-radius:12px;padding:11px 12px;font-size:13.5px;outline:none;font-family:inherit}",
      ".yg-input:focus{border-color:var(--primary)}textarea.yg-input{resize:vertical;line-height:1.55}",
      ".yg-muted{color:var(--text3,var(--muted));font-weight:400;font-size:12px}",
      ".yg-status-line{font-size:12.5px;line-height:1.6;padding:9px 11px;border-radius:10px;background:var(--surface2);margin-top:8px;word-break:break-word}.yg-status-line:empty{display:none}",
      ".yg-status-line.ok{color:#1aa763;background:rgba(28,199,116,.09)}.yg-status-line.err{color:#ef5350;background:rgba(239,83,80,.09)}.yg-status-line.busy{color:#e69a2e}",
      ".yg-modal-btns{display:flex;justify-content:flex-end;gap:9px;margin-top:14px;flex-wrap:wrap}",
      ".yg-chip{font-size:11px;padding:4px 9px;border-radius:99px;background:var(--surface2);color:var(--text2);border:1px solid var(--border,rgba(128,128,128,.16));cursor:pointer}",
      ".yg-seg{display:flex;gap:8px;flex-wrap:wrap}.yg-seg-btn{flex:1;min-width:90px;padding:10px 8px;border-radius:11px;border:1px solid var(--border,rgba(128,128,128,.2));background:var(--surface2);color:var(--text);font-weight:600;font-size:13px;cursor:pointer;font-family:inherit}.yg-seg-btn.active{background:var(--primary);color:#fff;border-color:transparent}",
      ".yg-empty{text-align:center;padding:36px 16px;color:var(--text3,var(--muted));font-size:13px;line-height:1.8}",
      /* 自绘下拉 */
      ".yg-dd{display:flex;align-items:center;justify-content:space-between;gap:8px;box-sizing:border-box;width:100%;background:var(--surface2);border:1px solid var(--border,rgba(128,128,128,.22));color:var(--text);border-radius:12px;padding:9px 12px;min-height:44px;cursor:pointer;font-family:inherit}",
      ".yg-dd:hover,.yg-dd.open{border-color:var(--primary)}.yg-dd-main{flex:1;min-width:0}",
      ".yg-dd-title{font-size:13.5px;font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.yg-dd-title.placeholder{color:var(--muted);font-weight:400}",
      ".yg-dd-sub{font-size:11px;color:var(--muted);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".yg-dd-caret{font-size:13px;color:var(--text2,var(--muted));flex-shrink:0}",
      ".yg-dd-pop{position:fixed;border-radius:14px;background:var(--surface);border:1px solid var(--border,rgba(128,128,128,.25));box-shadow:0 14px 40px rgba(0,0,0,.32);flex-direction:column;overflow:hidden;font-family:inherit;max-height:310px}",
      ".yg-dd-search{padding:8px 8px 4px;flex-shrink:0}.yg-dd-search-in{padding:8px 10px;font-size:12.5px}",
      ".yg-dd-list{overflow-y:auto;padding:5px;flex:1;min-height:0;touch-action:pan-y}",
      ".yg-dd-item{display:flex;align-items:center;gap:8px;padding:9px 10px;border-radius:9px;cursor:pointer}",
      ".yg-dd-item:hover{background:var(--surface2)}.yg-dd-item.active{background:var(--primary-soft,rgba(255,80,80,.1))}",
      ".yg-dd-item-l{flex:1;min-width:0}.yg-dd-item-t{font-size:13px;color:var(--text);font-weight:600;word-break:break-word}",
      ".yg-dd-item-s{font-size:11px;color:var(--muted);margin-top:2px;word-break:break-word}",
      ".yg-dd-check{color:var(--primary);font-weight:800;min-width:16px;text-align:right}.yg-dd-tag{font-size:10px;padding:2px 6px;border-radius:6px;background:var(--surface2);color:var(--muted)}",
      ".yg-dd-empty{padding:20px 12px;text-align:center;font-size:12px;color:var(--muted)}",
      ".yg-dd-foot{padding:8px;border-top:1px solid var(--border,rgba(128,128,128,.14));display:flex;gap:6px;flex-shrink:0}",
      /* 组合输入框 */
      ".yg-combo{position:relative;display:flex;align-items:center;width:100%;box-sizing:border-box}",
      ".yg-combo-in{padding-right:36px !important}",
      ".yg-combo-arrow{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:30px;height:32px;border:none;background:transparent;color:var(--text2);cursor:pointer;font-size:14px;border-radius:8px}",
      ".yg-combo-arrow:hover{background:rgba(128,128,128,.1)}",
      /* 自绘对话框 */
      ".yg-dlg-mask{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:2147483200;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box}",
      ".yg-dlg-card{background:var(--surface);border:1px solid var(--border,rgba(128,128,128,.22));border-radius:18px;padding:18px;width:100%;max-width:450px;max-height:86vh;overflow-y:auto;box-shadow:0 20px 60px rgba(0,0,0,.42);box-sizing:border-box}",
      ".yg-dlg-title{font-size:16px;font-weight:700;margin-bottom:10px;color:var(--text)}",
      ".yg-dlg-msg{font-size:13.5px;line-height:1.65;color:var(--text2,var(--text));word-break:break-word}",
      /* 附件区 */
      ".yg-att-dropzone{border:1.5px dashed var(--border,rgba(128,128,128,.35));border-radius:14px;padding:13px 12px;text-align:center;cursor:pointer;background:var(--surface2);transition:border-color .15s,background .15s}",
      ".yg-att-dropzone:hover{border-color:var(--primary);background:var(--primary-soft,rgba(255,80,80,.06))}",
      ".yg-att-dz-icon{font-size:20px;margin-bottom:4px}.yg-att-dz-text{font-size:12.5px;font-weight:600;color:var(--text)}",
      ".yg-att-list{display:flex;flex-wrap:wrap;gap:8px;margin-top:9px}.yg-att-list:empty{margin-top:0}",
      ".yg-att-card{display:flex;align-items:center;gap:8px;background:var(--surface2);border:1px solid var(--border,rgba(128,128,128,.18));border-radius:11px;padding:6px 8px;max-width:210px;position:relative}",
      ".yg-att-thumb{width:42px;height:42px;border-radius:8px;object-fit:cover;flex-shrink:0;background:var(--surface)}",
      ".yg-att-ficon{font-size:22px;width:32px;text-align:center;flex-shrink:0}.yg-att-meta{min-width:0;flex:1}",
      ".yg-att-name{font-size:11.5px;font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:105px}",
      ".yg-att-del{width:22px;height:22px;border-radius:50%;border:none;background:rgba(128,128,128,.16);color:var(--text);cursor:pointer;font-size:14px;line-height:1;display:flex;align-items:center;justify-content:center;flex-shrink:0}",
      ".yg-att-del:hover{background:#ef5350;color:#fff}",
      ".yg-drop-host{position:relative}",
      ".yg-drop-host.yg-drag-over::after{content:'📥  松开鼠标，将图片或文件添加到任务';position:absolute;inset:0;border:2.5px dashed var(--primary);border-radius:18px;background:rgba(30,30,30,.72);color:#fff;font-size:16px;font-weight:700;display:flex;align-items:center;justify-content:center;z-index:50;pointer-events:none}",
      /* 引用任务列表与上下文详情 */
      ".yg-ref-row{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:10px;background:var(--surface2);margin-bottom:6px;cursor:pointer;border:1px solid transparent}",
      ".yg-ref-row.checked{border-color:var(--primary);background:var(--primary-soft,rgba(255,80,80,.08))}",
      ".yg-ref-cb{width:19px;height:19px;border-radius:5px;border:1.5px solid var(--muted);display:flex;align-items:center;justify-content:center;font-size:12px;color:#fff;flex-shrink:0;font-weight:800}",
      ".yg-ref-row.checked .yg-ref-cb{background:var(--primary);border-color:var(--primary)}",
      ".yg-ref-chip{display:inline-flex;align-items:center;gap:5px;background:var(--primary-soft,rgba(255,80,80,.1));color:var(--primary);font-size:11.5px;font-weight:600;padding:4px 9px;border-radius:99px;margin:3px 5px 3px 0;cursor:default}",
      ".yg-ref-chip b{cursor:pointer;font-size:13px;margin-left:2px}",
      ".yg-ctx-bar{height:9px;border-radius:99px;background:var(--surface2);overflow:hidden;margin:10px 0 12px}.yg-ctx-bar>i{display:block;height:100%;border-radius:99px}",
      ".yg-ctx-row{display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid var(--border,rgba(128,128,128,.1));font-size:12.5px;color:var(--text2,var(--text))}",
      ".yg-resume-box{background:var(--primary-soft,rgba(255,80,80,.08));border:1px solid var(--border,rgba(128,128,128,.15));border-radius:13px;padding:10px 12px;margin-bottom:13px;font-size:12px;line-height:1.65;color:var(--text)}",
      "html body .yg-ref-pick-btn{display:flex!important;align-items:center!important;gap:12px!important;width:100%!important;padding:13px 14px!important;border-radius:15px!important;background:linear-gradient(135deg,var(--primary,#5b8cff),var(--primary2,#7b61ff))!important;color:#fff!important;border:0!important;box-shadow:0 8px 20px rgba(0,0,0,.18)!important;cursor:pointer!important;text-align:left!important;transition:transform .16s,box-shadow .16s!important;touch-action:manipulation!important;user-select:none!important;font-family:inherit!important}",
      "html body .yg-ref-pick-btn:hover{transform:translateY(-1px);box-shadow:0 10px 24px rgba(0,0,0,.24)!important}",
      "html body .yg-ref-pick-btn:active{transform:scale(.985)}",
      "html body .yg-ref-pick-btn .yg-ref-pick-ico{width:40px;height:40px;border-radius:12px;background:rgba(255,255,255,.22);display:flex;align-items:center;justify-content:center;flex-shrink:0;color:#fff!important}",
      "html body .yg-ref-pick-btn .yg-ref-pick-t{color:#fff!important;-webkit-text-fill-color:#fff!important;font-size:14.5px!important;font-weight:800!important;line-height:1.3!important}",
      "html body .yg-ref-pick-btn .yg-ref-pick-s{color:rgba(255,255,255,.9)!important;-webkit-text-fill-color:rgba(255,255,255,.9)!important;font-size:11.5px!important;margin-top:4px!important;line-height:1.35!important}",
      "html body .yg-ref-pick-btn .yg-ref-pick-badge{min-width:28px;height:26px;padding:0 8px;border-radius:13px;background:rgba(255,255,255,.26);color:#fff!important;-webkit-text-fill-color:#fff!important;font-weight:800;font-size:13px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}",
      "html body .yg-ref-pick-btn .yg-ref-pick-arrow{color:#fff!important;-webkit-text-fill-color:#fff!important;font-size:22px;font-weight:700;line-height:1;flex-shrink:0}",
      "html body .yuangou-task-create{transform:none!important;background:var(--bg)!important}",
      "html body .yuangou-task-create .yg-tp-topbar{position:sticky;top:0;z-index:35;display:flex;align-items:center;gap:10px;padding:10px 14px;background:var(--surface);border-bottom:1px solid var(--line,rgba(128,128,128,.14))}",
      "html body .yuangou-task-create .yg-tp-foot{position:fixed;left:0;right:0;bottom:0;z-index:38;background:var(--surface);border-top:1px solid var(--line,rgba(128,128,128,.16));padding:10px 14px calc(10px + env(safe-area-inset-bottom,0px));box-shadow:0 -4px 18px rgba(0,0,0,.07)}",
      "html body.tablet-left-nav .yuangou-task-create .yg-tp-foot{left:92px!important}",
      "html body.yuangou-task-create .yg-tp-foot,html body .yuangou-task-create .yg-tp-foot{left:0}",
      "html body .yuangou-ai-config .yg-tp-foot{position:static!important;left:auto!important;right:auto!important;bottom:auto!important;z-index:auto!important;box-sizing:border-box;width:100%!important;max-width:820px;margin:14px auto 0;background:transparent!important;border-top:0!important;padding:6px 2px 0!important;box-shadow:none!important}",
      "html body.tablet-left-nav .yuangou-ai-config .yg-tp-foot{left:auto!important}",
      "html body .yuangou-ai-config .yg-tp-foot .yg-modal-btns{box-sizing:border-box;width:100%;margin-left:0;margin-right:0;padding-left:0;padding-right:0}",
      "html body.tablet-left-nav .yuangou-task-create .yg-tp-foot{left:92px!important}"
    ].join("\n");
    document.head.appendChild(st);
    styleInjected = true;
  }

  /* ---------- AI 多配置管理弹窗 ---------- */
  var pendingAiConfigCb = null, pendingAiConfigPreset = "";

  function openAiConfigEntry(onSaved, preset) {
    if (shouldOpenTaskPageOnAndroid()) {
      pendingAiConfigCb = typeof onSaved === "function" ? onSaved : null;
      pendingAiConfigPreset = preset || "";
      Router.push("ygAiConfig", {});
      return { close: function () {}, isPageRoute: true };
    }
    return openAiConfigSheet(onSaved, preset, {});
  }

  function openAiConfigSheet(onSaved, preset, opts) {
    opts = opts || {};
    if (!opts.pageMode && shouldOpenTaskPageOnAndroid()) return openAiConfigEntry(onSaved, preset);
    injectStyle();
    var allSaved = listConfigs();
    var initItem = null;
    if (preset && String(preset).indexOf("cfg_") === 0) initItem = getConfigByUid(preset);
    else if (preset) initItem = normItem({ provider: preset, apiKey: "" });
    if (!initItem) initItem = defaultConfig();

    var body = document.createElement("div");
    body.className = "yg-ai-box";
    body.innerHTML =
      '<div id="yg-p-edit-banner" class="yg-edit-banner" style="border-radius:12px;padding:10px 12px;margin-bottom:10px;font-size:12.5px;line-height:1.6;border:1px solid var(--border)"></div>' +
      '<div class="yg-field" style="background:var(--surface2);border-radius:14px;padding:11px 12px">' +
        '<label class="yg-label" style="margin-bottom:6px">已保存的配置（<span id="yg-p-saved-cnt">0</span> 套）<span class="yg-muted"> · 同一服务商/中转站可无限添加</span></label>' +
        '<div id="yg-p-saved-host"></div>' +
        '<div id="yg-p-saved-list" style="margin-top:10px;display:flex;flex-direction:column;gap:7px;max-height:250px;overflow-y:auto"></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' +
          '<button type="button" class="yg-btn primary sm" id="yg-p-newcfg">＋ 新增配置</button>' +
          '<button type="button" class="yg-btn soft sm" id="yg-p-clone">另存为新配置</button>' +
          '<button type="button" class="yg-btn ghost sm" id="yg-p-delcfg" style="color:#ef5350">删除当前编辑的这套</button>' +
        '</div>' +
      '</div>' +
      '<div class="yg-field"><label class="yg-label">配置备注名称 <span class="yg-muted">（选填，方便区分同一服务商的多套配置）</span></label><input id="yg-p-label" class="yg-input" placeholder="例如：中转站A-gpt4o / 中转站A-备用Key / 官方DeepSeek"></div>' +
      '<div class="yg-field"><label class="yg-label">选择大模型服务商</label><div id="yg-p-prov-host"></div></div>' +
      '<div class="yg-field"><label class="yg-label">API 地址 / 中转站地址 <span class="yg-muted" id="yg-p-url-tip"></span></label><input id="yg-p-url" class="yg-input" placeholder="https://api.xxx.com/v1 或中转站根地址（自动兼容补全 /v1）" autocapitalize="off" autocomplete="off">' +
        '<div class="yg-muted" style="font-size:11.5px;margin-top:4px;line-height:1.5">兼容填写根域名（自动尝试 /v1/models 等路径）、带 /v1 地址或完整 .../chat/completions 地址。</div></div>' +
      '<div class="yg-field"><label class="yg-label">API 密钥</label><div style="display:flex;gap:8px"><input id="yg-p-key" type="password" class="yg-input" style="flex:1" placeholder="sk-..." autocapitalize="off" autocomplete="off"><button type="button" class="yg-btn ghost" id="yg-p-eye">显示</button></div></div>' +
      '<div class="yg-field"><label class="yg-label">默认模型名称 <span class="yg-muted">（点输入框下拉选择，也可直接手输）</span></label>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><div id="yg-p-model-host" style="flex:1;min-width:180px"></div><button type="button" class="yg-btn ghost" id="yg-p-fetch">获取模型</button></div>' +
        '<div id="yg-p-quick-models" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px"></div></div>' +
      '<div class="yg-field"><label class="yg-label">默认上下文上限 <span class="yg-muted">（创建任务时会自动带入，也可在任务里单独改）</span></label>' +
        '<div style="display:flex;gap:8px;align-items:center"><input id="yg-p-ctx" class="yg-input" style="flex:1" placeholder="128000 或 128K" value="128000"></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:7px" id="yg-p-ctx-chips"><button type="button" class="yg-chip" data-c="32000">32K</button><button type="button" class="yg-chip" data-c="64000">64K</button><button type="button" class="yg-chip" data-c="128000">128K</button><button type="button" class="yg-chip" data-c="200000">200K</button><button type="button" class="yg-chip" data-c="1000000">1M</button></div></div>' +
      '<div id="yg-p-status" class="yg-status-line"></div>';

    var foot = document.createElement("div");
    foot.className = "yg-modal-btns";
    foot.style.cssText = "justify-content:space-between;flex-wrap:wrap;margin-top:10px";
    foot.innerHTML =
      '<button type="button" class="yg-btn ghost" id="yg-p-test">测试连接</button>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="yg-btn ghost" data-a="cancel">关闭</button><button type="button" class="yg-btn primary" id="yg-p-save">保存配置</button></div>' +
      '<div class="yg-muted" style="font-size:11.5px;line-height:1.6;width:100%;margin-top:2px">提示：自定义中转站填根地址（如 https://xxx.com）或 https://xxx.com/v1 与 API 密钥即可；点列表中的「编辑」可直接修改原套配置，「＋新增配置 / 另存为新配置」会保留旧配置再新增一套。</div>';

    var sh, pageClosing = false;
    var lastSavedCfg = null, hadSavedAction = false;
    function doCloseLocal() {
      if (pageClosing) return;
      pageClosing = true;
      closeAllPopups();
      if (typeof onSaved === "function" && (hadSavedAction || !lastSavedCfg)) {
        var cbNow = onSaved;
        try { cbNow(lastSavedCfg || (listConfigs()[0] || null)); } catch (_) {}
      }
      if (opts.pageMode) {
        if (typeof opts.onClose === "function") opts.onClose();
      } else {
        sh.close();
      }
    }

    if (opts.pageMode) {
      body.style.marginBottom = "12px";
      foot.style.marginTop = "0";
      foot.style.paddingBottom = "calc(8px + env(safe-area-inset-bottom, 0px))";
      opts.pageContainer.appendChild(body);
      if (opts.footerContainer) opts.footerContainer.appendChild(foot);
      sh = { close: doCloseLocal };
    } else {
      body.appendChild(foot);
      sh = sheet({ title: "AI 生成接口配置", body: body, center: true, wide: true, unanchored: true });
    }
    var q = function (s) { return body.querySelector(s) || foot.querySelector(s); };
    q("[data-a=cancel]").onclick = function () { doCloseLocal(); };

    var editingUid = initItem.uid || null;
    var curModels = (initItem.models || []).slice();
    var urlIn = q("#yg-p-url"), keyIn = q("#yg-p-key"), labelIn = q("#yg-p-label"), ctxIn = q("#yg-p-ctx"), statusEl = q("#yg-p-status");

    function setStatus(msg, type) { statusEl.className = "yg-status-line " + (type || ""); statusEl.textContent = msg || ""; }

    var selProv = createSelect({
      items: PROVIDERS.map(function (p) { return { value: p.id, label: p.name, sub: p.kind === "openai" ? "OpenAI 兼容协议" : p.kind === "gemini" ? "Google 原生接口" : "Anthropic 原生接口" }; }),
      value: initItem.provider,
      searchable: false,
      onChange: function (pid) {
        var p = providerById(pid);
        urlIn.value = p.base || "";
        q("#yg-p-url-tip").textContent = pid === "custom" ? "（必填，OpenAI 兼容接口）" : "（已预填官方地址，可改中转地址）";
        modelCombo.setItems(p.hot || []);
        if (!modelCombo.getValue() && p.model) modelCombo.setValue(p.model);
        renderQuick(p.hot || [], curModels);
      }
    });
    q("#yg-p-prov-host").appendChild(selProv.el);
    selProv.setValue(initItem.provider);

    var modelCombo = createCombo({
      items: curModels.length ? curModels : providerById(initItem.provider).hot,
      value: initItem.model || "",
      placeholder: "输入模型 ID 或点击下拉选择"
    });
    q("#yg-p-model-host").appendChild(modelCombo.el);

    var selSaved = createSelect({
      items: buildSavedItems(),
      value: initItem.uid || "",
      placeholder: "（尚未保存配置，填写下方信息后点保存）",
      onChange: function (uid) {
        var it = getConfigByUid(uid);
        if (it) fillForm(it, true);
      },
      footer: [{ label: "＋ 新建一套配置", onClick: function () { startNewDraft(); } }]
    });
    q("#yg-p-saved-host").appendChild(selSaved.el);

    function buildSavedItems() {
      return listConfigs().map(function (c) {
        var p = providerById(c.provider);
        return { value: c.uid, label: autoLabel(c), sub: p.name + " · " + (c.baseUrl || "未填地址") + " · 模型 " + (c.model || "未设") };
      });
    }
    function shortHost(u) { return String(u || "").replace(/^https?:\/\//i, "").slice(0, 34); }

    function renderEditBanner() {
      var banner = q("#yg-p-edit-banner"), saveBtn = q("#yg-p-save");
      var savedIt = editingUid ? getConfigByUid(editingUid) : null;
      if (savedIt) {
        banner.style.background = "color-mix(in srgb, var(--accent) 12%, transparent)";
        banner.style.borderColor = "var(--accent)";
        banner.style.color = "var(--text)";
        banner.textContent = "✎ 正在直接修改已保存配置「" + autoLabel(savedIt) + "」：改完后点击下方「保存修改」会更新这一套（不会重复新增）。若想保留旧配置，请点「另存为新配置」。";
        if (saveBtn) saveBtn.textContent = "保存修改";
      } else {
        banner.style.background = "var(--surface2)";
        banner.style.borderColor = "var(--border)";
        banner.style.color = "var(--text)";
        banner.textContent = "＋ 当前编辑的是「未保存的新配置」：点击下方「保存为新配置」即可新增一套独立配置；也可在下方列表点「编辑」直接修改已有的某套配置。";
        if (saveBtn) saveBtn.textContent = "保存为新配置";
      }
    }

    function renderSavedCards() {
      var hostEl = q("#yg-p-saved-list");
      if (!hostEl) return;
      var items = listConfigs();
      hostEl.innerHTML = "";
      if (!items.length) {
        hostEl.innerHTML = '<div class="yg-muted" style="font-size:12px;padding:6px 2px">暂无已保存配置，填写下方信息后点击保存即可新增第一套。</div>';
        return;
      }
      items.forEach(function (c) {
        var isCur = c.uid === editingUid;
        var p = providerById(c.provider);
        var row = document.createElement("div");
        row.style.cssText = "display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:11px;border:1px solid " + (isCur ? "var(--accent)" : "var(--border)") + ";background:" + (isCur ? "color-mix(in srgb, var(--accent) 10%, var(--surface))" : "var(--surface)") + ";flex-wrap:wrap";
        row.innerHTML =
          '<div style="flex:1;min-width:140px">' +
            '<div style="font-size:12.5px;font-weight:700;color:var(--text)"></div>' +
            '<div class="yg-muted" style="font-size:11px;margin-top:2px;word-break:break-all"></div>' +
          '</div>' +
          '<div style="display:flex;gap:5px;align-items:center;flex-shrink:0">' +
            '<button type="button" class="yg-btn ' + (isCur ? "primary" : "soft") + ' sm" data-edit-cfg="' + escH(c.uid) + '">' + (isCur ? "✓ 编辑中（点此刷新）" : "编辑") + '</button>' +
            '<button type="button" class="yg-btn ghost sm" data-use-cfg="' + escH(c.uid) + '" title="将这套设为当前选中">载入</button>' +
            '<button type="button" class="yg-btn ghost sm" data-del-cfg="' + escH(c.uid) + '" style="color:#ef5350;padding:5px 8px">删除</button>' +
          '</div>';
        row.firstElementChild.firstElementChild.textContent = autoLabel(c);
        row.firstElementChild.lastElementChild.textContent = p.name + " · " + (c.model || "未设模型") + " · " + shortHost(c.baseUrl);
        hostEl.appendChild(row);
      });
      var eb = hostEl.querySelectorAll("[data-edit-cfg]");
      for (var i = 0; i < eb.length; i++) {
        eb[i].onclick = function () {
          var uid = this.getAttribute("data-edit-cfg");
          var it = getConfigByUid(uid);
          if (!it) return;
          fillForm(it, true);
          refreshSavedList(it.uid);
          if (labelIn.scrollIntoView) labelIn.scrollIntoView({ block: "center", behavior: "smooth" });
          setStatus("已载入「" + autoLabel(it) + "」到下方表单，现在直接修改参数，点击下方「保存修改」即可更新这一套（不会新增重复配置）。", "ok");
        };
      }
      var ub = hostEl.querySelectorAll("[data-use-cfg]");
      for (var j = 0; j < ub.length; j++) {
        ub[j].onclick = function () {
          var uid = this.getAttribute("data-use-cfg");
          var it = getConfigByUid(uid);
          if (!it) return;
          fillForm(it, true);
          refreshSavedList(it.uid);
          setStatus("当前已载入配置「" + autoLabel(it) + "」（可在下方继续编辑或保存为新配置）。", "ok");
        };
      }
      var db = hostEl.querySelectorAll("[data-del-cfg]");
      for (var k = 0; k < db.length; k++) {
        db[k].onclick = function () {
          var uid = this.getAttribute("data-del-cfg");
          var it = getConfigByUid(uid);
          if (!it) return;
          ygConfirm("删除这套 AI 配置？", "确定删除「" + autoLabel(it) + "」吗？其它已保存配置不受影响。", "删除", true).then(function (ok) {
            if (!ok) return;
            deleteConfigItem(uid);
            hadSavedAction = true;
            var rest = listConfigs();
            if (editingUid === uid) {
              if (rest.length) fillForm(rest[0], true);
              else { fillForm(normItem({ provider: "deepseek" }), false); }
            }
            refreshSavedList(editingUid || (rest[0] && rest[0].uid) || "");
            setStatus("已删除该套配置，当前剩余 " + rest.length + " 套。", "muted");
          });
        };
      }
    }

    function refreshSavedList(selectUid) {
      var items = listConfigs();
      q("#yg-p-saved-cnt").textContent = String(items.length);
      selSaved.setItems(buildSavedItems(), true);
      if (selectUid !== undefined) selSaved.setValue(selectUid || "");
      renderSavedCards();
      renderEditBanner();
    }
    function fillForm(it, isSaved) {
      editingUid = (isSaved && it.uid && getConfigByUid(it.uid)) ? it.uid : (it.uid || null);
      curModels = (it.models || []).slice();
      selSaved.setValue(editingUid || "");
      selProv.setValue(it.provider);
      labelIn.value = it.label || "";
      urlIn.value = it.baseUrl || "";
      keyIn.value = it.apiKey || "";
      modelCombo.setValue(it.model || "");
      ctxIn.value = String(it.contextLimit || 128000);
      modelCombo.setItems(curModels.length ? curModels : providerById(it.provider).hot);
      q("#yg-p-url-tip").textContent = it.provider === "custom" ? "（必填，OpenAI 兼容接口）" : "（已预填官方地址，可改中转地址）";
      renderQuick(providerById(it.provider).hot || [], curModels);
      renderEditBanner();
      renderSavedCards();
      setStatus(editingUid ? ("正在直接修改已保存配置「" + autoLabel(it) + "」（点「保存修改」更新这一套，点「另存为新配置」新增一套）") : "正在编辑新配置，保存后添加到已保存列表", "muted");
    }
    function startNewDraft() {
      var curPid = selProv.getValue() || "custom";
      var p = providerById(curPid);
      editingUid = null;
      fillForm({ uid: null, provider: curPid, baseUrl: urlIn.value || p.base || "", apiKey: keyIn.value || "", model: modelCombo.getValue() || p.model || "", models: curModels, contextLimit: parseContextLimit(ctxIn.value, 128000) }, false);
      editingUid = null;
      labelIn.value = "";
      refreshSavedList("");
      setStatus("已复制当前接口参数进入「新增配置」草稿（尚未保存）：修改备注名/密钥/模型后点「保存为新配置」会新增一套独立配置，不会覆盖原配置。", "busy");
      labelIn.focus();
    }
    fillForm(initItem, !!(initItem.uid && getConfigByUid(initItem.uid)));
    refreshSavedList(editingUid || "");

    function renderQuick(hot, dynamicModels) {
      var qk = q("#yg-p-quick-models");
      var show = (hot && hot.length ? hot : (dynamicModels || []).slice(0, 10)).slice(0, 10);
      qk.innerHTML = show.map(function (m) { return '<button type="button" class="yg-chip" data-m="' + escH(m) + '">' + escH(m) + '</button>'; }).join("");
      var btns = qk.querySelectorAll(".yg-chip");
      for (var i = 0; i < btns.length; i++) btns[i].onclick = function () { modelCombo.setValue(this.getAttribute("data-m")); };
    }
    q("#yg-p-newcfg").onclick = function () { startNewDraft(); };
    q("#yg-p-ctx-chips").onclick = function (e) {
      var b = e.target.closest ? e.target.closest("[data-c]") : null;
      if (b) ctxIn.value = b.getAttribute("data-c");
    };

    q("#yg-p-eye").onclick = function () {
      var isP = keyIn.type === "password";
      keyIn.type = isP ? "text" : "password";
      this.textContent = isP ? "隐藏" : "显示";
    };
    function collect() {
      var pid = selProv.getValue();
      var p = providerById(pid);
      return {
        uid: editingUid || "",
        provider: pid,
        kind: p.kind,
        label: labelIn.value.trim(),
        baseUrl: urlIn.value.trim(),
        apiKey: keyIn.value.trim(),
        model: modelCombo.getValue(),
        models: curModels.slice(),
        contextLimit: parseContextLimit(ctxIn.value, 128000)
      };
    }
    q("#yg-p-fetch").onclick = function () {
      var cfg = collect(), btn = this;
      setStatus("正在从接口获取模型列表（自动尝试根地址与 /v1 兼容路径）…", "busy");
      btn.disabled = true;
      aiFetchModels(cfg).then(function (models) {
        curModels = models;
        modelCombo.setItems(models);
        renderQuick([], models);
        if (!modelCombo.getValue() && models.length) modelCombo.setValue(models[0]);
        setStatus("获取成功！共 " + models.length + " 个模型，已加入模型下拉列表，点模型输入框即可下拉选择。", "ok");
      }).catch(function (e) {
        setStatus("获取模型失败：" + (e.message || e) + "（你仍可手动填写模型名称后保存）", "err");
      }).then(function () { btn.disabled = false; });
    };
    q("#yg-p-test").onclick = function () {
      var cfg = collect(), btn = this;
      btn.disabled = true;
      setStatus(cfg.model ? ("正在连接 " + providerById(cfg.provider).name + " 测试模型「" + cfg.model + "」…") : "未填写模型，正在自动获取模型列表…", "busy");
      var prepare = cfg.model ? Promise.resolve(cfg) : aiFetchModels(cfg).then(function (models) {
        curModels = models;
        if (!models.length) throw new Error("接口未返回可用模型列表，请手动填写模型名称后再测试");
        cfg.model = models[0];
        modelCombo.setValue(cfg.model);
        modelCombo.setItems(models);
        renderQuick([], models);
        return cfg;
      });
      prepare.then(function (c) {
        setStatus("正在连接 " + providerById(c.provider).name + " 测试模型「" + c.model + "」…", "busy");
        return aiTestConnection(c);
      }).then(function (reply) {
        setStatus("✔ 连接成功！模型回复：" + reply, "ok");
      }).catch(function (e) {
        setStatus("✘ 连接失败：" + (e.message || e), "err");
      }).then(function () { btn.disabled = false; });
    };
    function doSave(asNew) {
      var cfg = collect();
      if (!cfg.apiKey) { setStatus("请填写 API 密钥", "err"); return; }
      if (!cfg.baseUrl) { setStatus("请填写 API 地址", "err"); return; }
      if (!cfg.model) { setStatus("请填写或选择一个模型名称（可点「获取模型」）", "err"); return; }
      var isUpdate = !asNew && !!(editingUid && getConfigByUid(editingUid));
      var saved = saveConfigItem(cfg, asNew || !isUpdate);
      editingUid = saved.uid;
      lastSavedCfg = saved;
      hadSavedAction = true;
      refreshSavedList(saved.uid);
      setStatus(isUpdate
        ? "✔ 已成功更新这套配置「" + autoLabel(saved) + "」（原配置已直接修改保存）。可继续点「＋新增配置」添加其它配置。"
        : "✔ 已新增一套独立配置「" + autoLabel(saved) + "」！当前共 " + listConfigs().length + " 套配置。如需改回点它下方的「编辑」。", "ok");
      if (typeof toast === "function") toast(isUpdate ? "已保存修改到原配置" : "已新增保存一套 AI 配置");
      if (onSaved) { try { onSaved(saved); } catch (_) {} }
      if (!opts.pageMode && onSaved && opts.closeOnSave !== false) {
        // 模态框下：新建任务页点「管理配置」保存后保持面板可见并刷新下拉，由用户点关闭返回，防止误触关闭导致配置页跳走
      }
    }
    q("#yg-p-save").onclick = function () { doSave(false); };
    q("#yg-p-clone").onclick = function () { doSave(true); };
    q("#yg-p-delcfg").onclick = function () {
      if (!editingUid || !getConfigByUid(editingUid)) { setStatus("当前是未保存的新配置，无需删除；直接点「关闭」即可", "muted"); return; }
      var cur = getConfigByUid(editingUid);
      ygConfirm("删除这套 AI 配置？", "确定删除「" + autoLabel(cur) + "」吗？其它已保存配置不受影响。", "删除", true).then(function (ok) {
        if (!ok) return;
        deleteConfigItem(editingUid);
        hadSavedAction = true;
        var rest = listConfigs();
        if (rest.length) {
          fillForm(rest[0], true);
          refreshSavedList(rest[0].uid);
        } else {
          editingUid = null;
          fillForm(normItem({ provider: selProv.getValue() || "deepseek" }), false);
          refreshSavedList("");
        }
        if (onSaved) { try { onSaved(null); } catch (_) {} }
      });
    };

    return {
      close: doCloseLocal,
      destroy: function () { closeAllPopups(); },
      getLastSaved: function () { return lastSavedCfg; },
      getEditingUid: function () { return editingUid; }
    };
  }

  Pages.ygAiConfig = function (root, params) {
    params = params || {};
    injectStyle();
    root.classList.add("yuangou-ai-config", "yuangou-task-create");
    var preset = pendingAiConfigPreset || params.preset || "";
    var cb = pendingAiConfigCb || null;
    pendingAiConfigCb = null;
    pendingAiConfigPreset = "";
    root.innerHTML =
      '<div class="topbar yg-tp-topbar"><button type="button" class="icon-btn yg-aip-back" aria-label="返回">' + icon("back") + '</button><span class="topbar-title">AI 生成接口配置</span><span class="sp"></span>' +
      '<button type="button" class="yg-btn soft sm yg-aip-new-top" style="margin-right:12px">＋ 新增配置</button></div>' +
      '<div class="yg-wrap" style="max-width:820px;padding:12px 12px 36px"><div class="yg-card" id="yg-aip-host" style="margin-bottom:0"></div><div class="yg-tp-foot" id="yg-aip-foot"></div></div>';

    var ctrl = openAiConfigSheet(cb, preset, {
      pageMode: true,
      pageContainer: root.querySelector("#yg-aip-host"),
      footerContainer: root.querySelector("#yg-aip-foot"),
      onClose: function () { Router.back(); }
    });
    root.querySelector(".yg-aip-back").onclick = function () {
      closeAllPopups();
      if (ctrl && ctrl.destroy) ctrl.destroy();
      // 离开时若刚保存过配置，同步一次回调刷新外层下拉
      if (cb && ctrl && ctrl.getLastSaved()) { try { cb(ctrl.getLastSaved()); } catch (_) {} cb = null; }
      Router.back();
    };
    root.querySelector(".yg-aip-new-top").onclick = function () {
      var nb = root.querySelector("#yg-p-newcfg");
      if (nb) nb.click();
      window.scrollTo(0, 0);
    };
    root.__handleBack = function () {
      try { if (typeof openPopups !== "undefined" && openPopups && openPopups.length) { closeAllPopups(); return true; } } catch (_) {}
      return false;
    };
    var clean = setInterval(function () {
      if (!root.isConnected) {
        clearInterval(clean);
        if (cb && ctrl && ctrl.getLastSaved()) { try { cb(ctrl.getLastSaved()); } catch (_) {} cb = null; }
      }
    }, 800);
  };

  /* ---------- 引用任务多选弹窗（全自绘） ---------- */
  function openRefPicker(selectedIds, onDone) {
    var box = document.createElement("div");
    box.innerHTML =
      '<input class="yg-input yg-ref-kw" placeholder="搜索任务名称或网站…" style="margin-bottom:8px">' +
      '<div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap"><button type="button" class="yg-btn soft sm yg-ref-all">全选（引用全部任务）</button><button type="button" class="yg-btn ghost sm yg-ref-none">清空选择</button><span class="yg-muted yg-ref-count" style="align-self:center"></span></div>' +
      '<div class="yg-ref-list" style="max-height:42vh;overflow-y:auto"></div>';
    var listEl = box.querySelector(".yg-ref-list"), kwIn = box.querySelector(".yg-ref-kw"), cntEl = box.querySelector(".yg-ref-count");
    var checked = {};
    (selectedIds || []).forEach(function (id) { checked[id] = true; });

    function draw() {
      var kw = kwIn.value.trim().toLowerCase();
      var tasks = Engine.tasks.filter(function (t) {
        return !kw || t.title.toLowerCase().indexOf(kw) >= 0 || (t.sites || []).join(" ").toLowerCase().indexOf(kw) >= 0;
      });
      listEl.innerHTML = "";
      if (!tasks.length) { listEl.innerHTML = '<div class="yg-empty" style="padding:18px">暂无匹配的历史任务</div>'; return; }
      tasks.forEach(function (t) {
        var row = document.createElement("div");
        row.className = "yg-ref-row" + (checked[t.id] ? " checked" : "");
        row.innerHTML = '<div class="yg-ref-cb">' + (checked[t.id] ? "✓" : "") + '</div><div style="flex:1;min-width:0"><div style="font-size:13px;font-weight:600;color:var(--text)"></div><div class="yg-muted" style="font-size:11px;margin-top:2px"></div></div>';
        row.children[1].children[0].textContent = t.title;
        row.children[1].children[1].textContent = (t.kind === "plugin" ? "插件任务" : "视频源任务") + " · " + (t.sites || []).join(",") + (t.lastCodeObj ? " · 已有代码" : "");
        row.onclick = function () { if (checked[t.id]) delete checked[t.id]; else checked[t.id] = true; draw(); };
        listEl.appendChild(row);
      });
      var n = Object.keys(checked).length;
      cntEl.textContent = "已选 " + n + " 个任务";
    }
    kwIn.oninput = draw;
    box.querySelector(".yg-ref-all").onclick = function () { Engine.tasks.forEach(function (t) { checked[t.id] = true; }); draw(); };
    box.querySelector(".yg-ref-none").onclick = function () { checked = {}; draw(); };
    draw();

    openYgDialog({ title: "选择要引用的任务（可多选）", bodyEl: box, okText: "确定引用", cancelText: "取消", onClose: function (ok) {
      if (!ok) return;
      onDone(Object.keys(checked).map(function (id) { return Engine.getTask(id); }).filter(Boolean).map(function (t) { return t.id; }));
    } });
  }

  /* ---------- 上下文详情弹窗 ---------- */
  function openContextDetailDialog(info) {
    var pct = Math.min(100, Math.round((info.used / info.limit) * 100));
    var color = pct < 70 ? "#1aa763" : pct < 90 ? "#e69a2e" : "#ef5350";
    var html = '<div style="font-size:13px;margin-bottom:4px">当前设置的上下文上限：<b>' + info.limit.toLocaleString() + ' Tokens</b></div>' +
      '<div style="font-size:12.5px;margin-top:6px">预计总占用（含输出预留）：<b style="color:' + color + '">' + info.used.toLocaleString() + '</b> Tokens（约 ' + pct + '%）</div>' +
      '<div class="yg-ctx-bar"><i style="width:' + Math.max(2, pct) + '%;background:' + color + '"></i></div>' +
      info.items.map(function (it) { return '<div class="yg-ctx-row"><span>' + escH(it.label) + '</span><b>' + it.tokens.toLocaleString() + '</b></div>'; }).join("") +
      '<div class="yg-muted" style="font-size:11.5px;margin-top:10px;line-height:1.6">' + (pct > 90 ? '⚠ 上下文占用偏高：引擎在发送时会自动压缩网站样本与引用片段长度，优先保证不超上下文上限。' : '✔ 上下文空间充足。引擎会按此上限自动分配网站样本和引用任务内容的截断长度。') + '</div>';
    openYgDialog({ title: "上下文占用与上限详情", html: html, okText: "知道了", cancelText: null });
  }

  /* ---------- 创建任务 / 继续写与修复 共用弹窗 ---------- */
  function openTaskFormSheet(opts) {
    opts = opts || {};
    injectStyle();
    var resume = opts.resumeTask || null;
    var defaultKind = resume ? resume.kind : (opts.kind === "plugin" ? "plugin" : "vs");
    var curKind = defaultKind;

    var baseCfg = resume ? resolveTaskCfg(resume) : defaultConfig();
    var initModel = resume ? (resume.model || baseCfg.model || "") : (baseCfg.model || "");
    var initReasoning = resume ? (resume.reasoning || "high") : "high";
    var initCtx = resume ? (resume.contextLimit || baseCfg.contextLimit || 128000) : (baseCfg.contextLimit || 128000);
    var initRefIds = (opts.prefillRefIds || []).slice();
    var refMode = "reference";
    var curReasoning = initReasoning;

    // 附件初始数据：续写时带出该任务内存中已有的图片
    var initAtts = [];
    if (resume) {
      (Engine.taskImages[resume.id] || []).forEach(function (im) { initAtts.push(im); });
      (resume.filesData || []).forEach(function (f) { initAtts.push(Object.assign({ kind: "file" }, f)); });
    }

    var body = document.createElement("div");
    body.className = "yg-task-form";
    var sitesInit = resume ? (resume.sites || []).join("\n") : (opts.site || "");
    body.innerHTML =
      (resume ? '<div class="yg-resume-box"><b>在原任务成果上继续：</b>模块 ' + escH((resume.finalManifest && resume.finalManifest.name) || (resume.lastManifest && resume.lastManifest.name) || "（尚未生成）") +
        (resume.moduleId && !resume.officialModuleId ? "（临时ID）" : "") + (resume.officialModuleId ? "（ID: " + escH(resume.officialModuleId) + "）" : "") +
        '<br>已生成代码：' + (resume.lastCodeObj && resume.lastCodeObj.main ? (resume.lastCodeObj.main.length / 1024).toFixed(1) + " KB" : "暂无") +
        '<br><span class="yg-muted">提交后 AI 会在现有代码基础上按你的新要求修改，不会从零重写；任务状态将重新进入后台队列。</span></div>' : '') +
      '<div class="yg-field"><label class="yg-label">任务类型</label><div class="yg-seg" id="yg-c-kind">' +
        '<button type="button" class="yg-seg-btn' + (curKind !== "plugin" ? " active" : "") + '" data-k="vs">视频源任务</button>' +
        '<button type="button" class="yg-seg-btn' + (curKind === "plugin" ? " active" : "") + '" data-k="plugin">插件任务</button></div>' +
        '<div class="yg-muted" id="yg-c-kind-desc" style="margin-top:6px;font-size:12px;line-height:1.6"></div></div>' +
      '<div class="yg-field"><label class="yg-label">任务名称（可选）</label><input id="yg-c-title" class="yg-input" placeholder="例如：某某影视源 / 某某漫画插件" value="' + escH(resume ? resume.title : "") + '"></div>' +
      '<div class="yg-field"><label class="yg-label">目标网站地址（支持添加单个或多个，每行一个或逗号分隔）</label><textarea id="yg-c-sites" class="yg-input" rows="3" placeholder="https://www.example1.com&#10;https://www.example2.com">' + escH(sitesInit) + '</textarea></div>' +
      '<div class="yg-field" id="yg-c-merge-field" style="border:1.5px solid var(--border,rgba(128,128,128,.22));border-radius:14px;padding:11px 12px;background:var(--surface2)">' +
        '<label class="yg-label" style="display:flex;align-items:center;justify-content:space-between"><span>多网站生成方式 <span class="yg-muted" style="font-weight:400">（填写多个网站时生效）</span></span><span id="yg-c-site-cnt" style="font-size:12px;color:var(--primary);font-weight:700"></span></label>' +
        '<div class="yg-seg" id="yg-c-merge-seg" style="display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:6px">' +
          '<button type="button" class="yg-merge-btn" data-m="0" style="text-align:left;padding:10px 11px;border-radius:12px;border:2px solid transparent;cursor:pointer;background:var(--surface)"><div style="font-weight:800;font-size:13px">分别生成 <span style="font-size:10.5px;padding:1px 6px;border-radius:6px;background:rgba(22,163,74,.14);color:#16a34a;margin-left:3px">推荐</span></div><div class="yg-muted" style="font-size:11.5px;margin-top:4px;line-height:1.45">每个网站独立生成一个' + (curKind === "plugin" ? "插件" : "视频源") + '，互不串站</div></button>' +
          '<button type="button" class="yg-merge-btn" data-m="1" style="text-align:left;padding:10px 11px;border-radius:12px;border:2px solid transparent;cursor:pointer;background:var(--surface)"><div style="font-weight:800;font-size:13px">合并为一个</div><div class="yg-muted" style="font-size:11.5px;margin-top:4px;line-height:1.45">多个网站合并进同一个' + (curKind === "plugin" ? "插件" : "视频源") + '里</div></button>' +
        '</div><div class="yg-muted" id="yg-c-merge-tip" style="font-size:11.5px;margin-top:8px;line-height:1.5"></div></div>' +
      '<div class="yg-field" id="yg-c-ui-field" style="display:none;border:1.5px solid var(--border,rgba(128,128,128,.22));border-radius:14px;padding:11px 12px;background:var(--surface2);margin-top:10px">' +
        '<label class="yg-label" style="display:flex;align-items:center;justify-content:space-between"><span>插件自定义 UI 布局</span><span style="font-size:11px;color:var(--primary);font-weight:700">开启插件界面 · 定制导航与类型</span></label>' +
        '<div class="yg-seg" id="yg-c-ui-seg" style="display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:6px">' +
          '<button type="button" class="yg-ui-btn" data-u="0" style="text-align:left;padding:10px 11px;border-radius:12px;border:2px solid transparent;cursor:pointer;background:var(--surface)"><div style="font-weight:800;font-size:13px">不生成（默认首页）</div><div class="yg-muted" style="font-size:11.5px;margin-top:4px;line-height:1.45">使用软件原生首页与分类布局</div></button>' +
          '<button type="button" class="yg-ui-btn" data-u="1" style="text-align:left;padding:10px 11px;border-radius:12px;border:2px solid transparent;cursor:pointer;background:var(--surface)"><div style="font-weight:800;font-size:13px">生成插件 UI 布局</div><div class="yg-muted" style="font-size:11.5px;margin-top:4px;line-height:1.45">电脑/手机各自专属布局、定制导航标题、自动识别插件类型标签</div></button>' +
        '</div><div class="yg-muted" style="font-size:11.5px;margin-top:8px;line-height:1.5">开启后插件将携带自己的 UI 界面应用到软件首页和分类页；视频/小说/漫画/音乐详情自动使用软件原生页面，并加入完整自定义 UI 实测门禁。</div></div>' +
      '<div class="yg-field"><label class="yg-label">基础描述 / 需求内容</label><textarea id="yg-c-req" class="yg-input" rows="3" placeholder="默认抓取网站的标签页、分类筛选、列表、搜索、详情页、播放/阅读线路与链接；如有登录或图形/拼图验证码也会尝试处理。">' + escH(resume ? (resume.requirement || "") : "") + '</textarea></div>' +
      (resume ? '<div class="yg-field" style="background:var(--primary-soft,rgba(255,80,80,.06));padding:11px;border-radius:12px"><label class="yg-label" style="color:var(--primary)">本次继续写 / 修改 / 修复要求 <span class="yg-muted">（重点告诉 AI 这次要做什么，可直接粘贴报错截图）</span></label><textarea id="yg-c-note" class="yg-input" rows="3" placeholder="例如：新增「动漫」分类和年份筛选；第 3 集播放解析为空请修复；网站结构已改版请重新适配…"></textarea></div>' : '') +
      '<div class="yg-field"><label class="yg-label">图片与本地文件附件 <span class="yg-muted">（选填，支持粘贴 / 拖拽 / 多选）</span></label><div id="yg-c-att-host"></div></div>' +
      '<div class="yg-field"><label class="yg-label">Cookie / 会员凭证（需要登录的网站可填写，留空按游客抓取）</label><input id="yg-c-cookie" class="yg-input" placeholder="key=value; key2=value2（可留空）" autocapitalize="off" value="' + escH(resume ? (resume.cookie || "") : "") + '"></div>' +
      '<div class="yg-field"><label class="yg-label">选择 AI 配置</label><div style="display:flex;gap:8px;align-items:flex-start"><div id="yg-c-cfg-host" style="flex:1;min-width:0"></div><button type="button" class="yg-btn ghost" id="yg-c-ai-cfg" style="flex-shrink:0">AI 配置</button></div><div id="yg-c-model-hint" class="yg-muted" style="margin-top:6px;font-size:12px"></div></div>' +
      '<div class="yg-field"><label class="yg-label">选择本次使用的模型 <span class="yg-muted">（点输入框下拉选择，或直接输入模型名）</span></label><div id="yg-c-model-host"></div></div>' +
      '<div class="yg-field"><label class="yg-label">推理强度</label><div class="yg-seg" id="yg-c-reasoning">' +
        '<button type="button" class="yg-seg-btn" data-r="low">低（快速省 Token）</button>' +
        '<button type="button" class="yg-seg-btn" data-r="high">高（均衡推荐）</button>' +
        '<button type="button" class="yg-seg-btn" data-r="max">最高（深度推理）</button></div></div>' +
      '<div class="yg-field"><label class="yg-label">上下文上限</label><div style="display:flex;gap:8px;align-items:stretch"><div id="yg-c-ctx-host" style="flex:1;min-width:0"></div><button type="button" class="yg-btn ghost" id="yg-c-ctx-view" style="flex-shrink:0">查看上下文</button></div></div>' +
      '<div class="yg-field" style="border:1px solid var(--border,rgba(128,128,128,.18));border-radius:14px;padding:11px 12px;background:var(--surface2)">' +
        '<label class="yg-label">引用已有任务 <span class="yg-muted">（可选：可引用单个或多个，也可全选引用全部任务）</span></label>' +
        '<button type="button" class="yg-ref-pick-btn" id="yg-c-ref-pick"><span class="yg-ref-pick-ico"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 12a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M15 12a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/></svg></span><span style="flex:1;min-width:0"><div class="yg-ref-pick-t">选择引用任务</div><div class="yg-ref-pick-s">引用全部或指定历史任务，基于已有成果继续或借鉴规则</div></span><span class="yg-ref-pick-badge" id="yg-c-ref-badge">+</span><span class="yg-ref-pick-arrow">›</span></button>' +
        '<div class="yg-muted" id="yg-c-ref-cnt" style="font-size:11.5px;margin-bottom:8px">未引用任务（点击上方卡片选择）</div>' +
        '<div id="yg-c-ref-chips" style="margin-bottom:8px"></div>' +
        '<div class="yg-muted" style="font-size:11.5px;margin-bottom:6px">引用方式：</div>' +
        '<div class="yg-seg" id="yg-c-ref-mode">' +
          '<button type="button" class="yg-seg-btn" data-m="reference">仅引用作参考（独立执行当前需求）</button>' +
          '<button type="button" class="yg-seg-btn" data-m="continue">基于所选任务内容继续（在其成果上继续写）</button></div>' +
      '</div>' +
      '<div class="yg-warn-banner"><b>重要提醒：任务将在后台持续执行，执行期间请勿退出/关闭软件！</b><br>软件关闭会直接终止正在进行的 AI 生成与测试。创建任务后你可以自由离开源构工坊，去其他页面观看视频、漫画、小说、音乐，都不会影响任务运行；点击「终止任务」可随时立即中止任务。</div>' +
      '<div class="yg-modal-btns"><button type="button" class="yg-btn ghost" data-a="cancel">取消</button><button type="button" class="yg-btn primary" id="yg-c-submit">' + (resume ? "提交并继续后台执行" : "创建并后台执行") + '</button></div>';

    var titleStr = resume ? ("继续写 / 修复 · " + resume.title.slice(0, 14)) : "创建源构任务";
    var sh = null;
    if (opts.pageMode) {
      opts.pageContainer.innerHTML = "";
      opts.pageContainer.appendChild(body);
      body.style.padding = "0";
      var mb = body.querySelector(".yg-modal-btns");
      if (mb && opts.footerContainer) {
        opts.footerContainer.innerHTML = "";
        mb.style.margin = "0"; mb.style.width = "100%"; mb.style.maxWidth = "820px";
        mb.style.display = "flex"; mb.style.gap = "10px";
        mb.querySelectorAll(".yg-btn").forEach(function (b) {
          if (b.id === "yg-c-submit") { b.style.flex = "1"; b.style.padding = "12px 14px"; b.style.fontSize = "14.5px"; }
          else { b.style.padding = "12px 16px"; }
        });
        opts.footerContainer.appendChild(mb);
      }
      sh = { close: function () { closeAllPopups(); if (opts.onClose) opts.onClose(); } };
    } else {
      sh = sheet({ title: titleStr, body: body, center: true, wide: true, unanchored: true });
    }
    var q = function (s) { return body.querySelector(s) || (opts.pageMode && opts.footerContainer ? opts.footerContainer.querySelector(s) : null); };

    // 类型按钮
    function syncKindDesc() {
      if (resume) {
        var kb = q("#yg-c-kind").querySelectorAll(".yg-seg-btn");
        kb.forEach(function (b) { b.style.opacity = b.getAttribute("data-k") === curKind ? "1" : ".4"; });
      }
      var btns = q("#yg-c-kind").querySelectorAll(".yg-seg-btn");
      for (var i = 0; i < btns.length; i++) btns[i].classList.toggle("active", btns[i].getAttribute("data-k") === curKind);
      q("#yg-c-kind-desc").textContent = curKind === "vs"
        ? "智能整理标签页、分类筛选、列表、搜索、详情、多播放线路与播放地址，支持登录与图形/拼图验证码处理；完成后自动测试并导入到视频源列表。"
        : "智能抓取标签页面、分类筛选、搜索、详情、线路（如有）及观看/阅读链接，公网直连目标网站不依赖固定本地端口，自动导入插件中心。";
      syncUiField();
    }
    var curCustomUi = !!(resume && resume.customUi);
    function syncUiField() {
      var fld = q("#yg-c-ui-field");
      if (!fld) return;
      fld.style.display = curKind === "plugin" ? "" : "none";
      var btns = fld.querySelectorAll(".yg-ui-btn");
      btns.forEach(function (b) {
        var on = (b.getAttribute("data-u") === "1") === curCustomUi;
        b.style.borderColor = on ? "var(--primary)" : "transparent";
        b.style.background = on ? "rgba(79,124,255,.10)" : "var(--surface)";
      });
    }
    q("#yg-c-kind").onclick = function (e) {
      if (resume) return; // 续写任务类型固定不可改
      var b = e.target.closest ? e.target.closest("[data-k]") : null;
      if (!b) return;
      curKind = b.getAttribute("data-k"); syncKindDesc();
    };
    var uiSeg = q("#yg-c-ui-seg");
    if (uiSeg) uiSeg.onclick = function (e) {
      var ub = e.target.closest ? e.target.closest("[data-u]") : null;
      if (!ub) return;
      curCustomUi = ub.getAttribute("data-u") === "1";
      syncUiField();
    };
    syncKindDesc();

    // 附件组件 + 粘贴拖拽
    var attWidget = buildAttachmentWidget(initAtts);
    q("#yg-c-att-host").appendChild(attWidget.el);
    bindPasteAndDrag(body, attWidget);

    // AI 配置与模型选择
    var modelCombo = createCombo({ items: [], value: initModel, placeholder: "输入模型名或下拉选择" });
    q("#yg-c-model-host").appendChild(modelCombo.el);

    function configOptions() {
      return listConfigs().map(function (c) {
        var p = providerById(c.provider);
        return { value: c.uid, label: autoLabel(c), sub: p.name + " · " + (c.model || "") + " · " + (c.baseUrl || "") };
      });
    }
    function refreshModelListForCfg(cfg) {
      var p = providerById(cfg.provider);
      var arr = (cfg.models && cfg.models.length ? cfg.models : []).concat(p.hot || []);
      var uniq = [], seen = {};
      arr.concat(cfg.model ? [cfg.model] : []).forEach(function (m) { if (m && !seen[m]) { seen[m] = true; uniq.push(m); } });
      modelCombo.setItems(uniq);
      q("#yg-c-model-hint").innerHTML = (cfg.apiKey && cfg.baseUrl)
        ? ('接口地址：' + escH(cfg.baseUrl) + ' · 已缓存 ' + uniq.length + ' 个可选模型')
        : '<span style="color:#e69a2e">该套配置还未填完整 API 地址/密钥，请点击右侧「AI 配置」完善后保存</span>';
    }
    var selCfg = createSelect({
      items: configOptions(),
      value: baseCfg.uid || "",
      placeholder: "请选择一套已保存的 AI 配置",
      searchable: listConfigs().length > 6,
      onChange: function (uid) {
        var c = getConfigByUid(uid);
        if (c) {
          modelCombo.setValue(c.model || "");
          ctxCombo.setValue(String(c.contextLimit || 128000));
          refreshModelListForCfg(c);
        }
      },
      footer: [{ label: "＋ 新增 / 管理配置", onClick: function () { openAiConfigEntry(function (saved) { refreshCfgSelect(saved ? saved.uid : undefined); }, selCfg.getValue()); } }]
    });
    q("#yg-c-cfg-host").appendChild(selCfg.el);
    selCfg.setValue(baseCfg.uid || "");
    refreshModelListForCfg(baseCfg);

    function refreshCfgSelect(preferUid) {
      selCfg.setItems(configOptions(), true);
      var target = preferUid || selCfg.getValue() || (listConfigs()[0] && listConfigs()[0].uid) || "";
      selCfg.setValue(target);
      var c = getConfigByUid(target);
      if (c) refreshModelListForCfg(c);
    }
    q("#yg-c-ai-cfg").onclick = function () {
      var curSel = selCfg.getValue();
      openAiConfigEntry(function (saved) { refreshCfgSelect(saved ? saved.uid : curSel); }, curSel);
    };

    // 推理强度分段按钮
    function drawReasoning() {
      var btns = q("#yg-c-reasoning").querySelectorAll("[data-r]");
      for (var i = 0; i < btns.length; i++) btns[i].classList.toggle("active", btns[i].getAttribute("data-r") === curReasoning);
    }
    q("#yg-c-reasoning").onclick = function (e) {
      var b = e.target.closest ? e.target.closest("[data-r]") : null;
      if (!b) return;
      curReasoning = b.getAttribute("data-r"); drawReasoning();
    };
    drawReasoning();

    // 上下文上限选择
    var ctxCombo = createCombo({
      items: [
        { value: "32000", label: "32K（32000，轻量任务）" },
        { value: "64000", label: "64K（64000）" },
        { value: "128000", label: "128K（128000，常用推荐）" },
        { value: "200000", label: "200K（200000）" },
        { value: "256000", label: "256K（256000）" },
        { value: "1000000", label: "1M（1000000，超长上下文）" }
      ],
      value: String(initCtx),
      placeholder: "如 128K 或 128000"
    });
    q("#yg-c-ctx-host").appendChild(ctxCombo.el);
    ctxCombo.setValue(String(initCtx));
    q("#yg-c-ctx-view").onclick = function () {
      var ctxLim = parseContextLimit(ctxCombo.getValue(), 128000);
      var refChars = 0;
      selectedRefIds.forEach(function (id) {
        var rt = Engine.getTask(id);
        if (rt && rt.lastCodeObj) refChars += refMode === "continue" ? rt.lastCodeObj.main.length : Math.min(6000, rt.lastCodeObj.main.length);
      });
      var fileTextLen = 0;
      attWidget.list.forEach(function (a) { if (a.kind === "file") fileTextLen += (a.text || "").length; });
      var imgs = attWidget.list.filter(function (a) { return a.kind === "image"; }).length;
      var info = estimateContextBreakdown(curKind, q("#yg-c-req").value + (resume ? q("#yg-c-note").value : ""), q("#yg-c-sites").value, ctxLim, {
        codeChars: resume && resume.lastCodeObj ? resume.lastCodeObj.main.length : 0,
        refChars: refChars,
        imageCount: imgs,
        filesText: new Array(fileTextLen + 1).join("a")
      });
      openContextDetailDialog(info);
    };

    // 引用任务选择
    var selectedRefIds = initRefIds.filter(function (id) { return Engine.getTask(id); });
    function drawRefSelection() {
      var valid = selectedRefIds.map(function (id) { return Engine.getTask(id); }).filter(Boolean);
      selectedRefIds = valid.map(function (t) { return t.id; });
      q("#yg-c-ref-cnt").textContent = valid.length ? ("已选 " + valid.length + " 个任务") : "未引用任务（点击上方卡片选择）";
      var rb = q("#yg-c-ref-badge"); if (rb) rb.textContent = valid.length ? String(valid.length) : "+";
      var chipsHost = q("#yg-c-ref-chips");
      chipsHost.innerHTML = "";
      valid.forEach(function (rt) {
        var chip = document.createElement("span");
        chip.className = "yg-ref-chip";
        chip.innerHTML = '<span></span><b>×</b>';
        chip.querySelector("span").textContent = rt.title.slice(0, 14);
        chip.querySelector("b").onclick = function () {
          selectedRefIds = selectedRefIds.filter(function (x) { return x !== rt.id; });
          drawRefSelection();
        };
        chipsHost.appendChild(chip);
      });
      var mb = q("#yg-c-ref-mode").querySelectorAll("[data-m]");
      for (var i = 0; i < mb.length; i++) mb[i].classList.toggle("active", mb[i].getAttribute("data-m") === refMode);
    }
    q("#yg-c-ref-pick").onclick = function () { openRefPicker(selectedRefIds, function (ids) { selectedRefIds = ids; drawRefSelection(); }); };
    q("#yg-c-ref-mode").onclick = function (e) {
      var b = e.target.closest ? e.target.closest("[data-m]") : null;
      if (!b) return;
      refMode = b.getAttribute("data-m"); drawRefSelection();
    };
    drawRefSelection();

    var curMergeSites = resume && resume.mergeSites === true;
    function refreshMergeUI() {
      var raw = (q("#yg-c-sites") && q("#yg-c-sites").value) || "";
      var cnt = 0, seenS = {};
      raw.split(/[\n,，;；\s]+/).forEach(function (s) { s = s.trim(); if (!s) return; var u = normalizeSiteUrl(s) || s; if (!seenS[u]) { seenS[u] = true; cnt++; } });
      if (cnt < 1) cnt = 0;
      var kb = q("#yg-c-merge-seg") ? q("#yg-c-merge-seg").querySelectorAll(".yg-merge-btn") : [];
      kb.forEach(function (b) {
        var on = (b.getAttribute("data-m") === "1") === curMergeSites;
        b.style.borderColor = on ? "var(--primary)" : "var(--border,rgba(128,128,128,.22))";
        b.style.background = on ? "var(--primary-soft, rgba(255,80,80,.09))" : "var(--surface)";
        b.style.boxShadow = on ? "0 4px 12px rgba(0,0,0,.06)" : "none";
      });
      var cntEl = q("#yg-c-site-cnt");
      if (cntEl) cntEl.textContent = cnt > 0 ? "已识别 " + cnt + " 个网站" : "";
      var tipEl = q("#yg-c-merge-tip");
      if (tipEl) {
        var kindTxt = curKind === "plugin" ? "插件" : "视频源";
        if (cnt > 1) tipEl.textContent = curMergeSites ? ("当前选择：将把这 " + cnt + " 个网站合并进同一个" + kindTxt + "（各站内容合到一个源里切换浏览）。") : ("当前选择：将分别为这 " + cnt + " 个网站独立生成 " + cnt + " 个" + kindTxt + "（推荐，避免串站或单站详情异常互相影响）。");
        else if (cnt === 1) tipEl.textContent = "当前只有 1 个网站，将直接生成 1 个独立的" + kindTxt + "。";
        else tipEl.textContent = "填写多个网站地址时，默认每个网站分别生成一个独立" + kindTxt + "，也可切换为「合并为一个」。";
      }
    }
    if (q("#yg-c-merge-seg")) {
      q("#yg-c-merge-seg").querySelectorAll(".yg-merge-btn").forEach(function (b) {
        b.onclick = function () { curMergeSites = b.getAttribute("data-m") === "1"; refreshMergeUI(); };
      });
      q("#yg-c-sites").addEventListener("input", refreshMergeUI);
      refreshMergeUI();
    }

    q("[data-a=cancel]").onclick = function () { closeAllPopups(); sh.close(); };
    q("#yg-c-submit").onclick = function () {
      var rawSites = q("#yg-c-sites").value || "";
      var parts = rawSites.split(/[\n,，;；\s]+/).map(function (s) { return s.trim(); }).filter(Boolean);
      var sites = [], seen = {};
      parts.forEach(function (s) { var u = normalizeSiteUrl(s); if (u && !seen[u]) { seen[u] = true; sites.push(u); } });
      if (!sites.length) { toast("请至少填写一个目标网站地址"); return; }
      var chosenCfgUid = selCfg.getValue();
      var cfgObj = getConfigByUid(chosenCfgUid) || baseCfg;
      if (!cfgObj || !cfgObj.apiKey || !cfgObj.baseUrl) {
        toast("请先完成 AI API 配置");
        openAiConfigEntry(function () { refreshCfgSelect(chosenCfgUid); }, chosenCfgUid);
        return;
      }
      var mdl = modelCombo.getValue();
      if (!mdl) { toast("请选择或输入一个模型名称"); return; }
      var ctxLim = parseContextLimit(ctxCombo.getValue(), 128000);
      var imgs = [], files = [];
      attWidget.list.forEach(function (a) { if (a.kind === "image") imgs.push(a); else files.push({ name: a.name, text: a.text, size: a.size }); });
      var refsPayload = selectedRefIds.map(function (id) { return { id: id, mode: refMode }; });

      closeAllPopups();
      if (resume) {
        Engine.continueTask(resume.id, {
          title: q("#yg-c-title").value,
          sites: sites,
          requirement: q("#yg-c-req").value,
          note: q("#yg-c-note") ? q("#yg-c-note").value : "",
          cookie: q("#yg-c-cookie").value.trim(),
          cfgUid: chosenCfgUid,
          model: mdl,
          reasoning: curReasoning,
          contextLimit: ctxLim,
          images: imgs,
          files: files,
          refTasks: refsPayload,
          mergeSites: curMergeSites,
          customUi: curKind === "plugin" && curCustomUi
        });
        sh.close();
        toast("已提交继续任务，正在后台执行！请勿关闭软件");
      } else {
        Engine.createTask({
          kind: curKind,
          title: q("#yg-c-title").value,
          sites: sites,
          requirement: q("#yg-c-req").value,
          cookie: q("#yg-c-cookie").value.trim(),
          cfgUid: chosenCfgUid,
          model: mdl,
          reasoning: curReasoning,
          contextLimit: ctxLim,
          images: imgs,
          files: files,
          refTasks: refsPayload,
          mergeSites: curMergeSites,
          customUi: curKind === "plugin" && curCustomUi
        });
        sh.close();
        toast(curMergeSites || sites.length <= 1 ? "任务已创建，正在后台执行！请勿关闭软件" : ("任务已创建，将分别为 " + sites.length + " 个网站生成独立模块，正在后台执行！"));
      }
      if (!document.querySelector("#yg-task-list-host")) uiFilter = "active";
      lastListTaskSig = "";
      renderTaskListOnly();
    };
    return sh;
  }

  function openCreateTaskSheet(defaultKind, defaultSite) {
    return openTaskFormSheet({ kind: defaultKind, site: defaultSite });
  }
  function shouldOpenTaskPageOnAndroid() {
    return !!((window.App && App.platform === "android") || window.__ygForceAndroid || /Android/i.test(navigator.userAgent || ""));
  }
  function openNewTaskForm(kind, site) {
    if (shouldOpenTaskPageOnAndroid() && window.Router) {
      Router.push("yuanGouCreate", { kind: kind || "vs", site: site || "" });
      return null;
    }
    return openCreateTaskSheet(kind, site);
  }
  function openResumeTaskForm(task) {
    if (!task) return null;
    closeAllPopups();
    if (shouldOpenTaskPageOnAndroid() && window.Router) {
      Router.push("yuanGouCreate", { resumeId: task.id });
      return null;
    }
    return openTaskFormSheet({ resumeTask: task });
  }

  /* ---------- 主页面任务列表（手风琴互斥展开） ---------- */
  var uiFilter = "active";
  var lastListTaskSig = "";

  function statusBadgeClass(t) {
    if (t.status === "running" || t.status === "queued") return "yg-badge run";
    if (t.status === "done") return "yg-badge ok";
    if (t.status === "warning") return "yg-badge ok";
    if (t.status === "error") return "yg-badge err";
    return "yg-badge idle";
  }
  function statusBadgeText(t) {
    if (t.status === "queued") return "排队中";
    if (t.status === "running") return "执行中";
    if (t.status === "done") return "已完成";
    if (t.status === "warning") return "已导入·部分提示";
    if (t.status === "error") return "执行失败";
    return "已终止 / 暂停";
  }

  function applyExpandDomState() {
    var hostEl = document.querySelector("#yg-task-list-host");
    if (!hostEl || !hostEl.isConnected) return;
    var cards = hostEl.querySelectorAll(".yg-task");
    for (var i = 0; i < cards.length; i++) {
      var tid = cards[i].getAttribute("data-tid");
      var isExp = (Engine.expandedTaskId !== null && tid === String(Engine.expandedTaskId));
      var br = cards[i].querySelector(".yg-exec-brief"), fu = cards[i].querySelector(".yg-exec-full"), ar = cards[i].querySelector(".yg-exec-arrow");
      if (br) br.style.display = isExp ? "none" : "block";
      if (fu) fu.style.display = isExp ? "block" : "none";
      if (ar) ar.textContent = isExp ? "收起 ▴" : "展开 ▾";
      if (isExp) {
        var logEl = fu && fu.querySelector(".yg-logs");
        if (logEl) logEl.scrollTop = logEl.scrollHeight;
      }
    }
  }
  function computeListSig(nodeList) {
    var arr = [];
    for (var i = 0; i < nodeList.length; i++) arr.push(nodeList[i].getAttribute("data-tid"));
    return arr.join("|") + "#exp=" + Engine.expandedTaskId + "#filter=" + uiFilter;
  }

  function renderTaskListOnly(highlightId) {
    var hostEl = document.querySelector("#yg-task-list-host");
    if (!hostEl || !hostEl.isConnected) return;
    var all = Engine.tasks;
    var list = uiFilter === "active"
      ? all.filter(function (t) { return t.status === "queued" || t.status === "running" || t.status === "interrupted" || t.status === "error"; })
      : all;
    var activeCnt = all.filter(function (t) { return t.status === "queued" || t.status === "running"; }).length;
    var tabA = document.querySelector("#yg-tab-active"), tabB = document.querySelector("#yg-tab-all");
    if (tabA) tabA.textContent = "执行中 / 待处理任务" + (activeCnt ? " (" + activeCnt + ")" : "");
    if (tabB) tabB.textContent = "全部任务 (" + all.length + ")";
    if (tabA) tabA.classList.toggle("active", uiFilter === "active");
    if (tabB) tabB.classList.toggle("active", uiFilter === "all");

    // 手风琴默认展开第一个：初始化未设置（null/undefined）或展开项不在当前列表中时，自动选第一个
    if (Engine.expandedTaskId == null || !list.some(function (t) { return String(t.id) === String(Engine.expandedTaskId); })) {
      Engine.expandedTaskId = list.length ? list[0].id : null;
    }

    var sig = list.map(function (t) {
      var lastL = (t.logs && t.logs.length) ? t.logs[t.logs.length - 1] : "";
      var tk = t.tokens || {};
      return [t.id, t.status, t.progress, t.stageText, t.logs ? t.logs.length : 0, lastL, t.errorMsg || "", uiFilter, tk.total || 0, t.aiCalls || 0, t.officialModuleId || ""].join(":");
    }).join("|") + "|EXP=" + Engine.expandedTaskId;
    if (sig === lastListTaskSig && !highlightId) return;
    lastListTaskSig = sig;

    // 记录当前各日志框滚动状态，避免日志刷新打断用户查看历史
    var prevScroll = {};
    hostEl.querySelectorAll(".yg-logs").forEach(function (lg) {
      var card = lg.closest(".yg-task");
      if (!card) return;
      prevScroll[card.getAttribute("data-tid")] = { top: lg.scrollTop, nearBottom: (lg.scrollHeight - lg.scrollTop - lg.clientHeight) < 36 };
    });

    if (!list.length) {
      hostEl.innerHTML = '<div class="yg-card yg-empty">' + (uiFilter === "active" ? '当前没有正在执行或待处理的任务。<br>点击上方「创建视频源任务」或「创建插件任务」即可开始 AI 构建。' : '还没有创建过任何任务。') + '</div>';
      hostEl.onclick = null;
      return;
    }

    hostEl.innerHTML = list.map(function (t) {
      Engine.ensureStats(t);
      var kindCls = t.kind === "plugin" ? "plugin" : "vs";
      var kindLabel = t.kind === "plugin" ? "插件任务" : "视频源任务";
      var isExp = Engine.expandedTaskId !== null && String(t.id) === String(Engine.expandedTaskId);
      var logsAll = t.logs || [];
      var briefLogs = logsAll.slice(-2).map(function (l) { return '<div class="yg-exec-brief-line">' + escH(l) + '</div>'; }).join("") || '<div class="yg-exec-brief-line">等待执行信息输出…</div>';
      var fullLogs = logsAll.slice(-100).map(escH).join("\n");

      var ops = "";
      if (t.status === "running" || t.status === "queued") {
        ops += '<button type="button" class="yg-btn danger sm" data-act="stop" data-id="' + t.id + '">⏹ 终止任务</button>';
      } else {
        ops += '<button type="button" class="yg-btn primary sm" data-act="resume" data-id="' + t.id + '">继续写 / 修复</button>';
      }
      if (t.imported && t.officialModuleId) {
        ops += '<button type="button" class="yg-btn soft sm" data-act="goimport" data-id="' + t.id + '">' + (t.kind === "plugin" ? "去插件中心查看" : "去视频源查看") + '</button>';
      }
      ops += '<button type="button" class="yg-btn ghost sm" data-act="detail" data-id="' + t.id + '">详情 / 导出</button>';
      ops += '<button type="button" class="yg-btn ghost sm" data-act="del" data-id="' + t.id + '" style="color:#ef5350;margin-left:auto">删除记录</button>';

      var c = resolveTaskCfg(t);
      var tk = t.tokens || { prompt: 0, completion: 0, total: 0 };
      var estTip = tk.estimated ? "（含估算）" : "（接口实测统计）";
      var fullPanel =
        '<div class="yg-stat-grid">' +
          '<div class="yg-stat-cell">模型配置<b>' + escH(autoLabel(c).slice(0, 34)) + '</b></div>' +
          '<div class="yg-stat-cell">使用模型<b>' + escH(t.model || c.model || "-") + '</b></div>' +
          '<div class="yg-stat-cell">推理强度<b>' + escH(reasoningLabel(t.reasoning || "high")) + '</b></div>' +
          '<div class="yg-stat-cell">上下文上限<b>' + (t.contextLimit || 128000).toLocaleString() + '</b></div>' +
          '<div class="yg-stat-cell">累计 Token ' + (tk.estimated ? "(约)" : "") + '<b>' + (tk.total || 0).toLocaleString() + '</b>入 ' + (tk.prompt || 0).toLocaleString() + ' / 出 ' + (tk.completion || 0).toLocaleString() + '</div>' +
          '<div class="yg-stat-cell">累计用时 / AI 调用<b>' + fmtDur(Engine.currentElapsed(t)) + ' · ' + (t.aiCalls || 0) + ' 次</b></div>' +
        '</div>' +
        '<div class="yg-muted" style="font-size:11px;margin-bottom:7px">' +
          '网站：' + escH((t.sites || []).join(" 、")) +
          (t.moduleId ? '<br>模块 ID：' + escH(t.moduleId) : '') +
          (t.refTasks && t.refTasks.length ? ' · 引用任务 ' + t.refTasks.length + ' 个' : '') +
          (t.imageCount ? ' · 图片附件 ' + t.imageCount + ' 张' : '') +
          '<br>Token 数据' + estTip + '；用时统计包含历史每次执行的累计耗时。' +
        '</div>' +
        '<div class="yg-muted" style="font-size:11.5px;font-weight:700;margin-bottom:4px">执行日志（最近 ' + Math.min(100, logsAll.length) + ' 条 / 共 ' + logsAll.length + ' 条）：</div>' +
        '<div class="yg-logs">' + (fullLogs || '等待日志输出…') + '</div>';

      return '<div class="yg-task" data-tid="' + t.id + '">' +
        '<div class="yg-task-head"><div style="flex:1;min-width:180px"><span class="yg-badge ' + kindCls + '">' + kindLabel + '</span> <span class="yg-task-title">' + escH(t.title) + '</span></div>' +
          '<div style="display:flex;gap:6px;align-items:center"><span class="' + statusBadgeClass(t) + '">' + statusBadgeText(t) + '</span></div></div>' +
        '<div class="yg-bar"><i style="width:' + (t.progress || 0) + '%"></i></div>' +
        '<div class="yg-stage"><span data-stage="' + t.id + '">' + escH(t.stageText || "") + '</span><span>' + (t.progress || 0) + '%' + (t.retries ? ' · 已自动修复 ' + t.retries + ' 次' : '') + '</span></div>' +
        '<div class="yg-live-stats" data-live-stats="' + t.id + '">' + liveStatsHtml(t) + '</div>' +
        (t.errorMsg ? '<div class="yg-err">' + escH(t.errorMsg) + '</div>' : '') +
        '<div class="yg-exec-box">' +
          '<div class="yg-exec-head" data-act="toggleexec" data-id="' + t.id + '"><span>📋 执行信息 <span class="yg-muted" style="font-size:11px;font-weight:400">（共 ' + logsAll.length + ' 条日志，同一时间仅展开一个）</span></span><span class="yg-exec-arrow">' + (isExp ? "收起 ▴" : "展开 ▾") + '</span></div>' +
          '<div class="yg-exec-brief" data-act="toggleexec" data-id="' + t.id + '" style="display:' + (isExp ? "none" : "block") + '">' + briefLogs + '<div class="yg-exec-brief-tip">点击此处或上方「执行信息」展开全部执行信息…</div></div>' +
          '<div class="yg-exec-full" style="display:' + (isExp ? "block" : "none") + '">' + fullPanel + '</div>' +
        '</div>' +
        '<div class="yg-task-ops">' + ops + '</div></div>';
    }).join("");

    // 保持原先贴近底部的日志框继续滚底
    Object.keys(prevScroll).forEach(function (tid) {
      var ps = prevScroll[tid];
      if (!ps || !ps.nearBottom) return;
      var card = hostEl.querySelector('.yg-task[data-tid="' + tid + '"]');
      var lg = card && card.querySelector(".yg-logs");
      if (lg && lg.style.display !== "none") lg.scrollTop = lg.scrollHeight;
    });

    hostEl.onclick = function (ev) {
      var btn = ev.target.closest ? ev.target.closest("[data-act]") : null;
      if (!btn) return;
      var id = btn.getAttribute("data-id"), act = btn.getAttribute("data-act");
      var t = Engine.getTask(id);
      if (!t) return;
      if (act === "toggleexec") {
        // 手风琴互斥：点击已展开的可收起，点击其它任务的自动收起其余
        var target = String(Engine.expandedTaskId) === String(id) ? null : id;
        Engine.expandedTaskId = target;
        applyExpandDomState();
        return;
      }
      if (act === "stop") { Engine.cancelTask(id); renderTaskListOnly(); }
      else if (act === "resume") { openResumeTaskForm(t); }
      else if (act === "del") {
        ygConfirm("删除任务记录", "确定删除任务记录「" + t.title + "」吗？（不会卸载已导入的视频源/插件）", "删除", true).then(function (ok) {
          if (!ok) return;
          Engine.cancelled[id] = true;
          var ks = Engine.activeCancelKeys[id] || {};
          Object.keys(ks).forEach(function (k) { call("yg.cancelHttp", { cancelKey: k }).catch(function () {}); });
          Engine.tasks = Engine.tasks.filter(function (x) { return x.id !== id; });
          delete Engine.taskImages[id];
          Engine.saveTasks(true);
          lastListTaskSig = "";
          renderTaskListOnly();
        });
      } else if (act === "goimport") {
        if (t.kind === "plugin" && Pages.pluginCenter) Router.push("pluginCenter");
        else if (Pages.sources) Router.push("sources");
        else if (Pages.sourceManage) Router.push("sourceManage");
        else if (typeof Router !== "undefined") Router.push("sources");
      } else if (act === "detail") {
        openTaskDetailSheet(t);
      }
    };
  }

  function openTaskDetailSheet(t) {
    var body = document.createElement("div");
    var logAll = (t.logs || []).map(escH).join("\n");
    var mfText = escH(JSON.stringify(t.finalManifest || t.lastManifest || {}, null, 2));
    var tk = t.tokens || { prompt: 0, completion: 0, total: 0 };
    body.innerHTML =
      '<div class="yg-stat-grid"><div class="yg-stat-cell">累计 Token<b>' + tk.total.toLocaleString() + '</b></div><div class="yg-stat-cell">累计用时<b>' + fmtDur(Engine.currentElapsed(t)) + '</b></div><div class="yg-stat-cell">AI 调用次数<b>' + (t.aiCalls || 0) + '</b></div></div>' +
      '<div class="yg-field"><label class="yg-label">任务状态</label><div class="yg-muted">' + escH(t.stageText) + '</div></div>' +
      (t.workspaceDir ? '<div class="yg-field"><label class="yg-label">本地工作文件夹（本地 Agent 工作模式）</label><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><div class="yg-muted" style="flex:1;min-width:180px;word-break:break-all;font-size:12px">' + escH(t.workspaceDir) + '</div><button type="button" class="yg-btn soft sm" id="yg-d-opendir">打开文件夹</button></div></div>' : '') +
      (t.siteResults && t.siteResults.length > 1 ? '<div class="yg-field"><label class="yg-label">各目标网站生成结果（共 ' + t.siteResults.length + ' 个网站）</label><div id="yg-d-siteres">' + t.siteResults.map(function (sr, si) {
        var okS = sr.status === "done";
        var badge = okS ? '<span style="color:#16a34a;font-weight:700;font-size:12px">已生成并导入 ✓</span>' : '<span style="color:#d97706;font-weight:700;font-size:12px">' + (sr.status === "running" ? "生成中…" : "未通过（点继续写重试）") + '</span>';
        return '<div style="border:1px solid var(--border,rgba(128,128,128,.2));border-radius:12px;padding:9px 11px;margin-bottom:7px;background:var(--surface2)"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><span style="font-weight:700;font-size:12.5px;word-break:break-all">网站 ' + (si + 1) + '：' + escH(sr.site) + '</span>' + badge + '</div>' + (sr.name || sr.moduleId ? '<div class="yg-muted" style="font-size:11.5px;margin-top:4px">' + escH(sr.name || "") + '（模块 ID：' + escH(sr.moduleId || "-") + '）</div>' : '') + (sr.error ? '<div class="yg-muted" style="font-size:11px;margin-top:4px;color:var(--danger,#ef4444)">' + escH(String(sr.error).slice(0, 160)) + '</div>' : '') + '</div>';
      }).join("") + '</div></div>' : '') +
      '<div class="yg-field"><label class="yg-label">需求描述</label><div class="yg-muted">' + escH(t.requirement || "默认全量抓取") + '</div></div>' +
      (t.historyNotes && t.historyNotes.length ? '<div class="yg-field"><label class="yg-label">历史续写 / 修改记录</label><div class="yg-muted" style="white-space:pre-wrap">' + escH(t.historyNotes.join("\n")) + '</div></div>' : '') +
      '<div class="yg-field"><label class="yg-label">Manifest 配置</label><textarea class="yg-input" rows="5" readonly style="font-family:monospace;font-size:11.5px">' + mfText + '</textarea></div>' +
      '<div class="yg-field"><label class="yg-label">完整执行日志</label><textarea class="yg-input" rows="8" readonly style="font-family:monospace;font-size:11px">' + logAll + '</textarea></div>' +
      '<div class="yg-modal-btns"><button type="button" class="yg-btn ghost" id="yg-d-close">关闭</button>' +
      (t.lastMain || (t.lastCodeObj && t.lastCodeObj.main) ? '<button type="button" class="yg-btn soft" id="yg-d-export">导出代码与清单 (.json)</button>' : '') +
      '<button type="button" class="yg-btn primary" id="yg-d-copy">复制结果 JSON</button></div>';
    var sh = sheet({ title: "任务详情 · " + t.title, body: body, center: true, wide: true, unanchored: true });
    var mainCode = (t.lastCodeObj && t.lastCodeObj.main) || t.lastMain || "";
    body.querySelector("#yg-d-close").onclick = function () { sh.close(); };
    var odBtn = body.querySelector("#yg-d-opendir");
    if (odBtn) odBtn.onclick = function () {
      call("yg.wsOpen", { dir: t.workspaceDir }).then(function (r) {
        if (r && r.supported === false) toast("本地工作目录：" + t.workspaceDir);
        else if (r && r.ok === false) toast(r.error || "未能打开文件夹");
      }).catch(function (e) { toast("打开文件夹失败：" + (e.message || e)); });
    };
    body.querySelector("#yg-d-copy").onclick = function () {
      var txt = JSON.stringify({ manifest: t.finalManifest || t.lastManifest || {}, main: mainCode });
      try { if (navigator.clipboard) navigator.clipboard.writeText(txt); toast("代码 JSON 已复制到剪贴板"); } catch (_) { toast("当前环境不支持自动复制"); }
    };
    var expBtn = body.querySelector("#yg-d-export");
    if (expBtn) expBtn.onclick = function () {
      try {
        var pack = JSON.stringify({ manifest: t.finalManifest || t.lastManifest || {}, main: mainCode }, null, 2);
        var blob = new Blob([pack], { type: "application/json;charset=utf-8" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = (t.finalManifest && t.finalManifest.id ? t.finalManifest.id : (t.lastManifest && t.lastManifest.id) || "yuangou_rule") + ".json";
        document.body.appendChild(a); a.click();
        setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(a.href); }, 500);
        toast("已开始导出代码包 JSON");
      } catch (e) { toast("导出失败：" + (e.message || e)); }
    };
  }

  Pages.yuanGou = function (root) {
    injectStyle();
    root.classList.add("yuangou-page");
    root.innerHTML =
      '<div class="topbar"><button type="button" class="icon-btn yg-back" aria-label="返回">' + icon("back") + '</button><span class="topbar-title">源构工坊</span><span class="sp"></span>' +
      '<button type="button" class="yg-btn soft sm" id="yg-top-ai" style="margin-right:12px">' + icon("settings") + '<span>AI 配置</span></button></div>' +
      '<div class="yg-wrap" id="yg-page-wrap">' +
        '<div class="yg-hero"><div class="yg-hero-title">源构工坊 · AI 构建视频源与插件</div>' +
        '<div class="yg-hero-sub">只需提供想用的网站地址，AI 就能帮你把喜欢的网站变成软件里可以直接使用的视频源或插件。自动识别分类标签、搜索、详情与播放/阅读内容，完成后自动测试并添加到对应列表；遇到网站改版或想增加新功能，随时回来继续补充与修复。</div>' +
        '<div class="yg-hero-btns"><button type="button" class="yg-btn primary" id="yg-new-vs">＋ 创建视频源任务</button><button type="button" class="yg-btn soft" id="yg-new-plugin">＋ 创建插件任务</button></div></div>' +
        '<div class="yg-notice">⏳ <b>后台执行提示：</b>任务创建后会在后台持续运行（软件不关闭即可），你可以自由离开本页面去观看视频、漫画、小说、音乐，任务不受影响，完成后会自动导入并弹出通知。<b>但请勿直接退出/关闭整个软件</b>，否则正在进行的任务会被中断（中断后也可回来点「继续写 / 修复」继续）。</div>' +
        '<div class="yg-tabs"><button type="button" class="yg-tab active" id="yg-tab-active">执行中任务</button><button type="button" class="yg-tab" id="yg-tab-all">全部任务</button></div>' +
        '<div id="yg-task-list-host"></div>' +
      '</div>';

    root.querySelector(".yg-back").onclick = function () { Router.back(); };
    root.querySelector("#yg-top-ai").onclick = function () { openAiConfigEntry(); };
    root.querySelector("#yg-new-vs").onclick = function () { openNewTaskForm("vs"); };
    root.querySelector("#yg-new-plugin").onclick = function () { openNewTaskForm("plugin"); };
    root.querySelector("#yg-tab-active").onclick = function () { uiFilter = "active"; lastListTaskSig = ""; renderTaskListOnly(); };
    root.querySelector("#yg-tab-all").onclick = function () { uiFilter = "all"; lastListTaskSig = ""; renderTaskListOnly(); };

    lastListTaskSig = "";
    renderTaskListOnly();

    var listener = function () { renderTaskListOnly(); };
    Engine.onChange(listener);
    var cleanTimer = setInterval(function () {
      if (!root.isConnected || root.disposed) {
        Engine.offChange(listener);
        clearInterval(cleanTimer);
      }
    }, 2000);
    root.__alive = true;
    root.__resume = function () {
      root.__alive = true;
      Engine.offChange(listener);
      Engine.onChange(listener);
      lastListTaskSig = "";
      renderTaskListOnly();
    };
  };

  // Android 专用：创建源构任务独立页面（替代底部弹窗，顶部导航返回 + 底部固定提交栏）
  Pages.yuanGouCreate = function (root, params) {
    params = params || {};
    injectStyle();
    root.classList.add("yuangou-task-create");
    var resume = params.resumeId ? Engine.getTask(params.resumeId) : null;
    var kind = params.kind === "plugin" ? "plugin" : "vs";
    var pageTitle = resume ? "继续写 / 修复任务" : (kind === "plugin" ? "创建插件源构任务" : "创建视频源任务");
    root.innerHTML =
      '<div class="topbar yg-tp-topbar"><button type="button" class="icon-btn yg-tp-back" aria-label="返回">' + icon("back") + '</button><span class="topbar-title">' + pageTitle + '</span><span class="sp"></span>' +
      '<button type="button" class="yg-btn soft sm" id="yg-tp-ai" style="margin-right:12px">' + icon("settings") + '<span>AI 配置</span></button></div>' +
      '<div class="yg-wrap" style="max-width:820px;padding:12px 12px 106px"><div class="yg-card" id="yg-tp-form-host" style="margin-bottom:0"></div></div>' +
      '<div class="yg-tp-foot" id="yg-tp-foot"></div>';
    root.querySelector(".yg-tp-back").onclick = function () { closeAllPopups(); Router.back(); };
    root.querySelector("#yg-tp-ai").onclick = function () { openAiConfigEntry(); };
    openTaskFormSheet({
      kind: kind,
      site: params.site || "",
      resumeTask: resume,
      pageMode: true,
      pageContainer: root.querySelector("#yg-tp-form-host"),
      footerContainer: root.querySelector("#yg-tp-foot"),
      onClose: function () { Router.back(); }
    });
    var clean = setInterval(function () {
      if (!root.isConnected) { clearInterval(clean); }
    }, 800);
    root.__alive = true;
  };

  window.YuanGouUI = {
    openCreate: openNewTaskForm,
    openCreateSheet: openCreateTaskSheet,
    openResume: function (taskId) { var t = Engine.getTask(taskId); if (t) openResumeTaskForm(t); },
    openAiConfig: openAiConfigEntry,
    listConfigs: listConfigs,
    saveConfigItem: saveConfigItem,
    getConfigByUid: getConfigByUid,
    deleteConfigItem: deleteConfigItem,
    providers: PROVIDERS,
    getCfg: function (id) { return id ? getProviderCfg(id) : defaultConfig(); }
  };
})();
