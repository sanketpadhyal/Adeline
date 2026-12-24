package com.adeline.streamproxy

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

private data class StreamEntry(
  val url: String,
  val userAgent: String,
  val contentLength: Long,
  val mimeType: String,
)

class StreamProxyModule : Module() {
  private val streams = ConcurrentHashMap<String, StreamEntry>()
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

    Function("registerStream") { url: String, userAgent: String, contentLength: Double, mimeType: String ->
      ensureServer()
      if (streams.size > 32) {
        val oldest = streams.keys.firstOrNull()
        if (oldest != null) streams.remove(oldest)
      }
      val id = UUID.randomUUID().toString()
      val cleanMime = mimeType.substringBefore(';').ifBlank { "audio/mp4" }
      streams[id] = StreamEntry(url, userAgent, contentLength.toLong(), cleanMime)
      "http://127.0.0.1:$serverPort/stream/$id"
    }

    OnDestroy {
      try {
        serverSocket?.close()
      } catch (_: Exception) {
      }
      serverSocket = null
    }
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

  private fun fetchChunkBytes(
    cacheKey: String,
    entry: StreamEntry,
    pos: Long,
    chunkEnd: Long,
  ): ByteArray? {
    synchronized(chunkLock) {
      chunkCache[cacheKey]?.let { return it }
    }
    val conn = (URL(entry.url).openConnection() as HttpURLConnection).apply {
      connectTimeout = 8000
      readTimeout = 12000
      setRequestProperty("User-Agent", entry.userAgent)
      setRequestProperty("Range", "bytes=$pos-$chunkEnd")
    }
    return try {
      if (conn.responseCode !in 200..299) null
      else conn.inputStream.use { it.readBytes() }.also { bytes ->
        if (bytes.isNotEmpty()) {
          synchronized(chunkLock) {
            chunkCache[cacheKey] = bytes
          }
        }
      }
    } catch (_: Exception) {
      null
    } finally {
      conn.disconnect()
    }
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
