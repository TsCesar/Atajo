package app.atajo;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.hardware.GeomagneticField;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.location.LocationRequest;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.Surface;

import java.util.Arrays;
import java.util.Locale;

/**
 * Posición y brújula. Se escuchan a la vez el proveedor combinado del teléfono (Android 12+), el GPS
 * y la red, y se usa el mejor que esté vivo: si uno calla, el siguiente toma el relevo.
 */
final class Locator implements LocationListener, SensorEventListener {
    private static final String FUSED = "fused";

    private final Activity a;
    private final LocationManager lm;
    private final SensorManager sm;
    private boolean on;
    private boolean nav;
    private boolean compassOn;
    private int lastRank = 9;
    private long lastAt;

    private final float[] r = new float[9];
    private final float[] screen = new float[9];
    private long headingAt;
    private float heading = -999;
    private float declination;

    Locator(Activity a) {
        this.a = a;
        lm = (LocationManager) a.getSystemService(Context.LOCATION_SERVICE);
        sm = (SensorManager) a.getSystemService(Context.SENSOR_SERVICE);
    }

    private boolean has(String perm) {
        return a.checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED;
    }

    boolean granted() {
        return has(Manifest.permission.ACCESS_FINE_LOCATION) || has(Manifest.permission.ACCESS_COARSE_LOCATION);
    }

    /** ¿Está encendida la ubicación del teléfono? */
    boolean enabled() {
        if (lm == null) return false;
        if (Build.VERSION.SDK_INT >= 28) return lm.isLocationEnabled();
        return isOn(LocationManager.GPS_PROVIDER) || isOn(LocationManager.NETWORK_PROVIDER);
    }

    private boolean isOn(String provider) {
        try {
            return lm.isProviderEnabled(provider);
        } catch (RuntimeException e) {
            return false;
        }
    }

    void report() {
        MainActivity.emit("locstatus", "{\"granted\":" + granted() + ",\"fine\":" + has(Manifest.permission.ACCESS_FINE_LOCATION) + ",\"enabled\":" + enabled() + "}");
    }

    /** Navegando se pide una posición por segundo; mirando el mapa basta con menos. */
    void mode(boolean navigating) {
        if (nav == navigating) return;
        nav = navigating;
        if (on) resume();
    }

    void resume() {
        pause();
        if (lm == null || !granted()) return;
        on = true;
        long ms = nav ? 1000 : 2000;
        if (Build.VERSION.SDK_INT >= 31 && lm.hasProvider(FUSED)) {
            try {
                LocationRequest q = new LocationRequest.Builder(ms).setQuality(LocationRequest.QUALITY_HIGH_ACCURACY).setMinUpdateIntervalMillis(ms / 2).build();
                lm.requestLocationUpdates(FUSED, q, a.getMainExecutor(), this);
            } catch (RuntimeException e) {
                Log.w(MainActivity.TAG, e);
            }
        }
        listen(LocationManager.GPS_PROVIDER, ms);
        listen(LocationManager.NETWORK_PROVIDER, Math.max(ms, 5000));
        recent();
    }

    private void listen(String provider, long ms) {
        try {
            if (lm.getAllProviders().contains(provider)) lm.requestLocationUpdates(provider, ms, 0, this);
        } catch (RuntimeException e) { // permiso solo aproximado en Android antiguo, o proveedor ausente
            Log.w(MainActivity.TAG, e);
        }
    }

    void pause() {
        if (!on) return;
        on = false;
        lm.removeUpdates(this);
    }

    /** Última posición conocida, para situar el mapa sin esperar al GPS. Solo si es de hace un momento. */
    private void recent() {
        Location best = null;
        for (String p : lm.getAllProviders()) {
            try {
                Location l = lm.getLastKnownLocation(p);
                if (l != null && (best == null || l.getElapsedRealtimeNanos() > best.getElapsedRealtimeNanos())) best = l;
            } catch (RuntimeException e) {
                Log.w(MainActivity.TAG, e);
            }
        }
        if (best != null && age(best) < 3 * 60000 && best.getElapsedRealtimeNanos() / 1000000 >= lastAt) send(best);
    }

    private static long age(Location l) {
        return (SystemClock.elapsedRealtimeNanos() - l.getElapsedRealtimeNanos()) / 1000000;
    }

    private static int rank(Location l) {
        if (FUSED.equals(l.getProvider())) return 0;
        return LocationManager.GPS_PROVIDER.equals(l.getProvider()) ? 1 : 2;
    }

    @Override
    public void onLocationChanged(Location l) {
        long at = l.getElapsedRealtimeNanos() / 1000000;
        int rank = rank(l);
        if (at <= lastAt) return;
        // La red salta cientos de metros: navegando solo se usa si el GPS lleva medio minuto callado
        long patience = rank == 2 ? (nav ? 30000 : 10000) : 3500;
        if (rank > lastRank && at - lastAt < patience) return;
        lastRank = rank;
        lastAt = at;
        send(l);
    }

    private void send(Location l) {
        if (Math.abs(l.getLatitude()) < 1e-6 && Math.abs(l.getLongitude()) < 1e-6) return;
        // La hora de algunos GPS viene mal: se calcula con el reloj del teléfono
        long t = System.currentTimeMillis() - Math.max(0, age(l));
        float speed = l.hasSpeed() ? l.getSpeed() : -1;
        float brg = l.hasBearing() && speed > 0.5f ? l.getBearing() : -1;
        declination = new GeomagneticField((float) l.getLatitude(), (float) l.getLongitude(), (float) l.getAltitude(), t).getDeclination();
        MainActivity.emit("loc", String.format(Locale.US, "{\"lat\":%.7f,\"lng\":%.7f,\"acc\":%.1f,\"speed\":%.2f,\"brg\":%.1f,\"t\":%d}",
                l.getLatitude(), l.getLongitude(), l.hasAccuracy() ? l.getAccuracy() : 50f, speed, brg, t));
    }

    @Override
    public void onProviderEnabled(String provider) {
        report();
    }

    @Override
    public void onProviderDisabled(String provider) {
        report();
    }

    @Override
    public void onStatusChanged(String provider, int status, Bundle extras) { // obligatorio antes de Android 11
    }

    // --- brújula ------------------------------------------------------------------------------------

    void compass(boolean want) {
        if (sm == null || compassOn == want) return;
        compassOn = want;
        if (!want) {
            sm.unregisterListener(this);
            return;
        }
        Sensor s = sm.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
        if (s == null) s = sm.getDefaultSensor(Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR);
        if (s != null) sm.registerListener(this, s, SensorManager.SENSOR_DELAY_UI);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onSensorChanged(SensorEvent e) {
        long now = SystemClock.uptimeMillis();
        if (now - headingAt < 100) return;
        headingAt = now;
        // Algunos Samsung dan más de cuatro valores y el cálculo falla
        SensorManager.getRotationMatrixFromVector(r, e.values.length > 4 ? Arrays.copyOf(e.values, 4) : e.values);
        int x = SensorManager.AXIS_X, y = SensorManager.AXIS_Y;
        switch (a.getWindowManager().getDefaultDisplay().getRotation()) {
            case Surface.ROTATION_90:
                x = SensorManager.AXIS_Y;
                y = SensorManager.AXIS_MINUS_X;
                break;
            case Surface.ROTATION_180:
                x = SensorManager.AXIS_MINUS_X;
                y = SensorManager.AXIS_MINUS_Y;
                break;
            case Surface.ROTATION_270:
                x = SensorManager.AXIS_MINUS_Y;
                y = SensorManager.AXIS_X;
                break;
            default:
        }
        SensorManager.remapCoordinateSystem(r, x, y, screen);
        // Tumbado manda el borde superior; de pie, hacia donde mira la cámara. Así no hay saltos entre ambos
        double east = screen[1] - screen[2] * screen[7], north = screen[4] - screen[5] * screen[7];
        float h = (float) (Math.toDegrees(Math.atan2(east, north)) + declination + 720) % 360;
        float diff = Math.abs(((h - heading) % 360 + 540) % 360 - 180);
        if (heading >= 0 && diff < 1.5f) return;
        heading = h;
        MainActivity.emit("heading", String.format(Locale.US, "%.1f", h));
    }

    @Override
    public void onAccuracyChanged(Sensor s, int accuracy) {
    }
}
