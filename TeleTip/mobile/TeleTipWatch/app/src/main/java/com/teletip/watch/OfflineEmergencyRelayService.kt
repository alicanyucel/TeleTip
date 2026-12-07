package com.teletip.watch

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattServer
import android.bluetooth.BluetoothGattServerCallback
import android.bluetooth.BluetoothGattService
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.bluetooth.le.BluetoothLeAdvertiser
import android.bluetooth.le.BluetoothLeScanner
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Intent
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.IBinder
import android.os.ParcelUuid
import androidx.core.app.NotificationCompat
import java.nio.charset.StandardCharsets
import java.util.UUID
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class OfflineEmergencyRelayService : Service() {
	private val store by lazy { OfflineEmergencyRelayStore(applicationContext) }
	private var gattServer: BluetoothGattServer? = null
	private var advertiser: BluetoothLeAdvertiser? = null
	private var scanner: BluetoothLeScanner? = null
	private var connectedGatt: BluetoothGatt? = null
	private var writeCharacteristic: BluetoothGattCharacteristic? = null
	private var readCharacteristic: BluetoothGattCharacteristic? = null
	private var isScanning = false
	private var uplinkApiUrl: String? = null
	@Volatile private var uplinkActive = false

	override fun onBind(intent: Intent?): IBinder? = null

	override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
		if (intent?.action == ACTION_STOP) {
			stopRelay()
			return START_NOT_STICKY
		}
		if (intent?.action != ACTION_START) return START_NOT_STICKY

		uplinkApiUrl = intent.getStringExtra(EXTRA_API_URL)?.trimEnd('/')
		startForeground(NOTIFICATION_ID, createNotification("Bluetooth aktarımı hazırlanıyor"))
		if (!hasBluetoothPermissions()) {
			stopRelay("Bluetooth izinleri verilmedi.")
			return START_NOT_STICKY
		}
		val manager = getSystemService(BluetoothManager::class.java)
		val adapter = manager?.adapter
		if (adapter == null || !adapter.isEnabled) {
			stopRelay("Bluetooth kapalı veya bu cihazda desteklenmiyor.")
			return START_NOT_STICKY
		}
		scanner = adapter.bluetoothLeScanner
		advertiser = adapter.bluetoothLeAdvertiser
		if (scanner == null || advertiser == null) {
			stopRelay("Bu cihaz Bluetooth LE tarama veya yayınlamayı desteklemiyor.")
			return START_NOT_STICKY
		}

		startGattServer(manager)
		startAdvertising()
		startScanning()
		startUplinkLoop()
		updateNotification("Şifreli paketler yakındaki TeleTip cihazlarına aktarılıyor")
		return START_NOT_STICKY
	}

	private fun startGattServer(manager: BluetoothManager) {
		val service = BluetoothGattService(SERVICE_UUID, BluetoothGattService.SERVICE_TYPE_PRIMARY)
		readCharacteristic = BluetoothGattCharacteristic(
			READ_CHARACTERISTIC_UUID,
			BluetoothGattCharacteristic.PROPERTY_READ,
			BluetoothGattCharacteristic.PERMISSION_READ
		)
		writeCharacteristic = BluetoothGattCharacteristic(
			WRITE_CHARACTERISTIC_UUID,
			BluetoothGattCharacteristic.PROPERTY_WRITE,
			BluetoothGattCharacteristic.PERMISSION_WRITE
		)
		service.addCharacteristic(readCharacteristic)
		service.addCharacteristic(writeCharacteristic)
		gattServer = manager.openGattServer(this, serverCallback)
			?: run {
				stopRelay("Bluetooth GATT sunucusu başlatılamadı.")
				return
			}
		if (gattServer?.addService(service) != true) {
			stopRelay("Bluetooth GATT hizmeti kaydedilemedi.")
		}
	}

	private fun startAdvertising() {
		val settings = AdvertiseSettings.Builder()
			.setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_POWER)
			.setConnectable(true)
			.setTimeout(0)
			.setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_LOW)
			.build()
		val data = AdvertiseData.Builder()
			.addServiceUuid(ParcelUuid(SERVICE_UUID))
			.setIncludeDeviceName(false)
			.build()
		try {
			advertiser?.startAdvertising(settings, data, advertiseCallback)
		} catch (exception: SecurityException) {
			stopRelay("Bluetooth yayın izni kullanılamıyor: ${exception.message}")
		}
	}

	private fun startScanning() {
		val filters = listOf(ScanFilter.Builder().setServiceUuid(ParcelUuid(SERVICE_UUID)).build())
		val settings = ScanSettings.Builder()
			.setScanMode(ScanSettings.SCAN_MODE_LOW_POWER)
			.build()
		try {
			scanner?.startScan(filters, settings, scanCallback)
			isScanning = true
		} catch (exception: SecurityException) {
			stopRelay("Bluetooth tarama izni kullanılamıyor: ${exception.message}")
		}
	}

	private val serverCallback = object : BluetoothGattServerCallback() {
		override fun onCharacteristicReadRequest(
			device: BluetoothDevice,
			requestId: Int,
			offset: Int,
			characteristic: BluetoothGattCharacteristic
		) {
			if (characteristic.uuid != READ_CHARACTERISTIC_UUID) {
				gattServer?.sendResponse(device, requestId, BluetoothGatt.GATT_REQUEST_NOT_SUPPORTED, offset, null)
				return
			}
			val bytes = store.nextForPeer()?.toByteArray(StandardCharsets.UTF_8) ?: ByteArray(0)
			if (offset > bytes.size) {
				gattServer?.sendResponse(device, requestId, BluetoothGatt.GATT_INVALID_OFFSET, offset, null)
				return
			}
			val chunk = bytes.copyOfRange(offset, minOf(bytes.size, offset + MAX_GATT_VALUE_BYTES))
			gattServer?.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, offset, chunk)
		}

		override fun onCharacteristicWriteRequest(
			device: BluetoothDevice,
			requestId: Int,
			characteristic: BluetoothGattCharacteristic,
			preparedWrite: Boolean,
			responseNeeded: Boolean,
			offset: Int,
			value: ByteArray
		) {
			if (characteristic.uuid != WRITE_CHARACTERISTIC_UUID || preparedWrite || offset != 0) {
				if (responseNeeded) {
					gattServer?.sendResponse(device, requestId, BluetoothGatt.GATT_REQUEST_NOT_SUPPORTED, offset, null)
				}
				return
			}
			val accepted = value.size <= MAX_GATT_VALUE_BYTES && store.acceptFromPeer(String(value, StandardCharsets.UTF_8))
			if (responseNeeded) {
				val status = if (accepted) BluetoothGatt.GATT_SUCCESS else BluetoothGatt.GATT_FAILURE
				gattServer?.sendResponse(device, requestId, status, offset, null)
			}
			if (accepted) updateNotification("Şifreli acil paket yakındaki cihazdan alındı")
		}
	}

	private val advertiseCallback = object : AdvertiseCallback() {
		override fun onStartFailure(errorCode: Int) {
			updateNotification("Bluetooth yayını başlatılamadı (kod $errorCode)")
		}
	}

	private val scanCallback = object : ScanCallback() {
		override fun onScanResult(callbackType: Int, result: ScanResult) {
			if (connectedGatt != null || result.device.address == getLocalAddress()) return
			if (!hasBluetoothPermissions()) return
			try {
				connectedGatt = result.device.connectGatt(this@OfflineEmergencyRelayService, false, clientCallback, BluetoothDevice.TRANSPORT_LE)
			} catch (exception: SecurityException) {
				updateNotification("Bluetooth eş bağlantısı reddedildi: ${exception.message}")
			}
		}

		override fun onScanFailed(errorCode: Int) {
			updateNotification("Bluetooth taraması başarısız oldu (kod $errorCode)")
		}
	}

	private val clientCallback = object : BluetoothGattCallback() {
		override fun onConnectionStateChange(gatt: BluetoothGatt, status: Int, newState: Int) {
			if (status != BluetoothGatt.GATT_SUCCESS || newState == BluetoothProfile.STATE_DISCONNECTED) {
				closeConnection(gatt)
				return
			}
			if (newState == BluetoothProfile.STATE_CONNECTED) {
				try {
					gatt.requestMtu(517)
				} catch (_: SecurityException) {
					closeConnection(gatt)
				}
			}
		}

		override fun onMtuChanged(gatt: BluetoothGatt, mtu: Int, status: Int) {
			if (status != BluetoothGatt.GATT_SUCCESS || mtu < MINIMUM_MTU) {
				updateNotification("Eş cihazın Bluetooth aktarım kapasitesi yetersiz.")
				closeConnection(gatt)
				return
			}
			try {
				gatt.discoverServices()
			} catch (_: SecurityException) {
				closeConnection(gatt)
			}
		}

		override fun onServicesDiscovered(gatt: BluetoothGatt, status: Int) {
			if (status != BluetoothGatt.GATT_SUCCESS) {
				closeConnection(gatt)
				return
			}
			val service = gatt.getService(SERVICE_UUID)
			val reader = service?.getCharacteristic(READ_CHARACTERISTIC_UUID)
			val writer = service?.getCharacteristic(WRITE_CHARACTERISTIC_UUID)
			if (reader == null || writer == null) {
				closeConnection(gatt)
				return
			}
			val localPacket = store.nextForPeer()
			if (localPacket == null) {
				try {
					gatt.readCharacteristic(reader)
				} catch (_: SecurityException) {
					closeConnection(gatt)
				}
				return
			}
			val bytes = localPacket.toByteArray(StandardCharsets.UTF_8)
			if (bytes.size > MAX_GATT_VALUE_BYTES) {
				closeConnection(gatt)
				return
			}
			writer.writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
			writer.value = bytes
			try {
				if (!gatt.writeCharacteristic(writer)) closeConnection(gatt)
			} catch (_: SecurityException) {
				closeConnection(gatt)
			}
		}

		override fun onCharacteristicWrite(
			gatt: BluetoothGatt,
			characteristic: BluetoothGattCharacteristic,
			status: Int
		) {
			if (status != BluetoothGatt.GATT_SUCCESS) {
				closeConnection(gatt)
				return
			}
			val reader = gatt.getService(SERVICE_UUID)?.getCharacteristic(READ_CHARACTERISTIC_UUID)
				?: run { closeConnection(gatt); return }
			try {
				if (!gatt.readCharacteristic(reader)) closeConnection(gatt)
			} catch (_: SecurityException) {
				closeConnection(gatt)
			}
		}

		override fun onCharacteristicRead(
			gatt: BluetoothGatt,
			characteristic: BluetoothGattCharacteristic,
			status: Int
		) {
			if (status == BluetoothGatt.GATT_SUCCESS && characteristic.uuid == READ_CHARACTERISTIC_UUID) {
				val value = characteristic.value
				if (value != null && value.isNotEmpty()) {
					val accepted = store.acceptFromPeer(String(value, StandardCharsets.UTF_8))
					if (accepted) updateNotification("Şifreli acil paket yakındaki cihaza aktarıldı")
				}
			}
			closeConnection(gatt)
		}
	}

	private fun getLocalAddress(): String? = try {
		if (hasBluetoothPermissions()) getSystemService(BluetoothManager::class.java)?.adapter?.address else null
	} catch (_: SecurityException) {
		null
	}

	private fun hasBluetoothPermissions(): Boolean {
		if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
		return checkSelfPermission(Manifest.permission.BLUETOOTH_SCAN) == PackageManager.PERMISSION_GRANTED &&
			checkSelfPermission(Manifest.permission.BLUETOOTH_ADVERTISE) == PackageManager.PERMISSION_GRANTED &&
			checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED
	}

	private fun startUplinkLoop() {
		if (uplinkActive) return
		uplinkActive = true
		Thread {
			while (uplinkActive) {
				tryUplinkPacket()
				try {
					Thread.sleep(10_000)
				} catch (_: InterruptedException) {
					break
				}
			}
		}.start()
	}

	private fun tryUplinkPacket() {
		val apiUrl = uplinkApiUrl ?: return
		val connectivity = getSystemService(ConnectivityManager::class.java)
		val network = connectivity.activeNetwork ?: return
		val capabilities = connectivity.getNetworkCapabilities(network) ?: return
		if (!capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) return

		val json = store.nextForPeer() ?: return
		val packet = try {
			OfflineEmergencyRelayPacket.fromJson(json)
		} catch (_: Exception) { return }
		val ciphertextBase64 = packet.ciphertextBase64
		val connection = (URL("$apiUrl/api/emergency/offline-relay/redeem").openConnection() as HttpURLConnection).apply {
			requestMethod = "POST"
			connectTimeout = 8_000
			readTimeout = 8_000
			doOutput = true
			setRequestProperty("Content-Type", "application/json")
			setRequestProperty("Cache-Control", "no-store")
		}
		try {
			connection.outputStream.use { it.write(JSONObject().put("ciphertextBase64", ciphertextBase64).toString().toByteArray(StandardCharsets.UTF_8)) }
			val status = connection.responseCode
			if (status in 200..299) {
				store.removePacket(packet.id)
				updateNotification("Acil paket internet üzerinden güvenli API'ye ulaştırıldı")
			} else if (status == HttpURLConnection.HTTP_NOT_FOUND || status == HttpURLConnection.HTTP_GONE) {
				store.removePacket(packet.id)
				updateNotification("Acil paket süresi dolmuş veya daha önce tüketilmiş")
			}
		} catch (_: Exception) {
			updateNotification("İnternet bağlantısı bekleniyor; paket Bluetooth üzerinden taşınıyor")
		} finally {
			connection.disconnect()
		}
	}

	private fun closeConnection(gatt: BluetoothGatt) {
		if (connectedGatt === gatt) connectedGatt = null
		try {
			gatt.close()
		} catch (_: SecurityException) {
			updateNotification("Bluetooth bağlantısı kapatılamadı.")
		}
	}

	private fun stopRelay(message: String? = null) {
		if (message != null) updateNotification(message)
		try {
			if (hasBluetoothPermissions()) {
				if (isScanning) scanner?.stopScan(scanCallback)
				advertiser?.stopAdvertising(advertiseCallback)
			}
		} catch (_: SecurityException) {
			updateNotification("Bluetooth bağlantısını durdurmak için izin gerekli.")
		}
		uplinkActive = false
		isScanning = false
		connectedGatt?.let(::closeConnection)
		connectedGatt = null
		gattServer?.close()
		gattServer = null
		advertiser = null
		scanner = null
		stopForeground(STOP_FOREGROUND_REMOVE)
		stopSelf()
	}

	private fun createNotification(message: String): Notification {
		if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
			getSystemService(NotificationManager::class.java).createNotificationChannel(
				NotificationChannel(CHANNEL_ID, "TeleTip çevrimdışı acil aktarım", NotificationManager.IMPORTANCE_LOW)
			)
		}
		val stopIntent = PendingIntent.getService(
			this,
			STOP_REQUEST_CODE,
			Intent(this, OfflineEmergencyRelayService::class.java).setAction(ACTION_STOP),
			PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
		)
		return NotificationCompat.Builder(this, CHANNEL_ID)
			.setSmallIcon(android.R.drawable.stat_sys_data_bluetooth)
			.setContentTitle("TeleTip çevrimdışı aktarım")
			.setContentText(message)
			.setOngoing(true)
			.addAction(0, "Durdur", stopIntent)
			.build()
	}

	private fun updateNotification(message: String) {
		if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
			getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, createNotification(message))
		}
	}

	override fun onDestroy() {
		stopRelay()
		super.onDestroy()
	}

	companion object {
		const val ACTION_START = "com.teletip.watch.action.START_OFFLINE_RELAY"
		const val ACTION_STOP = "com.teletip.watch.action.STOP_OFFLINE_RELAY"
		private val SERVICE_UUID: UUID = UUID.fromString("a9b3176e-2b89-4c6c-9b82-d87780ab77aa")
		private val READ_CHARACTERISTIC_UUID: UUID = UUID.fromString("a9b3176f-2b89-4c6c-9b82-d87780ab77aa")
		private val WRITE_CHARACTERISTIC_UUID: UUID = UUID.fromString("a9b31770-2b89-4c6c-9b82-d87780ab77aa")
		const val EXTRA_API_URL = "apiUrl"
		private const val CHANNEL_ID = "teletip-offline-emergency-relay"
		private const val NOTIFICATION_ID = 1004
		private const val STOP_REQUEST_CODE = 1005
		private const val MAX_GATT_VALUE_BYTES = 500
		private const val MINIMUM_MTU = 128
	}
}
