package app.atajo;

import java.io.EOFException;
import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.HashMap;
import java.util.Map;

/**
 * Qué trozos de la versión nueva de un fichero están ya en la instalada, para bajar solo los demás.
 *
 * Las dos versiones se parten por donde dice su contenido (tools/mundo/trozos.cpp): un trozo que no ha cambiado da la misma huella
 * aunque esté en otro sitio del fichero. El fichero que sale de juntarlos se comprueba entero con su SHA-256 antes de instalarlo, como
 * cualquier descarga; aquí la huella corta solo sirve para encontrar.
 */
final class Deltas {
    private static final int LOW = 16 << 10, HIGH = 256 << 10;
    private static final long MASK = 0xFFFF000000000000L;
    private static final long[] G = new long[256];

    static {
        for (int i = 0; i < 256; i++) G[i] = mix(0xA7A30L + i * 0x9E3779B97F4A7C15L);
    }

    /** Trozos de la versión nueva, en orden: cuánto miden y dónde están en la instalada (-1: hay que bajarlo). */
    static final class Plan {
        int[] len;
        long[] src;
        /** bytes que hay que bajar */
        long need;
        long size;
    }

    private Deltas() {
    }

    static Plan plan(File old, byte[] index) throws IOException {
        ByteBuffer b = ByteBuffer.wrap(index).order(ByteOrder.LITTLE_ENDIAN);
        if (index.length < 8 || b.get() != 'A' || b.get() != 'T' || b.get() != 'D' || b.get() != '1') throw new IOException("índice de trozos no válido");
        int n = b.getInt();
        if (n < 1 || index.length != 8 + 12L * n) throw new IOException("índice de trozos incompleto");
        Map<Long, Long> have = split(old);
        Plan p = new Plan();
        p.len = new int[n];
        p.src = new long[n];
        for (int i = 0; i < n; i++) {
            p.len[i] = b.getInt();
            if (p.len[i] <= 0 || p.len[i] > HIGH) throw new IOException("índice de trozos no válido");
            Long at = have.get(b.getLong() ^ ((long) p.len[i] << 40));
            p.src[i] = at == null ? -1 : at;
            p.size += p.len[i];
            if (at == null) p.need += p.len[i];
        }
        return p;
    }

    /** Huella (con la longitud) de cada trozo de un fichero → dónde empieza. */
    private static Map<Long, Long> split(File f) throws IOException {
        Map<Long, Long> out = new HashMap<Long, Long>();
        RandomAccessFile r = new RandomAccessFile(f, "r");
        try {
            byte[] b = new byte[4 << 20];
            ByteBuffer w = ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN);
            int have = 0, at = 0;
            long base = 0;
            boolean end = false;
            for (;;) {
                if (have - at < HIGH && !end) {
                    System.arraycopy(b, at, b, 0, have - at);
                    base += at;
                    have -= at;
                    at = 0;
                    int n = r.read(b, have, b.length - have);
                    if (n > 0) have += n;
                    end = n <= 0;
                    if (!end) continue;
                }
                int left = Math.min(HIGH, have - at), n = left;
                if (left == 0) return out;
                long h = 0;
                for (int i = left > LOW ? LOW - 64 : left; i < left; i++) {
                    h = (h << 1) + G[b[at + i] & 0xff];
                    if (i >= LOW && (h & MASK) == 0) {
                        n = i + 1;
                        break;
                    }
                }
                out.put(mark(b, w, at, n) ^ ((long) n << 40), base + at);
                at += n;
            }
        } finally {
            r.close();
        }
    }

    private static long mark(byte[] b, ByteBuffer w, int at, int n) {
        long h = 0xCBF29CE484222325L ^ n;
        int i = 0;
        for (; i + 8 <= n; i += 8) {
            h = (h ^ w.getLong(at + i)) * 0x9FB21C651E98DF25L;
            h ^= h >>> 32;
        }
        for (; i < n; i++) h = (h ^ (b[at + i] & 0xff)) * 0x100000001B3L;
        return mix(h);
    }

    private static long mix(long x) {
        x += 0x9E3779B97F4A7C15L;
        x = (x ^ (x >>> 30)) * 0xBF58476D1CE4E5B9L;
        x = (x ^ (x >>> 27)) * 0x94D049BB133111EBL;
        return x ^ (x >>> 31);
    }

    /** Copia un tramo del fichero instalado. */
    static void copy(RandomAccessFile from, long at, java.io.OutputStream out, long n) throws IOException {
        byte[] b = new byte[64 * 1024];
        from.seek(at);
        while (n > 0) {
            int k = from.read(b, 0, (int) Math.min(b.length, n));
            if (k <= 0) throw new EOFException();
            out.write(b, 0, k);
            n -= k;
        }
    }
}
