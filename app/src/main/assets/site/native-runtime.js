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
