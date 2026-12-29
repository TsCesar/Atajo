package app.atajo;

import android.content.Context;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;
import android.webkit.JavascriptInterface;

/**
 * Lo que la página puede pedirle al teléfono (ver web/src/native/bridge.ts).
 * Estos métodos llegan en un hilo propio del WebView: todo lo que toca la pantalla se pasa al principal.
 */
final class Bridge {
    private final MainActivity a;
    private final Http http;
    private final Locator loc;
    private final Voice voice;

    Bridge(MainActivity a, Http http, Locator loc, Voice voice) {
        this.a = a;
        this.http = http;
        this.loc = loc;
        this.voice = voice;
    }

    private void ui(Runnable r) {
        a.runOnUiThread(r);
    }

    @JavascriptInterface
    public String info() {
        try {
            return a.info();
        } catch (Exception e) {
            Log.w(MainActivity.TAG, e);
            return "{}";
        }
    }

    /** La hora con la que van fechadas las posiciones: no salta aunque cambie la del teléfono. */
    @JavascriptInterface
    public double clock() {
        return Locator.clock();
    }

    @JavascriptInterface
    public void ready() {
        ui(new Runnable() { @Override public void run() { a.onPageReady(); } });
    }

    /** La interfaz ya está a la vista: se recoge la animación de entrada en ese punto (píxeles de la pantalla). */
    @JavascriptInterface
    public void opened(final int x, final int y) {
        ui(new Runnable() { @Override public void run() { a.opened(x, y); } });
    }

    /** Cuánto movimiento se quiere («none»: nada), para la próxima vez que se abra la aplicación. */
    @JavascriptInterface
    public void motion(String level) {
        a.getSharedPreferences("intro", android.content.Context.MODE_PRIVATE).edit().putString("motion", level).apply();
    }

    /** «fr|es-ES,en-GB»: el idioma elegido y los del teléfono. */
    @JavascriptInterface
    public String locale() {
        return Lang.all(a);
    }

    /** Elige el idioma de la aplicación; "" es el del teléfono. Se guarda antes de volver, porque la página se carga otra vez enseguida. */
    @JavascriptInterface
    public void language(String tag) {
        Lang.choose(a, tag);
    }

    /** En qué idioma habla la página: el de la voz, el dictado y lo que se pide a los servidores. */
    @JavascriptInterface
    public void speaks(final String tag) {
        ui(new Runnable() { @Override public void run() { voice.language(tag); Http.languages = Lang.accept(a); } });
    }

    @JavascriptInterface
    public void requestLocation() {
        ui(new Runnable() { @Override public void run() { a.requestLocation(); } });
    }

    @JavascriptInterface
    public void location(final String mode) {
        ui(new Runnable() { @Override public void run() { loc.mode("nav".equals(mode)); } });
    }

    @JavascriptInterface
    public void compass(final boolean on) {
        ui(new Runnable() { @Override public void run() { a.wantCompass(on); } });
    }

    @JavascriptInterface
    public void speak(final String text, final boolean flush, final String chime) {
        ui(new Runnable() { @Override public void run() { voice.speak(text, flush, chime); } });
    }

    @JavascriptInterface
    public void hush() {
        ui(new Runnable() { @Override public void run() { voice.hush(); } });
    }

    @JavascriptInterface
    public String voices() {
        return voice.list();
    }

    @JavascriptInterface
    public void setVoice(final String name, final float rate) {
        ui(new Runnable() { @Override public void run() { voice.choose(name, rate); } });
    }

    @JavascriptInterface
    public void navStart(final String json) {
        ui(new Runnable() { @Override public void run() { a.setNavigating(true); NavService.prepare(json); if (loc.granted()) NavService.start(a); } });
    }

    @JavascriptInterface
    public void navUpdate(final String json) {
        ui(new Runnable() { @Override public void run() { NavService.update(a, json); } });
    }

    @JavascriptInterface
    public void navStop() {
        ui(new Runnable() { @Override public void run() { a.setNavigating(false); NavService.stop(a); } });
    }

    @JavascriptInterface
    public void screenOn(final boolean on) {
        ui(new Runnable() { @Override public void run() { a.screenOn(on); } });
    }

    @JavascriptInterface
    public void bars(final boolean darkIcons) {
        ui(new Runnable() { @Override public void run() { a.bars(darkIcons); } });
    }

    @JavascriptInterface
    public void http(int id, String method, String url, String headers, String body, int timeout) {
        http.request(id, method, url, headers, body, timeout);
    }

    @JavascriptInterface
    public void httpCancel(int id) {
        http.cancel(id);
    }

    @JavascriptInterface
    public void share(final String title, final String text) {
        ui(new Runnable() { @Override public void run() { a.share(title, text); } });
    }

    @JavascriptInterface
    public void dial(final String num) {
        ui(new Runnable() { @Override public void run() { a.dial(num); } });
    }

    @JavascriptInterface
    public void open(final String url) {
        ui(new Runnable() { @Override public void run() { a.openUrl(url); } });
    }

    @JavascriptInterface
    public void dictate(final String prompt) {
        ui(new Runnable() { @Override public void run() { a.dictate(prompt); } });
    }

    @JavascriptInterface
    @SuppressWarnings("deprecation")
    public void vibrate(int ms) {
        Vibrator v = (Vibrator) a.getSystemService(Context.VIBRATOR_SERVICE);
        if (v == null || !v.hasVibrator()) return;
        if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
        else v.vibrate(ms);
    }

    @JavascriptInterface
    public void settings(final String which) {
        ui(new Runnable() { @Override public void run() { a.openSettings(which); } });
    }

    @JavascriptInterface
    public void saveFile(final String name, final String mime, final String text) {
        ui(new Runnable() { @Override public void run() { a.saveFile(name, mime, text); } });
    }

    @JavascriptInterface
    public void openFile() {
        ui(new Runnable() { @Override public void run() { a.openFile(); } });
    }

    // --- regiones sin conexión ---------------------------------------------------------------------

    @JavascriptInterface
    public String regions() {
        return Regions.list(a);
    }

    @JavascriptInterface
    public boolean regionDelete(String id) {
        boolean ok = Regions.delete(a, id);
        if (ok) MainActivity.emit("regions", "null");
        return ok;
    }

    /** Comprueba los ficheros de una región; responde con el evento `regioncheck`. */
    @JavascriptInterface
    public void regionCheck(String id) {
        Regions.check(a, id);
    }

    /** Vacía lo que la WebView guarda de paso (fotos y páginas vistas). No toca mapas, ajustes ni sitios. */
    @JavascriptInterface
    public void clearCache() {
        ui(new Runnable() { @Override public void run() { a.clearCache(); } });
    }

    @JavascriptInterface
    public String storage() {
        return Regions.storage(a);
    }

    @JavascriptInterface
    public void download(String json) {
        try {
            Downloads.get(a).start(json);
        } catch (Exception e) {
            Log.w(MainActivity.TAG, e);
            MainActivity.emit("download", org.json.JSONObject.quote("error:" + e.getMessage()));
        }
    }

    @JavascriptInterface
    public void downloadPause(String id) {
        Downloads.get(a).pause(id);
    }

    @JavascriptInterface
    public void downloadCancel(String id) {
        Downloads.get(a).cancel(id);
    }

    @JavascriptInterface
    public String downloads() {
        return Downloads.get(a).list();
    }

    /** ¿Cerraría algo el gesto «atrás»? Si no, lo hace el sistema (Android 13 y posteriores). */
    @JavascriptInterface
    public void backable(final boolean something) {
        ui(new Runnable() { @Override public void run() { a.backable(something); } });
    }

    @JavascriptInterface
    public void background() {
        ui(new Runnable() { @Override public void run() { a.moveTaskToBack(true); } });
    }
}
