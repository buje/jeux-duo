// La Veilleuse : le fantôme d'une infirmière de nuit. Images photoréalistes détourées (img/, faites avec Gemini)
// posées sur des surfaces bombées, donc éclairées par la scène et sensibles au mouvement de la tête.
// Elle est immobile entre deux pas, ce qui rend ces images suffisantes.
import * as T from '../vendor/three.min.js';
import { SPRITES } from './sprites.js';

const GX = 40, GY = 64;

// Une pose par pas. h : hauteur en cm, y : bas de l'image, flip : image en miroir, x, z : place dans le couloir.
// glow : lumière propre de l'image, pour la garder lisible sans l'aplatir.
export const POSES = [
  { img: 'loin', h: 7.6, x: 0, z: -74, glow: 0.05 },
  { img: 'loin', h: 7.6, x: -1.5, z: -54, glow: 0.04 },
  { img: 'tordue', h: 7.5, x: 1.5, z: -39, glow: 0.03 },
  { img: 'loin', h: 7.7, x: -1.1, z: -27, flip: true, glow: 0.02 },
  { img: 'tordue', h: 7.7, x: 1.2, z: -17.5, flip: true, glow: 0.02 },
  { img: 'bras', h: 7.9, x: -0.3, z: -8.5, glow: 0.02 },
  { img: 'calme', h: 9.4, x: 0.6, z: -0.5, y: -3.5, glow: 0.03, hands: [0.55, 0] },
  { img: 'calme', h: 15.5, x: -0.3, z: -0.5, y: -9.0, flip: true, glow: 0.05, hands: [1, 1] },
  { img: 'cri', h: 8.2, x: 0, z: -7, y: -0.6, glow: 0.1, hands: [1.25, 1.25] },
];

function surface(name, h, flip) {
  const s = SPRITES[name];
  const w = (h * s.w) / s.h;
  const geo = new T.PlaneGeometry(w, h, GX, GY);
  const p = geo.attributes.position;
  const uv = geo.attributes.uv;
  const depth = (name === 'cri' ? 0.16 : 0.1) * h;
  for (let j = 0; j <= GY; j++) for (let i = 0; i <= GX; i++) {
    const n = j * (GX + 1) + i;
    const k = j * (GX + 1) + (flip ? GX - i : i);
    p.setZ(n, (s.r[k] / 99) * depth);
    if (flip) uv.setX(n, 1 - uv.getX(n));
  }
  geo.translate(0, h / 2, 0);
  geo.computeVertexNormals();
  return { geo, w };
}

// Charge toutes les images. ready est tenue quand elles sont prêtes à être affichées.
export function createFigure() {
  const loader = new T.TextureLoader();
  const maps = {};
  const load = (name) => new Promise((done, fail) => {
    const url = new URL(`../img/${name}.webp`, import.meta.url).href;
    const t = loader.load(url, () => done(), undefined, () => fail(new Error(`image ${name} introuvable`)));
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    maps[name] = t;
  });
  const ready = Promise.all([...Object.keys(SPRITES), 'ombre'].map(load));
  ready.catch(() => {}); // l'erreur est montrée au lancement de la partie

  const root = new T.Group();
  const lamp = new T.PointLight(0xff9a48, 60, 60, 1.7);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(512, 512);
  lamp.shadow.bias = -0.006;
  lamp.shadow.normalBias = 0.05;
  lamp.shadow.camera.near = 0.5;
  lamp.shadow.radius = 5;
  root.add(lamp);

  const poses = POSES.map((q) => {
    const { geo, w } = surface(q.img, q.h, q.flip);
    const mat = new T.MeshStandardMaterial({
      map: maps[q.img], emissiveMap: maps[q.img], emissive: new T.Color(q.glow, q.glow, q.glow * 1.1), bumpMap: maps[q.img], bumpScale: 1.4,
      roughness: 0.95, transparent: true, alphaTest: 0.03,
    });
    const body = new T.Mesh(geo, mat);
    body.position.y = q.y || 0;
    // De près, l'image serait coupée par sa propre lampe : pas d'ombre portée.
    body.castShadow = !q.hands;
    body.visible = false;
    root.add(body);
    const l = SPRITES[q.img].lamp;
    const at = l ? new T.Vector3((l[0] - 0.5) * w * (q.flip ? -1 : 1), (1 - l[1]) * q.h, 1.5) : new T.Vector3(q.x > 0 ? -1.7 : 1.7, 0.9, 2.5);
    let flame = null;
    if (l) {
      flame = new T.Mesh(new T.SphereGeometry(0.07, 12, 10), new T.MeshBasicMaterial({ color: 0xffc27a }));
      flame.scale.set(1, 1.7, 1);
      flame.position.set(at.x, at.y, 0.45);
      body.add(flame);
    }
    return { q, body, mat, at };
  });

  // Mains vues du dessus, dans la moitié du bas seulement. Une surface par main, pour les avancer séparément.
  const hands = new T.Group();
  const S = SPRITES.mains;
  const HH = 8.2;
  const HW = (HH * S.w) / S.h;
  const sides = [0, 1].map((side) => {
    const g = new T.Group();
    const make = (mat, y) => {
      const geo = new T.PlaneGeometry(HW / 2, HH);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) / 2 + side / 2);
      geo.rotateX(-Math.PI / 2);
      geo.translate(((side - 0.5) * HW) / 2, y, -HH / 2); // le bout des doigts est en z = 0
      const m = new T.Mesh(geo, mat);
      g.add(m);
      return m;
    };
    const shade = make(new T.MeshBasicMaterial({ map: maps.ombre, color: 0x000000, transparent: true, opacity: 0.75, depthWrite: false }), 0.12);
    shade.position.set(0.22, 0, 0.3);
    shade.renderOrder = 3;
    make(new T.MeshStandardMaterial({ map: maps.mains, bumpMap: maps.mains, bumpScale: 2, roughness: 0.7, transparent: true, depthWrite: false }), 0.16).renderOrder = 4;
    hands.add(g);
    return g;
  });
  hands.visible = false;

  let current = 0;
  return {
    root, lamp, hands, sides, ready,
    setPose(i) {
      poses[current].body.visible = false;
      current = i;
      const p = poses[i];
      p.body.visible = true;
      root.position.set(p.q.x, 0, p.q.z);
      lamp.position.copy(p.at);
      lamp.shadow.needsUpdate = true;
    },
    get pose() { return poses[current]; },
  };
}
