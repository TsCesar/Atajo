package android.app;
import android.os.*;
public class NotificationManager { public static final int IMPORTANCE_LOW = 2, IMPORTANCE_HIGH = 4; static boolean channel; public static boolean enabled = true; public static Notification last;
    public boolean areNotificationsEnabled() { return enabled; }
    public void createNotificationChannel(NotificationChannel c) { if (Build.VERSION.SDK_INT < 26) throw new NoSuchMethodError(); channel = true; }
    /** El aviso de ruta cortada va aparte del de la navegación. */ public static volatile Notification cut;
    public void notify(int id, Notification n) { if (id == 8) { if (Build.VERSION.SDK_INT >= 26 && n.channel == null) throw new RuntimeException("sin canal"); cut = n; Sys.log("aviso " + n.title + " | " + n.text); } else show(n); } public void cancel(int id) { if (id == 8) cut = null; else Sys.notification = ""; }
    static void show(Notification n) { if (Build.VERSION.SDK_INT >= 26 && (!channel || n.channel == null)) throw new RuntimeException("Bad notification for startForeground: sin canal"); if (n.icon == 0) throw new IllegalArgumentException("Invalid notification (no valid small icon)"); last = n; Sys.notification = n.title + " | " + n.text + " | " + n.actions.keySet() + (n.large == null ? " | sin icono" : " | " + n.large.getWidth() + "px") + " | " + n.brief; } }
