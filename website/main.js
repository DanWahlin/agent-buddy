'use strict';
/* Agent Buddy website: scroll scenes, media, and the live demo controls. */

const REPO = 'DanWahlin/agent-buddy';

const AGENTS = [
  { id: 'copilot', name: 'GitHub Copilot', color: '#8F9BFF' },
  { id: 'claude', name: 'Claude Code', color: '#E5896A' },
  { id: 'codex', name: 'Codex', color: '#5EE0A0' },
  { id: 'grok', name: 'Grok Build', color: '#E8EAED' },
  { id: 'hermes', name: 'Hermes Agent', color: '#F0C050' },
  { id: 'openclaw', name: 'OpenClaw', color: '#FF6B6B' },
  { id: 'devin', name: 'Devin CLI', color: '#C69AFF' },
];
const agent = (id) => AGENTS.find((a) => a.id === id);

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function badge(id) {
  const a = agent(id);
  return `<span class="badge" style="--c:${a.color};--icon:url(assets/badges/${id}.svg)" aria-hidden="true"></span>`;
}

/* ---------- Generated content ---------- */

const TILES = [
  ['copilot', 'Refactor auth module', 72, 'done'], ['codex', 'Write unit tests', 55], ['grok', 'Fix flaky build', 40], ['hermes', 'Summarize issues', 30],
  ['openclaw', 'Update the docs', 50], ['claude', 'Upgrade dependencies', 64, 'attn'], ['copilot', 'Add dark mode', 70],
  ['claude', 'Review pull request', 35], ['codex', 'Plan the API', 45], ['hermes', 'Triage bug reports', 52], ['grok', 'Speed up the query', 80],
];
$('#tiles').innerHTML = TILES.map(([id, task, p, outcome], i) => `
  <div class="tile${i >= 4 && i < 7 ? ' row-offset' : ''}" data-outcome="${outcome || ''}" style="--p:${p / 100}">
    ${badge(id)}<b>${agent(id).name}</b><small data-task="${task}">${task}</small>
    <div class="bar"><i></i></div><span class="mark">${outcome === 'done' ? '✓' : '?'}</span>
  </div>`).join('');

$('#agent-list').innerHTML = AGENTS.map((a) => `<li><i style="--c:${a.color}"></i>${a.name}</li>`).join('');
const allBadges = AGENTS.map((a) => badge(a.id)).join('');
$('#orbit').innerHTML = allBadges;
$('.badges-cluster').innerHTML = allBadges;
// Events travel along the flow line, from the hooks to your buddy (CSS animation).
$('#flow').insertAdjacentHTML('beforeend', `<div class="flow-track" aria-hidden="true">${
  ['var(--work)', 'var(--attn)', 'var(--done)'].map((c, i) => `<span class="flow-dot" style="--c:${c};--delay:${i * 1.2}s"></span>`).join('')}</div>`);

// Pause looping CSS animations in sections that are off screen.
const offscreen = new IntersectionObserver((entries) => {
  for (const entry of entries) entry.target.classList.toggle('is-offscreen', !entry.isIntersecting);
}, { rootMargin: '100px 0px' });
$$('main > section').forEach((s) => offscreen.observe(s));

$('#live-agents').innerHTML = AGENTS.map((a, i) =>
  `<button class="chip${i < 2 ? ' is-on' : ''}" data-agent="${a.id}" aria-pressed="${i < 2}">${badge(a.id)}${a.name}</button>`).join('');

/* ---------- Video: play only what is on screen ---------- */

const visible = new Set();
function syncVideo(video) {
  const on = visible.has(video);
  if (on && video.paused) video.play().catch(() => {});
  else if (!on && !video.paused) video.pause();
}
const videoObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.isIntersecting) visible.add(entry.target); else visible.delete(entry.target);
    syncVideo(entry.target);
  }
}, { rootMargin: '200px 0px' });
$$('video.autoplay').forEach((v) => videoObserver.observe(v));

/** Mark one button in a group as pressed. */
function press(buttons, isOn) {
  for (const b of buttons) {
    const on = isOn(b);
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', String(on));
  }
}

/* ---------- Nav ---------- */

const nav = $('#nav');
// Only links to this page's sections: Characters is another page.
const navLinks = $$('.nav-links a[href^="#"]');
const sections = navLinks.map((a) => $(a.getAttribute('href')));
// In-page links scroll smoothly once the page has loaded (styles.css explains why not before).
addEventListener('load', () => document.documentElement.classList.add('smooth-scroll'));

/* ---------- Scroll-driven scenes (no library needed) ---------- */

const desktopWindow = $('#desktop-window');

const STATE_EVENTS = {
  working: [['copilot', 'Running tests…', 'working']],
  attention: [['copilot', 'Running tests…', 'working'], ['claude', 'Needs your approval', 'attention']],
  complete: [['copilot', 'Done', 'complete'], ['claude', 'Done', 'complete']],
};
for (const box of $$('[data-events]')) {
  box.innerHTML = STATE_EVENTS[box.dataset.events].map(([id, text, kind]) =>
    `<div class="event" data-kind="${kind}">${badge(id)}<div><b>${agent(id).name}</b><span>${text}</span></div></div>`).join('');
}
const rowObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) if (entry.isIntersecting) entry.target.classList.add('in-view');
}, { threshold: 0.45 });
$$('.state-row').forEach((row) => rowObserver.observe(row));

// 0 when the element enters at the bottom, 1 when it leaves at the top.
function passProgress(el) {
  const r = el.getBoundingClientRect();
  return clamp((innerHeight - r.top) / (innerHeight + r.height), 0, 1);
}

let ticking = false;
function onScroll() {
  ticking = false;
  // Read all layout first, then write, so the browser lays out the page once.
  const line = innerHeight * 0.45;
  const active = sections.reduce((last, s, i) => (s.getBoundingClientRect().top < line ? i : last), -1);
  const d = reduceMotion ? 1 : clamp(passProgress(desktopWindow) * 2.2, 0, 1);

  nav.classList.toggle('scrolled', scrollY > 10);
  navLinks.forEach((a, i) => a.classList.toggle('is-active', i === active));
  if (!reduceMotion) {
    desktopWindow.style.transform = `rotateX(${(1 - d) * 26}deg) scale(${0.86 + d * 0.14})`;
    desktopWindow.style.opacity = String(0.4 + d * 0.6);
  }
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
addEventListener('resize', onScroll);
onScroll();

/* ---------- Pointer tilt on devices ---------- */

if (!reduceMotion && matchMedia('(pointer: fine)').matches) {
  for (const device of $$('.tilt')) {
    const host = device.closest('section');
    host.addEventListener('pointermove', (e) => {
      const r = device.getBoundingClientRect();
      const x = clamp((e.clientX - (r.left + r.width / 2)) / r.width, -1, 1);
      const y = clamp((e.clientY - (r.top + r.height / 2)) / r.height, -1, 1);
      device.style.transform = `rotateY(${x * 10}deg) rotateX(${-y * 8}deg)`;
    });
    host.addEventListener('pointerleave', () => { device.style.transform = ''; });
  }
}

/* ---------- Agents orbit ---------- */

const orbit = $('#orbit');
const orbitBadges = $$('.badge', orbit);
let orbitOn = false;
let orbitFrame = 0;
let rx = 0;
let ry = 0;
new ResizeObserver(([entry]) => {
  rx = entry.contentRect.width * 0.48;
  ry = entry.contentRect.height * 0.24;
  if (!orbitOn) requestAnimationFrame(spin);
}).observe(orbit);
function spin(now) {
  const t = reduceMotion ? 0 : now / 1000;
  orbitBadges.forEach((b, i) => {
    const a = t * 0.35 + (i / orbitBadges.length) * Math.PI * 2;
    const depth = Math.sin(a);
    const scale = 0.78 + (depth + 1) * 0.2;
    b.style.transform = `translate(${Math.cos(a) * rx}px, ${depth * ry}px) scale(${scale})`;
    b.style.zIndex = depth > 0 ? 3 : 0;
    b.style.opacity = String(0.55 + (depth + 1) * 0.225);
  });
  if (orbitOn && !reduceMotion) orbitFrame = requestAnimationFrame(spin);
}
new IntersectionObserver(([entry]) => {
  orbitOn = entry.isIntersecting;
  cancelAnimationFrame(orbitFrame);
  orbitFrame = requestAnimationFrame(spin);
}).observe(orbit);

/* ---------- Segmented controls that rotate on their own until clicked ---------- */

function autoRotate(group, key, show, watched, { interval, threshold }) {
  const buttons = $$('button', group);
  let auto = true;
  let timer = 0;
  const pick = (id) => {
    press(buttons, (b) => b.dataset[key] === id);
    show(id);
  };
  buttons.forEach((b) => b.addEventListener('click', () => {
    auto = false;
    clearInterval(timer);
    pick(b.dataset[key]);
  }));
  new IntersectionObserver(([entry]) => {
    clearInterval(timer);
    if (!entry.isIntersecting || reduceMotion || !auto) return;
    timer = setInterval(() => {
      const i = buttons.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
      pick(buttons[(i + 1) % buttons.length].dataset[key]);
    }, interval);
  }, { threshold }).observe(watched);
}

const shots = $$('#shots .shot');
autoRotate($('#settings-tabs'), 'shot', (id) => {
  shots.forEach((s) => s.classList.toggle('is-on', s.dataset.shot === id));
}, $('#shots'), { interval: 3600, threshold: 0.4 });

/* ---------- Live demo ---------- */

const live = window.AgentBuddyLive;
const liveDevice = $('#live-device');
const liveStatus = $('#live-status');
const liveLoading = $('#live-loading');
const liveState = { mode: 'idle', agents: ['copilot', 'claude'], character: 'copilot' };
let liveStarted = false;
let liveEngine = false;
let liveVisible = false;
// The first characters of each pack join the demo, with a link to the rest on the Characters page.
const PACK_CHIPS = 4;
// A link such as ./#desktop on the Characters page opens this page at a section below the demo.
let scrolledByHand = false;
for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown'])
  addEventListener(type, () => { scrolledByHand = true; }, { once: true, passive: true });
const packsShown = (window.AgentBuddyPacks?.showChips(PACK_CHIPS) ?? Promise.resolve([]))
  .then((packs) => {
    if (!packs.length) return;
    // The panel is taller now, so the scroll scenes below it measure their places again.
    if (window.ScrollTrigger?.getAll().length) window.ScrollTrigger.refresh();
    // Without scroll anchoring (Safari before 27), a linked section below the demo is now too
    // high on the screen. Go to it again, unless the person has scrolled.
    const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (target && !scrolledByHand && ($('#try').compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING))
      target.scrollIntoView();
  })
  .catch(() => {});

function badgePacket() {
  if (liveState.mode === 'idle' || liveState.mode === 'sleep') return '';
  const role = { working: 'w', complete: 'c' };
  return liveState.agents.map((id, i) =>
    `${id}=${liveState.mode === 'attention' ? (i === 0 ? 'a' : 'w') : role[liveState.mode]}`).join(',');
}
function liveFailed(message) {
  liveDevice.classList.add('live-failed');
  liveDevice.classList.remove('live-ready');
  liveStatus.textContent = `${message} Showing a recording instead.`;
  const fallback = $('.live-fallback', liveDevice);
  fallback.classList.add('autoplay');
  videoObserver.observe(fallback);
  $$('#console button').forEach((b) => { b.disabled = true; });
}
async function loadLiveCharacter(id) {
  liveDevice.classList.remove('live-ready');
  liveLoading.style.setProperty('--p', 0);
  liveStatus.textContent = `Loading the ${$(`#console [data-char="${id}"]`).textContent} character…`;
  const ok = await live.loadCharacter(id, (p) => liveLoading.style.setProperty('--p', p));
  if (!ok) return;
  liveDevice.classList.add('live-ready');
  liveStatus.textContent = '';
  if (liveVisible) live.start();
  if (liveState.mode === 'sleep') doze();
}
let dozeCall = 0;
async function doze() {
  const call = ++dozeCall;
  liveDevice.classList.add('live-dozing');
  liveStatus.textContent = 'Fast-forwarding two quiet minutes…';
  const asleep = await live.sleep();
  // A later doze (after a character switch) owns the result.
  if (call !== dozeCall) return;
  liveDevice.classList.remove('live-dozing');
  if (asleep) {
    liveStatus.textContent = 'Asleep · it wakes after a minute, or when you tap it';
  } else if (liveState.mode === 'sleep') {
    // A tap woke it before it fell asleep.
    showMode('idle');
    liveStatus.textContent = '';
  }
}
function showMode(mode) {
  liveState.mode = mode;
  liveDevice.dataset.state = mode;
  press($$('#live-states .chip'), (c) => c.dataset.mode === mode);
}
// The character wakes on its own after a minute, or when tapped, as on the device.
document.addEventListener('agentbuddy:mode', (e) => {
  if (liveState.mode === 'sleep' && e.detail.wasAsleep && !e.detail.asleep) {
    showMode('idle');
    liveStatus.textContent = '';
  }
});
async function startLive() {
  if (liveStarted) return;
  liveStarted = true;
  liveStatus.textContent = 'Waking up your buddy…';
  try {
    await packsShown;
    const available = await live.init($('#live-canvas'));
    liveEngine = true;
    $$('#live-chars .chip').forEach((b) => { if (!available.includes(b.dataset.char)) b.hidden = true; });
    window.AgentBuddyPacks?.hideMissing(available);
    // The engine lists every pack's characters, and the demo offers only those with a chip.
    const offered = available.filter((id) => $(`#console [data-char="${id}"]`));
    if (!offered.length) throw new Error('No character packs.');
    if (!offered.includes(liveState.character)) liveState.character = offered[0];
    live.setMode(liveState.mode === 'sleep' ? 'idle' : liveState.mode);
    live.setBadges(badgePacket());
    await loadLiveCharacter(liveState.character);
  } catch (error) {
    liveFailed(error.message || 'The live engine could not start.');
  }
}
document.addEventListener('agentbuddy:error', (e) => liveFailed(e.detail || 'The engine stopped.'));
new IntersectionObserver(([entry]) => { if (entry.isIntersecting) startLive(); }, { rootMargin: '900px 0px' }).observe(liveDevice);
new IntersectionObserver(([entry]) => {
  liveVisible = entry.isIntersecting;
  if (liveVisible && live.ready) live.start(); else live.stop();
}).observe(liveDevice);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) live.stop(); else if (liveVisible && live.ready) live.start();
});

function choose(group, button) {
  press($$('.chip', group), (b) => b === button);
}
$('#live-states').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mode]');
  if (!b) return;
  if (b.dataset.mode === liveState.mode && b.dataset.mode !== 'sleep') return;
  showMode(b.dataset.mode);
  live.setBadges(badgePacket());
  liveDevice.classList.remove('live-dozing');
  if (liveState.mode === 'sleep') {
    if (live.ready) doze();
    return;
  }
  live.setMode(liveState.mode);
  if (live.ready) liveStatus.textContent = '';
});
$('#live-agents').addEventListener('click', (e) => {
  const b = e.target.closest('[data-agent]');
  if (!b) return;
  const id = b.dataset.agent;
  if (liveState.agents.includes(id)) liveState.agents = liveState.agents.filter((a) => a !== id);
  else liveState.agents = [...liveState.agents, id].slice(-4);
  press($$('[data-agent]', e.currentTarget), (c) => liveState.agents.includes(c.dataset.agent));
  live.setBadges(badgePacket());
});
// The built-in and the pack chips are one choice: one character shows at a time.
$('#console').addEventListener('click', (e) => {
  const b = e.target.closest('[data-char]');
  if (!b || b.dataset.char === liveState.character) return;
  press($$('#console [data-char]'), (c) => c === b);
  liveState.character = b.dataset.char;
  if (liveEngine) loadLiveCharacter(liveState.character).catch((error) => liveFailed(error.message));
});
$('#live-usage').addEventListener('click', (e) => {
  const b = e.target.closest('[data-usage]');
  if (!b) return;
  choose(e.currentTarget, b);
  live.setUsage(b.dataset.usage);
});
$('#live-tap').addEventListener('click', () => live.tap());

/* ---------- Video ---------- */

const videoFrame = $('#video-frame');
const overview = $('#overview-video');
// Called from a click, so the browser lets it play with sound.
function playOverview() {
  overview.controls = true;
  videoFrame.classList.add('is-started');
  overview.play().catch(() => {});
}
$('#video-play').addEventListener('click', () => { playOverview(); overview.focus(); });
$('.hero-cta a[href="#video"]').addEventListener('click', (e) => {
  e.preventDefault();
  $('#video').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  playOverview();
});
new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting && !overview.paused) overview.pause();
}, { threshold: 0.25 }).observe(overview);

/* ---------- Downloads ---------- */

(function downloads() {
  const ua = navigator.userAgent;
  const platform = navigator.userAgentData?.platform || navigator.platform || '';
  let os = '';
  const touchMac = navigator.maxTouchPoints > 1;
  if ((/Mac/i.test(platform) || /Macintosh/.test(ua)) && !touchMac) os = 'mac';
  else if (/Win/i.test(platform) || /Windows/.test(ua)) os = /ARM|aarch64/i.test(ua) ? 'win-arm' : 'win';
  else if (/Linux/i.test(platform) && !/Android/i.test(ua)) os = 'linux';
  const mine = $(`.dl[data-os="${os}"]`);
  if (mine) {
    mine.classList.add('is-yours');
    mine.parentElement.prepend(mine);
  }
  fetch(`https://api.github.com/repos/${REPO}/releases/latest`)
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((release) => {
      for (const link of $$('.dl')) {
        const asset = release.assets.find((a) => a.name.endsWith(link.dataset.match));
        if (asset) link.href = asset.browser_download_url;
      }
      const note = document.createElement('span');
      note.textContent = ` Latest: ${release.tag_name}.`;
      $('#release-note').append(note);
    })
    .catch(() => {});
})();

/* ---------- Copy ---------- */

$('#copy-code').addEventListener('click', async (e) => {
  const button = e.currentTarget;
  try {
    await navigator.clipboard.writeText($('#dev-code').textContent);
    button.classList.add('copied');
    $('span', button).textContent = 'Copied';
    setTimeout(() => { button.classList.remove('copied'); $('span', button).textContent = 'Copy'; }, 1800);
  } catch { /* Clipboard access can be blocked; the text stays selectable. */ }
});

/* ---------- GSAP flourishes (optional: the page works without them) ---------- */

function flourish() {
  const { gsap, ScrollTrigger } = window;
  if (!gsap || !ScrollTrigger || reduceMotion) return false;
  gsap.registerPlugin(ScrollTrigger);
  const ease = 'expo.out';

  // Hero intro.
  gsap.timeline({ defaults: { ease } })
    .from('.hero-title .mask > span', { yPercent: 140, duration: 1.4, stagger: 0.12 }, 0.15)
    .from('.hero-copy .reveal-up', { y: 24, opacity: 0, duration: 1.2, stagger: 0.1 }, 0.35)
    .from('.hero-rise', { y: 140, scale: 0.86, opacity: 0, duration: 1.8 }, 0.2)
    .from('.hero-bg', { opacity: 0, duration: 2 }, 0);

  // Headlines rise out of a mask, line by line.
  for (const heading of $$('.lines')) {
    gsap.from($$('.line > span', heading), {
      yPercent: 140, duration: 1.3, ease, stagger: 0.1,
      scrollTrigger: { trigger: heading, start: 'top 85%' },
    });
  }

  gsap.set('.fade-up, .rise', { opacity: 0 });
  ScrollTrigger.batch('.fade-up', {
    start: 'top 88%',
    onEnter: (els) => gsap.fromTo(els, { y: 26, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1, ease, stagger: 0.08 }),
  });
  ScrollTrigger.batch('.rise', {
    start: 'top 90%',
    onEnter: (els) => gsap.fromTo(els, { y: 70, opacity: 0, scale: 0.97 }, { y: 0, opacity: 1, scale: 1, duration: 1.3, ease, stagger: 0.12 }),
  });

  // The notice tiles drift in, then one finishes and one needs you.
  const tiles = $$('.tile');
  gsap.from(tiles, {
    y: 60, opacity: 0, scale: 0.94, duration: 1.2, ease, stagger: { each: 0.05, from: 'random' },
    scrollTrigger: { trigger: '#tiles', start: 'top 85%' },
  });
  ScrollTrigger.create({
    trigger: '#tiles', start: 'top 55%', end: 'bottom top',
    onEnter: () => outcomes(true), onLeaveBack: () => outcomes(false),
  });

  // Devices settle into place as they arrive.
  for (const device of $$('.state-stage .device, .agents .device, .finale .device, .try-stage')) {
    gsap.from(device, {
      scale: 0.8, opacity: 0, y: 60, duration: 1.6, ease,
      scrollTrigger: { trigger: device, start: 'top 90%' },
    });
  }
  gsap.from('.orbit', { scale: 0.6, opacity: 0, duration: 1.8, ease, scrollTrigger: { trigger: '.orbit-stage', start: 'top 80%' } });
  gsap.from('.shots', { y: 80, opacity: 0, duration: 1.4, ease, scrollTrigger: { trigger: '.shots', start: 'top 92%' } });
  gsap.from('.video-frame', { y: 80, opacity: 0, scale: 0.95, duration: 1.4, ease, scrollTrigger: { trigger: '.video-frame', start: 'top 92%' } });
  gsap.from('.finale-title, .finale .btn', { y: 30, opacity: 0, duration: 1.2, ease, stagger: 0.1, scrollTrigger: { trigger: '.finale-title', start: 'top 90%' } });
  return true;
}

function outcomes(on) {
  $('#tiles').classList.toggle('focus', on);
  for (const tile of $$('.tile')) {
    const small = $('small', tile);
    const outcome = tile.dataset.outcome;
    if (!outcome) continue;
    tile.classList.toggle(outcome, on);
    small.textContent = on ? (outcome === 'done' ? 'Done · just now' : 'Needs your approval') : small.dataset.task;
  }
}

// The GSAP scripts are deferred and run before this one, so they have loaded or failed by now. The intro class
// (index.html) hides what flourish() animates until here. If it timed out, those parts are already on screen, and
// animating them now would make them jump back.
if (!document.documentElement.classList.contains('intro') || !flourish()) {
  // Without GSAP, still show the outcome once the tiles are on screen.
  new IntersectionObserver(([entry]) => outcomes(entry.isIntersecting), { threshold: 0.6 }).observe($('#tiles'));
}
document.documentElement.classList.remove('intro');
