package android.os;
import java.util.*; import java.util.concurrent.*;
/** Estado del "teléfono" de pruebas. */
public class Sys {
    public static final ScheduledThreadPoolExecutor MAIN = new ScheduledThreadPoolExecutor(1, r -> { Thread t = new Thread(r, "main-ui"); t.setDaemon(true); return t; });
    static { MAIN.setRemoveOnCancelPolicy(true); }
    public static final List<String> log = Collections.synchronizedList(new ArrayList<String>());
    public static final List<String> crashes = Collections.synchronizedList(new ArrayList<String>());
    public static final Set<String> granted = Collections.synchronizedSet(new HashSet<String>());
    public static final Set<String> features = Collections.synchronizedSet(new HashSet<String>(Arrays.asList("android.software.picture_in_picture")));
    public static final Map<String, Object> services = new ConcurrentHashMap<String, Object>();
    public static final Map<String, String> prefs = new ConcurrentHashMap<String, String>();
    public static volatile boolean locationOn = true, ttsInstalled = true, wake = false;
    public static volatile String notification = "", requested = "";
    /** Veces que se ha dicho que no a la ubicación. */
    public static volatile int refused = 0;
    /** Los idiomas del teléfono (-Didiomas=fr-FR,en-GB) y a quién avisar si cambian. */
    public static volatile String phone = System.getProperty("idiomas", "es-ES"); public static volatile Runnable changed;
    public static LocaleList languages() { return LocaleList.forLanguageTags(phone); }
    public static void log(String s) { log.add(s); }
    public static boolean isMain() { return Thread.currentThread().getName().equals("main-ui"); }
    public static void needMain(String what) { if (!isMain()) crash(new IllegalStateException(what + " llamado desde " + Thread.currentThread().getName())); }
    public static void crash(Throwable t) { java.io.StringWriter w = new java.io.StringWriter(); t.printStackTrace(new java.io.PrintWriter(w)); crashes.add(w.toString()); System.err.println("CRASH " + w); if (t instanceof RuntimeException) throw (RuntimeException) t; }
    public static <T> T onMain(Callable<T> c) throws Exception { if (isMain()) return c.call(); try { return MAIN.submit(c).get(20, TimeUnit.SECONDS); } catch (ExecutionException e) { Throwable x = e.getCause(); java.io.StringWriter w = new java.io.StringWriter(); x.printStackTrace(new java.io.PrintWriter(w)); crashes.add(w.toString()); System.err.println("CRASH " + w); throw e; } }
    public static Runnable safe(final Runnable r) { return () -> { try { r.run(); } catch (Throwable t) { java.io.StringWriter w = new java.io.StringWriter(); t.printStackTrace(new java.io.PrintWriter(w)); crashes.add(w.toString()); System.err.println("CRASH " + w); } }; }
}
