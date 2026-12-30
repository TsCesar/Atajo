package app.atajo;

import android.Manifest;
import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Rect;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.util.Log;
import android.util.Rational;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Única pantalla: un WebView con la app (assets/www) y el puente con el teléfono.
 * Aquí solo hay lo que una página no puede hacer: permisos, barras del sistema, enlaces,
 * ventana flotante y mantener viva la navegación con la pantalla apagada.
 */
public class MainActivity extends Activity {
    static final String TAG = "Atajo";
    /** Dominio reservado por Android para servir ficheros de la app: nunca sale a internet. */
    static final String HOST = "appassets.androidplatform.net";
    /** En el aviso de ruta cortada: seguirla sin preguntar */
    static final String AGAIN = "app.atajo.SEGUIR";
    private static final int RC_LOCATION = 1, RC_NOTIFY = 2, RC_SPEECH = 3, RC_SAVE = 4, RC_OPEN = 5;

    /** La actividad viva, para que el servicio y el GPS puedan hablar con la página. */
    private static MainActivity current;

    private FrameLayout root;
    private WebView web;
    private Locator locator;
    private Voice voice;
    private Http http;
    private NetWatch net;
    private PowerWatch power;
    /** Texto pendiente de guardar en el fichero que el usuario está eligiendo. */
    private String saving;
    private boolean pageReady;
    /** BackNav, solo desde Android 13 (sin su tipo aquí: esas clases no existen en los anteriores) */
    private Object backNav;
    private boolean navigating;
    /** El sistema ha cerrado la página, o la aplicación entera, en plena ruta: al volver, sigue sin preguntar */
    private boolean resume;
    /** Es la ventana de antes, que Android cerró para recuperar memoria: se vuelve a la pantalla en la que se estaba */
    private boolean again;
    private boolean compassWanted;
    private boolean started;
    private boolean skipPip;
    private String pendingLink;
    /** Se pulsó el botón de voz del manos libres antes de que la página estuviera lista */
    private boolean pendingVoice;
    private JSONObject insets = new JSONObject();
    private TextView note;
    /** La animación de entrada, mientras se ve; y cómo ha pedido la página los iconos de las barras, para cuando acabe. */
    private Intro intro;
    /** el idioma elegido y los del teléfono, la última vez que se miraron */
    private String langs = "";
    private boolean darkBars;
    private long lastCrash;
    private final Runnable stuck = new Runnable() {
        @Override
        public void run() {
            if (!pageReady) message();
        }
    };

    static boolean alive() {
        return current != null && current.web != null;
    }

    /** Hay ventana y va a seguir la ruta cortada, o ya la está siguiendo: no hace falta avisar a nadie. */
    static boolean takesUp() {
        return alive() && (current.resume || current.navigating);
    }

    /** Envía un aviso a la página. Se puede llamar desde cualquier hilo. */
    /** Las descargas siguen en su hilo aunque se cierre la ventana; la ventana actual recibe los avisos. */
    private void listenDownloads() {
        final Context app = getApplicationContext() != null ? getApplicationContext() : this;
        Downloads.get(this).setListener(new Downloads.Listener() {
            @Override
            public void onJob(String json) {
                emit("download", json);
            }

            @Override
            public void onRegions() {
                emit("regions", "null");
            }

            @Override
            public void onActive(final boolean active, final String title, final int percent) {
                new Handler(Looper.getMainLooper()).post(new Runnable() {
                    @Override
                    public void run() {
                        if (active) DownloadService.show(app, title, percent);
                        else DownloadService.hide(app);
                    }
                });
            }
        });
    }

    static void emit(final String event, final String json) {
        final MainActivity a = current;
        if (a == null) return;
        a.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (a.web != null) a.web.evaluateJavascript("window.__atajo&&__atajo('" + event + "'," + json + ")", null);
            }
        });
    }

    /** Vuelve a haber internet: lo que el receptor pueda guardarse para cuando no lo haya. */
    static void online() {
        final MainActivity a = current;
        if (a == null) return;
        a.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (a.pageReady && a.started) a.locator.stock();
            }
        });
    }

    @Override
    protected void attachBaseContext(Context base) {
        super.attachBaseContext(base);
        Configuration o = Lang.override(base);
        if (o != null) applyOverrideConfiguration(o);
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        current = this;
        langs = Lang.all(this);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        edgeToEdge();
        root = new FrameLayout(this);
        setContentView(root);
        // Solo al abrir la aplicación; si Android rehace la ventana, no
        if (state == null) {
            bars(false);
            intro = new Intro(this, root);
            intro.show();
        } else getWindow().setBackgroundDrawableResource(R.color.land);
        http = new Http();
        Http.languages = Lang.accept(this);
        locator = new Locator(this);
        voice = new Voice(this);
        Http.AGENT = Http.agent(getPackageManagerVersion());
        Http.trace = (getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        net = new NetWatch(this);
        net.start();
        power = new PowerWatch(this, new Handler(Looper.getMainLooper()));
        listenDownloads();
        listenInsets();
        NavService.seen(this);
        // Al restaurar la app no se repite el enlace con el que se abrió
        again = recreated();
        final boolean fresh = !again && state == null && asks(getIntent()), tapped = getIntent() != null && getIntent().getBooleanExtra(AGAIN, false);
        resume = !fresh && Trip.resume(this, tapped);
        // Antes de Android 12 el dibujo de entrada empieza aquí: se deja pintar una vez, y abrir el WebView, que para este hilo un rato, ya no lo para a él
        if (Build.VERSION.SDK_INT < 31 && intro != null && Intro.moves(this)) root.post(new Runnable() {
            @Override
            public void run() {
                if (!isDestroyed()) begin(fresh);
            }
        });
        else begin(fresh);
    }

    private void begin(boolean fresh) {
        if (createWeb() && fresh) link(getIntent());
    }

    /**
     * ¿Es la ventana de antes, que Android ha vuelto a crear? Si cerró la aplicación con ella delante, la abre otra vez con el mismo enlace y sin
     * decir que es la misma: se reconoce por el número de tarea de este encendido del teléfono.
     */
    private boolean recreated() {
        SharedPreferences p = getPreferences(MODE_PRIVATE);
        String me = Settings.Global.getInt(getContentResolver(), Settings.Global.BOOT_COUNT, 0) + "/" + getTaskId();
        if (me.equals(p.getString("task", ""))) return true;
        p.edit().putString("task", me).apply();
        return false;
    }

    /** ¿Trae algo que hacer (un enlace, un texto compartido, el botón de voz)? */
    private static boolean asks(Intent i) {
        String a = i == null ? null : i.getAction();
        return Intent.ACTION_VIEW.equals(a) || Intent.ACTION_SEND.equals(a) || Intent.ACTION_VOICE_COMMAND.equals(a);
    }

    private boolean createWeb() {
        pageReady = false;
        backable(false);
        try {
            web = new WebView(this);
        } catch (Throwable e) { // sin WebView instalado o actualizándose en este momento
            Log.e(TAG, "WebView", e);
            message();
            return false;
        }
        // La página usa JavaScript de 2021 en adelante; con un WebView más viejo saldría en blanco
        if (chrome(web.getSettings().getUserAgentString()) < 94) {
            web.destroy();
            web = null;
            message();
            return false;
        }
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setUserAgentString(s.getUserAgentString() + " " + Http.AGENT);
        // Respeta la letra grande del sistema, hasta donde caben los carteles
        s.setTextZoom(Math.max(90, Math.min(118, s.getTextZoom())));
        web.setBackgroundColor(getResources().getColor(R.color.land, getTheme()));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) Log.e(TAG, m.message() + " (" + m.lineNumber() + ")");
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(this, http, locator, voice), "AtajoNative");
        root.addView(web, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.loadUrl("https://" + HOST + "/index.html");
        // Si la página no arranca, que no se quede la pantalla vacía sin explicación
        root.removeCallbacks(stuck);
        root.postDelayed(stuck, 20000);
        return true;
    }

    private void message() {
        if (intro != null) introDone();
        if (note != null) return;
        note = new TextView(this);
        note.setText(R.string.no_webview);
        note.setTextSize(18);
        note.setGravity(Gravity.CENTER);
        note.setPadding(60, 60, 60, 60);
        root.addView(note);
    }

    private static int chrome(String agent) {
        Matcher m = Pattern.compile("Chrome/(\\d+)").matcher(agent);
        return m.find() ? Integer.parseInt(m.group(1)) : 999;
    }

    private final class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String path = u.getPath();
            if (path != null && path.startsWith("/regiones/")) return Regions.serve(MainActivity.this, path, u.getQueryParameter("trozo"));
            return local(path);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (HOST.equals(r.getUrl().getHost())) return false;
            openUrl(r.getUrl().toString());
            return true;
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            // El sistema ha matado el proceso de la página para recuperar memoria: se vuelve a abrir
            Log.e(TAG, "La página se ha cerrado; se recarga");
            root.removeView(v);
            v.destroy();
            web = null;
            // Dos cierres seguidos: no es falta de memoria, el WebView no puede con el mapa
            long now = SystemClock.elapsedRealtime();
            boolean twice = lastCrash != 0 && now - lastCrash < 15000;
            lastCrash = now;
            // En plena ruta, el servicio y el GPS siguen en marcha mientras se recarga; la página retoma el viaje
            resume = navigating && !twice;
            again = true;
            if (twice) message();
            if (twice || !createWeb()) resume = false;
            if (!resume) endTrip();
            return true;
        }
    }

    /** Sirve los ficheros de la app y las respuestas HTTP ya recibidas. */
    private WebResourceResponse local(String path) {
        Map<String, String> h = new HashMap<String, String>();
        h.put("Cache-Control", "no-store");
        if (path != null && path.startsWith("/__res/")) {
            Http.Body b = http.take(path.substring(7));
            if (b == null) return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, empty());
            return new WebResourceResponse(b.mime, b.charset, 200, "OK", h, new ByteArrayInputStream(b.data));
        }
        String p = path == null || path.equals("/") ? "/index.html" : path;
        try {
            InputStream in = getAssets().open("www" + p);
            String mime = mime(p);
            return new WebResourceResponse(mime, mime.startsWith("text/") ? "utf-8" : null, 200, "OK", h, in);
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, empty());
        }
    }

    private static InputStream empty() {
        return new ByteArrayInputStream(new byte[0]);
    }

    private static String mime(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".txt")) return "text/plain";
        if (p.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    // --- barras del sistema -------------------------------------------------------------------------

    @SuppressWarnings("deprecation")
    private void edgeToEdge() {
        Window w = getWindow();
        w.setStatusBarColor(Color.TRANSPARENT);
        w.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(lp);
        }
        if (Build.VERSION.SDK_INT >= 29) {
            w.setNavigationBarContrastEnforced(false);
            w.setStatusBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT >= 30) w.setDecorFitsSystemWindows(false);
        else w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @SuppressWarnings("deprecation")
    private void listenInsets() {
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                int l, t, r, b, ime = 0;
                if (Build.VERSION.SDK_INT >= 30) {
                    Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    l = i.left; t = i.top; r = i.right; b = i.bottom;
                    if (in.isVisible(WindowInsets.Type.ime())) ime = in.getInsets(WindowInsets.Type.ime()).bottom;
                } else {
                    l = in.getSystemWindowInsetLeft(); t = in.getSystemWindowInsetTop(); r = in.getSystemWindowInsetRight(); b = in.getSystemWindowInsetBottom();
                    if (b > 150 * getResources().getDisplayMetrics().density) { ime = b; b = 0; }
                }
                // El teclado encoge la página; las barras solo dejan margen dentro de ella
                root.setPadding(0, 0, 0, ime);
                if (ime > 0) b = 0;
                float d = getResources().getDisplayMetrics().density;
                try {
                    JSONObject o = new JSONObject();
                    o.put("left", Math.round(l / d)); o.put("top", Math.round(t / d)); o.put("right", Math.round(r / d)); o.put("bottom", Math.round(b / d));
                    if (!o.toString().equals(insets.toString())) {
                        insets = o;
                        if (pageReady) emit("insets", o.toString());
                    }
                } catch (JSONException e) {
                    Log.w(TAG, e);
                }
                // Consumidos: las versiones nuevas de WebView aplicarían el teclado por segunda vez
                return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED : in.consumeSystemWindowInsets();
            }
        });
    }

    /** Iconos oscuros o claros en la barra de estado, según el tema del mapa. */
    @SuppressWarnings("deprecation")
    void bars(boolean darkIcons) {
        darkBars = darkIcons;
        if (intro != null) return; // sobre el color de la entrada, claros
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = w.getInsetsController();
            int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (c != null) c.setSystemBarsAppearance(darkIcons ? mask : 0, mask);
        } else {
            View v = w.getDecorView();
            int mask = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | (Build.VERSION.SDK_INT >= 26 ? View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0);
            int f = v.getSystemUiVisibility();
            v.setSystemUiVisibility(darkIcons ? f | mask : f & ~mask);
        }
    }

    // --- estado de la navegación ----------------------------------------------------------------------

    String info() throws JSONException {
        JSONObject o = new JSONObject();
        o.put("version", getPackageManagerVersion());
        o.put("sdk", Build.VERSION.SDK_INT);
        o.put("maker", Build.MANUFACTURER == null ? "" : Build.MANUFACTURER.toLowerCase(java.util.Locale.ROOT));
        o.put("granted", locator.granted());
        o.put("fine", locator.fine());
        o.put("gps", locator.satellite());
        o.put("battery", locator.batteryFree());
        o.put("notify", notifies());
        o.put("darkOff", locator.darkOff());
        o.put("resume", resume);
        o.put("again", again);
        o.put("net", new JSONObject(net.state()));
        o.put("power", new JSONObject(power.state()));
        o.put("insets", insets.length() > 0 ? insets : JSONObject.NULL);
        return o.toString();
    }

    void clearCache() {
        if (web != null) web.clearCache(true);
    }

    /** ¿Se ven las notificaciones de Atajo? Sin ellas, con la pantalla apagada no sale la siguiente maniobra. */
    private boolean notifies() {
        android.app.NotificationManager m = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        return m != null && m.areNotificationsEnabled();
    }

    private String getPackageManagerVersion() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException e) {
            return "";
        }
    }

    /** La página no ha retomado el viaje (no quedaba nada que seguir): que no se quede el GPS encendido para nadie. */
    private final Runnable orphan = new Runnable() {
        @Override
        public void run() {
            endTrip();
        }
    };

    private void endTrip() {
        setNavigating(false);
        NavService.stop(this);
        locator.mode(false);
        if (!started) locator.pause();
    }

    private final Runnable introLate = new Runnable() {
        @Override
        public void run() {
            introDone();
        }
    };

    /** Ya se ve la interfaz y hay mapa: la animación de entrada se recoge en ese punto. */
    void opened(float x, float y) {
        if (intro == null) return;
        root.removeCallbacks(introLate);
        intro.open(x, y);
        intro = null;
        bars(darkBars);
    }

    private void introDone() {
        if (intro == null) return;
        intro.drop();
        intro = null;
        bars(darkBars);
    }

    void onPageReady() {
        pageReady = true;
        if (intro != null) root.postDelayed(introLate, 1500);
        if (resume) root.postDelayed(orphan, 30000);
        if (note != null) root.removeView(note);
        note = null;
        if (locator.granted()) {
            locator.resume();
            locator.report();
            if (net.good()) locator.stock();
        }
        if (insets.length() > 0) emit("insets", insets.toString());
        if (pendingLink != null) {
            emit("link", JSONObject.quote(pendingLink));
            pendingLink = null;
        }
        if (pendingVoice) {
            pendingVoice = false;
            emit("voiceButton", "1");
        }
    }

    void setNavigating(boolean on) {
        navigating = on;
        resume = false;
        root.removeCallbacks(orphan);
        if (Build.VERSION.SDK_INT >= 27) setShowWhenLocked(on);
        if (on) askNotifications();
        if (Build.VERSION.SDK_INT >= 31 && hasPip()) {
            try {
                setPictureInPictureParams(pip(on));
            } catch (RuntimeException e) {
                Log.w(TAG, e);
            }
        }
    }

    private boolean hasPip() {
        return getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE);
    }

    void screenOn(boolean on) {
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    /** La ventana flotante, con la forma de la pantalla: de pie o tumbada. */
    private PictureInPictureParams pip(boolean auto) {
        boolean wide = root.getWidth() > root.getHeight();
        PictureInPictureParams.Builder b = new PictureInPictureParams.Builder().setAspectRatio(wide ? new Rational(4, 3) : new Rational(3, 4));
        // De dónde sale: así Android la encoge desde el mapa en vez de hacerla aparecer
        Rect r = new Rect();
        if (root.getGlobalVisibleRect(r) && r.width() > 0) b.setSourceRectHint(r);
        if (Build.VERSION.SDK_INT >= 31) {
            b.setAutoEnterEnabled(auto);
            // Al estirarla con los dedos, el mapa se vuelve a dibujar a su medida en lugar de verse ampliado
            b.setSeamlessResizeEnabled(false);
        }
        return b.build();
    }

    /** Al salir a otra app en plena ruta, el mapa se queda en una ventana pequeña. */
    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (!navigating || skipPip || Build.VERSION.SDK_INT < 26 || Build.VERSION.SDK_INT >= 31) return; // desde Android 12 lo hace el sistema
        if (!hasPip()) return;
        try {
            enterPictureInPictureMode(pip(true));
        } catch (RuntimeException e) {
            Log.w(TAG, e);
        }
    }

    @Override
    public void onPictureInPictureModeChanged(boolean on, Configuration c) {
        super.onPictureInPictureModeChanged(on, c);
        emit("pip", String.valueOf(on));
        fit();
    }

    @Override
    public void onMultiWindowModeChanged(boolean on, Configuration c) {
        super.onMultiWindowModeChanged(on, c);
        fit();
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        fit();
        // Han cambiado el idioma del teléfono o, en los ajustes del sistema, el de Atajo: la página decide si le toca otro
        String now = Lang.all(this);
        if (!now.equals(langs)) {
            langs = now;
            emit("locale", "true");
        }
        if (navigating && Build.VERSION.SDK_INT >= 31 && hasPip() && !isInPictureInPictureMode()) {
            try {
                setPictureInPictureParams(pip(true));
            } catch (RuntimeException e) {
                Log.w(TAG, e);
            }
        }
    }

    /**
     * La ventana ha cambiado de forma: girada, partida, flotante, estirada. Se piden otra vez los márgenes del sistema (los de pantalla completa no valen
     * en una ventana flotante) y se le dice a la página que se mida, ya y cuando Android haya terminado de colocarla. Antes se quedaba con las medidas
     * viejas hasta que alguien la tocaba.
     */
    private void fit() {
        root.requestApplyInsets();
        if (web != null) {
            web.requestLayout();
            web.invalidate();
        }
        root.removeCallbacks(fitted);
        root.post(fitted);
        root.postDelayed(fitted, 300);
        root.postDelayed(fitted, 1000);
    }

    private final Runnable fitted = new Runnable() {
        @Override
        public void run() {
            if (web != null) web.invalidate();
            emit("window", "null");
        }
    };

    // --- ciclo de vida ----------------------------------------------------------------------------------

    @Override
    protected void onStart() {
        super.onStart();
        started = true;
        if (web != null) web.onResume();
        locator.resume();
        if (pageReady) locator.report(); // puede volver de encender la ubicación en los ajustes
        power.start();
        locator.compass(compassWanted);
        fit();
    }

    @Override
    protected void onResume() {
        super.onResume();
        skipPip = false;
    }

    @Override
    protected void onStop() {
        super.onStop();
        started = false;
        locator.compass(false);
        power.stop();
        // En ruta se sigue escuchando el GPS y hablando aunque la pantalla esté apagada
        if (navigating) return;
        locator.pause();
        if (web != null) web.onPause();
    }

    @Override
    protected void onDestroy() {
        NavService.stop(this);
        locator.compass(false);
        locator.pause();
        voice.close();
        http.close();
        net.stop();
        root.removeCallbacks(stuck);
        root.removeCallbacks(fitted);
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        if (current == this) current = null;
        super.onDestroy();
    }

    void wantCompass(boolean on) {
        compassWanted = on;
        if (started) locator.compass(on);
    }

    /** Hasta Android 12; desde el 13 llega por BackNav. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        back();
    }

    void back() {
        if (pageReady) emit("back", "null");
        else moveTaskToBack(true);
    }

    /** La página dice si «atrás» cerraría algo suyo. */
    void backable(boolean something) {
        if (Build.VERSION.SDK_INT < 33) return;
        if (backNav == null) backNav = new BackNav(this);
        ((BackNav) backNav).want(something);
    }

    // --- permisos -----------------------------------------------------------------------------------------

    /** Cuándo se enseñó el aviso de la ubicación, y si ya se había dicho que no alguna vez. */
    private long askedAt;
    private boolean refusedBefore;
    /** Menos de esto no le da tiempo a nadie a leer el aviso y contestar: es que Android no lo ha enseñado. */
    private static final long NOBODY = 700;

    void requestLocation() {
        boolean fine = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        if (!fine) {
            SharedPreferences p = getPreferences(MODE_PRIVATE);
            boolean asked = p.getBoolean("asked", false);
            refusedBefore = shouldShowRequestPermissionRationale(Manifest.permission.ACCESS_FINE_LOCATION);
            if (asked && !locator.granted() && !refusedBefore) {
                appSettings();
                return;
            }
            askedAt = SystemClock.elapsedRealtime();
            p.edit().putBoolean("asked", true).apply();
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, RC_LOCATION);
            return;
        }
        if (!locator.enabled()) launch(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS));
        locator.resume();
        locator.report();
    }

    /** Denegado para siempre: Android ya no enseña el aviso, hay que ir a los ajustes de la app. */
    private void appSettings() {
        launch(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)));
        locator.report();
    }

    /**
     * El aviso de la ubicación se ha ido sin un sí. Un «no» lo recuerda Android, y a la segunda ya no lo enseña más. Pero cerrarlo tocando fuera, o que el sistema lo
     * quite, no es contestar: la próxima vez se vuelve a enseñar, en lugar de mandar a los ajustes a quien no ha dicho que no.
     */
    private void unanswered(boolean cancelled) {
        SharedPreferences p = getPreferences(MODE_PRIVATE);
        boolean no = refusedBefore || shouldShowRequestPermissionRationale(Manifest.permission.ACCESS_FINE_LOCATION);
        if (cancelled) p.edit().putBoolean("asked", false).apply();
        else if (!no && SystemClock.elapsedRealtime() - askedAt < NOBODY) appSettings();
        else if (!no && !p.getBoolean("closed", false)) p.edit().putBoolean("asked", false).putBoolean("closed", true).apply();
    }

    private void askNotifications() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED && !getPreferences(MODE_PRIVATE).getBoolean("notify", false)) {
            getPreferences(MODE_PRIVATE).edit().putBoolean("notify", true).apply();
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, RC_NOTIFY);
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code == RC_LOCATION) {
            if (!locator.granted()) unanswered(perms.length == 0);
            if (locator.granted() && !locator.enabled()) launch(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS));
            locator.resume();
            locator.report();
            if (navigating && locator.granted()) NavService.ensure(this);
        } else if (code == RC_NOTIFY) NavService.refresh(this);
    }

    // --- otras apps ------------------------------------------------------------------------------------------

    private boolean launch(Intent i) {
        try {
            startActivity(i);
            return true;
        } catch (ActivityNotFoundException e) {
            Log.w(TAG, e);
        } catch (SecurityException e) {
            Log.w(TAG, e);
        }
        return false;
    }

    void openUrl(String url) {
        Uri u = Uri.parse(url);
        String s = u.getScheme();
        if (!"https".equals(s) && !"http".equals(s) && !"tel".equals(s)) return;
        launch(new Intent("tel".equals(s) ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    void dial(String num) {
        launch(new Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", num.trim(), null)));
    }

    void share(String title, String text) {
        Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, title).putExtra(Intent.EXTRA_TEXT, text);
        launch(Intent.createChooser(i, title));
    }

    @SuppressWarnings("deprecation")
    void dictate(String prompt) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, Lang.spoken(this).toLanguageTag())
                .putExtra(RecognizerIntent.EXTRA_PROMPT, prompt);
        try {
            skipPip = true; // el dictado se abre encima: no es salir de la app
            startActivityForResult(i, RC_SPEECH);
        } catch (RuntimeException e) {
            Toast.makeText(this, R.string.no_dictation, Toast.LENGTH_LONG).show();
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == RC_SAVE) {
            String text = saving;
            saving = null;
            emit("saved", String.valueOf(result == RESULT_OK && data != null && data.getData() != null && write(data.getData(), text)));
            return;
        }
        if (code == RC_OPEN) {
            String text = result == RESULT_OK && data != null && data.getData() != null ? read(data.getData()) : null;
            emit("opened", text == null ? "null" : JSONObject.quote(text));
            return;
        }
        if (code != RC_SPEECH || result != RESULT_OK || data == null) return;
        ArrayList<String> l = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        if (l != null && !l.isEmpty()) emit("dictated", JSONObject.quote(l.get(0)));
    }

    // --- ficheros: exportar e importar favoritos y ajustes, sin pedir permisos de almacenamiento ----------

    void saveFile(String name, String mime, String text) {
        saving = text;
        skipPip = true;
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, name);
        try {
            startActivityForResult(i, RC_SAVE);
        } catch (RuntimeException e) {
            saving = null;
            emit("saved", "false");
        }
    }

    void openFile() {
        skipPip = true;
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                .putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/json", "application/gpx+xml", "application/octet-stream", "text/plain", "text/xml"});
        try {
            startActivityForResult(i, RC_OPEN);
        } catch (RuntimeException e) {
            emit("opened", "null");
        }
    }

    private boolean write(Uri u, String text) {
        if (text == null) return false;
        try {
            java.io.OutputStream o = getContentResolver().openOutputStream(u, "wt");
            if (o == null) return false;
            o.write(text.getBytes("UTF-8"));
            o.close();
            return true;
        } catch (IOException e) {
            Log.w(TAG, e);
            return false;
        } catch (RuntimeException e) {
            Log.w(TAG, e);
            return false;
        }
    }

    private String read(Uri u) {
        try {
            InputStream in = getContentResolver().openInputStream(u);
            if (in == null) return null;
            java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            for (int n; (n = in.read(buf)) > 0; ) {
                b.write(buf, 0, n);
                if (b.size() > 8 * 1024 * 1024) break; // nadie exporta 8 MB de favoritos
            }
            in.close();
            return b.toString("UTF-8");
        } catch (IOException e) {
            Log.w(TAG, e);
            return null;
        } catch (RuntimeException e) {
            Log.w(TAG, e);
            return null;
        }
    }

    /** Pantallas de ajustes del sistema que la página puede abrir. */
    void openSettings(String which) {
        Intent i;
        if ("battery".equals(which)) i = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
        else if ("location".equals(which)) i = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
        else if ("tts".equals(which)) i = new Intent("com.android.settings.TTS_SETTINGS");
        else if ("notifications".equals(which) && Build.VERSION.SDK_INT >= 26) i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
        else i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null));
        if (!launch(i)) launch(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)));
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        if (i != null && i.getBooleanExtra(AGAIN, false)) {
            // Se ha tocado el aviso de ruta cortada. Si la ventana se está volviendo a abrir, la página lo sabrá al empezar
            if (pageReady) emit("seguir", "null");
            else resume = Trip.resume(this, true) || resume;
            return;
        }
        link(i);
    }

    /** geo:, google.navigation:, enlaces de mapas, texto compartido y accesos directos del icono. */
    private void link(Intent i) {
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        String s = null;
        if (Intent.ACTION_VOICE_COMMAND.equals(i.getAction())) {
            if (pageReady) emit("voiceButton", "1");
            else pendingVoice = true;
            return;
        }
        if (Intent.ACTION_VIEW.equals(i.getAction())) s = i.getDataString();
        else if (Intent.ACTION_SEND.equals(i.getAction())) {
            CharSequence c = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
            s = c == null ? null : c.toString();
        }
        if (s == null || s.length() == 0) return;
        if (s.length() > 2000) s = s.substring(0, 2000);
        if (pageReady) emit("link", JSONObject.quote(s));
        else pendingLink = s;
    }
}
