/* 直链速建：免 AI 自动抓取网站生成原生视频源（Windows / Android 共用） */
(function () {
  "use strict";

  // 与后端 Http.DEFAULT_UA 保持一致：安卓与 Windows 发送完全相同的桌面 Chrome UA，避免移动端拿到不同反爬模板
  var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

  function escHtml(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function trim(s) { return String(s == null ? "" : s).replace(/^\s+|\s+$/g, ""); }
  function originOf(u) {
    var m = String(u || "").match(/^(https?:\/\/[^/?#]+)/i);
    return m ? m[1] : String(u || "").replace(/\/+$/, "");
  }
  function absUrl(base, ref) {
    ref = String(ref || "").trim();
    if (!ref) return "";
    if (/^https?:\/\//i.test(ref)) return ref;
    if (/^\/\//.test(ref)) return (String(base).indexOf("https:") === 0 ? "https:" : "http:") + ref;
    try { return new URL(ref, base).href; } catch (_) {}
    return ref;
  }
  function normalizeHomeInput(raw) {
    var u = trim(raw);
    if (!u) return "";
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    return u;
  }

  // 轻量并发闸门：最多 4 个 HTTP 请求并发，正常请求零额外排队延迟；避免瞬间爆发请求触发 WAF
  var _httpActive = 0;
  var _httpQueue = [];
  function withHttpSlot(fn) {
    return new Promise(function (resolve, reject) {
      function run() {
        _httpActive++;
        Promise.resolve().then(fn).then(function (v) {
          _httpActive--; drainHttp(); resolve(v);
        }, function (e) {
          _httpActive--; drainHttp(); reject(e);
        });
      }
      function drainHttp() {
        while (_httpActive < 4 && _httpQueue.length) {
          var next = _httpQueue.shift();
          next();
        }
      }
      if (_httpActive < 4) run(); else _httpQueue.push(run);
    });
  }
  function throttled(fn) { return withHttpSlot(fn); }

  var _dsbNetLogger = null;
  var _channelLogAt = {};
  function netLog(msg) { try { if (_dsbNetLogger) _dsbNetLogger(msg); } catch (_) {} }

  // 第一次标准请求（后端快速 OkHttp）-> 失败后后端自动切换加强 OkHttp；前端仅对纯网络错误最多再确认 1 次，HTTP 4xx/5xx 绝不重试
  function httpGetHtml(url, referer, opts) {
    if (typeof opts === "number") opts = { retries: opts };
    opts = opts || {};
    var maxRetries = opts.retries != null ? opts.retries : 1;
    var timeoutMs = opts.timeoutMs || 11000;
    var silent = !!opts.silent;
    var ref = referer || (originOf(url) + "/");
    var headers = {
      "User-Agent": UA,
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
      "Upgrade-Insecure-Requests": "1",
      "Referer": ref
    };
    function once(attempt) {
      return withHttpSlot(function () {
        return call("yg.http", {
          url: url, method: "GET", timeoutMs: timeoutMs, maxBodyBytes: 8 * 1024 * 1024,
          headers: headers, referer: ref, userAgent: UA
        });
      }).then(function (r) {
        r = r || {};
        var st = Number(r.status || 0);
        var body = typeof r.body === "string" ? r.body : (typeof r.text === "string" ? r.text : "");
        if (st >= 200 && st < 400 && body) {
          if (!silent && (r.channel || r.fallbackOkHttp)) {
            var ch = r.channel || (r.fallbackOkHttp ? "doh" : "direct");
            var chKey = ch + "|" + originOf(url);
            var nowT = Date.now();
            if (ch !== "direct" && (nowT - (_channelLogAt[chKey] || 0) > 30000)) {
              _channelLogAt[chKey] = nowT;
              if (ch === "mirror") netLog("已自动启用同源镜像直连通道（无需代理）：" + originOf(url) + " → " + originOf(r.url || url));
              else if (ch === "jina") netLog("当前网络直连受限，已自动切换开源 Jina Reader 渲染 HTML 中转通道");
              else if (ch === "relay") netLog("直连与镜像受限，已自动切换公共网络中继通道加载");
              else netLog("已通过 OkHttp 加强直连通道加载：" + url.slice(0, 64));
            }
          }
          return body;
        }
        var errMsg = st === -1 ? ("请求失败" + (r.error ? " " + String(r.error).slice(0, 40) : "")) : ("请求失败 HTTP " + st);
        if (st === -1 && attempt < maxRetries) {
          if (!silent) netLog("网络连接中断，使用 OkHttp 直连重试（第 " + (attempt + 1) + " 次）…");
          return once(attempt + 1);
        }
        if (!silent) netLog("跳过不可用地址 " + url.slice(0, 58) + "（" + (st === -1 ? "网络异常" : "HTTP " + st) + "）");
        var err = new Error(errMsg);
        err.status = st;
        throw err;
      }, function (err) {
        var m = (err && err.message) ? err.message : String(err);
        if (attempt < maxRetries) {
          if (!silent) netLog("网络波动，OkHttp 重试第 " + (attempt + 1) + " 次…");
          return once(attempt + 1);
        }
        if (!silent) netLog("网络请求异常：" + url.slice(0, 58) + "（" + m.slice(0, 40) + "）");
        throw err;
      });
    }
    return once(1);
  }

  // 调用后端内置浏览器（Windows: Edge headless CDP / Android: WebView）执行页面 JS 渲染与抓包
  function renderPage(url, opts) {
    opts = opts || {};
    return call("yg.renderPage", {
      url: url,
      waitMs: opts.waitMs || 3000,
      script: opts.script || "",
      scriptWaitMs: opts.scriptWaitMs || 1400,
      needDom: opts.needDom !== false,
      headers: opts.headers || { "Referer": originOf(url) + "/" }
    }).then(function (r) {
      r = r || {};
      if (r.error && !r.html) throw new Error("JS 渲染失败：" + r.error);
      return {
        html: r.html || "",
        url: r.url || url,
        title: r.title || "",
        network: r.network || [],
        mediaUrls: r.mediaUrls || []
      };
    });
  }

  function parseDoc(html) {
    return new DOMParser().parseFromString(html, "text/html");
  }
  function nodeText(el) {
    if (!el) return "";
    if (el.nodeType === 3) return el.nodeValue || "";
    var tag = String(el.tagName || "").toLowerCase();
    if (tag === "style" || tag === "script" || tag === "noscript") return "";
    var out = "";
    var cs = el.childNodes || [];
    for (var i = 0; i < cs.length; i++) out += " " + nodeText(cs[i]);
    return out.replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
  }

  /* 生成紧凑的 CSS 选择器：tag + 前两个稳定 class（或 id） */
  function cssOf(el) {
    if (!el || !el.tagName) return "";
    var tag = el.tagName.toLowerCase();
    if (el.id && /^[A-Za-z][\w-]{1,30}$/.test(el.id) && !/\d{3,}/.test(el.id)) return "#" + el.id;
    var cls = String(el.className || "").trim().split(/\s+/).filter(function (c) {
      return c && /^[A-Za-z_-][\w-]{1,40}$/.test(c) && !/^(active|on|cur|current|selected|first|last|odd|even|clearfix|fl|fr)$/i.test(c);
    }).slice(0, 2);
    return tag + cls.map(function (c) { return "." + c; }).join("");
  }
  function selPathFor(el, rootDoc, maxDepth) {
    var parts = [], cur = el, d = 0;
    maxDepth = maxDepth || 4;
    while (cur && cur.nodeType === 1 && cur !== rootDoc.body && cur !== rootDoc.documentElement && d < maxDepth) {
      var p = cssOf(cur);
      if (!p) break;
      parts.unshift(p);
      if (cur.id && parts.length > 1) break;
      cur = cur.parentElement;
      d++;
    }
    return parts.join(" ");
  }

  /* 判断链接是否为可抓取内容链接（排除登录/搜索/脚本/静态资源等） */
  function isContentHref(href) {
    if (!href) return false;
    href = String(href).trim();
    if (!href || /^(javascript:|mailto:|tel:)/i.test(href)) return false;
    if (href.indexOf("{") >= 0 || href.indexOf("}") >= 0 || /[=(&]undefined([&#]|$)|undefined/.test(href)) return false;
    if (href.charAt(0) === "#" && href.indexOf("#/") !== 0) return false;
    if (/\.(css|js|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|zip|apk)(\?|$)/i.test(href)) return false;
    if (/(login|register|reg\.php|signup|\/user\/|\/member|\/account|\/cart|\/pay|logout)/i.test(href)) return false;
    if (/(\/topic\/|\/zhuanti\/|\/special\/|\/subject\/|\/tags?\/|\/actors?\/|\/stars?\/)/i.test(href)) return false;
    return true;
  }
  function isBadNavLabel(t) {
    return !t || t.length > 20 || /^(首页|主页|Home|登录|登陆|注册|我的|个人中心|会员|充值|积分|VIP|搜索|搜一下|APP下载|下载APP|客户端|客服|联系|关于我们|帮助|免责声明|网站地图|RSS|收藏|历史|签到|公告|论坛|留言|排行榜)$/i.test(t);
  }

  /* ---------- 1. 分类、标签栏 / 标签页提取 ---------- */
  function extractCategories(doc, homeUrl) {
    var origin = originOf(homeUrl);
    var homeNorm = homeUrl.replace(/\/+$/, "");
    var out = [], seenUrl = {};
    function addCat(name, url) {
      name = trim(name);
      if (!name || isBadNavLabel(name)) return;
      if (!isContentHref(url)) return;
      if (/[=(&][^&=]*=$/.test(String(url)) || /[?&][^=&]+=$/.test(String(url))) return;
      url = absUrl(homeUrl, url);
      if (!url || originOf(url) !== origin) return;
      var key = url.replace(/\/+$/, "");
      if (key === homeNorm) return;
      if (seenUrl[key]) return;
      // 过滤纯标签锚点跳转（无后端可抓地址）但保留带路径/参数的链接
      seenUrl[key] = true;
      out.push({ id: url, name: name, url: url });
    }

    // 优先抓导航/分类/标签栏容器内的链接
    var navSels = [
      ".nav", ".navbar", ".menu", ".menus", ".main-nav", ".hd-nav", ".header-nav", "header nav", "nav",
      ".category", ".categories", ".classify", ".channel", ".channels", ".type-list", ".type_nav", ".type-nav",
      ".nav-tabs", ".tab-nav", ".tabs-nav", ".tag-bar", ".tag-nav", ".tags-nav", ".top-menu", "#nav", "#menu", ".sort-nav", ".label-nav"
    ];
    for (var s = 0; s < navSels.length; s++) {
      var boxes = doc.querySelectorAll(navSels[s]);
      for (var b = 0; b < boxes.length; b++) {
        var links = boxes[b].querySelectorAll("a[href]");
        for (var i = 0; i < links.length; i++) {
          addCat(nodeText(links[i]) || links[i].getAttribute("title"), links[i].getAttribute("data-url") || links[i].getAttribute("href"));
        }
      }
    }
    // 补充全页具有分类特征的链接
    if (out.length < 3) {
      var allA = doc.querySelectorAll("a[href]");
      for (var j = 0; j < allA.length; j++) {
        var href = allA[j].getAttribute("href");
        var lbl = trim(nodeText(allA[j]));
        if (/^(全部|\d{4})$/.test(lbl)) continue;
        if (allA[j].closest && allA[j].closest("dl, dd, [class*=filter], [class*=screen], [class*=condition]")) continue;
        if (/\/(type|category|list|class|channel|sort|rank|label|tag|vodtype|show)\b/i.test(href)) {
          addCat(nodeText(allA[j]), href);
        }
      }
    }
    if (out.length > 40) out = out.slice(0, 40);
    // 确保首项有默认「推荐」入口（使用首页地址）
    var hasDefault = false;
    for (var k = 0; k < out.length; k++) { if (out[k].url.replace(/\/+$/, "") === homeNorm) hasDefault = true; }
    var firstList = out.slice(0, 40);
    if (!hasDefault) firstList.unshift({ id: homeUrl, name: "推荐", url: homeUrl });
    else if (out[0].url.replace(/\/+$/, "") !== homeNorm) {
      // 将「首页」或第一个分类保持靠前，默认打开第一个有效分类
    }
    return firstList;
  }

  /* ---------- 2. 列表卡片规则推断 ---------- */
  function looksLikeDetailLink(href, pageUrl) {
    if (!isContentHref(href)) return false;
    var h = String(href);
    if (/[?&](p|page|offset|limit|s|wd|q|keyword)=/i.test(h) && !/\/\d+/.test(h)) return false;
    // 页码/翻页/标签页/分类分页链接不像单部影片详情
    if (/([?&](page|p)=|\/page\/\d+|\/\d+\.html$)/i.test(h) && /\d{2,}/.test(pageUrl)) {}
    return true;
  }

  function cardKey(el) {
    if (!el || !el.tagName) return "";
    var tag = el.tagName.toLowerCase();
    if (!/^(div|li|article|section|a|dd|dt)$/i.test(tag)) return "";
    var cls = String(el.className || "").trim().split(/\s+/).filter(function (c) {
      return c && /^[A-Za-z_-][\w-]{1,30}$/.test(c) && !/^(active|on|hover|first|last|odd|even)$/i.test(c);
    }).sort().slice(0, 2).join(".");
    return cls ? tag + "." + cls : tag + ".__plain__";
  }

  function countGroupChildren(container) {
    if (!container || !container.children) return 0;
    var groups = {}, maxN = 0, total = 0;
    for (var i = 0; i < container.children.length; i++) {
      var ch = container.children[i];
      var k = cardKey(ch);
      if (!k || k.indexOf("__plain__") >= 0) continue;
      // 子节点中要有链接或图片才算候选卡片
      if (!ch.querySelector("a[href]") && !ch.querySelector("img")) continue;
      groups[k] = (groups[k] || 0) + 1;
      if (groups[k] > maxN) maxN = groups[k];
      total++;
    }
    return maxN >= 3 ? maxN : 0;
  }

  /* 为元素生成匹配同类卡片的稳定选择器（tag.cls1.cls2） */
  function itemSelectorFor(el) {
    if (!el) return "div";
    var tag = el.tagName.toLowerCase();
    var cls = String(el.className || "").trim().split(/\s+/).filter(function (c) {
      return c && /^[A-Za-z_-][\w-]{1,35}$/.test(c) && !/^(active|on|hover|cur|current|selected|first|last|odd|even|top|new|hot)$/i.test(c);
    }).slice(0, 2);
    if (cls.length) return tag + "." + cls.join(".");
    return tag;
  }

  function findDetailAnchor(item, itemHrefSelf) {
    var links = [];
    if (item.tagName === "A" && isContentHref(item.getAttribute("href"))) links.push(item);
    var as = item.querySelectorAll("a[href]");
    for (var i = 0; i < as.length; i++) if (isContentHref(as[i].getAttribute("href"))) links.push(as[i]);
    if (!links.length) return null;
    // 优先带 title 属性或含图片的链接
    links.sort(function (a, b) {
      var sa = (a.getAttribute("title") ? 2 : 0) + (a.querySelector("img") ? 1 : 0);
      var sb = (b.getAttribute("title") ? 2 : 0) + (b.querySelector("img") ? 1 : 0);
      return sb - sa;
    });
    return links[0];
  }

  function isHiddenEl(el) {
    var cur = el, d = 0;
    while (cur && cur.nodeType === 1 && d < 8) {
      var st = (cur.getAttribute && cur.getAttribute("style")) || "";
      if (/display\s*:\s*none|visibility\s*:\s*hidden/i.test(st)) return true;
      if (cur.hasAttribute && cur.hasAttribute("hidden")) return true;
      var id = cur.id || "";
      if (/^(noneCoverImg|noneTitle|noneImg|dummyCover|placeholderImg)$/i.test(id)) return true;
      cur = cur.parentElement;
      d++;
    }
    return false;
  }
  function queryVis(root, sel) {
    if (!root || !sel) return [];
    var list = [];
    try { list = root.querySelectorAll(sel); } catch (_) { return []; }
    var out = [];
    for (var i = 0; i < list.length; i++) if (!isHiddenEl(list[i])) out.push(list[i]);
    return out;
  }
  function cssClassSel(el) {
    if (!el || !el.tagName) return "";
    var tag = el.tagName.toLowerCase();
    var cls = String(el.className || "").trim().split(/\s+/).filter(function (c) {
      return c && /^[A-Za-z_-][\w-]{1,40}$/.test(c) && !/^(active|on|cur|current|selected|first|last|odd|even|clearfix|fl|fr|lazy|lazyload)$/i.test(c);
    }).slice(0, 2);
    return tag + cls.map(function (c) { return "." + c; }).join("");
  }
  function isPlaceholderImgUrl(u) {
    u = String(u || "").trim();
    if (!u || /^about:blank/i.test(u)) return true;
    if (/^data:image\//i.test(u)) return true;
    return /placeholder|loading|lazy[_-]?load|blank\.|blank_|default[_-]?(?:cover|img|pic|poster|logo|avatar|thumb)|logo[_-]?placeholder|no[_-]?(?:poster|image|pic|cover)|preload|spinner|\/load\.gif|\/loading\.gif/i.test(u);
  }
  var IMG_ATTR_PRIORITY = ["data-original", "data-src", "data-lazy-src", "data-original-src", "data-echo", "data-url", "data-fallback", "srcset", "src"];
  function imgCandList(img) {
    if (!img || !img.getAttribute) return [];
    var out = [];
    for (var i = 0; i < IMG_ATTR_PRIORITY.length; i++) {
      var a = IMG_ATTR_PRIORITY[i], v = img.getAttribute(a) || "";
      if (a === "srcset" && v) v = v.trim().split(/\s+/)[0] || "";
      v = trim(v);
      if (v && !/^javascript:/i.test(v) && out.map(function (x) { return x.v; }).indexOf(v) < 0) out.push({ v: v, pri: i === IMG_ATTR_PRIORITY.length - 1 ? 0 : 2 });
    }
    var st = img.getAttribute("style") || "";
    var m = st.match(/background-image\s*:\s*url\(['"]?([^'")]+)['"]?\)/i);
    if (m && m[1] && out.map(function (x) { return x.v; }).indexOf(m[1]) < 0) out.push({ v: trim(m[1]), pri: 1 });
    return out;
  }
  var _imgBase = "";
  // 发现图片资源专用域（部分站点相对 data-original 由懒加载脚本用 resourceDomainChecker 域名拼接而非主站域名）
  function discoverImageBase(homeHtml, homeUrl) {
    if (_imgBase) return Promise.resolve(_imgBase);
    var doc = parseDoc(homeHtml || "");
    // 收集非占位且以 / 开头的相对封面路径样本
    var sampleRel = "";
    var imgs = doc.querySelectorAll("img");
    for (var i = 0; i < Math.min(imgs.length, 60); i++) {
      if (isHiddenEl(imgs[i])) continue;
      var v = imgs[i].getAttribute("data-original") || imgs[i].getAttribute("data-src") || "";
      if (v && v.charAt(0) === "/" && v.charAt(1) !== "/" && !isPlaceholderImgUrl(v)) { sampleRel = v; break; }
    }
    if (!sampleRel) return Promise.resolve("");
    // 收集入口脚本与 import 依赖图（跳过常见 vendor 大库，最多抓 14 个小脚本）
    var queue = [], visited = {};
    function pushJs(u) {
      if (!u || visited[u]) return;
      visited[u] = true;
      if (/jquery|swiper|crypto|axios|qrcode|clipboard|toastr|izimodal|disable-devtool|qs\.min|popper|bootstrap/i.test(u)) return;
      queue.push(u);
    }
    Array.prototype.slice.call(doc.querySelectorAll("script[src]")).forEach(function (sc) { pushJs(absUrl(homeUrl, sc.getAttribute("src"))); });
    Array.prototype.slice.call(doc.querySelectorAll("script:not([src])")).forEach(function (sc) {
      var tx = sc.textContent || "";
      var re = /(?:from\s*|import\s*\()\s*['"]([^'"]+\.js[^'"]*)['"]/g, m;
      while ((m = re.exec(tx))) pushJs(absUrl(homeUrl, m[1]));
    });
    var domainCands = [];
    function extractDomains(js) {
      // 匹配 domains: [ ... ] 配置数组
      var re = /domains\s*:\s*\[([\s\S]{3,500}?)\]/g, m;
      while ((m = re.exec(js))) {
        var us = m[1].match(/https?:\/\/[^\s"'`,\]]+/g) || [];
        for (var k = 0; k < us.length; k++) if (domainCands.indexOf(us[k]) < 0) domainCands.push(us[k]);
      }
    }
    var fetches = 0;
    function nextBatch() {
      if (!queue.length || fetches >= 14 || domainCands.length) return Promise.resolve();
      var batch = queue.splice(0, Math.min(6, 14 - fetches));
      fetches += batch.length;
      return Promise.all(batch.map(function (u) {
        return httpGetHtml(u, homeUrl, { retries: 0, timeoutMs: 6000, silent: true }).then(function (js) {
          if (!js || js.length > 400000) return;
          extractDomains(js);
          var ire = /(?:from\s*|import\s*\()\s*['"]([^'"]+\.js[^'"]*)['"]/g, mm;
          while ((mm = ire.exec(js))) {
            if (Object.keys(visited).length + fetches < 40) pushJs(absUrl(u, mm[1]));
          }
        }).catch(function () {});
      })).then(function () { return nextBatch(); });
    }
    return nextBatch().then(function () {
      if (!domainCands.length) return "";
      var candidates = [originOf(homeUrl)].concat(domainCands.slice(0, 4));
      var probes = candidates.map(function (base) {
        var testU = absUrl(base, sampleRel);
        return httpGetHtml(testU, homeUrl, { retries: 0, timeoutMs: 6000, silent: true }).then(function (body) {
          return body ? base : "";
        }).catch(function () { return ""; });
      });
      return Promise.all(probes).then(function (res) {
        for (var i = 0; i < res.length; i++) {
          if (res[i]) {
            _imgBase = res[i].replace(/\/+$/, "");
            log("检测到封面使用独立图片域，已验证可访问并应用：" + _imgBase);
            return _imgBase;
          }
        }
        return "";
      });
    }).catch(function () { return ""; });
  }

  function bestImgCandidateUrl(img, pageUrl, phMap) {
    var cands = imgCandList(img), best = "", bestScore = -999;
    for (var i = 0; i < cands.length; i++) {
      var raw = cands[i].v, abs = (_imgBase && /^\/[^/]/.test(raw)) ? absUrl(_imgBase, raw) : absUrl(pageUrl, raw);
      if (!abs) continue;
      var black = phMap && (phMap[raw] || phMap[abs]);
      if (isPlaceholderImgUrl(raw) || isPlaceholderImgUrl(abs) || black) continue;
      var sc = cands[i].pri + 10;
      if (/\.(jpe?g|webp|png)(\?|$)/i.test(abs)) sc += 4;
      if (/[0-9a-f]{14,}/i.test(abs)) sc += 3;
      if (/(upload|cover|poster|\/pic|vod\/cover)/i.test(abs)) sc += 3;
      if (/(qrcode|avatar|weixin|wx\.|\/icon)/i.test(abs)) sc -= 10;
      if (sc > bestScore) { bestScore = sc; best = abs; }
    }
    return best;
  }
  function phMapOfRule(rule) {
    var arr = (rule && rule.placeholderImgs) || [], m = {};
    for (var i = 0; i < arr.length; i++) if (arr[i]) m[arr[i]] = true;
    return m;
  }
  function bestCoverInCard(n, pageUrl, phMap) {
    var imgs = queryVis(n, "img"), best = "", bestScore = -999;
    for (var i = 0; i < imgs.length; i++) {
      var im = imgs[i], iid = im.id || "";
      if (/none|dummy/i.test(iid)) continue;
      var u = bestImgCandidateUrl(im, pageUrl, phMap);
      if (!u) continue;
      var sc = 10;
      if (/\.(jpe?g|webp|png)(\?|$)/i.test(u)) sc += 4;
      if (/(upload|cover|poster|\/pic|vod\/cover|vod_pc)/i.test(u)) sc += 4;
      if (/(qrcode|avatar|weixin|\/icon|\/logo)/i.test(u)) sc -= 12;
      // 同级候选里偏好非 id 特殊假图，位置靠前的海报容器图略加分
      sc -= i * 0.5;
      if (sc > bestScore) { bestScore = sc; best = u; }
    }
    return best;
  }
  function hasDomainToken(s) {
    return /[a-zA-Z0-9-]{2,}\.(?:com|net|cc|org|me|io|co|vip|app|xyz|link|site|tv|fun|top|online|live|cn|la|so|ai)(?![a-zA-Z])/i.test(String(s || ""));
  }
  function cleanTitleText(s, remark) {
    s = String(s || "");
    try { if (s.normalize) s = s.normalize("NFKC"); } catch (_) {}
    s = trim(s.replace(/\u00a0/g, " "));
    // 先去站点域名水印（如「可可影视-kekys.com」「kekys.com」）
    s = s.replace(/(?:[\u4e00-\u9fa5A-Za-z0-9]{1,12}-)?[a-zA-Z0-9-]{2,}\.(?:com|net|cc|org|me|io|co|vip|app|xyz|link|site|tv|fun|top|online|live|cn|la|so|ai)(?:[-_][a-zA-Z0-9]+)*/gi, " ");
    var tagRe = /^(?:豆瓣\s*[:：]?\s*\d+(?:\.\d+)?\s*分?|豆瓣|评分\s*\d+(?:\.\d+)?|\d+\.\d+分|HD中字|HD高清|正片|1080[Pp]|720[Pp]|蓝光|超清|高清版|免费观看|更新至(?:HD|BD|第?\d+集?|全\d+集)?|全\s*\d+\s*集|已完结)(?=\s|[^\u4e00-\u9fa5A-Za-z0-9]|$)/;
    var tailRe = /(?:豆瓣\s*[:：]?\s*\d+(?:\.\d+)?\s*分?|\d+\.\d+分|HD中字|HD高清|正片|1080[Pp]|720[Pp])$/;
    for (var k = 0; k < 6; k++) {
      var prev = s;
      s = s.replace(tagRe, "").replace(tailRe, "").replace(/\s+/g, " ").replace(/^[\s\-_|·:：,，]+|[\s\-_|·:：,，]+$/g, "");
      if (remark && remark.length >= 2 && s.indexOf(remark) === 0 && s.length > remark.length) s = s.slice(remark.length).replace(/^\s+/, "");
      if (s === prev) break;
    }
    s = s.replace(/\s+/g, " ").replace(/^[\s\-_|·:：,，]+|[\s\-_|·:：,，]+$/g, "");
    // 兜底去除首段重复的短备注词（如「HD中字 以他人之名」）
    if (remark && remark.length >= 2 && !/^\d+$/.test(remark) && s.indexOf(remark + " ") === 0) s = trim(s.slice(remark.length));
    var compact = s.replace(/\s+/g, "");
    if (compact.length >= 4 && compact.length % 2 === 0) {
      var h = compact.slice(0, compact.length / 2);
      if (compact === h + h) s = h;
    }
    return s;
  }
  function titleIsClean(t) {
    t = String(t || "");
    return t.length >= 2 && t.length <= 42 && !hasDomainToken(t) && !/(?:下载|安装).*(?:APP|app|客户端)|APP下载|官方APP|扫码安装/i.test(t) && !/^(HD中字|HD|正片|高清|超清|免费|立即播放|立即观看|详情|播放|观看|在线播放|更多|查看)$/i.test(t);
  }
  function pickCardAnchor(n, linkSel, itemSel) {
    var list = [];
    if (linkSel) list = queryVis(n, linkSel === itemSel && n.tagName === "A" ? "a[href]" : linkSel);
    if (!list.length) list = queryVis(n, "a[href]");
    var best = null, bestScore = -999;
    for (var i = 0; i < list.length; i++) {
      var a = list[i], h = a.getAttribute("href") || "";
      if (!isContentHref(h)) continue;
      var sc = 10;
      if (a.getAttribute("title")) sc += 4;
      if (a.querySelector("img")) sc += 3;
      if (/(detail|voddetail|content|movie|film|view|info|play|\d{2,})/i.test(h)) sc += 5;
      if (/(\/type\/|\/channel\/|\/sort\/|\/tag\/|\/classify\/|\/topic\/|javascript:)/i.test(h)) sc -= 12;
      if (sc > bestScore) { bestScore = sc; best = a; }
    }
    if (!best) {
      var allA = queryVis(n, "a[href]");
      for (var j = 0; j < allA.length; j++) if (isContentHref(allA[j].getAttribute("href"))) { best = allA[j]; break; }
    }
    return best;
  }
  function imgBestSrc(el) {
    if (!el || isHiddenEl(el)) return "";
    return bestImgCandidateUrl(el, "", {});
  }

  function inferListRule(doc, pageUrl) {
    // 枚举候选卡片节点（跳过隐藏节点与隐藏子树）
    var candidates = doc.querySelectorAll("div, li, article, dd, a");
    var groups = {}, order = [];
    for (var i = 0; i < candidates.length; i++) {
      var el = candidates[i];
      if (!el.querySelector || isHiddenEl(el)) continue;
      var sel = itemSelectorFor(el);
      if (!sel) continue;
      var g = groups[sel];
      if (!g) { g = groups[sel] = { sel: sel, nodes: [] }; order.push(g); }
      g.nodes.push(el);
    }

    var best = null, bestScore = -1;
    for (var k = 0; k < order.length; k++) {
      var g = order[k];
      if (g.nodes.length < 4) continue;
      var samples = g.nodes.slice(0, 16);
      var withLink = 0, withImg = 0, goodTitle = 0, distinctHref = {};
      for (var s = 0; s < samples.length; s++) {
        var n = samples[s];
        var a = findDetailAnchor(n);
        if (a && !isHiddenEl(a)) {
          withLink++;
          distinctHref[a.getAttribute("href")] = true;
        }
        if (bestCoverInCard(n, pageUrl, {})) withImg++;
        var tc = cleanTitleText(extractTitleCandidate(n, a), "");
        if (titleIsClean(tc)) goodTitle++;
      }
      var dc = Object.keys(distinctHref).length;
      if (dc < 4) continue;
      var score = dc * 2 + (withImg / samples.length) * 18 + (goodTitle / samples.length) * 14;
      if (g.nodes[0].tagName === "LI" && withImg === 0) score -= 8;
      // 过滤链接全是导航/分类目录的分组（href 大量指向 type/channel）
      if (score > bestScore) { bestScore = score; best = { rule: null, score: score, group: g }; }
    }

    if (!best) return { itemSel: "", linkSel: "", titleSel: "", titleAttr: "", imgSel: "img", imgAttr: "", remarkSel: "", placeholderImgs: [], count: 0 };

    var visNodes = [];
    for (var vi = 0; vi < best.group.nodes.length; vi++) if (!isHiddenEl(best.group.nodes[vi])) visNodes.push(best.group.nodes[vi]);
    var nodes = visNodes.length ? visNodes : best.group.nodes;
    var item0 = nodes[0], nTag = item0.tagName;

    // 详情链接选择器（避开 #id 防一次性 id）
    var linkSel = "", firstA = findDetailAnchor(item0);
    if (nTag === "A") linkSel = "";
    else if (firstA && !isHiddenEl(firstA)) {
      if (item0 === firstA) linkSel = "";
      else {
        var innerAs = queryVis(item0, "a[href]"), sameHrefCount = 0, fHref = firstA.getAttribute("href");
        for (var q = 0; q < innerAs.length; q++) if (innerAs[q].getAttribute("href") === fHref) sameHrefCount++;
        if (sameHrefCount >= 2 || innerAs.length > 1) {
          var aClsSel = cssClassSel(firstA);
          linkSel = aClsSel && aClsSel !== cssClassSel(item0) ? aClsSel : "a";
        } else linkSel = "a";
      }
    }

    // 跨卡片统计被多张不同影片共用的图片 URL -> 判定为占位图/默认图黑名单
    var urlCardMap = {}, sampleN = Math.min(nodes.length, 24);
    for (var ui = 0; ui < sampleN; ui++) {
      var uimgs = queryVis(nodes[ui], "img"), seenInCard = {};
      for (var uj = 0; uj < uimgs.length; uj++) {
        var cands = imgCandList(uimgs[uj]);
        for (var uc = 0; uc < cands.length; uc++) {
          var rawU = cands[uc].v;
          if (!rawU || /^data:image\//i.test(rawU) || seenInCard[rawU]) continue;
          seenInCard[rawU] = true;
          if (!urlCardMap[rawU]) urlCardMap[rawU] = 0;
          urlCardMap[rawU]++;
        }
      }
    }
    var placeholderImgs = [];
    for (var rawKey in urlCardMap) {
      if (urlCardMap[rawKey] >= 3 && sampleN >= 5) {
        placeholderImgs.push(rawKey);
        var absK = absUrl(pageUrl, rawKey);
        if (absK && absK !== rawKey) placeholderImgs.push(absK);
      }
    }
    placeholderImgs = placeholderImgs.slice(0, 24);
    var phMap = {};
    for (var pi = 0; pi < placeholderImgs.length; pi++) phMap[placeholderImgs[pi]] = true;

    // 备注选择器：优先干净的清晰度/集数标签（如「HD中字」「更新至x集」），评分数字作次选
    var allSub = queryVis(item0, "span, em, small, i, p, div, b");
    var bestRSel = "", bestRScore = -999;
    for (var r = 0; r < allSub.length; r++) {
      var rt = cleanTitleText(nodeText(allSub[r]), "") || trim(nodeText(allSub[r]));
      var rawRt = trim(nodeText(allSub[r]));
      if (!rawRt || rawRt.length > 20 || allSub[r].querySelector("a")) continue;
      if (!/(更新至|全\d+集|完结|HD|BD|1080P|720P|高清|蓝光|集全|第\d+集|正片|豆瓣)/i.test(rawRt)) continue;
      var rsc = 10 - rawRt.length * 0.2;
      if (!/豆瓣|分$/.test(rawRt)) rsc += 8;
      if (/^(HD|BD|正片|完结|更新至|超清|高清|蓝光)/i.test(rawRt)) rsc += 5;
      var rsel = cssClassSel(allSub[r]) || "span";
      if (rsc > bestRScore) { bestRScore = rsc; bestRSel = rsel; }
    }
    var remarkSel = bestRSel;

    // 标题候选规则评测（全部基于可见节点 + cleanTitleText 清洗 + 重清洗惩罚 + 高频同值淘汰）
    var titleModes = [];
    if (linkSel || nTag === "A") titleModes.push({ sel: linkSel || "", attr: "title", mode: "linkTitle" });
    titleModes.push({ sel: "a[title]", attr: "title", mode: "subText" });
    // 先从样本卡片自身发现 class 含 title/name 的具体选择器（如 div.v-item-title），排在通用选择器前更精准
    var localTitleSels = [];
    for (var lt = 0; lt < Math.min(nodes.length, 8); lt++) {
      var ltNodes = queryVis(nodes[lt], "[class*='title'], [class*='name']");
      for (var lti = 0; lti < ltNodes.length; lti++) {
        var lts = cssClassSel(ltNodes[lti]);
        if (lts && localTitleSels.indexOf(lts) < 0) localTitleSels.push(lts);
      }
    }
    var clsSelectors = localTitleSels.concat(["[class*='vod-name']", "[class*='title']", "[class*='name']", "h1", "h2", "h3", "h4", "p", "span"]);
    for (var c = 0; c < clsSelectors.length; c++) {
      if (titleModes.length > 40) break;
      titleModes.push({ mode: "subText", sel: clsSelectors[c], attr: "" });
    }
    titleModes.push({ mode: "imgAlt", sel: "img", attr: "alt" });
    titleModes.push({ mode: "anchorText", sel: linkSel || "a", attr: "" });
    titleModes.push({ mode: "ownText", sel: "", attr: "" });

    var bestT = { sel: "", attr: "", score: -999 };
    for (var m = 0; m < titleModes.length; m++) {
      var tm = titleModes[m], ok = 0, seenT = {}, cleanPenalty = 0, longPenalty = 0, validN = 0;
      for (var j = 0; j < Math.min(nodes.length, 20); j++) {
        var nd = nodes[j], target = null;
        if (tm.mode === "linkTitle") target = findDetailAnchor(nd) || queryVis(nd, "a[href]")[0];
        else if (tm.mode === "ownText") target = nd;
        else target = queryVis(nd, tm.sel)[0] || (tm.sel.indexOf("a[") === 0 ? findDetailAnchor(nd) : null);
        var rawVal = "";
        if (tm.mode === "imgAlt") {
          var imgsV = queryVis(nd, "img");
          for (var ii = 0; ii < imgsV.length; ii++) {
            var alt = imgsV[ii].getAttribute("alt") || "";
            if (alt && !hasDomainToken(alt)) { rawVal = alt; break; }
          }
        } else if (target) {
          if (tm.attr) rawVal = target.getAttribute(tm.attr) || "";
          else rawVal = nodeText(target);
        }
        if (!rawVal) continue;
        validN++;
        var rm = "";
        if (remarkSel) { var rEl = queryVis(nd, remarkSel)[0]; if (rEl) rm = trim(nodeText(rEl)); }
        var val = cleanTitleText(rawVal, rm);
        if (val !== trim(rawVal)) cleanPenalty += 0.35;
        if (val.length > 18) longPenalty += 0.8;
        if (titleIsClean(val)) {
          ok++;
          seenT[val] = (seenT[val] || 0) + 1;
        }
      }
      if (ok < 4) continue;
      var maxFreq = 0, distinctCnt = 0;
      for (var tv in seenT) { if (seenT[tv] > maxFreq) maxFreq = seenT[tv]; distinctCnt++; }
      // 同一名称占 40% 以上说明抓到了固定水印/栏目标签，直接淘汰
      if (maxFreq > Math.max(3, Math.min(nodes.length, 20) * 0.4)) continue;
      var scoreT = ok * 3 + Math.min(distinctCnt, ok) * 1.5 - cleanPenalty - longPenalty;
      if (scoreT > bestT.score) bestT = { sel: tm.sel, attr: tm.attr, score: scoreT };
    }

    var titleSel = bestT.sel, titleAttr = bestT.attr;
    return {
      itemSel: best.group.sel,
      linkSel: linkSel,
      titleSel: titleSel,
      titleAttr: titleAttr,
      imgSel: "img",
      imgAttr: "",
      remarkSel: remarkSel,
      placeholderImgs: placeholderImgs
    };
  }

  function extractTitleCandidate(item, a) {
    if (a && a.getAttribute("title") && !hasDomainToken(a.getAttribute("title"))) return trim(a.getAttribute("title"));
    var tEl = queryVis(item, "[class*='title'], [class*='name'], h2, h3, h4")[0];
    if (tEl && nodeText(tEl)) return nodeText(tEl);
    var imgs = queryVis(item, "img");
    for (var i = 0; i < imgs.length; i++) {
      var al = imgs[i].getAttribute("alt") || "";
      if (al && al.length < 50 && !hasDomainToken(al)) return trim(al);
    }
    if (a && nodeText(a)) return nodeText(a);
    return nodeText(item).slice(0, 40);
  }

  function extractItemsWithRule(doc, baseUrl, rule) {
    if (!rule || !rule.itemSel) return [];
    var rawNodes = [];
    try { rawNodes = doc.querySelectorAll(rule.itemSel); } catch (_) { return []; }
    var nodes = [];
    for (var i = 0; i < rawNodes.length; i++) if (!isHiddenEl(rawNodes[i])) nodes.push(rawNodes[i]);
    var items = [], seen = {}, phMap = phMapOfRule(rule);
    for (var k = 0; k < nodes.length && items.length < 120; k++) {
      var n = nodes[k];
      // 跳过嵌套在已收集卡片内部的子卡片节点
      var nested = false;
      for (var p = 0; p < k; p++) {
        if (n !== nodes[p] && (n.compareDocumentPosition ? (n.compareDocumentPosition(nodes[p]) & 16) : false)) { nested = true; break; }
      }
      if (nested) continue;
      var a = pickCardAnchor(n, rule.linkSel, rule.itemSel);
      if (!a) continue;
      var href = a.getAttribute("href") || "";
      if (!isContentHref(href)) continue;
      var url = absUrl(baseUrl, href);
      if (!url || seen[url]) continue;
      var remark = "";
      if (rule.remarkSel) { var rEl = queryVis(n, rule.remarkSel)[0]; if (rEl) remark = trim(nodeText(rEl)).slice(0, 24); }
      var title = "";
      var tEl = rule.titleSel ? queryVis(n, rule.titleSel)[0] : null;
      if (tEl) title = rule.titleAttr ? (tEl.getAttribute(rule.titleAttr) || "") : nodeText(tEl);
      title = cleanTitleText(title, remark);
      if (!titleIsClean(title)) {
        var altT = a.getAttribute("title") || "";
        if (titleIsClean(cleanTitleText(altT, remark))) title = cleanTitleText(altT, remark);
      }
      if (!titleIsClean(title)) title = cleanTitleText(nodeText(a), remark);
      if (!titleIsClean(title)) continue;
      var pic = bestCoverInCard(n, baseUrl, phMap);
      seen[url] = true;
      items.push({ title: title, url: url, cover: pic, remark: remark });
    }
    return items;
  }

  /* ---------- 3. 分页模板与筛选维度推断 ---------- */
  function inferPageTemplates(doc, catUrl) {
    var tpls = [];
    function push(u) { if (u && tpls.indexOf(u) < 0) tpls.push(u); }
    if (catUrl.indexOf("{page}") >= 0) { push(catUrl); return tpls; }

    var links = doc.querySelectorAll("a[href]");
    var page2Href = "";
    for (var i = 0; i < links.length; i++) {
      var t = nodeText(links[i]);
      var h = links[i].getAttribute("href") || "";
      if (/^(2|02)$/.test(t) || /(下一页|下页|next|下一頁)/i.test(t)) {
        // 优先精确页码 2 的链接（下一页链接可能带参数不稳定，也可直接用）
        if (/^(2|02)$/.test(t)) { page2Href = h; break; }
        if (!page2Href && isContentHref(h)) page2Href = h;
      }
    }
    if (page2Href) {
      var p2 = absUrl(catUrl, page2Href);
      // 从 p2 与 catUrl 的差异中抽象出 {page}
      // 常见模式：?page=2 / &page=2 / /page/2 / -2.html / /2.html
      var m = p2.match(/([?&](?:page|p|pg|pn)=)2(&|$)/i);
      if (m) {
        var key = m[1];
        push(p2.replace(new RegExp("([?&](?:page|p|pg|pn)=)2(&|$)", "i"), key + "{page}$2"));
      } else {
        var m2 = p2.match(/\/page\/2(\/|\.html|$)/i) || p2.match(/\/2\.html$/);
        if (m2) {
          push(p2.replace(m2[0], m2[0].replace("2", "{page}")));
        } else {
          var m3 = p2.match(/^(.*?)([-_\/])(2)(\.html?|\/.*)$/);
          if (m3 && catUrl.indexOf(m3[1]) === 0) push(m3[1] + m3[2] + "{page}" + m3[4]);
        }
      }
    }
    // 兜底常见模板
    var uObjSep = catUrl.indexOf("?") >= 0 ? "&" : "?";
    push(catUrl + uObjSep + "page={page}");
    if (/\/$/.test(catUrl)) push(catUrl + "page/{page}.html");
    push(catUrl + "/page/{page}");
    return tpls;
  }

  function extractFilterGroups(doc, baseUrl) {
    var groups = [];
    // 查找常见的筛选维度行容器
    var rowCands = doc.querySelectorAll("dl, li, .filter-row, .screen-row, .condition-item, [class*='filter'], [class*='condition'], [class*='screen']");
    var usedContainer = [], seenGroupName = {};
    for (var i = 0; i < rowCands.length; i++) {
      var box = rowCands[i];
      // 如果父容器已被选中（避免外层 div 和内层 li 重复识别），跳过太宽泛的外层
      if (box.querySelectorAll("dl, li").length > 0 && !/^DL$/i.test(box.tagName)) continue;
      var as = box.querySelectorAll("a[href]");
      if (as.length < 4 || as.length > 80) continue;
      // 该行的链接文本不能大多相同，且要有一致的 href 参数结构
      var labelEl = box.querySelector("dt, strong, b, .label, .tit, .name, span:first-child");
      var label = labelEl ? nodeText(labelEl).replace(/[:：\s]/g, "") : "";
      var firstA = as[0], sampleHref = firstA.getAttribute("href") || "";
      // 过滤导航栏一整排（如果 label 为空且链接数 > 20 且跨页面域，过滤维度链接一般共享参数名前缀）
      var paramPrefix = "";
      // 优先取非"全部"链接的 query 参数名作为维度参数
      for (var pj = 0; pj < Math.min(as.length, 10); pj++) {
        var ht = as[pj].getAttribute("href") || "";
        var hmt = ht.match(/[?&]([^=&]+)=/);
        if (hmt && !/^(page|p)$/i.test(hmt[1])) { paramPrefix = hmt[1]; break; }
      }
      var sameParamCount = 0, labels = [], numericOnly = 0, nonEmptyLabels = 0;
      // 路径型筛选的首段前缀（如 /show/）
      var firstNonAllHref = "";
      for (var fk = 0; fk < Math.min(as.length, 10); fk++) { var fh = as[fk].getAttribute("href") || ""; if (!/^(全部|默认|不限)$/.test(nodeText(as[fk]))) { firstNonAllHref = fh; break; } }
      var pClean = firstNonAllHref.split("?")[0].replace(/^https?:\/\/[^/]+/i, "");
      var pSegs = pClean.split("/").filter(Boolean);
      var pathDir = pSegs.length ? ("/" + pSegs[0] + (pSegs[1] && /^\d+$/.test(pSegs[1]) ? "/" + pSegs[1] : "") + "/") : "";
      for (var j = 0; j < Math.min(as.length, 40); j++) {
        var h = as[j].getAttribute("href") || "";
        var t = nodeText(as[j]);
        if (/^\d+$/.test(t)) numericOnly++;
        if (t) nonEmptyLabels++;
        if (paramPrefix && h.indexOf(paramPrefix + "=") >= 0) sameParamCount++;
        else if (!paramPrefix && pathDir && h.indexOf(pathDir) >= 0) sameParamCount++;
      }
      // 有显式 <dt>/label 标签名的 <dl> 筛选块放宽 URL 前缀限制；无标签的 class 容器要求结构一致性
      if (!label && sameParamCount < 4) continue;
      // 排除纯分页页码链接组（文本几乎全是数字 1 2 3 且标签为空）
      if (nonEmptyLabels > 0 && numericOnly >= nonEmptyLabels * 0.8 && !label) continue;
      // 必须排除已识别的纯分类导航（例如链接全是不同目录路径）
      if (label.length > 8 || /登录|注册|搜索/.test(label)) label = "";
      var gName = label || (paramPrefix === "year" ? "年份" : paramPrefix === "area" ? "地区" : paramPrefix === "sort" ? "排序" : "筛选" + (groups.length + 1));
      if (seenGroupName[gName]) continue;
      var opts = [], optSeen = {};
      for (var k = 0; k < Math.min(as.length, 30); k++) {
        var oa = as[k], ot = nodeText(oa), oh = oa.getAttribute("href") || "";
        if (!ot || ot.length > 16 || !isContentHref(oh)) continue;
        var ou = absUrl(baseUrl, oh);
        if (!ou || optSeen[ou]) continue;
        optSeen[ou] = true;
        opts.push({ label: ot, value: ou });
      }
      if (opts.length < 4) continue;
      seenGroupName[gName] = true;
      groups.push({ name: gName, key: "f" + (groups.length + 1), options: opts });
      if (groups.length >= 6) break;
    }
    return groups;
  }

  /* ---------- 4. 搜索规则推断（真实请求验证） ---------- */
  function buildSearchCandidates(doc, homeUrl, userSearchUrl) {
    var list = [];
    function push(tpl, method, bodyTpl) {
      if (!tpl) return;
      for (var i = 0; i < list.length; i++) if (list[i].tpl === tpl && list[i].method === method) return;
      list.push({ tpl: tpl, method: method || "GET", bodyTpl: bodyTpl || "" });
    }
    if (userSearchUrl) {
      var u = trim(userSearchUrl);
      if (/\{(key|wd|q|keyword)\}/i.test(u)) u = u.replace(/\{(key|wd|q|keyword)\}/gi, "{key}");
      else u = u + (u.indexOf("?") >= 0 ? "&" : "?") + "s={key}";
      push(u, "GET");
    }
    var forms = doc.querySelectorAll("form");
    for (var i = 0; i < forms.length; i++) {
      var f = forms[i], inputs = f.querySelectorAll("input[name]");
      var keyInput = null;
      for (var j = 0; j < inputs.length; j++) {
        var inp = inputs[j], nm = inp.getAttribute("name") || "", tp = (inp.getAttribute("type") || "").toLowerCase();
        if (tp === "hidden" || tp === "submit" || tp === "button") continue;
        if (/(wd|key|q|s|search|keyword)/i.test(nm)) { keyInput = inp; break; }
        if (!keyInput && tp !== "checkbox" && tp !== "radio") keyInput = inp;
      }
      if (!keyInput) continue;
      var action = absUrl(homeUrl, f.getAttribute("action") || homeUrl);
      var method = (f.getAttribute("method") || "get").toUpperCase();
      var params = [];
      for (var k = 0; k < inputs.length; k++) {
        var ii = inputs[k], nn = ii.getAttribute("name");
        if (!nn) continue;
        if (ii === keyInput) params.push(encodeURIComponent(nn) + "={key}");
        else if ((ii.getAttribute("type") || "").toLowerCase() === "hidden") params.push(encodeURIComponent(nn) + "=" + encodeURIComponent(ii.getAttribute("value") || ""));
      }
      if (method === "POST") push(action, "POST", params.join("&"));
      else push(action + (action.indexOf("?") >= 0 ? "&" : "?") + params.join("&"), "GET");
    }
    // 常见影视站搜索 URL 兜底
    var origin = originOf(homeUrl);
    push(origin + "/vodsearch.html?wd={key}", "GET");
    push(origin + "/index.php/vod/search.html?wd={key}", "GET");
    push(origin + "/vodsearch/-------------.html?wd={key}", "GET");
    push(origin + "/search?q={key}", "GET");
    push(origin + "/?s={key}", "GET");
    return list.slice(0, 10);
  }

  function buildSearchUrlWithKeyword(tpl, kw) {
    return tpl.replace(/\{key\}/g, encodeURIComponent(kw)).replace(/\{page\}/g, "1");
  }

  /* ---------- 5. 详情页与多线路剧集规则推断 ---------- */
  function inferDetailRule(doc, detailUrl) {
    // 标题
    var titleSel = "";
    var tCands = doc.querySelectorAll("h1, h2.title, [class*='detail-title'], [class*='vod-name'], [class*='detail-name'], [class*='info'] h2, [class*='title'] h2");
    for (var i = 0; i < Math.min(tCands.length, 30); i++) {
      var tEl = tCands[i]; if (isHiddenEl(tEl) || tEl.querySelectorAll("a").length > 3) continue;
      var ht = cleanTitleText(nodeText(tEl), "");
      // 若内部含 style 反爬块，尝试其中非隐藏 strong
      if (!titleIsClean(ht)) { var strs = tEl.querySelectorAll("strong,span"); for (var sti = 0; sti < strs.length; sti++) { if (!isHiddenEl(strs[sti])) { var sht = cleanTitleText(nodeText(strs[sti]), ""); if (titleIsClean(sht) && sht.length >= 2 && sht.length <= 24) { tEl = strs[sti]; ht = sht; break; } } } }
      if (titleIsClean(ht) && ht.length <= 28) { titleSel = cssClassSel(tEl) || tEl.tagName.toLowerCase(); break; }
    }

    // 封面：详情信息区中最像海报的 img
    var imgCands = doc.querySelectorAll("img"), bestImg = null, bestImgScore = -1;
    for (var j = 0; j < Math.min(imgCands.length, 80); j++) {
      var im = imgCands[j];
      if (isHiddenEl(im)) continue;
      var src = bestImgCandidateUrl(im, detailUrl, {}) || "";
      if (!src || /logo|icon|avatar|qrcode|weixin|wx\.|\/app\/|placeholder/i.test(src)) continue;
      var sc = 1;
      if (im.closest("[class*='pic'], [class*='cover'], [class*='detail'], [class*='info'], [class*='content']")) sc += 5;
      if (/upload|pic|cover|poster|\.jpg|\.webp/i.test(src)) sc += 3;
      var w = parseInt(im.getAttribute("width") || "0", 10), h = parseInt(im.getAttribute("height") || "0", 10);
      if (w >= 100 || h >= 120) sc += 4;
      if (sc > bestImgScore) { bestImgScore = sc; bestImg = im; }
    }
    var coverSel = bestImg ? selPathFor(bestImg, doc, 3) : "img";

    // 简介
    var descSel = "", descScore = -1;
    var dCands = doc.querySelectorAll("[class*='desc'], [class*='intro'], [class*='plot'], [class*='brief'], [class*='content'], [class*='detail'], p");
    for (var d = 0; d < Math.min(dCands.length, 120); d++) {
      var de = dCands[d], txt = nodeText(de);
      if (txt.length < 15 || txt.length > 3000) continue;
      if (txt.length > 2500 && de.querySelectorAll("a").length > 20) continue;
      var linkDensity = nodeText(de).length ? Array.from(de.querySelectorAll("a")).reduce(function (a, x) { return a + nodeText(x).length; }, 0) / txt.length : 0;
      if (linkDensity > 0.6) continue;
      var sc2 = Math.min(txt.length, 200) - linkDensity * 200;
      if (/desc|intro|plot|brief/i.test(String(de.className || ""))) sc2 += 60;
      if (sc2 > descScore) { descScore = sc2; descSel = selPathFor(de, doc, 3); }
    }

    // 剧集链接收集与线路容器识别
    var allAs = Array.prototype.slice.call(doc.querySelectorAll("a[href]"));
    function isEpAnchor(a) {
      var t = nodeText(a), h = a.getAttribute("href") || "";
      if (!isContentHref(h) || t.length > 25) return false;
      if (/^(首页|分类|电影|电视剧|动漫|综艺|更多|排行榜|最新|推荐|标签|专题)$/i.test(t)) return false;
      var epText = /(第\s*\d+\s*[集话期]|^\d{1,4}$|正片|预告|HD|BD|1080P|720P|超清|高清|国语|粤语|日语|中字|全集|完结|立即播放)/i.test(t);
      var playHref = /(\/play\/|\/watch\/|vodplay|\/player\/|[?&](?:ep|play|vid|episode)=|\/\d+-\d+-\d+|\/ep\/|\/video\/)/i.test(h);
      if (playHref && t.length >= 1 && t.length <= 25) return true;
      if (epText && h !== detailUrl) {
        // 链接与当前详情页 URL 有一定关联，或具有播放链接路径特征
        var baseD = detailUrl.split("/").slice(-1)[0].replace(/\D/g, "");
        if (playHref || (baseD && h.indexOf(baseD.slice(0, Math.min(3, baseD.length))) >= 0) || /^\d{1,4}$/.test(t)) return true;
      }
      return false;
    }
    var epAnchors = allAs.filter(isEpAnchor);
    var distinctEp = {};
    epAnchors.forEach(function (a) { distinctEp[absUrl(detailUrl, a.getAttribute("href"))] = true; });

    // 按候选剧集块分组（识别多线路）
    var containerSels = [], usedLinks = [];
    var blockCands = doc.querySelectorAll("ul, .playlist, .play-list, [class*='playlist'], [class*='episodes'], [class*='episode'], [class*='num-list'], [class*='play-list'], [class*='anthology']");
    var scoredBlocks = [];
    for (var b = 0; b < blockCands.length; b++) {
      var blk = blockCands[b], matched = [];
      for (var e = 0; e < epAnchors.length; e++) if (blk.contains(epAnchors[e])) matched.push(epAnchors[e]);
      if (matched.length >= 2) scoredBlocks.push({ el: blk, links: matched });
    }
    // 选出互不嵌套的最大覆盖块（优先语义类名 playlist/episode，再选普通 ul/div）
    scoredBlocks.sort(function (a, b) {
      var sa = (String(a.el.className || "").match(/playlist|episode|play-list|num-list/i) ? 30 : 0) + a.links.length;
      var sb = (String(b.el.className || "").match(/playlist|episode|play-list|num-list/i) ? 30 : 0) + b.links.length;
      return sb - sa;
    });
    var chosenBlocks = [];
    for (var c = 0; c < scoredBlocks.length && chosenBlocks.length < 8; c++) {
      var cb = scoredBlocks[c];
      var overlap = false;
      for (var cc = 0; cc < chosenBlocks.length; cc++) {
        var ob = chosenBlocks[cc];
        if (ob.el.contains(cb.el) || cb.el.contains(ob.el)) { overlap = true; break; }
        // 若两块共享大量链接则跳过
        var same = 0;
        cb.links.slice(0, 10).forEach(function (x) { if (ob.links.indexOf(x) >= 0) same++; });
        if (same >= 3) { overlap = true; break; }
      }
      if (!overlap) chosenBlocks.push(cb);
    }
    for (var k = 0; k < chosenBlocks.length; k++) {
      var sel = selPathFor(chosenBlocks[k].el, doc, 3);
      if (sel && containerSels.indexOf(sel) < 0) containerSels.push(sel);
    }

    return {
      titleSel: titleSel,
      coverSel: coverSel,
      descSel: descSel,
      lineSels: containerSels,
      hasPlayHrefFeature: /(\/play\/|\/watch\/|vodplay|[?&]play=)/i.test(detailUrl) ? true : undefined
    };
  }

  /* ---------- 6. 播放地址提取（浏览器预验证，与沙箱算法逻辑一致） ---------- */
  function extractPlayCandidates(html, pageUrl) {
    var urls = [];
    function add(u) {
      if (!u) return;
      u = trim(String(u)).replace(/\\u([0-9a-fA-F]{4})/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); })
        .replace(/\\+\//g, "/").replace(/&amp;/g, "&").replace(/&#0?38;/g, "&");
      if (/^https?%3a%2f%2f/i.test(u)) { try { u = decodeURIComponent(u); } catch (_) {} }
      u = u.replace(/\\+\//g, "/");
      if (!/^https?:\/\//i.test(u)) u = absUrl(pageUrl, u);
      if (!/^https?:\/\//i.test(u)) return;
      if (/\.(jpg|jpeg|png|gif|css|js|webp)(\?|$)/i.test(u)) return;
      if (urls.indexOf(u) < 0) urls.push(u);
    }
    var i, m;
    // 1) <video src> / <source src>
    var reTag = /<(?:video|source)\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']/gi;
    while ((m = reTag.exec(html))) if (/m3u8|mp4|flv|m3u/i.test(m[1]) || /^https?:\/\//i.test(m[1])) add(m[1]);

    // 2) JSON / JS 变量里的 url / playUrl / videoUrl 字段（苹果CMS player_aaaa 等）
    var reVar = /["']?(?:url|playUrl|videoUrl|play_url|file)\s*["']?\s*:\s*["']([^"']{6,600})["']/gi;
    while ((m = reVar.exec(html))) {
      var v = m[1];
      var vc = v.replace(/\\\//g, "/").replace(/\\u0026/g, "&"); if (/\.(m3u8|mp4|flv)/i.test(vc) || /m3u8|hls|api_/i.test(vc) || vc.indexOf("%2F") >= 0) add(v);
    }

    // 3) 通用 m3u8/mp4 地址匹配（优先 m3u8）
    var reAbs = /https?:\/\/[^\s"'<>\\()\[\]{},]+?\.(?:m3u8|mp4)(?:\?[^\s"'<>\\()\[\]{},]*)?/gi;
    while ((m = reAbs.exec(html))) add(m[0]);
    var reRel = /["'\s(](\/[^\s"'<>\\()\[\]{},]+?\.(?:m3u8|mp4)(?:\?[^\s"'<>\\()\[\]{},]*)?)["'\s)]/gi;
    while ((m = reRel.exec(html))) add(m[1]);

    // 排序：m3u8 优先、非广告优先
    urls.sort(function (a, b) {
      var sa = (/m3u8/i.test(a) ? 20 : 0) - (/\.ts(\?|$)/i.test(a) ? 50 : 0) - (/(ad|adv|logo|intro| trailer)/i.test(a) ? 5 : 0);
      var sb = (/m3u8/i.test(b) ? 20 : 0) - (/\.ts(\?|$)/i.test(b) ? 50 : 0) - (/(ad|adv|logo|intro| trailer)/i.test(b) ? 5 : 0);
      return sb - sa;
    });
    return urls;
  }
  function tryDecodeURIComponent(s) { try { return decodeURIComponent(s); } catch (_) { return s; } }

  function probePlayUrl(playPageUrl, referer, allowRender) {
    function finishFromRender(staticUrls, htmlLen) {
      return renderPage(playPageUrl, { waitMs: 3400, scriptWaitMs: 1400, needDom: false }).then(function (r) {
        var u = (r.mediaUrls || []).filter(function (x) { return /\.(m3u8|mp4|flv|m3u)/i.test(x); });
        var fromHtml = extractPlayCandidates(r.html || "", r.url || playPageUrl);
        u.forEach(function (x) { if (staticUrls.indexOf(x) < 0) staticUrls.unshift(x); });
        fromHtml.forEach(function (x) { if (staticUrls.indexOf(x) < 0) staticUrls.push(x); });
        return { urls: staticUrls, htmlLen: (r.html || "").length || htmlLen, rendered: true };
      }).catch(function () { return { urls: staticUrls, htmlLen: htmlLen, rendered: false }; });
    }
    return httpGetHtml(playPageUrl, referer || playPageUrl, { timeoutMs: 9000, retries: 1 }).then(function (html) {
      var urls = extractPlayCandidates(html, playPageUrl);
      if (urls.length) return { urls: urls, htmlLen: html.length };
      var doc = parseDoc(html), frames = doc.querySelectorAll("iframe[src]");
      var frameUrls = [];
      for (var i = 0; i < frames.length && frameUrls.length < 3; i++) {
        var fs = frames[i].getAttribute("src") || "";
        if (!fs || /^(about:|javascript:)/i.test(fs)) continue;
        var fu = absUrl(playPageUrl, fs);
        if (frameUrls.indexOf(fu) < 0) frameUrls.push(fu);
      }
      return Promise.all(frameUrls.map(function (fu) {
        return httpGetHtml(fu, playPageUrl, { timeoutMs: 8000, retries: 0, silent: true }).then(function (ih) {
          return extractPlayCandidates(ih, fu) || [];
        }).catch(function () { return []; });
      })).then(function (allRes) {
        var res = [];
        (allRes || []).forEach(function (a) { a.forEach(function (u) { if (res.indexOf(u) < 0) res.push(u); }); });
        res = res.slice(0, 8);
        if (res.length) return { urls: res, htmlLen: html.length, triedFrames: frameUrls.length };
        if (!allowRender) return { urls: res, htmlLen: html.length, triedFrames: frameUrls.length };
        return finishFromRender(res, html.length);
      });
    }).catch(function (e) {
      if (!allowRender) throw e;
      return finishFromRender([], 0);
    });
  }

  /* ---------- 7. 沙箱 main.js 代码生成（自带 CSS 选择器树引擎 + 播放地址提取器） ---------- */
  function buildModuleMainJs(rules) {
    if (!rules.jsRules) {
      rules.jsRules = {
        list: "return ctx.extractList(html, pageUrl);",
        search: "return ctx.extractSearch(html, pageUrl);",
        detail: "return ctx.buildDetail(html, pageUrl, lineIndex);",
        play: "return ctx.extractVideo(html, pageUrl);"
      };
    }
    var rulesJson = JSON.stringify(rules);
    var code = [
      "// 由源构工坊「直链速建」免 AI 自动抓取生成 · JS 规则 + 沙箱渲染双引擎普通视频源",
      "var RULES = " + rulesJson + ";",
      "var SITE = RULES.site;",
      "var HOME = RULES.homeUrl;",
      "var UA = " + JSON.stringify(UA) + ";",
      "var _pageTplMemo = {};",
      "var _jsFnCache = {};",

      "function absUrl(base, ref) {",
      "  ref = String(ref || '').replace(/^\\s+|\\s+$/g, '');",
      "  if (!ref) return '';",
      "  if (ref.charAt(0) === '#' || ref.indexOf('#/') === 0) return String(base).split('#')[0] + ref;",
      "  if (/^https?:\\/\\//i.test(ref)) return ref;",
      "  if (ref.indexOf('//') === 0) return (String(base).indexOf('https:') === 0 ? 'https:' : 'http:') + ref;",
      "  try { return host.resolveUrl(base, ref); } catch (e) {}",
      "  var m = String(base).match(/^(https?:\\/\\/[^\\/]+)/i);",
      "  var origin = m ? m[1] : SITE;",
      "  if (ref.charAt(0) === '/') return origin + ref;",
      "  var b = String(base).split('#')[0].split('?')[0];",
      "  if (b.charAt(b.length - 1) !== '/') b = b.substring(0, b.lastIndexOf('/') + 1);",
      "  return b + ref;",
      "}",

      "function httpText(url, referer, method, body, ctype) {",
      "  var opts = { url: url, method: method || 'GET', timeoutMs: 10000, okHttpFallback: true, maxBodyBytes: 8 * 1024 * 1024, headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'zh-CN,zh;q=0.9' } };",
      "  var ref = referer || HOME; opts.headers.Referer = ref; opts.referer = ref; opts.userAgent = UA;",
      "  if (body != null) { opts.body = body; opts.headers['Content-Type'] = ctype || 'application/x-www-form-urlencoded; charset=UTF-8'; }",
      "  var lastErr = null;",
      "  for (var i = 0; i < 2; i++) {",
      "    try {",
      "      var r = host.fetch(opts);",
      "      if (!r) throw new Error('无响应: ' + url);",
      "      var txt = '';",
      "      if (typeof r.body === 'string') txt = r.body; else if (r.body != null) txt = host.utf8Decode(r.body);",
      "      var st = Number(r.status || 0);",
      "      if (st >= 200 && st < 400) return txt;",
      "      lastErr = new Error('HTTP ' + st + ' ' + url);",
      "      if (st >= 400) break;",
      "    } catch (e) { lastErr = e; }",
      "    try { host.sleep(200); } catch (es) {}",
      "  }",
      "  if ((method || 'GET') === 'GET' && typeof host.webRender === 'function') {",
      "    try { var rFallback = host.webRender(url, { waitMs: 2600, script: '', scriptWaitMs: 1200, needDom: false }); if (typeof rFallback === 'string') rFallback = JSON.parse(rFallback); if (rFallback && rFallback.html && rFallback.html.length > 300) return rFallback.html; } catch (ef) {}",
      "  }",
      "  throw lastErr || new Error('请求失败 ' + url);",
      "}",
      "",
      // 浏览器 JS 渲染接口：调内置 WebView / Edge headless 渲染并捕获真实媒体请求
      "function renderPageObj(url, script, waitMs, scriptWaitMs, needDom) {",
      "  if (typeof host.webRender !== 'function') return null;",
      "  try {",
      "    var r = host.webRender(url, { waitMs: waitMs || 3000, script: script || '', scriptWaitMs: scriptWaitMs || 1400, needDom: needDom !== false, headers: { Referer: SITE + '/' } });",
      "    if (typeof r === 'string') r = JSON.parse(r);",
      "    if (!r || !r.html) return null;",
      "    return r;",
      "  } catch (e) { return null; }",
      "}",

      // JS 规则代码执行器（在沙箱内 new Function 执行规则代码段）
      "function runJsRule(key, ctxObj, fallbackFn) {",
      "  var jsCode = (RULES.jsRules && RULES.jsRules[key]) || '';",
      "  if (jsCode) {",
      "    try {",
      "      var fn = _jsFnCache[key] || (_jsFnCache[key] = new Function('ctx', 'html', 'json', 'pageUrl', 'baseUrl', 'lineIndex', jsCode));",
      "      var v = fn(ctxObj, ctxObj.html || '', ctxObj.json || null, ctxObj.pageUrl || '', ctxObj.baseUrl || HOME, ctxObj.lineIndex || 0);",
      "      if (v !== undefined && v !== null) return v;",
      "    } catch (e) {}",
      "  }",
      "  return fallbackFn();",
      "}",

      "function parseHtmlTree(html) { return host.parseHtml(html); }",
      "function ownOrFullText(n) {",
      "  if (!n) return '';",
      "  var tg = String(n.tag || '').toLowerCase(); if (tg === 'style' || tg === 'script' || tg === 'noscript') return '';",
      "  var cs = n.children || []; var s = (n.text && cs.length === 0) ? String(n.text) : (n.text || '');",
      "  for (var i = 0; i < cs.length; i++) s += ' ' + ownOrFullText(cs[i]);",
      "  return s.replace(/\\s+/g, ' ').replace(/^\\s+|\\s+$/g, '');",
      "}",
      "function nodeText(n) {",
      "  if (!n) return '';",
      "  var cs = n.children || [];",
      "  if (!cs.length) return String(n.text || '').replace(/\\s+/g, ' ').replace(/^\\s+|\\s+$/g, '');",
      "  return ownOrFullText(n);",
      "}",

      "function matchSimple(n, s) {",
      "  if (!n || !n.tag) return false; s = String(s || '').trim(); if (!s || s === '*') return true;",
      "  var rest = s, tagM = rest.match(/^[a-zA-Z0-9\\-*]+/);",
      "  if (tagM) { var t = tagM[0].toLowerCase(); if (t !== '*' && n.tag !== t) return false; rest = rest.substring(tagM[0].length); }",
      "  var tokenRe = /([.#]?[A-Za-z_-][\\w-]*|\\[[^\\]]+\\])/g, tm;",
      "  while ((tm = tokenRe.exec(rest))) {",
      "    var tok = tm[0];",
      "    if (tok.charAt(0) === '#') { if (!n.attrs || n.attrs.id !== tok.substring(1)) return false; }",
      "    else if (tok.charAt(0) === '.') { var cls = (n.attrs && n.attrs['class']) || '', want = tok.substring(1), ok = false, parts = cls.split(/\\s+/); for (var i = 0; i < parts.length; i++) if (parts[i] === want) { ok = true; break; } if (!ok) return false; }",
      "    else if (tok.charAt(0) === '[') {",
      "      var inner = tok.substring(1, tok.length - 1), mi = inner.indexOf('=');",
      "      if (mi < 0) { if (!n.attrs || !(inner in n.attrs)) return false; }",
      "      else { var hasStar = inner.charAt(mi - 1) === '*', an = inner.substring(0, hasStar ? mi - 1 : mi).trim(), av = inner.substring(mi + 1).replace(/^['\"]|['\"]$/g, ''), realAv = (n.attrs && n.attrs[an]) || ''; if (hasStar) { if (realAv.indexOf(av) < 0) return false; } else if (realAv !== av) return false; }",
      "    }",
      "  }",
      "  return true;",
      "}",
      "function parseSelector(sel) {",
      "  var raw = String(sel || '').trim(); if (!raw) return [];",
      "  var tokens = raw.replace(/\\s*>\\s*/g, ' > ').split(/\\s+/), parts = [];",
      "  for (var i = 0; i < tokens.length; i++) { var t = tokens[i]; if (!t) continue; if (t === '>') { if (parts.length) parts[parts.length - 1].childNext = true; continue; } parts.push({ sel: t, childNext: false }); }",
      "  return parts;",
      "}",
      "var _selCache = {};",
      "function getSelParts(sel) { return _selCache[sel] || (_selCache[sel] = parseSelector(sel)); }",
      "function matchesChain(n, anc, parts, pi) {",
      "  if (pi < 0) return true; if (!matchSimple(n, parts[pi].sel)) return false; if (pi === 0) return true;",
      "  if (parts[pi - 1].childNext) return anc.length > 0 ? matchesChain(anc[anc.length - 1], anc.slice(0, -1), parts, pi - 1) : false;",
      "  for (var i = anc.length - 1; i >= 0; i--) { if (matchesChain(anc[i], anc.slice(0, i), parts, pi - 1)) return true; }",
      "  return false;",
      "}",
      "function isHiddenTree(n) {",
      "  if (!n || !n.attrs) return false;",
      "  var st = n.attrs.style || ''; if (/display\\s*:\\s*none|visibility\\s*:\\s*hidden/i.test(st)) return true;",
      "  if (n.attrs.hidden !== undefined) return true;",
      "  var id = n.attrs.id || ''; if (/^(noneCoverImg|noneTitle|noneImg|dummyCover|placeholderImg)$/i.test(id)) return true;",
      "  return false;",
      "}",
      "function queryAll(root, sel) {",
      "  var parts = getSelParts(sel), out = []; if (!parts.length || !root) return out;",
      "  (function dfs(n, parents, ancHidden) {",
      "    var hid = ancHidden || isHiddenTree(n);",
      "    if (!hid && matchesChain(n, parents, parts, parts.length - 1)) out.push(n);",
      "    var cs = n.children || []; for (var i = 0; i < cs.length; i++) { parents.push(n); dfs(cs[i], parents, hid); parents.pop(); }",
      "  })(root, [], false);",
      "  return out;",
      "}",
      "function queryCards(root, sel) {",
      "  var parts = getSelParts(sel), out = []; if (!parts.length || !root) return out;",
      "  (function dfs(n, parents, ancHidden, inMatch) {",
      "    var hid = ancHidden || isHiddenTree(n);",
      "    if (!hid) { var m = matchesChain(n, parents, parts, parts.length - 1); if (m && !inMatch) { out.push(n); inMatch = true; } }",
      "    var cs = n.children || []; for (var i = 0; i < cs.length; i++) { parents.push(n); dfs(cs[i], parents, hid, inMatch); parents.pop(); }",
      "  })(root, [], false, false);",
      "  return out;",
      "}",
      "function queryAllDeep(root, sel) {",
      "  var parts = getSelParts(sel), out = []; if (!parts.length || !root) return out;",
      "  (function dfs(n, parents) {",
      "    var tg = String(n.tag || '').toLowerCase(); if (tg === 'script' || tg === 'style' || tg === 'noscript') return;",
      "    if (matchesChain(n, parents, parts, parts.length - 1)) out.push(n);",
      "    var cs = n.children || []; for (var i = 0; i < cs.length; i++) { parents.push(n); dfs(cs[i], parents); parents.pop(); }",
      "  })(root, []);",
      "  return out;",
      "}",
      "function attrOf(n, attrs) { if (!n || !n.attrs) return ''; for (var i = 0; i < attrs.length; i++) { var v = n.attrs[attrs[i]]; if (v) return v; } return ''; }",
      "function cleanTitleText(s, remark) {",
      "  s = String(s == null ? '' : s); try { if (s.normalize) s = s.normalize('NFKC'); } catch (e0) {}",
      "  s = s.replace(/\\s+/g, ' ').replace(/^\\s+|\\s+$/g, '');",
      "  s = s.replace(/(?:[\\u4e00-\\u9fa5A-Za-z0-9]{1,12}-)?[a-zA-Z0-9-]{2,}\\.(?:com|net|cc|org|me|io|co|vip|app|xyz|link|site|tv|fun|top|online|live|cn|la|so|ai)(?:[-_][a-zA-Z0-9]+)*/gi, ' ');",
      "  var tagRe = /^(?:豆瓣\\s*[:：]?\\s*\\d+(?:\\.\\d+)?\\s*分?|豆瓣|评分\\s*\\d+(?:\\.\\d+)?|\\d+\\.\\d+分|HD中字|HD高清|正片|1080[Pp]|720[Pp]|蓝光|超清|高清版|免费观看|更新至(?:HD|BD|第?\\d+集?|全\\d+集)?|全\\s*\\d+\\s*集|已完结)(?=\\s|[^\\u4e00-\\u9fa5A-Za-z0-9]|$)/;",
      "  var tailRe = /(?:豆瓣\\s*[:：]?\\s*\\d+(?:\\.\\d+)?\\s*分?|\\d+\\.\\d+分|HD中字|HD高清|正片|1080[Pp]|720[Pp])$/;",
      "  for (var k = 0; k < 6; k++) { var prev = s; s = s.replace(tagRe, '').replace(tailRe, '').replace(/\\s+/g, ' ').replace(/^[\\s\\-_|·:：,，]+|[\\s\\-_|·:：,，]+$/g, ''); if (remark && remark.length >= 2 && s.indexOf(remark) === 0 && s.length > remark.length) s = s.substring(remark.length).replace(/^\\s+/, ''); if (s === prev) break; }",
      "  if (remark && remark.length >= 2 && !/^\\d+$/.test(remark) && s.indexOf(remark + ' ') === 0) s = s.substring(remark.length).replace(/^\\s+/, '');",
      "  var compact = s.replace(/\\s+/g, '');",
      "  if (compact.length >= 4 && compact.length % 2 === 0) { var h = compact.substring(0, compact.length / 2); if (compact === h + h) s = h; }",
      "  return s;",
      "}",
      "function hasDomainToken(s) { return /[a-zA-Z0-9-]{2,}\\.(?:com|net|cc|org|me|io|co|vip|app|xyz|link|site|tv|fun|top|online|live|cn|la|so|ai)(?![a-zA-Z])/i.test(String(s || '')); }",
      "function titleIsClean(t) { t = String(t || ''); return t.length >= 2 && t.length <= 42 && !hasDomainToken(t) && !/(?:下载|安装).*(?:APP|app|客户端)|APP下载|官方APP|扫码安装/i.test(t) && !/^(HD中字|HD|正片|高清|超清|免费|立即播放|立即观看|详情|播放|观看|在线播放|更多|查看)$/i.test(t); }",
      "function isPlaceholderImgUrl(u) { u = String(u || ''); return !u || /^about:blank/i.test(u) || /^data:image\\//i.test(u) || /placeholder|loading|lazy[_-]?load|blank\\.|blank_|default[_-]?(?:cover|img|pic|poster|logo|avatar|thumb)|logo[_-]?placeholder|no[_-]?(?:poster|image|pic|cover)|preload|spinner|\\/load\\.gif|\\/loading\\.gif/i.test(u); }",
      "var _phMapCache = null;",
      "function phMapObj() { if (_phMapCache) return _phMapCache; _phMapCache = {}; var arr = RULES.placeholderImgs || []; for (var i = 0; i < arr.length; i++) if (arr[i]) _phMapCache[arr[i]] = true; return _phMapCache; }",
      "function bestCoverTree(n, pageUrl) {",
      "  if (!n) return '';",
      "  var imgs = queryAll(n, 'img'); if (n.tag === 'img') imgs.unshift(n);",
      "  var attrsOrder = ['data-original', 'data-src', 'data-lazy-src', 'data-original-src', 'data-echo', 'data-url', 'data-fallback', 'srcset', 'src'];",
      "  var ph = phMapObj(), best = '', bestScore = -999;",
      "  for (var i = 0; i < imgs.length; i++) {",
      "    var im = imgs[i]; if (im.attrs && /none|dummy/i.test(im.attrs.id || '')) continue;",
      "    for (var a = 0; a < attrsOrder.length; a++) {",
      "      var raw = (im.attrs && im.attrs[attrsOrder[a]]) || ''; if (!raw) continue;",
      "      if (attrsOrder[a] === 'srcset') raw = raw.split(/\\s+/)[0] || '';",
      "      if (!raw) continue;",
      "      var abs = (RULES.imgBase && /^\\/[^/]/.test(raw)) ? absUrl(RULES.imgBase, raw) : absUrl(pageUrl, raw); if (!abs) continue;",
      "      if (isPlaceholderImgUrl(raw) || isPlaceholderImgUrl(abs) || ph[raw] || ph[abs]) continue;",
      "      var sc = 10 + (a === attrsOrder.length - 1 ? 0 : 3);",
      "      if (/\\.(jpe?g|webp|png)(\\?|$)/i.test(abs)) sc += 4;",
      "      if (/(upload|cover|poster|\\/pic|vod\\/cover|vod_pc)/i.test(abs)) sc += 4;",
      "      if (/(qrcode|avatar|weixin|\\/icon|\\/logo)/i.test(abs)) sc -= 12;",
      "      sc -= i * 0.3;",
      "      if (sc > bestScore) { bestScore = sc; best = abs; }",
      "    }",
      "  }",
      "  return best;",
      "}",
      "function pickTreeAnchor(n, linkSel, itemSel) {",
      "  var list = linkSel ? queryAll(n, linkSel) : [];",
      "  if (!list.length) list = queryAll(n, 'a');",
      "  var best = null, bestScore = -999;",
      "  for (var i = 0; i < list.length; i++) {",
      "    var a = list[i], h = a.attrs && a.attrs.href || ''; if (!isContentLink(h)) continue;",
      "    var sc = 10;",
      "    if (a.attrs.title) sc += 4;",
      "    if (queryAll(a, 'img').length) sc += 3;",
      "    if (/(detail|voddetail|content|movie|film|view|info|play|\\d{2,})/i.test(h)) sc += 5;",
      "    if (/(\\/type\\/|\\/channel\\/|\\/sort\\/|\\/tag\\/|\\/classify\\/|\\/topic\\/)/i.test(h)) sc -= 12;",
      "    if (sc > bestScore) { bestScore = sc; best = a; }",
      "  }",
      "  if (!best) { var as2 = queryAll(n, 'a'); for (var j = 0; j < as2.length; j++) if (isContentLink(as2[j].attrs && as2[j].attrs.href)) return as2[j]; }",
      "  return best;",
      "}",

      "function isContentLink(h) {",
      "  if (!h) return false; h = String(h).trim(); if (!h || /^(javascript:|mailto:|tel:)/i.test(h)) return false;",
      "  if (h.indexOf('undefined') >= 0 || h.indexOf('{') >= 0) return false;",
      "  if (h.charAt(0) === '#' && h.indexOf('#/') !== 0 && h.indexOf('#ym_ep=') !== 0) return false;",
      "  if (/\\.(css|js|png|jpe?g|gif|webp|svg|ico|woff2?)(\\?|$)/i.test(h)) return false;",
      "  if (/(login|register|signup|\\/user\\/|logout)/i.test(h)) return false;",
      "  if (/(\\/topic\\/|\\/zhuanti\\/|\\/special\\/|\\/subject\\/|\\/tags?\\/|\\/actors?\\/|\\/stars?\\/)/i.test(h)) return false;",
      "  return true;",
      "}",

      "function extractListBySel(html, pageUrl, customRule) {",
      "  var tree = parseHtmlTree(html), rule = customRule || RULES.listRule || {}, nodes = rule.itemSel ? queryCards(tree, rule.itemSel) : [];",
      "  var items = [], seen = {};",
      "  for (var i = 0; i < nodes.length && items.length < 120; i++) {",
      "    var n = nodes[i], a = pickTreeAnchor(n, rule.linkSel, rule.itemSel);",
      "    if (!a) continue;",
      "    var href = a && a.attrs ? a.attrs.href : '';",
      "    if (!isContentLink(href)) continue;",
      "    var url = absUrl(pageUrl, href); if (!url || seen[url]) continue;",
      "    var remark = rule.remarkSel ? String(nodeText(queryAll(n, rule.remarkSel)[0]) || '').replace(/^\\s+|\\s+$/g, '').substring(0, 24) : '';",
      "    var tEl = rule.titleSel ? queryAll(n, rule.titleSel)[0] : null, title = '';",
      "    if (tEl) title = rule.titleAttr ? ((tEl.attrs && tEl.attrs[rule.titleAttr]) || '') : nodeText(tEl);",
      "    title = cleanTitleText(title, remark);",
      "    if (!titleIsClean(title) && a.attrs && a.attrs.title) title = cleanTitleText(a.attrs.title, remark);",
      "    if (!titleIsClean(title)) { var imgsA = queryAll(n, 'img'); for (var ia = 0; ia < imgsA.length; ia++) { var altV = (imgsA[ia].attrs && imgsA[ia].attrs.alt) || ''; if (titleIsClean(cleanTitleText(altV, remark))) { title = cleanTitleText(altV, remark); break; } } }",
      "    if (!titleIsClean(title)) title = cleanTitleText(nodeText(a), remark);",
      "    if (!titleIsClean(title)) continue;",
      "    var pic = bestCoverTree(n, pageUrl);",
      "    seen[url] = true;",
      "    items.push({ id: url, sourceId: url, title: title, name: title, cover: pic, coverUrl: pic, pic: pic, remark: remark, note: remark, referer: pageUrl });",
      "  }",
      "  return items;",
      "}",
      "function extractSearchFallback(html, pageUrl) {",
      "  var items = (RULES.searchListRule && RULES.searchListRule.itemSel) ? extractListBySel(html, pageUrl, RULES.searchListRule) : []; if (!items.length) items = extractListBySel(html, pageUrl);",
      "  if (items.length) return items;",
      "  var tree = parseHtmlTree(html), as = queryAll(tree, 'a'), seen2 = {};",
      "  for (var i = 0; i < as.length && items.length < 40; i++) {",
      "    var a = as[i], h = a.attrs && a.attrs.href || '', t = cleanTitleText((a.attrs && a.attrs.title) || nodeText(a), '');",
      "    if (!isContentLink(h) || !t || t.length < 2 || t.length > 50) continue;",
      "    if (!titleIsClean(t) || /^(首页|登录|注册|搜索|分类|排行|排行榜|专题|更多|下一页|上一页|全部)$/.test(t)) continue;",
      "    var u2 = absUrl(pageUrl, h); if (seen2[u2] || u2.indexOf('/search') >= 0) continue; seen2[u2] = true;",
      "    items.push({ id: u2, sourceId: u2, title: t, name: t, cover: '', coverUrl: '' });",
      "  }",
      "  return items;",
      "}",

      "function listPageUrl(catUrl, page) {",
      "  page = Math.max(1, parseInt(page, 10) || 1);",
      "  if (page === 1 && catUrl.indexOf('{page}') < 0) return catUrl;",
      "  if (catUrl.indexOf('{page}') >= 0) return catUrl.replace(/\\{page\\}/g, String(page));",
      "  if (_pageTplMemo[catUrl]) { var m = _pageTplMemo[catUrl]; if (m.indexOf('{page}') >= 0) return m.replace(/\\{page\\}/g, String(page)); }",
      "  var cands = RULES.pageTemplates || [];",
      "  for (var i = 0; i < cands.length; i++) { if (cands[i] && cands[i].indexOf('{page}') >= 0 && (cands[i].split('/')[2] === baseHostOf(catUrl) || catUrl.indexOf(originOfLocal(cands[i])) === 0)) return cands[i].replace(/\\{page\\}/g, String(page)); }",
      "  var sep = catUrl.indexOf('?') >= 0 ? '&' : '?';",
      "  return catUrl.replace(/\\/$/, '') + (page > 1 ? '/page/' + page + (catUrl.indexOf('.html') >= 0 ? '.html' : '') : sep + 'page=' + page);",
      "}",
      "function baseHostOf(u) { var m = String(u).match(/^https?:\\/\\/([^\\/]+)/i); return m ? m[1] : ''; }",
      "function originOfLocal(u) { var m = String(u).match(/^(https?:\\/\\/[^\\/]+)/i); return m ? m[1] : SITE; }",

      "function extractListSmart(html, pageUrl) {",
      "  var ctx = { html: html, pageUrl: pageUrl, queryAll: queryAll, parseHtml: parseHtmlTree, nodeText: nodeText, attrOf: attrOf, absUrl: absUrl, extractList: extractListBySel, RULES: RULES };",
      "  return runJsRule('list', ctx, function () { return extractListBySel(html, pageUrl); }) || [];",
      "}",

      "function catalogPage(page, category, filters) {",
      "  page = Math.max(1, parseInt(page, 10) || 1);",
      "  var baseCat = String(category || '').trim(), cats = RULES.cats || [];",
      "  if (!baseCat) baseCat = HOME;",
      "  if (!/^https?:\\/\\//i.test(baseCat)) { for (var ci = 0; ci < cats.length; ci++) if (cats[ci].id === baseCat) { baseCat = cats[ci].url; break; } }",
      "  if (filters && typeof filters === 'object') { var fk = Object.keys(filters); if (fk.length) { var fv = String(filters[fk[fk.length - 1]]); if (/^https?:\\/\\//i.test(fv)) baseCat = fv; } }",
      "  var items = [], usedUrl = baseCat;",
      "  // 第 1 页或未包含分页占位符的模板，先静态抓取列表，失败/为空自动浏览器渲染",
      "  var candidateUrls = [];",
      "  if (page === 1) candidateUrls.push(baseCat);",
      "  if (baseCat.indexOf('{page}') >= 0) candidateUrls.push(baseCat.replace(/\\{page\\}/g, String(page)));",
      "  else {",
      "    if (_pageTplMemo[baseCat]) candidateUrls.push(_pageTplMemo[baseCat].replace(/\\{page\\}/g, String(page)));",
      "    (RULES.pageTemplates || []).forEach(function (t) { if (t && t.indexOf('{page}') >= 0 && originOfLocal(t) === originOfLocal(baseCat)) candidateUrls.push(t.replace(/\\{page\\}/g, String(page))); });",
      "    var sep = baseCat.indexOf('?') >= 0 ? '&' : '?';",
      "    candidateUrls.push(baseCat + sep + 'page=' + page);",
      "    candidateUrls.push(baseCat.replace(/\\/$/, '') + '/page/' + page);",
      "  }",
      "  if (candidateUrls.indexOf(baseCat) < 0) candidateUrls.unshift(baseCat);",
      "  for (var k = 0; k < candidateUrls.length && !items.length; k++) {",
      "    var u = candidateUrls[k];",
      "    try { var html = httpText(u, HOME); items = extractListSmart(html, u); if (items.length) { usedUrl = u; break; } } catch (e) {}",
      "    if (k >= 3) continue;",
      "    // 静态 HTML 空壳（SPA 动态渲染）：使用内置浏览器引擎渲染后重新解析",
      "    var rObj = renderPageObj(u, '', 3000, 1200);",
      "    if (rObj && rObj.html) { var got = extractListSmart(rObj.html, u); if (got.length) { items = got; usedUrl = u; break; } }",
      "  }",
      "  return { items: items, list: items, page: page, hasMore: items.length >= 10 };",
      "}",

      "function categories() {",
      "  var cats = RULES.cats || [], out = [], hasHome = false, homeNorm = HOME.replace(/\\/+$/, '');",
      "  for (var i = 0; i < cats.length; i++) {",
      "    var cid = cats[i].id || cats[i].url || '', cname = cats[i].name || ('分类' + (i + 1));",
      "    var cnorm = String(cid).replace(/\\/+$/, '');",
      "    if (!cid || cnorm === homeNorm) { if (!hasHome) { out.push({ id: '', name: cname || '推荐', filters: RULES.filters || [] }); hasHome = true; } continue; }",
      "    out.push({ id: cid, name: cname, filters: RULES.filters || [] });",
      "  }",
      "  if (!hasHome) out.unshift({ id: '', name: '推荐', filters: RULES.filters || [] });",
      "  return out;",
      "}",

      "function search(page, query) {",
      "  page = Math.max(1, parseInt(page, 10) || 1);",
      "  var kw = String(query == null ? '' : query).replace(/^\\s+|\\s+$/g, '');",
      "  if (!kw) return { items: [], list: [], hasMore: false, page: page };",
      "  var tpl = RULES.searchTpl || (SITE + '/vodsearch.html?wd={key}'), method = RULES.searchMethod || 'GET';",
      "  var body = method === 'POST' ? (RULES.searchBody || '').replace(/\\{key\\}/g, encodeURIComponent(kw)) : null;",
      "  var url = tpl.replace(/\\{key\\}/g, encodeURIComponent(kw)).replace(/\\{page\\}/g, String(page));",
      "  if (page > 1 && tpl.indexOf('{page}') < 0) url += (url.indexOf('?') >= 0 ? '&' : '?') + (RULES.searchPageParam || 'page') + '=' + page;",
      "  var items = [];",
      "  try { var html = httpText(url, HOME, method, body); items = runJsRule('search', { html: html, pageUrl: url, queryAll: queryAll, parseHtml: parseHtmlTree, nodeText: nodeText, attrOf: attrOf, absUrl: absUrl, extractSearch: extractSearchFallback, RULES: RULES }, function () { return extractSearchFallback(html, url); }) || []; } catch (e) {}",
      "  if (!items.length) {",
      "    var rObj = renderPageObj(url, '', 3000, 1200);",
      "    if (rObj && rObj.html) items = extractSearchFallback(rObj.html, url);",
      "  }",
      "  return { items: items, list: items, hasMore: items.length >= 10, page: page };",
      "}",

      "var EP_FN_BODY = \"var all = Array.prototype.slice.call(document.querySelectorAll('button, a, li, div, span')); var cand = all.filter(function(el){ var t=(el.textContent||'').trim(); if(!/^(第\\\\s*\\\\d+\\\\s*[集话期]|正片|HD|\\\\d{1,3})$/.test(t) || t.length>12) return false; if(el.children.length>3) return false; var inner = el.querySelector('span, button, a'); if(inner && (inner.textContent||'').trim()===t) return false; return true; }); for(var i=0;i<cand.length;i++){ cand[i].setAttribute('data-ym-ep', String(i)); }\";",
      "var EP_TAG_JS = '(function(){' + EP_FN_BODY + '})();';",
      "function clickEpJs(idx) {",
      "  return '(function(){' + EP_FN_BODY + ' var es = document.querySelectorAll(\"[data-ym-ep]\"); var b = es[' + idx + '] || es[0]; if(b) b.click(); })();';",
      "}",
      "",
      "function cleanDetailTitle(t) {",
      "  t = cleanTitleText(t, '');",
      "  if (!t) return '';",
      "  var bk = t.match(/《([^》]{2,36})》/); if (bk && bk[1]) { var inner = bk[1].split('/')[0].split('／')[0].replace(/^\\s+|\\s+$/g, ''); if (titleIsClean(inner)) return inner; }",
      "  t = t.replace(/[《》]/g, '').replace(/[（(]\\d{4}[)）][\\s\\S]*$/, '').replace(/(?:已完结|全集|高清|免费|在线观看|完整版).*$/i, '').replace(/^[\\s\\-_|·:：,，]+|[\\s\\-_|·:：,，]+$/g, '');",
      "  if (t.indexOf(' - ') >= 0 || t.indexOf('_') >= 0 || t.indexOf('|') >= 0 || t.indexOf('—') >= 0) { var h0 = t.split(/[_|—]|\\s+-\\s+/)[0].replace(/^\\s+|\\s+$/g, ''); if (titleIsClean(h0)) return h0; }",
      "  if (t.indexOf('-') > 0) {",
      "    var segs = t.split('-'), keep = [], dropped = false;",
      "    for (var si = 0; si < segs.length; si++) { var sg = segs[si].replace(/^\\s+|\\s+$/g, ''); if (!sg) continue; if (/免费|在线|观看|影视|影院|剧场|高清|完整版|全集|手机版/i.test(sg)) dropped = true; else keep.push(sg); }",
      "    if (dropped && keep.length && titleIsClean(keep[0])) return keep[0];",
      "  }",
      "  return t;",
      "}",
      "function buildDetailFromHtml(html, url, lineIndex, idStr) {",
      "  var tree = parseHtmlTree(html), dr = RULES.detailRule || {}, title = '';",
      "  if (dr.titleSel) { var tns = queryAllDeep(tree, dr.titleSel); for (var ti = 0; ti < tns.length; ti++) { var candT = cleanDetailTitle(nodeText(tns[ti])); if (titleIsClean(candT)) { title = candT; break; } } }",
      "  if (!title) { var ts = html.match(/<title[^>]*>([\\s\\S]*?)<\\/title>/i); if (ts) title = cleanDetailTitle(ts[1]); }",
      "  var cover = '';",
      "  if (dr.coverSel) { var cn = queryAll(tree, dr.coverSel)[0]; if (cn) cover = bestCoverTree(cn, url); }",
      "  if (!cover) cover = bestCoverTree(tree, url);",
      "  var desc = dr.descSel ? nodeText(queryAllDeep(tree, dr.descSel)[0]) : '';",
      "  var lineNodes = dr.lineSels || [], lines = [], seenLine = {}, lineNameHints = [];",
      "  var srcTabs = queryAllDeep(tree, '.source-item'); for (var sti = 0; sti < srcTabs.length; sti++) { var lb = nodeText(srcTabs[sti]).split(/\\s+/)[0]; lineNameHints.push(lb ? lb.substring(0, 10) : ''); }",
      "  for (var ls = 0; ls < lineNodes.length; ls++) {",
      "    var blocks = queryAllDeep(tree, lineNodes[ls]);",
      "    // 若外层大容器内包含多个同类型选集子块（如多个 .episode-list 对应不同线路标签页），按子块拆分为多条线路",
      "    var expanded = [];",
      "    for (var b0 = 0; b0 < blocks.length; b0++) {",
      "      var sub = queryAllDeep(blocks[b0], '.episode-list, .playlist, [class*=\"playlist-item\"], ul[class*=\"ep\"]');",
      "      if (sub.length >= 2) { for (var su = 0; su < sub.length; su++) expanded.push(sub[su]); } else expanded.push(blocks[b0]);",
      "    }",
      "    for (var bi = 0; bi < expanded.length; bi++) {",
      "      var as = queryAllDeep(expanded[bi], 'a'), chs = [], chSeen = {};",
      "      for (var ai = 0; ai < as.length; ai++) {",
      "        var aa = as[ai], h = aa.attrs && aa.attrs.href || ''; if (!isContentLink(h)) continue;",
      "        var u2 = absUrl(url, h); if (chSeen[u2]) continue;",
      "        var t = nodeText(aa) || (aa.attrs && aa.attrs.title) || ('第' + (chs.length + 1) + '集');",
      "        if (!t || t.length > 30 || /^(上一集|下一集|全集播放|收藏|分享|弹幕|切换线路)$/.test(t)) continue;",
      "        chSeen[u2] = true;",
      "        chs.push({ id: u2, sourceId: u2, title: t, name: t, url: u2, currentEpisode: chs.length + 1, episode: chs.length + 1, playUrl: u2 });",
      "      }",
      "      if (chs.length >= 1) { var keyL = chs.map(function(c){ return c.id; }).join(','); if (!seenLine[keyL]) { seenLine[keyL] = true; lines.push(chs); } }",
      "    }",
      "  }",
      "  if (!lines.length) {",
      "    var allA = queryAllDeep(tree, 'a'), fb = [], fbSeen = {};",
      "    for (var fa = 0; fa < allA.length; fa++) {",
      "      var a0 = allA[fa], h0 = a0.attrs && a0.attrs.href || '', t0 = nodeText(a0);",
      "      if (!isContentLink(h0)) continue;",
      "      if ((/(\\/play\\/|\\/watch\\/|vodplay|[?&]play=|\\/play|player\\.html|-\\d+-\\d+\\.html)/i.test(h0) || /第\\s*\\d+\\s*[集话期]/.test(t0)) && t0.length <= 20 && h0 !== url) {",
      "        var u3 = absUrl(url, h0); if (fbSeen[u3]) continue; fbSeen[u3] = true;",
      "        fb.push({ id: u3, sourceId: u3, title: t0 || ('第' + (fb.length + 1) + '集'), name: t0 || ('第' + (fb.length + 1) + '集'), url: u3, currentEpisode: fb.length + 1, episode: fb.length + 1, playUrl: u3 });",
      "      }",
      "    }",
      "    if (fb.length) lines = [fb];",
      "  }",
      "  var btnNodes = queryAll(tree, '[data-ym-ep]');",
      "  if (!lines.length && btnNodes.length >= 1) {",
      "    var bChs = [], bSeen = {};",
      "    for (var bi2 = 0; bi2 < btnNodes.length; bi2++) {",
      "      var bn = btnNodes[bi2], idx = parseInt(attrOf(bn, ['data-ym-ep']), 10) || 0, bt = nodeText(bn) || ('第' + (idx + 1) + '集');",
      "      if (bSeen[idx]) continue; bSeen[idx] = true;",
      "      bChs.push({ id: url + '#ym_ep=' + idx, sourceId: url + '#ym_ep=' + idx, title: bt, name: bt, url: url + '#ym_ep=' + idx, currentEpisode: bChs.length + 1, episode: bChs.length + 1, playUrl: url + '#ym_ep=' + idx });",
      "    }",
      "    if (bChs.length) lines = [bChs];",
      "  }",
      "  var realCount = 0; for (var ri = 0; ri < lines.length; ri++) realCount += lines[ri].length;",
      "  if (!lines.length) { realCount = 0; lines = [[{ id: url, sourceId: url, title: '立即播放', name: '立即播放', url: url, currentEpisode: 1, episode: 1, playUrl: url }]]; }",
      "  var li = Math.max(0, parseInt(lineIndex, 10) || 0); if (li >= lines.length) li = 0;",
      "  var curChs = lines[li] || [];",
      "  var lineSumm = lines.map(function (l, idx) { var nm = (lineNameHints.length === lines.length && lineNameHints[idx]) ? lineNameHints[idx] : ('线路' + (idx + 1)); return { name: nm, title: nm, count: l.length, index: idx }; });",
      "  var drama = { id: idStr || url, sourceId: idStr || url, title: title, name: title, cover: cover, coverUrl: cover, pic: cover, poster: cover, description: desc, desc: desc, intro: desc, url: url, chapters: curChs, totalEpisode: curChs.length, episodeCount: curChs.length };",
      "  return { id: idStr || url, sourceId: idStr || url, title: title, name: title, cover: cover, coverUrl: cover, pic: cover, description: desc, desc: desc, intro: desc, url: url, drama: drama, chapters: curChs, videos: curChs, episodeList: curChs, totalEpisode: curChs.length, lines: lineSumm.length > 1 ? lineSumm : [], activeLine: li, __realCount: realCount, __isBtn: btnNodes.length > 0 };",
      "}",
      "function detail(sourceId, lineIndex) {",
      "  var idStr = String(sourceId == null ? '' : sourceId);",
      "  var url = absUrl(HOME, idStr);",
      "  var html = '';",
      "  try { html = httpText(url, HOME); } catch (e) {}",
      "  var r = html ? buildDetailFromHtml(html, url, lineIndex, idStr) : { chapters: [], __realCount: 0 };",
      "  if (!html || r.__realCount < 1) {",
      "    var ro = renderPageObj(url, EP_TAG_JS, 3200, 1200);",
      "    if (ro && ro.html) r = buildDetailFromHtml(ro.html, url, lineIndex, idStr);",
      "  }",
      "  delete r.__realCount; delete r.__isBtn;",
      "  return r;",
      "}",

      "function cleanUrlStr(u, base) {",
      "  u = String(u || '').replace(/\\\\u([0-9a-fA-F]{4})/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); }).replace(/\\\\+\\//g, '/').replace(/&amp;/g, '&').replace(/&#0?38;/g, '&');",
      "  if (/^https?%3a%2f%2f/i.test(u)) { try { u = decodeURIComponent(u); } catch (e) {} }",
      "  return /^https?:\\/\\//i.test(u) ? u : absUrl(base, u);",
      "}",
      "",
      "function extractVideoUrls(html, pageUrl) {",
      "  var urls = [];",
      "  function add(u) { u = cleanUrlStr(u, pageUrl); if (!/^https?:\\/\\//i.test(u)) return; if (/\\.(jpg|jpeg|png|gif|css|js|webp)(\\?|$)/i.test(u)) return; if (urls.indexOf(u) < 0) urls.push(u); }",
      "  var m, re;",
      "  re = /<(?:video|source)\\b[^>]*?\\bsrc\\s*=\\s*[\"']([^\"']+)[\"']/gi;",
      "  while ((m = re.exec(html))) if (/m3u8|mp4|flv/i.test(m[1])) add(m[1]);",
      "  re = /[\"']?(?:url|playUrl|videoUrl|play_url|file)\\s*[\"']?\\s*:\\s*[\"']([^\"']{6,600})[\"']/gi;",
      "  while ((m = re.exec(html))) { var v = m[1]; var vc = v.replace(/\\\\\\//g, '/').replace(/\\\\u0026/g, '&'); if (/\\.(m3u8|mp4|flv)/i.test(vc) || /m3u8|hls|api_/i.test(vc) || vc.indexOf('%2F') >= 0 || v.indexOf('\\\\/') >= 0 || v.indexOf('\\\\u002') >= 0) add(v); }",
      "  re = /[\"']?(?:url|playUrl)\\s*[\"']?\\s*:\\s*[\"']([A-Za-z0-9+\\/=]{24,260})[\"']/gi;",
      "  while ((m = re.exec(html))) { try { var dec = host.utf8Decode(host.base64Decode(m[1])); if (/https?:\\/\\/|m3u8|\\.mp4/i.test(dec)) add(dec); } catch (eb) {} }",
      "  re = /https?:(?:\\\\\\/|\\/)[^\\s\"'<>()\\[\\]{},]+/gi;",
      "  while ((m = re.exec(html))) { var raw = m[0]; if (/\\.(m3u8|mp4)(\\?|\\\\|&|$)|action=hls|api_|m3u8/i.test(raw)) add(raw); }",
      "  re = /[\"'\\s(](\\/(?:[^\\s\"'<>()\\[\\]{},\\\\]|\\\\.)+?\\.(?:m3u8|mp4)(?:\\?[^\\s\"'<>()\\[\\]{},]*)?)[\"'\\s)]/gi;",
      "  while ((m = re.exec(html))) add(m[1]);",
      "  urls.sort(function (a, b) { function sc(x) { return (/m3u8/i.test(x) ? 40 : 0) + (/action=hls|api_/i.test(x) ? 15 : 0) - (/\\.ts(\\?|$)/i.test(x) ? 50 : 0); } return sc(b) - sc(a); });",
      "  return urls;",
      "}",
      "",
      "function resolveMedia(payload) {",
      "  if (!payload) payload = {};",
      "  var ch = payload.chapter, chUrl = '';",
      "  if (ch && typeof ch === 'object') chUrl = ch.url || ch.playUrl || ch.href || ch.id || '';",
      "  else if (typeof ch === 'string') chUrl = ch;",
      "  if (!chUrl && payload.url) chUrl = payload.url;",
      "  var rawUrl = chUrl || String(payload.dramaId || HOME);",
      "  var btnIdx = rawUrl.indexOf('#ym_ep=') >= 0 ? (parseInt(rawUrl.split('#ym_ep=')[1], 10) || 0) : -1;",
      "  var playUrl = absUrl(HOME, rawUrl.split('#')[0]), urls = [], lastHtml = '';",
      "  if (btnIdx < 0) {",
      "    try {",
      "      lastHtml = httpText(playUrl, HOME);",
      "      urls = runJsRule('play', { html: lastHtml, pageUrl: playUrl, extractVideo: extractVideoUrls, RULES: RULES }, function () { return extractVideoUrls(lastHtml, playUrl); }) || [];",
      "    } catch (e) {}",
      "    if (!urls.length && lastHtml) {",
      "      var m, re = /<iframe\\b[^>]*?\\bsrc\\s*=\\s*[\"']([^\"']+)[\"']/gi, furls = [], seenF = {};",
      "      while ((m = re.exec(lastHtml)) && furls.length < 3) { var fu = absUrl(playUrl, m[1]); if (/^https?:\\/\\//i.test(fu) && !seenF[fu]) { seenF[fu] = true; furls.push(fu); } }",
      "      for (var i = 0; i < furls.length && !urls.length; i++) {",
      "        try { var ih = httpText(furls[i], playUrl); urls = extractVideoUrls(ih, furls[i]); } catch (ef) {}",
      "        if (!urls.length) { var fr = renderPageObj(furls[i], '', 3200, 1500, false); if (fr) { var mFromIf = []; for (var mi = 0; mi < (fr.mediaUrls || []).length; mi++) { var fmu = fr.mediaUrls[mi]; if (fmu.trim().replace(/\\/+$/, '') !== furls[i].trim().replace(/\\/+$/, '') && /\\.(m3u8|mp4|flv)(\\?|$)/i.test(fmu)) mFromIf.push(fmu); } urls = mFromIf.concat(extractVideoUrls(fr.html, furls[i])); } }",
      "      }",
      "    }",
      "  }",
      "  if (!urls.length) {",
      "    // 动态加密播放器 / JS 动态渲染页面：在真实浏览器中打开并点击对应剧集按钮（若有），抓取浏览器真实发起的媒体流请求",
      "    var targetRenderUrl = playUrl;",
      "    var clickScript = btnIdx >= 0 ? clickEpJs(btnIdx) : '';",

      "    var ro = renderPageObj(targetRenderUrl, clickScript, 3600, btnIdx >= 0 ? 3800 : 2000, false);",
      "    if (ro) {",
      "      for (var rj = 0; rj < (ro.mediaUrls || []).length; rj++) { var mu = ro.mediaUrls[rj]; if (mu.trim().replace(/\\/+$/, '') !== targetRenderUrl.trim().replace(/\\/+$/, '') && /\\.(m3u8|mp4|flv)(\\?|$)/i.test(mu) && urls.indexOf(mu) < 0) urls.push(mu); }",
      "      var rhtmlUrls = extractVideoUrls(ro.html || '', ro.url || targetRenderUrl);",
      "      for (var rk = 0; rk < rhtmlUrls.length; rk++) if (urls.indexOf(rhtmlUrls[rk]) < 0) urls.push(rhtmlUrls[rk]);",
      "    }",
      "  }",
      "  if (!urls.length) throw new Error('未能从播放页解析到可播放视频直链（页面动态加载未完成或需要浏览器验证），请尝试其它剧集');",
      "  var variants = urls.slice(0, 4).map(function (u, idx) { return { url: u, quality: (/m3u8/i.test(u) ? '线路' : 'MP4') + (idx + 1), referer: playUrl, headers: { Referer: playUrl, 'User-Agent': UA } }; });",
      "  var first = urls[0], isHls = /\\.m3u8/i.test(first);",
      "  return { url: first, type: isHls ? 'hls' : 'mp4', hls: isHls, mimeType: isHls ? 'application/vnd.apple.mpegurl' : 'video/mp4', referer: playUrl, userAgent: UA, headers: { Referer: playUrl, 'User-Agent': UA }, variants: variants, title: (ch && typeof ch === 'object' && ch.title) || '' };",
      "}",

      "module.exports = { categories: categories, catalogPage: catalogPage, search: search, detail: detail, resolveMedia: resolveMedia, validCategory: function(c){ return true; } };",
      ""
    ].join("\n");
    return code;
  }

  /* 辅助：基于 DOM 预检查剧集数和首集播放地址 */
  function previewChaptersFromDom(doc, detailUrl, dr) {
    var links = [];
    function addFrom(el) {
      var as = el.tagName === "A" ? [el] : Array.prototype.slice.call(el.querySelectorAll("a[href]"));
      var chs = [];
      for (var i = 0; i < as.length; i++) {
        var a = as[i], h = a.getAttribute("href") || "", t = nodeText(a);
        if (!isContentHref(h) || t.length > 30) continue;
        if (/^(上一集|下一集|收藏|分享|首页)$/.test(t)) continue;
        chs.push(absUrl(detailUrl, h));
      }
      return chs;
    }
    (dr.lineSels || []).forEach(function (sel) {
      Array.prototype.forEach.call(doc.querySelectorAll(sel), function (b) {
        var c = addFrom(b);
        if (c.length) links.push(c);
      });
    });
    var maxCount = 0, lines = 0, firstHref = "";
    links.forEach(function (l) { if (l.length > maxCount) maxCount = l.length; });
    lines = links.length;
    if (links.length && links[0].length) firstHref = links[0][0];
    if (!firstHref) {
      // fallback 匹配
      var as2 = doc.querySelectorAll("a[href]");
      for (var i = 0; i < as2.length; i++) {
        var h2 = as2[i].getAttribute("href") || "", t2 = nodeText(as2[i]);
        if (/(\/play\/|\/watch\/|vodplay|-\d+-\d+\.html)/i.test(h2) || /第\d+集/.test(t2)) { firstHref = absUrl(detailUrl, h2); if (!maxCount) maxCount = 1; if (!lines) lines = 1; break; }
      }
    }
    return { count: maxCount, lines: lines, firstHref: firstHref };
  }

  function makeSearchScript(kw) {
    var kJson = JSON.stringify(kw || "1");
    return '(function(kw){ var inps = Array.prototype.slice.call(document.querySelectorAll("input[type=text], input[type=search], input:not([type])")); var inp = null; for(var i=0;i<inps.length;i++){ var ph=inps[i].placeholder||""; if(/搜|search|影片|关键词/i.test(ph)){ inp=inps[i]; break; } } if(!inp && inps.length) inp=inps[0]; if(!inp) return "no-input"; inp.focus(); try{ var setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,"value").set; setter.call(inp, kw); }catch(e){ inp.value=kw; } inp.value=kw; inp.dispatchEvent(new Event("input", {bubbles:true})); inp.dispatchEvent(new Event("change", {bubbles:true})); var form=inp.closest("form"); if(form && form.getAttribute("action")){ form.submit(); return "form"; } var btn=null, p=inp.parentElement; for(var d=0; p && d<3; d++){ btn=p.querySelector("button, [class*=search]"); if(btn && btn!==inp && btn.tagName!=="INPUT") break; btn=null; p=p.parentElement; } if(btn) btn.click(); ["keydown","keypress","keyup"].forEach(function(t){ inp.dispatchEvent(new KeyboardEvent(t,{key:"Enter",code:"Enter",keyCode:13,which:13,bubbles:true})); }); return "dispatched"; })(' + kJson + ')';
  }

  function runFullAnalysis(input) {
    var log = input.onLog || function () {};
    var step = input.onStep || function () {};
    var homeUrl = normalizeHomeInput(input.homeUrl);
    var userCatUrl = trim(input.catUrl || "");
    var userSearchUrl = trim(input.searchUrl || "");
    var userDetailUrl = trim(input.detailUrl || "");
    var userPlayUrl = trim(input.playUrl || "");
    var siteName = trim(input.name || "");
    var homeHtml = "";
    var catsRef = [], itemSamples = [];
    var listRule = null, filters = [], pageTemplates = [], searchBest = null;
    var detailRule = null, detailUrlUsed = "", firstPlayHref = "", playUrlUsed = "";
    var jsMode = false, searchQuerySample = "1";
    var report = { homeUrl: homeUrl, siteName: "", catsCount: 0, itemsCount: 0, filtersCount: 0, detailChapters: 0, linesCount: 0, searchCount: 0, playFound: false, playSample: "", jsRendered: false };
    if (!homeUrl) return Promise.reject(new Error("请填写网站首页链接"));
    var SIM_EP_MARK = '(function(){var all=Array.prototype.slice.call(document.querySelectorAll("button, a, li, div, span"));var cand=all.filter(function(el){var t=(el.textContent||"").trim();if(!/^(第\\s*\\d+\\s*[集话期]|正片|HD|\\d{1,3})$/.test(t)||t.length>12)return false;if(el.children.length>3)return false;var inner=el.querySelector("span, button, a");if(inner&&(inner.textContent||"").trim()===t)return false;return true;});for(var i=0;i<cand.length;i++)cand[i].setAttribute("data-ym-ep",String(i));})();';

    return step("抓取网站首页，识别导航分类、标签栏与标签页", function () {
      log("正在请求首页：" + homeUrl);
      var homeFetch = httpGetHtml(homeUrl, homeUrl, { timeoutMs: 12000, retries: 1 }).catch(function (err) {
        log("常规 HTTP 通道受限（" + (err.message || err) + "），切换内置浏览器渲染首页…");
        return renderPage(homeUrl, { waitMs: 3600, scriptWaitMs: 1200 }).then(function (rr) {
          if (!rr.html || rr.html.length < 200) throw new Error("浏览器渲染页面为空或未完成加载");
          jsMode = true; report.jsRendered = true;
          log("浏览器内核成功加载首页（" + rr.html.length + " 字符）");
          return rr.html;
        }).catch(function (webErr) {
          var wm = (webErr && webErr.message) ? webErr.message : String(webErr || "页面为空");
          log("内置浏览器兜底未成功：" + wm);
          throw new Error("请求首页失败：" + (err.message || err) + "；内置浏览器：" + wm.slice(0, 60));
        });
      });
      return homeFetch.then(function (html) {
        homeHtml = html;
        var doc = parseDoc(homeHtml);
        if (!siteName) {
          var ogName = doc.querySelector('meta[property="og:site_name"]');
          var rawTitle = (doc.title || "").trim();
          siteName = (ogName && ogName.getAttribute("content")) || (rawTitle.split(/[-_|—]/).map(function (s) { return s.trim(); }).filter(function (s) { return s.length >= 2; })[0] || "") || originOf(homeUrl).replace(/^https?:\/\/(www\.)?/i, "");
        }
        report.siteName = siteName;
        log("首页请求成功（" + html.length + " 字符），网站名称：" + siteName);
        catsRef = extractCategories(doc, homeUrl);
        if (!catsRef.length) catsRef = [{ id: homeUrl, name: "推荐", url: homeUrl }];
        var looksSpa = html.length < 20000 && /<div[^>]+id=["'](app|root|__nuxt|__next)["']/i.test(html);
        if (catsRef.length <= 1 || looksSpa) {
          return renderPage(homeUrl, { waitMs: 3400, scriptWaitMs: 1200 }).then(function (rr) {
            if (rr.html && rr.html.length > html.length) {
              homeHtml = rr.html;
              var rcats = extractCategories(parseDoc(homeHtml), homeUrl);
              if (rcats.length > catsRef.length) catsRef = rcats;
              jsMode = true; report.jsRendered = true;
              log("页面由 JS 动态加载，已启用内置浏览器渲染引擎（渲染后 " + rr.html.length + " 字符）");
            }
            report.catsCount = catsRef.length;
            log("识别到 " + catsRef.length + " 个分类 / 标签页入口：" + catsRef.slice(0, 8).map(function (c) { return c.name; }).join("、"));
          }).catch(function () {
            report.catsCount = catsRef.length;
            log("识别到 " + catsRef.length + " 个分类 / 标签页入口");
          });
        }
        report.catsCount = catsRef.length;
        log("识别到 " + catsRef.length + " 个分类 / 标签页入口：" + catsRef.slice(0, 8).map(function (c) { return c.name; }).join("、"));
        return null;
      });
    }).then(function () {
      return discoverImageBase(homeHtml, homeUrl);
    }).then(function () {
      return step("识别影片列表卡片规则、分类筛选与分页规则", function () {
        var catPageUrl = userCatUrl ? absUrl(homeUrl, userCatUrl) : "";
        if (!catPageUrl) {
          for (var i = 0; i < catsRef.length; i++) {
            if (catsRef[i].url.replace(/\/+$/, "") !== homeUrl.replace(/\/+$/, "")) { catPageUrl = catsRef[i].url; break; }
          }
        }
        catPageUrl = catPageUrl || homeUrl;
        log("正在抓取分类筛选样本页：" + catPageUrl);
        function evalBoth(catHtml) {
          var homeDoc = parseDoc(homeHtml), catDoc = parseDoc(catHtml);
          var hRule = inferListRule(homeDoc, homeUrl), cRule = inferListRule(catDoc, catPageUrl);
          var hItems = extractItemsWithRule(homeDoc, homeUrl, hRule), cItems = extractItemsWithRule(catDoc, catPageUrl, cRule);
          listRule = homeItemsLen(hItems) >= homeItemsLen(cItems) ? hRule : cRule;
          itemSamples = homeItemsLen(hItems) >= homeItemsLen(cItems) ? hItems : cItems;
          filters = extractFilterGroups(catDoc, catPageUrl);
          if (!filters.length) filters = extractFilterGroups(homeDoc, homeUrl);
          var rawTpls = inferPageTemplates(catDoc, catPageUrl);
          pageTemplates = [];
          rawTpls.forEach(function (t) { if (t && t.indexOf("{page}") >= 0 && pageTemplates.indexOf(t) < 0) pageTemplates.push(t); });
        }
        function homeItemsLen(a) { return a ? a.length : 0; }

        return httpGetHtml(catPageUrl, homeUrl, { timeoutMs: 8000, retries: 0, silent: true }).catch(function (e) {
          log("分类页直连受限（" + e.message + "），直接结合首页样本与筛选规则继续分析");
          return homeHtml;
        }).then(function (catHtml) {
          evalBoth(catHtml);
          if (itemSamples.length >= 2) return null;
          log("静态 HTML 未识别到影片列表（页面可能为纯 JS 动态渲染），正在使用内置浏览器引擎渲染页面并执行页面 JS…");
          return renderPage(catPageUrl, { waitMs: 3600, scriptWaitMs: 1200 }).then(function (rr) {
            var rdoc = parseDoc(rr.html || "");
            var rrule = inferListRule(rdoc, rr.url || catPageUrl);
            var ritems = extractItemsWithRule(rdoc, rr.url || catPageUrl, rrule);
            jsMode = true; report.jsRendered = true;
            if (ritems.length >= 2) {
              listRule = rrule; itemSamples = ritems;
              filters = extractFilterGroups(rdoc, rr.url || catPageUrl);
              var rt = inferPageTemplates(rdoc, rr.url || catPageUrl);
              pageTemplates = []; rt.forEach(function (t) { if (t && t.indexOf("{page}") >= 0 && pageTemplates.indexOf(t) < 0) pageTemplates.push(t); });
              log("JS 渲染后列表识别成功：选择器「" + listRule.itemSel + "」，样本 " + itemSamples.length + " 条");
              return null;
            }
            return renderPage(homeUrl, { waitMs: 3400, scriptWaitMs: 1200 }).then(function (hr) {
              homeHtml = hr.html || homeHtml;
              evalBoth(homeHtml);
              if (itemSamples.length < 2) {
                throw new Error("已尝试静态抓取与浏览器 JS 渲染，仍未识别到影片列表卡片，请确认链接是否包含影片列表，或在「完整链接模式」指定正确的分类筛选页");
              }
              log("已从首页渲染 DOM 识别影片列表：" + itemSamples.length + " 条");
            });
          });
        }).then(function () {
          report.filtersCount = filters.length;
          report.itemsCount = itemSamples.length;
          if (listRule && listRule.itemSel) log("列表卡片选择器「" + listRule.itemSel + "」，样本提取 " + itemSamples.length + " 条；筛选维度 " + filters.length + " 组");
        });
      });
    }).then(function () {
      return step("验证搜索接口规则", function () {
        var tS3 = Date.now();
        var cands = buildSearchCandidates(parseDoc(homeHtml), homeUrl, userSearchUrl).slice(0, 6);
        // 搜索关键词：优先 2~4 字完整片名，避免把 4 字片名截断成「非份之」这类残缺词
        var kw = "1";
        if (itemSamples.length) {
          var titles = [];
          var stopW = ["粤语版", "国语版", "普通话", "全集", "完整版", "高清版", "正片", "免费", "影视", "在线观看"];
          for (var ti = 0; ti < Math.min(itemSamples.length, 24); ti++) {
            var rawT = String(itemSamples[ti].title || "")
              .replace(/https?:\/\/\S+|www\.\S+|[a-z0-9-]+\.(?:com|net|cc|org|me|io|app|xyz)\S*/gi, " ")
              .replace(/豆瓣\s*[\d.]+|正片|花絮|预告|HD\d+|1080[Pp]|720[Pp]|蓝光|高清|超清|更新至\S*|第\d+集/g, " ");
            var ws = rawT.match(/[一-龥]{2,}/g) || [];
            for (var wi = 0; wi < ws.length; wi++) {
              var w0 = ws[wi];
              if (stopW.indexOf(w0) >= 0 || w0.length < 2) continue;
              var candW = w0.length <= 5 ? w0 : w0.slice(0, 4);
              if (stopW.indexOf(candW) >= 0) continue;
              if (candW.length >= 2 && titles.indexOf(candW) < 0) { titles.push(candW); break; }
            }
            if (titles.length >= 3) break;
          }
          if (titles.length) kw = titles[0];
        }
        searchQuerySample = kw;
        function probeOne(c) {
          var url = buildSearchUrlWithKeyword(c.tpl, kw);
          var p;
          if (c.method === "POST") {
            p = withHttpSlot(function () {
              return call("yg.http", { url: c.tpl, method: "POST", timeoutMs: 7000, body: c.bodyTpl.replace(/\{key\}/g, encodeURIComponent(kw)), headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA, "Referer": homeUrl } });
            }).then(function (r) { return (r && Number(r.status) >= 200 && Number(r.status) < 400) ? ((r.body || r.text) || "") : ""; });
          } else {
            p = httpGetHtml(url, homeUrl, { timeoutMs: 7000, retries: 0, silent: true });
          }
          return p.then(function (html) {
            if (!html) return null;
            var sdoc = parseDoc(html);
            var items = extractItemsWithRule(sdoc, url, listRule);
            if (items.length >= 2) return { tpl: c.tpl, method: c.method, body: c.bodyTpl, count: items.length };
            // 搜索结果页布局常与首页不同：在搜索页上二次推断卡片规则，命中即可生成搜索专用列表规则
            var altRule = inferListRule(sdoc, url);
            var altItems = extractItemsWithRule(sdoc, url, altRule);
            if (altItems.length >= 2) return { tpl: c.tpl, method: c.method, body: c.bodyTpl, count: altItems.length, listRule: altRule };
            return null;
          }).catch(function () { return null; });
        }
        // 并发验证全部候选（不再逐个串行盲试重试），优先命中排在前面且结果稳定的规则
        return Promise.all(cands.map(probeOne)).then(function (results) {
          var best = null;
          for (var i = 0; i < results.length; i++) { if (results[i]) { best = results[i]; break; } }
          if (best) {
            searchBest = { tpl: best.tpl, method: best.method, body: best.body, listRule: best.listRule || null };
            report.searchCount = best.count;
            log("搜索接口验证通过（耗时 " + ((Date.now() - tS3) / 1000).toFixed(1) + " 秒）：关键词「" + kw + "」返回 " + best.count + " 条结果");
            return null;
          }
          log("静态候选未命中，使用内置浏览器模拟输入关键词并定位真实搜索地址…");
          return renderPage(homeUrl, { waitMs: 2600, script: makeSearchScript(kw), scriptWaitMs: 2200 }).then(function (sr) {
            var sdoc = parseDoc(sr.html || "");
            var items = extractItemsWithRule(sdoc, sr.url || homeUrl, listRule);
            var altR = inferListRule(sdoc, sr.url || homeUrl);
            var altIt = extractItemsWithRule(sdoc, sr.url || homeUrl, altR);
            var tpl = "";
            if (sr.url) {
              if (sr.url.indexOf(kw) >= 0) tpl = sr.url.replace(kw, "{key}");
              else if (sr.url.indexOf(encodeURIComponent(kw)) >= 0) tpl = sr.url.replace(encodeURIComponent(kw), "{key}");
            }
            if (tpl.indexOf("{key}") >= 0 && (items.length >= 2 || altIt.length >= 2 || jsMode)) {
              searchBest = { tpl: tpl, method: "GET", body: "", listRule: items.length >= 2 ? null : altR };
              report.searchCount = items.length || altIt.length;
              log("已通过浏览器模拟搜索捕获搜索地址模板（结果 " + report.searchCount + " 条）：" + tpl);
            } else {
              searchBest = { tpl: originOf(homeUrl) + "/vodsearch.html?wd={key}", method: "GET", body: "", listRule: null };
              log("已内置常用搜索模板（安装后可在搜索页实测）");
            }
            return null;
          }).catch(function (e) {
            searchBest = { tpl: originOf(homeUrl) + "/vodsearch.html?wd={key}", method: "GET", body: "", listRule: null };
            log("模拟搜索未完成：" + e.message + "（已内置默认搜索规则）");
            return null;
          });
        });
      });
    }).then(function () {
      return step("抓取示例详情页，分析简介、封面与多线路剧集", function () {
        var dUrl = userDetailUrl ? absUrl(homeUrl, userDetailUrl) : (itemSamples[0] && itemSamples[0].url);
        if (!dUrl) throw new Error("未找到可用于分析详情的影片链接，请在「完整链接模式」手动指定详情页链接");
        log("正在分析详情页：" + dUrl);
        function applyDetail(html, pageUrl, btnHint) {
          var doc = parseDoc(html);
          detailRule = inferDetailRule(doc, pageUrl);
          var testCh = previewChaptersFromDom(doc, pageUrl, detailRule);
          if (testCh.count >= 1) {
            report.detailChapters = testCh.count;
            report.linesCount = testCh.lines;
            log("详情解析成功：识别线路 " + testCh.lines + " 组，主线路剧集 " + testCh.count + " 集");
          } else {
            var btnCnt = 0, nodes = doc.querySelectorAll("button, li, div, span");
            for (var i = 0; i < nodes.length; i++) { var t = nodeText(nodes[i]); if (/^(第\s*\d+\s*[集话期]|\d{1,3})$/.test(t) && nodes[i].children.length <= 2) btnCnt++; }
            report.detailChapters = btnCnt;
            report.linesCount = btnCnt ? 1 : 0;
            if (btnCnt) log("详情页采用按钮型剧集（无传统 href），已启用浏览器点击选集解析：识别 " + btnCnt + " 集");
          }
          detailUrlUsed = pageUrl;
          firstPlayHref = testCh.firstHref || pageUrl;
          return testCh.count >= 1;
        }

        return httpGetHtml(dUrl, homeUrl, { timeoutMs: 9000, retries: 1 }).then(function (html) {
          var okStatic = applyDetail(html, dUrl);
          if (okStatic && !jsMode) {
            // 若已识别到 >=2 集，或页面没有更多剧集数字按钮（单集电影），直接采用静态结果省去一次浏览器渲染
            var numBtns = 0, allN = parseDoc(html).querySelectorAll("a, button");
            for (var nb = 0; nb < allN.length; nb++) { var nt = nodeText(allN[nb]); if (/^(第\s*\d+\s*[集话期]?|\d{1,3})$/.test(nt)) numBtns++; }
            if (report.detailChapters >= 2 || numBtns <= 3) return null;
          }
          log("正在使用内置浏览器 JS 引擎渲染详情页以获取完整剧集列表…");
          return renderPage(dUrl, { waitMs: 3600, script: SIM_EP_MARK, scriptWaitMs: 1300 }).then(function (rr) {
            if (!applyDetail(rr.html || html, dUrl)) {
              // 若电影本身只有单一播放入口（无多集列表），保留默认立即播放并在播放阶段自动解析
              if (report.detailChapters === 0) { report.detailChapters = 1; report.linesCount = 1; }
            }
          });
        }).catch(function (e) {
          log("详情页直接请求异常（" + e.message + "），改用内置浏览器渲染…");
          return renderPage(dUrl, { waitMs: 3600, script: SIM_EP_MARK, scriptWaitMs: 1300 }).then(function (rr) {
            applyDetail(rr.html || "", dUrl);
            if (report.detailChapters === 0) { report.detailChapters = 1; report.linesCount = 1; }
          });
        });
      });
    }).then(function () {
      return step("分析播放页与视频直链提取规则", function () {
        var pUrl = userPlayUrl ? absUrl(detailUrlUsed || homeUrl, userPlayUrl) : firstPlayHref;
        if (!pUrl) pUrl = detailUrlUsed || homeUrl;
        playUrlUsed = pUrl;
        log("正在分析播放页：" + pUrl);
        return probePlayUrl(pUrl, detailUrlUsed || homeUrl, true).then(function (res) {
          report.playFound = res.urls.length > 0;
          report.playSample = res.urls[0] || "";
          if (report.playFound) log("成功解析到视频直链（" + (report.playSample.indexOf(".m3u8") >= 0 ? "HLS m3u8" : "MP4") + "）：" + report.playSample.slice(0, 110));
          else log("提示：示例播放页静态提取未命中直链，已启用沙箱内置浏览器渲染与真实媒体请求嗅探（沙箱实测阶段验证）");
        }).catch(function (e) { log("播放页预探测提示：" + e.message); });
      });
    }).then(function () {
      var listCats = catsRef.map(function (c) { return { id: c.id, name: c.name, url: c.url }; });
      if (!listCats.length) listCats = [{ id: homeUrl, name: "推荐", url: homeUrl }];
      var rules = {
        site: originOf(homeUrl), homeUrl: homeUrl,
        searchTpl: searchBest ? searchBest.tpl : (originOf(homeUrl) + "/vodsearch.html?wd={key}"),
        searchMethod: (searchBest && searchBest.method) || "GET", searchBody: (searchBest && searchBest.body) || "",
        searchListRule: (searchBest && searchBest.listRule) || null,
        pageTemplates: pageTemplates, listRule: listRule || {}, placeholderImgs: (listRule && listRule.placeholderImgs) || [], imgBase: _imgBase || "", filters: filters,
        cats: listCats, detailRule: detailRule || {}
      };
      var mainJs = buildModuleMainJs(rules);
      var mf = {
        name: siteName, title: siteName, version: "1.0.0", versionCode: 10000,
        api: 1, entry: "main.js", runtime: "js", url: homeUrl, homepage: homeUrl,
        author: "直链速建", description: "源构工坊「直链速建」自动抓取生成（支持静态与 JS 动态渲染站点）：" + homeUrl,
        capabilities: ["categories", "catalog", "search", "detail", "resolve"],
        categories: listCats.map(function (c) { return c.name; }).slice(0, 40)
      };
      var idBase = "dsb_" + originOf(homeUrl).replace(/^https?:\/\/(www\.)?/i, "").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").toLowerCase().slice(0, 26);
      var hash = 0;
      for (var i = 0; i < homeUrl.length; i++) hash = ((hash << 5) - hash + homeUrl.charCodeAt(i)) | 0;
      mf.id = idBase + "_" + Math.abs(hash).toString(36).slice(0, 4);
      return { manifest: mf, mainJs: mainJs, rules: rules, report: report, querySample: searchQuerySample, playUrlUsed: playUrlUsed, detailUrlUsed: detailUrlUsed };
    });
  }

  /* ---------- 9. 沙箱实测门禁（临时安装到真实 ModuleRuntime 沙箱测试） ---------- */
  function callTest(modId, fn, args) {
    return call("yg.testModule", { id: modId, fn: fn, args: args || [] }).then(function (res) {
      var raw = res && res.resultJson;
      if (raw === undefined || raw === null || raw === "" || raw === "undefined") return null;
      if (typeof raw !== "string") return raw;
      try { return JSON.parse(raw); } catch (_) { return raw; }
    });
  }
  function unpackItems(r) {
    if (Array.isArray(r)) return r;
    if (r && Array.isArray(r.items)) return r.items;
    if (r && Array.isArray(r.list)) return r.list;
    return [];
  }

  function runSandboxVerification(analysis, onLog) {
    onLog = onLog || function () {};
    var mf = JSON.parse(JSON.stringify(analysis.manifest));
    var tmpId = mf.id + "_t";
    mf.id = tmpId;
    mf.name = mf.title = mf.name + " (速建测试)";
    var state = { tmpId: tmpId, finalId: analysis.manifest.id, verifiedPlay: false, playError: "" };

    function cleanup() {
      return call("modules.uninstall", { id: tmpId }).catch(function () {});
    }

    return call("modules.uninstall", { id: tmpId }).catch(function () {}).then(function () {
      return call("modules.installFiles", { manifest: JSON.stringify(mf), main: analysis.mainJs });
    }).then(function () {
      return call("modules.enable", { id: tmpId, enabled: true });
    }).then(function () {
      onLog("临时视频源已装入软件真实 JS 沙箱，开始逐项实测接口…");
      return callTest(tmpId, "categories", []);
    }).then(function (cats) {
      if (!Array.isArray(cats) || !cats.length) throw new Error("沙箱实测失败：分类列表为空");
      onLog("✔ 分类/标签页接口实测通过：返回 " + cats.length + " 个分类");
      return callTest(tmpId, "catalogPage", [1, cats[Math.min(1, cats.length - 1)].id, {}]);
    }).then(function (catRes) {
      var items = unpackItems(catRes);
      if (!items.length) throw new Error("沙箱实测失败：分类影片列表为空");
      var covOkN = 0; for (var cvi = 0; cvi < items.length; cvi++) { var cv = items[cvi].cover || items[cvi].coverUrl || items[cvi].pic || ""; if (cv && !isPlaceholderImgUrl(cv)) covOkN++; }
      var covPct = Math.round(covOkN * 100 / items.length);
      state.coverRate = covPct;
      onLog("✔ 列表抓取接口实测通过：返回 " + items.length + " 部影片，封面有效率 " + covPct + "%（如「" + (items[0].title || "") + "」）");
      state.sampleItem = items[0];
      var sid = items[0].sourceId || items[0].id;
      return callTest(tmpId, "detail", [sid, 0]);
    }).then(function (detailRes) {
      var chs = (detailRes && detailRes.chapters) || [];
      if (!chs.length) throw new Error("沙箱实测失败：详情剧集列表为空");
      state.detailData = detailRes;
      onLog("✔ 详情与选集接口实测通过：剧集 " + chs.length + " 集，线路标签 " + ((detailRes.lines && detailRes.lines.length) || 1) + " 条");
      return callTest(tmpId, "search", [1, analysis.querySample || "1"]).then(function (sr) {
        var si = unpackItems(sr);
        state.searchCount = si.length;
        onLog(si.length ? ("✔ 搜索接口实测通过：关键词「" + (analysis.querySample || "1") + "」命中 " + si.length + " 条") : "○ 搜索测试提示：默认测试词未命中结果，可安装后在详情页顶部搜索验证");
        return detailRes;
      }).catch(function () { return state.detailData; });
    }).then(function (detailRes) {
      var ch0 = detailRes.chapters[0];
      var payload = { dramaId: detailRes.id || (state.sampleItem && state.sampleItem.sourceId), chapter: ch0, source: tmpId, index: ch0.currentEpisode || 1, lineIndex: 0 };
      return callTest(tmpId, "resolveMedia", [payload]).then(function (mr) {
        var media = mr && mr.variant ? mr.variant : mr;
        if (media && media.url) {
          state.verifiedPlay = true;
          state.playUrl = media.url;
          onLog("✔ 播放地址解析实测通过（" + (/m3u8/i.test(media.url) ? "HLS m3u8" : "MP4") + "）：" + media.url.slice(0, 110));
        }
      }).catch(function (e) {
        state.playError = e && e.message ? e.message : String(e);
        onLog("! 沙箱播放解析未拿到直链：" + state.playError);
      });
    }).then(function () {
      return cleanup().then(function () { return state; });
    }).catch(function (e) {
      return cleanup().then(function () { throw e; });
    });
  }

  function installVerified(analysis, newName) {
    var mf = JSON.parse(JSON.stringify(analysis.manifest));
    if (newName && trim(newName)) mf.name = mf.title = trim(newName);
    mf.id = analysis.manifest.id;
    mf.id = mf.id.slice(0, 42);
    analysis.manifest.id = mf.id;
    return call("modules.installFiles", { manifest: JSON.stringify(mf), main: analysis.mainJs }).then(function () {
      return call("modules.enable", { id: mf.id, enabled: true }).catch(function () {});
    }).then(function () {
      try {
        var arr = Settings.get("dsbCreatedSources", []);
        if (!Array.isArray(arr)) arr = [];
        arr = arr.filter(function (x) { return x && x.id !== mf.id; });
        arr.unshift({ id: mf.id, name: mf.name, homeUrl: mf.homepage, at: Date.now() });
        Settings.set("dsbCreatedSources", arr.slice(0, 20));
      } catch (_) {}
      return mf;
    });
  }

  /* ---------- 10. UI 页面：源构 · 直链速建 ---------- */
  var modeState = { mode: "home" };

  function injectDsbStyle() {
    var cssText = [
      ".dsb-page{box-sizing:border-box !important;width:100% !important;min-height:100% !important}",
      ".dsb-page .dsb-wrap{display:block !important;max-width:880px !important;margin:0 auto !important;padding:16px 20px 100px !important;width:100% !important;box-sizing:border-box !important}",
      ".dsb-page .dsb-wrap .dsb-card{display:block !important;background:var(--surface, #ffffff) !important;border:1px solid var(--line, rgba(128,128,128,.16)) !important;border-radius:20px !important;padding:18px !important;margin:0 0 14px 0 !important;box-shadow:0 6px 22px rgba(0,0,0,.04) !important;color:var(--text, #17191d) !important;box-sizing:border-box !important;width:100% !important;min-height:0 !important;height:auto !important;float:none !important}",
      ".dsb-page .dsb-wrap .dsb-card-title{display:block !important;font-size:15px !important;font-weight:700 !important;line-height:1.45 !important;color:var(--text, #17191d) !important;margin:0 0 6px 0 !important;padding:0 !important;text-align:left !important;font-family:inherit !important}",
      ".dsb-page .dsb-wrap .dsb-card-sub{display:block !important;font-size:13px !important;line-height:1.68 !important;color:var(--text2, var(--muted, #6e6e73)) !important;margin:0 !important;padding:0 !important;font-weight:400 !important;text-align:left !important}",
      ".dsb-page .dsb-wrap .dsb-mode-grid{display:grid !important;grid-template-columns:repeat(2,minmax(0,1fr)) !important;gap:14px !important;margin:0 0 14px 0 !important;width:100% !important;box-sizing:border-box !important}",
      ".dsb-page .dsb-wrap .dsb-mode-card{position:relative !important;display:flex !important;flex-direction:column !important;align-items:stretch !important;justify-content:flex-start !important;text-align:left !important;width:100% !important;min-width:0 !important;height:auto !important;min-height:0 !important;max-height:none !important;flex:none !important;margin:0 !important;padding:16px !important;border-radius:20px !important;border:1.5px solid var(--line, rgba(128,128,128,.18)) !important;background:var(--surface, #ffffff) !important;cursor:pointer !important;line-height:1.4 !important;white-space:normal !important;box-sizing:border-box !important;overflow:hidden !important;box-shadow:0 4px 16px rgba(0,0,0,.04) !important;color:var(--text, #17191d) !important;transition:border-color .2s,box-shadow .2s,background .2s,transform .15s !important;font-family:inherit !important;text-transform:none !important}",
      ".dsb-page .dsb-wrap .dsb-mode-card.active{border-color:#ff4d79 !important;background:linear-gradient(145deg,rgba(255,77,121,.12),var(--surface, #ffffff) 72%) !important;box-shadow:0 8px 24px rgba(255,77,121,.14) !important}",
      ".dsb-page .dsb-wrap .dsb-mode-card:active{transform:scale(.985) !important}",
      ".dsb-page .dsb-wrap .dsb-m-head{display:flex !important;flex-direction:row !important;align-items:center !important;justify-content:flex-start !important;gap:8px !important;width:100% !important;margin:0 !important;padding:0 !important;height:auto !important;min-height:0 !important;line-height:1 !important}",
      ".dsb-page .dsb-wrap .dsb-m-ico{width:34px !important;height:34px !important;min-width:34px !important;max-width:34px !important;border-radius:11px !important;display:inline-flex !important;align-items:center !important;justify-content:center !important;background:rgba(255,77,121,.12) !important;color:#ff4d79 !important;flex:0 0 34px !important;padding:0 !important;margin:0 !important;border:none !important}",
      ".dsb-page .dsb-wrap .dsb-m-ico svg{width:19px !important;height:19px !important;min-width:19px !important;display:block !important;margin:0 !important}",
      ".dsb-page .dsb-wrap .dsb-m-ico.blue{background:rgba(59,130,246,.12) !important;color:#3b82f6 !important}",
      ".dsb-page .dsb-wrap .dsb-m-tag{display:inline-flex !important;align-items:center !important;font-size:11px !important;font-weight:600 !important;line-height:1.3 !important;padding:4px 9px !important;border-radius:99px !important;background:rgba(255,77,121,.12) !important;color:#ff4d79 !important;white-space:nowrap !important;height:auto !important;min-height:0 !important;margin:0 !important;border:none !important;flex:0 0 auto !important}",
      ".dsb-page .dsb-wrap .dsb-m-tag.blue{background:rgba(59,130,246,.12) !important;color:#3b82f6 !important}",
      ".dsb-page .dsb-wrap .dsb-m-dot{margin-left:auto !important;margin-right:0 !important;margin-top:0 !important;margin-bottom:0 !important;width:19px !important;height:19px !important;min-width:19px !important;border-radius:50% !important;border:2px solid var(--line, rgba(128,128,128,.35)) !important;background:transparent !important;display:inline-flex !important;align-items:center !important;justify-content:center !important;padding:0 !important;box-sizing:border-box !important;flex:0 0 19px !important}",
      ".dsb-page .dsb-wrap .dsb-mode-card.active .dsb-m-dot{border-color:#ff4d79 !important;background:#ff4d79 !important}",
      ".dsb-page .dsb-wrap .dsb-m-dot::after{content:\"\" !important;display:block !important;width:7px !important;height:7px !important;border-radius:50% !important;background:transparent !important;margin:0 !important;border:none !important}",
      ".dsb-page .dsb-wrap .dsb-mode-card.active .dsb-m-dot::after{background:#ffffff !important}",
      ".dsb-page .dsb-wrap .dsb-m-title{display:block !important;width:100% !important;box-sizing:border-box !important;font-size:16px !important;font-weight:700 !important;line-height:1.4 !important;margin:12px 0 0 0 !important;padding:0 !important;color:var(--text, #17191d) !important;white-space:nowrap !important;word-break:keep-all !important;overflow:visible !important;text-overflow:clip !important;text-align:left !important;height:auto !important;font-family:inherit !important}",
      ".dsb-page .dsb-wrap .dsb-m-desc{display:block !important;width:100% !important;font-size:12.5px !important;line-height:1.62 !important;color:var(--text2, var(--muted, #6e6e73)) !important;margin:7px 0 0 0 !important;padding:0 !important;white-space:normal !important;word-break:break-word !important;min-height:3.24em !important;height:auto !important;text-align:left !important;font-weight:400 !important;font-family:inherit !important}",
      ".dsb-page .dsb-wrap .dsb-label{display:flex !important;flex-direction:row !important;align-items:center !important;justify-content:space-between !important;gap:10px !important;margin:16px 0 8px 0 !important;padding:0 !important;font-size:13.5px !important;font-weight:600 !important;line-height:1.4 !important;color:var(--text, #17191d) !important;text-align:left !important;width:100% !important;height:auto !important;min-height:0 !important}",
      ".dsb-page .dsb-wrap .dsb-card > .dsb-label:first-child{margin-top:0 !important}",
      ".dsb-page .dsb-wrap .dsb-label .opt{font-size:12px !important;font-weight:400 !important;color:var(--text2, var(--muted, #8a8f98)) !important;white-space:nowrap !important;flex-shrink:0 !important}",
      ".dsb-page .dsb-wrap input.dsb-input{display:block !important;width:100% !important;height:48px !important;min-height:48px !important;max-height:48px !important;box-sizing:border-box !important;border:1.5px solid var(--line, rgba(128,128,128,.24)) !important;border-radius:13px !important;padding:0 14px !important;margin:0 !important;font-size:14px !important;line-height:normal !important;font-family:inherit !important;font-weight:400 !important;background:var(--surface2, rgba(127,127,140,.08)) !important;color:var(--text, #17191d) !important;box-shadow:none !important;outline:none !important;float:none !important;text-align:left !important;vertical-align:middle !important}",
      ".dsb-page .dsb-wrap input.dsb-input::placeholder{color:var(--text2, var(--muted, #9aa0aa)) !important;opacity:.8 !important;font-size:13.5px !important;font-weight:400 !important}",
      ".dsb-page .dsb-wrap input.dsb-input:focus{border-color:#ff4d79 !important;box-shadow:0 0 0 3px rgba(255,77,121,.12) !important;background:var(--surface2, rgba(127,127,140,.06)) !important}",
      ".dsb-page .dsb-wrap .dsb-hint{display:block !important;font-size:12px !important;color:var(--text2, var(--muted, #8a8f98)) !important;margin:8px 0 0 0 !important;line-height:1.6 !important;text-align:left !important;font-weight:400 !important}",
      ".dsb-page .dsb-wrap .dsb-btns{display:flex !important;flex-direction:row !important;gap:10px !important;margin:20px 0 0 0 !important;padding:0 !important;width:100% !important;box-sizing:border-box !important}",
      ".dsb-page .dsb-wrap .dsb-btn{display:inline-flex !important;flex-direction:row !important;align-items:center !important;justify-content:center !important;gap:6px !important;height:46px !important;min-height:46px !important;max-height:46px !important;padding:0 18px !important;border-radius:13px !important;border:1px solid var(--line, rgba(128,128,128,.2)) !important;background:var(--surface2, rgba(127,127,140,.1)) !important;color:var(--text, #17191d) !important;font-size:13.5px !important;font-weight:600 !important;line-height:1.2 !important;font-family:inherit !important;cursor:pointer !important;white-space:nowrap !important;writing-mode:horizontal-tb !important;box-sizing:border-box !important;margin:0 !important;text-align:center !important;box-shadow:none !important;text-transform:none !important;flex-shrink:0 !important}",
      ".dsb-page .dsb-wrap .dsb-btns > .dsb-btn.primary, .dsb-page .dsb-wrap #dsb-start{flex:1 1 auto !important;width:100% !important;max-width:100% !important;height:50px !important;min-height:50px !important;max-height:50px !important;border-radius:14px !important;border:none !important;background:linear-gradient(135deg,#ff4d79,#ff7a45) !important;background-color:#ff4d79 !important;color:#ffffff !important;font-size:15px !important;font-weight:700 !important;letter-spacing:.4px !important;box-shadow:0 8px 20px rgba(255,77,121,.24) !important;margin:0 !important;padding:0 20px !important;display:flex !important;align-items:center !important;justify-content:center !important;text-align:center !important;line-height:50px !important}",
      ".dsb-page .dsb-wrap .dsb-btn:active{opacity:.88 !important}",
      ".dsb-page .dsb-wrap .dsb-btn[disabled]{opacity:.5 !important;pointer-events:none !important}",
      ".dsb-page .dsb-wrap .dsb-result-btns{display:grid !important;grid-template-columns:repeat(2,minmax(0,1fr)) !important;gap:10px !important;margin:0 0 18px 0 !important;padding:14px !important;border-radius:20px !important;background:var(--surface, #ffffff) !important;border:1px solid var(--line, rgba(128,128,128,.16)) !important;box-shadow:0 6px 22px rgba(0,0,0,.04) !important;width:100% !important;box-sizing:border-box !important}",
      ".dsb-page .dsb-wrap .dsb-result-btns:empty{display:none !important}",
      ".dsb-page .dsb-wrap .dsb-result-btns > .dsb-btn{display:flex !important;flex-direction:row !important;align-items:center !important;justify-content:center !important;flex:0 0 auto !important;width:100% !important;min-width:0 !important;max-width:100% !important;height:46px !important;min-height:46px !important;max-height:46px !important;padding:0 10px !important;margin:0 !important;border-radius:13px !important;font-size:13.5px !important;font-weight:600 !important;line-height:1.2 !important;white-space:nowrap !important;writing-mode:horizontal-tb !important;word-break:keep-all !important;overflow:hidden !important;box-sizing:border-box !important;gap:6px !important;letter-spacing:0 !important;text-align:center !important;border:1px solid var(--line, rgba(128,128,128,.2)) !important;background:var(--surface2, rgba(127,127,140,.1)) !important;color:var(--text, #17191d) !important;box-shadow:none !important}",
      ".dsb-page .dsb-wrap .dsb-result-btns > .dsb-btn span{white-space:nowrap !important;word-break:keep-all !important;flex:0 0 auto !important;display:inline-block !important;font-size:inherit !important;color:inherit !important;line-height:inherit !important}",
      ".dsb-page .dsb-wrap .dsb-result-btns > .dsb-btn svg{width:17px !important;height:17px !important;min-width:17px !important;flex:0 0 17px !important;display:block !important}",
      ".dsb-page .dsb-wrap .dsb-result-btns > .dsb-btn.primary{grid-column:1 / -1 !important;height:50px !important;min-height:50px !important;max-height:50px !important;font-size:15px !important;font-weight:700 !important;border-radius:14px !important;background:linear-gradient(135deg,#ff4d79,#ff7a45) !important;background-color:#ff4d79 !important;color:#ffffff !important;border:none !important;box-shadow:0 8px 20px rgba(255,77,121,.24) !important}",
      ".dsb-page .dsb-wrap .dsb-result-btns > .dsb-btn.wide, .dsb-page .dsb-wrap .dsb-result-btns > .dsb-btn:only-child{grid-column:1 / -1 !important}",
      ".dsb-page .dsb-wrap .dsb-recent-list{display:block !important;width:100% !important;margin:4px 0 0 0 !important;padding:0 !important}",
      ".dsb-page .dsb-wrap .dsb-recent-item{display:flex !important;flex-direction:row !important;align-items:center !important;gap:12px !important;width:100% !important;padding:12px 0 !important;margin:0 !important;border-bottom:1px solid var(--line, rgba(128,128,128,.12)) !important;background:transparent !important;box-sizing:border-box !important;height:auto !important;min-height:0 !important;border-left:none !important;border-right:none !important;border-top:none !important;border-radius:0 !important}",
      ".dsb-page .dsb-wrap .dsb-recent-item:last-child{border-bottom:none !important;padding-bottom:2px !important}",
      ".dsb-page .dsb-wrap .dsb-recent-ico{width:38px !important;height:38px !important;min-width:38px !important;max-width:38px !important;border-radius:11px !important;background:rgba(255,77,121,.11) !important;color:#ff4d79 !important;display:inline-flex !important;align-items:center !important;justify-content:center !important;font-size:15px !important;font-weight:700 !important;flex:0 0 38px !important;padding:0 !important;margin:0 !important;border:none !important;line-height:38px !important}",
      ".dsb-page .dsb-wrap .dsb-recent-info{flex:1 1 auto !important;min-width:0 !important;display:block !important;margin:0 !important;padding:0 !important;text-align:left !important}",
      ".dsb-page .dsb-wrap .dsb-recent-name{display:block !important;font-size:14px !important;font-weight:600 !important;line-height:1.4 !important;color:var(--text, #17191d) !important;margin:0 0 3px 0 !important;padding:0 !important;white-space:nowrap !important;overflow:hidden !important;text-overflow:ellipsis !important;text-align:left !important}",
      ".dsb-page .dsb-wrap .dsb-recent-url{display:block !important;font-size:12px !important;font-weight:400 !important;line-height:1.4 !important;color:var(--text2, var(--muted, #8a8f98)) !important;margin:0 !important;padding:0 !important;white-space:nowrap !important;overflow:hidden !important;text-overflow:ellipsis !important;text-align:left !important}",
      ".dsb-page .dsb-wrap button.dsb-recent-btn{flex:0 0 auto !important;display:inline-flex !important;align-items:center !important;justify-content:center !important;width:auto !important;min-width:58px !important;height:34px !important;min-height:34px !important;max-height:34px !important;padding:0 16px !important;margin:0 !important;border-radius:99px !important;border:none !important;background:rgba(255,77,121,.10) !important;color:#ff4d79 !important;font-size:12.5px !important;font-weight:600 !important;line-height:34px !important;cursor:pointer !important;box-shadow:none !important;white-space:nowrap !important}",
      ".dsb-page .dsb-wrap .dsb-step{display:flex !important;flex-direction:row !important;align-items:flex-start !important;gap:12px !important;padding:12px 0 !important;margin:0 !important;border-bottom:1px dashed var(--line, rgba(128,128,128,.16)) !important;width:100% !important;height:auto !important;min-height:0 !important;background:transparent !important;border-left:none !important;border-right:none !important;border-top:none !important;border-radius:0 !important;box-sizing:border-box !important}",
      ".dsb-page .dsb-wrap .dsb-step:last-child{border-bottom:none !important}",
      ".dsb-page .dsb-wrap .dsb-step-ico{width:26px !important;height:26px !important;min-width:26px !important;max-width:26px !important;border-radius:50% !important;display:inline-flex !important;align-items:center !important;justify-content:center !important;font-size:12px !important;font-weight:700 !important;flex:0 0 26px !important;background:var(--surface2, rgba(127,127,140,.12)) !important;color:var(--text2, var(--muted, #888888)) !important;line-height:26px !important;padding:0 !important;margin:0 !important;border:none !important}",
      ".dsb-page .dsb-wrap .dsb-step.pending .dsb-step-ico{background:rgba(59,130,246,.18) !important;color:#3b82f6 !important;animation:dsbPulse 1.2s infinite}",
      ".dsb-page .dsb-wrap .dsb-step.ok .dsb-step-ico{background:#22c55e !important;color:#ffffff !important}",
      ".dsb-page .dsb-wrap .dsb-step.fail .dsb-step-ico{background:#ef4444 !important;color:#ffffff !important}",
      ".dsb-page .dsb-wrap .dsb-step .n{display:block !important;font-size:13.5px !important;font-weight:600 !important;line-height:1.45 !important;color:var(--text, #17191d) !important;margin:2px 0 0 0 !important;padding:0 !important;text-align:left !important;font-family:inherit !important}",
      ".dsb-page .dsb-wrap .dsb-step .s{display:block !important;font-size:12px !important;font-weight:400 !important;color:var(--text2, var(--muted, #8a8f98)) !important;margin:4px 0 0 0 !important;padding:0 !important;line-height:1.5 !important;word-break:break-word !important;text-align:left !important;font-family:inherit !important}",
      ".dsb-page .dsb-wrap .dsb-step > div[style*='flex:1']{min-width:0 !important;padding:0 !important;margin:0 !important}",
      ".dsb-page .dsb-wrap .dsb-log{display:block !important;margin:8px 0 0 0 !important;max-height:220px !important;height:auto !important;overflow:auto !important;background:#12151e !important;color:#c8f7d4 !important;font:11.5px/1.65 Menlo,Consolas,monospace !important;font-size:11.5px !important;line-height:1.65 !important;padding:12px 14px !important;border-radius:14px !important;white-space:pre-wrap !important;word-break:break-all !important;border:none !important;box-shadow:none !important}",
      ".dsb-page .dsb-wrap .dsb-ok-banner{display:block !important;padding:13px 15px !important;border-radius:14px !important;background:rgba(34,197,94,.08) !important;border:1px solid rgba(34,197,94,.25) !important;border-left:4px solid #22c55e !important;color:var(--text, #17191d) !important;font-size:13.5px !important;font-weight:500 !important;line-height:1.65 !important;margin:0 0 12px 0 !important;text-align:left !important}",
      ".dsb-page .dsb-wrap .dsb-warn-banner{display:block !important;padding:12px 14px !important;border-radius:14px !important;background:rgba(245,158,11,.08) !important;border:1px solid rgba(245,158,11,.25) !important;border-left:4px solid #f59e0b !important;color:var(--text, #17191d) !important;font-size:12.5px !important;font-weight:400 !important;line-height:1.65 !important;margin:0 0 12px 0 !important;text-align:left !important}",
      ".dsb-page .dsb-wrap .dsb-err-banner{display:block !important;padding:12px 14px !important;border-radius:14px !important;background:rgba(239,68,68,.07) !important;border:1px solid rgba(239,68,68,.25) !important;border-left:4px solid #ef4444 !important;color:var(--text, #17191d) !important;font-size:12.5px !important;font-weight:400 !important;line-height:1.65 !important;margin:0 0 12px 0 !important;text-align:left !important}",
      "@keyframes dsbPulse{0%,100%{opacity:1}50%{opacity:.4}}",
      "@media (max-width:560px){.dsb-page .dsb-wrap{padding:12px 14px 96px !important}.dsb-page .dsb-wrap .dsb-card{padding:15px !important;border-radius:18px !important}.dsb-page .dsb-wrap .dsb-mode-card{padding:13px !important}.dsb-page .dsb-wrap .dsb-m-title{font-size:15px !important}.dsb-page .dsb-wrap .dsb-m-desc{font-size:12px !important}}"
    ].join("\n");
    var st = document.getElementById("dsb-style");
    if (!st) {
      st = document.createElement("style");
      st.id = "dsb-style";
      document.head.appendChild(st);
    }
    if (st.textContent !== cssText) st.textContent = cssText;
  }

  function openDirectPage() {
    Router.push("yuanGouDirect", {});
  }

  function renderForm(root) {
    var m = modeState.mode;
    root.innerHTML =
      '<div class="topbar"><button type="button" class="icon-btn dsb-back" aria-label="返回">' + icon("back") + '</button><span class="topbar-title">直链速建</span><span class="sp"></span></div>' +
      '<div class="dsb-wrap">' +
        '<div class="dsb-card" style="padding:14px 16px">' +
          '<div class="dsb-card-title">免 AI 自动抓取，生成软件原生视频源</div>' +
          '<div class="dsb-card-sub">无需任何大模型配置，直接抓取目标网站的分类标签、筛选、列表、详情选集、搜索与播放地址，生成在切换视频源「优幕视频源」中直接使用的源。</div>' +
        '</div>' +
        '<div class="dsb-mode-grid">' +
          '<button type="button" class="dsb-mode-card' + (m === "home" ? " active" : "") + '" data-m="home">' +
            '<div class="dsb-m-head"><span class="dsb-m-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L3 14h8l-1 8 10-12h-8l1-8z"/></svg></span><span class="dsb-m-tag">最省心</span><span class="dsb-m-dot"></span></div>' +
            '<div class="dsb-m-title">单首页速建</div>' +
            '<div class="dsb-m-desc">只填首页网址，自动抓取列表、分类筛选、详情、搜索与播放页。</div>' +
          '</button>' +
          '<button type="button" class="dsb-mode-card' + (m === "full" ? " active" : "") + '" data-m="full">' +
            '<div class="dsb-m-head"><span class="dsb-m-ico blue"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2"/></svg></span><span class="dsb-m-tag blue">更精准</span><span class="dsb-m-dot"></span></div>' +
            '<div class="dsb-m-title">完整链接速建</div>' +
            '<div class="dsb-m-desc">一次填首页、详情、播放、筛选与搜索链接，精准对应抓取规则。</div>' +
          '</button>' +
        '</div>' +
        '<div class="dsb-card">' +
          '<div class="dsb-label">网站首页链接 <span class="opt">必填</span></div>' +
          '<input class="dsb-input" id="dsb-home" type="text" placeholder="例如：https://www.example.com" autocomplete="off" autocorrect="off" spellcheck="false">' +
          '<div class="dsb-label">视频源名称 <span class="opt">选填 · 不填自动读取网站名</span></div>' +
          '<input class="dsb-input" id="dsb-name" type="text" placeholder="例如：某某影视" autocomplete="off">' +
          (m === "full" ?
            '<div class="dsb-label">分类筛选页链接 <span class="opt">选填 · 用于提取标签筛选和分页</span></div>' +
            '<input class="dsb-input" id="dsb-cat" type="text" placeholder="例如：https://www.example.com/type/movie 或带 {page} 分页占位" autocomplete="off">' +
            '<div class="dsb-label">搜索页链接 <span class="opt">选填 · 支持 {key} 关键词占位</span></div>' +
            '<input class="dsb-input" id="dsb-search" type="text" placeholder="例如：https://www.example.com/search?wd={key}" autocomplete="off">' +
            '<div class="dsb-hint">用 <b>{key}</b> 代表搜索关键词（例如 …?wd={key}）；若只填普通搜索地址，软件会尝试自动拼接关键词参数并验证。</div>' +
            '<div class="dsb-label">详情页链接 <span class="opt">选填 · 任一部影片的详情页地址</span></div>' +
            '<input class="dsb-input" id="dsb-detail" type="text" placeholder="例如：https://www.example.com/detail/12345.html" autocomplete="off">' +
            '<div class="dsb-hint">填写后会从这个详情页分析简介、封面、线路和选集列表，并在详情页里找到的真实播放页验证播放地址。</div>' +
            '<div class="dsb-label">播放页链接 <span class="opt">选填 · 任意一集的播放页地址</span></div>' +
            '<input class="dsb-input" id="dsb-play" type="text" placeholder="例如：https://www.example.com/play/12345-1-1.html" autocomplete="off">' : '') +
          '<div class="dsb-btns">' +
            '<button type="button" class="dsb-btn primary" id="dsb-start">开始抓取并生成视频源</button>' +
          '</div>' +
          '<div id="dsb-err-box"></div>' +
        '</div>' +
        buildRecentSourcesHtml() +
      '</div>';

    root.querySelector(".dsb-back").onclick = function () { Router.back(); };
    var cards = root.querySelectorAll(".dsb-mode-card");
    for (var i = 0; i < cards.length; i++) {
      cards[i].onclick = function () {
        var newM = this.getAttribute("data-m");
        if (newM === modeState.mode) return;
        // 保留已填写的值
        savedInputs = readInputs(root);
        modeState.mode = newM;
        renderForm(root);
      };
    }
    if (savedInputs) {
      var idsMap = { homeUrl: "#dsb-home", name: "#dsb-name", catUrl: "#dsb-cat", searchUrl: "#dsb-search", detailUrl: "#dsb-detail", playUrl: "#dsb-play" };
      for (var k in idsMap) { var el = root.querySelector(idsMap[k]); if (el && savedInputs[k]) el.value = savedInputs[k]; }
      savedInputs = null;
    }
    bindRecentButtons(root);

    root.querySelector("#dsb-start").onclick = function () {
      var vals = readInputs(root);
      savedInputs = vals;
      if (!vals.homeUrl) {
        root.querySelector("#dsb-err-box").innerHTML = '<div class="dsb-err-banner" style="margin-top:14px">请先填写网站首页链接</div>';
        root.querySelector("#dsb-home").focus();
        return;
      }
      startBuildFlow(root, vals);
    };
  }

  var savedInputs = null;
  function readInputs(root) {
    function v(s) { var e = root.querySelector(s); return e ? trim(e.value) : ""; }
    return { mode: modeState.mode, homeUrl: v("#dsb-home"), name: v("#dsb-name"), catUrl: v("#dsb-cat"), searchUrl: v("#dsb-search"), detailUrl: v("#dsb-detail"), playUrl: v("#dsb-play") };
  }

  function buildRecentSourcesHtml() {
    var arr = [];
    try { arr = Settings.get("dsbCreatedSources", []) || []; } catch (_) {}
    if (!arr.length) return "";
    var html = '<div class="dsb-card"><div class="dsb-card-title">最近由直链速建生成的视频源</div><div class="dsb-recent-list">';
    for (var i = 0; i < Math.min(arr.length, 6); i++) {
      html += '<div class="dsb-recent-item"><div class="dsb-recent-ico">源</div><div class="dsb-recent-info"><div class="dsb-recent-name">' + escHtml(arr[i].name || arr[i].id) + '</div><div class="dsb-recent-url">' + escHtml(arr[i].homeUrl || "") + '</div></div><button type="button" class="dsb-recent-btn dsb-use-src" data-id="' + escHtml(arr[i].id) + '">启用</button></div>';
    }
    return html + "</div></div>";
  }
  function bindRecentButtons(root) {
    Array.prototype.forEach.call(root.querySelectorAll(".dsb-use-src"), function (b) {
      b.onclick = function () { useBuiltSource(b.getAttribute("data-id")); };
    });
  }

  function useBuiltSource(id) {
    if (!id) return;
    var done = function () {
      try { if (window.HomeCache) { HomeCache.cats = null; HomeCache.source = null; HomeCache.data = {}; } window.HomeStartupSnapshot = null; window.HomeNeedsRefresh = true; } catch (_) {}
      try { if (window.mainTabs) { ["home", "category"].forEach(function (k) { var e = mainTabs[k]; if (e && e.root) e.root.__alive = false; try { delete mainTabs[k]; } catch (_) {} }); } } catch (_) {}
      Router.reset("home", { source: id, category: "" });
      try { mainTabs.home = Router.current; } catch (_) {}
      toast("已切换新视频源，首页正在加载");
    };
    if (typeof switchSourceClean === "function") {
      Promise.resolve(switchSourceClean(id, { isPlugin: false })).then(done, done);
      return;
    }
    try { Settings.data.currentSource = id; Settings.data.activePluginId = ""; } catch (_) {}
    Promise.resolve(Settings.set("currentSource", id)).then(function () { return Settings.set("activePluginId", ""); }).then(done, done);
  }

  function startBuildFlow(root, vals) {
    injectDsbStyle();
    root.innerHTML =
      '<div class="topbar"><button type="button" class="icon-btn dsb-abort" aria-label="返回">' + icon("back") + '</button><span class="topbar-title">直链速建执行中</span><span class="sp"></span></div>' +
      '<div class="dsb-wrap">' +
        '<div class="dsb-card" id="dsb-banner-host"></div>' +
        '<div class="dsb-card"><div id="dsb-steps"></div></div>' +
        '<div class="dsb-card"><div class="dsb-card-title" style="margin-bottom:8px">实时抓取日志</div><div class="dsb-log" id="dsb-log"></div></div>' +
        '<div class="dsb-result-btns" id="dsb-action-btns"></div>' +
      '</div>';

    var cancelled = false;
    root.querySelector(".dsb-abort").onclick = function () { cancelled = true; Router.back(); };

    var stepDefs = [
      "抓取网站首页，识别导航分类、标签栏与标签页",
      "识别影片列表卡片规则、分类筛选与分页规则",
      "验证搜索接口规则",
      "抓取示例详情页，分析简介、封面与多线路剧集",
      "分析播放页与视频直链提取规则",
      "沙箱实测：分类/列表/详情/搜索/播放",
      "生成并安装到软件「优幕视频源」列表"
    ];
    var stepEls = [];
    var hostEl = root.querySelector("#dsb-steps");
    for (var i = 0; i < stepDefs.length; i++) {
      var d = document.createElement("div");
      d.className = "dsb-step";
      d.innerHTML = '<div class="dsb-step-ico">' + (i + 1) + '</div><div style="flex:1"><div class="n">' + stepDefs[i] + '</div><div class="s">等待执行…</div></div>';
      hostEl.appendChild(d);
      stepEls.push(d);
    }
    var logEl = root.querySelector("#dsb-log");
    _dsbNetLogger = function (m) { pushLog(m); };
    var logs = [];
    function pushLog(s) {
      logs.push("[" + new Date().toTimeString().slice(0, 8) + "] " + s);
      logEl.textContent = logs.join("\n");
      logEl.scrollTop = logEl.scrollHeight;
    }
    var curStep = -1;
    function onStep(title, fn) {
      // 找到匹配的 stepDef 下标推进（runFullAnalysis 内部按顺序触发前 5 步）
      curStep++;
      var idx = curStep;
      for (var j = 0; j < stepEls.length; j++) {
        if (j < idx && !stepEls[j].classList.contains("fail")) { stepEls[j].className = "dsb-step ok"; stepEls[j].firstChild.textContent = "✓"; }
      }
      if (stepEls[idx]) { stepEls[idx].className = "dsb-step pending"; stepEls[idx].querySelector(".s").textContent = "正在执行：请稍候…"; }
      return Promise.resolve().then(fn).then(function (res) {
        if (cancelled) return res;
        if (stepEls[idx]) {
          stepEls[idx].className = "dsb-step ok";
          stepEls[idx].firstChild.textContent = "✓";
          stepEls[idx].querySelector(".s").textContent = "已完成";
        }
        return res;
      }).catch(function (e) {
        if (stepEls[idx]) { stepEls[idx].className = "dsb-step fail"; stepEls[idx].firstChild.textContent = "!"; stepEls[idx].querySelector(".s").textContent = e.message || "失败"; }
        throw e;
      });
    }

    var actionsEl = root.querySelector("#dsb-action-btns");
    var bannerHost = root.querySelector("#dsb-banner-host");
    var analysisResult = null;

    runFullAnalysis({
      mode: vals.mode, homeUrl: vals.homeUrl, name: vals.name,
      catUrl: vals.catUrl, searchUrl: vals.searchUrl, detailUrl: vals.detailUrl, playUrl: vals.playUrl,
      onLog: pushLog, onStep: onStep
    }).then(function (analysis) {
      if (cancelled) return;
      analysisResult = analysis;
      // 第 6 步：沙箱实测
      var idx = 5;
      for (var j = 0; j < idx; j++) { stepEls[j].className = "dsb-step ok"; stepEls[j].firstChild.textContent = "✓"; stepEls[j].querySelector(".s").textContent = "已完成"; }
      stepEls[idx].className = "dsb-step pending"; stepEls[idx].querySelector(".s").textContent = "正在沙箱实测…";
      return runSandboxVerification(analysis, pushLog).then(function (vstate) {
        if (cancelled) return;
        analysis.vstate = vstate;
        stepEls[idx].className = "dsb-step ok"; stepEls[idx].firstChild.textContent = "✓";
        stepEls[idx].querySelector(".s").textContent = "实测完成" + (vstate.verifiedPlay ? "（含播放地址验证）" : "（播放直链待验证）");

        var idx7 = 6;
        function doInstallAndFinish() {
          stepEls[idx7].className = "dsb-step pending"; stepEls[idx7].querySelector(".s").textContent = "正在写入视频源…";
          return installVerified(analysis, vals.name).then(function (mf) {
            _dsbNetLogger = null;
            stepEls[idx7].className = "dsb-step ok"; stepEls[idx7].firstChild.textContent = "✓"; stepEls[idx7].querySelector(".s").textContent = "已安装并启用";
            bannerHost.innerHTML = '<div class="dsb-ok-banner">视频源「' + escHtml(mf.name) + '」已生成并安装到软件「优幕视频源」列表！<br>可直接点击「立即使用该源」切换体验首页、分类筛选、搜索、详情与播放，也可在切换视频源弹窗中随时找到它。</div>' +
              (analysis.vstate.verifiedPlay ? "" : '<div class="dsb-warn-banner">播放直链预验证提示：' + escHtml(analysis.vstate.playError || "自动测试未抓到静态直链") + '<br>已内置通用多层播放解析器（支持 m3u8/mp4/iframe/内嵌JSON/base64），请进入播放页实测；部分使用深度加密播放器的网站可能需要使用「AI 智能构建」深度定制。</div>');
            actionsEl.innerHTML = '<button type="button" class="dsb-btn primary" id="dsb-use-now"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.14v14l11-7-11-7z"/></svg><span>立即使用该源</span></button><button type="button" class="dsb-btn ghost" id="dsb-build-more"><span>再建一个源</span></button><button type="button" class="dsb-btn ghost" id="dsb-back-yg"><span>返回源构工坊</span></button>';
            root.querySelector("#dsb-use-now").onclick = function () { useBuiltSource(mf.id); };
            root.querySelector("#dsb-build-more").onclick = function () { modeState.mode = vals.mode; renderForm(root); };
            root.querySelector("#dsb-back-yg").onclick = function () { Router.reset("home", {}); setTimeout(function () { Router.push("yuanGou", {}); }, 60); };
          });
        }
        if (!analysis.vstate.verifiedPlay) {
          bannerHost.innerHTML = '<div class="dsb-warn-banner">列表、分类筛选、详情选集、搜索已在沙箱实测通过；但示例播放页未抓到静态视频地址（' + escHtml(analysis.vstate.playError || "") + '）。你可以先安装测试，部分播放页依赖剧集不同可能可以正常播放。</div>';
          actionsEl.innerHTML = '<button type="button" class="dsb-btn primary" id="dsb-force-install"><span>仍然安装此视频源</span></button><button type="button" class="dsb-btn ghost wide" id="dsb-edit-back"><span>修改链接重新抓取</span></button>';
          root.querySelector("#dsb-force-install").onclick = doInstallAndFinish;
          root.querySelector("#dsb-edit-back").onclick = function () { renderForm(root); };
          return;
        }
        return doInstallAndFinish();
      });
    }).catch(function (e) {
      if (cancelled) return;
      try { pushLog("✘ 流程终止：" + (e && e.message ? e.message : String(e))); } catch (_) {}
      _dsbNetLogger = null;
      bannerHost.innerHTML = '<div class="dsb-err-banner">直链速建未完成：' + escHtml(e && e.message ? e.message : String(e)) + '<br><br>建议排查：<br>1. 确认网址可在浏览器直接打开且没有强制登录墙或验证码拦截；<br>2. 若单首页自动识别失败，切换「完整链接速建」手动填入分类筛选页、详情页、搜索页链接，成功率更高；<br>3. 对结构特别复杂或强加密网站，可改用源构首页的「AI 智能构建」。</div>';
      actionsEl.innerHTML = '<button type="button" class="dsb-btn primary" id="dsb-err-retry"><span>返回修改并重新抓取</span></button>';
      root.querySelector("#dsb-err-retry").onclick = function () { renderForm(root); };
    });
  }

  /* ---------- 页面注册 ---------- */
  Pages.yuanGouDirect = function (root) {
    injectDsbStyle();
    root.classList.add("yuangou-page", "dsb-page");
    if (document.body.classList.contains("plugin-active")) {
      // 不影响
    }
    renderForm(root);
    root.__alive = true;
    root.__resume = function () { root.__alive = true; };
  };

  window.DirectSourceBuilder = { open: openDirectPage, buildMain: buildModuleMainJs };
})();
