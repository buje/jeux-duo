// Rendu du jeu. La moitié du haut est une fenêtre sur le couloir, vue depuis la tête du joueur.
// La moitié du bas est le sol devant le pli, avec les touches exactement à la surface de l'écran.
// Lit l'état du jeu et ne le modifie jamais. Unités : centimètres environ.
import * as T from '../vendor/three.min.js';
import { createFigure } from './figure.js';
import { ICONS } from './icons.js';

const LENGTH = 92;
const HALF = 6.3; // demi-largeur du couloir
const COLS = 4;

function canvasTexture(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  return t;
}
function rand(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
function grime(g, w, h, r, n, a) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, s = 10 + r() * 90;
    const q = g.createRadialGradient(x, y, 0, x, y, s);
    q.addColorStop(0, `rgba(8,5,3,${a * r()})`);
    q.addColorStop(1, 'rgba(8,5,3,0)');
    g.fillStyle = q;
    g.fillRect(x - s, y - s, s * 2, s * 2);
  }
}
const boards = (g, w, h) => {
  const r = rand(11);
  const n = 8;
  for (let i = 0; i < n; i++) {
    const x = (i * w) / n;
    const k = 0.75 + r() * 0.45;
    g.fillStyle = `rgb(${(98 * k) | 0},${(66 * k) | 0},${(44 * k) | 0})`;
    g.fillRect(x, 0, w / n, h);
    for (let j = 0; j < 26; j++) {
      g.strokeStyle = `rgba(25,12,6,${0.08 + r() * 0.2})`;
      g.lineWidth = 0.6 + r() * 1.4;
      const gx = x + r() * (w / n);
      g.beginPath();
      g.moveTo(gx, 0);
      g.bezierCurveTo(gx + r() * 8 - 4, h * 0.3, gx + r() * 8 - 4, h * 0.7, gx, h);
      g.stroke();
    }
    g.fillStyle = 'rgba(6,3,2,.92)';
    g.fillRect(x, 0, 2.5, h);
    g.fillRect(x, r() * h, w / n, 3);
  }
  grime(g, w, h, r, 40, 0.45);
};
const paper = (g, w, h) => {
  const r = rand(5);
  g.fillStyle = '#4d5a51';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? 'rgba(20,30,26,.35)' : 'rgba(150,150,110,.07)';
    g.fillRect((i * w) / 8, 0, w / 8, h);
  }
  // Motif de feuilles répété, usé par endroits.
  for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) {
    const x = ((i + (j % 2 ? 0.5 : 0)) * w) / 4 + w / 16, y = ((j + 0.5) * h) / 8;
    g.fillStyle = `rgba(176,160,104,${0.16 + r() * 0.2})`;
    for (let k = 0; k < 5; k++) {
      g.save();
      g.translate(x, y);
      g.rotate(((k - 2) * Math.PI) / 5);
      g.beginPath();
      g.ellipse(0, -13, 4.2, 13, 0, 0, 7);
      g.fill();
      g.restore();
    }
  }
  grime(g, w, h, r, 60, 0.6);
  const q = g.createLinearGradient(0, 0, 0, h);
  q.addColorStop(0, 'rgba(0,0,0,.55)');
  q.addColorStop(0.35, 'rgba(0,0,0,0)');
  q.addColorStop(1, 'rgba(0,0,0,.3)');
  g.fillStyle = q;
  g.fillRect(0, 0, w, h);
};

function corridor(top) {
  const g = new T.Group();
  const std = (o) => new T.MeshStandardMaterial({ roughness: 0.85, ...o });
  const wood = std({ color: 0x33221a, roughness: 0.55 });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0) => {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0);
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const front = 16;
  add(new T.PlaneGeometry(HALF * 2 + 16, LENGTH + front), std({ map: canvasTexture(512, 1024, boards, 2.2, 8), roughness: 0.6 }), 0, 0, (front - LENGTH) / 2, -Math.PI / 2);
  const wall = std({ map: canvasTexture(512, 512, paper, 14, 1) });
  for (const s of [-1, 1]) {
    add(new T.PlaneGeometry(LENGTH, top), wall, HALF * s, top / 2, -LENGTH / 2, 0, (-s * Math.PI) / 2);
    add(new T.BoxGeometry(0.16, 0.7, LENGTH), wood, HALF * s, 0.35, -LENGTH / 2);
    add(new T.BoxGeometry(0.12, 0.14, LENGTH), wood, HALF * s, 2.6, -LENGTH / 2);
    for (let i = 0; i < 4; i++) {
      const z = -13 - i * 20 - (s > 0 ? 9 : 0);
      add(new T.BoxGeometry(0.1, 7.2, 4), std({ color: 0x2a1c15, roughness: 0.5 }), HALF * s, 3.6, z);
      for (const d of [-2.2, 2.2]) add(new T.BoxGeometry(0.4, 7.6, 0.42), wood, HALF * s, 3.8, z + d);
      add(new T.BoxGeometry(0.46, 0.42, 4.8), wood, HALF * s, 7.5, z);
      add(new T.SphereGeometry(0.17, 14, 10), std({ color: 0xa8823c, metalness: 0.8, roughness: 0.3 }), (HALF - 0.2) * s, 3.3, z + 1.5);
    }
  }
  add(new T.PlaneGeometry(HALF * 2, LENGTH), std({ color: 0x2a2823 }), 0, top, -LENGTH / 2, Math.PI / 2);
  for (let i = 0; i < 6; i++) add(new T.BoxGeometry(HALF * 2, 0.5, 0.6), wood, 0, top - 0.2, -6 - i * 15);
  add(new T.PlaneGeometry(HALF * 2, top), std({ color: 0x151a22 }), 0, top / 2, -LENGTH + 0.1);
  // Fenêtre au fond : elle découpe la silhouette quand la Veilleuse est loin.
  const moon = new T.MeshBasicMaterial({ color: 0x8fb4d8, fog: false });
  for (const x of [-1.55, 1.55]) for (const y of [3.2, 6.4]) add(new T.PlaneGeometry(2.8, 2.9), moon, x, y, -LENGTH + 0.3);
  return { g, moon };
}

function roundedKey(size) {
  const r = size * 0.18, h = size / 2;
  const s = new T.Shape();
  s.moveTo(-h + r, -h);
  s.lineTo(h - r, -h); s.quadraticCurveTo(h, -h, h, -h + r);
  s.lineTo(h, h - r); s.quadraticCurveTo(h, h, h - r, h);
  s.lineTo(-h + r, h); s.quadraticCurveTo(-h, h, -h, h - r);
  s.lineTo(-h, -h + r); s.quadraticCurveTo(-h, -h, -h + r, -h);
  const geo = new T.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 3 });
  geo.translate(0, 0, -0.3);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export function createRenderer(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = true;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  scene.background = new T.Color(0x030406);
  scene.fog = new T.FogExp2(0x05070a, 0.011);
  const cam = new T.PerspectiveCamera();
  cam.matrixAutoUpdate = false;

  const ambient = new T.AmbientLight(0x7f95b5, 0.5);
  const back = new T.PointLight(0x86b2e0, 420, 70, 1.5);
  back.position.set(0, 6, -LENGTH + 6);
  const torch = new T.SpotLight(0xdde6ff, 260, 70, 0.62, 0.85, 1.35);
  torch.position.set(0, 5, 9);
  torch.target.position.set(0, 3.5, -20);
  const desk = new T.PointLight(0xb9d4ff, 34, 18, 1.5);
  scene.add(ambient, back, torch, torch.target, desk);

  const fig = createFigure();
  fig.lamp.shadow.autoUpdate = false;
  scene.add(fig.root, fig.hands);
  const reach = [0, 0]; // avancée de chaque main, de 0 (cachée) à 1,25

  const motes = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ color: 0xbfd0e8, size: 0.06, transparent: true, opacity: 0.5, depthWrite: false, blending: T.AdditiveBlending }));
  {
    const r = rand(3);
    const a = new Float32Array(140 * 3);
    for (let i = 0; i < 140; i++) a.set([(r() - 0.5) * 11, r() * 8, -r() * 38 + 2], i * 3);
    motes.geometry.setAttribute('position', new T.BufferAttribute(a, 3));
    motes.frustumCulled = false;
  }
  scene.add(motes);

  // Touches : une dalle et son symbole, à la surface de l'écran (hauteur 0,06).
  const glyphs = ICONS.map(({ d }) => canvasTexture(256, 256, (g) => {
    g.fillStyle = '#fff';
    g.translate(30, 30);
    g.scale(196 / 256, 196 / 256);
    g.fill(new Path2D(d));
  }));
  const keys = ICONS.map((_, i) => {
    const slab = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ color: 0x4b505c, roughness: 0.5, metalness: 0.25, emissive: 0x000000 }));
    slab.receiveShadow = true;
    const icon = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: glyphs[i], transparent: true, depthWrite: false, toneMapped: false }));
    icon.rotation.x = -Math.PI / 2;
    icon.position.y = 0.075;
    const g = new T.Group();
    // Le symbole transparaît un peu quand une main le couvre, pour rester jouable.
    const ghost = new T.Mesh(icon.geometry, new T.MeshBasicMaterial({ map: glyphs[i], transparent: true, opacity: 0.34, depthWrite: false, depthTest: false, toneMapped: false }));
    ghost.rotation.x = -Math.PI / 2;
    ghost.position.y = 0.075;
    ghost.renderOrder = 6;
    g.add(slab, icon, ghost);
    scene.add(g);
    return { g, slab, icon, ghost, glow: 0, bad: 0, push: 0 };
  });

  let hall = null;
  const view = { w: 1, h: 1, W: 11, up: 7, low: 7, key: 2 };
  const eye = { x: 0, y: 0, z: 0 };
  let shake = 0;
  let dark = 0; // 0 lumière normale, 1 noir complet
  let lunge = -1;

  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.w = w;
    view.h = h;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    // Largeur de 11 cm, ou plus si l'écran est large, pour garder au moins 6,4 cm de haut par moitié.
    view.W = Math.max(11, (6.4 * 2 * w) / h);
    view.up = view.low = (view.W * h) / 2 / w;
    // Le couloir n'est reconstruit que si la hauteur change vraiment (les barres de Safari bougent souvent).
    const top = Math.max(9.6, view.up * 1.12);
    if (!hall || Math.abs(hall.top - top) > 0.2) {
      if (hall) {
        scene.remove(hall.g);
        hall.g.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
      }
      hall = { ...corridor(top), top };
      scene.add(hall.g);
    }
    const usable = Math.min(view.W, 15);
    const size = Math.min((usable / COLS) * 0.82, (view.low / 2) * 0.72);
    if (view.key !== size) {
      view.key = size;
      const geo = roundedKey(size);
      for (const k of keys) {
        k.slab.geometry.dispose();
        k.slab.geometry = geo;
        k.icon.scale.set(size * 0.8, size * 0.8, 1);
        k.ghost.scale.copy(k.icon.scale);
      }
    }
    view.dx = usable / COLS;
    view.dz = Math.min(view.low * 0.42, size * 1.35);
    view.cz = view.low * 0.52;
    desk.position.set(0, 7, view.cz + 1);
    fig.lamp.shadow.needsUpdate = true;
  }

  const slot = (i) => ({ x: ((i % COLS) - (COLS - 1) / 2) * view.dx, z: view.cz + (Math.floor(i / COLS) - 0.5) * view.dz });

  // Touche sous un point de l'écran (pixels de la page), ou -1. Les touches sont dans le plan de l'écran.
  // w et h : taille affichée au moment du toucher, qui peut changer avec les barres de Safari.
  function pick(px, py, w = view.w, h = view.h) {
    const x = (px / w - 0.5) * view.W;
    const z = (py / h - 0.5) * 2 * view.low;
    for (let i = 0; i < keys.length; i++) {
      const s = slot(i);
      if (Math.abs(x - s.x) < view.dx / 2 && Math.abs(z - s.z) < view.dz / 2) return i;
    }
    return -1;
  }
  // Centre d'une touche en pixels, pour les tests.
  const keyAt = (i) => ({ x: (slot(i).x / view.W + 0.5) * view.w, y: (slot(i).z / view.low / 2 + 0.5) * view.h });

  // Projection vers un rectangle du monde vu depuis l'œil : right et up sont ses axes, n pointe vers l'œil.
  const m = new T.Matrix4();
  function aim(ex, ey, ez, origin, right, up, n, halfW, height) {
    const dx = ex - origin.x, dy = ey - origin.y, dz = ez - origin.z;
    const a = dx * right.x + dy * right.y + dz * right.z;
    const b = dx * up.x + dy * up.y + dz * up.z;
    const d = dx * n.x + dy * n.y + dz * n.z;
    const near = 0.25;
    const k = near / d;
    cam.projectionMatrix.makePerspective((-halfW - a) * k, (halfW - a) * k, (height - b) * k, -b * k, near, 140);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    m.makeBasis(right, up, n).setPosition(ex, ey, ez);
    cam.matrix.copy(m);
    cam.matrixWorld.copy(m);
    cam.matrixWorldInverse.copy(m).invert();
    cam.matrixWorldNeedsUpdate = false;
  }
  const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), ZP = new T.Vector3(0, 0, 1), ZN = new T.Vector3(0, 0, -1);
  const O = new T.Vector3();
  const L = new T.Vector3();

  let step = -1;
  return {
    resize, pick, keyAt, ready: fig.ready,
    setStep(i) {
      step = i;
      lunge = -1;
      fig.setPose(i);
      // Les mains sont déjà là quand on rouvre les yeux, comme elle.
      reach[0] = fig.pose.q.hands?.[0] || 0;
      reach[1] = fig.pose.q.hands?.[1] || 0;
    },
    caught() {
      this.setStep(8);
      lunge = 0;
      shake = 1;
    },
    flash(kind, i) {
      if (kind === 'right') { keys[i].glow = 1; keys[i].push = 1; }
      if (kind === 'wrong') keys[i].bad = 1; // seulement la touche fautive
    },
    jolt(v) { shake = Math.max(shake, v); },
    // head : déplacement de la tête en cm depuis la position de repos. lights : 0 éteint, 1 allumé.
    draw(game, t, dt, head, lights, calm) {
      if (step < 0) return;
      const ease = (r) => 1 - Math.exp(-dt * r);
      const lim = (v, a) => a * Math.tanh(v / a);
      eye.x += (lim(head.x * 0.55, 4.2) - eye.x) * ease(16);
      eye.y += (lim(head.y * 0.45, 2.2) - eye.y) * ease(16);
      eye.z += (lim(head.z * 0.25, 2) - eye.z) * ease(10);
      shake *= Math.exp(-dt * 4);
      dark += (1 - lights - dark) * ease(lights ? 14 : 9);
      const on = 1 - dark;

      const flick = calm ? 1 : 0.93 + 0.05 * Math.sin(t * 9.1) + 0.04 * Math.sin(t * 23.7);
      const near = Math.min(1, step / 7);
      const close = step >= 6;
      fig.lamp.intensity = (lunge >= 0 ? 0 : close ? 8 : step === 5 ? 20 : 36) * flick * on;
      torch.intensity = (lunge >= 0 ? 62 : close ? 26 : 210 - 130 * near) * on; // la lampe du joueur faiblit quand elle approche
      back.intensity = 420 * on;
      ambient.intensity = 0.06 + 0.44 * on;
      desk.intensity = 12 + 22 * on;
      hall.moon.color.setRGB(0.3 * on + 0.015, 0.46 * on + 0.02, 0.68 * on + 0.035);
      motes.position.y = calm ? 0 : Math.sin(t * 0.21) * 0.5;
      motes.position.x = calm ? 0 : Math.sin(t * 0.13) * 0.7;

      const p = fig.pose;
      // On cache la pose et pas la lampe : changer le nombre de lumières ferait recompiler les shaders.
      p.body.visible = dark < 0.9;
      if (lunge >= 0) {
        // Quand elle attrape : le visage fonce sur le joueur, puis reste collé à la vitre en tremblant.
        lunge += dt;
        const k = Math.min(1, lunge / 0.16);
        const e = k * k;
        const hold = Math.min(1, lunge / 1.6);
        const buzz = calm ? 0 : Math.exp(-lunge * 1.1);
        fig.root.position.z = p.q.z + e * 7 + hold * 1.6;
        fig.root.position.x = 0.09 * buzz * Math.sin(lunge * 83);
        // Cadrage : les yeux et la bouche au centre de la moitié du haut.
        p.body.position.y = view.up * 0.5 - p.q.h * (0.54 - 0.03 * hold) + 0.07 * buzz * Math.sin(lunge * 97);
        p.body.rotation.z = 0.05 * buzz * Math.sin(lunge * 61);
        // Mâchoire qui s'ouvre encore pendant le cri.
        p.body.scale.y = 1 + 0.07 * hold;
      } else if (step >= 5 && !calm) {
        // Tout près, une respiration à peine visible. Elle ne se déplace pas.
        p.body.scale.y = 1 + 0.0035 * Math.sin(t * 1.7);
      }

      // Mains sur les touches, dans la moitié du bas.
      fig.sides.forEach((g, i) => {
        g.visible = reach[i] > 0 && dark < 0.9;
        const slam = lunge >= 0 ? 0.75 + 0.25 * Math.min(1, lunge / 0.1) : 1;
        const tips = reach[i] * slam * view.low * 0.66;
        g.position.set((i - 0.5) * 0.5, 0, tips);
        g.scale.setScalar(Math.max(1, (tips + 0.4) / 8.2) * (view.W / 11 > 1.4 ? 1.2 : 1));
        g.rotation.y = calm || lunge >= 0 ? 0 : 0.008 * Math.sin(t * 2.3 + i * 2);
      });

      game.keys.forEach((symbol, i) => {
        const k = keys[symbol];
        const s = slot(i);
        k.glow *= Math.exp(-dt * 5);
        k.bad *= Math.exp(-dt * 4);
        k.push *= Math.exp(-dt * 12);
        // Les touches glissent vers leur nouvelle place au lieu de sauter.
        const go = k.placed ? ease(16) : 1;
        k.placed = true;
        k.g.position.set(k.g.position.x + (s.x - k.g.position.x) * go, -0.16 * k.push, k.g.position.z + (s.z - k.g.position.z) * go);
        k.ghost.visible = lunge < 0 && step >= 6 && dark < 0.5;
        const play = game.state === 'play' || game.state === 'train' ? 1 : 0.28;
        // Entraînement, ou erreur à la première porte : la bonne touche s'éclaire.
        const help = symbol === game.code[game.typed] && (game.state === 'train' || game.hint > 0) ? 0.6 + 0.4 * Math.sin(t * 5) : 0;
        k.help = (k.help || 0) + (help - (k.help || 0)) * ease(12);
        k.icon.material.color.setRGB((0.86 - 0.3 * k.glow + 0.14 * k.bad) * play, (0.84 + 0.16 * k.glow - 0.6 * k.bad) * play, (0.76 - 0.6 * k.bad) * play);
        k.slab.material.emissive.setRGB(0.5 * k.bad + 0.75 * k.help, 0.42 * k.glow + 0.34 * k.help, 0.24 * k.glow + 0.06 * k.help);
      });

      const jx = calm ? 0 : shake * 0.22 * Math.sin(t * 71);
      const jy = calm ? 0 : shake * 0.18 * Math.sin(t * 57 + 1);
      const { w, h, W, up, low } = view;
      renderer.setScissorTest(false);
      renderer.clear();
      renderer.setScissorTest(true);
      const half = Math.round(h / 2);
      fig.hands.visible = false;
      // Haut : fenêtre verticale au-dessus du pli, l'œil à hauteur de son visage.
      renderer.setViewport(0, half, w, h - half);
      renderer.setScissor(0, half, w, h - half);
      aim(eye.x + jx, up * 0.5 + eye.y + jy, Math.max(8.6, up * 1.05) + eye.z, O, X, Y, ZP, W / 2, up);
      renderer.render(scene, cam);
      // Bas : le sol devant le pli, vu d'en haut.
      renderer.setViewport(0, 0, w, half);
      renderer.setScissor(0, 0, w, half);
      L.set(0, 0.06, low);
      aim(eye.x * 0.6, 24 + eye.y, low + 12 + eye.z, L, X, ZN, Y, W / 2, low);
      // En bas, on ne voit que ses mains : son corps est du côté de la fenêtre.
      const shown = p.body.visible;
      p.body.visible = step < 6 && shown;
      fig.hands.visible = true;
      renderer.render(scene, cam);
      p.body.visible = shown;
    },
  };
}
