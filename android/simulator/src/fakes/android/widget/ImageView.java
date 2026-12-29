package android.widget;
/** La animación de entrada: qué dibujo se enseña. Aquí no se mueve nada. */
public class ImageView extends android.view.View { public ImageView(android.content.Context c) { super(c); } public void setImageDrawable(android.graphics.drawable.Drawable d) { android.os.Sys.needMain("setImageDrawable"); } }
