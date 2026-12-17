package com.teletip.watch

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.records.BloodGlucoseRecord
import androidx.health.connect.client.records.BloodPressureRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.NutritionRecord
import androidx.health.connect.client.records.OxygenSaturationRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.lifecycle.lifecycleScope
import androidx.wear.remote.interactions.RemoteActivityHelper
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import java.util.UUID
import java.util.concurrent.Executors
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONObject
import android.util.Base64
import java.security.KeyFactory
import java.security.spec.X509EncodedKeySpec
import javax.crypto.Cipher
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
	private lateinit var brokerInput: EditText
	private lateinit var tenantInput: EditText
	private lateinit var patientInput: EditText
	private lateinit var usernameInput: EditText
	private lateinit var passwordInput: EditText
	private lateinit var apiUrlInput: EditText
	private lateinit var accessTokenInput: EditText
	private lateinit var incidentIdInput: EditText
	private lateinit var status: TextView
	private lateinit var deviceIdentityText: TextView
	private lateinit var healthSummaryText: TextView
	private lateinit var phoneVideoTransferStatus: TextView
	private lateinit var phoneVideoTransferProgress: ProgressBar
	private val transferProgressHandler = Handler(Looper.getMainLooper())
	private val transferProgressUpdater = object : Runnable {
		override fun run() {
			updatePhoneVideoTransferProgress()
			transferProgressHandler.postDelayed(this, 500)
		}
	}
	private lateinit var healthConnectPermissionLauncher: ActivityResultLauncher<Set<String>>
	private lateinit var watchVideoPickerLauncher: ActivityResultLauncher<Array<String>>
	private lateinit var foregroundPermissionLauncher: ActivityResultLauncher<Array<String>>
	private lateinit var backgroundPermissionLauncher: ActivityResultLauncher<String>
	private lateinit var bluetoothPermissionLauncher: ActivityResultLauncher<Array<String>>
	private val companionLaunchExecutor = Executors.newSingleThreadExecutor()
	private var publisher: MqttTelemetryPublisher? = null
	private var deviceId: UUID = UUID.randomUUID()
	private val preferences by lazy {
		val masterKey = MasterKey.Builder(this).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
		EncryptedSharedPreferences.create(
			this,
			"teletip-watch-secure",
			masterKey,
			EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
			EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
		)
	}

	override fun onCreate(savedInstanceState: Bundle?) {
		super.onCreate(savedInstanceState)
		deviceId = runCatching { UUID.fromString(preferences.getString("deviceId", null)) }
			.getOrElse { UUID.randomUUID().also { preferences.edit().putString("deviceId", it.toString()).apply() } }
		healthConnectPermissionLauncher = registerForActivityResult(
			PermissionController.createRequestPermissionResultContract()
		) { granted ->
			if (granted.intersect(healthConnectPermissions()).isNotEmpty()) importHealthConnectRecords()
			else showStatus("Health Connect verilerini okumak için en az bir kayıt türüne izin verin.")
		}
		foregroundPermissionLauncher = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
			if (grants.isNotEmpty() && grants.values.all { it }) requestBackgroundSensorPermissionOrStart()
			else showStatus("Uzun ölçüm için nabız, adım ve bildirim izinleri gereklidir.")
		}
		backgroundPermissionLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
			if (granted) startMonitoringService()
			else showStatus("Arka plan sensör izni verilmedi; uzun oturum başlatılamadı.")
		}
		bluetoothPermissionLauncher = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
			if (grants.values.all { it }) issueAndStartOfflineRelay()
			else showStatus("Sinyalsiz acil aktarım için Bluetooth izinleri gereklidir.")
		}
		watchVideoPickerLauncher = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
			if (uri == null) {
				showStatus("Video seçilmedi.")
			} else {
				startActivity(Intent(this, VideoPlayerActivity::class.java)
					.setData(uri)
					.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
			}
		}
		buildScreen()
		loadConfiguration()
		if (intent?.action == ACTION_PLAY_LATEST_PHONE_VIDEO) {
			playLatestPhoneVideoWhenReady()
		}
	}

	private fun buildScreen() {
		val mutedText = android.graphics.Color.parseColor("#A9C0CA")
		val content = LinearLayout(this).apply {
			orientation = LinearLayout.VERTICAL
			val sidePadding = if (resources.configuration.isScreenRound) 22 else 14
			setPadding(dp(sidePadding), dp(14), dp(sidePadding), dp(24))
			setBackgroundColor(android.graphics.Color.parseColor("#081923"))
		}
		content.addView(TextView(this).apply {
			text = "♥"
			textSize = 26f
			setTextColor(android.graphics.Color.parseColor("#FF6B81"))
			gravity = android.view.Gravity.CENTER
			setPadding(0, dp(6), 0, 0)
		})
		content.addView(TextView(this).apply {
			text = "TeleTip"
			textSize = 22f
			setTextColor(android.graphics.Color.WHITE)
			setTypeface(typeface, android.graphics.Typeface.BOLD)
			letterSpacing = 0.04f
			gravity = android.view.Gravity.CENTER
			setPadding(0, 0, 0, dp(2))
		})
		content.addView(TextView(this).apply {
			text = "Sağlığınız bileğinizde"
			textSize = 12f
			setTextColor(mutedText)
			gravity = android.view.Gravity.CENTER
			setPadding(0, 0, 0, dp(14))
		})
		status = TextView(this).apply {
			text = "Ayarlarınızı kaydedin veya bir özellik seçin."
			textSize = 12f
			setTextColor(android.graphics.Color.WHITE)
			setTypeface(typeface, android.graphics.Typeface.BOLD)
			maxLines = 4
			gravity = android.view.Gravity.CENTER
			background = gradientBackground("#147D78", "#1B4F72", 18)
			setPadding(dp(14), dp(12), dp(14), dp(12))
		}
		content.addView(status, sectionSpacing())

		deviceIdentityText = TextView(this).apply {
			text = "Cihaz kayıt kimliği\n$deviceId"
			textSize = 11f
			setTextColor(mutedText)
			gravity = android.view.Gravity.CENTER
			setTextIsSelectable(true)
			background = roundedBackground(android.graphics.Color.parseColor("#102833"), 14)
			setPadding(dp(10), dp(8), dp(10), dp(8))
		}
		content.addView(deviceIdentityText, sectionSpacing())

		addSectionTitle(content, "SAĞLIK ÖZETİ")
		healthSummaryText = TextView(this).apply {
			text = "Health Connect izni verdiğiniz veriler burada görünür."
			textSize = 12f
			setTextColor(android.graphics.Color.WHITE)
			gravity = android.view.Gravity.START
			background = roundedBackground(android.graphics.Color.parseColor("#102833"), 14)
			setPadding(dp(12), dp(12), dp(12), dp(12))
		}
		content.addView(healthSummaryText, sectionSpacing())

		addSectionTitle(content, "BAĞLANTI AYARLARI")
		brokerInput = addInput(content, "MQTT sunucu adresi")
		tenantInput = addInput(content, "Kurum kodu")
		patientInput = addInput(content, "Hasta kimliği (UUID)")
		usernameInput = addInput(content, "MQTT kullanıcı adı")
		passwordInput = addInput(content, "MQTT şifresi", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
		apiUrlInput = addInput(content, "TeleTip sunucu adresi")
		accessTokenInput = addInput(content, "Hasta erişim anahtarı", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
		incidentIdInput = addInput(content, "Acil çağrı kimliği (UUID)")
		addActionButton(content, "Ayarları kaydet", primary = true) { saveConfiguration() }
		addActionButton(content, "Sunucu bağlantısını dene") { testMqttConnection() }

		addSectionTitle(content, "SAĞLIK ÖLÇÜMLERİ")
		addActionButton(content, "Nabız ve adım ölçümünü başlat", primary = true) { requestMonitoringPermissions() }
		addActionButton(content, "Ölçümü durdur") {
			startService(Intent(this, HealthMonitoringService::class.java).setAction(HealthMonitoringService.ACTION_STOP))
			showStatus("Ölçüm servisine durdurma isteği gönderildi.")
		}
		addActionButton(content, "Sağlık verilerini yenile ve aktar") { requestHealthConnectPermissions() }
		addActionButton(content, "Samsung sağlık uygulamasını aç") { openSamsungHealthMonitor() }

		addSectionTitle(content, "ACİL DURUM")
		addActionButton(content, "112 arama ekranını aç", danger = true) { open112Dialer() }
		addActionButton(content, "Sinyalsiz acil aktarımı başlat", danger = true) { requestOfflineRelayPermissions() }
		addActionButton(content, "Acil aktarımı durdur") {
			startService(Intent(this, OfflineEmergencyRelayService::class.java).setAction(OfflineEmergencyRelayService.ACTION_STOP))
			showStatus("Çevrimdışı acil aktarım durduruldu.")
		}

		addSectionTitle(content, "VİDEO")
		phoneVideoTransferStatus = TextView(this).apply {
			textSize = 11f
			maxLines = 2
			gravity = android.view.Gravity.CENTER
			setTextColor(mutedText)
			setPadding(0, dp(2), 0, dp(4))
		}
		content.addView(phoneVideoTransferStatus)
		phoneVideoTransferProgress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
			max = 100
			isIndeterminate = true
			visibility = android.view.View.GONE
		}
		content.addView(phoneVideoTransferProgress, LinearLayout.LayoutParams(
			ViewGroup.LayoutParams.MATCH_PARENT,
			dp(8)
		).apply { bottomMargin = dp(6) })
		addActionButton(content, "Örnek klip oluştur ve izle") { createAndPlaySampleVideo() }
		addActionButton(content, "Telefondaki videoyu aç") { launchPhoneVideoPicker() }
		addActionButton(content, "Saatten video seç ve izle") { watchVideoPickerLauncher.launch(arrayOf("video/*")) }
		addActionButton(content, "Aktarılan videoyu izle") { playLatestPhoneVideo() }

		setContentView(ScrollView(this).apply {
			isFillViewport = true
			clipToPadding = false
			addView(content, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
		})
	}

	private fun addSectionTitle(parent: LinearLayout, title: String) {
		parent.addView(TextView(this).apply {
			text = "●  $title"
			textSize = 11f
			letterSpacing = 0.08f
			setTextColor(android.graphics.Color.parseColor("#69D7C6"))
			setTypeface(typeface, android.graphics.Typeface.BOLD)
			setPadding(dp(4), dp(16), dp(2), dp(6))
		}, sectionSpacing())
	}

	private fun addActionButton(
		parent: LinearLayout,
		label: String,
		primary: Boolean = false,
		danger: Boolean = false,
		onClick: () -> Unit
	) {
		parent.addView(Button(this).apply {
			text = label
			setOnClickListener { onClick() }
			val (start, end) = when {
				danger -> "#E0475B" to "#A83D4A"
				primary -> "#1FA99F" to "#147D78"
				else -> "#2A4A59" to "#203B48"
			}
			background = android.graphics.drawable.RippleDrawable(
				android.content.res.ColorStateList.valueOf(android.graphics.Color.parseColor("#55FFFFFF")),
				gradientBackground(start, end, 24),
				null
			)
			stateListAnimator = null
			elevation = 0f
			setTextColor(android.graphics.Color.WHITE)
			setTypeface(typeface, android.graphics.Typeface.BOLD)
			setAllCaps(false)
			textSize = 12f
			minHeight = dp(48)
			minimumHeight = dp(48)
			maxLines = 2
			gravity = android.view.Gravity.CENTER
			setPadding(dp(12), dp(6), dp(12), dp(6))
		}, sectionSpacing())
	}

	private fun gradientBackground(startHex: String, endHex: String, radiusDp: Int) =
		android.graphics.drawable.GradientDrawable(
			android.graphics.drawable.GradientDrawable.Orientation.LEFT_RIGHT,
			intArrayOf(android.graphics.Color.parseColor(startHex), android.graphics.Color.parseColor(endHex))
		).apply { cornerRadius = dp(radiusDp).toFloat() }

	private fun roundedBackground(color: Int, radiusDp: Int) =
		android.graphics.drawable.GradientDrawable().apply {
			setColor(color)
			cornerRadius = dp(radiusDp).toFloat()
		}

	private fun sectionSpacing() = LinearLayout.LayoutParams(
		ViewGroup.LayoutParams.MATCH_PARENT,
		ViewGroup.LayoutParams.WRAP_CONTENT
	).apply {
		bottomMargin = dp(6)
	}


	private fun openSamsungHealthMonitor() {
		val packages = listOf("com.samsung.android.shealthmonitor", "com.samsung.android.shealth", "com.sec.android.app.shealth")
		val launchIntent = packages.firstNotNullOfOrNull { packageName ->
			packageManager.getLaunchIntentForPackage(packageName)
		}
		if (launchIntent == null) {
			showStatus("Samsung Health Monitor / Samsung Health bu saatte bulunamadı. EKG ve tansiyon için üreticinin desteklenen uygulamasını kurup kullanın; TeleTip ölçüm taklidi yapmaz.")
			return
		}
		try {
			startActivity(launchIntent)
			showStatus("Samsung'un resmi sağlık uygulaması açıldı. Uygunluk, kalibrasyon ve desteklenen özellikler üretici uygulamasına bağlıdır.")
		} catch (exception: android.content.ActivityNotFoundException) {
			showStatus("Samsung sağlık uygulaması açılamadı: ${exception.message ?: "uygulama etkinliği bulunamadı"}")
		}
	}

	private fun open112Dialer() {
		val dialIntent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:112"))
		try {
			startActivity(dialIntent)
			showStatus("112 arama ekranı açıldı. Aramayı başlatmak için ekrandaki arama düğmesine basın. TeleTip otomatik arama veya konum aktarımı yapmaz.")
		} catch (_: android.content.ActivityNotFoundException) {
			open112DialerOnPhone(dialIntent)
		}
	}

	private fun open112DialerOnPhone(dialIntent: Intent) {
		showStatus("Saatte arama ekranı bulunamadı; eşlenmiş telefonda 112 arama ekranı açılıyor...")
		companionLaunchExecutor.execute {
			try {
				val nodes = com.google.android.gms.tasks.Tasks.await(
					com.google.android.gms.wearable.Wearable.getNodeClient(this).connectedNodes
				)
				val phone = nodes.firstOrNull()
					?: throw IllegalStateException("Eşlenmiş telefon bulunamadı.")
				RemoteActivityHelper(this, ContextCompat.getMainExecutor(this))
					.startRemoteActivity(dialIntent, phone.id)
					.get(15, java.util.concurrent.TimeUnit.SECONDS)
				runOnUiThread {
					showStatus("Telefonda 112 arama ekranı açıldı. Aramayı başlatmak için onaylayın; TeleTip otomatik arama veya konum aktarımı yapmaz.")
				}
			} catch (exception: Exception) {
				android.util.Log.e("TeleTipWatch", "Could not open the 112 dialer.", exception)
				val rootCause = generateSequence(exception as Throwable?) { it.cause }.lastOrNull()
				val detail = rootCause?.message ?: rootCause?.javaClass?.simpleName ?: exception.javaClass.simpleName
				runOnUiThread {
					showStatus("112 arama ekranı açılamadı: $detail. Acil durumda telefonunuzdan 112'yi arayın.")
				}
			}
		}
	}

	private fun launchPhoneVideoPicker() {
		showStatus("Telefondaki video uygulaması açılıyor...")
		companionLaunchExecutor.execute {
			try {
				val nodes = com.google.android.gms.tasks.Tasks.await(
					com.google.android.gms.wearable.Wearable.getNodeClient(this).connectedNodes
				)
				val phone = nodes.firstOrNull()
					?: throw IllegalStateException("Eşlenmiş telefon bulunamadı.")
				val intent = Intent(Intent.ACTION_MAIN)
					.addCategory(Intent.CATEGORY_LAUNCHER)
					.setClassName("com.teletip.watch", "com.teletip.watch.PhoneVideoActivity")
				RemoteActivityHelper(this, ContextCompat.getMainExecutor(this))
					.startRemoteActivity(intent, phone.id)
					.get(15, java.util.concurrent.TimeUnit.SECONDS)
				runOnUiThread { showStatus("Telefonda video seçip aktarımı başlatın.") }
			} catch (exception: Exception) {
				android.util.Log.e("TeleTipWatch", "Could not launch the phone video companion.", exception)
				val rootCause = generateSequence(exception as Throwable?) { it.cause }.lastOrNull()
				val detail = rootCause?.message ?: rootCause?.javaClass?.simpleName ?: exception.javaClass.simpleName
				runOnUiThread {
					showStatus("Telefon uygulaması açılamadı: $detail. Telefona TeleTip Video APK'sını kurup Wear OS bağlantısını kontrol edin.")
				}
			}
		}
	}

	private fun createAndPlaySampleVideo() {
		showStatus("Telifsiz klip hazırlanıyor; birkaç saniye bekleyin...")
		companionLaunchExecutor.execute {
			try {
				val sampleVideo = SampleVideoGenerator.create(this)
				runOnUiThread {
					startActivity(Intent(this, VideoPlayerActivity::class.java)
						.setData(android.net.Uri.fromFile(sampleVideo)))
				}
			} catch (exception: Exception) {
				runOnUiThread {
					showStatus("Örnek video oluşturulamadı: ${exception.cause?.message ?: exception.message}")
				}
			}
		}
	}

	private fun playLatestPhoneVideo() {
		val path = getSharedPreferences("video_transfer", MODE_PRIVATE).getString("latestVideoPath", null)
		val videoFile = path?.let { java.io.File(it) }
		if (videoFile == null || !videoFile.isFile) {
			showStatus("Önce telefon uygulamasından saate video gönderin.")
			return
		}
		startActivity(Intent(this, VideoPlayerActivity::class.java).setData(android.net.Uri.fromFile(videoFile)))
	}

	private fun playLatestPhoneVideoWhenReady() {
		showStatus("Aktarım tamamlandı; video açılıyor...")
		companionLaunchExecutor.execute {
			val deadline = android.os.SystemClock.elapsedRealtime() + PHONE_VIDEO_READY_TIMEOUT_MS
			var videoFile: java.io.File? = null
			while (android.os.SystemClock.elapsedRealtime() < deadline && !isFinishing && !isDestroyed) {
				val transfer = getSharedPreferences("video_transfer", MODE_PRIVATE)
				val path = transfer.getString("latestVideoPath", null)?.let { java.io.File(it) }
				if (transfer.getString("transferState", "idle") == "complete" && path?.isFile == true) {
					videoFile = path
					break
				}
				Thread.sleep(PHONE_VIDEO_POLL_INTERVAL_MS)
			}
			runOnUiThread {
				if (videoFile != null) {
					startActivity(Intent(this, VideoPlayerActivity::class.java)
						.setData(android.net.Uri.fromFile(videoFile)))
				} else {
					showStatus("Video alınamadı. Telefonla saat bağlantısını kontrol edin.")
				}
			}
		}
	}

	private fun updatePhoneVideoTransferProgress() {
		if (!::phoneVideoTransferStatus.isInitialized || isFinishing || isDestroyed) return
		val transfer = getSharedPreferences("video_transfer", MODE_PRIVATE)
		when (transfer.getString("transferState", "idle")) {
			"receiving" -> {
				val totalBytes = transfer.getLong("transferTotalBytes", -1L)
				val receivedBytes = transfer.getLong("transferReceivedBytes", 0L)
				phoneVideoTransferProgress.visibility = android.view.View.VISIBLE
				if (totalBytes > 0) {
					val percent = ((receivedBytes * 100L) / totalBytes).toInt().coerceIn(0, 100)
					phoneVideoTransferProgress.isIndeterminate = false
					phoneVideoTransferProgress.progress = percent
					phoneVideoTransferStatus.text = "Video alınıyor: %$percent"
				} else {
					phoneVideoTransferProgress.isIndeterminate = true
					phoneVideoTransferStatus.text = "Video alınıyor..."
				}
			}
			"complete" -> {
				phoneVideoTransferProgress.visibility = android.view.View.VISIBLE
				phoneVideoTransferProgress.isIndeterminate = false
				phoneVideoTransferProgress.progress = 100
				phoneVideoTransferStatus.text = "Video aktarımı tamamlandı (%100)."
			}
			"failed" -> {
				phoneVideoTransferProgress.visibility = android.view.View.GONE
				phoneVideoTransferStatus.text = "Video aktarımı başarısız oldu. Tekrar deneyin."
			}
			else -> {
				phoneVideoTransferProgress.visibility = android.view.View.GONE
				phoneVideoTransferStatus.text = ""
			}
		}
	}

	override fun onResume() {
		super.onResume()
		transferProgressHandler.removeCallbacks(transferProgressUpdater)
		transferProgressUpdater.run()
	}

	override fun onPause() {
		transferProgressHandler.removeCallbacks(transferProgressUpdater)
		super.onPause()
	}

	private fun addInput(parent: LinearLayout, hintText: String, inputType: Int = InputType.TYPE_CLASS_TEXT): EditText =
		EditText(this).apply {
			hint = hintText
			this.inputType = inputType
			textSize = 12f
			setTextColor(android.graphics.Color.WHITE)
			setHintTextColor(android.graphics.Color.parseColor("#91AAB5"))
			background = roundedBackground(android.graphics.Color.parseColor("#102833"), 12)
			setPadding(dp(12), dp(10), dp(12), dp(10))
			minHeight = dp(46)
			maxLines = 1
			setSingleLine(true)
			parent.addView(this, sectionSpacing())
		}

	private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

	private fun loadConfiguration() {
		brokerInput.setText(preferences.getString("broker", ""))
		tenantInput.setText(preferences.getString("tenant", ""))
		patientInput.setText(preferences.getString("patient", ""))
		usernameInput.setText(preferences.getString("username", ""))
		passwordInput.setText(preferences.getString("password", ""))
		apiUrlInput.setText(preferences.getString("apiUrl", ""))
		accessTokenInput.setText(preferences.getString("accessToken", ""))
		incidentIdInput.setText(preferences.getString("incidentId", ""))
	}

	private fun saveConfiguration(): Boolean {
		val broker = brokerInput.text.toString().trim()
		val tenant = tenantInput.text.toString().trim()
		val patient = patientInput.text.toString().trim()
		if (broker.isBlank() || !tenant.matches(Regex("[A-Za-z0-9_-]+")) || runCatching { UUID.fromString(patient) }.isFailure) {
			showStatus("Sunucu adresi, geçerli kurum kodu ve hasta kimliği gerekli.")
			return false
		}
		preferences.edit()
			.putString("broker", broker)
			.putString("tenant", tenant)
			.putString("patient", patient)
			.putString("username", usernameInput.text.toString().trim())
			.putString("password", passwordInput.text.toString())
			.putString("apiUrl", apiUrlInput.text.toString().trim().trimEnd('/'))
			.putString("accessToken", accessTokenInput.text.toString().trim())
			.putString("incidentId", incidentIdInput.text.toString().trim())
			.apply()
		showStatus("Hasta ve tenant ayarları şifreli olarak kaydedildi.")
		return true
	}

	private fun requestOfflineRelayPermissions() {
		val permissions = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) arrayOf(
			Manifest.permission.BLUETOOTH_SCAN,
			Manifest.permission.BLUETOOTH_ADVERTISE,
			Manifest.permission.BLUETOOTH_CONNECT,
			Manifest.permission.POST_NOTIFICATIONS
		) else arrayOf(Manifest.permission.POST_NOTIFICATIONS)
		if (permissions.all { checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }) {
			issueAndStartOfflineRelay()
		} else {
			bluetoothPermissionLauncher.launch(permissions)
		}
	}

	private fun getOfflineRelayPublicKey(apiUrl: String): String {
		val connection = URL("$apiUrl/api/emergency/offline-relay/public-key").openConnection() as HttpURLConnection
		return try {
			connection.requestMethod = "GET"
			connection.connectTimeout = 10_000
			connection.readTimeout = 10_000
			if (connection.responseCode !in 200..299) throw IllegalStateException("Açık anahtar alınamadı (HTTP ${connection.responseCode}).")
			JSONObject(connection.inputStream.bufferedReader().use { it.readText() }).getString("publicKeyPem")
		} finally {
			connection.disconnect()
		}
	}

	private fun encryptOfflineRelayToken(publicKeyPem: String, token: String): String {
		val pem = publicKeyPem
			.replace("-----BEGIN PUBLIC KEY-----", "")
			.replace("-----END PUBLIC KEY-----", "")
			.replace(Regex("\\s"), "")
		val publicKey = KeyFactory.getInstance("RSA").generatePublic(X509EncodedKeySpec(Base64.decode(pem, Base64.NO_WRAP)))
		val cipher = Cipher.getInstance("RSA/ECB/OAEPWithSHA-256AndMGF1Padding")
		cipher.init(Cipher.ENCRYPT_MODE, publicKey)
		return Base64.encodeToString(cipher.doFinal(token.toByteArray(Charsets.UTF_8)), Base64.NO_WRAP)
	}

	private fun issueAndStartOfflineRelay() {
		val apiUrl = apiUrlInput.text.toString().trim().trimEnd('/')
		val accessToken = accessTokenInput.text.toString().trim()
		val incidentIdText = incidentIdInput.text.toString().trim()
		val incidentId = runCatching { UUID.fromString(incidentIdText) }.getOrNull()
		if (apiUrl.isBlank() || accessToken.isBlank() || incidentId == null) {
			showStatus("API adresi, hasta JWT belirteci ve aktif acil çağrı UUID'si gereklidir.")
			return
		}

		preferences.edit()
			.putString("apiUrl", apiUrl)
			.putString("accessToken", accessToken)
			.putString("incidentId", incidentId.toString())
			.apply()
		showStatus("Acil profil paylaşımı onayıyla tek kullanımlık paket hazırlanıyor...")

		Thread {
			var connection: HttpURLConnection? = null
			try {
				connection = (URL("$apiUrl/api/emergency/incidents/$incidentId/handoff-capsules").openConnection() as HttpURLConnection).apply {
					requestMethod = "POST"
					connectTimeout = 10_000
					readTimeout = 10_000
					doOutput = true
					setRequestProperty("Content-Type", "application/json")
					setRequestProperty("Authorization", "Bearer $accessToken")
					setRequestProperty("Cache-Control", "no-store")
				}
				val body = JSONObject().put("confirmed", true).put("lifetimeMinutes", 5).toString()
				connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
				val status = connection.responseCode
				if (status !in 200..299) {
					runOnUiThread { showStatus("Acil paket oluşturulamadı (HTTP $status). İzin ve aktif çağrıyı kontrol edin.") }
					return@Thread
				}
				val response = connection.inputStream.bufferedReader().use { it.readText() }
				val token = JSONObject(response).getString("token")
				val publicKeyPem = getOfflineRelayPublicKey(apiUrl)
				val ciphertextBase64 = encryptOfflineRelayToken(publicKeyPem, token)
				val queued = OfflineEmergencyRelayStore(applicationContext).enqueueCiphertext(ciphertextBase64)
				if (!queued) {
					runOnUiThread { showStatus("Acil paket kuyruğa eklenemedi.") }
					return@Thread
				}
				val intent = Intent(this@MainActivity, OfflineEmergencyRelayService::class.java)
					.setAction(OfflineEmergencyRelayService.ACTION_START)
					.putExtra(OfflineEmergencyRelayService.EXTRA_API_URL, apiUrl)
				ContextCompat.startForegroundService(this@MainActivity, intent)
				runOnUiThread { showStatus("Sinyalsiz acil paket hazır; 5 dakika içinde Bluetooth üzerinden aktarılıyor.") }
			} catch (exception: Exception) {
				runOnUiThread { showStatus("Acil paket hazırlanamadı: ${exception.message ?: exception.javaClass.simpleName}") }
			} finally {
				connection?.disconnect()
			}
		}.start()
	}

	private fun testMqttConnection() {
		if (!saveConfiguration()) return
		publisher?.disconnect()
		val config = currentConfiguration() ?: return
		val testPublisher = MqttTelemetryPublisher(
			applicationContext, config.broker, config.tenant, config.patient, deviceId, config.username, config.password
		)
		publisher = testPublisher
		showStatus("MQTT broker bağlantısı test ediliyor...")
		try {
			testPublisher.connect { result ->
				runOnUiThread {
					result.fold(
						onSuccess = {
							showStatus("MQTT bağlantısı başarılı; canlı sensör testi için ölçüm oturumunu başlatın.")
							testPublisher.disconnect()
						},
						onFailure = { error -> showStatus("MQTT bağlantısı başarısız: ${error.message}") }
					)
				}
			}
		} catch (exception: Exception) {
			showStatus("MQTT bağlantı testi başarısız: ${exception.message ?: exception.javaClass.simpleName}")
		}
	}

	private fun requestMonitoringPermissions() {
		if (!saveConfiguration()) return
		val foregroundPermissions = mutableListOf<String>()
		val heartRatePermission = if (Build.VERSION.SDK_INT >= 36) {
			"android.permission.health.READ_HEART_RATE"
		} else {
			Manifest.permission.BODY_SENSORS
		}
		if (checkSelfPermission(heartRatePermission) != PackageManager.PERMISSION_GRANTED) foregroundPermissions += heartRatePermission
		if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
			checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) != PackageManager.PERMISSION_GRANTED
		) foregroundPermissions += Manifest.permission.ACTIVITY_RECOGNITION
		if (Build.VERSION.SDK_INT >= 33 &&
			checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
		) foregroundPermissions += Manifest.permission.POST_NOTIFICATIONS

		if (foregroundPermissions.isNotEmpty()) {
			foregroundPermissionLauncher.launch(foregroundPermissions.toTypedArray())
			return
		}
		requestBackgroundSensorPermissionOrStart()
	}

	private fun requestBackgroundSensorPermissionOrStart() {
		if (Build.VERSION.SDK_INT in 33..35 &&
			checkSelfPermission(Manifest.permission.BODY_SENSORS_BACKGROUND) != PackageManager.PERMISSION_GRANTED
		) {
			backgroundPermissionLauncher.launch(Manifest.permission.BODY_SENSORS_BACKGROUND)
			return
		}
		startMonitoringService()
	}

	private fun startMonitoringService() {
		val config = currentConfiguration() ?: return
		val intent = Intent(this, HealthMonitoringService::class.java)
			.setAction(HealthMonitoringService.ACTION_START)
			.putExtra(HealthMonitoringService.EXTRA_BROKER, config.broker)
			.putExtra(HealthMonitoringService.EXTRA_TENANT, config.tenant)
			.putExtra(HealthMonitoringService.EXTRA_PATIENT, config.patient.toString())
			.putExtra(HealthMonitoringService.EXTRA_DEVICE, deviceId.toString())
			.putExtra(HealthMonitoringService.EXTRA_USERNAME, config.username)
			.putExtra(HealthMonitoringService.EXTRA_PASSWORD, config.password)
		ContextCompat.startForegroundService(this, intent)
		showStatus("Arka plan sağlık servisi başlatılıyor; kalıcı bildirimi kontrol edin.")
	}

	private fun requestHealthConnectPermissions() {
		if (!saveConfiguration()) return
		val status = HealthConnectClient.getSdkStatus(this, HealthConnectImporter.PROVIDER_PACKAGE_NAME)
		if (status != HealthConnectClient.SDK_AVAILABLE) {
			showStatus("Bu cihazda Health Connect kullanılamıyor. Uyku, beslenme, nabız ve ölçüm kayıtları için desteklenen cihaz/telefon sağlayıcısının Health Connect eşitlemesi gerekir.")
			return
		}
		healthConnectPermissionLauncher.launch(healthConnectPermissions())
	}

	private fun healthConnectPermissions(): Set<String> = setOf(
		HealthPermission.getReadPermission(HeartRateRecord::class),
		HealthPermission.getReadPermission(StepsRecord::class),
		HealthPermission.getReadPermission(OxygenSaturationRecord::class),
		HealthPermission.getReadPermission(BloodPressureRecord::class),
		HealthPermission.getReadPermission(BloodGlucoseRecord::class),
		HealthPermission.getReadPermission(SleepSessionRecord::class),
		HealthPermission.getReadPermission(NutritionRecord::class)
	)

	private fun importHealthConnectRecords() {
		val config = currentConfiguration() ?: return
		lifecycleScope.launch {
			try {
				val snapshot = HealthConnectImporter(this@MainActivity).readRecentHealthSnapshot(deviceId)
				healthSummaryText.text = snapshot.overview
				val measurements = snapshot.measurements
				val sentIds = preferences.getStringSet("healthConnectSentIds", emptySet()).orEmpty().toMutableSet()
				val pending = measurements.filter { it.recordId !in sentIds }
				if (pending.isEmpty()) {
					showStatus("Sağlık paneli güncellendi; son 7 günde aktarılacak yeni ölçüm kaydı yok.")
					return@launch
				}
				val importPublisher = MqttTelemetryPublisher(
					applicationContext, config.broker, config.tenant, config.patient, deviceId, config.username, config.password
				)
				importPublisher.connect { result ->
					result.fold(
						onSuccess = {
							lifecycleScope.launch {
								try {
									pending.forEachIndexed { index, measurement ->
										publishAwaitingAck(importPublisher, measurement)
										measurement.recordId?.let { sentIds += it }
										preferences.edit().putStringSet("healthConnectSentIds", sentIds.toList().takeLast(MAX_SENT_RECORD_IDS).toSet()).apply()
										showStatus("Health Connect kaydı gönderildi (${index + 1}/${pending.size}).")
									}
									importPublisher.disconnect()
								} catch (exception: Exception) {
									importPublisher.disconnect()
									showStatus("Health Connect aktarımı başarısız oldu: ${exception.message}")
								}
							}
						},
						onFailure = { error ->
							importPublisher.disconnect()
							showStatus("Health Connect verisi için MQTT bağlantısı kurulamadı: ${error.message}")
						}
					)
				}
			} catch (exception: Exception) {
				showStatus("Health Connect kayıtları okunamadı: ${exception.message}")
			}
		}
	}

	private suspend fun publishAwaitingAck(publisher: MqttTelemetryPublisher, measurement: WatchMeasurement) =
		kotlin.coroutines.suspendCoroutine<Unit> { continuation ->
			publisher.publish(measurement) { result -> continuation.resumeWith(result) }
		}

	private fun currentConfiguration(): WatchConfiguration? {
		val patient = runCatching { UUID.fromString(patientInput.text.toString().trim()) }.getOrNull()
		val broker = brokerInput.text.toString().trim()
		val tenant = tenantInput.text.toString().trim()
		if (patient == null || broker.isBlank() || !tenant.matches(Regex("[A-Za-z0-9_-]+"))) {
			showStatus("Önce geçerli sunucu adresini, kurum kodunu ve hasta kimliğini kaydedin.")
			return null
		}
		return WatchConfiguration(broker, tenant, patient, usernameInput.text.toString().trim(), passwordInput.text.toString())
	}


	private fun showStatus(message: String) {
		if (!::status.isInitialized || isFinishing || isDestroyed) return
		runOnUiThread { status.text = message }
	}

	override fun onDestroy() {
		publisher?.disconnect()
		companionLaunchExecutor.shutdown()
		super.onDestroy()
	}

	private data class WatchConfiguration(
		val broker: String,
		val tenant: String,
		val patient: UUID,
		val username: String,
		val password: String
	)

	private companion object {
		const val MAX_SENT_RECORD_IDS = 10_000
		const val ACTION_PLAY_LATEST_PHONE_VIDEO = "com.teletip.watch.action.PLAY_LATEST_PHONE_VIDEO"
		const val PHONE_VIDEO_READY_TIMEOUT_MS = 30_000L
		const val PHONE_VIDEO_POLL_INTERVAL_MS = 250L
	}
}
