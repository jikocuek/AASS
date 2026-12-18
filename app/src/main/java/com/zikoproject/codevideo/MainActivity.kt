package com.zikoproject.codevideo

import android.content.ContentValues
import android.media.MediaRecorder
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.view.Surface
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

private val Ink = Color(0xFF0B0D12)
private val Panel = Color(0xFF151923)
private val Panel2 = Color(0xFF1C2230)
private val Violet = Color(0xFFA78BFA)
private val Muted = Color(0xFF9299AA)
private val White = Color(0xFFF4F5FA)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = android.graphics.Color.rgb(11, 13, 18)
        window.navigationBarColor = android.graphics.Color.rgb(11, 13, 18)
        setContent { AppRoot(this) }
    }
}

@Composable
private fun AppRoot(activity: ComponentActivity) {
    var tab by remember { mutableStateOf("Home") }
    var template by remember { mutableStateOf("Aurora") }
    var code by remember { mutableStateOf(DEFAULT_CODE) }
    var duration by remember { mutableFloatStateOf(6f) }
    var rendering by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("Siap membuat video") }
    val scope = rememberCoroutineScope()

    MaterialTheme(colorScheme = darkColorScheme(background = Ink, surface = Panel, primary = Violet, onBackground = White, onSurface = White)) {
        Scaffold(containerColor = Ink, bottomBar = {
            NavigationBar(containerColor = Color(0xFF11151D), contentColor = White) {
                listOf("Home" to Icons.Rounded.Home, "Editor" to Icons.Rounded.Code, "Render" to Icons.Rounded.Movie, "Gallery" to Icons.Rounded.VideoLibrary).forEach { (name, icon) ->
                    NavigationBarItem(selected = tab == name, onClick = { tab = name }, icon = { Icon(icon, null) }, label = { Text(name, fontSize = 11.sp) }, colors = NavigationBarItemDefaults.colors(selectedIconColor = Violet, selectedTextColor = Violet, indicatorColor = Color(0xFF29223D), unselectedIconColor = Muted, unselectedTextColor = Muted))
                }
            }
        }) { padding ->
            Column(Modifier.fillMaxSize().padding(padding).background(Ink)) {
                when (tab) {
                    "Home" -> HomeScreen(onCreate = { tab = "Editor" }, onEditor = { tab = "Editor" })
                    "Editor" -> EditorScreen(template, { template = it; code = templateCode(it) }, code, { code = it }, onPreview = { tab = "Render" })
                    "Render" -> RenderScreen(template, duration, { duration = it }, rendering, message, onRender = {
                        rendering = true; message = "Menyiapkan encoder…"
                        scope.launch {
                            val result = withContext(Dispatchers.IO) { VideoExporter.export(activity, template, duration.toInt().coerceAtLeast(1)) }
                            rendering = false
                            message = result
                        }
                    })
                    else -> GalleryScreen()
                }
            }
        }
    }
}

@Composable
private fun Header(eyebrow: String, title: String, trailing: (@Composable () -> Unit)? = null) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 22.dp, vertical = 18.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(eyebrow.uppercase(), color = Violet, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.8.sp)
            Text(title, color = White, fontSize = 26.sp, fontWeight = FontWeight.SemiBold)
        }
        trailing?.invoke()
    }
}

@Composable
private fun HomeScreen(onCreate: () -> Unit, onEditor: () -> Unit) {
    LazyColumn(Modifier.fillMaxSize()) {
        item { Header("CREATIVE STUDIO", "Code Video", { Box(Modifier.size(42.dp).background(Panel2, CircleShape), Alignment.Center) { Icon(Icons.Rounded.AutoAwesome, null, tint = Violet) } }) }
        item {
            Column(Modifier.padding(horizontal = 20.dp).fillMaxWidth().background(Brush.linearGradient(listOf(Color(0xFF28213B), Color(0xFF171D2A))), RoundedCornerShape(26.dp)).padding(22.dp)) {
                Text("IDEAS INTO MOTION", color = Color(0xFFD7C9FF), fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.5.sp)
                Spacer(Modifier.height(10.dp))
                Text("Buat animasi.\nJadikan video.", color = White, fontSize = 29.sp, lineHeight = 35.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(8.dp))
                Text("Studio video berbasis kode dengan workflow yang ringkas.", color = Color(0xFFB4B4C4), fontSize = 13.sp)
                Spacer(Modifier.height(20.dp))
                Button(onClick = onCreate, colors = ButtonDefaults.buttonColors(containerColor = Violet, contentColor = Ink), shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth().height(50.dp)) { Icon(Icons.Rounded.Add, null); Spacer(Modifier.width(8.dp)); Text("Buat project baru", fontWeight = FontWeight.Bold) }
            }
        }
        item { Text("WORKSPACE", color = Muted, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.6.sp, modifier = Modifier.padding(start = 22.dp, top = 26.dp, bottom = 12.dp)) }
        item { Row(Modifier.padding(horizontal = 20.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            StatCard("01", "Editor", Icons.Rounded.Code, Modifier.weight(1f), onEditor)
            StatCard("MP4", "Export", Icons.Rounded.Movie, Modifier.weight(1f), onCreate)
        } }
        item { Column(Modifier.padding(20.dp).fillMaxWidth().background(Panel, RoundedCornerShape(20.dp)).padding(17.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) { Icon(Icons.Rounded.TipsAndUpdates, null, tint = Violet); Spacer(Modifier.width(9.dp)); Text("Alur kerja", fontWeight = FontWeight.SemiBold, color = White) }
            Spacer(Modifier.height(12.dp)); Text("01  Pilih template animasi\n\n02  Atur komposisi di editor\n\n03  Render dan simpan MP4", color = Muted, fontSize = 13.sp, lineHeight = 18.sp)
        } }
    }
}

@Composable
private fun StatCard(value: String, label: String, icon: androidx.compose.ui.graphics.vector.ImageVector, modifier: Modifier, onClick: () -> Unit) {
    Column(modifier.background(Panel, RoundedCornerShape(18.dp)).clickable { onClick() }.padding(16.dp)) {
        Icon(icon, null, tint = Violet); Spacer(Modifier.height(18.dp)); Text(value, color = White, fontSize = 23.sp, fontWeight = FontWeight.Bold); Text(label, color = Muted, fontSize = 12.sp)
    }
}

@Composable
private fun EditorScreen(template: String, onTemplate: (String) -> Unit, code: String, onCode: (String) -> Unit, onPreview: () -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize()) {
        Header("COMPOSITION", "Editor", { Text("DRAFT", color = Violet, fontSize = 10.sp, fontWeight = FontWeight.Bold, modifier = Modifier.background(Color(0xFF29223D), RoundedCornerShape(20.dp)).padding(horizontal = 12.dp, vertical = 7.dp)) })
        Column(Modifier.padding(horizontal = 18.dp).fillMaxWidth().background(Panel, RoundedCornerShape(20.dp)).padding(15.dp)) {
            Text("TEMPLATE", color = Muted, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.4.sp)
            Spacer(Modifier.height(8.dp))
            Box {
                OutlinedButton(onClick = { expanded = true }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp), colors = ButtonDefaults.outlinedButtonColors(contentColor = White)) { Text(template, modifier = Modifier.weight(1f)); Icon(Icons.Rounded.ExpandMore, null) }
                DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }, modifier = Modifier.background(Panel2)) {
                    listOf("Aurora", "Orbit", "Pulse").forEach { DropdownMenuItem(text = { Text(it, color = White) }, onClick = { onTemplate(it); expanded = false }) }
                }
            }
        }
        Spacer(Modifier.height(14.dp))
        Text("JAVASCRIPT COMPOSITION", color = Muted, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.3.sp, modifier = Modifier.padding(horizontal = 22.dp))
        Spacer(Modifier.height(8.dp))
        Box(Modifier.weight(1f).padding(horizontal = 18.dp).fillMaxWidth().background(Color(0xFF10141C), RoundedCornerShape(18.dp)).border(1.dp, Color(0xFF252B38), RoundedCornerShape(18.dp)).padding(14.dp)) {
            BasicTextField(value = code, onValueChange = onCode, modifier = Modifier.fillMaxSize(), textStyle = TextStyle(color = Color(0xFFD5D9E5), fontSize = 12.sp, lineHeight = 19.sp, fontFamily = FontFamily.Monospace), cursorBrush = Brush.verticalGradient(listOf(Violet, Violet)))
        }
        Row(Modifier.padding(18.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedButton(onClick = { onCode(templateCode(template)) }, modifier = Modifier.weight(1f).height(50.dp), shape = RoundedCornerShape(14.dp)) { Icon(Icons.Rounded.RestartAlt, null); Spacer(Modifier.width(6.dp)); Text("Reset") }
            Button(onClick = onPreview, modifier = Modifier.weight(1.3f).height(50.dp), shape = RoundedCornerShape(14.dp), colors = ButtonDefaults.buttonColors(containerColor = Violet, contentColor = Ink)) { Icon(Icons.Rounded.PlayArrow, null); Spacer(Modifier.width(6.dp)); Text("Preview & render", fontWeight = FontWeight.Bold) }
        }
        Text("MVP native: editor menyimpan teks komposisi. Render saat ini memakai template animasi bawaan.", color = Muted, fontSize = 10.sp, modifier = Modifier.padding(start = 22.dp, end = 22.dp, bottom = 10.dp))
    }
}

@Composable
private fun RenderScreen(template: String, duration: Float, onDuration: (Float) -> Unit, rendering: Boolean, message: String, onRender: () -> Unit) {
    Column(Modifier.fillMaxSize()) {
        Header("OUTPUT SETTINGS", "Render video")
        Box(Modifier.padding(horizontal = 20.dp).fillMaxWidth().height(260.dp).background(Panel, RoundedCornerShape(22.dp)), Alignment.Center) { AnimationPreview(template, duration = 6f, modifier = Modifier.fillMaxSize().padding(12.dp)) }
        Column(Modifier.padding(20.dp).fillMaxWidth().background(Panel, RoundedCornerShape(20.dp)).padding(18.dp)) {
            Text("PENGATURAN", color = Muted, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.5.sp)
            Spacer(Modifier.height(15.dp)); Row(verticalAlignment = Alignment.CenterVertically) { Text("Durasi", color = White, modifier = Modifier.weight(1f)); Text("${duration.toInt()} detik", color = Violet, fontWeight = FontWeight.Bold) }
            Slider(value = duration, onValueChange = onDuration, valueRange = 3f..15f, steps = 11, colors = SliderDefaults.colors(thumbColor = Violet, activeTrackColor = Violet))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text("720 × 1280", color = Muted, fontSize = 12.sp); Text("MP4 · H.264 · 30 FPS", color = Muted, fontSize = 12.sp) }
        }
        Spacer(Modifier.height(8.dp))
        Button(onClick = onRender, enabled = !rendering, modifier = Modifier.padding(horizontal = 20.dp).fillMaxWidth().height(54.dp), shape = RoundedCornerShape(15.dp), colors = ButtonDefaults.buttonColors(containerColor = Violet, contentColor = Ink)) {
            if (rendering) CircularProgressIndicator(Modifier.size(19.dp), color = Ink, strokeWidth = 2.dp) else Icon(Icons.Rounded.FileDownload, null)
            Spacer(Modifier.width(9.dp)); Text(if (rendering) "Sedang merender…" else "Render MP4", fontWeight = FontWeight.Bold)
        }
        Text(message, color = Muted, fontSize = 12.sp, modifier = Modifier.padding(20.dp))
    }
}

@Composable
private fun AnimationPreview(template: String, duration: Float, modifier: Modifier = Modifier) {
    Canvas(modifier) {
        drawRect(Color(0xFF0B1020))
        val center = Offset(size.width / 2, size.height / 2)
        for (i in 0..7) {
            val radius = size.minDimension * (0.12f + i * 0.055f)
            drawCircle(if (template == "Pulse") Color(0xFFB69CFF).copy(alpha = 0.13f) else Color(0xFF8C7CFF).copy(alpha = 0.12f), radius, center, style = Stroke(width = 1.5f))
        }
        val phase = 0.7f
        val x = center.x + cos(phase.toDouble()).toFloat() * size.width * 0.2f
        val y = center.y + sin(phase.toDouble()).toFloat() * size.height * 0.12f
        drawCircle(Brush.radialGradient(listOf(Color(0xFFE9DFFF), Color(0xFF8B5CF6), Color.Transparent), Offset(x, y), size.minDimension * 0.25f), size.minDimension * 0.25f, Offset(x, y))
        drawCircle(Color.White.copy(alpha = 0.9f), 3.dp.toPx(), center)
    }
}

@Composable
private fun GalleryScreen() {
    Column(Modifier.fillMaxSize()) {
        Header("YOUR CREATIONS", "Gallery")
        Column(Modifier.padding(20.dp).fillMaxWidth().background(Panel, RoundedCornerShape(22.dp)).padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Box(Modifier.size(66.dp).background(Panel2, CircleShape), Alignment.Center) { Icon(Icons.Rounded.VideoLibrary, null, tint = Violet, modifier = Modifier.size(30.dp)) }
            Spacer(Modifier.height(15.dp)); Text("Belum ada video", color = White, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
            Spacer(Modifier.height(6.dp)); Text("Video hasil render akan tersimpan di galeri perangkat.", color = Muted, fontSize = 12.sp)
        }
    }
}

private const val DEFAULT_CODE = "// Code Video · Native Studio\n// Pilih template lalu render animasi MP4.\n\nfunction draw(ctx, t, W, H) {\n  // Canvas 2D composition\n  // t = waktu dalam detik\n  // W = lebar frame, H = tinggi frame\n}\n"
private fun templateCode(name: String) = when (name) {
    "Orbit" -> "// ORBIT · circular motion\nfunction draw(ctx, t, W, H) {\n  const angle = t * 1.4;\n  const x = W/2 + Math.cos(angle)*W*.22;\n  const y = H/2 + Math.sin(angle)*H*.14;\n}\n"
    "Pulse" -> "// PULSE · rhythmic rings\nfunction draw(ctx, t, W, H) {\n  const pulse = 1 + Math.sin(t*3)*.12;\n  // Draw expanding circles\n}\n"
    else -> DEFAULT_CODE
}

private object VideoExporter {
    fun export(activity: ComponentActivity, template: String, seconds: Int): String {
        if (Build.VERSION.SDK_INT < 29) return "Ekspor memerlukan Android 10 atau lebih baru."
        val resolver = activity.contentResolver
        val name = "CodeVideo_${SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())}.mp4"
        val values = ContentValues().apply {
            put(MediaStore.Video.Media.DISPLAY_NAME, name)
            put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
            put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/CodeVideo")
            put(MediaStore.Video.Media.IS_PENDING, 1)
        }
        val uri = resolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values) ?: return "Gagal membuat file output."
        var recorder: MediaRecorder? = null
        var pfd: android.os.ParcelFileDescriptor? = null
        try {
            pfd = resolver.openFileDescriptor(uri, "w") ?: return "Tidak dapat membuka file output."
            recorder = createRecorder(activity)
            recorder.setVideoSource(MediaRecorder.VideoSource.SURFACE)
            recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            recorder.setVideoEncoder(MediaRecorder.VideoEncoder.H264)
            recorder.setVideoSize(720, 1280)
            recorder.setVideoFrameRate(30)
            recorder.setVideoEncodingBitRate(5_000_000)
            recorder.setOutputFile(pfd.fileDescriptor)
            recorder.prepare()
            val surface: Surface = recorder.surface
            recorder.start()
            val total = seconds * 30
            for (frame in 0 until total) {
                val canvas = surface.lockCanvas(null)
                try { drawFrame(canvas, frame / 30f, template) } finally { surface.unlockCanvasAndPost(canvas) }
                Thread.sleep(33)
            }
            recorder.stop()
            resolver.update(uri, ContentValues().apply { put(MediaStore.Video.Media.IS_PENDING, 0) }, null, null)
            return "Video tersimpan: Movies/CodeVideo/$name"
        } catch (e: Exception) {
            try { resolver.delete(uri, null, null) } catch (_: Exception) {}
            return "Render gagal: ${e.message ?: "kesalahan encoder"}"
        } finally {
            try { recorder?.reset(); recorder?.release() } catch (_: Exception) {}
            try { pfd?.close() } catch (_: Exception) {}
        }
    }

    @Suppress("DEPRECATION")
    private fun createRecorder(activity: ComponentActivity): MediaRecorder =
        if (Build.VERSION.SDK_INT >= 31) MediaRecorder(activity) else MediaRecorder()

    private fun drawFrame(canvas: android.graphics.Canvas, t: Float, template: String) {
        val w = canvas.width.toFloat(); val h = canvas.height.toFloat(); val cx = w / 2f; val cy = h / 2f
        canvas.drawColor(android.graphics.Color.rgb(11, 16, 32))
        val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
        paint.style = android.graphics.Paint.Style.STROKE; paint.strokeWidth = 3f
        for (i in 0..7) {
            paint.color = android.graphics.Color.argb(32, 167, 139, 250)
            val r = w * (0.12f + i * 0.055f)
            canvas.drawCircle(cx, cy, r, paint)
        }
        val angle = t * if (template == "Orbit") 1.8f else 0.8f
        val x = cx + kotlin.math.cos(angle) * w * 0.2f
        val y = cy + kotlin.math.sin(angle) * h * 0.12f
        val pulse = if (template == "Pulse") 1f + kotlin.math.sin(t * 4f) * 0.18f else 1f
        paint.style = android.graphics.Paint.Style.FILL
        paint.shader = android.graphics.RadialGradient(x, y, w * 0.24f * pulse, intArrayOf(android.graphics.Color.WHITE, android.graphics.Color.rgb(139, 92, 246), android.graphics.Color.TRANSPARENT), null, android.graphics.Shader.TileMode.CLAMP)
        canvas.drawCircle(x, y, w * 0.24f * pulse, paint)
        paint.shader = null; paint.color = android.graphics.Color.WHITE
        canvas.drawCircle(cx, cy, 6f, paint)
    }
}
