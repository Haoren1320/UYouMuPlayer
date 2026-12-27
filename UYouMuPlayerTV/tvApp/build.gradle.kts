import java.util.Properties

plugins {
    id("com.android.application")
    kotlin("android")
}

val keystorePropsFile = rootProject.file("keystore.properties")
val keystoreProps = Properties().apply {
    if (keystorePropsFile.exists()) keystorePropsFile.inputStream().use { load(it) }
}

android {
    namespace = "com.umovie.tv"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.umovie.tv"
        minSdk = 26
        targetSdk = 35
        versionCode = 34
        // Single universal TV package: 32-bit & 64-bit ARM and x86 all in one APK (no high/low version split).
        ndk { abiFilters += setOf("arm64-v8a", "armeabi-v7a", "x86", "x86_64") }
        versionName = "1.1.1"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    // The TV build owns its own front-end copy: ui-tv/ (never the mobile ui/ folder).
    sourceSets["main"].assets.srcDirs(rootProject.file("ui-tv"), "src/main/assets")

    // Never emit split ABI APKs: ship every architecture inside one installable package.
    splits {
        abi { isEnable = false }
    }

    packaging {
        jniLibs.useLegacyPackaging = true
        resources.excludes += setOf(
            "/META-INF/{AL2.0,LGPL2.1}",
            "/META-INF/DEPENDENCIES",
            "/META-INF/INDEX.LIST",
            "META-INF/versions/9/OSGI-INF/MANIFEST.MF"
        )
    }

    signingConfigs {
        if (keystorePropsFile.exists()) {
            create("release") {
                storeFile = rootProject.file(keystoreProps.getProperty("storeFile"))
                storePassword = keystoreProps.getProperty("storePassword")
                keyAlias = keystoreProps.getProperty("keyAlias")
                keyPassword = keystoreProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (keystorePropsFile.exists()) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }
}

dependencies {
    implementation(project(":shared"))
    implementation("wang.harlon.quickjs:wrapper-android:3.2.3")
    implementation("wang.harlon.quickjs:wrapper-java:3.2.3")
    implementation("io.github.dokar3:quickjs-kt-android:1.0.0-alpha13")
    implementation("androidx.media3:media3-exoplayer:1.5.1")
    implementation("androidx.media3:media3-exoplayer-hls:1.5.1")
    implementation("androidx.media3:media3-exoplayer-dash:1.5.1")
    implementation(files("libs/ijkplayer-java-0.8.8.jar"))
    implementation(files("libs/librmtp-client.jar"))
    implementation("androidx.media3:media3-datasource-okhttp:1.5.1")
    implementation("androidx.activity:activity:1.9.3")
    implementation("androidx.core:core:1.15.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}

