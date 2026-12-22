package android.net;
import android.os.*;
public class ConnectivityManager { public static volatile boolean online = true, metered = false, wifi = true; public NetworkCallback cb;
    public static class NetworkCallback { public void onAvailable(Network n) {} public void onLost(Network n) {} public void onCapabilitiesChanged(Network n, NetworkCapabilities c) {} }
    public void registerDefaultNetworkCallback(NetworkCallback c) { cb = c; } public void unregisterNetworkCallback(NetworkCallback c) { if (cb == c) cb = null; }
    public Network getActiveNetwork() { return online ? new Network() : null; } public NetworkCapabilities getNetworkCapabilities(Network n) { return n == null ? null : new NetworkCapabilities(); } public boolean isActiveNetworkMetered() { return metered; }
    public void change(boolean on, boolean wifi_, boolean meter) { online = on; wifi = wifi_; metered = meter; final NetworkCallback c = cb; if (c != null) Sys.MAIN.execute(Sys.safe(() -> { if (on) c.onCapabilitiesChanged(new Network(), new NetworkCapabilities()); else c.onLost(new Network()); })); } }
