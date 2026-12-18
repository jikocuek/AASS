# ZCODE (CodeVideo Native 2.1)

Update 2.3: perbaikan scroll macet, status bar tidak lagi menimpa header (inset dikirim native), tema baru (panel datar, label monospace), navbar hanya tersembunyi saat keyboard benar-benar muncul.

Update 2.2: navbar melayang, mode keyboard (navbar otomatis sembunyi), preview dibatasi 40% tinggi layar, tombol Back kembali ke tab Buat, ukuran font tidak ikut skala sistem.

Update 2.1: tampilan baru yang rapi untuk pengguna awam, navbar 4 menu (Buat, Render, Galeri, Simpan), logo ZCODE, layar loading animasi logo, ikon offline (tanpa CDN).


Android wrapper for the original Code → Video composition engine. This update replaces the old placeholder Kotlin template renderer with the original JavaScript Canvas 2D runtime.

## Important behavior change

- The editor executes the composition code entered in the editor.
- The live preview uses the original `compile()` and Canvas 2D composition engine.
- Render captures the same Canvas while the composition's JavaScript function is evaluated at the selected timestamps. It does not select a hard-coded Kotlin template.
- The app records the live canvas using Android WebView `MediaRecorder` and writes the resulting video to `Movies/CodeVideo` on Android 10+.
- The app also stores rendered videos in local IndexedDB for the in-app Gallery.
- Video codec/container is selected from formats supported by the device WebView. MP4/H.264 is preferred when supported; otherwise WebM is used. The file extension and MIME type follow the selected encoder.
- Saved compositions and drafts use localStorage.

## Build

1. Upload the contents of this folder to a GitHub repository.
2. Open Actions.
3. Run **Build CodeVideo Native 2.0**.
4. Download `CodeVideoNative-2.0-APK` containing debug and release APKs.

The workflow checks ZIP integrity, APK signatures, alignment, and package ID.

## Device requirements

- Android 8.0+ (API 26+); Android 10+ recommended for saving directly to `Movies/CodeVideo`.
- WebView with Canvas `captureStream()` and MediaRecorder support.
- 30 FPS and moderate resolution are recommended for long or complex compositions. Recording is real-time, so a 15-second composition takes about 15 seconds to record.

## Limitations in this self-contained Android build

The original web project uses a Node.js + FFmpeg server for server-side frame batching, audio mixing, sound-effect timeline generation, system monitoring, cleanup, and Groq transcription proxy. Those server-dependent functions are not silently simulated here. The editor, props, saved compositions, JavaScript Canvas preview, real-time video capture, and local video gallery are packaged in the Android app. Audio mixing/SFX timeline and server-backed transcription/storage controls still require the original Node.js server edition and are not part of this standalone build.

## Source

The original web engine and documentation are included under `app/src/main/assets/site/`. The original license is included as `LICENSE.txt`.
