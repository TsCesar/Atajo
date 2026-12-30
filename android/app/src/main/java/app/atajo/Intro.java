package app.atajo;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.ValueAnimator;
import android.annotation.TargetApi;
import android.app.Activity;
import android.content.Context;
import android.graphics.drawable.AnimatedVectorDrawable;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.ViewAnimationUtils;
import android.view.ViewGroup;
import android.view.animation.PathInterpolator;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.window.SplashScreen;
import android.window.SplashScreenView;

import java.time.Duration;
import java.time.Instant;

/**
 * Animación de entrada: la línea del icono se dibuja sola y forma el icono mientras se carga la página. No añade ni un instante: se retira en cuanto
 * hay mapa, haya acabado o no. Al irse, el color se recoge en el punto del mapa donde se está.
 *
 * Desde Android 12 el dibujo lo hace el sistema, en su propio proceso, nada más tocar la aplicación y antes de que exista esta clase: aquí solo se deja
 * el icono ya formado debajo, quieto. En los anteriores se dibuja aquí, una vez. Cada imagen de esta ventana vuelve a pintar también la página que se
 * está cargando debajo, y en un teléfono sin fuerza gráfica eso retrasaba la apertura de uno a dos segundos: por eso no hay nada que se mueva sin
 * parar. Si el teléfono tarda, la flecha avanza un poco de vez en cuando, para que se vea que sigue vivo.
 */
final class Intro {
    private static final int SIDE = 288;
    /** Lo que se espera antes de mover la flecha, y entre una vez y otra. */
    private static final long FIRST = 1900, EACH = 2600;
    private final Activity a;
    private final FrameLayout root;
    private FrameLayout box;
    private ImageView icon;
    /** la del sistema, que todavía está encima */
    private View system;
    private boolean gone;

    Intro(Activity a, FrameLayout root) {
        this.a = a;
        this.root = root;
    }

    /** ¿Se quiere movimiento? Lo que diga el sistema («Quitar animaciones») o lo elegido en Ajustes. */
    static boolean moves(Context c) {
        if ("none".equals(c.getSharedPreferences("intro", Context.MODE_PRIVATE).getString("motion", ""))) return false;
        if (Build.VERSION.SDK_INT >= 26) return ValueAnimator.areAnimatorsEnabled();
        return Settings.Global.getFloat(c.getContentResolver(), Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0;
    }

    /** Lo elegido en Ajustes. Desde Android 12, además, con qué dibujo abre el sistema la próxima vez. */
    static void choose(Activity a, String level) {
        a.getSharedPreferences("intro", Context.MODE_PRIVATE).edit().putString("motion", level).apply();
        if (Build.VERSION.SDK_INT >= 31) From12.theme(a, "none".equals(level));
    }

    void show() {
        box = new FrameLayout(a);
        box.setBackgroundColor(a.getResources().getColor(R.color.road, a.getTheme()));
        box.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        icon = new ImageView(a);
        int side = Math.round(SIDE * a.getResources().getDisplayMetrics().density);
        box.addView(icon, new FrameLayout.LayoutParams(side, side, Gravity.CENTER));
        root.addView(box, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        icon.setImageDrawable(a.getDrawable(R.drawable.ic_fg));
        if (Build.VERSION.SDK_INT >= 31) From12.follow(this);
        else if (moves(a)) play(R.drawable.intro);
        if (moves(a)) box.postDelayed(alive, FIRST);
    }

    private void play(int id) {
        Drawable d = a.getDrawable(id);
        icon.setImageDrawable(d);
        if (d instanceof AnimatedVectorDrawable) ((AnimatedVectorDrawable) d).start();
    }

    private final Runnable alive = new Runnable() {
        @Override
        public void run() {
            if (gone || !box.isAttachedToWindow()) return;
            play(R.drawable.intro_espera);
            box.postDelayed(this, EACH);
        }
    };

    private final Runnable drop = new Runnable() {
        @Override
        public void run() {
            dropSystem();
        }
    };

    /** La del sistema sigue encima lo que le quede de dibujo, `left` milisegundos: debajo está el mismo icono, ya formado. */
    private void onSystem(View v, boolean drawn, long left) {
        system = v;
        if (gone || left <= 0) dropSystem();
        else box.postDelayed(drop, left);
        // Al abrir desde algunos lanzadores o desde un aviso, el sistema pone el color y no el icono
        if (!drawn && !gone && moves(a)) play(R.drawable.intro);
    }

    private void dropSystem() {
        View v = system;
        system = null;
        if (v != null) From12.remove(v);
    }

    /** Ya hay mapa. `x`, `y`: dónde queda el punto de la posición, en píxeles de la pantalla. */
    void open(float x, float y) {
        if (gone) return;
        gone = true;
        a.getWindow().setBackgroundDrawableResource(R.color.land);
        final FrameLayout b = box;
        int w = b.getWidth(), h = b.getHeight();
        if (!moves(a) || w == 0 || h == 0 || !b.isAttachedToWindow()) {
            drop();
            return;
        }
        icon.setImageDrawable(a.getDrawable(R.drawable.ic_fg));
        dropSystem();
        PathInterpolator curve = new PathInterpolator(0.5f, 0f, 0.2f, 1f);
        icon.animate().alpha(0f).scaleX(0.45f).scaleY(0.45f).translationX(x - w / 2f).translationY(y - h / 2f).setDuration(240).setInterpolator(curve);
        float far = (float) Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
        Animator c = ViewAnimationUtils.createCircularReveal(b, Math.round(x), Math.round(y), far, 8 * a.getResources().getDisplayMetrics().density);
        if (c == null) {
            drop();
            return;
        }
        c.setDuration(360);
        c.setInterpolator(curve);
        c.addListener(new AnimatorListenerAdapter() {
            @Override
            public void onAnimationEnd(Animator x) {
                b.setVisibility(View.INVISIBLE);
                root.removeView(b);
            }
        });
        c.start();
    }

    /** Fuera ya, sin movimiento: hay un aviso que leer, o no se quiere animación. */
    void drop() {
        gone = true;
        a.getWindow().setBackgroundDrawableResource(R.color.land);
        dropSystem();
        if (box != null) root.removeView(box);
    }

    boolean on() {
        return !gone;
    }

    /** Aparte, para que los Android de antes no tropiecen con clases que no tienen. */
    @TargetApi(31)
    private static final class From12 {
        static void follow(final Intro in) {
            SplashScreen s = in.a.getSplashScreen();
            if (s != null) s.setOnExitAnimationListener(new SplashScreen.OnExitAnimationListener() {
                @Override
                public void onSplashScreenExit(SplashScreenView v) {
                    Instant from = v.getIconAnimationStart();
                    Duration all = v.getIconAnimationDuration();
                    long left = from == null || all == null ? 0 : from.toEpochMilli() + all.toMillis() - System.currentTimeMillis();
                    in.onSystem(v, v.getIconView() != null, Math.min(left, 900));
                }
            });
        }

        static void theme(Activity a, boolean still) {
            SplashScreen s = a.getSplashScreen();
            if (s != null) s.setSplashScreenTheme(still ? R.style.AtajoQuieto : 0);
        }

        static void remove(View v) {
            ((SplashScreenView) v).remove();
        }
    }
}
