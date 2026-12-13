'use strict';

const one = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const scenes = all('.scene');
const stage = one('.stage');
const journey = one('.journey');
const controls = one('.controls');
const chapters = [...scenes, one('#playstyle'), one('#download')];
const preferStill = matchMedia('(prefers-reduced-motion: reduce)');
const portrait = matchMedia('(max-aspect-ratio: 1/1)');
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
const last = scenes.length - 1;
const player = one('dialog');
const video = one('video');
const header = one('header');
const menu = one('#menu');
const passage = window.createPassage?.(one('#passage'));

let distance, active = -1, frame, previousTime, camera = 0;
let moving = false;
const progress = () => clamp(scrollY / distance) * last;

function markLocation(index) {
  if (active === index) return;
  active = index;
  const stop = Math.min(index, last);
  const group = index > 0 && index <= last ? 'gate' : chapters[index].id;
  for (const link of all('nav a')) {
    if (link.hash === '#' + group) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
  one('.meter span').textContent = '0' + (stop + 1);
  one('.steps span').textContent = scenes[stop].dataset.name;
  one('.scroll').href = '#' + chapters[stop + 1].id;
  for (const [i, scene] of scenes.entries()) {
    scene.inert = i !== index;
    if (i !== index) scene.querySelector('details')?.removeAttribute('open');
  }
  controls.inert = index > last;
  header.classList.toggle('solid', index > last);
}

// Two adjacent landscapes can be visible during a flight. Keep the captions out
// of the flight path and give each landing a stretch of unhurried reading time.
function paint(position) {
  const still = preferStill.matches;
  const base = Math.floor(position);
  const t = position - base;
  const travel = still ? Math.round(t) : smooth((t - .12) / .76);
  const index = base + Math.round(travel);
  const below = scrollY - distance;
  markLocation(below > stage.clientHeight * .48
    ? (one('#download').getBoundingClientRect().top < innerHeight * .52 ? last + 2 : last + 1)
    : index);
  controls.style.opacity = 1 - clamp(below / (stage.clientHeight * .28));
  controls.style.visibility = below > stage.clientHeight * .28 ? 'hidden' : 'visible';
  one('.meter i').style.width = 100 * (position + 1) / scenes.length + '%';

  scenes.forEach((scene, i) => {
    const incoming = i === base + 1;
    const show = (i === base && travel < 1) || (incoming && travel > 0);
    scene.classList.toggle('visible', show);
    if (!show) return;
    const art = scene.querySelector('.landscape');
    const copy = scene.querySelector('.copy');
    const depth = incoming ? travel - 1 : travel;
    const zoom = incoming ? 1 + .28 * (1 - travel) : 1 + (i ? .48 : 1.25) * travel ** 1.6;
    const offset = !still && !i && !incoming ? -(portrait.matches ? 0 : 14) * (zoom - 1) : 0;
    const disabled = i !== active || Math.abs(depth) > .28;
    if (scene.inert !== disabled) scene.inert = disabled;
    art.style.transform = 'translate3d(' + offset + '%,0,0) scale(' + zoom + ')';
    scene.style.opacity = incoming ? smooth((travel - .24) / .48) : 1 - smooth((travel - .46) / .47);
    copy.style.opacity = 1 - smooth((Math.abs(depth) - .03) / .36);
    copy.style.transform = 'translate3d(0,' + (-depth * 105) + 'px,0)';
  });
  passage?.seek(base, travel, position, still);
}

function update(now) {
  frame = null;
  const target = progress();
  const gap = target - camera;
  const dt = Math.min(64, now - previousTime || 16);
  previousTime = now;
  camera = preferStill.matches || Math.abs(gap) < .0004 || moving
    ? target : camera + gap * (1 - Math.exp(-dt / 65));
  paint(camera);
  if (camera !== target) schedule();
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(update);
}
function measure() {
  distance = journey.offsetHeight - stage.offsetHeight;
  passage?.resize();
  camera = progress();
  schedule();
}
let scrollAnimation;
function cancelJump() {
  cancelAnimationFrame(scrollAnimation);
  moving = false;
}
function visit(index, instant = false) {
  cancelJump();
  setMenu(false);
  measure();
  if (index <= last) scenes[index].querySelector('.copy').scrollTop = 0;
  const destination = index <= last ? distance * index / last : chapters[index].offsetTop;
  const from = scrollY;
  const start = performance.now();
  const duration = preferStill.matches || instant ? 0 : Math.min(990, 560 + Math.abs(destination - from) * .1);
  moving = true;
  function slide(now) {
    const p = duration ? clamp((now - start) / duration) : 1;
    window.scrollTo(0, from + (destination - from) * smooth(p));
    camera = progress();
    schedule();
    if (p < 1) scrollAnimation = requestAnimationFrame(slide);
    else moving = false;
  }
  slide(start);
}
function jump(index) {
  const hash = '#' + chapters[index].id;
  if (location.hash !== hash) history.pushState(null, '', hash);
  visit(index);
}
function restore() {
  const index = chapters.findIndex(item => '#' + item.id === location.hash);
  if (index >= 0 || !location.hash) visit(Math.max(0,index), true);
}
function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
}

menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('click', event => {
  if (!header.contains(event.target)) setMenu(false);
  const anchor = event.target.closest('a[href^="#"]');
  if (!anchor || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const index = chapters.findIndex(item => '#' + item.id === anchor.hash);
  if (index >= 0) {
    event.preventDefault();
    jump(index);
  }
});
one('#prev').onclick = () => jump(active > 0 ? active - 1 : last);
one('#next').onclick = () => jump(Math.min(active + 1, last + 1));
window.addEventListener('popstate', restore);
for (const event of ['wheel','touchstart','pointerdown']) {
  window.addEventListener(event, cancelJump, { passive: true });
}
window.addEventListener('keydown', e => {
  if (player.open || e.altKey || e.ctrlKey || e.metaKey) return;
  cancelJump();
  if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menu.focus();
  }
  const usesChapters = e.target === document.body || controls.contains(e.target);
  if (usesChapters && active <= last && ['ArrowLeft','ArrowRight'].includes(e.key)) {
    e.preventDefault();
    one(e.key === 'ArrowRight' ? '#next' : '#prev').click();
  }
});
window.addEventListener('scroll', schedule, { passive: true });
window.addEventListener('resize', () => {
  const previous = distance;
  const location = camera / last;
  measure();
  if (active <= last && !moving && Math.abs(distance - previous) > previous * .08) {
    window.scrollTo(0, location * distance);
    camera = progress();
  }
});
preferStill.addEventListener('change', measure);

const abilities = all('.ability button');
const screens = all('.screens img');
function chooseAbility(selected) {
  abilities.forEach((button, i) => {
    const chosen = i === selected;
    button.setAttribute('aria-expanded', String(chosen));
    document.getElementById(button.getAttribute('aria-controls')).hidden = !chosen;
    screens[i].classList.toggle('selected', chosen);
    screens[i].setAttribute('aria-hidden', String(!chosen));
  });
}
abilities.forEach((button, i) => button.onclick = () => chooseAbility(i));
chooseAbility(0);

const sound = one('#sound');
let ambience;
function toggleAmbience() {
  if (!ambience) {
    const context = new (window.AudioContext || window.webkitAudioContext)();
    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    // A quiet open fifth with gently beating upper partials.
    for (const [hz, volume] of [[110,.28],[164.81,.17],[220,.13],[220.19,.1],[329.63,.065],[440.12,.04]]) {
      const wave = context.createOscillator();
      const gain = context.createGain();
      wave.frequency.value = hz;
      gain.gain.value = volume;
      wave.connect(gain).connect(master);
      wave.start();
    }
    ambience = { context, master };
  }
  const enabled = sound.getAttribute('aria-pressed') !== 'true';
  sound.setAttribute('aria-pressed', String(enabled));
  sound.title = enabled ? '关闭环境音' : '开启环境音';
  const {context,master} = ambience;
  if (enabled) context.resume();
  master.gain.setTargetAtTime(enabled ? .16 : 0,context.currentTime,.18);
}
sound.hidden = !(window.AudioContext || window.webkitAudioContext);
sound.onclick = toggleAmbience;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) ambience?.context.suspend();
  else if (sound.getAttribute('aria-pressed') === 'true') ambience?.context.resume();
});

const fullscreen = one('#fullscreen');
fullscreen.hidden = !document.fullscreenEnabled;
fullscreen.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { fullscreen.hidden = true; }
};
document.addEventListener('fullscreenchange', () => {
  const full = !!document.fullscreenElement;
  fullscreen.title = full ? '退出全屏' : '进入全屏';
  fullscreen.setAttribute('aria-label', fullscreen.title);
  fullscreen.querySelector('use').setAttribute('href', full ? '#collapse' : '#expand');
});

for (const button of all('.watch')) button.onclick = () => {
  player.showModal();
  video.play().catch(() => { /* Native play remains available. */ });
};
function closeVideo() {
  video.pause();
  player.close();
}
player.querySelector('button').onclick = closeVideo;
player.addEventListener('cancel', () => video.pause());
player.addEventListener('click', event => {
  if (event.target === player) closeVideo();
});
player.addEventListener('close', () => video.pause());

document.documentElement.classList.add('motion');
measure();
restore();
paint(camera);
