// The cast: lathe-turned, hand-painted bobble-head dolls in the Thanjavur style.
// Each figure is ~3 units tall, faces +z, and has a child named "head" that can bob and turn.
import * as THREE from 'three';

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const HEAD_R = 0.47;
const NECK_Y = 1.56;

// ---------- materials ----------
const lacquer = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.22, ...o });
export const GOLD = new THREE.MeshStandardMaterial({ color: '#eeb03c', metalness: 1, roughness: 0.24 });
const RUBY = lacquer('#c2102f', { roughness: 0.1, emissive: '#5c0010' });
const EMERALD = lacquer('#0b8f5f', { roughness: 0.1, emissive: '#003a24' });
const PEARL = lacquer('#fff4e2', { roughness: 0.25 });
const HAIR = lacquer('#17100f', { roughness: 0.35 });
const WHITE_HAIR = lacquer('#efe9df', { roughness: 0.7, clearcoat: 0.1 });

// ---------- painted textures: colour + a matching metal map so gold paint really shines ----------
function paint(w, h, base, draw, rough = 105) {
  const make = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d'); };
  const col = make(), met = make();
  col.fillStyle = base; col.fillRect(0, 0, w, h);
  met.fillStyle = `rgb(0,${rough},0)`; met.fillRect(0, 0, w, h);
  const api = {
    w, h,
    ink(color, fn) { api.run(col, color, fn); api.run(met, `rgb(0,${rough},0)`, fn); },
    gold(fn) { api.run(col, '#efb443', fn); api.run(met, 'rgb(0,68,255)', fn); },
    soft(fn) { col.save(); fn(col); col.restore(); },
    run(c, s, fn) { c.save(); c.fillStyle = s; c.strokeStyle = s; c.lineCap = c.lineJoin = 'round'; fn(c); c.restore(); },
  };
  draw(api);
  const tex = (c, srgb) => {
    const t = new THREE.CanvasTexture(c.canvas);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping;
    return t;
  };
  const m = tex(met);
  return new THREE.MeshPhysicalMaterial({ map: tex(col, true), metalnessMap: m, roughnessMap: m, metalness: 1, roughness: 1, clearcoat: 0.6, clearcoatRoughness: 0.25 });
}
const dot = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const band = (c, y, h, w) => c.fillRect(0, y, w, h);
function buta(c, x, y, s) { // small paisley-like leaf motif
  c.save(); c.translate(x, y); c.scale(s, s);
  c.beginPath(); c.moveTo(0, -14); c.bezierCurveTo(12, -4, 10, 12, 0, 12); c.bezierCurveTo(-10, 12, -12, -4, 0, -14); c.fill();
  dot(c, -13, 10, 3); dot(c, 13, 10, 3); dot(c, 0, 19, 3); c.restore();
}
function temple(c, y, h, w, n) { // zari temple border: a row of triangles
  const s = w / n; c.beginPath();
  for (let i = 0; i < n; i++) { c.moveTo(i * s, y); c.lineTo((i + 0.5) * s, y - h); c.lineTo((i + 1) * s, y); }
  c.fill();
}
// texture v=1 is the top of the canvas; lathe v runs bottom to top, so canvas y=h is the hem
function silk(base, border, { motifs = true, second = null, hem = true } = {}) {
  return paint(1024, 512, base, (p) => {
    if (motifs) p.gold((c) => { for (let r = 0; r < 5; r++) for (let i = 0; i < 16; i++) buta(c, (i + (r % 2) / 2) * 64 + 16, 40 + r * 66, 0.72); });
    if (second) p.ink(second, (c) => { for (let r = 0; r < 5; r++) for (let i = 0; i < 16; i++) dot(c, (i + (r % 2) / 2) * 64 + 16, 42 + r * 66, 3.4); });
    if (!hem) return;
    p.ink(border, (c) => { band(c, 372, 140, 1024); });
    p.gold((c) => {
      temple(c, 372, 34, 1024, 32); band(c, 372, 9, 1024); band(c, 388, 4, 1024); band(c, 452, 5, 1024); band(c, 466, 24, 1024);
      for (let i = 0; i < 32; i++) { c.save(); c.translate(i * 32 + 16, 421); c.rotate(Math.PI / 4); c.fillRect(-8, -8, 16, 16); c.restore(); }
    });
    p.ink(border, (c) => { for (let i = 0; i < 64; i++) dot(c, i * 16 + 8, 478, 4); for (let i = 0; i < 32; i++) dot(c, i * 32 + 16, 421, 4); });
  });
}

// ---------- geometry helpers ----------
function lathe(points, mat, seg = 56, samples = 48) {
  const curve = new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y)));
  const pts = curve.getSpacedPoints(samples).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  return shade(new THREE.Mesh(new THREE.LatheGeometry(pts, seg), mat));
}
const turned = (points, mat, seg = 40) => shade(new THREE.Mesh(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat));
function shade(m) { m.castShadow = true; m.receiveShadow = true; return m; }
function ball(r, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = shade(new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), mat));
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m;
}
const beadGeo = new THREE.SphereGeometry(1, 12, 10);
function beads(points, r, mat) {
  const m = new THREE.InstancedMesh(beadGeo, mat, points.length);
  const M = new THREE.Matrix4();
  points.forEach((p, i) => m.setMatrixAt(i, M.makeScale(r, r, r).setPosition(p)));
  m.castShadow = true; return m;
}
const ring = (n, r, y, from = 0, to = Math.PI * 2) => Array.from({ length: n }, (_, i) => {
  const a = from + ((to - from) * i) / (to - from > 6.2 ? n : n - 1); return V(Math.sin(a) * r, y, Math.cos(a) * r);
});
function tube(points, radius, mat, seg = 28) { // radius: number or t => number
  const curve = new THREE.CatmullRomCurve3(points);
  const g = new THREE.TubeGeometry(curve, seg, 1, 14, false);
  const pos = g.attributes.position, p = V(0, 0), q = V(0, 0);
  for (let i = 0; i <= seg; i++) {
    const k = typeof radius === 'function' ? radius(i / seg) : radius;
    curve.getPointAt(i / seg, p);
    for (let j = 0; j <= 14; j++) {
      const n = i * 15 + j; q.fromBufferAttribute(pos, n).sub(p).multiplyScalar(k).add(p); pos.setXYZ(n, q.x, q.y, q.z);
    }
  }
  return shade(new THREE.Mesh(g, mat));
}
function torus(r, t, mat, y, sx = 1, sz = 1) {
  const m = shade(new THREE.Mesh(new THREE.TorusGeometry(r, t, 14, 56), mat)); m.rotation.x = Math.PI / 2; m.position.y = y; m.scale.set(sx, sz, 1); return m;
}

const SKIRT = [[0.62, 0], [0.7, 0.015], [0.77, 0.07], [0.8, 0.18], [0.75, 0.4], [0.62, 0.66], [0.5, 0.86], [0.43, 1.0]];
const TORSO = [[0.42, 0.98], [0.45, 1.08], [0.5, 1.2], [0.49, 1.31], [0.4, 1.42], [0.24, 1.5], [0.15, 1.55]];
const profile = new THREE.SplineCurve([...SKIRT.slice(3), ...TORSO.slice(1)].map(([r, y]) => new THREE.Vector2(r, y))).getSpacedPoints(120);
function bodyR(y) { let b = profile[0]; for (const p of profile) if (Math.abs(p.y - y) < Math.abs(b.y - y)) b = p; return b.x; }

/** A strip of cloth lying on the body. path: [angle, height][], angle 0 = front. */
function sash(path, width, mat, lift = 0.022) {
  const curve = new THREE.SplineCurve(path.map(([a, y]) => new THREE.Vector2(a, y)));
  const n = 60, k = 6, pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const p = curve.getPoint(i / n), t = curve.getTangent(i / n), r0 = bodyR(p.y);
    const tx = t.x * r0, ty = t.y, l = Math.hypot(tx, ty) || 1;
    for (let j = 0; j <= k; j++) {
      const s = (j / k - 0.5) * width, y = p.y + (tx / l) * s, a = p.x - ((ty / l) * s) / r0;
      const r = bodyR(y) + lift * (1 - 0.7 * Math.abs(j / k - 0.5) * 2);
      pos.push(Math.sin(a) * r, y, Math.cos(a) * r); uv.push((i / n) * 2, j / k);
      if (i < n && j < k) { const o = i * (k + 1) + j; idx.push(o, o + k + 1, o + 1, o + 1, o + k + 1, o + k + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = mat.clone(); m.side = THREE.DoubleSide;
  return shade(new THREE.Mesh(g, m));
}
const zari = (base) => paint(256, 128, base, (p) => {
  p.gold((c) => { band(c, 0, 20, 256); band(c, 108, 20, 256); band(c, 28, 4, 256); band(c, 96, 4, 256); for (let i = 0; i < 4; i++) buta(c, i * 64 + 32, 62, 1); });
});

// ---------- head ----------
const face = (x, y, lift = 0) => V(x, y, Math.sqrt(Math.max(0, HEAD_R ** 2 - x * x - y * y)) + lift);
function headTexture(skin, o) {
  return paint(2048, 1024, skin, (p) => {
    const X = 512, Y = 520;
    p.soft((c) => {
      for (const s of [-1, 1]) {
        const g = c.createRadialGradient(X + s * 165, Y + 95, 5, X + s * 165, Y + 95, 82);
        g.addColorStop(0, o.blush ?? 'rgba(208,58,40,.42)'); g.addColorStop(1, 'rgba(208,58,40,0)');
        c.fillStyle = g; c.fillRect(X - 300, Y - 60, 600, 300);
      }
    });
    if (o.stubble) p.soft((c) => {
      c.fillStyle = 'rgba(30,22,20,.34)';
      for (let i = 0; i < 900; i++) { const a = Math.random() * Math.PI, r = 120 + Math.random() * 110; dot(c, X + Math.cos(a) * r * 1.15, Y + 70 + Math.sin(a) * r, 2.3); }
    });
    if (o.mask) {
      p.ink('#15131a', (c) => {
        band(c, Y - 66, 96, 2048);
        c.beginPath(); c.ellipse(X - 108, Y - 8, 118, 84, -0.1, 0, 7); c.ellipse(X + 108, Y - 8, 118, 84, 0.1, 0, 7); c.fill();
      });
    }
    for (const s of [-1, 1]) {
      const eye = (c, grow) => {
        c.beginPath(); c.moveTo(-74 - grow, 8 + grow * 0.3);
        c.bezierCurveTo(-38, -56 - grow, 34, -58 - grow, 82 + grow * 1.5, -8 - grow * 0.4);
        c.bezierCurveTo(44, 44 + grow, -34, 46 + grow, -74 - grow, 8 + grow * 0.3); c.closePath();
      };
      const at = (c) => { c.translate(X + s * 108, Y); c.scale(s, 1); };
      if (!o.mask) p.ink('#140b0a', (c) => { at(c); eye(c, 12); c.fill(); c.lineWidth = 11; c.beginPath(); c.moveTo(70, -8); c.quadraticCurveTo(100, -14, 122, -34); c.stroke(); });
      p.ink('#fffaf0', (c) => { at(c); eye(c, 0); c.fill(); });
      p.ink(o.iris ?? '#3a1a0c', (c) => { at(c); eye(c, 0); c.clip(); dot(c, 6 + (o.glance ?? 0) * s, -6, 41); });
      p.ink('#090505', (c) => { at(c); eye(c, 0); c.clip(); dot(c, 6 + (o.glance ?? 0) * s, -6, 24); });
      p.ink('#ffffff', (c) => { at(c); dot(c, 6 + 13 * s + (o.glance ?? 0) * s, -21, 10); });
      if (o.lids) p.ink(o.lids, (c) => { at(c); eye(c, 2); c.clip(); c.fillRect(-100, -70, 220, 36); });
      p.ink(o.brow ?? '#1a0f0c', (c) => {
        at(c); c.lineWidth = o.browW ?? 15; c.beginPath(); c.moveTo(-66, -78 + (o.browIn ?? 0)); c.quadraticCurveTo(10, -118, 92, -74 + (o.browOut ?? 0)); c.stroke();
      });
    }
    p.ink(o.lip ?? '#a3271f', (c) => {
      const y = Y + 158, w = o.mouthW ?? 50;
      c.beginPath(); c.moveTo(X - w, y - 6); c.quadraticCurveTo(X - 20, y - 14, X, y - 4); c.quadraticCurveTo(X + 20, y - 14, X + w, y - 6);
      c.quadraticCurveTo(X, y + (o.smile ?? 36), X - w, y - 6); c.fill();
    });
    if (o.teeth) p.ink('#fff8ea', (c) => { c.beginPath(); c.moveTo(X - 44, Y + 154); c.quadraticCurveTo(X, Y + 160, X + 44, Y + 154); c.quadraticCurveTo(X, Y + 184, X - 44, Y + 154); c.fill(); });
    o.mark?.(p, X, Y);
  }, 100);
}
function makeHead(skin, o) {
  const h = new THREE.Group(); h.name = 'head'; h.position.y = NECK_Y;
  const inner = new THREE.Group(); inner.position.y = 0.46; h.add(inner);
  const skull = shade(new THREE.Mesh(new THREE.SphereGeometry(HEAD_R, 64, 48), headTexture(skin, o)));
  skull.rotation.y = 0; inner.add(skull);
  const skinMat = lacquer(skin);
  inner.add(ball(0.052, skinMat, 0, -0.045, HEAD_R + 0.012, 0.9, 1.15, 0.9));
  for (const s of [-1, 1]) inner.add(ball(0.095, skinMat, s * 0.465, -0.02, 0, 0.5, 1, 0.8));
  h.add(shade(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.2, 24), skinMat)));
  return { h, inner, skinMat };
}
function hairCap(inner, mat, tilt = -0.5, r = 0.493) {
  const m = shade(new THREE.Mesh(new THREE.SphereGeometry(r, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.52), mat)); m.rotation.x = tilt; inner.add(m);
}
function moustache(inner, mat, pts, r) {
  for (const s of [-1, 1]) inner.add(tube(pts.map(([x, y, l = 0.02]) => face(s * x, y, l)), (t) => r * (1 - t * 0.86) + 0.004, mat, 24));
}

// ---------- body ----------
function body(g, skirtMat, torsoMat) { g.add(lathe(SKIRT, skirtMat), lathe(TORSO, torsoMat)); }
function arm(g, side, hand, skinMat, sleeve, { cuff = GOLD, long = false } = {}) {
  const sh = V(side * 0.42, 1.33, 0), el = V(side * 0.7, 1.08, 0.1), hd = V(...hand);
  g.add(tube([sh, el, hd], (t) => 0.1 - t * 0.025, long ? sleeve : skinMat));
  const mid = V(side * 0.6, 1.2, 0.03);
  if (!long) g.add(tube([V(side * 0.36, 1.35, 0), V(side * 0.52, 1.28, 0.01), mid], (t) => 0.125 + t * 0.012, sleeve, 14));
  g.add(ball(0.1, skinMat, ...hand, 1, 1, 1));
  if (cuff) {
    const w = shade(new THREE.Mesh(new THREE.TorusGeometry(0.083, 0.024, 10, 24), cuff));
    const d = hd.clone().sub(el).normalize(); w.position.copy(hd).addScaledVector(d, -0.1); w.quaternion.setFromUnitVectors(V(0, 0, 1), d); g.add(w);
  }
}
function necklace(g, r, y, drop, n, size, mat) {
  g.add(beads(Array.from({ length: n }, (_, i) => {
    const a = -1.25 + (2.5 * i) / (n - 1), yy = y - Math.cos(a * 1.22) * drop, rr = Math.max(r, bodyR(yy) + size * 0.9); return V(Math.sin(a) * rr, yy, Math.cos(a) * rr);
  }), size, mat));
}

// ---------- the five characters ----------
function raja() {
  const g = new THREE.Group();
  body(g, silk('#b3122a', '#5d0a2c'), silk('#b3122a', '', { hem: false }));
  const { h, inner, skinMat } = makeHead('#c98450', {
    browW: 19, browIn: 8, mark: (p, X, Y) => {
      p.ink('#fff6e6', (c) => { c.lineWidth = 9; for (const d of [-124, -146, -168]) { c.beginPath(); c.moveTo(X - 46, Y + d); c.quadraticCurveTo(X, Y + d + 8, X + 46, Y + d); c.stroke(); } });
      p.ink('#c5121f', (c) => dot(c, X, Y - 144, 15));
    },
  });
  hairCap(inner, HAIR, -0.35);
  moustache(inner, HAIR, [[0.01, -0.115, 0.03], [0.1, -0.125, 0.04], [0.21, -0.1, 0.05], [0.3, -0.02, 0.07], [0.27, 0.05, 0.08]], 0.05);
  const crown = new THREE.Group(); crown.position.y = 0.2; inner.add(crown);
  crown.add(turned([[0.44, 0], [0.5, 0.02], [0.51, 0.07], [0.47, 0.1], [0.47, 0.18], [0.5, 0.21], [0.46, 0.25], [0.42, 0.36], [0.44, 0.39], [0.39, 0.42], [0.32, 0.54], [0.34, 0.57], [0.28, 0.6], [0.2, 0.7], [0.21, 0.73], [0.13, 0.76], [0.09, 0.82], [0.12, 0.88], [0.06, 0.94], [0.03, 1.02], [0, 1.05]], GOLD, 48));
  crown.add(beads(ring(18, 0.482, 0.14), 0.034, RUBY), beads(ring(14, 0.43, 0.32), 0.026, EMERALD), beads(ring(26, 0.505, 0.045), 0.018, PEARL));
  for (let i = -2; i <= 2; i++) { // leaf plates standing on the band
    const a = i * 0.5, s = 1 - Math.abs(i) * 0.17;
    const leaf = ball(0.12, GOLD, Math.sin(a) * 0.475, 0.32 * s + 0.06, Math.cos(a) * 0.475, 0.8 * s, 1.55 * s, 0.22); leaf.rotation.set(-0.14, a, 0); crown.add(leaf);
    crown.add(ball(0.04 * s, i % 2 ? EMERALD : RUBY, Math.sin(a) * 0.5, 0.3 * s + 0.06, Math.cos(a) * 0.5));
  }
  for (const s of [-1, 1]) inner.add(ball(0.05, GOLD, s * 0.5, -0.12, 0.03), ball(0.03, RUBY, s * 0.5, -0.2, 0.03));
  necklace(g, 0.3, 1.47, 0.12, 17, 0.032, PEARL); necklace(g, 0.36, 1.42, 0.25, 21, 0.03, GOLD);
  g.add(ball(0.065, RUBY, 0, 1.12, 0.5, 1, 1.2, 0.6));
  g.add(torus(0.455, 0.05, GOLD, 0.98), ball(0.09, GOLD, 0, 0.98, 0.47, 1, 1, 0.5), ball(0.05, EMERALD, 0, 0.98, 0.51));
  g.add(sash([[0.15, 0.95], [0.25, 0.7], [0.3, 0.42], [0.32, 0.2]], 0.2, zari('#0b6b5b')));
  // cape
  const cape = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.98, 1.36, 40, 8, true, Math.PI * 0.62, Math.PI * 0.76), silk('#5d0a2c', '#8c1030')));
  cape.material.side = THREE.DoubleSide; cape.position.y = 0.72; g.add(cape);
  arm(g, -1, [-0.42, 0.98, 0.5], skinMat, GOLD); arm(g, 1, [0.78, 1.06, 0.48], skinMat, GOLD);
  const staff = new THREE.Group(); staff.position.set(0.78, 1.06, 0.5); staff.rotation.z = -0.1;
  staff.add(turned([[0, -0.96], [0.05, -0.95], [0.032, -0.88], [0.032, 0.5], [0.07, 0.53], [0.04, 0.58], [0.1, 0.66], [0.12, 0.74], [0.08, 0.84], [0.02, 0.92], [0, 0.96]], GOLD, 20), ball(0.075, RUBY, 0, 0.74, 0.07, 1, 1, 0.7));
  g.add(staff, h);
  return g;
}

function rani() {
  const g = new THREE.Group();
  body(g, silk('#0a7d62', '#c01d63'), paint(256, 128, '#c01d63', (p) => p.gold((c) => { for (let i = 0; i < 24; i++) for (let j = 0; j < 6; j++) dot(c, i * 11 + (j % 2) * 5, j * 22 + 8, 2); })));
  const { h, inner, skinMat } = makeHead('#dc9c68', {
    browW: 11, lip: '#c4122f', mouthW: 42, smile: 40, blush: 'rgba(226,60,70,.5)', lids: '#0f8a70',
    mark: (p, X, Y) => { p.ink('#c5121f', (c) => dot(c, X, Y - 112, 17)); p.gold((c) => dot(c, X, Y - 142, 7)); },
  });
  hairCap(inner, HAIR, -0.42);
  inner.add(ball(0.24, HAIR, 0, 0.05, -0.5));
  for (const s of [-1, 1]) inner.add(tube([V(s * 0.4, 0.2, 0.18), V(s * 0.49, 0.02, 0.1), V(s * 0.5, -0.22, 0.02), V(s * 0.47, -0.42, 0.08)], (t) => 0.075 * (1 - t * 0.5), HAIR));
  const jasmine = [];
  for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2; jasmine.push(V(Math.cos(a) * 0.27, 0.05 + Math.sin(a) * 0.27, -0.44 + (i % 2) * 0.04)); }
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) jasmine.push(V(s * (0.47 + (i % 2) * 0.035), 0.1 - i * 0.07, -0.2 - (i % 3) * 0.02));
  inner.add(beads(jasmine, 0.045, PEARL));
  const crown = new THREE.Group(); crown.position.set(0, 0.24, -0.04); crown.rotation.x = -0.1; inner.add(crown);
  crown.add(turned([[0.41, 0], [0.455, 0.02], [0.455, 0.07], [0.42, 0.09], [0.4, 0.17], [0.42, 0.2], [0.34, 0.25], [0.25, 0.36], [0.27, 0.39], [0.17, 0.44], [0.09, 0.52], [0.11, 0.57], [0.04, 0.63], [0, 0.68]], GOLD, 44));
  crown.add(beads(ring(16, 0.43, 0.13), 0.028, EMERALD), beads(ring(24, 0.455, 0.045), 0.017, PEARL));
  for (let i = -3; i <= 3; i++) { const a = i * 0.3, s = 1 - Math.abs(i) * 0.12; const l = ball(0.085, GOLD, Math.sin(a) * 0.44, 0.17 * s + 0.06, Math.cos(a) * 0.44, 0.75, 1.5 * s, 0.25); l.rotation.y = a; crown.add(l, ball(0.026, RUBY, Math.sin(a) * 0.465, 0.17 * s + 0.06, Math.cos(a) * 0.465)); }
  inner.add(beads(Array.from({ length: 6 }, (_, i) => face(0, 0.29 - i * 0.026, 0.028)), 0.015, GOLD), ball(0.03, RUBY, 0, 0.145, 0.468));
  inner.add(ball(0.016, GOLD, 0.05, -0.055, 0.475));
  for (const s of [-1, 1]) {
    const j = turned([[0, 0.06], [0.035, 0.05], [0.04, 0.02], [0.09, -0.06], [0.095, -0.08], [0, -0.08]], GOLD, 20); j.position.set(s * 0.52, -0.16, 0.05); inner.add(j, ball(0.035, RUBY, s * 0.52, -0.08, 0.06));
    const b = beads(ring(9, 0.085, 0), 0.016, PEARL); b.position.set(s * 0.52, -0.255, 0.05); inner.add(b);
  }
  necklace(g, 0.27, 1.5, 0.08, 15, 0.028, GOLD); necklace(g, 0.33, 1.45, 0.17, 19, 0.028, PEARL); necklace(g, 0.38, 1.4, 0.27, 23, 0.026, GOLD);
  g.add(ball(0.055, EMERALD, 0, 1.08, 0.49, 1, 1.25, 0.6), torus(0.45, 0.04, GOLD, 0.98));
  g.add(sash([[1.35, 0.8], [0.7, 0.98], [0.05, 1.12], [-0.5, 1.3], [-1.0, 1.4], [-1.9, 1.34], [-2.6, 1.0], [-2.9, 0.5]], 0.27, zari('#0a7d62'), 0.05));
  arm(g, -1, [-0.36, 1.02, 0.54], skinMat, lacquer('#c01d63')); arm(g, 1, [0.52, 1.2, 0.58], skinMat, lacquer('#c01d63'));
  // lotus
  const lotus = new THREE.Group(); lotus.position.set(0.52, 1.42, 0.62);
  const petal = lacquer('#f27aa5', { emissive: '#4a0c22' });
  for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) {
    const a = (i + r / 2) * (Math.PI / 4), t = r ? 0.42 : 0.95; const m = ball(0.1, petal, Math.sin(a) * (r ? 0.05 : 0.1), 0.02, Math.cos(a) * (r ? 0.05 : 0.1), 0.5, 1.15, 0.2); m.rotation.set(0, a, 0); m.rotateX(t); lotus.add(m);
  }
  lotus.add(ball(0.04, GOLD, 0, 0.03, 0)); g.add(lotus, tube([V(0.52, 1.42, 0.62), V(0.53, 1.2, 0.6), V(0.5, 0.92, 0.62)], 0.018, lacquer('#2c7a3c')), h);
  return g;
}

function manthiri() {
  const g = new THREE.Group();
  body(g, silk('#f1e3c6', '#1d3f94', { second: '#1d3f94' }), silk('#f1e3c6', '', { hem: false }));
  const { h, inner, skinMat } = makeHead('#c08050', {
    brow: '#f2ece2', browW: 24, browOut: 14, lids: '#a5683d', mouthW: 34, smile: 22,
    mark: (p, X, Y) => {
      p.ink('#fff6e6', (c) => { c.lineWidth = 11; c.beginPath(); c.moveTo(X - 26, Y - 178); c.quadraticCurveTo(X - 24, Y - 92, X, Y - 88); c.quadraticCurveTo(X + 24, Y - 92, X + 26, Y - 178); c.stroke(); });
      p.ink('#c5121f', (c) => { c.lineWidth = 9; c.beginPath(); c.moveTo(X, Y - 172); c.lineTo(X, Y - 108); c.stroke(); });
    },
  });
  hairCap(inner, WHITE_HAIR, -0.62, 0.485);
  // beard: overlapping locks
  for (const [x, y, z, l, w] of [[0, -0.36, 0.36, 0.34, 0.16], [-0.14, -0.33, 0.33, 0.28, 0.14], [0.14, -0.33, 0.33, 0.28, 0.14], [-0.27, -0.25, 0.25, 0.23, 0.13], [0.27, -0.25, 0.25, 0.23, 0.13], [-0.37, -0.14, 0.13, 0.19, 0.1], [0.37, -0.14, 0.13, 0.19, 0.1], [-0.07, -0.46, 0.38, 0.28, 0.11], [0.07, -0.46, 0.38, 0.28, 0.11]]) {
    const b = ball(1, WHITE_HAIR, x, y, z, w, l, w * 0.8); b.rotation.set(-0.08, 0, x * 0.75); inner.add(b);
  }
  moustache(inner, WHITE_HAIR, [[0.0, -0.11, 0.04], [0.09, -0.13, 0.055], [0.19, -0.19, 0.075], [0.26, -0.29, 0.13]], 0.062);
  // turban: wound cloth
  const cloth = lacquer('#1d3f94', { clearcoat: 0.3, roughness: 0.55 }), cloth2 = lacquer('#2c56b8', { clearcoat: 0.3, roughness: 0.55 });
  const tb = new THREE.Group(); tb.position.y = 0.2; tb.rotation.x = -0.1; inner.add(tb);
  [[0.43, 0.1, 0, 0.1], [0.44, 0.115, 0.1, -0.12], [0.41, 0.12, 0.21, 0.12], [0.33, 0.13, 0.32, -0.1]].forEach(([r, t, y, z], i) => { const m = torus(r, t, i % 2 ? cloth2 : cloth, y); m.rotation.y = z; tb.add(m); });
  tb.add(ball(0.36, cloth, 0, 0.3, 0, 1, 0.55, 1), ball(0.09, GOLD, 0, 0.17, 0.53, 1, 1.25, 0.45), ball(0.05, RUBY, 0, 0.17, 0.57));
  const plume = tube([V(0, 0.24, 0.52), V(0.02, 0.46, 0.5), V(0.1, 0.62, 0.42), V(0.2, 0.64, 0.38)], (t) => 0.025 + Math.sin(t * Math.PI) * 0.055, PEARL); tb.add(plume);
  const shawl = zari('#1d3f94');
  for (const s of [-1, 1]) g.add(sash([[s * 2.4, 1.38], [s * 1.3, 1.4], [s * 0.62, 1.3], [s * 0.42, 1.0], [s * 0.42, 0.66], [s * 0.45, 0.36]], 0.24, shawl, 0.045));
  g.add(torus(0.45, 0.035, GOLD, 0.98));
  const slv = lacquer('#f1e3c6');
  arm(g, -1, [-0.3, 1.0, 0.56], skinMat, slv, { long: true }); arm(g, 1, [0.6, 1.12, 0.58], skinMat, slv, { long: true });
  // palm-leaf scroll
  const scroll = new THREE.Group(); scroll.position.set(0.6, 1.14, 0.66); scroll.rotation.z = -0.35;
  const paper = lacquer('#e9cf95', { clearcoat: 0.1, roughness: 0.7 });
  const roll = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.62, 28), paper)); scroll.add(roll);
  for (const s of [-1, 1]) scroll.add(ball(0.055, GOLD, 0, s * 0.36, 0), shade(Object.assign(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 28), GOLD), {})).translateY(s * 0.3));
  scroll.add(torus(0.098, 0.018, RUBY, 0), ball(0.045, RUBY, 0, 0, 0.1, 1, 1, 0.5));
  g.add(scroll, h);
  return g;
}

function police() {
  const g = new THREE.Group();
  const khaki = '#b8905a';
  body(g, paint(1024, 512, khaki, (p) => {
    p.ink('#8a683c', (c) => { c.fillRect(248, 0, 16, 420); c.fillRect(760, 0, 16, 420); for (const x of [120, 392]) c.fillRect(x, 0, 5, 400); });
    p.ink('#1c1514', (c) => { band(c, 392, 120, 1024); });
    p.ink('#3a2b28', (c) => { c.fillRect(248, 392, 16, 120); });
    p.gold((c) => band(c, 388, 7, 1024));
  }), paint(1024, 256, khaki, (p) => {
    p.ink('#8a683c', (c) => { c.fillRect(253, 0, 5, 256); for (const x of [165, 283]) { c.lineWidth = 5; c.strokeRect(x, 90, 62, 74); c.beginPath(); c.moveTo(x, 104); c.lineTo(x + 31, 124); c.lineTo(x + 62, 104); c.stroke(); } });
  }));
  const { h, inner, skinMat } = makeHead('#a86a3e', { browW: 24, browIn: 16, mouthW: 38, smile: 16, lip: '#7c2a1e' });
  hairCap(inner, HAIR, -0.36);
  moustache(inner, HAIR, [[0.0, -0.105, 0.035], [0.09, -0.12, 0.055], [0.19, -0.115, 0.06], [0.27, -0.05, 0.065]], 0.066);
  const cap = new THREE.Group(); cap.position.y = 0.2; cap.rotation.x = -0.08; inner.add(cap);
  cap.add(turned([[0.47, 0], [0.485, 0.02], [0.485, 0.16]], lacquer('#a50f22'), 48), turned([[0.485, 0.15], [0.52, 0.2], [0.63, 0.3], [0.64, 0.34], [0.56, 0.4], [0.3, 0.45], [0, 0.46]], lacquer(khaki, { clearcoat: 0.25, roughness: 0.6 }), 48));
  cap.add(torus(0.49, 0.016, GOLD, 0.02), torus(0.49, 0.016, GOLD, 0.155));
  const visor = shade(new THREE.Mesh(new THREE.SphereGeometry(0.62, 40, 10, Math.PI * 0.12, Math.PI * 0.76, Math.PI * 0.4, Math.PI * 0.09), lacquer('#120d0d', { clearcoat: 1, roughness: 0.15, side: THREE.DoubleSide })));
  visor.scale.set(0.9, 0.42, 1.12); visor.position.set(0, -0.03, 0.04); cap.add(visor);
  const star = new THREE.Shape(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 0.062 : 0.105; star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
  const starGeo = new THREE.ExtrudeGeometry(star, { depth: 0.025, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 });
  const badge = shade(new THREE.Mesh(starGeo, GOLD)); badge.position.set(0, 0.2, 0.52); badge.rotation.x = -0.25; cap.add(badge, ball(0.04, RUBY, 0, 0.205, 0.565, 1, 1, 0.5));
  const chest = shade(new THREE.Mesh(starGeo, GOLD)); chest.scale.setScalar(0.62); chest.position.set(-0.22, 1.3, 0.42); chest.rotation.y = -0.45; g.add(chest);
  g.add(beads([1.38, 1.27, 1.16, 1.06].map((y) => V(0, y, bodyR(y) + 0.008)), 0.022, GOLD));
  const leather = lacquer('#4a1d10'); g.add(torus(0.455, 0.055, leather, 0.98)); const bk = shade(new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.04), GOLD)); bk.position.set(0, 0.98, 0.5); g.add(bk);
  g.add(sash([[1.0, 0.98], [0.45, 1.14], [-0.2, 1.3], [-0.95, 1.42], [-1.9, 1.36], [-2.6, 1.0]], 0.075, leather, 0.03));
  for (const s of [-1, 1]) { const b = shade(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.13), lacquer('#a50f22'))); b.position.set(s * 0.36, 1.455, 0); b.rotation.z = -s * 0.42; g.add(b); }
  const slv = lacquer(khaki, { clearcoat: 0.25 });
  arm(g, -1, [-0.52, 0.94, 0.42], skinMat, slv, { cuff: null }); arm(g, 1, [0.72, 1.14, 0.52], skinMat, slv, { cuff: null });
  const lathi = new THREE.Group(); lathi.position.set(0.72, 1.14, 0.54); lathi.rotation.z = -0.42;
  lathi.add(turned([[0, -0.4], [0.045, -0.39], [0.045, 0.78], [0, 0.8]], lacquer('#7a4420'), 18), torus(0.046, 0.014, GOLD, 0.72), torus(0.046, 0.014, GOLD, -0.3)); g.add(lathi, h);
  return g;
}

function thirudan() {
  const g = new THREE.Group();
  body(g, paint(1024, 512, '#1f5a4e', (p) => { // checked lungi
    p.ink('#0f2f3a', (c) => { for (let i = 0; i < 16; i++) c.fillRect(i * 64, 0, 26, 512); });
    p.soft((c) => { c.fillStyle = 'rgba(10,28,42,.6)'; for (let i = 0; i < 8; i++) c.fillRect(0, i * 64, 1024, 26); });
    p.ink('#e2a53a', (c) => { for (let i = 0; i < 16; i++) c.fillRect(i * 64 + 44, 0, 3, 512); for (let i = 0; i < 8; i++) c.fillRect(0, i * 64 + 44, 1024, 3); });
  }), paint(512, 256, '#efe4cf', (p) => p.ink('#1a1720', (c) => { for (let i = 0; i < 6; i++) band(c, i * 44 + 6, 22, 512); })));
  const { h, inner, skinMat } = makeHead('#9a5f38', { mask: true, stubble: true, brow: '#0c0808', browW: 17, browIn: 20, glance: 20, mouthW: 62, smile: 52, lip: '#5b1712', teeth: true, iris: '#4a2a10' });
  hairCap(inner, HAIR, -0.6);
  const cloth = paint(512, 256, '#b0172b', (p) => p.ink('#fff1da', (c) => { for (let i = 0; i < 14; i++) for (let j = 0; j < 7; j++) dot(c, i * 37 + (j % 2) * 18, j * 37 + 14, 6); }));
  const scarf = shade(new THREE.Mesh(new THREE.SphereGeometry(0.505, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.42), cloth)); scarf.rotation.x = -0.24; inner.add(scarf);
  const kn = lacquer('#b0172b'); inner.add(ball(0.09, kn, 0.42, 0.13, -0.27)); for (const a of [0, 0.7]) { const t = ball(0.17, kn, 0.55, 0.05 - a * 0.13, -0.32, 0.35, 1, 0.18); t.rotation.z = 0.9 - a; inner.add(t); }
  moustache(inner, HAIR, [[0.01, -0.115, 0.02], [0.08, -0.125, 0.03], [0.16, -0.1, 0.035], [0.2, -0.05, 0.04]], 0.022);
  g.add(torus(0.45, 0.05, lacquer('#e2a53a', { metalness: 0 }), 0.98));
  const slv = lacquer('#1a1720', { clearcoat: 0.3 });
  arm(g, 1, [0.5, 1.42, 0.42], skinMat, slv, { cuff: null }); arm(g, -1, [-0.46, 0.98, 0.5], skinMat, slv, { cuff: null });
  // loot sack
  const jute = lacquer('#b98d55', { clearcoat: 0.05, roughness: 0.85 });
  const sack = new THREE.Group(); sack.position.set(0.62, 1.12, -0.44); sack.rotation.z = -0.3;
  sack.add(lathe([[0, -0.5], [0.3, -0.46], [0.46, -0.22], [0.42, 0.08], [0.22, 0.3], [0.1, 0.38], [0.2, 0.5]], jute), torus(0.115, 0.03, lacquer('#5e3a1c'), 0.38)); g.add(sack);
  g.add(tube([V(0.72, 1.5, -0.35), V(0.7, 1.6, 0.05), V(0.52, 1.46, 0.4)], 0.05, jute));
  const loot = new THREE.Group(); loot.position.set(-0.46, 1.1, 0.56);
  for (let i = 0; i < 4; i++) { const c = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.028, 28), GOLD)); c.position.set((i % 2) * 0.025, i * 0.036, 0); loot.add(c); }
  g.add(loot, h);
  return g;
}

/** A plain, unpainted doll: a player whose character is still secret. */
function wood() {
  const g = new THREE.Group();
  const grain = (w, h) => paint(w, h, '#8a5530', (p) => p.soft((c) => {
    for (let i = 0; i < 90; i++) { c.strokeStyle = `rgba(${i % 3 ? '60,28,12' : '196,134,78'},${0.1 + Math.random() * 0.16})`; c.lineWidth = 1 + Math.random() * 3; const y = Math.random() * h; c.beginPath(); c.moveTo(0, y); for (let x = 0; x <= w; x += w / 8) c.lineTo(x, y + (x % w ? Math.sin(x * 0.01 + i) * 7 : 0)); c.stroke(); }
  }), 130);
  const band1 = lacquer('#5b2f18');
  body(g, grain(1024, 512), grain(1024, 256));
  const h = new THREE.Group(); h.name = 'head'; h.position.y = NECK_Y;
  const w = grain(2048, 1024), p = w.map.image.getContext('2d'); // closed, sleeping eyes
  p.strokeStyle = '#2c140a'; p.lineCap = 'round'; p.lineWidth = 13;
  for (const s of [-1, 1]) { p.beginPath(); p.moveTo(512 + s * 60, 520); p.quadraticCurveTo(512 + s * 112, 566, 512 + s * 172, 516); p.stroke(); }
  p.lineWidth = 11; p.beginPath(); p.moveTo(480, 660); p.quadraticCurveTo(512, 676, 544, 660); p.stroke(); w.map.needsUpdate = true;
  const skull = shade(new THREE.Mesh(new THREE.SphereGeometry(HEAD_R, 56, 40), w)); skull.position.y = 0.46;
  h.add(skull, shade(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.2, 24), band1)));
  const knob = turned([[0.2, 0], [0.22, 0.03], [0.14, 0.08], [0.1, 0.14], [0.13, 0.2], [0.07, 0.28], [0, 0.3]], band1, 28); knob.position.y = 0.88; h.add(knob);
  g.add(torus(0.455, 0.04, band1, 0.98), torus(0.795, 0.02, band1, 0.2));
  const mat = grain(256, 128); arm(g, -1, [-0.36, 0.96, 0.5], mat, mat, { cuff: null }); arm(g, 1, [0.36, 0.96, 0.5], mat, mat, { cuff: null });
  // the folded chit it is holding
  const chit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.36, 0.03), chitMaterials()); chit.name = 'chit'; chit.position.set(0, 1.0, 0.62); chit.rotation.x = -0.2; g.add(shade(chit), h);
  return g;
}
let chitMats;
export function chitMaterials() {
  if (chitMats) return chitMats;
  const c = document.createElement('canvas'); c.width = 500; c.height = 360; const x = c.getContext('2d');
  x.fillStyle = '#f3e3bd'; x.fillRect(0, 0, 500, 360);
  x.strokeStyle = '#a3122c'; x.lineWidth = 10; x.strokeRect(20, 20, 460, 320); x.lineWidth = 3; x.strokeRect(34, 34, 432, 292);
  x.fillStyle = '#a3122c'; x.font = '700 210px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', 250, 192);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const side = new THREE.MeshStandardMaterial({ color: '#e6d2a4', roughness: 0.8 }), f = new THREE.MeshStandardMaterial({ map: t, roughness: 0.75 });
  return (chitMats = [side, side, side, side, f, f]);
}

const MAKERS = { raja, rani, manthiri, police, thirudan, wood };
const made = new Map();
export function figure(role) {
  if (!made.has(role)) made.set(role, MAKERS[role]());
  return made.get(role).clone(true);
}

/** Warm palace reflections, built without any image files. */
export function palaceEnvironment(renderer) {
  const s = new THREE.Scene();
  const box = (color, k, w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
  box('#3a1420', 0.7, 20, 12, 20, 0, 4, 0);
  box('#ffd9a0', 11, 5, 0.2, 3, -4, 9, 3); box('#ffe9c9', 7, 0.2, 4, 3, -9, 4, 4); box('#ff9d52', 5, 0.2, 5, 2, 9, 4, 1);
  box('#3fb6b0', 2.4, 9, 4, 0.2, 0, 5, -9); box('#ffcf8a', 5, 4, 2, 0.2, 3, 3, 9.5); box('#5a1a1a', 1, 20, 0.2, 20, 0, -1.8, 0);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, 0.03).texture; pm.dispose(); return t;
}

/** Transparent studio portraits of each doll, used on the cards and scoreboards. */
export function makePortraits(w = 480, h = 640) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(w, h, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12;
  const s = new THREE.Scene(); s.environment = palaceEnvironment(r); s.environmentIntensity = 0.75;
  const key = new THREE.DirectionalLight('#ffe2b8', 2.6); key.position.set(-3, 5, 6); const rim = new THREE.DirectionalLight('#58d6cf', 2.4); rim.position.set(4, 3, -5); s.add(key, rim);
  const cam = new THREE.PerspectiveCamera(24, w / h, 0.1, 50); cam.position.set(0, 1.85, 8.6); cam.lookAt(0, 1.52, 0);
  const out = {};
  for (const role of Object.keys(MAKERS)) {
    const f = figure(role); f.rotation.y = -0.16; s.add(f); r.render(s, cam); s.remove(f);
    out[role] = r.domElement.toDataURL('image/webp', 0.92);
  }
  s.environment.dispose(); r.dispose(); r.forceContextLoss();
  return out;
}
