package android.webkit;
import java.io.*; import java.util.*;
public class WebResourceResponse { public final String mime, enc, reason; public final int code; public final Map<String, String> h; public final InputStream in; public WebResourceResponse(String m, String e, int c, String r, Map<String, String> h, InputStream i) { if (c < 100 || c > 599 || (c > 299 && c < 400) || r == null || r.trim().isEmpty()) throw new IllegalArgumentException("status " + c + " " + r); mime = m; enc = e; code = c; reason = r; this.h = h; in = i; } }
