package com.umovie.core

import com.github.catvod.crawler.js.Trans
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.net.URLEncoder
import java.nio.charset.StandardCharsets

/**
 * NewBox / TVBox-style builtin auto danmaku matcher:
 * searches the public LogVar-compatible builtin server (same backend as NewBox's auto danmaku),
 * matches anime + episode using title / episodeNumber / extracted digits / movie language fallback,
 * then fetches and normalizes comments. Never starts local services or blocks on downloads.
 */
class AutoDanmaku(private val logvar: LogVarRuntime) {
    companion object {
        private const val BUILTIN_BASE = "https://logvardanmu.konfan.cn"
    }

    private data class EpMatch(val id: String, val title: String, val number: Int)
    private data class EpList(val episodes: JSONArray, val isMovie: Boolean)

    @Volatile private var cache = LinkedHashMap<String, Pair<Long, JSONObject>>()

    fun match(p: JSONObject): JSONObject {
        val rawTitle = p.optString("title").trim()
        if (rawTitle.isBlank()) return JSONObject().put("matched", false)
        val epNum = p.optInt("episode", 0).coerceAtLeast(0)
        val chapterTitle = p.optString("chapterTitle").trim()
        val epLabel = if (chapterTitle.isNotEmpty()) chapterTitle else if (epNum > 0) epNum.toString() else ""
        val cacheKey = rawTitle + "|" + epNum + "|" + epLabel
        synchronized(cache) {
            val hit = cache[cacheKey]
            if (hit != null && System.currentTimeMillis() - hit.first < 300000L) return JSONObject(hit.second.toString()).put("cached", true)
        }
        val deadline = System.currentTimeMillis() + 9000L
        try {
            val bases = LinkedHashSet<String>()
            val cfg = runCatching { logvar.settings() }.getOrNull()
            val remote = cfg?.optString("remote")?.trim()?.trimEnd('/') ?: ""
            if (remote.isNotEmpty()) {
                val token = (cfg?.optString("token") ?: "").let { if (it == "87654321") "" else it.trim() }
                bases.add(remote + (if (token.isEmpty()) "" else "/" + enc(token)))
            }
            bases.add(BUILTIN_BASE + "/87654321")
            bases.add(BUILTIN_BASE)
            val simpleTitle = runCatching { Trans.t2s(rawTitle) ?: rawTitle }.getOrDefault(rawTitle)
            val names = LinkedHashSet<String>()
            names.add(simpleTitle)
            val stripped = simpleTitle.replace(Regex("""[\(（【\[](?:19|20)\d{2}[\)）】\]]"""), "").replace(Regex("""第\s*\d+\s*[季部]"""), "").trim()
            if (stripped.isNotEmpty()) names.add(stripped)
            val labelCandidates = LinkedHashSet<String>()
            if (epLabel.isNotEmpty()) labelCandidates.add(epLabel)
            if (epNum > 0) labelCandidates.add(epNum.toString())

            for (base in bases) {
                if (System.currentTimeMillis() > deadline) break
                for (name in names) {
                    for (withEpisode in listOf(true, false)) {
                        if (System.currentTimeMillis() > deadline) return JSONObject().put("matched", false)
                        val epQuery = if (withEpisode && epNum > 0) "&episode=" + enc(epNum.toString()) else ""
                        val searchUrl = base + "/api/v2/search/episodes?anime=" + enc(name) + epQuery
                        val body = runCatching { getJson(searchUrl, remaining(deadline, 4200)) }.getOrNull()
                        if (body != null) {
                            val hit = findEpisodeFromSearchEpisodes(body, labelCandidates, epNum)
                            if (hit != null) {
                                val items = loadComments(base, hit.id, remaining(deadline, 7000))
                                if (items.length() > 0) {
                                    val label = "自动匹配 · " + (if (hit.title.isNotBlank()) hit.title else name) + " · " + items.length() + " 条"
                                    return ok(items, label, base, hit.id, cacheKey)
                                }
                            }
                            if (isSearchEpisodesMovieResult(body)) return JSONObject().put("matched", false)
                        }
                    }
                }
                // Fallback: /search/anime -> /bangumi/{id}
                for (name in names) {
                    if (System.currentTimeMillis() > deadline) break
                    val searchUrl = base + "/api/v2/search/anime?keyword=" + enc(name)
                    val body = runCatching { getJson(searchUrl, remaining(deadline, 4200)) }.getOrNull() ?: continue
                    val animeId = findAnimeId(body)
                    if (animeId.isBlank()) continue
                    val bg = runCatching { getJson("$base/api/v2/bangumi/" + enc(animeId), remaining(deadline, 4200)) }.getOrNull() ?: continue
                    val hit = findEpisode(bg, labelCandidates, epNum, true) ?: continue
                    val items = loadComments(base, hit.id, remaining(deadline, 7000))
                    if (items.length() > 0) {
                        val label = "自动匹配 · " + (if (hit.title.isNotBlank()) hit.title else name)
                        return ok(items, label, base, hit.id, cacheKey)
                    }
                }
            }
        } catch (_: Throwable) {
        }
        val miss = JSONObject().put("matched", false)
        synchronized(cache) {
            if (cache.size > 128) cache.clear()
            cache[cacheKey] = Pair(System.currentTimeMillis(), miss)
        }
        return miss
    }

    private fun remaining(deadline: Long, cap: Long): Long = (deadline - System.currentTimeMillis()).coerceAtLeast(1500L).coerceAtMost(cap)

    private fun ok(items: JSONArray, label: String, base: String, id: String, key: String): JSONObject {
        val r = JSONObject().put("matched", true).put("items", items).put("label", label).put("sourceBase", base).put("episodeId", id)
        synchronized(cache) {
            if (cache.size > 64) cache.clear()
            cache[key] = Pair(System.currentTimeMillis(), r)
        }
        return JSONObject(r.toString())
    }

    private fun getJson(url: String, timeoutMs: Long): JSONObject {
        val r = Http.request("GET", url, mapOf("Accept" to "application/json", "User-Agent" to Http.DEFAULT_UA), null, timeoutMs, true, 24L * 1024 * 1024)
        require(r.status in 200..299) { "HTTP " + r.status }
        val v = JSONTokener(String(r.body, Charsets.UTF_8)).nextValue()
        val obj = when (v) {
            is JSONObject -> v
            is JSONArray -> JSONObject().put("animes", v)
            else -> error("非 JSON 响应")
        }
        require(obj.optBoolean("success", true)) { obj.optString("errorMessage", "接口失败") }
        return obj
    }

    private fun enc(s: String): String = URLEncoder.encode(s, StandardCharsets.UTF_8.name()).replace("+", "%20")

    private fun findAnimeId(body: JSONObject): String {
        val array = body.optJSONArray("animes") ?: body.optJSONArray("anime") ?: body.optJSONArray("data") ?: return ""
        for (i in 0 until minOf(array.length(), 5)) {
            val item = array.optJSONObject(i) ?: continue
            val id = firstString(item, "animeId", "id", "bangumiId")
            if (id.isNotEmpty()) return id
        }
        return ""
    }

    private fun firstString(o: JSONObject, vararg keys: String): String {
        for (k in keys) {
            val v = o.opt(k)
            if (v != null && v != JSONObject.NULL) {
                val s = v.toString().trim()
                if (s.isNotEmpty() && s != "null") return s
            }
        }
        return ""
    }

    private fun findEpisodeFromSearchEpisodes(body: JSONObject, labels: LinkedHashSet<String>, epNum: Int): EpMatch? {
        val hit = findEpisode(body, labels, epNum, false)
        if (hit != null) return hit
        return findMovieFallback(body, labels)
    }

    private fun findEpisode(body: JSONObject, labels: LinkedHashSet<String>, epNum: Int, allowMovieFallback: Boolean): EpMatch? {
        val epList = findEpisodeList(body) ?: return null
        val episodes = epList.episodes
        if (episodes.length() <= 0) return null
        val primaryLabel = labels.firstOrNull().orEmpty()
        var first: EpMatch? = null
        var firstPreferredLang: EpMatch? = null
        val preferYue = labels.any { it.contains("粤语") }
        for (i in 0 until episodes.length()) {
            val item = episodes.optJSONObject(i) ?: continue
            val id = firstString(item, "episodeId", "id")
            if (id.isEmpty()) continue
            val title = firstString(item, "episodeTitle", "title", "name")
            val number = parseEpisodeNumber(firstString(item, "episodeNumber", "number", "sort"))
            val match = EpMatch(id, title, number)
            if (first == null) first = match
            if (firstPreferredLang == null && isPreferredLang(title, preferYue)) firstPreferredLang = match
            for (lb in labels) {
                if (lb.isNotEmpty() && title.contains(lb)) return match
            }
            if (epNum > 0 && number == epNum) return match
            if (epNum > 0 && extractNumber(title) == epNum) return match
        }
        if (primaryLabel.isEmpty()) return first
        if (allowMovieFallback && epList.isMovie) return firstPreferredLang ?: first
        return null
    }

    private fun findEpisodeList(obj: JSONObject): EpList? {
        var array = obj.optJSONArray("episodes")
        if (array != null) return EpList(array, isMovieType(obj))
        val bangumi = obj.optJSONObject("bangumi")
        if (bangumi != null) {
            array = bangumi.optJSONArray("episodes")
            if (array != null) return EpList(array, isMovieType(bangumi))
        }
        val animes = obj.optJSONArray("animes") ?: obj.optJSONArray("anime") ?: obj.optJSONArray("data")
        if (animes != null) {
            for (i in 0 until animes.length()) {
                val item = animes.optJSONObject(i) ?: continue
                array = item.optJSONArray("episodes")
                if (array != null && array.length() > 0) return EpList(array, isMovieType(item))
            }
        }
        return null
    }

    private fun isMovieType(obj: JSONObject?): Boolean {
        if (obj == null) return false
        if (obj.optString("type") == "电影" || obj.optString("typeDescription") == "电影") return true
        if (isMovieType(obj.optJSONObject("bangumi"))) return true
        val animes = obj.optJSONArray("animes") ?: obj.optJSONArray("anime") ?: obj.optJSONArray("data")
        if (animes != null) {
            for (i in 0 until animes.length()) {
                val item = animes.optJSONObject(i)
                if (item != null && (item.optString("type") == "电影" || item.optString("typeDescription") == "电影")) return true
            }
        }
        return false
    }

    private fun isSearchEpisodesMovieResult(body: JSONObject): Boolean {
        val animes = body.optJSONArray("animes") ?: body.optJSONArray("anime") ?: body.optJSONArray("data") ?: return false
        for (i in 0 until animes.length()) {
            val anime = animes.optJSONObject(i)
            if (anime != null && isMovieType(anime) && anime.optJSONArray("episodes") != null) return true
        }
        return false
    }

    private fun isPreferredLang(title: String, preferYue: Boolean): Boolean =
        if (preferYue) title.contains("粤语") else (title.contains("国语") || title.contains("普通话"))

    private fun findMovieFallback(obj: JSONObject, labels: LinkedHashSet<String>): EpMatch? {
        val animes = obj.optJSONArray("animes") ?: obj.optJSONArray("anime") ?: obj.optJSONArray("data") ?: return null
        val preferYue = labels.any { it.contains("粤语") }
        var firstMovie: EpMatch? = null
        for (i in 0 until animes.length()) {
            val anime = animes.optJSONObject(i) ?: continue
            if (!isMovieType(anime)) continue
            val episodes = anime.optJSONArray("episodes") ?: continue
            for (j in 0 until episodes.length()) {
                val item = episodes.optJSONObject(j) ?: continue
                val id = firstString(item, "episodeId", "id")
                if (id.isEmpty()) continue
                val title = firstString(item, "episodeTitle", "title", "name")
                val m = EpMatch(id, title, parseEpisodeNumber(firstString(item, "episodeNumber", "number", "sort")))
                if (firstMovie == null) firstMovie = m
                if (isPreferredLang(title, preferYue)) return m
            }
        }
        return firstMovie
    }

    private fun parseEpisodeNumber(value: String): Int {
        if (value.isEmpty()) return -1
        return value.toFloatOrNull()?.toInt() ?: extractNumber(value)
    }

    private fun extractNumber(text: String): Int {
        val sb = StringBuilder()
        for (ch in text) if (ch.isDigit()) sb.append(ch)
        return if (sb.isEmpty()) -1 else sb.toString().toIntOrNull() ?: -1
    }

    private fun loadComments(base: String, episodeId: String, timeoutMs: Long): JSONArray {
        val data = getJson("$base/api/v2/comment/" + enc(episodeId) + "?format=json&duration=true", timeoutMs)
        return normalizeComments(data)
    }

    private fun findArrayDeep(obj: JSONObject?): JSONArray? {
        if (obj == null) return null
        for (k in listOf("comments", "danmaku", "danmus", "data")) {
            val a = obj.optJSONArray(k)
            if (a != null) return a
        }
        for (k in listOf("data", "result", "body")) {
            val sub = obj.optJSONObject(k)
            if (sub != null) { val found = findArrayDeep(sub); if (found != null) return found }
        }
        return null
    }

    private fun normalizeComments(data: Any?): JSONArray {
        val list = when (data) {
            is JSONArray -> data
            is JSONObject -> findArrayDeep(data) ?: JSONArray()
            else -> JSONArray()
        }
        val out = JSONArray()
        for (i in 0 until minOf(list.length(), 100000)) {
            val o = list.optJSONObject(i) ?: continue
            val raw = o.opt("p")
            val parts = (raw as? String)?.split(',')
            val obj = raw as? JSONObject
            val t = parts?.getOrNull(0)?.toDoubleOrNull() ?: obj?.optDouble("time", obj.optDouble("t", Double.NaN))?.takeIf { it.isFinite() } ?: o.optDouble("time", o.optDouble("t", Double.NaN))
            val text = o.optString("m", o.optString("text", o.optString("content"))).trim()
            if (!t.isFinite() || t < 0 || text.isEmpty()) continue
            val mode = parts?.getOrNull(1)?.toIntOrNull() ?: obj?.optInt("mode", obj.optInt("m", 1)) ?: o.optInt("mode", 1)
            val color = parts?.getOrNull(2) ?: obj?.optString("color", obj.optString("c"))?.takeIf { it.isNotBlank() } ?: o.optString("color")
            val rgb = (color.toIntOrNull() ?: color.removePrefix("#").removePrefix("0x").toIntOrNull(16))?.takeIf { it in 0..0xffffff } ?: 0xffffff
            out.put(JSONObject().put("t", t).put("text", text).put("mode", mode).put("color", rgb))
        }
        return out
    }
}
