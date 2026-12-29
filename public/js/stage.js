// The palace hall: one persistent 3D scene that every screen plays in front of.
import * as THREE from 'three';
import { figure, GOLD, chitMaterials, palaceEnvironment } from './dolls.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = {
  io: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  out: (t) => 1 - (1 - t) ** 3,
  back: (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2,
  lin: (t) => t,
};
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const texture = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const glowTex = () => texture(canvas(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,220,150,.55)'); g.addColorStop(1, 'rgba(255,160,60,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }));

function tileTexture() { // Athangudi-style cement tiles, 2 x 2 repeat
  const t = texture(canvas(512, 512, (c) => {
    const s = 256;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      c.save(); c.translate((i + 0.5) * s, (j + 0.5) * s); c.fillStyle = (i + j) % 2 ? '#6b1a2a' : '#4a0f1e'; c.fillRect(-s / 2, -s / 2, s, s);
      c.fillStyle = '#a04a34'; for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(s * 0.2, -s * 0.2, 0, -s * 0.42); c.quadraticCurveTo(-s * 0.2, -s * 0.2, 0, 0); c.fill(); }
      c.fillStyle = '#d39a3c'; c.beginPath(); c.arc(0, 0, s * 0.07, 0, 7); c.fill(); c.fillStyle = '#1f6f6b'; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.beginPath(); c.arc(x * s / 2, y * s / 2, s * 0.13, 0, 7); c.fill(); }
      c.strokeStyle = '#2a0711'; c.lineWidth = 3; c.strokeRect(-s / 2, -s / 2, s, s); c.restore();
    }
  })); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(17, 17); return t;
}
function kolamTexture() { // rice-flour kolam: one looping line around a ring of dots
  return texture(canvas(1536, 1536, (c, w) => {
    c.translate(w / 2, w / 2); c.fillStyle = '#360813'; c.beginPath(); c.arc(0, 0, 760, 0, 7); c.fill(); c.strokeStyle = '#e0a94a'; c.lineWidth = 12; for (const r of [750, 712]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); }
    c.strokeStyle = '#ffe9c4'; c.lineWidth = 9; for (const [amp, k, r0] of [[70, 16, 570], [-70, 16, 570], [62, 12, 350], [-62, 12, 350], [40, 6, 150], [-40, 6, 150]]) { c.beginPath(); for (let a = 0; a <= 900; a++) { const t = (a / 900) * TAU, r = r0 + amp * Math.sin(k * t); c.lineTo(Math.cos(t) * r, Math.sin(t) * r); } c.closePath(); c.stroke(); }
    c.fillStyle = '#ffe9c4'; for (const [k, r] of [[32, 570], [24, 350], [12, 150], [32, 676], [24, 455], [1, 0]]) for (let i = 0; i < k; i++) { const t = ((i + 0.5) / k) * TAU; c.beginPath(); c.arc(Math.cos(t) * r, Math.sin(t) * r, 9, 0, 7); c.fill(); }
  }));
}

function skyTexture() { // dusk over the temple town
  return texture(canvas(2048, 1024, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#062a3a'); g.addColorStop(0.45, '#0f5d6b'); g.addColorStop(0.7, '#d9804a'); g.addColorStop(0.82, '#f5b565'); g.addColorStop(1, '#7a2c35'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff3d6'; for (let i = 0; i < 260; i++) { c.globalAlpha = Math.random() * 0.8; c.beginPath(); c.arc(Math.random() * w, Math.random() * h * 0.45, Math.random() * 1.8 + 0.4, 0, 7); c.fill(); } c.globalAlpha = 1;
    const m = c.createRadialGradient(1290, 520, 24, 1290, 520, 150); m.addColorStop(0, 'rgba(255,240,205,.6)'); m.addColorStop(1, 'rgba(255,240,205,0)'); c.fillStyle = m; c.fillRect(1130, 360, 320, 320);
    c.fillStyle = '#fff1cf'; c.beginPath(); c.arc(1290, 520, 40, 0, 7); c.fill();
    const tower = (x, base, bw, th, col, lit) => {
      c.fillStyle = col; const tiers = 8;
      for (let i = 0; i < tiers; i++) { const y = base - (i / tiers) * th, ww = bw * (1 - i * 0.085), hh = th / tiers; c.beginPath(); c.moveTo(x - ww / 2, y); c.lineTo(x - ww / 2 * 0.95, y - hh); c.lineTo(x + ww / 2 * 0.95, y - hh); c.lineTo(x + ww / 2, y); c.fill(); c.fillRect(x - ww / 2 - 5, y - 4, ww + 10, 4); for (let k = 0; k < 7; k++) { c.beginPath(); c.arc(x - ww / 2 + (k + 0.5) * ww / 7, y - hh * 0.98, ww / 22, 0, 7); c.fill(); } }
      const tw = bw * 0.36; c.beginPath(); c.ellipse(x, base - th - 4, tw, bw * 0.11, 0, Math.PI, 0); c.fill(); for (let k = -2; k <= 2; k++) { c.beginPath(); c.ellipse(x + k * tw * 0.36, base - th - bw * 0.13, bw * 0.02, bw * 0.06, 0, 0, 7); c.fill(); }
      c.fillStyle = lit; for (let i = 0; i < tiers; i++) { const y = base - ((i + 0.55) / tiers) * th; c.fillRect(x - bw * 0.035, y - 7, bw * 0.07, 14); if (i % 2) for (const d of [-0.26, 0.26]) c.fillRect(x + d * bw * (1 - i * 0.085) - 2, y - 3, 4, 7); }
    };
    tower(560, 850, 110, 170, '#7a4a52', '#ffd98f'); tower(1500, 850, 120, 190, '#7a4a52', '#ffd98f'); tower(1160, 850, 80, 110, '#7a4a52', '#ffd98f'); tower(800, 860, 170, 290, '#33203a', '#ffe0a0');
    c.fillStyle = '#1f1428'; c.fillRect(0, 838, w, 186); for (let i = 0; i < 70; i++) { const x = i * 30, r = 10 + ((i * 37) % 17); c.beginPath(); c.arc(x, 840, r, 0, 7); c.fill(); }
  }));
}

export class Stage {
  constructor(el, { onPick, onHover, reduced = false }) {
    this.el = el; this.reduced = reduced; this.tweens = new Set(); this.time = 0; this.last = 0;
    this.insets = { top: 0.12, bottom: 0.25 }; this.selectable = new Set(); this.selected = null; this.focusSeat = null; this.tags = [];
    const r = (this.r = new THREE.WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' }));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    const s = (this.scene = new THREE.Scene()); s.background = new THREE.Color('#12060d'); s.fog = new THREE.Fog('#2a0b18', 20, 52);
    s.environment = palaceEnvironment(r); s.environmentIntensity = 0.55;
    this.cam = new THREE.PerspectiveCamera(30, 1, 0.5, 120); this.camPos = new THREE.Vector3(0, 4, 16); this.camAt = new THREE.Vector3(0, 1.5, 0);
    this.#hall(); this.#lights(); this.#seats(); this.#dust();
    this.ray = new THREE.Raycaster(); const at = new THREE.Vector2();
    const hit = (e) => {
      const b = el.getBoundingClientRect(); at.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); this.ray.setFromCamera(at, this.cam);
      let best = null, d = 1e9; for (const o of this.seats) { if (!this.selectable.has(o.i)) continue; const h = this.ray.intersectObject(o.hit, false)[0]; if (h && h.distance < d) { d = h.distance; best = o.i; } } return best;
    };
    el.addEventListener('click', (e) => { const i = hit(e); if (i !== null) onPick(i); });
    el.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { const i = hit(e); if (i !== this.hover) { this.hover = i; el.style.cursor = i === null ? '' : 'pointer'; onHover?.(i); } } });
    new ResizeObserver(() => this.resize()).observe(el); this.resize(); this.#frameCam(true);
    r.setAnimationLoop((t) => this.#tick(t));
  }

  // ---------- set building ----------
  #hall() {
    const s = this.scene, stone = new THREE.MeshPhysicalMaterial({ color: '#7d1626', roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 });
    const plaster = new THREE.MeshStandardMaterial({ color: '#6d1a2b', roughness: 0.75 });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(24, 72), new THREE.MeshPhysicalMaterial({ map: tileTexture(), roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.25, envMapIntensity: 0.3 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
    const kolam = new THREE.Mesh(new THREE.CircleGeometry(3.1, 72), new THREE.MeshStandardMaterial({ map: kolamTexture(), roughness: 0.55, envMapIntensity: 0.3, polygonOffset: true, polygonOffsetFactor: -2 })); kolam.rotation.x = -Math.PI / 2; kolam.position.set(0, 0.012, 3.9); kolam.receiveShadow = true; s.add(kolam);
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(76, 38), new THREE.MeshBasicMaterial({ map: skyTexture(), fog: false, toneMapped: false })); sky.position.set(0, 11.5, -26); sky.material.color.setScalar(0.82); s.add(sky);

    const col = (x, z, k = 1) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(k);
      const L = (pts, m) => { const a = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 32), m); a.castShadow = a.receiveShadow = true; g.add(a); };
      L([[0.78, 0], [0.78, 0.35], [0.62, 0.42], [0.7, 0.6], [0.55, 0.78], [0.44, 0.95], [0.38, 4.7], [0.44, 4.8]], stone);
      L([[0.46, 0.93], [0.49, 0.98], [0.46, 1.03]], GOLD); L([[0.42, 1.5], [0.46, 1.54], [0.42, 1.58]], GOLD); L([[0.4, 4.4], [0.44, 4.44], [0.4, 4.48]], GOLD);
      L([[0.42, 4.75], [0.5, 4.82], [0.44, 4.9], [0.62, 5.15], [0.72, 5.3], [0.72, 5.4], [0, 5.4]], GOLD);
      s.add(g);
    };
    const Z = -7.5, bay = 4.6; for (let i = -3; i <= 2; i++) col((i + 0.5) * bay, Z);
    // cusped arcade wall
    const wall = new THREE.Shape(); wall.moveTo(-20, 5.4);
    const archPts = (cx, w, y0, h) => { // multifoil arch
      const pts = [], n = 7; for (let k = 0; k < n; k++) for (let j = 0; j < 9; j++) { const t = (k + j / 9) / n, a = Math.PI * (1 - t), bump = 1 - 0.13 * Math.abs(Math.sin(t * n * Math.PI)) + 0.06; pts.push([cx + Math.cos(a) * w * bump, y0 + Math.sin(a) * h * bump]); } return pts;
    };
    const edge = [];
    for (let i = -3; i <= 3; i++) { const cx = i * bay, p = archPts(cx, bay / 2 - 0.5, 5.4, 2.5); p.forEach(([x, y]) => wall.lineTo(x, Math.max(5.4, y))); wall.lineTo(cx + bay / 2 - 0.5, 5.4); edge.push(p); }
    wall.lineTo(20, 5.4); wall.lineTo(20, 15); wall.lineTo(-20, 15); wall.closePath();
    const wm = new THREE.Mesh(new THREE.ExtrudeGeometry(wall, { depth: 0.7, bevelEnabled: false }), plaster); wm.position.z = Z - 0.35; wm.receiveShadow = true; s.add(wm);
    edge.forEach((p) => { const c = new THREE.CatmullRomCurve3(p.map(([x, y]) => new THREE.Vector3(x, Math.max(5.42, y), Z + 0.38))); s.add(new THREE.Mesh(new THREE.TubeGeometry(c, 90, 0.055, 8), GOLD)); });
    for (const y of [8.9, 9.25, 12.6]) { const b = new THREE.Mesh(new THREE.BoxGeometry(40, 0.09, 0.12), GOLD); b.position.set(0, y, Z + 0.4); s.add(b); }
    const disc = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 14, 10), GOLD, 60); const M = new THREE.Matrix4(); for (let i = 0; i < 60; i++) disc.setMatrixAt(i, M.makeScale(1, 1, 0.5).setPosition((i - 29.5) * 0.62, 9.07, Z + 0.4)); s.add(disc);
    const low = new THREE.Mesh(new THREE.BoxGeometry(40, 0.7, 0.4), plaster); low.position.set(0, 0.35, Z - 0.3); s.add(low);
    col(-8.6, -2.6, 1.12); col(8.6, -2.6, 1.12);

    // hanging brass lamps
    this.glowMap = glowTex(); this.lamps = [];
    for (const [x, y, z, k] of [[-4.6, 6.4, -4.4, 1], [4.6, 6.4, -4.4, 1], [-2.3, 9.3, -5.2, 0.9], [2.3, 9.3, -5.2, 0.9], [-6.9, 7.6, -5.4, 0.85], [6.9, 7.6, -5.4, 0.85]]) {
      const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(k);
      const pts = [[0, -0.42], [0.05, -0.36], [0.03, -0.28], [0.3, -0.12], [0.34, -0.04], [0.12, 0], [0.05, 0.1], [0.05, 0.5], [0.16, 0.6], [0.02, 0.75], [0.015, 9]].map(([a, b]) => new THREE.Vector2(a, b)); g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 24), GOLD));
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, f = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowMap, color: '#ffc873', blending: THREE.AdditiveBlending, depthWrite: false })); f.position.set(Math.sin(a) * 0.31, 0.08, Math.cos(a) * 0.31); f.scale.setScalar(0.42); g.add(f); }
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowMap, color: '#ff9b3d', blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 })); halo.scale.setScalar(3.4); g.add(halo); s.add(g); this.lamps.push(halo);
    }
  }
  #lights() {
    const s = this.scene; s.add(new THREE.HemisphereLight('#ffd7ad', '#4a1022', 0.55));
    const key = (this.key = new THREE.SpotLight('#ffe0b0', 420, 40, 0.62, 0.7, 2)); key.position.set(-6, 11, 11); key.target.position.set(0, 1, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; key.shadow.camera.near = 4; key.shadow.camera.far = 32; s.add(key, key.target);
    const rim = new THREE.DirectionalLight('#4fd0cc', 1.7); rim.position.set(7, 6, -8); s.add(rim);
    const spot = (this.spot = new THREE.SpotLight('#ffd58a', 0, 26, 0.2, 0.6, 1.6)); spot.position.set(0, 13, 6); s.add(spot, spot.target); this.spotAt = new THREE.Vector3();
  }
  #seats() {
    const cloth = new THREE.MeshPhysicalMaterial({ color: '#0d5c5a', roughness: 0.4, clearcoat: 0.5 }), dark = new THREE.MeshPhysicalMaterial({ color: '#2d0a14', roughness: 0.35, clearcoat: 0.6 });
    const ringGeo = new THREE.TorusGeometry(1.0, 0.035, 10, 64);
    this.seats = [0, 1, 2, 3, 4].map((i) => {
      const g = new THREE.Group(), top = new THREE.Group(), spin = new THREE.Group();
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 1.05, 1, 56), cloth); drum.position.y = 0.5; const ped = new THREE.Group(); ped.add(drum);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.1, 56), dark); cap.position.y = 0.05;
      const g1 = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.035, 10, 64), GOLD); g1.rotation.x = Math.PI / 2; g1.position.y = 0.1; const g2 = g1.clone(); g2.position.y = -0.02;
      for (const m of [drum, cap]) { m.castShadow = m.receiveShadow = true; }
      const halo = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffd36b', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); halo.rotation.x = Math.PI / 2; halo.position.y = 0.16;
      const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1, 3.1, 12), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 1.5;
      top.add(cap, g1, g2, halo, hit, spin); g.add(ped, top); this.scene.add(g);
      return { i, g, top, ped, spin, halo, hit, figs: {}, shown: null, yaw: 0, lift: 0, phase: i * 1.7, kick: 0 };
    });
  }
  #dust() {
    const n = this.reduced ? 0 : 130, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 18; p[i * 3 + 1] = Math.random() * 11; p[i * 3 + 2] = -6 + Math.random() * 11; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.dust = new THREE.Points(g, new THREE.PointsMaterial({ map: this.glowMap, color: '#ffc46b', size: 0.1, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })); this.scene.add(this.dust);
  }

  // ---------- layout and camera ----------
  resize() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, w < 700 ? 1.75 : 2)); this.r.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.w = w; this.h = h; this.tall = w / h < 0.95; this.#place(); this.#frameCam(true);
  }
  setInsets(top, bottom) { this.insets = { top, bottom }; this.#frameCam(); }
  setOrder(order) { this.order = order; this.#place(); }
  #place() {
    const order = this.order ?? [0, 1, 2, 3, 4];
    order.forEach((seat, k) => {
      const s = this.seats[seat]; let x, z, y;
      if (this.tall) { const back = k < 3; x = back ? (k - 1) * 2.25 : (k - 3.5) * 2.5; y = back ? 4.05 : 0.45; z = back ? -1.8 + Math.abs(k - 1) * 0.35 : 1.2; }
      else { const d = k - 2; x = d * 2.35; z = d * d * 0.36 - 0.7; y = 0.5 + (d === 0 ? 0.3 : Math.abs(d) === 1 ? 0.12 : 0); }
      s.g.position.set(x, 0, z); s.y = y; s.top.position.y = y; s.ped.scale.y = y; s.base = -x * 0.055;
    });
  }
  #frameCam(now) {
    const { top, bottom } = this.insets, W = this.tall ? 7.3 : 13.3, H = this.tall ? 7.8 : 4.2, cy = this.tall ? 3.9 : 2.1, t = Math.tan((this.cam.fov * Math.PI) / 360);
    const vis = Math.max(H / Math.max(0.2, 1 - top - bottom), W / this.cam.aspect); const f = top + (1 - top - bottom) / 2 - 0.5;
    const d = vis / 2 / t, aimY = cy + f * vis;
    this.wantPos = new THREE.Vector3(0, aimY + d * 0.13, d); this.wantAt = new THREE.Vector3(0, aimY, 0);
    if (now) { this.camPos.copy(this.wantPos); this.camAt.copy(this.wantAt); }
  }

  // ---------- tweens ----------
  tween(ms, fn, { delay = 0, e = ease.io, done } = {}) { const tw = { t0: performance.now(), ms, fn, delay, e, done }; this.tweens.add(tw); return tw; }
  after(ms, fn) { this.tween(1, () => {}, { delay: ms, done: fn }); }

  // ---------- dolls ----------
  #fig(s, role) {
    if (!s.figs[role]) { const f = figure(role); f.visible = false; f.userData.head = f.getObjectByName('head'); f.userData.chit = f.getObjectByName('chit'); s.spin.add(f); s.figs[role] = f; } return s.figs[role];
  }
  /** Show `role` ('wood', a character, or null for an empty seat). */
  show(seat, role, { spin = true, delay = 0, burst = false } = {}) {
    const s = this.seats[seat]; if (s.want === role) return; s.want = role;
    const swap = () => { if (s.want !== role) return; for (const k in s.figs) s.figs[k].visible = false; if (role) this.#fig(s, role).visible = true; s.shown = role; };
    if (!spin || this.reduced) { this.after(delay, swap); if (burst) this.after(delay, () => this.burst(seat)); return; }
    const was = s.shown; let done = false;
    this.tween(1100, (k, raw) => {
      if (s.want !== role && done) return; if (raw >= 0.5 && !done) { done = true; swap(); if (burst) this.burst(seat); }
      s.turn = k * TAU * (was ? 2 : 1); const q = Math.sin(raw * Math.PI); s.squash = was && role ? 1 - q * 0.25 : raw < 0.5 ? (was ? 1 - raw * 2 : 0.001) : role ? ease.back((raw - 0.5) * 2) : 0.001;
    }, { delay, done: () => { s.turn = 0; s.squash = 1; if (!done) swap(); s.kick = 1; } });
  }
  chits(on) { for (const s of this.seats) s.chit = on; }
  bob(seat, k = 1.4) { this.seats[seat].kick = k; }
  hop(seat) { const s = this.seats[seat]; this.tween(520, (k, r) => { s.lift = Math.sin(r * Math.PI) * 0.5; }, { e: ease.lin, done: () => { s.lift = 0; s.kick = 1.6; } }); }

  burst(seat, color = '#ffcf6a', n = 110) {
    if (this.reduced) return; const p0 = this.seats[seat].top.getWorldPosition(new THREE.Vector3()); p0.y += 1.6;
    const pos = new Float32Array(n * 3), vel = []; for (let i = 0; i < n; i++) { const a = Math.random() * TAU, u = Math.random() * 1.6 - 0.5, v = 1.5 + Math.random() * 3.4; vel.push([Math.cos(a) * v, u * v + 1.6, Math.sin(a) * v]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const m = new THREE.PointsMaterial({ map: this.glowMap, color, size: 0.26, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); const pts = new THREE.Points(g, m); pts.frustumCulled = false; this.scene.add(pts);
    this.tween(1500, (k, r) => { const t = r * 1.5, dr = (1 - Math.exp(-2.4 * t)) / 2.4; for (let i = 0; i < n; i++) { pos[i * 3] = p0.x + vel[i][0] * dr; pos[i * 3 + 1] = p0.y + vel[i][1] * dr - 1.5 * t * t; pos[i * 3 + 2] = p0.z + vel[i][2] * dr; } g.attributes.position.needsUpdate = true; m.opacity = 1 - r ** 2; }, { e: ease.lin, done: () => { this.scene.remove(pts); g.dispose(); m.dispose(); } });
  }
  #chit(k = 1.5) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.5 * k, 0.36 * k, 0.03), chitMaterials()); m.castShadow = true; this.scene.add(m); return m; }
  #hold(seat) { const p = this.seats[seat].top.getWorldPosition(new THREE.Vector3()); p.y += 1.1; p.z += 0.95; return p; }

  /** Shuffle five chits in the air and deal one to every seat. */
  deal(onDeal) {
    const c = new THREE.Vector3(0, this.tall ? 4.6 : 3.3, 3.4), R = this.tall ? 1.7 : 2.3;
    [0, 1, 2, 3, 4].forEach((seat, i) => {
      const m = this.#chit(1.9), end = this.#hold(seat), a0 = (i / 5) * TAU; let from = null;
      this.tween(2900, (k, r) => {
        const open = Math.sin(Math.min(1, r * 1.25) * Math.PI * 0.5), a = a0 + k * TAU * 2.4, rr = R * open * (1 - 0.72 * Math.max(0, Math.sin(r * TAU * 1.5)) ** 2);
        m.position.set(c.x + Math.cos(a) * rr, c.y + Math.sin(a) * rr * 0.5, c.z + Math.sin(a) * 0.6); m.rotation.set(Math.sin(r * 14 + i) * 0.35, r * TAU * 2, Math.cos(a) * 0.3); m.scale.setScalar(0.3 + 0.7 * open);
      });
      this.tween(650, (k) => { from ??= { p: m.position.clone(), ry: m.rotation.y % TAU, s: m.scale.x }; m.position.lerpVectors(from.p, end, k); m.position.y += Math.sin(k * Math.PI) * 0.9; m.rotation.set(-0.2 * k, from.ry * (1 - k), 0); m.scale.setScalar(from.s + (0.53 - from.s) * k); },
        { delay: 2950 + i * 240, done: () => { this.scene.remove(m); m.geometry.dispose(); this.seats[seat].chit = true; this.bob(seat, 1.8); onDeal?.(i); } });
    });
  }

  /** Two chits cross in the air between seats a and b; the crown moves with them. */
  exchange(a, b, role) {
    const A = this.#hold(a), B = this.#hold(b); this.show(a, 'wood', { delay: 900 });
    [[A, B, 1], [B, A, -1]].forEach(([p, q, d]) => {
      const m = this.#chit(1.7), trail = []; m.visible = false; const mid = p.clone().lerp(q, 0.5); mid.y += 1.5 + d * 0.75; mid.z += 1.9 + d * 0.5; const path = new THREE.QuadraticBezierCurve3(p, mid, q);
      for (let i = 0; i < 9; i++) { const t = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowMap, color: d > 0 ? '#ffc65c' : '#63e0d6', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.8 - i * 0.08 })); t.scale.setScalar(0.75 - i * 0.06); t.visible = false; this.scene.add(t); trail.push(t); }
      this.tween(1900, (k, r) => { m.visible = true; path.getPoint(k, m.position); m.rotation.set(0, d * k * TAU * 2, Math.sin(k * Math.PI) * d * 0.35); m.scale.setScalar(0.6 + Math.sin(k * Math.PI) * 0.65); trail.forEach((t, i) => { t.visible = r > 0.03 && r < 0.97; path.getPoint(clamp(k - (i + 1) * 0.028, 0, 1), t.position); }); },
        { delay: 1500, done: () => { this.scene.remove(m, ...trail); m.geometry.dispose(); trail.forEach((t) => t.material.dispose()); } });
    });
    this.after(1500, () => { this.seats[a].chit = this.seats[b].chit = false; }); this.after(3400, () => { this.seats[a].chit = this.seats[b].chit = true; }); this.show(b, role, { delay: 3300, burst: true }); this.after(3500, () => { this.focus(b); });
  }

  /** Iron bars slam down around a seat; clearJail lifts them. */
  jail(seat) {
    this.clearJail(); const s = this.seats[seat], g = (this.cell = new THREE.Group()), iron = new THREE.MeshStandardMaterial({ color: '#8f97a3', metalness: 1, roughness: 0.38 });
    const bar = new THREE.CylinderGeometry(0.035, 0.035, 3.3, 10); for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, m = new THREE.Mesh(bar, iron); m.position.set(Math.sin(a) * 0.96, 1.65, Math.cos(a) * 0.96); m.castShadow = true; g.add(m); }
    for (const y of [0.1, 3.3]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.055, 10, 48), iron); t.rotation.x = Math.PI / 2; t.position.y = y; g.add(t); }
    g.position.y = 9; s.top.add(g); this.tween(620, (k, q) => { const b = q < 0.6 ? 1 - (q / 0.6) ** 2 : Math.sin(((q - 0.6) / 0.4) * Math.PI) * 0.05; g.position.y = 0.1 + b * 9; }, { e: ease.lin, done: () => { s.kick = 2.4; } });
  }
  clearJail() { this.cell?.removeFromParent(); this.cell = null; }

  focus(seat) { this.focusSeat = seat; }
  setSelectable(seats) { this.selectable = new Set(seats); if (!this.selectable.has(this.hover)) { this.hover = null; this.el.style.cursor = ''; } }
  select(seat) { this.selected = seat; if (seat !== null) this.bob(seat, 1.2); }

  // ---------- frame ----------
  #tick(ms) {
    const dt = Math.min(0.05, (ms - this.last) / 1000 || 0); this.last = ms; this.time += dt; const T = this.time;
    for (const tw of [...this.tweens]) { const r = (ms - tw.t0 - tw.delay) / tw.ms; if (r < 0) continue; const q = Math.min(1, r); tw.fn(tw.e(q), q); if (q >= 1) { this.tweens.delete(tw); tw.done?.(); } }
    const k = 1 - Math.exp(-dt * 3.2); this.camPos.lerp(this.wantPos, k); this.camAt.lerp(this.wantAt, k);
    const sway = this.reduced ? 0 : 1; this.cam.position.copy(this.camPos); this.cam.position.x += Math.sin(T * 0.21) * 0.35 * sway; this.cam.position.y += Math.sin(T * 0.17) * 0.12 * sway; this.cam.lookAt(this.camAt);
    const foc = this.focusSeat === null ? null : this.seats[this.focusSeat];
    if (foc) { foc.g.getWorldPosition(this.spotAt); this.spot.target.position.lerp(this.spotAt.setY(foc.y + 1), k * 1.4); this.spot.position.x += (foc.g.position.x * 0.6 - this.spot.position.x) * k; }
    this.spot.intensity += ((foc ? 260 : 0) - this.spot.intensity) * k; this.key.intensity += ((foc ? 270 : 420) - this.key.intensity) * k;
    const look = this.selected !== null ? this.seats[this.selected] : foc;
    for (const s of this.seats) {
      const can = this.selectable.has(s.i), sel = this.selected === s.i, hov = this.hover === s.i;
      s.halo.material.opacity += ((sel ? 1 : hov ? 0.8 : can ? 0.32 + Math.sin(T * 3 + s.i) * 0.14 : 0) - s.halo.material.opacity) * k * 2.5; s.halo.scale.setScalar(sel ? 1.07 + Math.sin(T * 5) * 0.02 : 1);
      s.raise = (s.raise ?? 0) + ((sel ? 0.22 : hov ? 0.1 : 0) - (s.raise ?? 0)) * k * 2.5;
      s.spin.position.y = 0.1 + s.lift + s.raise; s.spin.rotation.y = s.base + (s.turn ?? 0); const q = s.squash ?? 1; s.spin.scale.set(Math.max(0.001, q > 1 ? q : 0.5 + q / 2), Math.max(0.001, q), Math.max(0.001, q > 1 ? q : 0.5 + q / 2));
      s.kick *= Math.exp(-dt * 1.1); const f = s.shown && s.figs[s.shown]; if (!f) continue; const h = f.userData.head; if (f.userData.chit) f.userData.chit.visible = !!s.chit;
      const amp = (0.035 + s.kick * 0.13) * sway; h.rotation.z = Math.sin(T * 2.3 + s.phase) * amp; h.rotation.x = Math.sin(T * 1.7 + s.phase * 2) * amp * 0.7;
      let want = 0; if (look && look !== s) want = clamp((look.g.position.x - s.g.position.x) * 0.13, -0.5, 0.5); s.yaw += (want - s.yaw) * k; h.rotation.y = s.yaw;
    }
    this.lamps.forEach((l, i) => { l.material.opacity = 0.42 + Math.sin(T * 5.3 + i * 2) * 0.05 + Math.sin(T * 9.1 + i) * 0.03; });
    if (!this.reduced) { const p = this.dust.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) + dt * (0.1 + (i % 5) * 0.03); if (y > 11) y = 0; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(T * 0.6 + i) * dt * 0.08); } p.needsUpdate = true; }
    this.r.render(this.scene, this.cam); this.#tagsAt();
  }
  #tagsAt() {
    const v = (this.v ??= new THREE.Vector3());
    for (const s of this.seats) { const el = this.tags[s.i]; if (!el) continue; v.set(s.g.position.x, s.y - 0.12, s.g.position.z + 1.05).project(this.cam); el.style.transform = `translate(-50%,0) translate(${((v.x + 1) / 2 * this.w).toFixed(1)}px,${((1 - v.y) / 2 * this.h).toFixed(1)}px)`; }
  }
}
