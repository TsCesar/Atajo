package android.content.res;
import android.os.*; import java.util.*;
public class Configuration { public float fontScale = 1; public int uiMode, orientation = 1, screenWidthDp = 411, screenHeightDp = 890, densityDpi = 440; public Locale one;
    public Configuration() {} public Configuration(Configuration c) { one = c.one; fontScale = c.fontScale; }
    public void setLocale(Locale l) { one = l; } public LocaleList getLocales() { return one != null ? new LocaleList(one) : Sys.languages(); } }
