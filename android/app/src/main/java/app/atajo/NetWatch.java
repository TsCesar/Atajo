package app.atajo;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.util.Log;

/**
 * Estado de la red para el modo híbrido: hay conexión, si es medida (datos móviles) y si Android la ha
 * validado (llega a internet de verdad, no solo a un wifi sin salida).
 *
 * Vale lo que trae cada aviso, sin volver a preguntar: justo al perder la red, Android puede seguir dando la de antes como activa. Como no
 * avisa dos veces, la aplicación se quedaba creyendo que había conexión.
 */
final class NetWatch extends ConnectivityManager.NetworkCallback {
    private final ConnectivityManager cm;
    private boolean registered;
    private String last = "";
    /** Ya ha llegado algún aviso: desde entonces cuentan estos dos, y no lo que diga getActiveNetwork(). */
    private boolean told;
    private Network now;
    private NetworkCapabilities caps;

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
        synchronized (this) {
            registered = false;
            told = false;
            now = null;
            caps = null;
        }
    }

    synchronized String state() {
        if (cm == null) return "{\"online\":true,\"metered\":false,\"validated\":true,\"type\":\"?\"}";
        NetworkCapabilities c = told ? caps : ask(cm.getActiveNetwork());
        boolean online = c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        boolean validated = online && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        boolean metered = c != null && !c.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
            && !(Build.VERSION.SDK_INT >= 30 && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_TEMPORARILY_NOT_METERED));
        String type = c == null ? "none" : c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ? "wifi" : c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) ? "cell" : c.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) ? "ethernet" : "other";
        return "{\"online\":" + online + ",\"metered\":" + metered + ",\"validated\":" + validated + ",\"type\":\"" + type + "\"}";
    }

    /** ¿Hay internet de verdad ahora mismo? */
    synchronized boolean good() {
        NetworkCapabilities c = cm == null ? null : told ? caps : ask(cm.getActiveNetwork());
        return c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    }

    private NetworkCapabilities ask(Network n) {
        return n == null ? null : cm.getNetworkCapabilities(n);
    }

    private synchronized void report() {
        String s = state();
        if (s.equals(last)) return;
        last = s;
        MainActivity.emit("net", s);
        if (good()) MainActivity.online();
    }

    @Override
    public synchronized void onAvailable(Network n) {
        told = true;
        now = n;
        // Desde Android 8 lo que se sabe de la red llega justo después. En Android 7 puede no llegar
        if (Build.VERSION.SDK_INT >= 26) return;
        caps = ask(n);
        report();
    }

    @Override
    public synchronized void onLost(Network n) {
        if (now != null && !now.equals(n)) return; // se ha pasado ya a otra
        told = true;
        now = null;
        caps = null;
        report();
    }

    @Override
    public synchronized void onCapabilitiesChanged(Network n, NetworkCapabilities c) {
        told = true;
        now = n;
        caps = c;
        report();
    }
}
