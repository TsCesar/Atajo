package android.os;
/** Batería simulada: nivel y carga se cambian desde el arnés (sys power). */
public class BatteryManager {
    public static final int BATTERY_PROPERTY_CAPACITY = 4;
    public static volatile int level = 80; public static volatile boolean charging = false;
    public int getIntProperty(int id) { return id == BATTERY_PROPERTY_CAPACITY ? level : Integer.MIN_VALUE; }
    public boolean isCharging() { if (Build.VERSION.SDK_INT < 23) throw new NoSuchMethodError("isCharging"); return charging; }
}
