package app.atajo;

import android.annotation.TargetApi;
import android.app.LocaleManager;
import android.content.Context;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.os.Build;
import android.os.LocaleList;

import java.util.Locale;

/**
 * En qué idioma está la aplicación. Lo normal, el del teléfono; o el elegido en Ajustes. Desde Android 13 lo guarda el sistema, que también lo ofrece en
 * sus propios ajustes («Idiomas de las aplicaciones»), y él mismo da los textos nativos en ese idioma. Antes se guarda aquí y se le piden así.
 */
final class Lang {
    /** Con qué costumbres se habla y se dicta: lo dice la página cuando ya ha elegido sus textos (fr-CA, en-GB…). */
    static volatile String voice = "";

    /** El elegido, o "" si es el del teléfono. */
    static String chosen(Context c) {
        return Build.VERSION.SDK_INT >= 33 ? From13.chosen(c) : c.getSharedPreferences("idioma", Context.MODE_PRIVATE).getString("tag", "");
    }

    static void choose(Context c, String tag) {
        String t = tag == null ? "" : tag;
        if (Build.VERSION.SDK_INT >= 33) From13.choose(c, t);
        else c.getSharedPreferences("idioma", Context.MODE_PRIVATE).edit().putString("tag", t).commit(); // la página se vuelve a cargar enseguida
    }

    /** «fr|es-ES,en-GB»: el elegido y los del teléfono, por orden. */
    static String all(Context c) {
        LocaleList l = Resources.getSystem().getConfiguration().getLocales();
        return chosen(c) + "|" + (l.isEmpty() ? Locale.getDefault().toLanguageTag() : l.toLanguageTags());
    }

    /** Lo que hay que cambiarle a la configuración para que los textos salgan en el idioma elegido; null si no hace falta. */
    static Configuration override(Context c) {
        if (Build.VERSION.SDK_INT >= 33) return null;
        String t = chosen(c);
        if (t.isEmpty()) return null;
        Configuration o = new Configuration();
        o.fontScale = 0; // «sin decir»: si no, taparía la letra grande del sistema
        o.setLocale(Locale.forLanguageTag(t));
        return o;
    }

    /** Un texto nativo en el idioma de la aplicación, también desde un servicio. */
    static String text(Context c, int id, Object... with) {
        Configuration o = override(c);
        return (o == null ? c : c.createConfigurationContext(o)).getString(id, with);
    }

    /** El de la voz y el dictado. */
    static Locale spoken(Context c) {
        String t = voice.isEmpty() ? chosen(c) : voice;
        return t.isEmpty() ? Locale.getDefault() : Locale.forLanguageTag(t);
    }

    /** Lo que se dice a los servidores que dan nombres en varios idiomas. */
    static String accept(Context c) {
        Locale l = spoken(c);
        String full = l.toLanguageTag(), base = l.getLanguage();
        return full.equals(base) ? base + ",en;q=0.5" : full + "," + base + ";q=0.9,en;q=0.5";
    }

    /** Aparte, para que los Android de antes no tropiecen con clases que no tienen. */
    @TargetApi(33)
    private static final class From13 {
        static String chosen(Context c) {
            LocaleManager m = (LocaleManager) c.getSystemService(Context.LOCALE_SERVICE);
            LocaleList l = m == null ? null : m.getApplicationLocales();
            return l == null || l.isEmpty() ? "" : l.get(0).toLanguageTag();
        }

        static void choose(Context c, String tag) {
            LocaleManager m = (LocaleManager) c.getSystemService(Context.LOCALE_SERVICE);
            if (m != null) m.setApplicationLocales(tag.isEmpty() ? LocaleList.getEmptyLocaleList() : LocaleList.forLanguageTags(tag));
        }
    }

    private Lang() {
    }
}
