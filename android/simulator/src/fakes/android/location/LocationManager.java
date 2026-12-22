package android.location;
import java.util.*; import java.util.concurrent.*; import android.os.*;
public class LocationManager { public static final String GPS_PROVIDER = "gps", NETWORK_PROVIDER = "network"; public final Map<String, Long> subs = new ConcurrentHashMap<>(); public final Map<String, Location> last = new ConcurrentHashMap<>(); LocationListener l; Executor ex;
    static boolean fine() { return Sys.granted.contains("android.permission.ACCESS_FINE_LOCATION"); } static boolean coarse() { return fine() || Sys.granted.contains("android.permission.ACCESS_COARSE_LOCATION"); }
    void need(String p) { if (!coarse() || (p.equals("gps") && !fine() && Build.VERSION.SDK_INT < 31)) throw new SecurityException(p); }
    public boolean isLocationEnabled() { if (Build.VERSION.SDK_INT < 28) throw new NoSuchMethodError(); return Sys.locationOn; } public boolean isProviderEnabled(String p) { return Sys.locationOn; } public boolean hasProvider(String p) { if (Build.VERSION.SDK_INT < 31) throw new NoSuchMethodError(); return getAllProviders().contains(p); }
    public List<String> getAllProviders() { return Build.VERSION.SDK_INT >= 31 ? Arrays.asList("passive", "network", "fused", "gps") : Arrays.asList("passive", "network", "gps"); }
    public void requestLocationUpdates(String p, long ms, float m, LocationListener l) { Sys.needMain("requestLocationUpdates"); need(p); subs.put(p, ms); this.l = l; }
    public void requestLocationUpdates(String p, LocationRequest q, Executor e, LocationListener l) { if (Build.VERSION.SDK_INT < 31) throw new NoSuchMethodError(); need(p); subs.put(p, q.ms); this.l = l; ex = e; }
    public void removeUpdates(LocationListener l) { subs.clear(); } public Location getLastKnownLocation(String p) { need(p); return last.get(p); }
    public void push(final Location x) { last.put(x.p, x); if (subs.containsKey(x.p)) Sys.MAIN.execute(Sys.safe(() -> { if (subs.containsKey(x.p)) l.onLocationChanged(x); })); }
    public void toggle(final boolean on) { Sys.locationOn = on; final LocationListener k = l; if (k != null && !subs.isEmpty()) Sys.MAIN.execute(Sys.safe(() -> { if (on) k.onProviderEnabled("gps"); else k.onProviderDisabled("gps"); })); } }
