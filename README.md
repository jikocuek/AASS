# Code Video Native — Android MVP

A native Android Studio starter port of the supplied **Code → Video** project. The app UI is Kotlin + Jetpack Compose (not a website wrapper), with a dark graphite/violet Material 3 interface, native editor screen, template selector, preview panel, render settings, and Gallery destination.

## What's implemented

- Native Compose dashboard, editor, render, and gallery screens.
- Aurora, Orbit, and Pulse built-in animation templates.
- Native MP4 export using Android `MediaRecorder` (H.264, 720×1280, 30 FPS) to `Movies/CodeVideo` through MediaStore.
- GitHub Actions workflow to build and upload a debug APK.
- Original composition reference docs, template source, and skill guide are retained under `app/src/main/assets/original-web/` for porting reference.

## Important scope note

This is a **native MVP**, not a complete feature-equivalent rewrite of the original web application yet. The supplied project uses a JavaScript Canvas composition engine and a Node.js + FFmpeg server. The native editor currently stores editable JavaScript text, but the native MP4 renderer currently renders the three built-in native templates; it does not execute arbitrary JavaScript compositions. Audio tracks, the 532-effect timeline, Groq transcription, import/export of composition JSON, and the original dynamic property schema are not ported in this MVP. The source files are preserved for subsequent migration.

## Build in Android Studio

1. Open this folder in Android Studio (recent version with Android Gradle Plugin 8.7 support).
2. Use JDK 17.
3. Let Gradle sync.
4. Select **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
5. APK: `app/build/outputs/apk/debug/app-debug.apk`.

## Build with GitHub Actions

1. Create a GitHub repository and upload the contents of this folder.
2. Push to `main` / `master`, or open **Actions → Build Android APK → Run workflow**.
3. Download the `CodeVideoNative-debug` artifact from the workflow run.

## Requirements

- Android 8.0+ (minSdk 26).
- Android 10+ recommended for MP4 export to the Movies collection.
- JDK 17 and Gradle 8.9 (the workflow installs these).

## Original project

The supplied Code → Video project is licensed under the terms in `ORIGINAL-LICENSE.txt`. Original reference files are included in `app/src/main/assets/original-web/`.
