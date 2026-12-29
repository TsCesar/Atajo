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
import java.io.RandomAccessFile;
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
 * - Una actualización sustituye a la región anterior de golpe, sin dejarla a medias, y baja solo los trozos que han cambiado.
 * - Antes de empezar se comprueba que cabe.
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
        /** Índice de trozos (Deltas): dónde está y cuánto mide. Sin él se baja entero. */
        String idxUrl = "";
        long idxOff = -1, idxSize;
        /** Plan para completar el fichero con lo instalado; bytes por bajar y ya bajados con él. */
        Deltas.Plan plan;
        long got;
        /** Se ha copiado de lo instalado. */
        boolean copied;
        /** Con lo instalado no ha salido el fichero que tenía que salir (estaba dañado): se baja entero. */
        boolean whole;

        long cost() {
            return plan != null ? plan.need : size;
        }
    }

    static final class Job {
        String id, name, manifest;
        final List<Part> files = new ArrayList<Part>();
        boolean wifiOnly;
        /** La ha empezado la aplicación, no la persona: sin servicio ni aviso. Si se sale de la aplicación, sigue la próxima vez. */
        volatile boolean auto;
        volatile String state = "queued";
        volatile boolean pause, cancel;
        volatile long done, total;
        volatile double speed;
        volatile String error = "";
        /** Lo que se estaba bajando ya no está publicado: hay una versión más nueva y la página la pide. */
        volatile boolean gone;
    }

    /** El fichero ya no existe en el servidor: repetir no sirve de nada. */
    private static final class Gone extends IOException {
        Gone(int code) {
            super("HTTP " + code);
        }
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
        String l = c.getString(R.string.data_hosts).trim();
        if (l.length() > 0) hosts = l.toLowerCase(Locale.ROOT).split("[,\\s]+");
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
        // Una descarga a medias de algo que se ha vuelto a publicar: sigue con lo nuevo y conserva lo que no ha cambiado
        if (j != null && o.has("files") && !busy(j) && changed(j, o.getJSONArray("files"))) {
            keepSame(j, o.getJSONArray("files"));
            jobs.remove(id);
            j = null;
        }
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
                index(p, f);
                if (p.idxUrl.length() > 0 && !known(p.idxUrl)) p.idxUrl = "";
                j.files.add(p);
            }
            jobs.put(id, j);
        }
        j.wifiOnly = o.optBoolean("wifiOnly", j.wifiOnly);
        j.auto = o.optBoolean("auto", false);
        j.pause = false;
        j.cancel = false;
        j.gone = false;
        j.error = "";
        if (!"downloading".equals(j.state) && !"verifying".equals(j.state)) j.state = "queued";
        recount(j);
        save();
        emit(j, true);
        kick();
    }

    private static boolean busy(Job j) {
        return "downloading".equals(j.state) || "verifying".equals(j.state) || "waiting".equals(j.state);
    }

    private static boolean changed(Job j, JSONArray fs) {
        if (fs.length() != j.files.size()) return true;
        for (int i = 0; i < fs.length(); i++) if (find(j, fs.optJSONObject(i)) == null) return true;
        return false;
    }

    /** El fichero de la descarga que es exactamente el mismo que se pide ahora. */
    private static Part find(Job j, JSONObject f) {
        if (f != null) for (Part p : j.files) if (p.name.equals(f.optString("name")) && p.size == f.optLong("size", -1) && p.sha256.equalsIgnoreCase(f.optString("sha256")) && p.url.equals(f.optString("url"))) return p;
        return null;
    }

    /** Borra lo bajado que ya no vale; lo que tiene la misma huella se queda, entero o a medias. */
    private void keepSame(Job j, JSONArray fs) {
        File tmp = new File(Regions.root(ctx), ".tmp-" + j.id);
        for (Part p : j.files) {
            boolean same = false;
            for (int i = 0; i < fs.length() && !same; i++) {
                JSONObject f = fs.optJSONObject(i);
                same = f != null && p.name.equals(f.optString("name")) && p.size == f.optLong("size", -1) && p.sha256.equalsIgnoreCase(f.optString("sha256"));
            }
            if (same) continue;
            new File(tmp, p.name).delete();
            new File(tmp, p.name + ".part").delete();
        }
    }

    /** Otros servidores de datos con los que se ha compilado la app (ATAJO_DATOS en build.sh). */
    private static String[] hosts = {};

    /**
     * Solo se descarga de donde Atajo publica sus datos: las Releases de GitHub y, si se ha compilado con otros orígenes, esos.
     * Así, ni un catálogo alterado ni un fallo en la página pueden hacer que el teléfono baje ficheros de otro sitio.
     */
    static boolean known(String url) {
        try {
            URL u = new URL(url);
            String h = u.getHost().toLowerCase(Locale.ROOT);
            if (!"https".equals(u.getProtocol()) || u.getUserInfo() != null || (u.getPort() != -1 && u.getPort() != 443)) return false;
            for (String x : hosts) if (x.equals(h)) return true;
            return "github.com".equals(h) || h.endsWith(".githubusercontent.com");
        } catch (java.net.MalformedURLException e) {
            return false;
        }
    }

    private static void index(Part p, JSONObject f) {
        JSONObject x = f.optJSONObject("idx");
        if (x == null) return;
        p.idxUrl = x.optString("url");
        p.idxOff = x.optLong("off", -1);
        p.idxSize = x.optLong("size", 0);
        if (p.idxSize > 4 << 20) p.idxUrl = "";
    }

    synchronized void pause(String id) {
        Job j = jobs.get(id);
        if (j == null) return;
        j.pause = true;
        j.auto = false; // la ha parado la persona: no se sigue sola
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
        // Lo que falta por escribir, más un margen: quedarse sin sitio a mitad estropea también lo demás del teléfono
        long room = tmp.getUsableSpace(), left = -Regions.size(tmp) + (64L << 20);
        for (Part f : j.files) left += f.size;
        if (room > 0 && left > room) {
            j.state = "error";
            j.error = "No cabe: hacen falta " + (left - room) / 1000000 + " MB más de espacio libre";
            save();
            emit(j, true);
            return;
        }
        emit(j, true);
        for (Part f : j.files) {
            File dst = new File(tmp, f.name);
            if (dst.isFile() && dst.length() == f.size) continue;
            // Al actualizar, lo que no ha cambiado se copia de lo instalado en vez de volver a bajarlo
            if (reuse(j, f, dst)) { f.copied = true; recount(j); emit(j, true); continue; }
            File part = new File(tmp, f.name + ".part");
            int fails = 0;
            boolean asked = false;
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
                    // Si ha cambiado, se compara trozo a trozo con lo instalado y se baja solo lo distinto
                    if (!asked) { asked = true; f.plan = plan(j, f); recount(j); emit(j, true); }
                    if (f.plan != null ? patch(j, f, part) : fetch(j, f, part)) break;
                    // fetch devuelve false si se ha parado a mitad (pausa, cancelación o sin wifi)
                } catch (IOException e) {
                    j.gone = e instanceof Gone;
                    if (j.gone || ++fails >= 6) {
                        Regions.Log2.w("descarga " + j.id + "/" + f.name + ": " + e.getMessage());
                        j.state = "error";
                        j.error = j.gone ? "Hay una versión más nueva: pulsa Reanudar para seguir con ella"
                                : "Se ha cortado la descarga. Pulsa Reanudar cuando haya buena conexión: sigue donde se quedó";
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
                j.error = "El teléfono no ha podido guardar el mapa: comprueba el espacio libre";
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
                if (f.plan != null || f.copied) { // lo instalado no servía: entero, sin molestar a nadie
                    f.plan = null;
                    f.copied = false;
                    f.whole = true;
                    process(j);
                    return;
                }
                j.state = "error";
                j.error = "Una parte ha llegado dañada y no pasa la comprobación de integridad: pulsa Reanudar para volver a bajarla";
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
        if (f.whole || !src.isFile() || src.length() != f.size || !meta.isFile()) return false;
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

    /** Plan para completar un fichero con lo que hay en la versión instalada, o null si no compensa o no se puede. */
    private Deltas.Plan plan(Job j, Part f) {
        File old = new File(new File(Regions.root(ctx), j.id), f.name);
        if (f.whole || f.idxUrl.length() == 0 || f.idxSize <= 8 || !old.isFile()) return null;
        try {
            java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
            range(f, f.idxUrl, f.idxOff < 0 ? 0 : f.idxOff, f.idxSize, b, null);
            Deltas.Plan p = Deltas.plan(old, b.toByteArray());
            return p.size == f.size && p.need < f.size * 9 / 10 ? p : null;
        } catch (IOException e) {
            return null;
        }
    }

    /** Dirección final de cada fichero (GitHub redirige a otra firmada, que vale unos minutos): así no se da la vuelta en cada trozo. */
    private final java.util.Map<String, String> direct = new java.util.concurrent.ConcurrentHashMap<String, String>();

    /** Un tramo de un fichero publicado. Con `j`, cuenta lo bajado y se para si se pide. */
    private boolean range(Part f, String url, long from, long size, OutputStream out, Job j) throws IOException {
        for (int t = 0; ; t++) {
            String u = direct.get(url);
            HttpURLConnection c = (HttpURLConnection) new URL(u == null ? url : u).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", Http.AGENT);
            c.setRequestProperty("Accept-Encoding", "identity");
            c.setRequestProperty("Range", "bytes=" + from + "-" + (from + size - 1));
            int code = c.getResponseCode();
            if (code != 206 && u != null && t == 0) { // ha caducado
                c.disconnect();
                direct.remove(url);
                continue;
            }
            if (code != 206) {
                c.disconnect();
                if (code == 404 || code == 410) throw new Gone(code);
                throw new IOException("HTTP " + code);
            }
            if (u == null && known(c.getURL().toString())) direct.put(url, c.getURL().toString());
            InputStream in = c.getInputStream();
            try {
                byte[] b = new byte[64 * 1024];
                long left = size, mark = SystemClock.elapsedRealtime(), was = j == null ? 0 : j.done;
                for (int n; left > 0 && (n = in.read(b, 0, (int) Math.min(b.length, left))) > 0; ) {
                    out.write(b, 0, n);
                    left -= n;
                    if (j == null) continue;
                    j.done += n;
                    f.got += n;
                    long now = SystemClock.elapsedRealtime();
                    if (now - mark >= 500) {
                        double inst = (j.done - was) * 1000.0 / (now - mark);
                        j.speed = j.speed == 0 ? inst : j.speed * 0.7 + inst * 0.3;
                        mark = now;
                        was = j.done;
                        emit(j, false);
                    }
                    if (j.pause || j.cancel || (j.wifiOnly && metered())) return false;
                }
                if (left > 0) throw new IOException("descarga incompleta");
                return true;
            } finally {
                in.close();
            }
        }
    }

    /**
     * Completa un fichero con los trozos de la versión instalada y los que hay que bajar. Se escribe seguido, así que al volver después de
     * una pausa se continúa donde se quedó. true: completo; false: se ha parado a propósito.
     */
    private boolean patch(Job j, Part f, File part) throws IOException {
        Deltas.Plan p = f.plan;
        long have = part.isFile() ? part.length() : 0, at = 0;
        if (have > f.size) {
            part.delete();
            have = 0;
        }
        RandomAccessFile old = new RandomAccessFile(new File(new File(Regions.root(ctx), j.id), f.name), "r");
        OutputStream out = new java.io.BufferedOutputStream(new FileOutputStream(part, have > 0), 256 * 1024);
        try {
            for (int i = 0; i < p.len.length; ) {
                boolean local = p.src[i] >= 0;
                long n = p.len[i];
                int k = i + 1;
                // Los trozos seguidos que hay que bajar se piden juntos
                if (!local) while (k < p.len.length && p.src[k] < 0 && n < 32 << 20) n += p.len[k++];
                if (at + n > have) {
                    long skip = Math.max(0, have - at);
                    if (local) Deltas.copy(old, p.src[i] + skip, out, n - skip);
                    else if (!range(f, f.url, Math.max(0, f.off) + at + skip, n - skip, out, j)) return false;
                }
                at += n;
                i = k;
                if (j.pause || j.cancel) return false;
            }
            return at == f.size;
        } finally {
            out.close();
            old.close();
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
            else if (code == 404 || code == 410) throw new Gone(code);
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
            total += f.cost();
            File dst = new File(tmp, f.name), part = new File(tmp, f.name + ".part");
            if (f.plan != null) done += dst.isFile() ? f.plan.need : (f.got = fetched(f.plan, part.isFile() ? part.length() : 0));
            else done += dst.isFile() ? Math.min(f.size, dst.length()) : part.isFile() ? Math.min(f.size, part.length()) : 0;
        }
        j.total = total;
        j.done = done;
    }

    /** De lo que ya está escrito, cuánto ha habido que bajar. */
    private static long fetched(Deltas.Plan p, long have) {
        long at = 0, got = 0;
        for (int i = 0; i < p.len.length && at < have; at += p.len[i++]) if (p.src[i] < 0) got += Math.min(p.len[i], have - at);
        return got;
    }

    private boolean online() {
        ConnectivityManager cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
        return cm == null || cm.getActiveNetwork() != null;
    }

    private boolean metered() {
        ConnectivityManager cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
        return cm != null && cm.isActiveNetworkMetered();
    }

    static String sha256(File f) {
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
            if (j.gone) o.put("gone", true);
            if (j.auto) o.put("auto", true);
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
        if (!j.auto) l.onActive(active, j.name, j.total > 0 ? (int) (j.done * 100 / j.total) : 0);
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
                if (j.auto) o.put("auto", true);
                o.put("state", "done".equals(j.state) ? "done" : "paused");
                JSONArray fs = new JSONArray();
                for (Part p : j.files) {
                    JSONObject f = new JSONObject();
                    f.put("url", p.url);
                    f.put("name", p.name);
                    f.put("sha256", p.sha256);
                    f.put("size", p.size);
                    if (p.off >= 0) f.put("off", p.off);
                    if (p.idxUrl.length() > 0) f.put("idx", new JSONObject().put("url", p.idxUrl).put("off", p.idxOff).put("size", p.idxSize));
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
                j.auto = o.optBoolean("auto", false);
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
                    index(p, f);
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
