'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=new vm.Script(fs.readFileSync(require.resolve('../assets/review.js'),'utf8'));

function encoder(accept=()=>true) {
  const track=()=>({readyState:'live',stop(){this.readyState='ended';}});
  const video=track(),sound=track(),audio={getAudioTracks:()=>[sound]};
  const stream={getVideoTracks:()=>[video],addTrack(t){assert.equal(t,sound);}};
  class Canvas { captureStream(){return stream;} }
  let recording;
  class Recorder {
    static isTypeSupported=accept;
    constructor(input,{mimeType}) {
      assert.equal(input,stream);
      this.mimeType=mimeType;
      recording=this;
    }
    start(){this.state='recording';}
    stop(){
      this.state='inactive';
      this.ondataavailable?.({data:new Blob(['clip'],{type:this.mimeType})});
      this.onstop?.();
    }
  }
  const env={HTMLCanvasElement:Canvas,MediaRecorder:Recorder,Blob,DOMException,setTimeout,clearTimeout};
  env.window=env;
  source.runInNewContext(env);
  return {
    film:env.KartFilm,canvas:new Canvas(),audio,
    recorder:()=>recording,
    released(){assert.equal(video.readyState,'ended');assert.equal(sound.readyState,'ended');}
  };
}

test('export uses MP4 when supported, falls back to WebM and finalizes only once',async()=>{
  await Promise.all(['video/mp4','video/webm'].map(async type=>{
    const e=encoder(mime=>mime.startsWith(type) || mime.startsWith('video/webm'));
    assert.equal(e.film.supported(),true);
    const session=e.film.start(e.canvas,e.audio);
    const done=session.finish();
    assert.equal(done,session.finish());
    const file=await done;
    assert.equal(file.type,type);
    assert.equal(await file.text(),'clip');
    e.released();
  }));
});

test('cancel during finalization releases both tracks without triggering a recording error',async()=>{
  const e=encoder();
  const session=e.film.start(e.canvas,e.audio,assert.fail);
  const done=session.finish();
  session.cancel();
  session.cancel();
  await assert.rejects(done,{name:'AbortError'});
  e.released();
});

test('unsupported formats and encoder errors release captured tracks',()=>{
  const unavailable=encoder(()=>false);
  assert.equal(unavailable.film.supported(),false);
  assert.throws(()=>unavailable.film.start(unavailable.canvas,unavailable.audio),/No supported/);
  unavailable.released();
  const e=encoder(),errors=[];
  const session=e.film.start(e.canvas,e.audio,err=>errors.push(err.message));
  e.recorder().onerror({error:new Error('lost encoder')});
  session.cancel();
  assert.deepEqual(errors,['lost encoder']);
  e.released();
});
