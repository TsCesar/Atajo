package app.atajo;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Base64;
import android.util.Log;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * Mantiene viva la navegación con la pantalla apagada o en otra app: notificación con la próxima
 * maniobra, procesador despierto y un pulso por segundo para la página, que en segundo plano
 * tiene los temporizadores frenados.
 */
public class NavService extends Service {
    private static final int ID = 7, CUT = 8;
    private static final String CHANNEL = "nav", CHANNEL_CUT = "cortada";
    private static final String END = "app.atajo.END";

    private static boolean running;
    /**
     * Arranque pedido y aún sin atender. Si en ese hueco se termina la ruta no se puede parar desde fuera (Android cierra la app si
     * un servicio pedido en primer plano se para antes de estarlo): se para él mismo nada más arrancar.
     */
    private static boolean asked;
    private static boolean wanted;
    private static String title = "";
    private static String text = "";
    private static String brief = "";
    private static Bitmap arrow;
    /** Adónde se va, por si hay que decirlo en el aviso de ruta cortada */
    private static String to = "";

    private int beats;
    private final Handler h = new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock lock;
    private final Runnable beat = new Runnable() {
        @Override
        public void run() {
            MainActivity.emit("tick", String.format(java.util.Locale.US, "%d", Locator.clock()));
            if (++beats % 10 == 0) Trip.beat(NavService.this);
            h.postDelayed(this, 1000);
        }
    };

    static void start(Context c) {
        wanted = asked = true;
        Trip.begin(c, to);
        seen(c);
        try {
            Intent i = new Intent(c, NavService.class);
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i);
            else c.startService(i);
        } catch (RuntimeException e) { // el sistema no deja arrancar servicios en este momento
            asked = false;
            Log.w(MainActivity.TAG, e);
        }
    }

    /** El permiso de ubicación ha llegado con la ruta ya empezada: el servicio no pudo arrancar entonces, y arranca ahora. */
    static void ensure(Context c) {
        if (!running) start(c);
    }

    /** Lo que dirá la notificación de un viaje que empieza. */
    static void prepare(String json) {
        arrow = null;
        read(json);
        to = text;
    }

    static void update(Context c, String json) {
        read(json);
        refresh(c);
    }

    static void refresh(Context c) {
        if (!running) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(NOTIFICATION_SERVICE);
        try {
            nm.notify(ID, build(c));
        } catch (RuntimeException e) {
            Log.w(MainActivity.TAG, e);
        }
    }

    static void stop(Context c) {
        wanted = false;
        Trip.end(c);
        if (!asked) c.stopService(new Intent(c, NavService.class));
    }

    private static void read(String json) {
        try {
            JSONObject o = new JSONObject(json);
            title = o.optString("title");
            text = o.optString("text");
            brief = o.optString("brief");
            String png = o.optString("png");
            if (png.length() > 0) {
                byte[] b = Base64.decode(png, Base64.DEFAULT);
                arrow = BitmapFactory.decodeByteArray(b, 0, b.length);
            }
        } catch (JSONException e) {
            Log.w(MainActivity.TAG, e);
        } catch (IllegalArgumentException e) {
            Log.w(MainActivity.TAG, e);
        }
    }

    @SuppressWarnings("deprecation")
    private static Notification build(Context c) {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        Intent open = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        Intent end = new Intent(c, NavService.class).setAction(END);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_nav)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setColor(c.getColor(R.color.road))
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setCategory(Notification.CATEGORY_NAVIGATION)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(PendingIntent.getActivity(c, 0, open, flags))
                .addAction(new Notification.Action.Builder((Icon) null, Lang.text(c, R.string.end), PendingIntent.getService(c, 1, end, flags)).build());
        if (arrow != null) b.setLargeIcon(arrow);
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        if (Build.VERSION.SDK_INT >= 36) {
            // Android 16: aviso destacado, con la distancia a la maniobra en la barra de estado
            b.getExtras().putBoolean("android.requestPromotedOngoing", true);
            if (brief.length() > 0) b.setShortCriticalText(brief);
        }
        return b.build();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, Lang.text(this, R.string.channel), NotificationManager.IMPORTANCE_LOW);
            ch.setDescription(Lang.text(this, R.string.channel_desc));
            ch.setShowBadge(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(ch);
        }
    }

    @Override
    public int onStartCommand(Intent i, int flags, int startId) {
        if (i != null && END.equals(i.getAction())) {
            MainActivity.emit("endtrip", "null");
            if (!MainActivity.alive()) {
                Trip.end(this);
                stopSelf();
            }
            return START_NOT_STICKY;
        }
        if (i == null) {
            // Android cerró la aplicación entera y ha vuelto a levantar el servicio. Si la ventana también ha vuelto y sigue la ruta, no hay más que hacer
            if (!MainActivity.takesUp()) interrupted();
            stopSelf(startId);
            return START_NOT_STICKY;
        }
        asked = false;
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(ID, build(this), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            else startForeground(ID, build(this));
        } catch (RuntimeException e) { // permiso de ubicación retirado justo ahora
            Log.w(MainActivity.TAG, e);
            stopSelf();
            return START_NOT_STICKY;
        }
        running = true;
        if (!wanted) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (lock == null) {
            lock = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Atajo:nav");
            lock.setReferenceCounted(false);
            lock.acquire(12 * 3600 * 1000L);
            h.postDelayed(beat, 1000);
        }
        return START_STICKY;
    }

    /**
     * Quien guía es la página, y Android no deja abrirla desde un servicio: se avisa con sonido, para que quien conduce sepa que se ha quedado
     * sin indicaciones. Al tocar el aviso sigue la ruta.
     */
    @SuppressWarnings("deprecation")
    private void interrupted() {
        String where = Trip.to(this);
        if (where == null) return;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_CUT, Lang.text(this, R.string.channel_cut), NotificationManager.IMPORTANCE_HIGH);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(this, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).putExtra(MainActivity.AGAIN, true);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL_CUT) : new Notification.Builder(this).setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
        String say = where.length() > 0 ? Lang.text(this, R.string.cut_to, where) : Lang.text(this, R.string.cut_tap);
        b.setSmallIcon(R.drawable.ic_nav)
                .setContentTitle(Lang.text(this, R.string.cut))
                .setContentText(say)
                .setStyle(new Notification.BigTextStyle().bigText(say))
                .setColor(getColor(R.color.road))
                .setAutoCancel(true)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(PendingIntent.getActivity(this, 2, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        try {
            nm.notify(CUT, b.build());
        } catch (RuntimeException e) {
            Log.w(MainActivity.TAG, e);
        }
    }

    /** Con la ventana otra vez abierta o la ruta en marcha, el aviso de ruta cortada sobra. */
    static void seen(Context c) {
        ((NotificationManager) c.getSystemService(NOTIFICATION_SERVICE)).cancel(CUT);
    }

    /** Si se cierra la app desde recientes, la ruta termina. */
    @Override
    public void onTaskRemoved(Intent root) {
        Trip.end(this);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        running = false;
        h.removeCallbacks(beat);
        if (lock != null && lock.isHeld()) lock.release();
        lock = null;
        // Por si una actualización llegó justo después de parar
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancel(ID);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent i) {
        return null;
    }
}
