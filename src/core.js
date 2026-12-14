// Loop Rocket core: track geometry and car physics. No three.js here, so it runs in node for tuning.
const V3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
};

const PHYS = {
  g: 9.8,          // gravity, units per second squared (1 unit is about 4 cm of toy track)
  roll: 0.03,     // rolling friction, times normal force
  drag: 0.0016,    // air drag
  brake: 0.5,     // extra friction on the felt brake strip
  launchMin: 6,    // launcher speed at no charge
  launchMax: 17.5,   // launcher speed at full charge
  boostKick: 3,  // speed a booster adds
  boostMax: 22,    // boosters stop adding above this
  boostGrip: 9,    // how hard the wheels pull toward their target
  wallSafe: 3.2    // slower than this at the end wall is a bounce, faster flips over it
};

// Track pieces. A later track builder can produce this list.
const DEFAULT_TRACK = [
  { t: 'straight', len: 6, zone: 'launcher' },
  { t: 'straight', len: 10 },
  { t: 'straight', len: 3.2, zone: 'booster' },
  { t: 'straight', len: 6 },
  { t: 'turn', r: 7, deg: -180 },
  { t: 'straight', len: 5 },
  { t: 'straight', len: 3.2, zone: 'booster' },
  { t: 'straight', len: 9 },
  { t: 'loop', r: 3.8, shift: 2.0 },
  { t: 'straight', len: 7 },
  { t: 'straight', len: 0.6, zone: 'finish' },
  { t: 'turn', r: 9, deg: -60 },
  { t: 'straight', len: 20, zone: 'brake', target: 17 },
  { t: 'straight', len: 0.4, zone: 'wall' }
];

function buildTrack(pieces, opts = {}) {
  const ds = opts.ds || 0.1;
  const Y = [0, 1, 0];
  let pos = opts.start ? opts.start.slice() : [0, 0, 0];
  let psi = opts.heading || 0;
  const dense = []; // {p, r (right hint), h (heading dir), zone, piece}
  const heading = a => [Math.sin(a), 0, -Math.cos(a)];
  const rightOf = a => V3.cross(heading(a), Y);
  pieces.forEach((pc, idx) => {
    const step = 0.02;
    if (pc.t === 'straight') {
      const H = heading(psi), n = Math.max(1, Math.round(pc.len / step));
      for (let i = 0; i < n; i++) {
        dense.push({ p: V3.add(pos, V3.mul(H, (i / n) * pc.len)), r: rightOf(psi), h: H, zone: pc.zone || null, piece: idx });
      }
      pos = V3.add(pos, V3.mul(H, pc.len));
    } else if (pc.t === 'turn') {
      const ang = (pc.deg * Math.PI) / 180, arc = Math.abs(ang) * pc.r;
      const n = Math.max(1, Math.round(arc / step));
      const sgn = Math.sign(ang);
      // centre of the turn sits to the right (sgn>0) or left (sgn<0)
      const c = V3.add(pos, V3.mul(rightOf(psi), sgn * pc.r));
      const a0 = psi;
      for (let i = 0; i < n; i++) {
        const a = a0 + ang * (i / n);
        const p = V3.sub(c, V3.mul(rightOf(a), sgn * pc.r));
        dense.push({ p, r: rightOf(a), h: heading(a), zone: pc.zone || null, piece: idx });
      }
      psi = a0 + ang;
      pos = V3.sub(c, V3.mul(rightOf(psi), sgn * pc.r));
    } else if (pc.t === 'ramp') {
      const H = heading(psi), n = Math.max(1, Math.round(pc.len / step));
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const p = V3.add(V3.add(pos, V3.mul(H, u * pc.len)), [0, pc.rise * (1 - Math.cos(Math.PI * u)) / 2, 0]);
        dense.push({ p, r: rightOf(psi), h: H, zone: pc.zone || null, piece: idx });
      }
      pos = V3.add(V3.add(pos, V3.mul(H, pc.len)), [0, pc.rise, 0]);
    } else if (pc.t === 'loop') {
      const H = heading(psi), R = rightOf(psi), n = Math.round((2 * Math.PI * pc.r) / step);
      for (let i = 0; i < n; i++) {
        const th = (2 * Math.PI * i) / n, u = i / n, sm = u * u * (3 - 2 * u);
        const p = V3.add(V3.add(V3.add(pos, V3.mul(H, pc.r * Math.sin(th))), [0, pc.r * (1 - Math.cos(th)), 0]), V3.mul(R, pc.shift * sm));
        dense.push({ p, r: R, h: H, zone: 'loop', piece: idx });
      }
      pos = V3.add(pos, V3.mul(R, pc.shift));
    }
  });
  dense.push({ p: pos, r: rightOf(psi), h: heading(psi), zone: dense[dense.length - 1].zone, piece: pieces.length - 1 });

  // Resample by arc length.
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + V3.len(V3.sub(dense[i].p, dense[i - 1].p)));
  const total = cum[cum.length - 1];
  const N = Math.floor(total / ds) + 1;
  const S = [];
  let j = 0;
  for (let i = 0; i < N; i++) {
    const s = i * ds;
    while (j < dense.length - 2 && cum[j + 1] < s) j++;
    const t = (s - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]);
    const a = dense[j], b = dense[j + 1];
    S.push({ s, p: V3.lerp(a.p, b.p, Math.min(1, Math.max(0, t))), r: a.r, h: a.h, zone: a.zone, piece: a.piece });
  }
  for (let i = 0; i < S.length; i++) {
    const a = S[Math.max(0, i - 1)].p, b = S[Math.min(S.length - 1, i + 1)].p;
    S[i].T = V3.norm(V3.sub(b, a));
  }
  for (let i = 0; i < S.length; i++) {
    const U = V3.norm(V3.cross(S[i].r, S[i].T));
    S[i].U = U;
    S[i].R = V3.norm(V3.cross(S[i].T, U));
  }
  for (let i = 0; i < S.length; i++) {
    const a = S[Math.max(0, i - 2)].T, b = S[Math.min(S.length - 1, i + 2)].T;
    const span = (Math.min(S.length - 1, i + 2) - Math.max(0, i - 2)) * ds;
    S[i].K = V3.mul(V3.sub(b, a), 1 / span);
  }
  // Zone ranges
  const zones = [];
  let cur = null;
  S.forEach((smp, i) => {
    const key = smp.zone ? smp.zone + ':' + smp.piece : null;
    if (key !== (cur && cur.key)) {
      if (cur) { cur.s1 = smp.s; zones.push(cur); }
      cur = key ? { key, type: smp.zone, piece: smp.piece, s0: smp.s } : null;
    }
  });
  if (cur) { cur.s1 = total; zones.push(cur); }
  return { samples: S, length: (S.length - 1) * ds, ds, zones, pieces };
}

function sampleAt(track, s) {
  const S = track.samples, f = Math.min(S.length - 1.0001, Math.max(0, s / track.ds));
  const i = Math.floor(f), t = f - i, a = S[i], b = S[i + 1];
  return {
    p: V3.lerp(a.p, b.p, t), T: V3.norm(V3.lerp(a.T, b.T, t)), U: V3.norm(V3.lerp(a.U, b.U, t)),
    R: V3.norm(V3.lerp(a.R, b.R, t)), K: V3.lerp(a.K, b.K, t), h: a.h, zone: (t < 0.5 ? a : b).zone
  };
}

function zoneAt(track, s, type) {
  return track.zones.find(z => z.type === type && s >= z.s0 && s < z.s1) || null;
}

// Car state machine: 'ready' -> 'track' -> 'air' | 'stopped'
function newCar(track) {
  const L = track.zones.find(z => z.type === 'launcher');
  return {
    mode: 'ready', s: L ? L.s0 + 1.2 : 1, v: 0, t: 0, reversed: false, boost: null, boosts: 0,
    events: [], topSpeed: 0, loopTopSpeed: null, minN: Infinity, stillTime: 0
  };
}

function launch(car, charge) {
  car.v = PHYS.launchMin + (PHYS.launchMax - PHYS.launchMin) * charge;
  car.mode = 'track';
  car.events.push({ type: 'launch', v: car.v });
}

function stepTrack(car, track, dt) {
  const P = PHYS, sm = sampleAt(track, car.s);
  const N = car.v * car.v * V3.dot(sm.K, sm.U) + P.g * sm.U[1];
  if (sm.zone === 'loop') car.minN = Math.min(car.minN, N);
  // Off the track: the car needs the track to push on it.
  if (N < -0.4 && Math.abs(car.v) < 30) {
    car.mode = 'air';
    car.events.push({ type: 'detach', v: car.v, s: car.s });
    return;
  }
  const sv = Math.sign(car.v);
  let a = -P.g * sm.T[1] - P.roll * Math.max(N, 0) * sv - P.drag * car.v * Math.abs(car.v);
  if (sm.zone === 'brake') a -= P.brake * Math.max(N, 0) * sv;
  const bz = zoneAt(track, car.s, 'booster');
  if (bz) {
    if (car.v > 0.3) {
      if (!car.boost || car.boost.key !== bz.key) {
        car.boost = { key: bz.key, target: Math.min(P.boostMax, Math.max(car.v, car.v + P.boostKick)) };
        car.boosts++;
        car.events.push({ type: 'boost', v: car.v });
      }
      a += Math.max(0, P.boostGrip * (car.boost.target - car.v));
    } else {
      a += -Math.sign(car.v) * Math.min(20, Math.abs(car.v) / dt); // wheels grab a car rolling back
    }
  }
  const before = car.v;
  car.v += a * dt;
  // friction alone cannot reverse motion on flat track
  if (Math.sign(before) !== Math.sign(car.v) && before !== 0 && Math.abs(P.g * sm.T[1]) < 0.05) car.v = 0;
  car.s += car.v * dt;
  if (car.v < 0 && before >= 0 && !car.reversed && car.mode === 'track' && car.t > 0.2) {
    car.reversed = true;
    car.events.push({ type: 'reverse', s: car.s });
  }
  if (sm.zone === 'loop' && V3.dot(sm.U, [0, 1, 0]) < -0.95) {
    car.loopTopSpeed = car.loopTopSpeed == null ? Math.abs(car.v) : Math.min(car.loopTopSpeed, Math.abs(car.v));
  }
  car.topSpeed = Math.max(car.topSpeed, Math.abs(car.v));
  const fin = track.zones.find(z => z.type === 'finish');
  if (fin && !car.finished && car.s >= fin.s0) { car.finished = car.t; car.events.push({ type: 'finish', t: car.t }); }
  if (car.s <= 0.2) { car.s = 0.2; car.v = Math.max(0, -car.v * 0.2); }
  if (car.s >= track.length - 0.3) {
    if (car.v > P.wallSafe) {
      car.mode = 'air';
      car.events.push({ type: 'overwall', v: car.v });
      return;
    }
    car.s = track.length - 0.3;
    car.v = -car.v * 0.25;
    car.events.push({ type: 'bump', v: car.v });
  }
  if (Math.abs(car.v) < 0.05 && Math.abs(P.g * sm.T[1]) < 0.05) car.stillTime += dt; else car.stillTime = 0;
  if (car.stillTime > 0.5) { car.mode = 'stopped'; car.v = 0; car.events.push({ type: 'stopped', s: car.s }); }
}

if (typeof module !== 'undefined') module.exports = { V3, PHYS, DEFAULT_TRACK, buildTrack, sampleAt, zoneAt, newCar, launch, stepTrack };
