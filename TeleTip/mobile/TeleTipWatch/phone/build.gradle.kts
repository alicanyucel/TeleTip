plugins {
	id("com.android.application")
	id("org.jetbrains.kotlin.android")
}

android {
	namespace = "com.teletip.watch"
	compileSdk = 36

	defaultConfig {
		applicationId = "com.teletip.watch"
		minSdk = 30
		targetSdk = 35
		versionCode = 1
		versionName = "1.0"
	}
}

kotlin {
	jvmToolchain(17)
}

dependencies {
	implementation("androidx.activity:activity-ktx:1.10.0")
	implementation("androidx.wear:wear-remote-interactions:1.0.0")
	implementation("com.google.android.gms:play-services-wearable:19.0.0")
}
