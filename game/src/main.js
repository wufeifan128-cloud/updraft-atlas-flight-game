// Updraft Atlas — game shell: screens, input (keyboard / mouse / touch),
// particles, toasts and the deterministic ?shot= screenshot modes.
// Flight rules live in world.js, drawing in render.js, sound in audio.js.
import { createCourse, newFlight, stepFlight, grade, COURSES } from './world.js';
import { drawScene, drawHud, W, H } from './render.js';
import { Sound } from './audio.js';
import { clamp } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 7) || 7;
const sound = new Sound();

let screen = 'menu';           // menu | help | play | pause | win | loss
let difficulty = 0;
let course = createCourse(seed, difficulty);
let f = newFlight(course);
let particles = [], toasts = [], flash = 0, t = 0, last = performance.now();
let menuDrift = 0;
const keys = new Set();
let pointer = null;            // {x, y} in canvas coords while steering
const input = { steerX: 0, steerY: 0, throttle: 0 };

function say(msg) { statusEl.textContent = msg; }
function toast(text, color = '#ffe9bd') { toasts.push({ text, color, life: 2.2 }); }
function burst(x, y, z, c, n = 22, r = 3) {
  for (let i = 0; i < n; i++) {
    particles.push({ x, y, z, vx: (Math.random() - 0.5) * 46, vy: (Math.random() - 0.5) * 46,
                     vz: (Math.random() - 0.5) * 30, life: 0.7 + Math.random() * 0.6, c, r });
  }
}

function start(diff) {
  difficulty = diff;
  course = createCourse(seed, diff); // seed fixed per load: every pilot flies the same chart
  f = newFlight(course);
  particles = []; toasts = []; flash = 0;
  screen = 'play';
  sound.ensure(); sound.click();
  say(`${course.cfg.name}: fly through ${course.rings.length} rings, then land on the runway.`);
  toast(`${course.cfg.name} — ${course.rings.length} rings, then land!`, '#ffd166');
}

function readInput() {
  let sx = 0, sy = 0, th = 0;
  if (keys.has('arrowleft') || keys.has('a')) sx -= 1;
  if (keys.has('arrowright') || keys.has('d')) sx += 1;
  if (keys.has('arrowup') || keys.has('w')) sy += 1;
  if (keys.has('arrowdown') || keys.has('s')) sy -= 1;
  if (keys.has('shift')) th += 1;
  if (keys.has('control') || keys.has(' ')) th -= 0.7;
  if (pointer) {
    sx = clamp((pointer.x - W / 2) / 330, -1, 1);
    sy = clamp((H * 0.52 - pointer.y) / 250, -1, 1);
  }
  input.steerX = sx; input.steerY = sy; input.throttle = th;
}

let wasThermal = false;
function update(dt) {
  t += dt;
  flash = Math.max(0, flash - dt * 2.4);
  toasts = toasts.filter(x => (x.life -= dt) > 0);
  for (const p of particles) {
    p.life -= dt * 0.9; p.x += p.vx * dt; p.y += p.vy * dt; p.z += (p.vz - f.speed * 0.25) * dt;
  }
  particles = particles.filter(p => p.life > 0);
  if (screen === 'menu' || screen === 'help') {
    menuDrift += dt * 26;
    f.z = menuDrift; f.x = Math.sin(menuDrift * 0.004) * 60;
    f.y = 118 + Math.sin(t * 0.5) * 9; f.bank = Math.sin(t * 0.4) * 0.3; f.pitch = Math.sin(t * 0.6) * 0.08;
    if (f.z > 2600) menuDrift = 0;
    sound.setFlight(0, false);
    return;
  }
  if (screen !== 'play') { sound.setFlight(0, false); return; }
  readInput();
  const events = stepFlight(f, input, dt, course);
  // Contrail puffs from the wingtips.
  if (Math.random() < 0.75) {
    particles.push({ x: f.x + (Math.random() < 0.5 ? -34 : 34), y: f.y - 2, z: f.z - 8,
                     vx: 0, vy: -3, vz: -12, life: 0.85, c: '255,240,220', r: 2.2 });
  }
  if (f.thermal && !wasThermal) { sound.thermal(); toast('↑ Updraft! Climbing free', '#ffe9a8'); }
  wasThermal = !!f.thermal;
  for (const ev of events) {
    if (ev === 'ring' || ev === 'ring-center') {
      const r = course.rings[f.ringIdx - 1];
      burst(r.x, r.y, r.z, ev === 'ring-center' ? '255,214,110' : '160,240,190', ev === 'ring-center' ? 40 : 24, 3.4);
      sound.ring(ev === 'ring-center');
      toast(ev === 'ring-center' ? `◆ Dead centre! +${300 + f.combo * 50}${f.combo > 1 ? ` · combo ×${f.combo}` : ''}` : 'Ring threaded +150',
            ev === 'ring-center' ? '#ffd166' : '#a8ecc0');
      say(`Ring ${f.ringsHit} of ${course.rings.length}. Score ${f.score}.`);
    } else if (ev === 'ring-missed') { sound.missed(); toast('Ring missed −40', '#ffb0a0'); }
    else if (ev === 'dust') { burst(f.x, f.y, f.z + 10, '255,233,168', 8, 2.2); sound.dust(); }
    else if (ev === 'storm') { flash = 1; burst(f.x, f.y, f.z + 12, '170,190,255', 26, 3); sound.hurt(); toast('⚡ Storm cell! Hull −16', '#ffb0a0'); }
    else if (ev === 'spire') { flash = 1; burst(f.x, f.y, f.z + 12, '255,170,120', 30, 3.2); sound.hurt(); toast('Rock spire! Hull −24', '#ffb0a0'); }
    else if (ev === 'ground') { flash = 0.7; sound.hurt(); toast('Scraping the canyon floor — climb!', '#ffb0a0'); }
    else if (ev === 'landed') {
      screen = 'win'; sound.win();
      burst(f.x, f.y + 14, f.z + 30, '255,214,110', 70, 3.6);
      say(`Landed. Final score ${f.score}. ${grade(f, course)}`);
    } else if (ev === 'crashed') {
      screen = 'loss'; sound.lose(); flash = 1;
      burst(f.x, f.y, f.z + 16, '255,150,110', 60, 3.6);
      say(`Flight over. ${f.cause} Score ${f.score}.`);
    }
  }
  sound.setFlight(f.speed, screen === 'play');
}

// ---------- screens ----------
function panel(x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(14,18,36,${alpha})`;
  ctx.strokeStyle = 'rgba(255,205,130,0.6)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill(); ctx.stroke();
}
function text(str, x, y, size, color = '#fff6df', weight = 700, font = 'Georgia, serif', align = 'center') {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px ${font}`; ctx.textAlign = align;
  ctx.fillText(str, x, y);
}
const buttons = [];
function button(id, label, x, y, w, h, primary = false) {
  buttons.push({ id, x, y, w, h });
  ctx.fillStyle = primary ? '#c65f36' : 'rgba(30,38,66,0.9)';
  ctx.strokeStyle = primary ? '#ffd166' : 'rgba(255,205,130,0.65)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 13); ctx.fill(); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 7, 19, primary ? '#fff6df' : '#ffe9bd');
}

function drawMenu() {
  panel(W / 2 - 430, 54, 860, 612, 0.66);
  text('✦  UPDRAFT ATLAS  ✦', W / 2, 138, 58, '#ffd166');
  text('Chart the dawn canyon in a lantern glider — thread every glowing ring,', W / 2, 182, 20, '#ffe9bd', 600);
  text('ride the thermals, dodge storm cells and rock spires, then land by lantern light.', W / 2, 210, 20, '#ffe9bd', 600);
  COURSES.forEach((c, i) => {
    const y = 246 + i * 92;
    panel(W / 2 - 350, y, 700, 80, 0.72);
    text(`${i + 1}.  ${c.name}`, W / 2 - 322, y + 34, 24, '#ffd166', 700, 'Georgia, serif', 'left');
    text(`${c.rings} rings · par ${c.par}s`, W / 2 + 322, y + 34, 17, '#a8d8f0', 600, 'Georgia, serif', 'right');
    text(c.blurb, W / 2 - 322, y + 62, 16.5, '#e8e2d2', 400, 'Georgia, serif', 'left');
    buttons.push({ id: 'course' + i, x: W / 2 - 350, y, w: 700, h: 80 });
  });
  button('help', 'How to fly  (H)', W / 2 - 330, 536, 300, 54);
  button('mute', sound.muted ? 'Sound: off  (M)' : 'Sound: on  (M)', W / 2 + 30, 536, 300, 54);
  text('Pick a chart above, or press 1 · 2 · 3.  Steering: ←→↑↓ / WASD / mouse / touch.', W / 2, 632, 16.5, '#cfd6ee', 400);
}

function drawHelp() {
  panel(W / 2 - 440, 64, 880, 592, 0.86);
  text('How to fly', W / 2, 132, 40, '#ffd166');
  const lines = [
    ['Steer', '← → or A D to bank, ↑ ↓ or W S to climb and dive. Mouse or touch also steers.'],
    ['Throttle', 'Hold Shift to surge, Space to brake. Speed gives lift; slow flight sinks.'],
    ['Rings', 'Thread the golden ring ahead. Dead-centre hits build a combo worth more.'],
    ['Thermals', 'Golden updraft columns lift you for free and refill lantern oil.'],
    ['Stardust', 'Sparkles along the route: +25 points and a sip of oil each.'],
    ['Hazards', 'Storm cells and rock spires tear the hull. The canyon floor is worse.'],
    ['Landing', 'After the last ring, come in low over the runway lanterns to land.'],
    ['Keys', 'P / Esc pause · R restart · M mute · H help. Watch altitude, speed, heading.'],
  ];
  lines.forEach(([k, v], i) => {
    const y = 186 + i * 52;
    text(k, W / 2 - 392, y, 19, '#ffd166', 700, 'Georgia, serif', 'left');
    text(v, W / 2 - 258, y, 17.5, '#f2ecdc', 400, 'Georgia, serif', 'left');
  });
  button('back', 'Back  (Esc)', W / 2 - 150, 584, 300, 54, true);
}

function drawEnd(win) {
  panel(W / 2 - 400, 108, 800, 504, 0.84);
  text(win ? '✈  LANDED BY LANTERN LIGHT' : '✦  THE CHART FADES', W / 2, 188, 40, win ? '#a8ecc0' : '#ffb0a0');
  text(win ? grade(f, course) : f.cause, W / 2, 232, 21, '#ffe9bd', 600);
  const mm = Math.floor(f.time / 60), ss = String(Math.floor(f.time % 60)).padStart(2, '0');
  const rows = [
    ['Final score', String(f.score)],
    ['Rings threaded', `${f.ringsHit} / ${course.rings.length}`],
    ['Best centre combo', `×${f.bestCombo}`],
    ['Stardust gathered', String(f.dustGot)],
    ['Hull remaining', `${Math.max(0, Math.round(f.hull))}%`],
    ['Flight time', `${mm}:${ss}  (par ${course.cfg.par}s)`],
  ];
  rows.forEach(([k, v], i) => {
    const y = 292 + i * 44;
    text(k, W / 2 - 300, y, 19, '#cfd6ee', 400, 'Georgia, serif', 'left');
    text(v, W / 2 + 300, y, 21, '#fff6df', 700, 'ui-monospace, monospace', 'right');
  });
  button('again', 'Fly again  (R)', W / 2 - 330, 524, 300, 56, true);
  button('menu', 'Charts  (Esc)', W / 2 + 30, 524, 300, 56);
}

function drawCover() {
  // Title card over live flight: glider, ring and canyon stay in frame.
  panel(W / 2 - 470, 30, 940, 168, 0.62);
  text('✦  UPDRAFT ATLAS  ✦', W / 2, 104, 60, '#ffd166');
  text('Thread the golden rings · ride the thermals · land by lantern light', W / 2, 146, 21, '#ffe9bd', 600);
  text('Three charts — Dawn Canyon · Ember Narrows · The Storm Atlas', W / 2, 178, 17, '#cfd6ee', 400);
  panel(W / 2 - 430, H - 74, 860, 52, 0.62);
  text('←→↑↓ / WASD / mouse / touch to steer · Shift throttle · Space brake · P pause', W / 2, H - 41, 17.5, '#ffe9bd', 600);
}

function draw() {
  buttons.length = 0;
  drawScene(ctx, { course, f, t, particles, flash });
  if (screen === 'play' || screen === 'pause') drawHud(ctx, { course, f });
  for (let i = 0; i < toasts.length; i++) {
    const x = toasts[i];
    ctx.globalAlpha = clamp(x.life, 0, 1);
    text(x.text, W / 2, 150 + i * 34, 23, x.color);
    ctx.globalAlpha = 1;
  }
  if (screen === 'cover') drawCover();
  else if (screen === 'menu') drawMenu();
  else if (screen === 'help') drawHelp();
  else if (screen === 'pause') {
    panel(W / 2 - 260, 216, 520, 288, 0.85);
    text('Paused', W / 2, 292, 42, '#ffd166');
    text('The canyon waits. P or Esc to resume.', W / 2, 336, 18, '#ffe9bd', 400);
    button('resume', 'Resume  (P)', W / 2 - 150, 366, 300, 54, true);
    button('menu', 'Abandon chart  (Esc)', W / 2 - 150, 434, 300, 50);
  }
  else if (screen === 'win') drawEnd(true);
  else if (screen === 'loss') drawEnd(false);
  if (screen === 'play') {
    text(sound.muted ? 'M sound off' : 'P pause · M mute · H help', W - 26, H - 18, 13.5, 'rgba(255,240,214,0.75)', 400, 'Georgia, serif', 'right');
  }
}

function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

// ---------- input ----------
function activate(id) {
  sound.ensure();
  if (id.startsWith('course')) start(Number(id.slice(6)));
  else if (id === 'help') { screen = 'help'; sound.click(); }
  else if (id === 'back' || id === 'menu') { screen = 'menu'; course = createCourse(seed, difficulty); f = newFlight(course); sound.click(); }
  else if (id === 'mute') { sound.muted = !sound.muted; sound.click(); }
  else if (id === 'resume') { screen = 'play'; sound.click(); }
  else if (id === 'again') start(difficulty);
}
function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
canvas.addEventListener('pointerdown', e => {
  sound.ensure();
  const p = canvasPos(e);
  const hit = buttons.find(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (hit) { activate(hit.id); return; }
  if (screen === 'play') pointer = p;
});
canvas.addEventListener('pointermove', e => { if (pointer) pointer = canvasPos(e); });
addEventListener('pointerup', () => { pointer = null; });
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
  keys.add(k);
  sound.ensure();
  if (screen === 'menu' && ['1', '2', '3'].includes(k)) start(Number(k) - 1);
  else if (k === 'h' && (screen === 'menu' || screen === 'play')) screen = 'help';
  else if (k === 'm') sound.muted = !sound.muted;
  else if ((k === 'p' || k === 'escape') && screen === 'play') screen = 'pause';
  else if ((k === 'p' || k === 'escape') && screen === 'pause') screen = k === 'p' ? 'play' : 'menu';
  else if (k === 'escape' && (screen === 'help' || screen === 'win' || screen === 'loss')) screen = 'menu';
  else if (k === 'r' && (screen === 'play' || screen === 'pause' || screen === 'win' || screen === 'loss')) start(difficulty);
  else if (k === 'enter' && screen === 'menu') start(0);
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

// ---------- deterministic screenshot modes ----------
function setupShot() {
  course = createCourse(seed, 1);
  f = newFlight(course);
  t = 4.2;
  if (shot === 'cover') {
    screen = 'cover';
    const r = course.rings[1];
    f.z = r.z - 300; f.x = r.x - 34; f.y = r.y + 8; f.bank = 0.34; f.pitch = 0.1;
    f.speed = 74; f.ringIdx = 1; f.ringsHit = 1; f.score = 1250; f.time = 24; f.heading = 13;
    course.rings[0].hit = true;
  } else if (shot === 'play') {
    screen = 'play';
    const r = course.rings[3];
    f.z = r.z - 250; f.x = r.x - 52; f.y = r.y + 8; f.bank = 0.48; f.pitch = 0.14;
    f.speed = 78; f.ringIdx = 3; f.ringsHit = 3; f.score = 2875; f.combo = 2;
    f.hull = 84; f.energy = 71; f.time = 47; f.heading = 16; f.thermal = 1;
    course.rings[0].hit = true; course.rings[1].hit = true; course.rings[2].hit = true;
    toast('◆ Dead centre! +400 · combo ×2', '#ffd166');
    for (let i = 0; i < 26; i++) {
      particles.push({ x: f.x + (i % 2 ? -34 : 34) + (i - 13) * 1.4, y: f.y - 2 - i * 0.7,
                       z: f.z - 10 - i * 13, vx: 0, vy: 0, vz: 0, life: 0.95 - i * 0.028, c: '255,240,220', r: 2.4 });
    }
  } else if (shot === 'win') {
    screen = 'win';
    const rw = course.runway;
    f.z = rw.z + 120; f.x = rw.x; f.y = 62; f.bank = 0.06; f.pitch = 0.04;
    f.ringIdx = course.rings.length; f.ringsHit = course.rings.length - 1;
    course.rings.forEach((r, i) => { r.hit = i < course.rings.length - 1; r.missed = !r.hit; });
    f.score = 6840; f.bestCombo = 4; f.dustGot = 23; f.hull = 76; f.energy = 38; f.time = 118;
    f.landed = true;
  } else if (shot === 'loss') {
    screen = 'loss';
    const s = course.storms[0];
    f.z = s.z - 190; f.x = s.x + 20; f.y = s.y; f.bank = -0.55; f.pitch = -0.3;
    f.ringIdx = 4; f.ringsHit = 3; f.score = 2140; f.bestCombo = 2; f.dustGot = 9;
    f.hull = 0; f.energy = 22; f.time = 63;
    f.cause = 'The lantern frame gave out under the weather.';
    course.rings.forEach((r, i) => { if (i < 3) r.hit = true; if (i === 3) r.missed = true; });
    flash = 0.55;
  }
  draw();
}
if (shot) setupShot();
else { say('Updraft Atlas. Pick a chart: press 1, 2 or 3.'); requestAnimationFrame(frame); }
