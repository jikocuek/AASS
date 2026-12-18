# Code Video Native — Android 1.0.1

Android-native MVP using Kotlin and Jetpack Compose. This update fixes the GitHub Actions SDK setup failure found in the uploaded logs and produces both a universal debug APK and a test-installable release APK.

## Build environment
- JDK 17
- Android SDK Platform 35
- Android Build Tools 35.0.0
- Gradle 8.9
- Android Gradle Plugin 8.7.3
- Kotlin 2.0.21

## Build on GitHub (recommended)
1. Extract this folder and upload its **contents** to the root of a GitHub repository. `settings.gradle.kts` must be at repository root.
2. Open **Actions** → **Build and Verify Android APK**.
3. Run workflow manually, or push to `main` / `master`.
4. Wait for all verification steps to pass.
5. Download artifact `CodeVideoNative-1.0.1-verified` and extract it.
6. Install `app-debug.apk` first for testing. `app-release.apk` is also signed with the standard debug key for convenient local testing; it is **not** a Play Store release signing key.

The workflow uses the Android SDK already installed on GitHub-hosted Ubuntu runners. It deliberately avoids the legacy `android-actions/setup-android` setup path that attempted to install the removed SDK package `tools` and failed with `Warning: Failed to find package 'tools'`. It then installs the required platform/build-tools packages. The workflow verifies that each APK is a readable ZIP, has a valid APK signature, is ZIP-aligned, and contains the expected package ID and minimum SDK. It also records SHA-256 checksums.

## Build locally
Open the folder in Android Studio with JDK 17 and Android SDK 35 installed, then run:

```bash
gradle --no-daemon clean assembleDebug assembleRelease
```

Outputs:
- `app/build/outputs/apk/debug/app-debug.apk`
- `app/build/outputs/apk/release/app-release.apk`

## Compatibility
- Application ID: `com.zikoproject.codevideo`
- Version: `1.0.1` (versionCode 2)
- Minimum Android: 8.0 / API 26
- Target Android SDK: 35
- Universal APK; ABI splits are disabled
- Built for modern Android devices including Android 16. The workflow must pass before treating an APK as verified.

## Important scope note
This is still an Android-native MVP, not a complete feature-for-feature migration of the original web application. The source web app uses a JavaScript Canvas composition runtime and a Node.js + FFmpeg server renderer. The current native editor's code field is not yet wired to execute arbitrary JavaScript compositions, and the complete 532-effect audio library, audio timeline, Groq transcription, and server renderer are not ported. The native export path currently renders its built-in templates. These are feature-porting tasks, separate from APK installation/packaging.

## If Android still says “There was a problem parsing the package”
Do not repeatedly reinstall the same file. Confirm that the downloaded artifact was extracted and that you selected `app-debug.apk` or `app-release.apk` (not the artifact ZIP). If the workflow passes but this exact APK still fails, upload the APK itself and the device installer error so its manifest/signature can be checked against the failing binary.
