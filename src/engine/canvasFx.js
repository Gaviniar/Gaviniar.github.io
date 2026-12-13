/**
 * High-Altitude 21:9 Photographic Atmospheric & Weather Canvas Engine
 *
 * Calibrated for the 4480 × 1920 (exact 21:9) q=94 pixel-locked alpine backdrops.
 * Designed for restraint, non-repeating organic realism, and low mobile power draw:
 * - Responsive object-position sync so campfire/stars/dragon lock accurately on desktop & mobile
 * - Organic stochastic campfire flicker, adjacent cliff-rock/armor warm bounce & sporadic sparks
 * - Ultra-soft photographic aurora luminance waves drifting strictly along native aurora arcs
 * - Glacial feather-soft vapor motion strictly inside the lower-mid valley cloud chasm
 * - Rare hidden easter egg: flattened-buffer ancient dragon weaving between distant peaks & clouds
 * - Reading-mode edge starlight continuity & high-contrast alpine snow/rain/mist
 * - Automatic visibility pause & adaptive mobile DPR/particle budgeting
 */
import { SCENE_FEATURES, SCENE_ANCHORS } from './sceneFeatures.js';

function evalPolyline(points, u) {
  const clamped = Math.max(0, Math.min(1, u));
  const segs = points.length - 1;
  const scaled = clamped * segs;
  const idx = Math.min(segs - 1, Math.floor(scaled));
  const localT = scaled - idx;

  const p0 = points[Math.max(0, idx - 1)];
  const p1 = points[idx];
  const p2 = points[Math.min(segs, idx + 1)];
  const p3 = points[Math.min(segs, idx + 2)];
  const t = localT;
  const t2 = t * t;
  const t3 = t2 * t;

  const cr = (v0, v1, v2, v3) =>
    0.5 *
    (2 * v1 +
      (-v0 + v2) * t +
      (2 * v0 - 5 * v1 + 4 * v2 - v3) * t2 +
      (-v0 + 3 * v1 - 3 * v2 + v3) * t3);

  return {
    nx: cr(p0.nx, p1.nx, p2.nx, p3.nx),
    ny: cr(p0.ny, p1.ny, p2.ny, p3.ny)
  };
}

// Curated distant alpine valley corridors where an ancient dragon weaves between peaks & cloud mist
const DRAGON_CORRIDORS = [
  {
    // Corridor 0: Central-right peak pass (desktop scenic vista)
    points: [
      { nx: 0.44, ny: 0.368 },
      { nx: 0.54, ny: 0.308 },
      { nx: 0.64, ny: 0.334 },
      { nx: 0.74, ny: 0.314 },
      { nx: 0.85, ny: 0.392 }
    ],
    duration: 28,
    scaleStart: 0.92,
    scaleEnd: 0.66,
    occlusions: [
      { u: 0.40, sigma: 0.075, depth: 0.82 },
      { u: 0.72, sigma: 0.080, depth: 0.70 }
    ]
  },
  {
    // Corridor 1: Left-center cloud sea pass (visible on BOTH desktop and portrait mobile 33.5% crop)
    points: [
      { nx: 0.24, ny: 0.362 },
      { nx: 0.315, ny: 0.316 },
      { nx: 0.382, ny: 0.336 },
      { nx: 0.448, ny: 0.314 },
      { nx: 0.535, ny: 0.402 }
    ],
    duration: 26,
    scaleStart: 0.86,
    scaleEnd: 0.64,
    occlusions: [
      { u: 0.49, sigma: 0.082, depth: 0.84 }
    ]
  },
  {
    // Corridor 2: Far high ridge patrol right-to-left disappearing into left cloud horizon
    points: [
      { nx: 0.78, ny: 0.332 },
      { nx: 0.66, ny: 0.288 },
      { nx: 0.55, ny: 0.316 },
      { nx: 0.44, ny: 0.296 },
      { nx: 0.31, ny: 0.374 }
    ],
    duration: 32,
    scaleStart: 0.78,
    scaleEnd: 0.58,
    occlusions: [
      { u: 0.36, sigma: 0.075, depth: 0.78 },
      { u: 0.68, sigma: 0.085, depth: 0.80 }
    ]
  }
];

export class ManorCanvasFX {
  constructor(canvas, parallaxEl) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.parallaxEl = parallaxEl;

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.isCompactViewport = Math.min(this.width, this.height) <= 640;
    this.dpr = Math.min(window.devicePixelRatio || 1, this.isCompactViewport ? 1.5 : 2);
    this.prefersReducedMotion = Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    this.state = {
      timePhase: 'night',
      lightKey: 'night',
      weather: 'clear',
      hearthPower: 1.0
    };

    this.pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    this.stageParallaxY = 0;
    this.backdropVisibility = 1;
    this.ridgeClipY = window.innerHeight + 40;

    // Non-repeating stochastic fire envelope (eliminates mechanical sine loops)
    this.fireState = {
      level: 0.94,
      target: 0.96,
      holdTimer: 0.35,
      swell: 0,
      swellTimer: 2.6 + Math.random() * 2.4,
      popTimer: 4.5 + Math.random() * 5.0
    };

    this.stars = [];
    this.readingStars = [];
    this.shootingStar = null;
    this.embers = [];
    this.pokeEmbers = [];
    this.pokeFlare = 0;
    this.campSmoke = [];
    this.peakPlumes = [];
    this.auroraVeils = [];
    this.cloudShimmers = [];
    this.cloudDrifts = [];
    this.mistSheets = [];
    this.particles = [];

    // Rare hidden distant ancient dragon state (first sighting after 55–95s, then 140–240s)
    this.dragon = null;
    this.dragonCooldown = 55 + Math.random() * 40;
    this.dragonCanvas = document.createElement('canvas');
    this.dragonCanvas.width = 180;
    this.dragonCanvas.height = 110;
    this.dragonCtx = this.dragonCanvas.getContext('2d');

    // Pre-baked soft organic textures (zero flat circles or hard edges)
    this.sprites = {
      snowMid: this.createSnowSprite(28, 0.32),
      snowBokeh: this.createSnowSprite(52, 0.08),
      smoke: this.createSmokeSprite(72),
      auroraVeil: this.createAuroraVeilSprite(260, 110),
      clouds: {}
    };
    this.rebuildCloudSprites('night');

    this.rafId = null;
    this.running = false;
    this.lastTs = 0;

    this.resize();
    this.seedStars();
    this.seedReadingStars();
    this.seedEmbers();
    this.seedCampSmoke();
    this.seedPeakPlumes();
    this.seedAuroraVeils();
    this.seedCloudShimmers();
    this.seedCloudDrifts();
    this.seedMistSheets();
    this.seedWeatherParticles();

    window.addEventListener('resize', () => this.resize());
    window.addEventListener(
      'pointermove',
      (e) => {
        if (!SCENE_ANCHORS.parallaxShiftX && !SCENE_ANCHORS.parallaxShiftY) return;
        this.pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
        this.pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
      },
      { passive: true }
    );

    // Automatically suspend canvas loop when tab is backgrounded to preserve mobile battery
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (this.rafId) {
          cancelAnimationFrame(this.rafId);
          this.rafId = null;
        }
      } else if (this.running && !this.rafId && !this.prefersReducedMotion) {
        this.lastTs = performance.now();
        this.scheduleLoop();
      }
    });
  }

  /* ------------------------------------------------------------------------
     OFFSCREEN PROCEDURAL SOFT TEXTURE BAKING
     ------------------------------------------------------------------------ */
  createSnowSprite(size, coreStop) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    const half = size / 2;
    const grad = g.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    grad.addColorStop(coreStop, 'rgba(255, 255, 255, 0.74)');
    grad.addColorStop(0.68, 'rgba(255, 255, 255, 0.20)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  createSmokeSprite(size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    const puffs = [
      { x: 0.48, y: 0.50, r: 0.42, a: 0.44 },
      { x: 0.35, y: 0.54, r: 0.31, a: 0.32 },
      { x: 0.63, y: 0.46, r: 0.32, a: 0.30 },
      { x: 0.50, y: 0.36, r: 0.27, a: 0.24 }
    ];
    for (const p of puffs) {
      const cx = p.x * size;
      const cy = p.y * size;
      const r = p.r * size;
      const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0, `rgba(255, 255, 255, ${p.a})`);
      grad.addColorStop(0.54, `rgba(255, 255, 255, ${(p.a * 0.32).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
    }
    return c;
  }

  /**
   * Ultra-soft multi-lobe feathered emerald-cyan luminance ribbon brush.
   * Zero vertical rods or hard outlines — gently modulates the real native aurora in alpine-night.webp.
   */
  createAuroraVeilSprite(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    const lobes = [
      { x: 0.34, y: 0.54, rx: 0.30, ry: 0.38, rgb: '72, 232, 184', a: 0.42 },
      { x: 0.52, y: 0.48, rx: 0.34, ry: 0.42, rgb: '88, 240, 198', a: 0.52 },
      { x: 0.68, y: 0.52, rx: 0.28, ry: 0.34, rgb: '64, 206, 192', a: 0.36 },
      { x: 0.50, y: 0.30, rx: 0.26, ry: 0.24, rgb: '122, 178, 224', a: 0.18 }
    ];
    for (const l of lobes) {
      const cx = l.x * w;
      const cy = l.y * h;
      const rx = l.rx * w;
      const ry = l.ry * h;
      g.save();
      g.translate(cx, cy);
      g.scale(1, ry / rx);
      const grad = g.createRadialGradient(0, 0, rx * 0.04, 0, 0, rx);
      grad.addColorStop(0, `rgba(${l.rgb}, ${l.a})`);
      grad.addColorStop(0.45, `rgba(${l.rgb}, ${(l.a * 0.38).toFixed(3)})`);
      grad.addColorStop(0.78, `rgba(${l.rgb}, ${(l.a * 0.09).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${l.rgb}, 0)`);
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, rx, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    return c;
  }

  rebuildCloudSprites(lightKey) {
    if (this.sprites.clouds[lightKey]) return;

    const palette =
      lightKey === 'night'
        ? { top: '164, 194, 228', base: '84, 112, 148' }
        : lightKey === 'golden'
          ? { top: '255, 224, 178', base: '222, 160, 126' }
          : { top: '254, 255, 255', base: '220, 234, 248' };

    const variants = [
      [
        { x: 0.24, y: 0.58, rx: 0.22, ry: 0.25, a: 0.34, hi: false },
        { x: 0.43, y: 0.47, rx: 0.28, ry: 0.32, a: 0.46, hi: true },
        { x: 0.63, y: 0.51, rx: 0.26, ry: 0.28, a: 0.40, hi: true },
        { x: 0.78, y: 0.59, rx: 0.19, ry: 0.22, a: 0.28, hi: false },
        { x: 0.51, y: 0.64, rx: 0.33, ry: 0.21, a: 0.28, hi: false }
      ],
      [
        { x: 0.21, y: 0.56, rx: 0.20, ry: 0.22, a: 0.30, hi: false },
        { x: 0.38, y: 0.52, rx: 0.27, ry: 0.27, a: 0.42, hi: true },
        { x: 0.59, y: 0.46, rx: 0.27, ry: 0.30, a: 0.44, hi: true },
        { x: 0.76, y: 0.56, rx: 0.22, ry: 0.24, a: 0.32, hi: false }
      ],
      [
        { x: 0.29, y: 0.53, rx: 0.26, ry: 0.24, a: 0.38, hi: true },
        { x: 0.52, y: 0.49, rx: 0.31, ry: 0.28, a: 0.46, hi: true },
        { x: 0.73, y: 0.55, rx: 0.22, ry: 0.23, a: 0.32, hi: false },
        { x: 0.46, y: 0.64, rx: 0.29, ry: 0.20, a: 0.26, hi: false }
      ]
    ];

    this.sprites.clouds[lightKey] = variants.map((lobes) => {
      const w = 300;
      const h = 144;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      for (const l of lobes) {
        const cx = l.x * w;
        const cy = l.y * h;
        const rx = l.rx * w;
        const ry = l.ry * h;
        const rgb = l.hi ? palette.top : palette.base;
        g.save();
        g.translate(cx, cy);
        g.scale(1, ry / rx);
        const grad = g.createRadialGradient(0, 0, rx * 0.06, 0, 0, rx);
        grad.addColorStop(0, `rgba(${rgb}, ${l.a})`);
        grad.addColorStop(0.52, `rgba(${rgb}, ${(l.a * 0.40).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        g.fillStyle = grad;
        g.beginPath();
        g.arc(0, 0, rx, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      return c;
    });
  }

  resize() {
    const prevCompact = this.isCompactViewport;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.isCompactViewport = Math.min(this.width, this.height) <= 640;
    this.dpr = Math.min(window.devicePixelRatio || 1, this.isCompactViewport ? 1.5 : 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (prevCompact !== this.isCompactViewport && this.particles.length) {
      this.seedWeatherParticles();
    }
  }

  /**
   * Matches CSS --backdrop-pos-x so object-fit: cover framing & canvas anchors stay pixel-locked
   * across widescreen desktops, square tablets, and portrait smartphones.
   */
  getBackdropPosX() {
    const f = SCENE_ANCHORS.framing;
    if (!f) return 0.5;
    const ratio = this.width / Math.max(1, this.height);
    if (ratio <= f.portraitAspectMax) return f.portraitPosX;
    if (ratio <= f.squareAspectMax) return f.squarePosX;
    return f.desktopPosX;
  }

  /**
   * Smooth non-repeating high-altitude alpine wind + intermittent mountain gusts (0.50 .. 2.25)
   */
  getWind(t) {
    const base =
      0.78 +
      0.32 * Math.sin(t * 0.29) +
      0.22 * Math.sin(t * 0.71 + 1.3) +
      0.12 * Math.sin(t * 1.19 + 2.7);
    const gust = Math.pow(Math.max(0, Math.sin(t * 0.19 - 0.6)), 3) * 0.95;
    const weatherMult =
      this.state.weather === 'rain' ? 1.40 : this.state.weather === 'snow' ? 1.28 : 0.92;
    return (base + gust) * weatherMult;
  }

  /**
   * Maps normalized (0..1, 0..1) image coordinates of the 21:9 (4480 × 1920) alpine master
   * into viewport pixels under object-fit: cover + responsive object-position.
   */
  imgToScreen(nx, ny) {
    const imgRatio = SCENE_ANCHORS.aspectRatio;
    const scaleBoost = SCENE_ANCHORS.parallaxScale;
    const shiftX = SCENE_ANCHORS.parallaxShiftX;
    const shiftY = SCENE_ANCHORS.parallaxShiftY;

    const vw = this.width;
    const vh = this.height;
    const viewRatio = vw / vh;

    let drawW;
    let drawH;
    if (viewRatio > imgRatio) {
      drawW = vw * scaleBoost;
      drawH = (vw / imgRatio) * scaleBoost;
    } else {
      drawH = vh * scaleBoost;
      drawW = vh * imgRatio * scaleBoost;
    }

    const posX = this.getBackdropPosX();
    const offsetX = (vw - drawW) * posX - this.pointer.x * shiftX;
    const offsetY = (vh - drawH) * 0.5 - this.pointer.y * shiftY + this.stageParallaxY;
    return {
      x: offsetX + nx * drawW,
      y: offsetY + ny * drawH,
      drawW,
      drawH
    };
  }

  /**
   * Measured 21:9 snow-peak & cloud-sea skyline contour on the refined 4480 × 1920 assets:
   * Left horizon y ≈ 0.276 -> Central twin snow peaks cresting at ny ≈ 0.260 -> Right peaks y ≈ 0.270..0.285.
   */
  getSkylineY(nx) {
    if (nx < 0.44) return 0.276;
    if (nx < 0.60) {
      const u = (nx - 0.44) / 0.16;
      return 0.276 - Math.sin(u * Math.PI) * 0.016;
    }
    const u = Math.min(1, (nx - 0.60) / 0.40);
    return 0.270 + u * 0.015;
  }

  /**
   * Safe pure-sky upper ceiling for night stars (strictly y: 0.00–0.255, above central twin peaks ny ≈ 0.260).
   */
  getSkyCeiling(nx) {
    return Math.min(0.255, this.getSkylineY(nx) - 0.010);
  }

  setBackdropParallax(stageParallaxY = 0, backdropVisibility = 1, ridgeClipY = null) {
    this.stageParallaxY = stageParallaxY;
    this.backdropVisibility = Math.max(0, Math.min(1, backdropVisibility));
    this.ridgeClipY = ridgeClipY == null ? this.height + 40 : ridgeClipY;
  }

  updateState(snapshot) {
    const nextLightKey =
      snapshot.lightKey ||
      (snapshot.timePhase === 'sunrise' || snapshot.timePhase === 'sunset'
        ? 'golden'
        : snapshot.timePhase === 'dusk' || snapshot.timePhase === 'night'
          ? 'night'
          : 'day');

    const needReseed =
      snapshot.weather !== this.state.weather ||
      nextLightKey !== this.state.lightKey ||
      snapshot.timePhase !== this.state.timePhase;

    this.state = {
      timePhase: snapshot.timePhase,
      lightKey: nextLightKey,
      weather: snapshot.weather,
      hearthPower: snapshot.phaseMeta?.hearthPower ?? 0
    };

    this.rebuildCloudSprites(nextLightKey);

    if (needReseed) {
      this.seedWeatherParticles();
    }
  }

  /* ------------------------------------------------------------------------
     ORGANIC STOCHASTIC FIRE ENVELOPE & INTERACTIVE CAMPFIRE POKE
     ------------------------------------------------------------------------ */
  updateFireState(dt, wind, isLit) {
    const f = this.fireState;
    f.holdTimer -= dt;
    if (f.holdTimer <= 0) {
      // Irregular wood-flame brightness targets (never periodic)
      f.holdTimer = 0.16 + Math.random() * 0.56;
      const windDip = Math.max(0, wind - 1.35) * 0.09;
      f.target = 0.76 + Math.random() * 0.34 - windDip;
    }
    f.level += (f.target - f.level) * Math.min(1, dt * 6.2);

    // Occasional gentle wood-knot flare swell
    f.swellTimer -= dt;
    if (f.swellTimer <= 0) {
      f.swellTimer = 2.4 + Math.random() * 4.8;
      f.swell = Math.min(0.32, f.swell + 0.10 + Math.random() * 0.16);
    }
    f.swell *= Math.exp(-dt * 2.5);

    // Occasional quiet natural spark cluster popping off a burning log
    if (isLit && SCENE_FEATURES.campfireEnhance) {
      f.popTimer -= dt;
      if (f.popTimer <= 0) {
        f.popTimer = 4.6 + Math.random() * 7.2;
        if (this.pokeEmbers.length < 24) {
          const cluster = 2 + Math.floor(Math.random() * 3);
          const { nx, ny } = SCENE_ANCHORS.campfire;
          for (let i = 0; i < cluster; i++) {
            const sx = nx + (Math.random() - 0.5) * 0.012;
            const sy = ny + (Math.random() - 0.5) * 0.008;
            this.pokeEmbers.push({
              nx: sx,
              ny: sy,
              prevNx: sx,
              prevNy: sy,
              vx: 0.002 + Math.random() * 0.011,
              vy: -(0.024 + Math.random() * 0.028),
              size: 0.72 + Math.random() * 0.62,
              bright: Math.random() > 0.45,
              life: 0,
              maxLife: 1.35 + Math.random() * 1.15,
              wobble: Math.random() * Math.PI * 2,
              wobbleFreq: 2.2 + Math.random() * 2.8
            });
          }
          f.swell = Math.min(0.32, f.swell + 0.09);
        }
      }
    }
  }

  isNearCampfire(clientX, clientY) {
    if (!SCENE_FEATURES.campfirePoke) return false;
    if (this.state.lightKey === 'day' || this.state.hearthPower <= 0.1) return false;
    const isZen = document.body.classList.contains('is-zen');
    const stageVis = isZen ? 1 : this.backdropVisibility;
    if (stageVis < 0.35) return false;

    const fire = this.imgToScreen(SCENE_ANCHORS.campfire.nx, SCENE_ANCHORS.campfire.ny);
    if (!isZen && fire.y > this.ridgeClipY - 10) return false;

    const dx = clientX - fire.x;
    const dy = clientY - fire.y;
    const radius = Math.max(48, Math.min(82, Math.min(this.width, this.height) * 0.085));
    return dx * dx + dy * dy <= radius * radius;
  }

  pokeCampfireAt(clientX, clientY) {
    if (!this.isNearCampfire(clientX, clientY)) return false;
    const count = 20 + Math.floor(Math.random() * 8);
    const { nx, ny } = SCENE_ANCHORS.campfire;
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.1;
      const speed = 0.026 + Math.random() * 0.052;
      const sx = nx + (Math.random() - 0.5) * 0.015;
      const sy = ny + (Math.random() - 0.5) * 0.009;
      this.pokeEmbers.push({
        nx: sx,
        ny: sy,
        prevNx: sx,
        prevNy: sy,
        vx: Math.cos(angle) * speed * 0.56 + 0.007,
        vy: Math.sin(angle) * speed * 1.42,
        size: 0.90 + Math.random() * 1.05,
        bright: Math.random() > 0.38,
        life: 0,
        maxLife: 1.05 + Math.random() * 1.15,
        wobble: Math.random() * Math.PI * 2,
        wobbleFreq: 3.2 + Math.random() * 3.4
      });
    }
    this.pokeFlare = 1.0;
    return true;
  }

  /**
   * Triggers a distant ancient dragon pass along one of the alpine valley corridors.
   * Exposed via window.__MANOR_FX__.spawnDragon(corridorIdx) for inspection.
   */
  spawnDragon(corridorIdx = null) {
    const isPortrait = this.width / Math.max(1, this.height) <= 0.85;
    let idx;
    if (typeof corridorIdx === 'number' && corridorIdx >= 0 && corridorIdx < DRAGON_CORRIDORS.length) {
      idx = corridorIdx;
    } else if (isPortrait) {
      // On portrait phones, pick Corridor 1 (visible across x: 0.27..0.47) 75% of the time
      idx = Math.random() < 0.75 ? 1 : 2;
    } else {
      idx = Math.floor(Math.random() * DRAGON_CORRIDORS.length);
    }

    const c = DRAGON_CORRIDORS[idx];
    const startPt = c.points[0];
    const endPt = c.points[c.points.length - 1];
    this.dragon = {
      corridorIdx: idx,
      corridor: c,
      dir: endPt.nx >= startPt.nx ? 1 : -1,
      u: 0,
      duration: c.duration * (0.9 + Math.random() * 0.22),
      flapPhase: Math.random() * Math.PI * 2,
      glideClock: 0,
      glideDuration: 4.5 + Math.random() * 3.2,
      glideState: Math.random() > 0.4 ? 'glide' : 'flap',
      altSeed: Math.random() * Math.PI * 2
    };
  }

  /* ------------------------------------------------------------------------
     SEEDING POOLS
     ------------------------------------------------------------------------ */
  seedStars() {
    const count = 42;
    this.stars = [];
    for (let i = 0; i < count; i++) {
      const nx = 0.02 + Math.random() * 0.96;
      const ceiling = this.getSkyCeiling(nx);
      const ny = 0.012 + Math.random() * Math.max(0.04, ceiling - 0.012);
      const tintPick = Math.random();
      this.stars.push({
        nx,
        ny,
        r: 0.45 + Math.random() * 0.72,
        phase: Math.random() * Math.PI * 2,
        speed: 0.42 + Math.random() * 1.1,
        alpha: 0.26 + Math.random() * 0.44,
        rgb:
          tintPick < 0.64
            ? '234, 244, 255'
            : tintPick < 0.86
              ? '254, 246, 232'
              : '190, 230, 255'
      });
    }
  }

  seedReadingStars() {
    // Sparse high-altitude starlight softly visible along outer & upper margins in night reading mode
    this.readingStars = Array.from({ length: 22 }, (_, i) => {
      const side = i % 2 === 0 ? 0.02 + Math.random() * 0.26 : 0.72 + Math.random() * 0.26;
      return {
        vx: i < 6 ? 0.14 + Math.random() * 0.72 : side,
        vy: i < 6 ? 0.08 + Math.random() * 0.14 : 0.08 + Math.random() * 0.56,
        r: 0.5 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        speed: 0.35 + Math.random() * 0.85,
        alpha: 0.16 + Math.random() * 0.24
      };
    });
  }

  seedEmbers() {
    // Quiet, unhurried embers with staggered rest periods so sparks rise sporadically, not as a fountain
    this.embers = Array.from({ length: 12 }, (_, i) => {
      const e = this.makeEmber(true);
      e.rest = i < 4 ? 0 : 0.8 + Math.random() * 4.4;
      return e;
    });
  }

  makeEmber(randomLife = false) {
    const isBright = Math.random() > 0.5;
    const { nx: fireX, ny: fireY } = SCENE_ANCHORS.campfire;
    const nx = fireX - 0.007 + Math.random() * 0.014;
    const ny = fireY - 0.006 + Math.random() * 0.012;
    return {
      nx,
      ny,
      prevNx: nx,
      prevNy: ny,
      vx: 0.002 + Math.random() * 0.009,
      vy: -(0.018 + Math.random() * (isBright ? 0.030 : 0.020)),
      size: isBright ? 0.78 + Math.random() * 0.68 : 0.88 + Math.random() * 0.75,
      bright: isBright,
      life: randomLife ? Math.random() * 1.8 : 0,
      maxLife: isBright ? 1.35 + Math.random() * 1.15 : 1.75 + Math.random() * 1.35,
      rest: 0,
      wobble: Math.random() * Math.PI * 2,
      wobbleFreq: 2.1 + Math.random() * 2.9
    };
  }

  seedCampSmoke() {
    this.campSmoke = Array.from({ length: 6 }, (_, i) => ({
      age: (i / 6) * 5.8,
      maxAge: 5.0 + Math.random() * 2.4,
      drift: Math.random() * Math.PI * 2,
      scale: 0.74 + Math.random() * 0.52,
      rot: Math.random() * Math.PI * 2
    }));
  }

  seedPeakPlumes() {
    this.peakPlumes = [];
    for (const peak of SCENE_ANCHORS.snowPeaks) {
      const puffsPerPeak = 6;
      for (let i = 0; i < puffsPerPeak; i++) {
        this.peakPlumes.push({
          peakNx: peak.nx,
          peakNy: peak.ny,
          peakScale: peak.scale,
          peakStrength: peak.strength,
          age: (i / puffsPerPeak) * 4.6,
          maxAge: 3.8 + Math.random() * 1.9,
          spread: (Math.random() - 0.5) * 0.0035,
          lift: -0.0018 + Math.random() * 0.0052,
          seed: Math.random() * Math.PI * 2
        });
      }
    }
  }

  seedAuroraVeils() {
    // 7 ultra-soft drifting light waves riding strictly along the native aurora wings
    this.auroraVeils = [
      { wing: 'left', u: 0.14, speed: 0.013, scaleW: 0.22, scaleH: 0.095, rot: 0.24, period: 23, phase: 0.4, alpha: 0.082 },
      { wing: 'left', u: 0.54, speed: 0.011, scaleW: 0.24, scaleH: 0.105, rot: 0.22, period: 31, phase: 2.3, alpha: 0.074 },
      { wing: 'left', u: 0.82, speed: 0.015, scaleW: 0.18, scaleH: 0.085, rot: 0.26, period: 41, phase: 4.1, alpha: 0.064 },
      { wing: 'rightUpper', u: 0.22, speed: 0.012, scaleW: 0.22, scaleH: 0.098, rot: -0.34, period: 29, phase: 1.2, alpha: 0.086 },
      { wing: 'rightUpper', u: 0.68, speed: 0.016, scaleW: 0.21, scaleH: 0.092, rot: -0.30, period: 37, phase: 3.6, alpha: 0.072 },
      { wing: 'rightLower', u: 0.26, speed: 0.010, scaleW: 0.23, scaleH: 0.088, rot: -0.22, period: 43, phase: 0.9, alpha: 0.068 },
      { wing: 'rightLower', u: 0.72, speed: 0.014, scaleW: 0.20, scaleH: 0.082, rot: -0.20, period: 53, phase: 4.8, alpha: 0.060 }
    ];
  }

  seedCloudShimmers() {
    // 6 glacial, ultra-low-opacity vapor veils strictly inside the lower-mid cloud chasm (y: 0.56..0.77)
    this.cloudShimmers = Array.from({ length: 6 }, (_, i) => ({
      variant: i % 3,
      nx: 0.12 + (i / 6) * 0.82,
      ny: 0.57 + (i % 3) * 0.065 + Math.random() * 0.035,
      wScale: 0.22 + Math.random() * 0.12,
      speed: 0.0022 + Math.random() * 0.0020,
      alpha: 0.052 + Math.random() * 0.034,
      phase: Math.random() * Math.PI * 2,
      period: 29 + i * 7
    }));
  }

  seedCloudDrifts() {
    // Used ONLY when weather === 'mist' (or if legacy cloudDrift is explicitly toggled on)
    this.cloudDrifts = Array.from({ length: 18 }, (_, i) => {
      const layer = i < 7 ? 0 : 1;
      return {
        layer,
        variant: i % 3,
        nx: (i / 18) * 1.38 - 0.19,
        ny: layer === 0 ? 0.38 + Math.random() * 0.14 : 0.52 + Math.random() * 0.30,
        wScale: layer === 0 ? 0.19 + Math.random() * 0.14 : 0.24 + Math.random() * 0.18,
        speed: layer === 0 ? 0.0065 + Math.random() * 0.0045 : 0.011 + Math.random() * 0.007,
        alpha: layer === 0 ? 0.24 + Math.random() * 0.14 : 0.30 + Math.random() * 0.16,
        phase: Math.random() * Math.PI * 2
      };
    });
  }

  seedMistSheets() {
    this.mistSheets = Array.from({ length: 9 }, (_, i) => ({
      variant: i % 3,
      nx: (i / 9) * 1.44 - 0.22,
      ny: 0.30 + (i % 4) * 0.17 + Math.random() * 0.07,
      wScale: 0.42 + Math.random() * 0.26,
      speed: 0.013 + Math.random() * 0.010,
      alpha: 0.36 + Math.random() * 0.20,
      phase: Math.random() * Math.PI * 2
    }));
  }

  seedWeatherParticles() {
    const { weather } = this.state;
    const density = this.isCompactViewport ? 0.62 : 1.0;
    this.particles = [];

    if (weather === 'snow') {
      const farCount = Math.round(108 * density);
      const midCount = Math.round(76 * density);
      const nearCount = Math.round(16 * density);

      for (let i = 0; i < farCount; i++) {
        this.particles.push({
          kind: 'snow-far',
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          r: 0.65 + Math.random() * 0.65,
          speedY: 18 + Math.random() * 18,
          speedX: 26 + Math.random() * 24,
          wobble: Math.random() * Math.PI * 2,
          wobbleAmp: 8 + Math.random() * 10,
          alpha: 0.22 + Math.random() * 0.22
        });
      }
      for (let i = 0; i < midCount; i++) {
        const d = Math.random();
        this.particles.push({
          kind: 'snow-mid',
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          size: 3.6 + d * 4.2,
          speedY: 36 + d * 36,
          speedX: 40 + d * 36,
          wobble: Math.random() * Math.PI * 2,
          wobbleAmp: 14 + d * 15,
          alpha: 0.40 + d * 0.36
        });
      }
      for (let i = 0; i < nearCount; i++) {
        this.particles.push({
          kind: 'snow-near',
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          size: 12 + Math.random() * 10,
          speedY: 76 + Math.random() * 52,
          speedX: 64 + Math.random() * 48,
          wobble: Math.random() * Math.PI * 2,
          wobbleAmp: 20 + Math.random() * 16,
          alpha: 0.12 + Math.random() * 0.11
        });
      }
      return;
    }

    if (weather === 'rain') {
      const farCount = Math.round(118 * density);
      const nearCount = Math.round(98 * density);

      for (let i = 0; i < farCount; i++) {
        this.particles.push({
          kind: 'rain-far',
          x: Math.random() * (this.width + 320) - 160,
          y: Math.random() * this.height,
          len: 14 + Math.random() * 14,
          speed: 620 + Math.random() * 280,
          width: 0.62 + Math.random() * 0.28,
          alpha: 0.13 + Math.random() * 0.14
        });
      }
      for (let i = 0; i < nearCount; i++) {
        this.particles.push({
          kind: 'rain-near',
          x: Math.random() * (this.width + 380) - 190,
          y: Math.random() * this.height,
          len: 28 + Math.random() * 32,
          speed: 920 + Math.random() * 440,
          width: 0.92 + Math.random() * 0.50,
          alpha: 0.26 + Math.random() * 0.26
        });
      }
      return;
    }

    if (weather === 'mist') {
      const count = Math.round(38 * density);
      for (let i = 0; i < count; i++) {
        this.particles.push({
          kind: 'spindrift',
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          r: 0.75 + Math.random() * 0.95,
          vx: 18 + Math.random() * 24,
          vy: (Math.random() - 0.5) * 7,
          alpha: 0.14 + Math.random() * 0.16,
          phase: Math.random() * Math.PI * 2
        });
      }
      return;
    }

    // Clear weather: ultra-quiet high-altitude crystalline ice-dust
    const count = Math.round(22 * density);
    for (let i = 0; i < count; i++) {
      this.particles.push({
        kind: 'spindrift',
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        r: 0.55 + Math.random() * 0.68,
        vx: 16 + Math.random() * 22,
        vy: -3 + Math.random() * 9,
        alpha: 0.11 + Math.random() * 0.14,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  scheduleLoop() {
    const loop = (ts) => {
      if (!this.running || document.hidden) {
        this.rafId = null;
        return;
      }
      const dt = Math.min((ts - this.lastTs) / 1000, 0.05);
      this.lastTs = ts;
      this.render(ts / 1000, dt);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  start() {
    this.running = true;
    this.lastTs = performance.now();
    if (this.prefersReducedMotion) {
      // Render a single calm atmospheric frame when user prefers reduced motion
      this.render(0, 0);
      return;
    }
    this.scheduleLoop();
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  /* ------------------------------------------------------------------------
     FEATURE RENDERERS (GOVERNED BY SCENE_FEATURES)
     ------------------------------------------------------------------------ */

  /**
   * 1. Photographic Aurora Flow — ultra-soft luminance veils drifting along native aurora arcs.
   * Zero vertical rods, zero synthetic overlays on open dark sky.
   */
  renderAuroraFlow(ctx, t, dt, skyMask, phaseBoost) {
    if (!SCENE_FEATURES.auroraFlow || skyMask <= 0.06) return;

    ctx.save();
    // Clip strictly above the snow-peak skyline contour
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(this.width, 0);
    const samples = 24;
    for (let i = samples; i >= 0; i--) {
      const nx = i / samples;
      const p = this.imgToScreen(nx, this.getSkylineY(nx) - 0.008);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.clip();

    ctx.globalCompositeOperation = 'screen';

    for (const v of this.auroraVeils) {
      v.u += v.speed * dt;
      if (v.u > 1.05) v.u = -0.05;

      const wing = SCENE_ANCHORS.auroraWings[v.wing];
      if (!wing) continue;

      const uClamped = Math.max(0, Math.min(1, v.u));
      const endFade = Math.sin(uClamped * Math.PI);
      if (endFade <= 0.03) continue;

      const pt = evalPolyline(wing.points, uClamped);
      const gentleDriftY = Math.sin((t * Math.PI * 2) / v.period + v.phase) * 0.0065;
      const pos = this.imgToScreen(pt.nx, pt.ny + gentleDriftY);

      const breath = 0.45 + 0.55 * Math.sin((t * Math.PI * 2) / v.period + v.phase);
      const alpha = v.alpha * endFade * breath * skyMask * phaseBoost;
      if (alpha <= 0.004) continue;

      const w = pos.drawW * v.scaleW * (0.92 + 0.14 * breath);
      const h = pos.drawH * v.scaleH * (0.94 + 0.12 * Math.cos(t * 0.22 + v.phase));

      ctx.save();
      ctx.globalAlpha = Math.min(0.14, alpha);
      ctx.translate(pos.x, pos.y);
      ctx.rotate(v.rot + Math.sin(t * 0.16 + v.phase) * 0.04);
      ctx.drawImage(this.sprites.auroraVeil, -w * 0.5, -h * 0.5, w, h);
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * 2. Time-Specific Wonders:
   * - Daytime: delicate high-altitude spindrift snow plumes streaming off 5 real alpine peak crests
   * - Golden Hour: 3 whisper-soft shortened diagonal Tyndall shafts from real sun (0.1273, 0.2273)
   */
  renderTimeWonders(ctx, t, dt, wind, lightKey, weather, stageVis) {
    if (!SCENE_FEATURES.timeWonders || stageVis <= 0.06 || weather === 'rain') return;

    if (lightKey === 'day') {
      const weatherScale = weather === 'snow' ? 1.35 : weather === 'mist' ? 0.65 : 1.0;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      for (const puff of this.peakPlumes) {
        puff.age += dt * (0.70 + wind * 0.32);
        if (puff.age >= puff.maxAge) {
          puff.age = 0;
          puff.spread = (Math.random() - 0.5) * 0.0035;
          puff.lift = -0.0018 + Math.random() * 0.0052;
        }
        const p = puff.age / puff.maxAge;
        const nx = puff.peakNx + p * (0.042 + wind * 0.015) * puff.peakScale;
        const ny =
          puff.peakNy +
          puff.spread +
          p * puff.lift +
          Math.sin(t * 1.3 + puff.seed + p * 4.0) * 0.002 * p;

        const pos = this.imgToScreen(nx, ny);
        const w = (13 + p * 50) * puff.peakScale;
        const h = (5.0 + p * 14) * puff.peakScale;
        const alpha =
          Math.sin(p * Math.PI) *
          (1 - p * 0.38) *
          0.22 *
          puff.peakStrength *
          weatherScale *
          stageVis;
        if (alpha <= 0.006) continue;

        ctx.save();
        ctx.globalAlpha = Math.min(0.38, alpha);
        ctx.translate(pos.x, pos.y);
        ctx.rotate(0.06 + puff.lift * 4);
        ctx.drawImage(this.sprites.smoke, -w * 0.35, -h * 0.5, w, h);
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    if (lightKey === 'golden') {
      const mistSoft = weather === 'mist' ? 0.58 : weather === 'snow' ? 0.45 : 1.0;
      const sunPos = this.imgToScreen(SCENE_ANCHORS.sun.nx, SCENE_ANCHORS.sun.ny);

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      const coronaPulse = 0.78 + 0.22 * Math.sin(t * 0.46);
      const coronaR = sunPos.drawW * 0.072;
      const coronaGrad = ctx.createRadialGradient(sunPos.x, sunPos.y, 2, sunPos.x, sunPos.y, coronaR);
      const coronaA = 0.068 * coronaPulse * mistSoft * stageVis;
      coronaGrad.addColorStop(0, `rgba(255, 244, 212, ${coronaA.toFixed(3)})`);
      coronaGrad.addColorStop(0.4, `rgba(255, 206, 142, ${(coronaA * 0.46).toFixed(3)})`);
      coronaGrad.addColorStop(1, 'rgba(255, 192, 120, 0)');
      ctx.fillStyle = coronaGrad;
      ctx.beginPath();
      ctx.arc(sunPos.x, sunPos.y, coronaR, 0, Math.PI * 2);
      ctx.fill();

      const shafts = [
        { angle: 0.20, spread: 0.050, lenFrac: 0.34, period: 13.7, phase: 0.3, alpha: 0.046 },
        { angle: 0.38, spread: 0.060, lenFrac: 0.40, period: 17.3, phase: 2.1, alpha: 0.054 },
        { angle: 0.56, spread: 0.052, lenFrac: 0.31, period: 21.1, phase: 4.2, alpha: 0.040 }
      ];

      for (const sh of shafts) {
        const breath = 0.52 + 0.48 * Math.sin((t * Math.PI * 2) / sh.period + sh.phase);
        const angleDrift = Math.sin(t * 0.16 + sh.phase) * 0.013;
        const a0 = sh.angle + angleDrift;
        const rayLen = sunPos.drawW * sh.lenFrac;
        const beamAlpha = sh.alpha * breath * mistSoft * stageVis;
        if (beamAlpha <= 0.002) continue;

        ctx.save();
        ctx.translate(sunPos.x, sunPos.y);
        ctx.rotate(a0);

        const layers = [
          { wMult: 1.0, aMult: 0.34 },
          { wMult: 0.62, aMult: 0.44 },
          { wMult: 0.28, aMult: 0.32 }
        ];
        for (const ly of layers) {
          const halfFar = Math.tan(sh.spread * ly.wMult) * rayLen;
          const halfNear = sunPos.drawW * 0.012 * ly.wMult;
          const grad = ctx.createLinearGradient(0, 0, rayLen, 0);
          const aPeak = beamAlpha * ly.aMult;
          grad.addColorStop(0, `rgba(255, 236, 194, ${(aPeak * 0.72).toFixed(3)})`);
          grad.addColorStop(0.22, `rgba(255, 214, 152, ${aPeak.toFixed(3)})`);
          grad.addColorStop(0.58, `rgba(255, 196, 130, ${(aPeak * 0.34).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(255, 184, 118, 0)');

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(0, -halfNear);
          ctx.lineTo(rayLen, -halfFar);
          ctx.lineTo(rayLen, halfFar);
          ctx.lineTo(0, halfNear);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  /**
   * 3. Rare Hidden Easter Egg: Distant Ancient Dragon Weaving Through Peaks & Clouds
   * Rendered solidly into an offscreen buffer first, then composited once at unified atmospheric
   * alpha — zero wing/torso overlap seams, fading naturally in and out of distant peak mist.
   */
  renderDistantDragon(ctx, t, dt, lightKey, weather, stageVis) {
    if (!SCENE_FEATURES.distantDragon) return;
    if (stageVis < 0.25 || weather === 'rain' || weather === 'mist') return;

    if (!this.dragon) {
      this.dragonCooldown -= dt;
      if (this.dragonCooldown <= 0) {
        this.spawnDragon();
      }
      return;
    }

    const d = this.dragon;
    d.u += dt / d.duration;
    if (d.u >= 1) {
      this.dragon = null;
      this.dragonCooldown = 140 + Math.random() * 100; // Rare sighting: every ~2.3 to 4 minutes
      return;
    }

    d.glideClock += dt;
    if (d.glideClock >= d.glideDuration) {
      d.glideClock = 0;
      d.glideState = d.glideState === 'flap' ? 'glide' : 'flap';
      d.glideDuration =
        d.glideState === 'glide' ? 4.2 + Math.random() * 3.6 : 3.2 + Math.random() * 2.4;
    }

    // Heavy, unhurried ancient-dragon wingbeat vs motionless soaring glide
    const flapSpeed = d.glideState === 'flap' ? 2.45 : 0.32;
    d.flapPhase += dt * flapSpeed;

    const pt = evalPolyline(d.corridor.points, d.u);
    const ptAhead = evalPolyline(d.corridor.points, Math.min(1, d.u + 0.02));
    const altSway = Math.sin(t * 0.45 + d.altSeed) * 0.0045;
    const pos = this.imgToScreen(pt.nx, pt.ny + altSway);
    const posAhead = this.imgToScreen(ptAhead.nx, ptAhead.ny + altSway);

    // Smooth entry/exit cloud dissolution + intermittent ridge/mist occlusion ("时隐时现")
    const entryFade = Math.min(1, d.u / 0.16);
    const exitFade = Math.min(1, (1 - d.u) / 0.22);
    let mistOcclusion = 1.0;
    for (const oc of d.corridor.occlusions) {
      const dist = (d.u - oc.u) / oc.sigma;
      mistOcclusion *= 1 - oc.depth * Math.exp(-dist * dist);
    }

    const snowDamp = weather === 'snow' ? 0.62 : 1.0;
    const periodMaxAlpha = lightKey === 'day' ? 0.34 : lightKey === 'golden' ? 0.42 : 0.46;
    const finalAlpha = periodMaxAlpha * entryFade * exitFade * mistOcclusion * snowDamp * stageVis;
    if (finalAlpha <= 0.014) return;

    // Perspective shrink as the dragon glides further into distant clouds
    const perspectiveScale = d.corridor.scaleStart + (d.corridor.scaleEnd - d.corridor.scaleStart) * d.u;
    const unit = Math.max(8.5, Math.min(14.5, pos.drawH * 0.0125)) * perspectiveScale;

    // Solid silhouette fill color tuned to distant mountain aerial perspective
    const solidFill =
      lightKey === 'day'
        ? '#334b66'
        : lightKey === 'golden'
          ? '#4b362f'
          : '#0d1929';
    const rimStroke =
      lightKey === 'golden'
        ? 'rgba(255, 206, 152, 0.55)'
        : lightKey === 'night'
          ? 'rgba(130, 204, 192, 0.34)'
          : 'rgba(220, 236, 250, 0.32)';

    const flap = d.glideState === 'glide' ? 0.14 * Math.sin(d.flapPhase) : Math.sin(d.flapPhase);
    const wingLift = flap * unit * 0.88;
    const tipLag = Math.sin(d.flapPhase - 0.68) * unit * 0.46;
    const tailWave = Math.sin(t * 1.7 + d.altSeed) * unit * 0.05;

    // Render flattened 100%-opaque silhouette onto offscreen buffer first (eliminates overlap seams)
    const buf = this.dragonCanvas;
    const g = this.dragonCtx;
    g.clearRect(0, 0, buf.width, buf.height);
    g.save();
    g.translate(buf.width * 0.5, buf.height * 0.55);
    g.scale(d.dir, 1);

    // Slight natural pitch along flight tangent
    const dxScreen = (posAhead.x - pos.x) * d.dir;
    const dyScreen = posAhead.y - pos.y;
    const tangentPitch = Math.max(-0.22, Math.min(0.22, Math.atan2(dyScreen, Math.max(8, dxScreen)) * 0.55));
    g.rotate(tangentPitch);

    g.fillStyle = solidFill;

    // Sinuous body: horned skull -> S-neck -> chest -> long tapered wyvern tail
    g.beginPath();
    g.moveTo(unit * 1.18, -unit * 0.05);
    g.lineTo(unit * 0.94, -unit * 0.13);
    g.lineTo(unit * 0.82, -unit * 0.21);
    g.lineTo(unit * 0.85, -unit * 0.09);
    g.quadraticCurveTo(unit * 0.54, -unit * 0.03, unit * 0.24, -unit * 0.10);
    g.quadraticCurveTo(-unit * 0.22, -unit * 0.11, -unit * 0.86, -unit * 0.02);
    g.quadraticCurveTo(-unit * 1.42, unit * 0.05, -unit * 1.98, unit * 0.02 + tailWave);
    g.lineTo(-unit * 1.76, unit * 0.09 + tailWave * 0.8);
    g.quadraticCurveTo(-unit * 1.16, unit * 0.08, -unit * 0.30, unit * 0.09);
    g.quadraticCurveTo(unit * 0.22, unit * 0.13, unit * 0.68, unit * 0.04);
    g.quadraticCurveTo(unit * 0.96, unit * 0.04, unit * 1.18, -unit * 0.05);
    g.closePath();
    g.fill();

    // Far sweeping wing
    g.beginPath();
    g.moveTo(unit * 0.22, -unit * 0.06);
    g.quadraticCurveTo(unit * 0.06, -unit * 0.56 - wingLift * 0.52, -unit * 0.44, -unit * 0.98 - wingLift * 0.82 - tipLag * 0.38);
    g.quadraticCurveTo(-unit * 0.34, -unit * 0.50 - wingLift * 0.40, -unit * 0.62, -unit * 0.40 - wingLift * 0.28);
    g.quadraticCurveTo(-unit * 0.34, -unit * 0.20 - wingLift * 0.14, -unit * 0.22, -unit * 0.04);
    g.closePath();
    g.fill();

    // Primary foreground articulated wing
    g.beginPath();
    g.moveTo(unit * 0.30, 0);
    g.quadraticCurveTo(unit * 0.16, -unit * 0.62 - wingLift, -unit * 0.54, -unit * 1.16 - wingLift * 1.08 - tipLag);
    g.quadraticCurveTo(-unit * 0.46, -unit * 0.66 - wingLift * 0.60, -unit * 0.84, -unit * 0.54 - wingLift * 0.40);
    g.quadraticCurveTo(-unit * 0.54, -unit * 0.30 - wingLift * 0.18, -unit * 0.66, -unit * 0.12 - wingLift * 0.06);
    g.quadraticCurveTo(-unit * 0.32, -unit * 0.01, -unit * 0.22, unit * 0.06);
    g.closePath();
    g.fill();

    // Hair-thin sky/sun rim along leading wing crest
    g.strokeStyle = rimStroke;
    g.lineWidth = 0.65;
    g.beginPath();
    g.moveTo(unit * 0.30, 0);
    g.quadraticCurveTo(unit * 0.16, -unit * 0.62 - wingLift, -unit * 0.54, -unit * 1.16 - wingLift * 1.08 - tipLag);
    g.stroke();
    g.restore();

    // Composite flattened silhouette once with unified atmospheric haze alpha
    ctx.save();
    ctx.globalAlpha = finalAlpha;
    ctx.drawImage(buf, pos.x - buf.width * 0.5, pos.y - buf.height * 0.55);
    ctx.restore();
  }

  /**
   * 4. Glacial Lower-Chasm Cloud Shimmer — whisper-subtle breathing motion strictly inside
   * the soft lower-mid valley cloud basin (never obscuring crisp upper snow peaks).
   */
  renderCloudShimmer(ctx, t, dt, wind, lightKey, stageVis) {
    if (!SCENE_FEATURES.cloudShimmer || stageVis <= 0.06) return;
    const cloudSet = this.sprites.clouds[lightKey] || this.sprites.clouds.night;
    const toneScale = lightKey === 'day' ? 0.68 : lightKey === 'golden' ? 0.84 : 0.92;

    ctx.save();
    if (lightKey === 'day') {
      ctx.globalCompositeOperation = 'screen';
    }
    for (const c of this.cloudShimmers) {
      c.nx += c.speed * (0.75 + wind * 0.25) * dt;
      if (c.nx > 1.14) c.nx = -0.14;

      const breath = 0.55 + 0.45 * Math.sin((t * Math.PI * 2) / c.period + c.phase);
      const edgeFade = Math.sin(Math.max(0, Math.min(1, (c.nx + 0.12) / 1.24)) * Math.PI);
      const alpha = c.alpha * toneScale * breath * edgeFade * stageVis;
      if (alpha <= 0.005) continue;

      const pos = this.imgToScreen(c.nx, c.ny + Math.sin(t * 0.16 + c.phase) * 0.003);
      const w = pos.drawW * c.wScale;
      const h = w * (144 / 300);

      ctx.globalAlpha = Math.min(0.11, alpha);
      ctx.drawImage(cloudSet[c.variant], pos.x - w * 0.5, pos.y - h * 0.5, w, h);
    }
    ctx.restore();
  }

  /**
   * 5. Dynamic Warm Campfire Bounce on Nearby Cliff Granite & Dragonborn Armor
   */
  renderCampfireRockBounce(ctx, fireEnvelope, lightKey, hearthPower, campVis) {
    const bounce = SCENE_ANCHORS.campfireBounce;
    if (!bounce) return;

    const baseStrength =
      (lightKey === 'night' ? 0.21 : 0.12) * hearthPower * fireEnvelope * campVis;
    if (baseStrength <= 0.008) return;

    const patches = [
      { ...bounce.leftRock, mult: 0.85, rgbCore: '255, 168, 78', rgbMid: '220, 96, 30' },
      { ...bounce.stoneRim, mult: 1.05, rgbCore: '255, 188, 98', rgbMid: '228, 108, 34' },
      { ...bounce.dragonbornRim, mult: 0.78, rgbCore: '255, 174, 84', rgbMid: '214, 92, 28' }
    ];

    ctx.save();
    // soft-light organically modulates real rock/armor luminance without creating hazy flat fog
    ctx.globalCompositeOperation = 'soft-light';
    for (const p of patches) {
      const pos = this.imgToScreen(p.nx, p.ny);
      const rx = pos.drawW * p.rx * (0.94 + fireEnvelope * 0.08);
      const ry = pos.drawH * p.ry * (0.94 + fireEnvelope * 0.08);
      const a = Math.min(0.36, baseStrength * p.mult);

      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(p.rot);
      ctx.scale(1, ry / Math.max(1, rx));
      const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
      grad.addColorStop(0, `rgba(${p.rgbCore}, ${a.toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(${p.rgbMid}, ${(a * 0.45).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${p.rgbMid}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     MAIN RENDER LOOP
     ------------------------------------------------------------------------ */
  render(t, dt) {
    const wind = this.getWind(t);

    // Pointer parallax stays completely inactive when shift=0 & scale=1.0 (native sharpness)
    const hasPointerParallax =
      SCENE_ANCHORS.parallaxShiftX !== 0 ||
      SCENE_ANCHORS.parallaxShiftY !== 0 ||
      SCENE_ANCHORS.parallaxScale !== 1;
    if (hasPointerParallax) {
      this.pointer.x += (this.pointer.tx - this.pointer.x) * Math.min(1, dt * 4.2);
      this.pointer.y += (this.pointer.ty - this.pointer.y) * Math.min(1, dt * 4.2);
      if (this.parallaxEl) {
        const tx = (-this.pointer.x * SCENE_ANCHORS.parallaxShiftX).toFixed(2);
        const ty = (-this.pointer.y * SCENE_ANCHORS.parallaxShiftY).toFixed(2);
        this.parallaxEl.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${SCENE_ANCHORS.parallaxScale})`;
      }
    } else if (this.parallaxEl && this.parallaxEl.style.transform) {
      this.parallaxEl.style.transform = '';
    }

    if (this.pokeFlare > 0) {
      this.pokeFlare = Math.max(0, this.pokeFlare - dt * 1.25);
    }

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    const { timePhase, lightKey, weather, hearthPower } = this.state;
    const isLightTone = document.documentElement.dataset.tone === 'light';
    const isZen = document.body.classList.contains('is-zen');
    const stageVis = isZen ? 1 : this.backdropVisibility;
    const isSolidReading = !isZen && stageVis < 0.35;
    const ridgeClipY = isZen ? this.height + 40 : this.ridgeClipY;

    const isLitFire = lightKey !== 'day' && hearthPower > 0.1 && stageVis > 0.04;
    this.updateFireState(dt, wind, isLitFire);

    // 1. Night / Dusk Sky: Photographic Aurora Flow + Skyline-Safe Pinpoint Stars
    if (lightKey === 'night' && weather !== 'rain' && stageVis > 0.04) {
      const skyMask = (weather === 'mist' ? 0.34 : weather === 'snow' ? 0.54 : 1.0) * stageVis;
      const phaseBoost = timePhase === 'night' ? 1.0 : 0.44;

      // 1a. Ultra-soft luminance drift along native aurora arcs (zero synthetic rods)
      this.renderAuroraFlow(ctx, t, dt, skyMask, phaseBoost);

      // 1b. Crisp pinpoint stars strictly in pure night sky (y: 0.00–0.255, above central twin peaks)
      ctx.save();
      for (const s of this.stars) {
        if (s.ny > 0.255) continue;
        const pos = this.imgToScreen(s.nx, s.ny);
        const maxSkyY = this.imgToScreen(s.nx, 0.255).y;
        if (pos.y < 1 || pos.y > maxSkyY || pos.x < 0 || pos.x > this.width) continue;
        const twinkle = 0.46 + 0.54 * Math.sin(t * s.speed + s.phase);
        const alpha = s.alpha * twinkle * skyMask * (timePhase === 'night' ? 0.78 : 0.50);
        if (alpha <= 0.015) continue;
        ctx.fillStyle = `rgba(${s.rgb}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 1c. Ultra-rare upper-sky shooting star strictly above skyline
      if (timePhase === 'night' && weather === 'clear' && stageVis > 0.45) {
        if (!this.shootingStar && Math.random() < dt * 0.032) {
          const startNx = 0.18 + Math.random() * 0.50;
          const startPos = this.imgToScreen(startNx, 0.025 + Math.random() * 0.080);
          this.shootingStar = {
            x: startPos.x,
            y: startPos.y,
            vx: 320 + Math.random() * 140,
            vy: 34 + Math.random() * 24,
            life: 0,
            maxLife: 0.54
          };
        }
        if (this.shootingStar) {
          const st = this.shootingStar;
          st.x += st.vx * dt;
          st.y += st.vy * dt;
          st.life += dt;
          const p = 1 - st.life / st.maxLife;
          if (p <= 0) {
            this.shootingStar = null;
          } else {
            const tailX = st.x - st.vx * 0.14;
            const tailY = st.y - st.vy * 0.14;
            const grad = ctx.createLinearGradient(st.x, st.y, tailX, tailY);
            grad.addColorStop(0, `rgba(244, 250, 255, ${(p * 0.72 * stageVis).toFixed(3)})`);
            grad.addColorStop(1, 'rgba(244, 250, 255, 0)');
            ctx.strokeStyle = grad;
            ctx.lineWidth = 1.15;
            ctx.beginPath();
            ctx.moveTo(st.x, st.y);
            ctx.lineTo(tailX, tailY);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    // 1d. Post-Scroll Reading Continuity: Whisper-faint outer-margin starlight in night/dusk reading mode
    if (SCENE_FEATURES.readingAtmosphere && isSolidReading && lightKey === 'night' && weather !== 'rain') {
      const readMask = (1 - stageVis) * (weather === 'mist' ? 0.35 : 0.85);
      ctx.save();
      for (const rs of this.readingStars) {
        const twinkle = 0.45 + 0.55 * Math.sin(t * rs.speed + rs.phase);
        const alpha = rs.alpha * twinkle * readMask;
        if (alpha <= 0.015) continue;
        ctx.fillStyle = `rgba(222, 236, 255, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(rs.vx * this.width, rs.vy * this.height, rs.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Time-Specific Wonders (Day snow-peak spindrift plumes / Golden shortened Tyndall rays)
    this.renderTimeWonders(ctx, t, dt, wind, lightKey, weather, stageVis);

    // 3. Rare Hidden Easter Egg: Distant Ancient Dragon Weaving Through Peaks & Clouds
    this.renderDistantDragon(ctx, t, dt, lightKey, weather, stageVis);

    // 4. Valley Cloud Motion:
    //    - In clear/snow/rain: ultra-subtle lower-chasm vapor shimmer ONLY (peaks stay 100% razor sharp)
    //    - In weather === 'mist': authentic layered valley & foreground rolling mountain mist
    if (weather === 'mist' || SCENE_FEATURES.cloudDrift) {
      const baseCloud =
        weather === 'mist'
          ? 1.0
          : weather === 'rain'
            ? 0.52
            : weather === 'snow'
              ? 0.46
              : 0.38;
      const cloudVis = weather === 'mist' ? 0.18 + 0.82 * stageVis : stageVis;
      const cloudStrength = baseCloud * cloudVis;

      if (cloudStrength > 0.015) {
        const cloudSet = this.sprites.clouds[lightKey] || this.sprites.clouds.night;
        ctx.save();
        if (lightKey === 'day' && weather !== 'rain') {
          ctx.globalCompositeOperation = 'screen';
        }
        for (const c of this.cloudDrifts) {
          c.nx += c.speed * wind * dt;
          if (c.nx > 1.28) c.nx = -0.28;

          const pos = this.imgToScreen(c.nx, c.ny + Math.sin(t * 0.26 + c.phase) * 0.005);
          const w = pos.drawW * c.wScale;
          const h = w * (144 / 300);
          const edgeFade = Math.sin(Math.max(0, Math.min(1, (c.nx + 0.26) / 1.52)) * Math.PI);
          const alpha = c.alpha * cloudStrength * edgeFade;
          if (alpha <= 0.008) continue;

          ctx.globalAlpha = Math.min(0.84, alpha);
          ctx.drawImage(cloudSet[c.variant], pos.x - w * 0.5, pos.y - h * 0.5, w, h);
        }

        if (weather === 'mist') {
          ctx.globalCompositeOperation = 'source-over';
          for (const m of this.mistSheets) {
            m.nx += m.speed * wind * dt;
            if (m.nx > 1.32) m.nx = -0.32;
            const pos = this.imgToScreen(m.nx, m.ny + Math.sin(t * 0.22 + m.phase) * 0.008);
            const w = pos.drawW * m.wScale;
            const h = w * 0.48;
            const edgeFade = Math.sin(Math.max(0, Math.min(1, (m.nx + 0.30) / 1.60)) * Math.PI);
            const alpha = m.alpha * cloudVis * edgeFade * 0.76;
            if (alpha <= 0.01) continue;
            ctx.globalAlpha = Math.min(0.72, alpha);
            ctx.drawImage(cloudSet[m.variant], pos.x - w * 0.5, pos.y - h * 0.5, w, h);
          }
        }
        ctx.restore();
      }
    } else {
      this.renderCloudShimmer(ctx, t, dt, wind, lightKey, stageVis);
    }

    // 5. Bottom-Left Cliff Campfire Anchor (0.3080, 0.9164 — responsive-synced for desktop & mobile)
    if (stageVis > 0.04 && ridgeClipY > 24) {
      const fireAnchor = this.imgToScreen(SCENE_ANCHORS.campfire.nx, SCENE_ANCHORS.campfire.ny);
      const ridgeFade = Math.max(0, Math.min(1, (ridgeClipY - fireAnchor.y + 38) / 116));
      const campVis = stageVis * ridgeFade;

      if (campVis > 0.015) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, this.width, Math.max(0, ridgeClipY));
        ctx.clip();

        // 5a. Faint smoke wisp: cold grey ash smoke in day (unlit), gentle warm wisp in golden/night
        ctx.save();
        const smokeAlphaScale = lightKey === 'day' ? 0.088 : lightKey === 'golden' ? 0.068 : 0.052;
        for (const puff of this.campSmoke) {
          puff.age += dt;
          if (puff.age >= puff.maxAge) {
            puff.age = 0;
            puff.drift = Math.random() * Math.PI * 2;
          }
          const p = puff.age / puff.maxAge;
          const sx =
            SCENE_ANCHORS.campfire.nx -
            0.002 +
            p * 0.030 * wind +
            Math.sin(t * 1.1 + puff.drift) * 0.0038 * p;
          const sy = SCENE_ANCHORS.campfire.ny - 0.008 - p * 0.080;
          const pos = this.imgToScreen(sx, sy);
          const size = (14 + p * 42) * puff.scale;
          const alpha = Math.sin(p * Math.PI) * smokeAlphaScale * campVis;
          if (alpha <= 0.004) continue;

          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(pos.x, pos.y);
          ctx.rotate(puff.rot + p * 0.35);
          ctx.drawImage(this.sprites.smoke, -size * 0.5, -size * 0.5, size, size);
          ctx.restore();
        }
        ctx.restore();

        // 5b. Organic Irregular Campfire Flicker, Adjacent Rock/Armor Bounce & Sporadic Sparks
        if (lightKey !== 'day' && hearthPower > 0.1) {
          const enhance = SCENE_FEATURES.campfireEnhance;
          const fireEnvelope = Math.max(
            0.65,
            this.fireState.level + this.fireState.swell + this.pokeFlare * 0.52
          );

          // Adjacent cliff rock & Dragonborn armor subtle warm firelight bounce
          if (enhance) {
            this.renderCampfireRockBounce(ctx, fireEnvelope, lightKey, hearthPower, campVis);
          }

          const fireAlpha =
            (lightKey === 'night' ? (enhance ? 0.25 : 0.17) : enhance ? 0.17 : 0.11) *
            hearthPower *
            fireEnvelope *
            campVis;
          const glowRadius =
            Math.min(this.width, this.height) *
            (lightKey === 'night' ? (enhance ? 0.155 : 0.12) : enhance ? 0.125 : 0.10) *
            (0.95 + (fireEnvelope - 0.9) * 0.28);

          ctx.save();
          ctx.globalCompositeOperation = 'screen';

          const fireGrad = ctx.createRadialGradient(
            fireAnchor.x,
            fireAnchor.y,
            2,
            fireAnchor.x,
            fireAnchor.y,
            glowRadius
          );
          fireGrad.addColorStop(0, `rgba(255, 224, 152, ${(fireAlpha * 0.95).toFixed(3)})`);
          fireGrad.addColorStop(0.28, `rgba(255, 138, 50, ${(fireAlpha * 0.48).toFixed(3)})`);
          fireGrad.addColorStop(0.66, `rgba(214, 74, 22, ${(fireAlpha * 0.13).toFixed(3)})`);
          fireGrad.addColorStop(1, 'rgba(208, 72, 22, 0)');
          ctx.fillStyle = fireGrad;
          ctx.beginPath();
          ctx.arc(fireAnchor.x, fireAnchor.y, glowRadius, 0, Math.PI * 2);
          ctx.fill();

          if (enhance) {
            const coreR = Math.max(14, glowRadius * 0.23);
            const coreGrad = ctx.createRadialGradient(
              fireAnchor.x,
              fireAnchor.y - 2,
              1,
              fireAnchor.x,
              fireAnchor.y - 2,
              coreR
            );
            coreGrad.addColorStop(0, `rgba(255, 248, 214, ${(fireAlpha * 0.74).toFixed(3)})`);
            coreGrad.addColorStop(0.55, `rgba(255, 164, 64, ${(fireAlpha * 0.32).toFixed(3)})`);
            coreGrad.addColorStop(1, 'rgba(255, 120, 32, 0)');
            ctx.fillStyle = coreGrad;
            ctx.beginPath();
            ctx.arc(fireAnchor.x, fireAnchor.y - 2, coreR, 0, Math.PI * 2);
            ctx.fill();
          }

          const drawEmber = (e, trailScale, alphaBoost) => {
            const progress = e.life / e.maxLife;
            const gustPush = wind * 0.011 * (0.25 + progress * 0.85);
            e.prevNx = e.nx;
            e.prevNy = e.ny;
            e.nx += (e.vx + gustPush + Math.sin(t * e.wobbleFreq + e.wobble) * 0.0065) * dt;
            e.ny += (e.vy * (1 - progress * 0.32) + Math.cos(t * 2.1 + e.wobble) * 0.0038) * dt;

            const p = this.imgToScreen(e.nx, e.ny);
            const prev = this.imgToScreen(e.prevNx, e.prevNy);
            const lifeRatio = 1 - progress;
            const pulse = 0.72 + 0.28 * Math.sin(t * 17 + e.wobble);
            const alpha =
              Math.sin(lifeRatio * Math.PI) *
              (lightKey === 'night' ? 0.90 : 0.68) *
              hearthPower *
              pulse *
              alphaBoost *
              campVis;
            if (alpha <= 0.02) return;

            const dx = p.x - prev.x;
            const dy = p.y - prev.y;
            const tailX = p.x - dx * trailScale;
            const tailY = p.y - dy * trailScale;

            const trailGrad = ctx.createLinearGradient(p.x, p.y, tailX, tailY);
            trailGrad.addColorStop(
              0,
              e.bright
                ? `rgba(255, 236, 168, ${(alpha * 0.86).toFixed(3)})`
                : `rgba(255, 148, 56, ${(alpha * 0.72).toFixed(3)})`
            );
            trailGrad.addColorStop(1, 'rgba(255, 110, 32, 0)');
            ctx.strokeStyle = trailGrad;
            ctx.lineWidth = e.size * (enhance ? 0.98 : 0.82);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(tailX, tailY);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();

            ctx.fillStyle = e.bright
              ? `rgba(255, 250, 224, ${Math.min(1, alpha).toFixed(3)})`
              : `rgba(255, ${Math.floor(142 + lifeRatio * 96)}, 60, ${Math.min(1, alpha).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, e.size * (0.60 + lifeRatio * 0.42), 0, Math.PI * 2);
            ctx.fill();
          };

          // Quiet occasional embers (rest between spawns so it feels real & unhurried)
          const activeEmbers = enhance
            ? lightKey === 'night'
              ? 10
              : 6
            : lightKey === 'night'
              ? 6
              : 4;
          for (let i = 0; i < activeEmbers; i++) {
            const e = this.embers[i];
            if (e.rest > 0) {
              e.rest -= dt;
              continue;
            }
            e.life += dt;
            if (e.life >= e.maxLife) {
              Object.assign(e, this.makeEmber(false));
              e.rest = 1.4 + Math.random() * 4.8;
              continue;
            }
            drawEmber(e, enhance ? 2.4 : 1.6, enhance ? 1.0 : 0.80);
          }

          // Natural wood-pop clusters & interactive campfirePoke sparks
          if (this.pokeEmbers.length) {
            for (let i = this.pokeEmbers.length - 1; i >= 0; i--) {
              const pe = this.pokeEmbers[i];
              pe.life += dt;
              if (pe.life >= pe.maxLife) {
                this.pokeEmbers.splice(i, 1);
                continue;
              }
              drawEmber(pe, 3.0, 1.12);
            }
          }

          ctx.restore();
        }
        ctx.restore();
      }
    }

    // 6. High-Contrast Photographic Weather Layer (3-Depth Snow / Crisp 2-Depth Rain / Spindrift)
    ctx.save();
    const readingSoften = isSolidReading ? 0.62 : 1.0;
    const fireScreen =
      lightKey !== 'day' && hearthPower > 0.1 && stageVis > 0.25
        ? this.imgToScreen(SCENE_ANCHORS.campfire.nx, SCENE_ANCHORS.campfire.ny)
        : null;
    const fireWarmRadius = Math.min(this.width, this.height) * 0.19;

    for (const p of this.particles) {
      if (p.kind === 'snow-far' || p.kind === 'snow-mid' || p.kind === 'snow-near') {
        if (p.kind === 'snow-near' && isSolidReading) continue;

        p.x += (p.speedX * wind + Math.sin(t * 1.45 + p.wobble) * p.wobbleAmp) * dt;
        p.y += p.speedY * dt;
        if (p.y > this.height + 24) {
          p.y = -24;
          p.x = Math.random() * this.width;
        }
        if (p.x > this.width + 24) p.x = -24;
        if (p.x < -24) p.x = this.width + 24;

        const alpha = p.alpha * readingSoften;
        let nearFire = false;
        if (fireScreen) {
          const dx = p.x - fireScreen.x;
          const dy = p.y - fireScreen.y;
          if (dx * dx + dy * dy < fireWarmRadius * fireWarmRadius) {
            nearFire = true;
          }
        }

        if (p.kind === 'snow-far' || (isSolidReading && isLightTone)) {
          const snowRgb =
            isSolidReading && isLightTone
              ? '120, 136, 156'
              : nearFire
                ? '255, 222, 184'
                : lightKey === 'golden'
                  ? '255, 238, 222'
                  : lightKey === 'night'
                    ? '218, 234, 252'
                    : '248, 252, 255';
          const r = p.kind === 'snow-far' ? p.r : p.size * 0.34;
          ctx.fillStyle = `rgba(${snowRgb}, ${(alpha * (isSolidReading && isLightTone ? 0.68 : 1)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const sprite = p.kind === 'snow-near' ? this.sprites.snowBokeh : this.sprites.snowMid;
          ctx.globalAlpha = Math.min(0.88, alpha);
          ctx.drawImage(sprite, p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
          if (nearFire) {
            ctx.fillStyle = `rgba(255, 192, 124, ${(alpha * 0.46).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 0.32, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      } else if (p.kind === 'rain-far' || p.kind === 'rain-near') {
        const slant = 0.16 + 0.13 * wind;
        p.x += p.speed * slant * dt;
        p.y += p.speed * dt;
        if (p.y > this.height + 44 || p.x > this.width + 180) {
          p.y = -44;
          p.x = Math.random() * (this.width + 380) - 220;
        }

        const rainRgb =
          isSolidReading && isLightTone
            ? '88, 108, 130'
            : lightKey === 'night'
              ? '196, 222, 252'
              : lightKey === 'golden'
                ? '244, 222, 202'
                : '234, 244, 255';
        const alpha = p.alpha * readingSoften;
        const x2 = p.x + p.len * slant;
        const y2 = p.y + p.len;

        if (p.kind === 'rain-near') {
          const grad = ctx.createLinearGradient(p.x, p.y, x2, y2);
          grad.addColorStop(0, `rgba(${rainRgb}, 0)`);
          grad.addColorStop(0.72, `rgba(${rainRgb}, ${alpha.toFixed(3)})`);
          grad.addColorStop(1, `rgba(${rainRgb}, ${(alpha * 0.52).toFixed(3)})`);
          ctx.strokeStyle = grad;
        } else {
          ctx.strokeStyle = `rgba(${rainRgb}, ${alpha.toFixed(3)})`;
        }
        ctx.lineWidth = p.width;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      } else if (p.kind === 'spindrift') {
        p.x += p.vx * wind * dt;
        p.y += (p.vy + Math.sin(t * 1.15 + p.phase) * 5) * dt;
        if (p.x > this.width + 12) p.x = -12;
        if (p.y < -12) p.y = this.height + 12;
        if (p.y > this.height + 12) p.y = -12;

        const glint = 0.6 + 0.4 * Math.sin(t * 1.8 + p.phase);
        const moteRgb =
          isSolidReading && isLightTone
            ? '122, 136, 154'
            : lightKey === 'golden'
              ? '252, 224, 186'
              : lightKey === 'night'
                ? '204, 224, 248'
                : '242, 248, 255';
        ctx.fillStyle = `rgba(${moteRgb}, ${(p.alpha * glint * readingSoften).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
