package app.uaoan.umovie

import android.app.Application

class UMovieApp : Application() {
    override fun onCreate() {
        super.onCreate()
        AppLog.install(this)
        UmengStats.init(this)
    }
}