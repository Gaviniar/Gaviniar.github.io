/**
 * Lightweight Procedural High-Altitude Ambient Audio Engine (Web Audio API)
 *
 * Strictly muted by default — never creates or starts an AudioContext until
 * the user explicitly clicks the ambient audio toggle.
 * Synthesizes:
 * - High-altitude mountain wind (LFO-modulated dual bandpass stereo noise)
 * - Cliffside campfire warmth & organic stochastic wood crackles (golden/night only)
 * - Weather-responsive rainfall hiss & winter snow ridge whistle
 */
export class AmbientAudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.nodes = null;
    this.crackleTimer = null;
    this.state = {
      lightKey: 'night',
      weather: 'clear',
      hearthPower: 1.0,
      stageVis: 1.0
    };
    this.listeners = new Set();
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) fn(this.enabled);
  }

  isEnabled() {
    return this.enabled;
  }

  createNoiseBuffer(ctx, durationSec = 4, type = 'pink') {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      if (type === 'white') {
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      } else {
        // Paul Kellet refined pink noise approximation
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.048;
          b6 = white * 0.115926;
        }
      }
    }
    return buffer;
  }

  initGraph() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(ctx.destination);

    const pinkBuf = this.createNoiseBuffer(ctx, 5, 'pink');
    const whiteBuf = this.createNoiseBuffer(ctx, 3, 'white');

    // 1. Deep Alpine Valley Wind Bed
    const windLowSrc = ctx.createBufferSource();
    windLowSrc.buffer = pinkBuf;
    windLowSrc.loop = true;

    const windLowFilter = ctx.createBiquadFilter();
    windLowFilter.type = 'bandpass';
    windLowFilter.frequency.value = 230;
    windLowFilter.Q.value = 1.65;

    const windLowGain = ctx.createGain();
    windLowGain.gain.value = 0.24;

    const windLfo = ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.085;
    const windLfoDepth = ctx.createGain();
    windLfoDepth.gain.value = 95;
    windLfo.connect(windLfoDepth);
    windLfoDepth.connect(windLowFilter.frequency);

    windLowSrc.connect(windLowFilter);
    windLowFilter.connect(windLowGain);
    windLowGain.connect(masterGain);

    // 2. High-Ridge Airy Whistle (stronger during snow)
    const windHighSrc = ctx.createBufferSource();
    windHighSrc.buffer = pinkBuf;
    windHighSrc.loop = true;

    const windHighFilter = ctx.createBiquadFilter();
    windHighFilter.type = 'bandpass';
    windHighFilter.frequency.value = 680;
    windHighFilter.Q.value = 3.2;

    const windHighGain = ctx.createGain();
    windHighGain.gain.value = 0.05;

    const windHighLfo = ctx.createOscillator();
    windHighLfo.type = 'sine';
    windHighLfo.frequency.value = 0.13;
    const windHighLfoDepth = ctx.createGain();
    windHighLfoDepth.gain.value = 180;
    windHighLfo.connect(windHighLfoDepth);
    windHighLfoDepth.connect(windHighFilter.frequency);

    windHighSrc.connect(windHighFilter);
    windHighFilter.connect(windHighGain);
    windHighGain.connect(masterGain);

    // 3. Rain Patter & Mist Bed (fades in smoothly when weather === 'rain')
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = whiteBuf;
    rainSrc.loop = true;

    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1750;
    rainFilter.Q.value = 0.65;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.0001;

    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(masterGain);

    // 4. Campfire Warm Low Ember Bed (active only golden/night near hero)
    const fireBedSrc = ctx.createBufferSource();
    fireBedSrc.buffer = pinkBuf;
    fireBedSrc.loop = true;

    const fireBedFilter = ctx.createBiquadFilter();
    fireBedFilter.type = 'lowpass';
    fireBedFilter.frequency.value = 145;
    fireBedFilter.Q.value = 1.1;

    const fireBedGain = ctx.createGain();
    fireBedGain.gain.value = 0.0001;

    fireBedSrc.connect(fireBedFilter);
    fireBedFilter.connect(fireBedGain);
    fireBedGain.connect(masterGain);

    // Crackle bus
    const crackleBus = ctx.createGain();
    crackleBus.gain.value = 0.22;
    crackleBus.connect(masterGain);

    windLowSrc.start();
    windHighSrc.start();
    rainSrc.start();
    fireBedSrc.start();
    windLfo.start();
    windHighLfo.start();

    this.nodes = {
      masterGain,
      windLowGain,
      windLowFilter,
      windHighGain,
      rainGain,
      fireBedGain,
      crackleBus,
      whiteBuf
    };
  }

  scheduleCrackleLoop() {
    if (this.crackleTimer) {
      clearTimeout(this.crackleTimer);
      this.crackleTimer = null;
    }
    if (!this.enabled || !this.ctx || !this.nodes) return;

    const delayMs = 150 + Math.random() * 780;
    this.crackleTimer = setTimeout(() => {
      this.crackleTimer = null;
      if (!this.enabled || !this.ctx || !this.nodes) return;
      const fireMix = this.computeFireMix();
      if (fireMix > 0.06 && !document.hidden) {
        this.emitSinglePop(fireMix * (0.45 + Math.random() * 0.55));
        if (Math.random() < 0.28) {
          setTimeout(() => {
            if (this.enabled) this.emitSinglePop(fireMix * (0.3 + Math.random() * 0.45));
          }, 32 + Math.random() * 65);
        }
      }
      this.scheduleCrackleLoop();
    }, delayMs);
  }

  emitSinglePop(intensity = 0.5) {
    if (!this.ctx || !this.nodes) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.nodes.whiteBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800 + Math.random() * 3400;
    bp.Q.value = 2.4 + Math.random() * 3.8;

    const env = ctx.createGain();
    const dur = 0.006 + Math.random() * 0.014;
    const peak = Math.min(0.42, 0.08 + intensity * 0.24);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(peak, now + 0.0018);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp);
    bp.connect(env);
    env.connect(this.nodes.crackleBus);

    const offset = Math.random() * 2.2;
    src.start(now, offset, dur + 0.01);
  }

  triggerPokeCrackle() {
    if (!this.enabled || !this.ctx || !this.nodes) return;
    const count = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        if (this.enabled) this.emitSinglePop(0.82 + Math.random() * 0.18);
      }, i * (36 + Math.random() * 48));
    }
  }

  computeFireMix() {
    const { lightKey, weather, hearthPower, stageVis } = this.state;
    if (lightKey === 'day' || hearthPower <= 0.1) return 0;
    const rainDamp = weather === 'rain' ? 0.32 : weather === 'snow' ? 0.85 : 1.0;
    // Keep soft subtle hearth crackle audible when on hero, gentle when reading
    const scrollDamp = 0.22 + 0.78 * stageVis;
    return hearthPower * rainDamp * scrollDamp;
  }

  applyMix(rampSec = 0.65) {
    if (!this.ctx || !this.nodes) return;
    const now = this.ctx.currentTime;
    const { weather } = this.state;

    const targetMaster = this.enabled ? 0.42 : 0.0001;
    const targetWindLow = weather === 'snow' ? 0.34 : weather === 'rain' ? 0.22 : weather === 'mist' ? 0.18 : 0.24;
    const targetWindHigh = weather === 'snow' ? 0.14 : weather === 'rain' ? 0.06 : weather === 'mist' ? 0.04 : 0.065;
    const targetRain = weather === 'rain' ? 0.125 : 0.0001;
    const fireMix = this.computeFireMix();
    const targetFireBed = fireMix > 0.02 ? 0.16 * fireMix : 0.0001;

    const ramp = (param, val) => {
      param.cancelScheduledValues(now);
      param.setValueAtTime(Math.max(0.0001, param.value), now);
      param.linearRampToValueAtTime(Math.max(0.0001, val), now + rampSec);
    };

    ramp(this.nodes.masterGain.gain, targetMaster);
    ramp(this.nodes.windLowGain.gain, targetWindLow);
    ramp(this.nodes.windHighGain.gain, targetWindHigh);
    ramp(this.nodes.rainGain.gain, targetRain);
    ramp(this.nodes.fireBedGain.gain, targetFireBed);
  }

  updateAtmosphere(snap, stageVis = this.state.stageVis) {
    if (snap) {
      this.state.lightKey = snap.lightKey || this.state.lightKey;
      this.state.weather = snap.weather || this.state.weather;
      this.state.hearthPower = snap.phaseMeta?.hearthPower ?? this.state.hearthPower;
    }
    if (typeof stageVis === 'number') {
      this.state.stageVis = Math.max(0, Math.min(1, stageVis));
    }
    if (this.enabled && this.ctx) {
      this.applyMix(0.5);
    }
  }

  async toggle() {
    return this.setEnabled(!this.enabled);
  }

  async setEnabled(next) {
    this.enabled = Boolean(next);
    if (this.enabled) {
      this.initGraph();
      if (this.ctx && this.ctx.state === 'suspended') {
        try {
          await this.ctx.resume();
        } catch {
          // Ignore browser autoplay block if triggered outside user gesture
        }
      }
      this.applyMix(0.8);
      this.scheduleCrackleLoop();
    } else {
      if (this.crackleTimer) {
        clearTimeout(this.crackleTimer);
        this.crackleTimer = null;
      }
      if (this.ctx && this.nodes) {
        this.applyMix(0.45);
      }
    }
    this.emit();
    return this.enabled;
  }
}
