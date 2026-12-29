package android.view;
import android.content.Context; import android.os.*;
public class View { public static final int OVER_SCROLL_NEVER = 2, SYSTEM_UI_FLAG_LAYOUT_STABLE = 0x100, SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN = 0x400, SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION = 0x200, SYSTEM_UI_FLAG_LIGHT_STATUS_BAR = 0x2000, SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR = 0x10;
    public interface OnApplyWindowInsetsListener { WindowInsets onApplyWindowInsets(View v, WindowInsets i); }
    public OnApplyWindowInsetsListener insets; int sys; public int padBottom;
    public View(Context c) { if (c == null) throw new NullPointerException("context"); Sys.needMain("new " + getClass().getSimpleName()); }
    public void setOnApplyWindowInsetsListener(OnApplyWindowInsetsListener l) { insets = l; } public void setPadding(int l, int t, int r, int b) { padBottom = b; } public void setBackgroundColor(int c) {} public void setOverScrollMode(int m) {} public void setVerticalScrollBarEnabled(boolean b) {} public void setHorizontalScrollBarEnabled(boolean b) {}
    final Handler h = new Handler(Looper.getMainLooper()); public void requestApplyInsets() { Sys.needMain("requestApplyInsets"); } public void requestLayout() { Sys.needMain("requestLayout"); } public void invalidate() { Sys.needMain("invalidate"); } public boolean post(Runnable r) { return h.post(r); } public boolean postDelayed(Runnable r, long ms) { return h.postDelayed(r, ms); } public boolean removeCallbacks(Runnable r) { h.removeCallbacks(r); return true; }
    public int getSystemUiVisibility() { return sys; } public void setSystemUiVisibility(int s) { sys = s; Sys.log("barras ui " + Integer.toHexString(s)); } }
