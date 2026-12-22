package android.graphics;
public class BitmapFactory { public static Bitmap decodeByteArray(byte[] b, int o, int n) { try { java.awt.image.BufferedImage i = javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(b, o, n)); if (i == null) return null; Bitmap x = new Bitmap(); x.img = i; return x; } catch (Exception e) { return null; } } }
