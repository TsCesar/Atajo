package android.hardware;
public class Sensor { public static final int TYPE_ACCELEROMETER = 1, TYPE_GYROSCOPE = 4, TYPE_GRAVITY = 9, TYPE_ROTATION_VECTOR = 11, TYPE_GEOMAGNETIC_ROTATION_VECTOR = 20; final int type; public Sensor(int t) { type = t; } public Sensor() { this(11); } public int getType() { return type; } }
