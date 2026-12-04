import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { createScene, PHASE_COUNT } from './scene.js';
import { STORY, STORY_END, CUTS } from './family.js';
import { createCreek } from './creek.js';
import { wireLeadForm } from './leads.js';
import { initWow } from './wow.js';
import { clip, heroClip, phone } from './media.js';

gsap.registerPlugin(ScrollTrigger);
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
root.classList.add('js');

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const desktop = () => matchMedia('(min-width: 901px)').matches;

/* ---------- 3D model ---------- */
let scene = null;
if (!reduced) {
  try {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) throw new Error('no webgl2');
    scene = createScene($('#model'), $('#labels'));
  } catch (e) { scene = null; }
}
if (!scene) root.classList.add('no-gl');

/* ---------- smooth scroll ---------- */
let lenis = null;
if (!reduced) {
  lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
$$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const id = a.getAttribute('href');
  const target = id.length > 1 ? $(id) : null;
  if (!target) return;
  e.preventDefault();
  closeMenu();
  const off = jumpOffset(target);
  navLock = Date.now() + 2400;
  if (lenis) lenis.scrollTo(target, { offset: off, duration: 1.6 });
  else window.scrollTo(0, target.getBoundingClientRect().top + window.scrollY + off);
}));

/* land a section's first line of content just under the nav, not its top padding */
let navLock = 0;
function jumpOffset(t) {
  if (t.id === 'plan') return 0;
  const navH = (document.getElementById('nav') || {}).offsetHeight || 0;
  const pad = parseFloat(getComputedStyle(t).paddingTop) || 0;
  return Math.round(pad - navH - (innerWidth < 760 ? 18 : 40));
}

/* ---------- nav ---------- */
const nav = $('#nav'), burger = $('#burger'), menu = $('#menu'), dock = $('.dock');
function closeMenu() { menu.classList.remove('is-open'); burger.setAttribute('aria-expanded', 'false'); menu.setAttribute('aria-hidden', 'true'); }
burger.addEventListener('click', () => {
  const open = !menu.classList.contains('is-open');
  menu.classList.toggle('is-open', open);
  burger.setAttribute('aria-expanded', String(open)); menu.setAttribute('aria-hidden', String(!open));
});
let lastY = 0, dockIdle = 0;
function onScroll() {
  const y = window.scrollY, jEl = $('#journey'), journeyEnd = jEl.offsetTop + jEl.offsetHeight - 80;
  nav.classList.toggle('is-solid', y > journeyEnd);
  nav.classList.toggle('is-hidden', Date.now() > navLock && y > lastY && y > journeyEnd + 300 && !menu.classList.contains('is-open'));
  const inv = $('#invest').getBoundingClientRect().top;
  // phones: the deck bar tucks away while reading down the page (and over the plan and forms),
  // and comes back on a scroll up or once the page settles
  const over = (sel) => { const r = $(sel).getBoundingClientRect(); return r.top < innerHeight * 0.8 && r.bottom > innerHeight * 0.2; };
  const dockOk = y > window.innerHeight * 0.6 && inv > window.innerHeight * 0.7 && !over('#plan') && !over('#corner');
  dock.classList.toggle('is-on', dockOk && y <= lastY);
  clearTimeout(dockIdle);
  if (dockOk) dockIdle = setTimeout(() => { if (!over('#plan') && !over('#corner')) dock.classList.add('is-on'); }, 1400);
  spy();
  lastY = y;
}
/* scroll-spy: underline the menu item for the section on screen */
const spyLinks = $$('.nav__links a[href^="#"], #menu a[href^="#"]');
const spySecs = $$('section[id]');
let spyId;
function spy() {
  const line = window.innerHeight * 0.4;
  let cur = null;
  for (const s of spySecs) { const r = s.getBoundingClientRect(); if (r.top <= line && r.bottom > line) { cur = s.id; break; } }
  if (cur === spyId) return; spyId = cur;
  spyLinks.forEach((a) => { const on = a.getAttribute('href') === '#' + cur; a.classList.toggle('is-current', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
}
addEventListener('scroll', onScroll, { passive: true }); onScroll();

/* ---------- text + reveal ---------- */
$$('[data-split]').forEach((el) => {
  el.innerHTML = el.textContent.trim().split(/\s+/).map((w) => `<span class="w"><span>${w}</span></span>`).join(' ');
  if (reduced) return;
  gsap.from($$('.w > span', el), { yPercent: 115, duration: 1.1, ease: 'expo.out', stagger: 0.045, scrollTrigger: { trigger: el, start: 'top 86%' } });
});
if (!reduced) {
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 90%', once: true,
    onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 1, ease: 'power3.out', stagger: 0.08 }),
  });
  $$('[data-count]').forEach((el) => {
    const end = +el.dataset.count, suffix = el.dataset.suffix || '', plain = 'plain' in el.dataset;
    const o = { v: plain ? end - 40 : 0 };
    const fmt = (v) => (plain ? String(Math.round(v)) : Math.round(v).toLocaleString('en-US')) + suffix;
    ScrollTrigger.create({ trigger: el, start: 'top 90%', once: true, onEnter: () => gsap.to(o, { v: end, duration: 1.8, ease: 'power3.out', onUpdate: () => { el.textContent = fmt(o.v); } }) });
  });
  gsap.to('[data-parallax] img', { yPercent: -7, ease: 'none', scrollTrigger: { trigger: '[data-parallax]', start: 'top bottom', end: 'bottom top', scrub: true } });
}

/* ---------- hero intro: curtain lifts on a drone film, then the headline rises ---------- */
const cine = $('#cine'), cineVideo = $('#cineVideo'), curtain = $('#curtain');
const useCine = !reduced;
if (useCine) {
  root.classList.add('has-cine');
  cineVideo.poster = phone ? 'assets/img/hero-district-sm.webp' : 'assets/img/hero-district.webp';
  cineVideo.src = heroClip();
  cineVideo.preload = 'auto';
  cineVideo.play().catch(() => {});
  nav.classList.add('is-dark');
}
if (!reduced) {
  // hold the headline under the curtain until it lifts
  const heroTl = gsap.timeline({ paused: true });
  heroTl.fromTo('.hero__title .line > span', { yPercent: 112 }, { yPercent: 0, duration: 1.5, ease: 'expo.out', stagger: 0.12, immediateRender: true })
    .from('.hero__kicker', { opacity: 0, x: -18, duration: 1.2, ease: 'power3.out' }, 0.2)
    .from('.hero__eyebrow, .hero__meta, .hero__foot, .hero__cue, .nav', { opacity: 0, y: 14, duration: 1, ease: 'power3.out', stagger: 0.07 }, 0.5);
  let lifted = false;
  const lift = () => {
    if (lifted) return; lifted = true;
    curtain.classList.add('is-up'); cine.classList.add('is-open');
    setTimeout(() => curtain.classList.add('is-gone'), 1300);
    heroTl.delay(0.35).play(0);
  };
  const t0 = performance.now(), MIN = 1900;
  const ready = () => setTimeout(lift, Math.max(0, MIN - (performance.now() - t0)));
  if (!useCine || cineVideo.readyState >= 3) ready();
  else { cineVideo.addEventListener('canplay', ready, { once: true }); cineVideo.addEventListener('error', ready, { once: true }); }
  setTimeout(lift, 3600);   // never wait longer than this for the film
} else if (curtain) curtain.remove();

/* ---------- places: vertical scroll drives a horizontal gallery ---------- */
const mm = gsap.matchMedia();
mm.add('(min-width: 901px) and (prefers-reduced-motion: no-preference)', () => {
  const track = $('#placesTrack');
  const dist = () => Math.max(0, track.scrollWidth - innerWidth);
  const move = gsap.to(track, { x: () => -dist(), ease: 'none', scrollTrigger: {
    trigger: '#places', start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 0.6, invalidateOnRefresh: true, anticipatePin: 1 } });
  $$('.place__img img', track).forEach((img) => {
    gsap.fromTo(img, { xPercent: -4 }, { xPercent: 4, ease: 'none', scrollTrigger: { trigger: img.parentElement, containerAnimation: move, start: 'left right', end: 'right left', scrub: true } });
  });
});

/* ---------- home page wow: live sky, dive, stats band, reel, gold headlines, cursor ---------- */
const wow = initWow({ reduced, useCine, lenis });
let cineEnd = 0.075;

/* ---------- journey: scroll builds the district ---------- */
const VIEW = {
  hero:     { az: 1.15, el: 0.46, dist: 52, tx: 0,     ty: 0.2, tz: 0.5 },
  land:     { az: 0,    el: 1.25, dist: 66, tx: 0,     ty: 0,   tz: 0.6 },
  open:     { az: 1.3,  el: 0.42, dist: 32, tx: -12.4, ty: 0.3, tz: 2.6 },
  blocks:   { az: 0.35, el: 1.0,  dist: 56, tx: -1,    ty: 0,   tz: 0 },
  district: { az: 1.25, el: 0.52, dist: 60, tx: 3.8,   ty: 0.2, tz: -1.8 },
};
const wide = matchMedia('(min-width: 901px)').matches;
const HERO_RISE = wide ? 0.17 : 0.2, SIDE = wide ? 0.19 : 0, CH_RISE = wide ? 0 : 0.17;
// with the film, the model waits at a low drone-like angle so the dissolve feels continuous
const CINE_VIEW = { az: 1.0, el: 0.3, dist: 30, tx: 1.2, ty: 0.2, tz: -0.6 };
const J = { ...(useCine ? CINE_VIEW : VIEW.hero), plan: 1, build: 1, trees: 1, phase: 3, lRoads: 0, lNature: 0, lPlaces: 0, shift: 0, rise: HERO_RISE };
const PLAN_VIEW = {
  '':      { az: 1.2, el: 0.72, dist: 66, tx: 3,     ty: 0.2, tz: -1.2 },
  housing: { az: 0.6, el: 0.62, dist: 38, tx: -5.5,  ty: 0.3, tz: 0 },
  retail:  { az: 1.6, el: 0.6,  dist: 30, tx: 2.8,   ty: 0.3, tz: -3.8 },
  office:  { az: 2.3, el: 0.5,  dist: 23, tx: 12.8,  ty: 0.4, tz: -8 },
  hotel:   { az: 1.2, el: 0.5,  dist: 23, tx: 13.9,  ty: 0.4, tz: -5.5 },
  civic:   { az: 0.4, el: 0.55, dist: 25, tx: 0,     ty: 0.3, tz: 3.1 },
  open:    { az: 1.3, el: 0.5,  dist: 34, tx: -11,   ty: 0.4, tz: 2.5 },
  square:  { az: 0.45, el: 0.46, dist: 11, tx: 2.15,  ty: 0.15, tz: -2.3 },
};
const P = { ...PLAN_VIEW[''], plan: 1, build: 1, trees: 1, phase: 3, lRoads: 1, lNature: 1, lPlaces: 1, shift: 0, rise: 0 };
let mode = 'journey', journeyOn = true, planOn = false, heroIdle = true;
let nightOn = false, touring = false, tourPaused = false, startTour = null, walking = false, eventName = '', startWalkFn = null;
let familyOn = false, familyFrame = null, startFamilyFn = null, famNight = 0;
const planEl = $('#plan'), dayNight = $('#dayNight');
const drag = { az: 0, el: 0, active: false, last: 0 };
const PH = { v: 3 };

if (scene) {
  const tl = gsap.timeline({ defaults: { ease: 'power2.inOut' }, scrollTrigger: {
    trigger: '#journey', start: 'top top', end: 'bottom bottom', scrub: true,
    onUpdate: (st) => {
      $('#journeyBar').style.transform = `scaleY(${st.progress})`; heroIdle = st.progress < 0.02;
      if (useCine) {
        nav.classList.toggle('is-dark', st.progress < cineEnd);
        const vis = st.progress < cineEnd * 1.4;
        if (wow) wow.dive(st.progress);
        if (vis !== cineVis) { cineVis = vis; if (vis) cineVideo.play().catch(() => {}); else cineVideo.pause(); }
      }
    },
  } });
  let cineVis = true;
  // with the hero still, the first stretch of scroll is a dive from the clouds down to the Town Square (wow.js);
  // everything after it is pushed back by D so the film and the model keep their timing
  const D = useCine && wow ? 1.5 : 0;
  if (D) {
    tl.to('#hero', { autoAlpha: 0, y: -40, duration: 0.3, ease: 'power2.in' }, 0.03)
      .to('#dive', { autoAlpha: 0, duration: 0.35, ease: 'power1.inOut' }, D - 0.3);
  }
  // the film closes into a window and dissolves, leaving the live model underneath
  if (useCine) tl.fromTo(cine, { clipPath: 'inset(0% 0% 0% 0% round 0px)', autoAlpha: 1 }, { clipPath: 'inset(10% 12% 18% 12% round 22px)', duration: 0.55, ease: 'power2.in' }, D + 0.02)
    .to(cine, { autoAlpha: 0, duration: 0.42, ease: 'power1.in' }, D + 0.36);
  const show = (n, at, until) => {
    const el = $(`.chapter[data-chapter="${n}"]`);
    tl.fromTo(el, { autoAlpha: 0, y: 34 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power2.out' }, D + at);
    if (until) tl.to(el, { autoAlpha: 0, y: -24, duration: 0.4, ease: 'power2.in' }, D + until);
  };
  if (!D) tl.to('#hero', { autoAlpha: 0, y: -40, duration: 0.7, ease: 'power2.in' }, 0.15);
  // 01 land
  tl.to(J, { ...VIEW.land, build: 0, trees: 0, plan: 0, lRoads: 1, shift: SIDE, rise: CH_RISE, duration: 1.6 }, D + 0.25)
    .to('.journey__scrim', { opacity: 1, duration: 0.8, ease: 'none' }, D + 0.5)
    // 02 creek
    .to(J, { ...VIEW.open, plan: 1, trees: 1, lRoads: 0, lNature: 1, duration: 1.5 }, D + 3.0)
    // 03 streets
    .to(J, { ...VIEW.blocks, lRoads: 1, lNature: 0, duration: 1.4 }, D + 5.1)
    // 04 district
    .to(J, { ...VIEW.district, build: 1, lRoads: 0, lPlaces: 1, duration: 2.0 }, D + 7.2)
    .to({}, { duration: 0.6 }, D + 9.6);
  show(1, 1.1, 2.9); show(2, 3.5, 5.0); show(3, 5.6, 7.1); show(4, 7.9, null);
  cineEnd = (D + 0.6) / tl.duration();
  if (wow) wow.setDiveSpan(D / tl.duration());

  ScrollTrigger.create({ trigger: '#journey', start: 'top bottom', end: 'bottom top', onToggle: (s) => { journeyOn = s.isActive; } });
  ScrollTrigger.create({ trigger: '#plan', start: 'top bottom', end: 'bottom top', onToggle: (s) => { planOn = s.isActive; } });
  ScrollTrigger.create({ trigger: '#plan', start: 'top 65%', end: 'bottom 35%', onToggle: (s) => {
    mode = s.isActive ? 'plan' : 'journey';
    if (s.isActive) { scene.setZone(currentZone || null); } else scene.setZone(null);
  } });

  /* plan: zones + drag to rotate */
  let currentZone = '';
  const zones = $$('.zone');
  const setZone = (z) => {
    currentZone = z;
    zones.forEach((b) => { const on = b.dataset.zone === z; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', String(on)); });
    drag.az = 0; drag.el = 0;
    gsap.to(P, { ...PLAN_VIEW[z], duration: 1.4, ease: 'power3.inOut', overwrite: true });
    scene.setZone(z || null);
  };
  zones.forEach((b) => b.addEventListener('click', () => { if (splitOn) toggleSplit(false); planEl.classList.remove('is-phasing'); setZone(b.dataset.zone); }));

  const stageEl = $('#planStage');
  let px = 0, py = 0;
  stageEl.addEventListener('pointerdown', (e) => { drag.active = true; px = e.clientX; py = e.clientY; stageEl.classList.add('is-dragging'); stageEl.setPointerCapture(e.pointerId); });
  stageEl.addEventListener('pointermove', (e) => {
    if (!drag.active || familyOn) return;
    if (walking) {             // walk mode: drag to look around
      const W = scene.walk;
      W.yaw += (e.clientX - px) * 0.0045; W.pitch = Math.max(-0.5, Math.min(0.6, W.pitch + (e.clientY - py) * 0.003));
      W.lastLook = performance.now(); px = e.clientX; py = e.clientY; return;
    }
    drag.az -= (e.clientX - px) * 0.006; drag.el = Math.max(-0.3, Math.min(0.6, drag.el + (e.clientY - py) * 0.004));
    px = e.clientX; py = e.clientY; drag.last = performance.now();
  });
  const end = () => { drag.active = false; stageEl.classList.remove('is-dragging'); };
  stageEl.addEventListener('pointerup', end); stageEl.addEventListener('pointercancel', end);

  /* hero: the model leans a little toward the pointer */
  const lean = { x: 0, y: 0 };
  addEventListener('pointermove', (e) => { lean.x = e.clientX / innerWidth - 0.5; lean.y = e.clientY / innerHeight - 0.5; }, { passive: true });

  // first paint: the district assembles itself
  Object.assign(scene.goal, J); scene.snap();
  Object.assign(scene.cur, { build: 0, trees: 0, dist: 70, az: 0.7, el: 0.66 });

  const stage = $('.stage'), compass = $('#compass svg');
  let lastNight = 0;
  let t0 = performance.now();
  gsap.ticker.add(() => {
    const on = journeyOn || planOn;
    stage.classList.toggle('is-on', on);
    if (!on) return;
    const now = performance.now(), dt = Math.min(0.05, (now - t0) / 1000); t0 = now;
    const plan = mode === 'plan';
    P.shift = desktop() ? (touring ? 0.1 : splitOn ? 0 : 0.2) : 0; P.rise = desktop() ? 0 : (touring ? 0.16 : 0.04);
    P.phase = PH.v;
    Object.assign(scene.goal, plan ? P : J);
    if (familyOn) familyFrame(dt);
    else { scene.setNight(nightOn && plan); scene.setEvent(plan ? eventName : ''); }
    if (walking) walkFrame(now);
    if (plan) {
      if (walking || familyOn) { /* the walk or the story owns the camera */ }
      else if (touring) { if (!tourPaused) drag.az += dt * 0.022; }             // slow orbit while the tour lingers
      else if (!drag.active && now - drag.last > 3500) drag.az += dt * 0.018;     // idle drift
      scene.extra.spin = drag.az;
      scene.extra.el += (drag.el - scene.extra.el) * 0.1;
      scene.extra.az += (0 - scene.extra.az) * 0.1;
    } else {
      scene.extra.spin += (0 - scene.extra.spin) * 0.06;
      const k = heroIdle ? 1 : 0.25;
      scene.extra.az += (lean.x * -0.14 * k + (heroIdle ? Math.sin(now / 9000) * 0.05 : 0) - scene.extra.az) * 0.04;
      scene.extra.el += (lean.y * 0.05 * k - scene.extra.el) * 0.04;
    }
    scene.setSplit(plan && !splitEl.hidden ? SPLIT.v : null);
    const az = scene.frame();
    if (planOn) compass.style.transform = `rotate(${az}rad)`;
    const nv = scene.night;
    if (Math.abs(nv - lastNight) > 0.002 || (nv !== lastNight && (nv === 0 || nv === 1))) { stage.style.setProperty('--nightk', nv.toFixed(3)); stage.classList.toggle('is-night', nv > 0.5); lastNight = nv; }
    planEl.classList.toggle('is-night', familyOn ? famNight > 0.5 : nightOn && plan);
  });
  addEventListener('resize', () => scene.resize());

  /* day / night */
  const setNightOn = (v) => { nightOn = v; dayNight.setAttribute('aria-checked', String(nightOn)); };
  dayNight.addEventListener('click', () => {
    setNightOn(!nightOn);
    // an event belongs to its time of day: switching away ends it
    if ((eventName === 'market' && nightOn) || ((eventName === 'festival' || eventName === 'holiday') && !nightOn)) setEvent('');
  });

  /* ---------- seasons and events ---------- */
  const evBtn = $('#eventsBtn'), evMenu = $('#eventsMenu'), evNow = $('#eventsNow'), evTag = $('#evTag'), evItems = $$('[data-event]', evMenu);
  const EV_NAME = { '': '', market: 'Market day', festival: 'Festival night', holiday: 'Holiday lights' };
  function setEvent(name) {
    eventName = name;
    evItems.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.event === name)));
    evNow.textContent = EV_NAME[name] ? '· ' + EV_NAME[name] : '';
    planEl.classList.toggle('has-event', !!name);
    evTag.hidden = !name; evTag.textContent = name ? `${EV_NAME[name]} · illustrative` : '';
    if (name === 'festival' || name === 'holiday') setNightOn(true);
    else if (name === 'market') setNightOn(false);
  }
  const openEvents = (on) => {
    evMenu.hidden = !on; evBtn.setAttribute('aria-expanded', String(on));
    if (on) (evItems.find((b) => b.getAttribute('aria-checked') === 'true') || evItems[0]).focus({ preventScroll: true });
  };
  evBtn.addEventListener('click', (e) => { e.stopPropagation(); openEvents(evMenu.hidden); });
  evItems.forEach((b) => b.addEventListener('click', () => { setEvent(b.dataset.event); openEvents(false); evBtn.focus({ preventScroll: true }); }));
  evMenu.addEventListener('keydown', (e) => {
    const i = evItems.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); evItems[(i + (e.key === 'ArrowDown' ? 1 : evItems.length - 1)) % evItems.length].focus(); }
    else if (e.key === 'Escape') { e.stopPropagation(); openEvents(false); evBtn.focus({ preventScroll: true }); }
  });
  addEventListener('click', (e) => { if (!evMenu.hidden && !e.target.closest('#events')) openEvents(false); });

  /* ---------- then and now: one camera, today's land left of the line, the build-out right of it ---------- */
  const splitEl = $('#split'), splitLine = $('#splitLine'), thenBtn = $('#thenNow');
  const SPLIT = { v: 0.5 };
  let splitOn = false, splitTween = null;
  const setSplitV = (v) => {
    SPLIT.v = Math.min(1, Math.max(0, v));
    splitEl.style.setProperty('--split', (SPLIT.v * 100).toFixed(2) + '%');
    const pc = Math.round(SPLIT.v * 100);
    splitLine.setAttribute('aria-valuenow', String(pc));
    splitLine.setAttribute('aria-valuetext', `${pc}% today, ${100 - pc}% build-out`);
    scene.setSplit(SPLIT.v);
  };
  function toggleSplit(on) {
    if (on === splitOn) return;
    splitOn = on;
    thenBtn.setAttribute('aria-pressed', String(on));
    planEl.classList.toggle('is-split', on);
    if (splitTween) splitTween.kill();
    if (on) {
      stopPlay(); hideTip(); ph3.classList.remove('is-open'); planEl.classList.remove('is-phasing');
      if (PH.v < 3) pickPhase(3, true);
      if (currentZone) setZone('');
      drag.az = 0; drag.el = 0;
      gsap.to(P, { ...PLAN_VIEW[''], dist: desktop() ? 54 : 70, lPlaces: 0, lNature: 0, lRoads: 1, duration: 1.6, ease: 'power3.inOut', overwrite: true });
      splitEl.hidden = false; requestAnimationFrame(() => splitEl.classList.add('is-on'));
      setSplitV(1);   // start on today's land, then sweep the build-out in
      splitTween = gsap.to(SPLIT, { v: 0.5, duration: 1.8, delay: 0.25, ease: 'power3.inOut', onUpdate: () => setSplitV(SPLIT.v) });
    } else {
      splitEl.classList.remove('is-on');
      if (!touring) gsap.to(P, { ...PLAN_VIEW[currentZone], lPlaces: 1, lNature: 1, lRoads: 1, duration: 1.4, ease: 'power3.inOut', overwrite: true });
      splitTween = gsap.to(SPLIT, { v: 0, duration: 0.7, ease: 'power2.in', onUpdate: () => setSplitV(SPLIT.v),
        onComplete: () => { scene.setSplit(null); splitEl.hidden = true; } });
    }
  }
  thenBtn.addEventListener('click', () => toggleSplit(!splitOn));
  {
    let dragging = false;
    const at = (e) => setSplitV(e.clientX / innerWidth);
    splitLine.addEventListener('pointerdown', (e) => { dragging = true; if (splitTween) splitTween.kill(); splitLine.setPointerCapture(e.pointerId); splitEl.classList.add('is-dragging'); at(e); e.stopPropagation(); });
    splitLine.addEventListener('pointermove', (e) => { if (dragging) at(e); });
    const stop = () => { dragging = false; splitEl.classList.remove('is-dragging'); };
    splitLine.addEventListener('pointerup', stop); splitLine.addEventListener('pointercancel', stop);
    splitLine.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowLeft' ? -0.05 : e.key === 'ArrowRight' ? 0.05 : e.key === 'Home' ? -1 : e.key === 'End' ? 1 : 0;
      if (!d) return; e.preventDefault(); if (splitTween) splitTween.kill(); setSplitV(SPLIT.v + d);
    });
  }

  /* ---------- phasing: the district builds itself phase by phase ---------- */
  const PHASES = [
    { when: 'Today', title: 'The land as it is', text: '106 acres beside Interstate 215 at Garbani Road, ahead of the Specific Plan, rezone and environmental review.' },
    { when: 'Phase 1 · Years 1–3 after approval', title: 'Foundation and identity', text: 'The creek corridor, the first homes, and a compact core of food, coffee and daily needs. Enough to make it a place before it is a big one.' },
    { when: 'Phase 2 · Years 3–5 after approval', title: 'Mixed-use intensification', text: 'Main Street fills in. Entertainment, more dining, workplaces and additional housing follow the foot traffic the first phase creates.' },
    { when: 'Phase 3 · Year 5 onward after approval', title: 'Urbanization and completion', text: 'Hospitality, the freeway gateway and the remaining blocks complete the district.' },
  ];
  const ph3 = $('#ph3'), phBtns = $$('.ph3__track button', ph3), phFill = $('#ph3Fill'), phPlay = $('#ph3Play');
  const phWhen = $('#ph3When'), phTitle = $('#ph3Title'), phText = $('#ph3Text');
  const phCard = $('#ph3Card'), phCap = $('#ph3Cap');
  let phTween = null, phPlayTl = null, hiTimer = null;
  // the phase tweens on its own object so camera moves (which overwrite P) never cut it short
  function pickPhase(k, quiet) {
    phBtns.forEach((b) => { const v = +b.dataset.phase, on = v === k; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', String(on)); b.classList.toggle('is-past', v < k); });
    phFill.style.transform = `scaleX(${k / 3})`;
    const ph = PHASES[k], n = k ? PHASE_COUNT[k - 1] : 0;
    gsap.timeline()
      .to([phWhen, phTitle, phText], { opacity: 0, y: -6, duration: 0.2, ease: 'power2.in' })
      .add(() => { phWhen.textContent = ph.when + (n ? ` · ${n} new buildings` : ''); phTitle.textContent = ph.title; phText.textContent = ph.text; phCap.textContent = `${ph.when.split(' · ')[0]} · ${ph.title}`; })
      .to([phWhen, phTitle, phText], { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out', stagger: 0.05 });
    if (phTween) phTween.kill();
    const dist = Math.abs(PH.v - k);
    phTween = gsap.to(PH, { v: k, duration: quiet ? 0.6 : Math.max(1.2, dist * 1.9), ease: 'power2.inOut' });
    scene.setPhaseHi(quiet ? 0 : k);
    clearTimeout(hiTimer); hiTimer = setTimeout(() => scene.setPhaseHi(0), 4200);
    if (!quiet) { ph3.classList.add('is-open'); planEl.classList.add('is-phasing'); }
  }
  function stopPlay() { if (phPlayTl) { phPlayTl.kill(); phPlayTl = null; } ph3.classList.remove('is-playing'); phPlay.setAttribute('aria-label', 'Play the phasing'); }
  const prep = () => { if (splitOn) toggleSplit(false); if (currentZone) setZone(''); hideTip(); };
  phBtns.forEach((b) => b.addEventListener('click', () => { stopPlay(); prep(); pickPhase(+b.dataset.phase); }));
  phPlay.addEventListener('click', () => {
    if (phPlayTl) return stopPlay();
    prep();
    ph3.classList.add('is-playing'); phPlay.setAttribute('aria-label', 'Stop the phasing');
    phPlayTl = gsap.timeline({ onComplete: stopPlay })
      .add(() => pickPhase(0)).add(() => pickPhase(1), 2.2).add(() => pickPhase(2), 6.4).add(() => pickPhase(3), 10.6).to({}, { duration: 2.6 });
  });
  phText.textContent = PHASES[3].text;
  // phones: the timeline sits just under the control row, however it wraps
  const ctrlEl = $('.plan__ctrl');
  // desktop: the timeline lives small in the left column, under the heading, never over the model
  const phHome = ph3.parentNode, phAfter = ph3.nextSibling, planHead = $('.plan__head');
  const placePh = () => {
    const side = desktop();
    if (side && ph3.parentNode !== planHead.parentNode) planHead.after(ph3);
    else if (!side && ph3.parentNode !== phHome) phHome.insertBefore(ph3, phAfter);
    ph3.classList.toggle('ph3--side', side);
    ph3.style.top = side ? '' : (ctrlEl.offsetTop + ctrlEl.offsetHeight + 10) + 'px';
  };
  placePh(); addEventListener('resize', placePh);

  /* ---------- land assembly: the parcel list ---------- */
  const parcelsEl = $('#parcels'), parcelsBtn = $('#parcelsBtn');
  // open the list right under the Parcels button, wherever the control row puts it
  const placeParcels = () => {
    const pr = planEl.getBoundingClientRect(), br = parcelsBtn.getBoundingClientRect();
    const w = parcelsEl.offsetWidth || 340;
    const left = Math.max(12, Math.min(br.left - pr.left, pr.width - w - 12));
    parcelsEl.style.left = left + 'px'; parcelsEl.style.right = 'auto';
    const top = br.bottom - pr.top + 10;
    parcelsEl.style.top = top + 'px'; parcelsEl.style.maxHeight = Math.max(220, pr.height - top - 24) + 'px';
  };
  addEventListener('resize', () => { if (!parcelsEl.hidden) placeParcels(); });
  const setParcels = (on) => {
    parcelsBtn.setAttribute('aria-expanded', String(on));
    if (on) { parcelsEl.hidden = false; placeParcels(); requestAnimationFrame(() => parcelsEl.classList.add('is-on')); }
    else { parcelsEl.classList.remove('is-on'); setTimeout(() => { if (parcelsBtn.getAttribute('aria-expanded') === 'false') parcelsEl.hidden = true; }, 350); }
  };
  parcelsBtn.addEventListener('click', () => setParcels(parcelsBtn.getAttribute('aria-expanded') !== 'true'));
  $('#parcelsX').addEventListener('click', () => setParcels(false));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !parcelsEl.hidden) setParcels(false); });

  /* ---------- parcel explorer: hover (or tap) a building for its details ---------- */
  const tip = $('#ptip');
  const USE = { housing: 'Residential', retail: 'Retail and dining', office: 'Office', hotel: 'Hospitality', civic: 'Civic', parking: 'Parking structure' };
  const SWATCH = { housing: '#ecd9a2', retail: '#e8b3a4', office: '#a8cdcb', hotel: '#d6a5c8', civic: '#96648f', parking: '#d9d5cb' };
  const YEARS = ['', 'Years 1–3 after approval', 'Years 3–5 after approval', 'Year 5 onward after approval'];
  let tipSite = -1, tipTimer = null, pend = null;
  function hideTip() {
    if (tipSite < 0 && tip.hidden) return;
    tipSite = -1; scene.setHover(null); tip.classList.remove('is-on'); stageEl.classList.remove('is-pointing');
    clearTimeout(tipTimer); tipTimer = setTimeout(() => { if (tipSite < 0) tip.hidden = true; }, 250);
  }
  function showTip(site, x, y) {
    if (site.id !== tipSite) {
      tipSite = site.id; scene.setHover(site.id);
      const ac = site.acres < 0.1 ? site.acres.toFixed(2) : site.acres.toFixed(1);
      const use = site.use === 'hotel' && site.acres < 0.1 ? 'Hospitality cottage' : USE[site.use];
      tip.innerHTML = `<p class="ptip__id"><i style="background:${SWATCH[site.use]}"></i>Building ${site.name}</p>
        <h4 class="ptip__use">${use}</h4>
        <dl>
          <div><dt>Footprint</dt><dd>≈ ${ac} ac <small>${Math.round(site.acres * 43560 / 100) * 100 > 0 ? (Math.round(site.acres * 43560 / 100) * 100).toLocaleString('en-US') + ' sq ft' : ''}</small></dd></div>
          <div><dt>Phase</dt><dd>Phase ${site.phase} <small>${YEARS[site.phase]}</small></dd></div>
          <div><dt>Zoning</dt><dd>Specific Plan <small>proposed · site today EDC-CC, LDR-2, RR5</small></dd></div>
          <div><dt>Status</dt><dd><span class="ptip__dot"></span>In design and planning</dd></div>
        </dl>`;
    }
    clearTimeout(tipTimer); tip.hidden = false; tip.classList.add('is-on'); stageEl.classList.add('is-pointing');
    const pr = planEl.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    let tx = x + 18, ty = y + 18;
    if (tx + tw > innerWidth - 12) tx = x - tw - 18;
    if (ty + th > Math.min(innerHeight, pr.bottom) - 12) ty = y - th - 18;
    tx = Math.max(12, Math.min(innerWidth - tw - 12, tx)); ty = Math.max(12, ty);
    tip.style.transform = `translate3d(${tx - pr.left}px,${ty - pr.top}px,0)`;
  }
  const probe = (x, y) => {
    if (mode !== 'plan' || touring || drag.active) return hideTip();
    const site = scene.pick(x, y);
    if (site) showTip(site, x, y); else hideTip();
  };
  stageEl.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (drag.active) { pend = null; return hideTip(); }
    if (!pend) requestAnimationFrame(() => { const q = pend; pend = null; if (q) probe(q.x, q.y); });
    pend = { x: e.clientX, y: e.clientY };
  });
  stageEl.addEventListener('pointerleave', () => { pend = null; hideTip(); });
  {
    let down = null;
    stageEl.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
    stageEl.addEventListener('pointerup', (e) => {
      if (!down || e.pointerType === 'mouse') { down = null; return; }
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
      if (moved < 8) probe(e.clientX, e.clientY);
    });
  }
  addEventListener('scroll', () => { if (tipSite >= 0) hideTip(); }, { passive: true });

  /* guided tour: the camera flies stop to stop with a caption at each */
  const TOUR = [
    { t: 'Arrival from <em>the 215</em>', x: 'Interstate 215 at Garbani Road, where the City and Caltrans propose a diamond interchange with roundabouts (CEQA review in progress). One hundred and six acres on a hill above a creek.', v: { az: 1.62, el: 0.3, dist: 36, tx: 1.5, ty: 0.3, tz: 0 } },
    { t: 'Along <em>the creek</em>', x: 'A creek threads through the district along the natural drainage, with shaded paths, little bridges and greens beside the water.', v: { az: -0.62, el: 0.5, dist: 17, tx: -1.6, ty: 0.2, tz: 4.6 } },
    { t: 'The Town <em>Square</em>', x: 'The heart of Hilltop: a plaza and lawn with a stage for concerts, farmers markets and festivals, ringed by shops and restaurants.', v: { ...PLAN_VIEW.square } },
    { t: 'Main <em>Street</em>', x: 'Shopfronts face each other along a tree-lined street, with cafés and restaurants at street level and homes above.', v: { az: 0.12, el: 0.3, dist: 8.5, tx: -0.2, ty: 0.25, tz: -2.6 } },
    { t: 'The <em>Residences</em>', x: '2,526 homes, from townhomes on the quiet edges to apartments around garden courtyards, each a short walk from the Town Square.', v: { az: -0.35, el: 0.48, dist: 19, tx: -7.5, ty: 0.3, tz: 0.5 } },
    { t: 'Hilltop <em>District</em>', x: 'Twenty-one walkable blocks, open space and a town center, planned as one neighborhood. In design and planning today.', v: { az: 2.35, el: 0.62, dist: 56, tx: 0, ty: 0.2, tz: 0.5 } },
  ];
  const DWELL = 7.5;
  const tourEl = $('#tour'), tTitle = $('#tourTitle'), tText = $('#tourText'), tNo = $('#tourNo'), steps = $('#tourSteps'), pauseBtn = $('#tourPause');
  $('#tourAll').textContent = String(TOUR.length).padStart(2, '0');
  steps.innerHTML = TOUR.map(() => '<i><b></b></i>').join('');
  const bars = $$('i', steps);
  let tourI = 0, tourTween = null, tourStarted = 0, savedZone = '';
  const tourGo = (i) => {
    tourI = Math.max(0, Math.min(TOUR.length - 1, i));
    const s = TOUR[tourI];
    P.az += drag.az; drag.az = 0; drag.el = 0;            // fold the drift in so nothing jumps
    gsap.to(P, { ...s.v, lRoads: 0, lNature: 0, lPlaces: 1, duration: 3.6, ease: 'power2.inOut', overwrite: true });
    gsap.timeline()
      .to([tTitle, tText], { opacity: 0, y: -8, duration: 0.3, ease: 'power2.in' })
      .add(() => { tTitle.innerHTML = s.t; tText.textContent = s.x; tNo.textContent = String(tourI + 1).padStart(2, '0'); })
      .fromTo([tTitle, tText], { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: 0.08 });
    bars.forEach((b, k) => { b.classList.toggle('is-done', k < tourI); gsap.set($('b', b), { scaleX: k < tourI ? 1 : 0 }); });
    if (tourTween) tourTween.kill();
    tourTween = gsap.to($('b', bars[tourI]), { scaleX: 1, duration: DWELL, ease: 'none', paused: tourPaused,
      onComplete: () => (tourI < TOUR.length - 1 ? tourGo(tourI + 1) : endTour()) });
  };
  const setPaused = (p) => {
    tourPaused = p; tourEl.classList.toggle('is-paused', p);
    pauseBtn.setAttribute('aria-label', p ? 'Resume tour' : 'Pause tour');
    if (tourTween) (p ? tourTween.pause() : tourTween.resume());
  };
  const beginTour = () => {
    if (touring) return;
    if (familyOn) endFamily();
    touring = true; tourStarted = performance.now();
    toggleSplit(false); stopPlay(); hideTip(); setParcels(false); if (PH.v < 3) pickPhase(3, true); ph3.classList.remove('is-open'); planEl.classList.remove('is-phasing');
    savedZone = currentZone; scene.setZone(null);
    zones.forEach((b) => b.classList.remove('is-active'));
    root.classList.add('tour-on'); planEl.classList.add('is-touring');
    tourEl.hidden = false; requestAnimationFrame(() => tourEl.classList.add('is-on'));
    if (lenis) lenis.stop();
    setPaused(false); tourGo(0);
    pauseBtn.focus({ preventScroll: true });
  };
  function endTour() {
    if (!touring) return;
    touring = false;
    if (tourTween) { tourTween.kill(); tourTween = null; }
    tourEl.classList.remove('is-on'); planEl.classList.remove('is-touring'); root.classList.remove('tour-on');
    setTimeout(() => { if (!touring) tourEl.hidden = true; }, 1000);
    if (lenis) lenis.start();
    P.az += drag.az; drag.az = 0;
    setZone(savedZone);
    gsap.to(P, { lRoads: 1, lNature: 1, lPlaces: 1, duration: 1.2 });
    $('#tourStart').focus({ preventScroll: true });
  }
  startTour = () => {
    if (touring) return;
    const top = planEl.getBoundingClientRect().top;
    if (Math.abs(top) < 4 && mode === 'plan') return beginTour();
    if (lenis) lenis.scrollTo(planEl, { offset: 0, duration: Math.min(2.6, 1.2 + Math.abs(top) / 4000), force: true, onComplete: () => setTimeout(beginTour, 120) });
    else { planEl.scrollIntoView(); setTimeout(beginTour, 200); }
  };
  $('#tourStart').addEventListener('click', startTour);
  $('#tourNext').addEventListener('click', () => (tourI < TOUR.length - 1 ? tourGo(tourI + 1) : endTour()));
  $('#tourPrev').addEventListener('click', () => tourGo(tourI - 1));
  pauseBtn.addEventListener('click', () => setPaused(!tourPaused));
  $('#tourExit').addEventListener('click', endTour);
  addEventListener('keydown', (e) => {
    if (!touring) return;
    if (e.key === 'Escape') endTour();
    else if (e.key === 'ArrowRight') { e.preventDefault(); tourI < TOUR.length - 1 ? tourGo(tourI + 1) : endTour(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); tourGo(tourI - 1); }
  });
  // trying to scroll away ends the tour and hands the page back
  const scrollAway = () => { if (touring && performance.now() - tourStarted > 1200) endTour(); };
  addEventListener('wheel', scrollAway, { passive: true });
  addEventListener('touchmove', (e) => { if (!e.target.closest || !e.target.closest('.tour__card, .plan__ctrl')) scrollAway(); }, { passive: true });

  /* ---------- walk mode: stroll down Main Street at eye level ---------- */
  const walkEl = $('#walk'), wTitle = $('#walkTitle'), wText = $('#walkText'), wFt = $('#walkFt'), wL = $('#walkL'), wR = $('#walkR');
  const wRange = $('#walkRange'), wFill = $('#walkFill'), wPause = $('#walkPause'), wStops = $('#walkStops');
  const W = scene.walk;
  // stops along the way: plan point, heading and caption
  const WALK_STOPS = [
    { p: [787, 404], t: 'Main Street <em>begins</em>', x: 'Garbani Road, the district’s northern front door. Main Street runs about a thousand feet south from here to the creek.' },
    { p: [801, 462], t: 'Under the <em>string lights</em>', x: 'Shopfronts face each other along a tree-lined street, with cafés and restaurants at street level and homes above.' },
    { p: [805, 505], t: 'The Town Square, <em>just east</em>', x: 'A block to your left: a plaza and lawn with a stage for festivals, concerts and markets, ringed by shops and restaurants.' },
    { p: [798, 578], t: 'The <em>civic heart</em>', x: 'Civic buildings sit at the center of the plan, a short walk from every block.' },
    { p: [772, 637], t: 'Homes on <em>the street</em>', x: 'Apartments and townhomes line the southern blocks, each a short walk from the Town Square.' },
    { p: [764, 684], t: 'Down to <em>the creek</em>', x: 'Main Street meets the creek corridor: shaded paths, little bridges and greens beside the water.' },
  ].map((s) => ({ ...s, d: scene.walkNearest(s.p[0], s.p[1]) }));
  wStops.innerHTML = WALK_STOPS.map((s, i) => `<button type="button" style="left:${(s.d / W.LEN * 100).toFixed(2)}%" aria-label="Go to stop ${i + 1}: ${s.t.replace(/<[^>]+>/g, '')}"></button>`).join('');
  $$('button', wStops).forEach((b, i) => b.addEventListener('click', () => { W.d = WALK_STOPS[i].d; W.ended = false; }));
  const USE_NAME = { housing: 'Homes', retail: 'Shops and restaurants', office: 'Offices', hotel: 'Hotel', civic: 'Civic building' };
  const siteText = (s) => (s ? `${USE_NAME[s.use]} <span>${s.name} · Phase ${s.phase}</span>` : 'Open space');
  let wStop = -1, wSideT = 0, wSaved = '', wKeys = 0;
  const setWalkPaused = (p) => {
    W.auto = !p; if (!p && W.d >= W.LEN - 0.01) { W.d = 0; }
    W.ended = false; walkEl.classList.toggle('is-paused', p);
    wPause.setAttribute('aria-label', p ? 'Resume walk' : 'Pause walk');
  };
  function walkFrame(now) {
    const k = W.d / W.LEN;
    wFill.style.transform = `scaleX(${k.toFixed(4)})`;
    if (document.activeElement !== wRange) wRange.value = String(Math.round(k * 1000));
    wFt.textContent = `${Math.round(W.d * 100).toLocaleString()} ft of ${Math.round(W.LEN * 100).toLocaleString()}`;
    let i = 0; for (let j = 0; j < WALK_STOPS.length; j++) if (W.d >= WALK_STOPS[j].d - 0.25) i = j;
    if (i !== wStop) {
      wStop = i; const s = WALK_STOPS[i];
      gsap.timeline()
        .to([wTitle, wText], { opacity: 0, y: -6, duration: 0.25, ease: 'power2.in' })
        .add(() => { wTitle.innerHTML = s.t; wText.textContent = s.x; })
        .fromTo([wTitle, wText], { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out', stagger: 0.06 });
    }
    if (now - wSideT > 300) { wSideT = now; const s = scene.walkSides(W.d); wL.innerHTML = siteText(s.L); wR.innerHTML = siteText(s.R); }
    if (W.ended && !walkEl.classList.contains('is-paused')) setWalkPaused(true);
  }
  function beginWalk() {
    if (walking) return;
    if (touring) endTour();
    if (familyOn) endFamily();
    walking = true;
    toggleSplit(false); stopPlay(); hideTip(); setParcels(false); if (PH.v < 3) pickPhase(3, true); ph3.classList.remove('is-open'); planEl.classList.remove('is-phasing');
    wSaved = currentZone; scene.setZone(null); zones.forEach((b) => b.classList.remove('is-active'));
    root.classList.add('tour-on'); planEl.classList.add('is-walking');
    walkEl.hidden = false; requestAnimationFrame(() => walkEl.classList.add('is-on'));
    if (lenis) lenis.stop();
    P.az += drag.az; drag.az = 0; drag.el = 0;
    // swing round to look down Main Street from the north, then step down into it
    gsap.to(P, { az: Math.PI - 0.12, el: 0.3, dist: 7.5, tx: -0.05, ty: 0.12, tz: -3.6, lRoads: 0, lNature: 0, lPlaces: 0, duration: 1.3, ease: 'power2.inOut', overwrite: true });
    wStop = -1; scene.setWalk(true); setWalkPaused(false);
    wPause.focus({ preventScroll: true });
  }
  function endWalk() {
    if (!walking) return;
    walking = false; W.input = 0; wKeys = 0;
    scene.setWalk(false);
    walkEl.classList.remove('is-on'); planEl.classList.remove('is-walking'); root.classList.remove('tour-on');
    setTimeout(() => { if (!walking) walkEl.hidden = true; }, 900);
    if (lenis) lenis.start();
    setZone(wSaved);
    gsap.to(P, { lRoads: 1, lNature: 1, lPlaces: 1, duration: 1.2 });
    $('#walkStart').focus({ preventScroll: true });
  }
  const startWalk = () => {
    if (walking) return;
    const top = planEl.getBoundingClientRect().top;
    if (Math.abs(top) < 4 && mode === 'plan') return beginWalk();
    if (lenis) lenis.scrollTo(planEl, { offset: 0, duration: Math.min(2.6, 1.2 + Math.abs(top) / 4000), force: true, onComplete: () => setTimeout(beginWalk, 120) });
    else { planEl.scrollIntoView(); setTimeout(beginWalk, 200); }
  };
  startWalkFn = startWalk;
  $('#walkStart').addEventListener('click', startWalk);
  $$('[data-walk]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); startWalk(); }));
  $('#walkExit').addEventListener('click', endWalk);
  wPause.addEventListener('click', () => setWalkPaused(W.auto));
  const jumpStop = (dir) => {
    let i = wStop + dir;
    if (dir < 0 && W.d - WALK_STOPS[Math.max(0, wStop)].d > 0.4) i = wStop;   // first go back to the start of this stop
    i = Math.max(0, Math.min(WALK_STOPS.length - 1, i));
    gsap.to(W, { d: WALK_STOPS[i].d, duration: 1.6, ease: 'power2.inOut', overwrite: true });
    W.ended = false;
  };
  $('#walkBack').addEventListener('click', () => jumpStop(-1));
  $('#walkFwd').addEventListener('click', () => jumpStop(1));
  wRange.addEventListener('input', () => { gsap.killTweensOf(W); W.d = (Number(wRange.value) / 1000) * W.LEN; W.ended = false; });
  const KEYF = { ArrowUp: 1, w: 1, W: 1, ArrowDown: -1, s: -1, S: -1 };
  addEventListener('keydown', (e) => {
    if (!walking) return;
    if (e.key === 'Escape') { if (evMenu.hidden) endWalk(); return; }
    if (e.target === wRange || e.target.closest('#eventsMenu')) return;
    if (KEYF[e.key]) { e.preventDefault(); W.input = KEYF[e.key]; wKeys = e.key; }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); W.yaw += e.key === 'ArrowLeft' ? 0.12 : -0.12; W.lastLook = performance.now(); }
    else if (e.key === ' ' && (e.target === document.body || e.target === wPause)) { e.preventDefault(); setWalkPaused(W.auto); }
  });
  addEventListener('keyup', (e) => { if (walking && e.key === wKeys) { W.input = 0; wKeys = 0; } });
  // the wheel walks you along the street instead of scrolling the page
  stageEl.addEventListener('wheel', (e) => {
    if (!walking) return;
    e.preventDefault(); gsap.killTweensOf(W);
    W.d = Math.max(0, Math.min(W.LEN, W.d + e.deltaY * 0.0012)); W.ended = false;
  }, { passive: false });

  /* ---------- a family day at Hilltop: a guided story at street level (family.js) ---------- */
  const famEl = $('#family'), fTitle = $('#famTitle'), fText = $('#famText'), fNo = $('#famNo'), fSteps = $('#famSteps'), fPause = $('#famPause');
  const fDip = $('#famDip'), fConcept = $('#famConcept'), fEnd = $('#famEnd');
  $('#famAll').textContent = String(STORY.length).padStart(2, '0');
  fSteps.innerHTML = STORY.map((c, i) => `<button type="button" aria-label="Chapter ${i + 1}: ${c.title.replace(/<[^>]+>/g, '')}"><i><b></b></i></button>`).join('');
  const fBars = $$('button', fSteps), fFills = fBars.map((b) => $('b', b));
  let famT = 0, famPaused = false, famCh = -1, famSaved = '', famStory = null, famEnded = false;
  const famDip = { v: 0 };
  const smoothK = (v) => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); };
  const chapterOf = (T) => { let i = 0; for (let j = 0; j < STORY.length; j++) if (T >= STORY[j].t) i = j; return i; };
  const setFamPaused = (p) => { famPaused = p; famEl.classList.toggle('is-paused', p); fPause.setAttribute('aria-label', p ? 'Play' : 'Pause'); };
  familyFrame = (dt) => {
    if (!famPaused && !famEnded) famT = Math.min(STORY_END, famT + dt);
    const T = Math.max(0, famT);
    famStory.st.T = T;
    famNight = famStory.night(T);
    scene.setNightK(famNight); scene.setEvent(famStory.event(T));
    // the picture dips to black across a cut
    let dip = famDip.v;
    for (const c of CUTS) dip = Math.max(dip, 1 - smoothK(Math.abs(T - c) / 0.6));
    fDip.style.opacity = dip.toFixed(3);
    const i = chapterOf(T);
    if (i !== famCh) {
      famCh = i; const c = STORY[i];
      gsap.timeline()
        .to([fTitle, fText], { opacity: 0, y: -8, duration: 0.3, ease: 'power2.in' })
        .add(() => { fTitle.innerHTML = c.title; fText.textContent = c.text; fNo.textContent = String(i + 1).padStart(2, '0'); })
        .fromTo([fTitle, fText], { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: 0.08 });
      fConcept.hidden = false; fConcept.classList.toggle('is-on', !!c.concept);
    }
    fFills.forEach((b, k) => { const c = STORY[k]; b.style.transform = `scaleX(${Math.min(1, Math.max(0, (T - c.t) / (c.end - c.t))).toFixed(4)})`; });
    if (famT >= STORY_END - 1.5 && !famEnded) {
      famEnded = true; famEl.classList.add('is-ended');
      fEnd.hidden = false; requestAnimationFrame(() => fEnd.classList.add('is-on'));
      $('#famReplay').focus({ preventScroll: true });
    }
  };
  // jump to a chapter through a quick dip to black
  const famGo = (i) => {
    i = Math.max(0, Math.min(STORY.length - 1, i));
    gsap.to(famDip, { v: 1, duration: 0.3, ease: 'power1.in', overwrite: true, onComplete: () => {
      famT = STORY[i].t + 0.02; famEnded = false; famEl.classList.remove('is-ended'); fEnd.classList.remove('is-on'); fEnd.hidden = true;
      gsap.to(famDip, { v: 0, duration: 0.6, delay: 0.15, ease: 'power1.out' });
    } });
  };
  fBars.forEach((b, i) => b.addEventListener('click', () => famGo(i)));
  $('#famPrev').addEventListener('click', () => { const i = chapterOf(Math.max(0, famT)); famGo(famT - STORY[i].t > 2.5 ? i : i - 1); });
  $('#famNext').addEventListener('click', () => { const i = chapterOf(Math.max(0, famT)); if (i < STORY.length - 1) famGo(i + 1); else famT = STORY_END; });
  fPause.addEventListener('click', () => setFamPaused(!famPaused));
  $('#famReplay').addEventListener('click', () => { setFamPaused(false); famGo(0); });
  function beginFamily() {
    if (familyOn) return;
    if (touring) endTour();
    if (walking) endWalk();
    familyOn = true;
    toggleSplit(false); stopPlay(); hideTip(); setParcels(false); if (PH.v < 3) pickPhase(3, true); ph3.classList.remove('is-open'); planEl.classList.remove('is-phasing');
    famSaved = currentZone; scene.setZone(null); zones.forEach((b) => b.classList.remove('is-active'));
    root.classList.add('tour-on'); planEl.classList.add('is-family');
    famEl.hidden = false; requestAnimationFrame(() => famEl.classList.add('is-on'));
    if (lenis) lenis.stop();
    P.az += drag.az; drag.az = 0; drag.el = 0;
    famStory = scene.story(true);
    famT = -1.6; famCh = -1; famEnded = false; famDip.v = 0; famEl.classList.remove('is-ended'); fEnd.hidden = true; fEnd.classList.remove('is-on');
    setFamPaused(false);
    fPause.focus({ preventScroll: true });
  }
  function endFamily() {
    if (!familyOn) return;
    familyOn = false;
    scene.story(false); scene.setNightK(null); famNight = 0;
    gsap.killTweensOf(famDip); fDip.style.opacity = '0';
    famEl.classList.remove('is-on'); planEl.classList.remove('is-family'); root.classList.remove('tour-on');
    fConcept.classList.remove('is-on'); fEnd.classList.remove('is-on');
    setTimeout(() => { if (!familyOn) { famEl.hidden = true; fEnd.hidden = true; } }, 900);
    if (lenis) lenis.start();
    setZone(famSaved);
    gsap.to(P, { lRoads: 1, lNature: 1, lPlaces: 1, duration: 1.2 });
    $('#famStart').focus({ preventScroll: true });
  }
  const startFamily = () => {
    if (familyOn) return;
    const top = planEl.getBoundingClientRect().top;
    if (Math.abs(top) < 4 && mode === 'plan') return beginFamily();
    if (lenis) lenis.scrollTo(planEl, { offset: 0, duration: Math.min(2.6, 1.2 + Math.abs(top) / 4000), force: true, onComplete: () => setTimeout(beginFamily, 120) });
    else { planEl.scrollIntoView(); setTimeout(beginFamily, 200); }
  };
  startFamilyFn = startFamily;
  // for screenshots and checks: jump the story clock (seconds) and hold it there
  window.hilltopFamily = { seek(t) { famT = t; famEnded = false; setFamPaused(true); }, play() { setFamPaused(false); } };
  $('#famStart').addEventListener('click', startFamily);
  $('#famExit').addEventListener('click', endFamily);
  $('#famClose').addEventListener('click', endFamily);
  $$('[data-family]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); startFamily(); }));
  addEventListener('keydown', (e) => {
    if (!familyOn) return;
    if (e.key === 'Escape') endFamily();
    else if (e.key === 'ArrowRight') { e.preventDefault(); $('#famNext').click(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); $('#famPrev').click(); }
    else if (e.key === ' ' && (e.target === document.body || e.target === fPause)) { e.preventDefault(); setFamPaused(!famPaused); }
  });

  /* ---------- one big X in the corner closes whatever is playing ---------- */
  const modeX = $('#modeX');
  const closePhasing = () => { stopPlay(); ph3.classList.remove('is-open'); planEl.classList.remove('is-phasing'); if (PH.v < 3) pickPhase(3, true); };
  // the mode on top, the label the X reads, and how to close it
  const topMode = () =>
    familyOn ? ['Close the family day story', endFamily]
    : walking ? ['Close walk mode', endWalk]
    : touring ? ['Close the guided tour', endTour]
    : splitOn ? ['Close Then & now', () => toggleSplit(false)]
    : planEl.classList.contains('is-phasing') ? ['Close the phasing timeline', closePhasing]
    : eventName ? [`Close ${EV_NAME[eventName]}`, () => setEvent('')]
    : null;
  let xOn = false;
  const syncX = () => {
    const m = topMode(), on = !!m;
    if (m) { modeX.setAttribute('aria-label', m[0]); modeX.title = m[0] + ' (Esc)'; }
    if (on === xOn) return;
    xOn = on; planEl.classList.toggle('has-x', on);
    if (on) { modeX.hidden = false; requestAnimationFrame(() => modeX.classList.add('is-on')); }
    else { modeX.classList.remove('is-on'); setTimeout(() => { if (!xOn) modeX.hidden = true; }, 350); }
  };
  new MutationObserver(syncX).observe(planEl, { attributes: true, attributeFilter: ['class'] });
  modeX.addEventListener('click', (e) => { e.stopPropagation(); const m = topMode(); if (m) m[1](); syncX(); });
  // Esc closes the lighter modes too (the tour, walk and story already listen for it)
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !xOn || touring || walking || familyOn || !evMenu.hidden || !parcelsEl.hidden || root.classList.contains('xbox-open')) return;
    const m = topMode(); if (m) m[1]();
  });
}
$$('[data-tour]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); if (startTour) startTour(); }));

/* ---------- buildings: block and landscape pictures, one per tab, auto-advancing ---------- */
{
  const tabs = $$('.btab'), shots = $$('#buildShow img');
  let k = 0, timer = null;
  const pick = (n) => {
    k = (n + shots.length) % shots.length;
    tabs.forEach((t, i) => { t.classList.toggle('is-active', i === k); t.setAttribute('aria-selected', String(i === k)); });
    shots.forEach((im, i) => im.classList.toggle('is-on', i === k));
  };
  const auto = () => { clearInterval(timer); if (!reduced) timer = setInterval(() => pick(k + 1), 6500); };
  tabs.forEach((t) => t.addEventListener('click', () => { pick(+t.dataset.shot); auto(); }));
  const show = $('#buildShow');
  if (show) { show.addEventListener('mouseenter', () => clearInterval(timer)); show.addEventListener('mouseleave', auto); }
  auto();
}

/* ---------- vision slideshow ---------- */
{
  const show = $('.vshow'), imgs = $$('img', show), dots = $$('.vshow__dots button'), cap = $('#vshowCap');
  let i = 0, timer = null;
  const go = (n) => {
    i = (n + imgs.length) % imgs.length;
    imgs.forEach((im, k) => im.classList.toggle('is-on', k === i));
    dots.forEach((d, k) => { d.classList.toggle('is-on', k === i); d.setAttribute('aria-selected', String(k === i)); });
    cap.textContent = dots[i].dataset.cap;
  };
  const play = () => { if (!timer && !reduced) timer = setInterval(() => go(i + 1), 5500); };
  const pause = () => { clearInterval(timer); timer = null; };
  dots.forEach((d, k) => d.addEventListener('click', () => { pause(); go(k); play(); }));
  ScrollTrigger.create({ trigger: show, start: 'top bottom', end: 'bottom top', onToggle: (s) => (s.isActive ? play() : pause()) });
  if (!reduced) {
    gsap.fromTo(show, { rotationY: 14, rotationX: 6, scale: 0.9 }, { rotationY: 0, rotationX: 0, scale: 1, ease: 'none', scrollTrigger: { trigger: '#visionShow', start: 'top 95%', end: 'top 35%', scrub: 0.4 } });
    const ty = gsap.quickTo(show, 'rotationY', { duration: 0.8, ease: 'power3.out' }), tx = gsap.quickTo(show, 'rotationX', { duration: 0.8, ease: 'power3.out' });
    show.addEventListener('pointermove', (e) => { const r = show.getBoundingClientRect(); ty(((e.clientX - r.left) / r.width - 0.5) * 6); tx(-((e.clientY - r.top) / r.height - 0.5) * 4); });
    show.addEventListener('pointerleave', () => { ty(0); tx(0); });
  }
}

/* ---------- experience hilltop: panorama, gallery, lightbox, optional videos ---------- */
{
  const items = $$('[data-xp]').sort((a, b) => a.dataset.index - b.dataset.index);
  const pano = $('.xp__pano'), box = $('#xbox'), img = $('.xbox__img', box), video = $('.xbox__video', box), sw = $('.xbox__switch', box);
  document.body.appendChild(box);   // above the fixed nav and dock
  const large = (it) => { const im = $('img', it); const m = (im.getAttribute('srcset') || '').match(/(\S+)\s+2400w/); return m && !phone ? m[1] : im.currentSrc || im.src; };

  // the panorama drifts slowly only while it is on screen
  ScrollTrigger.create({ trigger: pano, start: 'top bottom', end: 'bottom top', onToggle: (s) => pano.classList.toggle('is-in', s.isActive) });

  // a video counts only once the file is really there, so nothing broken is ever shown
  const known = {};
  const hasVideo = (url) => {
    if (!url) return Promise.resolve(false);
    if (!(url in known)) known[url] = fetch(url, { method: 'HEAD' }).then((r) => r.ok && /video/.test(r.headers.get('content-type') || 'video')).catch(() => false);
    return known[url];
  };
  // each picture shows its video button only when its clip exists
  ScrollTrigger.create({ trigger: '#experience', start: 'top 200%', once: true, onEnter: () => items.forEach((it) => {
    const btn = $('[data-xp-video]', it); if (btn) hasVideo(it.dataset.video).then((ok) => { btn.hidden = !ok; });
  }) });

  let cur = 0, mode = 'image', lastFocus = null, token = 0;
  const setMode = (m) => {
    mode = m;
    $$('button', sw).forEach((b) => b.classList.toggle('is-on', b.dataset.mode === m));
    const v = m === 'video';
    img.hidden = v; video.hidden = !v;
    if (v) { const src = clip(items[cur].dataset.video); if (video.getAttribute('src') !== src) video.src = src; video.play().catch(() => {}); }
    else video.pause();
  };
  const show = (i, m = 'image') => {
    cur = (i + items.length) % items.length;
    const it = items[cur], t = ++token;
    img.classList.add('is-loading');
    const pre = new Image(); pre.onload = pre.onerror = () => { if (t === token) { img.src = pre.src; img.alt = $('img', it).alt; img.classList.remove('is-loading'); } }; pre.src = large(it);
    $('.xbox__num', box).textContent = String(cur + 1).padStart(2, '0');
    $('.xbox__title', box).textContent = it.dataset.title;
    $('.xbox__desc', box).textContent = it.dataset.text;
    $('.xbox__count', box).textContent = `${cur + 1} / ${items.length}`;
    video.pause(); video.removeAttribute('src'); video.load();
    sw.hidden = true; setMode('image');
    hasVideo(it.dataset.video).then((ok) => { if (t !== token) return; sw.hidden = !ok; if (ok && m === 'video') setMode('video'); });
  };
  const open = (i, m) => {
    lastFocus = document.activeElement;
    box.hidden = false; root.classList.add('xbox-open'); if (lenis) lenis.stop();
    requestAnimationFrame(() => box.classList.add('is-open'));
    show(i, m); $('.xbox__close', box).focus();
  };
  const close = () => {
    box.classList.remove('is-open'); video.pause(); root.classList.remove('xbox-open'); if (lenis) lenis.start();
    setTimeout(() => { box.hidden = true; }, 300);
    if (lastFocus) lastFocus.focus();
  };
  items.forEach((it, i) => $('.xp__open', it).addEventListener('click', () => open(i)));
  $('[data-xp-expand]', pano).addEventListener('click', () => open(0));
  items.forEach((it, i) => { const btn = $('[data-xp-video]', it); if (btn) btn.addEventListener('click', () => open(i, 'video')); });
  $('.xbox__prev', box).addEventListener('click', () => show(cur - 1));
  $('.xbox__next', box).addEventListener('click', () => show(cur + 1));
  $('.xbox__close', box).addEventListener('click', close);
  $$('button', sw).forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  box.addEventListener('click', (e) => { if (e.target === box || e.target.classList.contains('xbox__media')) close(); });
  addEventListener('keydown', (e) => {
    if (box.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') show(cur - 1);
    else if (e.key === 'ArrowRight') show(cur + 1);
    else if (e.key === 'Tab') {   // keep focus inside the viewer
      const f = $$('button:not([hidden]), video:not([hidden])', box).filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  let sx = null;
  $('.xbox__media', box).addEventListener('pointerdown', (e) => { if (mode === 'image') sx = e.clientX; });
  $('.xbox__media', box).addEventListener('pointerup', (e) => { if (sx === null) return; const d = e.clientX - sx; sx = null; if (Math.abs(d) > 50) show(cur + (d < 0 ? 1 : -1)); });

  // "See it on the 3D master plan": scroll to the plan, then select that area
  $$('[data-plan-zone]').forEach((a) => a.addEventListener('click', () => {
    const z = a.dataset.planZone;
    setTimeout(() => { const b = $(`.zone[data-zone="${z}"]`); if (b) b.click(); }, lenis ? 1700 : 300);
  }));
}

/* ---------- creeks ---------- */
{
  // the riverwalk rendering tips up off the page like a model board, then lies flat
  const hero = $('#creeksHero'), frame = $('.creeks__frame'), glare = $('.creeks__glare');
  if (!reduced) {
    gsap.fromTo(frame, { rotationX: 34, scale: 0.82, y: 50 }, { rotationX: 0, scale: 1, y: 0, ease: 'none', scrollTrigger: { trigger: hero, start: 'top 98%', end: 'top 22%', scrub: 0.4 } });
    gsap.fromTo($('img', frame), { yPercent: -3 }, { yPercent: 3, ease: 'none', scrollTrigger: { trigger: hero, start: 'top bottom', end: 'bottom top', scrub: true } });
    const tiltY = gsap.quickTo(frame, 'rotationY', { duration: 0.8, ease: 'power3.out' });
    hero.addEventListener('pointermove', (e) => {
      const r = frame.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      tiltY((x - 0.5) * 7);
      glare.style.setProperty('--gx', `${x * 100}%`); glare.style.setProperty('--gy', `${y * 100}%`);
    });
    hero.addEventListener('pointerleave', () => tiltY(0));
  }

  // water / dry: tabs swap the photo and the 3D study
  let creek = null, creekOn = false, creekMode = 'water';
  const ctabs = $$('.ctab'), photos = $$('[data-creek-photo]'), stormBtn = $('#creekStorm');
  const pickCreek = (m) => {
    creekMode = m;
    ctabs.forEach((t) => { const a = t.dataset.creek === m; t.classList.toggle('is-active', a); t.setAttribute('aria-selected', String(a)); });
    photos.forEach((p) => p.classList.toggle('is-on', p.dataset.creekPhoto === m));
    stormBtn.hidden = !(creek && m === 'dry');
    if (creek) creek.setMode(m);
  };
  ctabs.forEach((t) => t.addEventListener('click', () => pickCreek(t.dataset.creek)));
  stormBtn.addEventListener('click', () => {
    if (!creek) return;
    creek.storm(); stormBtn.disabled = true; stormBtn.textContent = 'Raining…';
    setTimeout(() => { stormBtn.disabled = false; stormBtn.textContent = 'Simulate a storm'; }, 7000);
  });
  if (scene) {
    ScrollTrigger.create({ trigger: '.creeks__stage', start: 'top 130%', end: 'bottom -30%', onToggle: (s) => {
      creekOn = s.isActive;
      if (creekOn && !creek) {
        try { creek = createCreek($('#creekModel')); creek.setMode(creekMode); pickCreek(creekMode); addEventListener('resize', () => creek.resize()); }
        catch (e) { creek = null; $('.creeks__stage').style.display = 'none'; }
      }
    } });
    gsap.ticker.add(() => { if (creekOn && creek) creek.frame(); });
  }

  // gallery: a cover flow you can drag, click or step through
  const stageEl = $('#cflowStage'), cards = $$('.cflow__card', stageEl), n = cards.length;
  let cur = 0, auto = null;
  $('#cflowAll').textContent = String(n).padStart(2, '0');
  const layout = () => {
    cards.forEach((c, i) => {
      let o = i - cur; if (o > n / 2) o -= n; if (o < -n / 2) o += n;
      const a = Math.abs(o), dir = Math.sign(o);
      c.style.transform = `translateX(${o * 64}%) translateZ(${-a * 280}px) rotateY(${-dir * Math.min(a, 1) * 36}deg)`;
      c.style.opacity = a > 2 ? 0 : a > 1 ? 0.55 : 1;
      c.style.zIndex = String(10 - a);
      c.style.filter = a ? `brightness(${1 - Math.min(a, 2) * 0.22})` : 'none';
      c.classList.toggle('is-active', !o); c.setAttribute('aria-hidden', String(!!o));
    });
    $('#cflowNow').textContent = String(cur + 1).padStart(2, '0');
  };
  const go = (i) => { cur = (i + n) % n; layout(); };
  const stop = () => { if (auto) { clearInterval(auto); auto = null; } };
  $('#cflowPrev').addEventListener('click', () => { stop(); go(cur - 1); });
  $('#cflowNext').addEventListener('click', () => { stop(); go(cur + 1); });
  stageEl.tabIndex = 0;
  stageEl.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') { stop(); go(cur - 1); } if (e.key === 'ArrowRight') { stop(); go(cur + 1); } });
  let sx = null, moved = 0;
  stageEl.addEventListener('pointerdown', (e) => { sx = e.clientX; moved = 0; stageEl.classList.add('is-dragging'); });
  addEventListener('pointermove', (e) => { if (sx !== null) moved = e.clientX - sx; });
  addEventListener('pointerup', (e) => {
    if (sx === null) return;
    stageEl.classList.remove('is-dragging'); sx = null; stop();
    if (moved < -40) go(cur + 1);
    else if (moved > 40) go(cur - 1);
    else { const card = e.target.closest && e.target.closest('.cflow__card'); const i = cards.indexOf(card); if (i >= 0 && i !== cur) go(i); }
  });
  layout();
  if (!reduced) ScrollTrigger.create({ trigger: stageEl, start: 'top 80%', end: 'bottom 10%', onToggle: (s) => {
    if (s.isActive && auto === null && !stageEl.dataset.touched) auto = setInterval(() => go(cur + 1), 4200);
    else if (!s.isActive) stop();
  } });
  ['pointerdown', 'keydown'].forEach((ev) => stageEl.addEventListener(ev, () => { stageEl.dataset.touched = '1'; }));
  [$('#cflowPrev'), $('#cflowNext')].forEach((b) => b.addEventListener('click', () => { stageEl.dataset.touched = '1'; }));
}

/* ---------- film ---------- */
const video = $('#filmVideo');
// nothing is fetched until the film is two screens away; phones get the light poster and clip
ScrollTrigger.create({ trigger: '#film', start: 'top 300%', once: true,
  onEnter: () => { video.poster = phone ? video.dataset.poster.replace('.webp', '-sm.webp') : video.dataset.poster; } });
ScrollTrigger.create({ trigger: '#film', start: 'top 90%', end: 'bottom 10%',
  onToggle: (s) => {
    if (s.isActive && !reduced) { if (!video.getAttribute('src')) video.src = phone ? clip(video.dataset.src) : heroClip(); video.preload = 'auto'; video.play().catch(() => {}); }
    else video.pause();
  } });
if (!reduced) gsap.fromTo(video, { yPercent: -4 }, { yPercent: 4, ease: 'none', scrollTrigger: { trigger: '#film', start: 'top bottom', end: 'bottom top', scrub: true } });

/* ---------- form ---------- */
const form = $('#deckForm'), status = $('#formStatus');
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = new FormData(form);
  const bad = [];
  ['name', 'email'].forEach((n) => { const el = form.elements[n]; const ok = el.value.trim() && (n !== 'email' || /^\S+@\S+\.\S+$/.test(el.value)); el.classList.toggle('is-bad', !ok); if (!ok) bad.push(el); });
  if (bad.length) { status.textContent = 'Please add your name and a valid email.'; bad[0].focus(); return; }
  if (!form.elements.accredited.checked) { status.textContent = 'Please confirm accredited investor status to continue.'; return; }
  const body = [`Name: ${f.get('name')}`, `Email: ${f.get('email')}`, f.get('firm') && `Firm: ${f.get('firm')}`, '', f.get('message') || 'Please send the Hilltop District investment deck.', '', 'I confirm I am an accredited investor as defined by Rule 501 of Regulation D, and I understand my status must be verified before I receive any materials.'].filter((l) => l !== false && l !== null && l !== undefined).join('\n');
  const mailto = `mailto:invest@hilltopdistrict.com?subject=${encodeURIComponent('Hilltop District — investment deck request')}&body=${encodeURIComponent(body)}`;
  const btn = form.querySelector('button[type="submit"]');
  btn.disabled = true; status.textContent = 'Sending your request…';
  // Delivers the request to invest@hilltopdistrict.com through FormSubmit (no server needed).
  fetch('https://formsubmit.co/ajax/invest@hilltopdistrict.com', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ _subject: 'Hilltop District — investment deck request', _template: 'table', _replyto: f.get('email'),
      name: f.get('name'), email: f.get('email'), firm: f.get('firm') || '—', message: f.get('message') || 'Please send the Hilltop District investment deck.',
      accredited_investor: 'Self-certified (Rule 501, Regulation D). Verification required before sending materials' }),
  }).then((r) => r.json().then((d) => ({ ok: r.ok && String(d.success) === 'true' }))).then((res) => {
    if (!res.ok) throw new Error('not sent');
    form.reset(); status.textContent = 'Thank you. Your request has been sent to invest@hilltopdistrict.com.';
  }).catch(() => {
    status.textContent = 'We could not send it automatically. Your email app will open with the request ready to send.';
    location.href = mailto;
  }).finally(() => { btn.disabled = false; });
});

$('#year').textContent = new Date().getFullYear();
ScrollTrigger.sort();
addEventListener('load', () => { ScrollTrigger.sort(); ScrollTrigger.refresh(); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { ScrollTrigger.sort(); ScrollTrigger.refresh(); });

/* ---------- premium polish: scroll progress, photo depth, ambient sound ---------- */
import { initPolish } from './polish.js';
initPolish({ reduced });

/* ---------- investor and leasing corner ---------- */
wireLeadForm($('#askForm'), {
  subject: (d) => `Hilltop District — inquiry: ${d.interest || 'general'}`,
  okText: 'Thank you. Your inquiry has been sent to the Hilltop District team.',
});
// arriving at /#walk drops straight into the Main Street walk
if (location.hash === '#walk' && startWalkFn) addEventListener('load', () => setTimeout(startWalkFn, 1600));
// and /#familyday into the family day story
if (location.hash === '#familyday' && startFamilyFn) addEventListener('load', () => setTimeout(startFamilyFn, 1600));
