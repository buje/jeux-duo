// Caméra avant et MediaPipe Face Landmarker. L'analyse se fait sur le téléphone, aucune image n'est envoyée.
import { yawOf } from './blink.js';

const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

let landmarker = null;
export const info = { delegate: '', video: '' };

async function loadModel() {
  if (landmarker) return;
  const vision = await import(`${MP}/vision_bundle.mjs`);
  const files = await vision.FilesetResolver.forVisionTasks(`${MP}/wasm`);
  const make = (delegate) =>
    vision.FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true,
    });
  try {
    landmarker = await make('GPU');
    info.delegate = 'GPU';
  } catch {
    landmarker = await make('CPU');
    info.delegate = 'CPU';
  }
}

export async function start(video) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Ce navigateur ne donne pas accès à la caméra.');
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 } },
    audio: false,
  });
  try {
    video.srcObject = stream;
    await video.play();
    info.video = `${video.videoWidth}x${video.videoHeight}@${Math.round(stream.getVideoTracks()[0].getSettings().frameRate || 0)}`;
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

let lastTime = -1;
// Renvoie null s'il n'y a pas de nouvelle image.
export function read(video, now) {
  if (!landmarker || !video.srcObject || video.readyState < 2 || video.currentTime === lastTime) return null;
  lastTime = video.currentTime;
  const r = landmarker.detectForVideo(video, now);
  const shapes = r.faceBlendshapes?.[0]?.categories;
  const t = now / 1000;
  if (!shapes) return { t, face: false, blink: 0, down: 0, yaw: 0 };
  const s = {};
  for (const c of shapes) s[c.categoryName] = c.score;
  const m = r.facialTransformationMatrixes?.[0]?.data;
  return {
    t,
    face: true,
    blink: (s.eyeBlinkLeft + s.eyeBlinkRight) / 2,
    down: (s.eyeLookDownLeft + s.eyeLookDownRight) / 2,
    yaw: m ? yawOf(m) : 0,
    // Position de la tête en cm, vue du joueur : x vers sa droite, y vers le haut, z sa distance.
    head: m ? { x: -m[12], y: m[13], z: -m[14] } : null,
  };
}
