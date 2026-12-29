package android.view;
public class ContextThemeWrapper extends android.content.ContextWrapper { public ContextThemeWrapper() { super(null); } public void applyOverrideConfiguration(android.content.res.Configuration c) { forced = c.one == null ? null : c.one.getLanguage(); } }
