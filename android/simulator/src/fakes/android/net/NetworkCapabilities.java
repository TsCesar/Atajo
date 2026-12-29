package android.net;
/** Lo que se sabe de la red en el momento del aviso. */
public class NetworkCapabilities { public static final int NET_CAPABILITY_NOT_METERED = 11, NET_CAPABILITY_INTERNET = 12, NET_CAPABILITY_VALIDATED = 16, NET_CAPABILITY_TEMPORARILY_NOT_METERED = 25, TRANSPORT_CELLULAR = 0, TRANSPORT_WIFI = 1, TRANSPORT_ETHERNET = 3;
    private final boolean on = ConnectivityManager.online, wifi = ConnectivityManager.wifi, metered = ConnectivityManager.metered;
    public boolean hasCapability(int c) { return c == NET_CAPABILITY_NOT_METERED ? !metered : c != NET_CAPABILITY_TEMPORARILY_NOT_METERED && on; } public boolean hasTransport(int t) { return t == TRANSPORT_WIFI ? wifi : t == TRANSPORT_CELLULAR && !wifi; } }
