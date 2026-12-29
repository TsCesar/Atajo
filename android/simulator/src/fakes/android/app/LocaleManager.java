package android.app;
import android.os.*;
/** El idioma de cada aplicación, desde Android 13: lo guarda el sistema y, al cambiar, avisa a la aplicación como de cualquier otro cambio de configuración. */
public class LocaleManager {
    public LocaleList getApplicationLocales() { return LocaleList.forLanguageTags(Sys.prefs.getOrDefault("#idioma", "")); }
    public void setApplicationLocales(LocaleList l) { Sys.prefs.put("#idioma", l.toLanguageTags()); Sys.log("idioma de la aplicación: " + (l.isEmpty() ? "el del teléfono" : l.toLanguageTags())); if (Sys.changed != null) Sys.MAIN.execute(Sys.safe(Sys.changed)); }
}
