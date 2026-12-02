// Videos page: one big player, a list of five films, and "play all".
// Embeds use youtube-nocookie and only load when someone presses play.
const VIDEOS = [
  { id: 'Pyv75eI-X98', group: 'A', kicker: 'Hilltop District', title: 'Hilltop District — a bold new vision for Menifee',
    desc: 'A walk through the 106-acre mixed-use district planned beside Interstate 215 at Garbani Road: Main Street, the town square, homes, offices, a hotel and the creeks.' },
  { id: 'lM10h4Q2jvs', group: 'B', kicker: 'Inspiration film · City of Menifee staff', title: 'Haun Parkway Vision — conceptual inspiration video',
    desc: 'Made by City of Menifee staff to inspire how the corridor is envisioned.' },
  { id: 'eugAee3KKlo', group: 'B', kicker: 'AI concept film · 2:05', title: 'Haun PARKway — cinematic corridor vision',
    desc: 'Gateways, tree-lined boulevards, linear parks, restored waterways, outdoor dining and community gathering spaces along the corridor.' },
  { id: '1yXbYrwQSY8', group: 'B', kicker: 'AI concept film · 2:41', title: 'Haun PARKway — seven districts, one corridor',
    desc: 'A master plan overview of seven connected districts: 15-minute walkability, parks, creeks, cycling links, public art and mixed use.' },
  { id: 'XOjHAudZGXE', group: 'B', kicker: 'AI concept film · 2:34', title: 'Haun PARKway — more than a street, a destination',
    desc: 'Shaded promenades, creekside trails, pedestrian bridges, cafés, town center plazas and evening dining.' },
];

const $ = (s) => document.getElementById(s);
const screen = $('vscreen'), closeBtn = $('vclose');
const thumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const embed = (id, extra = '') => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1${extra}`;
let current = 0;

function play(src) {
  screen.innerHTML = '';
  const f = document.createElement('iframe');
  f.src = src;
  f.title = VIDEOS[current].title;
  f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
  f.allowFullscreen = true;
  f.referrerPolicy = 'strict-origin-when-cross-origin';
  screen.appendChild(f);
  closeBtn.hidden = false;
}

function facade(v) {
  closeBtn.hidden = true;
  screen.innerHTML = `<button class="vplayer__facade" type="button" aria-label="Play ${v.title}"><img src="${thumb(v.id)}" alt="" width="480" height="360"><span class="vplayer__play" aria-hidden="true"></span></button>`;
  screen.firstChild.addEventListener('click', () => play(embed(v.id)));
}

function select(i, autoplay) {
  current = i;
  const v = VIDEOS[i];
  $('vkicker').textContent = `${String(i + 1).padStart(2, '0')} · ${v.kicker}`;
  $('vname').textContent = v.title;
  $('vdesc').textContent = v.desc;
  $('vyt').href = `https://www.youtube.com/watch?v=${v.id}`;
  document.querySelectorAll('.vcard').forEach((c, k) => c.classList.toggle('is-on', k === i));
  if (autoplay) play(embed(v.id)); else facade(v);
}

const lists = { A: $('vlistA'), B: $('vlistB') };
VIDEOS.forEach((v, i) => {
  const li = document.createElement('li');
  li.innerHTML = `<button class="vcard" type="button"><span class="vcard__img"><img src="${thumb(v.id)}" alt="" width="480" height="360" loading="lazy"><span class="vplayer__play vplayer__play--sm" aria-hidden="true"></span></span><span class="vcard__num">${String(i + 1).padStart(2, '0')} · ${v.kicker}</span><span class="vcard__title">${v.title}</span><span class="vcard__desc">${v.desc}</span></button>`;
  li.firstChild.addEventListener('click', () => {
    select(i, true);
    document.querySelector('.vplayer').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  lists[v.group].appendChild(li);
});

$('vall').addEventListener('click', () => {
  const rest = VIDEOS.slice(current + 1).concat(VIDEOS.slice(0, current)).map((v) => v.id).join(',');
  play(embed(VIDEOS[current].id, `&playlist=${rest}`));
});

// the X stops the film and puts the poster back; Esc does the same
const stop = () => { if (!closeBtn.hidden) facade(VIDEOS[current]); };
closeBtn.addEventListener('click', stop);
addEventListener('keydown', (e) => { if (e.key === 'Escape') stop(); });

select(0, false);
$('year').textContent = new Date().getFullYear();
