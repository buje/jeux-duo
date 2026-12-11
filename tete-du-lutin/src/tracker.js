// Caméra avant et MediaPipe Face Landmarker. L'analyse se fait sur l'appareil, aucune image n'est envoyée.
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

let landmarker = null;
let lastTime = -1;

async function loadModel() {
  if (landmarker) return;
  const vision = await import(`${MP}/vision_bundle.mjs`);
  const files = await vision.FilesetResolver.forVisionTasks(`${MP}/wasm`);
  const make = (delegate) =>
    vision.FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true });
  try {
    landmarker = await make('GPU');
  } catch {
    landmarker = await make('CPU');
  }
}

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
  if (!landmarker || !video.srcObject || video.readyState < 2 || video.currentTime === lastTime) return null;
  lastTime = video.currentTime;
  const r = landmarker.detectForVideo(video, now);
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
