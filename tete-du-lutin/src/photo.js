// Bonnet sur la tête du joueur, photos et montage final. hatBox et cropBox sont purs.
import { HAT, BY } from './config.js';

// marks : { top, chin, l, r } en pixels (haut du front, menton, bords du visage).
// Renvoie le point d'ancrage du bonnet, sa largeur et son angle (0 : tête droite, sens des aiguilles d'une montre).
export function hatBox(m, c = HAT) {
  const ux = m.top.x - m.chin.x;
  const uy = m.top.y - m.chin.y;
  return {
    x: m.top.x + ux * c.lift,
    y: m.top.y + uy * c.lift,
    w: Math.hypot(m.r.x - m.l.x, m.r.y - m.l.y) * c.scale,
    angle: Math.atan2(ux, -uy),
  };
}

// Carré de la vidéo à garder pour une photo : le visage et la place du bonnet, sans sortir de l'image.
export function cropBox(m, vw, vh) {
  const tall = Math.hypot(m.top.x - m.chin.x, m.top.y - m.chin.y);
  const size = Math.min(vw, vh, tall * 2.5);
  const cx = m.top.x + (m.chin.x - m.top.x) * 0.3;
  const cy = m.top.y + (m.chin.y - m.top.y) * 0.3;
  const fit = (v, max) => Math.max(0, Math.min(max - size, v - size / 2));
  return { x: fit(cx, vw), y: fit(cy, vh), size };
}

export function drawHat(g, m, hat) {
  const b = hatBox(m);
  const h = (b.w * hat.height) / hat.width;
  g.save();
  g.translate(b.x, b.y);
  g.rotate(b.angle);
  g.drawImage(hat, -HAT.ax * b.w, -HAT.ay * h, b.w, h);
  g.restore();
}

// Repères passés dans un cadre en miroir : sx, sy sont l'origine de la zone copiée, k son agrandissement, w la largeur d'arrivée.
export function mirrored(m, sx, sy, k, w) {
  const p = (q) => ({ x: w - (q.x - sx) * k, y: (q.y - sy) * k });
  // En miroir, la gauche et la droite du visage s'échangent.
  return { top: p(m.top), chin: p(m.chin), l: p(m.r), r: p(m.l) };
}

// Photo carrée du joueur comme dans un miroir, bonnet compris.
export function snap(video, marks, hat, size = 540) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const box = marks ? cropBox(marks, video.videoWidth, video.videoHeight) : { x: (video.videoWidth - video.videoHeight) / 2, y: 0, size: video.videoHeight };
  g.save();
  g.translate(size, 0);
  g.scale(-1, 1);
  g.drawImage(video, box.x, box.y, box.size, box.size, 0, 0, size, size);
  g.restore();
  if (marks && hat) drawHat(g, mirrored(marks, box.x, box.y, size / box.size, size), hat);
  return c;
}

function cover(g, img, w, h) {
  const k = Math.max(w / img.width, h / img.height);
  g.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
}

// Montage à partager. photos : [{ canvas, label }]. Format 4:5, celui qui passe le mieux dans les messageries.
export function poster(photos, best, decor, name, link) {
  const W = 1080, H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  cover(g, decor, W, H);
  const shade = g.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(8,20,14,.86)');
  shade.addColorStop(0.2, 'rgba(8,20,14,.35)');
  shade.addColorStop(0.78, 'rgba(8,20,14,.4)');
  shade.addColorStop(1, 'rgba(8,20,14,.92)');
  g.fillStyle = shade;
  g.fillRect(0, 0, W, H);
  g.textAlign = 'center';
  g.fillStyle = '#ffd98a';
  g.font = '800 74px -apple-system, system-ui, "Segoe UI", sans-serif';
  g.fillText('La tête du lutin', W / 2, 112);
  g.fillStyle = '#fff6e6';
  g.font = '600 34px -apple-system, system-ui, "Segoe UI", sans-serif';
  g.fillText(best > 0 ? `${name || 'J\'ai'}${name ? ' a' : ''} enchaîné ${best} grimace${best > 1 ? 's' : ''} sans se tromper` : 'Les grimaces, c\'est un métier', W / 2, 168);

  const n = photos.length;
  const cols = n <= 1 ? 1 : n <= 4 ? 2 : 3;
  const rows = Math.max(1, Math.ceil(n / cols));
  const top = 214, bottom = 1140, gap = 26;
  const side = Math.min((W - 110 - gap * (cols - 1)) / cols, (bottom - top - gap * (rows - 1)) / rows / 1.2, 620);
  const tall = side * 1.2;
  const y0 = top + (bottom - top - rows * tall - (rows - 1) * gap) / 2;
  photos.forEach((p, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, n - row * cols);
    const x0 = (W - inRow * side - (inRow - 1) * gap) / 2;
    const x = x0 + (i % cols) * (side + gap) + side / 2;
    const y = y0 + row * (tall + gap) + tall / 2;
    g.save();
    g.translate(x, y);
    g.rotate((((i * 7) % 5) - 2) * 0.018);
    g.shadowColor = 'rgba(0,0,0,.55)';
    g.shadowBlur = 26;
    g.shadowOffsetY = 10;
    g.fillStyle = '#fffaf0';
    g.fillRect(-side / 2, -tall / 2, side, tall);
    g.shadowColor = 'transparent';
    const pad = side * 0.05;
    g.drawImage(p.canvas, -side / 2 + pad, -tall / 2 + pad, side - 2 * pad, side - 2 * pad);
    g.fillStyle = '#7a1420';
    g.font = `700 ${Math.round(side * 0.085)}px -apple-system, system-ui, "Segoe UI", sans-serif`;
    g.fillText(p.label, 0, tall / 2 - side * 0.065);
    g.restore();
  });

  g.fillStyle = '#ffd98a';
  g.font = '800 46px -apple-system, system-ui, "Segoe UI", sans-serif';
  g.fillText('À ton tour, fais mieux !', W / 2, 1232);
  g.fillStyle = '#fff6e6';
  g.font = '500 30px -apple-system, system-ui, "Segoe UI", sans-serif';
  g.fillText(link, W / 2, 1286);
  return c;
}

export const labelOf = (id) => BY[id].name;
