package android.content.res;
/** Los textos los pone ContextWrapper (Resources2); aquí, lo que se pregunta al sistema. */
public class Resources {
    public static class NotFoundException extends RuntimeException { public NotFoundException(String s) { super(s); } } public final class Theme {}
    private static final Resources SYSTEM = new Resources(null, null, null); public static Resources getSystem() { return SYSTEM; }
    public Resources(AssetManager a, android.util.DisplayMetrics d, Configuration c) {} public Configuration getConfiguration() { return new Configuration(); }
    public int getColor(int id) { return 0; } public int getColor(int id, Theme t) { return 0; } public android.util.DisplayMetrics getDisplayMetrics() { return new android.util.DisplayMetrics(); } public CharSequence getText(int id) { return ""; } public String getString(int id) { return ""; } public String getString(int id, Object... a) { return ""; }
}
