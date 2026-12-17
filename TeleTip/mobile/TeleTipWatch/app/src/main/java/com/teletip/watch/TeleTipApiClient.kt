package com.teletip.watch

import java.net.HttpURLConnection
import java.net.URL
import java.time.format.DateTimeFormatter
import java.time.ZoneOffset
import java.util.UUID
import org.json.JSONObject

class ApiException(val httpStatus: Int, message: String) : Exception(message)

data class ApiSession(val accessToken: String, val userId: UUID, val displayName: String, val role: String)

/** TeleTip WebAPI için küçük REST istemcisi; çağrılar arka plan iş parçacığında yapılmalıdır. */
class TeleTipApiClient(baseUrl: String, private val accessToken: String? = null) {
	private val baseUrl = baseUrl.trim().trimEnd('/')

	fun login(tenantSlug: String?, email: String, password: String): ApiSession {
		val body = JSONObject().put("email", email).put("password", password)
		if (!tenantSlug.isNullOrBlank()) body.put("tenantSlug", tenantSlug)
		val json = JSONObject(send("POST", "/api/auth/login", body))
		return ApiSession(
			json.getString("accessToken"),
			UUID.fromString(json.getString("userId")),
			"${json.optString("firstName")} ${json.optString("lastName")}".trim(),
			json.optString("role")
		)
	}

	/** Cihaz zaten kayıtlıysa (409) başarılı sayılır. */
	fun registerWatch(patientId: UUID, deviceId: UUID, name: String): Boolean {
		val body = JSONObject()
			.put("patientId", patientId.toString())
			.put("name", name)
			.put("serialNumber", deviceId.toString())
			.put("type", SMART_WATCH)
			.put("deviceId", deviceId.toString())
		return try {
			send("POST", "/api/iot/devices", body)
			true
		} catch (exception: ApiException) {
			if (exception.httpStatus == 409) false else throw exception
		}
	}

	fun postMeasurement(deviceId: UUID, measurement: WatchMeasurement) {
		val body = JSONObject()
			.put("type", measurement.type.ordinal)
			.put("value", measurement.value)
			.put("unit", measurement.unit)
			.put("measuredAt", DateTimeFormatter.ISO_INSTANT.format(measurement.measuredAt.atOffset(ZoneOffset.UTC)))
		send("POST", "/api/iot/devices/$deviceId/measurements", body)
	}

	private fun send(method: String, path: String, body: JSONObject?): String {
		val connection = URL(baseUrl + path).openConnection() as HttpURLConnection
		try {
			connection.requestMethod = method
			connection.connectTimeout = 10_000
			connection.readTimeout = 15_000
			connection.setRequestProperty("Accept", "application/json")
			connection.setRequestProperty("Cache-Control", "no-store")
			accessToken?.let { connection.setRequestProperty("Authorization", "Bearer $it") }
			if (body != null) {
				connection.doOutput = true
				connection.setRequestProperty("Content-Type", "application/json")
				connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
			}
			val status = connection.responseCode
			val stream = if (status in 200..299) connection.inputStream else connection.errorStream
			val text = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
			if (status !in 200..299) throw ApiException(status, describeError(status, text))
			return text
		} finally {
			connection.disconnect()
		}
	}

	private fun describeError(status: Int, text: String): String = when (status) {
		401 -> "Giriş bilgileri geçersiz veya oturum süresi doldu (401)."
		402 -> "Plan kotası doldu (402)."
		403 -> "Bu işlem için yetkiniz yok (403)."
		404 -> "Kayıt bulunamadı (404)."
		409 -> "Kayıt zaten var (409)."
		else -> runCatching { JSONObject(text).optString("title").ifBlank { null } }.getOrNull()
			?: "Sunucu hatası (HTTP $status)."
	}

	private companion object {
		const val SMART_WATCH = 0
	}
}
