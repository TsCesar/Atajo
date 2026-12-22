package android.app;
import android.content.*; import android.os.*;
public class PendingIntent { public static final int FLAG_UPDATE_CURRENT = 1 << 27, FLAG_IMMUTABLE = 1 << 26; public Intent i; public Context c; public boolean service;
    static PendingIntent of(Context c, Intent i, int f, boolean s) { if (Build.VERSION.SDK_INT >= 31 && (f & FLAG_IMMUTABLE) == 0) throw new IllegalArgumentException("FLAG_IMMUTABLE"); PendingIntent p = new PendingIntent(); p.i = i; p.c = c; p.service = s; return p; }
    public static PendingIntent getActivity(Context c, int r, Intent i, int f) { return of(c, i, f, false); } public static PendingIntent getService(Context c, int r, Intent i, int f) { return of(c, i, f, true); } }
