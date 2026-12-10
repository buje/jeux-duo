// Boucle du jeu : caméra, détection, règles, rendu, sons.
import { createGame, blink, update, tap, doorsOpened } from './game.js';
import { createDetector, step as detect, setFront, calibrate } from './blink.js';
import { createRenderer } from './renderer.js';
import { GAME, PLACE } from './config.js';
import { ICONS } from './icons.js';
import { play, ambience } from './audio.js';
import * as tracker from './tracker.js';
import { advise, startMotion, currentAngle, drawSide } from './placement.js';
import { BUILD } from './version.js';
import { unlock, isEnabled, setEnabled } from '../../shared/sound.js';

const $ = (id) => document.getElementById(id);
const video = $('cam');
const BEST = 'necligne.best';
const LEARNED = 'necligne.appris';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const r = createRenderer($('stage'));

let game = createGame();
let det = createDetector();
let mode = 'menu'; // menu, loading, place, play, caught, over
let woke = []; // clignements du réveil, pour régler la détection
let rest = null; // position de repos de la tête
let sample = null;
let heart = 0;
let sayT = 0;
let last = 0;
let timers = [];
const head = { x: 0, y: 0, z: 0 };

const later = (s, f) => timers.push(setTimeout(f, s * 1000));
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
function best() { try { return +localStorage.getItem(BEST) || 0; } catch { return 0; } }
function saveBest(n) { try { localStorage.setItem(BEST, n); } catch { /* sans conséquence */ } }
let forceTraining = false;
function learned() { try { return localStorage.getItem(LEARNED) === '1'; } catch { return false; } }
const doors = (n) => `${n} porte${n > 1 ? 's' : ''}`;

function say(text, hold = 0) {
  $('say').textContent = text;
  sayT = hold;
}

function drawCode() {
  const on = mode === 'play' && (game.state === 'play' || game.state === 'train');
  $('hud').classList.toggle('low', on);
  $('code').innerHTML = on
    ? game.code.map((s, i) => `<svg viewBox="0 0 256 256" class="${i < game.typed ? 'done' : i === game.typed ? 'now' : ''}"><path d="${ICONS[s].d}"/></svg>`).join('')
    : '';
  $('locks').textContent = game.state === 'train' ? 'Entraînement, sans danger' : game.state === 'wake' ? '' : `Porte ${game.door}, verrou ${Math.min(game.lock + 1, GAME.locks)} sur ${GAME.locks}`;
}

function react(events) {
  for (const e of events) {
    const k = game.step / (GAME.steps - 1);
    switch (e.type) {
      case 'trained':
        try { localStorage.setItem(LEARNED, '1'); } catch { /* sans conséquence */ }
        play('unlock');
        drawCode();
        askWake();
        break;
      case 'wake':
        play('wake', e.n);
        if (e.n < GAME.wakeBlinks) say(`Encore ${GAME.wakeBlinks - e.n}`);
        break;
      case 'start':
        if (woke.length) calibrate(det, woke);
        say('Elle est réveillée. Ne cligne plus.', 2.2);
        drawCode();
        break;
      case 'step':
        r.setStep(e.step);
        r.jolt(0.25 + k * 0.5);
        play('step', k);
        heart = 0.5;
        if (e.why === 'unseen') say('Regarde-la !', 1);
        break;
      case 'caught':
        caught(e.why);
        break;
      case 'right':
        play('right', e.typed);
        if (game.state === 'train') say('Continue, toujours le symbole orange');
        drawCode();
        break;
      case 'wrong':
        play('wrong');
        $('code').classList.remove('miss');
        void $('code').offsetWidth; // relance l'animation
        $('code').classList.add('miss');
        say('Touche d\'abord le symbole orange', game.state === 'train' ? 0 : 1.6);
        break;
      case 'unlock':
        play('unlock');
        if (e.lock < GAME.locks) say(`Verrou ${e.lock} ouvert, nouveau code`, 1.3);
        drawCode();
        break;
      case 'rest':
        play('rest');
        say(`Porte ${game.door} ouverte. Cligne, tu as le droit.`);
        drawCode();
        // Elle change de place dans le noir.
        later(0.7, () => r.setStep(game.step));
        break;
      case 'door':
        say('Ne cligne plus.', 1.2);
        drawCode();
        break;
      case 'startle':
        play('startle');
        r.jolt(0.8);
        break;
    }
  }
}

function caught(why) {
  mode = 'caught';
  say('');
  drawCode();
  $('hud').hidden = true;
  $('shade').hidden = true;
  r.caught();
  play('caught');
  $('shot').hidden = true;
  // La photo part un peu après le sursaut, le temps que la tête réagisse.
  later(0.5, () => {
    if (!video.videoWidth) return;
    const c = $('photo');
    c.width = 480;
    c.height = Math.round((480 * video.videoHeight) / video.videoWidth);
    const g = c.getContext('2d');
    g.translate(c.width, 0);
    g.scale(-1, 1);
    g.drawImage(video, 0, 0, c.width, c.height);
    $('shot').hidden = false;
  });
  later(1.7, () => {
    const n = doorsOpened(game);
    const record = n > best();
    if (record) saveBest(n);
    tracker.stop(video);
    mode = 'over';
    $('over-title').textContent = n ? `${doors(n)} ouverte${n > 1 ? 's' : ''}` : 'Elle t\'a eu';
    $('over-text').textContent = (why === 'blink' ? `Pris sur ton clignement numéro ${game.blinks}.` : 'Tu l\'as quittée des yeux.') + (record ? ' Nouveau record.' : best() ? ` Record : ${doors(best())}.` : '');
    $('btn-save').hidden = $('shot').hidden;
    $('p-over').hidden = false;
  });
}

function askWake() {
  say(!sample?.face ? 'Je cherche ton visage…' : woke.length ? `Encore ${GAME.wakeBlinks - woke.length}` : `Maintenant, cligne ${GAME.wakeBlinks} fois pour la réveiller`);
}

function menu(message = '') {
  clearTimers();
  video.classList.remove('show');
  $('p-place').hidden = true;
  tracker.stop(video);
  mode = 'menu';
  forceTraining = false;
  game = createGame();
  r.setStep(3);
  say('');
  drawCode();
  $('hud').hidden = true;
  $('shade').hidden = false;
  $('p-over').hidden = true;
  $('p-menu').hidden = false;
  $('btn-play').disabled = false;
  $('btn-play').textContent = 'Jouer';
  $('btn-rules').hidden = !learned();
  $('best').textContent = message || (best() ? `Record : ${doors(best())}` : '');
  head.x = head.y = head.z = 0;
}

async function start(button, place = true) {
  unlock();
  clearTimers();
  mode = 'loading';
  const label = button.textContent;
  button.disabled = true;
  button.textContent = 'Chargement…';
  try {
    // iOS n'affiche qu'une demande d'autorisation à la fois : l'inclinaison puis la caméra.
    await startMotion();
    await Promise.all([tracker.start(video), r.ready]);
  } catch (e) {
    tracker.stop(video);
    button.disabled = false;
    button.textContent = label;
    return menu(e?.name === 'NotAllowedError' ? 'Caméra refusée. Autorise-la pour ce site puis réessaie.' : `Ça n'a pas démarré : ${e?.message || e}`);
  }
  button.disabled = false;
  button.textContent = label;
  if (document.hidden) return menu();
  sample = null;
  if (!place) return begin();
  mode = 'place';
  $('p-menu').hidden = true;
  $('p-over').hidden = true;
  $('p-place').hidden = false;
  $('btn-placed').disabled = true;
  video.classList.add('show');
}

function showPlace() {
  const a = currentAngle();
  const tip = advise(sample?.face ? sample.head : null, a);
  drawSide($('side'), a, tip.known);
  $('place-angle').textContent = `Inclinaison idéale : ${PLACE.ideal[0]} à ${PLACE.ideal[1]}°` + (tip.known ? `. La tienne : ${Math.round(a)}°` : '');
  if ($('place-text').textContent !== tip.text) $('place-text').textContent = tip.text;
  $('place-text').classList.toggle('ok', tip.ok);
  // Un conseil n'est jamais bloquant, il faut seulement que le visage soit visible.
  $('btn-placed').disabled = !sample?.face;
  $('btn-placed').textContent = tip.ok ? 'C\'est bon' : 'Continuer quand même';
}

function begin() {
  video.classList.remove('show');
  $('p-place').hidden = true;
  game = createGame({ training: forceTraining || !learned() });
  forceTraining = false;
  det = createDetector();
  woke = [];
  rest = null;
  heart = 0;
  mode = 'play';
  r.setStep(0);
  $('p-menu').hidden = true;
  $('p-over').hidden = true;
  $('hud').hidden = false;
  $('shade').hidden = false;
  if (game.state === 'train') say('Touche en bas le symbole orange');
  else askWake();
  drawCode();
}

function onSample(s) {
  const changed = s.face !== sample?.face;
  sample = s;
  if (game.state === 'train' && s.face) setFront(det, s.yaw);
  if (game.state === 'wake') {
    // Avant la partie, la position actuelle est la position de face.
    if (s.face) setFront(det, s.yaw);
    if (changed) askWake();
  }
  for (const e of detect(det, s)) {
    if (e.type !== 'blink') continue;
    if (game.state === 'wake') woke.push(e);
    react(blink(game));
    if (mode !== 'play') return;
  }
  if (s.head) {
    if (!rest) rest = { ...s.head };
    // Le repos suit très lentement le joueur, s'il change de position sur sa chaise.
    for (const a of ['x', 'y', 'z']) {
      rest[a] += (s.head[a] - rest[a]) * 0.0015;
      head[a] = s.head[a] - rest[a];
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const t = now / 1000;
  const dt = Math.min(0.1, t - last || 0.016);
  last = t;
  if (mode === 'play' || mode === 'place') {
    try {
      const s = tracker.read(video, now);
      if (s && mode === 'play') onSample(s);
      else if (s) sample = s;
    } catch (e) {
      menu(`La détection s'est arrêtée : ${e.message}`);
    }
  }
  if (mode === 'place') showPlace();
  if (mode === 'play') {
    react(update(game, dt, det.away || det.closed));
    if (sayT > 0 && (sayT -= dt) <= 0) say('');
  }
  if (mode === 'play' && game.state === 'play' && game.step >= 3) {
    heart -= dt;
    if (heart <= 0) {
      const k = (game.step - 3) / 4;
      play('heart', k);
      heart = 1.25 - 0.6 * k;
    }
  }
  ambience(mode === 'play' && game.state !== 'train' ? (game.state === 'play' ? 0.25 + (0.75 * game.step) / (GAME.steps - 1) : 0.12) : 0);
  const lights = game.state === 'rest' && game.rest > 0.5 ? 0 : 1;
  r.draw(game, t, dt, head, lights, calm);
}

$('stage').addEventListener('pointerdown', (e) => {
  if (mode !== 'play') return;
  const b = $('stage').getBoundingClientRect();
  const i = r.pick(e.clientX - b.left, e.clientY - b.top, b.width, b.height);
  if (i < 0) return;
  const symbol = game.keys[i];
  const events = tap(game, i);
  if (events[0]) r.flash(events[0].type, symbol);
  react(events);
});
$('btn-play').onclick = () => start($('btn-play'));
$('btn-rules').onclick = () => { forceTraining = true; start($('btn-play')); };
$('btn-placed').onclick = begin;
$('btn-back').onclick = () => menu();
$('btn-again').onclick = () => start($('btn-again'), false);
$('btn-quit').onclick = () => menu();
$('btn-menu').onclick = () => menu();
const soundLabel = () => ($('btn-sound').textContent = isEnabled() ? 'Son activé' : 'Son coupé');
$('btn-sound').onclick = () => { setEnabled(!isEnabled()); soundLabel(); };
$('btn-save').onclick = () => $('photo').toBlob(async (blob) => {
  const file = new File([blob], 'ne-cligne-pas.jpg', { type: 'image/jpeg' });
  try {
    if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file] });
  } catch {
    return; // partage annulé
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}, 'image/jpeg', 0.9);

// La caméra ne reste jamais allumée en arrière-plan.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (mode === 'play' || mode === 'place' || mode === 'caught')) menu('Partie arrêtée, le jeu est passé en arrière-plan.');
});
addEventListener('resize', r.resize);
new ResizeObserver(() => r.resize()).observe($('stage'));

$('build').textContent = 'Mis à jour le ' + BUILD;
soundLabel();
r.resize();
menu();
requestAnimationFrame(frame);

// Accès pour les tests.
window.__ncp = { r, get game() { return game; }, get mode() { return mode; }, get det() { return det; }, head };
