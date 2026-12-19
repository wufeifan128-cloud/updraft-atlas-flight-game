// Updraft Atlas — chase-view renderer. Pseudo-3D projection over a
// deterministic canyon: terrain mesh, river, rings, thermals, storm cells,
// rock spires, runway, the lantern glider in frame, and a lit instrument HUD
// (altitude / speed tapes, heading compass, artificial horizon).
import { terrainHeight, riverCenter } from './world.js';
import { clamp, lerp, hash2 } from './rng.js';

export const W = 1280, H = 720;
const HORIZON = 300;

function project(cam, x, y, z) {
  const dz = z - cam.z;
  if (dz < 6) return null;
  const s = 620 / dz;
  return { x: W / 2 + (x - cam.x) * s, y: HORIZON + (cam.y - y) * s * 0.92, s, dz };
}
function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
function mix(a, b, t) { return [0, 1, 2].map(i => Math.round(lerp(a[i], b[i], t))); }
function css(c, a = 1) { return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }

export function drawScene(ctx, st) {
  const { course, f, t, particles, flash } = st;
  const cam = { x: f.x * 0.82, y: f.y + 17, z: f.z - 46 };
  // Dawn sky gradient + sun + distant peaks.
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON + 130);
  sky.addColorStop(0, '#1c2a5e'); sky.addColorStop(0.45, '#4a4a8a');
  sky.addColorStop(0.78, '#c96f4a'); sky.addColorStop(1, '#f2b879');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  const sunX = W * 0.68 - f.bank * 60, sunY = HORIZON - 62;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
  glow.addColorStop(0, 'rgba(255,236,190,0.95)'); glow.addColorStop(0.25, 'rgba(255,190,110,0.45)');
  glow.addColorStop(1, 'rgba(255,170,90,0)');
  ctx.fillStyle = glow; ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(sunX, sunY, 27, 0, 7); ctx.fill();
  for (let layer = 0; layer < 2; layer++) {
    ctx.fillStyle = layer ? 'rgba(58,52,96,0.85)' : 'rgba(84,70,118,0.55)';
    ctx.beginPath(); ctx.moveTo(0, HORIZON + 26);
    for (let i = 0; i <= 16; i++) {
      const px = (i / 16) * W;
      const ph = 46 + hash2(i * 7 + layer * 31, 3) * (layer ? 86 : 130) + Math.sin(i * 1.7 + layer) * 16;
      ctx.lineTo(px, HORIZON + 26 - ph + f.bank * (i - 8) * 2.2);
    }
    ctx.lineTo(W, HORIZON + 26); ctx.closePath(); ctx.fill();
  }
  // Clouds drifting past at altitude.
  for (let i = 0; i < 14; i++) {
    const cz = Math.floor(cam.z / 420) * 420 + i * 420;
    const cx = riverCenter(cz) + (hash2(i, Math.floor(cz / 420)) - 0.5) * 900;
    const p = project(cam, cx, 262 + hash2(i, 9) * 55, cz + 420);
    if (!p || p.x < -260 || p.x > W + 260) continue;
    const r = Math.min(150, 82 * p.s);
    ctx.fillStyle = 'rgba(255,224,196,0.34)';
    for (const [ox, oy, orr] of [[0, 0, 1], [-0.7, 0.14, 0.66], [0.72, 0.12, 0.72], [0.1, -0.24, 0.6]]) {
      ctx.beginPath(); ctx.ellipse(p.x + ox * r, p.y + oy * r * 0.4, r * orr, r * 0.3 * orr, 0, 0, 7); ctx.fill();
    }
  }
  drawTerrain(ctx, cam, f);
  drawRunway(ctx, cam, course);
  // World objects far-to-near.
  const objs = [];
  course.spires.forEach(s => objs.push({ z: s.z, kind: 'spire', o: s }));
  course.thermals.forEach(s => objs.push({ z: s.z, kind: 'thermal', o: s }));
  course.storms.forEach(s => objs.push({ z: s.z, kind: 'storm', o: s }));
  course.dust.forEach(s => { if (!s.taken) objs.push({ z: s.z, kind: 'dust', o: s }); });
  course.rings.forEach((s, i) => objs.push({ z: s.z, kind: 'ring', o: s, i }));
  objs.sort((a, b) => b.z - a.z);
  for (const it of objs) {
    if (it.z < cam.z + 85 || it.z > cam.z + 2400) continue;
    if (it.kind === 'spire') drawSpire(ctx, cam, it.o);
    else if (it.kind === 'thermal') drawThermal(ctx, cam, it.o, t);
    else if (it.kind === 'storm') drawStorm(ctx, cam, it.o, t);
    else if (it.kind === 'dust') drawDust(ctx, cam, it.o, t);
    else drawRing(ctx, cam, it.o, it.i === f.ringIdx, t);
  }
  // Particles (contrail, sparks, stardust bursts).
  for (const p of particles) {
    const q = project(cam, p.x, p.y, p.z);
    if (!q) continue;
    ctx.fillStyle = `rgba(${p.c},${clamp(p.life, 0, 1) * 0.85})`;
    ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(1, p.r * q.s), 0, 7); ctx.fill();
  }
  drawGlider(ctx, f, t);
  if (flash > 0) { ctx.fillStyle = `rgba(255,70,50,${flash * 0.28})`; ctx.fillRect(0, 0, W, H); }
  if (f.thermal) {
    ctx.fillStyle = 'rgba(255,214,140,0.10)'; ctx.fillRect(0, 0, W, H);
  }
}

function drawTerrain(ctx, cam, f) {
  const rows = 30, cols = 20, spanX = 1500;
  const z0 = Math.floor(cam.z / 55) * 55;
  const grid = [];
  for (let r = 0; r <= rows; r++) {
    const z = cam.z + 30 + Math.pow(r / rows, 1.65) * 2350;
    const row = [];
    for (let c = 0; c <= cols; c++) {
      const x = cam.x - spanX / 2 + (c / cols) * spanX;
      row.push({ x, y: terrainHeight(x, z), z, p: project(cam, x, terrainHeight(x, z), z) });
    }
    grid.push(row);
  }
  for (let r = rows - 1; r >= 0; r--) {
    for (let c = 0; c < cols; c++) {
      const a = grid[r][c], b = grid[r][c + 1], d = grid[r + 1][c + 1], e = grid[r + 1][c];
      if (!a.p || !b.p || !d.p || !e.p) continue;
      const hgt = (a.y + d.y) / 2;
      const riverD = Math.abs(a.x - riverCenter(a.z));
      let col;
      if (hgt < 2 && riverD < 62) col = mix([38, 110, 140], [120, 200, 215], clamp((hgt + 8) / 12, 0, 1));
      else if (hgt < 26) col = mix([86, 128, 74], [150, 148, 92], clamp(hgt / 30, 0, 1));
      else if (hgt < 105) col = mix([156, 116, 78], [196, 140, 96], clamp((hgt - 26) / 80, 0, 1));
      else col = mix([178, 128, 104], [232, 214, 196], clamp((hgt - 105) / 150, 0, 1));
      const shade = 0.91 + hash2(Math.floor(a.x / 75), Math.floor(a.z / 55)) * 0.17;
      const fog = clamp((a.z - cam.z) / 2350, 0, 1) * 0.42;
      col = mix(col.map(v => v * shade), [226, 168, 128], fog);
      poly(ctx, [a.p, b.p, d.p, e.p], css(col));
    }
  }
  // Pine silhouettes on the near banks.
  for (let i = 0; i < 46; i++) {
    const tz = z0 + hash2(i, Math.floor(z0 / 55)) * 1500 + 60;
    const side = hash2(i, 41) < 0.5 ? -1 : 1;
    const tx = riverCenter(tz) + side * (95 + hash2(i, 7) * 260);
    const ty = terrainHeight(tx, tz);
    const p = project(cam, tx, ty, tz);
    if (!p || p.x < -40 || p.x > W + 40) continue;
    const s = 15 * p.s;
    ctx.fillStyle = 'rgba(30,64,44,0.92)';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - s * 2.1); ctx.lineTo(p.x - s * 0.55, p.y); ctx.lineTo(p.x + s * 0.55, p.y);
    ctx.closePath(); ctx.fill();
  }
}

function drawRunway(ctx, cam, course) {
  const rw = course.runway;
  const gy = z => terrainHeight(rw.x, z) + 1.5;
  const c1 = project(cam, rw.x - rw.w, gy(rw.z), rw.z), c2 = project(cam, rw.x + rw.w, gy(rw.z), rw.z);
  const c3 = project(cam, rw.x + rw.w, gy(rw.z + rw.len), rw.z + rw.len);
  const c4 = project(cam, rw.x - rw.w, gy(rw.z + rw.len), rw.z + rw.len);
  if (!c1 || !c2 || !c3 || !c4) return;
  poly(ctx, [c1, c2, c3, c4], '#3c414d');
  for (let i = 0; i < 7; i++) {
    const z = rw.z + 24 + i * 46;
    const a = project(cam, rw.x, gy(z), z), b = project(cam, rw.x, gy(z + 22), z + 22);
    if (a && b) { ctx.strokeStyle = 'rgba(255,240,200,0.9)'; ctx.lineWidth = Math.max(1, 3.4 * a.s);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
  for (let i = 0; i < 8; i++) {
    const z = rw.z + i * 48;
    for (const sx of [-1, 1]) {
      const p = project(cam, rw.x + sx * (rw.w + 5), gy(z) + 3, z);
      if (p) { ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.4, 2.6 * p.s), 0, 7); ctx.fill(); }
    }
  }
}

function drawRing(ctx, cam, ring, isTarget, t) {
  const p = project(cam, ring.x, ring.y, ring.z);
  if (!p) return;
  const r = ring.r * p.s;
  const done = ring.hit || ring.missed;
  ctx.save();
  ctx.globalAlpha = done ? 0.28 : 1;
  ctx.lineWidth = Math.max(2, r * 0.11);
  ctx.strokeStyle = ring.hit ? '#7fe0a8' : ring.missed ? '#8a8fa3' : isTarget ? '#ffd166' : 'rgba(255,190,110,0.75)';
  if (isTarget && !done) { ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 26 + Math.sin(t * 5) * 8; }
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineWidth = Math.max(1, r * 0.035);
  ctx.strokeStyle = 'rgba(255,246,220,0.9)';
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.86, 0, 7); ctx.stroke();
  // Lanterns on the rim.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + t * (isTarget ? 0.7 : 0.15);
    ctx.fillStyle = isTarget && !done ? '#ffe9b0' : '#d9c9a8';
    ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, Math.max(1.6, r * 0.07), 0, 7); ctx.fill();
  }
  if (isTarget && !done && r > 12) {
    ctx.fillStyle = 'rgba(255,241,205,0.95)';
    ctx.font = `700 ${Math.max(13, r * 0.34)}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.fillText('◆', p.x, p.y + r * 0.12);
  }
  ctx.restore();
}

function drawThermal(ctx, cam, th, t) {
  const base = terrainHeight(th.x, th.z);
  const p = project(cam, th.x, base + 90, th.z);
  if (!p) return;
  const r = th.r * p.s;
  const g = ctx.createLinearGradient(0, p.y - 130 * p.s, 0, p.y + 130 * p.s);
  g.addColorStop(0, 'rgba(255,220,150,0)'); g.addColorStop(0.5, 'rgba(255,220,150,0.20)');
  g.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r, 140 * p.s, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,230,170,0.55)'; ctx.lineWidth = Math.max(1, 2 * p.s);
  for (let i = 0; i < 3; i++) {
    const ph = ((t * 0.55 + i / 3) % 1);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + (0.5 - ph) * 240 * p.s, r * (0.35 + ph * 0.6), 16 * p.s, 0, 0, 7);
    ctx.globalAlpha = 1 - ph; ctx.stroke(); ctx.globalAlpha = 1;
  }
}

function drawStorm(ctx, cam, s, t) {
  const p = project(cam, s.x, s.y, s.z);
  if (!p) return;
  const r = s.r * p.s;
  for (const [ox, oy, orr, shade] of [[0, 0, 1, '#3a3f5c'], [-0.62, 0.16, 0.7, '#454b6e'], [0.62, 0.14, 0.74, '#333856'], [0.05, -0.34, 0.66, '#4d5478']]) {
    ctx.fillStyle = shade;
    ctx.beginPath(); ctx.ellipse(p.x + ox * r, p.y + oy * r, r * orr, r * 0.62 * orr, 0, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(170,190,235,0.5)'; ctx.lineWidth = Math.max(1, 1.6 * p.s);
  for (let i = 0; i < 7; i++) {
    const rx = p.x + (hash2(i, Math.floor(s.z)) - 0.5) * r * 1.5;
    const ry = p.y + r * 0.4 + ((t * 260 + i * 37) % Math.max(10, r * 1.1));
    ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 4 * p.s, ry + 13 * p.s); ctx.stroke();
  }
  if (Math.sin(t * 2.3 + s.z) > 0.86) {
    ctx.strokeStyle = '#ffe98a'; ctx.lineWidth = Math.max(1.4, 3 * p.s);
    ctx.beginPath();
    let lx = p.x, ly = p.y + r * 0.3;
    ctx.moveTo(lx, ly);
    for (let i = 0; i < 4; i++) { lx += (hash2(i, Math.floor(t * 9)) - 0.5) * r * 0.5; ly += r * 0.34; ctx.lineTo(lx, ly); }
    ctx.stroke();
  }
}

function drawSpire(ctx, cam, s) {
  const base = terrainHeight(s.x, s.z) - 4;
  const tip = project(cam, s.x, s.h, s.z);
  const bl = project(cam, s.x - s.r, base, s.z), br = project(cam, s.x + s.r, base, s.z);
  if (!tip || !bl || !br) return;
  poly(ctx, [bl, tip, br], '#7a5a48');
  const mid = project(cam, s.x + s.r * 0.2, (s.h + base) / 2, s.z);
  if (mid) poly(ctx, [tip, br, mid], '#93705a');
  ctx.fillStyle = '#e8dcc8';
  ctx.beginPath(); ctx.arc(tip.x, tip.y + 3, clamp(s.r * 0.22 * tip.s, 1.5, 7), 0, 7); ctx.fill();
}

function drawDust(ctx, cam, d, t) {
  const p = project(cam, d.x, d.y + Math.sin(t * 2.4 + d.z) * 3, d.z);
  if (!p) return;
  const r = clamp(3.4 * p.s, 1.6, 8.5);
  ctx.fillStyle = '#ffe9a8';
  ctx.shadowColor = '#ffcf6e'; ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - r * 1.7); ctx.lineTo(p.x + r * 0.55, p.y); ctx.lineTo(p.x, p.y + r * 1.7);
  ctx.lineTo(p.x - r * 0.55, p.y); ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
}

function drawGlider(ctx, f, t) {
  const cx = W / 2 + f.bank * 46, cy = H * 0.66 - f.pitch * 54 + Math.sin(t * 2.1) * 3;
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(f.bank * 0.52);
  const wing = 235 - Math.abs(f.bank) * 42;
  // Lantern glow under the fuselage.
  const glow = ctx.createRadialGradient(0, 16, 2, 0, 16, 120);
  glow.addColorStop(0, 'rgba(255,205,110,0.5)'); glow.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = glow; ctx.fillRect(-130, -90, 260, 220);
  // Wings with ribbed canvas + painted sun stripes.
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(0, 0, side * wing, 0);
    grad.addColorStop(0, '#b5502f'); grad.addColorStop(0.55, '#d97b43'); grad.addColorStop(1, '#e8a558');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 14, -8);
    ctx.quadraticCurveTo(side * wing * 0.6, -26 - f.pitch * 10, side * wing, 6 + Math.abs(f.bank) * 16);
    ctx.quadraticCurveTo(side * wing * 0.55, 20, side * 16, 14);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,40,24,0.45)'; ctx.lineWidth = 2;
    for (let i = 1; i <= 5; i++) {
      const u = i / 6;
      ctx.beginPath();
      ctx.moveTo(side * (16 + wing * u * 0.92), -10 + u * 12);
      ctx.lineTo(side * (16 + wing * u * 0.92), 12 - u * 2);
      ctx.stroke();
    }
    // Wingtip lantern.
    ctx.fillStyle = '#ffe2a0'; ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.arc(side * wing, 6 + Math.abs(f.bank) * 16, 6.5, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
  }
  // Tail.
  ctx.fillStyle = '#a34a2c';
  ctx.beginPath(); ctx.moveTo(-52, 44); ctx.lineTo(52, 44); ctx.lineTo(30, 58); ctx.lineTo(-30, 58); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c65f36';
  ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(9, 52); ctx.lineTo(-9, 52); ctx.closePath(); ctx.fill();
  // Fuselage + cockpit + pilot scarf.
  const body = ctx.createLinearGradient(-20, 0, 20, 0);
  body.addColorStop(0, '#7c3b26'); body.addColorStop(0.5, '#c97a4a'); body.addColorStop(1, '#7c3b26');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(0, 12, 21, 52, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#2c3550';
  ctx.beginPath(); ctx.ellipse(0, -6, 13.5, 20, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(190,225,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-4, -13, 5, 9, -0.3, 0, 7); ctx.fill();
  ctx.strokeStyle = '#e8c96a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(6, 4);
  ctx.quadraticCurveTo(26 + Math.sin(t * 7) * 6, 22, 20 + Math.sin(t * 7 + 1) * 9, 44);
  ctx.stroke();
  // Propeller blur at the nose.
  ctx.fillStyle = 'rgba(240,230,210,0.20)';
  ctx.beginPath(); ctx.ellipse(0, -40, 58, 11, t * 2.4 % 0.6 - 0.3, 0, 7); ctx.fill();
  ctx.fillStyle = '#5a3220';
  ctx.beginPath(); ctx.arc(0, -40, 7, 0, 7); ctx.fill();
  ctx.restore();
}

// ---------- HUD ----------
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16,20,38,0.72)';
  ctx.strokeStyle = 'rgba(255,205,130,0.55)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
}
function tape(ctx, x, y, w, h, value, step, label, unit) {
  panel(ctx, x, y, w, h);
  ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.clip();
  ctx.fillStyle = '#ffe9bd'; ctx.font = '700 13px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + 19);
  const mid = y + h / 2 + 8;
  const base = Math.round(value / step) * step;
  ctx.font = '600 14px ui-monospace, monospace';
  for (let i = -4; i <= 4; i++) {
    const v = base + i * step;
    const yy = mid - (v - value) / step * 34;
    if (yy < y + 30 || yy > y + h - 40) continue;
    ctx.fillStyle = 'rgba(255,233,189,0.85)';
    ctx.fillText(String(Math.max(0, v)), x + w / 2, yy + 5);
    ctx.fillRect(x + 8, yy, 12, 2); ctx.fillRect(x + w - 20, yy, 12, 2);
  }
  ctx.fillStyle = '#ffb347';
  ctx.beginPath(); ctx.moveTo(x + 2, mid); ctx.lineTo(x + 14, mid - 7); ctx.lineTo(x + 14, mid + 7); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + w - 2, mid); ctx.lineTo(x + w - 14, mid - 7); ctx.lineTo(x + w - 14, mid + 7); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(16,20,38,0.92)';
  ctx.beginPath(); ctx.roundRect(x + 6, y + h - 34, w - 12, 27, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,130,0.55)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#fff6df'; ctx.font = '700 17px ui-monospace, monospace';
  ctx.fillText(`${Math.round(value)}${unit}`, x + w / 2, y + h - 15);
  ctx.restore();
}
function bar(ctx, x, y, w, frac, color, label) {
  ctx.fillStyle = 'rgba(16,20,38,0.72)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 17, 8); ctx.fill();
  ctx.fillStyle = color;
  const fillW = Math.max(0, (w - 4) * clamp(frac, 0, 1));
  ctx.beginPath(); ctx.roundRect(x + 2, y + 2, fillW, 13, 6); ctx.fill();
  ctx.font = '700 11.5px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillStyle = '#16203c'; ctx.fillText(label, x + 9, y + 13);
  ctx.save(); ctx.beginPath(); ctx.rect(x + 2 + fillW, y, w - fillW, 17); ctx.clip();
  ctx.fillStyle = '#ffe9bd'; ctx.fillText(label, x + 9, y + 13); ctx.restore();
}

export function drawHud(ctx, st) {
  const { course, f } = st;
  const alt = Math.max(0, Math.round((f.y - terrainHeight(f.x, f.z)) * 3));
  const spd = Math.round(f.speed * 1.9);
  tape(ctx, 22, 196, 96, 300, alt, 50, 'ALTITUDE', ' ft');
  tape(ctx, W - 118, 196, 96, 300, spd, 20, 'AIRSPEED', ' kt');
  // Heading compass strip.
  panel(ctx, W / 2 - 230, 16, 460, 46);
  ctx.save(); ctx.beginPath(); ctx.roundRect(W / 2 - 230, 16, 460, 46, 12); ctx.clip();
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const hd = ((Math.round(f.heading / 15) * 15 + d) % 360 + 360) % 360;
    const xx = W / 2 + (d - (f.heading % 15)) * 6.4;
    ctx.fillStyle = names[hd] ? '#ffd166' : 'rgba(255,233,189,0.7)';
    ctx.font = names[hd] ? '700 17px Georgia, serif' : '600 12px ui-monospace, monospace';
    ctx.fillText(names[hd] || String(hd), xx, 46);
    ctx.fillRect(xx - 1, 50, 2, 7);
  }
  ctx.fillStyle = '#ffb347';
  ctx.beginPath(); ctx.moveTo(W / 2, 62); ctx.lineTo(W / 2 - 8, 50); ctx.lineTo(W / 2 + 8, 50); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffe9bd'; ctx.font = '700 13px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(`HEADING ${String(Math.round(f.heading)).padStart(3, '0')}°`, W / 2, 80);
  // Score block.
  panel(ctx, 22, 16, 252, 104);
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffd166';
  ctx.font = '700 15px Georgia, serif'; ctx.fillText(course.cfg.name.toUpperCase(), 40, 42);
  ctx.fillStyle = '#fff6df'; ctx.font = '700 30px ui-monospace, monospace';
  ctx.fillText(String(f.score).padStart(6, '0'), 40, 76);
  ctx.font = '600 14.5px Georgia, serif'; ctx.fillStyle = '#ffe9bd';
  const mm = Math.floor(f.time / 60), ss = String(Math.floor(f.time % 60)).padStart(2, '0');
  ctx.fillText(`Rings ${f.ringsHit}/${course.rings.length}   ⏱ ${mm}:${ss}${f.combo > 1 ? `   Combo ×${f.combo}` : ''}`, 40, 102);
  // Hull + lantern oil.
  bar(ctx, W - 274, 16, 252, f.hull / 100, f.hull > 35 ? '#7fe0a8' : '#ff7a5c', `HULL ${Math.max(0, Math.round(f.hull))}%`);
  bar(ctx, W - 274, 40, 252, f.energy / 100, '#ffd166', `LANTERN OIL ${Math.max(0, Math.round(f.energy))}%`);
  bar(ctx, W - 274, 64, 252, clamp(f.ringIdx / course.rings.length, 0, 1), '#8ec9e8',
      f.ringIdx < course.rings.length ? `CHART ${f.ringIdx}/${course.rings.length} GATES` : 'CHART COMPLETE — LAND!');
  // Artificial horizon.
  const hx = W - 82, hy = 548, hr = 46;
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, 7); ctx.clip();
  ctx.translate(hx, hy); ctx.rotate(-f.bank * 0.8);
  ctx.fillStyle = '#5a7fc9'; ctx.fillRect(-hr, -hr + f.pitch * 34, hr * 2, hr);
  ctx.fillStyle = '#8a5a3a'; ctx.fillRect(-hr, f.pitch * 34, hr * 2, hr);
  ctx.fillStyle = '#fff6df'; ctx.fillRect(-hr, f.pitch * 34 - 1.5, hr * 2, 3);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,205,130,0.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hx - 26, hy); ctx.lineTo(hx - 8, hy); ctx.lineTo(hx, hy + 7);
  ctx.lineTo(hx + 8, hy); ctx.lineTo(hx + 26, hy); ctx.stroke();
  ctx.fillStyle = '#ffe9bd'; ctx.font = '700 11px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', hx, hy + hr + 17);
  // Target guidance.
  const target = course.rings[f.ringIdx];
  ctx.font = '700 16px Georgia, serif';
  if (target) {
    const dist = Math.max(0, Math.round(target.z - f.z));
    const dx = target.x - f.x, dy = target.y - f.y;
    const arrow = Math.abs(dx) > 34 ? (dx > 0 ? '▶' : '◀') : Math.abs(dy) > 26 ? (dy > 0 ? '▲ climb' : '▼ dive') : '◆ on line';
    panel(ctx, W / 2 - 170, H - 58, 340, 42);
    ctx.fillStyle = '#ffe9bd'; ctx.textAlign = 'center';
    ctx.fillText(`Next ring ${f.ringIdx + 1} · ${dist} m · ${arrow}`, W / 2, H - 31);
  } else {
    panel(ctx, W / 2 - 230, H - 58, 460, 42);
    ctx.fillStyle = '#a8ecc0'; ctx.textAlign = 'center';
    ctx.fillText('✈ Runway ahead — come in low over the lanterns and land', W / 2, H - 31);
  }
  if (f.thermal) {
    ctx.fillStyle = '#ffe9a8'; ctx.font = '700 19px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('↑ UPDRAFT — rising, lantern oil refilling', W / 2, 112);
  }
}
