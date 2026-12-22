import jdk.internal.org.objectweb.asm.*;
import java.io.*; import java.util.*; import java.util.jar.*; import java.util.zip.*;
/** Convierte android.jar (todo lanza "Stub!") en clases que devuelven valores vacíos, como hace el plugin de Gradle para los tests. */
public class MakeMockable {
    public static void main(String[] a) throws Exception {
        try (JarFile in = new JarFile(a[0]); JarOutputStream out = new JarOutputStream(new FileOutputStream(a[1]))) {
            for (JarEntry e : Collections.list(in.entries())) {
                String n = e.getName();
                if (!n.endsWith(".class") || !(n.startsWith("android/") || n.startsWith("dalvik/"))) continue;
                ClassReader r = new ClassReader(in.getInputStream(e).readAllBytes());
                ClassWriter w = new ClassWriter(r, ClassWriter.COMPUTE_MAXS);
                final String[] me = new String[2];
                r.accept(new ClassVisitor(Opcodes.ASM8, w) {
                    public void visit(int v, int acc, String name, String sig, String sup, String[] itf) { me[0] = name; me[1] = sup; itfc = (acc & Opcodes.ACC_INTERFACE) != 0; super.visit(v, acc & ~Opcodes.ACC_FINAL & (itfc ? ~0 : ~Opcodes.ACC_ABSTRACT), name, sig, sup, itf); }
                    boolean itfc;
                    void ret(MethodVisitor m, String desc, boolean st) { Type t = Type.getReturnType(desc); switch (t.getSort()) { case Type.VOID: m.visitInsn(Opcodes.RETURN); break; case Type.LONG: m.visitInsn(Opcodes.LCONST_0); m.visitInsn(Opcodes.LRETURN); break; case Type.FLOAT: m.visitInsn(Opcodes.FCONST_0); m.visitInsn(Opcodes.FRETURN); break; case Type.DOUBLE: m.visitInsn(Opcodes.DCONST_0); m.visitInsn(Opcodes.DRETURN); break; case Type.ARRAY: case Type.OBJECT: if (!st && t.getInternalName().equals(me[0])) m.visitVarInsn(Opcodes.ALOAD, 0); else m.visitInsn(Opcodes.ACONST_NULL); m.visitInsn(Opcodes.ARETURN); break; default: m.visitInsn(Opcodes.ICONST_0); m.visitInsn(Opcodes.IRETURN); } }
                    public MethodVisitor visitMethod(int acc, final String name, final String desc, String sig, String[] ex) {
                        final boolean st = (acc & Opcodes.ACC_STATIC) != 0;
                        if (!itfc && (acc & Opcodes.ACC_ABSTRACT) != 0) { MethodVisitor m = super.visitMethod(acc & ~Opcodes.ACC_ABSTRACT, name, desc, sig, ex); m.visitCode(); ret(m, desc, st); m.visitMaxs(2, 1); m.visitEnd(); return null; }
                        return new MethodVisitor(Opcodes.ASM8, super.visitMethod(acc & ~Opcodes.ACC_FINAL, name, desc, sig, ex)) {
                            boolean skip;
                            public void visitTypeInsn(int op, String t) { if (op == Opcodes.NEW && t.equals("java/lang/RuntimeException")) skip = true; else if (!skip) super.visitTypeInsn(op, t); }
                            public void visitLdcInsn(Object o) { if (!skip) super.visitLdcInsn(o); }
                            public void visitMethodInsn(int op, String o, String nm, String d, boolean i) { if (!skip) super.visitMethodInsn(op, o, nm, d, i); }
                            public void visitInsn(int op) {
                                if (!skip) { super.visitInsn(op); return; }
                                if (op != Opcodes.ATHROW) return;
                                skip = false;
                                ret(mv, desc, st);
                            }
                        };
                    }
                }, ClassReader.SKIP_FRAMES | ClassReader.SKIP_DEBUG);
                out.putNextEntry(new ZipEntry(n)); out.write(w.toByteArray()); out.closeEntry();
            }
        }
    }
}
