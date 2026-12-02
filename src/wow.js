// Home page "wow" layer:
//  1. a scroll-driven dive from the clouds down onto the district (driven by the journey timeline in main.js)
//  2. a live sky that matches the real time of day in Menifee (sun position computed in the browser)
//  3. a stats band whose figures roll up like an odometer, with gold line icons that draw themselves
//  4. the "Life at Hilltop" reel: a strip of the cinematic clips that play on hover
//  5. headlines whose words fill with gold light as they scroll into view
//  6. a soft cursor glow and magnetic buttons (fine pointers only, never with reduced motion)
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { clip } from './media.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const MENIFEE = { lat: 33.6971, lon: -117.1851, tz: 'America/Los_Angeles' };

export function initWow({ reduced, useCine, lenis }) {
  const sky = liveSky(reduced);
  odometers(reduced);
  reel(reduced, lenis);
  goldHeadlines(reduced);
  if (!reduced) cursorLuxury();
  if (reduced || !useCine || !$('#dive')) return null;
  return dive(sky);
}

/* ---------- 1. the dive ---------- */
function dive(sky) {
  const cam = $('#diveCam'), layers = $$('.dive__layer'), clouds = { l: $('#cloudL'), r: $('#cloudR'), t: $('#cloudT') };
  drawClouds(clouds);
  addEventListener('resize', () => drawClouds(clouds));
  let span = 0.12;
  // clouds drift in from the edges as the camera drops through them, then split apart and rush past
  const bank = (el, side, k) => {
    const inK = clamp(k / 0.4), outK = clamp((k - 0.4) / 0.6);
    const x = side * (-38 * (1 - inK) - 70 * outK * outK);
    el.style.transform = `translate3d(${x}vw, ${(outK * 6).toFixed(2)}vh, 0) scale(${(1 + inK * 0.25 + outK * 1.6).toFixed(3)})`;
    el.style.opacity = (Math.sin(Math.PI * clamp(k / 0.95)) * 0.95).toFixed(3);
  };
  const set = {
    cam: (v) => { cam.style.transform = `scale(${v.toFixed(4)})`; },
    l: (k) => bank(clouds.l, 1, k),
    r: (k) => bank(clouds.r, -1, k),
    t: (k) => { const o = Math.sin(Math.PI * clamp((k - 0.1) / 0.8)); clouds.t.style.transform = `translate3d(0, ${(-k * 30).toFixed(2)}vh, 0) scale(${(1 + k * 1.3).toFixed(3)})`; clouds.t.style.opacity = (o * 0.8).toFixed(3); },
  };
  // headline layers: each one rises in, holds, then lifts away as the camera passes it
  const windows = [[0.26, 0.54], [0.5, 0.78], [0.74, 1.02]];
  return {
    setDiveSpan(v) { span = v || span; },
    dive(progress) {
      const k = clamp(progress / span);
      const e = k * k * (3 - 2 * k);
      set.cam(1 + e * 1.15);
      set.l(e); set.r(e); set.t(e);
      layers.forEach((el, i) => {
        const [a, b] = windows[i], m = (a + b) / 2, h = (b - a) / 2;
        const local = (k - m) / h;            // -1 .. 1 across its window
        const o = clamp(1 - Math.abs(local) ** 3 * 1.0);
        el.style.opacity = k <= 0 ? '0' : o.toFixed(3);
        el.style.transform = `translate3d(-50%, calc(-50% + ${(-local * 7).toFixed(2)}vh), 0) scale(${(1 + local * 0.06).toFixed(3)})`;
      });
      if (sky) sky.dim(e);
    },
  };
}

// soft cumulus banks, painted once onto canvases from hundreds of blurred puffs
function drawClouds({ l, r, t }) {
  const paint = (cv, w, h, puffs, seed) => {
    const dpr = Math.min(1.5, devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    let s = seed;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (const p of puffs(rnd, w, h)) {
      const grd = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      grd.addColorStop(0, `rgba(255,255,255,${p.a})`);
      grd.addColorStop(0.55, `rgba(250,248,244,${p.a * 0.55})`);
      grd.addColorStop(1, 'rgba(245,242,236,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
    }
  };
  const W = innerWidth, H = innerHeight;
  const bank = (side) => (rnd, w, h) => {
    const out = [];
    for (let i = 0; i < 150; i++) {
      const y = h * (0.05 + rnd() * 0.9);
      const edge = w * (0.15 + 0.55 * Math.pow(rnd(), 1.6)) * (0.6 + 0.4 * Math.sin((y / h) * Math.PI));
      const x = side === 'l' ? rnd() * edge : w - rnd() * edge;
      out.push({ x, y, r: 50 + rnd() * 190, a: 0.14 + rnd() * 0.26 });
    }
    return out;
  };
  paint(l, W * 0.62, H, bank('l'), 17);
  paint(r, W * 0.62, H, bank('r'), 91);
  paint(t, W, H * 0.5, (rnd, w, h) => Array.from({ length: 120 }, () => ({ x: rnd() * w, y: h * Math.pow(rnd(), 1.8) * 0.8, r: 60 + rnd() * 170, a: 0.1 + rnd() * 0.2 })), 43);
}

/* ---------- 2. the live sky ---------- */
// sun elevation in degrees (low-precision solar position, good to a fraction of a degree)
export function sunElevation(date, lat, lon) {
  const rad = Math.PI / 180, d = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / 864e5;
  const g = (357.529 + 0.98560028 * d) * rad, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = ((18.697374558 + 24.06570982441908 * d) % 24 + 24) % 24;
  const ha = (gmst * 15 + lon) * rad - ra;
  return Math.asin(Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(ha)) / rad;
}
const MOODS = {
  dawn:   { label: 'Sunrise over Menifee', orb: 'sun' },
  day:    { label: 'Daylight in Menifee', orb: 'sun' },
  golden: { label: 'Golden hour in Menifee', orb: 'sun' },
  dusk:   { label: 'Dusk in Menifee', orb: 'moon' },
  night:  { label: 'Night in Menifee', orb: 'moon' },
};
const ORDER = ['dawn', 'day', 'golden', 'dusk', 'night'];
export function moodFor(date) {
  const el = sunElevation(date, MENIFEE.lat, MENIFEE.lon);
  const rising = sunElevation(new Date(date.getTime() + 6e5), MENIFEE.lat, MENIFEE.lon) > el;
  if (el < -7) return 'night';
  if (el < 1.5) return rising ? 'dawn' : 'dusk';
  if (el < 11) return rising ? 'dawn' : 'golden';
  return 'day';
}

// The time-lapse runs a continuous clock: daylight hours pass at about one hour every
// 0.9 seconds, the night at about three hours a second, so a full day takes ~18 seconds.
// Each look (tints, photo grading, lights, stars, cloud colour) is keyed to the hour and
// blended smoothly between keys, so the light shifts minute by minute with no holds.
const LAPSE_KEYS = [
  // hour, tints [dawn, day, golden, dusk, night], photo [brightness, saturate, contrast, hue], lights, stars, clouds [brightness, sepia, hue, opacity], cloud shadows
  [0,    [0, 0, 0, 0, 1],      [0.58, 0.75, 1.15, -14], 1,    1,   [0.36, 0.2, 190, 0.45], 0],
  [4.6,  [0, 0, 0, 0, 1],      [0.58, 0.75, 1.15, -14], 1,    1,   [0.36, 0.2, 190, 0.45], 0],
  [5.6,  [0.25, 0, 0, 0.8, 0.35], [0.68, 0.85, 1.1, -10], 0.65, 0.45, [0.6, 0.35, 230, 0.6], 0],
  [6.6,  [1, 0, 0, 0, 0],      [1.02, 1.02, 1, -6],     0.08, 0,   [1, 0.4, -25, 0.8], 0.05],
  [8.2,  [0.2, 0.8, 0, 0, 0],  [1.05, 1.04, 1.01, 2],   0,    0,   [1.05, 0.08, 0, 0.82], 0.16],
  [10,   [0, 1, 0, 0, 0],      [1.06, 1.05, 1.02, 4],   0,    0,   [1.08, 0, 0, 0.85], 0.2],
  [15,   [0, 1, 0, 0, 0],      [1.06, 1.05, 1.02, 4],   0,    0,   [1.08, 0, 0, 0.85], 0.2],
  [17,   [0, 0.1, 1, 0, 0],    [1, 1.08, 1.03, 0],      0,    0,   [1, 0.45, 0, 0.85], 0.14],
  [18.4, [0, 0, 0.6, 0.55, 0], [0.82, 1, 1.04, -4],     0.3,  0.08, [0.85, 0.4, -20, 0.8], 0.04],
  [19.5, [0, 0, 0, 1, 0],      [0.62, 0.9, 1.06, -8],   0.7,  0.5, [0.6, 0.3, 210, 0.7], 0],
  [21,   [0, 0, 0, 0.2, 0.9],  [0.58, 0.78, 1.13, -13], 0.95, 0.9, [0.42, 0.22, 195, 0.5], 0],
  [24,   [0, 0, 0, 0, 1],      [0.58, 0.75, 1.15, -14], 1,    1,   [0.36, 0.2, 190, 0.45], 0],
];
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => lerp(v, b[i], t)) : lerp(a, b, t));
function lapseLook(h) {
  let i = 0;
  while (i < LAPSE_KEYS.length - 2 && h >= LAPSE_KEYS[i + 1][0]) i++;
  const A = LAPSE_KEYS[i], B = LAPSE_KEYS[i + 1];
  let t = clamp((h - A[0]) / (B[0] - A[0]));
  t = t * t * (3 - 2 * t);
  return { tints: mix(A[1], B[1], t), photo: mix(A[2], B[2], t), lights: mix(A[3], B[3], t), stars: mix(A[4], B[4], t), clouds: mix(A[5], B[5], t), shadows: mix(A[6], B[6], t) };
}
const moodAtHour = (h) => (h < 5.2 || h >= 20.6 ? 'night' : h < 8 ? 'dawn' : h < 16.2 ? 'day' : h < 18.8 ? 'golden' : 'dusk');
// hours advanced per second of real time: brisk through the day, quicker through the night
const lapseRate = (h) => (h >= 5 && h < 21 ? 1.1 : 3);
const LAPSE_START = 5.4;
const clockTxt = (h) => {
  const m = Math.floor((h % 24) * 6) * 10, hr = Math.floor(m / 60) % 24, mm = m % 60;
  return `${hr % 12 || 12}:${String(mm).padStart(2, '0')} ${hr < 12 ? 'AM' : 'PM'}`;
};

function liveSky(reduced) {
  const diveEl = $('#dive'), chip = $('#skyChip');
  const forced = new URLSearchParams(location.search).get('sky');
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: MENIFEE.tz, hour: 'numeric', minute: '2-digit' });
  // manual: a mood forced from the URL; otherwise the hero plays a time-lapse (a whole day,
  // hour by hour, with clouds racing over) until the visitor clicks the chip for the live sky
  const manual = ORDER.includes(forced) ? forced : null;
  let lapse = !manual && !reduced && !!diveEl;
  let hour = LAPSE_START;
  const stars = $('#diveStars'), lights = $('#diveLights');
  const img = diveEl && $('.dive__img', diveEl), tints = diveEl ? $$('.dive__tint', diveEl) : [];
  const cloudCvs = diveEl ? $$('.dive__sky', diveEl) : [], shadowCv = diveEl && $('.dive__shadow', diveEl);
  let mood = null, painted = false;
  const paintNight = () => { paintStars(stars, 1); paintLights(lights); painted = true; };

  const label = (m) => MOODS[m].label.replace(' in Menifee', '').replace(' over Menifee', '');
  const apply = () => {
    const now = new Date();
    const m = manual || (lapse ? moodAtHour(hour) : moodFor(now));
    if (chip) {
      $('#skyLabel', chip).textContent = manual ? label(m) + ' · preview' : lapse ? `Time-lapse · ${clockTxt(hour)} · ${label(m)}` : 'Live · ' + MOODS[m].label;
      $('#skyTime', chip).textContent = manual ? 'Fixed by the page link' : lapse ? 'Click for the live Menifee sky' : `${fmt.format(now)} local time · click for time-lapse`;
      chip.dataset.orb = MOODS[m].orb;
      chip.dataset.sky = m;
      chip.classList.toggle('is-lapse', lapse);
    }
    if (diveEl) diveEl.classList.toggle('is-lapse', lapse);
    if (m === mood) return;
    mood = m;
    if (diveEl) diveEl.dataset.sky = m;
    document.documentElement.dataset.sky = m;
    if (!lapse && (m === 'night' || m === 'dusk')) { paintStars(stars, m === 'night' ? 1 : 0.45); paintLights(lights); }
  };

  // in the time-lapse every layer is driven frame by frame; outside it, the CSS moods take over again
  const drive = (h) => {
    const L = lapseLook(h);
    tints.forEach((el, i) => { el.style.opacity = L.tints[i].toFixed(3); });
    const [b, sa, c, hu] = L.photo;
    if (img) img.style.filter = `brightness(${b.toFixed(3)}) saturate(${sa.toFixed(3)}) contrast(${c.toFixed(3)}) hue-rotate(${hu.toFixed(1)}deg)`;
    if (lights) lights.style.opacity = L.lights.toFixed(3);
    if (stars) stars.style.opacity = L.stars.toFixed(3);
    const [cb, cs, ch, co] = L.clouds;
    cloudCvs.forEach((el) => { el.style.filter = `brightness(${cb.toFixed(3)}) sepia(${cs.toFixed(3)}) hue-rotate(${ch.toFixed(1)}deg)`; el.style.opacity = co.toFixed(3); });
    if (shadowCv) shadowCv.style.opacity = L.shadows.toFixed(3);
  };
  const release = () => {
    tints.forEach((el) => { el.style.opacity = ''; });
    [img, lights, stars, shadowCv, ...cloudCvs].forEach((el) => { if (el) { el.style.filter = ''; el.style.opacity = ''; } });
    mood = null;
  };

  // drifting clouds: two banks at different heights and speeds, plus their shadows on the ground
  const sky = diveEl ? cloudSky(cloudCvs, shadowCv) : null;
  let last = performance.now(), lastChip = 0;
  const tick = (t) => {
    requestAnimationFrame(tick);
    const dt = Math.min(0.25, (t - last) / 1000); last = t;
    if (document.hidden || scrollY > innerHeight * 1.2) return;
    if (sky && !reduced) sky.move(dt, lapse ? 1 : 0.12);
    if (!lapse) return;
    hour = (hour + dt * lapseRate(hour)) % 24;
    if (!painted) paintNight();
    drive(hour);
    if (t - lastChip > 120) { lastChip = t; apply(); }
  };

  apply();
  if (lapse) { paintNight(); drive(hour); }
  if (diveEl) requestAnimationFrame(tick);
  setInterval(() => { if (!lapse) apply(); }, 60000);
  if (chip && diveEl) {
    chip.hidden = false;
    chip.addEventListener('click', () => {
      if (manual) return;
      lapse = !lapse;
      if (lapse) { hour = LAPSE_START; drive(hour); } else release();
      apply();
    });
  }
  addEventListener('resize', () => {
    sky?.paint();
    if (lapse || mood === 'night' || mood === 'dusk') { paintStars(stars, lapse || mood === 'night' ? 1 : 0.45); paintLights(lights); }
  });
  return {
    dim(k) { if (diveEl) diveEl.style.setProperty('--dive', k.toFixed(3)); },
  };
}

// Cloud banks for the sky band. Each canvas holds a strip twice the screen width whose two
// halves match, so sliding it by half its width loops seamlessly.
function cloudSky(cvs, shadow) {
  const banks = cvs.map((cv, i) => ({ cv, x: 0, speed: i === 0 ? 0.045 : 0.075, seed: i === 0 ? 311 : 577, far: i === 0 }));
  const sh = shadow ? { cv: shadow, x: 0, speed: 0.1, seed: 913 } : null;
  const strip = (cv, seed, w, h, count, puff) => {
    const dpr = Math.min(1.5, devicePixelRatio || 1);
    cv.width = Math.round(w * 2 * dpr); cv.height = Math.round(h * dpr);
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w * 2, h);
    let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let c = 0; c < count; c++) {
      // one cloud = a cluster of soft puffs; drawn twice, a screen width apart, so the strip tiles
      const cx = rnd() * w, cy = h * (0.2 + rnd() * 0.45), size = 0.6 + rnd() * 0.8, n = 34 + Math.floor(rnd() * 24);
      // draw from the bottom of the cloud up, so the bright tops sit over the shaded base
      const puffs = Array.from({ length: n }, () => puff(rnd, cx, cy, size)).sort((a, b) => b.y - a.y);
      for (const p of puffs) {
        for (const off of [-w, 0, w, 2 * w]) {
          const x = p.x + off;
          const grd = g.createRadialGradient(x, p.y, 0, x, p.y, p.r);
          grd.addColorStop(0, `rgba(${p.c},${p.a})`); grd.addColorStop(0.5, `rgba(${p.c},${p.a * 0.9})`); grd.addColorStop(0.82, `rgba(${p.c},${p.a * 0.3})`); grd.addColorStop(1, `rgba(${p.c},0)`);
          g.fillStyle = grd; g.beginPath(); g.arc(x, p.y, p.r, 0, Math.PI * 2); g.fill();
        }
      }
    }
  };
  const paint = () => {
    const W = innerWidth, H = innerHeight;
    banks.forEach((b) => {
      const scale = b.far ? 0.7 : 1;
      strip(b.cv, b.seed, W, H * 0.32, b.far ? 7 : 5, (rnd, cx, cy, size) => {
        // the lower puffs of each cloud are a little grey, the tops bright, which gives them body
        const dx = (rnd() - 0.5) * 2, dy = (rnd() - 0.5) * 44 * size * scale * (1 - Math.abs(dx) * 0.45);
        const lower = dy > 0;
        return {
          x: cx + dx * 110 * size * scale,
          y: cy + dy,
          r: (14 + rnd() * 26) * size * scale * (1.15 - Math.abs(dx) * 0.4),
          a: lower ? 0.55 + rnd() * 0.2 : 0.78 + rnd() * 0.2,
          c: lower ? '206,211,222' : rnd() < 0.6 ? '255,255,255' : '250,247,240',
        };
      });
    });
    if (sh) strip(sh.cv, sh.seed, W, H, 6, (rnd, cx, cy, size) => ({
      x: cx + (rnd() - 0.5) * 380 * size, y: H * 0.35 + cy * 1.3 + (rnd() - 0.5) * 90 * size,
      r: (90 + rnd() * 120) * size, a: 0.35 + rnd() * 0.25, c: '20,24,34',
    }));
  };
  paint();
  const all = sh ? [...banks, sh] : banks;
  return {
    paint,
    // speed is a share of the screen width per second, scaled by the time-lapse
    move(dt, k) {
      const W = innerWidth;
      all.forEach((b) => {
        b.x = (b.x + b.speed * k * dt * W) % W;
        b.cv.style.transform = `translate3d(${(-W + b.x).toFixed(1)}px, 0, 0)`;
      });
    },
  };
}

function paintStars(cv, density) {
  if (!cv) return;
  const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const n = Math.round((W * H) / 2600 * density);
  for (let i = 0; i < n; i++) {
    const x = rnd() * W, y = Math.pow(rnd(), 1.4) * H * 0.4, r = rnd() < 0.05 ? 1 + rnd() * 0.6 : 0.3 + rnd() * 0.6;
    g.fillStyle = `rgba(${235 + rnd() * 20},${232 + rnd() * 20},255,${0.35 + rnd() * 0.6})`;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    if (r > 1.2) { g.fillStyle = 'rgba(220,230,255,.07)'; g.beginPath(); g.arc(x, y, r * 2.5, 0, Math.PI * 2); g.fill(); }
  }
}

// warm windows and street lamps scattered over the built area of the photograph
function paintLights(cv) {
  if (!cv) return;
  const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  let s = 29; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) {
    const y = H * (0.4 + Math.pow(rnd(), 0.8) * 0.58), x = rnd() * W;
    const r = 0.6 + rnd() * 1.3, warm = rnd();
    const c = warm < 0.7 ? '255,196,120' : warm < 0.9 ? '255,226,170' : '255,240,220';
    const grd = g.createRadialGradient(x, y, 0, x, y, r * 5);
    grd.addColorStop(0, `rgba(${c},${0.75 + rnd() * 0.25})`); grd.addColorStop(0.2, `rgba(${c},.4)`); grd.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r * 5, 0, Math.PI * 2); g.fill();
  }
}

/* ---------- 3. odometer counters ---------- */
function odometers(reduced) {
  const els = $$('.odo');
  const icons = $$('.band__icon');
  icons.forEach((svg) => $$('path, rect, circle', svg).forEach((p) => p.setAttribute('pathLength', '1')));
  if (reduced) { $('.band')?.classList.add('is-in'); return; }
  els.forEach((el) => {
    const final = el.textContent.trim();
    el.setAttribute('aria-label', final);
    el.innerHTML = '';
    let digitIndex = 0;
    for (const ch of final) {
      if (/\d/.test(ch)) {
        const col = document.createElement('span'); col.className = 'odo__col'; col.setAttribute('aria-hidden', 'true');
        const strip = document.createElement('span'); strip.className = 'odo__strip';
        // two full turns of the wheel before it settles on the digit
        for (let k = 0; k < 20; k++) { const d = document.createElement('span'); d.textContent = String(k % 10); strip.appendChild(d); }
        const last = document.createElement('span'); last.textContent = ch; strip.appendChild(last);
        const ghost = document.createElement('span'); ghost.className = 'odo__ghost'; ghost.textContent = ch;
        col.append(ghost, strip); el.appendChild(col);
        digitIndex++;
      } else {
        const sp = document.createElement('span'); sp.className = 'odo__sym'; sp.setAttribute('aria-hidden', 'true'); sp.textContent = ch; el.appendChild(sp);
      }
    }
  });
  const band = $('.band');
  if (!band) return;
  ScrollTrigger.create({
    trigger: band, start: 'top 78%', once: true,
    onEnter: () => {
      band.classList.add('is-in');
      $$('.band__stat', band).forEach((stat, si) => {
        const strips = $$('.odo__strip', stat), n = strips.length;
        strips.forEach((st, i) => {
          // each wheel spins through two turns and lands on its digit; left-hand wheels take longer
          gsap.fromTo(st, { yPercent: 0 }, { yPercent: -(100 / 21) * 20, duration: 1.5 + (n - i) * 0.22, delay: si * 0.12, ease: 'power4.out' });
        });
      });
    },
  });
}

/* ---------- 4. the Life at Hilltop reel ---------- */
function reel(reduced, lenis) {
  const track = $('#reelTrack');
  if (!track) return;
  const tiles = $$('.reel__tile', track);
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  // a seamless marquee: the strip is repeated once and slides by exactly one copy
  if (!reduced && fine) {
    tiles.forEach((t) => { const c = t.cloneNode(true); c.setAttribute('aria-hidden', 'true'); c.classList.add('is-clone'); track.appendChild(c); });
    track.classList.add('is-marquee');
  }
  const all = $$('.reel__tile', track);
  const load = (v) => { if (!v.src && v.dataset.src) v.src = clip(v.dataset.src); };
  const play = (t) => { const v = $('video', t); load(v); t.classList.add('is-playing'); v.play().catch(() => {}); };
  const stop = (t) => { const v = $('video', t); t.classList.remove('is-playing'); v.pause(); };
  all.forEach((t) => {
    t.tabIndex = t.classList.contains('is-clone') ? -1 : 0;
    t.setAttribute('role', 'button');
    t.setAttribute('aria-label', `Watch: ${$('.reel__cap b', t).textContent}`);
    $('video', t).addEventListener('playing', () => t.classList.add('has-video'));
    if (fine && !reduced) {
      t.addEventListener('pointerenter', () => play(t));
      t.addEventListener('pointerleave', () => stop(t));
    }
    const openFull = () => {
      const item = $(`[data-xp][data-index="${t.dataset.xpIndex}"]`);
      if (!item) return;
      const vb = $('[data-xp-video]', item);
      (vb && !vb.hidden ? vb : $('.xp__open', item)).click();
    };
    t.addEventListener('click', openFull);
    t.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFull(); } });
    t.addEventListener('focus', () => { if (!reduced) play(t); });
    t.addEventListener('blur', () => stop(t));
  });
  // touch screens: the tile in the middle of the strip plays by itself
  if (!fine && !reduced && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => entries.forEach((en) => (en.intersectionRatio > 0.75 ? play(en.target) : stop(en.target))), { threshold: [0, 0.75, 1] });
    all.forEach((t) => io.observe(t));
  }
  // pause the marquee while the section is off screen
  if (!reduced) ScrollTrigger.create({ trigger: '#life', start: 'top bottom', end: 'bottom top', onToggle: (s) => track.classList.toggle('is-paused', !s.isActive) });
}

/* ---------- 5. gold headline reveal ---------- */
function goldHeadlines(reduced) {
  $$('[data-gold]').forEach((el) => {
    // reuse the words split by data-split, otherwise wrap each word (keeping any <em>)
    let words = $$('.w > span', el);
    if (!words.length) {
      const wrapText = (node) => {
        [...node.childNodes].forEach((n) => {
          if (n.nodeType === 3) {
            const frag = document.createDocumentFragment();
            n.textContent.split(/(\s+)/).forEach((part) => {
              if (!part) return;
              if (/^\s+$/.test(part)) frag.appendChild(document.createTextNode(part));
              else { const s = document.createElement('span'); s.className = 'gw'; s.textContent = part; frag.appendChild(s); }
            });
            n.replaceWith(frag);
          } else if (n.nodeType === 1) wrapText(n);
        });
      };
      wrapText(el);
      words = $$('.gw', el);
    } else words.forEach((w) => w.classList.add('gw'));
    el.classList.add('is-gold');
    if (reduced) { words.forEach((w) => w.style.setProperty('--g', '1')); return; }
    const n = words.length;
    ScrollTrigger.create({
      trigger: el, start: 'top 82%', end: 'bottom 42%', scrub: 0.4,
      onUpdate: (st) => {
        const p = st.progress * (n + 1.2);
        for (let i = 0; i < n; i++) words[i].style.setProperty('--g', clamp(p - i).toFixed(3));
      },
    });
  });
}

/* ---------- 6. cursor glow + magnetic buttons ---------- */
function cursorLuxury() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const glow = $('#glow');
  document.documentElement.classList.add('has-glow');
  let gx = innerWidth / 2, gy = innerHeight / 2, tx = gx, ty = gy, shown = false;
  addEventListener('pointermove', (e) => {
    tx = e.clientX; ty = e.clientY;
    if (!shown) { shown = true; gx = tx; gy = ty; glow.classList.add('is-on'); }
  }, { passive: true });
  document.addEventListener('pointerleave', () => { shown = false; glow.classList.remove('is-on'); });

  const mags = $$('.btn, .skychip, .daynight, .reel__more, .xp__vid');
  const state = new Map();
  mags.forEach((el) => state.set(el, { x: 0, y: 0, tx: 0, ty: 0 }));
  const R = 70;
  gsap.ticker.add(() => {
    gx += (tx - gx) * 0.16; gy += (ty - gy) * 0.16;
    if (glow) glow.style.transform = `translate3d(${gx}px, ${gy}px, 0)`;
    for (const [el, s] of state) {
      if (!el.getClientRects().length) { s.tx = 0; s.ty = 0; }
      else {
        const r = el.getBoundingClientRect();
        if (r.bottom < -R || r.top > innerHeight + R) { s.tx = 0; s.ty = 0; }
        else {
          const cx = r.left + r.width / 2, cy = r.top + r.height / 2, dx = tx - cx, dy = ty - cy;
          const inside = Math.abs(dx) < r.width / 2 + R && Math.abs(dy) < r.height / 2 + R && shown;
          s.tx = inside ? dx * 0.22 : 0; s.ty = inside ? dy * 0.3 : 0;
          s.tx = clamp(s.tx, -12, 12); s.ty = clamp(s.ty, -9, 9);
        }
      }
      s.x += (s.tx - s.x) * 0.18; s.y += (s.ty - s.y) * 0.18;
      if (Math.abs(s.x) < 0.05 && Math.abs(s.y) < 0.05 && s.tx === 0 && s.ty === 0) { if (el.style.translate) el.style.translate = ''; continue; }
      el.style.translate = `${s.x.toFixed(2)}px ${s.y.toFixed(2)}px`;
    }
  });
}
