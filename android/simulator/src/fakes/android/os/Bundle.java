package android.os;
import java.util.*;
public class Bundle extends BaseBundle { public final Map<String, Object> m = new HashMap<>(); public Bundle() {} public void putBoolean(String k, boolean v) { m.put(k, v); } public void putString(String k, String v) { m.put(k, v); } public boolean getBoolean(String k) { return Boolean.TRUE.equals(m.get(k)); } }
