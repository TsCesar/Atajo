package android.content;
import java.io.*; import android.net.Uri;
/** Documentos elegidos por el usuario: content://prueba/<nombre> se guarda en una carpeta temporal. */
public class ContentResolver { static File dir() { File d = new File(System.getProperty("java.io.tmpdir"), "atajo-docs"); d.mkdirs(); return d; }
    static File f(Uri u) throws FileNotFoundException { String s = u.toString(); if (!s.startsWith("content://prueba/")) throw new FileNotFoundException(s); return new File(dir(), s.substring(17)); }
    public final OutputStream openOutputStream(Uri u, String mode) throws FileNotFoundException { return new FileOutputStream(f(u)); }
    public final InputStream openInputStream(Uri u) throws FileNotFoundException { return new FileInputStream(f(u)); } }
