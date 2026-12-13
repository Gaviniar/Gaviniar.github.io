export const TIME_PHASES = [
  {
    id: 'sunrise',
    label: '日出',
    en: 'SUNRISE',
    range: '05:00–07:59',
    tone: 'light',
    lightKey: 'golden',
    mood: '晨光越过云海边缘，雪峰染上暖金，崖边篝火余温尚存。',
    hearthPower: 0.52
  },
  {
    id: 'morning',
    label: '上午',
    en: 'MORNING',
    range: '08:00–11:59',
    tone: 'light',
    lightKey: 'day',
    mood: '高空天色澄澈，冷白雪峰与云海层次分明。',
    hearthPower: 0
  },
  {
    id: 'afternoon',
    label: '下午',
    en: 'AFTERNOON',
    range: '12:00–16:59',
    tone: 'light',
    lightKey: 'day',
    mood: '日光倾洒在高海拔云海之上，山脊轮廓清晰锐利。',
    hearthPower: 0
  },
  {
    id: 'sunset',
    label: '夕阳',
    en: 'SUNSET',
    range: '17:00–18:59',
    tone: 'warm',
    lightKey: 'golden',
    mood: '暮色晚霞漫过云海，悬崖石圈燃起暖火。',
    hearthPower: 0.78
  },
  {
    id: 'dusk',
    label: '傍晚',
    en: 'DUSK',
    range: '19:00–20:59',
    tone: 'dark',
    lightKey: 'night',
    mood: '夜幕初降，极光与星点浮现于雪峰天际，崖边火光渐明。',
    hearthPower: 0.92
  },
  {
    id: 'night',
    label: '深夜',
    en: 'MIDNIGHT',
    range: '21:00–04:59',
    tone: 'dark',
    lightKey: 'night',
    mood: '月光与微弱极光映照雪岭云海，唯有崖边篝火静静燃烧。',
    hearthPower: 1.0
  }
];

export const WEATHERS = [
  { id: 'clear', label: '晴', en: 'CLEAR', desc: '晴朗' },
  { id: 'mist', label: '雾', en: 'MIST', desc: '云雾' },
  { id: 'rain', label: '雨', en: 'RAIN', desc: '雨丝' },
  { id: 'snow', label: '雪', en: 'SNOW', desc: '风雪' }
];

export function getBeijingDateParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
  const parts = {};
  for (const p of formatter.formatToParts(date)) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  const hour = parts.hour === 24 ? 0 : parts.hour;
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour,
    minute: parts.minute,
    second: parts.second
  };
}

export function getTimePhaseFromBeijingHour(hour) {
  if (hour >= 5 && hour <= 7) return 'sunrise';
  if (hour >= 8 && hour <= 11) return 'morning';
  if (hour >= 12 && hour <= 16) return 'afternoon';
  if (hour >= 17 && hour <= 18) return 'sunset';
  if (hour >= 19 && hour <= 20) return 'dusk';
  return 'night';
}

export function formatPad(n) {
  return String(n).padStart(2, '0');
}

export class AtmosphereController {
  constructor(onChange) {
    this.onChange = onChange;
    const now = getBeijingDateParts();
    this.state = {
      autoTime: true,
      timePhase: getTimePhaseFromBeijingHour(now.hour),
      weather: 'clear',
      clockShort: `${formatPad(now.hour)}:${formatPad(now.minute)}`,
      clockFull: `${formatPad(now.hour)}:${formatPad(now.minute)}:${formatPad(now.second)}`,
      dateStr: `${now.year}.${formatPad(now.month)}.${formatPad(now.day)}`
    };
    this._timer = null;
  }

  start() {
    this.applyToDOM();
    this._timer = setInterval(() => this.tick(), 1000);
  }

  stop() {
    if (this._timer) clearInterval(this._timer);
  }

  tick() {
    const now = getBeijingDateParts();
    this.state.clockShort = `${formatPad(now.hour)}:${formatPad(now.minute)}`;
    this.state.clockFull = `${formatPad(now.hour)}:${formatPad(now.minute)}:${formatPad(now.second)}`;
    this.state.dateStr = `${now.year}.${formatPad(now.month)}.${formatPad(now.day)}`;

    if (this.state.autoTime) {
      const livePhase = getTimePhaseFromBeijingHour(now.hour);
      if (livePhase !== this.state.timePhase) {
        this.state.timePhase = livePhase;
        this.applyToDOM();
      }
    }
    this.onChange?.(this.getSnapshot(), 'tick');
  }

  setTimePhase(phaseId) {
    this.state.autoTime = false;
    this.state.timePhase = phaseId;
    this.applyToDOM();
    this.onChange?.(this.getSnapshot(), 'env');
  }

  enableAutoTime() {
    this.state.autoTime = true;
    const now = getBeijingDateParts();
    this.state.timePhase = getTimePhaseFromBeijingHour(now.hour);
    this.applyToDOM();
    this.onChange?.(this.getSnapshot(), 'env');
  }

  setWeather(weatherId) {
    this.state.weather = weatherId;
    this.applyToDOM();
    this.onChange?.(this.getSnapshot(), 'env');
  }

  getSnapshot() {
    const phaseMeta = TIME_PHASES.find((p) => p.id === this.state.timePhase) || TIME_PHASES[5];
    const weatherMeta = WEATHERS.find((w) => w.id === this.state.weather) || WEATHERS[0];
    return {
      ...this.state,
      lightKey: phaseMeta.lightKey,
      phaseMeta,
      weatherMeta
    };
  }

  applyToDOM() {
    const snap = this.getSnapshot();
    const html = document.documentElement;
    html.dataset.time = snap.timePhase;
    html.dataset.lightKey = snap.lightKey;
    html.dataset.weather = snap.weather;
    html.dataset.tone = snap.phaseMeta.tone;
    html.style.setProperty('--hearth-power', String(snap.phaseMeta.hearthPower));
  }
}
