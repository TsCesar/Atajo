package android.app;
import java.util.*;
/** Solo por qué se cerró la aplicación la última vez (-Dcierre=motivo). */
public class ActivityManager { public List<ApplicationExitInfo> getHistoricalProcessExitReasons(String p, int pid, int max) { if (android.os.Build.VERSION.SDK_INT < 30) throw new NoSuchMethodError(); String r = System.getProperty("cierre"); return r == null ? new ArrayList<ApplicationExitInfo>() : new ArrayList<ApplicationExitInfo>(Arrays.asList(new ApplicationExitInfo(Integer.parseInt(r)))); } }
