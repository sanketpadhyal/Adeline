package com.adeline.streamproxy

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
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

private data class StreamEntry(
  val url: String,
  val userAgent: String,
  val contentLength: Long,
  val mimeType: String,
  val cacheSongId: String? = null,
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

class StreamProxyModule : Module() {
  private val streams = ConcurrentHashMap<String, StreamEntry>()
  private val captures = ConcurrentHashMap<String, PartialCapture>()
  private val activeCancels = ConcurrentHashMap<String, AtomicBoolean>()
  private val chunkCache = object : LinkedHashMap<String, ByteArray>(16, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, ByteArray>?): Boolean = size > 12
  }
  private val chunkLock = Any()
  private val executor = Executors.newCachedThreadPool()
  @Volatile private var serverSocket: ServerSocket? = null
  @Volatile private var serverPort: Int = 0
  private val lock = Any()
  private val minter by lazy { PoTokenMinter(appContext.reactContext!!) }

  override fun definition() = ModuleDefinition {
    Name("StreamProxy")
    Events("onDownloadProgress")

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
      val capture = captures[songId] ?: return@Coroutine null
      if (capture.targetFile.exists() && capture.targetFile.length() > 4096L) {
        captures.remove(songId)
        return@Coroutine mapOf(
          "localUri" to "file://${capture.targetFile.absolutePath}",
          "sizeBytes" to capture.targetFile.length().toDouble(),
          "mimeType" to capture.mimeType,
        )
      }

      val total = if (capture.totalLength > 0L) {
        capture.totalLength
      } else {
        probeTotalLength(StreamEntry(capture.url, capture.userAgent, 0L, capture.mimeType)).also {
          if (it > 0L) capture.totalLength = it
        }
      }
      if (total <= 0L) return@Coroutine null

      val canceled = AtomicBoolean(false)
      activeCancels[songId] = canceled
      try {
        val gaps = capture.missingRanges(total)
        val chunkSize = 524288L
        for ((gapStart, gapEnd) in gaps) {
          var pos = gapStart
          while (pos <= gapEnd) {
            if (canceled.get()) return@Coroutine null
            val end = minOf(pos + chunkSize - 1L, gapEnd)
            val bytes = fetchRangeRaw(capture.url, capture.userAgent, pos, end) ?: return@Coroutine null
            if (bytes.isEmpty()) return@Coroutine null
            capture.writeChunk(pos, bytes)
            pos += bytes.size
          }
        }
        if (!capture.isComplete(total)) return@Coroutine null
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

    AsyncFunction("downloadToFile") Coroutine { id: String, url: String, userAgent: String, bucket: String, mimeType: String ->
      val context = appContext.reactContext ?: return@Coroutine null
      val dir = resolveBucketDir(context, bucket)
      val ext = extForMime(mimeType)
      val safeId = sanitizeId(id)
      val target = File(dir, "$safeId.$ext")
      val temp = File(dir, "$safeId.$ext.part")

      if (target.exists() && target.length() > 16384L) {
        return@Coroutine mapOf(
          "localUri" to "file://${target.absolutePath}",
          "sizeBytes" to target.length().toDouble(),
          "mimeType" to mimeType.substringBefore(';').ifBlank { "audio/mp4" },
        )
      }

      val canceled = AtomicBoolean(false)
      activeCancels[id] = canceled
      var conn: HttpURLConnection? = null
      try {
        conn = (URL(url).openConnection() as HttpURLConnection).apply {
          connectTimeout = 12000
          readTimeout = 20000
          instanceFollowRedirects = true
          setRequestProperty("User-Agent", userAgent)
        }
        val code = conn.responseCode
        if (code !in 200..299) return@Coroutine null
        val total = conn.contentLengthLong.coerceAtLeast(0L)
        val buffer = ByteArray(32768)
        var downloaded = 0L
        var lastEmitAt = 0L

        conn.inputStream.use { input ->
          FileOutputStream(temp).use { output ->
            while (true) {
              if (canceled.get()) {
                temp.delete()
                return@Coroutine null
              }
              val read = input.read(buffer)
              if (read <= 0) break
              output.write(buffer, 0, read)
              downloaded += read
              val now = System.currentTimeMillis()
              if (bucket == "downloads" && (now - lastEmitAt >= 90L || (total > 0 && downloaded >= total))) {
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
          return@Coroutine null
        }
        if (target.exists()) target.delete()
        if (!temp.renameTo(target)) {
          temp.copyTo(target, overwrite = true)
          temp.delete()
        }
        mapOf(
          "localUri" to "file://${target.absolutePath}",
          "sizeBytes" to target.length().toDouble(),
          "mimeType" to mimeType.substringBefore(';').ifBlank { "audio/mp4" },
        )
      } catch (_: Exception) {
        temp.delete()
        null
      } finally {
        activeCancels.remove(id)
        conn?.disconnect()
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

    OnDestroy {
      activeCancels.values.forEach { it.set(true) }
      captures.clear()
      try {
        serverSocket?.close()
      } catch (_: Exception) {
      }
      serverSocket = null
    }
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
    synchronized(lock) {
      if (serverSocket != null && serverPort > 0) return
      val socket = ServerSocket(0, 32, InetAddress.getByName("127.0.0.1"))
      serverSocket = socket
      serverPort = socket.localPort
      executor.execute {
        while (!socket.isClosed) {
          try {
            val client = socket.accept()
            executor.execute { handleClient(client) }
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

      val totalLength = if (entry.contentLength > 0L) entry.contentLength else probeTotalLength(entry)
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

      if (method.equals("HEAD", ignoreCase = true)) return

      streamRangeChunks(id, entry, start, end, out)
    }
  }

  private fun fetchRangeRaw(url: String, userAgent: String, pos: Long, chunkEnd: Long): ByteArray? {
    val conn = (URL(url).openConnection() as HttpURLConnection).apply {
      connectTimeout = 8000
      readTimeout = 12000
      setRequestProperty("User-Agent", userAgent)
      setRequestProperty("Range", "bytes=$pos-$chunkEnd")
    }
    return try {
      if (conn.responseCode !in 200..299) null
      else conn.inputStream.use { it.readBytes() }
    } catch (_: Exception) {
      null
    } finally {
      conn.disconnect()
    }
  }

  private fun fetchChunkBytes(
    cacheKey: String,
    entry: StreamEntry,
    pos: Long,
    chunkEnd: Long,
  ): ByteArray? {
    synchronized(chunkLock) {
      chunkCache[cacheKey]?.let { return it }
    }
    val bytes = fetchRangeRaw(entry.url, entry.userAgent, pos, chunkEnd) ?: return null
    if (bytes.isNotEmpty()) {
      synchronized(chunkLock) {
        chunkCache[cacheKey] = bytes
      }
      entry.cacheSongId?.let { songId ->
        captures[songId]?.let { capture ->
          executor.execute { capture.writeChunk(pos, bytes) }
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
    if (pos > end) return
    val chunkEnd = minOf(pos + 524288L - 1L, end)
    val key = "$streamId:$pos-$chunkEnd"
    synchronized(chunkLock) {
      if (chunkCache.containsKey(key)) return
    }
    executor.execute {
      fetchChunkBytes(key, entry, pos, chunkEnd)
    }
  }

  private fun streamRangeChunks(
    streamId: String,
    entry: StreamEntry,
    start: Long,
    end: Long,
    out: OutputStream,
  ) {
    val firstChunkSize = 65536L
    val steadyChunkSize = 524288L
    var pos = start
    var isFirst = true

    while (pos <= end) {
      val chunkSize = if (isFirst) firstChunkSize else steadyChunkSize
      isFirst = false
      val chunkEnd = minOf(pos + chunkSize - 1L, end)
      val key = "$streamId:$pos-$chunkEnd"
      val bytes = fetchChunkBytes(key, entry, pos, chunkEnd) ?: break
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

  private fun probeTotalLength(entry: StreamEntry): Long {
    val conn = (URL(entry.url).openConnection() as HttpURLConnection).apply {
      connectTimeout = 8000
      readTimeout = 8000
      setRequestProperty("User-Agent", entry.userAgent)
      setRequestProperty("Range", "bytes=0-0")
    }
    return try {
      if (conn.responseCode !in 200..299) return -1L
      val cr = conn.getHeaderField("Content-Range") ?: return conn.contentLengthLong
      cr.substringAfterLast('/').toLongOrNull() ?: conn.contentLengthLong
    } catch (_: Exception) {
      -1L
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
