package app.atajo;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.util.Log;

/**
 * Estado de la red para el modo híbrido: hay conexión, si es medida (datos móviles) y si Android la ha
 * validado (llega a internet de verdad, no solo a un wifi sin salida).
 */
final class NetWatch extends ConnectivityManager.NetworkCallback {
    private final ConnectivityManager cm;
    private boolean registered;
    private String last = "";

    NetWatch(Context c) {
        cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
    }

    void start() {
        if (cm == null || registered) return;
        try {
            cm.registerDefaultNetworkCallback(this);
            registered = true;
        } catch (RuntimeException e) { // límite de callbacks por app o permiso ausente
            Log.w(MainActivity.TAG, e);
        }
        report();
    }

    void stop() {
        if (!registered) return;
        try {
            cm.unregisterNetworkCallback(this);
        } catch (RuntimeException e) {
            Log.w(MainActivity.TAG, e);
        }
        registered = false;
    }

    String state() {
        if (cm == null) return "{\"online\":true,\"metered\":false,\"validated\":true,\"type\":\"?\"}";
        Network n = cm.getActiveNetwork();
        NetworkCapabilities c = n == null ? null : cm.getNetworkCapabilities(n);
        boolean online = c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        boolean validated = online && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        boolean metered = cm.isActiveNetworkMetered();
        String type = c == null ? "none" : c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ? "wifi" : c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) ? "cell" : c.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) ? "ethernet" : "other";
        return "{\"online\":" + online + ",\"metered\":" + metered + ",\"validated\":" + validated + ",\"type\":\"" + type + "\"}";
    }

    private void report() {
        String s = state();
        if (s.equals(last)) return;
        last = s;
        MainActivity.emit("net", s);
    }

    @Override
    public void onAvailable(Network n) {
        report();
    }

    @Override
    public void onLost(Network n) {
        report();
    }

    @Override
    public void onCapabilitiesChanged(Network n, NetworkCapabilities c) {
        report();
    }
}
