package app.atajo;

import android.content.Context;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Handler;
import android.os.PowerManager;
import android.util.Log;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * Batería y temperatura para el modo gráfico automático: modo ahorro del sistema, nivel de batería,
 * si está cargando y estado térmico (Android 10+). Se consulta una vez por minuto mientras la app
 * está a la vista, sin receptores registrados: es lo más barato y no necesita permisos.
 */
final class PowerWatch implements Runnable {
    private static final long EVERY_MS = 60_000;
    private final PowerManager pm;
    private final BatteryManager bm;
    private final Handler ui;
    private boolean on;
    private String last = "";

    PowerWatch(Context c, Handler ui) {
        pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        bm = (BatteryManager) c.getSystemService(Context.BATTERY_SERVICE);
        this.ui = ui;
    }

    String state() {
        JSONObject o = new JSONObject();
        try {
            o.put("save", pm != null && pm.isPowerSaveMode());
            int level = -1;
            boolean charging = false;
            if (bm != null) {
                level = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
                if (level < 0 || level > 100) level = -1; // Integer.MIN_VALUE si el sistema no lo sabe
                if (Build.VERSION.SDK_INT >= 23) charging = bm.isCharging();
            }
            o.put("level", level);
            o.put("charging", charging);
            o.put("thermal", Build.VERSION.SDK_INT >= 29 && pm != null ? pm.getCurrentThermalStatus() : -1);
        } catch (JSONException | RuntimeException e) {
            Log.w(MainActivity.TAG, e);
        }
        return o.toString();
    }

    void start() {
        if (on) return;
        on = true;
        ui.post(this);
    }

    void stop() {
        on = false;
        ui.removeCallbacks(this);
    }

    @Override
    public void run() {
        if (!on) return;
        String s = state();
        if (!s.equals(last)) {
            last = s;
            MainActivity.emit("power", s);
        }
        ui.postDelayed(this, EVERY_MS);
    }
}
