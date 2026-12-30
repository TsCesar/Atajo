package app.atajo;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.hardware.GeomagneticField;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.GnssStatus;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.location.LocationRequest;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import android.view.Surface;

import java.util.Arrays;
import java.util.Locale;

/**
 * Posición, satélites, brújula y movimiento.
 *
 * Se escuchan a la vez el proveedor combinado del teléfono (Android 12+), el GPS y la red (antenas y
 * wifi), y se usa el mejor que esté vivo: por su precisión, no solo por su nombre. Cada posición lleva su
 * origen y su antigüedad para que la página no presente nunca una posición vieja o aproximada como si fuera
 * una medida exacta.
 */
final class Locator implements LocationListener, SensorEventListener {
    private static final String FUSED = "fused";
    /** Una posición guardada de hace más de un día ya no sirve ni de pista. */
    private static final long LAST_KNOWN_MAX = 24 * 3600 * 1000L;

    private final Activity a;
    private final LocationManager lm;
    private final SensorManager sm;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private boolean on;
    private boolean nav;
    private int lastRank = 9;
    private float lastAcc = 9999;
    private long lastAt;

    /**
     * La hora con la que se cuentan las posiciones: la del teléfono al arrancar más el reloj que nunca se para ni salta. Si la hora del
     * teléfono cambia a media ruta (la corrige la red al volver, o la persona), con la hora a secas las posiciones nuevas parecían más viejas
     * que la última y se descartaban todas: GPS perdido sin haberse perdido nada.
     */
    private static final long EPOCH = System.currentTimeMillis() - SystemClock.elapsedRealtime();

    static long clock() {
        return EPOCH + SystemClock.elapsedRealtime();
    }

    /** Lo que se espera a la primera posición antes de pedir datos de ayuda al receptor, y cada cuánto como mucho. */
    private static final long HELP_AFTER = 15000, HELP_EVERY = 30 * 60 * 1000L;
    private long helpedAt;
    /** Con conexión, los datos de ayuda se renuevan una vez al día: valen varios, y son los que harán falta el día que no haya internet. */
    private static final long STOCK_EVERY = 24 * 3600 * 1000L;
    private final Runnable help = new Runnable() {
        @Override
        public void run() {
            assist();
        }
    };

    // brújula
    private Sensor rotation;
    private final float[] r = new float[9];
    private final float[] screen = new float[9];
    private long headingAt;
    private float heading = -999;
    private float declination;

    // satélites
    private GnssStatus.Callback gnss;
    private int satsUsed = -1;
    private long gnssAt;
    /** Satélites que llegan con fuerza suficiente para calcular con ellos, se usen o no. */
    private int strong;
    /** Última noticia del receptor de satélites: una posición suya, un recuento de satélites y un empujón. */
    private long gpsAt;
    private long skyAt;
    private long nudgedAt;
    private int nudges;
    /** ¿Ha dado alguna posición el receptor desde que se le pidió? */
    private boolean gpsSeen;
    /** La última posición de cada receptor (combinado y satélites): qué hora traía y a qué hora llegó. */
    private final long[] rawAt = new long[2];
    private final long[] heardAt = new long[2];
    /** Con más retraso que este, o es una posición guardada o el reloj del receptor va atrasado. */
    private static final long LATE = 10000;
    private static final long[] NUDGE = {20000, 40000, 80000, 160000, 300000};
    /** Lo que se le espera a la primera posición con satélites de sobra a la vista. */
    private static final long FIRST_FIX = 90000;
    private final Runnable guard = new Runnable() {
        @Override
        public void run() {
            if (!on) return;
            nudge();
            ui.postDelayed(this, 10000);
        }
    };

    // movimiento (acelerómetro), solo navegando
    private Sensor accel;
    private final float[] window = new float[48];
    private int filled;
    private String motion = "unknown";
    private int stillWindows;

    // giro del coche (giroscopio y gravedad), solo navegando: en un túnel con curvas dice por cuál se va
    private Sensor gyro;
    private Sensor gravity;
    private final float[] up = new float[3];
    private boolean upright;
    private double yaw;
    private double yawSent;
    private long gyroAt;
    private long turnAt;

    Locator(Activity a) {
        this.a = a;
        lm = (LocationManager) a.getSystemService(Context.LOCATION_SERVICE);
        sm = (SensorManager) a.getSystemService(Context.SENSOR_SERVICE);
    }

    private boolean has(String perm) {
        return a.checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED;
    }

    boolean granted() {
        return has(Manifest.permission.ACCESS_FINE_LOCATION) || has(Manifest.permission.ACCESS_COARSE_LOCATION);
    }

    /** Ubicación precisa concedida (en Android 12+ se puede dar solo la aproximada). */
    boolean fine() {
        return has(Manifest.permission.ACCESS_FINE_LOCATION);
    }

    /** ¿Está encendida la ubicación del teléfono? */
    boolean enabled() {
        if (lm == null) return false;
        if (Build.VERSION.SDK_INT >= 28) return lm.isLocationEnabled();
        return isOn(LocationManager.GPS_PROVIDER) || isOn(LocationManager.NETWORK_PROVIDER);
    }

    /** ¿Puede Android dormir la app para ahorrar batería? Algunos fabricantes la cierran en plena ruta. */
    boolean batteryFree() {
        PowerManager pm = (PowerManager) a.getSystemService(Context.POWER_SERVICE);
        try {
            return pm == null || pm.isIgnoringBatteryOptimizations(a.getPackageName());
        } catch (RuntimeException e) {
            return true;
        }
    }

    /** ¿Tiene el equipo receptor de satélites, y está encendido? */
    boolean satellite() {
        return lm != null && lm.getAllProviders().contains(LocationManager.GPS_PROVIDER) && isOn(LocationManager.GPS_PROVIDER);
    }

    private boolean isOn(String provider) {
        try {
            return lm.isProviderEnabled(provider);
        } catch (RuntimeException e) {
            return false;
        }
    }

    /**
     * ¿Apaga el ahorro de batería la ubicación al apagar la pantalla? En algunos móviles lo hace incluso en plena ruta. Android 9+.
     */
    boolean darkOff() {
        if (Build.VERSION.SDK_INT < 28) return false;
        PowerManager pm = (PowerManager) a.getSystemService(Context.POWER_SERVICE);
        try {
            if (pm == null || !pm.isPowerSaveMode()) return false;
            int m = pm.getLocationPowerSaveMode();
            return m == PowerManager.LOCATION_MODE_GPS_DISABLED_WHEN_SCREEN_OFF || m == PowerManager.LOCATION_MODE_ALL_DISABLED_WHEN_SCREEN_OFF || m == PowerManager.LOCATION_MODE_THROTTLE_REQUESTS_WHEN_SCREEN_OFF;
        } catch (RuntimeException e) {
            return false;
        }
    }

    void report() {
        // «gps»: si el receptor de satélites está encendido. En algunos equipos se puede dejar la ubicación solo con redes, y sin internet no queda nada
        MainActivity.emit("locstatus", "{\"granted\":" + granted() + ",\"fine\":" + fine() + ",\"enabled\":" + enabled() + ",\"gps\":" + satellite() + ",\"battery\":" + batteryFree() + ",\"darkOff\":" + darkOff() + "}");
    }

    /** Navegando se pide una posición por segundo; mirando el mapa basta con menos. */
    void mode(boolean navigating) {
        if (nav == navigating) return;
        nav = navigating;
        if (on) resume();
        motion(navigating && on);
    }

    void resume() {
        if (lm == null || !granted()) {
            pause();
            return;
        }
        // Pedir otra vez con el mismo destinatario cambia el ritmo de lo que ya se pedía. Antes se daba de baja primero: el receptor se apagaba y
        // al empezar una ruta había que volver a buscar los satélites, que sin internet tarda bastante más
        if (!on) {
            gpsAt = skyAt = SystemClock.elapsedRealtime();
            gpsSeen = false;
        }
        on = true;
        subscribe();
        satellites(true);
        motion(nav);
        recent();
        quick();
        ui.removeCallbacks(help);
        ui.postDelayed(help, HELP_AFTER);
        ui.removeCallbacks(guard);
        ui.postDelayed(guard, 10000);
    }

    private void subscribe() {
        long ms = nav ? 1000 : 2000;
        if (Build.VERSION.SDK_INT >= 31 && lm.hasProvider(FUSED)) {
            try {
                LocationRequest q = new LocationRequest.Builder(ms).setQuality(LocationRequest.QUALITY_HIGH_ACCURACY).setMinUpdateIntervalMillis(ms / 2).build();
                lm.requestLocationUpdates(FUSED, q, a.getMainExecutor(), this);
            } catch (RuntimeException e) {
                Log.w(MainActivity.TAG, e);
            }
        }
        listen(LocationManager.GPS_PROVIDER, ms);
        listen(LocationManager.NETWORK_PROVIDER, Math.max(ms, 5000));
    }

    /**
     * El receptor lleva un rato callado aunque lleguen satélites con fuerza de sobra, o no da señales de vida: se ha quedado colgado, y en equipos
     * sencillos pasa tras horas en marcha. También mirando el mapa: ahí se quedaba en «Buscando satélites» hasta que se cerraba la aplicación. Se le
     * vuelve a pedir la posición, cada vez más espaciado. Donde no hay señal (un túnel, un garaje) no se le toca: apagarlo y encenderlo solo
     * retrasaría la primera posición al salir. Y si todavía no ha dado ninguna se le espera bastante más: sin internet tiene que bajar las órbitas
     * de cada satélite, que son treinta segundos seguidos, y cortarle a la mitad es hacerle empezar otra vez.
     */
    private void nudge() {
        long now = SystemClock.elapsedRealtime(), quiet = now - gpsAt, rest = now - nudgedAt;
        if (!fine() || !isOn(LocationManager.GPS_PROVIDER) || quiet < NUDGE[0] || rest < NUDGE[Math.min(nudges, NUDGE.length - 1)]) return;
        boolean hung = strong >= 5 && now - skyAt < 15000 && Math.min(quiet, rest) >= (gpsSeen ? NUDGE[0] : FIRST_FIX), mute = gnss != null && now - skyAt > 45000;
        if (!hung && !mute) return;
        nudgedAt = now;
        nudges++;
        Log.w(MainActivity.TAG, "el GPS lleva " + quiet / 1000 + " s callado con " + strong + " satélites a la vista: se le vuelve a pedir");
        MainActivity.emit("nudge", String.valueOf(quiet / 1000));
        lm.removeUpdates(this);
        if (mute) satellites(false);
        subscribe();
        if (mute) satellites(true);
    }

    /**
     * Sin una posición buena tras un rato, se le piden al receptor la hora y las órbitas de los satélites: con ellas la primera
     * posición sale en segundos y no en minutos. Android las baja de su propio servidor; sin conexión, no hace nada.
     */
    private void assist() {
        long now = SystemClock.elapsedRealtime();
        if (!on || !fine() || (lastAt > 0 && now - lastAt < 5000 && lastAcc < 60) || (helpedAt > 0 && now - helpedAt < HELP_EVERY)) return;
        inject();
    }

    /** Hay internet: buen momento para que el receptor se guarde dónde van a estar los satélites los próximos días. */
    void stock() {
        if (lm == null || !fine()) return;
        android.content.SharedPreferences p = a.getPreferences(Context.MODE_PRIVATE);
        long last = p.getLong("orbitas", 0), now = System.currentTimeMillis();
        if (now > last && now - last < STOCK_EVERY) return;
        p.edit().putLong("orbitas", now).apply();
        inject();
    }

    private void inject() {
        helpedAt = SystemClock.elapsedRealtime();
        try {
            lm.sendExtraCommand(LocationManager.GPS_PROVIDER, "force_time_injection", null);
            lm.sendExtraCommand(LocationManager.GPS_PROVIDER, Build.VERSION.SDK_INT >= 31 ? "force_psds_injection" : "force_xtra_injection", null);
        } catch (RuntimeException e) { // el receptor no lo admite
            Log.w(MainActivity.TAG, e);
        }
    }

    private void listen(String provider, long ms) {
        try {
            if (lm.getAllProviders().contains(provider)) lm.requestLocationUpdates(provider, ms, 0, this);
        } catch (RuntimeException e) { // permiso solo aproximado en Android antiguo, o proveedor ausente
            Log.w(MainActivity.TAG, e);
        }
    }

    void pause() {
        satellites(false);
        motion(false);
        ui.removeCallbacks(help);
        ui.removeCallbacks(guard);
        if (!on) return;
        on = false;
        lm.removeUpdates(this);
    }

    /** Última posición conocida, para situar el mapa sin esperar. Si es vieja se avisa como tal. */
    private void recent() {
        Location best = null;
        for (String p : lm.getAllProviders()) {
            try {
                Location l = lm.getLastKnownLocation(p);
                if (l != null && (best == null || l.getElapsedRealtimeNanos() > best.getElapsedRealtimeNanos())) best = l;
            } catch (RuntimeException e) {
                Log.w(MainActivity.TAG, e);
            }
        }
        if (best != null && age(best) < LAST_KNOWN_MAX && best.getElapsedRealtimeNanos() / 1000000 >= lastAt) send(best, SystemClock.elapsedRealtime() - Math.max(0, age(best)), age(best) > 60000);
    }

    /** Android 11+: una posición nueva cuanto antes, sin esperar al ritmo de las actualizaciones. */
    private void quick() {
        if (Build.VERSION.SDK_INT < 30) return;
        String p = Build.VERSION.SDK_INT >= 31 && lm.hasProvider(FUSED) ? FUSED : fine() ? LocationManager.GPS_PROVIDER : LocationManager.NETWORK_PROVIDER;
        try {
            lm.getCurrentLocation(p, null, a.getMainExecutor(), new java.util.function.Consumer<Location>() {
                @Override
                public void accept(Location l) {
                    if (l != null && on) onLocationChanged(l);
                }
            });
        } catch (RuntimeException e) {
            Log.w(MainActivity.TAG, e);
        }
    }

    private static long age(Location l) {
        return (SystemClock.elapsedRealtimeNanos() - l.getElapsedRealtimeNanos()) / 1000000;
    }

    private static int rank(Location l) {
        if (FUSED.equals(l.getProvider())) return 0;
        return LocationManager.GPS_PROVIDER.equals(l.getProvider()) ? 1 : 2;
    }

    @Override
    public void onLocationChanged(Location l) {
        int rank = rank(l);
        long now = SystemClock.elapsedRealtime(), at = dated(l, rank, now);
        if (rank == 1) {
            gpsAt = now;
            gpsSeen = true;
            nudges = 0;
        }
        if (at <= lastAt || !useful(rank, at - lastAt, accuracy(l))) return;
        lastRank = rank;
        lastAt = at;
        lastAcc = accuracy(l);
        send(l, at, false);
    }

    /** Metros de error. Hay receptores que no lo dicen y otros que ponen cero: las dos cosas son que no se sabe, no que sea perfecta. */
    private static float accuracy(Location l) {
        return l.hasAccuracy() && l.getAccuracy() > 0 ? l.getAccuracy() : 50f;
    }

    /**
     * De cuándo es la posición. No siempre se puede tomar al pie de la letra la hora del receptor. Unos la ponen en el futuro, y eso dejaría fuera todas
     * las siguientes. Otros usan un reloj que se para mientras el equipo duerme: las posiciones de ahora mismo vienen con hora de hace un buen rato y se
     * descartaban por viejas, sobre todo sin internet, que es cuando no hay otras. Ese atraso solo se corrige si se ve que llegan en directo: dos
     * seguidas, separadas lo mismo en su reloj que en el del teléfono. Una posición guardada que Android repite, o varias que llegan de golpe, siguen
     * siendo de cuando eran.
     */
    private long dated(Location l, int rank, long now) {
        long raw = l.getElapsedRealtimeNanos() / 1000000, late = now - raw;
        if (rank > 1 || late < 0) return Math.min(now, raw);
        long step = raw - rawAt[rank], real = now - heardAt[rank];
        boolean live = rawAt[rank] > 0 && real >= 700 && real < 20000 && Math.abs(step - real) <= 600;
        rawAt[rank] = raw;
        heardAt[rank] = now;
        return late > LATE && live ? now : raw;
    }

    /**
     * ¿Se usa esta posición o la que ya hay? El proveedor combinado suele ser el mejor, pero en algunos móviles (sin servicios de
     * Google, o recién encendidos) da la de las antenas cuando el GPS ya tiene la suya: entonces manda la precisa.
     */
    private boolean useful(int rank, long quiet, float acc) {
        if (lastRank == 9) return true;
        // Un hueco de unos segundos entre dos buenas no se tapa con una de antenas, que puede caer a un kilómetro: mejor esperar a la siguiente
        if (acc > 100 && lastAcc <= 60 && quiet < (nav ? 12000 : 8000)) return false;
        // La red salta cientos de metros: navegando solo se usa si el GPS lleva medio minuto callado
        if (rank == 2) return lastRank == 2 || quiet >= (nav ? 30000 : 10000);
        if (rank > lastRank) return quiet >= 3500 || acc * 2 < lastAcc;
        // El combinado vuelve a mandar en cuanto no sea mucho peor que lo que daba el GPS
        return lastRank != 1 || rank == 1 || quiet >= 3500 || acc <= Math.max(25, lastAcc * 2);
    }

    @SuppressWarnings("deprecation")
    private void send(Location l, long at, boolean old) {
        if (Math.abs(l.getLatitude()) < 1e-6 && Math.abs(l.getLongitude()) < 1e-6) return;
        // La hora de algunos GPS viene mal: se calcula con el reloj del teléfono
        long t = EPOCH + at;
        float speed = l.hasSpeed() ? l.getSpeed() : -1;
        float brg = l.hasBearing() && speed > 0.5f ? l.getBearing() : -1;
        boolean mock = Build.VERSION.SDK_INT >= 31 ? l.isMock() : l.isFromMockProvider();
        String src = l.getProvider() == null ? "?" : l.getProvider();
        declination = new GeomagneticField((float) l.getLatitude(), (float) l.getLongitude(), (float) l.getAltitude(), t).getDeclination();
        // Lo que se le ha corregido al reloj del receptor, para el diagnóstico
        long late = Math.max(0, at - l.getElapsedRealtimeNanos() / 1000000) / 1000;
        MainActivity.emit("loc", String.format(Locale.US, "{\"lat\":%.7f,\"lng\":%.7f,\"acc\":%.1f,\"speed\":%.2f,\"brg\":%.1f,\"t\":%d,\"src\":\"%s\",\"old\":%b,\"mock\":%b,\"late\":%d}",
                l.getLatitude(), l.getLongitude(), accuracy(l), speed, brg, t, src.replaceAll("[^a-z]", ""), old, mock, late));
    }

    @Override
    public void onProviderEnabled(String provider) {
        report();
    }

    @Override
    public void onProviderDisabled(String provider) {
        report();
    }

    @Override
    public void onStatusChanged(String provider, int status, Bundle extras) { // obligatorio antes de Android 11
    }

    // --- satélites ---------------------------------------------------------------------------------

    /** Cuántos satélites se usan: distingue "sin señal" (túnel, garaje) de "GPS apagado". */
    private void satellites(boolean want) {
        if (Build.VERSION.SDK_INT < 24 || lm == null) return;
        if (!want || !fine()) {
            if (gnss != null) lm.unregisterGnssStatusCallback(gnss);
            gnss = null;
            satsUsed = -1;
            return;
        }
        if (gnss != null) return;
        gnss = new GnssStatus.Callback() {
            @Override
            public void onSatelliteStatusChanged(GnssStatus s) {
                int used = 0, loud = 0, n = s.getSatelliteCount();
                for (int i = 0; i < n; i++) {
                    if (s.usedInFix(i)) used++;
                    if (s.getCn0DbHz(i) >= 25) loud++;
                }
                long now = SystemClock.elapsedRealtime();
                strong = loud;
                skyAt = now;
                // Se avisa al pasar de tener a no tener señal en el acto; el resto, cada 3 s
                boolean flip = (used == 0) != (satsUsed == 0);
                if (!flip && now - gnssAt < 3000) return;
                satsUsed = used;
                gnssAt = now;
                MainActivity.emit("gnss", "{\"used\":" + used + ",\"view\":" + n + ",\"strong\":" + loud + "}");
            }

            @Override
            public void onFirstFix(int ms) {
                MainActivity.emit("firstfix", String.valueOf(ms));
            }

            @Override
            public void onStopped() {
                satsUsed = -1;
                MainActivity.emit("gnss", "{\"used\":-1,\"view\":0}");
            }
        };
        try {
            lm.registerGnssStatusCallback(gnss, ui);
        } catch (RuntimeException e) {
            Log.w(MainActivity.TAG, e);
            gnss = null;
        }
    }

    // --- brújula ------------------------------------------------------------------------------------

    /** El vector de rotación ya combina giroscopio, acelerómetro y magnetómetro cuando el móvil los tiene. */
    void compass(boolean want) {
        if (sm == null || (rotation != null) == want) return;
        if (!want) {
            sm.unregisterListener(this, rotation);
            rotation = null;
            return;
        }
        Sensor s = sm.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
        if (s == null) s = sm.getDefaultSensor(Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR);
        if (s != null && sm.registerListener(this, s, SensorManager.SENSOR_DELAY_UI)) rotation = s;
    }

    // --- movimiento ---------------------------------------------------------------------------------

    /** Acelerómetro mientras se navega: dentro de un túnel sirve para saber si el coche sigue o se ha parado. */
    private void motion(boolean want) {
        if (sm == null || (accel != null) == want) return;
        if (!want) {
            sm.unregisterListener(this, accel);
            if (gyro != null) sm.unregisterListener(this, gyro);
            if (gravity != null) sm.unregisterListener(this, gravity);
            accel = gyro = gravity = null;
            motion = "unknown";
            return;
        }
        Sensor s = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        filled = 0;
        stillWindows = 0;
        if (s != null && sm.registerListener(this, s, SensorManager.SENSOR_DELAY_UI)) accel = s;
        // El giro solo sirve si se sabe dónde es arriba: el móvil puede ir de pie, tumbado o de lado
        Sensor g = sm.getDefaultSensor(Sensor.TYPE_GRAVITY), w = sm.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
        upright = false;
        gyroAt = 0;
        if (g == null || w == null || !sm.registerListener(this, g, SensorManager.SENSOR_DELAY_UI)) return;
        gravity = g;
        if (sm.registerListener(this, w, SensorManager.SENSOR_DELAY_GAME)) gyro = w;
    }

    @Override
    public void onSensorChanged(SensorEvent e) {
        int type = e.sensor == null ? Sensor.TYPE_ROTATION_VECTOR : e.sensor.getType();
        if (type == Sensor.TYPE_ACCELEROMETER) shake(e.values);
        else if (type == Sensor.TYPE_GYROSCOPE) spin(e.values, e.timestamp);
        else if (type == Sensor.TYPE_GRAVITY) {
            float n = (float) Math.sqrt(e.values[0] * e.values[0] + e.values[1] * e.values[1] + e.values[2] * e.values[2]);
            if (n < 5) return;
            for (int i = 0; i < 3; i++) up[i] = e.values[i] / n;
            upright = true;
        } else turn(e);
    }

    /** Cuánto ha girado el coche desde que empezó la ruta, en grados y en el sentido de las agujas del reloj. */
    private void spin(float[] w, long at) {
        double dt = gyroAt == 0 ? 0 : (at - gyroAt) / 1e9;
        gyroAt = at;
        if (!upright || dt <= 0 || dt > 0.5) return;
        // Alrededor de la vertical, visto desde arriba: lo positivo es al revés que las agujas del reloj
        yaw -= Math.toDegrees(w[0] * up[0] + w[1] * up[1] + w[2] * up[2]) * dt;
        long now = SystemClock.uptimeMillis();
        if (now - turnAt < 500 || (Math.abs(yaw - yawSent) < 0.5 && now - turnAt < 2000)) return;
        turnAt = now;
        yawSent = yaw;
        MainActivity.emit("turn", String.format(Locale.US, "%.1f", yaw));
    }

    /** Vibración en ventanas de unos 3 s: un coche en marcha vibra; parado (o el móvil quieto) casi nada. */
    private void shake(float[] v) {
        if (v.length < 3) return;
        window[filled++] = (float) Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
        if (filled < window.length) return;
        filled = 0;
        double m = 0, q = 0;
        for (float x : window) m += x;
        m /= window.length;
        for (float x : window) q += (x - m) * (x - m);
        double sd = Math.sqrt(q / window.length);
        String next;
        if (sd > 0.22) {
            stillWindows = 0;
            next = "moving";
        } else if (sd < 0.07) {
            next = ++stillWindows >= 2 ? "still" : motion;
        } else {
            stillWindows = 0;
            next = "unknown";
        }
        if (next.equals(motion)) return;
        motion = next;
        MainActivity.emit("motion", String.format(Locale.US, "{\"state\":\"%s\",\"sd\":%.3f}", next, sd));
    }

    @SuppressWarnings("deprecation")
    private void turn(SensorEvent e) {
        long now = SystemClock.uptimeMillis();
        if (now - headingAt < 100) return;
        headingAt = now;
        // Algunos Samsung dan más de cuatro valores y el cálculo falla
        SensorManager.getRotationMatrixFromVector(r, e.values.length > 4 ? Arrays.copyOf(e.values, 4) : e.values);
        int x = SensorManager.AXIS_X, y = SensorManager.AXIS_Y;
        switch (a.getWindowManager().getDefaultDisplay().getRotation()) {
            case Surface.ROTATION_90:
                x = SensorManager.AXIS_Y;
                y = SensorManager.AXIS_MINUS_X;
                break;
            case Surface.ROTATION_180:
                x = SensorManager.AXIS_MINUS_X;
                y = SensorManager.AXIS_MINUS_Y;
                break;
            case Surface.ROTATION_270:
                x = SensorManager.AXIS_MINUS_Y;
                y = SensorManager.AXIS_X;
                break;
            default:
        }
        SensorManager.remapCoordinateSystem(r, x, y, screen);
        // Tumbado manda el borde superior; de pie, hacia donde mira la cámara. Así no hay saltos entre ambos
        double east = screen[1] - screen[2] * screen[7], north = screen[4] - screen[5] * screen[7];
        float h = (float) (Math.toDegrees(Math.atan2(east, north)) + declination + 720) % 360;
        float diff = Math.abs(((h - heading) % 360 + 540) % 360 - 180);
        if (heading >= 0 && diff < 1.5f) return;
        heading = h;
        MainActivity.emit("heading", String.format(Locale.US, "%.1f", h));
    }

    @Override
    public void onAccuracyChanged(Sensor s, int accuracy) {
    }
}
