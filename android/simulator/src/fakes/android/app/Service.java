package android.app;
import java.util.*; import java.util.concurrent.*; import android.content.*; import android.os.*;
public abstract class Service extends ContextWrapper {
    public static final int START_STICKY = 1, START_NOT_STICKY = 2; public static final Map<Class<?>, Service> live = new ConcurrentHashMap<>(); boolean fg;
    /** Pedidos en primer plano que aún no lo están: pararlos desde fuera en ese hueco cierra la app, como en Android */
    static final Set<Class<?>> owed = ConcurrentHashMap.newKeySet();
    public Service() { super(null); }
    public void onCreate() {} public int onStartCommand(Intent i, int f, int id) { return 1; } public void onDestroy() {} public void onTaskRemoved(Intent i) {} public abstract IBinder onBind(Intent i);
    public final void startForeground(int id, Notification n) { startForeground(id, n, 0); }
    public final void startForeground(int id, Notification n, int type) {
        Sys.needMain("startForeground"); if (id == 0 || n == null) throw new IllegalArgumentException();
        if (Build.VERSION.SDK_INT >= 28 && !Sys.granted.contains("android.permission.FOREGROUND_SERVICE")) throw new SecurityException("FOREGROUND_SERVICE");
        if (Build.VERSION.SDK_INT >= 34 && type == 8 && !(Sys.granted.contains("android.permission.ACCESS_FINE_LOCATION") || Sys.granted.contains("android.permission.ACCESS_COARSE_LOCATION"))) throw new SecurityException("FGS type location requires permissions");
        if (Build.VERSION.SDK_INT >= 34 && type == 1 && !Sys.granted.contains("android.permission.FOREGROUND_SERVICE_DATA_SYNC")) throw new SecurityException("FGS type dataSync requires FOREGROUND_SERVICE_DATA_SYNC");
        if (Build.VERSION.SDK_INT >= 34 && type != 8 && type != 1) throw new RuntimeException("MissingForegroundServiceTypeException");
        fg = true; owed.remove(getClass()); NotificationManager.show(n); Sys.log("servicio en primer plano tipo " + type); }
    public final void stopSelf() { halt(getClass()); } public final void stopSelf(int id) { halt(getClass()); }
    /** Lo que hace Android con un servicio que pidió seguir cuando se cierra el proceso entero: lo levanta sin decirle nada. */
    public static void again(final Class<?> k) { Sys.MAIN.execute(Sys.safe(() -> { try { Service s = (Service) k.getDeclaredConstructor().newInstance(); live.put(k, s); s.onCreate(); s.onStartCommand(null, 0, 1); } catch (ReflectiveOperationException e) { throw new RuntimeException(e); } })); }
    public static ComponentName launch(Context c, final Intent i, final boolean mustFg) {
        Sys.needMain("startService"); final Class<?> k = i.cls; if (mustFg && !live.containsKey(k)) owed.add(k);
        Sys.MAIN.execute(Sys.safe(() -> { try { Service s = live.get(k); if (s == null) { s = (Service) k.getDeclaredConstructor().newInstance(); live.put(k, s); s.onCreate(); } s.onStartCommand(i, 0, 1); final Service x = s;
            if (mustFg) Sys.MAIN.schedule(Sys.safe(() -> { if (!x.fg) throw new RuntimeException("Context.startForegroundService() did not then call Service.startForeground()"); }), 3, TimeUnit.SECONDS); } catch (ReflectiveOperationException e) { throw new RuntimeException(e); } }));
        return null; }
    public static boolean halt(final Class<?> k) { if (owed.contains(k)) throw new RuntimeException("Context.startForegroundService() did not then call Service.startForeground() (parado antes de arrancar)"); Sys.MAIN.execute(Sys.safe(() -> { Service s = live.remove(k); if (s != null) { if (!s.fg) Sys.log("servicio parado sin primer plano"); s.onDestroy(); Sys.notification = ""; Sys.log("servicio destruido"); } })); return true; }
}
