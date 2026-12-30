import com.sun.net.httpserver.*;
import java.io.*; import java.lang.reflect.*; import java.net.*; import java.nio.charset.StandardCharsets; import java.util.*; import java.util.concurrent.*;
import android.app.*; import android.content.*; import android.os.*; import android.webkit.*; import android.location.*; import android.net.Uri; import android.view.*; import org.json.*;
/** Arranca la app de verdad (las clases compiladas para el APK) sobre un Android simulado y la conecta a Chrome. */
public class Harness {
    static Activity act; static LocationManager lm = new LocationManager(); static android.hardware.SensorManager sm = new android.hardware.SensorManager(); static android.net.ConnectivityManager net = new android.net.ConnectivityManager();
    static final ExecutorService BRIDGE = Executors.newSingleThreadExecutor(r -> { Thread t = new Thread(r, "JavaBridge"); t.setDaemon(true); return t; });
    static long giro = 1000000000L; static int tasks = (int) (System.nanoTime() / 1000000 % 1000000);
    static Object arg(Class<?> t, Object v, String where) {
        if (t == String.class) { if (v == JSONObject.NULL || v instanceof String) return v == JSONObject.NULL ? null : v; throw new IllegalArgumentException(where + ": esperaba texto y llega " + v); }
        if (t == boolean.class) { if (v instanceof Boolean) return v; throw new IllegalArgumentException(where + ": esperaba booleano y llega " + v); }
        if (!(v instanceof Number)) throw new IllegalArgumentException(where + ": esperaba número y llega " + v);
        if (t == int.class) { if (!(v instanceof Integer)) throw new IllegalArgumentException(where + ": esperaba entero y llega " + v); return v; } if (t == float.class) return ((Number) v).floatValue(); throw new IllegalArgumentException(where + ": tipo " + t);
    }
    static void insets(int top, int bottom, int ime) throws Exception {
        final FakeInsets in = new FakeInsets(top, bottom, ime);
        Sys.onMain(() -> { View c = ((FakeWindow) act.getWindow()).content; c.insets.onApplyWindowInsets(c, in); Sys.log("relleno " + c.padBottom); return null; });
    }
    static class FakeInsets extends WindowInsets { final int t, b, i; FakeInsets(int t, int b, int i) { super((WindowInsets) null); this.t = t; this.b = b; this.i = i; }
        public android.graphics.Insets getInsets(int m) { if (Build.VERSION.SDK_INT < 30) throw new NoSuchMethodError(); return m == 8 ? android.graphics.Insets.of(0, 0, 0, i) : android.graphics.Insets.of(0, t, 0, b); } public boolean isVisible(int m) { return i > 0; }
        public int getSystemWindowInsetTop() { return t; } public int getSystemWindowInsetBottom() { return Math.max(b, i); } public int getSystemWindowInsetLeft() { return 0; } public int getSystemWindowInsetRight() { return 0; } public WindowInsets consumeSystemWindowInsets() { return this; } }
    static Map<String, String> q(URI u) throws Exception { Map<String, String> m = new HashMap<>(); if (u.getRawQuery() != null) for (String p : u.getRawQuery().split("&")) { String[] k = p.split("=", 2); m.put(k[0], k.length > 1 ? URLDecoder.decode(k[1], "UTF-8") : ""); } return m; }
    static void reply(HttpExchange x, int c, String type, byte[] b) throws IOException { if (type != null) x.getResponseHeaders().set("Content-Type", type); x.sendResponseHeaders(c, b.length == 0 ? -1 : b.length); if (b.length > 0) x.getResponseBody().write(b); x.close(); }
    static void launch(final String data, final String action, final String text, final String task, final boolean again) throws Exception {
        Activity.task = task == null ? ++tasks : Integer.parseInt(task);
        Sys.onMain(() -> { act = (Activity) Class.forName("app.atajo.MainActivity").getDeclaredConstructor().newInstance(); Intent i = new Intent(action == null ? Intent.ACTION_MAIN : action); if (data != null) i.data = Uri.parse(data); if (text != null) i.putExtra(Intent.EXTRA_TEXT, text); if (again) i.putExtra("app.atajo.SEGUIR", true); act.setIntent(i); act.doCreate(null); act.doStart(); act.doResume(); return null; });
        insets(83, 50, 0);
    }
    static String sys(String cmd, final Map<String, String> p) throws Exception {
        switch (cmd) {
            case "launch": launch(p.get("data"), p.get("action"), p.get("text"), p.get("task"), p.containsKey("again")); break;
            case "servicio": Service.again(Class.forName("app.atajo.NavService")); break;
            case "grant": { Sys.granted.addAll(Arrays.asList(p.get("p").split(","))); break; }
            case "answer": { final String[] r = Sys.requested.split(":"); final boolean gone = p.containsKey("cancel"), closed = p.containsKey("fuera"); final String[] ps = gone ? new String[0] : r[1].split(","); final boolean ok = !gone && !closed && !"0".equals(p.get("ok")); if (ok) Sys.granted.addAll(Arrays.asList(ps)); else if (!gone && !closed && r[1].contains("LOCATION")) Sys.refused++; final int[] res = new int[ps.length]; Arrays.fill(res, ok ? 0 : -1); Sys.requested = ""; Sys.onMain(() -> { act.onRequestPermissionsResult(Integer.parseInt(r[0]), ps, res); return null; }); break; }
            case "loc": { Location l = new Location(p.getOrDefault("p", Build.VERSION.SDK_INT >= 31 ? "fused" : "gps")); l.la = Double.parseDouble(p.get("lat")); l.ln = Double.parseDouble(p.get("lng")); l.sp = Float.parseFloat(p.getOrDefault("v", "-1")); l.br = Float.parseFloat(p.getOrDefault("b", "-1")); l.ac = Float.parseFloat(p.getOrDefault("acc", "6")); l.t -= Long.parseLong(p.getOrDefault("atraso", "0")) * 1000000; lm.push(l); break; }
            case "idiomas": Sys.phone = p.get("l"); Sys.onMain(() -> { Sys.changed.run(); return null; }); break;
            case "gps": lm.toggle(p.get("on").equals("1")); break;
            case "sensor": { final android.hardware.SensorEvent e = new android.hardware.SensorEvent(); if (sm.l != null) Sys.onMain(() -> { sm.l.onSensorChanged(e); return null; }); break; }
            // Con API 36 de objetivo, desde Android 13 no se llama a onBackPressed: o hay quien lo escuche, o lo hace el sistema
            case "back": Sys.onMain(() -> { if (Build.VERSION.SDK_INT < 33) act.onBackPressed(); else if (act.backCb != null) act.backCb.onBackInvoked(); else act.moveTaskToBack(true); return null; }); break;
            // El hilo principal ocupado un rato: lo que se pida mientras tanto se amontona y llega junto, como en un móvil lento
            case "busy": { final long ms = Long.parseLong(p.get("ms")); Sys.MAIN.execute(() -> { try { Thread.sleep(ms); } catch (InterruptedException e) { /* se acaba la prueba */ } }); break; }
            case "olvida": Sys.prefs.remove(p.get("k")); break;
            // Pasa el tiempo sin tener que esperarlo
            case "tiempo": android.os.SystemClock.ahead += Long.parseLong(p.get("s")) * 1000; break;
            case "stop": Sys.onMain(() -> { act.doLeave(); act.doStop(); return null; }); break;
            case "start": Sys.onMain(() -> { act.doStart(); act.doResume(); return null; }); break;
            case "destroy": Sys.onMain(() -> { act.doStop(); act.doDestroy(); return null; }); break;
            case "intent": { final Intent i = new Intent(p.getOrDefault("action", Intent.ACTION_VIEW)); if (p.containsKey("data")) i.data = Uri.parse(p.get("data")); if (p.containsKey("text")) i.putExtra(Intent.EXTRA_TEXT, p.get("text")); if (p.containsKey("again")) { i.action = Intent.ACTION_MAIN; i.putExtra("app.atajo.SEGUIR", true); } Sys.onMain(() -> { act.doNew(i); return null; }); break; }
            case "speech": { final Intent i = new Intent(); i.ex.put(android.speech.RecognizerIntent.EXTRA_RESULTS, new ArrayList<>(Arrays.asList(p.get("text")))); Sys.onMain(() -> { act.doResult(act.speechCode, -1, i); return null; }); break; }
            case "pip": Sys.onMain(() -> { act.onPictureInPictureModeChanged(p.get("on").equals("1"), null); return null; }); break;
            case "insets": insets(Integer.parseInt(p.get("t")), Integer.parseInt(p.get("b")), Integer.parseInt(p.get("ime"))); break;
            case "end": Sys.onMain(() -> { PendingIntent pi = NotificationManager.last.actions.get("Terminar"); pi.c.startService(pi.i); return null; }); break;
            case "kill": Sys.onMain(() -> { android.webkit.WebView w = android.webkit.WebView.live; w.client.onRenderProcessGone(w, null); return null; }); break;
            case "mode": android.media.AudioManager.mode = Integer.parseInt(p.get("m")); break;
            case "lastknown": { Location l = new Location(p.getOrDefault("p", "network")); l.la = Double.parseDouble(p.get("lat")); l.ln = Double.parseDouble(p.get("lng")); l.ac = 30; l.t = android.os.SystemClock.elapsedRealtimeNanos() - Long.parseLong(p.get("age")) * 1000000000L; lm.last.put(l.p, l); break; }
            case "gnss": lm.satellites(Integer.parseInt(p.get("n")), Integer.parseInt(p.get("used")), Integer.parseInt(p.getOrDefault("loud", p.get("used")))); break;
            case "accel": { final double sd = Double.parseDouble(p.get("sd")); final int n = Integer.parseInt(p.getOrDefault("n", "96")); final Random rnd = new Random(7);
                Sys.onMain(() -> { android.hardware.SensorEventListener l = sm.on.get(android.hardware.Sensor.TYPE_ACCELEROMETER); if (l == null) return null; for (int i = 0; i < n; i++) l.onSensorChanged(new android.hardware.SensorEvent(android.hardware.Sensor.TYPE_ACCELEROMETER, 0f, 0f, (float) (9.81 + rnd.nextGaussian() * sd))); return null; }); break; }
            // Un giro de tantos grados (a la derecha, positivo) con el móvil de pie: la gravedad va por el eje Y
            case "giro": { final double deg = Double.parseDouble(p.get("deg")); Sys.onMain(() -> { android.hardware.SensorEventListener l = sm.on.get(android.hardware.Sensor.TYPE_GYROSCOPE); if (l == null) return null; l.onSensorChanged(new android.hardware.SensorEvent(android.hardware.Sensor.TYPE_GRAVITY, 0f, 9.81f, 0f));
                for (int i = 0; i <= 50; i++) { android.hardware.SensorEvent e = new android.hardware.SensorEvent(android.hardware.Sensor.TYPE_GYROSCOPE, 0f, (float) (-Math.toRadians(deg)), 0f); e.timestamp = (giro += 20000000L); l.onSensorChanged(e); } return null; }); break; }
            // Cambia un byte de un fichero instalado sin que cambie de tamaño
            case "estropea": { RandomAccessFile r = new RandomAccessFile(new File(act.getFilesDir(), p.get("f")), "rw"); r.seek(r.length() / 2); int v = r.read(); r.seek(r.length() / 2); r.write(v ^ 0x55); r.close(); break; }
            case "net": net.change(!"0".equals(p.get("on")), !"0".equals(p.getOrDefault("wifi", "1")), "1".equals(p.get("metered")), "1".equals(p.get("late"))); break;
            case "battery": android.os.PowerManager.ignoring = "1".equals(p.get("free")); break;
            case "power": android.os.PowerManager.saver = "1".equals(p.get("save")); android.os.PowerManager.location = Integer.parseInt(p.getOrDefault("location", "0")); android.os.PowerManager.thermal = Integer.parseInt(p.getOrDefault("thermal", "0")); android.os.BatteryManager.level = Integer.parseInt(p.getOrDefault("level", "80")); android.os.BatteryManager.charging = "1".equals(p.get("charging")); break;
            case "doc": { final Intent i = new Intent(); if (p.containsKey("name")) i.setData(Uri.parse("content://prueba/" + p.get("name"))); final int code = act.speechCode; Sys.onMain(() -> { act.doResult(code, p.containsKey("name") ? -1 : 0, i); return null; }); break; }
        }
        JSONObject o = new JSONObject(); JSONArray l = new JSONArray(), c = new JSONArray(); synchronized (Sys.log) { for (String s : Sys.log) l.put(s); if (p.containsKey("clear")) Sys.log.clear(); } synchronized (Sys.crashes) { for (String s : Sys.crashes) c.put(s); }
        o.put("accel", sm.on.containsKey(android.hardware.Sensor.TYPE_ACCELEROMETER)).put("gyro", sm.on.containsKey(android.hardware.Sensor.TYPE_GYROSCOPE)).put("gnssCb", lm.gnss != null);
        o.put("task", Activity.task).put("files", act == null ? "" : act.getFilesDir().getPath()).put("cut", NotificationManager.cut == null ? "" : NotificationManager.cut.title + " | " + NotificationManager.cut.text);
        o.put("log", l).put("crashes", c).put("notification", Sys.notification).put("wake", Sys.wake).put("ducked", android.media.AudioManager.ducked).put("requested", Sys.requested).put("subs", lm.subs.toString()).put("services", Service.live.size()).put("onLock", act != null && act.onLock).put("compass", sm.l != null).put("paused", android.webkit.WebView.live != null && android.webkit.WebView.live.paused);
        return o.toString();
    }
    /** La página de verdad no existe hasta que hay WebView; la del navegador de pruebas ya está ahí cuando la aplicación se vuelve a abrir, así que espera. */
    static android.webkit.WebView web() { for (int i = 0; i < 100 && android.webkit.WebView.live == null; i++) try { Thread.sleep(50); } catch (InterruptedException e) { break; } return android.webkit.WebView.live; }
    public static void main(String[] a) throws Exception {
        final int proxy = Integer.parseInt(a[1]);
        URL.setURLStreamHandlerFactory(pr -> !pr.equals("https") ? null : new URLStreamHandler() { protected URLConnection openConnection(URL u) throws IOException { return new URL("http://127.0.0.1:" + proxy + "/" + u.getHost() + u.getFile()).openConnection(); } });
        for (String s : new String[]{"INTERNET", "ACCESS_NETWORK_STATE", "FOREGROUND_SERVICE", "FOREGROUND_SERVICE_LOCATION", "FOREGROUND_SERVICE_DATA_SYNC", "ACCESS_LOCATION_EXTRA_COMMANDS", "WAKE_LOCK", "VIBRATE"}) Sys.granted.add("android.permission." + s);
        Sys.services.put("location", lm); Sys.services.put("sensor", sm); Sys.services.put("audio", new android.media.AudioManager()); Sys.services.put("notification", new NotificationManager()); Sys.services.put("power", new PowerManager()); Sys.services.put("vibrator", new Vibrator()); if (Build.VERSION.SDK_INT >= 33) Sys.services.put("locale", new LocaleManager()); Sys.changed = () -> { if (act != null) act.onConfigurationChanged(new android.content.res.Configuration()); }; Sys.services.put("connectivity", net); Sys.services.put("batterymanager", new android.os.BatteryManager()); Sys.services.put("activity", new ActivityManager());
        Sys.ttsInstalled = System.getProperty("notts") == null;
        HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", Integer.parseInt(a[0])), 0); s.setExecutor(Executors.newCachedThreadPool(r -> { Thread t = new Thread(r, "red-webview"); t.setDaemon(true); return t; }));
        s.createContext("/__sys/", x -> { try { reply(x, 200, "application/json", sys(x.getRequestURI().getPath().substring(7), q(x.getRequestURI())).getBytes(StandardCharsets.UTF_8)); } catch (Throwable t) { t.printStackTrace(); reply(x, 500, "text/plain", String.valueOf(t).getBytes()); } });
        s.createContext("/__call/", x -> { String name = x.getRequestURI().getPath().substring(8); try {
            JSONArray args = Json.array(new String(x.getRequestBody().readAllBytes(), StandardCharsets.UTF_8)); Object js = web().js; Method m = null;
            for (Method k : js.getClass().getMethods()) if (k.getName().equals(name) && k.getParameterCount() == args.length()) m = k;
            if (m == null) throw new NoSuchMethodException("AtajoNative." + name + "/" + args.length()); if (m.getAnnotation(JavascriptInterface.class) == null) throw new NoSuchMethodException(name + " sin @JavascriptInterface");
            final Object[] v = new Object[args.length()]; for (int i = 0; i < v.length; i++) v[i] = arg(m.getParameterTypes()[i], args.get(i), name + "[" + i + "]");
            final Method f = m; f.setAccessible(true); Object r = BRIDGE.submit(() -> f.invoke(js, v)).get(); reply(x, 200, "application/json", (r == null ? "null" : r instanceof String ? JSONObject.quote((String) r) : String.valueOf(r)).getBytes(StandardCharsets.UTF_8));
        } catch (Throwable t) { Throwable c = t; while (c.getCause() != null) c = c.getCause(); Sys.crashes.add("puente " + name + ": " + c); System.err.println("PUENTE " + name + " " + c); reply(x, 500, "text/plain", String.valueOf(c).getBytes(StandardCharsets.UTF_8)); } });
        s.createContext("/__js", x -> { try { String f = web().out.poll(8, TimeUnit.SECONDS); List<String> l = new ArrayList<>(); if (f != null) { l.add(f); android.webkit.WebView.live.out.drainTo(l); } JSONArray j = new JSONArray(); for (String t : l) j.put(t); reply(x, 200, "application/json", j.toString().getBytes(StandardCharsets.UTF_8)); } catch (Exception e) { reply(x, 500, null, new byte[0]); } });
        s.createContext("/", x -> { final URI u = x.getRequestURI(); WebResourceRequest r = new WebResourceRequest() { public Uri getUrl() { return Uri.parse("https://appassets.androidplatform.net" + u.getRawPath() + (u.getRawQuery() == null ? "" : "?" + u.getRawQuery())); } public boolean isForMainFrame() { return false; } public boolean isRedirect() { return false; } public boolean hasGesture() { return false; } public String getMethod() { return x.getRequestMethod(); } public Map<String, String> getRequestHeaders() { Map<String, String> m = new HashMap<>(); x.getRequestHeaders().forEach((k, v) -> m.put(k, v.get(0))); return m; } };
            android.webkit.WebView page = web(); WebResourceResponse w = page.client.shouldInterceptRequest(page, r); for (Map.Entry<String, String> e : w.h.entrySet()) if (!e.getKey().equalsIgnoreCase("Content-Length")) x.getResponseHeaders().set(e.getKey(), e.getValue());
            // Como la WebView de verdad (AndroidStreamReaderURLLoader): la cabecera Range la aplica ella sobre lo que le da la aplicación. Si el principio pedido no cabe en lo que hay, error; si cabe, lo salta
            java.util.regex.Matcher g = java.util.regex.Pattern.compile("bytes=(\\d+)-(\\d*)").matcher(String.valueOf(x.getRequestHeaders().getFirst("Range")));
            if (g.matches()) { long from = Long.parseLong(g.group(1)), all = w.in.available(); if (all > 0 && from >= all) { x.close(); return; } w.in.skip(from); byte[] rest = w.in.readAllBytes(); long n = g.group(2).isEmpty() ? rest.length : Math.min(rest.length, Long.parseLong(g.group(2)) - from + 1); reply(x, w.code, w.mime + (w.enc == null ? "" : "; charset=" + w.enc), java.util.Arrays.copyOf(rest, (int) n)); return; }
            reply(x, w.code, w.mime + (w.enc == null ? "" : "; charset=" + w.enc), w.in.readAllBytes()); });
        s.start(); System.out.println("listo"); Thread.currentThread().join();
    }
}
