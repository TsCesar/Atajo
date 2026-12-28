package android.content;
import java.util.*; import android.os.*; import android.content.pm.*; import android.content.res.*;
public class ContextWrapper extends Context {
    public ContextWrapper(Context c) {}
    private static final Context APP = new ContextWrapper(null);
    private static final PackageManager PM = new PackageManager2(); private static final Resources RES = new Resources2(); private static final AssetManager ASSETS = new AssetManager();
    public String getString(int id) { return text(id); } public CharSequence getText(int id) { return text(id); }
    public Context getApplicationContext() { return APP; }
    public Object getSystemService(String n) { Object o = Sys.services.get(n); if (o == null) throw new RuntimeException("servicio " + n + " sin simular"); return o; }
    private static final ContentResolver CR = new ContentResolver(); public ContentResolver getContentResolver() { return CR; } public PackageManager getPackageManager() { return PM; } public String getPackageName() { return "app.atajo"; } public Resources getResources() { return RES; } public AssetManager getAssets() { return ASSETS; }
    public ApplicationInfo getApplicationInfo() { return new ApplicationInfo(); } public Resources.Theme getTheme() { return null; }
    public int checkSelfPermission(String p) { return Sys.granted.contains(p) ? 0 : -1; }
    public java.util.concurrent.Executor getMainExecutor() { if (Build.VERSION.SDK_INT < 28) throw new NoSuchMethodError(); return r -> Sys.MAIN.execute(Sys.safe(r)); }
    public void startActivity(Intent i) { Sys.needMain("startActivity"); Sys.log("abre " + i); }
    public ComponentName startService(Intent i) { return android.app.Service.launch(this, i, false); }
    public ComponentName startForegroundService(Intent i) { if (Build.VERSION.SDK_INT < 26) throw new NoSuchMethodError(); return android.app.Service.launch(this, i, true); }
    public boolean stopService(Intent i) { return android.app.Service.halt(i.cls); }
    public SharedPreferences getSharedPreferences(String n, int m) { return new Prefs(); }
    /** Carpeta privada de la app: una por proceso de prueba (o la que diga -Dfiles) */
    private static final java.io.File FILES = new java.io.File(System.getProperty("files", System.getProperty("java.io.tmpdir") + "/atajo-files-" + ProcessHandle.current().pid()));
    public java.io.File getCacheDir() { java.io.File c = new java.io.File(FILES.getParentFile(), FILES.getName() + "-cache"); c.mkdirs(); return c; }
    public java.io.File getFilesDir() { FILES.mkdirs(); return FILES; }
    static class Prefs implements SharedPreferences { public Map<String, ?> getAll() { return Sys.prefs; } public String getString(String k, String d) { return Sys.prefs.getOrDefault(k, d); } public Set<String> getStringSet(String k, Set<String> d) { return d; } public int getInt(String k, int d) { return d; } public long getLong(String k, long d) { return d; } public float getFloat(String k, float d) { return d; } public boolean getBoolean(String k, boolean d) { String s = Sys.prefs.get(k); return s == null ? d : s.equals("true"); } public boolean contains(String k) { return Sys.prefs.containsKey(k); } public void registerOnSharedPreferenceChangeListener(OnSharedPreferenceChangeListener l) {} public void unregisterOnSharedPreferenceChangeListener(OnSharedPreferenceChangeListener l) {}
        public Editor edit() { final Map<String, String> n = new HashMap<>(); return new Editor() { public Editor putString(String k, String v) { n.put(k, v); return this; } public Editor putStringSet(String k, Set<String> v) { return this; } public Editor putInt(String k, int v) { return this; } public Editor putLong(String k, long v) { return this; } public Editor putFloat(String k, float v) { return this; } public Editor putBoolean(String k, boolean v) { n.put(k, "" + v); return this; } public Editor remove(String k) { return this; } public Editor clear() { return this; } public boolean commit() { Sys.prefs.putAll(n); return true; } public void apply() { commit(); } }; } }
    static class PackageManager2 extends PackageManager { public PackageInfo getPackageInfo(String p, int f) { PackageInfo i = new PackageInfo(); i.versionName = "1.0"; return i; } public boolean hasSystemFeature(String f) { return Sys.features.contains(f); } }
    static String text(int id) { try { for (java.lang.reflect.Field f : Class.forName("app.atajo.R$string").getFields()) if (f.getInt(null) == id) { java.util.regex.Matcher m = java.util.regex.Pattern.compile("name=\"" + f.getName() + "\">([^<]*)<").matcher(new String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(System.getProperty("strings"))), "UTF-8")); if (m.find()) return m.group(1); } } catch (Exception e) { throw new RuntimeException(e); } throw new Resources.NotFoundException("#" + id); }
    static class Resources2 extends Resources { Resources2() { super(null, null, null); } public int getColor(int id, Theme t) { return 0xffEEF0EB; } public android.util.DisplayMetrics getDisplayMetrics() { android.util.DisplayMetrics d = new android.util.DisplayMetrics(); d.density = 2.75f; return d; } public CharSequence getText(int id) { return "res" + id; } public String getString(int id) { return text(id); } }
}
