// Caméra avant et MediaPipe Face Landmarker. L'analyse se fait sur l'appareil, aucune image n'est envoyée.
import * as face from '../../shared/landmarker.js';

let lastTime = -1;
const loadModel = () => face.load({ outputFaceBlendshapes: true });

export async function start(video) {
  stop(video);
  lastTime = -1;
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Ce navigateur ne donne pas accès à la caméra. Ouvre le lien dans Safari ou Chrome.');
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }, audio: false });
  try {
    video.srcObject = stream;
    await video.play();
    await loadModel();
  } catch (e) {
    stop(video);
    throw e;
  }
}

export function stop(video) {
  video.srcObject?.getTracks().forEach((t) => t.stop());
  video.srcObject = null;
}

export function alive(video) {
  const track = video.srcObject?.getVideoTracks()[0];
  return !!track && track.readyState === 'live' && !track.muted;
}

// Renvoie null s'il n'y a pas de nouvelle image. shapes : scores bruts par nom. roll : inclinaison de la tête en
// degrés. marks : repères du visage en pixels de la vidéo (haut du front, menton, bords gauche et droit de l'image).
export function read(video, now) {
  if (!video.srcObject || video.readyState < 2 || video.currentTime === lastTime) return null;
  const r = face.detect(video, now);
  if (!r) return null;
  lastTime = video.currentTime;
  const cats = r.faceBlendshapes?.[0]?.categories;
  const lm = r.faceLandmarks?.[0];
  if (!cats || !lm) return { face: false };
  const shapes = {};
  for (const c of cats) shapes[c.categoryName] = c.score;
  const w = video.videoWidth, h = video.videoHeight;
  const p = (i) => ({ x: lm[i].x * w, y: lm[i].y * h });
  const a = p(33), b = p(263);
  return { face: true, shapes, roll: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI, marks: { top: p(10), chin: p(152), l: p(234), r: p(454) } };
}
