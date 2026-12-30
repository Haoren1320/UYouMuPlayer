
# Single DEX goal: let R8 shrink unused code while preserving names & reflection surface
-dontobfuscate
-dontnote **
-dontwarn **
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,Exceptions,SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Keep Android JS bridges and JNI callbacks
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
-keepclasseswithmembernames class * { native <methods>; }
-keep class ** { @androidx.annotation.Keep *; }
-keepclassmembers class * { @androidx.annotation.Keep <fields>; }

# TVBox crawler / spider / parser (keep unchanged and reflection-safe)
-keep class com.github.** { *; }

# Core module runtime & models (reflective JSON / plugin execution)
-keep class com.umovie.** { *; }

# QuickJS wrappers (native JNI + reflection callbacks)
-keep class com.whl.quickjs.** { *; }
-keep class io.github.dokar3.** { *; }
-keep class org.mozilla.javascript.** { *; }

# IjkPlayer JNI callbacks & MMKV native calls
-keep class tv.danmaku.ijk.** { *; }
-keep class com.tencent.mmkv.** { *; }

# Kotlin coroutines / serialization metadata essentials
-keepclassmembers class kotlin.coroutines.jvm.internal.ContinuationImpl { <init>(...); }
-keep class kotlin.coroutines.jvm.internal.DebugMetadata { *; }

# Runtime TVBox crawler DEX/JARs call OkHttp / Okio / Gson / Jsoup overloads directly against host classes.
# Never strip unused methods of third-party networking/JSON libs (fixes NoSuchMethodError: Request.Builder.url(String)).
-keep class okhttp3.** { *; }
-keep interface okhttp3.** { *; }
-keep class okio.** { *; }
-keep interface okio.** { *; }
-keep class com.google.gson.** { *; }
-keep interface com.google.gson.** { *; }
-keep class org.jsoup.** { *; }
-keep interface org.jsoup.** { *; }
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn com.google.gson.**



-keep class app.uaoan.umovie.** { *; }
