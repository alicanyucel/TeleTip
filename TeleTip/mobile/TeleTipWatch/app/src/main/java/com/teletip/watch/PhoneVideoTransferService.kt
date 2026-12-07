package com.teletip.watch

import android.util.Log
import com.google.android.gms.wearable.ChannelClient
import com.google.android.gms.wearable.Wearable
import com.google.android.gms.wearable.WearableListenerService
import com.google.android.gms.tasks.Tasks
import java.io.BufferedInputStream
import java.io.DataInputStream
import java.io.EOFException
import java.io.File
import java.io.FileOutputStream
import java.util.Locale

class PhoneVideoTransferService : WearableListenerService() {
	override fun onChannelOpened(channel: ChannelClient.Channel) {
		super.onChannelOpened(channel)
		Thread { receiveVideo(channel) }.start()
	}

	private fun receiveVideo(channel: ChannelClient.Channel) {
		val channelClient = Wearable.getChannelClient(this)
		val videoFile = try {
			val input = Tasks.await(channelClient.getInputStream(channel))
			DataInputStream(BufferedInputStream(input)).use { source ->
				val originalName = source.readUTF()
				val totalBytes = source.readLong()
				val extension = originalName.substringAfterLast('.', "mp4")
					.lowercase(Locale.ROOT)
					.filter { it in 'a'..'z' || it in '0'..'9' }
					.ifBlank { "mp4" }
				val directory = File(cacheDir, "received-videos").apply { mkdirs() }
				val destination = File(directory, "phone-video-${System.currentTimeMillis()}.$extension")
				val preferences = getSharedPreferences("video_transfer", MODE_PRIVATE)
				preferences.edit()
					.remove("latestVideoPath")
					.putString("transferState", "receiving")
					.putLong("transferTotalBytes", totalBytes)
					.putLong("transferReceivedBytes", 0L)
					.apply()
				var receivedBytes = 0L
				var lastProgressUpdate = android.os.SystemClock.elapsedRealtime()
				FileOutputStream(destination, false).buffered(TRANSFER_BUFFER_SIZE).use { output ->
					val buffer = ByteArray(TRANSFER_BUFFER_SIZE)
					while (true) {
						val count = source.read(buffer)
						if (count < 0) break
						output.write(buffer, 0, count)
						receivedBytes += count
						val now = android.os.SystemClock.elapsedRealtime()
						if (now - lastProgressUpdate >= PROGRESS_UPDATE_INTERVAL_MS) {
							preferences.edit().putLong("transferReceivedBytes", receivedBytes).apply()
							lastProgressUpdate = now
						}
					}
				}
				if (totalBytes > 0 && receivedBytes != totalBytes) {
					destination.delete()
					throw EOFException("Video eksik aktarıldı ($receivedBytes / $totalBytes bayt).")
				}
				preferences.edit()
					.putLong("transferReceivedBytes", receivedBytes)
					.putString("transferState", "complete")
					.putString("latestVideoPath", destination.absolutePath)
					.apply()
				destination
			}
		} catch (exception: Exception) {
			getSharedPreferences("video_transfer", MODE_PRIVATE).edit()
				.putString("transferState", "failed")
				.apply()
			Log.e(TAG, "Could not receive video from paired phone.", exception)
				try {
					sendAcknowledgement(channel, "failed: ${exception.message ?: exception.javaClass.simpleName}")
				} catch (ackException: Exception) {
					Log.e(TAG, "Could not send transfer failure acknowledgement.", ackException)
				}
			return
		}

		Log.i(TAG, "Video transfer completed: ${videoFile.length()} bytes.")
		try {
			sendAcknowledgement(channel, "complete")
		} catch (exception: Exception) {
			Log.e(TAG, "Could not acknowledge completed video transfer.", exception)
		}
	}

	private fun sendAcknowledgement(channel: ChannelClient.Channel, result: String) {
		val messageClient = Wearable.getMessageClient(this)
		Tasks.await(messageClient.sendMessage(channel.nodeId, ACK_PATH, result.toByteArray(Charsets.UTF_8)))
	}

	private companion object {
		const val TAG = "PhoneVideoTransfer"
		const val ACK_PATH = "/teletip/video/transfer-ack"
		const val TRANSFER_BUFFER_SIZE = 256 * 1024
		const val PROGRESS_UPDATE_INTERVAL_MS = 500L
	}
}
