package com.umovie.desktop;

import com.sun.jna.Native;
import com.sun.jna.Pointer;
import com.sun.jna.win32.StdCallLibrary;

import javax.net.ssl.SSLEngine;
import javax.net.ssl.SSLEngineResult;
import javax.net.ssl.SSLContext;
import javax.net.ssl.HandshakeCompletedListener;
import java.io.ByteArrayOutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.zip.GZIPInputStream;
import java.io.ByteArrayInputStream;

/**
 * Physical NIC direct HTTP/HTTPS transport for Windows.
 * Uses Winsock IP_UNICAST_IF (opt 31) so traffic exits the real Ethernet/Wi-Fi NIC instead of
 * being sucked into TUN/VPN virtual adapters (FlClash/Mihomo 198.18.x routes) that break novel/video sites.
 * No reflection, no JVM --add-opens needed. Intended as a fallback path, never replacing default client blindly.
 */
public final class DirectIfHttp {
    public interface Ws2 extends StdCallLibrary {
        int WSAStartup(short version, byte[] wsaData);
        Pointer socket(int af, int type, int protocol);
        int setsockopt(Pointer s, int level, int optname, byte[] optval, int optlen);
        int connect(Pointer s, byte[] sockaddr, int namelen);
        int send(Pointer s, byte[] buf, int len, int flags);
        int recv(Pointer s, byte[] buf, int len, int flags);
        int WSAGetLastError();
        int closesocket(Pointer s);
    }

    public static final class DirectResp {
        public final int status;
        public final byte[] body;
        public final Map<String, List<String>> headers;
        public final String finalUrl;
        public DirectResp(int status, byte[] body, Map<String, List<String>> headers, String finalUrl) {
            this.status = status; this.body = body; this.headers = headers; this.finalUrl = finalUrl;
        }
    }

    private static volatile Ws2 ws2;
    private static volatile int cachedIfIndex = -1;
    private static volatile long cachedIfAt = 0L;
    private static final Map<String, Long> directPreferHosts = new ConcurrentHashMap<>();
    private static final long PREFER_TTL_MS = 15L * 60L * 1000L;

    public static void main(String[] args) {
        Map<String, String> h = new HashMap<>();
        h.put("User-Agent", "Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1");
        long t0 = System.currentTimeMillis();
        DirectResp r1 = request("GET", "http://wap.xbiquwk.com/list/1_1.html", h, null, 15000, true, 16L * 1024 * 1024);
        System.out.println("TEST1 xbiquwk status=" + r1.status + " bodyLen=" + r1.body.length + " ms=" + (System.currentTimeMillis() - t0));
        long t1 = System.currentTimeMillis();
        DirectResp r2 = request("GET", "https://www.diyibanzhu.me/", h, null, 20000, true, 16L * 1024 * 1024);
        String txt = new String(r2.body, StandardCharsets.UTF_8);
        System.out.println("TEST2 diyibanzhu status=" + r2.status + " bodyLen=" + r2.body.length + " hasJustAMoment=" + txt.contains("Just a moment") + " ms=" + (System.currentTimeMillis() - t1));
        System.out.println("snippet=" + txt.substring(0, Math.min(200, txt.length())).replace("\n", " "));
    }

    public static boolean isPreferDirect(String host) {
        if (host == null) return false;
        Long until = directPreferHosts.get(host.toLowerCase());
        if (until == null) return false;
        if (until < System.currentTimeMillis()) { directPreferHosts.remove(host.toLowerCase()); return false; }
        return true;
    }

    public static void markPreferDirect(String host) {
        if (host != null && !host.isEmpty()) directPreferHosts.put(host.toLowerCase(), System.currentTimeMillis() + PREFER_TTL_MS);
    }

    public static DirectResp request(String method, String url, Map<String, String> headers, byte[] body,
                                     long timeoutMs, boolean followRedirects, long maxBodyBytes) {
        String cur = url;
        int timeout = (int) Math.max(4000L, Math.min(timeoutMs > 0 ? timeoutMs : 15000L, 30000L));
        for (int redirect = 0; redirect <= 4; redirect++) {
            String host = java.net.URI.create(cur).getHost();
            String scheme = java.net.URI.create(cur).getScheme() == null ? "http" : java.net.URI.create(cur).getScheme().toLowerCase();
            boolean https = "https".equals(scheme);
            int port = java.net.URI.create(cur).getPort() > 0 ? java.net.URI.create(cur).getPort() : (https ? 443 : 80);
            DirectResp res;
            try {
                res = doSingleRequest(method, cur, headers, body, timeout, maxBodyBytes, host, https, port);
            } catch (RuntimeException re) {
                throw re;
            } catch (Exception e) {
                throw new RuntimeException("物理直连失败: " + e.getMessage(), e);
            }
            if (followRedirects && Arrays.asList(301, 302, 303, 307, 308).contains(res.status)) {
                String loc = null;
                for (Map.Entry<String, List<String>> e : res.headers.entrySet()) {
                    if (e.getKey().equalsIgnoreCase("Location") && !e.getValue().isEmpty()) { loc = e.getValue().get(0); break; }
                }
                if (loc != null && !loc.trim().isEmpty()) {
                    cur = java.net.URI.create(cur).resolve(loc.trim()).toString();
                    if (res.status == 303) { method = "GET"; body = null; }
                    continue;
                }
            }
            return new DirectResp(res.status, res.body, res.headers, cur);
        }
        throw new RuntimeException("重定向次数过多");
    }

    private static DirectResp doSingleRequest(String method, String url, Map<String, String> headers, byte[] reqBody,
                                              int timeoutMs, long maxBodyBytes, String host, boolean https, int port) throws Exception {
        Pointer s = null;
        try {
            ensureWinsock();
            InetAddress addr = resolveRealIpv4(host);
            if (addr == null) throw new RuntimeException("无法解析真实IP: " + host);
            s = ws2.socket(2, 1, 6);
            if (s == null || Pointer.nativeValue(s) == -1L) throw new RuntimeException("创建直连socket失败");
            int ifIdx = physicalIfIndex();
            if (ifIdx > 0) {
                byte[] val = ByteBuffer.allocate(4).order(ByteOrder.BIG_ENDIAN).putInt(ifIdx).array();
                int rc = ws2.setsockopt(s, 0, 31, val, 4); // IP_UNICAST_IF = 31
                if (rc != 0) throw new RuntimeException("setsockopt IP_UNICAST_IF failed: " + rc);
            }
            byte[] tval = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putInt(timeoutMs).array();
            ws2.setsockopt(s, 0xffff, 0x1006, tval, 4); // SO_RCVTIMEO
            ws2.setsockopt(s, 0xffff, 0x1005, tval, 4); // SO_SNDTIMEO

            byte[] sa = new byte[16];
            sa[0] = 2; sa[1] = 0;
            sa[2] = (byte) ((port >> 8) & 0xff);
            sa[3] = (byte) (port & 0xff);
            System.arraycopy(addr.getAddress(), 0, sa, 4, 4);
            int crc = ws2.connect(s, sa, 16);
            if (crc != 0) throw new RuntimeException("直连连接失败 code=" + crc);

            StringBuilder sb = new StringBuilder();
            String pathAndQuery = java.net.URI.create(url).getRawPath();
            if (pathAndQuery == null || pathAndQuery.isEmpty()) pathAndQuery = "/";
            String q = java.net.URI.create(url).getRawQuery();
            if (q != null && !q.isEmpty()) pathAndQuery = pathAndQuery + "?" + q;
            sb.append(method.toUpperCase()).append(' ').append(pathAndQuery).append(" HTTP/1.1\r\n");
            boolean hasHost = false, hasConn = false;
            for (Map.Entry<String, String> e : headers.entrySet()) {
                if (e.getKey().equalsIgnoreCase("Host")) hasHost = true;
                if (e.getKey().equalsIgnoreCase("Connection")) hasConn = true;
                if (e.getKey().equalsIgnoreCase("Accept-Encoding")) continue; // handled by us
                sb.append(e.getKey()).append(": ").append(e.getValue()).append("\r\n");
            }
            if (!hasHost) sb.append("Host: ").append(host).append(port != 80 && port != 443 ? ":" + port : "").append("\r\n");
            sb.append("Accept-Encoding: gzip\r\n");
            if (!hasConn) sb.append("Connection: close\r\n");
            if (reqBody != null && (reqBody.length > 0 || "POST".equalsIgnoreCase(method) || "PUT".equalsIgnoreCase(method))) {
                sb.append("Content-Length: ").append(reqBody.length).append("\r\n");
            }
            sb.append("\r\n");
            byte[] headBytes = sb.toString().getBytes(StandardCharsets.ISO_8859_1);
            byte[] allReq = reqBody != null ? concat(headBytes, reqBody) : headBytes;

            ByteArrayOutputStream rawOut = new ByteArrayOutputStream();
            if (https) {
                SSLEngine engine = SSLContext.getDefault().createSSLEngine(host, port);
                engine.setUseClientMode(true);
                try {
                    javax.net.ssl.SSLParameters params = engine.getSSLParameters();
                    params.setServerNames(java.util.Collections.singletonList(new javax.net.ssl.SNIHostName(host)));
                    engine.setSSLParameters(params);
                    engine.setEnabledProtocols(new String[]{"TLSv1.3", "TLSv1.2"});
                } catch (Exception ignored) {}
                TlsIo io = new TlsIo(engine, s);
                io.handshake(timeoutMs);
                io.writePlain(allReq);
                byte[] plain = io.readUntilClose(maxBodyBytes + 65536);
                return parseHttpResponse(plain, url, maxBodyBytes);
            } else {
                sendAll(s, allReq);
                readRawSocket(s, rawOut, maxBodyBytes + 65536);
                return parseHttpResponse(rawOut.toByteArray(), url, maxBodyBytes);
            }
        } finally {
            if (s != null) { try { ws2.closesocket(s); } catch (Throwable ignored) {} }
        }
    }

    private static void sendAll(Pointer s, byte[] data) {
        int off = 0;
        while (off < data.length) {
            byte[] chunk = Arrays.copyOfRange(data, off, data.length);
            int n = ws2.send(s, chunk, chunk.length, 0);
            if (n <= 0) throw new RuntimeException("直连发送失败: " + n);
            off += n;
        }
    }

    private static void readRawSocket(Pointer s, ByteArrayOutputStream out, long limit) {
        byte[] buf = new byte[16384];
        long total = 0;
        while (true) {
            int n = ws2.recv(s, buf, buf.length, 0);
            if (n <= 0) break;
            out.write(buf, 0, n);
            total += n;
            if (total > limit) break;
        }
    }

    private static final class TlsIo {
        final SSLEngine engine;
        final Pointer s;
        final ByteBuffer netIn; // always maintained in write-mode between operations
        TlsIo(SSLEngine engine, Pointer s) {
            this.engine = engine; this.s = s;
            this.netIn = ByteBuffer.allocate(65536);
        }

        void handshake(int timeoutMs) throws Exception {
            engine.beginHandshake();
            long deadline = System.currentTimeMillis() + timeoutMs;
            while (engine.getHandshakeStatus() != SSLEngineResult.HandshakeStatus.FINISHED &&
                   engine.getHandshakeStatus() != SSLEngineResult.HandshakeStatus.NOT_HANDSHAKING) {
                if (System.currentTimeMillis() > deadline) throw new RuntimeException("TLS握手超时");
                SSLEngineResult.HandshakeStatus hs = engine.getHandshakeStatus();
                if (hs == SSLEngineResult.HandshakeStatus.NEED_TASK) {
                    Runnable r;
                    while ((r = engine.getDelegatedTask()) != null) r.run();
                } else if (hs == SSLEngineResult.HandshakeStatus.NEED_WRAP) {
                    sendWrap(ByteBuffer.allocate(0));
                } else if (hs == SSLEngineResult.HandshakeStatus.NEED_UNWRAP) {
                    // netIn is in write-mode; if existing unread bytes are insufficient, append more
                    SSLEngineResult sr = tryUnwrapExisting();
                    if (sr == null || sr.getStatus() == SSLEngineResult.Status.BUFFER_UNDERFLOW) {
                        fillMoreNetIn(12000);
                        sr = tryUnwrapExisting();
                        if (sr != null && sr.getStatus() == SSLEngineResult.Status.BUFFER_UNDERFLOW) {
                            // still incomplete record; loop to read more
                            continue;
                        }
                    }
                    if (sr != null && sr.getStatus() == SSLEngineResult.Status.CLOSED) throw new RuntimeException("TLS对端关闭");
                }
            }
        }

        private SSLEngineResult tryUnwrapExisting() {
            netIn.flip();
            try {
                ByteBuffer dummy = ByteBuffer.allocate(16384);
                SSLEngineResult sr = engine.unwrap(netIn, dummy);
                // compact back to write-mode (preserve unconsumed bytes)
                netIn.compact();
                return sr;
            } catch (Exception e) {
                netIn.compact();
                throw new RuntimeException("TLS解包异常: " + e.getMessage(), e);
            }
        }

        void writePlain(byte[] plain) throws Exception {
            // finish any post-handshake tasks first
            while (engine.getHandshakeStatus() == SSLEngineResult.HandshakeStatus.NEED_WRAP) sendWrap(ByteBuffer.allocate(0));
            ByteBuffer in = ByteBuffer.wrap(plain);
            while (in.hasRemaining()) {
                sendWrap(in);
            }
        }

        private void sendWrap(ByteBuffer src) throws Exception {
            ByteBuffer out = ByteBuffer.allocate(engine.getSession().getPacketBufferSize() + 1024);
            engine.wrap(src, out);
            out.flip();
            byte[] b = new byte[out.remaining()]; out.get(b);
            sendAll(s, b);
        }

        byte[] readUntilClose(long limit) throws Exception {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] tmp = new byte[32768];
            while (true) {
                // drain any complete records already in netIn
                netIn.flip();
                while (netIn.hasRemaining()) {
                    ByteBuffer pb = ByteBuffer.wrap(tmp);
                    SSLEngineResult sr = engine.unwrap(netIn, pb);
                    if (pb.position() > 0) {
                        out.write(tmp, 0, pb.position());
                        if (out.size() > limit) { netIn.compact(); return out.toByteArray(); }
                    }
                    if (sr.getStatus() == SSLEngineResult.Status.CLOSED) { netIn.compact(); return out.toByteArray(); }
                    if (sr.getStatus() == SSLEngineResult.Status.BUFFER_UNDERFLOW) break;
                    while (engine.getHandshakeStatus() == SSLEngineResult.HandshakeStatus.NEED_TASK) {
                        Runnable r = engine.getDelegatedTask(); if (r == null) break; r.run();
                    }
                    if (engine.getHandshakeStatus() == SSLEngineResult.HandshakeStatus.NEED_WRAP) sendWrap(ByteBuffer.allocate(0));
                }
                netIn.compact(); // back to write-mode, keep partial record bytes
                // now read more from socket
                int n = readIntoNetIn(12000);
                if (n <= 0) {
                    netIn.flip();
                    // attempt final unwrap if data remains
                    while (netIn.hasRemaining()) {
                        ByteBuffer pb = ByteBuffer.wrap(tmp);
                        SSLEngineResult sr = engine.unwrap(netIn, pb);
                        if (pb.position() > 0) out.write(tmp, 0, pb.position());
                        if (sr.getStatus() != SSLEngineResult.Status.OK) break;
                    }
                    netIn.compact();
                    break;
                }
            }
            return out.toByteArray();
        }

        private int fillMoreNetIn(int waitMs) {
            return readIntoNetIn(waitMs);
        }

        private int readIntoNetIn(int waitMs) {
            byte[] b = new byte[16384];
            int total = 0;
            // loop until we have at least some new bytes
            while (total == 0) {
                int n = ws2.recv(s, b, b.length, 0);
                if (n <= 0) return n;
                netIn.put(b, 0, n);
                total += n;
                if (total >= 4096 || !hasMoreImmediate(b.length)) break;
            }
            return total;
        }

        private boolean hasMoreImmediate(int hint) { return false; }
    }

    private static DirectResp parseHttpResponse(byte[] raw, String url, long maxBodyBytes) {
        int pos = 0;
        Map<String, List<String>> headers = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        int status = 0;
        // Skip informational 1xx responses
        while (true) {
            int headerEnd = indexOfDoubleCrlf(raw, pos);
            if (headerEnd < 0) throw new RuntimeException("直连响应格式错误");
            String head = new String(raw, pos, headerEnd - pos, StandardCharsets.ISO_8859_1);
            String[] lines = head.split("\r\n");
            String statusLine = lines[0];
            String[] parts = statusLine.split(" ", 3);
            status = parts.length >= 2 ? Integer.parseInt(parts[1].trim()) : 0;
            headers.clear();
            for (int i = 1; i < lines.length; i++) {
                int c = lines[i].indexOf(':');
                if (c > 0) {
                    String k = lines[i].substring(0, c).trim();
                    String v = lines[i].substring(c + 1).trim();
                    headers.computeIfAbsent(k, kk -> new ArrayList<>()).add(v);
                }
            }
            pos = headerEnd + 4;
            if (status >= 100 && status < 200 && status != 101) continue;
            break;
        }
        byte[] body = Arrays.copyOfRange(raw, pos, raw.length);
        String te = headers.get("Transfer-Encoding") != null && !headers.get("Transfer-Encoding").isEmpty() ? headers.get("Transfer-Encoding").get(0).toLowerCase() : "";
        if (te.contains("chunked")) body = decodeChunked(body);
        String cl = headers.get("Content-Length") != null && !headers.get("Content-Length").isEmpty() ? headers.get("Content-Length").get(0) : null;
        if (cl != null) {
            try {
                int n = Integer.parseInt(cl.trim());
                if (n >= 0 && body.length > n) body = Arrays.copyOf(body, n);
            } catch (Exception ignored) {}
        }
        String ce = headers.get("Content-Encoding") != null && !headers.get("Content-Encoding").isEmpty() ? headers.get("Content-Encoding").get(0).toLowerCase() : "";
        try {
            if (ce.contains("gzip") && body.length > 2) {
                GZIPInputStream gz = new GZIPInputStream(new ByteArrayInputStream(body));
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                byte[] b = new byte[8192]; int n;
                while ((n = gz.read(b)) >= 0) { bos.write(b, 0, n); if (bos.size() > maxBodyBytes) throw new IllegalArgumentException("响应过大"); }
                body = bos.toByteArray();
            }
        } catch (IllegalArgumentException iae) { throw iae; } catch (Exception ignored) {}
        if (body.length > maxBodyBytes) throw new IllegalArgumentException("响应过大");
        return new DirectResp(status, body, headers, url);
    }

    private static int indexOfDoubleCrlf(byte[] b, int from) {
        for (int i = from; i + 3 < b.length; i++) {
            if (b[i] == '\r' && b[i + 1] == '\n' && b[i + 2] == '\r' && b[i + 3] == '\n') return i;
        }
        return -1;
    }

    private static byte[] decodeChunked(byte[] data) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        int pos = 0;
        try {
            while (pos < data.length) {
                int eol = -1;
                for (int i = pos; i + 1 < data.length; i++) { if (data[i] == '\r' && data[i + 1] == '\n') { eol = i; break; } }
                if (eol < 0) break;
                String szLine = new String(data, pos, eol - pos, StandardCharsets.ISO_8859_1).trim();
                int semi = szLine.indexOf(';');
                if (semi >= 0) szLine = szLine.substring(0, semi);
                int sz = Integer.parseInt(szLine, 16);
                pos = eol + 2;
                if (sz <= 0) break;
                if (pos + sz > data.length) { out.write(data, pos, Math.max(0, data.length - pos)); break; }
                out.write(data, pos, sz);
                pos += sz + 2;
            }
        } catch (Exception ignored) {}
        return out.toByteArray();
    }

    private static byte[] concat(byte[] a, byte[] b) {
        byte[] r = new byte[a.length + b.length];
        System.arraycopy(a, 0, r, 0, a.length);
        System.arraycopy(b, 0, r, a.length, b.length);
        return r;
    }

    private static synchronized void ensureWinsock() {
        if (ws2 != null) return;
        ws2 = Native.load("ws2_32", Ws2.class);
        byte[] wd = new byte[408];
        ws2.WSAStartup((short) 0x202, wd);
    }

    private static InetAddress resolveRealIpv4(String host) {
        // Prefer DoH (223.5.5.5 / 119.29.29.29) to avoid local Fake-IP 198.18.x.x or polluted 127.0.0.1 answers
        try {
            java.net.URL u = new java.net.URL("http://223.5.5.5/resolve?name=" + java.net.URLEncoder.encode(host, "UTF-8") + "&type=A");
            java.net.HttpURLConnection c = (java.net.HttpURLConnection) u.openConnection(java.net.Proxy.NO_PROXY);
            c.setConnectTimeout(3000); c.setReadTimeout(3000);
            byte[] b = c.getInputStream().readAllBytes();
            c.disconnect();
            String txt = new String(b, StandardCharsets.UTF_8);
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"type\"\\s*:\\s*1\\s*,\\s*\"data\"\\s*:\\s*\"(\\d+\\.\\d+\\.\\d+\\.\\d+)\"").matcher(txt);
            if (m.find()) return InetAddress.getByName(m.group(1));
            m = java.util.regex.Pattern.compile("\"data\"\\s*:\\s*\"(\\d+\\.\\d+\\.\\d+\\.\\d+)\"").matcher(txt);
            if (m.find()) return InetAddress.getByName(m.group(1));
        } catch (Throwable ignored) {}
        try {
            for (InetAddress a : InetAddress.getAllByName(host)) {
                String h = a.getHostAddress();
                if (a instanceof Inet4Address && !a.isLoopbackAddress() && !h.startsWith("198.18.")) return a;
            }
        } catch (Throwable ignored) {}
        return null;
    }

    public static int physicalIfIndex() {
        long now = System.currentTimeMillis();
        if (cachedIfIndex > 0 && now - cachedIfAt < 300000L) return cachedIfIndex;
        try {
            List<NetworkInterface> candidates = new ArrayList<>();
            Enumeration<NetworkInterface> en = NetworkInterface.getNetworkInterfaces();
            while (en != null && en.hasMoreElements()) {
                NetworkInterface ni = en.nextElement();
                if (!ni.isUp() || ni.isLoopback() || ni.isVirtual() || ni.isPointToPoint()) continue;
                String name = (ni.getName() + " " + ni.getDisplayName()).toLowerCase();
                if (name.contains("tap") || name.contains("tun") || name.contains("flclash") || name.contains("wintun") ||
                    name.contains("mihomo") || name.contains("clash") || name.contains("veth") || name.contains("hyper-v") ||
                    name.contains("vmware") || name.contains("virtualbox") || name.contains("bluetooth") || name.contains("蓝牙")) continue;
                boolean hasIpv4 = false;
                Enumeration<InetAddress> ads = ni.getInetAddresses();
                while (ads.hasMoreElements()) {
                    InetAddress a = ads.nextElement();
                    String h = a.getHostAddress();
                    if (a instanceof Inet4Address && !h.startsWith("169.254") && !h.startsWith("198.18") && !a.isLoopbackAddress()) { hasIpv4 = true; break; }
                }
                if (hasIpv4) candidates.add(ni);
            }
            if (!candidates.isEmpty()) {
                cachedIfIndex = candidates.get(0).getIndex();
                cachedIfAt = now;
            }
        } catch (Throwable ignored) {}
        return cachedIfIndex;
    }
}
