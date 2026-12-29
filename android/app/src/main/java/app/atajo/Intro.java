package app.atajo;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.ValueAnimator;
import android.annotation.TargetApi;
import android.app.Activity;
import android.content.Context;
import android.graphics.drawable.Animatable2;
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

/**
 * Animación de entrada: la línea del icono se dibuja sola y forma el icono mientras se carga la página. No añade ni un instante: se retira en cuanto
 * hay mapa, haya acabado o no, y si el teléfono tarda, el icono ya formado espera con un movimiento pequeño. Al irse, el color se recoge en el
 * punto del mapa donde se está.
 *
 * Desde Android 12 el sistema enseña el mismo dibujo nada más tocar la aplicación, antes de que exista esta clase; aquí se continúa. El dibujo es un
 * AnimatedVectorDrawable y la salida un recorte circular: los mueve el hilo de dibujo, y no se paran mientras el de la interfaz abre el WebView.
 */
final class Intro {
    private static final int SIDE = 288;
    private final Activity a;
    private final FrameLayout root;
    private FrameLayout box;
    private ImageView icon;
    /** la del sistema, que todavía está encima */
    private View system;
    private boolean formed, gone;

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

    void show() {
        box = new FrameLayout(a);
        box.setBackgroundColor(a.getResources().getColor(R.color.road, a.getTheme()));
        box.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        icon = new ImageView(a);
        int side = Math.round(SIDE * a.getResources().getDisplayMetrics().density);
        box.addView(icon, new FrameLayout.LayoutParams(side, side, Gravity.CENTER));
        root.addView(box, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        if (moves(a)) play(R.drawable.intro, new Runnable() {
            @Override
            public void run() {
                formed = true;
                dropSystem();
                if (!gone) play(R.drawable.intro_espera, null);
            }
        });
        else {
            icon.setImageDrawable(a.getDrawable(R.drawable.ic_fg));
            formed = true;
        }
        if (Build.VERSION.SDK_INT >= 31) From12.follow(this);
    }

    private void play(int id, final Runnable end) {
        Drawable d = a.getDrawable(id);
        icon.setImageDrawable(d);
        if (!(d instanceof AnimatedVectorDrawable)) return;
        AnimatedVectorDrawable v = (AnimatedVectorDrawable) d;
        if (end != null) v.registerAnimationCallback(new Animatable2.AnimationCallback() {
            @Override
            public void onAnimationEnd(Drawable d) {
                end.run();
            }
        });
        v.start();
    }

    /** La del sistema se queda encima hasta que la de aquí está igual que ella: con el icono formado. */
    private void onSystem(View v) {
        system = v;
        if (formed || gone) dropSystem();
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
                    in.onSystem(v);
                }
            });
        }

        static void remove(View v) {
            ((SplashScreenView) v).remove();
        }
    }
}
