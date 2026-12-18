package com.zikoproject.codevideo

import android.annotation.SuppressLint
import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.widget.FrameLayout
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.io.File
import java.io.OutputStream
import java.util.Base64

class MainActivity : ComponentActivity() {
    private lateinit var webView: WebView
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var videoUri: Uri? = null
    private var videoOutput: OutputStream? = null
    private var videoMime: String = "video/webm"
    private var insTop = -1f
    private var insBottom = 0f
    private var imeOn = false

    private fun pushInsets() {
        if (!::webView.isInitialized) return
        val d = resources.displayMetrics.density
        var t = insTop
        if (t < 0f) {
            val id = resources.getIdentifier("status_bar_height", "dimen", "android")
            t = if (id > 0) resources.getDimensionPixelSize(id) / d else 24f
        }
        webView.evaluateJavascript("window.__zInsets&&window.__zInsets($t,$insBottom,0,0,$imeOn)", null)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = android.graphics.Color.rgb(14, 15, 17)
        window.navigationBarColor = android.graphics.Color.rgb(14, 15, 17)
        window.decorView.systemUiVisibility = 0

        webView = WebView(this)
        webView.setBackgroundColor(android.graphics.Color.rgb(14, 15, 17))
        webView.settings.javaScriptEnabled = true
        webView.settings.textZoom = 100
        webView.settings.setSupportZoom(false)
        webView.overScrollMode = android.view.View.OVER_SCROLL_NEVER
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = true
        webView.settings.allowContentAccess = true
        webView.settings.mediaPlaybackRequiresUserGesture = false
        webView.settings.javaScriptCanOpenWindowsAutomatically = false
        webView.settings.setSupportMultipleWindows(false)
        webView.addJavascriptInterface(NativeBridge(), "AndroidVideo")
        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) { pushInsets() }
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val url = request?.url ?: return false
                return url.scheme == "http" || url.scheme == "https"
            }
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                this@MainActivity.fileChooserCallback?.onReceiveValue(null)
                this@MainActivity.fileChooserCallback = filePathCallback
                return try {
                    val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                    @Suppress("DEPRECATION")
                    startActivityForResult(intent, FILE_CHOOSER_REQUEST)
                    true
                } catch (_: Exception) {
                    this@MainActivity.fileChooserCallback = null
                    false
                }
            }
        }
        val root = FrameLayout(this)
        root.setBackgroundColor(android.graphics.Color.rgb(14, 15, 17))
        root.addView(webView, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val d = resources.displayMetrics.density
            val sb = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            imeOn = insets.isVisible(WindowInsetsCompat.Type.ime()) && ime.bottom > 0
            v.setPadding(sb.left, 0, sb.right, if (imeOn) ime.bottom else 0)
            insTop = sb.top / d
            insBottom = sb.bottom / d
            pushInsets()
            WindowInsetsCompat.CONSUMED
        }
        setContentView(root)
        ViewCompat.requestApplyInsets(root)
        webView.loadUrl("file:///android_asset/site/index.html")
    }

    @Deprecated("Deprecated in Android API, retained for WebView file chooser compatibility")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == FILE_CHOOSER_REQUEST) {
            val result = if (resultCode == RESULT_OK) WebChromeClient.FileChooserParams.parseResult(resultCode, data) else null
            fileChooserCallback?.onReceiveValue(result)
            fileChooserCallback = null
        }
    }

    override fun onBackPressed() {
        if (!::webView.isInitialized) { super.onBackPressed(); return }
        val js = "(function(){var o=document.getElementById('overlay');if(o&&o.classList.contains('show')){document.getElementById('mCancel').click();return 1}" +
            "var a=document.querySelector('.page.active');if(a&&a.id!=='page-editor'){showTab('editor');return 1}return 0})()"
        webView.evaluateJavascript(js) { r -> if (r != "1") super@MainActivity.onBackPressed() }
    }

    override fun onDestroy() {
        cancelPendingVideo()
        if (::webView.isInitialized) {
            webView.removeJavascriptInterface("AndroidVideo")
            webView.destroy()
        }
        super.onDestroy()
    }

    private inner class NativeBridge {
        @JavascriptInterface
        fun beginVideo(name: String, mime: String): Boolean = synchronized(this@MainActivity) {
            cancelPendingVideo()
            return@synchronized try {
                videoMime = if (mime.contains("mp4")) "video/mp4" else "video/webm"
                if (Build.VERSION.SDK_INT >= 29) {
                    val values = ContentValues().apply {
                        put(MediaStore.Video.Media.DISPLAY_NAME, name)
                        put(MediaStore.Video.Media.MIME_TYPE, videoMime)
                        put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/CodeVideo")
                        put(MediaStore.Video.Media.IS_PENDING, 1)
                    }
                    videoUri = contentResolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values)
                    videoOutput = videoUri?.let { contentResolver.openOutputStream(it, "w") }
                } else {
                    val dir = File(getExternalFilesDir(null), "Movies/CodeVideo").apply { mkdirs() }
                    val file = File(dir, name)
                    videoUri = Uri.fromFile(file)
                    videoOutput = file.outputStream()
                }
                videoOutput != null
            } catch (_: Exception) {
                cancelPendingVideo(); false
            }
        }

        @JavascriptInterface
        fun appendVideoChunk(base64: String): Boolean = synchronized(this@MainActivity) {
            return@synchronized try {
                val clean = base64.substringAfter(',', base64)
                val bytes = if (Build.VERSION.SDK_INT >= 26) Base64.getDecoder().decode(clean) else android.util.Base64.decode(clean, android.util.Base64.DEFAULT)
                videoOutput?.write(bytes) ?: return@synchronized false
                true
            } catch (_: Exception) { false }
        }

        @JavascriptInterface
        fun finishVideo(): Boolean = synchronized(this@MainActivity) {
            return@synchronized try {
                videoOutput?.flush()
                videoOutput?.close()
                videoOutput = null
                if (Build.VERSION.SDK_INT >= 29) {
                    videoUri?.let { uri ->
                        contentResolver.update(uri, ContentValues().apply { put(MediaStore.Video.Media.IS_PENDING, 0) }, null, null)
                    }
                }
                videoUri != null
            } catch (_: Exception) { cancelPendingVideo(); false }
        }

        @JavascriptInterface
        fun cancelVideo() = synchronized(this@MainActivity) { cancelPendingVideo() }

        @JavascriptInterface
        fun readAssetText(path: String): String {
            val safe = path.removePrefix("site/").replace("..", "")
            return try { assets.open("site/$safe").bufferedReader().use { it.readText() } } catch (_: Exception) { "Dokumentasi tidak tersedia." }
        }
    }

    private fun cancelPendingVideo() {
        try { videoOutput?.close() } catch (_: Exception) {}
        videoOutput = null
        try { videoUri?.let { contentResolver.delete(it, null, null) } } catch (_: Exception) {}
        videoUri = null
    }

    companion object { private const val FILE_CHOOSER_REQUEST = 4102 }
}
