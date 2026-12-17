package com.worksphere.app.data.local

import android.content.Context
import com.google.gson.Gson
import com.worksphere.app.BuildConfig
import com.worksphere.app.data.model.UserDto

class SessionStore(context: Context) {
    private val prefs = context.getSharedPreferences("worksphere_session", Context.MODE_PRIVATE)
    private val gson = Gson()

    fun getToken(): String? = prefs.getString("jwt_token", null)

    fun saveSession(token: String, user: UserDto) {
        prefs.edit()
            .putString("jwt_token", token)
            .putString("user_json", gson.toJson(user))
            .apply()
    }

    fun getUser(): UserDto? {
        val raw = prefs.getString("user_json", null) ?: return null
        return runCatching { gson.fromJson(raw, UserDto::class.java) }.getOrNull()
    }

    fun updateUser(user: UserDto) {
        prefs.edit().putString("user_json", gson.toJson(user)).apply()
    }

    fun clearSession() {
        prefs.edit()
            .remove("jwt_token")
            .remove("user_json")
            .apply()
    }

    fun getApiBaseUrl(): String {
        val saved = prefs.getString("api_base_url", null)?.trim()
        val raw = if (saved.isNullOrBlank()) BuildConfig.DEFAULT_API_URL else saved
        return normalizeBaseUrl(raw)
    }

    fun setApiBaseUrl(url: String) {
        prefs.edit().putString("api_base_url", normalizeBaseUrl(url)).apply()
    }

    companion object {
        fun normalizeBaseUrl(input: String): String {
            var u = input.trim().removeSuffix("/")
            if (!u.startsWith("http://") && !u.startsWith("https://")) {
                u = "http://$u"
            }
            if (!u.endsWith("/api/v1")) {
                u = "$u/api/v1"
            }
            return "$u/"
        }
    }
}
