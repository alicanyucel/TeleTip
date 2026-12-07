package com.teletip.watch

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.media.MediaRecorder
import android.os.Build
import android.os.SystemClock
import java.io.File

internal object SampleVideoGenerator {
	private const val VIDEO_WIDTH = 320
	private const val VIDEO_HEIGHT = 320
	private const val FRAME_RATE = 15
	private const val DURATION_MS = 12_000L
	private const val FRAME_INTERVAL_MS = 1_000L / FRAME_RATE

	fun create(context: Context): File {
		val outputFile = File(context.cacheDir, "teletip-turkish-slow-v2.mp4")
		if (outputFile.isFile && outputFile.length() > 0) return outputFile

		val recorder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
			MediaRecorder(context)
		} else {
			@Suppress("DEPRECATION")
			MediaRecorder()
		}
		var recordingStarted = false
		var inputSurface: android.view.Surface? = null
		try {
			recorder.apply {
				setVideoSource(MediaRecorder.VideoSource.SURFACE)
				setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
				setVideoEncoder(MediaRecorder.VideoEncoder.H264)
				setVideoSize(VIDEO_WIDTH, VIDEO_HEIGHT)
				setVideoFrameRate(FRAME_RATE)
				setVideoEncodingBitRate(600_000)
				setOutputFile(outputFile.absolutePath)
				prepare()
			}
			val surface = recorder.surface
			inputSurface = surface
			recorder.start()
			recordingStarted = true
			drawSampleFrames(surface)
			recorder.stop()
			recordingStarted = false
			if (!outputFile.isFile || outputFile.length() == 0L) {
				throw IllegalStateException("Örnek video dosyası oluşturulamadı.")
			}
			return outputFile
		} catch (exception: Exception) {
			outputFile.delete()
			throw IllegalStateException("Örnek video oluşturulamadı: ${exception.message ?: exception.javaClass.simpleName}", exception)
		} finally {
			if (recordingStarted) {
				runCatching { recorder.stop() }
			}
			inputSurface?.release()
			recorder.release()
		}
	}

	private fun drawSampleFrames(surface: android.view.Surface) {
		val skyPaint = Paint(Paint.ANTI_ALIAS_FLAG)
		val sunPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(255, 205, 145) }
		val farHillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(75, 75, 119) }
		val nearHillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(31, 48, 77) }
		val waterPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(30, 58, 84) }
		val reflectionPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(95, 255, 198, 139); strokeWidth = 2f }
		val starPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(190, 255, 239, 211) }
		val titlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
			color = Color.WHITE
			textSize = 18f
			textAlign = Paint.Align.CENTER
			typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD)
			setShadowLayer(5f, 0f, 2f, Color.BLACK)
		}
		val captionPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
			color = Color.rgb(255, 240, 223)
			textSize = 14f
			textAlign = Paint.Align.CENTER
			setShadowLayer(4f, 0f, 2f, Color.BLACK)
		}
		val start = SystemClock.elapsedRealtime()
		while (SystemClock.elapsedRealtime() - start < DURATION_MS) {
			val frameStartedAt = SystemClock.elapsedRealtime()
			val progress = ((frameStartedAt - start).toFloat() / DURATION_MS).coerceIn(0f, 1f)
			val canvas: Canvas = surface.lockCanvas(null)
			try {
				val horizon = 150f + 5f * kotlin.math.sin(progress * Math.PI * 2).toFloat()
				skyPaint.shader = android.graphics.LinearGradient(
					0f, 0f, 0f, horizon + 28f,
					intArrayOf(Color.rgb(25, 32, 70), Color.rgb(132, 76, 105), Color.rgb(238, 151, 110)),
					null,
					android.graphics.Shader.TileMode.CLAMP
				)
				canvas.drawRect(0f, 0f, VIDEO_WIDTH.toFloat(), VIDEO_HEIGHT.toFloat(), skyPaint)
				for (index in 0 until 18) {
					val x = (index * 73 % VIDEO_WIDTH).toFloat()
					val y = (index * 47 % 118 + 10).toFloat()
					canvas.drawCircle(x, y, if (index % 4 == 0) 1.5f else 1f, starPaint)
				}
				val sunX = VIDEO_WIDTH * (0.34f + 0.32f * progress)
				val sunY = horizon - 13f + progress * 18f
				canvas.drawCircle(sunX, sunY, 23f, sunPaint)

				val farHills = android.graphics.Path().apply {
					moveTo(0f, horizon + 10f)
					lineTo(0f, horizon - 16f)
					lineTo(68f, horizon - 59f)
					lineTo(125f, horizon - 8f)
					lineTo(202f, horizon - 52f)
					lineTo(277f, horizon - 4f)
					lineTo(VIDEO_WIDTH.toFloat(), horizon - 29f)
					lineTo(VIDEO_WIDTH.toFloat(), VIDEO_HEIGHT.toFloat())
					lineTo(0f, VIDEO_HEIGHT.toFloat())
					close()
				}
				canvas.drawPath(farHills, farHillPaint)
				canvas.drawRect(0f, horizon + 8f, VIDEO_WIDTH.toFloat(), VIDEO_HEIGHT.toFloat(), waterPaint)
				for (index in 0 until 12) {
					val y = horizon + 24f + index * 10f
					val halfWidth = (7f + index * 3f) * (1f - progress * 0.12f)
					canvas.drawLine(sunX - halfWidth, y, sunX + halfWidth, y, reflectionPaint)
				}
				val nearHills = android.graphics.Path().apply {
					moveTo(0f, horizon + 52f)
					lineTo(54f, horizon + 21f)
					lineTo(112f, horizon + 48f)
					lineTo(180f, horizon + 17f)
					lineTo(244f, horizon + 54f)
					lineTo(VIDEO_WIDTH.toFloat(), horizon + 25f)
					lineTo(VIDEO_WIDTH.toFloat(), VIDEO_HEIGHT.toFloat())
					lineTo(0f, VIDEO_HEIGHT.toFloat())
					close()
				}
				canvas.drawPath(nearHills, nearHillPaint)
				canvas.drawText("Yavaşla, bu an senin.", VIDEO_WIDTH / 2f, 247f, titlePaint)
				canvas.drawText("Güzel şeyler kalbe sessizce gelir.", VIDEO_WIDTH / 2f, 273f, captionPaint)
			} finally {
				surface.unlockCanvasAndPost(canvas)
			}
			val remaining = FRAME_INTERVAL_MS - (SystemClock.elapsedRealtime() - frameStartedAt)
			if (remaining > 0) Thread.sleep(remaining)
		}
	}
}
