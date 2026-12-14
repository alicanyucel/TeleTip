package com.teletip.mobile;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.Objects;
import java.util.UUID;

@CapacitorPlugin(name = "EmergencyGps", permissions = {
    @Permission(alias = "location", strings = { Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION }),
    @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public class EmergencyGpsPlugin extends Plugin {
    @PluginMethod
    public void requestTrackingPermissions(PluginCall call) {
        if (permissionsGranted()) {
            resolvePermissions(call);
            return;
        }
        String[] permissions = Build.VERSION.SDK_INT >= 33
            ? new String[] { "location", "notifications" }
            : new String[] { "location" };
        requestPermissionForAliases(permissions, call, "permissionsResult");
    }

    @PermissionCallback
    private void permissionsResult(PluginCall call) {
        resolvePermissions(call);
    }

    private boolean permissionsGranted() {
        return getPermissionState("location") == PermissionState.GRANTED &&
            (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED);
    }

    private void resolvePermissions(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", permissionsGranted());
        call.resolve(result);
    }

    @PluginMethod
    public void start(PluginCall call) {
        String ambulanceId = call.getString("ambulanceId");
        String token = call.getString("token");
        String baseUrl = call.getString("baseUrl");
        try {
            UUID.fromString(ambulanceId == null ? "" : ambulanceId);
        } catch (IllegalArgumentException ex) {
            call.reject("Geçersiz ambulans kimliği.");
            return;
        }
        Uri uri = Uri.parse(baseUrl == null ? "" : baseUrl);
        if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null ||
            "localhost".equalsIgnoreCase(uri.getHost()) || "127.0.0.1".equals(uri.getHost()) ||
            "::1".equals(uri.getHost()) || "[::1]".equals(uri.getHost()) || "0.0.0.0".equals(uri.getHost()) ||
            uri.getUserInfo() != null || uri.getQuery() != null || uri.getFragment() != null ||
            token == null || !token.matches("[A-Fa-f0-9]{64}")) {
            call.reject("Telefonun erişebileceği güvenli HTTPS adresi ve geçerli cihaz anahtarı gerekli.");
            return;
        }
        if (!permissionsGranted()) {
            call.reject("Kesin konum ve bildirim izinleri gerekli.");
            return;
        }
        if (EmergencyGpsService.isRunning()) {
            call.reject("Bu telefonda zaten bir ambulans için GPS paylaşımı çalışıyor.");
            return;
        }
        Intent intent = new Intent(getContext(), EmergencyGpsService.class);
        intent.putExtra("ambulanceId", ambulanceId);
        intent.putExtra("token", token);
        intent.putExtra("baseUrl", baseUrl);
        try {
            ContextCompat.startForegroundService(getContext(), intent);
            call.resolve();
        } catch (RuntimeException ex) {
            call.reject("Arka plan GPS servisi başlatılamadı.", ex);
        }
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject result = new JSObject();
        result.put("active", EmergencyGpsService.isRunning());
        result.put("ambulanceId", EmergencyGpsService.ambulanceId());
        result.put("message", EmergencyGpsService.message());
        result.put("lastSentAt", EmergencyGpsService.lastSentAt());
        call.resolve(result);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        String id = call.getString("ambulanceId");
        if (EmergencyGpsService.isRunning() && !Objects.equals(EmergencyGpsService.ambulanceId(), id)) {
            call.reject("Başka bir ambulansın GPS paylaşımı çalışıyor.");
            return;
        }
        getContext().stopService(new Intent(getContext(), EmergencyGpsService.class));
        call.resolve();
    }
}
