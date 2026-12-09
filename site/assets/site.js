// haxorroxor.com: the hero entrance, the episode player and the click-to-load video.
// No third-party requests happen until a visitor presses Play.

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- hero entrance: the h1 rises line by line once, then what follows it fades up
function enter() {
  const host = document.querySelector('[data-enter]');
  const h1 = host?.querySelector('h1');
  const root = document.documentElement;
  if (!h1 || reduced || root.classList.contains('m-enter-done')) { root.classList.add('m-enter-done'); return; }
  const original = h1.innerHTML;
  const walker = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT);
  const texts = [];
  while (walker.nextNode()) texts.push(walker.currentNode);
  for (const t of texts) {
    const frag = document.createDocumentFragment();
    for (const part of t.textContent.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) { frag.append(part); continue; }
      const w = document.createElement('span'); w.className = 'w';
      const i = document.createElement('span'); i.textContent = part;
      w.append(i); frag.append(w);
    }
    t.replaceWith(frag);
  }
  const words = [...h1.querySelectorAll('.w')];
  const tops = [...new Set(words.map((w) => w.offsetTop))].sort((a, b) => a - b);
  words.forEach((w) => w.style.setProperty('--line', Math.min(3, tops.indexOf(w.offsetTop))));
  const column = h1.parentElement;
  [...column.children].filter((el) => el !== h1 && el.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_PRECEDING)
    .forEach((el, i) => { el.classList.add('after'); el.style.setProperty('--i', i); });
  h1.classList.add('is-entering');
  host.classList.add('is-entering');
  root.classList.add('m-enter-done');
  setTimeout(() => {
    h1.innerHTML = original;
    h1.classList.remove('is-entering');
    host.classList.remove('is-entering');
    column.querySelectorAll('.after').forEach((el) => el.classList.remove('after'));
  }, 1600);
}

// ---- the player: one shared <audio>, nothing preloaded
const audio = new Audio();
audio.preload = 'none';
let current = null;

const fmt = (s) => {
  if (!isFinite(s)) return '';
  s = Math.floor(s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

function setState(p, playing) {
  p.classList.toggle('is-playing', playing);
  const btn = p.querySelector('.player__btn');
  btn.setAttribute('aria-pressed', String(playing));
  btn.setAttribute('aria-label', `${playing ? 'Pause' : 'Play'} ${p.dataset.title}`);
}

function render() {
  if (!current) return;
  const ratio = audio.duration ? audio.currentTime / audio.duration : 0;
  for (const p of document.querySelectorAll(`[data-player][data-src="${CSS.escape(current)}"]`)) {
    p.style.setProperty('--p', ratio);
    p.querySelector('.player__fill').style.transform = `scaleX(${ratio})`;
    const track = p.querySelector('.player__track');
    track.setAttribute('aria-valuenow', Math.round(ratio * 100));
    track.setAttribute('aria-valuetext', `${fmt(audio.currentTime)} of ${fmt(audio.duration)}`);
    p.querySelector('.player__time').textContent = audio.duration ? `${fmt(audio.currentTime)} / ${fmt(audio.duration)}` : 'Loading…';
  }
}

function playersFor(src) { return document.querySelectorAll(`[data-player][data-src="${CSS.escape(src)}"]`); }

function toggle(p) {
  const src = p.dataset.src;
  if (current !== src) {
    if (current) playersFor(current).forEach((q) => { setState(q, false); q.querySelector('.player__time').textContent = q.querySelector('.player__time').dataset.total; q.querySelector('.player__fill').style.transform = 'scaleX(0)'; });
    current = src;
    audio.src = src;
  }
  if (audio.paused) audio.play().catch(() => {}); else audio.pause();
}

audio.addEventListener('play', () => current && playersFor(current).forEach((p) => setState(p, true)));
audio.addEventListener('pause', () => current && playersFor(current).forEach((p) => setState(p, false)));
audio.addEventListener('timeupdate', render);
audio.addEventListener('loadedmetadata', render);
audio.addEventListener('waiting', render);

function seek(p, ratio) {
  if (current !== p.dataset.src) { toggle(p); audio.addEventListener('loadedmetadata', () => { audio.currentTime = ratio * audio.duration; }, { once: true }); return; }
  if (audio.duration) audio.currentTime = Math.max(0, Math.min(1, ratio)) * audio.duration;
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('.player__btn');
  if (btn) { toggle(btn.closest('[data-player]')); return; }
  const track = e.target.closest('.player__track');
  if (track) { const r = track.getBoundingClientRect(); seek(track.closest('[data-player]'), (e.clientX - r.left) / r.width); return; }
  const opener = e.target.closest('[data-play-target]');
  if (opener) {
    const box = document.getElementById(opener.dataset.playTarget);
    box.classList.add('is-open');
    const p = box.querySelector('[data-player]');
    if (current !== p.dataset.src || audio.paused) toggle(p);
    return;
  }
  const video = e.target.closest('[data-youtube] .video__play');
  if (video) {
    const box = video.closest('[data-youtube]');
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(box.dataset.youtube)}?autoplay=1&rel=0`;
    f.title = 'YouTube video';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    box.append(f);
    video.remove();
  }
});

document.addEventListener('keydown', (e) => {
  const track = e.target.closest?.('.player__track');
  if (!track || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  e.preventDefault();
  const p = track.closest('[data-player]');
  if (current === p.dataset.src && audio.duration) audio.currentTime += e.key === 'ArrowRight' ? 15 : -15;
});

enter();
