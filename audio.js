export class Engine {
  enabled = true;
  init() {
    if (!(window.AudioContext || window.webkitAudioContext)) return;
    if (this.ac) {
      this.ac.resume().catch(() => {});
      return;
    }
    let ctx = (this.ac = new (window.AudioContext || window.webkitAudioContext)());
    function gain(out) {
      let n = ctx.createGain();
      n.gain.value = 0;
      n.connect(out);
      return n;
    }
    function filter(type, freq, target) {
      let n = ctx.createBiquadFilter();
      n.type = type;
      n.frequency.value = freq;
      n.Q.value = 0.58;
      n.connect(target);
      return n;
    }
    let comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 5;
    comp.connect(ctx.destination);
    this.master = gain(comp);
    this.power = gain(this.master);
    this.filter = filter('lowpass', 820, this.power);
    this.motor = ctx.createOscillator();
    let real = new Float32Array(68),
      imag = real.slice();
    for (let j = 1; j < 68; j++) {
      let bend = j * 2 * Math.PI * 0.375,
        f = (0.82 + 0.38 * Math.cos(j * 1.9)) / (1 + j * 0.174);
      real[j] = f * (1 + Math.cos(bend));
      imag[j] = f * Math.sin(bend);
    }
    this.motor.setPeriodicWave(ctx.createPeriodicWave(real, imag));
    this.motor.connect(this.filter);
    this.motor.start();
    this.tone = ctx.createOscillator();
    this.tone.type = 'triangle';
    this.whine = gain(this.master);
    this.tone.connect(this.whine);
    this.tone.start();
    let noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate),
      a = noise.getChannelData(0);
    for (let j = 0; j < a.length; j++) a[j] = 2 * Math.random() - 1;
    let src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    this.wind = gain(this.master);
    this.dirt = gain(this.master);
    this.smack = gain(comp);
    this.pass = gain(this.master);
    src.connect(filter('lowpass', 736, this.wind));
    src.connect(filter('bandpass', 1680, this.dirt));
    src.connect(filter('lowpass', 337, this.smack));
    src.connect(filter('lowpass', 621, this.pass));
    src.start();
  }
  tick(on, v, rpm, gas, dirt, near) {
    if (!this.ac) return;
    const t = this.ac.currentTime;
    const set = (node, target, k = 0.07) => node.setTargetAtTime(target, t, k);
    set(this.master.gain, this.enabled && on ? 0.71 : 0);
    set(this.motor.frequency, rpm / 120 + Math.sin(t * 7) * 0.22, 0.036);
    set(this.tone.frequency, rpm / 15, 0.055);
    set(this.whine.gain, 0.01 + v * 0.00057);
    set(this.filter.frequency, 138 + 0.079 * rpm + (gas ? 295 : 0));
    set(this.power.gain, (gas ? 0.61 : 0.337) + 0.05 * Math.sin(t * 4));
    set(this.wind.gain, (v / 40) ** 1.6 * 0.49);
    set(this.dirt.gain, Math.min(1, v / 16) * dirt * (0.134 + 0.068 * Math.random()), 0.026);
    set(this.pass.gain, near * 0.89, 0.035);
  }
  breakdown() {
    if (!this.ac || !this.enabled) return;
    const ctx = this.ac,
      at = ctx.currentTime;
    const bus = ctx.createGain();
    bus.connect(ctx.destination);
    this.breakBus = bus;
    for (const [delay, from, to, duration, power, type] of [
      [0, 141, 33, 0.32, 0.19, 'triangle'],
      [0.12, 84, 26, 0.25, 0.19, 'sawtooth'],
      [0.23, 221, 41, 0.17, 0.066, 'triangle'],
      [0.38, 83, 31, 2.04, 0.41, 'sine'],
      [0.38, 124, 58, 1.58, 0.12, 'triangle'],
    ]) {
      const osc = ctx.createOscillator(),
        amp = ctx.createGain(),
        t = at + delay;
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + duration);
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.linearRampToValueAtTime(power, t + 0.021);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(amp);
      amp.connect(bus);
      osc.start(t);
      osc.stop(t + duration);
    }
  }
  clearBreakdown() {
    this.breakBus?.disconnect();
    this.breakBus = null;
  }
  impact() {
    if (!this.ac || !this.enabled) return;
    const t = this.ac.currentTime,
      p = this.smack.gain;
    p.cancelScheduledValues(t);
    p.setValueAtTime(1.86, t);
    p.exponentialRampToValueAtTime(0.0001, t + 0.56);
  }
}
