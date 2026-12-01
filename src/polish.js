// Premium polish: scroll progress, photo depth (parallax), soft frame reveals and an optional
// ambient soundscape. The soundscape is synthesized live with the Web Audio API (breeze, a
// babbling creek, birds by day and crickets at night), so there are no audio files to license
// or download, and it never plays until the visitor turns it on.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export function initPolish({ reduced }) {
  scrollProgress(reduced);
  if (!reduced) photoDepth();
  ambientSound();
}

/* ---------- gold hairline that tracks reading progress ---------- */
function scrollProgress(reduced) {
  const bar = $('#scrollBar');
  if (!bar || reduced) return;
  const wrap = bar.parentElement, journey = $('#journey');
  let raf = 0;
  const update = () => {
    raf = 0;
    const max = document.documentElement.scrollHeight - innerHeight;
    const y = scrollY;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max).toFixed(4) : 0})`;
    // stay out of the way of the opening film
    wrap.classList.toggle('is-on', y > (journey ? journey.offsetHeight * 0.12 : 200));
  };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
  addEventListener('resize', update);
  update();
}

/* ---------- photographs drift inside their frames ---------- */
function photoDepth() {
  const groups = [
    ['.xp__card .xp__open', 9],
    ['.vshow', 7],
    ['.creeks__photo', 8],
    ['.xp__pano .xp__open', 2],
  ];
  for (const [sel, amp] of groups) {
    for (const frame of $$(sel)) {
      const imgs = $$('img', frame);
      if (!imgs.length) continue;
      gsap.fromTo(imgs, { '--depth': `${-amp / 2}%` }, {
        '--depth': `${amp / 2}%`, ease: 'none',
        scrollTrigger: { trigger: frame, start: 'top bottom', end: 'bottom top', scrub: 0.6 },
      });
    }
  }
  // frames open from a soft inset as they arrive
  const unveil = $$('.xp__card .xp__open, .creeks__photo, .square__img');
  unveil.forEach((el) => el.setAttribute('data-unveil', ''));
  ScrollTrigger.batch(unveil, {
    start: 'top 88%', once: true,
    onEnter: (els) => els.forEach((el, i) => setTimeout(() => el.classList.add('is-unveiled'), i * 110)),
  });
}

/* ---------- ambient soundscape ---------- */
function ambientSound() {
  const btn = $('#soundBtn');
  if (!btn) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) { btn.hidden = true; return; }

  let ctx = null, master = null, on = false, layers = null, birdTimer = 0, creekK = 0, creekST = null;

  function noiseBuffer(seconds, brown) {
    const len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch); let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
      }
    }
    return buf;
  }
  function loop(buf) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * buf.duration); return s; }
  function lfo(freq, depth, target, offset = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = freq; g.gain.value = depth; o.connect(g); g.connect(target); o.start(ctx.currentTime + offset);
    return o;
  }

  function build() {
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    const brown = noiseBuffer(6, true), white = noiseBuffer(4, false);

    // breeze: brown noise, low-passed, swelling slowly
    const wind = loop(brown), windLp = ctx.createBiquadFilter(), windG = ctx.createGain();
    windLp.type = 'lowpass'; windLp.frequency.value = 420; windLp.Q.value = 0.4;
    windG.gain.value = 0.32;
    wind.connect(windLp); windLp.connect(windG); windG.connect(master);
    lfo(0.07, 220, windLp.frequency); lfo(0.05, 0.14, windG.gain, 1.7);

    // creek: band-passed white noise in a few voices whose pitch wanders quickly (the babble)
    const creekBus = ctx.createGain(); creekBus.gain.value = 0.06; creekBus.connect(master);
    const voices = [];
    for (let k = 0; k < 3; k++) {
      const src = loop(white), bp = ctx.createBiquadFilter(), g = ctx.createGain(), pan = ctx.createStereoPanner();
      bp.type = 'bandpass'; bp.frequency.value = 900 + k * 700; bp.Q.value = 2.4;
      g.gain.value = 0.5; pan.pan.value = (k - 1) * 0.55;
      src.connect(bp); bp.connect(g); g.connect(pan); pan.connect(creekBus);
      voices.push({ bp, g, base: 900 + k * 700 });
    }
    const babble = setInterval(() => {
      if (!on) return;
      const t = ctx.currentTime;
      for (const v of voices) {
        v.bp.frequency.setTargetAtTime(v.base * (0.7 + Math.random() * 0.75), t, 0.05);
        v.g.gain.setTargetAtTime(0.25 + Math.random() * 0.55, t, 0.06);
      }
    }, 110);
    layers = { creekBus, babble };
  }

  // a short descending-and-rising whistle, sometimes doubled
  function bird() {
    const t = ctx.currentTime + 0.05, f = 2600 + Math.random() * 2200, notes = 1 + Math.floor(Math.random() * 4);
    const pan = ctx.createStereoPanner(); pan.pan.value = Math.random() * 1.6 - 0.8; pan.connect(master);
    for (let n = 0; n < notes; n++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), s = t + n * (0.11 + Math.random() * 0.06), d = 0.06 + Math.random() * 0.08;
      o.type = 'sine';
      o.frequency.setValueAtTime(f * (1 + Math.random() * 0.15), s);
      o.frequency.exponentialRampToValueAtTime(f * (0.62 + Math.random() * 0.5), s + d);
      g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.045, s + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, s + d);
      o.connect(g); g.connect(pan); o.start(s); o.stop(s + d + 0.02);
    }
  }
  // crickets: a high tone pulsed in short trains
  function cricket() {
    const t = ctx.currentTime + 0.05, f = 4300 + Math.random() * 500;
    const pan = ctx.createStereoPanner(); pan.pan.value = Math.random() * 1.4 - 0.7; pan.connect(master);
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; o.connect(g); g.connect(pan);
    g.gain.value = 0.0001;
    const pulses = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < pulses; i++) {
      const s = t + i * 0.045;
      g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.018, s + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.03);
    }
    o.start(t); o.stop(t + pulses * 0.045 + 0.05);
  }
  const isNight = () => !!$('.stage.is-night, .plan.is-night');
  function scheduleLife() {
    clearTimeout(birdTimer);
    if (!on) return;
    const night = isNight();
    if (night) cricket(); else bird();
    birdTimer = setTimeout(scheduleLife, night ? 700 + Math.random() * 1600 : 2400 + Math.random() * 6000);
  }

  // the creek grows louder where the creek is on screen
  function creekMix() {
    if (creekST || !$('#creeks')) return;
    creekST = ScrollTrigger.create({
      trigger: '#creeks', start: 'top bottom', end: 'bottom top',
      onUpdate: (s) => { creekK = Math.sin(Math.PI * s.progress); setCreek(); },
      onToggle: (s) => { if (!s.isActive) { creekK = 0; setCreek(); } },
    });
  }
  function setCreek() { if (layers && on) layers.creekBus.gain.setTargetAtTime(0.06 + creekK * 0.3, ctx.currentTime, 0.4); }

  function setOn(v) {
    on = v;
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? 'Mute ambient sound' : 'Play ambient sound');
    if (on) {
      if (!ctx) build();
      ctx.resume();
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0.85, ctx.currentTime, 0.9);
      creekMix(); setCreek(); scheduleLife();
    } else if (ctx) {
      clearTimeout(birdTimer);
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.35);
      setTimeout(() => { if (!on) ctx.suspend(); }, 1600);
    }
  }
  btn.addEventListener('click', () => setOn(!on));
  // fall quiet when the tab is hidden, and pick back up when it returns
  let resumeOnShow = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && on) { resumeOnShow = true; setOn(false); }
    else if (!document.hidden && resumeOnShow) { resumeOnShow = false; setOn(true); }
  });
}
