package android.os;
public class Vibrator { public boolean hasVibrator() { return true; } public void vibrate(long ms) { Sys.log("vibra " + ms); } public void vibrate(VibrationEffect e) { if (Build.VERSION.SDK_INT < 26) throw new NoSuchMethodError(); Sys.log("vibra efecto"); } }
