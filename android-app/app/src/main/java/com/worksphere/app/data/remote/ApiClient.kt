package com.worksphere.app.data.remote

import com.google.gson.GsonBuilder
import com.worksphere.app.data.local.SessionStore
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit

class ApiClient(private val sessionStore: SessionStore) {
    @Volatile
    private var cachedBaseUrl: String? = null

    @Volatile
    private var cachedApi: WorkSphereApi? = null

    private val gson = GsonBuilder().setLenient().create()

    fun getApi(): WorkSphereApi {
        val currentUrl = sessionStore.getApiBaseUrl()
        val existing = cachedApi
        if (existing != null && cachedBaseUrl == currentUrl) {
            return existing
        }
        synchronized(this) {
            val freshUrl = sessionStore.getApiBaseUrl()
            val doubleCheck = cachedApi
            if (doubleCheck != null && cachedBaseUrl == freshUrl) {
                return doubleCheck
            }
            val logger = HttpLoggingInterceptor().apply {
                level = HttpLoggingInterceptor.Level.BASIC
            }
            val client = OkHttpClient.Builder()
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(30, TimeUnit.SECONDS)
                .writeTimeout(30, TimeUnit.SECONDS)
                .addInterceptor { chain ->
                    val reqBuilder = chain.request().newBuilder()
                        .header("Accept", "application/json")
                    val token = sessionStore.getToken()
                    if (!token.isNullOrBlank()) {
                        reqBuilder.header("Authorization", "Bearer $token")
                    }
                    chain.proceed(reqBuilder.build())
                }
                .addInterceptor(logger)
                .build()

            val retrofit = Retrofit.Builder()
                .baseUrl(freshUrl)
                .client(client)
                .addConverterFactory(GsonConverterFactory.create(gson))
                .build()

            val created = retrofit.create(WorkSphereApi::class.java)
            cachedBaseUrl = freshUrl
            cachedApi = created
            return created
        }
    }

    fun invalidate() {
        cachedApi = null
        cachedBaseUrl = null
    }
}

fun Throwable.friendlyError(): String {
    if (this is HttpException) {
        val raw = response()?.errorBody()?.string()
        if (!raw.isNullOrBlank()) {
            val match = Regex("\"message\"\\s*:\\s*\"([^\"]+)\"").find(raw)
            if (match != null) return match.groupValues[1]
        }
        return "Server returned HTTP ${code()}"
    }
    return message ?: "Network error — check backend server URL"
}
