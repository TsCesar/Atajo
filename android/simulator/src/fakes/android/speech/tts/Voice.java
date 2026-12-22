package android.speech.tts;
import java.util.*;
public class Voice { final String n; final Locale l; final boolean net; final Set<String> f; public Voice(String n, Locale l, int q, int la, boolean net, Set<String> f) { this.n = n; this.l = l; this.net = net; this.f = f; } public String getName() { return n; } public Locale getLocale() { return l; } public boolean isNetworkConnectionRequired() { return net; } public Set<String> getFeatures() { return f; } }
