// Updraft Atlas — pure flight model. No DOM, no canvas: course generation,
// terrain height, physics, ring scoring and collisions live here so the same
// code can be unit-tested in Node and driven by the browser shell in main.js.
import { mulberry32, clamp } from './rng.js';

export const COURSES = [
  { id: 0, name: 'Dawn Canyon', rings: 8, ringR: 26, storms: 4, spires: 7, par: 95, wind: 2.2,
    blurb: 'A gentle first chart: wide rings over a waking river.' },
  { id: 1, name: 'Ember Narrows', rings: 11, ringR: 21, storms: 8, spires: 13, par: 120, wind: 4.5,
    blurb: 'Tighter gates, crosswind gusts and storm cells in the narrows.' },
  { id: 2, name: 'The Storm Atlas', rings: 14, ringR: 17, storms: 13, spires: 20, par: 150, wind: 7,
    blurb: 'The full chart: small rings, hard weather, no spare lantern oil.' },
];

// Terrain: a river channel winding between raised banks. Deterministic in
// (x, z) so rendering, collision and screenshots always agree.
export function riverCenter(z) { return Math.sin(z * 0.004) * 90 + Math.sin(z * 0.0013 + 2) * 60; }
export function terrainHeight(x, z) {
  const d = Math.abs(x - riverCenter(z));
  const bank = Math.pow(clamp((d - 55) / 240, 0, 1), 1.6) * 150;
  const hills = Math.sin(x * 0.011 + z * 0.006) * 9 + Math.cos(z * 0.009 - x * 0.004) * 7;
  const ridge = Math.pow(clamp((d - 260) / 320, 0, 1), 1.3) * 190;
  return -6 + bank + hills * clamp(d / 120, 0.15, 1) + ridge;
}

export function createCourse(seed, difficulty) {
  const cfg = COURSES[difficulty] || COURSES[0];
  const rnd = mulberry32(seed * 7919 + difficulty * 104729 + 13);
  const rings = [];
  let z = 420, x = riverCenter(z), y = 95;
  for (let i = 0; i < cfg.rings; i++) {
    z += 330 + rnd() * 170;
    x = clamp(riverCenter(z) + (rnd() - 0.5) * 230, -260, 260);
    y = clamp(y + (rnd() - 0.5) * 95, 55, 185);
    rings.push({ x, y, z, r: cfg.ringR, hit: false, missed: false });
  }
  const finishZ = z + 520;
  const thermals = [], storms = [], spires = [], dust = [];
  for (let i = 0; i < cfg.rings + 3; i++) {
    const tz = 300 + rnd() * (finishZ - 500);
    thermals.push({ x: riverCenter(tz) + (rnd() - 0.5) * 260, z: tz, r: 42 + rnd() * 26 });
  }
  for (let i = 0; i < cfg.storms; i++) {
    const sz = 700 + rnd() * (finishZ - 1000);
    storms.push({ x: riverCenter(sz) + (rnd() - 0.5) * 330, y: 80 + rnd() * 110, z: sz, r: 34 + rnd() * 22 });
  }
  for (let i = 0; i < cfg.spires; i++) {
    const sz = 650 + rnd() * (finishZ - 900);
    const sx = riverCenter(sz) + (rnd() < 0.5 ? -1 : 1) * (70 + rnd() * 190);
    spires.push({ x: sx, z: sz, h: terrainHeight(sx, sz) + 55 + rnd() * 85, r: 15 + rnd() * 10 });
  }
  for (let i = 0; i < cfg.rings * 6; i++) {
    const dz = 350 + rnd() * (finishZ - 600);
    dust.push({ x: riverCenter(dz) + (rnd() - 0.5) * 300, y: 50 + rnd() * 150, z: dz, taken: false });
  }
  return { cfg, seed, difficulty, rings, thermals, storms, spires, dust,
           runway: { x: riverCenter(finishZ), z: finishZ, len: 340, w: 34 },
           length: finishZ + 420 };
}

export function newFlight(course) {
  return { x: riverCenter(0), y: 105, z: 0, vx: 0, vy: 0, speed: 62, bank: 0, pitch: 0,
           heading: 0, hull: 100, energy: 100, score: 0, combo: 0, bestCombo: 0,
           ringIdx: 0, ringsHit: 0, dustGot: 0, time: 0, hurtCd: 0, thermal: 0,
           landed: false, crashed: false, cause: '' };
}

// One physics step. input: {steerX, steerY, throttle} each in [-1, 1].
// Returns a list of event strings: ring, ring-center, ring-missed, dust,
// thermal, storm, spire, ground, landed, crashed.
export function stepFlight(f, input, dt, course) {
  const events = [];
  const cfg = course.cfg;
  f.time += dt;
  f.hurtCd = Math.max(0, f.hurtCd - dt);
  const targetSpeed = 62 + input.throttle * 34;
  f.speed += clamp(targetSpeed - f.speed, -26 * dt, 18 * dt);
  const wind = Math.sin(f.time * 0.35 + f.z * 0.001) * cfg.wind;
  f.bank += clamp(input.steerX * 0.95 - f.bank, -3.2 * dt, 3.2 * dt);
  f.pitch += clamp(input.steerY * 0.62 - f.pitch, -2.6 * dt, 2.6 * dt);
  f.vx = f.bank * f.speed * 0.62 + wind;
  // Lift comes from speed; diving trades height for speed, climbing bleeds it.
  f.vy = f.pitch * f.speed * 0.55 - Math.max(0, 46 - f.speed) * 0.55;
  f.thermal = 0;
  for (const t of course.thermals) {
    const dx = f.x - t.x, dz = f.z - t.z;
    if (dx * dx + dz * dz < t.r * t.r && f.y < 240) {
      f.thermal = 1; f.vy += 26; f.energy = Math.min(100, f.energy + 7 * dt);
    }
  }
  // Thermal state is reported via f.thermal so physics stays deterministic.
  const prevZ = f.z;
  f.x = clamp(f.x + f.vx * dt, -520, 520);
  f.y += f.vy * dt;
  f.z += f.speed * dt;
  f.heading = ((f.bank * 38 + 360) % 360);
  f.energy -= dt * (1.05 + Math.max(0, input.throttle) * 0.9);
  if (f.y > 265) { f.y = 265; f.vy = Math.min(f.vy, 0); }

  // Target ring: judged on the frame the glider crosses the ring plane.
  const ring = course.rings[f.ringIdx];
  if (ring && prevZ < ring.z && f.z >= ring.z) {
    const off = Math.hypot(f.x - ring.x, f.y - ring.y);
    if (off <= ring.r) {
      ring.hit = true; f.ringsHit++;
      const center = off <= ring.r * 0.38;
      f.combo = center ? f.combo + 1 : 0;
      f.bestCombo = Math.max(f.bestCombo, f.combo);
      f.score += center ? 300 + f.combo * 50 : 150;
      f.energy = Math.min(100, f.energy + 6);
      events.push(center ? 'ring-center' : 'ring');
    } else {
      ring.missed = true; f.combo = 0; f.score = Math.max(0, f.score - 40);
      events.push('ring-missed');
    }
    f.ringIdx++;
  }
  for (const d of course.dust) {
    if (!d.taken && Math.abs(d.z - f.z) < 14 && Math.hypot(d.x - f.x, d.y - f.y) < 17) {
      d.taken = true; f.dustGot++; f.score += 25;
      f.energy = Math.min(100, f.energy + 2.5); events.push('dust');
    }
  }
  if (f.hurtCd <= 0) {
    for (const s of course.storms) {
      if (Math.abs(s.z - f.z) < 16 && Math.hypot(s.x - f.x, s.y - f.y) < s.r) {
        f.hull -= 16; f.hurtCd = 1.1; f.combo = 0; f.vy -= 14; events.push('storm'); break;
      }
    }
    if (f.hurtCd <= 0) for (const s of course.spires) {
      if (Math.abs(s.z - f.z) < 13 && Math.abs(s.x - f.x) < s.r && f.y < s.h) {
        f.hull -= 24; f.hurtCd = 1.1; f.combo = 0; f.y = s.h + 8; events.push('spire'); break;
      }
    }
  }
  // Landing: all rings judged, low and slow-ish over the runway strip.
  const rw = course.runway;
  if (f.ringIdx >= course.rings.length && f.z > rw.z - 40 && f.z < rw.z + rw.len) {
    if (Math.abs(f.x - rw.x) < rw.w && f.y < terrainHeight(rw.x, f.z) + 26) {
      f.landed = true;
      const timeBonus = Math.max(0, Math.round((cfg.par * 1.6 - f.time) * 4));
      f.score += 500 + Math.round(f.hull) * 3 + timeBonus;
      events.push('landed');
      return events;
    }
  }
  const ground = terrainHeight(f.x, f.z);
  if (f.y <= ground + 5) {
    f.y = ground + 5;
    if (f.vy < -16 || f.speed > 88) { f.crashed = true; f.cause = 'You came down too hard on the canyon floor.'; events.push('crashed'); }
    else { f.hull -= 30 * dt; f.vy = 4; if (f.hurtCd <= 0) { events.push('ground'); f.hurtCd = 0.8; } }
  }
  if (f.hull <= 0) { f.crashed = true; f.cause = 'The lantern frame gave out under the weather.'; events.push('crashed'); }
  if (f.energy <= 0 && f.y < ground + 34) {
    f.crashed = true; f.cause = 'The lantern oil ran dry far from the runway.'; events.push('crashed');
  }
  if (f.z > course.length) {
    f.crashed = true; f.cause = 'You overshot the chart and the light faded.'; events.push('crashed');
  }
  return events;
}

export function grade(f, course) {
  const frac = f.ringsHit / course.rings.length;
  if (f.landed && frac === 1 && f.hull > 70) return 'S — Master Cartographer';
  if (f.landed && frac >= 0.8) return 'A — Atlas Keeper';
  if (f.landed && frac >= 0.55) return 'B — Chart Runner';
  if (f.landed) return 'C — Safe Arrival';
  return '— Unfinished Chart';
}
