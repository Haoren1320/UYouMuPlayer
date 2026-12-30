package app.uaoan.umovie

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import com.umovie.core.Http
import com.umovie.core.HttpResult
import java.util.concurrent.ConcurrentHashMap

/** Android physical-network (non-VPN Wi-Fi/Ethernet/Cellular) direct transport for sources blocked on VPN/proxy routes. */
class AndroidPhysicalDirect(private val ctx: Context) : Http.PhysicalDirectProvider {
    private val preferHosts = ConcurrentHashMap<String, Long>()
    private val locks = ConcurrentHashMap<String, Any>()

    override fun isPreferDirect(host: String): Boolean {
        val t = preferHosts[host.lowercase()] ?: return false
        if (t < System.currentTimeMillis()) { preferHosts.remove(host.lowercase()); return false }
        return true
    }

    override fun markPreferDirect(host: String) {
        preferHosts[host.lowercase()] = System.currentTimeMillis() + 15L * 60L * 1000L
    }

    @android.annotation.SuppressLint("NewApi")
    @Suppress("DEPRECATION")
    override fun request(method: String, url: String, headers: Map<String, String>, body: ByteArray?, timeoutMs: Long, followRedirects: Boolean, maxBodyBytes: Long): HttpResult {
        val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: throw RuntimeException("无网络服务")
        var chosen: Network? = null
        var fallback: Network? = null
        for (n in cm.allNetworks) {
            val caps = runCatching { cm.getNetworkCapabilities(n) }.getOrNull() ?: continue
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) continue
            if (!caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) continue
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) { chosen = n; break }
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) && fallback == null) fallback = n
        }
        val net = chosen ?: fallback ?: throw RuntimeException("无可用物理网络")
        val base = Http.client.newBuilder()
            .cookieJar(okhttp3.CookieJar.NO_COOKIES)
            .socketFactory(net.socketFactory)
            .proxy(java.net.Proxy.NO_PROXY)
            .build()
        return Http.execWithBaseClient(base, url, method, Http.rawHeaders(headers, url), body, timeoutMs, followRedirects, maxBodyBytes)
    }
}
