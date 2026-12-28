package android.os;
public class PowerManager { public static final int PARTIAL_WAKE_LOCK = 1;
    public static volatile boolean ignoring = false; public boolean isIgnoringBatteryOptimizations(String p) { return ignoring; }
    public static volatile boolean saver = false; public static volatile int thermal = 0;
    public boolean isPowerSaveMode() { return saver; } public static volatile int location = 0;
    public int getLocationPowerSaveMode() { if (Build.VERSION.SDK_INT < 28) throw new NoSuchMethodError("getLocationPowerSaveMode"); return saver ? location : 0; }
    public int getCurrentThermalStatus() { if (Build.VERSION.SDK_INT < 29) throw new NoSuchMethodError("getCurrentThermalStatus"); return thermal; }
    public WakeLock newWakeLock(int l, String tag) { if (!Sys.granted.contains("android.permission.WAKE_LOCK")) throw new SecurityException("WAKE_LOCK"); return new WakeLock(); }
    public class WakeLock { public void acquire(long ms) { Sys.wake = true; } public void acquire() { Sys.wake = true; } public void release() { if (!Sys.wake) throw new RuntimeException("WakeLock under-locked"); Sys.wake = false; } public boolean isHeld() { return Sys.wake; } public void setReferenceCounted(boolean b) {} } }
