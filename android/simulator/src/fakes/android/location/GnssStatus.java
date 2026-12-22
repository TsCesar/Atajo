package android.location;
public class GnssStatus { final int n, used; public GnssStatus(int n, int used) { this.n = n; this.used = used; }
    public int getSatelliteCount() { return n; } public boolean usedInFix(int i) { return i < used; }
    public static abstract class Callback { public void onStarted() {} public void onStopped() {} public void onFirstFix(int ms) {} public void onSatelliteStatusChanged(GnssStatus s) {} } }
