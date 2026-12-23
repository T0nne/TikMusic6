plugins {
    id("com.android.application")
}

android {
    namespace = "com.t0nne.tikmusic6"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.t0nne.tikmusic6"
        minSdk = 26
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.11.0")
    implementation("androidx.core:core:1.13.1")
}
