package android.graphics;
public class Insets { public final int left, top, right, bottom; Insets(int l, int t, int r, int b) { if (android.os.Build.VERSION.SDK_INT < 29) throw new NoClassDefFoundError("Insets"); left = l; top = t; right = r; bottom = b; } public static Insets of(int l, int t, int r, int b) { return new Insets(l, t, r, b); } }
