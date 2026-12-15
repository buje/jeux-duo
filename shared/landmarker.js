// MediaPipe Face Landmarker, commun aux jeux qui lisent le visage. L'analyse se fait sur l'appareil.
// Le calcul sur la carte graphique est le plus rapide, mais sur certains téléphones Android il démarre sans erreur
// puis ne trouve jamais de visage. On bascule alors sur le processeur, plus lent mais fiable.
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const BLIND = 75; // images sans visage (2,5 s) avant de douter de la carte graphique

export const state = { delegate: '' };
let make = null;
let landmarker = null;
let seen = false; // la carte graphique a déjà trouvé un visage : elle marche
let misses = 0;
let switching = null;

export async function load(options) {
  if (landmarker) return;
  const vision = await import(`${MP}/vision_bundle.mjs`);
  const files = await vision.FilesetResolver.forVisionTasks(`${MP}/wasm`);
  make = (delegate) => vision.FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numFaces: 1, ...options });
  // ?cpu dans l'adresse force le processeur, pour comparer sur un téléphone qui pose problème.
  const first = new URLSearchParams(location.search).has('cpu') ? 'CPU' : 'GPU';
  try {
    landmarker = await make(first);
    state.delegate = first;
  } catch {
    landmarker = await make('CPU');
    state.delegate = 'CPU';
  }
}

function toCpu() {
  switching = make('CPU')
    .then((next) => {
      try {
        landmarker.close();
      } catch {
        // l'ancien moteur est déjà perdu
      }
      landmarker = next;
      state.delegate = 'CPU';
    })
    .catch(() => {
      seen = true; // pas de repli possible : on garde la carte graphique sans réessayer
    })
    .finally(() => (switching = null));
}

// Résultat de MediaPipe pour cette image, ou null pendant un changement de moteur.
export function detect(video, now) {
  if (!landmarker || switching) return null;
  let r;
  try {
    r = landmarker.detectForVideo(video, now);
  } catch (e) {
    if (state.delegate === 'CPU') throw e;
    toCpu();
    return null;
  }
  if (state.delegate === 'GPU' && !seen) {
    if (r.faceLandmarks?.length) seen = true;
    else if (++misses >= BLIND) toCpu();
  }
  return r;
}

// Navigateurs intégrés aux applis (Instagram, Facebook, TikTok…) : la caméra y est souvent bloquée.
export const inApp = () => /FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|Snapchat|Line\/|; wv\)/i.test(navigator.userAgent);
export function cameraError(e) {
  if (inApp()) return 'La caméra est bloquée dans le navigateur de cette appli. Ouvre le lien dans Chrome ou Safari.';
  if (e?.name === 'NotAllowedError') return 'Caméra refusée. Autorise-la pour ce site puis réessaie.';
  if (e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError') return 'Aucune caméra avant trouvée sur cet appareil.';
  if (e?.name === 'NotReadableError') return 'La caméra est utilisée par une autre appli. Ferme-la puis réessaie.';
  return `Ça n'a pas démarré : ${e?.message || e}`;
}
