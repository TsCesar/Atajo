import java.util.Properties

plugins {
    id("com.android.application")
}

val keys = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "app.atajo"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.atajo"
        minSdk = 24
        targetSdk = 35
        versionCode = 20003
        versionName = "2.0.0-RC3"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }

    if (keys.isNotEmpty()) {
        signingConfigs.create("atajo") {
            storeFile = rootProject.file(keys.getProperty("storeFile"))
            storePassword = keys.getProperty("storePassword")
            keyAlias = keys.getProperty("keyAlias")
            keyPassword = keys.getProperty("storePassword")
        }
        buildTypes.getByName("release").signingConfig = signingConfigs.getByName("atajo")
    }
}

// La web se empaqueta antes que la app:  cd web && npm ci && node build.mjs
val web by tasks.registering(Copy::class) {
    from(rootProject.file("../web/dist"))
    into("src/main/assets/www")
}
tasks.named("preBuild") { dependsOn(web) }
