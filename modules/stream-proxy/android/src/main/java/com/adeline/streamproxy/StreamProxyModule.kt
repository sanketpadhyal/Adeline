package com.adeline.streamproxy

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.BufferedReader
import java.io.File
import java.io.FileOutputStream
import java.io.InputStreamReader
import java.io.OutputStream
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.util.TreeMap
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

private data class StreamEntry(
  val url: String,
  val userAgent: String,
  val contentLength: Long,
  val mimeType: String,
  val cacheSongId: String? = null,
)

private data class RangeFetchResult(
  val bytes: ByteArray? = null,
  val httpStatus: Int? = null,
)

private data class ProbeResult(
  val totalLength: Long,
  val supportsRanges: Boolean,
  val httpStatus: Int? = null,
)

private class PartialCapture(
  val tempFile: File,
  val targetFile: File,
  val mimeType: String,
  val url: String,
  val userAgent: String,
  @Volatile var totalLength: Long,
) {
  val lock = Any()
  val ranges = TreeMap<Long, Long>()

  fun writeChunk(pos: Long, bytes: ByteArray) {
    if (bytes.isEmpty()) return
    synchronized(lock) {
      try {
        RandomAccessFile(tempFile, "rw").use { raf ->
          raf.seek(pos)
          raf.write(bytes)
        }
        addRange(pos, pos + bytes.size - 1L)
      } catch (_: Exception) {
      }
    }
  }

  private fun addRange(start: Long, end: Long) {
    var s = start
    var e = end
    val floor = ranges.floorEntry(s)
    if (floor != null && floor.value >= s - 1L) {
      s = minOf(s, floor.key)
      e = maxOf(e, floor.value)
      ranges.remove(floor.key)
    }
    while (true) {
      val ceiling = ranges.ceilingEntry(s) ?: break
      if (ceiling.key > e + 1L) break
      e = maxOf(e, ceiling.value)
      ranges.remove(ceiling.key)
    }
    ranges[s] = e
  }

  fun missingRanges(total: Long): List<Pair<Long, Long>> {
    synchronized(lock) {
      if (total <= 0L) return emptyList()
      val out = mutableListOf<Pair<Long, Long>>()
      var cursor = 0L
      for ((s, e) in ranges) {
        if (s > cursor) out.add(cursor to (s - 1L))
        cursor = maxOf(cursor, e + 1L)
      }
      if (cursor < total) out.add(cursor to (total - 1L))
      return out
    }
  }

  fun isComplete(total: Long): Boolean {
    synchronized(lock) {
      if (total <= 0L || ranges.size != 1) return false
      val first = ranges.firstEntry() ?: return false
      return first.key == 0L && first.value >= total - 1L
    }
  }
}

private const val SYNC_CHANNEL_ID = "adeline_sync"
private const val FIRST_CHUNK_BYTES = 65536L
private const val STEADY_CHUNK_BYTES = 524288L
private const val PROGRESS_MIN_BYTES = 131072L
private const val PROGRESS_MIN_INTERVAL_MS = 220L
private const val MAX_CHUNK_RETRIES = 3

class StreamProxyModule : Module() {
  private val streams = ConcurrentHashMap<String, StreamEntry>()
  private val captures = ConcurrentHashMap<String, PartialCapture>()
  private val activeCancels = ConcurrentHashMap<String, AtomicBoolean>()
  private val chunkCache = object : LinkedHashMap<String, ByteArray>(32, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, ByteArray>?): Boolean = size > 28
  }
  private val chunkLock = Any()
  private val proxyExecutor = Executors.newCachedThreadPool()
  private val prefetchExecutor = Executors.newFixedThreadPool(2)
  private val captureWriteExecutor = Executors.newSingleThreadExecutor()
  private val downloadMutex = Mutex()
  private val activeDownloadCount = AtomicInteger(0)
  @Volatile private var activeUpdateCancel: AtomicBoolean? = null
  @Volatile private var currentStreamId: String? = null
  @Volatile private var serverSocket: ServerSocket? = null
  @Volatile private var serverPort: Int = 0
  private val serverLock = Any()
  private val minter by lazy { PoTokenMinter(appContext.reactContext!!) }

  override fun definition() = ModuleDefinition {
    Name("StreamProxy")
    Events("onDownloadProgress", "onUpdateProgress")

    AsyncFunction("getPoToken") { videoId: String ->
      val bundle = minter.getPoToken(videoId) ?: return@AsyncFunction null
      mapOf(
        "playerToken" to bundle.playerToken,
        "videoToken" to bundle.videoToken,
        "visitorData" to bundle.visitorData,
        "userAgent" to bundle.userAgent,
      )
    }

    Function("peekPoToken") { videoId: String ->
      val bundle = minter.peekCachedPoToken(videoId) ?: return@Function null
      mapOf(
        "playerToken" to bundle.playerToken,
        "videoToken" to bundle.videoToken,
        "visitorData" to bundle.visitorData,
        "userAgent" to bundle.userAgent,
      )
    }

    Function("registerStream") { url: String, userAgent: String, contentLength: Double, mimeType: String, cacheSongId: String? ->
      ensureServer()
      if (streams.size > 32) {
        val oldest = streams.keys.firstOrNull()
        if (oldest != null) streams.remove(oldest)
      }
      val id = UUID.randomUUID().toString()
      val cleanMime = mimeType.substringBefore(';').ifBlank { "audio/mp4" }
      val total = contentLength.toLong()
      streams[id] = StreamEntry(url, userAgent, total, cleanMime, cacheSongId)
      currentStreamId = id
      synchronized(chunkLock) {
        val prefix = "$id:"
        val iter = chunkCache.entries.iterator()
        while (iter.hasNext()) {
          if (!iter.next().key.startsWith(prefix)) iter.remove()
        }
      }

      val context = appContext.reactContext
      if (!cacheSongId.isNullOrBlank() && context != null) {
        val dir = resolveBucketDir(context, "cache")
        val ext = extForMime(cleanMime)
        val safeId = sanitizeId(cacheSongId)
        val target = File(dir, "$safeId.$ext")
        val temp = File(dir, "$safeId.$ext.part")
        if (!target.exists() || target.length() <= 4096L) {
          captures[cacheSongId] = PartialCapture(temp, target, cleanMime, url, userAgent, total)
        }
      }

      "http://127.0.0.1:$serverPort/stream/$id"
    }

    AsyncFunction("completeStreamCache") Coroutine { songId: String ->
      withContext(Dispatchers.IO) {
        if (activeDownloadCount.get() > 0) return@withContext null
        val capture = captures[songId] ?: return@withContext null
        if (capture.targetFile.exists() && capture.targetFile.length() > 4096L) {
          captures.remove(songId)
          return@withContext mapOf(
            "localUri" to "file://${capture.targetFile.absolutePath}",
            "sizeBytes" to capture.targetFile.length().toDouble(),
            "mimeType" to capture.mimeType,
          )
        }

        val total = if (capture.totalLength > 0L) {
          capture.totalLength
        } else {
          probeStream(StreamEntry(capture.url, capture.userAgent, 0L, capture.mimeType)).totalLength.also {
            if (it > 0L) capture.totalLength = it
          }
        }
        if (total <= 0L) return@withContext null

        val canceled = AtomicBoolean(false)
        activeCancels[songId] = canceled
        try {
          val gaps = capture.missingRanges(total)
          for ((gapStart, gapEnd) in gaps) {
            var pos = gapStart
            while (pos <= gapEnd) {
              if (canceled.get() || activeDownloadCount.get() > 0) return@withContext null
              val end = minOf(pos + STEADY_CHUNK_BYTES - 1L, gapEnd)
              val res = fetchRangeWithRetry(capture.url, capture.userAgent, pos, end) {
                canceled.get() || activeDownloadCount.get() > 0
              }
              val bytes = res.bytes ?: return@withContext null
              if (bytes.isEmpty()) return@withContext null
              capture.writeChunk(pos, bytes)
              pos += bytes.size
            }
          }
          if (!capture.isComplete(total)) return@withContext null
          synchronized(capture.lock) {
            if (capture.targetFile.exists()) capture.targetFile.delete()
            if (!capture.tempFile.renameTo(capture.targetFile)) {
              capture.tempFile.copyTo(capture.targetFile, overwrite = true)
              capture.tempFile.delete()
            }
          }
          captures.remove(songId)
          mapOf(
            "localUri" to "file://${capture.targetFile.absolutePath}",
            "sizeBytes" to capture.targetFile.length().toDouble(),
            "mimeType" to capture.mimeType,
          )
        } catch (_: Exception) {
          null
        } finally {
          activeCancels.remove(songId)
        }
      }
    }

    AsyncFunction("downloadToFile") Coroutine { id: String, url: String, userAgent: String, bucket: String, mimeType: String ->
      withContext(Dispatchers.IO) {
        val context = appContext.reactContext ?: return@withContext null
        val dir = resolveBucketDir(context, bucket)
        val ext = extForMime(mimeType)
        val safeId = sanitizeId(id)
        val target = File(dir, "$safeId.$ext")
        val temp = File(dir, "$safeId.$ext.part")
        val cleanMime = mimeType.substringBefore(';').ifBlank { "audio/mp4" }

        if (target.exists() && target.length() > 16384L) {
          return@withContext mapOf(
            "localUri" to "file://${target.absolutePath}",
            "sizeBytes" to target.length().toDouble(),
            "mimeType" to cleanMime,
          )
        }

        val canceled = AtomicBoolean(false)
        activeCancels[id] = canceled
        val isDownloadBucket = bucket == "downloads"
        if (isDownloadBucket) activeDownloadCount.incrementAndGet()
        try {
          downloadMutex.withLock {
            if (canceled.get()) return@withLock null
            if (target.exists() && target.length() > 16384L) {
              return@withLock mapOf(
                "localUri" to "file://${target.absolutePath}",
                "sizeBytes" to target.length().toDouble(),
                "mimeType" to cleanMime,
              )
            }

            val probe = probeStream(StreamEntry(url, userAgent, 0L, cleanMime))
            if (probe.httpStatus != null && probe.httpStatus in 400..599) {
              return@withLock mapOf("errorStatus" to probe.httpStatus.toDouble())
            }
            if (canceled.get()) return@withLock null

            if (probe.supportsRanges && probe.totalLength > 0L) {
              downloadWithRanges(
                id = id,
                url = url,
                userAgent = userAgent,
                temp = temp,
                target = target,
                cleanMime = cleanMime,
                total = probe.totalLength,
                emitProgress = isDownloadBucket,
                canceled = canceled,
              )
            } else {
              downloadSingleStream(
                id = id,
                url = url,
                userAgent = userAgent,
                temp = temp,
                target = target,
                cleanMime = cleanMime,
                emitProgress = isDownloadBucket,
                canceled = canceled,
              )
            }
          }
        } catch (_: Exception) {
          temp.delete()
          null
        } finally {
          if (isDownloadBucket) activeDownloadCount.decrementAndGet()
          activeCancels.remove(id)
        }
      }
    }

    Function("cancelDownload") { id: String ->
      activeCancels[id]?.set(true)
      captures.remove(id)?.let {
        try {
          it.tempFile.delete()
        } catch (_: Exception) {
        }
      }
      Unit
    }

    Function("deleteLocalFile") { localUri: String ->
      try {
        val path = localUri.removePrefix("file://")
        File(path).delete()
      } catch (_: Exception) {
        false
      }
    }

    Function("fileExists") { localUri: String ->
      try {
        val path = localUri.removePrefix("file://")
        val f = File(path)
        f.exists() && f.length() > 4096L
      } catch (_: Exception) {
        false
      }
    }

    Function("clearCacheBucket") {
      try {
        captures.clear()
        val context = appContext.reactContext ?: return@Function false
        val dir = resolveBucketDir(context, "cache")
        dir.listFiles()?.forEach { it.delete() }
        true
      } catch (_: Exception) {
        false
      }
    }

    Function("showNotification") { title: String, body: String ->
      try {
        val context = appContext.reactContext ?: return@Function false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          val granted = ContextCompat.checkSelfPermission(
            context,
            android.Manifest.permission.POST_NOTIFICATIONS,
          ) == PackageManager.PERMISSION_GRANTED
          if (!granted) return@Function false
        }
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return@Function false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          val existing = nm.getNotificationChannel(SYNC_CHANNEL_ID)
          if (existing == null) {
            val channel = NotificationChannel(
              SYNC_CHANNEL_ID,
              "Adeline Sync & Downloads",
              NotificationManager.IMPORTANCE_LOW,
            )
            nm.createNotificationChannel(channel)
          }
        }
        val notification = NotificationCompat.Builder(context, SYNC_CHANNEL_ID)
          .setSmallIcon(context.applicationInfo.icon)
          .setContentTitle(title)
          .setContentText(body)
          .setAutoCancel(true)
          .setPriority(NotificationCompat.PRIORITY_LOW)
          .build()
        nm.notify((System.currentTimeMillis() and 0x7FFF).toInt(), notification)
        true
      } catch (_: Exception) {
        false
      }
    }

    Function("getAppVersion") {
      try {
        val context = appContext.reactContext ?: return@Function null
        val pm = context.packageManager
        val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          pm.getPackageInfo(context.packageName, PackageManager.PackageInfoFlags.of(0))
        } else {
          @Suppress("DEPRECATION")
          pm.getPackageInfo(context.packageName, 0)
        }
        val code = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
          info.longVersionCode.toDouble()
        } else {
          @Suppress("DEPRECATION")
          info.versionCode.toDouble()
        }
        mapOf(
          "versionName" to (info.versionName ?: "1.0.0"),
          "versionCode" to code,
        )
      } catch (_: Exception) {
        null
      }
    }

    AsyncFunction("downloadApkUpdate") Coroutine { url: String ->
      withContext(Dispatchers.IO) {
        val context = appContext.reactContext ?: return@withContext null
        val dir = File(context.cacheDir, "adeline_updates")
        if (!dir.exists()) dir.mkdirs()
        val target = File(dir, "adeline-update.apk")
        val temp = File(dir, "adeline-update.apk.part")
        if (target.exists()) target.delete()
        if (temp.exists()) temp.delete()

        val canceled = AtomicBoolean(false)
        activeUpdateCancel?.set(true)
        activeUpdateCancel = canceled
        var conn: HttpURLConnection? = null
        try {
          var currentUrl = url
          var hops = 0
          while (hops < 6) {
            if (canceled.get()) return@withContext null
            conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
              connectTimeout = 15000
              readTimeout = 30000
              instanceFollowRedirects = true
              setRequestProperty("Accept", "application/octet-stream")
              setRequestProperty("User-Agent", "Adeline-Android-Updater")
            }
            val code = conn.responseCode
            if (code in 301..308) {
              val location = conn.getHeaderField("Location")
              conn.disconnect()
              if (location.isNullOrBlank()) return@withContext null
              currentUrl = location
              hops += 1
              continue
            }
            if (code !in 200..299) return@withContext null
            break
          }
          val activeConn = conn ?: return@withContext null
          val total = activeConn.contentLengthLong.coerceAtLeast(0L)
          val buffer = ByteArray(65536)
          var written = 0L
          var lastEmitBytes = 0L
          var lastEmitAt = 0L

          activeConn.inputStream.use { input ->
            FileOutputStream(temp).use { output ->
              while (true) {
                if (canceled.get()) {
                  temp.delete()
                  return@withContext null
                }
                val read = input.read(buffer)
                if (read <= 0) break
                output.write(buffer, 0, read)
                written += read
                val now = System.currentTimeMillis()
                if (
                  written - lastEmitBytes >= PROGRESS_MIN_BYTES ||
                  now - lastEmitAt >= 180L ||
                  (total > 0L && written >= total)
                ) {
                  lastEmitBytes = written
                  lastEmitAt = now
                  sendEvent(
                    "onUpdateProgress",
                    mapOf(
                      "bytesWritten" to written.toDouble(),
                      "totalBytes" to total.toDouble(),
                    ),
                  )
                }
              }
              output.flush()
            }
          }

          if (written < 102400L || (total > 0L && written != total)) {
            temp.delete()
            return@withContext null
          }
          if (target.exists()) target.delete()
          if (!temp.renameTo(target)) {
            temp.copyTo(target, overwrite = true)
            temp.delete()
          }
          mapOf(
            "localUri" to "file://${target.absolutePath}",
            "sizeBytes" to target.length().toDouble(),
          )
        } catch (_: Exception) {
          temp.delete()
          null
        } finally {
          if (activeUpdateCancel === canceled) activeUpdateCancel = null
          conn?.disconnect()
        }
      }
    }

    Function("cancelApkUpdate") {
      activeUpdateCancel?.set(true)
      activeUpdateCancel = null
      Unit
    }

    Function("installApk") { localUri: String ->
      try {
        val context = appContext.reactContext ?: return@Function "error"
        val path = localUri.removePrefix("file://")
        val file = File(path)
        if (!file.exists() || file.length() < 102400L) return@Function "missing"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
          val settingsIntent = Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:${context.packageName}"),
          ).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          context.startActivity(settingsIntent)
          return@Function "permission_required"
        }
        val contentUri = FileProvider.getUriForFile(
          context,
          "${context.packageName}.adeline.fileprovider",
          file,
        )
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
          setDataAndType(contentUri, "application/vnd.android.package-archive")
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(installIntent)
        "launched"
      } catch (_: Exception) {
        "error"
      }
    }

    OnDestroy {
      activeCancels.values.forEach { it.set(true) }
      activeUpdateCancel?.set(true)
      captures.clear()
      try {
        serverSocket?.close()
      } catch (_: Exception) {
      }
      serverSocket = null
    }
  }

  private fun downloadWithRanges(
    id: String,
    url: String,
    userAgent: String,
    temp: File,
    target: File,
    cleanMime: String,
    total: Long,
    emitProgress: Boolean,
    canceled: AtomicBoolean,
  ): Map<String, Any>? {
    var downloaded = 0L
    var lastEmitBytes = 0L
    var lastEmitAt = 0L
    try {
      FileOutputStream(temp).use { output ->
        var pos = 0L
        while (pos < total) {
          if (canceled.get()) {
            temp.delete()
            return null
          }
          val chunkEnd = minOf(pos + STEADY_CHUNK_BYTES - 1L, total - 1L)
          val result = fetchRangeWithRetry(url, userAgent, pos, chunkEnd) { canceled.get() }
          if (result.httpStatus != null && result.httpStatus in 400..599) {
            temp.delete()
            return mapOf("errorStatus" to result.httpStatus.toDouble())
          }
          val bytes = result.bytes
          if (bytes == null || bytes.isEmpty()) {
            temp.delete()
            return null
          }
          output.write(bytes)
          downloaded += bytes.size
          pos += bytes.size
          val now = System.currentTimeMillis()
          if (
            emitProgress &&
            (downloaded - lastEmitBytes >= PROGRESS_MIN_BYTES || now - lastEmitAt >= PROGRESS_MIN_INTERVAL_MS || downloaded >= total)
          ) {
            lastEmitBytes = downloaded
            lastEmitAt = now
            sendEvent(
              "onDownloadProgress",
              mapOf(
                "id" to id,
                "bytesWritten" to downloaded.toDouble(),
                "totalBytes" to total.toDouble(),
              ),
            )
          }
        }
        output.flush()
      }
      if (downloaded < 4096L || downloaded != total) {
        temp.delete()
        return null
      }
      return finalizeDownloadedFile(temp, target, cleanMime)
    } catch (_: Exception) {
      temp.delete()
      return null
    }
  }

  private fun downloadSingleStream(
    id: String,
    url: String,
    userAgent: String,
    temp: File,
    target: File,
    cleanMime: String,
    emitProgress: Boolean,
    canceled: AtomicBoolean,
  ): Map<String, Any>? {
    var conn: HttpURLConnection? = null
    return try {
      conn = (URL(url).openConnection() as HttpURLConnection).apply {
        connectTimeout = 10000
        readTimeout = 15000
        instanceFollowRedirects = true
        setRequestProperty("User-Agent", userAgent)
      }
      val code = conn.responseCode
      if (code in 400..599) {
        return mapOf("errorStatus" to code.toDouble())
      }
      if (code !in 200..299) return null
      val total = conn.contentLengthLong.coerceAtLeast(0L)
      val buffer = ByteArray(65536)
      var downloaded = 0L
      var lastEmitBytes = 0L
      var lastEmitAt = 0L

      conn.inputStream.use { input ->
        FileOutputStream(temp).use { output ->
          while (true) {
            if (canceled.get()) {
              temp.delete()
              return null
            }
            val read = input.read(buffer)
            if (read <= 0) break
            output.write(buffer, 0, read)
            downloaded += read
            val now = System.currentTimeMillis()
            if (
              emitProgress &&
              (downloaded - lastEmitBytes >= PROGRESS_MIN_BYTES || now - lastEmitAt >= PROGRESS_MIN_INTERVAL_MS || (total > 0L && downloaded >= total))
            ) {
              lastEmitBytes = downloaded
              lastEmitAt = now
              sendEvent(
                "onDownloadProgress",
                mapOf(
                  "id" to id,
                  "bytesWritten" to downloaded.toDouble(),
                  "totalBytes" to total.toDouble(),
                ),
              )
            }
          }
          output.flush()
        }
      }
      if (downloaded < 4096L || (total > 0L && downloaded != total)) {
        temp.delete()
        return null
      }
      finalizeDownloadedFile(temp, target, cleanMime)
    } catch (_: Exception) {
      temp.delete()
      null
    } finally {
      conn?.disconnect()
    }
  }

  private fun finalizeDownloadedFile(temp: File, target: File, cleanMime: String): Map<String, Any> {
    if (target.exists()) target.delete()
    if (!temp.renameTo(target)) {
      temp.copyTo(target, overwrite = true)
      temp.delete()
    }
    return mapOf(
      "localUri" to "file://${target.absolutePath}",
      "sizeBytes" to target.length().toDouble(),
      "mimeType" to cleanMime,
    )
  }

  private fun extForMime(mimeType: String): String = when {
    mimeType.contains("webm", ignoreCase = true) -> "webm"
    mimeType.contains("mpeg", ignoreCase = true) -> "mp3"
    else -> "m4a"
  }

  private fun sanitizeId(id: String): String = id.replace(Regex("[^a-zA-Z0-9_-]"), "_")

  private fun resolveBucketDir(context: Context, bucket: String): File {
    val base = if (bucket == "downloads") {
      File(context.filesDir, "adeline_downloads")
    } else {
      File(context.cacheDir, "adeline_audio_cache")
    }
    if (!base.exists()) base.mkdirs()
    return base
  }

  private fun ensureServer() {
    if (serverSocket != null && serverPort > 0) return
    synchronized(serverLock) {
      if (serverSocket != null && serverPort > 0) return
      val socket = ServerSocket(0, 32, InetAddress.getByName("127.0.0.1"))
      serverSocket = socket
      serverPort = socket.localPort
      proxyExecutor.execute {
        while (!socket.isClosed) {
          try {
            val client = socket.accept()
            proxyExecutor.execute { handleClient(client) }
          } catch (_: Exception) {
            if (socket.isClosed) break
          }
        }
      }
    }
  }

  private fun handleClient(client: Socket) {
    client.use { sock ->
      val reader = BufferedReader(InputStreamReader(sock.getInputStream()))
      val requestLine = reader.readLine() ?: return
      val parts = requestLine.split(' ')
      if (parts.size < 2) return
      val method = parts[0]
      val path = parts[1]

      var rangeHeader: String? = null
      while (true) {
        val line = reader.readLine() ?: break
        if (line.isEmpty()) break
        if (line.startsWith("Range:", ignoreCase = true)) {
          rangeHeader = line.substringAfter(':').trim()
        }
      }

      val id = path.substringAfterLast('/').substringBefore('?')
      val entry = streams[id]
      val out = sock.getOutputStream()
      if (entry == null) {
        writeSimpleResponse(out, "HTTP/1.1 404 Not Found")
        return
      }

      val totalLength = if (entry.contentLength > 0L) entry.contentLength else probeStream(entry).totalLength
      if (totalLength <= 0L) {
        writeSimpleResponse(out, "HTTP/1.1 502 Bad Gateway")
        return
      }
      entry.cacheSongId?.let { captures[it]?.totalLength = totalLength }

      var start = 0L
      var end = totalLength - 1L
      var hasRange = false

      if (rangeHeader != null && rangeHeader.startsWith("bytes=")) {
        hasRange = true
        val spec = rangeHeader.removePrefix("bytes=").substringBefore(',')
        val dash = spec.indexOf('-')
        if (dash >= 0) {
          val s = spec.substring(0, dash).trim()
          val e = spec.substring(dash + 1).trim()
          if (s.isNotEmpty()) start = s.toLongOrNull() ?: 0L
          if (e.isNotEmpty()) end = minOf(e.toLongOrNull() ?: (totalLength - 1L), totalLength - 1L)
        }
      }

      if (start < 0L || start > end || start >= totalLength) {
        writeSimpleResponse(out, "HTTP/1.1 416 Range Not Satisfiable")
        return
      }

      val isHead = method.equals("HEAD", ignoreCase = true)
      var prefetchedFirst: ByteArray? = null
      var firstChunkEnd = -1L
      if (!isHead) {
        firstChunkEnd = minOf(start + FIRST_CHUNK_BYTES - 1L, end)
        val firstKey = "$id:$start-$firstChunkEnd"
        prefetchedFirst = fetchChunkBytes(id, firstKey, entry, start, firstChunkEnd)
        if (prefetchedFirst == null || prefetchedFirst.isEmpty()) {
          writeSimpleResponse(out, "HTTP/1.1 502 Bad Gateway")
          return
        }
      }

      val responseLen = end - start + 1L
      val headerBuilder = StringBuilder()
      if (hasRange) {
        headerBuilder.append("HTTP/1.1 206 Partial Content\r\n")
        headerBuilder.append("Content-Range: bytes $start-$end/$totalLength\r\n")
      } else {
        headerBuilder.append("HTTP/1.1 200 OK\r\n")
      }
      headerBuilder.append("Content-Type: ${entry.mimeType}\r\n")
      headerBuilder.append("Content-Length: $responseLen\r\n")
      headerBuilder.append("Accept-Ranges: bytes\r\n")
      headerBuilder.append("Connection: close\r\n\r\n")
      out.write(headerBuilder.toString().toByteArray(Charsets.US_ASCII))
      out.flush()

      if (isHead || prefetchedFirst == null) return

      try {
        out.write(prefetchedFirst)
        out.flush()
      } catch (_: Exception) {
        return
      }
      val nextPos = start + prefetchedFirst.size
      streamRangeChunks(id, entry, nextPos, end, out)
    }
  }

  private fun fetchRangeRaw(url: String, userAgent: String, pos: Long, chunkEnd: Long): RangeFetchResult {
    val conn = (URL(url).openConnection() as HttpURLConnection).apply {
      connectTimeout = 8000
      readTimeout = 12000
      setRequestProperty("User-Agent", userAgent)
      setRequestProperty("Range", "bytes=$pos-$chunkEnd")
    }
    return try {
      val code = conn.responseCode
      if (code in 400..599) return RangeFetchResult(null, code)
      if (code !in 200..299) return RangeFetchResult(null, null)
      val bytes = conn.inputStream.use { it.readBytes() }
      RangeFetchResult(bytes, code)
    } catch (_: Exception) {
      RangeFetchResult(null, null)
    } finally {
      conn.disconnect()
    }
  }

  private fun fetchRangeWithRetry(
    url: String,
    userAgent: String,
    pos: Long,
    chunkEnd: Long,
    shouldCancel: () -> Boolean,
  ): RangeFetchResult {
    var lastStatus: Int? = null
    for (attempt in 1..MAX_CHUNK_RETRIES) {
      if (shouldCancel()) return RangeFetchResult(null, null)
      val res = fetchRangeRaw(url, userAgent, pos, chunkEnd)
      if (res.bytes != null && res.bytes.isNotEmpty()) return res
      if (res.httpStatus != null && res.httpStatus in 400..599 && res.httpStatus != 408 && res.httpStatus != 429 && res.httpStatus < 500) {
        return res
      }
      lastStatus = res.httpStatus
      if (attempt < MAX_CHUNK_RETRIES && !shouldCancel()) {
        try {
          Thread.sleep(160L * attempt)
        } catch (_: InterruptedException) {
          return RangeFetchResult(null, null)
        }
      }
    }
    return RangeFetchResult(null, lastStatus)
  }

  private fun fetchChunkBytes(
    streamId: String,
    cacheKey: String,
    entry: StreamEntry,
    pos: Long,
    chunkEnd: Long,
  ): ByteArray? {
    synchronized(chunkLock) {
      chunkCache[cacheKey]?.let { return it }
    }
    val res = fetchRangeWithRetry(entry.url, entry.userAgent, pos, chunkEnd) {
      streamId != currentStreamId
    }
    val bytes = res.bytes ?: return null
    if (bytes.isNotEmpty()) {
      synchronized(chunkLock) {
        chunkCache[cacheKey] = bytes
      }
      entry.cacheSongId?.let { songId ->
        captures[songId]?.let { capture ->
          captureWriteExecutor.execute { capture.writeChunk(pos, bytes) }
        }
      }
    }
    return bytes
  }

  private fun prefetchChunk(
    streamId: String,
    entry: StreamEntry,
    pos: Long,
    end: Long,
  ) {
    if (pos > end || streamId != currentStreamId || activeDownloadCount.get() > 0) return
    val chunkEnd = minOf(pos + STEADY_CHUNK_BYTES - 1L, end)
    val key = "$streamId:$pos-$chunkEnd"
    synchronized(chunkLock) {
      if (chunkCache.containsKey(key)) return
    }
    prefetchExecutor.execute {
      if (streamId != currentStreamId || activeDownloadCount.get() > 0) return@execute
      fetchChunkBytes(streamId, key, entry, pos, chunkEnd)
    }
  }

  private fun streamRangeChunks(
    streamId: String,
    entry: StreamEntry,
    start: Long,
    end: Long,
    out: OutputStream,
  ) {
    var pos = start
    while (pos <= end) {
      if (streamId != currentStreamId) break
      val chunkEnd = minOf(pos + STEADY_CHUNK_BYTES - 1L, end)
      val key = "$streamId:$pos-$chunkEnd"
      val bytes = fetchChunkBytes(streamId, key, entry, pos, chunkEnd) ?: break
      if (bytes.isEmpty()) break
      try {
        out.write(bytes)
        out.flush()
      } catch (_: Exception) {
        break
      }
      pos += bytes.size
      prefetchChunk(streamId, entry, pos, end)
    }
  }

  private fun probeStream(entry: StreamEntry): ProbeResult {
    val conn = (URL(entry.url).openConnection() as HttpURLConnection).apply {
      connectTimeout = 8000
      readTimeout = 8000
      setRequestProperty("User-Agent", entry.userAgent)
      setRequestProperty("Range", "bytes=0-0")
    }
    return try {
      val code = conn.responseCode
      if (code in 400..599) return ProbeResult(-1L, false, code)
      if (code !in 200..299) return ProbeResult(-1L, false, null)
      val cr = conn.getHeaderField("Content-Range")
      if (code == 206 && cr != null) {
        val total = cr.substringAfterLast('/').toLongOrNull() ?: conn.contentLengthLong
        return ProbeResult(total, total > 0L, code)
      }
      ProbeResult(conn.contentLengthLong, false, code)
    } catch (_: Exception) {
      ProbeResult(-1L, false, null)
    } finally {
      conn.disconnect()
    }
  }

  private fun writeSimpleResponse(out: OutputStream, statusLine: String) {
    val msg = "$statusLine\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
    out.write(msg.toByteArray(Charsets.US_ASCII))
    out.flush()
  }
}
