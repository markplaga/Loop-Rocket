// Loop Rocket game: rendering, controls, sound. Needs THREE (r149) and core.js.
function startGame() {
const $ = id => document.getElementById(id);
const v3 = a => new THREE.Vector3(a[0], a[1], a[2]);
const BASE = 0.08;           // track floor sits this high off the room floor
const MPH = 5.73;            // track units per second to scale mph

// ---------- renderer & scene ----------
const wrap = $('view');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
wrap.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const SKY = new THREE.Color('#9fd3f2');
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 70, 190);
const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 400);

// Environment map for shiny paint: a soft studio made of glowing panels.
{
  const env = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(30, 16, 30), new THREE.MeshBasicMaterial({ color: '#3a4652', side: THREE.BackSide }));
  env.add(room);
  const panel = (c, w, h, x, y, z, rx, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); env.add(m);
  };
  panel('#ffffff', 14, 4, 0, 7.8, 0, Math.PI / 2, 0);
  panel('#fff3d6', 6, 10, -14.8, 2, 0, 0, Math.PI / 2);
  panel('#d7eeff', 8, 6, 14.8, 3, -4, 0, -Math.PI / 2);
  panel('#ffffff', 10, 3, 0, 4, -14.8, 0, 0);
  panel('#6b4a2a', 30, 30, 0, -7.9, 0, -Math.PI / 2, 0);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, 0.03).texture;
}

scene.add(new THREE.HemisphereLight('#dff1ff', '#8a6040', 0.35));
const sun = new THREE.DirectionalLight('#fff6e8', 1.25);
sun.position.set(-30, 48, 22);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 140 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun);

// ---------- canvas textures ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
const woodTex = canvasTex(512, 512, (g, w, h) => {
  const tones = ['#c98f55', '#bf834a', '#d39b60', '#c58a50', '#b97c44'];
  for (let i = 0; i < 8; i++) {
    g.fillStyle = tones[i % tones.length]; g.fillRect(0, i * 64, w, 64);
    for (let k = 0; k < 14; k++) {
      g.strokeStyle = `rgba(110,60,25,${0.05 + Math.random() * 0.08})`; g.lineWidth = 1 + Math.random() * 2;
      g.beginPath(); const y = i * 64 + Math.random() * 64; g.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + k) * 3);
      g.stroke();
    }
    g.fillStyle = 'rgba(70,35,10,.55)'; g.fillRect(0, i * 64, w, 2);
    g.fillRect(((i * 197) % w), i * 64, 2, 64);
  }
}, true);
woodTex.repeat.set(26, 26);
const rugTex = canvasTex(1024, 1024, (g, w, h) => {
  g.fillStyle = '#eadcc0'; g.fillRect(0, 0, w, h);
  const rings = ['#e2533c', '#f3ead6', '#2f8f83', '#f3ead6', '#f2b632'];
  rings.forEach((c, i) => { g.strokeStyle = c; g.lineWidth = 14; g.strokeRect(20 + i * 18, 20 + i * 18, w - 40 - i * 36, h - 40 - i * 36); });
  g.fillStyle = 'rgba(0,0,0,.025)';
  for (let i = 0; i < 4000; i++) g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
});
const dashTex = canvasTex(64, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(24, 0, 16, 128);
}, true);
const checkerTex = canvasTex(256, 64, (g, w, h) => {
  for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 16, y * 16, 16, 16); }
}, true);
const feltTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#3a9a4a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,40,0'},${Math.random() * .12})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
}, true);
const targetTex = canvasTex(256, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.strokeStyle = '#ffd21f'; g.lineWidth = 18; g.strokeRect(10, 10, w - 20, h - 20);
  g.fillStyle = 'rgba(255,210,31,.35)'; g.fillRect(10, 10, w - 20, h - 20);
  g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.beginPath(); g.moveTo(10, h / 2); g.lineTo(w - 10, h / 2); g.stroke();
});
function labelTex(text, bg, fg, w = 512, h = 128, font = 'Bungee') {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `${Math.floor(h * 0.56)}px "${font}", Impact, sans-serif`;
    g.fillText(text, w / 2, h / 2 + h * 0.04);
  });
}

// floor, rug and some toy blocks
const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.55, metalness: 0 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const rug = new THREE.Mesh(new THREE.PlaneGeometry(52, 60), new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.95 }));
rug.rotation.x = -Math.PI / 2; rug.position.set(-5, 0.012, -4); rug.receiveShadow = true; scene.add(rug);
[['#e2533c', -30, -22, 2.4, 0.3], ['#2f8f83', -27, -26, 2.0, 0.9], ['#f2b632', -28.5, -24, 1.6, 0.2],
 ['#7b5cd6', 20, -18, 2.6, -0.4], ['#e2533c', 24, 12, 2.2, 0.7], ['#2f8f83', 22, 15.5, 1.8, 0.1]].forEach(([c, x, z, s, r]) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 }));
  b.position.set(x, s / 2, z); b.rotation.y = r; b.castShadow = b.receiveShadow = true; scene.add(b);
});

// ---------- the track ----------
const track = buildTrack(DEFAULT_TRACK, { start: [0, BASE, 0] });
const S = track.samples;
const zone = t => track.zones.find(z => z.type === t);
const brakeZ = zone('brake');
const targetS = brakeZ.s0 + (track.pieces[brakeZ.piece].target || (brakeZ.s1 - brakeZ.s0) * 0.7);

function sweep(profile, s0, s1, step) {
  const pos = [], idx = [];
  const i0 = Math.max(0, Math.round(s0 / track.ds)), i1 = Math.min(S.length - 1, Math.round(s1 / track.ds));
  const rings = [];
  for (let i = i0; i <= i1; i += step) rings.push(i);
  if (rings[rings.length - 1] !== i1) rings.push(i1);
  const E = profile.length;
  rings.forEach((i) => {
    const sm = S[i];
    for (let e = 0; e < E; e++) {
      const a = profile[e], b = profile[(e + 1) % E];
      [a, b].forEach(q => pos.push(sm.p[0] + sm.R[0] * q[0] + sm.U[0] * q[1], sm.p[1] + sm.R[1] * q[0] + sm.U[1] * q[1], sm.p[2] + sm.R[2] * q[0] + sm.U[2] * q[1]));
    }
  });
  const per = E * 2;
  for (let r = 0; r < rings.length - 1; r++) for (let e = 0; e < E; e++) {
    const a = r * per + e * 2, b = a + 1, c = a + per + 1, d = a + per;
    idx.push(a, b, c, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function ribbon(s0, s1, hw, lift, vPerUnit, step = 1) {
  const pos = [], uv = [], idx = [];
  const i0 = Math.max(0, Math.round(s0 / track.ds)), i1 = Math.min(S.length - 1, Math.round(s1 / track.ds));
  let n = 0;
  for (let i = i0; i <= i1; i += step) {
    const sm = S[i];
    for (const side of [-1, 1]) {
      pos.push(sm.p[0] + sm.R[0] * hw * side + sm.U[0] * lift, sm.p[1] + sm.R[1] * hw * side + sm.U[1] * lift, sm.p[2] + sm.R[2] * hw * side + sm.U[2] * lift);
      uv.push(side < 0 ? 0 : 1, (sm.s - s0) * vPerUnit);
    }
    if (n > 0) { const a = (n - 1) * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    n++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const HW = 0.85;
const trackMat = new THREE.MeshPhysicalMaterial({ color: '#0b5bf0', roughness: 0.42, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.25, envMapIntensity: 0.3 });
const profile = [[-HW - 0.12, -BASE], [-HW - 0.12, 0.34], [-HW, 0.34], [-HW, 0], [HW, 0], [HW, 0.34], [HW + 0.12, 0.34], [HW + 0.12, -BASE]];
const trackMesh = new THREE.Mesh(sweep(profile, 0, track.length, 1), trackMat);
trackMesh.castShadow = trackMesh.receiveShadow = true; scene.add(trackMesh);
const decal = (map, extra = {}) => new THREE.MeshStandardMaterial(Object.assign({ map, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, extra));
const dashes = new THREE.Mesh(ribbon(0, brakeZ.s0, 0.06, 0.004, 1 / 2.2), decal(dashTex, { depthWrite: false }));
dashes.receiveShadow = true; scene.add(dashes);
const felt = new THREE.Mesh(ribbon(brakeZ.s0, brakeZ.s1, HW, 0.006, 1 / 4), new THREE.MeshStandardMaterial({ map: feltTex, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
felt.receiveShadow = true; scene.add(felt);
const tgt = new THREE.Mesh(ribbon(targetS - 1.1, targetS + 1.1, HW - 0.05, 0.012, 1 / 2.2), decal(targetTex, { depthWrite: false, emissive: '#5a4300', emissiveIntensity: 0.4 }));
scene.add(tgt);
const launchZ = zone('launcher'), finZ = zone('finish');
const startLine = new THREE.Mesh(ribbon(launchZ.s1 - 0.35, launchZ.s1 + 0.35, HW, 0.01, 1 / 0.7), decal(checkerTex));
scene.add(startLine);
const finLine = new THREE.Mesh(ribbon(finZ.s0 - 0.35, finZ.s0 + 0.35, HW, 0.01, 1 / 0.7), decal(checkerTex));
scene.add(finLine);

// Put an object on the track at distance s, facing along the track.
function placeAt(obj, s, side = 0, up = 0) {
  const sm = sampleAt(track, s);
  const R = v3(sm.R), U = v3(sm.U), T = v3(sm.T);
  obj.position.copy(v3(sm.p)).addScaledVector(R, side).addScaledVector(U, up);
  obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(R, U, T.clone().negate()));
}
const shadowed = o => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
const mat = (c, r = 0.4, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
const chrome = new THREE.MeshStandardMaterial({ color: '#e8eef3', metalness: 1, roughness: 0.12 });

// Launcher: a sled with a spring plunger behind the car.
const launcher = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.55, 2.6), mat('#f4f4f2', 0.35));
  body.position.set(0, 0.2, 2.2); launcher.add(body);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.14, 2.62), mat('#e2533c', 0.4));
  stripe.position.set(0, 0.38, 2.2); launcher.add(stripe);
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 4.2), mat('#f4f4f2', 0.35));
  sideL.position.set(-1.12, 0.2, 0); launcher.add(sideL);
  const sideR = sideL.clone(); sideR.position.x = 1.12; launcher.add(sideR);
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshStandardMaterial({ map: labelTex('LAUNCH', '#1d2b4f', '#ffd21f'), roughness: 0.5 }));
  lab.position.set(0, 0.2, 3.51); launcher.add(lab);
}
const plunger = new THREE.Group();
{
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.4, 16), chrome);
  rod.rotation.x = Math.PI / 2; rod.position.z = 1.2; plunger.add(rod);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.32, 0.12), mat('#222', 0.6));
  pad.position.z = 0; plunger.add(pad);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 16), new THREE.MeshPhysicalMaterial({ color: '#e2533c', roughness: 0.25, clearcoat: 1 }));
  knob.position.z = 2.5; plunger.add(knob);
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 24), chrome);
  for (let i = 0; i < 7; i++) { const c = coil.clone(); c.position.z = 0.3 + i * 0.18; plunger.add(c); }
}
launcher.add(plunger); plunger.position.set(0, 0.2, 0);
const car0 = newCar(track);
placeAt(launcher, car0.s - 1.1);
shadowed(launcher); scene.add(launcher);

// Boosters: two tyre wheels that spin and pinch the car.
const boosters = [];
const tyreTex = canvasTex(256, 64, (g, w, h) => {
  g.fillStyle = '#1c1c1e'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#3a3a3e'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 7, h);
  g.fillStyle = '#ffd21f'; g.fillRect(0, 0, 18, h);
}, true);
track.zones.filter(z => z.type === 'booster').forEach(z => {
  const g = new THREE.Group();
  const mid = (z.s0 + z.s1) / 2;
  const housing = mat('#ffd21f', 0.35);
  const dark = mat('#1d2b4f', 0.5);
  const wheels = [];
  for (const side of [-1, 1]) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.62, 2.7), housing);
    box.position.set(side * 1.5, 0.23, 0); g.add(box);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 2.72), dark);
    trim.position.set(side * 1.5, 0.5, 0); g.add(trim);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.55, 0.5), housing);
    post.position.set(side * 1.62, 1.1, 0); g.add(post);
    const wheel = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.32, 40, 1, true), new THREE.MeshStandardMaterial({ map: tyreTex, roughness: 0.8, side: THREE.DoubleSide }));
    wheel.add(tyre);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 32), chrome);
    wheel.add(hub);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.34, 6), mat('#e2533c', 0.3));
    wheel.add(cap);
    for (let k = 0; k < 5; k++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.85), mat('#1d2b4f', 0.4));
      spoke.rotation.y = (k / 5) * Math.PI; wheel.add(spoke);
    }
    wheel.position.set(side * 1.12, 0.24, 0);
    wheel.userData.dir = side;
    g.add(wheel); wheels.push(wheel);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.6, 0.6), housing);
  bridge.position.set(0, 1.95, 0); g.add(bridge);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.5), new THREE.MeshStandardMaterial({ map: labelTex('BOOST', '#1d2b4f', '#ffd21f'), roughness: 0.5 }));
  sign.position.set(0, 1.95, 0.31); g.add(sign);
  const sign2 = sign.clone(); sign2.rotation.y = Math.PI; sign2.position.z = -0.31; g.add(sign2);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 10), new THREE.MeshStandardMaterial({ color: '#40ff8a', emissive: '#20ff70', emissiveIntensity: 0.6 }));
  lamp.position.set(0, 2.35, 0); g.add(lamp);
  placeAt(g, mid);
  shadowed(g); scene.add(g);
  boosters.push({ z, g, wheels, lamp, spin: 1, mid });
});

// Loop stand: a flat foot plate under the loop.
{
  const lz = zone('loop');
  const a = sampleAt(track, lz.s0), b = sampleAt(track, lz.s1);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.05, 9.5), mat('#1d2b4f', 0.5));
  const mid = v3(a.p).add(v3(b.p)).multiplyScalar(0.5);
  plate.position.set(mid.x, 0.025, mid.z);
  plate.rotation.y = Math.atan2(a.h[0], a.h[2]);
  plate.receiveShadow = true; scene.add(plate);
}

// Finish arch
{
  const g = new THREE.Group();
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.2, 16), mat('#f4f4f2', 0.3));
    p.position.set(side * 1.45, 1.6, 0); g.add(p);
  }
  const ban = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.7, 0.12), new THREE.MeshStandardMaterial({ map: labelTex('FINISH', '#111', '#ffffff'), roughness: 0.5 }));
  ban.position.set(0, 3.1, 0); g.add(ban);
  const chk = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 0.13), new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.5 }));
  chk.position.set(0, 2.66, 0); g.add(chk);
  placeAt(g, finZ.s0);
  shadowed(g); scene.add(g);
}
// End wall bumper
{
  const g = new THREE.Group();
  const stripes = canvasTex(256, 64, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#fff' : '#e2533c'; c.fillRect(i * 32, 0, 32, 64); } });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.7, 0.5), new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.4 }));
  wall.position.set(0, 0.3, -0.25); g.add(wall);
  placeAt(g, track.length);
  shadowed(g); scene.add(g);
}
// Park-here sign by the target box, and a big game sign near the loop
{
  const g = new THREE.Group();
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 10), mat('#f4f4f2'));
  p.position.y = 0.8; g.add(p);
  const s = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.6, 0.06), new THREE.MeshStandardMaterial({ map: labelTex('PARK', '#ffd21f', '#1d2b4f'), roughness: 0.4 }));
  s.position.y = 1.75; g.add(s);
  placeAt(g, targetS, -2.0);
  shadowed(g); scene.add(g);
}
{
  const g = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(9, 2.3, 0.2), new THREE.MeshStandardMaterial({ map: labelTex('LOOP ROCKET', '#1d2b4f', '#ffd21f', 1024, 256), roughness: 0.45 }));
  board.position.y = 4.3; g.add(board);
  for (const x of [-3.6, 3.6]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.3, 0.25), mat('#f4f4f2')); leg.position.set(x, 1.65, 0); g.add(leg); }
  g.position.set(-24, 0, -14); g.rotation.y = Math.PI / 2 - 0.25;
  shadowed(g); scene.add(g);
}

// ---------- the car ----------
const paint = new THREE.MeshPhysicalMaterial({ color: '#d7192a', metalness: 0.55, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.04 });
const glass = new THREE.MeshPhysicalMaterial({ color: '#0d1420', metalness: 0.2, roughness: 0.05, clearcoat: 1 });
function buildCar() {
  const car = new THREE.Group();
  const body = new THREE.Shape();
  [[-0.92, 0.1], [-0.96, 0.4], [-0.62, 0.38], [0.42, 0.36], [0.92, 0.25], [0.97, 0.15], [0.86, 0.07], [0.5, 0.07], [0.5, 0.14], [0.3, 0.14], [0.3, 0.07], [-0.36, 0.07], [-0.36, 0.14], [-0.56, 0.14], [-0.56, 0.07]]
    .forEach(([x, y], i) => i ? body.lineTo(x, y) : body.moveTo(x, y));
  const bodyGeo = new THREE.ExtrudeGeometry(body, { depth: 0.78, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 4, curveSegments: 4 });
  bodyGeo.translate(0, 0, -0.39);
  const bm = new THREE.Mesh(bodyGeo, paint); car.add(bm);
  const cab = new THREE.Shape();
  [[-0.6, 0.37], [-0.34, 0.58], [0.06, 0.6], [0.44, 0.37]].forEach(([x, y], i) => i ? cab.lineTo(x, y) : cab.moveTo(x, y));
  const cabGeo = new THREE.ExtrudeGeometry(cab, { depth: 0.64, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 3 });
  cabGeo.translate(0, 0, -0.32);
  car.add(new THREE.Mesh(cabGeo, glass));
  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.6), paint); roof.position.set(-0.14, 0.62, 0); car.add(roof);
  // white stripe over hood and roof
  const white = new THREE.MeshPhysicalMaterial({ color: '#f7f7f7', roughness: 0.25, clearcoat: 1 });
  const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.02, 0.16), white); s1.position.set(0.66, 0.33, 0); s1.rotation.z = -0.21; car.add(s1);
  const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.02, 0.16), white); s2.position.set(-0.14, 0.645, 0); car.add(s2);
  // spoiler
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.9), paint); wing.position.set(-0.86, 0.6, 0); car.add(wing);
  for (const z of [-0.28, 0.28]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.04), chrome); st.position.set(-0.84, 0.5, z); car.add(st); }
  // lights and exhausts
  const head = new THREE.MeshStandardMaterial({ color: '#fffbe0', emissive: '#fff2a8', emissiveIntensity: 0.9 });
  const tail = new THREE.MeshStandardMaterial({ color: '#ff3040', emissive: '#ff1030', emissiveIntensity: 0.8 });
  for (const z of [-0.3, 0.3]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.18), head); h.position.set(0.99, 0.2, z); car.add(h);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.22), tail); t.position.set(-1.0, 0.33, z); car.add(t);
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.14, 12), chrome); ex.rotation.z = Math.PI / 2; ex.position.set(-1.0, 0.12, z * 0.6); car.add(ex);
  }
  // wheels
  const tyreM = mat('#151517', 0.75);
  const wheels = [];
  for (const x of [0.62, -0.5]) for (const z of [-0.46, 0.46]) {
    const w = new THREE.Group();
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.16, 28), tyreM); t.rotation.x = Math.PI / 2; w.add(t);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.17, 6), chrome); hub.rotation.x = Math.PI / 2; w.add(hub);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.18, 12), mat('#ffd21f', 0.3)); cap.rotation.x = Math.PI / 2; w.add(cap);
    w.position.set(x, 0.19, z); car.add(w); wheels.push(w);
  }
  car.userData.wheels = wheels;
  // the model is built nose toward +x; turn it so the nose points to -z
  const holder = new THREE.Group();
  car.rotation.y = Math.PI / 2;
  holder.add(car);
  holder.userData.wheels = wheels;
  return shadowed(holder);
}
const carObj = buildCar();
scene.add(carObj);
const CAR_CORNERS = [];
for (const x of [-0.5, 0.5]) for (const y of [0, 0.62]) for (const z of [-1.0, 1.0]) CAR_CORNERS.push(new THREE.Vector3(x, y, z));

// Sparks for boosters and crashes
const sparkN = 160;
const sparkGeo = new THREE.BufferGeometry();
const sparkPos = new Float32Array(sparkN * 3), sparkCol = new Float32Array(sparkN * 3);
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
sparks.frustumCulled = false; scene.add(sparks);
const sparkData = Array.from({ length: sparkN }, () => ({ life: 0, v: new THREE.Vector3(), c: new THREE.Color() }));
let sparkNext = 0;
function burst(at, dir, n, colors, speed = 4) {
  for (let i = 0; i < n; i++) {
    const d = sparkData[sparkNext]; const k = sparkNext * 3; sparkNext = (sparkNext + 1) % sparkN;
    d.life = 0.4 + Math.random() * 0.5;
    d.v.set((Math.random() - .5), Math.random() * 0.9, (Math.random() - .5)).multiplyScalar(speed).addScaledVector(dir, speed * 0.6);
    d.c.set(colors[i % colors.length]);
    sparkPos[k] = at.x; sparkPos[k + 1] = at.y; sparkPos[k + 2] = at.z;
  }
}
function updateSparks(dt) {
  for (let i = 0; i < sparkN; i++) {
    const d = sparkData[i], k = i * 3;
    if (d.life > 0) {
      d.life -= dt; d.v.y -= 9.8 * dt;
      sparkPos[k] += d.v.x * dt; sparkPos[k + 1] += d.v.y * dt; sparkPos[k + 2] += d.v.z * dt;
      if (sparkPos[k + 1] < 0.02) { sparkPos[k + 1] = 0.02; d.v.y *= -0.3; }
      const f = Math.max(0, Math.min(1, d.life * 2));
      sparkCol[k] = d.c.r * f; sparkCol[k + 1] = d.c.g * f; sparkCol[k + 2] = d.c.b * f;
    } else { sparkCol[k] = sparkCol[k + 1] = sparkCol[k + 2] = 0; sparkPos[k + 1] = -10; }
  }
  sparkGeo.attributes.position.needsUpdate = true; sparkGeo.attributes.color.needsUpdate = true;
}

// ---------- sound (Web Audio, made on the fly) ----------
const Sound = {
  ctx: null, on: true,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      const ctx = this.ctx = new C();
      this.master = ctx.createGain(); this.master.gain.value = this.on ? 0.8 : 0; this.master.connect(ctx.destination);
      const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      this.rollF = ctx.createBiquadFilter(); this.rollF.type = 'bandpass'; this.rollF.Q.value = 0.8;
      this.rollG = ctx.createGain(); this.rollG.gain.value = 0;
      src.connect(this.rollF).connect(this.rollG).connect(this.master); src.start();
      this.whine = ctx.createOscillator(); this.whine.type = 'sawtooth';
      const wf = ctx.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 900;
      this.whineG = ctx.createGain(); this.whineG.gain.value = 0;
      this.whine.connect(wf).connect(this.whineG).connect(this.master); this.whine.start();
      this.chargeO = ctx.createOscillator(); this.chargeO.type = 'triangle';
      this.chargeG = ctx.createGain(); this.chargeG.gain.value = 0;
      this.chargeO.connect(this.chargeG).connect(this.master); this.chargeO.start();
    } catch (e) { this.ctx = null; }
  },
  toggle() { this.on = !this.on; if (this.master) this.master.gain.value = this.on ? 0.8 : 0; return this.on; },
  env(node, t, peak, a, d) { node.gain.setValueAtTime(0.0001, t); node.gain.exponentialRampToValueAtTime(peak, t + a); node.gain.exponentialRampToValueAtTime(0.0001, t + a + d); },
  tone(type, f0, f1, dur, peak = 0.3, delay = 0) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this.env(g, t, peak, 0.01, dur); o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  hiss(dur, freq, peak = 0.3, type = 'lowpass') {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = c.createGain(); this.env(g, t, peak, 0.005, dur); s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  },
  launch() { this.tone('sine', 160, 45, 0.25, 0.6); this.hiss(0.12, 2500, 0.25, 'highpass'); },
  boost() { this.tone('sawtooth', 180, 900, 0.45, 0.18); this.tone('square', 90, 360, 0.4, 0.08); this.hiss(0.35, 1800, 0.18, 'bandpass'); },
  crash(k = 1) { this.hiss(0.5 * k + 0.1, 700, 0.5 * Math.min(1, k)); [620, 830, 1170].forEach((f, i) => this.tone('square', f, f * 0.7, 0.25, 0.05 * k, i * 0.03)); },
  finish() { this.tone('triangle', 660, 660, 0.18, 0.25); this.tone('triangle', 990, 990, 0.3, 0.25, 0.15); },
  win() { [523, 659, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, 0.22, 0.25, i * 0.11)); },
  click() { this.tone('square', 900, 600, 0.05, 0.08); },
  update(speed, onTrack, charging, charge) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    const sp = Math.abs(speed);
    this.rollG.gain.setTargetAtTime(onTrack ? Math.min(0.32, sp / 45) : 0, t, 0.05);
    this.rollF.frequency.setTargetAtTime(250 + sp * 70, t, 0.05);
    this.whineG.gain.setTargetAtTime(onTrack ? Math.min(0.05, sp / 300) : 0, t, 0.05);
    this.whine.frequency.setTargetAtTime(70 + sp * 16, t, 0.05);
    this.chargeG.gain.setTargetAtTime(charging ? 0.07 : 0, t, 0.02);
    this.chargeO.frequency.setTargetAtTime(220 + charge * 660, t, 0.01);
  }
};

// ---------- game state ----------
let car = newCar(track);
let state = 'ready';     // ready, charging, running, air, result
let charge = 0, chargeT = 0, lastCharge = null;
let air = null;          // free flying car body
let result = null, resultTimer = 0, reverseTimer = 0;
let viewMode = 0;        // 0 chase, 1 tv, 2 onboard
const VIEWS = ['Chase view', 'Wide view', 'Driver view'];
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
let best = store.get('loopRocketBest', 0);
let stats = store.get('loopRocketStats', { runs: 0, loops: 0 });

function resetRun() {
  car = newCar(track); air = null; result = null; state = 'ready'; charge = 0; chargeT = 0;
  reverseTimer = 0; resultTimer = 0;
  $('result').hidden = true;
  $('hint').hidden = false;
  plunger.position.z = 0;
  setLaunchLabel();
}
function setLaunchLabel() {
  $('launch').textContent = state === 'charging' ? 'Let go!' : state === 'ready' ? 'Hold to launch' : state === 'result' ? 'Go again' : 'Go!';
  $('launch').disabled = !(state === 'ready' || state === 'charging' || state === 'result');
}
function startCharge() {
  Sound.init();
  if (state === 'result') { resetRun(); return; }
  if (state !== 'ready') return;
  state = 'charging'; chargeT = 0; charge = 0; setLaunchLabel();
}
function release() {
  if (state !== 'charging') return;
  lastCharge = charge;
  launch(car, charge);
  state = 'running';
  $('hint').hidden = true;
  Sound.launch();
  stats.runs++; store.set('loopRocketStats', stats);
  $('lastMark').style.left = (lastCharge * 100).toFixed(1) + '%';
  $('lastMark').hidden = false;
  setLaunchLabel();
}

// ---------- controls ----------
const launchBtn = $('launch');
launchBtn.addEventListener('pointerdown', e => { e.preventDefault(); launchBtn.setPointerCapture && launchBtn.setPointerCapture(e.pointerId); startCharge(); });
launchBtn.addEventListener('pointerup', e => { e.preventDefault(); release(); });
launchBtn.addEventListener('pointercancel', () => release());
launchBtn.addEventListener('contextmenu', e => e.preventDefault());
renderer.domElement.addEventListener('pointerdown', e => { if (state === 'ready') { e.preventDefault(); startCharge(); } });
window.addEventListener('pointerup', () => release());
$('reset').addEventListener('click', () => { Sound.init(); Sound.click(); resetRun(); });
$('again').addEventListener('click', () => { Sound.init(); Sound.click(); resetRun(); });
$('viewBtn').addEventListener('click', () => { Sound.init(); cycleView(); });
$('sound').addEventListener('click', () => { Sound.init(); const on = Sound.toggle(); $('sound').textContent = on ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', on); });
function cycleView() { viewMode = (viewMode + 1) % 3; $('viewBtn').textContent = VIEWS[viewMode]; camSnap = true; }
window.addEventListener('keydown', e => {
  if (e.repeat) return;
  if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); startCharge(); }
  else if (e.code === 'KeyR') resetRun();
  else if (e.code === 'KeyC' || e.code === 'KeyV') cycleView();
  else if (e.code === 'KeyM') $('sound').click();
});
window.addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); release(); } });

// ---------- physics of a car off the track ----------
function startAir(kind) {
  const sm = sampleAt(track, car.s);
  const T = v3(sm.T), U = v3(sm.U), R = v3(sm.R);
  const body = {
    pos: v3(sm.p), q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(R, U, T.clone().negate())),
    vel: T.clone().multiplyScalar(car.v), w: new THREE.Vector3(), t: 0, rest: 0, hits: 0, heading: v3(sm.h), kind
  };
  if (kind === 'wall') {
    body.vel.addScaledVector(U, Math.abs(car.v) * 0.45 + 2);
    body.w.copy(R).multiplyScalar(-Math.abs(car.v) * 0.9);
    Sound.crash(0.8);
    burst(body.pos.clone().addScaledVector(U, 0.3), T, 30, ['#ffffff', '#e2533c', '#ffd21f']);
  } else {
    body.w.copy(R).multiplyScalar(car.v * 0.6).addScaledVector(T, (Math.random() - 0.5) * 3);
  }
  air = body; state = 'air';
}
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _dq = new THREE.Quaternion();
const UPV = new THREE.Vector3(0, 1, 0), SETTLE_AXES = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0]].map(a => new THREE.Vector3(...a));
function nearTrackFloor(x, z) {
  // the track floor sits a little above the room floor; cars land on it
  for (let i = 0; i < S.length; i += 3) {
    const p = S[i].p; if (p[1] > 0.4) continue;
    const dx = p[0] - x, dz = p[2] - z; if (dx * dx + dz * dz < 1.0) return BASE;
  }
  return 0;
}
function stepAir(dt) {
  const b = air; b.t += dt;
  b.vel.y -= PHYS.g * dt;
  b.pos.addScaledVector(b.vel, dt);
  const wl = b.w.length();
  if (wl > 1e-5) { _dq.setFromAxisAngle(_p.copy(b.w).multiplyScalar(1 / wl), wl * dt); b.q.premultiply(_dq).normalize(); }
  _m.makeRotationFromQuaternion(b.q);
  const ground = nearTrackFloor(b.pos.x, b.pos.z);
  let low = Infinity;
  for (const c of CAR_CORNERS) { _p.copy(c).applyMatrix4(_m).add(b.pos); low = Math.min(low, _p.y); }
  if (low < ground) {
    b.pos.y += ground - low;
    if (b.vel.y < 0) {
      const hit = -b.vel.y;
      if (hit > 1.5) {
        Sound.crash(Math.min(1, hit / 12));
        burst(b.pos.clone(), new THREE.Vector3(0, 1, 0), Math.min(26, Math.round(hit * 2.5)), ['#ffffff', '#ffd21f', '#ff8a5c'], 3);
        b.hits++;
      }
      b.vel.y = hit * 0.32;
      b.vel.x *= 0.72; b.vel.z *= 0.72;
      b.w.multiplyScalar(0.62);
      b.w.x += (Math.random() - 0.5) * hit * 0.4; b.w.z += (Math.random() - 0.5) * hit * 0.4;
    }
    // settle on a side, wheels or roof when slow
    if (b.vel.length() < 1.5) {
      if (Math.abs(b.vel.y) < 0.9) b.vel.y = 0;
      b.vel.x *= 0.96; b.vel.z *= 0.96; b.w.multiplyScalar(0.9);
      let bestA = null, bd = -2;
      for (const a of SETTLE_AXES) { const d = _p.copy(a).applyQuaternion(b.q).y; if (d > bd) { bd = d; bestA = a; } }
      const cur = bestA.clone().applyQuaternion(b.q);
      _dq.setFromUnitVectors(cur, UPV);
      b.q.premultiply(new THREE.Quaternion().slerp(_dq, Math.min(1, dt * 6))).normalize();
    }
  }
  if (b.vel.length() < 0.5 && low < ground + 0.06) b.rest += dt; else b.rest = 0;
  if ((b.rest > 0.5 || b.t > 4.5) && !result) {
    if (b.kind === 'wall') finishRun({ title: 'Over the wall!', text: 'Way too fast for the parking strip. Try a little less power.', kind: 'crash' });
    else finishRun({ title: 'Too slow for the loop', text: `It fell off at ${Math.round(Math.abs(car.v) * MPH)} mph. Give it more power.`, kind: 'crash' });
  }
}

function finishRun(r) {
  result = r; state = 'result';
  let html = '';
  if (r.kind === 'park') {
    if (r.points > best) { best = r.points; store.set('loopRocketBest', best); r.newBest = true; }
    stats.loops++; store.set('loopRocketStats', stats);
    html = `<div class="stars">${[1, 2, 3].map(i => `<span class="${i <= r.stars ? 'on' : ''}">★</span>`).join('')}</div>`;
  }
  $('rTitle').textContent = r.title;
  $('rText').textContent = r.text;
  $('rExtra').innerHTML = html + (r.kind === 'park' ? `<div class="pts"><b>${r.points}</b> points${r.newBest ? ' · new best' : ''}</div>` : '');
  $('result').dataset.kind = r.kind;
  $('result').hidden = false;
  $('best').textContent = best;
  setLaunchLabel();
  if (r.kind === 'park') { if (r.stars === 3) Sound.win(); else Sound.finish(); }
}

function handleEvents() {
  while (car.events.length) {
    const e = car.events.shift();
    if (e.type === 'boost') {
      Sound.boost();
      const b = boosters.find(b => car.s >= b.z.s0 - 0.5 && car.s <= b.z.s1 + 0.5);
      if (b) { b.flash = 1; const sm = sampleAt(track, car.s); burst(v3(sm.p).addScaledVector(v3(sm.U), 0.25), v3(sm.T).negate(), 24, ['#ffd21f', '#ffffff', '#ff8a5c'], 3); }
    } else if (e.type === 'detach') {
      startAir('loop');
    } else if (e.type === 'overwall') {
      startAir('wall');
    } else if (e.type === 'finish') {
      Sound.finish();
    } else if (e.type === 'bump') {
      Sound.crash(0.25);
    } else if (e.type === 'stopped') {
      if (car.finished) {
        const d = Math.abs(car.s - targetS);
        const points = Math.max(5, Math.round(100 - d * 16));
        const stars = d < 0.6 ? 3 : d < 2 ? 2 : 1;
        const top = car.loopTopSpeed != null ? Math.round(car.loopTopSpeed * MPH) : null;
        finishRun({
          kind: 'park', points, stars,
          title: stars === 3 ? 'Bullseye!' : stars === 2 ? 'Nice parking!' : 'Made the loop!',
          text: (d < 0.15 ? 'Dead center.' : `Stopped ${(d / 1.9).toFixed(1)} car lengths ${car.s < targetS ? 'short of' : 'past'} the line.`) + (top ? ` Top of the loop: ${top} mph.` : '')
        });
      } else {
        finishRun({ title: 'Out of steam', text: 'It rolled back before the loop. Hold a bit longer for more power.', kind: 'slow' });
      }
    }
  }
}

// ---------- camera ----------
let camSnap = true;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
const center = new THREE.Vector3(-6, 0, -4);
function carFrame() {
  if (air) return { pos: air.pos.clone(), T: new THREE.Vector3(0, 0, -1).applyQuaternion(air.q), U: new THREE.Vector3(0, 1, 0).applyQuaternion(air.q), H: air.heading.clone() };
  const sm = sampleAt(track, car.s);
  return { pos: v3(sm.p), T: v3(sm.T), U: v3(sm.U), R: v3(sm.R), H: v3(sm.h), zone: sm.zone };
}
function updateCamera(dt, now) {
  const f = carFrame();
  let want, look;
  const up = new THREE.Vector3(0, 1, 0);
  if (viewMode === 0) {
    const lz = zone('loop');
    const s = air ? (air.kind === 'loop' ? lz.s0 + 1 : 0) : car.s;
    const nearLoop = (air && air.kind === 'loop') || (s > lz.s0 - 4 && s < lz.s1 + 3);
    if (nearLoop) {
      // watch the loop from the side so the car is in view all the way round
      const e = sampleAt(track, lz.s0), R0 = v3(e.R), H0 = v3(e.h);
      const r = track.pieces[lz.piece].r, sh = track.pieces[lz.piece].shift;
      const c = v3(e.p).add(new THREE.Vector3(0, r, 0)).addScaledVector(R0, sh / 2);
      want = c.clone().addScaledVector(R0, -(r * 3.4 + 3)).addScaledVector(H0, -3).add(new THREE.Vector3(0, 1.5, 0));
      look = c.clone().lerp(f.pos, 0.35);
    } else {
      const back = state === 'ready' || state === 'charging' ? 8.5 : 7.5;
      want = f.pos.clone().addScaledVector(f.H, -back).add(new THREE.Vector3(0, 3.2, 0));
      look = f.pos.clone().addScaledVector(f.H, 2.5).add(new THREE.Vector3(0, 0.5, 0));
    }
    camera.fov = 55;
  } else if (viewMode === 1) {
    const a = now * 0.00005 + 0.7;
    want = center.clone().add(new THREE.Vector3(Math.cos(a) * 34, 26, Math.sin(a) * 34));
    look = center.clone().lerp(f.pos, 0.45);
    camera.fov = 48;
  } else {
    want = f.pos.clone().addScaledVector(f.U, 0.78).addScaledVector(f.T, -0.15);
    look = f.pos.clone().addScaledVector(f.T, 8).addScaledVector(f.U, 0.4);
    up.copy(f.U);
    camera.fov = 78;
  }
  const k = camSnap || viewMode === 2 ? 1 : 1 - Math.exp(-dt * 3.2);
  camPos.lerp(want, k); camLook.lerp(look, camSnap || viewMode === 2 ? 1 : 1 - Math.exp(-dt * 6));
  if (camPos.y < 0.4) camPos.y = 0.4;
  camSnap = false;
  camera.position.copy(camPos);
  camera.up.lerp(up, viewMode === 2 ? 1 : 0.2).normalize();
  camera.lookAt(camLook);
  camera.updateProjectionMatrix();
}

// ---------- main loop ----------
function resize() {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(wrap); resize();

let last = performance.now(), acc = 0;
const DT = 1 / 240;
let wheelSpin = 0, paused = false;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (state === 'charging') {
    chargeT += dt;
    const p = (chargeT / 1.5) % 2; charge = p < 1 ? p : 2 - p;
    plunger.position.z = charge * 1.1;
  } else if (state === 'running' && plunger.position.z > 0) {
    plunger.position.z = Math.max(0, plunger.position.z - dt * 18);
  }
  if (state === 'running' && !paused) {
    acc += dt;
    while (acc >= DT && state === 'running') {
      car.t += DT; stepTrack(car, track, DT);
      if (car.mode !== 'track') { handleEvents(); break; }
      if (car.reversed && !car.finished) {
        reverseTimer += DT;
        if (reverseTimer > 3.5) { car.mode = 'stopped'; car.events.push({ type: 'stopped', s: car.s }); }
      }
      if (car.events.length) handleEvents();
    }
    if (state === 'running' && car.mode === 'stopped') handleEvents();
  } else acc = 0;
  if (state === 'air' || (state === 'result' && air)) {
    let t = dt; while (t > 0) { const h = Math.min(1 / 240, t); stepAir(h); t -= h; }
  }

  // place the car
  if (air) {
    carObj.position.copy(air.pos); carObj.quaternion.copy(air.q);
  } else {
    placeAt(carObj, car.s);
  }
  const wheelRate = air ? air.vel.length() : car.v;
  wheelSpin -= (wheelRate / 0.19) * dt;
  carObj.userData.wheels.forEach(w => { w.rotation.z = wheelSpin; });

  // booster wheels
  boosters.forEach(b => {
    b.flash = Math.max(0, (b.flash || 0) - dt * 2);
    const rate = 18 + b.flash * 40;
    b.wheels.forEach(w => { w.rotation.y += rate * dt * w.userData.dir; });
    b.lamp.material.emissiveIntensity = 0.5 + b.flash * 2.5 + Math.sin(now * 0.008) * 0.15;
  });
  updateSparks(dt);

  // HUD
  const speed = air ? air.vel.length() : Math.abs(car.v);
  $('speed').textContent = Math.round(speed * MPH);
  $('powerFill').style.width = (charge * 100).toFixed(1) + '%';
  $('power').classList.toggle('live', state === 'charging');
  Sound.update(state === 'running' ? car.v : 0, state === 'running', state === 'charging', charge);

  updateCamera(dt, now);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
$('best').textContent = best;
resetRun();
requestAnimationFrame(t => { last = t; frame(t); });
window.__game = { get car() { return car; }, get state() { return state; }, get air() { return air; }, track, targetS, startCharge, release, launchWith: c => { startCharge(); charge = c; release(); }, resetRun, cycleView, pose: s => { paused = true; car.s = s; state = 'running'; $('hint').hidden = true; }, unpause: () => { paused = false; } };
}
