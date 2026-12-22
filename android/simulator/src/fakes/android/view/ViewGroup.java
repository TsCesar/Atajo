package android.view;
import android.content.Context; import android.os.*;
public class ViewGroup extends View { public java.util.List<View> kids = new java.util.ArrayList<>(); public static class LayoutParams { public static final int MATCH_PARENT = -1; public LayoutParams(int a, int b) {} public LayoutParams(LayoutParams p) {} public LayoutParams() {} } public static class MarginLayoutParams extends LayoutParams { public MarginLayoutParams(int a, int b) { super(a, b); } }
    public ViewGroup(Context c) { super(c); } public void addView(View v) { Sys.needMain("addView"); kids.add(v); } public void addView(View v, int i, LayoutParams p) { Sys.needMain("addView"); kids.add(i, v); } public void removeView(View v) { Sys.needMain("removeView"); kids.remove(v); } }
