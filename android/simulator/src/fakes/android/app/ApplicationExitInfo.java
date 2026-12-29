package android.app;
public class ApplicationExitInfo { public static final int REASON_USER_REQUESTED = 10, REASON_USER_STOPPED = 11, REASON_DEPENDENCY_DIED = 12; private final int r; ApplicationExitInfo(int r) { this.r = r; } public int getReason() { return r; } }
