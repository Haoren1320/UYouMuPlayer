package com.umovie.core

import java.io.File

internal object LanCachePolicy {
    val mediaName=Regex("(?:media\\.mp4|index\\.m3u8|[va]\\.m3u8|part-[0-9]+\\.(?:bin|ts|m4s|mp4|aac))")
    val coverName=Regex("cover\\.(?:jpg|png|webp|gif)")
    fun allowed(name:String)=mediaName.matches(name)||coverName.matches(name)
    fun validate(type:String,dir:File,allowLocalSidecars:Boolean=false):Long {
        val files=dir.listFiles()?.filterNot{allowLocalSidecars&&it.name in listOf("playlist-id.txt","partial.m3u8","validator.txt")}?:error("缓存目录不存在")
        require(files.isNotEmpty()&&files.size<=30004&&files.all{it.isFile&&allowed(it.name)&&it.length()>0&&!java.nio.file.Files.isSymbolicLink(it.toPath())}){"缓存文件不完整或名称无效"}
        require(files.count{coverName.matches(it.name)}<=1){"封面文件重复"}
        if(type=="mp4"){
            require(File(dir,"media.mp4").isFile&&files.all{it.name=="media.mp4"||coverName.matches(it.name)}){"MP4 缓存文件不完整"}
        }else{
            require(type=="hls"){"不支持的缓存类型"}
            fun checkPl(lines:List<String>, allowSub:Boolean){
                require(lines.firstOrNull{it.trim()=="#EXTM3U"}!=null){"本地播放列表格式错误"}
                var segs=0
                for(l in lines.map{it.trim()}){
                    if(l.isNotBlank()&&!l.startsWith("#")){
                        val okSub = allowSub && (l=="v.m3u8"||l=="a.m3u8")
                        require(okSub||Regex("part-[0-9]+\\.(?:ts|m4s|mp4|aac)").matches(l)&&File(dir,l).isFile){"HLS 分片缺失"}
                        if(!okSub)segs++
                    }
                    if(l.startsWith("#")&&l.contains("URI=",true)){
                        val refs=Regex("(?:^|[:,])\\s*URI=\"([^\"]+)\"").findAll(l).map{it.groupValues[1]}.toList()
                        require(refs.all{ it=="v.m3u8"||it=="a.m3u8" || (Regex("part-[0-9]+\\.(?:bin|ts|m4s|mp4|aac)").matches(it)&&File(dir,it).isFile) }){"HLS 包含非本地资源或缺失资源"}
                        if(l.startsWith("#EXT-X-KEY:")){require(l.startsWith("#EXT-X-KEY:METHOD=AES-128,")&&refs.all{File(dir,it).length()==16L}){"不支持的离线密钥"}}
                    }
                }
                require(segs>0){"没有已完成分片"}
            }
            val index=File(dir,"index.m3u8");require(index.isFile&&index.length()<=4*1024*1024){"HLS 清单不存在或过大"}
            val idxLines=index.readLines().map{it.trim()}
            require(idxLines.contains("#EXT-X-ENDLIST")||idxLines.any{it=="v.m3u8"}){"只迁移已完成的 HLS 点播"}
            if(idxLines.any{it=="v.m3u8"}) {
                listOf("v.m3u8","a.m3u8").forEach { sub -> val sf=File(dir,sub); if(sf.isFile) checkPl(sf.readLines().map{it.trim()}, false) }
                require(idxLines.any{it=="v.m3u8"}&&idxLines.contains("#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID=\"um-audio\",NAME=\"audio\",DEFAULT=YES,AUTOSELECT=YES,URI=\"a.m3u8\"")||File(dir,"a.m3u8").isFile){"分离音轨清单不完整"}
            } else checkPl(idxLines, false)
        }
        return files.filter{mediaName.matches(it.name)}.sumOf{it.length()}
    }
    fun imageExt(b:ByteArray):String?=when{
        b.size>=3&&b[0].toInt() and 255==255&&b[1].toInt() and 255==216&&b[2].toInt() and 255==255->"jpg"
        b.size>=8&&b.copyOfRange(0,8).contentEquals(byteArrayOf(-119,80,78,71,13,10,26,10))->"png"
        b.size>=12&&String(b,0,4,Charsets.US_ASCII)=="RIFF"&&String(b,8,4,Charsets.US_ASCII)=="WEBP"->"webp"
        b.size>=6&&String(b,0,6,Charsets.US_ASCII) in listOf("GIF87a","GIF89a")->"gif"
        else->null
    }
}
