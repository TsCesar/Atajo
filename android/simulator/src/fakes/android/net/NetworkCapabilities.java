package android.net;
public class NetworkCapabilities { public static final int NET_CAPABILITY_INTERNET = 12, NET_CAPABILITY_VALIDATED = 16, TRANSPORT_CELLULAR = 0, TRANSPORT_WIFI = 1, TRANSPORT_ETHERNET = 3;
    public boolean hasCapability(int c) { return ConnectivityManager.online; } public boolean hasTransport(int t) { return t == TRANSPORT_WIFI ? ConnectivityManager.wifi : t == TRANSPORT_CELLULAR && !ConnectivityManager.wifi; } }
