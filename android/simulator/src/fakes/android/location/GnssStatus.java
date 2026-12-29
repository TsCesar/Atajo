package android.location;
public class GnssStatus { final int n, used, loud; public GnssStatus(int n, int used) { this(n, used, used); } public GnssStatus(int n, int used, int loud) { this.n = n; this.used = used; this.loud = loud; } public float getCn0DbHz(int i) { return i < loud ? 34f : 12f; }
    public int getSatelliteCount() { return n; } public boolean usedInFix(int i) { return i < used; }
    public static abstract class Callback { public void onStarted() {} public void onStopped() {} public void onFirstFix(int ms) {} public void onSatelliteStatusChanged(GnssStatus s) {} } }
