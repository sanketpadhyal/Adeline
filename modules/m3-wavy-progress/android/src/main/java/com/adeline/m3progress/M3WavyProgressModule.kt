package com.adeline.m3progress

import android.content.Context
import android.graphics.Color
import android.view.Gravity
import android.widget.FrameLayout
import com.google.android.material.loadingindicator.LoadingIndicator
import com.google.android.material.progressindicator.LinearProgressIndicator
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.views.ExpoView

class M3WavyProgressView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val density = context.resources.displayMetrics.density
  private fun dp(v: Float): Int = (v * density).toInt().coerceAtLeast(1)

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
    addView(indicator)
  }

  fun setProgressValue(value: Double) {
    val clamped = value.coerceIn(0.0, 1.0)
    val target = (clamped * 1000).toInt()
    indicator.setProgressCompat(target, true)
  }

  fun setPlayingValue(playing: Boolean) {
    indicator.waveAmplitude = if (playing) dp(2f) else 0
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
  override fun definition() = ModuleDefinition {
    Name("M3WavyProgress")

    View(M3WavyProgressView::class) {
      Prop("progress") { view: M3WavyProgressView, value: Double ->
        view.setProgressValue(value)
      }
      Prop("playing") { view: M3WavyProgressView, playing: Boolean ->
        view.setPlayingValue(playing)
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
