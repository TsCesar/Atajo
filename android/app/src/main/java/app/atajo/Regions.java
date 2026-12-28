package app.atajo;

import android.content.Context;
import android.os.StatFs;
import android.webkit.WebResourceResponse;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.GZIPInputStream;

/**
 * Regiones descargadas para usar sin conexión: viven en files/regiones/&lt;id&gt;/ (region.json,
 * routing.bin.gz, search.json.gz y, si lo hay, map.pmtiles). La WebView las pide como
 * https://appassets.androidplatform.net/regiones/&lt;id&gt;/&lt;fichero&gt;: los .gz se sirven ya
 * descomprimidos y los demás admiten peticiones por rangos (para leer el mapa a trozos).
 */
final class Regions {
    static final Pattern ID = Pattern.compile("^[a-z0-9][a-z0-9-]{0,63}$");
    static final Pattern FILE = Pattern.compile("^[a-z0-9][a-z0-9._-]{0,63}$");
    private static final Pattern RANGE = Pattern.compile("^bytes=(\\d+)-(\\d*)$");

    private Regions() {}

    static File root(Context c) {
        File f = new File(c.getFilesDir(), "regiones");
        if (!f.isDirectory()) f.mkdirs();
        return f;
    }

    static boolean validId(String id) {
        return id != null && ID.matcher(id).matches();
    }

    static boolean validFile(String name) {
        return name != null && FILE.matcher(name).matches() && !name.contains("..");
    }

    /** Las regiones instaladas: sus region.json con el espacio que ocupan (`disk`). */
    static String list(Context c) {
        JSONArray out = new JSONArray();
        File[] dirs = root(c).listFiles();
        if (dirs == null) return "[]";
        for (File d : dirs) {
            if (!d.isDirectory() || !validId(d.getName())) continue;
            File m = new File(d, "region.json");
            if (!m.isFile()) continue;
            try {
                JSONObject j = new JSONObject(new String(read(m), "UTF-8"));
                j.put("disk", size(d));
                out.put(j);
            } catch (Exception e) {
                // Una región dañada no impide ver las demás
            }
        }
        return out.toString();
    }

    static boolean delete(Context c, String id) {
        if (!validId(id)) return false;
        File d = new File(root(c), id);
        return d.exists() && deleteTree(d);
    }

    /**
     * Comprueba la huella de cada fichero de una región instalada: un corte de luz al escribir o una memoria gastada pueden estropear uno
     * sin que cambie de tamaño. Tarda (hay que leerlo todo), así que va en su propio hilo y avisa al acabar.
     */
    static void check(final Context c, final String id) {
        if (!validId(id)) return;
        new Thread(new Runnable() {
            @Override
            public void run() {
                JSONArray bad = new JSONArray();
                File d = new File(root(c), id);
                try {
                    JSONObject files = new JSONObject(new String(read(new File(d, "region.json")), "UTF-8")).getJSONObject("files");
                    for (java.util.Iterator<?> k = files.keys(); k.hasNext(); ) {
                        String n = String.valueOf(k.next());
                        JSONObject f = files.getJSONObject(n);
                        File x = new File(d, n);
                        if (!validFile(n) || !x.isFile() || x.length() != f.getLong("size") || !f.optString("sha256").equalsIgnoreCase(Downloads.sha256(x))) bad.put(n);
                    }
                } catch (Exception e) {
                    bad.put("region.json");
                }
                try {
                    MainActivity.emit("regioncheck", new JSONObject().put("id", id).put("bad", bad).toString());
                } catch (Exception e) {
                    Log2.w("comprobación de " + id + ": " + e);
                }
            }
        }, "atajo-comprobar").start();
    }

    static String storage(Context c) {
        try {
            StatFs s = new StatFs(c.getFilesDir().getPath());
            JSONObject j = new JSONObject();
            j.put("free", s.getAvailableBytes());
            j.put("total", s.getTotalBytes());
            j.put("regions", size(root(c)));
            j.put("cache", size(c.getCacheDir()));
            return j.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    /** Sirve /regiones/&lt;id&gt;/&lt;fichero&gt; a la WebView. */
    static WebResourceResponse serve(Context c, String path, Map<String, String> req) {
        Map<String, String> h = new HashMap<String, String>();
        h.put("Cache-Control", "no-store");
        String[] p = path.split("/");
        if (p.length != 4 || !validId(p[2]) || !validFile(p[3])) return notFound(h);
        File dir = new File(root(c), p[2]);
        File f = new File(dir, p[3]);
        File gz = new File(dir, p[3] + ".gz");
        String mime = p[3].endsWith(".json") ? "application/json" : "application/octet-stream";
        try {
            if (f.isFile()) {
                long len = f.length();
                String range = req == null ? null : header(req, "Range");
                Matcher m = range == null ? null : RANGE.matcher(range.trim());
                h.put("Accept-Ranges", "bytes");
                if (m != null && m.matches()) {
                    long a = Long.parseLong(m.group(1));
                    long b = m.group(2).isEmpty() ? len - 1 : Math.min(len - 1, Long.parseLong(m.group(2)));
                    if (a > b || a >= len) {
                        h.put("Content-Range", "bytes */" + len);
                        return new WebResourceResponse(mime, null, 416, "Range Not Satisfiable", h, new ByteArrayInputStream(new byte[0]));
                    }
                    byte[] buf = new byte[(int) Math.min(Integer.MAX_VALUE - 8, b - a + 1)];
                    RandomAccessFile r = new RandomAccessFile(f, "r");
                    try {
                        r.seek(a);
                        r.readFully(buf);
                    } finally {
                        r.close();
                    }
                    h.put("Content-Range", "bytes " + a + "-" + b + "/" + len);
                    h.put("Content-Length", String.valueOf(buf.length));
                    return new WebResourceResponse(mime, null, 206, "Partial Content", h, new ByteArrayInputStream(buf));
                }
                h.put("Content-Length", String.valueOf(len));
                return new WebResourceResponse(mime, null, 200, "OK", h, new BufferedInputStream(new FileInputStream(f), 65536));
            }
            if (gz.isFile()) {
                InputStream in = new GZIPInputStream(new BufferedInputStream(new FileInputStream(gz), 65536), 65536);
                return new WebResourceResponse(mime, null, 200, "OK", h, in);
            }
        } catch (IOException e) {
            Log2.w("región " + path + ": " + e);
        }
        return notFound(h);
    }

    private static String header(Map<String, String> h, String name) {
        for (Map.Entry<String, String> e : h.entrySet()) if (name.equalsIgnoreCase(e.getKey())) return e.getValue();
        return null;
    }

    private static WebResourceResponse notFound(Map<String, String> h) {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
    }

    static byte[] read(File f) throws IOException {
        FileInputStream in = new FileInputStream(f);
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream((int) Math.max(64, f.length()));
            byte[] b = new byte[8192];
            int n;
            while ((n = in.read(b)) > 0) out.write(b, 0, n);
            return out.toByteArray();
        } finally {
            in.close();
        }
    }

    static long size(File f) {
        if (f.isFile()) return f.length();
        long s = 0;
        File[] l = f.listFiles();
        if (l != null) for (File x : l) s += size(x);
        return s;
    }

    static boolean deleteTree(File f) {
        File[] l = f.listFiles();
        if (l != null) for (File x : l) deleteTree(x);
        return f.delete();
    }

    /** Registro mínimo sin depender de MainActivity (también lo usa el hilo de descargas). */
    static final class Log2 {
        static void w(String s) {
            android.util.Log.w(MainActivity.TAG, s);
        }
    }
}
