package org.json;
import java.util.*;
public class JSONArray { final List<Object> l = new ArrayList<>(); public JSONArray put(Object o) { l.add(o); return this; } public int length() { return l.size(); } public Object get(int i) { return l.get(i); } public String toString() { StringBuilder b = new StringBuilder("["); for (Object o : l) { if (b.length() > 1) b.append(','); b.append(JSONObject.enc(o)); } return b.append(']').toString(); } }
