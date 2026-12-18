plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.zikoproject.codevideo"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.zikoproject.codevideo"
        minSdk = 26
        targetSdk = 35
        versionCode = 6
        versionName = "2.3.0"
    }
    buildTypes {
        debug { isMinifyEnabled = false }
        release {
            signingConfig = signingConfigs.getByName("debug")
            isMinifyEnabled = false
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.activity:activity-ktx:1.10.0")
}
