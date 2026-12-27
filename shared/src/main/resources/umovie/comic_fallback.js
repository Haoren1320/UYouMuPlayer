// App-side comic pages fallback for older modules that do not export comicPages.
// Runs inside the module's own Rhino scope so __ymInternals.getText reuses module cookies / anti-bot logic.
function __ymFallbackComicPages(chUrl) {
  chUrl = String(chUrl || '').replace(/^\s+|\s+$/g, '');
  if (!/^https?:\/\//i.test(chUrl)) throw new Error('无效的漫画章节地址');
  var ib = (typeof __exports !== 'undefined' && __exports && __exports.__ymInternals) || {};
  var siteKey = String(ib.siteKey || '');
  var siteHome = String(ib.siteHome || '');

  function subBytes(arr, from, to) {
    var out = [];
    for (var i = from; i < to; i++) out.push(arr[i]);
    return out;
  }
  function getAttr(t, name) {
    if (typeof ib.getAttr === 'function') return ib.getAttr(t, name);
    var m = String(t).match(new RegExp('\\b' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i'));
    return m ? (m[1] !== undefined ? m[1] : (m[2] !== undefined ? m[2] : m[3])) : '';
  }
  function absUrl(u, base) {
    if (!u) return '';
    u = String(u).replace(/&amp;/g, '&').replace(/^\s+|\s+$/g, '');
    if (typeof ib.absUrl === 'function') {
      try { var r = ib.absUrl(u); if (r) return r; } catch (e) {}
    }
    if (/^https?:\/\//i.test(u)) return u;
    var b = base || siteHome || chUrl;
    if (u.indexOf('//') === 0) return 'https:' + u;
    var m = String(b).match(/^(https?:\/\/[^/]+)/i);
    var origin = m ? m[1] : '';
    if (u.charAt(0) === '/') return origin + u;
    var dir = String(b).split('#')[0].split('?')[0].replace(/[^/]*$/, '');
    return dir + u;
  }
  function httpGet(url) {
    var headers = siteHome ? { 'Referer': siteHome } : {};
    if (typeof ib.getText === 'function') {
      try { var t = ib.getText(url, headers); if (t) return t; } catch (e) {}
    }
    var r = host.fetch({ url: url, method: 'GET', headers: headers, timeoutMs: 22000 });
    var b = r && r.body;
    if (typeof b === 'string') return b;
    if (b && b.length) {
      try { return host.utf8Decode(b); } catch (e) {}
    }
    return '';
  }
  function dedupe(arr) {
    var seen = {}, out = [];
    for (var i = 0; i < arr.length; i++) {
      var u = arr[i];
      if (u && !seen[u]) { seen[u] = true; out.push(u); }
    }
    return out;
  }

  // Try host-side short cache (10 min) to avoid refetching identical chapter repeatedly
  try {
    if (typeof host !== 'undefined' && typeof host.cacheGet === 'function') {
      var c = host.cacheGet('ym_comic_fb_v1:' + chUrl);
      if (typeof c === 'string' && c.charAt(0) === '{') c = JSON.parse(c);
      if (c && c.images && c.images.length) return c;
    }
  } catch (e0) {}

  var html = httpGet(chUrl);
  if (!html) throw new Error('章节页面获取失败，请检查网络或稍后重试');
  var images = [];
  var imgReferer = siteHome || chUrl;

  // Detect site from URL if manifest SITE_KEY was not exposed
  if (!siteKey) {
    if (/manhuaku\.com/i.test(chUrl)) siteKey = 'manhuaku';
    else if (/kkwebtoon\.com/i.test(chUrl)) siteKey = 'kkwebtoon';
    else if (/benzhu\.cc/i.test(chUrl)) siteKey = 'benzhu';
    else if (/manhuahao\.com/i.test(chUrl)) siteKey = 'manhuahao';
  }

  if (siteKey === 'manhuaku' || /data-source-base=/.test(html) && /chapter-image/.test(html)) {
    var baseMatch = html.match(/data-source-base="([^"]+)"/);
    var cdnBase = (baseMatch && baseMatch[1]) || 'https://image1.manhuaku.com.cn';
    var tags = html.match(/<img\b[^>]*>/gi) || [];
    for (var i = 0; i < tags.length; i++) {
      var t = tags[i];
      var cls = getAttr(t, 'class') || '';
      if (cls.indexOf('chapter-image') === -1) continue;
      var u = getAttr(t, 'data-src') || getAttr(t, 'src') || '';
      if (!u || /loading-bean|\.gif/i.test(u)) {
        var lp = getAttr(t, 'data-line-path') || '';
        if (lp) u = cdnBase.replace(/\/+$/, '') + (lp.charAt(0) === '/' ? lp : '/' + lp);
      }
      u = absUrl(u);
      if (/^https?:\/\//i.test(u) && !/loading-bean|AD_IMG|\.gif/i.test(u)) images.push(u);
    }
    if (!images.length) {
      var m = html.match(/https?:\/\/image1\.manhuaku\.com\.cn\/mh\/[^"'\s\\]+\.(?:webp|jpg|png)/gi) || [];
      for (var j = 0; j < m.length; j++) if (!/cover/i.test(m[j])) images.push(m[j]);
    }
  } else if (siteKey === 'manhuahao' || (/\bparams\s*=\s*('(?:[^'\\]|\\.)*')/.test(html) && !/comic_status/.test(''))) {
    var pm = html.match(/\bparams\s*=\s*('(?:[^'\\]|\\.)*')/);
    if (!pm) throw new Error('未找到加密 params 参数（可能章节已下架或改版）');
    var rawInner = pm[1].slice(1, -1).replace(/\\(u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[^ux])/g, function (mm, g) {
      if (g.charAt(0) === 'u') return String.fromCharCode(parseInt(g.slice(1), 16));
      if (g.charAt(0) === 'x') return String.fromCharCode(parseInt(g.slice(1), 16));
      return g;
    });
    var enc = host.base64Decode(rawInner.replace(/\s+/g, ''));
    if (!enc || enc.length < 32) throw new Error('params 密文长度过短');
    var iv = subBytes(enc, 0, 16);
    var ct = subBytes(enc, 16, enc.length);
    var dec = host.aesCbcDecrypt('5V&RoR%Jf@pJPydF', iv, ct);
    var padLen = Number(dec[dec.length - 1]) || 0;
    var endLen = (padLen > 0 && padLen <= 16) ? (dec.length - padLen) : dec.length;
    var plain = host.utf8Decode(subBytes(dec, 0, endLen));
    var d = JSON.parse(plain);
    if (d.comic_status === 'down') throw new Error('该漫画已下架');
    var localImgs = Object.prototype.toString.call(d.chapter_local_images) === '[object Array]' ? d.chapter_local_images : [];
    var remoteImgs = Object.prototype.toString.call(d.chapter_images) === '[object Array]' ? d.chapter_images : [];
    var hostBase = d.images_domain || (Object.prototype.toString.call(d.images_hosts) === '[object Array]' && d.images_hosts[0]) || 'https://s3-sign.gimg.top';
    var srcList = localImgs.length ? localImgs : remoteImgs;
    for (var k = 0; k < srcList.length; k++) {
      var item = String(srcList[k] || '');
      var u2 = /^https?:\/\//i.test(item) ? item : (hostBase.replace(/\/+$/, '') + '/' + item.replace(/^\/+/, ''));
      if (/^https?:\/\//i.test(u2)) images.push(u2);
    }
    imgReferer = siteHome || imgReferer;
  } else if (siteKey === 'kkwebtoon') {
    var tags2 = html.match(/<img\b[^>]*>/gi) || [];
    for (var a = 0; a < tags2.length; a++) {
      var t2 = tags2[a];
      var u3 = getAttr(t2, 'src') || getAttr(t2, 'data-src') || '';
      if (!u3 || u3.indexOf('/chapter/') === -1 || u3.indexOf('/cover/') !== -1) continue;
      u3 = absUrl(u3);
      if (/^https?:\/\//i.test(u3)) images.push(u3);
    }
  } else if (siteKey === 'benzhu') {
    var tags3 = html.match(/<img\b[^>]*>/gi) || [];
    for (var b = 0; b < tags3.length; b++) {
      var t3 = tags3[b];
      var cls3 = getAttr(t3, 'class') || '';
      if (cls3.indexOf('lazy-read') === -1) continue;
      var u4 = getAttr(t3, 'data-original') || getAttr(t3, 'data-src') || '';
      u4 = absUrl(u4);
      if (/^https?:\/\//i.test(u4) && !/huanchong|\{\{/i.test(u4)) images.push(u4);
    }
  }

  // Generic fallback for other comic modules without comicPages
  if (!images.length) {
    var jsonArrKeys = ['images', 'imageUrls', 'chapter_images', 'picList', 'imgList', 'pics', 'urls'];
    for (var ka = 0; ka < jsonArrKeys.length && !images.length; ka++) {
      var rx = new RegExp('["\']' + jsonArrKeys[ka] + '["\']\\s*:\\s*\\[([^\\]]+)\\]', 'g');
      var mm;
      while ((mm = rx.exec(html)) !== null) {
        var strRx = /["']([^"']+\.(?:jpg|jpeg|png|webp|gif)(?:\?[^"']*)?)["']/gi;
        var sm, tmp = [];
        while ((sm = strRx.exec(mm[1])) !== null) tmp.push(absUrl(sm[1]));
        if (tmp.length > images.length) images = tmp;
      }
    }
  }
  if (!images.length) {
    var allTags = html.match(/<img\b[^>]*>/gi) || [];
    var cand = [];
    for (var g = 0; g < allTags.length; g++) {
      var tg = allTags[g];
      var uu = getAttr(tg, 'data-original') || getAttr(tg, 'data-src') || getAttr(tg, 'data-lazy-src') || getAttr(tg, 'src') || '';
      if (!uu || /loading|spinner|blank|avatar|logo|icon|cover|qrcode|AD_IMG|ad_|\.gif/i.test(uu)) continue;
      var clsG = (getAttr(tg, 'class') || '') + ' ' + (getAttr(tg, 'id') || '');
      var score = /chapter|comic|pic|content|reader|mh_|lazy-read|article/i.test(clsG) ? 2 : 1;
      uu = absUrl(uu);
      if (/^https?:\/\//i.test(uu)) cand.push({ u: uu, s: score });
    }
    cand.sort(function (a, b) { return b.s - a.s; });
    images = cand.map(function (x) { return x.u; });
  }

  images = dedupe(images).slice(0, 500);
  if (!images.length) throw new Error('该章节未解析到页面图片，请稍后重试或换线路');
  var out = {
    ok: true, comic: true, isComic: true,
    chapterUrl: chUrl, images: images,
    pages: images.length, total: images.length,
    referer: imgReferer, title: ib.siteTitle || '', fallback: true
  };
  try {
    if (typeof host !== 'undefined' && typeof host.cacheSet === 'function') host.cacheSet('ym_comic_fb_v1:' + chUrl, JSON.stringify(out), 600000);
  } catch (e2) {}
  return out;
}
