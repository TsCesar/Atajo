package app.atajo;

import android.content.Context;
import android.net.ConnectivityManager;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;

/**
 * Descarga de regiones: un trabajo por región, uno detrás de otro, en un hilo propio.
 *
 * - Reanuda: cada fichero se escribe en .part y se pide con Range lo que falta.
 * - Pausa, reanudación y cancelación en cualquier momento.
 * - Solo con wifi (red no medida) si así se pide: con datos móviles espera sin gastar.
 * - Comprueba el SHA-256 de cada fichero antes de instalar; la región solo aparece completa.
 * - Una actualización sustituye a la región anterior de golpe, sin dejarla a medias.
 * - Los trabajos se guardan en disco: al volver a abrir la app siguen en pausa donde se quedaron.
 */
final class Downloads {
    interface Listener {
        /** Estado de un trabajo (JSON), unas cuatro veces por segundo como mucho. */
        void onJob(String json);

        /** Ha cambiado la lista de regiones instaladas. */
        void onRegions();

        /** Hay (o ya no hay) una descarga en marcha: para el servicio en primer plano. */
        void onActive(boolean active, String title, int percent);
    }

    static final class Part {
        String url, name, sha256;
        long size;
        /** Dónde empieza dentro de un fichero mayor; -1 si es un fichero entero. */
        long off = -1;
    }

    static final class Job {
        String id, name, manifest;
        final List<Part> files = new ArrayList<Part>();
        boolean wifiOnly;
        volatile String state = "queued";
        volatile boolean pause, cancel;
        volatile long done, total;
        volatile double speed;
        volatile String error = "";
    }

    private static Downloads instance;
    private final Context ctx;
    private final LinkedHashMap<String, Job> jobs = new LinkedHashMap<String, Job>();
    private Listener listener;
    private Thread worker;
    private long lastEmit;

    static synchronized Downloads get(Context c) {
        if (instance == null) instance = new Downloads(c.getApplicationContext() != null ? c.getApplicationContext() : c);
        return instance;
    }

    private Downloads(Context c) {
        ctx = c;
        load();
    }

    synchronized void setListener(Listener l) {
        listener = l;
    }

    // --- órdenes de la web -------------------------------------------------------------------------------

    synchronized void start(String json) throws Exception {
        JSONObject o = new JSONObject(json);
        String id = o.getString("id");
        if (!Regions.validId(id)) throw new IllegalArgumentException("identificador no válido");
        Job j = jobs.get(id);
        if (j == null) {
            j = new Job();
            j.id = id;
            j.name = o.optString("name");
            j.manifest = o.getJSONObject("manifest").toString();
            JSONArray fs = o.getJSONArray("files");
            if (fs.length() == 0 || fs.length() > 16) throw new IllegalArgumentException("lista de ficheros no válida");
            for (int i = 0; i < fs.length(); i++) {
                JSONObject f = fs.getJSONObject(i);
                Part p = new Part();
                p.url = f.getString("url");
                p.name = f.getString("name");
                p.sha256 = f.getString("sha256").toLowerCase(Locale.ROOT);
                p.size = f.getLong("size");
                p.off = f.optLong("off", -1);
                if (!known(p.url) || !Regions.validFile(p.name) || p.size <= 0 || p.size > 8L << 30 || p.off > 64L << 30 || !p.sha256.matches("^[0-9a-f]{64}$"))
                    throw new IllegalArgumentException("fichero no válido: " + p.name);
                j.files.add(p);
            }
            jobs.put(id, j);
        }
        j.wifiOnly = o.optBoolean("wifiOnly", j.wifiOnly);
        j.pause = false;
        j.cancel = false;
        j.error = "";
        if (!"downloading".equals(j.state) && !"verifying".equals(j.state)) j.state = "queued";
        recount(j);
        save();
        emit(j, true);
        kick();
    }

    /**
     * Solo se descarga de donde Atajo publica sus datos: las Releases de GitHub. Así, ni un catálogo alterado ni un fallo en
     * la página pueden hacer que el teléfono baje ficheros de otro sitio.
     */
    static boolean known(String url) {
        try {
            URL u = new URL(url);
            String h = u.getHost().toLowerCase(Locale.ROOT);
            return "https".equals(u.getProtocol()) && u.getUserInfo() == null && (u.getPort() == -1 || u.getPort() == 443)
                    && ("github.com".equals(h) || h.endsWith(".githubusercontent.com"));
        } catch (java.net.MalformedURLException e) {
            return false;
        }
    }

    synchronized void pause(String id) {
        Job j = jobs.get(id);
        if (j == null) return;
        j.pause = true;
        if ("queued".equals(j.state) || "waiting".equals(j.state) || "error".equals(j.state)) {
            j.state = "paused";
            emit(j, true);
        }
        save();
    }

    synchronized void cancel(String id) {
        Job j = jobs.get(id);
        if (j == null) return;
        j.cancel = true;
        if (worker == null || !"downloading".equals(j.state) && !"waiting".equals(j.state) && !"verifying".equals(j.state)) finishCancel(j);
    }

    synchronized String list() {
        JSONArray a = new JSONArray();
        for (Job j : jobs.values()) a.put(state(j));
        return a.toString();
    }

    // --- hilo de descarga ------------------------------------------------------------------------------

    private synchronized void kick() {
        if (worker != null && worker.isAlive()) return;
        worker = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    for (Job j; (j = next()) != null; ) process(j);
                } finally {
                    synchronized (Downloads.this) {
                        worker = null;
                    }
                    Listener l = listener;
                    if (l != null) l.onActive(false, "", 0);
                }
            }
        }, "atajo-descargas");
        worker.start();
    }

    private synchronized Job next() {
        for (Job j : jobs.values()) if ("queued".equals(j.state) && !j.pause) return j;
        return null;
    }

    private void process(Job j) {
        File tmp = new File(Regions.root(ctx), ".tmp-" + j.id);
        tmp.mkdirs();
        j.state = "downloading";
        recount(j);
        emit(j, true);
        for (Part f : j.files) {
            File dst = new File(tmp, f.name);
            if (dst.isFile() && dst.length() == f.size) continue;
            // Al actualizar, lo que no ha cambiado se copia de lo instalado en vez de volver a bajarlo
            if (reuse(j, f, dst)) { recount(j); emit(j, true); continue; }
            File part = new File(tmp, f.name + ".part");
            int fails = 0;
            for (;;) {
                if (j.cancel) { finishCancel(j); return; }
                if (j.pause) { stop(j, "paused"); return; }
                if (!online() || (j.wifiOnly && metered())) {
                    if (!"waiting".equals(j.state)) { j.state = "waiting"; j.speed = 0; emit(j, true); }
                    SystemClock.sleep(1500);
                    continue;
                }
                if (!"downloading".equals(j.state)) { j.state = "downloading"; emit(j, true); }
                try {
                    if (fetch(j, f, part)) break;
                    // fetch devuelve false si se ha parado a mitad (pausa, cancelación o sin wifi)
                } catch (IOException e) {
                    if (++fails >= 6) {
                        j.state = "error";
                        j.error = "No se ha podido descargar " + f.name + ": " + e.getMessage();
                        j.speed = 0;
                        save();
                        emit(j, true);
                        return;
                    }
                    SystemClock.sleep(Math.min(30000, 1000L << fails));
                }
            }
            if (!part.renameTo(dst)) {
                j.state = "error";
                j.error = "No se ha podido guardar " + f.name;
                emit(j, true);
                return;
            }
        }
        // Comprobación de integridad antes de instalar
        j.state = "verifying";
        j.speed = 0;
        emit(j, true);
        for (Part f : j.files) {
            File dst = new File(tmp, f.name);
            String got = sha256(dst);
            if (!f.sha256.equals(got)) {
                dst.delete();
                j.state = "error";
                j.error = "El fichero " + f.name + " no supera la comprobación de integridad: se volverá a descargar";
                recount(j);
                save();
                emit(j, true);
                return;
            }
        }
        try {
            OutputStream o = new FileOutputStream(new File(tmp, "region.json"));
            o.write(j.manifest.getBytes("UTF-8"));
            o.close();
        } catch (IOException e) {
            j.state = "error";
            j.error = "No se ha podido guardar la región";
            emit(j, true);
            return;
        }
        File root = Regions.root(ctx), dst = new File(root, j.id), old = new File(root, ".old-" + j.id);
        if (old.exists()) Regions.deleteTree(old);
        if (dst.exists() && !dst.renameTo(old)) Regions.deleteTree(dst);
        if (!tmp.renameTo(dst)) {
            if (old.exists()) old.renameTo(dst);
            j.state = "error";
            j.error = "No se ha podido instalar la región";
            emit(j, true);
            return;
        }
        if (old.exists()) Regions.deleteTree(old);
        j.state = "done";
        j.done = j.total;
        emit(j, true);
        synchronized (this) {
            jobs.remove(j.id);
            save();
        }
        Listener l = listener;
        if (l != null) l.onRegions();
    }

    /** El fichero instalado es el mismo (misma huella en su ficha y mismo tamaño): se copia. */
    private boolean reuse(Job j, Part f, File dst) {
        File dir = new File(Regions.root(ctx), j.id), src = new File(dir, f.name), meta = new File(dir, "region.json");
        if (!src.isFile() || src.length() != f.size || !meta.isFile()) return false;
        try {
            JSONObject o = new JSONObject(new String(Regions.read(meta), "UTF-8")).getJSONObject("files").optJSONObject(f.name);
            if (o == null || !f.sha256.equalsIgnoreCase(o.optString("sha256"))) return false;
            InputStream in = new FileInputStream(src);
            OutputStream out = new FileOutputStream(dst);
            try {
                byte[] b = new byte[256 * 1024];
                for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
            } finally {
                out.close();
                in.close();
            }
            return dst.length() == f.size;
        } catch (Exception e) {
            dst.delete();
            return false;
        }
    }

    /** Descarga lo que falta de un fichero. true: completo; false: se ha parado a propósito. */
    private boolean fetch(Job j, Part f, File part) throws IOException {
        long have = part.isFile() ? part.length() : 0;
        if (have > f.size) {
            part.delete();
            have = 0;
        }
        if (have == f.size) return true;
        HttpURLConnection c = (HttpURLConnection) new URL(f.url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("User-Agent", Http.AGENT);
        c.setRequestProperty("Accept-Encoding", "identity");
        // Las zonas de los mapas mundiales van juntas en un fichero: cada parte es un tramo de él
        if (f.off >= 0) c.setRequestProperty("Range", "bytes=" + (f.off + have) + "-" + (f.off + f.size - 1));
        else if (have > 0) c.setRequestProperty("Range", "bytes=" + have + "-");
        try {
            int code = c.getResponseCode();
            boolean append;
            if (code == 206 && (have > 0 || f.off >= 0)) append = have > 0;
            else if (code == 200 && f.off <= 0) { append = false; have = 0; }
            else if (code == 416) { part.delete(); throw new IOException("el servidor no admite seguir donde se quedó"); }
            else throw new IOException("HTTP " + code);
            InputStream in = c.getInputStream();
            OutputStream out = new FileOutputStream(part, append);
            long base = j.done - have, mark = SystemClock.elapsedRealtime(), markBytes = have;
            try {
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    have += n;
                    if (have > f.size) throw new IOException("el fichero es más grande de lo anunciado");
                    j.done = base + have;
                    long now = SystemClock.elapsedRealtime();
                    if (now - mark >= 500) {
                        double inst = (have - markBytes) * 1000.0 / (now - mark);
                        j.speed = j.speed == 0 ? inst : j.speed * 0.7 + inst * 0.3;
                        mark = now;
                        markBytes = have;
                        emit(j, false);
                    }
                    if (j.pause || j.cancel || (j.wifiOnly && metered())) return false;
                }
            } finally {
                out.close();
                in.close();
            }
            if (have != f.size) throw new IOException("descarga incompleta (" + have + " de " + f.size + ")");
            return true;
        } finally {
            c.disconnect();
        }
    }

    private void stop(Job j, String state) {
        j.state = state;
        j.speed = 0;
        save();
        emit(j, true);
    }

    private synchronized void finishCancel(Job j) {
        Regions.deleteTree(new File(Regions.root(ctx), ".tmp-" + j.id));
        j.state = "cancelled";
        j.speed = 0;
        jobs.remove(j.id);
        save();
        emit(j, true);
    }

    private void recount(Job j) {
        long total = 0, done = 0;
        File tmp = new File(Regions.root(ctx), ".tmp-" + j.id);
        for (Part f : j.files) {
            total += f.size;
            File dst = new File(tmp, f.name), part = new File(tmp, f.name + ".part");
            done += dst.isFile() ? Math.min(f.size, dst.length()) : part.isFile() ? Math.min(f.size, part.length()) : 0;
        }
        j.total = total;
        j.done = done;
    }

    private boolean online() {
        ConnectivityManager cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
        return cm == null || cm.getActiveNetwork() != null;
    }

    private boolean metered() {
        ConnectivityManager cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
        return cm != null && cm.isActiveNetworkMetered();
    }

    private static String sha256(File f) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            FileInputStream in = new FileInputStream(f);
            try {
                byte[] b = new byte[64 * 1024];
                int n;
                while ((n = in.read(b)) > 0) md.update(b, 0, n);
            } finally {
                in.close();
            }
            StringBuilder s = new StringBuilder();
            for (byte x : md.digest()) s.append(String.format(Locale.ROOT, "%02x", x & 0xff));
            return s.toString();
        } catch (Exception e) {
            return "";
        }
    }

    private JSONObject state(Job j) {
        JSONObject o = new JSONObject();
        try {
            o.put("id", j.id);
            o.put("name", j.name);
            o.put("state", j.state);
            o.put("done", j.done);
            o.put("total", j.total);
            o.put("speed", Math.round(j.speed));
            o.put("eta", j.speed > 1 ? Math.round((j.total - j.done) / j.speed) : -1);
            o.put("wifiOnly", j.wifiOnly);
            o.put("error", j.error);
        } catch (Exception e) {
            // no pasa
        }
        return o;
    }

    private void emit(Job j, boolean force) {
        long now = SystemClock.elapsedRealtime();
        if (!force && now - lastEmit < 250) return;
        lastEmit = now;
        Listener l = listener;
        if (l == null) return;
        l.onJob(state(j).toString());
        boolean active = "downloading".equals(j.state) || "verifying".equals(j.state) || "waiting".equals(j.state);
        l.onActive(active, j.name, j.total > 0 ? (int) (j.done * 100 / j.total) : 0);
    }

    // --- persistencia ------------------------------------------------------------------------------------

    private File store() {
        return new File(Regions.root(ctx), ".descargas.json");
    }

    private synchronized void save() {
        try {
            JSONArray a = new JSONArray();
            for (Job j : jobs.values()) {
                JSONObject o = new JSONObject();
                o.put("id", j.id);
                o.put("name", j.name);
                o.put("manifest", j.manifest);
                o.put("wifiOnly", j.wifiOnly);
                o.put("state", "done".equals(j.state) ? "done" : "paused");
                JSONArray fs = new JSONArray();
                for (Part p : j.files) {
                    JSONObject f = new JSONObject();
                    f.put("url", p.url);
                    f.put("name", p.name);
                    f.put("sha256", p.sha256);
                    f.put("size", p.size);
                    if (p.off >= 0) f.put("off", p.off);
                    fs.put(f);
                }
                o.put("files", fs);
                a.put(o);
            }
            OutputStream out = new FileOutputStream(store());
            out.write(a.toString().getBytes("UTF-8"));
            out.close();
        } catch (Exception e) {
            Regions.Log2.w("no se han podido guardar las descargas: " + e);
        }
    }

    private void load() {
        File s = store();
        if (!s.isFile()) return;
        try {
            JSONArray a = new JSONArray(new String(Regions.read(s), "UTF-8"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                Job j = new Job();
                j.id = o.getString("id");
                j.name = o.optString("name");
                j.manifest = o.getString("manifest");
                j.wifiOnly = o.optBoolean("wifiOnly", false);
                j.state = "paused";
                j.pause = true;
                JSONArray fs = o.getJSONArray("files");
                for (int k = 0; k < fs.length(); k++) {
                    JSONObject f = fs.getJSONObject(k);
                    Part p = new Part();
                    p.url = f.getString("url");
                    p.name = f.getString("name");
                    p.sha256 = f.getString("sha256");
                    p.size = f.getLong("size");
                p.off = f.optLong("off", -1);
                    j.files.add(p);
                }
                if (Regions.validId(j.id)) {
                    recount(j);
                    jobs.put(j.id, j);
                }
            }
        } catch (Exception e) {
            Regions.Log2.w("descargas guardadas ilegibles: " + e);
        }
    }
}
