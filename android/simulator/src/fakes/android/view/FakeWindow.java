package android.view;
import android.content.*; import android.os.*;
public class FakeWindow extends Window { public View content; final View decor; int flags; boolean lightBars; final WindowManager.LayoutParams lp = new WindowManager.LayoutParams();
    public FakeWindow(Context c) { super(c); decor = new View(c); }
    public View getDecorView() { return decor; } public WindowManager.LayoutParams getAttributes() { return lp; } public void setAttributes(WindowManager.LayoutParams p) {} public void setStatusBarColor(int c) {} public void setNavigationBarColor(int c) {}
    public void addFlags(int f) { flags |= f; Sys.log("pantalla siempre encendida"); } public void clearFlags(int f) { flags &= ~f; Sys.log("pantalla normal"); }
    public void setDecorFitsSystemWindows(boolean b) { if (Build.VERSION.SDK_INT < 30) throw new NoSuchMethodError(); } public void setNavigationBarContrastEnforced(boolean b) { if (Build.VERSION.SDK_INT < 29) throw new NoSuchMethodError(); } public void setStatusBarContrastEnforced(boolean b) { if (Build.VERSION.SDK_INT < 29) throw new NoSuchMethodError(); }
    public WindowInsetsController getInsetsController() { if (Build.VERSION.SDK_INT < 30) throw new NoSuchMethodError(); return (WindowInsetsController) java.lang.reflect.Proxy.newProxyInstance(FakeWindow.class.getClassLoader(), new Class<?>[]{WindowInsetsController.class}, (p, m, a) -> { if (m.getName().equals("setSystemBarsAppearance")) Sys.log("barras " + a[0]); return null; }); }
    public static class Wm implements WindowManager { public Display getDefaultDisplay() { return new Display2(); } public void removeViewImmediate(View v) {} public void addView(View v, ViewGroup.LayoutParams p) {} public void updateViewLayout(View v, ViewGroup.LayoutParams p) {} public void removeView(View v) {} }
    static class Display2 extends Display { public int getRotation() { return 0; } } }
