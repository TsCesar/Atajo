package android.os;
import java.util.*;
/** Lista de idiomas del teléfono o de la aplicación. */
public final class LocaleList {
    private static final LocaleList NONE = new LocaleList(); private final List<Locale> l;
    public LocaleList(Locale... x) { l = Arrays.asList(x); }
    public static LocaleList getEmptyLocaleList() { return NONE; } public static LocaleList getDefault() { return Sys.languages(); }
    public static LocaleList forLanguageTags(String s) { if (s == null || s.isEmpty()) return NONE; List<Locale> o = new ArrayList<>(); for (String t : s.split(",")) o.add(Locale.forLanguageTag(t)); return new LocaleList(o.toArray(new Locale[0])); }
    public boolean isEmpty() { return l.isEmpty(); } public int size() { return l.size(); } public Locale get(int i) { return l.get(i); }
    public String toLanguageTags() { StringBuilder b = new StringBuilder(); for (Locale x : l) b.append(b.length() > 0 ? "," : "").append(x.toLanguageTag()); return b.toString(); }
}
