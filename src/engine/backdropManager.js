/**
 * Deterministic 3-Phase Pixel-Locked 21:9 High-Resolution WebP Backdrop Manager
 *
 * Assets (4480 × 1920, exact 21:9, dx=0 / dy=0 pixel-locked):
 *   public/assets/alpine-day.webp     (morning / afternoon)
 *   public/assets/alpine-golden.webp  (sunrise / sunset)
 *   public/assets/alpine-night.webp   (dusk / night)
 */

export const BACKDROP_EXT = 'webp';

export const BACKDROP_FILES = {
  day: `alpine-day.${BACKDROP_EXT}`,
  golden: `alpine-golden.${BACKDROP_EXT}`,
  night: `alpine-night.${BACKDROP_EXT}`
};

export function getLightKeyForPhase(timePhase) {
  if (timePhase === 'sunrise' || timePhase === 'sunset') return 'golden';
  if (timePhase === 'dusk' || timePhase === 'night') return 'night';
  return 'day';
}

export function getBackdropSrc(lightKey) {
  const file = BACKDROP_FILES[lightKey] || BACKDROP_FILES.night;
  return `./assets/${file}`;
}

export class BackdropManager {
  constructor(slotA, slotB) {
    this.slots = [slotA, slotB];
    this.activeIdx = 0;
    this.currentKey = '';
    this.preloaded = new Set();
    this.requestSeq = 0;
  }

  preloadImage(src) {
    if (this.preloaded.has(src)) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const img = new Image();
      const done = () => {
        this.preloaded.add(src);
        resolve();
      };
      img.onload = () => {
        if (typeof img.decode === 'function') {
          img.decode().then(done, done);
        } else {
          done();
        }
      };
      img.onerror = resolve;
      img.src = src;
    });
  }

  async update(timePhase) {
    const lightKey = getLightKeyForPhase(timePhase);
    document.documentElement.dataset.artMode = 'native';
    document.documentElement.dataset.lightKey = lightKey;

    if (lightKey === this.currentKey && this.slots[this.activeIdx].classList.contains('is-active')) {
      return;
    }

    const seq = ++this.requestSeq;
    const src = getBackdropSrc(lightKey);
    await this.preloadImage(src);
    if (seq !== this.requestSeq) return; // superseded by newer switch

    const nextIdx = this.activeIdx === 0 ? 1 : 0;
    const nextSlot = this.slots[nextIdx];
    const prevSlot = this.slots[this.activeIdx];

    nextSlot.src = src;

    requestAnimationFrame(() => {
      if (seq !== this.requestSeq) return;
      this.currentKey = lightKey;
      nextSlot.classList.add('is-active');
      prevSlot.classList.remove('is-active');
      this.activeIdx = nextIdx;
    });
  }
}
