import './styles/main.css';
import {
  AtmosphereController,
  TIME_PHASES,
  WEATHERS
} from './engine/atmosphere.js';
import { ManorCanvasFX } from './engine/canvasFx.js';
import { BackdropManager } from './engine/backdropManager.js';
import { SCENE_FEATURES } from './engine/sceneFeatures.js';
import { AmbientAudioEngine } from './engine/ambientAudio.js';
import { trackPageView, trackEngagement } from './engine/analytics.js';
import { mountLikeWidget, mountCommentsWidget } from './engine/interactions.js';
import { renderAdminConsole } from './views/adminView.js';
import { SITE_CONFIG, MICRO_NOTES } from './data/siteConfig.js';
import { CATEGORIES, POSTS, getPostBySlug, getAllTags } from './data/posts.js';

const appRoot = document.getElementById('app-root');
const canvasEl = document.getElementById('atmosphere-canvas');
const parallaxEl = document.getElementById('manor-parallax');
const slotA = document.getElementById('manor-slot-a');
const slotB = document.getElementById('manor-slot-b');

const atmoPanel = document.getElementById('atmosphere-panel');
const atmoToggle = document.getElementById('atmosphere-toggle');
const whisperToggle = document.getElementById('wallpaper-atmo-whisper');
const whisperClockEl = document.getElementById('whisper-clock');
const whisperEnvEl = document.getElementById('whisper-env');
const autoTimeBtn = document.getElementById('auto-time-btn');
const timePillsEl = document.getElementById('time-pills');
const weatherPillsEl = document.getElementById('weather-pills');

const clockEl = document.getElementById('beijing-clock');
const phaseLabelEl = document.getElementById('hud-phase-label');
const envLabelEl = document.getElementById('hud-env-label');
const zenToggle = document.getElementById('zen-toggle');
const zenRestoreBar = document.getElementById('zen-restore-bar');
const zenExitBtn = document.getElementById('zen-exit-btn');
const zenClockEl = document.getElementById('zen-clock');
const zenSceneDescEl = document.getElementById('zen-scene-desc');

let canvasFX = null;
let atmosphere = null;
let backdropManager = null;
let ambientAudio = null;
let scrollCleanup = null;
let openingTimer = null;

function clearOpeningIntro() {
  if (openingTimer) {
    clearTimeout(openingTimer);
    openingTimer = null;
  }
  document.body.classList.remove('is-opening-intro');
}

function triggerOpeningPushInIfNeeded() {
  if (!SCENE_FEATURES.openingPushIn) return;
  if (window.scrollY > 40) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (sessionStorage.getItem('gavins_opening_played') === '1') return;

  sessionStorage.setItem('gavins_opening_played', '1');
  clearOpeningIntro();
  document.body.classList.add('is-opening-intro');
  openingTimer = setTimeout(() => {
    clearOpeningIntro();
  }, 1850);
}

function setupAmbientAudioControls() {
  const buttons = Array.from(document.querySelectorAll('[data-audio-toggle]'));
  if (!SCENE_FEATURES.ambientAudio) {
    buttons.forEach((btn) => btn.setAttribute('hidden', ''));
    return;
  }

  const corner = document.querySelector('.wallpaper-audio-btn');
  const dockBtn = document.querySelector('.audio-toggle-btn');
  const zenBtn = document.querySelector('.zen-audio-btn');
  const clearHints = () => {
    buttons.forEach((btn) => delete btn.dataset.hint);
  };
  const getVisibleAudioButton = () => {
    const { classList } = document.body;
    if (classList.contains('is-zen')) return zenBtn;
    const isHomeTop =
      classList.contains('route-home') &&
      !classList.contains('home-scrolled') &&
      !classList.contains('is-atmo-open');
    return isHomeTop ? corner : dockBtn;
  };

  let hideHint;
  ambientAudio = new AmbientAudioEngine((playing, hint) => {
    clearTimeout(hideHint);
    const activeBtn = getVisibleAudioButton();
    const target = hint
      ? hint === '聆听山野'
        ? activeBtn === corner
          ? corner
          : null
        : activeBtn
      : null;
    const hadHint = Boolean(target?.dataset.hint);
    clearHints();
    if (target) {
      if (hadHint) void target.offsetWidth;
      target.dataset.hint = hint;
      hideHint = setTimeout(clearHints, 6500);
    }
    buttons.forEach((btn) => {
      btn.classList.toggle('is-playing', playing);
      btn.setAttribute('aria-pressed', String(playing));
      btn.title = hint || (playing ? '静音' : '开启环境音');
    });
  });

  buttons.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      ambientAudio.toggle();
    });
  });
}

function setupCampfirePokeInteraction() {
  if (!SCENE_FEATURES.campfirePoke) return;

  document.addEventListener('click', (e) => {
    if (!canvasFX) return;
    if (
      e.target.closest(
        'a, button, input, textarea, select, label, #glass-dock, #wallpaper-corner-bar, #zen-restore-bar, .home-canvas-band'
      )
    ) {
      return;
    }
    const poked = canvasFX.pokeCampfireAt(e.clientX, e.clientY);
    if (poked) {
      ambientAudio?.triggerPokeCrackle();
    }
  });

  window.addEventListener(
    'pointermove',
    (e) => {
      if (!canvasFX) return;
      const isInteractive = Boolean(
        e.target &&
          e.target.closest &&
          e.target.closest('a, button, #glass-dock, #wallpaper-corner-bar, #zen-restore-bar, .home-canvas-band')
      );
      const near = !isInteractive && canvasFX.isNearCampfire(e.clientX, e.clientY);
      document.body.classList.toggle('near-campfire', near);
    },
    { passive: true }
  );
}

/* ==========================================================================
   ATMOSPHERE CONTROLLER UI & SYNC
   ========================================================================== */
function renderAtmosphereControls() {
  const navButton = document.getElementById('nav-toggle');
  const nav = document.getElementById('main-nav');
  const dock = document.getElementById('glass-dock');
  const closeNav = () => navButton.setAttribute('aria-expanded', 'false');
  navButton.addEventListener('click', () => {
    const open = navButton.getAttribute('aria-expanded') !== 'true';
    setAtmoOpen(false);
    navButton.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', e => {
    if (!navButton.contains(e.target)) closeNav();
  });
  document.addEventListener('focusin', e => {
    if (!nav.contains(e.target) && e.target !== navButton) closeNav();
  });
  window.addEventListener('hashchange', () => {
    closeNav();
    if (document.body.classList.contains('is-zen')) setZen(false);
  });
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && navButton.getAttribute('aria-expanded') === 'true') {
      closeNav();
      navButton.focus();
    }
  });
  timePillsEl.innerHTML = TIME_PHASES.map(
    (p) => `
      <button type="button" class="atmo-pill" data-time-pick="${p.id}" title="${p.range} 北京时间">
        <span class="atmo-pill-main">${p.label}</span>
        <span class="atmo-pill-sub">${p.range.split('–')[0]}</span>
      </button>
    `
  ).join('');

  weatherPillsEl.innerHTML = WEATHERS.map(
    (w) => `
      <button type="button" class="atmo-pill" data-weather-pick="${w.id}" title="${w.desc}">
        <span class="atmo-pill-main">${w.label}</span>
        <span class="atmo-pill-sub">${w.desc}</span>
      </button>
    `
  ).join('');

  timePillsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-time-pick]');
    if (btn) atmosphere.setTimePhase(btn.dataset.timePick);
  });

  weatherPillsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-weather-pick]');
    if (btn) atmosphere.setWeather(btn.dataset.weatherPick);
  });

  autoTimeBtn.addEventListener('click', () => atmosphere.enableAutoTime());

  const setAtmoOpen = (open) => {
    if (open) {
      atmoPanel.removeAttribute('hidden');
      atmoToggle.setAttribute('aria-expanded', 'true');
      whisperToggle?.setAttribute('aria-expanded', 'true');
      document.body.classList.add('is-atmo-open');
    } else {
      atmoPanel.setAttribute('hidden', '');
      atmoToggle.setAttribute('aria-expanded', 'false');
      whisperToggle?.setAttribute('aria-expanded', 'false');
      document.body.classList.remove('is-atmo-open');
    }
  };

  atmoToggle.addEventListener('click', () => {
    setAtmoOpen(atmoPanel.hasAttribute('hidden'));
  });

  whisperToggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    setAtmoOpen(atmoPanel.hasAttribute('hidden'));
  });

  document.addEventListener('click', (e) => {
    if (
      !atmoPanel.hasAttribute('hidden') &&
      !e.target.closest('#glass-dock') &&
      !e.target.closest('#wallpaper-corner-bar')
    ) {
      setAtmoOpen(false);
    }
  });

  const setZen = (enabled) => {
    const rootStyle = document.documentElement.style;
    if (enabled) clearOpeningIntro();
    dock.inert = enabled;
    appRoot.inert = enabled;
    document.getElementById('wallpaper-corner-bar').inert = enabled;
    document.body.classList.toggle('is-zen', enabled);
    if (enabled) {
      setAtmoOpen(false);
      document.body.classList.remove('is-scrolling-stage');
      zenRestoreBar.removeAttribute('hidden');
      zenExitBtn.focus({ preventScroll: true });
      rootStyle.setProperty('--stage-vis', '1');
      rootStyle.setProperty('--stage-y', '0px');
      rootStyle.setProperty('--ridge-y', '0px');
      rootStyle.setProperty('--scroll-p', '0');
      canvasFX?.setBackdropParallax(0, 1, window.innerHeight + 40);
      ambientAudio?.updateAtmosphere(null, 1);
    } else {
      zenRestoreBar.setAttribute('hidden', '');
      if (document.body.classList.contains('home-scrolled') || !document.body.classList.contains('route-home')) {
        zenToggle.focus({ preventScroll: true });
      } else {
        whisperToggle.focus({ preventScroll: true });
      }
      if (document.body.classList.contains('route-home')) {
        window.dispatchEvent(new Event('scroll'));
      } else {
        rootStyle.setProperty('--stage-vis', '0');
        rootStyle.setProperty('--scroll-p', '1');
        canvasFX?.setBackdropParallax(0, 0, 0);
        ambientAudio?.updateAtmosphere(null, 0);
      }
    }
  };

  zenToggle.addEventListener('click', () => setZen(true));
  zenExitBtn.addEventListener('click', () => setZen(false));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (document.body.classList.contains('is-zen')) {
        setZen(false);
      } else if (!atmoPanel.hasAttribute('hidden')) {
        setAtmoOpen(false);
      }
    }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      window.location.hash = window.location.hash === '#/admin' ? '#/' : '#/admin';
    }
  });
}

function syncAtmosphereHUD(snap) {
  clockEl.textContent = snap.clockShort;
  phaseLabelEl.textContent = snap.phaseMeta.label;
  envLabelEl.textContent = snap.weatherMeta.label;

  if (whisperClockEl) whisperClockEl.textContent = snap.clockShort;
  if (whisperEnvEl) whisperEnvEl.textContent = `${snap.phaseMeta.label} · ${snap.weatherMeta.label}`;

  zenClockEl.textContent = snap.clockFull;
  zenSceneDescEl.textContent = `${snap.phaseMeta.label} · ${snap.weatherMeta.label}`;

  autoTimeBtn.classList.toggle('is-active', snap.autoTime);
  timePillsEl.querySelectorAll('[data-time-pick]').forEach((el) => {
    el.classList.toggle('is-active', el.dataset.timePick === snap.timePhase);
  });
  weatherPillsEl.querySelectorAll('[data-weather-pick]').forEach((el) => {
    el.classList.toggle('is-active', el.dataset.weatherPick === snap.weather);
  });
}

/* ==========================================================================
   SHARED EDITORIAL COMPONENTS
   ========================================================================== */
function formatReadTimeLabel(raw = '') {
  const str = String(raw || '').trim();
  if (!str) return '';
  const m = str.match(/^(\d+)\s*MIN$/i);
  return m ? `${m[1]} 分钟阅读` : str;
}

function renderAnnouncementBanner(extraClass = '') {
  const ann = SITE_CONFIG.announcement;
  if (!ann || !ann.enabled || !ann.text) return '';
  if (sessionStorage.getItem('gavins_ann_dismissed') === ann.text) return '';
  return `
    <div class="site-announcement-strip ${extraClass}" id="site-announcement">
      <div class="home-ann-main">
        <span class="home-ann-label">公告</span>
        <span class="home-ann-text">${ann.text}</span>
        ${
          ann.href
            ? `<a class="home-ann-link" href="${ann.href}" ${ann.href.startsWith('http') ? 'target="_blank" rel="noopener noreferrer"' : ''}>${ann.linkLabel || '查看详情 →'}</a>`
            : ''
        }
      </div>
      <button type="button" class="home-ann-close" id="btn-close-announcement" aria-label="关闭公告">×</button>
    </div>
  `;
}

function bindAnnouncementClose() {
  document.getElementById('btn-close-announcement')?.addEventListener('click', () => {
    const el = document.getElementById('site-announcement');
    if (el) el.remove();
    if (SITE_CONFIG.announcement?.text) {
      sessionStorage.setItem('gavins_ann_dismissed', SITE_CONFIG.announcement.text);
    }
  });
}

function renderFooter(options = {}) {
  const isHome = Boolean(options.isHome);
  const primaryLinks = SITE_CONFIG.links || [];
  return `
    <footer class="site-colophon ${isHome ? 'reveal-block' : ''}">
      <span class="footer-secret-trigger" title="双击进入管理后台">© ${SITE_CONFIG.established} ${SITE_CONFIG.brandName} · ${SITE_CONFIG.bio}</span>
      <div class="colophon-right">
        ${primaryLinks
          .map(
            (l) => `
          <a class="colophon-link" href="${l.href}" ${l.href.startsWith('http') ? 'target="_blank" rel="noopener noreferrer"' : ''}>
            ${l.href.startsWith('mailto:') ? l.href.replace(/^mailto:/, '') : l.label}
          </a>
        `
          )
          .join('')}
        <span class="colophon-ornament" aria-hidden="true">·</span>
        <button type="button" class="colophon-top-btn" data-scroll-top>回到顶部 ↑</button>
      </div>
    </footer>
  `;
}

function renderJournalEntry(post, idx = 0, animate = false) {
  const readTime = formatReadTimeLabel(post.readTime);
  return `
    <article class="journal-entry ${animate ? 'reveal-block' : ''}" ${animate ? `style="--reveal-delay: ${Math.min(idx * 70, 280)}ms"` : ''} data-post-href="#/post/${post.slug}">
      <div class="journal-meta">
        <time class="journal-date">${post.date}</time>
        <span class="journal-dot" aria-hidden="true">·</span>
        <span class="journal-cat ${post.category === '技术攻略' ? 'is-tech' : ''}">${post.category}</span>
        ${readTime ? `<span class="journal-dot" aria-hidden="true">·</span><span class="journal-readtime">${readTime}</span>` : ''}
        ${post.pinned ? '<span class="journal-dot" aria-hidden="true">·</span><span class="journal-pinned">置顶</span>' : ''}
      </div>
      <h3 class="journal-title">
        <a href="#/post/${post.slug}">${post.title}</a>
      </h3>
      <p class="journal-excerpt">${post.excerpt}</p>
      <div class="journal-foot">
        <div class="journal-topics">
          ${post.tags
            .map(
              (t, i) =>
                `${i > 0 ? '<span class="journal-topic-sep" aria-hidden="true">·</span>' : ''}<a class="journal-topic-link" href="#/posts?tag=${encodeURIComponent(t)}">${t}</a>`
            )
            .join('')}
        </div>
        <a class="journal-read-more" href="#/post/${post.slug}">阅读全文 →</a>
      </div>
    </article>
  `;
}

function bindPostCardClicks() {
  appRoot.querySelectorAll('[data-post-href]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      window.location.hash = card.dataset.postHref;
    });
  });
}

function bindScrollTopButtons() {
  appRoot.querySelectorAll('[data-scroll-top]').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

/* ==========================================================================
   01 / PERSONAL BLOG HOME VIEW — FIREWATCH PARALLAX → CENTERED LITERARY FOLIO
   ========================================================================== */
function renderHomeNowRibbon() {
  const list = SITE_CONFIG.nowList || [];
  if (!list.length) return '';
  return `
    <section class="home-now-ribbon reveal-block" aria-label="近况">
      <span class="folio-label">近况</span>
      <div class="now-ribbon-items">
        ${list
          .map(
            (item, idx) => `
          ${idx > 0 ? '<span class="journal-dot" aria-hidden="true">·</span>' : ''}
          <span class="now-ribbon-entry">
            ${item.tag ? `<span class="now-ribbon-tag">${item.tag}</span>` : ''}
            <span>${item.text}</span>
          </span>
        `
          )
          .join('')}
      </div>
    </section>
  `;
}

function renderHomeView() {
  const tags = getAllTags();

  appRoot.innerHTML = `
    <!-- Act I: Pure Dynamic Wallpaper Opening (Fixed particles + 0.35x Backdrop + 0.60x Floating Title + 1.05x Ridge Curtain) -->
    <section class="wallpaper-hero" id="wallpaper-hero" aria-label="博客封面">
      <div class="wallpaper-masthead-track">
        <div class="wallpaper-masthead">
          <h1 class="wallpaper-title">${SITE_CONFIG.brandName}</h1>
          <p class="wallpaper-bio">${SITE_CONFIG.bio}</p>
        </div>

        <button type="button" class="wallpaper-scroll-cue" id="wallpaper-scroll-cue" aria-label="向下滚动浏览博客">
          <span class="scroll-cue-label">向下浏览</span>
          <span class="scroll-cue-line" aria-hidden="true"></span>
        </button>
      </div>
    </section>

    <!-- Act II: Centered Literary Journal Flow (~800px wide, expansive margins for drifting particles) -->
    <div class="home-canvas-band" id="home-stage">
      <div class="home-folio-container">
        ${renderAnnouncementBanner('reveal-block')}
        ${renderHomeNowRibbon()}

        <!-- Main Writing Flow -->
        <section class="journal-main" aria-label="近期文章">
          <div class="journal-head reveal-block">
            <div class="journal-head-title-wrap">
              <h2 class="journal-heading">近期文章</h2>
            </div>
            <div class="journal-head-actions">
              <div class="journal-filters" id="home-cat-bar" role="tablist" aria-label="按分类筛选">
                ${CATEGORIES.map(
                  (cat, i) => `
                  <button type="button" class="journal-filter-btn ${i === 0 ? 'is-active' : ''}" data-home-cat="${cat}">
                    ${cat}
                  </button>
                `
                ).join('')}
              </div>
              <a class="journal-archive-link" href="#/posts">全部文章 →</a>
            </div>
          </div>

          <div class="journal-list" id="home-post-list">
            ${POSTS.map((p, i) => renderJournalEntry(p, i, true)).join('')}
          </div>
        </section>

        <!-- Quiet Bottom Shelf: Micro-Notes & Topics Index (Unboxed, Feather-Light) -->
        <div class="home-bottom-shelf">
          <section class="shelf-notes reveal-block" style="--reveal-delay: 80ms" aria-label="动态">
            <div class="shelf-head">
              <h3 class="shelf-title">动态</h3>
              <a class="aside-more" href="#/notes">全部 →</a>
            </div>
            ${
              MICRO_NOTES.length
                ? `<div class="shelf-notes-list">
                    ${MICRO_NOTES.slice(0, 3)
                      .map(
                        (n) => `
                      <article class="shelf-note-row">
                        <div class="aside-note-meta">${n.date} · ${n.phase}${n.mood ? ` · ${n.mood}` : ''}</div>
                        <p class="shelf-note-text">${n.content}</p>
                      </article>
                    `
                      )
                      .join('')}
                  </div>`
                : '<p class="aside-empty">暂无动态。</p>'
            }
          </section>

          <section class="shelf-topics reveal-block" style="--reveal-delay: 140ms" aria-label="话题索引">
            <span class="shelf-topics-label">话题</span>
            <div class="aside-topics-flow">
              ${tags
                .map(
                  (t, i) => `
                ${i > 0 ? '<span class="journal-dot" aria-hidden="true">·</span>' : ''}
                <a class="aside-topic-item" href="#/posts?tag=${encodeURIComponent(t.name)}">
                  <span>${t.name}</span>
                  <span class="aside-topic-num">${t.count}</span>
                </a>
              `
                )
                .join('')}
            </div>
          </section>
        </div>

        ${renderFooter({ isHome: true })}
      </div>
    </div>
  `;

  document.getElementById('wallpaper-scroll-cue')?.addEventListener('click', () => {
    const stageEl = document.getElementById('home-stage');
    if (stageEl) {
      const targetTop = Math.max(0, stageEl.getBoundingClientRect().top + window.scrollY - 64);
      window.scrollTo({ top: targetTop, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
  });

  const catBar = document.getElementById('home-cat-bar');
  const postList = document.getElementById('home-post-list');
  catBar?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-home-cat]');
    if (!btn) return;
    const selected = btn.dataset.homeCat;
    catBar.querySelectorAll('[data-home-cat]').forEach((el) => {
      el.classList.toggle('is-active', el === btn);
    });
    const filtered = selected === '全部' ? POSTS : POSTS.filter((p) => p.category === selected);
    postList.innerHTML = filtered.length
      ? filtered.map((p, i) => renderJournalEntry(p, i, false)).join('')
      : '<p class="aside-empty" style="padding: 28px 0;">该栏目暂未发布文章。</p>';
    bindPostCardClicks();
  });

  bindPostCardClicks();
  return setupHomeScrollChoreography();
}

/* ==========================================================================
   FIREWATCH 60FPS MULTI-LAYER PARALLAX ENGINE (HOME ROUTE)
   - Fixed Layer (0.00x): 60fps weather particles & post-hero top header
   - Slow Layer  (0.35x): native-resolution alpine panorama
   - Mid Layer   (0.60x): Floating serif masthead ("Gavin's Blog" + poetic verse)
   - Front Layer (1.00x): SVG alpine ridge & pine silhouette rising into warm paper-grain canvas + centered journal
   ========================================================================== */
function setupHomeScrollChoreography() {
  const hero = appRoot.querySelector('.wallpaper-hero');
  const rootStyle = document.documentElement.style;
  let rafPending = false;

  const revealBlocks = () => Array.from(appRoot.querySelectorAll('.reveal-block'));

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && window.scrollY > 40) {
          entry.target.classList.add('is-revealed');
        }
      }
    },
    { threshold: 0.06, rootMargin: '0px 0px -5% 0px' }
  );

  revealBlocks().forEach((el) => observer.observe(el));

  const applyScrollFrame = () => {
    rafPending = false;
    if (!hero.isConnected) return;
    const vh = hero.offsetHeight || window.innerHeight;
    const y = Math.max(0, window.scrollY);
    const isZen = document.body.classList.contains('is-zen');

    // Normalized scroll progress across opening landscape (0 -> 1 over ~88% vh)
    const scrollP = Math.min(1, y / (vh * 0.88));
    // Slow parallax layer (0.35x upward drift of the manor painting)
    const stageDriftY = isZen || canvasFX?.prefersReducedMotion ? 0 : -Math.round(y * 0.35);
    // Mid-speed floating layer (0.60x upward drift of title & poetic verse)
    const mastheadDriftY = -(y * 0.60);
    // Foreground ridge curtain rises smoothly at 1.05x scroll speed from top: 100svh, clamping once it covers the viewport
    const ridgeDriftY = isZen ? 0 : Math.max(-(vh * 1.28), -(y * 1.05));
    // Once the ridge curtain has swept past the top of the screen, gently fade out painting & hearth FX
    const rawVis = 1 - Math.max(0, y - vh * 0.62) / (vh * 0.28);
    const backdropVis = isZen ? 1 : Math.max(0, Math.min(1, rawVis));
    // Top minimal navigation gently fades in once ridge enters upper third
    const navP = Math.min(1, Math.max(0, (y / vh - 0.36) / 0.22));
    // Title fades gracefully as it floats upwards
    const heroP = Math.max(0, 1 - y / (vh * 0.52));
    // Top-right whisper trigger hands off smoothly to top nav
    const whisperP = Math.max(0, 1 - y / (vh * 0.42));

    rootStyle.setProperty('--scroll-p', scrollP.toFixed(4));
    rootStyle.setProperty('--stage-y', `${stageDriftY.toFixed(1)}px`);
    rootStyle.setProperty('--masthead-y', `${mastheadDriftY.toFixed(1)}px`);
    rootStyle.setProperty('--ridge-y', `${ridgeDriftY.toFixed(1)}px`);
    rootStyle.setProperty('--stage-vis', backdropVis.toFixed(4));
    rootStyle.setProperty('--nav-p', navP.toFixed(4));
    rootStyle.setProperty('--hero-p', heroP.toFixed(4));
    rootStyle.setProperty('--whisper-p', whisperP.toFixed(4));

    const ridgeClipY = isZen ? vh + 40 : Math.max(0, vh + ridgeDriftY + 42);
    canvasFX?.setBackdropParallax(stageDriftY, backdropVis, ridgeClipY);
    ambientAudio?.updateAtmosphere(null, backdropVis);

    const scrollingStage = !isZen && y > 2;
    if (scrollingStage) clearOpeningIntro();
    document.body.classList.toggle('is-scrolling-stage', scrollingStage);
    document.body.classList.toggle('home-scrolled', navP > 0.14);
    if (navP === 0 && !document.body.classList.contains('is-atmo-open')) {
      document.getElementById('nav-toggle').setAttribute('aria-expanded','false');
    }

    if (y < 24) {
      revealBlocks().forEach((el) => el.classList.remove('is-revealed'));
    } else if (y > vh * 0.32) {
      revealBlocks().forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top < vh * 0.94) {
          el.classList.add('is-revealed');
        }
      });
    }
  };

  const onScroll = () => {
    if (!rafPending) {
      rafPending = true;
      requestAnimationFrame(applyScrollFrame);
    }
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  applyScrollFrame();

  return () => {
    observer.disconnect();
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onScroll);
  };
}

/* ==========================================================================
   02 / FULL POSTS DIRECTORY (SOLID ATMOSPHERIC FOLIO)
   ========================================================================== */
function renderPostsDirectoryView(initialTag = '') {
  const tags = getAllTags();
  let activeCat = '全部';
  let activeTag = initialTag;
  let query = '';

  appRoot.innerHTML = `
    <div class="inner-page-shell inner-page-narrow">
      ${renderAnnouncementBanner()}
      <header class="page-folio-head">
        <div>
          <span class="folio-label">文章归档</span>
          <h1 class="page-folio-title">全部文章</h1>
        </div>
        <div class="search-wrap">
          <input type="search" id="post-search-input" class="folio-search" placeholder="搜索标题、关键词或话题…" autocomplete="off" />
        </div>
      </header>

      <div class="directory-controls">
        <div class="journal-filters" id="dir-cat-bar">
          ${CATEGORIES.map(
            (c, i) => `<button type="button" class="journal-filter-btn ${i === 0 ? 'is-active' : ''}" data-dir-cat="${c}">${c}</button>`
          ).join('')}
        </div>

        <div class="directory-topics-row" id="dir-tag-bar">
          <button type="button" class="topic-filter-btn ${!activeTag ? 'is-active' : ''}" data-dir-tag="">全部话题</button>
          ${tags
            .map(
              (t) => `
            <button type="button" class="topic-filter-btn ${activeTag === t.name ? 'is-active' : ''}" data-dir-tag="${t.name}">
              ${t.name} <span class="aside-topic-num">${t.count}</span>
            </button>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="dir-count-line" id="dir-count-line"></div>
      <div class="journal-list" id="dir-post-list"></div>

      ${renderFooter()}
    </div>
  `;

  const searchInput = document.getElementById('post-search-input');
  const catBar = document.getElementById('dir-cat-bar');
  const tagBar = document.getElementById('dir-tag-bar');
  const listEl = document.getElementById('dir-post-list');
  const countEl = document.getElementById('dir-count-line');

  const updateList = () => {
    const q = query.trim().toLowerCase();
    const matched = POSTS.filter((p) => {
      const catOk = activeCat === '全部' || p.category === activeCat;
      const tagOk = !activeTag || p.tags.includes(activeTag);
      const qOk =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.excerpt.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q));
      return catOk && tagOk && qOk;
    });

    countEl.textContent = `共收录 ${matched.length} 篇文章${activeTag ? ` · 话题「${activeTag}」` : ''}`;
    listEl.innerHTML = matched.length
      ? matched.map((p, i) => renderJournalEntry(p, i, false)).join('')
      : '<p class="empty-state">没有找到匹配的文章，试试更换关键词或清空话题筛选。</p>';
    bindPostCardClicks();
  };

  searchInput.addEventListener('input', (e) => {
    query = e.target.value;
    updateList();
  });

  catBar.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-dir-cat]');
    if (!btn) return;
    activeCat = btn.dataset.dirCat;
    catBar.querySelectorAll('[data-dir-cat]').forEach((el) => el.classList.toggle('is-active', el === btn));
    updateList();
  });

  tagBar.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-dir-tag]');
    if (!btn) return;
    activeTag = btn.dataset.dirTag;
    tagBar.querySelectorAll('[data-dir-tag]').forEach((el) => el.classList.toggle('is-active', el === btn));
    updateList();
  });

  updateList();
}

/* ==========================================================================
   03 / MICRO-NOTES (动态时间线)
   ========================================================================== */
function renderNotesView() {
  appRoot.innerHTML = `
    <div class="inner-page-shell inner-page-narrow">
      <header class="page-folio-head">
        <div>
          <span class="folio-label">时间线</span>
          <h1 class="page-folio-title">动态</h1>
        </div>
        <span class="folio-meta">共 ${MICRO_NOTES.length} 条</span>
      </header>

      <div class="notes-timeline">
        ${
          MICRO_NOTES.length
            ? MICRO_NOTES.map(
                (n) => `
                <article class="note-entry">
                  <div class="note-stamp">
                    <time class="note-date">${n.date}</time>
                    <span class="journal-dot" aria-hidden="true">·</span>
                    <span class="note-sub">${n.time} · ${n.phase}</span>
                    ${n.mood ? `<span class="journal-dot" aria-hidden="true">·</span><span class="note-mood">${n.mood}</span>` : ''}
                  </div>
                  <p class="note-body">${n.content}</p>
                </article>
              `
              ).join('')
            : '<p class="empty-state">还没有发布动态。</p>'
        }
      </div>

      ${renderFooter()}
    </div>
  `;
}

/* ==========================================================================
   04 / ARTICLE READER VIEW (STICKY TOC + SERENE SOLID FOLIO)
   ========================================================================== */
function renderArticleView(slug) {
  const post = getPostBySlug(slug);
  const idx = POSTS.findIndex((p) => p.slug === post.slug);
  const prevPost = idx > 0 ? POSTS[idx - 1] : null;
  const nextPost = idx < POSTS.length - 1 ? POSTS[idx + 1] : null;
  const hasSections = post.toc.some(item => item.id !== 'sec-overview');
  const readTime = formatReadTimeLabel(post.readTime);

  appRoot.innerHTML = `
    <div class="inner-page-shell">
      <div class="article-shell">
        <!-- Sticky Quiet Editorial TOC Rail -->
        <aside class="article-rail" aria-label="文章章节索引">
          <a href="#/posts" class="rail-back">← 返回全部文章</a>

          ${hasSections ? '<button type="button" class="toc-toggle" aria-controls="toc-list" aria-expanded="false">文章目录</button>' : ''}
          <div class="rail-progress-wrap">
            <div class="rail-progress-meta">
              <span>阅读进度</span>
              <span id="read-progress-pct">0%</span>
            </div>
            <div class="rail-progress-track">
              <div class="rail-progress-bar" id="read-progress-bar"></div>
            </div>
          </div>

          <ul class="toc-list" id="toc-list" ${hasSections ? '' : 'hidden'}>
            ${post.toc
              .map(
                (item, i) => `
              <li>
                <a class="toc-link ${i === 0 ? 'is-active' : ''}" href="#${item.id}" data-toc-id="${item.id}">
                  <span class="toc-idx">${item.num}</span>
                  <span>${item.label}</span>
                </a>
              </li>
            `
              )
              .join('')}
          </ul>

          <div class="rail-divider"></div>

          <div class="rail-meta-grid">
            <div class="rail-meta-row"><span>分类</span><span class="rail-meta-val">${post.category}</span></div>
            <div class="rail-meta-row"><span>发布</span><span class="rail-meta-val">${post.date}</span></div>
            <div class="rail-meta-row"><span>阅读</span><span class="rail-meta-val">${readTime}</span></div>
          </div>
        </aside>

        <!-- Clean Solid Editorial Reading Sheet -->
        <article class="article-paper">
          ${post.renderContent()}

          <!-- Reader Likes Widget -->
          <div id="article-like-mount"></div>

          <!-- Prev / Next Article Navigation -->
          <nav class="article-pager" aria-label="上下篇导航">
            ${
              prevPost
                ? `<a class="pager-link" href="#/post/${prevPost.slug}">
                    <span class="pager-kicker">← 上一篇 · ${prevPost.category}</span>
                    <span class="pager-title">${prevPost.shortTitle}</span>
                  </a>`
                : `<a class="pager-link" href="#/posts">
                    <span class="pager-kicker">← 文章归档</span>
                    <span class="pager-title">返回全部文章</span>
                  </a>`
            }
            ${
              nextPost
                ? `<a class="pager-link is-right" href="#/post/${nextPost.slug}">
                    <span class="pager-kicker">下一篇 · ${nextPost.category} →</span>
                    <span class="pager-title">${nextPost.shortTitle}</span>
                  </a>`
                : `<a class="pager-link is-right" href="#/">
                    <span class="pager-kicker">返回首页 →</span>
                    <span class="pager-title">回到博客首页</span>
                  </a>`
            }
          </nav>

          <!-- Article Comments Widget -->
          <div id="article-comments-mount"></div>
        </article>
      </div>

      ${renderFooter()}
    </div>
  `;

  setupArticleInteractions(post);
  mountLikeWidget(document.getElementById('article-like-mount'), post.slug);
  mountCommentsWidget(document.getElementById('article-comments-mount'), {
    target: `post:${post.slug}`,
    title: '文章评论',
    subtitle: '欢迎就本文内容提问、纠错或分享你的经验。',
    kicker: '评论'
  });
}

function setupArticleInteractions(post) {
  appRoot.querySelectorAll('.copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = btn.dataset.copy || '';
      try {
        await navigator.clipboard.writeText(text);
        const old = btn.textContent;
        btn.textContent = '已复制 ✓';
        btn.classList.add('is-copied');
        setTimeout(() => {
          btn.textContent = old;
          btn.classList.remove('is-copied');
        }, 1800);
      } catch {
        btn.textContent = '请手动复制';
      }
    });
  });

  const tocButton = appRoot.querySelector('.toc-toggle');
  tocButton?.addEventListener('click', () => {
    const expanded = tocButton.getAttribute('aria-expanded') === 'true';
    tocButton.setAttribute('aria-expanded', String(!expanded));
  });
  appRoot.querySelectorAll('[data-toc-id]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      tocButton?.setAttribute('aria-expanded', 'false');
      const target = document.getElementById(link.dataset.tocId);
      if (target) target.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
    });
  });

  const progressBar = document.getElementById('read-progress-bar');
  const progressPct = document.getElementById('read-progress-pct');
  const sections = post.toc.map((t) => document.getElementById(t.id)).filter(Boolean);

  let maxScrollPct = 0;
  let activeDwellMs = 0;
  let visibleSince = document.hidden ? null : Date.now();
  let engagementFlushed = false;

  const flushEngagement = () => {
    if (engagementFlushed) return;
    if (visibleSince !== null) {
      activeDwellMs += Date.now() - visibleSince;
      visibleSince = null;
    }
    const dwellSec = Math.round(activeDwellMs / 1000);
    if (dwellSec >= 2) {
      engagementFlushed = true;
      trackEngagement(`#/post/${post.slug}`, dwellSec, maxScrollPct);
    }
  };

  const onVis = () => {
    if (document.hidden) {
      if (visibleSince !== null) {
        activeDwellMs += Date.now() - visibleSince;
        visibleSince = null;
      }
    } else if (visibleSince === null) {
      visibleSince = Date.now();
    }
  };

  const onScroll = () => {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pct = Math.min(100, Math.max(0, Math.round((window.scrollY / maxScroll) * 100)));
    if (pct > maxScrollPct) maxScrollPct = pct;
    if (progressBar) progressBar.style.width = `${pct}%`;
    if (progressPct) progressPct.textContent = `${pct}%`;

    let activeId = sections[0]?.id;
    const nearBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40;
    if (nearBottom && sections.length) {
      activeId = sections[sections.length - 1].id;
    } else {
      for (const sec of sections) {
        if (sec.getBoundingClientRect().top <= 220) {
          activeId = sec.id;
        }
      }
    }
    if (activeId) {
      appRoot.querySelectorAll('[data-toc-id]').forEach((el) => {
        el.classList.toggle('is-active', el.dataset.tocId === activeId);
      });
    }
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('pagehide', flushEngagement);
  onScroll();

  scrollCleanup = () => {
    flushEngagement();
    window.removeEventListener('scroll', onScroll);
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('pagehide', flushEngagement);
  };
}

/* ==========================================================================
   05 / ABOUT, CONTACT, FRIEND LINKS & GUESTBOOK VIEW
   ========================================================================== */
function renderAboutView() {
  const links = SITE_CONFIG.links || [];
  const friends = SITE_CONFIG.friendLinks || [];

  appRoot.innerHTML = `
    <div class="inner-page-shell inner-page-narrow">
      <header class="page-folio-head">
        <div>
          <span class="folio-label">关于</span>
          <h1 class="page-folio-title is-brand">${SITE_CONFIG.brandName}</h1>
          <p class="page-folio-sub">${SITE_CONFIG.bio}</p>
        </div>
      </header>

      <div class="about-folio-grid">
        <section class="about-folio-col">
          <h2 class="aside-title">站点信息</h2>
          <div class="rail-meta-grid">
            <div class="rail-meta-row"><span>站点名称</span><span class="rail-meta-val">${SITE_CONFIG.brandName}</span></div>
            <div class="rail-meta-row"><span>时区</span><span class="rail-meta-val">北京时间 (UTC+8)</span></div>
            <div class="rail-meta-row"><span>昼夜切换</span><span class="rail-meta-val">按北京时间自动同步</span></div>
            <div class="rail-meta-row"><span>背景主题</span><span class="rail-meta-val">雪峰昼夜与天气切换</span></div>
          </div>
        </section>

        <section class="about-folio-col">
          <h2 class="aside-title">联系方式</h2>
          ${
            links.length
              ? `<div class="about-links-list">
                  ${links
                    .map(
                      (l) => `
                    <a class="about-link-row" href="${l.href}" ${l.href.startsWith('http') ? 'target="_blank" rel="noopener noreferrer"' : ''}>
                      <span class="about-link-label">${l.label}</span>
                      <span class="about-link-val">${l.href.replace(/^mailto:/, '')}</span>
                    </a>
                  `
                    )
                    .join('')}
                </div>`
              : '<p class="aside-empty">暂无公开联系方式。</p>'
          }
        </section>
      </div>

      ${
        friends.length
          ? `<section class="about-friends-block">
              <h2 class="aside-title" style="margin-bottom: 16px;">友情链接</h2>
              <div class="friend-links-grid">
                ${friends
                  .map(
                    (f) => `
                  <a class="friend-folio-row" href="${f.href}" target="_blank" rel="noopener noreferrer">
                    <div class="friend-folio-head">
                      <strong>${f.name}</strong>
                      <span aria-hidden="true">↗</span>
                    </div>
                    <p>${f.desc || f.href}</p>
                  </a>
                `
                  )
                  .join('')}
              </div>
            </section>`
          : ''
      }

      <div class="about-guestbook-wrap" id="about-guestbook-mount"></div>

      ${renderFooter()}
    </div>
  `;

  mountCommentsWidget(document.getElementById('about-guestbook-mount'), {
    target: 'guestbook',
    title: '留言板',
    subtitle: '欢迎打个招呼、交换友链或随便聊两句。',
    kicker: '留言'
  });
}

/* ==========================================================================
   HASH ROUTER
   ========================================================================== */
function updateActiveNav(routeKey) {
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.classList.toggle('is-active', el.dataset.nav === routeKey);
    if (el.dataset.nav === routeKey) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });
}

function handleRoute() {
  if (scrollCleanup) {
    scrollCleanup();
    scrollCleanup = null;
  }

  atmoPanel.setAttribute('hidden', '');
  atmoToggle.setAttribute('aria-expanded', 'false');
  whisperToggle?.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('is-atmo-open');

  const raw = window.location.hash || '#/';
  const [path, queryStr] = raw.split('?');
  const params = new URLSearchParams(queryStr || '');
  const isHomeRoute =
    path !== '#/admin' &&
    !path.startsWith('#/post/') &&
    path !== '#/posts' &&
    path !== '#/archive' &&
    path !== '#/notes' &&
    path !== '#/about';

  document.body.classList.toggle('route-home', isHomeRoute);
  document.body.classList.toggle('route-admin', path === '#/admin');
  document.body.classList.remove('home-scrolled', 'is-scrolling-stage', 'near-campfire');
  if (!isHomeRoute) clearOpeningIntro();

  const rootStyle = document.documentElement.style;
  if (isHomeRoute) {
    rootStyle.setProperty('--scroll-p', '0');
    rootStyle.setProperty('--stage-y', '0px');
    rootStyle.setProperty('--masthead-y', '0px');
    rootStyle.setProperty('--ridge-y', '0px');
    rootStyle.setProperty('--stage-vis', '1');
    rootStyle.setProperty('--nav-p', '0');
    rootStyle.setProperty('--hero-p', '1');
    rootStyle.setProperty('--whisper-p', '1');
    canvasFX?.setBackdropParallax(0, 1, window.innerHeight + 40);
    ambientAudio?.updateAtmosphere(null, 1);
  } else {
    rootStyle.setProperty('--scroll-p', '1');
    rootStyle.setProperty('--stage-y', '0px');
    rootStyle.setProperty('--masthead-y', '0px');
    rootStyle.setProperty('--ridge-y', '0px');
    rootStyle.setProperty('--stage-vis', '0');
    rootStyle.setProperty('--nav-p', '1');
    rootStyle.setProperty('--hero-p', '0');
    rootStyle.setProperty('--whisper-p', '0');
    canvasFX?.setBackdropParallax(0, 0, 0);
    ambientAudio?.updateAtmosphere(null, 0);
  }

  window.scrollTo({ top: 0, behavior: 'instant' });

  if (path === '#/admin') {
    scrollCleanup = renderAdminConsole(appRoot, { atmosphere, renderFooter });
    updateActiveNav('');
  } else if (path.startsWith('#/post/')) {
    const slug = path.replace('#/post/', '');
    renderArticleView(slug);
    updateActiveNav('posts');
    trackPageView(path, getPostBySlug(slug).shortTitle);
  } else if (path === '#/posts' || path === '#/archive') {
    renderPostsDirectoryView(params.get('tag') || '');
    updateActiveNav('posts');
    trackPageView(path, '全部文章');
  } else if (path === '#/notes') {
    renderNotesView();
    updateActiveNav('notes');
    trackPageView(path, '动态');
  } else if (path === '#/about') {
    renderAboutView();
    updateActiveNav('about');
    trackPageView(path, '关于');
  } else {
    scrollCleanup = renderHomeView();
    triggerOpeningPushInIfNeeded();
    updateActiveNav('home');
    trackPageView('#/', SITE_CONFIG.brandName);
  }

  bindAnnouncementClose();
  bindScrollTopButtons();

  // Subtle hidden admin entrance: double-click copyright text in footer
  appRoot.querySelector('.footer-secret-trigger')?.addEventListener('dblclick', () => {
    window.location.hash = '#/admin';
  });
}

/* ==========================================================================
   BOOT
   ========================================================================== */
function boot() {
  document.documentElement.classList.toggle(
    'use-cloud-transition',
    Boolean(SCENE_FEATURES.cloudScrollTransition)
  );
  document.documentElement.classList.toggle(
    'use-reading-atmosphere',
    Boolean(SCENE_FEATURES.readingAtmosphere)
  );

  renderAtmosphereControls();
  setupAmbientAudioControls();

  backdropManager = new BackdropManager(slotA, slotB);
  // Only commit a new tone, soundscape and reflection once that photo is ready.
  const refreshScene = async (snap) => {
    await backdropManager.update(snap.timePhase);
    const latest = atmosphere.getSnapshot();
    if (backdropManager.currentKey !== latest.lightKey) return;
    atmosphere.applyToDOM();
    canvasFX.updateState(latest);
    ambientAudio?.updateAtmosphere(latest);
  };
  atmosphere = new AtmosphereController((snap, reason) => {
    syncAtmosphereHUD(snap);
    if (reason !== 'tick') refreshScene(snap);
  });
  window.addEventListener('online', () => {
    const snap = atmosphere.getSnapshot();
    if (backdropManager.currentKey !== snap.lightKey) refreshScene(snap);
  });

  const initialSnap = atmosphere.getSnapshot();
  refreshScene(initialSnap);
  canvasFX = new ManorCanvasFX(canvasEl, parallaxEl);
  canvasFX.onDragonApproach = (direction, force) => ambientAudio?.dragonApproach(direction, force);
  canvasFX.onWingbeat = pan => ambientAudio?.wingbeat(pan);
  canvasFX.onWind = wind => ambientAudio?.setWind(wind);
  window.__MANOR_FX__ = canvasFX;
  setupCampfirePokeInteraction();
  atmosphere.start();
  syncAtmosphereHUD(initialSnap);
  canvasFX.updateState(initialSnap);
  ambientAudio?.updateAtmosphere(initialSnap);
  canvasFX.start();

  window.addEventListener('hashchange', handleRoute);
  handleRoute();
  ambientAudio?.restore();
}

boot();
