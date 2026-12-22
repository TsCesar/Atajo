package android.os;
public class PowerManager { public static final int PARTIAL_WAKE_LOCK = 1;
    public static volatile boolean ignoring = false; public boolean isIgnoringBatteryOptimizations(String p) { return ignoring; }
    public WakeLock newWakeLock(int l, String tag) { if (!Sys.granted.contains("android.permission.WAKE_LOCK")) throw new SecurityException("WAKE_LOCK"); return new WakeLock(); }
    public class WakeLock { public void acquire(long ms) { Sys.wake = true; } public void acquire() { Sys.wake = true; } public void release() { if (!Sys.wake) throw new RuntimeException("WakeLock under-locked"); Sys.wake = false; } public boolean isHeld() { return Sys.wake; } public void setReferenceCounted(boolean b) {} } }
