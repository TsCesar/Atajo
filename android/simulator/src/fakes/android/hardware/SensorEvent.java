package android.hardware;
public class SensorEvent { public final float[] values = new float[5]; public Sensor sensor; public int accuracy; public long timestamp; public SensorEvent() {} public SensorEvent(int type, float... v) { sensor = new Sensor(type); System.arraycopy(v, 0, values, 0, Math.min(v.length, values.length)); } }
