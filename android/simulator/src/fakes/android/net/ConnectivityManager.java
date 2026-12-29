package android.net;
import android.os.*;
public class ConnectivityManager { public static volatile boolean online = true, metered = false, wifi = true; private static volatile Network active = new Network(); public NetworkCallback cb;
    public static class NetworkCallback { public void onAvailable(Network n) {} public void onLost(Network n) {} public void onCapabilitiesChanged(Network n, NetworkCapabilities c) {} }
    public void registerDefaultNetworkCallback(NetworkCallback c) { cb = c; if (online) { final Network n = active; Sys.MAIN.execute(Sys.safe(() -> { c.onAvailable(n); c.onCapabilitiesChanged(n, new NetworkCapabilities()); })); } }
    public void unregisterNetworkCallback(NetworkCallback c) { if (cb == c) cb = null; }
    public Network getActiveNetwork() { return online ? active : null; } public NetworkCapabilities getNetworkCapabilities(Network n) { return n == null || !online ? null : new NetworkCapabilities(); } public boolean isActiveNetworkMetered() { return metered; }
    /** Como Android: al pasar de una red a otra avisa de la nueva, y no de la perdida. Con «late», cuando llega el aviso de que se ha perdido la red, getActiveNetwork() la sigue dando un momento. */
    public void change(boolean on, boolean wifi_, boolean meter, boolean late) {
        final NetworkCallback c = cb; final Network old = active; final boolean other = on && (!online || wifi != wifi_);
        if (on) { if (other) active = new Network(); online = true; wifi = wifi_; metered = meter; final Network n = active; if (c != null) Sys.MAIN.execute(Sys.safe(() -> { if (other) c.onAvailable(n); c.onCapabilitiesChanged(n, new NetworkCapabilities()); })); return; }
        if (!online) return;
        if (!late) online = false;
        if (c != null) Sys.MAIN.execute(Sys.safe(() -> { c.onLost(old); online = false; })); else online = false;
        metered = meter; } }
