// Predict visuals only. The room has sole ownership of timing gates, results,
// collisions and available nitro. Every projection starts from a fresh copy.
(() => {
  'use strict';
  const frame = 1 / 60, clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  const angle = x => Math.atan2(Math.sin(x), Math.cos(x));
  const visual = ['x','z','angle','vx','vz','yaw','steer','roll','impact','hitX','hitZ',
                  'drift','progress','offset','gas','brake','stuck','boost','charge','gold','phased','draft','slip','draftLock'];
  function held(car) {
    return {gas:car.gas, brake:car.brake, steer:Math.abs(car.steer) < .1 ? 0 : car.steer,
            drift:Math.abs(car.drift) > .15, boost:car.boostHeld, reset:car.resetHeld};
  }

  class KartSync {
    constructor(sim, seat, state, now) {
      this.sim=sim;
      this.seat=seat;
      this.snapshot=state;
      this.legacy=state.cars[seat].phased===undefined;
      this.arrived=this.lastFrame=now;
      this.clock=state.time;
      this.queue=[];
      this.samples=[];
      this.seq=this.ack=this.lead=0;
      this.previous=null;
    }

    input(input, now) {
      this.queue.push({seq:++this.seq, at:now, input});
      if(this.queue.length>96) this.queue.shift();
      return {type:'input',seq:this.seq,input};
    }

    accept(msg, now) {
      if(msg.state.time<=this.snapshot.time) return false;
      const ack=msg.ack?.[this.seat];
      if(Number.isSafeInteger(ack) && ack>this.ack && ack<=this.seq) {
        const item=this.queue.find(p=>p.seq===ack);
        if(item) {
          this.confirmed=item;
          // Acknowledgments are batched at 30 Hz. A low percentile estimates
          // the return trip without treating a single late packet as normal.
          this.samples.push(Math.max(0,now-item.at));
          if(this.samples.length>24) this.samples.shift();
          const sorted=this.samples.slice().sort((a,b)=>a-b);
          const target=clamp((sorted[Math.floor(sorted.length*.25)]-8)/1000,0,.18);
          this.lead+=(target-this.lead)*(this.samples.length===1?1:.2);
        }
        this.ack=ack;
        this.queue=this.queue.filter(p=>p.seq>ack);
      } else if(ack===undefined) {
        // Older rooms do not echo input numbers. Never replay old button edges.
        this.queue=[];
        this.lead=0;
      }
      this.snapshot=msg.state;
      this.arrived=now;
      return true;
    }

    sample(now) {
      const s=this.snapshot, dt=clamp((now-this.lastFrame)/1000,0,.15);
      this.lastFrame=now;
      const age=clamp((now-this.arrived)/1000,0,.12);
      const target=s.time+age;
      // Advance smoothly across packet jitter, cap extrapolation on a stall.
      const delta=target-(this.clock+dt);
      this.clock=Math.max(this.clock,Math.min(s.time+.12, Math.abs(delta)>.09?
        target:this.clock+dt+delta*Math.min(1,dt*8)));
      if(s.time<0) return {...s,time:Math.min(0,this.clock)};
      if(now-this.arrived>250 && this.previous) return this.previous;
      const horizon=clamp(this.clock-s.time+this.lead,0,.24);
      const predicted={mode:'online',time:s.time,cars:s.cars.map(c=>({
        gold:0,phased:0,draft:0,slip:0,draftLock:0,...c,lapTimes:c.lapTimes.slice(),splits:c.splits.slice(),invalidLaps:c.invalidLaps.slice()
      }))};
      const inputs=s.cars.map(held);
      let local=this.confirmed && now-this.confirmed.at<650?this.confirmed.input:inputs[this.seat];
      let cursor=0;
      for(let elapsed=0;elapsed<horizon-1e-7;) {
        const h=Math.min(horizon-elapsed,frame);
        const until=now-(horizon-elapsed-h)*1000;
        let presses=0, reset=false;
        while(cursor<this.queue.length && this.queue[cursor].at<=until+.001) {
          const next=this.queue[cursor++].input;
          if(next.boost && !local.boost) ++presses;
          if(next.reset && !local.reset) reset=true;
          local=next;
        }
        inputs[this.seat]={...local,boostPresses:presses,reset:reset||local.reset};
        // A pre-v2 host spends one tank and resets in place. Wait for its
        // result instead of predicting our different action and snapping back.
        if(this.legacy) {
          inputs[this.seat].boostPresses=0;
          inputs[this.seat].reset=false;
        }
        this.sim.step(predicted,inputs,h);
        elapsed+=h;
      }
      const cars=s.cars.map((official,i)=>{
        const c={...official}, p=predicted.cars[i], prev=this.previous?.cars[i];
        for(const key of visual) c[key]=p[key];
        if(official.draft===undefined)c.draft=c.slip=c.draftLock=0;
        const reset=this.legacy ? official.resetHeld : p.phased>0 && !prev?.phased;
        if(prev && dt>0 && dt<.09 && !reset && !official.finish) {
          // Decay small corrections in motion. A reset or a large correction
          // must take effect at once, without dragging the kart across the road.
          const dx=prev.x+prev.vx*dt-c.x, dz=prev.z+prev.vz*dt-c.z;
          const da=angle(prev.angle+prev.yaw*dt-c.angle);
          if(dx*dx+dz*dz<6.25 && Math.abs(da)<.32) {
            const blend=Math.exp(-dt*(p.impact>.05?42:i===this.seat?28:19));
            c.x+=dx*blend; c.z+=dz*blend;
            c.angle=angle(c.angle+da*blend);
          }
        }
        return c;
      });
      this.previous={mode:'online',time:this.clock,cars};
      return this.previous;
    }
  }
  globalThis.KartSync=KartSync;
  if(typeof module!=='undefined' && module.exports) module.exports=KartSync;
})();
