// Local CC0 field recordings. See public/audio/CREDITS.md for sources.
const PREF = 'gavin.alpine.sound';
const TRACKS = ['ridge', 'embers', 'rain'];
const GROUP = { sparks: 'embers', thunder: 'rain', roar: 'ridge', hawk: 'ridge', scree: 'ridge' };

// Each bank holds one loop and its related one-shots. The first line contains
// ordered {clipName: byteLength} entries followed by the original MP3 bytes.
async function fetchBank(group) {
  // Refresh the previously cached wind recording with embedded bird calls.
  const file = group === 'ridge' ? 'ridge.bank?v=2' : group + '.bank';
  const response = await fetch('./audio/' + file);
  if (!response.ok) throw new Error('Audio ' + response.status);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const end = bytes.indexOf(10);
  if (end < 1 || end > 1024) throw new Error('Missing audio index');
  const index = JSON.parse(new TextDecoder().decode(bytes.subarray(0, end)));
  let offset = end + 1;
  const clips = new Map();
  for (const [name,size] of Object.entries(index)) {
    if (!Number.isSafeInteger(size) || size < 1 || offset+size > bytes.length) throw new Error('Truncated audio');
    clips.set(name, bytes.subarray(offset, offset+size));
    offset += size;
  }
  return clips;
}

function readPreference() {
  try { return localStorage.getItem(PREF); } catch { return null; }
}

// Chance per eligible ambient event, not per second.
function hawkChance({timePhase, weather}) {
  if (weather !== 'clear') return 0;
  if (timePhase === 'sunrise') return .72;
  if (timePhase === 'morning') return .61;
  if (timePhase === 'afternoon') return .075;
  return 0;
}

// The beds have matched loudness. Quieter nights leave space for nearby embers.
export function mixFor({ timePhase, weather, hearthPower, wind }) {
  const night = timePhase === 'night';
  const rain = weather === 'rain';
  const breeze = night ? .18 : timePhase === 'dusk' ? .28 : .38;
  const shelter = weather === 'mist' ? .68 : weather === 'snow' ? 1.23 : rain ? .69 : 1;
  return {
    ridge: breeze * shelter * (.52 + .48 * Math.min(2, wind)),
    embers: hearthPower * (night ? .165 : .31) * (rain ? .35 : 1),
    rain: rain ? (night ? .145 : .27) : 0
  };
}

export class AmbientAudioEngine {
  constructor(onChange) {
    this.onChange = onChange;
    this.enabled = false;
    this.banks = new Map();
    this.buffers = new Map();
    this.loops = new Map();
    this.events = new Set();
    this.state = { timePhase: 'night', weather: 'clear', hearthPower: 1, stageVis: 1, wind: 1 };
    this.nextRoar = 0;
    this.nextPoke = 0;
    this.revision = 0;
    this.preference = readPreference();
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx || !this.enabled) return;
      if (document.hidden) {
        this.cancelEvents();
        this.ctx.suspend().catch(() => {});
      } else {
        this.start();
      }
    });
    window.addEventListener('online', () => {
      if (this.enabled) this.applyMix();
    });
  }

  init() {
    if (this.ctx) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    const ctx = this.ctx = new Audio();
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.distance = ctx.createBiquadFilter();
    this.distance.type = 'lowpass';
    this.distance.frequency.value = this.state.timePhase === 'night' ? 5700 : 15500;
    this.distance.connect(this.master);
    ctx.onstatechange = () => {
      if (this.enabled && !document.hidden) {
        if (ctx.state === 'running') this.play();
        else this.onChange(false, '点击恢复环境音');
      }
    };
  }

  restore() {
    if (this.preference === 'on') this.start();
    else this.onChange(false, this.preference === null ? '聆听山野' : '');
  }

  start(fromGesture = false) {
    this.enabled = true;
    clearTimeout(this.sleepTimer);
    try {
      this.init();
      if (document.hidden) return;
      if (this.ctx.state === 'running') this.play();
      else {
        // Some browsers leave resume() pending until the next explicit gesture.
        if (!fromGesture) this.onChange(false, '点击恢复环境音');
        this.ctx.resume().catch(() => {
          if (this.enabled) this.onChange(false, '点击恢复环境音');
        });
      }
    } catch {
      this.enabled = false;
      this.onChange(false, '环境音暂不可用');
    }
  }

  play() {
    this.onChange(true, '');
    this.applyMix();
    this.scheduleEvent();
  }

  toggle() {
    const mute = this.enabled && this.ctx?.state === 'running';
    this.preference = mute ? 'off' : 'on';
    try { localStorage.setItem(PREF, this.preference); } catch { /* Private browsing */ }
    if (!mute) return this.start(true);
    this.enabled = false;
    this.cancelEvents();
    this.ramp(this.master.gain, 0, .065);
    this.sleepTimer = setTimeout(() => {
      if (!this.enabled) this.ctx.suspend().catch(() => {});
    }, 460);
    this.onChange(false, '');
  }

  ramp(param, target, time = .39) {
    param.setTargetAtTime(target, this.ctx.currentTime, time);
  }

  load(name) {
    if (!this.buffers.has(name)) {
      const group = GROUP[name] || name;
      if (!this.banks.has(group)) this.banks.set(group, fetchBank(group));
      const task = this.banks.get(group)
        .then(clips => this.ctx.decodeAudioData(clips.get(name).slice().buffer))
        .catch(() => {
          this.banks.delete(group);
          this.buffers.delete(name);
          return null;
        });
      this.buffers.set(name, task);
    }
    return this.buffers.get(name);
  }

  async startLoop(name) {
    const ctx = this.ctx;
    this.loops.set(name, null);
    const buffer = await this.load(name);
    if (!buffer) {
      this.loops.delete(name);
      if (this.enabled && !this.loops.size) {
        this.enabled = false;
        this.cancelEvents();
        ctx.suspend().catch(() => {});
        this.onChange(false, '点击重试环境音');
      }
      return;
    }
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.value = 0;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(0, now);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    if (name === 'ridge') {
      const shelf = ctx.createBiquadFilter();
      shelf.type = 'lowshelf';
      shelf.frequency.value = 260;
      shelf.gain.value = 3.5;
      source.connect(shelf);
      shelf.connect(gain);
    } else if (name === 'embers') {
      // Tame the chirp-like resonance in the field recording without
      // darkening the whole mix or the separate log-pop recording.
      const dip = ctx.createBiquadFilter();
      dip.type = 'peaking';
      dip.frequency.value = 3600;
      dip.Q.value = 5;
      dip.gain.value = -14;
      source.connect(dip).connect(gain);
    } else {
      source.connect(gain);
    }
    gain.connect(this.distance);
    this.loops.set(name, gain);
    source.start(0, Math.random()*buffer.duration);
    this.ramp(gain.gain, this.enabled ? mixFor(this.state)[name] : 0, .83);
  }

  applyMix() {
    if (!this.enabled || this.ctx?.state !== 'running' || document.hidden) return;
    const mix = mixFor(this.state);
    const { stageVis, timePhase } = this.state;
    this.ramp(this.master.gain, .3 + .7*stageVis, .28);
    this.ramp(this.distance.frequency, timePhase === 'night' ? 5700 : 15500);
    for (const name of TRACKS) {
      if (this.loops.has(name)) {
        const gain = this.loops.get(name);
        if (gain) this.ramp(gain.gain, mix[name]);
      } else if (mix[name] > 0) this.startLoop(name);
    }
  }

  updateAtmosphere(snap, stageVis = this.state.stageVis) {
    const s = this.state;
    const changed = snap && (snap.timePhase !== s.timePhase || snap.weather !== s.weather);
    if (snap) {
      s.timePhase = snap.timePhase;
      s.weather = snap.weather;
      s.hearthPower = snap.phaseMeta.hearthPower;
    }
    if (!changed && stageVis === s.stageVis) return;
    const wasHome = s.stageVis >= .65;
    s.stageVis = stageVis;
    if (changed || (wasHome && stageVis < .65)) this.cancelEvents();
    this.applyMix();
    this.scheduleEvent();
  }

  setWind(wind) {
    this.state.wind = wind;
    if (this.enabled && this.ctx?.state === 'running') {
      const gain = this.loops.get('ridge');
      if (gain) this.ramp(gain.gain, mixFor(this.state).ridge, this.state.timePhase === 'night' ? 2.4 : .8);
    }
  }

  canPlayEvent() {
    return this.enabled && this.ctx?.state === 'running' && !document.hidden && this.state.stageVis >= .65;
  }

  cancelEvents() {
    clearTimeout(this.timer);
    this.timer = null;
    this.revision++;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      for (const { source, gain } of this.events) {
        if (typeof gain.gain.cancelAndHoldAtTime === 'function') {
          gain.gain.cancelAndHoldAtTime(now);
        } else {
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(gain.gain.value, now);
        }
        this.ramp(gain.gain, 0, .06);
        try {
          source.stop(now + .4);
        } catch { /* Node may already have stopped */ }
      }
    }
    this.events.clear();
  }

  hasBlockingEvent() {
    for (const entry of this.events) {
      if (entry.name !== 'sparks') return true;
    }
    return false;
  }

  async event(name, volume, pan, endPan = pan) {
    const version = this.revision;
    const buffer = await this.load(name);
    if (!buffer || !this.canPlayEvent() || version !== this.revision) return;
    if (name === 'hawk' && !hawkChance(this.state)) return;
    const {source,gain} = this.eventNodes(buffer, pan, endPan, name);
    gain.gain.value = volume;
    source.start();
  }

  eventNodes(buffer, pan, endPan = pan, name = '') {
    const ctx = this.ctx;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.connect(gain);
    if (ctx.createStereoPanner) {
      const stereo = ctx.createStereoPanner();
      stereo.pan.setValueAtTime(pan, ctx.currentTime);
      stereo.pan.linearRampToValueAtTime(endPan, ctx.currentTime + buffer.duration);
      gain.connect(stereo).connect(this.distance);
    } else gain.connect(this.distance);
    const entry = {source,gain,name};
    this.events.add(entry);
    source.onended = () => this.events.delete(entry);
    return entry;
  }

  scheduleEvent() {
    if (this.timer || !this.canPlayEvent() || this.state.timePhase === 'night') return;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.canPlayEvent()) return;
      const {weather,timePhase} = this.state;
      if (timePhase === 'night') return;
      const side = Math.random()-.5;
      if (!this.hasBlockingEvent()) {
        if (weather === 'rain') this.event('thunder', .29, side);
        else if (Math.random() < hawkChance(this.state)) {
          this.event('hawk', .095, side, -side);
        } else if (Math.random() < .28) this.event('scree', .145, side);
      }
      this.scheduleEvent();
    }, 86000 + Math.random()*146000);
  }

  dragonApproach(dir, force = false) {
    if (!this.canPlayEvent()) return false;
    if (!force && (this.hasBlockingEvent() || this.ctx.currentTime < this.nextRoar || Math.random() >= .85)) {
      return false;
    }
    if (!force) this.nextRoar = this.ctx.currentTime + 105;
    const { timePhase } = this.state;
    const volume = timePhase === 'night' ? .32 : timePhase === 'dusk' ? .46 : .50;
    this.event('roar', volume, -.55*dir, .26*dir);
    return true;
  }

  // A short, low-pitched brush of air on a visible downstroke.
  async wingbeat(pan) {
    if (!this.canPlayEvent() || this.hasBlockingEvent() || !this.buffers.has('ridge')) return;
    const version = this.revision;
    const buffer = await this.buffers.get('ridge');
    if (!buffer || version !== this.revision || !this.canPlayEvent()) return;
    const {source,gain} = this.eventNodes(buffer, pan, pan, 'wingbeat');
    source.playbackRate.value = .53;
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(this.state.timePhase === 'night' ? .10 : .24, now+.19);
    gain.gain.exponentialRampToValueAtTime(.0001, now+.95);
    source.start(now, 19 + Math.random()*4);
    source.stop(now+1);
  }

  triggerPokeCrackle() {
    if (!this.canPlayEvent() || !this.state.hearthPower || this.ctx.currentTime < this.nextPoke) return;
    this.nextPoke = this.ctx.currentTime + .6;
    this.event('sparks', this.state.timePhase === 'night' ? .19 : .32, -.33);
  }
}
