// Capture the WebGL canvas only. Callers supply a disposable stream of game audio.
(() => {
  'use strict';

  function formats(audio) {
    // Favor AVC/AAC for sharing, then allow native MP4 or WebM encoders.
    const types=[
      audio?'video/mp4;codecs=avc1,mp4a.40.2':'video/mp4;codecs=avc1',
      'video/mp4',
      audio?'video/webm;codecs=vp8,opus':'video/webm;codecs=vp8',
      'video/webm'
    ];
    return types.filter(type=>!MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(type));
  }

  function supported() {
    return !!(window.HTMLCanvasElement?.prototype.captureStream && window.MediaRecorder &&
      (formats(true).length || formats(false).length));
  }

  // The first hardware encoder startup can outlast a short highlight and
  // leave an audio-only file. Prime it once with a blank, silent canvas.
  let ready;
  function prepare() {
    return ready ??= new Promise(resolve=>{
      let encoder,stream,paint,timer;
      function release() {
        clearInterval(paint);
        clearTimeout(timer);
        if (encoder) {
          encoder.onstart=encoder.onerror=null;
          try { if (encoder.state!=='inactive') encoder.stop(); } catch {}
        }
        stream?.getTracks().forEach(track=>track.stop());
        resolve();
      }
      try {
        const blank=document.createElement('canvas');
        blank.width=320;
        blank.height=180;
        const brush=blank.getContext('2d');
        stream=blank.captureStream(10);
        encoder=new MediaRecorder(stream,{mimeType:formats(false)[0]});
        encoder.onstart=encoder.onerror=release;
        timer=setTimeout(release,8000);
        encoder.start();
        const redraw=()=>brush.fillRect(0,0,320,180);
        redraw();
        paint=setInterval(redraw,100);
      } catch { release(); }
    });
  }

  function start(canvas,audio=null,onError=()=>{}) {
    let stream,recorder,video,timer,pending,resolve,reject,closed=false;
    const chunks=[];

    function cleanup() {
      closed=true;
      clearTimeout(timer);
      if (recorder) {
        recorder.onstop=recorder.onerror=recorder.ondataavailable=null;
        if (recorder.state!=='inactive') {
          try { recorder.stop(); } catch {}
        }
      }
      if (video) { video.onended=null; video.stop(); }
      if (audio) {
        for (const track of audio.getAudioTracks()) track.stop();
        window.KartSound?.releaseCapture?.(audio);
      }
      chunks.length=0;
    }
    function abort(error) {
      if (closed) return;
      cleanup();
      if (pending) reject(error || new DOMException('Recording cancelled','AbortError'));
      else if (error) onError(error);
    }

    try {
      stream=canvas.captureStream(30);
      video=stream.getVideoTracks()[0];
      if (!video) throw new Error('Canvas capture unavailable');
      const mix=audio?.getAudioTracks().find(track=>track.readyState==='live');
      if (mix) stream.addTrack(mix);
      const videoBitsPerSecond=Math.max(2500000,Math.min(9000000,canvas.width*canvas.height*4));
      let failure;
      for (const mimeType of formats(!!mix)) {
        try {
          const next=new MediaRecorder(stream,{mimeType,videoBitsPerSecond,audioBitsPerSecond:128000});
          // A single final blob lets WebM encoders write the duration and seek index.
          next.start();
          recorder=next;
          break;
        } catch (error) { failure=error; }
      }
      if (!recorder) throw failure || new Error('No supported video encoder');
    } catch (error) {
      cleanup();
      throw error;
    }

    video.onended=()=>abort(new Error('Canvas stream ended'));
    recorder.onerror=e=>abort(e.error || new Error('Encoding failed'));
    recorder.ondataavailable=e=>{if (e.data?.size) chunks.push(e.data);};
    recorder.onstop=()=>{
      if (!pending || !chunks.length) return abort(new Error('Video recording interrupted'));
      const type=(chunks[0].type || recorder.mimeType).split(';')[0];
      const blob=new Blob(chunks,{type});
      cleanup();
      resolve(blob);
    };

    function finish() {
      if (pending) return pending;
      if (closed) return Promise.reject(new Error('Recording already ended'));
      pending=new Promise((yes,no)=>{resolve=yes;reject=no;});
      // The final WebGL draw reaches captureStream after the current animation frame.
      timer=setTimeout(()=>{
        timer=setTimeout(()=>abort(new Error('Video encoder timeout')),15000);
        try { recorder.stop(); } catch (error) { abort(error); }
      },65);
      return pending;
    }
    return {finish,cancel:()=>abort()};
  }

  window.KartFilm={supported,prepare,start};
})();
