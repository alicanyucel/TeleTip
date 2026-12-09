package com.teletip.watch

import android.app.Activity
import android.os.Bundle
import android.widget.TextView

class PermissionsRationaleActivity : Activity() {
	override fun onCreate(savedInstanceState: Bundle?) {
		super.onCreate(savedInstanceState)
		setContentView(TextView(this).apply {
			text = "TeleTip, yalnızca izin verdiğiniz Health Connect nabız, adım, oksijen doygunluğu, tansiyon, kan şekeri, uyku ve beslenme kayıtlarını okur. Desteklenen ölçümler yapılandırdığınız sağlık hizmetine aktarılabilir. Veriler reklam veya profil oluşturma amacıyla kullanılmaz. İzinleri Health Connect ayarlarından istediğiniz zaman geri alabilirsiniz. EKG ve doğrudan tansiyon ölçümü bu uygulama tarafından yapılmaz."
			textSize = 16f
			setPadding(24, 24, 24, 24)
		})
	}
}
