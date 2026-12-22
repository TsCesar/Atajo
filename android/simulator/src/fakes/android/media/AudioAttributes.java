package android.media;
public class AudioAttributes { public static final int USAGE_ASSISTANCE_NAVIGATION_GUIDANCE = 12, CONTENT_TYPE_SPEECH = 1; public static class Builder { public Builder setUsage(int u) { return this; } public Builder setContentType(int t) { return this; } public AudioAttributes build() { return new AudioAttributes(); } } }
