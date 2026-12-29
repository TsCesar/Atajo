package app.atajo;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

/**
 * Mantiene viva la app mientras se descarga una región aunque esté en segundo plano, con una
 * notificación de progreso. Se para sola cuando no queda nada que descargar.
 */
public class DownloadService extends Service {
    private static final int ID = 8;
    private static final String CHANNEL = "descargas";
    private static boolean running;
    /** Arranque pedido y aún sin atender: si la descarga acaba en ese hueco, el servicio se para él mismo al arrancar. */
    private static boolean asked;
    private static boolean wanted;
    private static String title = "";
    private static int percent;

    static void show(Context c, String name, int pct) {
        title = name == null ? "" : name;
        percent = Math.max(0, Math.min(100, pct));
        wanted = true;
        if (running) {
            try {
                ((NotificationManager) c.getSystemService(NOTIFICATION_SERVICE)).notify(ID, build(c));
            } catch (RuntimeException e) {
                Log.w(MainActivity.TAG, e);
            }
            return;
        }
        if (asked) return;
        asked = true;
        try {
            Intent i = new Intent(c, DownloadService.class);
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i);
            else c.startService(i);
        } catch (RuntimeException e) { // sin permiso para arrancar ahora (app en segundo plano): se sigue sin él
            asked = false;
            Log.w(MainActivity.TAG, e);
        }
    }

    static void hide(Context c) {
        wanted = false;
        if (running) c.stopService(new Intent(c, DownloadService.class));
    }

    @SuppressWarnings("deprecation")
    private static Notification build(Context c) {
        Intent open = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c);
        b.setSmallIcon(android.R.drawable.stat_sys_download)
                .setContentTitle(Lang.text(c, R.string.downloading, title))
                .setContentText(percent + " %")
                .setProgress(100, percent, false)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setCategory(Notification.CATEGORY_PROGRESS)
                .setContentIntent(PendingIntent.getActivity(c, 2, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return b.build();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, Lang.text(this, R.string.channel_dl), NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(ch);
        }
    }

    @Override
    public int onStartCommand(Intent i, int flags, int startId) {
        asked = false;
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(ID, build(this), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else startForeground(ID, build(this));
            running = true;
            if (!wanted) stopSelf();
        } catch (RuntimeException e) {
            Log.w(MainActivity.TAG, e);
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    /** Android 15 limita el tiempo de este tipo de servicio: se pausa y se avisa en vez de cerrarse a la fuerza. */
    @Override
    public void onTimeout(int startId, int type) {
        Log.w(MainActivity.TAG, "descarga: tiempo agotado en segundo plano");
        stopSelf();
    }

    @Override
    public void onDestroy() {
        running = false;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent i) {
        return null;
    }
}
