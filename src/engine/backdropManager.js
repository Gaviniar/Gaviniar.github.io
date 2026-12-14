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
    this.fade = null;
    this.requestSeq = 0;
    this.pendingKey = '';
  }

  async update(timePhase) {
    const lightKey = getLightKeyForPhase(timePhase);
    document.documentElement.dataset.artMode = 'native';
    if (!this.currentKey) document.documentElement.dataset.lightKey = lightKey;

    this.phase = timePhase;
    if (lightKey === this.pendingKey) return;
    if (lightKey === this.currentKey && this.slots[this.activeIdx].classList.contains('is-active')) {
      this.slots[this.activeIdx].dataset.phase = timePhase;
      if (this.pendingKey) {
        this.pendingKey = '';
        this.requestSeq++;
      }
      return;
    }

    const seq = ++this.requestSeq;
    const src = getBackdropSrc(lightKey);
    this.pendingKey = lightKey;
    // Keep the previous master opaque until its replacement has decoded.
    // A rapid series of switches may reuse a slot only after the fade finishes.
    if (this.fade) await this.fade.finished.catch(() => {});
    if (seq !== this.requestSeq) return;
    const nextIdx = 1 - this.activeIdx;
    const nextSlot = this.slots[nextIdx];
    const prevSlot = this.slots[this.activeIdx];
    nextSlot.fetchPriority = 'high';
    nextSlot.src = src;
    try {
      await nextSlot.decode();
    } catch {
      if (seq === this.requestSeq) this.pendingKey = '';
      return;
    }
    if (seq !== this.requestSeq) return;
    this.pendingKey = '';
    document.documentElement.dataset.lightKey = lightKey;
    document.documentElement.style.setProperty('--reading-scene', 'url("' + nextSlot.src + '")');
    prevSlot.after(nextSlot);
    nextSlot.dataset.phase = this.phase;
    nextSlot.classList.add('is-active');
    prevSlot.classList.remove('is-active');
    this.fade = this.currentKey && !matchMedia('(prefers-reduced-motion: reduce)').matches
      ? nextSlot.animate([{opacity: 0}, {opacity: 1}], { duration: 1050, easing: 'ease-in-out' })
      : null;
    this.currentKey = lightKey;
    this.activeIdx = nextIdx;
  }
}
