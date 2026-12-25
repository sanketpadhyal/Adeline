package com.adeline.streamproxy

import android.annotation.SuppressLint
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebSettings
import android.webkit.WebView
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

data class PoTokenBundle(
  val playerToken: String,
  val videoToken: String,
  val visitorData: String,
  val userAgent: String,
  val expiresAtMs: Long,
)

@SuppressLint("SetJavaScriptEnabled")
class PoTokenMinter(private val context: Context) {
  private val mainHandler = Handler(Looper.getMainLooper())
  private val ioExecutor = Executors.newCachedThreadPool()
  private val lock = Any()
  private val pendingTokens = ConcurrentHashMap<String, CompletableFuture<String>>()
  private val videoTokenCache = ConcurrentHashMap<String, String>()
  private val counter = AtomicLong()

  @Volatile private var webView: WebView? = null
  @Volatile private var userAgent: String = ""
  @Volatile private var visitorData: String = ""
  @Volatile private var cachedPlayerToken: String = ""
  @Volatile private var minterReady = AtomicBoolean(false)
  @Volatile private var minterFuture: CompletableFuture<Boolean>? = null
  @Volatile private var expiresAtMs: Long = 0L

  fun peekCachedPoToken(videoId: String): PoTokenBundle? {
    if (!minterReady.get() || System.currentTimeMillis() >= expiresAtMs - 300_000L) return null
    val pToken = cachedPlayerToken.ifBlank { return null }
    val vToken = videoTokenCache[videoId] ?: runCatching {
      mintIdentifier(videoId).also { videoTokenCache[videoId] = it }
    }.getOrNull() ?: return null
    return PoTokenBundle(pToken, vToken, visitorData, userAgent, expiresAtMs)
  }

  fun getPoToken(videoId: String): PoTokenBundle? {
    return try {
      ensureMinter(videoId)
      if (cachedPlayerToken.isBlank()) {
        cachedPlayerToken = mintIdentifier(visitorData.ifBlank { videoId })
      }
      val vToken = videoTokenCache[videoId] ?: mintIdentifier(videoId).also {
        if (videoTokenCache.size > 64) videoTokenCache.clear()
        videoTokenCache[videoId] = it
      }
      PoTokenBundle(
        playerToken = cachedPlayerToken,
        videoToken = vToken,
        visitorData = visitorData,
        userAgent = userAgent,
        expiresAtMs = expiresAtMs,
      )
    } catch (e: Exception) {
      Log.w("PoTokenMinter", "getPoToken failed: ${e.message}")
      null
    }
  }

  private fun ensureMinter(videoId: String) {
    if (minterReady.get() && System.currentTimeMillis() < expiresAtMs - 300_000L) return
    val future: CompletableFuture<Boolean>
    synchronized(lock) {
      if (minterReady.get() && System.currentTimeMillis() < expiresAtMs - 300_000L) return
      val existing = minterFuture
      if (existing != null && !existing.isDone) {
        future = existing
      } else {
        future = CompletableFuture()
        minterFuture = future
        minterReady.set(false)
        cachedPlayerToken = ""
        videoTokenCache.clear()
        startBootstrap(videoId, future)
      }
    }
    val ok = future.get(16, TimeUnit.SECONDS)
    if (!ok) throw IllegalStateException("BotGuard init failed")
  }

  private fun startBootstrap(videoId: String, future: CompletableFuture<Boolean>) {
    mainHandler.post {
      try {
        val wv = webView ?: WebView(context.applicationContext).apply {
          settings.javaScriptEnabled = true
          settings.blockNetworkLoads = true
          settings.allowFileAccess = false
          settings.allowContentAccess = false
          settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
          addJavascriptInterface(Bridge(future), "PoTokenBridge")
        }.also { webView = it }

        userAgent = wv.settings.userAgentString
        val html = context.assets.open("po_token.html").bufferedReader().use { it.readText() }
        val boot = html.replaceFirst("</script>", "\nPoTokenBridge.onHtmlReady('$videoId')</script>")
        wv.loadDataWithBaseURL("https://www.youtube.com", boot, "text/html", "utf-8", null)
      } catch (e: Exception) {
        future.completeExceptionally(e)
      }
    }
  }

  private fun mintIdentifier(identifier: String): String {
    val key = counter.incrementAndGet().toString()
    val future = CompletableFuture<String>()
    pendingTokens[key] = future
    val bytesJson = identifier.toByteArray(Charsets.UTF_8).joinToString(",") { (it.toInt() and 0xFF).toString() }
    mainHandler.post {
      val wv = webView
      if (wv == null) {
        pendingTokens.remove(key)
        future.completeExceptionally(IllegalStateException("WebView null"))
        return@post
      }
      wv.evaluateJavascript(
        """
        (function() {
          try {
            obtainPoToken(new Uint8Array([$bytesJson])).then(function(token) {
              PoTokenBridge.onTokenResult("$key", Array.from(token).join(","));
            }).catch(function(err) {
              PoTokenBridge.onTokenError("$key", String(err));
            });
          } catch (err) {
            PoTokenBridge.onTokenError("$key", String(err));
          }
        })();
        """.trimIndent(),
        null,
      )
    }
    return future.get(6, TimeUnit.SECONDS)
  }

  private inner class Bridge(private val initFuture: CompletableFuture<Boolean>) {
    @JavascriptInterface
    fun onHtmlReady(videoId: String) {
      ioExecutor.execute {
        try {
          val pageHtml = httpGet(
            "https://www.youtube.com/watch?v=$videoId&app=desktop",
            mapOf(
              "User-Agent" to userAgent,
              "Accept" to "text/html",
              "Cookie" to "SOCS=CAI",
            ),
          )
          visitorData = extractJsonString(pageHtml, "VISITOR_DATA")
          val eventId = extractJsonString(pageHtml, "EVENT_ID")
          val bgJsonStr = extractEscapedJsonObject(pageHtml, "bgChallenge")
          val bgObj = JSONObject(bgJsonStr)
          val interpUrl = bgObj
            .getJSONObject("interpreterUrl")
            .getString("privateDoNotAccessOrElseTrustedResourceUrlWrappedValue")
          val fullInterpUrl = if (interpUrl.startsWith("//")) "https:$interpUrl" else interpUrl
          val interpreterJs = httpGet(fullInterpUrl, mapOf("User-Agent" to userAgent))
          val challengePayload = JSONObject().apply {
            put("globalName", bgObj.getString("globalName"))
            put("program", bgObj.getString("program"))
            put(
              "interpreterJavascript",
              JSONObject().put("privateDoNotAccessOrElseSafeScriptWrappedValue", interpreterJs),
            )
          }

          mainHandler.post {
            val wv = webView ?: return@post
            val evLiteral = JSONObject.quote(eventId)
            wv.evaluateJavascript(
              """
              try {
                globalThis.yt = { config_: { EVENT_ID: $evLiteral } };
                window.yt = globalThis.yt;
                const data = $challengePayload;
                runBotGuard(data).then(function(res) {
                  globalThis.webPoSignalOutput = res.webPoSignalOutput;
                  PoTokenBridge.onBotguardResult(res.botguardResponse);
                }).catch(function(err) {
                  PoTokenBridge.onInitError(String(err));
                });
              } catch (err) {
                PoTokenBridge.onInitError(String(err));
              }
              """.trimIndent(),
              null,
            )
          }
        } catch (e: Exception) {
          Log.w("PoTokenMinter", "onHtmlReady failed: ${e.message}")
          initFuture.completeExceptionally(e)
        }
      }
    }

    @JavascriptInterface
    fun onBotguardResult(botguardResponse: String) {
      ioExecutor.execute {
        try {
          val payload = "[\"O43z0dpjhgX20SCx4KAo\",${JSONObject.quote(botguardResponse)}]"
          val resp = httpPost(
            "https://www.youtube.com/api/jnn/v1/GenerateIT",
            payload,
            mapOf(
              "User-Agent" to userAgent,
              "Accept" to "application/json",
              "Content-Type" to "application/json+protobuf",
              "x-goog-api-key" to GOOGLE_API_KEY,
              "x-user-agent" to "grpc-web-javascript/0.1",
            ),
          )
          val arr = JSONArray(resp)
          val integrityToken = arr.getString(0)
          val lifetimeSec = arr.optLong(1, 43200L)
          expiresAtMs = System.currentTimeMillis() + (lifetimeSec - 600L).coerceAtLeast(60L) * 1000L

          mainHandler.post {
            val wv = webView ?: return@post
            val tokenLiteral = JSONObject.quote(integrityToken)
            wv.evaluateJavascript(
              """
              try {
                createPoTokenMinter(webPoSignalOutput, $tokenLiteral).then(function() {
                  PoTokenBridge.onMinterReady();
                }).catch(function(err) {
                  PoTokenBridge.onInitError(String(err));
                });
              } catch (err) {
                PoTokenBridge.onInitError(String(err));
              }
              """.trimIndent(),
              null,
            )
          }
        } catch (e: Exception) {
          Log.w("PoTokenMinter", "onBotguardResult failed: ${e.message}")
          initFuture.completeExceptionally(e)
        }
      }
    }

    @JavascriptInterface
    fun onJsInitializationProgress(stage: String) {
    }

    @JavascriptInterface
    fun onMinterReady() {
      Log.i("PoTokenMinter", "BotGuard minter ready")
      minterReady.set(true)
      initFuture.complete(true)
    }

    @JavascriptInterface
    fun onInitError(error: String) {
      Log.w("PoTokenMinter", "onInitError: $error")
      initFuture.completeExceptionally(IllegalStateException(error))
    }

    @JavascriptInterface
    fun onTokenResult(key: String, bytesCsv: String) {
      val f = pendingTokens.remove(key) ?: return
      try {
        val bytes = bytesCsv.split(',').map { it.trim().toInt().toByte() }.toByteArray()
        val encoded = Base64.encodeToString(bytes, Base64.NO_WRAP or Base64.URL_SAFE)
        f.complete(encoded)
      } catch (e: Exception) {
        f.completeExceptionally(e)
      }
    }

    @JavascriptInterface
    fun onTokenError(key: String, error: String) {
      pendingTokens.remove(key)?.completeExceptionally(IllegalStateException(error))
    }
  }

  private fun extractJsonString(html: String, key: String): String {
    val unescaped = Regex("\"$key\"\\s*:\\s*\"([^\"]+)\"").find(html)?.groupValues?.get(1)
    if (unescaped != null) return unescaped
    val escaped = Regex("\\\\x22$key\\\\x22\\s*:\\s*\\\\x22([^\\\\]+)\\\\x22").find(html)?.groupValues?.get(1)
    return escaped ?: ""
  }

  private fun extractEscapedJsonObject(html: String, key: String): String {
    val marker = "\\x22$key\\x22:\\x7b"
    var idx = html.indexOf(marker)
    var isEscaped = true
    if (idx < 0) {
      val plainMarker = "\"$key\":{"
      idx = html.indexOf(plainMarker)
      isEscaped = false
      if (idx < 0) throw IllegalStateException("Missing $key")
      idx += plainMarker.length - 1
    } else {
      idx += marker.length - 4
    }

    val slice = html.substring(idx, minOf(html.length, idx + 131072))
    val raw = if (isEscaped) {
      Regex("\\\\x([0-9a-fA-F]{2})")
        .replace(slice) { match ->
          match.groupValues[1].toInt(16).toChar().toString()
        }
        .replace("\\/", "/")
    } else {
      slice
    }

    var depth = 0
    var inStr = false
    var escape = false
    for (i in raw.indices) {
      val c = raw[i]
      if (escape) {
        escape = false
        continue
      }
      if (c == '\\') {
        escape = true
        continue
      }
      if (c == '"') {
        inStr = !inStr
        continue
      }
      if (!inStr) {
        if (c == '{') depth++
        else if (c == '}') {
          depth--
          if (depth == 0) return raw.substring(0, i + 1)
        }
      }
    }
    throw IllegalStateException("Unterminated $key")
  }

  private fun httpGet(url: String, headers: Map<String, String>): String {
    val conn = (URL(url).openConnection() as HttpURLConnection).apply {
      connectTimeout = 10000
      readTimeout = 12000
      headers.forEach { (k, v) -> setRequestProperty(k, v) }
    }
    return try {
      if (conn.responseCode !in 200..299) throw IllegalStateException("HTTP ${conn.responseCode}")
      conn.inputStream.bufferedReader().use { it.readText() }
    } finally {
      conn.disconnect()
    }
  }

  private fun httpPost(url: String, body: String, headers: Map<String, String>): String {
    val conn = (URL(url).openConnection() as HttpURLConnection).apply {
      requestMethod = "POST"
      doOutput = true
      connectTimeout = 10000
      readTimeout = 12000
      headers.forEach { (k, v) -> setRequestProperty(k, v) }
    }
    return try {
      conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
      if (conn.responseCode !in 200..299) throw IllegalStateException("HTTP ${conn.responseCode}")
      conn.inputStream.bufferedReader().use { it.readText() }
    } finally {
      conn.disconnect()
    }
  }

  companion object {
    private const val GOOGLE_API_KEY = "AIzaSyDyT5W0Jh49F30Pqqtyfdf7pDLFKLJoAnw"
  }
}
