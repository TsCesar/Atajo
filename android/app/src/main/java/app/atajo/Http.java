package app.atajo;

import android.util.Log;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.util.Collections;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/**
 * Peticiones a los servicios de datos. Van por aquí y no por la página para identificarse con el
 * nombre de la app y no depender de CORS. El cuerpo se guarda hasta que la página lo recoge en /__res/id.
 */
final class Http {
    /**
     * Identificación en cada petición, con forma de contacto, como piden las políticas de uso de
     * Nominatim, FOSSGIS y Wikimedia. La versión real la pone MainActivity al arrancar.
     */
    static volatile String AGENT = agent("2");

    static String agent(String version) {
        return "Atajo/" + version + " (+https://github.com/TsCesar/Atajo; app.atajo)";
    }
    private static final int MAX = 48 * 1024 * 1024;

    static final class Body {
        final byte[] data;
        final String mime;
        final String charset;

        Body(byte[] data, String type) {
            this.data = data;
            String m = "application/octet-stream", c = "utf-8";
            if (type != null) {
                String[] parts = type.split(";");
                if (parts[0].trim().length() > 0) m = parts[0].trim();
                for (String p : parts) if (p.trim().toLowerCase().startsWith("charset=")) c = p.trim().substring(8).replace("\"", "");
            }
            mime = m;
            charset = c;
        }
    }

    /**
     * Hilos para las peticiones. La página limita cuántas van a cada servidor (web/src/api/http.ts), así que
     * uno colgado no puede quedarse con todos. Los que sobran se cierran solos.
     */
    private final ExecutorService pool = threads(24);

    private static ExecutorService threads(int n) {
        ThreadPoolExecutor p = new ThreadPoolExecutor(n, n, 20, TimeUnit.SECONDS, new LinkedBlockingQueue<Runnable>());
        p.allowCoreThreadTimeOut(true);
        return p;
    }
    private final ExecutorService cutter = Executors.newSingleThreadExecutor();
    /** Respuestas que la página aún no ha recogido. Con límite, por si alguna se queda sin dueño al cancelar. */
    private final Map<String, Body> done = Collections.synchronizedMap(new LinkedHashMap<String, Body>() {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Body> e) {
            return size() > 80;
        }
    });
    private final Map<Integer, HttpURLConnection> live = new ConcurrentHashMap<Integer, HttpURLConnection>();
    private final Map<Integer, Boolean> cancelled = Collections.synchronizedMap(new LinkedHashMap<Integer, Boolean>() {
        @Override
        protected boolean removeEldestEntry(Map.Entry<Integer, Boolean> e) {
            return size() > 400;
        }
    });

    Body take(String id) {
        return done.remove(id);
    }

    void request(final int id, final String method, final String url, final String headers, final String body, final int timeout) {
        try {
            pool.execute(new Runnable() {
                @Override
                public void run() {
                    int status = 0;
                    String error = null;
                    try {
                        status = run1(id, method, url, headers, body, timeout);
                    } catch (SocketTimeoutException e) {
                        error = "timeout";
                    } catch (Throwable e) { // incluida la falta de memoria: falla esta petición, no la app
                        error = "offline";
                        Log.w(MainActivity.TAG, "HTTP " + e + " " + url.split("\\?")[0]);
                    } finally {
                        live.remove(id);
                    }
                    if (cancelled.remove(id) != null) {
                        done.remove(String.valueOf(id));
                        return;
                    }
                    MainActivity.emit("http", "{\"id\":" + id + ",\"status\":" + status + (error == null ? "" : ",\"error\":\"" + error + "\"") + "}");
                }
            });
        } catch (RejectedExecutionException e) {
            Log.w(MainActivity.TAG, e);
        }
    }

    private int run1(int id, String method, String url, String headers, String body, int timeout) throws IOException, JSONException {
        if (!url.startsWith("https://")) throw new IOException("solo https");
        if (cancelled.containsKey(id)) return 0;
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        live.put(id, c);
        c.setConnectTimeout(Math.min(timeout, 12000));
        c.setReadTimeout(timeout);
        c.setRequestMethod(method);
        c.setRequestProperty("User-Agent", AGENT);
        c.setRequestProperty("Accept-Language", "es-ES,es;q=0.9");
        boolean wantUrl = false;
        JSONObject h = new JSONObject(headers);
        for (Iterator<String> it = h.keys(); it.hasNext(); ) {
            String k = it.next();
            if (k.equals("X-Atajo-Final-Url")) wantUrl = true;
            else c.setRequestProperty(k, h.getString(k));
        }
        try {
            if (body != null) {
                byte[] b = body.getBytes("UTF-8");
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(b.length);
                OutputStream o = c.getOutputStream();
                o.write(b);
                o.close();
            }
            int status = c.getResponseCode();
            InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream(32768);
            if (wantUrl) out.write((c.getURL() + "\n").getBytes("UTF-8"));
            if (in != null) {
                byte[] buf = new byte[32768];
                for (int n; (n = in.read(buf)) > 0; ) {
                    out.write(buf, 0, n);
                    if (out.size() > MAX) throw new IOException("respuesta demasiado grande");
                    if (wantUrl && out.size() > 4096) break;
                }
                in.close();
            }
            done.put(String.valueOf(id), new Body(out.toByteArray(), c.getContentType()));
            return status;
        } finally {
            c.disconnect();
        }
    }

    void cancel(int id) {
        cancelled.put(id, Boolean.TRUE);
        final HttpURLConnection c = live.get(id);
        if (c == null) return;
        try {
            cutter.execute(new Runnable() {
                @Override
                public void run() {
                    c.disconnect();
                }
            });
        } catch (RejectedExecutionException e) {
            Log.w(MainActivity.TAG, e);
        }
    }

    void close() {
        pool.shutdownNow();
        cutter.shutdownNow();
        done.clear();
    }
}
