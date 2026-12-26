package com.adeline.m3progress

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.view.Gravity
import android.widget.FrameLayout
import androidx.core.graphics.ColorUtils
import com.google.android.material.loadingindicator.LoadingIndicator
import com.google.android.material.progressindicator.LinearProgressIndicator
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.views.ExpoView
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.URL
import java.util.concurrent.ConcurrentHashMap

class M3WavyProgressView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val density = context.resources.displayMetrics.density
  private fun dp(v: Float): Int = (v * density).toInt().coerceAtLeast(1)

  private var hasAnimatedInitialProgress = false
  private var lastProgressTarget = -1
  private var lastPlayingState: Boolean? = null
  private var lastIndicatorHex: String? = null

  private val indicator = LinearProgressIndicator(context).apply {
    isIndeterminate = false
    max = 1000
    progress = 0
    setIndicatorColor(Color.WHITE)
    trackColor = Color.argb(56, 255, 255, 255)
    trackThickness = dp(3f)
    trackCornerRadius = dp(2f)
    indicatorTrackGapSize = dp(4f)
    trackStopIndicatorSize = dp(3f)
    setWavelength(dp(20f))
    waveSpeed = dp(24f)
    waveAmplitude = dp(2f)
    layoutParams = FrameLayout.LayoutParams(
      LayoutParams.MATCH_PARENT,
      LayoutParams.WRAP_CONTENT,
      Gravity.CENTER_VERTICAL,
    )
  }

  init {
    clipChildren = false
    clipToPadding = false
    indicator.clipToOutline = false
    addView(indicator)
  }

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    val w = r - l
    val h = b - t
    val ih = indicator.measuredHeight.takeIf { it > 0 } ?: h
    val top = ((h - ih) / 2).coerceAtLeast(0)
    indicator.layout(0, top, w, top + ih)
  }

  fun setProgressValue(value: Double) {
    val clamped = value.coerceIn(0.0, 1.0)
    val target = (clamped * 1000).toInt()
    if (target == lastProgressTarget) return
    lastProgressTarget = target
    val animateInitialProgress = target > 0 && !hasAnimatedInitialProgress
    indicator.setProgressCompat(target, animateInitialProgress)
    if (target > 0) hasAnimatedInitialProgress = true
  }

  fun setPlayingValue(playing: Boolean) {
    if (lastPlayingState == playing) return
    lastPlayingState = playing
    indicator.waveAmplitude = if (playing) dp(2f) else 0
  }

  fun setIndicatorColorValue(hex: String) {
    if (lastIndicatorHex == hex) return
    lastIndicatorHex = hex
    try {
      indicator.setIndicatorColor(Color.parseColor(hex))
    } catch (_: Exception) {
    }
  }
}

class M3LoadingIndicatorView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val density = context.resources.displayMetrics.density
  private fun dp(v: Float): Int = (v * density).toInt().coerceAtLeast(1)

  private val loader = LoadingIndicator(context).apply {
    setIndicatorColor(Color.WHITE)
    setContainerColor(Color.TRANSPARENT)
    indicatorSize = dp(24f)
    layoutParams = FrameLayout.LayoutParams(
      LayoutParams.WRAP_CONTENT,
      LayoutParams.WRAP_CONTENT,
      Gravity.CENTER,
    )
  }

  init {
    addView(loader)
  }

  fun setColorValue(hex: String) {
    try {
      loader.setIndicatorColor(Color.parseColor(hex))
    } catch (_: Exception) {
    }
  }

  fun setSizeValue(sizeDp: Double) {
    loader.indicatorSize = dp(sizeDp.toFloat())
  }
}

class M3WavyProgressModule : Module() {
  private val paletteCache = ConcurrentHashMap<String, Map<String, String>>()

  private fun extractPalette(urlString: String): Map<String, String> {
    paletteCache[urlString]?.let { return it }
    val fallback = mapOf(
      "accent" to "#FFFFFF",
      "onAccent" to "#0A0A0A",
      "tonal" to "rgba(255, 255, 255, 0.10)",
    )
    return try {
      val conn = URL(urlString).openConnection().apply {
        connectTimeout = 4000
        readTimeout = 4000
      }
      val raw = conn.getInputStream().use { BitmapFactory.decodeStream(it) } ?: return fallback
      val bmp = Bitmap.createScaledBitmap(raw, 24, 24, true)
      if (bmp != raw) raw.recycle()

      var bestColor = Color.WHITE
      var bestScore = -1f
      val hsl = FloatArray(3)
      for (y in 0 until bmp.height) {
        for (x in 0 until bmp.width) {
          val px = bmp.getPixel(x, y)
          if (Color.alpha(px) < 180) continue
          ColorUtils.colorToHSL(px, hsl)
          val sat = hsl[1]
          val lum = hsl[2]
          if (lum < 0.12f || lum > 0.92f) continue
          val score = sat * 2.2f + (1f - kotlin.math.abs(lum - 0.55f))
          if (score > bestScore) {
            bestScore = score
            bestColor = px
          }
        }
      }
      bmp.recycle()

      ColorUtils.colorToHSL(bestColor, hsl)
      hsl[1] = hsl[1].coerceIn(0.35f, 0.85f)
      hsl[2] = hsl[2].coerceIn(0.72f, 0.84f)
      val accentInt = ColorUtils.HSLToColor(hsl)
      val accentHex = String.format("#%06X", 0xFFFFFF and accentInt)
      val r = Color.red(accentInt)
      val g = Color.green(accentInt)
      val b = Color.blue(accentInt)
      val result = mapOf(
        "accent" to accentHex,
        "onAccent" to "#0A0A0A",
        "tonal" to "rgba($r, $g, $b, 0.22)",
      )
      if (paletteCache.size > 64) paletteCache.clear()
      paletteCache[urlString] = result
      result
    } catch (_: Exception) {
      fallback
    }
  }

  override fun definition() = ModuleDefinition {
    Name("M3WavyProgress")

    AsyncFunction("getArtworkPalette") Coroutine { url: String ->
      withContext(Dispatchers.IO) {
        extractPalette(url)
      }
    }

    View(M3WavyProgressView::class) {
      Prop("progress") { view: M3WavyProgressView, value: Double ->
        view.setProgressValue(value)
      }
      Prop("playing") { view: M3WavyProgressView, playing: Boolean ->
        view.setPlayingValue(playing)
      }
      Prop("indicatorColor") { view: M3WavyProgressView, hex: String ->
        view.setIndicatorColorValue(hex)
      }
    }

    View(M3LoadingIndicatorView::class) {
      Prop("color") { view: M3LoadingIndicatorView, hex: String ->
        view.setColorValue(hex)
      }
      Prop("size") { view: M3LoadingIndicatorView, sizeDp: Double ->
        view.setSizeValue(sizeDp)
      }
    }
  }
}
