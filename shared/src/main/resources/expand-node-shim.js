(function (global) {
  "use strict";
  if (global.__YM_NODE_SHIM_READY__) return;
  global.__YM_NODE_SHIM_READY__ = true;

  var PKG_DIR = global.__YM_PKG_DIR__ || "/";
  global.process = {
    env: { PORT: "3210", HOST: "127.0.0.1", NODE_ENV: "production", MAX_UPLOAD_MB: "100" },
    platform: "linux",
    version: "v20.0.0",
    argv: ["node", "server.js"],
    cwd: function () { return PKG_DIR; },
    nextTick: function (fn) { var args = Array.prototype.slice.call(arguments, 1); Promise.resolve().then(function () { fn.apply(null, args); }); },
    exit: function (code) { throw new Error("process.exit(" + (code || 0) + ")"); },
    on: function () {}, once: function () {}, removeListener: function () {},
    stdout: { write: function (s) { try { global.__ymLog && global.__ymLog(String(s)); } catch (_) {} return true; } },
    stderr: { write: function (s) { try { global.__ymLog && global.__ymLog(String(s)); } catch (_) {} return true; } }
  };
  global.setImmediate = function (fn) { var args = Array.prototype.slice.call(arguments, 1); return global.setTimeout(function () { fn.apply(null, args); }, 0); };
  global.clearImmediate = function (id) { global.clearTimeout(id); };
  function jparse(s) { return JSON.parse(String(s || "{}")); }

  /* ---------------- UTF-8 & Base64 ---------------- */
  function utf8Encode(str) {
    str = String(str);
    var out = [], i = 0, c;
    while (i < str.length) {
      c = str.charCodeAt(i++);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) { out.push(0xC0 | (c >> 6), 0x80 | (c & 63)); }
      else if (c >= 0xD800 && c <= 0xDBFF && i < str.length) {
        var c2 = str.charCodeAt(i++);
        var cp = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00);
        out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      } else out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
  }
  function utf8Decode(u8, start, end) {
    start = start || 0; end = end == null ? u8.length : end;
    var s = "", i = start;
    while (i < end) {
      var b0 = u8[i++];
      if (b0 < 0x80) s += String.fromCharCode(b0);
      else if ((b0 & 0xE0) === 0xC0) s += String.fromCharCode(((b0 & 31) << 6) | (u8[i++] & 63));
      else if ((b0 & 0xF0) === 0xE0) s += String.fromCharCode(((b0 & 15) << 12) | ((u8[i++] & 63) << 6) | (u8[i++] & 63));
      else {
        var cp = ((b0 & 7) << 18) | ((u8[i++] & 63) << 12) | ((u8[i++] & 63) << 6) | (u8[i++] & 63);
        cp -= 0x10000; s += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 1023));
      }
    }
    return s;
  }
  var B64_CH = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function b64Encode(u8) {
    var out = "", i = 0;
    while (i < u8.length) {
      var a = u8[i++], b = i < u8.length ? u8[i++] : -1, c = i < u8.length ? u8[i++] : -1;
      out += B64_CH[a >> 2] + B64_CH[((a & 3) << 4) | (b >= 0 ? b >> 4 : 0)] + (b >= 0 ? B64_CH[((b & 15) << 2) | (c >= 0 ? c >> 6 : 0)] : "=") + (c >= 0 ? B64_CH[c & 63] : "=");
    }
    return out;
  }
  function b64Decode(str) {
    str = String(str || "").replace(/[^A-Za-z0-9+/=]/g, "");
    var out = [], i = 0;
    while (i < str.length) {
      var c0 = B64_CH.indexOf(str[i++]), c1 = B64_CH.indexOf(str[i++]);
      var ch2 = str[i++] || "=", ch3 = str[i++] || "=";
      var c2 = ch2 === "=" ? -1 : B64_CH.indexOf(ch2), c3 = ch3 === "=" ? -1 : B64_CH.indexOf(ch3);
      var t = (c0 << 18) | ((c1 & 63) << 12) | ((c2 < 0 ? 0 : c2) << 6) | (c3 < 0 ? 0 : c3);
      out.push((t >> 16) & 255);
      if (ch2 !== "=" && c2 >= 0) out.push((t >> 8) & 255);
      if (ch3 !== "=" && c3 >= 0) out.push(t & 255);
    }
    return new Uint8Array(out);
  }
  global.btoa = function (s) { var u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return b64Encode(u); };
  global.atob = function (s) { var u = b64Decode(s); var r = ""; for (var i = 0; i < u.length; i++) r += String.fromCharCode(u[i]); return r; };
  global.TextEncoder = function () {};
  global.TextEncoder.prototype.encode = function (s) { return utf8Encode(s); };
  global.TextDecoder = function (enc) { this.encoding = enc || "utf-8"; };
  global.TextDecoder.prototype.decode = function (u) { return utf8Decode(u ? new Uint8Array(u.buffer || u, u.byteOffset || 0, u.byteLength) : new Uint8Array(0)); };

  /* ---------------- Buffer ---------------- */
  function toU8(v, enc) {
    if (v == null) return new Uint8Array(0);
    if (v instanceof Buffer) return new Uint8Array(v);
    if (v instanceof Uint8Array) return new Uint8Array(v.buffer, v.byteOffset, v.length);
    if (v instanceof ArrayBuffer) return new Uint8Array(v);
    if (Array.isArray(v) || typeof v.length === "number" && typeof v !== "string") { var r = new Uint8Array(v.length); for (var i = 0; i < v.length; i++) r[i] = v[i] & 255; return r; }
    enc = String(enc || "utf8").toLowerCase();
    if (enc === "base64") return b64Decode(String(v));
    if (enc === "hex") {
      var h = String(v), len = h.length >> 1, hr = new Uint8Array(len);
      for (var j = 0; j < len; j++) hr[j] = parseInt(h.substr(j * 2, 2), 16) || 0;
      return hr;
    }
    if (enc === "latin1" || enc === "binary") { var lr = new Uint8Array(String(v).length); for (var k = 0; k < lr.length; k++) lr[k] = String(v).charCodeAt(k) & 255; return lr; }
    return utf8Encode(String(v));
  }
  class Buffer extends Uint8Array {
    static from(v, enc) { return new Buffer(toU8(v, enc)); }
    static alloc(n, fill) { var b = new Buffer(n || 0); if (fill) b.fill(typeof fill === "string" ? fill.charCodeAt(0) : fill); return b; }
    static allocUnsafe(n) { return new Buffer(n || 0); }
    static concat(list, totalLen) {
      var len = 0, i; for (i = 0; i < list.length; i++) len += list[i].length;
      if (totalLen != null) len = totalLen;
      var out = new Buffer(len), off = 0;
      for (i = 0; i < list.length && off < len; i++) { var part = toU8(list[i]); out.set(part.subarray(0, len - off), off); off += part.length; }
      return out;
    }
    static isBuffer(o) { return o instanceof Buffer; }
    static byteLength(s, enc) { return toU8(s, enc).length; }
    toString(enc, start, end) {
      enc = String(enc || "utf8").toLowerCase();
      start = start || 0; end = end == null ? this.length : end;
      var sub = this.subarray(start, end);
      if (enc === "base64") return b64Encode(sub);
      if (enc === "hex") { var h = ""; for (var i = 0; i < sub.length; i++) h += (sub[i] < 16 ? "0" : "") + sub[i].toString(16); return h; }
      if (enc === "latin1" || enc === "binary") { var r = ""; for (var j = 0; j < sub.length; j++) r += String.fromCharCode(sub[j]); return r; }
      return utf8Decode(sub);
    }
    subarray(a, b) { var u = super.subarray(a, b); var nb = new Buffer(u.length); nb.set(u); return nb; }
    slice(a, b) { return this.subarray(a, b); }
    indexOf(needle, offset) {
      var nu = toU8(needle), off = offset || 0;
      for (var i = off; i <= this.length - nu.length; i++) { var ok = true; for (var j = 0; j < nu.length; j++) if (this[i + j] !== nu[j]) { ok = false; break; } if (ok) return i; }
      return -1;
    }
    equals(other) { var o = toU8(other); if (o.length !== this.length) return false; for (var i = 0; i < o.length; i++) if (this[i] !== o[i]) return false; return true; }
  }
  global.Buffer = Buffer;

  /* ---------------- Path (posix) ---------------- */
  function isAbsLike(p) { return p.charAt(0) === "/" || /^[A-Za-z]:\//.test(p); }
  var pathMod = {
    sep: "/",
    normalize: function (p) {
      p = String(p || "").replace(/\\/g, "/");
      var drive = "";
      var dm = /^([A-Za-z]:)(\/|$)/.exec(p);
      if (dm) { drive = dm[1] + "/"; p = p.slice(dm[1].length); }
      var abs = drive || p.charAt(0) === "/";
      var segs = p.split("/"), out = [];
      for (var i = 0; i < segs.length; i++) {
        var s = segs[i];
        if (!s || s === ".") continue;
        if (s === "..") { if (out.length && out[out.length - 1] !== "..") out.pop(); else if (!abs) out.push(".."); }
        else out.push(s);
      }
      var r = drive ? (drive + out.join("/")) : ((abs ? "/" : "") + out.join("/"));
      return r || (abs ? "/" : ".");
    },
    join: function () {
      var parts = [];
      for (var i = 0; i < arguments.length; i++) if (arguments[i]) parts.push(String(arguments[i]).replace(/\\/g, "/"));
      return pathMod.normalize(parts.join("/"));
    },
    resolve: function () {
      var resolved = "", base = PKG_DIR;
      for (var i = 0; i < arguments.length; i++) {
        var a = String(arguments[i] || "").replace(/\\/g, "/");
        if (!a) continue;
        if (isAbsLike(a)) resolved = a; else resolved = (resolved ? resolved + "/" : base + "/") + a;
      }
      if (!resolved) resolved = base;
      return pathMod.normalize(resolved);
    },
    dirname: function (p) {
      var s = pathMod.normalize(String(p || "")).replace(/\/+$/, "");
      var idx = s.lastIndexOf("/");
      if (idx < 0) return "."; if (idx <= 2 && /^[A-Za-z]:$/.test(s.slice(0, 2))) return s.slice(0, 3); if (idx === 0) return "/"; return s.slice(0, idx);
    },
    basename: function (p, ext) {
      var s = pathMod.normalize(String(p || "")).replace(/\/+$/, "");
      var b = s.slice(s.lastIndexOf("/") + 1);
      if (ext && b.slice(-ext.length) === ext) b = b.slice(0, b.length - ext.length);
      return b;
    },
    extname: function (p) { var b = pathMod.basename(p); var i = b.lastIndexOf("."); return i <= 0 ? "" : b.slice(i); },
    isAbsolute: function (p) { return isAbsLike(String(p || "")); }
  };

  /* ---------------- fs (sync + callback) ---------------- */
  function fsCall(op, payload) {
    payload = payload || {}; payload.op = op;
    var r = jparse(global.__ymFs(JSON.stringify(payload)));
    if (!r.ok) { var e = new Error(r.error || ("fs " + op + " failed")); e.code = r.code || "EIO"; throw e; }
    return r;
  }
  function fsErrCb(cb, fn) { return function () { try { var v = fn(); cb(null, v); } catch (e) { cb(e); } }; }
  var fsMod = {
    existsSync: function (p) { try { return !!fsCall("exists", { path: String(p) }).exists; } catch (_) { return false; } },
    readFileSync: function (p, opt) { var r = fsCall("read", { path: String(p) }); var b = Buffer.from(r.base64 || "", "base64"); if (opt && (opt === "utf8" || opt.encoding === "utf8")) return b.toString("utf8"); return b; },
    writeFileSync: function (p, data, opt) { var b = toU8(data, typeof opt === "string" ? opt : "utf8"); fsCall("write", { path: String(p), base64: b64Encode(b) }); },
    appendFileSync: function (p, data) { var old = fsMod.existsSync(p) ? fsMod.readFileSync(p) : new Buffer(0); fsMod.writeFileSync(p, Buffer.concat([old, toU8(data)])); },
    mkdirSync: function (p, opt) { fsCall("mkdir", { path: String(p) }); return undefined; },
    statSync: function (p) { var r = fsCall("stat", { path: String(p) }); return { size: r.size || 0, mtimeMs: r.mtime || 0, isFile: function () { return !!r.isFile; }, isDirectory: function () { return !!r.isDir; } }; },
    stat: function (p, cb) { try { var s = fsMod.statSync(p); cb(null, s); } catch (e) { cb(e); } },
    readFile: function (p, a, b) { var cb = typeof a === "function" ? a : b; try { var d = fsMod.readFileSync(p, a); cb(null, d); } catch (e) { cb(e); } },
    writeFile: function (p, d, a, b) { var cb = typeof a === "function" ? a : (typeof b === "function" ? b : null); try { fsMod.writeFileSync(p, d, a); if (cb) cb(null); } catch (e) { if (cb) cb(e); } },
    createReadStream: function (p) { var data = fsMod.readFileSync(p); var read = false; var ev = {}, dest = null; return { on: function (t, f) { (ev[t] = ev[t] || []).push(f); return this; }, pipe: function (d) { dest = d; if (d.write) d.write(data); if (d.end) d.end(); return d; } }; },
    promises: {
      readFile: function (p, o) { try { return Promise.resolve(fsMod.readFileSync(p, o)); } catch (e) { return Promise.reject(e); } },
      writeFile: function (p, d, o) { try { fsMod.writeFileSync(p, d, o); return Promise.resolve(); } catch (e) { return Promise.reject(e); } },
      mkdir: function (p, o) { try { fsMod.mkdirSync(p, o); return Promise.resolve(); } catch (e) { return Promise.reject(e); } },
      access: function (p) { return fsMod.existsSync(p) ? Promise.resolve() : Promise.reject(new Error("ENOENT")); }
    }
  };

  /* ---------------- URL & URLSearchParams ---------------- */
  function encodeQS(s) { return encodeURIComponent(String(s)).replace(/[!'()]/g, function (c) { return "%" + c.charCodeAt(0).toString(16).toUpperCase(); }); }
  function decodeQS(s) { try { return decodeURIComponent(String(s).replace(/\+/g, "%20")); } catch (_) { return String(s).replace(/\+/g, " "); } }
  class URLSearchParams {
    constructor(init) {
      this._list = [];
      if (!init) return;
      if (typeof init === "string") {
        var s = init.charAt(0) === "?" ? init.slice(1) : init;
        if (!s) return;
        var parts = s.split("&");
        for (var i = 0; i < parts.length; i++) { if (!parts[i]) continue; var eq = parts[i].indexOf("="); if (eq < 0) this.append(decodeQS(parts[i]), ""); else this.append(decodeQS(parts[i].slice(0, eq)), decodeQS(parts[i].slice(eq + 1))); }
      } else if (Array.isArray(init)) { for (var j = 0; j < init.length; j++) this.append(init[j][0], init[j][1]); }
      else if (typeof init === "object") { for (var k in init) if (Object.prototype.hasOwnProperty.call(init, k)) this.append(k, init[k]); }
    }
    append(k, v) { this._list.push([String(k), String(v == null ? "" : v)]); }
    set(k, v) { this.delete(k); this.append(k, v); }
    get(k) { k = String(k); for (var i = 0; i < this._list.length; i++) if (this._list[i][0] === k) return this._list[i][1]; return null; }
    getAll(k) { var r = [], k2 = String(k); for (var i = 0; i < this._list.length; i++) if (this._list[i][0] === k2) r.push(this._list[i][1]); return r; }
    has(k) { return this.get(k) !== null; }
    delete(k) { k = String(k); this._list = this._list.filter(function (x) { return x[0] !== k; }); }
    forEach(fn, thisArg) { this._list.slice().forEach(function (x) { fn(x[1], x[0], this); }, thisArg); }
    entries() { return this[Symbol.iterator](); }
    [Symbol.iterator]() { var l = this._list.slice(), idx = 0; return { next: function () { if (idx >= l.length) return { value: undefined, done: true }; var v = l[idx++]; return { value: v, done: false }; } }; }
    toString() { return this._list.map(function (x) { return encodeQS(x[0]) + "=" + encodeQS(x[1]); }).join("&"); }
  }
  class URL {
    constructor(u, base) {
      u = String(u || "");
      var baseStr = base ? String(base) : "";
      if (base instanceof URL) baseStr = base.href;
      var m = u.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/([^/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$/);
      if (!m && baseStr) {
        var b = new URL(baseStr);
        if (u.charAt(0) === "#") { this._p = b.protocol; this._h = b.host; this._path = b.pathname; this._s = b.search; this._hash = u; this._calc(b._origin); return; }
        if (u.charAt(0) === "?") { this._p = b.protocol; this._h = b.host; this._path = b.pathname; this._s = u; this._hash = ""; this._calc(b._origin); return; }
        var p = u.charAt(0) === "/" ? u : b.pathname.slice(0, b.pathname.lastIndexOf("/") + 1) + u;
        var sp = p.indexOf("?"); var pathOnly = sp >= 0 ? p.slice(0, sp) : p; var q = sp >= 0 ? p.slice(sp) : "";
        var hp = p.indexOf("#"); var hp2 = pathOnly.indexOf("#");
        var hash = ""; if (hp >= 0) { hash = p.slice(hp); pathOnly = pathOnly.slice(0, hp); q = ""; }
        var clean = pathMod.normalize(pathOnly); if (pathOnly.slice(-1) === "/" && clean.slice(-1) !== "/") clean += "/";
        this._p = b.protocol; this._h = b.host; this._path = clean || "/"; this._s = q; this._hash = hash; this._calc(b._origin); return;
      }
      if (!m) throw new Error("Invalid URL: " + u);
      this._p = m[1].toLowerCase() + ":";
      var authority = m[2];
      this._calc(authority);
      var path = m[3] || "/";
      this._path = pathMod.normalize(path.startsWith("/") ? path : "/" + path) || "/";
      this._s = m[4] || ""; this._hash = m[5] || "";
    }
    _calc(authorityOrOrigin) {
      var a = authorityOrOrigin || "";
      if (a.indexOf("://") >= 0) a = a.split("://")[1] || "";
      var at = a.lastIndexOf("@"); if (at >= 0) a = a.slice(at + 1);
      var portIdx = a.lastIndexOf(":");
      if (portIdx >= 0 && a.indexOf("]") < portIdx) { this._host = a.slice(0, portIdx); this._port = a.slice(portIdx + 1); } else { this._host = a; this._port = ""; }
      this._origin = this._p + "//" + a;
      this._hostStr = a;
    }
    get protocol() { return this._p; } set protocol(v) { this._p = String(v).replace(/:$/, "") + ":"; this._origin = this._p + "//" + this._hostStr; }
    get hostname() { return this._host; }
    get host() { return this._host + (this._port ? ":" + this._port : ""); }
    get port() { return this._port; }
    get pathname() { return this._path; } set pathname(v) { this._path = String(v).charAt(0) === "/" ? String(v) : "/" + v; }
    get search() { return this._s && this._s !== "?" ? this._s : ""; } set search(v) { v = String(v || ""); this._s = v && v.charAt(0) !== "?" ? "?" + v : v; }
    get hash() { return this._hash; } set hash(v) { v = String(v || ""); this._hash = v && v.charAt(0) !== "#" ? "#" + v : v; }
    get origin() { return this._origin; }
    get searchParams() { var self2 = this; var sp = new URLSearchParams(this._s || ""); ["append", "set", "delete"].forEach(function (m) { var of = sp[m].bind(sp); sp[m] = function () { var r = of.apply(null, arguments); self2._s = sp.toString(); return r; }; }); return sp; }
    get href() { return this._origin + this._path + this.search + this._hash; } set href(v) { var u = new URL(v); this._p = u._p; this._host = u._host; this._port = u._port; this._origin = u._origin; this._hostStr = u._hostStr; this._path = u._path; this._s = u._s; this._hash = u._hash; }
    toString() { return this.href; }
    toJSON() { return this.href; }
  }
  global.URL = URL; global.URLSearchParams = URLSearchParams;

  /* ---------------- Headers / Blob / FormData / Response / fetch ---------------- */
  class Headers {
    constructor(init) { this._m = {}; if (init instanceof Headers) { var self = this; init.forEach(function (v, k) { self.set(k, v); }); } else if (init && typeof init === "object") { for (var k in init) if (Object.prototype.hasOwnProperty.call(init, k)) this.set(k, init[k]); } }
    set(k, v) { this._m[String(k).toLowerCase()] = Array.isArray(v) ? v.join(", ") : String(v); }
    append(k, v) { var key = String(k).toLowerCase(); this._m[key] = this._m[key] != null ? this._m[key] + ", " + v : String(v); }
    get(k) { var v = this._m[String(k).toLowerCase()]; return v == null ? null : v; }
    has(k) { return Object.prototype.hasOwnProperty.call(this._m, String(k).toLowerCase()); }
    delete(k) { delete this._m[String(k).toLowerCase()]; }
    forEach(cb, thisArg) { var m = this._m; Object.keys(m).forEach(function (k) { cb(m[k], k, m); }, thisArg); }
    entries() { var arr = Object.keys(this._m).map(function (k) { return [k, this._m[k]]; }); return arr[Symbol.iterator](); }
    [Symbol.iterator]() { return this.entries(); }
  }
  class Blob {
    constructor(parts, opts) { var arr = []; (parts || []).forEach(function (p) { arr.push(typeof p === "string" ? utf8Encode(p) : toU8(p)); }); this._u8 = Buffer.concat(arr); this.size = this._u8.length; this.type = (opts && opts.type) || ""; }
    arrayBuffer() { return Promise.resolve(this._u8.buffer.slice(this._u8.byteOffset, this._u8.byteOffset + this._u8.byteLength)); }
    text() { return Promise.resolve(utf8Decode(this._u8)); }
  }
  class FormData {
    constructor() { this._items = []; }
    append(name, value, filename) { this._items.push({ name: String(name), value: value, filename: filename != null ? String(filename) : undefined }); }
    set(name, value, filename) { this.delete(name); this.append(name, value, filename); }
    get(name) { for (var i = 0; i < this._items.length; i++) if (this._items[i].name === name) return this._items[i].value; return null; }
    delete(name) { this._items = this._items.filter(function (x) { return x.name !== name; }); }
    entries() { var arr = this._items.map(function (x) { return [x.name, x.value]; }); return arr[Symbol.iterator](); }
  }
  class Response {
    constructor(body, init) {
      init = init || {};
      this.status = init.status || 200; this.statusText = init.statusText || ""; this.ok = this.status >= 200 && this.status < 300;
      this.url = init.url || "";
      this.headers = init.headers instanceof Headers ? init.headers : new Headers(init.headers || {});
      if (init.setCookies && init.setCookies.length) this.headers._setCookies = init.setCookies;
      this._u8 = body == null ? new Uint8Array(0) : toU8(body);
      var self = this, sent = false;
      this.body = { getReader: function () { return { read: function () { if (sent) return Promise.resolve({ done: true, value: undefined }); sent = true; return Promise.resolve({ done: false, value: self._u8 }); }, releaseLock: function () {} }; } };
    }
    text() { return Promise.resolve(utf8Decode(this._u8)); }
    json() { return this.text().then(function (t) { return JSON.parse(t); }); }
    arrayBuffer() { return Promise.resolve(this._u8.buffer.slice(this._u8.byteOffset, this._u8.byteOffset + this._u8.byteLength)); }
  }
  class HeadersWithCookies extends Headers {
    get(k) { if (String(k).toLowerCase() === "set-cookie" && this._setCookies && this._setCookies.length) return this._setCookies.join("\n"); return super.get(k); }
  }
  global.Headers = Headers; global.Blob = Blob; global.FormData = FormData; global.Response = Response;
  global.AbortController = class { constructor() { this.signal = { aborted: false, addEventListener: function () {}, removeEventListener: function () {} }; } abort() { this.signal.aborted = true; } };
  global.AbortSignal = { timeout: function () { return { aborted: false, addEventListener: function () {}, removeEventListener: function () {}, onabort: null }; } };

  global.fetch = function (url, opts) {
    return new Promise(function (resolve, reject) {
      try {
        opts = opts || {};
        var u = url instanceof URL ? url.href : String(url);
        var hObj = {};
        var hIn = opts.headers;
        if (hIn) { if (hIn instanceof Headers) hIn.forEach(function (v, k) { hObj[k] = v; }); else for (var k in hIn) if (Object.prototype.hasOwnProperty.call(hIn, k)) hObj[k] = hIn[k]; }
        var bodyB64 = "", formJson = "", bodyBytesB64 = "";
        var body = opts.body;
        if (body != null && String(opts.method || "GET").toUpperCase() !== "GET" && String(opts.method || "GET").toUpperCase() !== "HEAD") {
          if (body instanceof FormData) {
            var list = body._items.map(function (it) {
              var isBlob = it.value instanceof Blob;
              var raw = isBlob ? it.value._u8 : toU8(String(it.value));
              return { name: it.name, filename: it.filename != null ? it.filename : (isBlob ? "blob" : null), type: isBlob && it.value.type ? it.value.type : (isBlob ? "application/octet-stream" : null), base64: b64Encode(raw) };
            });
            formJson = JSON.stringify(list);
          } else if (body instanceof URLSearchParams) {
            bodyB64 = b64Encode(utf8Encode(body.toString()));
            var hasCT = Object.keys(hObj).some(function (k) { return k.toLowerCase() === "content-type"; });
            if (!hasCT) hObj["Content-Type"] = "application/x-www-form-urlencoded;charset=UTF-8";
          } else if (typeof body === "string") bodyB64 = b64Encode(utf8Encode(body));
          else if (body instanceof Blob) bodyB64 = b64Encode(body._u8);
          else bodyB64 = b64Encode(toU8(body));
        }
        var req = { url: u, method: String(opts.method || "GET").toUpperCase(), headers: hObj, bodyBase64: bodyB64, formEntries: formJson, timeoutMs: opts.timeoutMs || 120000, followRedirects: opts.redirect !== "manual" };
        var r = jparse(global.__ymHttp(JSON.stringify(req)));
        if (!r.ok) { reject(new Error(r.error || "fetch failed")); return; }
        var rh = new HeadersWithCookies(r.headers || {});
        var resp = new Response(b64Decode(r.bodyBase64 || ""), { status: r.status || 200, headers: rh, url: r.url || u });
        resp.headers._setCookies = r.setCookies || [];
        resolve(resp);
      } catch (e) { reject(e); }
    });
  };

  /* ---------------- Timers ---------------- */
  var timers = {}, timerSeq = 1;
  function nowMs() { return Date.now(); }
  global.setTimeout = function (fn, ms) { var id = timerSeq++; var args = Array.prototype.slice.call(arguments, 2); timers[id] = { at: nowMs() + (Number(ms) || 0), fn: fn, args: args, every: 0 }; return id; };
  global.setInterval = function (fn, ms) { var id = timerSeq++; var args = Array.prototype.slice.call(arguments, 2); timers[id] = { at: nowMs() + (Number(ms) || 0), fn: fn, args: args, every: Math.max(10, Number(ms) || 10) }; return id; };
  global.clearTimeout = function (id) { delete timers[id]; };
  global.clearInterval = function (id) { delete timers[id]; };
  global.queueMicrotask = function (fn) { Promise.resolve().then(fn); };
  global.__pumpTimers = function () {
    var now = nowMs(), keys = Object.keys(timers);
    for (var i = 0; i < keys.length; i++) {
      var t = timers[keys[i]]; if (!t) continue;
      if (t.at <= now) { if (t.every > 0) t.at = now + t.every; else delete timers[keys[i]]; try { t.fn.apply(null, t.args); } catch (e) {} }
    }
  };

  /* ---------------- crypto / stream / http ---------------- */
  var cryptoMod = {
    randomBytes: function (n) { var r = jparse(global.__ymCrypto(JSON.stringify({ op: "randomBytes", size: n || 16 }))); return Buffer.from(r.base64 || "", "base64"); },
    createHash: function (algo) { var chunks = []; return { update: function (d) { chunks.push(toU8(d)); return this; }, digest: function (enc) { var r = jparse(global.__ymCrypto(JSON.stringify({ op: "hash", algo: String(algo).toLowerCase(), base64: b64Encode(Buffer.concat(chunks)) }))); var b = Buffer.from(r.base64 || "", "base64"); return enc === "hex" || !enc ? b.toString(enc === "hex" ? "hex" : "utf8") : b; } }; },
    randomUUID: function () { var b = cryptoMod.randomBytes(16); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; var h = b.toString("hex"); return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20); }
  };
  class SimpleReadable {
    constructor(u8) { this._u8 = u8; this._ev = {}; }
    static fromWeb(ws) {
      var sr = Object.create(SimpleReadable.prototype); sr._u8 = new Uint8Array(0); sr._ev = {}; sr._ws = ws; return sr;
    }
    on(t, cb) { (this._ev[t] = this._ev[t] || []).push(cb); return this; }
    destroy() { if (this._onClose) this._onClose(); }
    pipe(dest) {
      var self = this;
      function writeChunk(c) { if (dest.write) dest.write(c); }
      function endStream() { if (dest.end) dest.end(); }
      if (this._u8 && this._u8.length) { writeChunk(this._u8); endStream(); return dest; }
      if (this._ws && this._ws.getReader) {
        var reader = this._ws.getReader();
        function step() {
          return reader.read().then(function (r) { if (r.done) { endStream(); return; } if (r.value && r.value.length) writeChunk(r.value); return step(); }).catch(function () { if (dest.end) dest.end(); });
        }
        step();
        return dest;
      }
      endStream(); return dest;
    }
  }
  global.Readable = SimpleReadable;

  var httpMod = {
    createServer: function (handler) {
      global.__expandHttpHandler = handler;
      var listeners = {};
      return {
        on: function (t, cb) { (listeners[t] = listeners[t] || []).push(cb); return this; },
        listen: function (port, host, cb) { if (typeof cb === "function") Promise.resolve().then(cb); return this; },
        close: function (cb) { if (typeof cb === "function") cb(); return this; },
        address: function () { return { address: "127.0.0.1", port: 3210 }; }
      };
    }
  };

  /* ---------------- CommonJS require ---------------- */
  var moduleCache = {};
  var builtins = {
    path: pathMod, fs: fsMod, http: httpMod, https: httpMod, crypto: cryptoMod,
    stream: { Readable: SimpleReadable },
    url: { URL: URL, URLSearchParams: URLSearchParams }
  };
  function isBuiltin(spec) { return spec.indexOf("node:") === 0 ? spec.slice(5) : (builtins[spec] ? spec : null); }
  function normAbs(fromDir, p) {
    p = String(p || "").replace(/\\/g, "/");
    var full = isAbsLike(p) ? p : pathMod.join(fromDir, p);
    return pathMod.normalize(full);
  }
  function loadModule(spec, fromDir) {
    var b = isBuiltin(spec);
    if (b) return builtins[b];
    var base = normAbs(fromDir, spec);
    var candidates = [];
    if (/\.(js|cjs|mjs|json)$/i.test(base)) candidates.push(base); else candidates.push(base, base + ".js", base + ".json", base + "/index.js");
    var chosen = null;
    for (var i = 0; i < candidates.length; i++) { if (fsMod.existsSync(candidates[i])) { chosen = candidates[i]; break; } }
    if (!chosen) throw new Error("Cannot find module '" + spec + "' from " + fromDir);
    if (moduleCache[chosen]) return moduleCache[chosen].exports;
    var mod = { id: chosen, filename: chosen, exports: {} };
    moduleCache[chosen] = mod;
    if (/\.json$/i.test(chosen)) { mod.exports = JSON.parse(fsMod.readFileSync(chosen, "utf8")); return mod.exports; }
    var code = fsMod.readFileSync(chosen, "utf8");
    var dir = pathMod.dirname(chosen);
    function localRequire(s) { return loadModule(s, dir); }
    localRequire.cache = moduleCache;
    localRequire.resolve = function (s) { var bb = isBuiltin(s); return bb ? s : normAbs(dir, s); };
    localRequire.main = global.__entryModule || null;
    var fn = new Function("require", "module", "exports", "__filename", "__dirname", code + "\n");
    fn(localRequire, mod, mod.exports, chosen, dir);
    return mod.exports;
  }

  /* ---------------- HTTP request runner ---------------- */
  global.__startExpandServer = function (entryPath) {
    var fullEntry = normAbs(PKG_DIR, entryPath || "server.js");
    var mainMod = { id: fullEntry, filename: fullEntry, exports: {} };
    global.__entryModule = mainMod;
    moduleCache[fullEntry] = mainMod;
    var dir = pathMod.dirname(fullEntry);
    function reqMain(s) { return loadModule(s, dir); }
    reqMain.main = mainMod; reqMain.cache = moduleCache; reqMain.resolve = function (s) { return isBuiltin(s) ? s : normAbs(dir, s); };
    var code = fsMod.readFileSync(fullEntry, "utf8");
    var fn = new Function("require", "module", "exports", "__filename", "__dirname", code + "\n");
    fn(reqMain, mainMod, mainMod.exports, fullEntry, dir);
    return !!global.__expandHttpHandler;
  };

  global.__runHttpRequest = function (reqJson) {
    return new Promise(function (resolve) {
      var reqData = JSON.parse(String(reqJson));
      var bodyBuf = reqData.bodyBase64 ? Buffer.from(reqData.bodyBase64, "base64") : new Buffer(0);
      var u;
      try { u = new URL(reqData.path || "/", "http://" + (reqData.headers.host || "127.0.0.1")); } catch (_) { u = new URL("http://127.0.0.1/"); }
      var chunks = [], chunksLen = 0, headersOut = {}, statusCode = 200, ended = false, finishResolve = null;
      var dataListeners = [], endListeners = [];
      var req = {
        method: String(reqData.method || "GET").toUpperCase(),
        url: u.pathname + u.search,
        headers: reqData.headers || {},
        on: function (t, cb) { if (t === "data") dataListeners.push(cb); else if (t === "end") endListeners.push(cb); return this; },
        removeAllListeners: function (t) { if (t === "data") dataListeners = []; if (t === "end") endListeners = []; return this; },
        resume: function () {},
        socket: { remoteAddress: "127.0.0.1" }
      };
      var res = {
        statusCode: 200,
        writableEnded: false,
        get headersSent() { return statusCode > 0; },
        writeHead: function (s, h) { statusCode = Number(s) || 200; res.statusCode = statusCode; if (h) { if (Array.isArray(h)) { for (var i = 0; i < h.length; i += 2) res.setHeader(h[i], h[i + 1]); } else for (var k in h) if (Object.prototype.hasOwnProperty.call(h, k)) res.setHeader(k, h[k]); } return this; },
        setHeader: function (k, v) { headersOut[String(k).toLowerCase()] = Array.isArray(v) ? v.join(", ") : String(v); return this; },
        getHeader: function (k) { return headersOut[String(k).toLowerCase()]; },
        write: function (c) { if (c == null) return true; var b = typeof c === "string" ? utf8Encode(c) : toU8(c); chunks.push(b); chunksLen += b.length; return true; },
        end: function (c) { if (ended) return this; if (c != null) res.write(c); ended = true; res.writableEnded = true; if (finishResolve) finishResolve(); return this; },
        on: function () { return this; },
        once: function () { return this; },
        emit: function () {},
        destroy: function () { if (!ended) res.end(); },
        flushHeaders: function () {}
      };
      // Emit request body asynchronously so handlers can attach 'data'/'end' listeners first.
      Promise.resolve().then(function () {
        dataListeners.slice().forEach(function (cb) { try { cb(bodyBuf); } catch (_) {} });
        endListeners.slice().forEach(function (cb) { try { cb(); } catch (_) {} });
      });
      var resultTimer = null;
      var timeoutP = new Promise(function (_, rej) { resultTimer = setTimeout(function () { rej(new Error("request handler timeout")); }, 90000); });
      var execP = (async function () {
        var out = global.__expandHttpHandler(req, res);
        if (out && typeof out.then === "function") await out;
        if (!ended) {
          if (res.writableEnded) { ended = true; }
          else await new Promise(function (r) { var iv = setInterval(function () { if (ended || res.writableEnded) { clearInterval(iv); r(); } }, 10); finishResolve = r; setTimeout(function () { clearInterval(iv); r(); }, 30000); });
        }
        return { status: statusCode || res.statusCode || 200, headers: headersOut, bodyBase64: b64Encode(Buffer.concat(chunks, chunksLen)) };
      })();
      Promise.race([execP, timeoutP]).then(function (r) { clearTimeout(resultTimer); resolve(JSON.stringify(r)); }, function (e) { clearTimeout(resultTimer); resolve(JSON.stringify({ status: 500, headers: { "Content-Type": "application/json; charset=utf-8" }, bodyBase64: b64Encode(utf8Encode(JSON.stringify({ error: { code: "INTERNAL_ERROR", message: String((e && e.message) || e) } }))) })); });
    });
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
