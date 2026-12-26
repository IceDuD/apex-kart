/* Stereo launch effects. Render once, then play the buffer against the splash clock. */
globalThis.kartIgnitionSound = function kartIgnitionSound(rate = 32000) {
  const sample = seconds => Math.round(seconds * rate);
  const length = sample(12.4);
  const lightsOut = 7.985;
  const left = new Float32Array(length), right = new Float32Array(length);
  let seed = 1461;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return seed / 2147483648;
  }
  const tau = Math.PI * 2;
  function ramp(x) {
    return x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
  }
  const filter = hz => 1 - Math.exp(-tau * hz / rate);

  // One crank cycle. The combustion chambers fire at slightly different levels.
  const size = 2048;
  const crank = new Float32Array(size);
  for (let k = 0; k < size; ++k) {
    const a = tau * k / size;
    crank[k] = .21 * Math.sin(a) + Math.sin(2*a) + .19 * Math.sin(3*a + 1)
      + .58 * Math.sin(4*a + .4) + .35 * Math.sin(6*a + 1.2)
      + .22 * Math.sin(8*a + 1) + .12 * Math.sin(12*a - .2)
      + .15 * Math.sin(16*a - 2) + .06 * Math.sin(19*a);
  }
  // One continuous shaft phase. No idle wobble, pitch noise or gear changes.
  const low = filter(47), exhaust = filter(780), air = filter(3700);
  let phase = 0, slow = 0, mid = 0;
  for (let i = 0; i < sample(lightsOut); ++i) {
    const t = i / rate;
    const n = noise();
    slow += low * (n - slow);
    mid += exhaust * (n - mid);
    const launch = ramp((t - 4.06) / 3.87);
    const rise = ramp(t / 3.38);
    const hz = 49 + 34 * rise + 51 * launch;
    phase = (phase + hz * size / rate) % size;
    const level = (.108 - .047 * rise + .058 * launch) * ramp(t/.51) * ramp((lightsOut - t)/.265);
    const motor = crank[phase | 0];
    const wind = (mid - slow) * .47;
    left[i] = right[i] = level * (motor + wind);
  }

  // The two ribbons pass as a wash of air rather than competing engine tones.
  function pass(start,end,closest,width,side) {
    let body=0, edge=0, wind=0;
    for(let i=sample(start);i<sample(end);i++){
      const t=i/rate,d=(t-closest)/width;
      const near=1/Math.sqrt(1+d*d);
      const n=noise();
      body+=exhaust*(n-body);
      edge+=air*(n-edge);
      wind+=low*(body-wind);
      const env=ramp((t-start)/.52)*ramp((end-t)/.72);
      const gust=(body-wind)*1.65+(edge-body)*.50;
      const s=.159*env*gust*near;
      const pan=side*.75*d*near;
      left[i]+=s*(1-pan);
      right[i]+=s*(1+pan)
    }
  }
  pass(1.02,2.46,1.68,.256,1);
  pass(1.72,3.38,2.48,.27,-1);

  // Pitched-down impact and a diffuse, short pressure wave.
  function impact(start, strength) {
    let angle = 0, resonant = 0, haze = 0;
    const cutoff = filter(1450);
    for (let i = sample(start); i < sample(start + 1.7); ++i) {
      const t = .5 * (i / rate - start);
      angle += (46 + 132 * Math.exp(-32*t)) * tau / rate;
      const n = noise();
      resonant += low * (n - resonant);
      haze += cutoff * (n - haze);
      const drum = Math.sin(angle) + .36 * Math.sin(angle*2) + .22 * Math.sin(angle*3.1);
      const s = strength * ramp(t / .004) * ramp((.85 - t) / .15)
        * ((drum + resonant) * Math.exp(-6*t) + 1.6 * haze * Math.exp(-16*t));
      left[i] += s;
      right[i] += s;
    }
  }
  impact(3.44, .44);

  // One reusable solenoid click with a secondary contact and a hollow ring.
  const lights = [4.24, 4.96, 5.68, 6.4, 7.12].map(sample);
  let relay = 0;
  for (let j = 0; j < sample(.32); ++j) {
    const t = j / rate;
    relay += air * (noise() - relay);
    const bounce = Math.abs(t - .048);
    const click = 1.1 * relay * (Math.exp(-95*t) + .52 * Math.exp(-180*bounce))
      + .18 * Math.sin(tau*1280*t) * Math.exp(-21*t)
      + .24 * Math.sin(tau*367*t) * Math.exp(-42*t);
    for (const start of lights) {
      left[start + j] += click;
      right[start + j] += click;
    }
  }
  // The recorded fly-by has its own sample clock. No delayed copies of the
  // opening motor: a swept tone mixed with a short delay would beat.
  for (let i=0; i<length; i++) {
    left[i] = Math.tanh(left[i]);
    right[i] = Math.tanh(right[i]);
  }
  return [left,right];
};
