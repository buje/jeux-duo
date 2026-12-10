// Boucle du jeu : caméra, détection, règles, rendu, sons.
import { createGame, blink, update, tap, doorOf, rankOf } from './game.js';
import { createParty, partyBlink, partyUpdate } from './party.js';
import * as scores from './scores.js';
import { createDetector, step as detect, setFront, calibrate } from './blink.js';
import { createRenderer } from './renderer.js';
import { GAME, PLACE } from './config.js';
import { ICONS, DOOR, EYE } from './icons.js';
import { play, ambience, music } from './audio.js';
import * as tracker from './tracker.js';
import { advise, startMotion, currentAngle, drawSide } from './placement.js';
import { readDevice, TEXTS } from './device.js';
import { packTrace } from './report.js';
import { BUILD } from './version.js';
import { unlock, isEnabled, setEnabled } from '../../shared/sound.js';

const $ = (id) => document.getElementById(id);
const video = $('cam');
const LEARNED = 'necligne.appris';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const r = createRenderer($('stage'));

let kind = 'fold'; // type d'appareil, relu au menu et au placement
let T = TEXTS.fold;
function setDevice() {
  kind = readDevice();
  T = TEXTS[kind];
  document.body.dataset.kind = kind;
  $('how').textContent = T.how;
  $('which-cam').textContent = T.camera;
  $('which-device').textContent = T.name;
  $('here').textContent = T.here;
  $('side').toggleAttribute('hidden', kind !== 'fold');
  $('place-angle').hidden = kind !== 'fold';
}
// Téléphone couché : les deux moitiés seraient trop basses. La partie attend qu'il soit redressé.
const lying = matchMedia('(orientation: landscape) and (max-height: 500px) and (pointer: coarse)');
lying.addEventListener('change', () => { det.base = det.pulse = det.lastFace = null; });

let game = createGame();
let det = createDetector();
let mode = 'menu'; // menu, loading, place, play, party, caught, over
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
let party = null;
let lastSample = 0; // dernière image analysée, pour repérer une caméra figée
let frozen = false;
let restarts = 0;
let journal = null; // mesures de la partie, copiables en cas de souci
let tickAt = 0;
let wink = 0;
let entry = null; // dernier score enregistré
let backTo = 'p-menu';
const dare = scores.readChallenge(location.search);
const showEnding = new URLSearchParams(location.search).has('fin'); // raccourci pour revoir la fin cachée
let forceTraining = false;
function learned() { try { return localStorage.getItem(LEARNED) === '1'; } catch { return false; } }
const plural = (n) => `${n} porte${n > 1 ? 's' : ''}`;
const best = () => scores.load()[0]?.score || 0;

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
  $('locks').textContent = game.state === 'train' ? 'Entraînement, sans danger' : game.state === 'wake' ? '' : `Porte ${game.door} sur ${GAME.doors.length}, verrou ${Math.min(game.lock + 1, doorOf(game).locks)} sur ${doorOf(game).locks}`;
  const going = game.state === 'play' || game.state === 'rest';
  $('doors').innerHTML = going
    ? GAME.doors.map((_, i) => `<svg viewBox="0 0 256 256" class="${i < game.opened ? 'open' : i === game.opened ? 'now' : ''}"><path d="${i < game.opened ? DOOR.open : DOOR.shut}"/></svg>`).join('')
    : '';
  $('doors').setAttribute('aria-label', `${plural(game.opened)} sur ${GAME.doors.length}`);
  $('score').textContent = game.state === 'train' || game.state === 'wake' ? '' : scores.format(game.score);
  $('code').classList.toggle('long', game.code.length > 5);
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
        say(`${GAME.doors.length} portes à ouvrir. Ne cligne plus.`, 2.6);
        drawCode();
        break;
      case 'step':
        r.setStep(e.step);
        r.jolt(0.25 + k * 0.5);
        play('step', k);
        heart = 0.5;
        if (e.why === 'unseen') say('Regarde-la !', 1);
        if (e.why === 'blink') say('Tu as cligné.', 0.9);
        // Sur une erreur, on la regarde : la lumière cligne à la place du joueur.
        if (e.why === 'wrong' || e.why === 'time') r.blackout();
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
        say(game.state === 'train' ? T.first : 'Erreur. Elle avance.', game.state === 'train' ? 0 : 1.4);
        break;
      case 'unlock':
        play('unlock');
        if (game.state === 'play' && game.lock === e.lock) say(`Verrou ${e.lock} ouvert, nouveau code`, 1.3);
        drawCode();
        break;
      case 'rest':
        play('rest');
        say(GAME.doors[game.door].rest ? 'Cligne, tu as le droit.' : 'Cligne bien. C\'est ton dernier repos.');
        drawCode();
        // Elle change de place dans le noir.
        later(0.7, () => r.setStep(game.step));
        break;
      case 'door':
        if (e.chained) {
          play('door');
          r.setStep(e.step);
          say(`Porte ${e.door} sur ${GAME.doors.length}. Pas de repos.`, 1.6);
        } else say(doorOf(game).rest ? 'Ne cligne plus.' : 'Plus de repos. Et les touches bougent toutes seules.', doorOf(game).rest ? 1.8 : 4);
        drawCode();
        break;
      case 'timeout':
        play('wrong');
        say('Temps écoulé. Elle avance.', 1.4);
        break;
      case 'drift':
        play('drift');
        break;
      case 'won':
        startParty();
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
  later(0.5, snap);
  later(1.7, () => finish(why === 'blink' ? `Pris à la porte ${game.door}, au clignement numéro ${game.blinks}.` : why === 'time' ? `Pris à la porte ${game.door}, temps écoulé.` : why === 'wrong' ? `Pris à la porte ${game.door}, sur une erreur de symbole.` : `Pris à la porte ${game.door}, les yeux ailleurs.`));
}

function snap() {
  if (!video.videoWidth) return;
  const c = $('photo');
  c.width = 480;
  c.height = Math.round((480 * video.videoHeight) / video.videoWidth);
  const g = c.getContext('2d');
  g.translate(c.width, 0);
  g.scale(-1, 1);
  g.drawImage(video, 0, 0, c.width, c.height);
  $('shot').hidden = false;
}

function finish(text) {
  tracker.stop(video);
  mode = 'over';
  const before = best();
  entry = { name: scores.myName(), score: game.score, doors: game.opened };
  const { list, place } = scores.insert(scores.load(), entry);
  if (game.score > 0) scores.save(list);
  $('over-rank').textContent = `${rankOf(game.opened)}, ${plural(game.opened)} sur ${GAME.doors.length}`;
  $('over-score').textContent = `${scores.format(game.score)} points`;
  let more = '';
  if (dare) {
    const d = game.score - dare.score;
    const who = dare.name || 'ton ami';
    more = d > 0 ? ` Défi gagné contre ${who}, ${scores.format(d)} points devant.` : ` Il te manque ${scores.format(1 - d)} points pour battre ${who}.`;
  } else if (game.score > before && before) more = ' Nouveau record.';
  else if (place > 1) more = ` ${place}e score sur ce téléphone.`;
  $('over-text').textContent = text + more;
  if (game.hits > 5) more += ` Ton rythme\u00a0: ${(game.played / game.hits).toFixed(1).replace('.', ',')} s par symbole.`;
  $('over-text').textContent = text + more;
  $('name').value = scores.myName();
  $('btn-save').hidden = $('shot').hidden;
  $('btn-dare').disabled = game.score < 1;
  $('p-over').hidden = false;
}

// Le nom saisi vaut pour ce score et pour les prochains.
function rename() {
  const name = scores.myName($('name').value);
  const list = scores.load();
  const i = list.findIndex((x) => x.score === entry?.score && x.name === entry.name);
  if (i < 0) return;
  list[i].name = name;
  entry.name = name;
  scores.save(list);
}

function showScores(from) {
  backTo = from;
  const list = scores.load();
  $('list').replaceChildren(...list.map((x, i) => {
    const li = document.createElement('li');
    if (from === 'p-over' && entry && x.score === entry.score && x.name === entry.name) li.className = 'me';
    const n = document.createElement('span');
    n.textContent = `${i + 1}.`;
    const d = document.createElement('span');
    d.textContent = plural(x.doors || 0);
    const b = document.createElement('b');
    b.textContent = scores.format(x.score);
    li.append(n, x.name || 'Anonyme', d, b);
    return li;
  }));
  if (!list.length) $('list').textContent = 'Aucune partie pour l\'instant.';
  $(from).hidden = true;
  $('p-scores').hidden = false;
}

// ---- Fin cachée
async function startParty() {
  mode = 'party';
  party = null;
  drawCode();
  $('hud').classList.add('party');
  $('locks').textContent = '';
  $('shot').hidden = true;
  say('La dernière porte s\'ouvre…');
  play('unlock');
  try {
    await r.loadParty();
  } catch {
    if (mode === 'party') finish('Les huit portes sont ouvertes. Tu es sorti.');
    return;
  }
  if (mode === 'party') party = createParty();
}

function onParty(events) {
  for (const e of events) {
    switch (e.type) {
      case 'meet':
        play('squawk');
        say('Oups. C\'était sa chambre. Cligne pour voir.');
        break;
      case 'dance':
        say('Dodo danse quand tu clignes !', 3);
        break;
      case 'move':
        play('move', e.n);
        if (e.n === 10) snap();
        break;
      case 'guest':
        say('En fait, elle voulait juste danser.', 3.5);
        break;
      case 'tired':
        play('yawn');
        say('Dodo est fatigué. Ferme les yeux pour l\'endormir.');
        break;
      case 'asleep':
        play('lullaby');
        say('Chut. Tu peux rouvrir les yeux.', 4);
        break;
      case 'end':
        finish('Les huit portes sont ouvertes et Dodo fait dodo.');
        $('hud').hidden = true;
        break;
    }
  }
}

function askWake() {
  say(!sample?.face ? 'Je cherche ton visage…' : woke.length ? `Encore ${GAME.wakeBlinks - woke.length}` : `Maintenant, cligne ${GAME.wakeBlinks} fois pour la réveiller`);
}

function menu(message = '') {
  setDevice();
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
  party = null;
  $('hud').classList.remove('party');
  $('p-scores').hidden = true;
  $('btn-scores').hidden = !best();
  $('defi').hidden = !dare;
  $('tagline').hidden = !!dare;
  if (dare) $('defi').textContent = `${dare.name || 'Un ami'} te défie : ${scores.format(dare.score)} points à battre.`;
  $('best').textContent = message || (best() ? `Record : ${scores.format(best())} points` : '');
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
    if (kind === 'fold') await startMotion();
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
  const tip = advise(sample?.face ? sample.head : null, a, kind);
  if (kind === 'fold') {
    drawSide($('side'), a, tip.known);
    $('place-angle').textContent = `Inclinaison idéale : ${PLACE.ideal[0]} à ${PLACE.ideal[1]}°` + (tip.known ? `. La tienne : ${Math.round(a)}°` : '');
  }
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
  lastSample = performance.now();
  frozen = false;
  restarts = 0;
  journal = { doors: {}, trace: [], restarts: [], blinks: [] };
  party = null;
  $('hud').classList.remove('party');
  r.setStep(0);
  $('p-menu').hidden = true;
  $('p-over').hidden = true;
  $('hud').hidden = false;
  $('shade').hidden = false;
  if (game.state === 'train') say(T.train);
  else askWake();
  drawCode();
}

// Mesures par porte et courbe des 25 dernières secondes. Des scores seulement, jamais d'image.
function note(s, events) {
  const d = (journal.doors[game.door] ||= { n: 0, perdues: 0, t0: s.t, t1: s.t, base: [1, 0], vus: 0, regards: 0 });
  d.n++;
  d.t1 = s.t;
  if (!s.face) d.perdues++;
  if (det.base !== null) d.base = [Math.min(d.base[0], det.base), Math.max(d.base[1], det.base)];
  for (const e of events) {
    if (e.type === 'blink') {
      d.vus++;
      // Porte, départ, sommet, durée et niveau fermé : de quoi reconnaître un faux clignement.
      journal.blinks.push([game.door, e.base, e.peak, e.dur, det.shut].map((v) => Math.round(v * 100) / 100));
      if (journal.blinks.length > 60) journal.blinks.shift();
    }
    if (e.type === 'gaze' || e.type === 'hold') d.regards++;
  }
  journal.trace.push({ face: s.face, blink: s.blink, down: s.down });
  if (journal.trace.length > 750) journal.trace.shift();
}

// Caméra figée (iOS la coupe parfois) : on met le jeu en pause et on la relance, au lieu de laisser jouer sans détection.
async function watchCamera(now) {
  if (frozen || now - lastSample < 900) return;
  frozen = true;
  say('La caméra s\'est arrêtée, je la relance…');
  const at = mode;
  journal?.restarts.push(`porte ${game.door}`);
  for (let i = 0; i < 3; i++) {
    try {
      await tracker.start(video);
      if (mode !== at) return tracker.stop(video);
      det.base = null;
      det.pulse = null;
      restarts++;
      lastSample = performance.now();
      frozen = false;
      say('C\'est reparti.', 1);
      return;
    } catch {
      await new Promise((ok) => setTimeout(ok, 700));
      if (mode !== at) return;
    }
  }
  menu('La caméra ne répond plus. Recharge la page pour rejouer.');
}

function drawWatch(dt) {
  const on = game.state === 'play' && mode === 'play' && Number.isFinite(game.limit);
  $('clock').hidden = !on;
  if (on) {
    const k = Math.max(0, game.left / game.limit);
    $('clock').firstElementChild.style.transform = `scaleX(${k})`;
    const hurry = game.left < 3;
    $('clock').classList.toggle('hurry', hurry);
    const s = Math.ceil(game.left);
    if (hurry && s !== tickAt) play('tick', 3 - s);
    tickAt = s;
  }
  wink = Math.max(0, wink - dt);
  const state = !sample?.face || frozen ? 'lost' : wink > 0 || det.closed ? 'shut' : 'open';
  if ($('eye').dataset.s !== state) {
    $('eye').dataset.s = state;
    $('eye').setAttribute('class', state);
    $('eye').firstElementChild.setAttribute('d', EYE[state]);
  }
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
  const seen = detect(det, s);
  if (journal && mode === 'play') note(s, seen);
  for (const e of seen) {
    if (e.type !== 'blink') continue;
    wink = 0.35;
    if (mode === 'party') {
      if (party) onParty(partyBlink(party));
      continue;
    }
    if (game.state === 'wake') woke.push(e);
    react(blink(game));
    if (showEnding && game.state === 'play') {
      game.state = 'won';
      game.opened = GAME.doors.length;
      startParty();
      return;
    }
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
  if (mode === 'play' || mode === 'place' || mode === 'party') {
    try {
      const s = tracker.read(video, now);
      const alive = tracker.alive(video, now);
      if (s && alive) lastSample = now;
      if (s && !frozen && (mode === 'place' || alive)) {
        if (mode === 'place') sample = s;
        else if (!lying.matches) onSample(s);
      }
    } catch (e) {
      menu(`La détection s'est arrêtée : ${e.message}`);
    }
  }
  if (mode === 'play' || mode === 'party') {
    watchCamera(now);
    drawWatch(dt);
  }
  if (mode === 'place') showPlace();
  if (mode === 'play') {
    if (!frozen && !lying.matches) react(update(game, dt, det.away || det.closed));
    if (sayT > 0 && (sayT -= dt) <= 0) say('');
  }
  if (mode === 'party') {
    if (party && !lying.matches) onParty(partyUpdate(party, dt, det.closed));
    if (sayT > 0 && (sayT -= dt) <= 0) say('');
  }
  music(party?.phase === 'dance' ? party.beat : null);
  if (mode === 'play' && game.state === 'play' && game.step >= 3) {
    heart -= dt;
    if (heart <= 0) {
      const k = (game.step - 3) / 4;
      play('heart', k);
      heart = 1.25 - 0.6 * k;
    }
  }
  ambience(mode === 'play' && game.state !== 'train' ? (game.state === 'play' ? 0.25 + (0.75 * game.step) / (GAME.steps - 1) : 0.12) : 0);
  const lights = (game.state === 'rest' && game.rest > 0.5) || (mode === 'party' && (!party || party.phase === 'dark')) ? 0 : 1;
  r.draw(game, t, dt, head, lights, calm, party);
}

$('stage').addEventListener('pointerdown', (e) => {
  if (mode !== 'play' && mode !== 'party') return;
  const b = $('stage').getBoundingClientRect();
  const i = r.pick(e.clientX - b.left, e.clientY - b.top, b.width, b.height);
  if (i < 0) return;
  if (frozen) return;
  if (mode === 'party') {
    // Pendant la fête, les touches jouent des notes.
    r.flash('right', game.keys[i]);
    play('note', i);
    return;
  }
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
$('btn-scores').onclick = () => showScores('p-menu');
$('btn-list').onclick = () => showScores('p-over');
$('btn-close').onclick = () => { $('p-scores').hidden = true; $(backTo).hidden = false; };
$('btn-data').onclick = async () => {
  const round = (v) => Math.round(v * 100) / 100;
  const doors = Object.fromEntries(Object.entries(journal?.doors || {}).map(([k, d]) => [k, { sec: round(d.t1 - d.t0), ips: round(d.n / Math.max(0.1, d.t1 - d.t0)), perdues: d.perdues, base: d.base.map(round), vus: d.vus, regards: d.regards }]));
  const text = JSON.stringify({ jeu: 'ne-cligne-pas', build: BUILD, appareil: kind, porte: game.door, score: game.score, erreurs: game.errors, rythme: round(game.played / Math.max(1, game.hits)), ferme: [round(det.shut0), round(det.shut)], relances: journal?.restarts, clignements: journal?.blinks, moteur: tracker.info, doors, fin: packTrace(journal?.trace || []) });
  try {
    await navigator.clipboard.writeText(text);
    $('btn-data').textContent = 'Copié, colle-le dans la conversation';
  } catch {
    $('btn-data').textContent = 'La copie a été refusée';
  }
  setTimeout(() => ($('btn-data').textContent = 'Souci de détection ? Copier les mesures'), 3000);
};
$('name').onchange = rename;
$('name').onkeydown = (e) => { if (e.key === 'Enter') $('name').blur(); };
$('btn-dare').onclick = async () => {
  rename();
  const url = scores.challengeLink(location.href, game.score, scores.myName());
  const text = `J'ai fait ${scores.format(game.score)} points à « Ne cligne pas » (${plural(game.opened)} sur ${GAME.doors.length}). Tu tiens plus longtemps sans cligner ?`;
  try {
    if (navigator.share) return await navigator.share({ text, url });
    await navigator.clipboard.writeText(`${text} ${url}`);
    $('btn-dare').textContent = 'Lien copié';
    setTimeout(() => ($('btn-dare').textContent = 'Défier un ami'), 2500);
  } catch { /* partage annulé */ }
};
const soundLabel = () => ($('btn-sound').textContent = isEnabled() ? 'Son activé' : 'Son coupé');
$('btn-sound').onclick = () => { setEnabled(!isEnabled()); soundLabel(); };
// Photo avec le score dessous, prête à être envoyée.
function poster() {
  const p = $('photo');
  const c = document.createElement('canvas');
  c.width = 720;
  const h = Math.round((720 * p.height) / p.width);
  c.height = h + 190;
  const g = c.getContext('2d');
  g.fillStyle = '#030406';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(p, 0, 0, 720, h);
  g.textAlign = 'center';
  g.fillStyle = '#ffb45e';
  g.font = '800 64px -apple-system, system-ui, sans-serif';
  g.fillText(`${scores.format(game.score)} points`, 360, h + 78);
  g.fillStyle = '#efe4cf';
  g.font = '500 28px -apple-system, system-ui, sans-serif';
  g.fillText(`${rankOf(game.opened)}, ${plural(game.opened)} sur ${GAME.doors.length}`, 360, h + 122);
  g.fillText('Ne cligne pas', 360, h + 162);
  return c;
}
$('btn-save').onclick = () => poster().toBlob(async (blob) => {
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
  if (document.hidden && (mode === 'play' || mode === 'place' || mode === 'caught' || mode === 'party')) menu('Partie arrêtée, le jeu est passé en arrière-plan.');
});
addEventListener('resize', () => {
  r.resize();
  if (mode === 'menu' || mode === 'place') setDevice(); // pliable ouvert ou fermé en cours de route
});
new ResizeObserver(() => r.resize()).observe($('stage'));

$('build').textContent = 'Mis à jour le ' + BUILD;
soundLabel();
r.resize();
menu();
requestAnimationFrame(frame);

// Accès pour les tests.
window.__ncp = { r, get game() { return game; }, get mode() { return mode; }, get det() { return det; }, get sample() { return sample; }, get party() { return party; }, head, startParty: () => { game.state = 'won'; startParty(); } };
