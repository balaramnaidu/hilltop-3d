// Home page "wow" layer:
//  1. a scroll-driven dive from the clouds down onto the district (driven by the journey timeline in main.js)
//  2. a live sky that matches the real time of day in Menifee (sun position computed in the browser)
//  3. a stats band whose figures roll up like an odometer, with gold line icons that draw themselves
//  4. the "Life at Hilltop" reel: a strip of the cinematic clips that play on hover
//  5. headlines whose words fill with gold light as they scroll into view
//  6. a soft cursor glow and magnetic buttons (fine pointers only, never with reduced motion)
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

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

function liveSky(reduced) {
  const diveEl = $('#dive'), chip = $('#skyChip');
  const forced = new URLSearchParams(location.search).get('sky');
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: MENIFEE.tz, hour: 'numeric', minute: '2-digit' });
  // manual: a mood forced from the URL; otherwise the hero plays a time-lapse (sunrise, day,
  // golden hour, dusk, night) until the visitor clicks the chip for the live Menifee sky
  const manual = ORDER.includes(forced) ? forced : null;
  let lapse = !manual && !reduced && !!diveEl, lapseAt = 0;
  const stars = $('#diveStars'), lights = $('#diveLights');
  let mood = null;

  const apply = () => {
    const now = new Date();
    const m = manual || (lapse ? ORDER[lapseAt] : moodFor(now));
    const timeTxt = fmt.format(now);
    if (chip) {
      const name = MOODS[m].label.replace(' in Menifee', '').replace(' over Menifee', '');
      $('#skyLabel', chip).textContent = manual ? name + ' · preview' : lapse ? 'Time-lapse · ' + name : 'Live · ' + MOODS[m].label;
      $('#skyTime', chip).textContent = manual ? 'Fixed by the page link' : lapse ? 'Click for the live Menifee sky' : `${timeTxt} local time · click for time-lapse`;
      chip.dataset.orb = MOODS[m].orb;
      chip.dataset.sky = m;
      chip.classList.toggle('is-lapse', lapse);
    }
    if (diveEl) diveEl.classList.toggle('is-lapse', lapse);
    if (m === mood) return;
    mood = m;
    if (diveEl) diveEl.dataset.sky = m;
    document.documentElement.dataset.sky = m;
    if (m === 'night' || m === 'dusk') { paintStars(stars, m === 'night' ? 1 : 0.45); paintLights(lights); }
  };
  apply();
  setInterval(() => { if (!lapse) apply(); }, 60000);
  // advance the time-lapse only while the hero is on screen and the tab is visible
  setInterval(() => {
    if (!lapse || document.hidden || scrollY > innerHeight * 1.2) return;
    lapseAt = (lapseAt + 1) % ORDER.length; apply();
  }, 5200);
  if (chip && diveEl) {
    chip.hidden = false;
    chip.addEventListener('click', () => { if (manual) return; lapse = !lapse; apply(); });
  }
  addEventListener('resize', () => { if (mood === 'night' || mood === 'dusk') { paintStars(stars, mood === 'night' ? 1 : 0.45); paintLights(lights); } });
  return {
    dim(k) { if (diveEl) diveEl.style.setProperty('--dive', k.toFixed(3)); },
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
  const load = (v) => { if (!v.src && v.dataset.src) v.src = v.dataset.src; };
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
