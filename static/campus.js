'use strict';

/* ============================================================
   The Campus Arrives — Arrival Palace scroll journey
   Scroll position drives the scene. One rAF loop, eased follow,
   transform + opacity only, paused off-screen.
   ============================================================ */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

function seededRand(seed) {
  let t = seed + 0x6D2B79F5;
  return () => {
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- data: 19 photos + 2 tiles, five chapters ---------- */
/* desktop: 6 cols x 4 rows · mobile: 3 cols x 5 rows (null = hidden) */
const ITEMS = [
  { src: 'assets/campus.jpg',            alt: 'The campus building in morning light',        ch: 0, d: [2, 1, 2, 2], m: [1, 1, 2, 2] },
  { src: 'assets/campus-walk.jpg',       alt: 'Two students walking and talking on campus',  ch: 0, d: [0, 0, 1, 1], m: [0, 0, 1, 1] },
  { src: 'assets/campus-walk-2.jpg',     alt: 'Students walking past the brick building',    ch: 0, d: [2, 3, 1, 1], m: null },
  { src: 'assets/study-desk.jpg',        alt: 'A study desk with notebooks, books and tea',  ch: 1, d: [1, 0, 1, 1], m: [1, 0, 1, 1] },
  { src: 'assets/library.jpg',           alt: 'Students studying in the library',            ch: 1, d: [2, 0, 1, 1], m: [2, 0, 1, 1] },
  { src: 'assets/classroom-hands.jpg',   alt: 'A teacher with students raising their hands', ch: 1, d: [3, 0, 1, 1], m: null },
  { src: 'assets/classroom-raise.jpg',   alt: 'Schoolchildren raising hands in class',       ch: 1, d: [0, 2, 1, 1], m: [0, 1, 1, 1] },
  { src: 'assets/science-volcano.jpg',   alt: 'Children amazed by a blue volcano experiment', ch: 1, d: [0, 1, 1, 1], m: null },
  { src: 'assets/science-lab.jpg',       alt: 'Young scientists with colourful flasks',      ch: 1, d: [1, 2, 1, 1], m: [0, 2, 1, 1] },
  { src: 'assets/art-class.jpg',         alt: 'Children painting in art class',              ch: 1, d: [1, 1, 1, 1], m: [2, 4, 1, 1] },
  { src: 'assets/art-drawing.jpg',       alt: 'Children drawing at a table',                 ch: 1, d: [0, 3, 1, 1], m: null },
  { src: 'assets/report-card.jpg',       alt: 'A school report card with A grades',          ch: 2, d: [4, 0, 1, 1], m: [0, 3, 1, 1] },
  { src: 'assets/report-illustration.jpg', alt: 'An illustrated report card with A grades',  ch: 2, d: [4, 1, 1, 1], m: null },
  { src: 'assets/basketball.jpg',        alt: 'Students playing basketball on the court',    ch: 3, d: [5, 0, 1, 1], m: [1, 3, 1, 1] },
  { src: 'assets/playground.jpg',        alt: 'Children playing on the school playground',   ch: 3, d: [5, 2, 1, 1], m: [2, 3, 1, 1] },
  { src: 'assets/soccer-grass.jpg',      alt: 'Children playing soccer on the grass',        ch: 3, d: [5, 1, 1, 1], m: [0, 4, 1, 1] },
  { src: 'assets/soccer-turf.jpg',       alt: 'Children playing soccer on artificial turf',  ch: 3, d: [4, 2, 1, 1], m: null },
  { src: 'assets/graduation-sun.jpg',    alt: 'Graduates throwing caps into the morning sun', ch: 4, d: [1, 3, 1, 1], m: [1, 4, 1, 1] },
  { src: 'assets/graduation-sunset.jpg', alt: 'Graduation caps in the air at sunset',        ch: 4, d: [3, 3, 1, 1], m: null },
  { tile: 'dark',     ch: 4, d: [4, 3, 1, 1], m: null },
  { tile: 'marigold', ch: 4, d: [5, 3, 1, 1], m: null },
];

const CHAPTER_START = [0.06, 0.22, 0.38, 0.54, 0.70];
const CHAPTER_DUR = 0.20;
const STAGGER = 0.012;

/* ---------- elements ---------- */
const scrollTrack = $('#scrollTrack');
const stage = $('#stage');
const mosaic = $('#mosaic');
const intro = $('#intro');
const captions = $$('.caption');
const ctaRound = $('#ctaRound');
const scrollHint = $('#scrollHint');
const progressLabel = $('#progressLabel');
const skipIntro = $('#skipIntro');
const chapterDots = $$('#chapterDots button');
const staticWrap = $('#staticWrap');
const staticMosaic = $('#staticMosaic');

const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

const state = {
  reduced: reduceQuery.matches,
  items: [],          // { el, item, idxInChapter, s, m }
  running: false,
  last: 0,
  progress: 0,
  mouse: { x: 0, y: 0 },
  mouseTarget: { x: 0, y: 0 },
  mobile: false,
};

/* ---------- build ---------- */

function buildItemEl(item) {
  if (item.tile) {
    const el = document.createElement('div');
    el.className = 'mosaic-tile ' + (item.tile === 'dark' ? 'mosaic-tile-dark' : 'mosaic-tile-marigold');
    const p = document.createElement('p');
    const strong = document.createElement('strong');
    if (item.tile === 'dark') {
      p.textContent = 'Est. 2026 · Campus Portal';
      strong.textContent = 'One campus, every chapter.';
    } else {
      p.textContent = '19 moments';
      strong.textContent = 'One campus.';
    }
    el.append(p, strong);
    return el;
  }
  const el = document.createElement('div');
  el.className = 'mosaic-item';
  const img = document.createElement('img');
  img.src = item.src;
  img.alt = item.alt;
  img.loading = 'eager';
  img.decoding = 'async';
  el.append(img);
  return el;
}

function buildMosaic() {
  mosaic.replaceChildren();
  state.items = [];
  const perChapter = [0, 0, 0, 0, 0];
  ITEMS.forEach((item, i) => {
    const el = buildItemEl(item);
    mosaic.append(el);
    state.items.push({ el, item, idxInChapter: perChapter[item.ch]++, seed: i * 7919 + 13 });
  });
}

function buildStatic() {
  staticMosaic.replaceChildren();
  const mobile = window.innerWidth < 768;
  ITEMS.forEach(item => {
    const pos = mobile ? item.m : item.d;
    if (!pos) return;
    const el = buildItemEl(item);
    el.style.gridColumn = `${pos[0] + 1} / span ${pos[2]}`;
    el.style.gridRow = `${pos[1] + 1} / span ${pos[3]}`;
    if (pos[2] === 2 && pos[3] === 2) el.classList.add('span-2x2');
    staticMosaic.append(el);
  });
}

/* ---------- layout: mosaic cells + scattered starts ---------- */

function layout() {
  const stageW = stage.clientWidth;
  const stageH = stage.clientHeight;
  if (!stageW || !stageH) return;
  state.mobile = stageW < 768;

  const cols = state.mobile ? 3 : 6;
  const rows = state.mobile ? 5 : 4;
  const gap = state.mobile ? 8 : 10;
  const W = state.mobile ? stageW * 0.94 : Math.min(stageW * 0.94, 1240);
  const H = state.mobile ? stageH * 0.76 : Math.min(stageH * 0.80, 740);
  const ox = (stageW - W) / 2;
  const oy = (stageH - H) / 2;
  const cellW = (W - (cols - 1) * gap) / cols;
  const cellH = (H - (rows - 1) * gap) / rows;

  for (const entry of state.items) {
    const pos = state.mobile ? entry.item.m : entry.item.d;
    if (!pos) {
      entry.el.style.display = 'none';
      entry.m = null;
      entry.s = null;
      continue;
    }
    entry.el.style.display = '';
    const [col, row, w, h] = pos;
    const mw = w * cellW + (w - 1) * gap;
    const mh = h * cellH + (h - 1) * gap;
    entry.m = { x: ox + col * (cellW + gap), y: oy + row * (cellH + gap), w: mw, h: mh };
    entry.el.style.width = `${mw}px`;
    entry.el.style.height = `${mh}px`;

    /* scattered start: seeded, biased away from the centre headline */
    const rand = seededRand(entry.seed);
    let sx = rand() * Math.max(0, stageW - mw);
    let sy = rand() * Math.max(0, stageH - mh);
    const cx = sx + mw / 2;
    const cy = sy + mh / 2;
    if (Math.abs(cx - stageW / 2) < stageW * 0.30 && Math.abs(cy - stageH / 2) < stageH * 0.26) {
      sx = (rand() < 0.5 ? 0.02 : 0.98 - mw / stageW) * stageW;
      sy = rand() * Math.max(0, stageH - mh);
    }
    entry.s = { x: sx, y: sy, r: (rand() - 0.5) * 30, sc: 0.55 + rand() * 0.3 };
  }
  paint(state.progress);
}

/* ---------- paint ---------- */

function itemWindow(entry) {
  const start = CHAPTER_START[entry.item.ch] + entry.idxInChapter * STAGGER;
  return [start, start + CHAPTER_DUR];
}

function paint(p) {
  const mx = state.mouse.x;
  const my = state.mouse.y;

  for (const entry of state.items) {
    if (!entry.m || !entry.s) continue;
    const [a, b] = itemWindow(entry);
    const t = smooth((p - a) / (b - a));
    const x = lerp(entry.s.x, entry.m.x, t) + mx * 18 * (1 - t);
    const y = lerp(entry.s.y, entry.m.y, t) + my * 14 * (1 - t);
    const r = lerp(entry.s.r, 0, t) + mx * 3 * (1 - t);
    const sc = lerp(entry.s.sc, 1, t);
    entry.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${r.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
    entry.el.style.opacity = String(t);
  }

  /* intro + hint fade out early */
  const introOut = smooth(p / 0.10);
  intro.style.opacity = String(1 - introOut);
  intro.style.transform = `translate(-50%, calc(-50% - ${(introOut * 36).toFixed(1)}px))`;
  scrollHint.style.opacity = String(1 - smooth(p / 0.06));

  /* captions */
  captions.forEach((cap, i) => {
    let op;
    if (i < 5) {
      const a = CHAPTER_START[i] - 0.02;
      const b = i < 4 ? CHAPTER_START[i + 1] - 0.02 : 0.88;
      op = smooth((p - a) / 0.04) * (1 - smooth((p - b) / 0.04));
    } else {
      op = smooth((p - 0.88) / 0.04);
    }
    cap.style.opacity = String(op);
    cap.style.transform = `translateY(${((1 - op) * 14).toFixed(1)}px)`;
  });

  /* final CTA */
  const ctaIn = smooth((p - 0.88) / 0.10);
  ctaRound.style.opacity = String(ctaIn);
  ctaRound.style.transform = `scale(${lerp(0.8, 1, ctaIn).toFixed(3)}) translateY(${lerp(20, 0, ctaIn).toFixed(1)}px)`;
  ctaRound.style.pointerEvents = ctaIn > 0.5 ? 'auto' : 'none';

  /* progress + dots */
  progressLabel.textContent = `${String(Math.round(p * 100)).padStart(3, '0')}%`;
  let active = 0;
  for (let i = 0; i < 5; i++) if (p >= CHAPTER_START[i] - 0.02) active = i;
  chapterDots.forEach((dot, i) => dot.classList.toggle('is-active', i === active));
}

/* ---------- rAF loop ---------- */

function frame(now) {
  if (!state.running) return;
  const dt = Math.min(64, now - (state.last || now));
  state.last = now;
  const follow = 1 - Math.pow(0.88, dt / 16.7);
  const rect = scrollTrack.getBoundingClientRect();
  const total = scrollTrack.offsetHeight - window.innerHeight;
  const target = total > 0 ? clamp(-rect.top / total, 0, 1) : 0;
  state.progress += (target - state.progress) * follow;
  state.mouse.x += (state.mouseTarget.x - state.mouse.x) * follow;
  state.mouse.y += (state.mouseTarget.y - state.mouse.y) * follow;
  paint(state.progress);
  requestAnimationFrame(frame);
}

function startLoop() {
  if (state.running || state.reduced) return;
  state.running = true;
  state.last = performance.now();
  requestAnimationFrame(frame);
}

function stopLoop() {
  state.running = false;
}

const io = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting) startLoop();
    else stopLoop();
  }
}, { threshold: 0 });
io.observe(scrollTrack);

/* ---------- mouse parallax ---------- */
stage.addEventListener('mousemove', e => {
  state.mouseTarget.x = (e.clientX / window.innerWidth - 0.5) * 2;
  state.mouseTarget.y = (e.clientY / window.innerHeight - 0.5) * 2;
});
stage.addEventListener('mouseleave', () => {
  state.mouseTarget.x = 0;
  state.mouseTarget.y = 0;
});

/* ---------- skip + dots ---------- */

function scrollToProgress(p) {
  const top = scrollTrack.offsetTop + p * (scrollTrack.offsetHeight - window.innerHeight);
  window.scrollTo({ top, behavior: state.reduced ? 'auto' : 'smooth' });
}

skipIntro.addEventListener('click', () => scrollToProgress(1));
chapterDots.forEach(dot => {
  dot.addEventListener('click', () => {
    scrollToProgress(CHAPTER_START[Number(dot.dataset.chapter)] + 0.06);
  });
});

/* ---------- resize ---------- */
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (state.reduced) buildStatic();
    else layout();
  }, 150);
});

/* ---------- reduced motion ---------- */

function applyMotionMode() {
  state.reduced = reduceQuery.matches;
  document.documentElement.classList.toggle('reduce-motion', state.reduced);
  if (state.reduced) {
    stopLoop();
    scrollTrack.hidden = true;
    staticWrap.hidden = false;
    buildStatic();
  } else {
    scrollTrack.hidden = false;
    staticWrap.hidden = true;
    buildMosaic();
    layout();
    startLoop();
  }
}

reduceQuery.addEventListener('change', applyMotionMode);

/* ---------- init ---------- */
applyMotionMode();
