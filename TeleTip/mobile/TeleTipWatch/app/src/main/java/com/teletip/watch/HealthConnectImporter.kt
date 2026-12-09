package com.teletip.watch

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.BloodGlucoseRecord
import androidx.health.connect.client.records.BloodPressureRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.NutritionRecord
import androidx.health.connect.client.records.OxygenSaturationRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import java.util.UUID
import kotlin.math.roundToInt

data class HealthConnectSnapshot(
	val measurements: List<WatchMeasurement>,
	val overview: String
)

class HealthConnectImporter(context: Context) {
	private val client = HealthConnectClient.getOrCreate(context)

	suspend fun readRecentHealthSnapshot(deviceId: UUID): HealthConnectSnapshot {
		val end = Instant.now()
		val start = end.minus(7, ChronoUnit.DAYS)
		val range = TimeRangeFilter.between(start, end)
		val granted = client.permissionController.getGrantedPermissions()
		val measurements = mutableListOf<WatchMeasurement>()
		val heartRates = readRecords<HeartRateRecord>(range, granted)
		val steps = readRecords<StepsRecord>(range, granted)
		val oxygen = readRecords<OxygenSaturationRecord>(range, granted)
		val bloodPressures = readRecords<BloodPressureRecord>(range, granted)
		val glucoseRecords = readRecords<BloodGlucoseRecord>(range, granted)
		val sleepSessions = readRecords<SleepSessionRecord>(range, granted)
		val nutritionRecords = readRecords<NutritionRecord>(range, granted)

		heartRates.forEach { record ->
			record.samples.forEachIndexed { index, sample ->
				measurements += WatchMeasurement(
					deviceId, WatchHealthType.HEART_RATE, sample.beatsPerMinute.toDouble(), "bpm",
					sample.time, record.metadata.dataOrigin.packageName, "${record.metadata.id}:$index"
				)
			}
		}
		steps.forEach { record ->
			measurements += WatchMeasurement(
				deviceId, WatchHealthType.STEPS, record.count.toDouble(), "count", record.endTime,
				record.metadata.dataOrigin.packageName, record.metadata.id
			)
		}
		oxygen.forEach { record ->
			measurements += WatchMeasurement(
				deviceId, WatchHealthType.OXYGEN_SATURATION, record.percentage.value, "%", record.time,
				record.metadata.dataOrigin.packageName, record.metadata.id
			)
		}
		bloodPressures.forEach { record ->
			val source = record.metadata.dataOrigin.packageName
			measurements += WatchMeasurement(deviceId, WatchHealthType.BLOOD_PRESSURE,
				record.systolic.inMillimetersOfMercury, "mmHg_systolic", record.time, source, "${record.metadata.id}:systolic")
			measurements += WatchMeasurement(deviceId, WatchHealthType.BLOOD_PRESSURE,
				record.diastolic.inMillimetersOfMercury, "mmHg_diastolic", record.time, source, "${record.metadata.id}:diastolic")
		}
		glucoseRecords.forEach { record ->
			measurements += WatchMeasurement(deviceId, WatchHealthType.BLOOD_GLUCOSE,
				record.level.inMilligramsPerDeciliter, "mg/dL", record.time,
				record.metadata.dataOrigin.packageName, record.metadata.id)
		}

		val latestHeartRate = heartRates.flatMap { it.samples }.maxByOrNull { it.time }
		val latestOxygen = oxygen.maxByOrNull { it.time }
		val latestBloodPressure = bloodPressures.maxByOrNull { it.time }
		val latestGlucose = glucoseRecords.maxByOrNull { it.time }
		val todayStart = LocalDate.now().atStartOfDay(ZoneId.systemDefault()).toInstant()
		val todayStepRecords = steps.filter { it.startTime >= todayStart }
		val stepsToday = todayStepRecords.sumOf { it.count }
		val latestSleep = sleepSessions.maxByOrNull { it.endTime }
		val sleepHours = latestSleep?.let { Duration.between(it.startTime, it.endTime).toMinutes() / 60.0 }
		val calories = nutritionRecords.mapNotNull { it.energy?.inKilocalories }.sum()
		val protein = nutritionRecords.mapNotNull { it.protein?.inGrams }.sum()
		val todaySleep = sleepHours?.takeIf { latestSleep?.endTime?.isAfter(end.minus(36, ChronoUnit.HOURS)) == true }
		val energyEstimate = if (todaySleep != null && todayStepRecords.isNotEmpty()) {
			(((todaySleep / 8.0).coerceIn(0.0, 1.0) + (stepsToday / 8000.0).coerceIn(0.0, 1.0)) * 50).roundToInt()
		} else null

		val overview = buildString {
			appendLine("Son 7 gün — Health Connect kayıtları")
			appendLine("Nabız: ${latestHeartRate?.let { "${it.beatsPerMinute.toInt()} bpm" } ?: "veri yok"}")
			appendLine("Adım (bugün): ${if (steps.isNotEmpty()) stepsToday else "veri yok"}")
			appendLine("Oksijen doygunluğu: ${latestOxygen?.let { "${it.percentage.value}%" } ?: "veri yok"}")
			appendLine("Tansiyon: ${latestBloodPressure?.let { "${it.systolic.inMillimetersOfMercury.toInt()}/${it.diastolic.inMillimetersOfMercury.toInt()} mmHg" } ?: "veri yok"}")
			appendLine("Kan şekeri: ${latestGlucose?.let { "${it.level.inMilligramsPerDeciliter} mg/dL" } ?: "veri yok"}")
			appendLine("Son uyku oturumu: ${sleepHours?.let { "%.1f saat".format(it) } ?: "veri yok"}")
			appendLine("Son 7 gün beslenme kayıtları: ${if (nutritionRecords.isNotEmpty()) "%.0f kcal, %.1f g protein".format(calories, protein) else "veri yok"}")
			append("TeleTip enerji tahmini: ${energyEstimate?.let { "$it/100 (uyku + adım; Samsung skoru veya tıbbi/kalp skoru değildir)" } ?: "hesaplanmadı (bugün için uyku ve adım verisi gerekli)"}")
		}
		return HealthConnectSnapshot(measurements.sortedBy { it.measuredAt }, overview)
	}

	private suspend inline fun <reified T : androidx.health.connect.client.records.Record> readRecords(
		timeRangeFilter: TimeRangeFilter,
		grantedPermissions: Set<String>
	): List<T> {
		if (HealthPermission.getReadPermission(T::class) !in grantedPermissions) return emptyList()
		val records = mutableListOf<T>()
		var pageToken: String? = null
		do {
			val response = client.readRecords(
				ReadRecordsRequest(recordType = T::class, timeRangeFilter = timeRangeFilter, pageSize = 500, pageToken = pageToken)
			)
			records += response.records
			pageToken = response.pageToken
		} while (pageToken != null)
		return records
	}

	companion object {
		const val PROVIDER_PACKAGE_NAME = "com.google.android.apps.healthdata"
	}
}
