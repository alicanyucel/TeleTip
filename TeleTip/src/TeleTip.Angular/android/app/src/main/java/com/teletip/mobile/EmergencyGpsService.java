package com.teletip.mobile;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import androidx.core.app.NotificationCompat;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONException;
import org.json.JSONObject;

public class EmergencyGpsService extends Service implements LocationListener {
    private static final String CHANNEL = "emergency_gps";
    private static final String ACTION_STOP = "com.teletip.mobile.STOP_EMERGENCY_GPS";
    private static final int NOTIFICATION_ID = 7321;
    private static volatile boolean running;
    private static volatile String currentAmbulanceId;
    private static volatile String currentMessage = "GPS paylaşımı durduruldu.";
    private static volatile long lastSuccess;
    private final ExecutorService sender = Executors.newSingleThreadExecutor();
    private final AtomicBoolean sending = new AtomicBoolean();
    private LocationManager locations;
    private volatile HttpURLConnection connection;
    private volatile boolean stopping;
    private String token;
    private String endpoint;

    static boolean isRunning() { return running; }
    static String ambulanceId() { return currentAmbulanceId; }
    static String message() { return currentMessage; }
    static long lastSentAt() { return lastSuccess; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (running) return START_NOT_STICKY;
        if (intent == null) {
            stopSelf(startId);
            return START_NOT_STICKY;
        }
        currentAmbulanceId = intent.getStringExtra("ambulanceId");
        token = intent.getStringExtra("token");
        String baseUrl = intent.getStringExtra("baseUrl");
        intent.removeExtra("token");
        if (currentAmbulanceId == null || token == null || baseUrl == null) {
            stopSelf(startId);
            return START_NOT_STICKY;
        }
        endpoint = baseUrl.replaceAll("/+$", "") + "/emergency/ambulances/" + currentAmbulanceId + "/device-location";
        lastSuccess = 0;
        currentMessage = "GPS sinyali bekleniyor.";
        createChannel();
        Notification notification = notification(currentMessage);
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
        } catch (RuntimeException ex) {
            currentMessage = "GPS servisi başlatılamadı; konum ve bildirim izinlerini kontrol edin.";
            stopSelf(startId);
            return START_NOT_STICKY;
        }
        running = true;
        locations = (LocationManager) getSystemService(LOCATION_SERVICE);
        try {
            locations.requestLocationUpdates(LocationManager.GPS_PROVIDER, 5000, 0, this, Looper.getMainLooper());
            if (!locations.isProviderEnabled(LocationManager.GPS_PROVIDER)) updateMessage("GPS kapalı; cihaz konumunu açın.");
        } catch (SecurityException | IllegalArgumentException ex) {
            updateMessage("GPS başlatılamadı; konum iznini ve cihaz ayarlarını kontrol edin.");
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onLocationChanged(Location location) {
        if (!running || stopping || SystemClock.elapsedRealtimeNanos() - location.getElapsedRealtimeNanos() > 10_000_000_000L ||
            !sending.compareAndSet(false, true)) return;
        final double latitude = location.getLatitude();
        final double longitude = location.getLongitude();
        final Float accuracy = location.hasAccuracy() ? location.getAccuracy() : null;
        sender.execute(() -> {
            HttpURLConnection request = null;
            try {
                if (!running || stopping) return;
                JSONObject payload = new JSONObject();
                payload.put("latitude", latitude);
                payload.put("longitude", longitude);
                payload.put("accuracyMeters", accuracy == null ? JSONObject.NULL : accuracy);
                request = (HttpURLConnection) new URL(endpoint).openConnection();
                connection = request;
                request.setRequestMethod("PUT");
                request.setInstanceFollowRedirects(false);
                request.setRequestProperty("Content-Type", "application/json");
                request.setRequestProperty("X-Ambulance-Token", token);
                request.setConnectTimeout(5000);
                request.setReadTimeout(5000);
                request.setDoOutput(true);
                try (OutputStream output = request.getOutputStream()) {
                    output.write(payload.toString().getBytes(StandardCharsets.UTF_8));
                }
                int status = request.getResponseCode();
                if (!running || stopping) return;
                if (status >= 200 && status < 300) {
                    lastSuccess = System.currentTimeMillis();
                    updateMessage("GPS konumu gönderiliyor.");
                } else if (status == 401 || status == 403) {
                    updateMessage("Cihaz anahtarı geçersiz; paylaşımı yeniden başlatın.");
                } else {
                    updateMessage("Konum sunucuya gönderilemedi; bağlantıyı kontrol edin.");
                }
            } catch (java.io.IOException | JSONException ex) {
                if (running && !stopping) updateMessage("Konum gönderilemedi; internet ve GPS bağlantısını kontrol edin.");
            } finally {
                connection = null;
                if (request != null) request.disconnect();
                sending.set(false);
            }
        });
    }

    @Override
    public void onProviderDisabled(String provider) {
        updateMessage("GPS kapalı; cihaz konumunu açın.");
    }

    @Override public void onProviderEnabled(String provider) { updateMessage("GPS sinyali bekleniyor."); }
    @Override public void onStatusChanged(String provider, int status, android.os.Bundle extras) {}
    @Override public IBinder onBind(Intent intent) { return null; }

    @Override
    public void onDestroy() {
        boolean wasRunning = running;
        stopping = true;
        running = false;
        currentAmbulanceId = null;
        if (wasRunning) currentMessage = "GPS paylaşımı durduruldu.";
        if (locations != null) locations.removeUpdates(this);
        if (connection != null) connection.disconnect();
        sender.shutdownNow();
        token = null;
        endpoint = null;
        super.onDestroy();
    }

    private void createChannel() {
        NotificationManager manager = getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Ambulans GPS paylaşımı", NotificationManager.IMPORTANCE_LOW));
    }

    private Notification notification(String text) {
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent pending = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent stop = new Intent(this, EmergencyGpsService.class).setAction(ACTION_STOP);
        PendingIntent stopPending = PendingIntent.getService(this, 1, stop, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle("Ambulans GPS paylaşımı")
            .setContentText(text)
            .setContentIntent(pending)
            .addAction(0, "Durdur", stopPending)
            .setOngoing(true)
            .build();
    }

    private void updateMessage(String message) {
        currentMessage = message;
        if (running) getSystemService(NotificationManager.class).notify(NOTIFICATION_ID, notification(message));
    }
}
