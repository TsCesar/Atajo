import org.json.*;
public class Json { static JSONArray array(String s) throws Exception { JSONObject o = new JSONObject("{\"a\":" + s + "}"); java.lang.reflect.Field f = JSONObject.class.getDeclaredField("m"); f.setAccessible(true); return (JSONArray) ((java.util.Map<?, ?>) f.get(o)).get("a"); } }
