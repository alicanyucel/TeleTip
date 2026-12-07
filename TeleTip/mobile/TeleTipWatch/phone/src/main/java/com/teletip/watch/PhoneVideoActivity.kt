package com.teletip.watch

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.AssetFileDescriptor
import android.database.Cursor
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.wear.remote.interactions.RemoteActivityHelper
import com.google.android.gms.wearable.MessageClient
import com.google.android.gms.wearable.Wearable
import com.google.android.gms.tasks.Tasks
import java.io.BufferedOutputStream
import java.io.DataOutputStream
import java.io.IOException
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

class PhoneVideoActivity : ComponentActivity() {
	private lateinit var status: TextView
	private lateinit var transferProgress: ProgressBar
	private lateinit var pickVideoLauncher: ActivityResultLauncher<Intent>
	private lateinit var permissionLauncher: ActivityResultLauncher<Array<String>>
	private var pendingVideoUri: Uri? = null
	private val transferExecutor = Executors.newSingleThreadExecutor()

	override fun onCreate(savedInstanceState: Bundle?) {
		super.onCreate(savedInstanceState)

		permissionLauncher = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { results ->
			val uri = pendingVideoUri
			pendingVideoUri = null
			if (uri != null && results.values.all { it }) {
				sendVideoToWatch(uri)
			} else if (uri != null) {
				status.text = "Saat bağlantısı için Bluetooth izni gerekli. Ayarlardan izni verip tekrar deneyin."
			}
		}
		pickVideoLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
			val uri = result.data?.data
			if (result.resultCode != RESULT_OK || uri == null) {
				status.text = "Video seçilmedi."
			} else {
				ensureBluetoothPermissionsAndSend(uri)
			}
		}

		val layout = LinearLayout(this).apply {
			orientation = LinearLayout.VERTICAL
			gravity = Gravity.CENTER
			val padding = (24 * resources.displayMetrics.density).toInt()
			setPadding(padding, padding, padding, padding)
		}
		layout.addView(TextView(this).apply {
			text = "Telefondaki videoyu saate aktar"
			textSize = 22f
			gravity = Gravity.CENTER
		}, LinearLayout.LayoutParams(
			ViewGroup.LayoutParams.MATCH_PARENT,
			ViewGroup.LayoutParams.WRAP_CONTENT
		))
		status = TextView(this).apply {
			text = "Telefon ve saatin Bluetooth üzerinden bağlı olduğundan emin olun."
			textSize = 16f
			gravity = Gravity.CENTER
		}
		layout.addView(status, LinearLayout.LayoutParams(
			ViewGroup.LayoutParams.MATCH_PARENT,
			ViewGroup.LayoutParams.WRAP_CONTENT
		).apply { topMargin = (16 * resources.displayMetrics.density).toInt() })
		transferProgress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
			max = 100
			visibility = android.view.View.GONE
		}
		layout.addView(transferProgress, LinearLayout.LayoutParams(
			ViewGroup.LayoutParams.MATCH_PARENT,
			(8 * resources.displayMetrics.density).toInt()
		).apply { topMargin = (12 * resources.displayMetrics.density).toInt() })
		layout.addView(Button(this).apply {
			text = "Telefondan video seç"
			setOnClickListener {
				val pickerIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
					type = "video/*"
					addCategory(Intent.CATEGORY_OPENABLE)
				}
				try {
					pickVideoLauncher.launch(Intent.createChooser(pickerIntent, "Gönderilecek videoyu seçin"))
				} catch (exception: android.content.ActivityNotFoundException) {
					status.text = "Telefonda video seçici bulunamadı. Dosyalar uygulamasını yükleyin."
				}
			}
		}, LinearLayout.LayoutParams(
			ViewGroup.LayoutParams.MATCH_PARENT,
			ViewGroup.LayoutParams.WRAP_CONTENT
		).apply { topMargin = (16 * resources.displayMetrics.density).toInt() })
		setContentView(layout)
	}

	private fun ensureBluetoothPermissionsAndSend(uri: Uri) {
		val requiredPermissions = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
			arrayOf(Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_SCAN)
		} else {
			arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
		}
		val missingPermissions = requiredPermissions.filter {
			checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED
		}
		if (missingPermissions.isEmpty()) {
			sendVideoToWatch(uri)
		} else {
			pendingVideoUri = uri
			permissionLauncher.launch(missingPermissions.toTypedArray())
		}
	}

	private fun sendVideoToWatch(uri: Uri) {
		status.text = "Video aktarımı hazırlanıyor..."
		transferProgress.visibility = android.view.View.VISIBLE
		transferProgress.isIndeterminate = true
		transferExecutor.execute {
			try {
				val nodes = Tasks.await(Wearable.getNodeClient(this).connectedNodes)
				val watch = nodes.firstOrNull()
					?: throw IllegalStateException("Bağlı Wear OS saati bulunamadı.")
				val displayName = getDisplayName(uri)
				val totalBytes = getFileSize(uri)
				runOnUiThread {
					transferProgress.isIndeterminate = totalBytes <= 0
					transferProgress.progress = 0
					status.text = if (totalBytes > 0) "Saate aktarılıyor: %0" else "Video saate aktarılıyor..."
				}
				val channelClient = Wearable.getChannelClient(this)
				val messageClient = Wearable.getMessageClient(this)
				val acknowledgement = AtomicReference<String?>(null)
				val acknowledgementReceived = CountDownLatch(1)
				val acknowledgementListener = MessageClient.OnMessageReceivedListener { event ->
					if (event.sourceNodeId == watch.id && event.path == ACK_PATH) {
						acknowledgement.set(String(event.data, Charsets.UTF_8))
						acknowledgementReceived.countDown()
					}
				}
				Tasks.await(messageClient.addListener(acknowledgementListener))
				var channel: com.google.android.gms.wearable.ChannelClient.Channel? = null
				try {
					channel = Tasks.await(channelClient.openChannel(watch.id, CHANNEL_PATH))
					val output = Tasks.await(channelClient.getOutputStream(channel))
					DataOutputStream(BufferedOutputStream(output, TRANSFER_BUFFER_SIZE)).use { destination ->
						destination.writeUTF(displayName)
						destination.writeLong(totalBytes)
						contentResolver.openInputStream(uri)?.use { source ->
								val buffer = ByteArray(TRANSFER_BUFFER_SIZE)
								var transferredBytes = 0L
								var lastUiUpdate = android.os.SystemClock.elapsedRealtime()
								while (true) {
									val count = source.read(buffer)
									if (count < 0) break
									destination.write(buffer, 0, count)
									transferredBytes += count
									val now = android.os.SystemClock.elapsedRealtime()
									if (now - lastUiUpdate >= UI_UPDATE_INTERVAL_MS) {
										lastUiUpdate = now
										runOnUiThread {
											if (totalBytes > 0) {
												val percent = ((transferredBytes * 100L) / totalBytes).toInt().coerceIn(0, 100)
												transferProgress.isIndeterminate = false
												transferProgress.progress = percent
												status.text = "Saate aktarılıyor: %$percent"
											} else {
												status.text = "Aktarılan: ${formatBytes(transferredBytes)}"
											}
										}
									}
								}
								if (totalBytes > 0 && transferredBytes != totalBytes) {
									throw java.io.EOFException("Video eksik okundu ($transferredBytes / $totalBytes bayt).")
														}
															destination.flush()
													} ?: throw IllegalStateException("Seçilen video okunamadı.")
												}
									if (!acknowledgementReceived.await(60, TimeUnit.SECONDS)) {
										throw IOException("Saatten aktarım onayı 60 saniye içinde gelmedi.")
									}
									val result = acknowledgement.get()
									if (result != "complete") {
										throw IOException("Saat videoyu alamadı: ${result ?: "onay boş"}")
									}
								} finally {
									channel?.let { Tasks.await(channelClient.close(it)) }
									Tasks.await(messageClient.removeListener(acknowledgementListener))
								}
								val playIntent = Intent(Intent.ACTION_MAIN)
					.addCategory(Intent.CATEGORY_LAUNCHER)
					.setClassName("com.teletip.watch", "com.teletip.watch.MainActivity")
					.setAction(ACTION_PLAY_LATEST_PHONE_VIDEO)
				RemoteActivityHelper(this, mainExecutor)
					.startRemoteActivity(playIntent, watch.id)
					.get(15, java.util.concurrent.TimeUnit.SECONDS)
				runOnUiThread {
					transferProgress.isIndeterminate = false
					transferProgress.progress = 100
					status.text = "Aktarım tamamlandı; video saatte açılıyor."
				}
			} catch (exception: Exception) {
				runOnUiThread {
					transferProgress.visibility = android.view.View.GONE
					status.text = "Aktarım başarısız: ${exception.cause?.message ?: exception.message ?: exception.javaClass.simpleName}"
				}
			}
		}
	}

	private fun formatBytes(byteCount: Long): String = when {
		byteCount >= 1024L * 1024L -> "%.1f MB".format(byteCount / (1024.0 * 1024.0))
		byteCount >= 1024L -> "%.1f KB".format(byteCount / 1024.0)
		else -> "$byteCount bayt"
	}

	private fun getFileSize(uri: Uri): Long {
		var cursor: Cursor? = null
		try {
			cursor = contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)
			val sizeColumn = cursor?.getColumnIndex(OpenableColumns.SIZE) ?: -1
			if (sizeColumn >= 0 && cursor?.moveToFirst() == true && !cursor.isNull(sizeColumn)) {
				return cursor.getLong(sizeColumn)
			}
		} finally {
			cursor?.close()
		}
		return try {
			contentResolver.openAssetFileDescriptor(uri, "r")?.use(AssetFileDescriptor::getLength) ?: -1L
		} catch (_: Exception) {
			-1L
		}
	}

	private fun getDisplayName(uri: Uri): String {
		var cursor: Cursor? = null
		try {
			cursor = contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
			val nameColumn = cursor?.getColumnIndex(OpenableColumns.DISPLAY_NAME) ?: -1
			if (nameColumn >= 0 && cursor?.moveToFirst() == true) {
				return cursor.getString(nameColumn)
			}
		} finally {
			cursor?.close()
		}
		return "video.mp4"
	}

	override fun onDestroy() {
		transferExecutor.shutdown()
		super.onDestroy()
	}

	private companion object {
		const val CHANNEL_PATH = "/teletip/video/transfer"
		const val ACK_PATH = "/teletip/video/transfer-ack"
		const val ACTION_PLAY_LATEST_PHONE_VIDEO = "com.teletip.watch.action.PLAY_LATEST_PHONE_VIDEO"
		const val TRANSFER_BUFFER_SIZE = 256 * 1024
		const val UI_UPDATE_INTERVAL_MS = 250L
	}
}
