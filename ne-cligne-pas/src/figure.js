// La Veilleuse : une silhouette en robe, masque de porcelaine et longues mains, qui porte sa lanterne.
// Elle est immobile entre deux pas. Chaque pas est une pose différente, construite une fois au départ.
import * as T from '../vendor/three.min.js';

const V = (x, y, z) => new T.Vector3(x, y, z);

// Membre effilé le long de points : rayon r0 au départ, r1 au bout.
function limb(points, r0, r1, mat, seg = 18, sides = 9) {
  const path = new T.CatmullRomCurve3(points);
  const geo = new T.TubeGeometry(path, seg, 1, sides, false);
  const p = geo.attributes.position;
  const v = new T.Vector3();
  for (let i = 0; i <= seg; i++) {
    const c = path.getPointAt(i / seg);
    const k = i / seg;
    // Légers renflements aux articulations, pour que ça ne ressemble pas à un tuyau.
    const r = (r0 + (r1 - r0) * k) * (1 + 0.18 * Math.exp(-(((k - 0.5) / 0.08) ** 2))) * (i === seg ? 0.2 : 1);
    for (let j = 0; j <= sides; j++) {
      const n = i * (sides + 1) + j;
      v.fromBufferAttribute(p, n).sub(c).multiplyScalar(r).add(c);
      p.setXYZ(n, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  const m = new T.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}

const bump = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);

const soft = (v, a, b) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

// Masque sculpté dans une sphère. mouth de 0 (fente) à 1 (grande ouverte).
function maskGeometry(mouth) {
  const geo = new T.SphereGeometry(1, mouth === 1 ? 420 : 200, mouth === 1 ? 340 : 160);
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    let y = p.getY(i);
    let z = p.getZ(i);
    const front = Math.max(0, z);
    const jaw = y < 0 ? 1 - 0.34 * y * y : 1 - 0.06 * y * y;
    const eyes = bump(Math.abs(x), y, 0.36, 0.1, 0.235, 0.225) * (front > 0 ? 1 : 0);
    const mw = 0.2 + 0.06 * mouth;
    const mh = 0.028 + 0.27 * mouth;
    const my = -0.5 - 0.06 * mouth;
    const lips = (bump(x, y, 0, my + (mouth < 0.3 ? 0.35 * x * x : 0), mw, mh)) * (front > 0 ? 1 : 0);
    const nose = bump(x, y, 0, -0.1, 0.085, 0.2) * 0.13;
    const cheek = bump(Math.abs(x), y, 0.46, -0.25, 0.2, 0.2) * 0.05;
    const brow = bump(Math.abs(x), y, 0.34, 0.38, 0.26, 0.09) * 0.05;
    z += (nose + cheek + brow - eyes * 0.46 - lips * (0.1 + 0.5 * mouth)) * (front > 0 ? 1 : 0);
    // Fêlure : part de l'orbite gauche et monte vers le front.
    const cx = -0.36 - 0.22 * (y - 0.2) + 0.035 * Math.sin(y * 31) + 0.02 * Math.sin(y * 67);
    const crack = front > 0 && y > 0.2 && y < 0.9 ? Math.exp(-(((x - cx) / 0.014) ** 2)) : 0;
    const cy = -0.36 + 0.05 * Math.sin(y * 23);
    const tear = front > 0 && y < 0.02 && y > -0.62 ? Math.exp(-(((Math.abs(x) + cy) / 0.03) ** 2)) * 0.75 : 0;
    const dark = Math.min(1, Math.max(soft(eyes, 0.2, 0.5), soft(lips, 0.12, 0.6), crack, tear));
    // Porcelaine salie : plus sombre vers le bas et sur les bords.
    const tone = (0.36 - 0.1 * Math.max(0, -y)) * (0.45 + 0.55 * front) * (0.9 + 0.1 * Math.sin(x * 9 + y * 7) * Math.sin(y * 13 - x * 5));
    col[i * 3] = tone * (1 - dark * 0.985);
    col[i * 3 + 1] = tone * 0.95 * (1 - dark * 0.993);
    col[i * 3 + 2] = tone * 0.87 * (1 - dark * 0.993);
    p.setXYZ(i, x * 0.6 * jaw, y * 0.92, z * 0.6);
  }
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

function robeGeometry() {
  const prof = [[1.75, 0], [1.5, 0.35], [1.22, 1.2], [0.95, 2.4], [0.72, 3.5], [0.6, 4.1], [0.62, 4.55], [0.5, 4.9], [0.27, 5.15], [0.19, 5.5]];
  const curve = new T.CatmullRomCurve3(prof.map(([r, y]) => V(r, y, 0)));
  const geo = new T.LatheGeometry(curve.getPoints(60).map((p) => new T.Vector2(Math.max(0.05, p.x), p.y)), 150);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const a = Math.atan2(z, x);
    const low = Math.max(0, 1 - y / 4.8);
    const fold = 1 + low * (0.1 * Math.sin(a * 11 + y * 0.5) + 0.06 * Math.sin(a * 23 - y * 0.8) + 0.05 * Math.sin(a * 5));
    p.setXYZ(i, x * fold, y < 0.02 ? 0 : y, z * fold * 0.82);
  }
  geo.computeVertexNormals();
  return geo;
}

// Une main : cinq longs doigts depuis le poignet, dans la direction dir, à plat selon flat.
function hand(g, w, dir, side, mat, len, spread, drop) {
  const d = dir.clone().normalize();
  const right = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(d.z, 0, -d.x).normalize();
  for (let i = 0; i < 5; i++) {
    const k = (i - 2) / 2;
    const thumb = i === (side > 0 ? 0 : 4);
    const l = len * (thumb ? 0.62 : 1 - 0.13 * Math.abs(k + 0.1));
    const out = d.clone().addScaledVector(right, k * spread).normalize();
    const p0 = w.clone().addScaledVector(right, k * 0.13);
    const p1 = p0.clone().addScaledVector(out, l * 0.42).add(V(0, 0.18 * (drop ? 1 : 0.3), 0));
    const p2 = p0.clone().addScaledVector(out, l * 0.78).add(V(0, drop ? 0.1 : -0.05, 0));
    const p3 = p0.clone().addScaledVector(out, l);
    if (drop) p3.y = 0.06;
    g.add(limb([w.clone().addScaledVector(d, -0.1), p0, p1, p2, p3], 0.085, 0.022, mat, 16, 7));
  }
}

// Coudes, poignets et tête pour chaque pas. dir : direction des doigts.
const DOWN = V(0, -1, 0.12);
const POSES = [
  { l: [V(-0.95, 3.5, 0.1), V(-0.9, 2.1, 0.35), DOWN], r: [V(1, 3.5, 0.2), V(1.1, 2.7, 0.9), DOWN], tilt: 0, nod: 0.12, mouth: 0 },
  { l: [V(-1, 3.5, 0), V(-1.05, 2.1, 0.2), DOWN], r: [V(1.05, 3.6, 0.3), V(1.2, 3.1, 1.1), DOWN], tilt: 0.32, nod: 0.05, mouth: 0 },
  { l: [V(-1.3, 4, 0.2), V(-1.95, 4.5, 0.6), V(-0.35, 1, 0.2)], r: [V(1.1, 3.5, 0.3), V(1.3, 2.9, 1.1), DOWN], tilt: -0.28, nod: 0, mouth: 0 },
  { l: [V(-0.95, 3.7, 0.7), V(-0.5, 4.5, 1.25), V(0.25, 1, 0.1)], r: [V(1.2, 3.6, 0.3), V(1.6, 3.4, 1), DOWN], tilt: 0.12, nod: 0.1, mouth: 0 },
  { l: [V(-1.25, 3.9, 0.7), V(-1.2, 4.1, 2.1), V(0.1, 0.35, 1)], r: [V(1.2, 3.5, 0.2), V(1.75, 3.1, 0.8), DOWN], tilt: -0.5, nod: 0.06, mouth: 0.18 },
  { l: [V(-1.5, 3.9, 0.6), V(-1.8, 4.4, 1.8), V(-0.1, 0.7, 0.8)], r: [V(1.4, 4.3, 0.4), V(1.95, 5.1, 1.0), DOWN], tilt: 0.22, nod: 0.2, mouth: 0.35 },
  { l: [V(-1.5, 3.1, 2.3), V(-1.9, 0.75, 4.4), V(0.05, -0.1, 1)], r: [V(1.45, 4.1, 1.3), V(2.15, 4.4, 2.2), DOWN], tilt: -0.34, nod: 0.12, mouth: 0.45, lean: 0.26, drop: 'l' },
  { l: [V(-1.75, 2.9, 3.3), V(-2.5, 0.6, 5.7), V(-0.02, -0.1, 1)], r: [V(1.75, 2.9, 3.3), V(2.5, 0.6, 5.7), V(0.02, -0.1, 1)], tilt: 0.24, nod: 0.1, mouth: 0.75, lean: 0.46, drop: 'lr', belt: true },
  { l: [V(-1.75, 2.9, 3.3), V(-2.4, 0.6, 6.6), V(0.2, -0.1, 1)], r: [V(1.75, 2.9, 3.3), V(2.4, 0.6, 6.6), V(-0.2, -0.1, 1)], tilt: 0, nod: 0, mouth: 1, lean: 0.46, drop: 'lr', belt: true },
];

export function createFigure() {
  const root = new T.Group();
  const cloth = new T.MeshStandardMaterial({ color: 0x15121a, roughness: 0.9, side: T.DoubleSide });
  const skin = new T.MeshStandardMaterial({ color: 0x8d8170, roughness: 0.7 });
  const mask = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
  const metal = new T.MeshStandardMaterial({ color: 0x5a4527, roughness: 0.45, metalness: 0.7 });
  const pupil = new T.MeshBasicMaterial({ color: 0xffe2b0, fog: false });
  const bulb = new T.MeshBasicMaterial({ color: 0xffb45e });
  const robe = robeGeometry();
  const lamp = new T.PointLight(0xff9a48, 60, 60, 1.7);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(512, 512);
  lamp.shadow.bias = -0.004;
  lamp.shadow.normalBias = 0.03;
  lamp.shadow.camera.near = 0.35;
  lamp.shadow.radius = 4;
  root.add(lamp);

  const poses = POSES.map((q) => {
    const g = new T.Group();
    const lean = q.lean || 0;
    const body = new T.Mesh(robe, cloth);
    body.rotation.x = lean;
    body.castShadow = true;
    g.add(body);
    for (const side of [-1, 1]) {
      const [elbow, wrist, dir] = side < 0 ? q.l : q.r;
      const sh = V(0.4 * side, 4.72 * Math.cos(lean), 4.72 * Math.sin(lean));
      const mid = sh.clone().lerp(elbow, 0.5).add(V(0.1 * side, 0.02, 0));
      g.add(limb([sh, mid, elbow], 0.3, 0.17, cloth, 18, 14));
      g.add(limb([elbow.clone().lerp(mid, 0.25), elbow, elbow.clone().lerp(wrist, 0.55), wrist], 0.135, 0.075, skin, 20, 10));
      const drop = !!q.drop?.includes(side < 0 ? 'l' : 'r');
      hand(g, wrist, dir, side, skin, drop ? 2.1 : 1.15, drop ? 0.62 : 0.3, drop);
    }
    const head = new T.Group();
    head.position.set(0, 6.05 * Math.cos(lean), 6.05 * Math.sin(lean) + 0.1);
    head.rotation.set(q.nod, 0, q.tilt);
    head.scale.setScalar(1.14);
    const face = new T.Mesh(maskGeometry(q.mouth), mask);
    face.castShadow = true;
    head.add(face);
    for (const s of [-1, 1]) {
      const e = new T.Mesh(new T.SphereGeometry(0.036, 12, 10), pupil);
      e.position.set(0.21 * s, 0.08, 0.35);
      head.add(e);
    }
    // Couronne de branches fines : sa silhouette reste reconnaissable au bout du couloir.
    for (let i = 0; i < 9; i++) {
      const a = ((i - 4) / 4) * 1.25;
      const l = 1.0 + 0.35 * Math.cos(i * 2.4);
      const o = V(Math.sin(a), Math.cos(a), -0.15);
      const s = V(Math.sin(a) * 0.5, 0.35 + Math.cos(a) * 0.48, -0.12);
      const b = s.clone().addScaledVector(o, l * 0.5).add(V(0.12 * Math.sin(i * 5), 0, 0));
      const e = s.clone().addScaledVector(o, l).add(V(-0.1 * Math.sin(i * 3), 0.05, 0));
      const t = limb([s, b, e], 0.05, 0.012, cloth, 8, 6);
      t.castShadow = false;
      head.add(t);
    }
    g.add(head);
    // Lanterne dans la main droite, ou à la taille quand les deux mains sont au sol.
    const at = q.belt ? V(0, 1.5, 3.1) : q.r[1].clone().add(V(0.02, -1.35, 0.12));
    const lantern = new T.Group();
    lantern.position.copy(at);
    const glass = new T.Mesh(new T.SphereGeometry(0.2, 20, 16), bulb);
    glass.scale.y = 1.3;
    lantern.add(glass);
    for (const y of [-0.31, 0.31]) {
      const c = new T.Mesh(new T.CylinderGeometry(y > 0 ? 0.1 : 0.22, 0.24, 0.1, 16), metal);
      c.position.y = y;
      lantern.add(c);
    }
    for (let i = 0; i < 4; i++) {
      const b = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 0.62, 5), metal);
      b.position.set(Math.cos(i * 1.571 + 0.78) * 0.23, 0, Math.sin(i * 1.571 + 0.78) * 0.23);
      lantern.add(b);
    }
    g.add(lantern);
    g.visible = false;
    root.add(g);
    return { g, head, body, lantern, at };
  });

  let current = 0;
  return {
    root, lamp, poses,
    setPose(i) {
      poses[current].g.visible = false;
      current = i;
      poses[i].g.visible = true;
      lamp.position.copy(poses[i].at).add(V(0, 0, 0.35));
      lamp.shadow.needsUpdate = true;
    },
    get pose() { return poses[current]; },
  };
}
