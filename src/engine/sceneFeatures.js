/**
 * Centralized Feature Toggles & Calibrated 21:9 Scene Geometry
 *
 * Flip any boolean in SCENE_FEATURES to enable/disable individual visual or audio
 * enhancements independently without touching engine internals.
 * Also exposed at runtime on window.__SCENE_FEATURES__ for live inspection.
 */

export const SCENE_FEATURES = {
  // Legacy synthetic effects kept disabled to protect native 4K photographic sharpness
  auroraCurtain: false,
  auroraCloudBounce: false,
  cloudDrift: false,
  soaringDragon: false,

  // Refined photographic living-world atmosphere (restrained, non-looping, mobile-friendly)
  // Ultra-soft luminance waves drifting along the native alpine-night.webp aurora bands
  auroraFlow: true,
  // Glacial, feather-soft vapor motion strictly inside the lower-mid valley cloud chasm
  cloudShimmer: true,
  // Rare hidden easter egg: distant ancient dragon silhouette weaving through peaks & cloud mist
  distantDragon: true,
  // Persistent whisper-faint distant mountain horizon & edge starlight in scrolled reading mode
  readingAtmosphere: true,

  // Time-specific wonders: daytime snow-peak spindrift plumes & restrained golden-hour Tyndall rays
  timeWonders: true,
  // Organic irregular campfire flicker, adjacent cliff-rock/armor warm bounce & sporadic rising sparks
  campfireEnhance: true,
  // Interactive easter egg: click/tap the campfire to stir up a warm burst of sparks
  campfirePoke: true,
  // One-time-per-session 1.8s restrained opening push-in & title reveal (clears transform after)
  openingPushIn: true,
  // Soft layered cloud-mist scroll transition replacing the flat vector SVG ridge silhouette
  cloudScrollTransition: true,
  // Strictly muted-by-default Web Audio procedural mountain wind + cliffside campfire crackle toggle
  ambientAudio: true,
  // Optional 2.5D foreground cliff/Dragonborn split parallax — disabled to preserve native 4K sharpness
  depthParallax: false
};

/**
 * Calibrated normalized (0..1) anchors measured directly on the refined 4480 × 1920 (exact 21:9)
 * q=94 pixel-locked alpine WebP backdrops.
 */
export const SCENE_ANCHORS = {
  aspectRatio: 4480 / 1920,
  parallaxScale: 1.0,
  parallaxShiftX: 0,
  parallaxShiftY: 0,

  // Responsive horizontal object-position fractions synced identically with CSS --backdrop-pos-x
  // Ensures Dragonborn + campfire + alpine peaks + sky frame cleanly on portrait phones
  framing: {
    desktopPosX: 0.50,
    squarePosX: 0.39,
    portraitPosX: 0.335,
    squareAspectMax: 1.15,
    portraitAspectMax: 0.85
  },

  // Bottom-left cliff stone campfire pit & nearby surfaces catching dynamic warm firelight
  campfire: { nx: 0.3080, ny: 0.9164 },
  campfireBounce: {
    leftRock: { nx: 0.278, ny: 0.922, rx: 0.036, ry: 0.052, rot: -0.28 },
    stoneRim: { nx: 0.312, ny: 0.934, rx: 0.044, ry: 0.030, rot: 0.04 },
    dragonbornRim: { nx: 0.342, ny: 0.876, rx: 0.028, ry: 0.056, rot: 0.16 }
  },

  // Golden-hour (sunrise / sunset) solar disc center
  sun: { nx: 0.1273, ny: 0.2273 },

  // Sunlit alpine peak summits for daytime wind-blown spindrift plumes
  snowPeaks: [
    { nx: 0.576, ny: 0.262, scale: 1.0, strength: 0.95 },
    { nx: 0.540, ny: 0.263, scale: 0.85, strength: 0.80 },
    { nx: 0.640, ny: 0.312, scale: 0.92, strength: 0.86 },
    { nx: 0.838, ny: 0.408, scale: 1.05, strength: 0.92 },
    { nx: 0.732, ny: 0.495, scale: 0.82, strength: 0.72 }
  ],

  // Native aurora arcs in alpine-night.webp (used by ultra-soft photographic auroraFlow)
  auroraWings: {
    left: {
      center: { nx: 0.256, ny: 0.194 },
      points: [
        { nx: 0.055, ny: 0.120 },
        { nx: 0.165, ny: 0.165 },
        { nx: 0.268, ny: 0.198 },
        { nx: 0.362, ny: 0.228 },
        { nx: 0.412, ny: 0.244 }
      ]
    },
    rightUpper: {
      center: { nx: 0.635, ny: 0.095 },
      points: [
        { nx: 0.532, ny: 0.175 },
        { nx: 0.588, ny: 0.105 },
        { nx: 0.658, ny: 0.056 },
        { nx: 0.735, ny: 0.022 }
      ]
    },
    rightLower: {
      center: { nx: 0.752, ny: 0.184 },
      points: [
        { nx: 0.638, ny: 0.236 },
        { nx: 0.715, ny: 0.200 },
        { nx: 0.812, ny: 0.164 },
        { nx: 0.920, ny: 0.130 }
      ]
    }
  }
};

if (typeof window !== 'undefined') {
  window.__SCENE_FEATURES__ = SCENE_FEATURES;
}
