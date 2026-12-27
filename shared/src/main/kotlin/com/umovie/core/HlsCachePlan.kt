package com.umovie.core

import java.net.URI

/** Offline plan for finite HLS including AES-128, fMP4, LL-HLS complete segments and separated audio renditions. */
internal object HlsCachePlan {
    data class Part(val url:String,val name:String,val start:Long?=null,val length:Long?=null,val seconds:Double=0.0,val key:Boolean=false)
    data class Plan(val lines:List<String>,val parts:List<Part>)
    data class Variant(val url:String,val bandwidth:Long)
    private fun attr(line:String,key:String):String? = Regex("(?:^|[:,])\\s*"+Regex.escape(key)+"=(?:\"([^\"]*)\"|([^,]*))").find(line)?.let { it.groups[1]?.value ?: it.groups[2]?.value?.trim() }
    private fun absolute(base:String,value:String):String = URI(base).resolve(value).toString().also { require(URI(it).scheme in listOf("http","https")){"无效 HLS 分片地址"} }

    fun variants(base:String,text:String,includeSeparated:Boolean=false):List<Variant> {
        val lines=text.removePrefix("\uFEFF").lines().map{it.trim()}
        val external=lines.filter{it.startsWith("#EXT-X-MEDIA:")&&attr(it,"TYPE")=="AUDIO"&&attr(it,"URI")!=null}.mapNotNull{attr(it,"GROUP-ID")}.toSet()
        return lines.mapIndexedNotNull{i,l->
            if(!l.startsWith("#EXT-X-STREAM-INF:"))return@mapIndexedNotNull null
            if(!includeSeparated && attr(l,"AUDIO") in external)return@mapIndexedNotNull null
            val u=lines.drop(i+1).firstOrNull{it.isNotBlank()}?.takeUnless{it.startsWith("#")}?:return@mapIndexedNotNull null
            Variant(absolute(base,u),attr(l,"AVERAGE-BANDWIDTH")?.toLongOrNull()?:attr(l,"BANDWIDTH")?.toLongOrNull()?:0)
        }.sortedByDescending{it.bandwidth}
    }

    /** Returns the external audio rendition URI from a master playlist (prefers DEFAULT=YES). */
    fun audioRenditionUrl(base:String,text:String):String? {
        val lines=text.removePrefix("\uFEFF").lines().map{it.trim()}.filter{it.startsWith("#EXT-X-MEDIA:")&&attr(it,"TYPE")=="AUDIO"}
        val chosen=lines.firstOrNull{attr(it,"DEFAULT")=="YES"&&attr(it,"URI")!=null}?:lines.firstOrNull{attr(it,"URI")!=null}?:return null
        return absolute(base, attr(chosen,"URI")!!)
    }

    fun audioRenditionBandwidth(text:String):Long {
        val l=text.removePrefix("\uFEFF").lines().firstOrNull{it.trim().startsWith("#EXT-X-MEDIA:")&&attr(it,"TYPE")=="AUDIO"} ?: return 0L
        return attr(l,"BANDWIDTH")?.toLongOrNull() ?: 0L
    }

    fun parse(base:String,text:String,partOffset:Int=0):Plan {
        val rawLines=text.removePrefix("\uFEFF").lines().map{it.trim()}
        val lines=rawLines.filter{ l ->
            val k=l.substringBefore(':')
            k !in setOf("#EXT-X-PART","#EXT-X-PART-INF","#EXT-X-PRELOAD-HINT","#EXT-X-SERVER-CONTROL","#EXT-X-SKIP","#EXT-X-SKIP-INFO","#EXT-X-SESSION-KEY","#EXT-X-RENDITION-REPORT")
        }
        require(lines.firstOrNull{it.isNotBlank()}=="#EXTM3U"&&lines.contains("#EXT-X-ENDLIST")){"只支持有限时长 HLS 点播"}
        require(lines.none{it.startsWith("#EXT-X-STREAM-INF")}){"播放列表仍为主清单"}
        val out=ArrayList<String>();val parts=ArrayList<Part>();var pending:String?=null;var previousUrl="";var previousEnd:Long?=null;var duration=0.0;var hasMap=false
        var gap=false
        fun range(spec:String?,url:String,implicit:Boolean):Pair<Long?,Long?> {
            if(spec==null)return null to null
            val items=spec.split('@');require(items.size in 1..2){"无效 HLS 字节范围"};val len=items[0].toLongOrNull()?:error("无效 HLS 字节长度")
            val start=if(items.size==2)items[1].toLongOrNull()?:error("无效 HLS 字节起点") else if(implicit&&previousUrl==url) previousEnd?:error("缺少前置字节范围") else error("缺少字节范围起点")
            require(len>0&&start>=0&&start<=Long.MAX_VALUE-len){"无效 HLS 字节范围"};return start to len
        }
        for(l in lines){when{
            l.startsWith("#EXT-X-GAP") -> { gap=true }
            l.startsWith("#EXT-X-KEY:")-> {
                val method=attr(l,"METHOD")
                if(method=="NONE"){out.add(l)} else {
                    require(method=="AES-128" && (attr(l,"KEYFORMAT")?:"identity")=="identity"){"不支持 DRM、SAMPLE-AES 或专用密钥；需要官方离线授权"}
                    val raw=attr(l,"URI")?:error("AES-128 播放列表缺少密钥 URI")
                    val url=absolute(base,raw);val name="part-${parts.size+partOffset}.bin"
                    val iv=attr(l,"IV");require(iv==null||Regex("0[xX][0-9a-fA-F]{32}").matches(iv)){"AES-128 IV 无效"}
                    parts.add(Part(url,name,length=16,key=true))
                    out.add("#EXT-X-KEY:METHOD=AES-128,URI=\"$name\""+(iv?.let{",IV=$it"}?:""))
                }
            }
            l.startsWith("#EXT-X-MAP:")-> {val url=absolute(base,attr(l,"URI")?:error("初始化段缺少 URI"));val (s,n)=range(attr(l,"BYTERANGE"),url,false);val name="part-${parts.size+partOffset}.mp4";parts.add(Part(url,name,s,n));out.add("#EXT-X-MAP:URI=\"$name\"");hasMap=true}
            l.startsWith("#EXT-X-BYTERANGE:")-> {require(pending==null){"重复字节范围"};pending=l.substringAfter(':')}
            l.startsWith("#EXTINF:")-> {duration=l.substringAfter(':').substringBefore(',').toDoubleOrNull()?.takeIf{it.isFinite()&&it>=0}?:0.0;if(!gap)out.add(l)}
            l.isBlank()||l.startsWith("#")->out.add(l)
            else->{
                if(gap){gap=false;pending=null;duration=0.0;continue}
                val url=absolute(base,l);val (s,n)=range(pending,url,true)
                val ext=if(hasMap)"m4s" else if(url.substringBefore('?').endsWith(".aac",true))"aac" else "ts"
                val name="part-${parts.size+partOffset}.$ext"
                parts.add(Part(url,name,s,n,duration));out.add(name);previousUrl=url;previousEnd=if(s!=null&&n!=null)s+n else null;pending=null;duration=0.0
            }
        }}
        require(pending==null&&parts.any{it.name.endsWith(".ts")||it.name.endsWith(".m4s")||it.name.endsWith(".aac")}&&parts.size<=60000){"无有效分片或分片过多"}
        return Plan(out,parts)
    }
}
