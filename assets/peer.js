// GitHub Pages transport. Load the signalling library only for multiplayer.
(() => {
  'use strict';
  const t = window.kartT;
  // Only match peers using the same driving rules.
  const prefix = 'apex-kart-icedud-'+globalThis.Sim.rules+'-';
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
  // Only opt into the unordered channel if both ends use the same layout.
  // Older releases keep exchanging ordered JSON, which carries named fields.
  const frameVersion = 4;
  const physics = ['x','z','vx','vz','yaw','angle','roll','progress','offset','drift',
    'charge','boost','lap','impact','hitX','hitZ','steer','stuck','startTime','recovery'];
  const frameFields = [...physics,'gold','phased'];
  const switches = ['invalid','gas','brake','boostHeld','resetHeld'];
  const draftFlag = 1 << switches.length, slipFlag = draftFlag << 1, lockFlag = slipFlag << 1;
  const records = [['lapTimes',3],['invalidLaps',3],['splits',9]];
  const validAck = a => Array.isArray(a) && a.length === 2 && a.every(n => Number.isSafeInteger(n) && n >= 0);
  function validState(s, layout) {
    const number = v => Number.isFinite(v) && Math.abs(v) < 1e7;
    return s?.mode === 'online' && number(s.time) && Array.isArray(s.cars) && s.cars.length === 2 &&
      s.cars.every(c => c && physics.every(k => number(c[k])) &&
        (layout < 2 ? c.gold === undefined && c.phased === undefined :
          number(c.gold) && c.gold >= 0 && c.gold <= c.boost &&
          number(c.phased) && c.phased >= 0 && c.phased <= globalThis.Sim.phaseDuration) &&
        (layout < 3 ? c.draft === undefined && c.slip === undefined && c.draftLock === undefined :
          number(c.draft) && c.draft >= 0 && c.draft <= globalThis.Sim.draftDuration &&
          number(c.slip) && c.slip >= 0 && c.slip <= globalThis.Sim.slipDuration &&
          number(c.draftLock) && c.draftLock >= 0 && c.draftLock <= globalThis.Sim.draftCooldown &&
          (c.draft > 0) + (c.slip > 0) + (c.draftLock > 0) <= 1) &&
        switches.every(k => typeof c[k] === 'boolean') &&
        (c.finish === null || (number(c.finish) && c.finish >= 0)) &&
        records.every(([k,max]) => Array.isArray(c[k]) && c[k].length <= max && c[k].every(number)));
  }

  // A four-word header, then both karts with their finish, switch mask and
  // record lengths. Each independent snapshot preserves exact JS doubles.
  // The three wake timers are mutually exclusive. Only an active kart uses
  // another word, so the usual two-car packet keeps its original size.
  const minFrameBytes = 8 * (4 + 2 * (frameFields.length + 2 + records.length));
  const maxFrameBytes = minFrameBytes + 16 * (1 + records.reduce((n,[,limit]) => n+limit,0));
  function encodeFrame(round, {state,ack}) {
    const values = [round, state.time, ...ack];
    for (const car of state.cars) {
      for (const key of frameFields) values.push(car[key]);
      let mask = switches.reduce((bits,k,i) => bits | (+car[k] << i),0);
      if (car.draft !== 0) mask |= draftFlag;
      if (car.slip !== 0) mask |= slipFlag;
      if (car.draftLock !== 0) mask |= lockFlag;
      values.push(car.finish ?? -1, mask);
      if (mask & draftFlag) values.push(car.draft);
      else if (mask & slipFlag) values.push(car.slip);
      else if (mask & lockFlag) values.push(car.draftLock);
      for (const [key] of records) values.push(car[key].length,...car[key]);
    }
    const data = new DataView(new ArrayBuffer(values.length*8));
    values.forEach((v,i) => data.setFloat64(i*8,v));
    return data.buffer;
  }
  function decodeFrame(buffer) {
    if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < minFrameBytes || buffer.byteLength > maxFrameBytes || buffer.byteLength % 8) return;
    const data = new DataView(buffer);
    let pos = 0;
    const read = () => pos < data.byteLength ? data.getFloat64((pos+=8)-8) : NaN;
    const round = read(), time = read(), ack = [read(),read()], cars = [];
    for (let i=0; i<2; i++) {
      const car = {};
      for (const key of frameFields) car[key] = read();
      const finish = read(), mask = read();
      if (!Number.isInteger(mask) || mask < 0 || mask >= (lockFlag << 1)) return;
      const timer = mask & (draftFlag | slipFlag | lockFlag);
      if (timer && (timer & (timer - 1))) return; // Multiple active timers.
      car.finish = finish === -1 ? null : finish;
      switches.forEach((k,j) => car[k] = !!(mask & (1 << j)));
      car.draft = mask & draftFlag ? read() : 0;
      car.slip = mask & slipFlag ? read() : 0;
      car.draftLock = mask & lockFlag ? read() : 0;
      for (const [key,max] of records) {
        const length = read();
        if (!Number.isInteger(length) || length < 0 || length > max) return;
        car[key] = Array.from({length},read);
      }
      cars.push(car);
    }
    if (pos === data.byteLength && validAck(ack)) return {round,ack,state:{mode:'online',time,cars}};
  }

  class KartPeer {
    readyState = 0;
    round = 0;
    fastUntil = 0;
    constructor() {
      queueMicrotask(() => {
        if (this.readyState !== 0) return;
        this.readyState = 1;
        this.onopen?.();
      });
    }
    dispatch(msg) {
      if (this.layout < 3 && msg.state) for (const car of msg.state.cars) car.draftLock = 0;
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
    // Both ends opt in over the original ordered connection. The separate
    // stream only carries replaceable host snapshots, never inputs or results.
    openFrames(channel) {
      let fast;
      try {
        fast = channel.peerConnection?.createDataChannel('kart-frames-v' + frameVersion,
          {id:23,negotiated:true,ordered:false,maxRetransmits:0});
        if (!fast) return false;
        fast.binaryType = 'arraybuffer';
      } catch { return false }
      this.fast = fast;
      fast.onclose = fast.onerror = () => {
        if (fast === this.fast) this.closeFrames();
      };
      if (!this.host) {
        fast.onopen = () => this.confirmFrames();
        fast.onmessage = e => {
          if (this.fast !== fast || !this.started) return;
          const frame = decodeFrame(e.data);
          if (frame && this.snapshot(frame) && performance.now() - this.lastConfirmation >= 180)
            this.confirmFrames();
        };
      }
      return true;
    }
    closeFrames() {
      const fast = this.fast;
      this.fast = null;
      this.fastUntil = 0;
      fast?.close();
    }
    confirmFrames() {
      if (!this.started || this.fast?.readyState !== 'open') return;
      this.lastConfirmation = performance.now();
      this.transmit({type:'frames',round:this.round,version:frameVersion});
    }
    snapshot({round=0,state,ack}) {
      if (!this.started || round !== this.round || !validState(state,this.layout) ||
          state.time <= this.latest || (ack !== undefined && !validAck(ack))) return false;
      this.latest = state.time;
      this.dispatch({type:'state',track:this.track,state,ack});
      return true;
    }
    listen(channel) {
      if (!channel) return this.fail(lost());
      this.channel = channel;
      const ended = () => {
        if (this.channel !== channel) return;
        clearTimeout(this.pending);
        this.closeFrames();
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
        if (this.host) {
          // A short lease also handles a stream that stays open but stops
          // delivering. No confirmations means automatic reliable fallback.
          if (msg.type === 'frames' && this.fast && msg.version === frameVersion && msg.round === this.round)
            this.fastUntil = performance.now() + 650;
          if (msg.type === 'input' || msg.type === 'rematch' || msg.type === 'trackOptions')
            this.match?.receive(1,msg);
          return;
        }
        if (msg.type === 'full') return this.fail(t('房间已满，请加入其他房间。','Room full. Try another room.'));
        if (msg.type === 'room' && msg.code === this.room && [0,1,2,3].includes(msg.track) && !this.joined) {
          this.joined = true;
          this.track = msg.track;
          if (msg.frames === frameVersion) this.openFrames(channel);
          return this.dispatch({type:'room',index:1,code:this.room,track:this.track});
        }
        if (!this.joined) return;
        if (msg.type === 'ready' && !this.started && Array.isArray(msg.ready) && msg.ready.length === 2) {
          const track = msg.track ?? this.track;
          if (![0,1,2,3].includes(track) || msg.ready.some(v => typeof v !== 'boolean')) return;
          return this.dispatch({type:'ready',ready:msg.ready,track,revision:msg.revision});
        }
        if (msg.type === 'state') return this.snapshot(msg);
        if (msg.type === 'start' || msg.type === 'end') {
          const first = msg.state?.cars?.[0];
          // Bind the named JSON layout once per race so a dropped field in a
          // later packet cannot silently downgrade the timing rules.
          const layout = msg.type === 'start' ?
            (first?.phased === undefined ? 1 : first.draft === undefined ? 2 : 3) : this.layout;
          if (!validState(msg.state,layout)) return;
          if (msg.type === 'start') {
            if (this.started || (msg.round !== undefined &&
                (!Number.isSafeInteger(msg.round) || msg.round <= this.round))) return;
            // The map belongs to the round, not the invitation. Old hosts
            // can omit this field, in which case the room track still wins.
            const track = msg.track ?? this.track;
            if (![0,1,2,3].includes(track)) return;
            this.track = track;
            this.round = msg.round ?? 0;
            this.layout = layout;
            this.started = true;
            this.latest = msg.state.time;
            clearTimeout(this.pending);
            this.confirmFrames();
          } else {
            if (!this.started || (msg.round ?? 0) !== this.round) return;
            this.started = false;
          }
          this.dispatch({type:msg.type,track:this.track,state:msg.state,revision:msg.revision});
        }
      });
      channel.on('open', () => {
        if (this.channel !== channel) return channel.close();
        this.connected = true;
        if (!this.host) return;
        clearTimeout(this.pending);
        const frames = this.openFrames(channel) ? frameVersion : 0;
        this.transmit({type:'room',index:1,code:this.room,track:this.track,frames});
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
      if (msg.type === 'start') { this.track = msg.track; this.round++; this.fastUntil = 0 }
      if (msg.type === 'state') {
        const fast = this.fast;
        if (fast?.readyState === 'open' && performance.now() < this.fastUntil && validAck(msg.ack)) {
          if (fast.bufferedAmount > 1024) return;
          try { fast.send(encodeFrame(this.round,msg)); return }
          catch { this.closeFrames() }
        }
        if (channel.dataChannel?.bufferedAmount > 3072) return;
      }
      if (msg.state) msg = {...msg,round:this.round};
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
      this.closeFrames();
      this.match?.stop();
      const peer = this.peer;
      this.channel = this.peer = this.match = null;
      peer?.destroy();
    }
  }
  window.KartPeer = KartPeer;
})();
