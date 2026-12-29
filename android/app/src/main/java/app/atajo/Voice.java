package app.atajo;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.SoundPool;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.MissingResourceException;
import java.util.Set;

/**
 * Voz y pitidos. Baja la música mientras habla, pone el pitido delante de la frase y no se pisa a sí misma.
 * Todo se llama desde el hilo principal, salvo list().
 */
final class Voice implements TextToSpeech.OnInitListener {
    private static final class Item {
        final String text;
        final String chime;

        Item(String text, String chime) {
            this.text = text;
            this.chime = chime;
        }
    }

    private final Context ctx;
    private final AudioManager audio;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ArrayDeque<Item> queue = new ArrayDeque<Item>();
    private final AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build();
    private final SoundPool pool;
    private final int alert, speed, arrive;
    private TextToSpeech tts;
    private volatile boolean ready;
    private boolean failed;
    private int current;
    private boolean busy;
    private Object focus;
    private String wanted = "";
    private float rate = 1;

    private final AudioManager.OnAudioFocusChangeListener ignore = new AudioManager.OnAudioFocusChangeListener() {
        @Override
        public void onAudioFocusChange(int change) { // son frases cortas: no hay nada que pausar
        }
    };
    private final Runnable release = new Runnable() {
        @Override
        public void run() {
            if (!busy) unfocus();
        }
    };

    Voice(Context c) {
        ctx = c.getApplicationContext();
        audio = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        pool = new SoundPool.Builder().setMaxStreams(2).setAudioAttributes(attrs).build();
        alert = pool.load(ctx, R.raw.alert, 1);
        speed = pool.load(ctx, R.raw.speed, 1);
        arrive = pool.load(ctx, R.raw.arrive, 1);
        tts = new TextToSpeech(ctx, this);
        // Si el motor no contesta, al menos que suenen los avisos
        ui.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (ready) return;
                failed = true;
                pump();
            }
        }, 8000);
    }

    @Override
    public void onInit(final int status) {
        // Puede llegar antes de que termine el constructor: se pospone
        ui.post(new Runnable() {
            @Override
            public void run() {
                if (tts == null) return;
                if (status != TextToSpeech.SUCCESS) {
                    Log.w(MainActivity.TAG, "Sin motor de voz: " + status);
                    failed = true;
                    pump();
                    return;
                }
                tts.setAudioAttributes(attrs);
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String id) {
                    }

                    @Override
                    public void onDone(String id) {
                        finished(id);
                    }

                    @Override
                    @SuppressWarnings("deprecation")
                    public void onError(String id) {
                        finished(id);
                    }

                    @Override
                    public void onError(String id, int code) {
                        finished(id);
                    }
                });
                apply();
                ready = true;
                pump();
            }
        });
    }

    private void apply() {
        tts.setSpeechRate(rate);
        try {
            if (wanted.length() > 0) {
                Set<android.speech.tts.Voice> all = tts.getVoices();
                if (all != null) for (android.speech.tts.Voice v : all)
                    if (wanted.equals(v.getName()) && tts.setVoice(v) == TextToSpeech.SUCCESS) return;
            }
            // El idioma de la aplicación; si el teléfono no tiene esa voz, la de una lengua que se lee casi igual, y si tampoco, la que haya
            Locale l = Lang.spoken(ctx);
            String base = l.getLanguage();
            int r = tts.setLanguage(l);
            if (r < TextToSpeech.LANG_AVAILABLE) r = tts.setLanguage(new Locale(base));
            boolean own = r >= TextToSpeech.LANG_AVAILABLE;
            if (!own && "ca gl eu ast an".contains(base)) tts.setLanguage(new Locale("es", "ES"));
            MainActivity.emit("voicelang", own ? "true" : "false");
        } catch (RuntimeException e) { // hay motores de terceros que fallan aquí
            Log.w(MainActivity.TAG, e);
        }
    }

    void choose(String name, float speechRate) {
        wanted = name == null ? "" : name;
        rate = Math.max(0.5f, Math.min(2f, speechRate));
        if (ready) apply();
    }

    /** La página ya sabe en qué idioma habla. */
    void language(String tag) {
        Lang.voice = tag == null ? "" : tag;
        if (ready) apply();
    }

    /** Voces instaladas en el idioma de la aplicación, para elegir en Ajustes; primero las de su región. */
    String list() {
        JSONArray out = new JSONArray();
        TextToSpeech t = tts;
        if (!ready || t == null) return "[]";
        try {
            Set<android.speech.tts.Voice> all = t.getVoices();
            if (all == null) return "[]";
            final Locale want = Lang.spoken(ctx);
            List<android.speech.tts.Voice> es = new ArrayList<android.speech.tts.Voice>();
            for (android.speech.tts.Voice v : all) {
                if (v == null || v.getLocale() == null) continue;
                Set<String> f = v.getFeatures();
                if (iso3(v.getLocale()).equals(iso3(want)) && (f == null || !f.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))) es.add(v);
            }
            Collections.sort(es, new Comparator<android.speech.tts.Voice>() {
                @Override
                public int compare(android.speech.tts.Voice x, android.speech.tts.Voice y) {
                    boolean a = region(x).equals(want.getCountry()), b = region(y).equals(want.getCountry());
                    if (a != b) return a ? -1 : 1;
                    return x.getName().compareTo(y.getName());
                }
            });
            for (android.speech.tts.Voice v : es)
                out.put(new JSONObject().put("id", v.getName()).put("region", region(v)).put("net", v.isNetworkConnectionRequired()));
        } catch (JSONException e) {
            Log.w(MainActivity.TAG, e);
        } catch (RuntimeException e) {
            Log.w(MainActivity.TAG, e);
        }
        return out.toString();
    }

    /** Los motores de voz dan el idioma con dos letras o con tres, según cuál. */
    private static String iso3(Locale l) {
        try {
            return l.getISO3Language();
        } catch (MissingResourceException e) {
            return l.getLanguage();
        }
    }

    /** Y la región, igual: se deja en dos letras. */
    private static String region(android.speech.tts.Voice v) {
        String c = v.getLocale().getCountry();
        if (c.length() != 3) return c;
        for (String x : Locale.getISOCountries()) if (new Locale("", x).getISO3Country().equals(c)) return x;
        return c;
    }

    // --- cola ---------------------------------------------------------------------------------------

    void speak(String text, boolean flush, String chime) {
        if (flush) hush();
        // Una indicación vieja no sirve: si se acumulan, se tiran las primeras
        while (queue.size() > 2) queue.poll();
        queue.add(new Item(text == null ? "" : text, chime == null ? "" : chime));
        pump();
    }

    void hush() {
        queue.clear();
        current++;
        busy = false;
        if (ready) tts.stop();
        ui.removeCallbacks(release);
        ui.postDelayed(release, 400);
    }

    private void pump() {
        if (busy || queue.isEmpty()) return;
        if (!ready && !failed) return; // el motor aún está arrancando: onInit vuelve a llamar
        Item it = queue.poll();
        // Con una llamada en curso no se habla encima
        int m = audio.getMode();
        if (m == AudioManager.MODE_IN_CALL || m == AudioManager.MODE_IN_COMMUNICATION) {
            pump();
            return;
        }
        busy = true;
        final int id = ++current;
        final String text = ready ? it.text : "";
        focus();
        int wait = 0;
        int s = it.chime.equals("alert") ? alert : it.chime.equals("speed") ? speed : it.chime.equals("arrive") ? arrive : 0;
        if (s != 0) {
            pool.play(s, 1, 1, 1, 0, 1);
            wait = it.chime.equals("arrive") ? 1000 : 560;
        }
        ui.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (id != current) return;
                if (text.length() == 0 || tts.speak(text, TextToSpeech.QUEUE_FLUSH, new Bundle(), String.valueOf(id)) != TextToSpeech.SUCCESS) {
                    next(id);
                    return;
                }
                // Por si el motor no avisa al terminar
                ui.postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        next(id);
                    }
                }, 5000 + text.length() * 130L);
            }
        }, wait);
    }

    /** Llega desde un hilo del motor de voz. */
    private void finished(final String id) {
        ui.post(new Runnable() {
            @Override
            public void run() {
                try {
                    next(Integer.parseInt(id));
                } catch (NumberFormatException e) {
                    Log.w(MainActivity.TAG, e);
                }
            }
        });
    }

    private void next(int id) {
        if (id != current || !busy) return;
        busy = false;
        pump();
        if (!busy) {
            ui.removeCallbacks(release);
            ui.postDelayed(release, 300);
            // La guía por voz espera a que la cola se vacíe para decir la frase siguiente
            MainActivity.emit("voiceidle", "true");
        }
    }

    @SuppressWarnings("deprecation")
    private void focus() {
        ui.removeCallbacks(release);
        if (focus != null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            AudioFocusRequest q = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(attrs).setOnAudioFocusChangeListener(ignore, ui).build();
            audio.requestAudioFocus(q);
            focus = q;
        } else {
            audio.requestAudioFocus(ignore, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
            focus = ignore;
        }
    }

    @SuppressWarnings("deprecation")
    private void unfocus() {
        if (focus == null) return;
        if (Build.VERSION.SDK_INT >= 26) audio.abandonAudioFocusRequest((AudioFocusRequest) focus);
        else audio.abandonAudioFocus(ignore);
        focus = null;
    }

    void close() {
        hush();
        ui.removeCallbacksAndMessages(null);
        unfocus();
        pool.release();
        ready = false;
        TextToSpeech t = tts;
        tts = null;
        if (t != null) t.shutdown();
    }
}
