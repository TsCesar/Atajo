package android.os;
import java.util.*; import java.util.concurrent.*;
public class Handler {
    private final Map<Runnable, List<Future<?>>> q = new HashMap<>();
    public Handler(Looper l) { if (l == null) throw new NullPointerException(); }
    public Handler() { if (!Sys.isMain()) throw new RuntimeException("Can't create handler inside thread that has not called Looper.prepare()"); }
    public final boolean post(Runnable r) { return postDelayed(r, 0); }
    public final synchronized boolean postDelayed(Runnable r, long ms) { q.computeIfAbsent(r, k -> new ArrayList<>()).add(Sys.MAIN.schedule(Sys.safe(r), ms, TimeUnit.MILLISECONDS)); return true; }
    public final synchronized void removeCallbacks(Runnable r) { List<Future<?>> l = q.remove(r); if (l != null) for (Future<?> f : l) f.cancel(false); }
    public final synchronized void removeCallbacksAndMessages(Object o) { for (List<Future<?>> l : q.values()) for (Future<?> f : l) f.cancel(false); q.clear(); }
}
