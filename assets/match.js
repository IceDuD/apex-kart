// Shared WebRTC/LAN race clock. The transport assigns seats, never the clients.
(() => {
  'use strict';
  const DT = 1 / 60;
  const INPUT_TIMEOUT = 650;
  const neutral = () => ({
    gas:false, brake:false, steer:0, drift:false, boost:false, reset:false, boostPresses:0
  });
  const seat = now => ({
    input:neutral(), last:now, presses:0, resetTap:false, window:now, count:0, seq:0
  });
  const copy = typeof structuredClone === 'function'
    ? state => structuredClone(state)
    : state => JSON.parse(JSON.stringify(state));

  class KartMatch {
    #sim; #emit; #players; #state; #ready;
    #phase = 'waiting';
    #timer = null;
    #stamp = 0;
    #elapsed = 0;
    #ticks = 0;
    #trackOptions = [false, false];
    #revision = 0;

    constructor(trackId, emit) {
      if (typeof emit !== 'function') throw new TypeError('Missing match broadcaster');
      this.#sim = globalThis.Sim.forTrack(Number.isInteger(trackId) ? trackId : 0);
      this.#emit = emit;
    }

    start() {
      if (this.#phase === 'waiting') this.#begin();
    }

    #begin() {
      const now = performance.now();
      const state = this.#state = this.#sim.create('online');
      this.#players = [seat(now), seat(now)];
      this.#ready = [false, false];
      this.#stamp = now;
      this.#elapsed = this.#ticks = 0;
      this.#phase = 'race';
      this.#timer = setInterval(() => {
        if (this.#phase === 'race' && this.#state === state) this.#advance(performance.now());
      }, 8);
      this.#emit({type:'start', track:this.#sim.id, state:copy(state)});
    }

    receive(index, msg) {
      if ((index !== 0 && index !== 1) || !msg || typeof msg !== 'object') return;
      if (this.#phase === 'race' && msg.type === 'trackOptions') {
        // Older clients always rematch on the original track. Only enable
        // changes if both drivers can display and confirm the new choice.
        this.#trackOptions[index] = true;
        return;
      }
      if (this.#phase === 'end') {
        if (this.#revision && msg.revision !== this.#revision) return;
        if (msg.type === 'nextTrack') {
          if (index !== 0 || !this.#revision || ![0,1,2,3].includes(msg.track) ||
              msg.track === this.#sim.id) return;
          this.#sim = globalThis.Sim.forTrack(msg.track);
          // A late ready for the previous selection must not start a race.
          this.#revision++;
          this.#ready.fill(false);
        } else if (msg.type === 'rematch') {
          const ready = !this.#revision || msg.ready !== false;
          if (this.#ready[index] === ready) return;
          this.#ready[index] = ready;
        } else return;
        this.#emit({type:'ready',ready:this.#ready.slice(),track:this.#sim.id,revision:this.#revision});
        if (this.#phase === 'end' && this.#ready.every(Boolean)) this.#begin();
        return;
      }
      if (this.#phase !== 'race' || msg.type !== 'input') return;
      const i = msg.input;
      if (!i || typeof i !== 'object' || Array.isArray(i)) return;
      const p = this.#players[index], now = performance.now();
      if (now - p.window >= 1000) { p.window = now; p.count = 0; }
      if (++p.count > 320) return;
      if (Number.isSafeInteger(msg.seq) && msg.seq > 0) {
        if (msg.seq <= p.seq) return;
        p.seq = msg.seq;
      }
      if (now - p.last > INPUT_TIMEOUT) {
        p.presses = 0;
        p.resetTap = false;
      }
      // Preserve quick press/release pairs between steps. Never accept a
      // client-supplied tank count, boost timer, position, track or result.
      if (i.boost === true && !p.input.boost) {
        p.presses = Math.min(this.#sim.boostCapacity, p.presses + 1);
      }
      if (i.reset === true) p.resetTap = true;
      p.last = now;
      p.input = {
        gas:i.gas === true, brake:i.brake === true, drift:i.drift === true,
        steer:Number.isFinite(i.steer) ? Math.max(-1, Math.min(1, i.steer)) : 0,
        boost:i.boost === true, reset:i.reset === true
      };
    }

    #advance(now) {
      this.#elapsed += Math.min(.25, (now - this.#stamp) / 1000);
      this.#stamp = now;
      if (this.#elapsed + 1e-10 < DT) return;
      const inputs = this.#players.map((p,i) => {
        // Neutralise stale controls without treating a held key as a new tap
        // when the peer resumes transmission.
        const input = now - p.last > INPUT_TIMEOUT ?
          {...neutral(), reset:p.input.reset && this.#state.cars[i].resetHeld} :
          {...p.input, reset:p.input.reset || p.resetTap, boostPresses:p.presses};
        p.presses = 0;
        p.resetTap = false;
        return input;
      });
      const state = this.#state;
      let publish = false;
      while (this.#elapsed + 1e-10 >= DT) {
        this.#sim.step(state, inputs, DT);
        this.#elapsed -= DT;
        if (++this.#ticks % 2 === 0) publish = true;
        for (const input of inputs) input.boostPresses = 0;
        if (state.cars.every(c => c.finish != null) ||
            state.cars.some(c => c.finish != null && state.time - c.finish >= 20)) {
          clearInterval(this.#timer);
          this.#timer = null;
          this.#phase = 'end';
          if (this.#trackOptions.every(Boolean)) this.#revision++;
          this.#emit({type:'end',state:copy(state),revision:this.#revision});
          return;
        }
      }
      // Coalesce late frames instead of sending a burst after a busy render.
      if (publish) this.#emit({type:'state', state:copy(state), ack:this.#players.map(p=>p.seq)});
    }

    stop() {
      this.#phase = 'stopped';
      clearInterval(this.#timer);
      this.#timer = this.#players = this.#state = this.#emit = null;
    }
  }
  globalThis.KartMatch = KartMatch;
  if (typeof module !== 'undefined' && module.exports) module.exports = KartMatch;
})();
