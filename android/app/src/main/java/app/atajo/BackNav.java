package app.atajo;

import android.annotation.TargetApi;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

/**
 * Gesto «atrás» de Android 13 y posteriores (con API 36 de objetivo, onBackPressed ya no se llama). Solo se intercepta mientras la página
 * tiene algo que cerrar: si no lo tiene, lo hace el sistema y enseña el escritorio mientras se desliza el dedo.
 */
@TargetApi(33)
final class BackNav implements OnBackInvokedCallback {
    private final MainActivity activity;
    private boolean on;

    BackNav(MainActivity activity) {
        this.activity = activity;
    }

    void want(boolean something) {
        if (something == on) return;
        on = something;
        OnBackInvokedDispatcher d = activity.getOnBackInvokedDispatcher();
        if (on) d.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this);
        else d.unregisterOnBackInvokedCallback(this);
    }

    @Override
    public void onBackInvoked() {
        activity.back();
    }
}
