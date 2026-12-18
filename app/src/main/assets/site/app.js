const $ = id => document.getElementById(id);
const cv = $('cv');
const ctx = cv.getContext('2d', { willReadFrequently: true });
const STORE_KEY = 'codevideo.saved.v1';
const DRAFT_KEY = 'codevideo.draft.v1';
const FLAG_KEY = 'codevideo.renderFlag';
const DEFAULT_TPL = 'particles';
const DEFAULT_CODE = TEMPLATES[DEFAULT_TPL];
const DISMISS_KEY = 'codevideo.dismissedJobs';
const SYS_OPEN_KEY = 'codevideo.sysOpen';
const TPL_META = {
particles: ['Partikel', '2D'], bars: ['Bar chart', '2D'], typewriter: ['Ketik', '2D'], caption: ['Kapsyen', '2D'],
wave: ['Gelombang', '2D'], pulse: ['Denyut', '2D'],
cube: ['Kubus', '3D'], globe: ['Bola titik', '3D'], torus: ['Torus', '3D'],
};
const TITLES = { editor: 'Buat Video', render: 'Render', gallery: 'Galeri Video', saved: 'Tersimpan', docs: 'Bantuan', settings: 'Setelan' };
const state = { size: 720, ratio: '1:1', fps: 30, dur: 5, quality: 'medium' };
const RATIOS = { '1:1': [1, 1], '16:9': [16, 9], '9:16': [9, 16], '4:5': [4, 5] };
const QUALITY_LABEL = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
const DUR_WARN_LIMIT = 120;
const BATCH_BYTES = 8 * 1024 * 1024;
const MIN_RAM_AVAIL = 150 * 1024 * 1024;
let propValues = {};
let schemaKey = null;
let busy = false;
let raf = null;
let abortRender = false;
let defaultDest = '';
let audio = null;
let activeVid = null;
const scrollMemo = {};
function dims() {
const [rw, rh] = RATIOS[state.ratio];
let W, H;
if (rw >= rh) { W = state.size; H = state.size * rh / rw; }
else { H = state.size; W = state.size * rw / rh; }
W = Math.round(W / 2) * 2;
H = Math.round(H / 2) * 2;
return { W, H, fps: state.fps, D: state.dur };
}
function refreshInfo() {
const d = dims();
$('dims').textContent = `${d.W}×${d.H}`;
$('frames').textContent = Math.round(d.D * d.fps);
$('qLabel').textContent = QUALITY_LABEL[state.quality];
$('hint').classList.toggle('show', state.size >= 1440);
$('hint').querySelector('span').textContent = state.size >= 2160
? 'Render 4K butuh waktu lama dan memori besar. Gunakan Low atau Medium jika lambat.'
: 'Render 1440p ke atas lebih lama dan butuh memori lebih besar.';
refreshAudioNote();
}
function fmtBytes(b) {
if (b == null) return '—';
if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB';
if (b >= 1048576) return (b / 1048576).toFixed(0) + ' MB';
return Math.max(1, Math.round(b / 1024)) + ' KB';
}
function fmtUptime(s) {
const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
return h ? `${h} jam ${m} mnt` : `${m} mnt`;
}
function saveDraft() {
try {
localStorage.setItem(DRAFT_KEY, JSON.stringify({ code: $('code').value, settings: currentSettings(), at: Date.now() }));
} catch {}
}
let draftTimer = null;
function scheduleDraft() {
clearTimeout(draftTimer);
draftTimer = setTimeout(saveDraft, 600);
}
function readDraft() {
try {
const d = JSON.parse(localStorage.getItem(DRAFT_KEY));
return d && typeof d.code === 'string' ? d : null;
} catch { return null; }
}
$('code').addEventListener('input', scheduleDraft);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveDraft(); });
window.addEventListener('pagehide', saveDraft);
function currentTab() {
const a = document.querySelector('.page.active');
return a ? a.id.replace('page-', '') : 'editor';
}
function showTab(name) {
const prev = currentTab();
if (prev !== name) scrollMemo[prev] = window.scrollY;
if (prev === 'gallery' && name !== 'gallery') stopPlayer();
document.querySelectorAll('.nav-item, .hb').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === 'page-' + name));
$('pageTitle').textContent = TITLES[name] || name;
if (name === 'gallery') loadGallery();
if (name === 'saved') renderSaved();
if (name === 'docs') loadDocs();
if (name === 'render') { refreshJobs(); updateSysPolling(); }
else { stopSysPolling(); stopJobPolling(); }
window.scrollTo(0, scrollMemo[name] || 0);
}
document.querySelectorAll('.nav-item, .hb').forEach(b => b.onclick = () => showTab(b.dataset.tab));
$('toGallery').onclick = () => showTab('gallery');
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
const SNACK_ICON = { success: 'circle-check', error: 'circle-exclamation', warn: 'triangle-exclamation', info: 'circle-info' };
function toast(msg, type = 'info', icon = null) {
const host = $('snackbars');
host.querySelectorAll('.snack').forEach(s => s.remove());
const el = document.createElement('div');
el.className = `snack ${type}`;
el.setAttribute('role', 'status');
el.innerHTML = `<i class="fa-solid fa-${icon || SNACK_ICON[type]}"></i><span></span>`;
el.querySelector('span').textContent = msg;
host.appendChild(el);
setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 200); }, type === 'warn' || type === 'error' ? 5000 : 3200);
}
function confirmBox(title, text, opts = {}) {
return new Promise(resolve => {
const icon = $('mIcon');
icon.className = 'dlg-icon ' + (opts.kind || '');
icon.innerHTML = `<i class="fa-solid fa-${opts.icon || 'circle-info'}"></i>`;
$('mTitle').textContent = title;
$('mText').textContent = text;
const inp = $('mInput');
inp.hidden = !opts.input;
if (opts.input) { inp.value = opts.input.value || ''; inp.placeholder = opts.input.placeholder || ''; }
const ok = $('mOk');
ok.textContent = opts.okText || 'OK';
ok.className = 'btn text ' + (opts.okClass || 'primary');
if (opts.okClass === 'danger') ok.classList.add('danger-txt');
$('overlay').classList.add('show');
if (opts.input) setTimeout(() => inp.focus(), 60);
const done = v => {
$('overlay').classList.remove('show');
ok.onclick = $('mCancel').onclick = null;
resolve(v);
};
ok.onclick = () => done(opts.input ? inp.value.trim() : true);
$('mCancel').onclick = () => done(opts.input ? null : false);
});
}
document.addEventListener('keydown', e => {
if (e.key === 'Escape' && $('overlay').classList.contains('show')) $('mCancel').click();
});
let jobTimer = null;
function fmtAgo(ms) {
const s = Math.round((Date.now() - ms) / 1000);
if (s < 60) return `${s} dtk lalu`;
if (s < 3600) return `${Math.round(s / 60)} mnt lalu`;
return new Date(ms).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}
function renderJobCard(jobs) {
const card = $('jobCard');
const list = $('jobList');
if (!jobs.length) { card.hidden = true; list.innerHTML = ''; return; }
card.hidden = false;
list.innerHTML = '';
jobs.forEach(j => {
const el = document.createElement('div');
el.className = 'job-item';
const label = { running: 'Berjalan', done: 'Selesai', error: 'Gagal' }[j.status] || j.status;
const pct = j.total ? Math.min(100, Math.round((j.frames / j.total) * 100)) : 0;
el.innerHTML = `
<div class="job-top">
<div class="txt">
<div class="name"></div>
<div class="meta">${j.width}×${j.height} · ${j.fps} fps · ${j.duration} dtk${j.audio ? ' · audio' : ''} · ${fmtAgo(j.startedAt)}</div>
</div>
<span class="job-status ${j.status}">${label}</span>
</div>
${j.status === 'running' ? `<div class="job-bar"><span style="width:${pct}%"></span></div>
<div class="job-msg">Frame ${j.frames} / ${j.total}. Jika layar mati atau browser ditutup, render bisa terhenti.</div>` : ''}
${j.status === 'error' ? `<div class="job-msg"></div>` : ''}
<div class="job-actions">
${j.status === 'done' ? `<a class="btn filled" href="${j.file}" download="${j.id}.mp4"><i class="fa-solid fa-download"></i> Unduh</a>
<button class="btn outlined" data-jact="gallery"><i class="fa-solid fa-photo-film"></i> Galeri</button>` : ''}
${j.status !== 'running' ? `<button class="btn text" data-jact="remove"><i class="fa-solid fa-trash"></i> Hapus riwayat</button>` : ''}
</div>`;
if (j.status === 'error') el.querySelector('.job-msg').textContent = j.error || 'Render gagal';
el.querySelector('.name').textContent = j.name;
el.dataset.id = j.id;
list.appendChild(el);
});
}
const dismissed = new Set(JSON.parse(localStorage.getItem(DISMISS_KEY) || '[]'));
function dismiss(id) {
dismissed.add(id);
localStorage.setItem(DISMISS_KEY, JSON.stringify([...dismissed].slice(-50)));
}
function recentEnough(j) {
return (Date.now() - (j.finishedAt || j.startedAt)) < 60 * 60 * 1000;
}
async function refreshJobs() {
try {
const data = await (await fetch('/api/jobs', { cache: 'no-store' })).json();
const visible = data.jobs.filter(j =>
j.status === 'running' || (!dismissed.has(j.id) && recentEnough(j)));
renderJobCard(visible);
const running = data.jobs.find(j => j.status === 'running');
if (running && !busy) applyRemoteRender(running);
if (!running && !busy) setRenderUI(false);
if (running && !jobTimer && currentTab() === 'render') jobTimer = setInterval(refreshJobs, 2000);
if (!running) stopJobPolling();
} catch {}
}
function stopJobPolling() {
if (jobTimer) { clearInterval(jobTimer); jobTimer = null; }
}
$('hideJob').onclick = () => {
document.querySelectorAll('.job-item').forEach(el => {
if (!el.querySelector('.job-status.running')) dismiss(el.dataset.id);
});
refreshJobs();
};
$('jobList').addEventListener('click', async e => {
const btn = e.target.closest('[data-jact]');
if (!btn) return;
const id = btn.closest('.job-item').dataset.id;
if (btn.dataset.jact === 'gallery') return showTab('gallery');
if (btn.dataset.jact === 'remove') {
dismiss(id);
await fetch('/api/jobs/' + encodeURIComponent(id), { method: 'DELETE' }).catch(() => {});
refreshJobs();
}
});
const SYS_INTERVAL = 3000;
let sysTimer = null;
let sysBusy = false;
function sysItem(label, value, pct = null, wide = false) {
const bar = pct == null ? '' :
`<div class="sys-bar"><span style="width:${Math.min(100, Math.max(0, pct))}%"></span></div>`;
return `<div class="sys-item${wide ? ' wide' : ''}"><div class="k">${label}</div><div class="v">${value}</div>${bar}</div>`;
}
function drawSystem(s) {
const items = [];
if (s.ram) {
items.push(sysItem('RAM dipakai', `${fmtBytes(s.ram.used)} / ${fmtBytes(s.ram.total)}`, s.ram.pct, true));
items.push(sysItem('RAM tersedia', fmtBytes(s.ram.avail)));
}
if (s.temp != null) items.push(sysItem('Suhu CPU', s.temp + ' °C'));
if (s.swap && s.swap.total) items.push(sysItem('Swap', `${fmtBytes(s.swap.used)} / ${fmtBytes(s.swap.total)}`));
items.push(sysItem('App (Node)', fmtBytes(s.node.rss)));
items.push(sysItem('FFmpeg', s.ffmpeg ? fmtBytes(s.ffmpeg) : 'tidak aktif'));
if (s.disk) items.push(sysItem('Disk bebas', fmtBytes(s.disk.free), Math.round((1 - s.disk.free / s.disk.total) * 100)));
items.push(sysItem('Uptime', fmtUptime(s.uptime)));
if (s.render) items.push(sysItem('Render', `${s.render.frames} / ${s.render.total} frame`, s.render.total ? s.render.frames / s.render.total * 100 : 0, true));
$('sysGrid').innerHTML = items.join('');
const warns = [];
if (s.ram && s.ram.avail < MIN_RAM_AVAIL) warns.push('RAM tersedia menipis. Tutup aplikasi lain agar render tidak crash.');
if (s.temp != null && s.temp >= 60) warns.push(`Suhu ${s.temp}°C cukup tinggi. Render bisa melambat.`);
$('sysWarn').classList.toggle('show', warns.length > 0);
$('sysWarn').querySelector('span').textContent = warns.join(' ');
}
async function pollSystem() {
if (sysBusy) return;
sysBusy = true;
try {
const s = await (await fetch('/api/system', { cache: 'no-store' })).json();
drawSystem(s);
$('sysLive').classList.remove('off');
} catch {
$('sysLive').classList.add('off');
} finally {
sysBusy = false;
}
}
function isSysOpen() { return !$('sysBody').hidden; }
function updateSysPolling() {
stopSysPolling();
if (currentTab() === 'render' && isSysOpen()) {
pollSystem();
sysTimer = setInterval(() => {
if (document.visibilityState === 'visible') pollSystem();
}, SYS_INTERVAL);
}
}
function stopSysPolling() {
if (sysTimer) { clearInterval(sysTimer); sysTimer = null; }
}
$('sysToggle').onclick = () => {
const open = !isSysOpen();
$('sysBody').hidden = !open;
$('sysChevron').classList.toggle('open', open);
localStorage.setItem(SYS_OPEN_KEY, open ? '1' : '0');
updateSysPolling();
};
document.addEventListener('visibilitychange', () => {
if (document.visibilityState !== 'visible') { stopSysPolling(); stopJobPolling(); }
else { updateSysPolling(); if (currentTab() === 'render') refreshJobs(); }
});
function setBusy(on) {
busy = on;
$('play').disabled = on;
$('render').disabled = on;
$('saveBtn').disabled = on;
$('pickAudio').disabled = on;
$('clearAudio').disabled = on;
$('loopAudio').disabled = on;
}
function setChip(key, value) {
const group = document.querySelector(`[data-group="${key}"]`);
group.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c.dataset.value === value));
if (key === 'dur') $('customRow').style.display = value === 'custom' ? 'flex' : 'none';
if (key === 'size') state.size = +value;
else if (key === 'ratio') state.ratio = value;
else if (key === 'fps') state.fps = +value;
else if (key === 'quality') state.quality = value;
else if (key === 'dur' && value !== 'custom') {
state.dur = +value;
$('durWarn').classList.remove('show');
}
refreshInfo();
scheduleDraft();
}
document.querySelectorAll('[data-group]').forEach(group => {
const key = group.dataset.group;
group.addEventListener('click', e => {
const chip = e.target.closest('.chip');
if (!chip || busy) return;
if (key === 'dur' && chip.dataset.value === 'custom') {
setChip('dur', 'custom');
applyCustomDur(true);
return;
}
setChip(key, chip.dataset.value);
});
});
function applyCustomDur(commit = false) {
const raw = $('durInput').value.trim();
let v = parseFloat(raw);
if (!commit) {
if (!isNaN(v) && v > 0) state.dur = v;
warnDuration(!isNaN(v) ? v : NaN);
refreshInfo();
return;
}
if (isNaN(v) || v <= 0) v = state.dur > 0 ? state.dur : 5;
v = Math.round(v * 10) / 10;
$('durInput').value = v;
state.dur = v;
warnDuration(v);
refreshInfo();
scheduleDraft();
}
function warnDuration(v) {
const warn = $('durWarn');
const over = !isNaN(v) && v > DUR_WARN_LIMIT;
warn.classList.toggle('show', over);
if (over) {
warn.querySelector('span').textContent =
`Durasi ${v} detik lebih dari ${DUR_WARN_LIMIT} detik. Render akan lama dan memakan banyak memori. Pastikan HP tetap aktif.`;
}
}
$('durInput').addEventListener('input', () => applyCustomDur(false));
$('durInput').addEventListener('change', () => applyCustomDur(true));
$('durInput').addEventListener('blur', () => applyCustomDur(true));
$('durInput').addEventListener('keydown', e => {
if (e.key === 'Enter') { e.preventDefault(); $('durInput').blur(); }
});
function fmtDur(s) {
s = Math.round(s * 10) / 10;
const m = Math.floor(s / 60), r = (s - m * 60).toFixed(1);
return m ? `${m}:${r.padStart(4, '0')}` : `${r} dtk`;
}
function refreshAudioNote() {
if (!audio) return;
const vd = dims().D;
let msg;
if (audio.duration > vd + 0.05) msg = `Audio ${fmtDur(audio.duration)} lebih panjang dari video ${fmtDur(vd)}. Audio akan dipotong.`;
else if (audio.duration < vd - 0.05) msg = `Audio ${fmtDur(audio.duration)} lebih pendek dari video ${fmtDur(vd)}. Aktifkan loop agar audio berulang.`;
else msg = `Durasi audio dan video sama (${fmtDur(vd)}).`;
$('loopNote').textContent = msg;
}
function renderAudio() {
$('audioEmpty').hidden = !!audio;
$('audioSet').hidden = !audio;
if (audio) {
$('audioName').textContent = audio.name;
$('audioMeta').textContent = fmtDur(audio.duration);
$('loopAudio').checked = !!audio.loop;
}
refreshAudioNote();
}
$('pickAudio').onclick = () => $('audioFile').click();
$('audioFile').onchange = async e => {
const file = e.target.files[0];
e.target.value = '';
if (!file) return;
if (file.size > 60 * 1024 * 1024) return toast('Ukuran audio maksimal 60 MB', 'error');
toast('Mengunggah audio...', 'info', 'cloud-arrow-up');
try {
const r = await fetch('/api/audio', {
method: 'POST',
headers: { 'Content-Type': file.type || 'audio/mpeg', 'X-Filename': encodeURIComponent(file.name) },
body: file,
});
const data = await r.json();
if (!r.ok) throw new Error(data.error || 'gagal');
audio = { id: data.id, name: data.name, duration: data.duration, loop: false };
renderAudio();
toast('Audio siap dipakai', 'success', 'music');
} catch (err) {
toast('Gagal unggah audio: ' + err.message, 'error');
}
};
$('clearAudio').onclick = () => { audio = null; renderAudio(); };
$('loopAudio').onchange = () => { if (audio) audio.loop = $('loopAudio').checked; };
function buildTplSelect() {
const sel = $('tplSelect');
sel.innerHTML = '';
const placeholder = new Option('Pilih template…', '');
placeholder.disabled = true;
sel.appendChild(placeholder);
['2D', '3D'].forEach(group => {
const og = document.createElement('optgroup');
og.label = group === '2D' ? '2D — Dua dimensi' : '3D — Tiga dimensi';
Object.keys(TEMPLATES).forEach(key => {
const meta = TPL_META[key];
if (meta && meta[1] === group) og.appendChild(new Option(meta[0], key));
});
sel.appendChild(og);
});
sel.value = DEFAULT_TPL;
}
$('tplSelect').addEventListener('change', () => {
const key = $('tplSelect').value;
if (!key || busy) return;
$('code').value = TEMPLATES[key];
propValues = {};
syncProps(true);
scheduleDraft();
toast(`Template "${TPL_META[key][0]}" dimuat`, 'success', 'wand-magic-sparkles');
});
function parseProps(code) {
const m = code.match(/\/\*\s*props\s*([\s\S]*?)\*\//);
if (!m) return [];
try {
const arr = JSON.parse(m[1]);
return Array.isArray(arr) ? arr : null;
} catch { return null; }
}
function renderPropsGrid(schema) {
const grid = $('propsGrid');
grid.innerHTML = '';
if (schema === null) {
grid.innerHTML = '<div class="empty"><i class="fa-solid fa-triangle-exclamation"></i>Blok <code>/* props */</code> bukan JSON yang valid</div>';
return;
}
if (!schema.length) {
grid.innerHTML = '<div class="empty"><i class="fa-solid fa-sliders"></i>Template ini tidak punya pengaturan tambahan.<br>Langsung lanjut ke Render, atau buka Mode lanjutan untuk mengedit kode.</div>';
return;
}
schema.forEach(item => {
const v = propValues[item.key];
const row = document.createElement('div');
row.className = 'prop';
const label = document.createElement('label');
label.textContent = item.label || item.key;
row.appendChild(label);
let input, out = null;
if (item.type === 'range') {
input = document.createElement('input');
input.type = 'range';
input.min = item.min; input.max = item.max; input.step = item.step || 'any';
input.value = v;
out = document.createElement('span');
out.className = 'val';
out.textContent = v;
} else if (item.type === 'checkbox') {
input = document.createElement('input');
input.type = 'checkbox';
input.checked = !!v;
} else if (item.type === 'color') {
input = document.createElement('input');
input.type = 'color';
input.value = /^#[0-9a-f]{6}$/i.test(v) ? v : '#ffffff';
} else if (item.type === 'number') {
input = document.createElement('input');
input.type = 'number';
input.className = 'field';
input.step = item.step || 'any';
input.value = v;
} else {
input = document.createElement('input');
input.type = 'text';
input.className = 'field';
input.maxLength = 200;
input.value = v ?? '';
}
input.addEventListener('input', () => {
let val;
if (item.type === 'checkbox') val = input.checked;
else if (item.type === 'range' || item.type === 'number') val = parseFloat(input.value);
else val = input.value;
propValues[item.key] = val;
if (out) out.textContent = val;
scheduleDraft();
});
row.appendChild(input);
if (out) row.appendChild(out);
grid.appendChild(row);
});
}
function syncProps(force = false) {
const schema = parseProps($('code').value);
const key = JSON.stringify(schema);
if (!force && key === schemaKey) return;
schemaKey = key;
if (schema === null) { renderPropsGrid(null); return; }
const next = {};
schema.forEach(item => {
next[item.key] = (item.key in propValues) ? propValues[item.key] : item.value;
});
propValues = next;
renderPropsGrid(schema);
}
$('resetProps').onclick = async () => {
const ok = await confirmBox('Kembalikan props?', 'Semua nilai props akan kembali ke default dari kode.', { icon: 'arrow-rotate-left' });
if (!ok) return;
propValues = {};
syncProps(true);
scheduleDraft();
toast('Props dikembalikan ke default', 'warn', 'arrow-rotate-left');
};
let codeTimer = null;
$('code').addEventListener('input', () => {
clearTimeout(codeTimer);
codeTimer = setTimeout(() => syncProps(), 350);
});
const HELPER_NAMES = ['TAU', 'clamp', 'lerp', 'prog', 'easeIn', 'easeOut', 'easeInOut', 'rnd', 'fitImage', 'wrapText'];
const NO_CAPTION = Object.freeze({ active: false, text: '', index: -1, start: 0, end: 0, p: 0, a: 0, words: Object.freeze([]), word: -1 });
function compile(code) {
const fn = new Function('ctx', 't', 'W', 'H', 'D', 'P', ...HELPER_NAMES, 'C', 'captions', '{\n' + code + '\n}');
let hv = null, hctx = null;
return function (ctx, t, W, H, D, P) {
if (!hv || hctx !== ctx) {
const h = window.makeHelpers ? window.makeHelpers(ctx) : {};
hv = HELPER_NAMES.map(n => h[n]);
hctx = ctx;
}
const C = window.captionAt ? window.captionAt(t) : NO_CAPTION;
const caps = window.getCaptions ? window.getCaptions() : [];
return fn(ctx, t, W, H, D, P, ...hv, C, caps);
};
}
function syncCanvas(d) {
if (cv.width !== d.W) cv.width = d.W;
if (cv.height !== d.H) cv.height = d.H;
}
$('play').onclick = () => {
cancelAnimationFrame(raf);
let fn;
try { fn = compile($('code').value); }
catch (e) { return toast('Error kompilasi: ' + e.message, 'error'); }
const start = performance.now();
const loop = now => {
const d = dims();
syncCanvas(d);
const t = ((now - start) / 1000) % d.D;
try {
ctx.setTransform(1, 0, 0, 1, 0, 0);
fn(ctx, t, d.W, d.H, d.D, { ...propValues });
} catch (e) {
toast('Runtime error: ' + e.message, 'error');
return;
}
raf = requestAnimationFrame(loop);
};
raf = requestAnimationFrame(loop);
toast('Preview berjalan', 'info', 'play');
};
let wakeLock = null;
let wakeWarned = false;
async function keepAwake(on) {
try {
if (on) {
if (!('wakeLock' in navigator)) {
if (!wakeWarned) {
wakeWarned = true;
toast('Layar tidak bisa dikunci menyala di sini (butuh localhost atau HTTPS). Jaga layar tetap menyala manual.', 'warn', 'mobile-screen');
}
return;
}
if (wakeLock) return;
wakeLock = await navigator.wakeLock.request('screen');
wakeLock.addEventListener('release', () => { wakeLock = null; });
} else if (wakeLock) {
const w = wakeLock;
wakeLock = null;
await w.release();
}
} catch { wakeLock = null; }
}
document.addEventListener('visibilitychange', () => {
if (document.visibilityState === 'visible' && busy) keepAwake(true);
});
function setRenderUI(on) {
setBusy(on);
$('stop').style.display = on ? '' : 'none';
$('renderWarn').hidden = !on;
$('render').classList.toggle('busy', on);
$('render').innerHTML = on
? '<i class="fa-solid fa-spinner"></i> Rendering'
: '<i class="fa-solid fa-clapperboard"></i> Render';
$('progress').classList.toggle('show', on);
}
function updateProgress(done, total) {
const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
$('bar').style.width = pct + '%';
$('ppct').textContent = pct + '%';
$('ptext').textContent = `Frame ${done} / ${total}`;
}
function applyRemoteRender(job) {
setRenderUI(true);
$('stop').style.display = 'none';
$('ptext').textContent = 'Render berjalan di server';
updateProgress(job.frames, job.total);
$('renderWarn').querySelector('span').textContent =
'Render sedang berjalan di server. Jangan tutup aplikasi ini hingga selesai.';
$('render').disabled = true;
$('play').disabled = true;
}
$('stop').onclick = () => { abortRender = true; };
window.addEventListener('beforeunload', e => {
if (busy) { e.preventDefault(); e.returnValue = ''; }
});
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function sendBatch(body, frames) {
let lastErr = null;
for (let attempt = 0; attempt < 3; attempt++) {
try {
const r = await fetch('/api/batch', {
method: 'POST',
headers: { 'Content-Type': 'application/octet-stream', 'X-Frames': String(frames) },
body,
});
if (r.ok) return;
const msg = await r.json().catch(() => ({}));
throw new Error(msg.error || 'batch gagal');
} catch (e) {
lastErr = e;
await sleep(800);
}
}
throw lastErr;
}
function markRender(d) {
try { localStorage.setItem(FLAG_KEY, JSON.stringify({ w: d.W, h: d.H, fps: d.fps, dur: d.D, at: Date.now() })); } catch {}
}
function clearRenderFlag() {
try { localStorage.removeItem(FLAG_KEY); } catch {}
}
function releaseCanvas(fn, d, props) {
try {
const scale = 480 / Math.max(d.W, d.H);
cv.width = Math.max(2, Math.round(d.W * scale / 2) * 2);
cv.height = Math.max(2, Math.round(d.H * scale / 2) * 2);
if (fn) {
ctx.setTransform(1, 0, 0, 1, 0, 0);
fn(ctx, 0, cv.width, cv.height, d.D, props || {});
}
} catch {}
}
$('render').onclick = async () => {
cancelAnimationFrame(raf);
let fn;
try { fn = compile($('code').value); }
catch (e) { return toast('Error kompilasi: ' + e.message, 'error'); }
const d = dims();
const total = Math.round(d.D * d.fps);
const props = { ...propValues };
syncCanvas(d);
stopPlayer();
saveDraft();
markRender(d);
setBusy(true);
abortRender = false;
setRenderUI(true);
keepAwake(true);
$('renderWarn').querySelector('span').textContent =
'Jangan tutup atau tinggalkan aplikasi ini saat render berlangsung. Layar dijaga tetap menyala bila didukung.';
$('ptext').textContent = 'Memulai encoder...';
$('ppct').textContent = '0%';
$('bar').style.width = '0%';
$('result').classList.remove('show');
let started = false, ok = false;
try {
const s = await fetch('/api/start', {
method: 'POST', headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({
width: d.W, height: d.H, fps: d.fps, duration: d.D,
quality: state.quality,
audio: audio ? { id: audio.id, name: audio.name, loop: audio.loop, volume: window.getMainVolume ? window.getMainVolume() : 1 } : null,
sfx: window.getSfxPayload ? window.getSfxPayload() : null,
})
});
const sd = await s.json();
if (!s.ok) throw new Error(sd.error || 'gagal memulai');
started = true;
const frameBytes = d.W * d.H * 4;
const perBatch = Math.max(1, Math.floor(BATCH_BYTES / frameBytes));
const batchBuf = new Uint8Array(frameBytes * perBatch);
let inBatch = 0, sent = 0;
const flush = async () => {
if (inBatch === 0) return;
const body = batchBuf.subarray(0, frameBytes * inBatch);
await sendBatch(body, inBatch);
sent += inBatch;
inBatch = 0;
updateProgress(sent, total);
};
for (let i = 0; i < total; i++) {
if (abortRender) throw new Error('Dihentikan pengguna');
ctx.setTransform(1, 0, 0, 1, 0, 0);
fn(ctx, i / d.fps, d.W, d.H, d.D, props);
const px = ctx.getImageData(0, 0, d.W, d.H).data;
batchBuf.set(px, inBatch * frameBytes);
inBatch++;
if (inBatch === perBatch) await flush();
}
await flush();
$('ptext').textContent = 'Menyelesaikan encoding...';
const res = await fetch('/api/finish', { method: 'POST' });
const data = await res.json();
if (!res.ok) throw new Error(data.error || 'FFmpeg gagal');
ok = true;
$('ptext').textContent = 'Selesai';
toast('Render selesai. Membuka galeri...', 'success', 'circle-check');
} catch (e) {
if (started) fetch('/api/abort', { method: 'POST' }).catch(() => {});
$('ptext').textContent = 'Gagal';
toast('Render gagal: ' + e.message.slice(-200), 'error');
} finally {
keepAwake(false);
clearRenderFlag();
setBusy(false);
setRenderUI(false);
releaseCanvas(fn, d, props);
refreshJobs();
if (ok) setTimeout(() => showTab('gallery'), 800);
}
};
async function loadConfig() {
try {
const c = await (await fetch('/api/config')).json();
defaultDest = c.defaultDest;
} catch {}
}
function fmtSize(b) {
return b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
}
function fmtDate(ms) {
return new Date(ms).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}
const thumbInner = name =>
`<img class="vid-thumb" loading="lazy" alt="" src="/api/thumb/${name}"><div class="vid-play"><i class="fa-solid fa-play"></i></div>`;
function stopPlayer() {
if (!activeVid) return;
const el = activeVid;
activeVid = null;
const media = el.querySelector('.vid-media');
if (!media) return;
const v = media.querySelector('video');
if (v) { try { v.pause(); } catch {} v.removeAttribute('src'); v.load(); }
media.classList.remove('playing');
media.innerHTML = thumbInner(el.dataset.name);
}
function playVideo(el) {
if (activeVid === el) return;
stopPlayer();
const media = el.querySelector('.vid-media');
media.classList.add('playing');
media.innerHTML = `<video controls autoplay playsinline preload="auto" src="/output/${el.dataset.name}"></video>`;
activeVid = el;
}
async function loadGallery() {
activeVid = null;
const box = $('galleryList');
box.innerHTML = '<div class="empty"><i class="fa-solid fa-spinner fa-spin"></i>Memuat...</div>';
try {
const list = await (await fetch('/api/videos')).json();
renderGallery(list);
} catch {
box.innerHTML = '<div class="empty"><i class="fa-solid fa-triangle-exclamation"></i>Gagal memuat galeri</div>';
}
}
function renderGallery(list) {
const box = $('galleryList');
box.innerHTML = '';
if (!list.length) {
box.innerHTML = '<div class="card empty"><i class="fa-regular fa-folder-open"></i>Belum ada video. Render dulu di tab Render.</div>';
return;
}
list.forEach(v => {
const el = document.createElement('div');
el.className = 'vid';
el.dataset.name = v.name;
el.innerHTML = `
<div class="vid-media">${thumbInner(v.name)}</div>
<div class="vid-info">
<div class="name"></div>
<div class="meta">${fmtSize(v.size)} · ${fmtDate(v.mtime)}</div>
</div>
<div class="vid-actions">
<a class="btn text" href="/output/${v.name}" download="${v.name}"><i class="fa-solid fa-download"></i> Unduh</a>
<button class="btn text" data-act="move" data-name="${v.name}"><i class="fa-solid fa-folder-open"></i> Pindah</button>
<button class="btn text danger-txt" data-act="del" data-name="${v.name}"><i class="fa-solid fa-trash"></i> Hapus</button>
</div>`;
el.querySelector('.name').textContent = v.name;
box.appendChild(el);
});
}
$('galleryList').addEventListener('error', e => {
if (e.target.classList && e.target.classList.contains('vid-thumb')) e.target.classList.add('missing');
}, true);
$('galleryList').addEventListener('click', async e => {
const media = e.target.closest('.vid-media');
if (media && !media.classList.contains('playing')) {
return playVideo(media.closest('.vid'));
}
const btn = e.target.closest('[data-act]');
if (!btn) return;
const name = btn.dataset.name;
if (activeVid && activeVid.dataset.name === name) stopPlayer();
if (btn.dataset.act === 'move') {
const dest = await confirmBox(
'Pindahkan video',
'Video akan disalin ke folder berikut lalu dihapus dari aplikasi. Folder harus berada di dalam ~/storage.',
{ icon: 'folder-open', okText: 'Pindahkan', okClass: 'primary',
input: { value: defaultDest, placeholder: 'Path folder tujuan' } }
);
if (!dest) return;
btn.disabled = true;
try {
const r = await fetch(`/api/videos/${encodeURIComponent(name)}/move`, {
method: 'POST', headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({ dest })
});
const data = await r.json();
if (!r.ok) throw new Error(data.error || 'gagal');
toast('Video dipindahkan ke ' + data.path, 'success', 'folder-open');
loadGallery();
} catch (err) {
toast('Gagal memindahkan: ' + err.message, 'error');
btn.disabled = false;
}
}
if (btn.dataset.act === 'del') {
const ok = await confirmBox('Hapus video?', `"${name}" akan dihapus permanen dari aplikasi.`,
{ icon: 'trash', kind: 'danger', okText: 'Hapus', okClass: 'danger' });
if (!ok) return;
try {
const r = await fetch(`/api/videos/${encodeURIComponent(name)}`, { method: 'DELETE' });
const data = await r.json();
if (!r.ok) throw new Error(data.error || 'gagal');
toast('Video dihapus', 'warn', 'trash');
loadGallery();
} catch (err) {
toast('Gagal menghapus: ' + err.message, 'error');
}
}
});
$('refreshGallery').onclick = loadGallery;
let docsText = '';
async function loadDocs() {
if (docsText) return;
try {
docsText = await (await fetch('/docs.md')).text();
$('docText').textContent = docsText;
} catch {
$('docText').textContent = 'Gagal memuat dokumentasi.';
}
}
$('copyDocs').onclick = async () => {
if (!docsText) await loadDocs();
try {
await navigator.clipboard.writeText(docsText);
} catch {
const ta = document.createElement('textarea');
ta.value = docsText; document.body.appendChild(ta); ta.select();
document.execCommand('copy'); ta.remove();
}
toast('Dokumentasi disalin', 'success', 'copy');
};
$('reset').onclick = async () => {
const ok = await confirmBox('Reset kode?', 'Kode saat ini akan diganti dengan template awal. Perubahanmu akan hilang.', { icon: 'rotate-left' });
if (!ok) return;
$('code').value = DEFAULT_CODE;
buildTplSelect();
propValues = {};
syncProps(true);
scheduleDraft();
toast('Kode dikembalikan ke template awal', 'warn', 'rotate-left');
};
function download(name, text) {
const blob = new Blob([text], { type: 'application/json' });
const a = document.createElement('a');
a.href = URL.createObjectURL(blob);
a.download = name;
a.click();
setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function currentSettings() {
return { size: state.size, ratio: state.ratio, fps: state.fps, dur: state.dur, quality: state.quality, props: { ...propValues } };
}
$('exportBtn').onclick = () => {
const payload = { app: 'code-video', version: 2, code: $('code').value, settings: currentSettings() };
const name = (($('saveName').value || 'komposisi').trim().replace(/[^\w\- ]+/g, '') || 'komposisi') + '.json';
download(name, JSON.stringify(payload, null, 2));
toast('File .json diunduh', 'success', 'file-export');
};
$('importBtn').onclick = () => $('importFile').click();
$('importFile').onchange = async e => {
const file = e.target.files[0];
e.target.value = '';
if (!file) return;
try {
const obj = JSON.parse(await file.text());
if (typeof obj.code !== 'string') throw new Error('format tidak valid');
loadComposition(obj);
showTab('editor');
toast('Komposisi diimpor', 'success', 'file-import');
} catch (err) {
toast('Gagal impor: ' + err.message, 'error');
}
};
function readStore() {
try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; }
catch { return []; }
}
function writeStore(list) {
try { localStorage.setItem(STORE_KEY, JSON.stringify(list)); return true; }
catch { return false; }
}
function loadComposition(obj) {
$('code').value = obj.code;
const s = obj.settings || {};
propValues = (s.props && typeof s.props === 'object') ? { ...s.props } : {};
if (s.size) setChip('size', String(s.size));
if (s.ratio) setChip('ratio', s.ratio);
if (s.fps) setChip('fps', String(s.fps));
if (s.quality) setChip('quality', s.quality);
if (s.dur) {
if (['3', '5', '10'].includes(String(s.dur))) setChip('dur', String(s.dur));
else {
setChip('dur', 'custom');
$('durInput').value = s.dur;
applyCustomDur(true);
}
}
$('tplSelect').value = '';
syncProps(true);
scheduleDraft();
}
function renderSaved() {
const list = readStore();
const box = $('savedList');
box.innerHTML = '';
if (!list.length) {
box.innerHTML = '<div class="empty"><i class="fa-regular fa-folder-open"></i>Belum ada komposisi tersimpan</div>';
return;
}
list.forEach((item, idx) => {
const st = item.settings || {};
const el = document.createElement('div');
el.className = 'saved-row';
el.innerHTML = `
<div class="txt">
<div class="name"></div>
<div class="meta">${st.size}p · ${st.ratio} · ${st.fps} fps · ${st.dur} dtk · ${QUALITY_LABEL[st.quality] || 'Medium'}</div>
</div>
<button class="icon-btn" data-act="load" title="Muat"><i class="fa-solid fa-folder-open"></i></button>
<button class="icon-btn" data-act="rename" title="Ubah nama"><i class="fa-solid fa-pen"></i></button>
<button class="icon-btn danger" data-act="del" title="Hapus"><i class="fa-solid fa-trash"></i></button>`;
el.querySelector('.name').textContent = item.name;
el.addEventListener('click', async e => {
const btn = e.target.closest('[data-act]');
if (!btn) return;
const act = btn.dataset.act;
if (act === 'load') {
loadComposition(item);
showTab('editor');
toast(`"${item.name}" dimuat`, 'success', 'folder-open');
} else if (act === 'rename') {
const n = await confirmBox('Ubah nama', 'Masukkan nama baru untuk komposisi ini.',
{ icon: 'pen', okText: 'Simpan', input: { value: item.name } });
if (!n) return;
const l = readStore(); l[idx].name = n.slice(0, 60);
writeStore(l); renderSaved();
toast('Nama diubah', 'success');
} else if (act === 'del') {
const ok = await confirmBox('Hapus komposisi?', `"${item.name}" akan dihapus permanen dari perangkat ini.`,
{ icon: 'trash', kind: 'danger', okText: 'Hapus', okClass: 'danger' });
if (!ok) return;
const l = readStore(); l.splice(idx, 1);
writeStore(l); renderSaved();
toast('Komposisi dihapus', 'warn', 'trash');
}
});
box.appendChild(el);
});
}
$('saveBtn').onclick = () => {
const name = $('saveName').value.trim().slice(0, 60);
if (!name) return toast('Isi nama komposisi dulu', 'warn', 'pen');
const entry = { name, code: $('code').value, settings: currentSettings(), savedAt: Date.now() };
const list = readStore();
const existing = list.findIndex(x => x.name.toLowerCase() === name.toLowerCase());
if (existing >= 0) list[existing] = entry; else list.unshift(entry);
if (!writeStore(list)) return toast('Penyimpanan penuh atau diblokir', 'error');
$('saveName').value = '';
renderSaved();
toast(existing >= 0 ? 'Komposisi diperbarui' : 'Komposisi disimpan', 'success', 'floppy-disk');
};
buildTplSelect();
const draft = readDraft();
if (draft) {
loadComposition({ code: draft.code, settings: draft.settings });
if (draft.code !== DEFAULT_CODE) toast('Draf kode terakhir dipulihkan', 'info', 'clock-rotate-left');
} else {
$('code').value = DEFAULT_CODE;
syncProps(true);
}
refreshInfo();
renderAudio();
loadConfig();
renderSaved();
if (localStorage.getItem(SYS_OPEN_KEY) === '1') {
$('sysBody').hidden = false;
$('sysChevron').classList.add('open');
}
try {
const flag = JSON.parse(localStorage.getItem(FLAG_KEY));
if (flag) {
localStorage.removeItem(FLAG_KEY);
setTimeout(() => toast(`Render ${flag.w}×${flag.h} sebelumnya terhenti tiba-tiba, kemungkinan tab kehabisan memori. Coba resolusi atau kualitas lebih rendah.`, 'warn', 'triangle-exclamation'), 600);
}
} catch {}
refreshJobs();
if ('serviceWorker' in navigator) {
window.addEventListener('load', () => {
navigator.serviceWorker.register('/sw.js').catch(() => {});
});
}
/* CodeVideo Native Runtime
 * Runs the user's actual JavaScript composition in the same Canvas 2D engine
 * used by the original web app. MediaRecorder captures that live canvas.
 */
(() => {
  'use strict';
  const nativeMode = !!window.AndroidVideo;
  if (!nativeMode) return;
  const $ = id => document.getElementById(id);
  let currentRecorder = null;
  let currentStream = null;
  let renderRaf = 0;
  let abort = false;
  let chunkQueue = Promise.resolve();
  let currentBlobParts = [];
  let currentObjectUrl = null;
  const DB_NAME = 'codevideo-native';
  const STORE = 'videos';

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function putVideo(record) {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(record);
      tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
    });
    db.close();
  }
  async function getVideos() {
    const db = await openDb();
    const rows = await new Promise((resolve, reject) => {
      const req = db.transaction(STORE).objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result || []); req.onerror = () => reject(req.error);
    });
    db.close(); return rows.sort((a,b) => b.createdAt-a.createdAt);
  }
  async function deleteVideo(id) {
    const db = await openDb();
    await new Promise((resolve,reject) => {
      const tx=db.transaction(STORE,'readwrite'); tx.objectStore(STORE).delete(id);
      tx.oncomplete=resolve; tx.onerror=()=>reject(tx.error);
    }); db.close();
  }
  function setProgress(done,total) {
    const pct=total?Math.min(100,Math.round(done/total*100)):0;
    $('bar').style.width=pct+'%'; $('ppct').textContent=pct+'%';
    $('ptext').textContent=`Frame ${done} / ${total} · ${pct}%`;
  }
  function setNativeBusy(on) {
    $('stop').style.display=on?'':'none'; $('renderWarn').hidden=!on;
    $('render').disabled=on; $('play').disabled=on;
    $('render').innerHTML=on?'<i class="fa-solid fa-spinner fa-spin"></i> Rendering':'<i class="fa-solid fa-clapperboard"></i> Render';
    $('progress').classList.toggle('show',on);
  }
  function chooseMime() {
    const types=['video/mp4;codecs=avc1.42E01E','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'];
    return types.find(t=>MediaRecorder.isTypeSupported(t)) || '';
  }
  function bytesToBase64(buffer) {
    const bytes=new Uint8Array(buffer); let binary='';
    const step=0x8000;
    for(let i=0;i<bytes.length;i+=step) binary+=String.fromCharCode(...bytes.subarray(i,Math.min(i+step,bytes.length)));
    return btoa(binary);
  }
  async function finishUi(blob,name,mime) {
    const id='v'+Date.now();
    await putVideo({id,name,mime,blob,createdAt:Date.now(),size:blob.size});
    if(currentObjectUrl) URL.revokeObjectURL(currentObjectUrl);
    currentObjectUrl=URL.createObjectURL(blob);
    $('vid').src=currentObjectUrl;
    $('dl').href=currentObjectUrl; $('dl').download=name;
    $('result').classList.add('show');
    $('ptext').textContent='Selesai · '+(blob.size/1048576).toFixed(1)+' MB';
    toast('Video hasil kode kamu berhasil dibuat dan disimpan.','success','circle-check');
    setTimeout(()=>showTab('gallery'),650);
  }
  async function renderFromCode() {
    if(currentRecorder && currentRecorder.state!=='inactive') return;
    cancelAnimationFrame(raf); if(typeof stopPlayer==='function') stopPlayer();
    let fn;
    try { fn=compile($('code').value); }
    catch(e){ return toast('Error kompilasi: '+e.message,'error'); }
    const d=dims();
    if(d.D<=0 || d.D>1800) return toast('Durasi harus antara 0 dan 1800 detik.','warn');
    const total=Math.max(1,Math.round(d.D*d.fps));
    const props={...propValues};
    syncCanvas(d);
    try { fn(ctx,0,d.W,d.H,d.D,props); }
    catch(e){ return toast('Runtime error pada frame awal: '+e.message,'error'); }
    if(!cv.captureStream || !window.MediaRecorder) return toast('Canvas capture / MediaRecorder tidak didukung WebView ini.','error');
    const mime=chooseMime();
    if(!mime) return toast('Encoder video tidak tersedia di Android WebView ini.','error');
    const ext=mime.includes('mp4')?'mp4':'webm';
    const name='CodeVideo_'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+ext;
    const stream=cv.captureStream(d.fps);
    currentStream=stream; currentBlobParts=[]; chunkQueue=Promise.resolve(); abort=false;
    try {
      const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:Math.max(1500000,Math.min(18000000,d.W*d.H*d.fps*0.09))});
      currentRecorder=rec;
      if(!window.AndroidVideo.beginVideo(name,mime)) throw new Error('Android gagal menyiapkan file video.');
      rec.ondataavailable=e=>{
        if(!e.data || !e.data.size) return;
        currentBlobParts.push(e.data);
        chunkQueue=chunkQueue.then(async()=>{
          const b64=bytesToBase64(await e.data.arrayBuffer());
          if(!window.AndroidVideo.appendVideoChunk(b64)) throw new Error('Gagal menulis potongan video ke penyimpanan.');
        });
      };
      rec.onerror=e=>{ abort=true; toast('Encoder error: '+(e.error?.message||'unknown'),'error'); };
      rec.start(1000);
      setNativeBusy(true); $('result').classList.remove('show');
      $('renderWarn').querySelector('span').textContent='Render real-time dari JavaScript Canvas. Jangan tutup aplikasi sampai selesai.';
      const started=performance.now(); let lastFrame=-1; setProgress(0,total);
      const tick=now=>{
        if(abort || rec.state==='inactive') return;
        const elapsed=(now-started)/1000;
        if(elapsed>=d.D){
          try{fn(ctx,d.D,d.W,d.H,d.D,props);}catch{}
          rec.stop(); return;
        }
        const frame=Math.min(total-1,Math.floor(elapsed*d.fps));
        if(frame!==lastFrame){
          lastFrame=frame;
          try{
            ctx.setTransform(1,0,0,1,0,0);
            fn(ctx,frame/d.fps,d.W,d.H,d.D,props);
            setProgress(frame+1,total);
          }catch(e){abort=true; rec.stop(); toast('Runtime error pada frame '+frame+': '+e.message,'error'); return;}
        }
        renderRaf=requestAnimationFrame(tick);
      };
      renderRaf=requestAnimationFrame(tick);
      rec.onstop=async()=>{
        cancelAnimationFrame(renderRaf);
        try {
          await chunkQueue;
          if(abort) throw new Error('Render dihentikan atau gagal.');
          if(!window.AndroidVideo.finishVideo()) throw new Error('Android gagal menyelesaikan file video.');
          const blob=new Blob(currentBlobParts,{type:mime});
          await finishUi(blob,name,mime);
        } catch(e) {
          window.AndroidVideo.cancelVideo();
          toast('Render gagal: '+e.message,'error');
          $('ptext').textContent='Render gagal';
        } finally {
          stream.getTracks().forEach(t=>t.stop()); currentStream=null; currentRecorder=null;
          setNativeBusy(false);
        }
      };
      toast('Render dimulai dari kode JavaScript kamu.','info','clapperboard');
    } catch(e) {
      stream.getTracks().forEach(t=>t.stop()); currentStream=null; currentRecorder=null;
      window.AndroidVideo.cancelVideo(); setNativeBusy(false);
      toast('Tidak dapat memulai render: '+e.message,'error');
    }
  }
  $('render').onclick=renderFromCode;
  $('stop').onclick=()=>{abort=true;cancelAnimationFrame(renderRaf);if(currentRecorder&&currentRecorder.state!=='inactive')currentRecorder.stop();};

  // Native gallery backed by IndexedDB. Videos also appear in Movies/CodeVideo.
  loadGallery=async function(){
    const box=$('galleryList'); box.innerHTML='<div class="empty">Memuat video...</div>';
    try{
      const rows=await getVideos(); box.innerHTML='';
      if(!rows.length){box.innerHTML='<div class="card empty"><i class="fa-regular fa-folder-open"></i>Belum ada video. Render komposisi terlebih dahulu.</div>';return;}
      rows.forEach(row=>{
        const url=URL.createObjectURL(row.blob);
        const el=document.createElement('div');el.className='vid';
        el.innerHTML=`<div class="vid-media playing"><video controls playsinline preload="metadata" src="${url}"></video></div><div class="vid-info"><div class="name"></div><div class="meta">${(row.size/1048576).toFixed(1)} MB · ${new Date(row.createdAt).toLocaleString('id-ID')}</div></div><div class="vid-actions"><a class="btn text" href="${url}" download="${row.name}"><i class="fa-solid fa-download"></i> Unduh</a><button class="btn text danger-txt" data-delete="${row.id}"><i class="fa-solid fa-trash"></i> Hapus</button></div>`;
        el.querySelector('.name').textContent=row.name;box.appendChild(el);
      });
    }catch(e){box.innerHTML='<div class="empty">Galeri gagal dibuka: '+e.message+'</div>';}
  };
  $('refreshGallery').onclick=loadGallery;
  $('galleryList').addEventListener('click',async e=>{
    const b=e.target.closest('[data-delete]');if(!b)return;
    await deleteVideo(b.dataset.delete);loadGallery();toast('Video dihapus dari galeri aplikasi.','warn','trash');
  });
  loadDocs=async function(){
    if(window.AndroidVideo.readAssetText){
      try{docsText=window.AndroidVideo.readAssetText('site/docs.md');$('docText').textContent=docsText;return;}catch{}
    }
    $('docText').textContent='Dokumentasi tersedia pada file docs.md di source project.';
  };
  // Hide server-only controls that cannot run without the Node/FFmpeg server.
  const sys=document.querySelector('.sys-card'); if(sys) sys.style.display='none';
  const audioCard=[...document.querySelectorAll('.card')].find(c=>c.textContent.includes('Audio')&&c.querySelector('#audioFile'));
  if(audioCard){const note=document.createElement('p');note.className='note';note.textContent='Audio track dan 532 sound effects memerlukan backend FFmpeg dari edisi server. Render video JavaScript Canvas tetap berjalan langsung di perangkat.';audioCard.appendChild(note);}
})();
