package app.atajo;

import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.Context;
import android.os.Build;
import android.util.Log;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.List;

/**
 * Señal en el disco de que hay una ruta en marcha. Android puede cerrar la aplicación entera sin decir nada: al actualizarse el WebView o los
 * servicios de Google, o por falta de memoria. Al volver hay que saber que la ruta no la terminó nadie.
 */
final class Trip {
    private static final String FILE = "ruta-en-marcha";
    /** La señal se renueva cada diez segundos: hasta los dos minutos se da por «acaba de cerrarse». */
    private static final long FRESH = 120000;
    /** Si se cierra otra vez enseguida de haber seguido sola, no se insiste: se pregunta. */
    private static final long LOOP = 180000;

    private Trip() {
    }

    private static File file(Context c) {
        return new File(c.getFilesDir(), FILE);
    }

    private static JSONObject read(File f) {
        try {
            FileInputStream in = new FileInputStream(f);
            try {
                byte[] b = new byte[4096];
                int n = in.read(b);
                return new JSONObject(new String(b, 0, Math.max(0, n), "UTF-8"));
            } finally {
                in.close();
            }
        } catch (IOException e) {
            return new JSONObject();
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    private static void write(File f, String to, long again) {
        try {
            FileOutputStream out = new FileOutputStream(f);
            try {
                out.write(new JSONObject().put("to", to.length() > 200 ? to.substring(0, 200) : to).put("again", again).toString().getBytes("UTF-8"));
            } finally {
                out.close();
            }
        } catch (IOException e) {
            Log.w(MainActivity.TAG, e);
        } catch (JSONException e) {
            Log.w(MainActivity.TAG, e);
        }
    }

    static void begin(Context c, String to) {
        File f = file(c);
        write(f, to, f.exists() ? read(f).optLong("again") : 0);
    }

    static void beat(Context c) {
        File f = file(c);
        if (f.exists()) f.setLastModified(System.currentTimeMillis());
    }

    static void end(Context c) {
        file(c).delete();
    }

    /** Adónde se iba, o null si no quedó ninguna ruta a medias. */
    static String to(Context c) {
        File f = file(c);
        return f.exists() ? read(f).optString("to") : null;
    }

    /** ¿Se sigue la ruta sin preguntar? `asked`: lo ha pedido la persona al tocar el aviso. */
    static boolean resume(Context c, boolean asked) {
        File f = file(c);
        if (!f.exists()) return false;
        JSONObject o = read(f);
        long now = System.currentTimeMillis();
        if (!asked && (Math.abs(now - f.lastModified()) > FRESH || now - o.optLong("again") < LOOP || closedByUser(c))) return false;
        write(f, o.optString("to"), now);
        return true;
    }

    /** Desde Android 11 se sabe por qué se cerró: si lo hizo la persona, se le pregunta. */
    private static boolean closedByUser(Context c) {
        if (Build.VERSION.SDK_INT < 30) return false;
        try {
            List<ApplicationExitInfo> l = ((ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE)).getHistoricalProcessExitReasons(c.getPackageName(), 0, 1);
            int r = l.isEmpty() ? 0 : l.get(0).getReason();
            return r == ApplicationExitInfo.REASON_USER_REQUESTED || r == ApplicationExitInfo.REASON_USER_STOPPED;
        } catch (RuntimeException e) {
            Log.w(MainActivity.TAG, e);
            return false;
        }
    }
}
