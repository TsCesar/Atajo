package android.content;
import java.util.*; import android.net.Uri; import android.os.Bundle;
public class Intent { public static final String ACTION_VIEW = "android.intent.action.VIEW", ACTION_SEND = "android.intent.action.SEND", ACTION_MAIN = "android.intent.action.MAIN", ACTION_DIAL = "android.intent.action.DIAL", CATEGORY_LAUNCHER = "android.intent.category.LAUNCHER", EXTRA_TEXT = "android.intent.extra.TEXT", EXTRA_SUBJECT = "android.intent.extra.SUBJECT";
    public static final int FLAG_ACTIVITY_NEW_TASK = 0x10000000, FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY = 0x00100000;
    public String action, type; public Uri data; public Class<?> cls; public int flags; public final Map<String, Object> ex = new HashMap<>(); public final Set<String> cat = new HashSet<>(); public Intent inner;
    public Intent() {} public Intent(String a) { action = a; } public Intent(String a, Uri u) { action = a; data = u; } public Intent(Context c, Class<?> k) { if (c == null) throw new NullPointerException(); cls = k; }
    public static Intent createChooser(Intent i, CharSequence t) { Intent o = new Intent("android.intent.action.CHOOSER"); o.inner = i; return o; }
    public Intent setAction(String a) { action = a; return this; } public Intent addCategory(String c) { cat.add(c); return this; } public Intent setType(String t) { type = t; return this; } public Intent addFlags(int f) { flags |= f; return this; } public int getFlags() { return flags; }
    public Intent putExtra(String k, String v) { ex.put(k, v); return this; } public String getAction() { return action; } public String getDataString() { return data == null ? null : data.toString(); } public CharSequence getCharSequenceExtra(String k) { return (CharSequence) ex.get(k); } public String getStringExtra(String k) { return (String) ex.get(k); }
    @SuppressWarnings("unchecked") public ArrayList<String> getStringArrayListExtra(String k) { return (ArrayList<String>) ex.get(k); }
    public String toString() { return action + " " + (data == null ? "" : data) + (cls == null ? "" : cls.getSimpleName()) + (inner == null ? "" : " [" + inner + " " + inner.ex + "]"); } }
