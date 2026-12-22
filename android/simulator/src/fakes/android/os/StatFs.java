package android.os;
/** Espacio de la carpeta, con los datos reales del disco del equipo de pruebas. */
public class StatFs { private final java.io.File f; public StatFs(String p) { f = new java.io.File(p); } public long getAvailableBytes() { return f.getUsableSpace(); } public long getTotalBytes() { return f.getTotalSpace(); } }
