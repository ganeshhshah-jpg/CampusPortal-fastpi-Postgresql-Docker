'use strict';

/* ============================================================
   Campus Portal — application logic (no frameworks)
   ============================================================ */

/* ---------- tiny helpers ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

function initials(name) {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1] ? parts[1][0] : '')).toUpperCase();
}

function hexToRgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function seededRand(seed) {
  let t = seed + 0x6D2B79F5;
  return () => {
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- grades (computed in the browser) ---------- */
const GRADES = ['A+', 'A', 'B', 'C', 'F'];

function gradeFor(marks) {
  if (marks >= 90) return 'A+';
  if (marks >= 80) return 'A';
  if (marks >= 70) return 'B';
  if (marks >= 60) return 'C';
  return 'F';
}

function chipClassFor(grade) {
  return 'chip-' + grade.toLowerCase().replace('+', '-plus');
}

function gradeChip(marks) {
  const g = gradeFor(marks);
  const chip = document.createElement('span');
  chip.className = 'chip ' + chipClassFor(g);
  chip.textContent = g;
  return chip;
}

function uniqueCourses(students) {
  const map = new Map();
  for (const s of students) {
    const key = String(s.course).toLowerCase();
    if (!map.has(key)) map.set(key, s.course);
  }
  return [...map.values()].sort((a, b) => a.localeCompare(b));
}

/* ---------- settings (localStorage, guarded) ---------- */
const SETTINGS_KEY = 'campus-portal-settings';
const PALETTES = { cobalt: '#2438E8', meadow: '#0B7A55', coral: '#C2412D' };

function loadSettings() {
  const defaults = { palette: 'cobalt', goal: 80, reduceMotion: false };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable — keep running with in-memory settings */
  }
}

const settings = loadSettings();

/* ---------- state ---------- */
const state = {
  route: null,
  reducedMotion: false,
  cache: [],
  cacheReady: false,
  cachePromise: null,
  cacheController: null,
  list: {
    course: '', sortBy: 'marks', order: 'desc', page: 1, limit: 6,
    view: 'cards', students: [], total: 0, loading: false,
  },
  listController: null,
  drawer: { mode: 'add', student: null, saving: false },
  home: {
    cards: [], built: false, running: false, last: 0,
    progress: 0, mouse: { x: 0, y: 0 }, mouseTarget: { x: 0, y: 0 },
  },
};

/* ---------- element refs ---------- */
const sideCount = $('#sideCount');
const homeScroll = $('#homeScroll'), homeStage = $('#homeStage'), homeHeadline = $('#homeHeadline');
const homeCards = $('#homeCards'), homeColLabels = $('#homeColLabels'), homeCta = $('#homeCta');
const homeScrollHint = $('#homeScrollHint'), skipIntro = $('#skipIntro');
const homeLoading = $('#homeLoading'), homeEmpty = $('#homeEmpty'), homeAddFirst = $('#homeAddFirst');
const homeStatic = $('#homeStatic'), staticCols = $('#staticCols');
const homeStaticEmpty = $('#homeStaticEmpty'), homeStaticAdd = $('#homeStaticAdd');

const dashSkeletons = $('#dashSkeletons'), dashError = $('#dashError'), dashErrorText = $('#dashErrorText');
const dashStats = $('#dashStats');
const statAvg = $('#statAvg'), statTotal = $('#statTotal'), statCourses = $('#statCourses');
const statPass = $('#statPass'), statPassNote = $('#statPassNote');
const statTop = $('#statTop'), statTopNote = $('#statTopNote');
const gaugeProgress = $('#gaugeProgress'), gaugeGoal = $('#gaugeGoal'), gaugeGoalLabel = $('#gaugeGoalLabel');
const heatmap = $('#heatmap'), heatmapEmpty = $('#heatmapEmpty');
const panelTitle = $('#panelTitle'), panelSub = $('#panelSub'), panelList = $('#panelList'), panelEmpty = $('#panelEmpty');
const leaderboard = $('#leaderboard'), leaderboardEmpty = $('#leaderboardEmpty');

const viewCards = $('#viewCards'), viewTable = $('#viewTable');
const filterCourse = $('#filterCourse'), sortBy = $('#sortBy'), sortOrder = $('#sortOrder'), pageSize = $('#pageSize');
const quickFindBtn = $('#quickFindBtn'), addStudentBtn = $('#addStudentBtn');
const listStatus = $('#listStatus'), cardsGrid = $('#cardsGrid');
const tableWrap = $('#tableWrap'), tableBody = $('#tableBody');
const listSkeletons = $('#listSkeletons');
const listEmpty = $('#listEmpty'), listEmptyTitle = $('#listEmptyTitle'), listEmptyText = $('#listEmptyText'), listEmptyAction = $('#listEmptyAction');
const listError = $('#listError'), listErrorText = $('#listErrorText');
const pagination = $('#pagination'), fabAdd = $('#fabAdd');

const goalInput = $('#goalInput'), motionSwitch = $('#motionSwitch'), settingsSaved = $('#settingsSaved');

const drawer = $('#drawer'), drawerTitle = $('#drawerTitle'), drawerKicker = $('#drawerKicker');
const drawerClose = $('#drawerClose'), studentForm = $('#studentForm');
const previewAvatar = $('#previewAvatar'), previewName = $('#previewName'), previewCourse = $('#previewCourse');
const previewId = $('#previewId'), previewRing = $('#previewRing'), previewMarks = $('#previewMarks'), previewGrade = $('#previewGrade');
const fId = $('#fId'), fName = $('#fName'), fAge = $('#fAge'), fCourse = $('#fCourse'), fMarks = $('#fMarks'), fEmail = $('#fEmail');
const formError = $('#formError');
const drawerDeleteBtn = $('#drawerDeleteBtn'), drawerEditBtn = $('#drawerEditBtn');
const drawerCancel = $('#drawerCancel'), saveBtn = $('#saveBtn');

const quickFind = $('#quickFind'), qfInput = $('#qfInput'), qfResults = $('#qfResults');
const qfEmpty = $('#qfEmpty'), qfError = $('#qfError');

const confirmDialog = $('#confirmDialog'), confirmText = $('#confirmText');
const confirmCancel = $('#confirmCancel'), confirmDelete = $('#confirmDelete');

const toasts = $('#toasts');

/* ============================================================
   API layer
   ============================================================ */

/* API connection to Render backend (no trailing slash) */
const API_BASE_URL = 'https://campusportal-fastpi-postgresql-docker.onrender.com';

async function api(path, options = {}) {
  const url = `${API_BASE_URL}${path}`;
  const headers = new Headers(options.headers || {});

  /* only requests with a body need a Content-Type */
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });

  let data = null;
  try { data = await res.json(); } catch { data = null; }

  if (!res.ok) {
    const err = new Error(`Request failed (${res.status})`);
    err.status = res.status;
    err.detail = data && typeof data === 'object' ? data.detail : null;
    throw err;
  }
  return data;
}

/* ---------- full-roster cache (limit=100, page by page) ---------- */
async function ensureCache(force = false) {
  if (state.cacheReady && !force) return state.cache;
  if (state.cachePromise && !force) return state.cachePromise;
  if (state.cacheController) state.cacheController.abort();

  const controller = new AbortController();
  state.cacheController = controller;
  const promise = (async () => {
    const all = [];
    let page = 1;
    let total = Infinity;
    while (all.length < total) {
      const data = await api(`/students?limit=100&page=${page}`, { signal: controller.signal });
      total = data.total_students;
      all.push(...data.students);
      if (data.students.length === 0) break; // safety net
      page += 1;
    }
    state.cache = all;
    state.cacheReady = true;
    updateSideCount();
    rebuildCourseOptions();
    return all;
  })();
  state.cachePromise = promise;
  try {
    return await promise;
  } finally {
    if (state.cachePromise === promise) state.cachePromise = null;
    if (state.cacheController === controller) state.cacheController = null;
  }
}

async function refreshCache() {
  state.cacheReady = false;
  return ensureCache(true);
}

function updateSideCount() {
  sideCount.textContent = String(state.cache.length);
}

function rebuildCourseOptions() {
  const courses = uniqueCourses(state.cache);
  const current = filterCourse.value;
  filterCourse.replaceChildren(new Option('All courses', ''));
  for (const c of courses) filterCourse.append(new Option(c, c));
  if (current && !courses.includes(current)) {
    filterCourse.value = '';
    state.list.course = '';
    state.list.page = 1;
    if (state.route === 'students') loadList();
  } else {
    filterCourse.value = current;
  }
}

/* ============================================================
   Router (hash)
   ============================================================ */
const ROUTES = ['home', 'dashboard', 'students', 'settings'];

function currentRoute() {
  const h = location.hash.replace('#', '');
  return ROUTES.includes(h) ? h : 'home';
}

function renderRoute() {
  const route = currentRoute();
  const changed = route !== state.route;
  state.route = route;
  $$('.page').forEach(p => { p.hidden = p.dataset.page !== route; });
  $$('[data-route]').forEach(a => {
    const active = a.dataset.route === route;
    a.classList.toggle('is-active', active);
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  if (changed) window.scrollTo(0, 0);
  if (route === 'home') initHome();
  else stopSceneLoop();
  if (route === 'dashboard') loadDashboard();
  if (route === 'students') loadList();
}

window.addEventListener('hashchange', renderRoute);

/* ============================================================
   HOME — "the class assembles"
   ============================================================ */

function pickHomeStudents(students, max) {
  const byCourse = new Map();
  for (const s of students) {
    const key = String(s.course).toLowerCase();
    if (!byCourse.has(key)) byCourse.set(key, []);
    byCourse.get(key).push(s);
  }
  const groups = [...byCourse.values()];
  const picked = [];
  let i = 0;
  while (picked.length < max && groups.some(g => g.length)) {
    const g = groups[i % groups.length];
    if (g.length) picked.push(g.shift());
    i += 1;
  }
  return picked;
}

function buildHomeCardInner(s) {
  const inner = document.createElement('div');
  inner.className = 'home-card-inner';
  const av = document.createElement('span');
  av.className = 'avatar';
  av.textContent = initials(s.name);
  const meta = document.createElement('div');
  meta.className = 'hc-meta';
  const name = document.createElement('p');
  name.className = 'hc-name';
  name.textContent = s.name;
  const course = document.createElement('p');
  course.className = 'hc-course';
  course.textContent = s.course;
  meta.append(name, course);
  const side = document.createElement('div');
  side.className = 'hc-side';
  const marks = document.createElement('span');
  marks.className = 'hc-marks';
  marks.textContent = String(s.marks);
  side.append(marks, gradeChip(s.marks));
  inner.append(av, meta, side);
  return inner;
}

function buildHomeCards(students) {
  const stageW = homeStage.clientWidth;
  const maxCards = stageW < 768 ? 12 : 24;
  const picked = pickHomeStudents(students, maxCards);
  const sampled = picked.length < students.length;

  homeCards.replaceChildren();
  homeColLabels.replaceChildren();
  state.home.cards = [];
  state.home.built = false;
  homeLoading.hidden = true;

  if (!picked.length) {
    homeEmpty.hidden = false;
    homeHeadline.style.opacity = '0';
    homeCta.style.opacity = '0';
    homeScrollHint.style.opacity = '0';
    return;
  }
  homeEmpty.hidden = true;
  homeHeadline.style.opacity = '';
  homeCta.style.opacity = '';
  homeScrollHint.style.opacity = '';

  for (const s of picked) {
    const el = document.createElement('div');
    el.className = 'home-card';
    el.append(buildHomeCardInner(s));
    homeCards.append(el);
    state.home.cards.push({ el, student: s, s: null, g: null, c: null });
  }

  const counts = {};
  for (const s of picked) {
    const g = gradeFor(s.marks);
    counts[g] = (counts[g] || 0) + 1;
  }
  GRADES.forEach((g, i) => {
    const label = document.createElement('div');
    label.className = 'col-label';
    const gradeEl = document.createElement('div');
    gradeEl.className = 'col-grade';
    gradeEl.textContent = g;
    const countEl = document.createElement('div');
    countEl.className = 'col-count';
    countEl.textContent = sampled ? `${counts[g] || 0} shown · sample` : `${counts[g] || 0} students`;
    label.append(gradeEl, countEl);
    label.style.left = `${((i + 0.5) * stageW) / 5}px`;
    homeColLabels.append(label);
  });

  layoutHomeCards();
  state.home.built = true;
  paintScene(state.home.progress);
}

function layoutHomeCards() {
  const stageW = homeStage.clientWidth;
  const stageH = homeStage.clientHeight;
  const cardW = window.innerWidth < 768 ? 150 : 208;
  const cardH = window.innerWidth < 768 ? 62 : 74;
  const cards = state.home.cards;
  const n = cards.length;
  if (!n || !stageW || !stageH) return;

  /* phase 1 — scattered */
  cards.forEach((card, i) => {
    const rand = seededRand(i * 7919 + 13);
    let x = rand() * Math.max(0, stageW - cardW);
    let y = rand() * Math.max(0, stageH - cardH);
    const cx = x + cardW / 2;
    const cy = y + cardH / 2;
    if (Math.abs(cx - stageW / 2) < stageW * 0.30 && Math.abs(cy - stageH * 0.46) < stageH * 0.24) {
      x = (rand() < 0.5 ? 0.03 : 0.97 - cardW / stageW) * stageW;
      y = rand() * Math.max(0, stageH - cardH);
    }
    card.s = { x, y, r: (rand() - 0.5) * 26, sc: 0.9 + rand() * 0.15 };
  });

  /* phase 2 — neat roster grid */
  const cols = clamp(Math.round(Math.sqrt(n * (stageW / stageH))), 2, 6);
  const rows = Math.ceil(n / cols);
  const cellW = stageW / cols;
  const cellH = stageH / rows;
  cards.forEach((card, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    card.g = { x: col * cellW + (cellW - cardW) / 2, y: row * cellH + (cellH - cardH) / 2, r: 0, sc: 1 };
  });

  /* phase 3 — five grade columns */
  const colW = stageW / 5;
  const byGrade = new Map(GRADES.map(g => [g, []]));
  cards.forEach(card => byGrade.get(gradeFor(card.student.marks)).push(card));
  GRADES.forEach((g, gi) => {
    const group = byGrade.get(g);
    const c = group.length;
    if (!c) return;
    const gap = 10;
    const totalH = c * cardH + (c - 1) * gap;
    const sc = Math.min(1, (stageH * 0.72) / totalH);
    const yStart = (stageH - totalH * sc) / 2;
    group.forEach((card, k) => {
      card.c = { x: gi * colW + (colW - cardW * sc) / 2, y: yStart + k * (cardH + gap) * sc, r: 0, sc };
    });
  });
}

function paintScene(p) {
  if (!state.home.built) return;
  const t1 = smooth((p - 0.25) / 0.40);
  const t2 = smooth((p - 0.65) / 0.35);
  const mx = state.home.mouse.x;
  const my = state.home.mouse.y;
  for (const card of state.home.cards) {
    if (!card.s || !card.g || !card.c) continue;
    const x = lerp(lerp(card.s.x, card.g.x, t1), card.c.x, t2) + mx * 16 * (1 - t1);
    const y = lerp(lerp(card.s.y, card.g.y, t1), card.c.y, t2) + my * 12 * (1 - t1);
    const r = lerp(lerp(card.s.r, card.g.r, t1), card.c.r, t2) + mx * 4 * (1 - t1);
    const sc = lerp(lerp(card.s.sc, card.g.sc, t1), card.c.sc, t2);
    card.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${r.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
  }
  const headOut = smooth((p - 0.18) / 0.22);
  homeHeadline.style.opacity = String(1 - headOut);
  homeHeadline.style.transform = `translate(-50%, calc(-50% - ${(headOut * 34).toFixed(1)}px))`;
  homeColLabels.style.opacity = String(smooth((p - 0.78) / 0.18));
  const ctaIn = smooth((p - 0.85) / 0.15);
  homeCta.style.opacity = String(ctaIn);
  homeCta.style.transform = `translate(-50%, ${lerp(24, 0, ctaIn).toFixed(1)}px)`;
  homeCta.style.pointerEvents = ctaIn > 0.5 ? 'auto' : 'none';
  homeScrollHint.style.opacity = String(1 - smooth(p / 0.08));
  const skipVisible = p < 0.92;
  skipIntro.style.opacity = skipVisible ? '1' : '0';
  skipIntro.style.pointerEvents = skipVisible ? 'auto' : 'none';
}

function sceneFrame(now) {
  if (!state.home.running) return;
  const dt = Math.min(64, now - (state.home.last || now));
  state.home.last = now;
  const follow = 1 - Math.pow(0.88, dt / 16.7);
  const rect = homeScroll.getBoundingClientRect();
  const total = homeScroll.offsetHeight - window.innerHeight;
  const target = total > 0 ? clamp(-rect.top / total, 0, 1) : 0;
  state.home.progress += (target - state.home.progress) * follow;
  state.home.mouse.x += (state.home.mouseTarget.x - state.home.mouse.x) * follow;
  state.home.mouse.y += (state.home.mouseTarget.y - state.home.mouse.y) * follow;
  paintScene(state.home.progress);
  requestAnimationFrame(sceneFrame);
}

function startSceneLoop() {
  if (state.home.running || state.reducedMotion) return;
  state.home.running = true;
  state.home.last = performance.now();
  requestAnimationFrame(sceneFrame);
}

function stopSceneLoop() {
  state.home.running = false;
}

const homeIO = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting) {
      if (state.route === 'home' && !state.reducedMotion && state.home.built) startSceneLoop();
    } else {
      stopSceneLoop();
    }
  }
}, { threshold: 0 });
homeIO.observe(homeScroll);

homeStage.addEventListener('mousemove', e => {
  state.home.mouseTarget.x = (e.clientX / window.innerWidth - 0.5) * 2;
  state.home.mouseTarget.y = (e.clientY / window.innerHeight - 0.5) * 2;
});
homeStage.addEventListener('mouseleave', () => {
  state.home.mouseTarget.x = 0;
  state.home.mouseTarget.y = 0;
});

skipIntro.addEventListener('click', () => {
  const top = homeScroll.offsetTop + homeScroll.offsetHeight - window.innerHeight;
  window.scrollTo({ top, behavior: state.reducedMotion ? 'auto' : 'smooth' });
});

let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (state.home.built && !state.reducedMotion) {
      layoutHomeCards();
      paintScene(state.home.progress);
    }
  }, 150);
});

async function initHome() {
  if (state.reducedMotion) {
    stopSceneLoop();
    homeScroll.hidden = true;
    homeStatic.hidden = false;
    try {
      renderStaticHome(await ensureCache());
    } catch {
      renderStaticHome([]);
    }
    return;
  }
  homeScroll.hidden = false;
  homeStatic.hidden = true;
  homeLoading.hidden = false;
  homeLoading.querySelector('.mono-label').textContent = 'Gathering the class…';
  try {
    buildHomeCards(await ensureCache());
    if (state.route === 'home' && state.home.built) startSceneLoop();
  } catch {
    homeLoading.hidden = false;
    homeLoading.querySelector('.mono-label').textContent = 'Could not load the class — check your connection and reload the page.';
  }
}

function renderStaticHome(students) {
  staticCols.replaceChildren();
  homeStaticEmpty.hidden = students.length > 0;
  const byGrade = new Map(GRADES.map(g => [g, []]));
  for (const s of students) byGrade.get(gradeFor(s.marks)).push(s);
  for (const g of GRADES) {
    const col = document.createElement('div');
    col.className = 'static-col';
    const head = document.createElement('div');
    head.className = 'static-col-head';
    const gradeEl = document.createElement('div');
    gradeEl.className = 'col-grade';
    gradeEl.textContent = g;
    const countEl = document.createElement('div');
    countEl.className = 'col-count';
    countEl.textContent = `${byGrade.get(g).length} students`;
    head.append(gradeEl, countEl);
    col.append(head);
    for (const s of byGrade.get(g)) {
      const row = document.createElement('div');
      row.className = 'static-student';
      const av = document.createElement('span');
      av.className = 'avatar';
      av.textContent = initials(s.name);
      const nm = document.createElement('span');
      nm.className = 'static-student-name';
      nm.textContent = s.name;
      const mk = document.createElement('span');
      mk.className = 'static-student-marks';
      mk.textContent = String(s.marks);
      row.append(av, nm, mk);
      col.append(row);
    }
    staticCols.append(col);
  }
}

homeAddFirst.addEventListener('click', () => openDrawer('add'));
homeStaticAdd.addEventListener('click', () => openDrawer('add'));

/* ============================================================
   DASHBOARD
   ============================================================ */

function countUp(el, to, { decimals = 0, suffix = '', duration = 1000 } = {}) {
  if (state.reducedMotion) {
    el.textContent = to.toFixed(decimals) + suffix;
    return;
  }
  const start = performance.now();
  function tick(now) {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = (to * eased).toFixed(decimals) + suffix;
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function setGauge(pass) {
  const C = 465;
  gaugeProgress.style.strokeDashoffset = String(C * (1 - clamp(pass, 0, 100) / 100));
  gaugeGoal.setAttribute('transform', `rotate(${settings.goal * 3.6 - 90} 90 90)`);
}

async function loadDashboard() {
  dashError.hidden = true;
  dashSkeletons.hidden = false;
  dashStats.style.visibility = 'hidden';
  try {
    const students = await ensureCache();
    dashSkeletons.hidden = true;
    dashStats.style.visibility = '';
    renderDashboard(students);
  } catch (e) {
    dashSkeletons.hidden = true;
    dashStats.style.visibility = '';
    dashErrorText.textContent = e && e.status === 500
      ? 'The server hit an error. Please try again.'
      : 'Check your connection and try again.';
    dashError.hidden = false;
  }
}

dashRetry.addEventListener('click', loadDashboard);

function renderDashboard(students) {
  const n = students.length;
  const avg = n ? students.reduce((sum, s) => sum + s.marks, 0) / n : 0;
  const passed = students.filter(s => s.marks >= 60).length;
  const pass = n ? (passed / n) * 100 : 0;
  const top = n ? [...students].sort((a, b) => b.marks - a.marks || a.name.localeCompare(b.name))[0] : null;

  countUp(statAvg, avg, { decimals: 1 });
  countUp(statTotal, n);
  countUp(statPass, pass, { suffix: '%', decimals: 0 });
  setGauge(pass);
  statCourses.textContent = n ? `${uniqueCourses(students).length} courses` : 'No courses yet';
  statPassNote.textContent = n ? `${passed} of ${n} students passed` : 'No students yet';
  statTop.textContent = top ? top.name : '—';
  statTopNote.textContent = top ? `${top.marks} marks · ${top.course}` : 'No scores yet';

  renderHeatmap(students);
  renderLeaderboard(students);
  resetPanel();
}

function renderHeatmap(students) {
  heatmap.replaceChildren();
  heatmapEmpty.hidden = students.length > 0;
  const courses = uniqueCourses(students);
  const counts = new Map();
  let max = 0;
  for (const s of students) {
    const key = String(s.course).toLowerCase();
    if (!counts.has(key)) counts.set(key, { 'A+': 0, 'A': 0, 'B': 0, 'C': 0, 'F': 0 });
    const g = gradeFor(s.marks);
    const entry = counts.get(key);
    entry[g] += 1;
    max = Math.max(max, entry[g]);
  }
  const accent = PALETTES[settings.palette] || PALETTES.cobalt;

  const headRow = document.createElement('div');
  headRow.className = 'heatmap-row';
  const corner = document.createElement('div');
  corner.className = 'heatmap-corner';
  corner.textContent = 'Course';
  headRow.append(corner);
  for (const g of GRADES) {
    const h = document.createElement('div');
    h.className = 'heatmap-grade-head';
    h.textContent = g;
    headRow.append(h);
  }
  heatmap.append(headRow);

  for (const course of courses) {
    const row = document.createElement('div');
    row.className = 'heatmap-row';
    const label = document.createElement('div');
    label.className = 'heatmap-course';
    label.textContent = course;
    label.title = course;
    row.append(label);
    const entry = counts.get(course.toLowerCase());
    for (const g of GRADES) {
      const n = entry[g];
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'heatmap-cell';
      cell.textContent = String(n);
      const alpha = max ? n / max : 0;
      if (n === 0) {
        cell.style.background = 'rgba(227,230,239,.55)';
        cell.style.color = 'var(--ink-2)';
      } else {
        cell.style.background = hexToRgba(accent, 0.08 + alpha * 0.84);
        cell.style.color = alpha > 0.5 ? '#FFFFFF' : 'var(--ink)';
      }
      cell.setAttribute('aria-label', `${n} students in ${course} with grade ${g}`);
      cell.addEventListener('click', () => selectHeatmapCell(cell, course, g));
      row.append(cell);
    }
    heatmap.append(row);
  }
}

let selectedCell = null;

function resetPanel() {
  selectedCell = null;
  panelTitle.textContent = 'Select a cell';
  panelSub.textContent = 'Students will appear here';
  panelList.replaceChildren();
  panelEmpty.hidden = false;
}

function selectHeatmapCell(cell, course, grade) {
  if (selectedCell === cell) {
    cell.classList.remove('is-selected');
    resetPanel();
    return;
  }
  if (selectedCell) selectedCell.classList.remove('is-selected');
  selectedCell = cell;
  cell.classList.add('is-selected');

  const students = state.cache.filter(
    s => String(s.course).toLowerCase() === course.toLowerCase() && gradeFor(s.marks) === grade
  );
  panelTitle.textContent = `${course} · ${grade}`;
  panelSub.textContent = `${students.length} student${students.length === 1 ? '' : 's'}`;
  panelList.replaceChildren(...students.map(s => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'panel-item';
    const av = document.createElement('span');
    av.className = 'avatar';
    av.textContent = initials(s.name);
    const nameWrap = document.createElement('span');
    nameWrap.className = 'panel-item-text';
    const name = document.createElement('span');
    name.className = 'panel-item-name';
    name.textContent = s.name;
    const id = document.createElement('span');
    id.className = 'panel-item-id';
    id.textContent = s.id;
    nameWrap.append(name, id);
    const marks = document.createElement('span');
    marks.className = 'panel-item-marks';
    marks.textContent = String(s.marks);
    btn.append(av, nameWrap, marks, gradeChip(s.marks));
    btn.addEventListener('click', () => openView(s.id));
    li.append(btn);
    return li;
  }));
  panelEmpty.hidden = students.length > 0;
}

function renderLeaderboard(students) {
  const top = [...students]
    .sort((a, b) => b.marks - a.marks || a.name.localeCompare(b.name))
    .slice(0, 5);
  leaderboard.replaceChildren(...top.map((s, i) => {
    const li = document.createElement('li');
    li.className = 'lb-row';
    const rank = document.createElement('span');
    rank.className = 'lb-rank';
    rank.textContent = String(i + 1).padStart(2, '0');
    const av = document.createElement('span');
    av.className = 'avatar';
    av.textContent = initials(s.name);
    const name = document.createElement('span');
    name.className = 'lb-name';
    name.textContent = s.name;
    const course = document.createElement('span');
    course.className = 'lb-course';
    course.textContent = s.course;
    const foot = document.createElement('div');
    foot.className = 'lb-foot';
    const marks = document.createElement('span');
    marks.className = 'lb-marks';
    marks.textContent = String(s.marks);
    foot.append(marks, gradeChip(s.marks));
    li.append(rank, av, name, course, foot);
    return li;
  }));
  leaderboardEmpty.hidden = top.length > 0;
}

/* ============================================================
   STUDENTS — list, filters, pagination, FLIP
   ============================================================ */

async function loadList() {
  const { course, sortBy, order, page, limit } = state.list;
  if (state.listController) state.listController.abort();
  const controller = new AbortController();
  state.listController = controller;
  setListLoading(true);
  listError.hidden = true;

  const params = new URLSearchParams();
  if (course) params.set('course', course);
  if (sortBy) params.set('sort_by', sortBy);
  if (order) params.set('order', order);
  params.set('page', String(page));
  params.set('limit', String(limit));

  try {
    const data = await api(`/students?${params.toString()}`, { signal: controller.signal });
    if (state.listController !== controller) return;
    /* a delete may have emptied this page — step back */
    if (data.students.length === 0 && data.total_students > 0 && page > 1) {
      state.list.page = page - 1;
      return loadList();
    }
    state.list.students = data.students;
    state.list.total = data.total_students;
    renderList(data.students, data.total_students);
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    if (state.listController !== controller) return;
    listErrorText.textContent = e && e.status === 500
      ? 'The server hit an error. Please try again.'
      : 'Check your connection and try again.';
    listError.hidden = false;
    cardsGrid.replaceChildren();
    tableBody.replaceChildren();
    pagination.replaceChildren();
    listStatus.textContent = '';
  } finally {
    if (state.listController === controller) setListLoading(false);
  }
}

function setListLoading(loading) {
  state.list.loading = loading;
  const hasData = (state.list.students || []).length > 0;
  listSkeletons.hidden = !(loading && !hasData);
  if (loading && !hasData) {
    cardsGrid.hidden = true;
    tableWrap.hidden = true;
    pagination.hidden = true;
  }
}

function renderList(students, total) {
  const view = state.list.view;
  const isEmpty = total === 0;

  listEmpty.hidden = !isEmpty;
  if (isEmpty) {
    const filtered = state.list.course !== '';
    listEmptyTitle.textContent = filtered ? 'No students in this course' : 'No students yet';
    listEmptyText.textContent = filtered
      ? 'Try a different course filter.'
      : 'Add your first student to start the roster.';
    listEmptyAction.textContent = filtered ? 'Clear filters' : 'Add your first student';
    listEmptyAction.dataset.mode = filtered ? 'clear' : 'add';
  }

  cardsGrid.hidden = isEmpty || view !== 'cards';
  tableWrap.hidden = isEmpty || view !== 'table';
  pagination.hidden = isEmpty;

  if (!isEmpty) {
    if (view === 'cards') {
      flipRender(cardsGrid, () => {
        cardsGrid.replaceChildren(...students.map(buildStudentCard));
      });
      tableBody.replaceChildren();
    } else {
      tableBody.replaceChildren(...students.map(buildTableRow));
      cardsGrid.replaceChildren();
    }
    renderPagination(total);
  } else {
    cardsGrid.replaceChildren();
    tableBody.replaceChildren();
    pagination.replaceChildren();
  }
  updateListStatus(students.length, total);
}

function updateListStatus(shown, total) {
  if (!total) { listStatus.textContent = ''; return; }
  const { page, limit } = state.list;
  const from = (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);
  listStatus.textContent = `Showing ${from}–${to} of ${total}`;
}

/* FLIP — cards glide to their new positions */
function flipRender(container, renderFn) {
  const first = new Map();
  container.querySelectorAll('[data-id]').forEach(el => first.set(el.dataset.id, el.getBoundingClientRect()));
  renderFn();
  if (state.reducedMotion) return;
  container.querySelectorAll('[data-id]').forEach(el => {
    const f = first.get(el.dataset.id);
    if (!f) return;
    const l = el.getBoundingClientRect();
    const dx = f.left - l.left;
    const dy = f.top - l.top;
    if (dx === 0 && dy === 0) return;
    el.style.transition = 'none';
    el.style.transform = `translate(${dx}px, ${dy}px)`;
    requestAnimationFrame(() => {
      el.style.transition = 'transform .55s cubic-bezier(.22,1,.36,1)';
      el.style.transform = '';
      el.addEventListener('transitionend', () => { el.style.transition = ''; }, { once: true });
    });
  });
}

function actionButton(action, label, s, danger = false) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'sc-action' + (danger ? ' danger' : '');
  btn.dataset.action = action;
  btn.dataset.id = s.id;
  btn.textContent = label;
  btn.setAttribute('aria-label', `${label} ${s.name}`);
  return btn;
}

function buildStudentCard(s) {
  const card = document.createElement('article');
  card.className = 'student-card';
  card.dataset.id = s.id;
  const inner = document.createElement('div');
  inner.className = 'student-card-inner';

  const head = document.createElement('div');
  head.className = 'sc-head';
  const av = document.createElement('span');
  av.className = 'avatar';
  av.textContent = initials(s.name);
  const headText = document.createElement('div');
  headText.className = 'sc-head-text';
  const name = document.createElement('h3');
  name.className = 'sc-name';
  name.textContent = s.name;
  const id = document.createElement('p');
  id.className = 'sc-id';
  id.textContent = s.id;
  headText.append(name, id);
  head.append(av, headText, gradeChip(s.marks));

  const course = document.createElement('p');
  course.className = 'sc-course';
  course.textContent = s.course;
  const email = document.createElement('p');
  email.className = 'sc-email';
  email.textContent = s.email;

  const foot = document.createElement('div');
  foot.className = 'sc-foot';
  const marks = document.createElement('span');
  marks.className = 'sc-marks';
  marks.textContent = String(s.marks);
  const small = document.createElement('small');
  small.textContent = ' / 100';
  marks.append(small);
  const actions = document.createElement('div');
  actions.className = 'sc-actions';
  actions.append(actionButton('view', 'View', s), actionButton('edit', 'Edit', s), actionButton('delete', 'Delete', s, true));
  foot.append(marks, actions);

  inner.append(head, course, email, foot);
  card.append(inner);
  return card;
}

function tdCell(label, text, cls) {
  const el = document.createElement('td');
  el.dataset.label = label;
  if (cls) el.className = cls;
  el.textContent = text;
  return el;
}

function buildTableRow(s) {
  const tr = document.createElement('tr');
  tr.dataset.id = s.id;

  const tdStudent = document.createElement('td');
  tdStudent.dataset.label = 'Student';
  const wrap = document.createElement('div');
  wrap.className = 'td-student';
  const av = document.createElement('span');
  av.className = 'avatar';
  av.textContent = initials(s.name);
  const text = document.createElement('div');
  const name = document.createElement('div');
  name.className = 'td-name';
  name.textContent = s.name;
  const id = document.createElement('div');
  id.className = 'td-id';
  id.textContent = s.id;
  text.append(name, id);
  wrap.append(av, text);
  tdStudent.append(wrap);

  const tdGrade = document.createElement('td');
  tdGrade.dataset.label = 'Grade';
  tdGrade.append(gradeChip(s.marks));

  const tdActions = document.createElement('td');
  tdActions.className = 'td-actions';
  tdActions.append(actionButton('view', 'View', s), actionButton('edit', 'Edit', s), actionButton('delete', 'Delete', s, true));

  tr.append(
    tdStudent,
    tdCell('Course', s.course, 'td-mono'),
    tdCell('Age', String(s.age), 'td-mono'),
    tdCell('Marks', String(s.marks), 'td-mono'),
    tdGrade,
    tdActions
  );
  return tr;
}

function handleCardAction(action, id) {
  const s = (state.list.students || []).find(x => x.id === id) || state.cache.find(x => x.id === id);
  if (action === 'view') openView(id);
  else if (action === 'edit' && s) openDrawer('edit', s);
  else if (action === 'delete' && s) openConfirm(s);
}

cardsGrid.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (btn) handleCardAction(btn.dataset.action, btn.dataset.id);
});
tableBody.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (btn) handleCardAction(btn.dataset.action, btn.dataset.id);
});

/* card tilt (desktop pointer only) */
cardsGrid.addEventListener('mousemove', e => {
  if (state.reducedMotion || e.pointerType === 'touch') return;
  const inner = e.target.closest('.student-card-inner');
  if (!inner) return;
  const rect = inner.getBoundingClientRect();
  const px = (e.clientX - rect.left) / rect.width - 0.5;
  const py = (e.clientY - rect.top) / rect.height - 0.5;
  inner.style.setProperty('--ry', `${(px * 7).toFixed(2)}deg`);
  inner.style.setProperty('--rx', `${(-py * 7).toFixed(2)}deg`);
});
cardsGrid.addEventListener('mouseleave', () => {
  $$('.student-card-inner', cardsGrid).forEach(el => {
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  });
});

/* pagination */
function pageWindow(page, pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const set = new Set([1, 2, page - 1, page, page + 1, pages - 1, pages].filter(n => n >= 1 && n <= pages));
  const sorted = [...set].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push('…');
    out.push(sorted[i]);
  }
  return out;
}

function pageButton(label, page, { disabled = false, active = false, ariaLabel } = {}) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'page-btn' + (active ? ' is-active' : '');
  btn.textContent = label;
  btn.disabled = disabled;
  btn.setAttribute('aria-label', ariaLabel || `Page ${page}`);
  if (active) btn.setAttribute('aria-current', 'page');
  btn.addEventListener('click', () => { state.list.page = page; loadList(); });
  return btn;
}

function renderPagination(total) {
  const { page, limit } = state.list;
  const pages = Math.max(1, Math.ceil(total / limit));
  pagination.replaceChildren();
  pagination.append(pageButton('‹', page - 1, { disabled: page === 1, ariaLabel: 'Previous page' }));
  for (const n of pageWindow(page, pages)) {
    if (n === '…') {
      const s = document.createElement('span');
      s.className = 'page-ellipsis';
      s.textContent = '…';
      pagination.append(s);
    } else {
      pagination.append(pageButton(String(n), n, { active: n === page }));
    }
  }
  pagination.append(pageButton('›', page + 1, { disabled: page === pages, ariaLabel: 'Next page' }));
}

/* toolbar wiring */
filterCourse.addEventListener('change', () => { state.list.course = filterCourse.value; state.list.page = 1; loadList(); });
sortBy.addEventListener('change', () => { state.list.sortBy = sortBy.value; state.list.page = 1; loadList(); });
sortOrder.addEventListener('change', () => { state.list.order = sortOrder.value; state.list.page = 1; loadList(); });
pageSize.addEventListener('change', () => { state.list.limit = Number(pageSize.value); state.list.page = 1; loadList(); });

function setView(view) {
  state.list.view = view;
  viewCards.classList.toggle('is-active', view === 'cards');
  viewCards.setAttribute('aria-pressed', String(view === 'cards'));
  viewTable.classList.toggle('is-active', view === 'table');
  viewTable.setAttribute('aria-pressed', String(view === 'table'));
  renderList(state.list.students || [], state.list.total || 0);
}
viewCards.addEventListener('click', () => setView('cards'));
viewTable.addEventListener('click', () => setView('table'));

listRetry.addEventListener('click', loadList);
listEmptyAction.addEventListener('click', () => {
  if (listEmptyAction.dataset.mode === 'clear') {
    filterCourse.value = '';
    state.list.course = '';
    state.list.page = 1;
    loadList();
  } else {
    openDrawer('add');
  }
});
addStudentBtn.addEventListener('click', () => openDrawer('add'));
fabAdd.addEventListener('click', () => openDrawer('add'));

function highlightCard(id) {
  requestAnimationFrame(() => {
    const el = cardsGrid.querySelector(`[data-id="${CSS.escape(id)}"]`);
    if (el) {
      el.classList.add('is-highlighted');
      setTimeout(() => el.classList.remove('is-highlighted'), 2000);
    }
  });
}

/* ============================================================
   DRAWER — add / view / edit
   ============================================================ */

function fillForm(s) {
  fId.value = s.id ?? '';
  fName.value = s.name ?? '';
  fAge.value = s.age ?? '';
  fCourse.value = s.course ?? '';
  fMarks.value = s.marks ?? '';
  fEmail.value = s.email ?? '';
  updatePreview();
}

function openDrawer(mode, student = null) {
  state.drawer.mode = mode;
  state.drawer.student = student;
  state.drawer.saving = false;
  saveBtn.disabled = false;
  saveBtn.textContent = 'Save student';

  const isAdd = mode === 'add';
  const isView = mode === 'view';
  drawerTitle.textContent = isAdd ? 'Add student' : isView ? 'Student record' : 'Edit student';
  drawerKicker.textContent = isAdd ? 'New record' : isView ? 'Viewing' : 'Editing';

  fillForm(student || {});
  fId.disabled = !isAdd;
  [fName, fAge, fCourse, fMarks, fEmail].forEach(i => { i.disabled = isView; });

  saveBtn.hidden = isView;
  drawerCancel.textContent = isView ? 'Close' : 'Cancel';
  drawerEditBtn.hidden = !isView;
  drawerDeleteBtn.hidden = !isView;

  clearFieldErrors();
  hideFormError();
  if (!drawer.open) drawer.showModal();
  (isAdd ? fId : fName).focus({ preventScroll: true });
}

async function openView(id) {
  const cached = state.cache.find(s => s.id === id) || (state.list.students || []).find(s => s.id === id);
  openDrawer('view', cached || { id });
  try {
    const fresh = await api(`/student/${encodeURIComponent(id)}`);
    if (state.drawer.mode === 'view' && state.drawer.student && state.drawer.student.id === id) {
      state.drawer.student = fresh;
      fillForm(fresh);
    }
  } catch (e) {
    if (e && e.status === 404) {
      if (drawer.open) drawer.close();
      toast('That student no longer exists.', { type: 'error' });
      await refreshCache();
      await refreshViews();
    }
    /* otherwise keep the cached record on screen */
  }
}

drawerClose.addEventListener('click', () => drawer.close());
drawerCancel.addEventListener('click', () => drawer.close());
drawerEditBtn.addEventListener('click', () => { if (state.drawer.student) openDrawer('edit', state.drawer.student); });
drawerDeleteBtn.addEventListener('click', () => { if (state.drawer.student) openConfirm(state.drawer.student); });

/* live ID-card preview */
function updatePreview() {
  const name = fName.value.trim();
  const course = fCourse.value.trim();
  const id = fId.value.trim();
  const marksRaw = fMarks.value.trim();
  const marks = marksRaw === '' ? NaN : Number(marksRaw);

  previewAvatar.textContent = name ? initials(name) : '?';
  previewName.textContent = name || 'New student';
  previewCourse.textContent = course || 'No course yet';
  previewId.textContent = id ? `ID ${id}` : 'ID —';

  const C = 163.4;
  if (Number.isInteger(marks) && marks >= 0 && marks <= 100) {
    previewRing.style.strokeDashoffset = String(C * (1 - marks / 100));
    previewMarks.textContent = String(marks);
    const g = gradeFor(marks);
    previewGrade.textContent = g;
    previewGrade.className = 'chip ' + chipClassFor(g);
  } else {
    previewRing.style.strokeDashoffset = String(C);
    previewMarks.textContent = '—';
    previewGrade.textContent = '—';
    previewGrade.className = 'chip';
  }
}

[fId, fName, fAge, fCourse, fMarks, fEmail].forEach(input => {
  input.addEventListener('input', () => {
    const field = input.closest('.field');
    if (field && field.classList.contains('has-error')) {
      field.classList.remove('has-error');
      input.removeAttribute('aria-invalid');
      const errEl = field.querySelector('.field-error');
      if (errEl) errEl.textContent = '';
    }
    updatePreview();
  });
});

/* ---------- validation ---------- */
function validate(v, mode) {
  const errors = {};
  if (mode === 'add') {
    if (!v.id) errors.id = 'Student ID is required.';
    else if (!/^[A-Za-z0-9_-]+$/.test(v.id)) errors.id = 'Use letters, digits, - or _ only.';
  }
  if (!v.name || v.name.length < 2 || v.name.length > 50) {
    errors.name = 'Name must be 2–50 characters.';
  } else if (!/^[\p{L} ]+$/u.test(v.name)) {
    errors.name = 'Letters and spaces only.';
  } else if (!v.name.trim()) {
    errors.name = 'Name cannot be all spaces.';
  }
  if (!Number.isInteger(v.age) || v.age < 1 || v.age > 99) {
    errors.age = 'Age must be a whole number from 1 to 99.';
  }
  if (!v.course) errors.course = 'Course is required.';
  else if (v.course.length > 50) errors.course = 'Course must be 50 characters or fewer.';
  if (!Number.isInteger(v.marks) || v.marks < 0 || v.marks > 100) {
    errors.marks = 'Marks must be a whole number from 0 to 100.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) {
    errors.email = 'Enter a valid email address with a dot in the domain.';
  }
  return errors;
}

function readForm() {
  const num = v => { const t = v.trim(); return t === '' ? NaN : Number(t); };
  return {
    id: fId.value.trim(),
    name: fName.value.trim(),
    age: num(fAge.value),
    course: fCourse.value.trim(),
    marks: num(fMarks.value),
    email: fEmail.value.trim(),
  };
}

const FIELD_MAP = {
  id: ['fId', 'eId'], name: ['fName', 'eName'], age: ['fAge', 'eAge'],
  course: ['fCourse', 'eCourse'], marks: ['fMarks', 'eMarks'], email: ['fEmail', 'eEmail'],
};

function clearFieldErrors() {
  $$('.field-error').forEach(el => { el.textContent = ''; });
  $$('.field.has-error').forEach(el => el.classList.remove('has-error'));
  $$('.field input').forEach(el => el.removeAttribute('aria-invalid'));
}

function showFieldErrors(errors) {
  clearFieldErrors();
  let first = null;
  for (const [field, msg] of Object.entries(errors)) {
    const pair = FIELD_MAP[field];
    if (!pair) continue;
    const input = document.getElementById(pair[0]);
    const errEl = document.getElementById(pair[1]);
    if (errEl) errEl.textContent = msg;
    if (input) {
      input.closest('.field').classList.add('has-error');
      input.setAttribute('aria-invalid', 'true');
      if (!first) first = input;
    }
  }
  if (first) first.focus({ preventScroll: true });
}

function fieldErrorsFrom422(detail) {
  const map = {};
  if (Array.isArray(detail)) {
    for (const item of detail) {
      const loc = item && item.loc;
      const field = loc && loc[loc.length - 1];
      if (field && !map[field]) {
        map[field] = String(item.msg).replace(/^Value error,\s*/i, '');
      }
    }
  }
  return map;
}

function showFormError(message, retryFn) {
  formError.replaceChildren();
  const span = document.createElement('span');
  span.textContent = message;
  formError.append(span);
  if (retryFn) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-accent';
    btn.textContent = 'Retry';
    btn.addEventListener('click', retryFn);
    formError.append(btn);
  }
  formError.hidden = false;
}

function hideFormError() {
  formError.hidden = true;
  formError.replaceChildren();
}

function handleSaveError(err, mode) {
  if (err && err.status === 422) {
    showFieldErrors(fieldErrorsFrom422(err.detail));
  } else if (err && err.status === 400) {
    if (mode === 'add') {
      const detail = String(err.detail || '');
      if (detail.startsWith('Email')) {
        showFieldErrors({ email: 'That email is already used by another student.' });
      } else {
        showFieldErrors({ id: 'That student ID is already taken.' });
      }
    } else {
      /* the server's message names the old email — never show it */
      showFieldErrors({ email: 'That email is already used by another student.' });
    }
  } else if (err && err.status === 404) {
    showFormError('That student no longer exists. The roster has been refreshed.', null);
    refreshCache().then(refreshViews);
  } else {
    /* 500 or network failure — keep everything the user typed */
    showFormError('Something went wrong on the server. Your entries are kept — please retry.', () => studentForm.requestSubmit());
  }
}

studentForm.addEventListener('submit', async e => {
  e.preventDefault();
  if (state.drawer.saving) return;
  const mode = state.drawer.mode;
  if (mode === 'view') return;

  const values = readForm();
  const errors = validate(values, mode);
  showFieldErrors(errors);
  hideFormError();
  if (Object.keys(errors).length) return;

  state.drawer.saving = true;
  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving…';
  try {
    if (mode === 'add') {
      const created = await api('/CreateStudent', { method: 'POST', body: JSON.stringify(values) });
      await refreshCache();
      await refreshViews();
      drawer.close();
      toast(`${created.name} added to the roster.`);
      highlightCard(created.id);
    } else {
      const original = state.drawer.student;
      const changes = {};
      for (const k of ['name', 'age', 'course', 'marks', 'email']) {
        const changed = k === 'name'
          ? String(values[k]).toLowerCase() !== String(original[k]).toLowerCase()
          : values[k] !== original[k];
        if (changed) changes[k] = values[k];
      }
      if (!Object.keys(changes).length) {
        drawer.close();
        toast('No changes to save.');
        return;
      }
      const updated = await api(`/UpdateStudent/${encodeURIComponent(original.id)}`, {
        method: 'PUT',
        body: JSON.stringify(changes),
      });
      await refreshCache();
      await refreshViews();
      drawer.close();
      toast(`${updated.name} updated.`);
      highlightCard(updated.id);
    }
  } catch (err) {
    handleSaveError(err, mode);
  } finally {
    state.drawer.saving = false;
    saveBtn.disabled = false;
    saveBtn.textContent = 'Save student';
  }
});

async function refreshViews() {
  if (state.route === 'home') { await initHome(); return; }
  if (state.route === 'dashboard') { await loadDashboard(); return; }
  if (state.route === 'students') { await loadList(); }
}

/* ============================================================
   DELETE + UNDO
   ============================================================ */
let deleteTarget = null;

function openConfirm(student) {
  deleteTarget = student;
  confirmText.textContent = `${student.name} (${student.id}) will be removed from the roster. You can undo this right after deleting.`;
  if (!confirmDialog.open) confirmDialog.showModal();
}

confirmCancel.addEventListener('click', () => confirmDialog.close());

confirmDelete.addEventListener('click', async () => {
  const student = deleteTarget;
  confirmDialog.close();
  if (!student) return;
  try {
    const deleted = await api(`/DeleteStudent/${encodeURIComponent(student.id)}`, { method: 'DELETE' });
    if (drawer.open) drawer.close();
    await refreshCache();
    await refreshViews();
    toast(`Deleted ${deleted.name}.`, {
      action: { label: 'Undo', onClick: () => undoDelete(deleted) },
    });
  } catch {
    toast('Could not delete the student. Please try again.', { type: 'error' });
  }
});

async function undoDelete(student) {
  try {
    await api('/CreateStudent', {
      method: 'POST',
      body: JSON.stringify({
        id: student.id, name: student.name, age: student.age,
        course: student.course, marks: student.marks, email: student.email,
      }),
    });
    await refreshCache();
    await refreshViews();
    toast(`Restored ${student.name}.`);
  } catch {
    toast('Could not restore — the ID or email may be taken now.', { type: 'error' });
  }
}

/* ============================================================
   QUICK FIND (Ctrl/Cmd + K)
   ============================================================ */

async function openQuickFind() {
  qfInput.value = '';
  qfError.hidden = true;
  qfResults.replaceChildren();
  qfEmpty.hidden = true;
  if (!quickFind.open) quickFind.showModal();
  qfInput.focus();
  try {
    await ensureCache();
    renderQuickFind(qfInput.value);
  } catch {
    qfError.hidden = false;
  }
}

function renderQuickFind(q) {
  const query = q.trim().toLowerCase();
  const results = query
    ? state.cache.filter(s =>
        s.name.toLowerCase().includes(query) ||
        s.id.toLowerCase().includes(query) ||
        s.email.toLowerCase().includes(query))
    : state.cache.slice(0, 8);

  qfResults.replaceChildren(...results.slice(0, 12).map(s => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'qf-item';
    const av = document.createElement('span');
    av.className = 'avatar';
    av.textContent = initials(s.name);
    const name = document.createElement('span');
    name.className = 'qf-item-name';
    name.textContent = s.name;
    const id = document.createElement('span');
    id.className = 'qf-item-id';
    id.textContent = s.id;
    btn.append(av, name, id, gradeChip(s.marks));
    btn.addEventListener('click', () => { quickFind.close(); openView(s.id); });
    li.append(btn);
    return li;
  }));
  qfEmpty.hidden = results.length > 0;
}

quickFindBtn.addEventListener('click', openQuickFind);
qfInput.addEventListener('input', () => renderQuickFind(qfInput.value));
qfInput.addEventListener('keydown', e => {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault();
  const items = $$('.qf-item', qfResults);
  if (!items.length) return;
  const idx = items.indexOf(document.activeElement);
  const next = e.key === 'ArrowDown' ? Math.min(items.length - 1, idx + 1) : Math.max(0, idx - 1);
  items[next].focus();
});

document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openQuickFind();
  }
});

/* ============================================================
   TOASTS (aria-live)
   ============================================================ */

function toast(message, opts = {}) {
  const el = document.createElement('div');
  el.className = 'toast' + (opts.type === 'error' ? ' toast-error' : '');
  const span = document.createElement('span');
  span.textContent = message;
  el.append(span);

  let timer;
  const dismiss = () => {
    clearTimeout(timer);
    el.classList.add('toast-out');
    setTimeout(() => el.remove(), 320);
  };

  if (opts.action) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = opts.action.label;
    btn.addEventListener('click', () => { dismiss(); opts.action.onClick(); });
    el.append(btn);
  }
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'toast-close';
  close.setAttribute('aria-label', 'Dismiss notification');
  close.textContent = '×';
  close.addEventListener('click', dismiss);
  el.append(close);

  toasts.append(el);
  timer = setTimeout(dismiss, opts.action ? 9000 : 4500);
}

/* ============================================================
   SETTINGS
   ============================================================ */

function applySettings() {
  const accent = PALETTES[settings.palette] || PALETTES.cobalt;
  document.documentElement.style.setProperty('--accent', accent);
  document.documentElement.style.setProperty('--accent-soft', hexToRgba(accent, 0.08));
  const reduce = settings.reduceMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  state.reducedMotion = reduce;
  document.documentElement.classList.toggle('reduce-motion', reduce);
  $$('.palette').forEach(btn => {
    const active = btn.dataset.palette === settings.palette;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
  });
  goalInput.value = settings.goal;
  motionSwitch.setAttribute('aria-checked', String(settings.reduceMotion));
  gaugeGoalLabel.textContent = `goal ${settings.goal}%`;
  if (reduce) stopSceneLoop();
}

let savedTimer;
function flashSaved(message) {
  settingsSaved.textContent = message;
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => { settingsSaved.textContent = ''; }, 2500);
}

$$('.palette').forEach(btn => {
  btn.addEventListener('click', () => {
    settings.palette = btn.dataset.palette;
    applySettings();
    saveSettings();
    flashSaved('Palette saved');
    if (state.route === 'dashboard' && state.cacheReady) renderDashboard(state.cache);
  });
});

goalInput.addEventListener('change', () => {
  let v = Number(goalInput.value);
  if (!Number.isFinite(v)) v = 80;
  v = clamp(Math.round(v), 0, 100);
  settings.goal = v;
  applySettings();
  saveSettings();
  flashSaved('Goal saved');
  if (state.route === 'dashboard' && state.cacheReady) renderDashboard(state.cache);
});

motionSwitch.addEventListener('click', () => {
  settings.reduceMotion = !settings.reduceMotion;
  applySettings();
  saveSettings();
  flashSaved('Motion preference saved');
  if (state.route === 'home') initHome();
});

/* ============================================================
   REVEALS
   ============================================================ */
const revealIO = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting) {
      entry.target.classList.add('is-in');
      revealIO.unobserve(entry.target);
    }
  }
}, { threshold: 0.1 });

function observeReveals() {
  $$('.reveal:not(.is-in)').forEach((el, i) => {
    el.style.setProperty('--i', String(i % 5));
    revealIO.observe(el);
  });
}

/* ============================================================
   INIT
   ============================================================ */
applySettings();
renderRoute();
observeReveals();