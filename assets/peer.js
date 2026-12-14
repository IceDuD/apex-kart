// GitHub Pages transport. Load the signalling library only for multiplayer.
(() => {
  'use strict';
  const t = window.kartT;
  const prefix = 'apex-kart-icedud-v1-';
  const random = () => crypto.getRandomValues(new Uint32Array(1))[0];
  const code = () => String(100000 + random() % 900000);
  const sources = [
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js',
    'https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js'
  ];
  const unavailable = () => t('无法连接联机服务，请换个网络重试。','Could not reach matchmaking. Try a different network.');
  const lost = () => t('直连未能建立，请核对房间号，或换个网络再试。','Could not connect. Check the room code or try a different network.');
  let downloading;
  async function loadPeer() {
    if (window.Peer) return window.Peer;
    for (const url of sources) {
      await new Promise(resolve => {
        const tag = document.createElement('script');
        const done = () => {
          clearTimeout(timer);
          tag.remove();
          resolve();
        };
        const timer = setTimeout(done, 6800);
        tag.onload = tag.onerror = done;
        tag.src = url;
        tag.referrerPolicy = 'no-referrer';
        document.head.appendChild(tag);
      });
      if (window.Peer) return window.Peer;
    }
    throw Error('Missing PeerJS');
  }
  function unpack(data) {
    if (typeof data !== 'string' || data.length > 12000) return null;
    try { return JSON.parse(data) } catch { return null }
  }
  function validState(s) {
    const number = v => Number.isFinite(v) && Math.abs(v) < 1e7;
    return s && number(s.time) && Array.isArray(s.cars) && s.cars.length === 2 &&
      s.cars.every(c => c && ['x','z','vx','vz','yaw','angle','roll','progress','offset','drift',
        'charge','boost','lap','impact','hitX','hitZ','steer','stuck','startTime'].every(k => number(c[k])) &&
        (c.finish === null || number(c.finish)) &&
        ['lapTimes','invalidLaps','splits'].every(k => Array.isArray(c[k]) && c[k].length <= 12 && c[k].every(number)));
  }

  class KartPeer {
    readyState = 0;
    constructor() {
      queueMicrotask(() => {
        if (this.readyState !== 0) return;
        this.readyState = 1;
        this.onopen?.();
      });
    }
    dispatch(msg) {
      if (this.readyState === 1) this.onmessage?.({data:JSON.stringify(msg)});
    }
    fail(message) {
      this.dispatch({type:'error',message});
      this.close();
    }
    async init(msg) {
      if (!window.RTCPeerConnection) return this.fail(t('此浏览器不支持 WebRTC，请换用 Chrome 或 Edge。','This browser needs WebRTC. Try Chrome or Edge.'));
      this.host = msg.type === 'create';
      this.room = this.host ? code() : msg.code;
      this.track = msg.track;
      try {
        downloading ||= loadPeer().finally(() => { downloading = null });
        const Peer = await downloading;
        if (this.readyState === 1) this.register(Peer, 0);
      } catch { this.fail(unavailable()) }
    }
    register(Peer, attempt) {
      const id = prefix + (this.host ? this.room : 'driver-' + random().toString(36) + random().toString(36));
      const peer = this.peer = new Peer(id, {debug:0,secure:true});
      peer.on('open', () => {
        if (peer !== this.peer || this.registered) return;
        this.registered = true;
        if (this.host) this.dispatch({type:'room',code:this.room,index:0,track:this.track});
        else this.listen(peer.connect(prefix + this.room, {serialization:'raw',reliable:true}));
      });
      peer.on('connection', channel => {
        if (this.host && !this.channel && peer === this.peer) this.listen(channel);
        else {
          channel.on('error', () => {});
          channel.on('open', () => {
            channel.send(JSON.stringify({type:'full'}));
            setTimeout(() => channel.close(),300);
          });
        }
      });
      peer.on('error', e => {
        if (peer !== this.peer || this.connected) return;
        if (e.type === 'unavailable-id' && this.host && attempt < 3 && !this.registered) {
          this.peer = null;
          peer.destroy();
          this.room = code();
          return this.register(Peer,attempt+1);
        }
        if (this.host && e.type === 'peer-unavailable') return;
        this.fail(e.type === 'peer-unavailable' ? t('找不到房间，请核对六位房间号。','Room not found. Check the six-digit code.') : unavailable());
      });
      peer.on('disconnected', () => {
        if (peer === this.peer && this.registered && !this.connected) this.fail(unavailable());
      });
    }
    listen(channel) {
      if (!channel) return this.fail(lost());
      this.channel = channel;
      const ended = () => {
        if (this.channel !== channel) return;
        clearTimeout(this.pending);
        this.channel = null;
        if (this.connected) this.dispatch({type:'left'});
        else if (!this.host) this.fail(lost());
      };
      this.pending = setTimeout(() => { ended(); channel.close() },15000);
      channel.on('close', ended);
      channel.on('error', ended);
      channel.on('data', data => {
        if (this.channel !== channel) return;
        const msg = unpack(data);
        if (!msg) return;
        if (this.host) return this.match?.receive(1,msg);
        if (msg.type === 'full') return this.fail(t('房间已满，请加入其他房间。','Room full. Try another room.'));
        if (msg.type === 'room' && msg.code === this.room && [0,1,2,3].includes(msg.track) && !this.joined) {
          this.joined = true;
          this.track = msg.track;
          return this.dispatch({type:'room',index:1,code:this.room,track:this.track});
        }
        if (!this.joined) return;
        if (msg.type === 'ready' && Array.isArray(msg.ready) && msg.ready.length === 2)
          this.dispatch({type:'ready',ready:msg.ready.map(Boolean)});
        if (['start','state','end'].includes(msg.type) && validState(msg.state)) {
          if (!this.started && msg.type !== 'start') return;
          if (msg.type === 'start') { this.started = true; clearTimeout(this.pending) }
          if (msg.type === 'end') this.started = false;
          this.dispatch({type:msg.type,track:this.track,state:msg.state});
        }
      });
      channel.on('open', () => {
        if (this.channel !== channel) return channel.close();
        this.connected = true;
        if (!this.host) return;
        clearTimeout(this.pending);
        this.transmit({type:'room',index:1,code:this.room,track:this.track});
        if (this.readyState !== 1) return;
        this.match = new KartMatch(this.track, msg => {
          this.transmit(msg);
          this.dispatch(msg);
        });
        this.match.start();
      });
    }
    transmit(msg) {
      const channel = this.channel;
      if (!channel?.open) return;
      // Don't let stale position packets queue up behind a slow connection.
      if (msg.type === 'state' && channel.dataChannel?.bufferedAmount > 65536) return;
      try { channel.send(JSON.stringify(msg)) } catch { this.fail(lost()) }
    }
    send(str) {
      const msg = unpack(str);
      if (!msg || this.readyState !== 1) return;
      if (msg.type === 'create' || msg.type === 'join') return this.init(msg);
      if (this.host) this.match?.receive(0,msg);
      else this.transmit(msg);
    }
    close() {
      this.readyState = 3;
      clearTimeout(this.pending);
      this.match?.stop();
      const peer = this.peer;
      this.channel = this.peer = this.match = null;
      peer?.destroy();
    }
  }
  window.KartPeer = KartPeer;
})();
