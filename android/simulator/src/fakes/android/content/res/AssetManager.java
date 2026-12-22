package android.content.res;
import java.io.*;
public class AssetManager { public AssetManager() {} public InputStream open(String f) throws IOException { if (f.startsWith("/") || f.contains("//")) throw new FileNotFoundException(f); return new FileInputStream(new File(System.getProperty("assets"), f)); } }
