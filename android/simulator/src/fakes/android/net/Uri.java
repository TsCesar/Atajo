package android.net;
public class Uri { final String s; Uri(String s) { this.s = s; } public static Uri parse(String s) { if (s == null) throw new NullPointerException("uriString"); return new Uri(s); }
    public static Uri fromParts(String a, String b, String c) { return new Uri(a + ":" + b.replace(" ", "%20") + (c == null ? "" : "#" + c)); }
    public String getScheme() { int i = s.indexOf(':'); return i < 0 ? null : s.substring(0, i); }
    public String getHost() { int i = s.indexOf("://"); if (i < 0) return null; String r = s.substring(i + 3); int j = r.length(); for (char c : new char[]{'/', '?', '#', ':'}) { int k = r.indexOf(c); if (k >= 0 && k < j) j = k; } return r.substring(0, j); }
    public String getPath() { int i = s.indexOf("://"); if (i < 0) return null; String r = s.substring(i + 3).split("[?#]")[0]; int k = r.indexOf('/'); try { return k < 0 ? "" : java.net.URLDecoder.decode(r.substring(k).replace("+", "%2B"), "UTF-8"); } catch (Exception e) { throw new RuntimeException(e); } }
    public String toString() { return s; }     public String getQueryParameter(String k) { int q = toString().indexOf('?'); if (q < 0) return null; for (String p : toString().substring(q + 1).split("#")[0].split("&")) { String[] x = p.split("=", 2); if (java.net.URLDecoder.decode(x[0], java.nio.charset.StandardCharsets.UTF_8).equals(k)) return x.length > 1 ? java.net.URLDecoder.decode(x[1], java.nio.charset.StandardCharsets.UTF_8) : ""; } return null; }
}
