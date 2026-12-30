package android.app;
import java.util.*; import android.content.*; import android.os.*; import android.view.*; import android.content.res.Configuration;
public class Activity extends android.view.ContextThemeWrapper {
    public static Activity live; public static final int RESULT_OK = -1;
    public Intent intent; final Window w = new Window2(this); public boolean onLock; public PictureInPictureParams pip; public int speechCode = -1;
    static class Window2 extends FakeWindow { Window2(Context c) { super(c); } }
    public Activity() { live = this; }
    protected void onCreate(Bundle b) {} protected void onStart() {} protected void onStop() {} protected void onResume() {} protected void onPause() {} protected void onDestroy() {} protected void onNewIntent(Intent i) {} protected void onUserLeaveHint() {} public void onBackPressed() {} protected void onActivityResult(int c, int r, Intent d) {}
    public void onRequestPermissionsResult(int c, String[] p, int[] r) {}
    public void onPictureInPictureModeChanged(boolean on, Configuration c) { if (Build.VERSION.SDK_INT < 26) throw new NoSuchMethodError(); }
    /** Número de tarea: otro en cada apertura, salvo que sea Android quien vuelve a crear la ventana. */
    public static int task = 0; public int getTaskId() { return task; }
    public Intent getIntent() { return intent; } public void setIntent(Intent i) { intent = i; }
    public Window getWindow() { return w; } public WindowManager getWindowManager() { return new FakeWindow.Wm(); }
    public final void runOnUiThread(Runnable r) { if (Sys.isMain()) r.run(); else Sys.MAIN.execute(Sys.safe(r)); }
    public void setContentView(View v) { Sys.needMain("setContentView"); w.getDecorView(); ((FakeWindow) w).content = v; }
    public SharedPreferences getPreferences(int m) { return getSharedPreferences("a", m); }
    public final void requestPermissions(String[] p, int code) { Sys.needMain("requestPermissions"); Sys.requested = code + ":" + String.join(",", p); Sys.log("pide permiso " + Sys.requested); }
    /** Como Android: tras el primer «no» se puede explicar; tras el segundo, ya no se enseña nada */ public boolean shouldShowRequestPermissionRationale(String p) { return Sys.refused == 1; }
    public boolean moveTaskToBack(boolean b) { Sys.needMain("moveTaskToBack"); Sys.log("a segundo plano"); return true; }
    public final void setVolumeControlStream(int s) {}
    public void setShowWhenLocked(boolean b) { if (Build.VERSION.SDK_INT < 27) throw new NoSuchMethodError(); onLock = b; }
    public void setPictureInPictureParams(PictureInPictureParams p) { if (Build.VERSION.SDK_INT < 26) throw new NoSuchMethodError(); if (!Sys.features.contains("android.software.picture_in_picture")) throw new IllegalStateException("sin PiP"); pip = p; Sys.log("pip " + (p == null ? null : p.auto)); }
    public boolean isInPictureInPictureMode() { return false; }
    public boolean enterPictureInPictureMode(PictureInPictureParams p) { if (Build.VERSION.SDK_INT < 26) throw new NoSuchMethodError(); Sys.log("entra en pip"); return true; }
    public void startActivityForResult(Intent i, int code) { Sys.needMain("startActivityForResult"); speechCode = code; Sys.log("abre " + i); }
    public android.window.OnBackInvokedCallback backCb;
    public android.window.OnBackInvokedDispatcher getOnBackInvokedDispatcher() {
        if (Build.VERSION.SDK_INT < 33) throw new NoSuchMethodError();
        return Back.of(this);
    }
    /** Aparte: en las versiones que no tienen esas clases, ni se carga. */
    static class Back {
        static android.window.OnBackInvokedDispatcher of(final Activity a) {
            return new android.window.OnBackInvokedDispatcher() {
                public void registerOnBackInvokedCallback(int p, android.window.OnBackInvokedCallback c) { Sys.needMain("registerOnBackInvokedCallback"); a.backCb = c; }
                public void unregisterOnBackInvokedCallback(android.window.OnBackInvokedCallback c) { if (a.backCb == c) a.backCb = null; }
            };
        }
    }
    // accesos para el arnés
    public void doCreate(Bundle b) { attachBaseContext(getApplicationContext()); onCreate(b); } public void onConfigurationChanged(Configuration c) {} public void doStart() { onStart(); } public void doResume() { onResume(); } public void doStop() { onStop(); } public void doDestroy() { onDestroy(); } public void doNew(Intent i) { onNewIntent(i); } public void doLeave() { onUserLeaveHint(); } public void doResult(int c, int r, Intent i) { onActivityResult(c, r, i); }
    public android.window.SplashScreen getSplashScreen() { if (android.os.Build.VERSION.SDK_INT < 31) throw new NoSuchMethodError(); return null; }
}
