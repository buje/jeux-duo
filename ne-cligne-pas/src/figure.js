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
  // À cheval sur le pli : le haut de l'image dans la fenêtre, la suite des bras au sol, coupés à la même ligne.
  // fold : ligne de coupe dans l'image, h : hauteur de la partie haute, reach : longueur des bras au sol.
  { img: 'penchee', low: 'bas6', fold: 890, h: 6.7, reach: 2.5, x: 0.4, z: 0, light: [1, 0.5] },
  { img: 'penchee', low: 'bas7', fold: 640, h: 7.7, reach: 5.2, x: 0, z: 0, flip: true, light: [1, 0.5] },
  { img: 'cri', low: 'bas7', h: 8.2, reach: 6.2, x: 0, z: -7, y: -0.6, glow: 0.1 },
];

// fold : ne garde que l'image au-dessus de cette ligne, et aplatit le relief en approchant du pli. Le bas est alors
// exactement dans le plan de l'écran, donc raccord avec la partie au sol quelle que soit la position de la tête.
export function surface(name, h, flip, fold) {
  const s = SPRITES[name];
  const cut = fold ? fold / s.h : 1;
  const w = (h * s.w) / (s.h * cut);
  const geo = new T.PlaneGeometry(w, h, GX, GY);
  const p = geo.attributes.position;
  const uv = geo.attributes.uv;
  const depth = (name === 'cri' ? 0.16 : 0.1) * h;
  for (let j = 0; j <= GY; j++) for (let i = 0; i <= GX; i++) {
    const n = j * (GX + 1) + i;
    const k = Math.round(j * cut) * (GX + 1) + (flip ? GX - i : i);
    const free = fold ? Math.min(1, ((GY - j) / GY) * 2.2) ** 2 : 1;
    p.setZ(n, (s.r[k] / 99) * depth * free);
    if (fold) uv.setY(n, 1 - (j / GY) * cut);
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
  const base = Object.keys(SPRITES).filter((n) => !n.startsWith('dodo')); // le reste n'est chargé qu'à la fin
  const ready = Promise.all([...base, 'bas6', 'bas6o', 'bas7', 'bas7o'].map(load));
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

  const hands = new T.Group(); // tout ce qui ne s'affiche que dans la moitié du bas
  const poses = POSES.map((q) => {
    const { geo, w } = surface(q.img, q.h, q.flip, q.fold);
    let mat;
    if (q.fold) {
      // Lumière peinte dans l'image : les deux moitiés ont la même valeur au pli, aucune lampe ne peut les séparer.
      const n = geo.attributes.position.count;
      const c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const k = geo.attributes.position.getY(i) / q.h;
        const v = q.light[1] + (q.light[0] - q.light[1]) * Math.min(1, k * 1.5);
        c.set([v, v * (0.9 + 0.1 * k), v * (0.8 + 0.2 * k)], i * 3);
      }
      geo.setAttribute('color', new T.BufferAttribute(c, 3));
      mat = new T.MeshBasicMaterial({ map: maps[q.img], vertexColors: true, transparent: true, alphaTest: 0.03, fog: false });
    } else {
      mat = new T.MeshStandardMaterial({
        map: maps[q.img], emissiveMap: maps[q.img], emissive: new T.Color(q.glow, q.glow, q.glow * 1.1), bumpMap: maps[q.img], bumpScale: 1.4,
        roughness: 0.95, transparent: true, alphaTest: 0.03,
      });
    }
    const body = new T.Mesh(geo, mat);
    body.position.y = q.y || 0;
    // De près, l'image serait coupée par sa propre lampe : pas d'ombre portée.
    body.castShadow = !q.low;
    body.visible = false;
    root.add(body);
    const l = SPRITES[q.img].lamp;
    const at = l ? new T.Vector3((l[0] - 0.5) * w * (q.flip ? -1 : 1), (1 - l[1]) * q.h, 1.5) : new T.Vector3(1.7, 0.9, 2.2);
    let flame = null;
    if (l) {
      flame = new T.Mesh(new T.SphereGeometry(0.07, 12, 10), new T.MeshBasicMaterial({ color: 0xffc27a }));
      flame.scale.set(1, 1.7, 1);
      flame.position.set(at.x, at.y, 0.45);
      body.add(flame);
    }
    return { q, body, mat, at, arms: q.low ? arms(q, w) : null };
  });

  // Suite des bras dans la moitié du bas, à la surface de l'écran, à la même largeur que la partie haute.
  function arms(q, w) {
    const g = new T.Group();
    const wide = q.fold ? w : 11.2;
    const make = (map, mat, dx, dz, kx, kz) => {
      const geo = new T.PlaneGeometry(wide * kx, q.reach * kz, 1, 12);
      const uv = geo.attributes.uv;
      if (q.flip) for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
      const c = new Float32Array(uv.count * 3);
      for (let i = 0; i < uv.count; i++) {
        const k = uv.getY(i); // 1 au pli, 0 au bout des doigts
        c.set([0.5 + 0.06 * (1 - k), 0.45 + 0.1 * (1 - k), 0.4 + 0.22 * (1 - k)], i * 3);
      }
      geo.setAttribute('color', new T.BufferAttribute(c, 3));
      geo.rotateX(-Math.PI / 2);
      geo.translate(dx, 0.06, (q.reach * kz) / 2 + dz);
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false, ...mat }));
      g.add(m);
      return m;
    };
    make(maps[`${q.low}o`], { color: 0x000000, opacity: 0.7 }, 0.12, 0.16, 1.1, 1.07).renderOrder = 3;
    g.skin = make(maps[q.low], { vertexColors: true }, 0, 0, 1, 1);
    g.skin.renderOrder = 4;
    g.position.x = q.x;
    g.visible = false;
    hands.add(g);
    return g;
  }

  let current = 0;
  return {
    root, lamp, hands, ready, maps, load,
    setPose(i) {
      poses[current].body.visible = false;
      if (poses[current].arms) poses[current].arms.visible = false;
      current = i;
      const p = poses[i];
      p.body.visible = true;
      if (p.arms) p.arms.visible = true;
      root.position.set(p.q.x, 0, p.q.z);
      lamp.position.copy(p.at);
      lamp.shadow.needsUpdate = true;
    },
    get pose() { return poses[current]; },
  };
}
