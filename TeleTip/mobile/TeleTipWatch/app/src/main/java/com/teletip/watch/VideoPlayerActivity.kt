package com.teletip.watch

import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView

class VideoPlayerActivity : ComponentActivity() {
	private lateinit var playerView: PlayerView
	private lateinit var playbackStatus: TextView
	private var player: ExoPlayer? = null

	override fun onCreate(savedInstanceState: Bundle?) {
		super.onCreate(savedInstanceState)

		val videoUri = intent.data
		if (videoUri == null) {
			finish()
			return
		}

		val layout = LinearLayout(this).apply {
			orientation = LinearLayout.VERTICAL
			gravity = Gravity.CENTER
			setBackgroundColor(Color.BLACK)
			val sidePadding = if (resources.configuration.isScreenRound) 16 else 8
			setPadding(dp(sidePadding), dp(8), dp(sidePadding), dp(8))
		}
		playbackStatus = TextView(this).apply {
			text = "Video yükleniyor..."
			setTextColor(Color.WHITE)
			textSize = 12f
			gravity = Gravity.CENTER
		}
		layout.addView(playbackStatus, LinearLayout.LayoutParams(
			ViewGroup.LayoutParams.MATCH_PARENT,
			ViewGroup.LayoutParams.WRAP_CONTENT
		))

		playerView = PlayerView(this).apply {
			useController = true
			resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FIT
			setShowBuffering(PlayerView.SHOW_BUFFERING_WHEN_PLAYING)
		}
		layout.addView(playerView, LinearLayout.LayoutParams(
			ViewGroup.LayoutParams.MATCH_PARENT,
			0,
			1f
		))

		layout.addView(Button(this).apply {
			text = "Geri dön"
			setAllCaps(false)
			backgroundTintList = android.content.res.ColorStateList.valueOf(Color.BLACK)
			setTextColor(Color.WHITE)
			setTypeface(typeface, android.graphics.Typeface.BOLD)
			setOnClickListener { finish() }
		}, LinearLayout.LayoutParams(
			ViewGroup.LayoutParams.MATCH_PARENT,
			ViewGroup.LayoutParams.WRAP_CONTENT
		))

		setContentView(layout)
	}

	override fun onStart() {
		super.onStart()
		val videoUri = intent.data ?: return
		player = ExoPlayer.Builder(this).build().also { exoPlayer ->
			playerView.player = exoPlayer
			exoPlayer.addListener(object : Player.Listener {
				override fun onPlaybackStateChanged(playbackState: Int) {
					playbackStatus.text = when (playbackState) {
						Player.STATE_BUFFERING -> "Video yükleniyor..."
						Player.STATE_READY -> "Oynatılıyor"
						Player.STATE_ENDED -> "Video sona erdi"
						else -> "Oynatmaya hazır"
					}
				}

				override fun onPlayerError(error: androidx.media3.common.PlaybackException) {
					playbackStatus.text = "Biçim veya codec desteklenmiyor: ${error.errorCodeName}"
				}
			})
			exoPlayer.setMediaItem(MediaItem.fromUri(videoUri))
			exoPlayer.prepare()
			exoPlayer.playWhenReady = true
		}
	}

	override fun onStop() {
		playerView.player = null
		player?.release()
		player = null
		super.onStop()
	}

	private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()
}
