package com.teletip.watch

import android.content.Context
import android.util.Base64
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

internal data class OfflineEmergencyRelayPacket(
	val id: String,
	val expiresAtEpochMs: Long,
	val remainingHops: Int,
	val ciphertextBase64: String
) {
	fun toJson(): String = JSONObject()
		.put("id", id)
		.put("expiresAtEpochMs", expiresAtEpochMs)
		.put("remainingHops", remainingHops)
		.put("ciphertextBase64", ciphertextBase64)
		.toString()

	companion object {
		fun fromJson(json: String): OfflineEmergencyRelayPacket {
			val value = JSONObject(json)
			return OfflineEmergencyRelayPacket(
				value.getString("id"),
				value.getLong("expiresAtEpochMs"),
				value.getInt("remainingHops"),
				value.getString("ciphertextBase64")
			)
		}
	}
}

internal class OfflineEmergencyRelayStore(context: Context) {
	private val preferences by lazy {
		val masterKey = MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
		EncryptedSharedPreferences.create(
			context,
			"teletip-offline-emergency-relay",
			masterKey,
			EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
			EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
		)
	}

	@Synchronized
	fun enqueueToken(token: String): Boolean {
		if (token.length != 43 || token.any { it !in 'A'..'Z' && it !in 'a'..'z' && it !in '0'..'9' && it != '-' && it != '_' }) return false
		val now = System.currentTimeMillis()
		val packet = OfflineEmergencyRelayPacket(
			UUID.randomUUID().toString(),
			now + PACKET_TTL_MS,
			MAX_HOPS,
			android.util.Base64.encodeToString(token.toByteArray(Charsets.UTF_8), android.util.Base64.NO_WRAP),
		)
		return addIfNew(packet)
	}

	@Synchronized
	fun enqueueCiphertext(ciphertextBase64: String): Boolean {
		val decoded = try {
			Base64.decode(ciphertextBase64, Base64.NO_WRAP)
		} catch (_: IllegalArgumentException) {
			return false
		}
		if (decoded.isEmpty() || decoded.size > MAX_CIPHERTEXT_BYTES) return false

		val now = System.currentTimeMillis()
		val packet = OfflineEmergencyRelayPacket(
			UUID.randomUUID().toString(),
			now + PACKET_TTL_MS,
			MAX_HOPS,
			ciphertextBase64,
		)
		return addIfNew(packet)
	}

	@Synchronized
	fun acceptFromPeer(json: String): Boolean {
		val packet = try {
			OfflineEmergencyRelayPacket.fromJson(json)
		} catch (_: Exception) {
			return false
		}
		if (!isValid(packet) || packet.remainingHops <= 0) return false
		return addIfNew(packet.copy(remainingHops = packet.remainingHops - 1))
	}

	@Synchronized
	fun nextForPeer(): String? = readPackets()
		.firstOrNull { isValid(it) && it.remainingHops > 0 }
		?.toJson()

	@Synchronized
	fun removePacket(packetId: String) {
		writePackets(readPackets().filterNot { it.id == packetId })
	}

	@Synchronized
	fun firstPacketId(): String? = readPackets().firstOrNull { isValid(it) }?.id

	@Synchronized
	fun decodeToken(packet: OfflineEmergencyRelayPacket): String? = try {
		val token = String(android.util.Base64.decode(packet.ciphertextBase64, android.util.Base64.NO_WRAP), Charsets.UTF_8)
		if (token.length == 43 && token.all { it in 'A'..'Z' || it in 'a'..'z' || it in '0'..'9' || it == '-' || it == '_' }) token else null
	} catch (_: Exception) { null }

	@Synchronized
	private fun addIfNew(packet: OfflineEmergencyRelayPacket): Boolean {
		val current = readPackets().filter { isValid(it) }
		if (current.any { it.id == packet.id }) return false
		val updated = (current + packet).takeLast(MAX_QUEUED_PACKETS)
		writePackets(updated)
		return true
	}

	private fun isValid(packet: OfflineEmergencyRelayPacket): Boolean {
		if (packet.expiresAtEpochMs <= System.currentTimeMillis()) return false
		if (packet.expiresAtEpochMs > System.currentTimeMillis() + PACKET_TTL_MS) return false
		if (packet.remainingHops !in 0..MAX_HOPS) return false
		return try {
			val bytes = Base64.decode(packet.ciphertextBase64, Base64.NO_WRAP)
			bytes.isNotEmpty() && bytes.size <= MAX_CIPHERTEXT_BYTES
		} catch (_: IllegalArgumentException) {
			false
		}
	}

	private fun readPackets(): List<OfflineEmergencyRelayPacket> {
		val json = preferences.getString(PACKETS_KEY, null) ?: return emptyList()
		return try {
			val array = JSONArray(json)
			(0 until array.length()).mapNotNull { index ->
				runCatching { OfflineEmergencyRelayPacket.fromJson(array.getString(index)) }.getOrNull()
			}
		} catch (_: Exception) {
			emptyList()
		}
	}

	private fun writePackets(packets: List<OfflineEmergencyRelayPacket>) {
		val array = JSONArray()
		packets.forEach { array.put(it.toJson()) }
		check(preferences.edit().putString(PACKETS_KEY, array.toString()).commit()) {
			"Offline relay queue could not be persisted."
		}
	}

	companion object {
		const val PACKET_TTL_MS = 5 * 60 * 1000L
		const val MAX_CIPHERTEXT_BYTES = 384
		const val MAX_HOPS = 4
		private const val MAX_QUEUED_PACKETS = 20
		private const val PACKETS_KEY = "queued-encrypted-packets"
	}
}
