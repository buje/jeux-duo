// Boucle du jeu : caméra, grimaces, règles, miroir avec bonnet, photos et montage final.
import { GRIMACES, BY, GAME } from './config.js';
import { measure, neutralOf, scoresOf } from './faces.js';
import { createGame, start as startGame, update, holding } from './game.js';
import * as tracker from './tracker.js';
import { snap, poster, drawHat, mirrored, labelOf } from './photo.js';
import { play } from './audio.js';
import { HEART, ROTATE } from './icons.js';
import { BUILD } from './version.js';
import { readDevice } from '../../ne-cligne-pas/src/device.js';
import { readChallenge, challengeLink, cleanName } from '../../ne-cligne-pas/src/scores.js';
import { unlock, isEnabled, setEnabled } from '../../shared/sound.js';

const $ = (id) => document.getElementById(id);
const video = $('cam');
const RECORD = 'lutin.record';
const NAME = 'lutin.nom';
const HOW = {
  fold: 'Pose le téléphone plié devant toi.',
  phone: 'Tiens le téléphone face à ton visage.',
  tablet: 'Cale la tablette debout, face à toi.',
  desktop: 'Mets-toi face à la webcam.',
};
const store = (k, v) => { try { if (v !== undefined) localStorage.setItem(k, v); return localStorage.getItem(k); } catch { return null; } };
const image = (src) => Object.assign(new Image(), { src });
const cells = Array.from({ length: 9 }, (_, i) => image(`img/lutin-${i}.webp`));
const hat = image('img/bonnet.webp');
const decor = image('img/decor.webp');
const dare = readChallenge(location.search);
const debug = new URLSearchParams(location.search).has('mesures');
const lying = matchMedia('(orientation: landscape) and (max-height: 500px) and (pointer: coarse)');

let mode = 'menu'; // menu, loading, calm, play, over
let game = createGame();
let sample = null; // dernière lecture du visage
let scores = null;
let neutral = null;
let calm = [];
let shots = {}; // dernière photo de chaque grimace réussie
let fail = null; // photo de la dernière erreur
let last = 0;
let lostAt = 0;
let back = null; // minuterie du retour au visage neutre
let fake = null; // scores imposés par les tests

const record = () => Number(store(RECORD)) || 0;
const plural = (n) => `${n} grimace${n > 1 ? 's' : ''}`;
const say = (t) => { if ($('say').textContent !== t) $('say').textContent = t; };

function face(cell, anim = 'pop') {
  clearTimeout(back);
  $('elf').src = cells[cell].src;
  const m = $('medal');
  m.classList.remove('pop', 'shake');
  if (anim) {
    void m.offsetWidth; // relance l'animation
    m.classList.add(anim);
  }
}

function hud() {
  const on = mode === 'play' || mode === 'calm';
  $('lives').innerHTML = on ? Array.from({ length: GAME.lives }, (_, i) => `<svg viewBox="0 0 256 256" class="${i < game.lives ? '' : 'gone'}"><path d="${HEART}"/></svg>`).join('') : '';
  $('lives').setAttribute('aria-label', `${game.lives} essais restants`);
  $('round').textContent = mode === 'play' ? `Manche ${game.seq.length}` : '';
  const showing = game.state === 'show';
  $('dots').innerHTML = mode === 'play' ? game.seq.map((_, i) => `<i class="${showing ? (i <= game.i ? 'on' : '') : i < game.pos ? 'on' : i === game.pos && game.state === 'play' ? 'now' : ''}"></i>`).join('') : '';
  $('bottom').classList.toggle('dim', mode === 'play' && game.state !== 'play');
}

function shoot() {
  const c = snap(video, sample?.face ? sample.marks : null, hat);
  $('flash').classList.remove('go');
  void $('flash').offsetWidth;
  $('flash').classList.add('go');
  return c;
}

function react(events) {
  for (const e of events) {
    switch (e.type) {
      case 'round':
        say(e.n === 1 ? 'Regarde bien…' : `Manche ${e.n}. Regarde bien…`);
        face(0, null);
        break;
      case 'retry':
        say('On reprend. Regarde bien…');
        face(0, null);
        break;
      case 'show':
        face(BY[e.id].cell);
        play('note', BY[e.id].note);
        break;
      case 'hide':
        face(0, null);
        break;
      case 'turn':
        face(0, null);
        say(game.seq.length === 1 ? 'À toi ! Refais sa grimace' : `À toi ! ${plural(game.seq.length)} dans l'ordre`);
        play('turn');
        break;
      case 'ok':
        shots[e.id] = shoot();
        play('ok', BY[e.id].note);
        face(BY[e.id].cell);
        back = setTimeout(() => face(0, null), 420);
        say(e.pos + 1 < game.seq.length ? `${e.pos + 1} sur ${game.seq.length}, continue` : 'Bravo !');
        break;
      case 'done':
        play('done');
        face(1);
        say(`Bravo ! ${plural(e.n)} d'affilée`);
        break;
      case 'wrong':
        fail = shoot();
        play('wrong');
        face(6, 'shake');
        say(`Raté ! C'était « ${BY[e.expected].name} ». ${e.lives > 1 ? `Encore ${e.lives} essais` : e.lives === 1 ? 'Dernier essai' : ''}`);
        break;
      case 'over':
        setTimeout(finish, 1500);
        break;
    }
  }
  if (events.length) hud();
}

function menu(message = '') {
  clearTimeout(back);
  tracker.stop(video);
  mode = 'menu';
  game = createGame();
  const kind = readDevice();
  document.body.dataset.kind = kind;
  $('how').textContent = HOW[kind];
  $('which-cam').textContent = kind === 'desktop' ? 'la webcam' : 'la caméra avant';
  $('p-over').hidden = true;
  $('p-menu').hidden = false;
  $('btn-quit').hidden = true;
  $('btn-play').disabled = false;
  $('btn-play').textContent = 'Jouer';
  $('defi').hidden = !dare;
  $('tagline').hidden = !!dare;
  if (dare) $('defi').textContent = `${dare.name || 'Un ami'} te défie : ${plural(dare.score)} à battre.`;
  $('best').textContent = message || (record() ? `Ton record : ${plural(record())}` : '');
  $('ring').style.setProperty('--p', 0);
  face(0, null);
  say('');
  hud();
}

async function begin(button) {
  unlock();
  mode = 'loading';
  const label = button.textContent;
  button.disabled = true;
  button.textContent = 'Chargement…';
  try {
    await Promise.all([tracker.start(video), hat.decode(), decor.decode(), ...cells.map((c) => c.decode())]);
  } catch (e) {
    return menu(e?.name === 'NotAllowedError' ? 'Caméra refusée. Autorise-la pour ce site puis réessaie.' : `Ça n'a pas démarré : ${e?.message || e}`);
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
  if (document.hidden) return menu();
  game = createGame();
  shots = {};
  fail = null;
  calm = [];
  neutral = null;
  sample = null;
  scores = null;
  lostAt = performance.now();
  mode = 'calm';
  $('p-menu').hidden = true;
  $('p-over').hidden = true;
  $('btn-quit').hidden = false;
  face(0, null);
  say('Regarde-moi, visage détendu…');
  hud();
}

function finish() {
  if (mode !== 'play') return;
  mode = 'over';
  play('over');
  const best = game.best;
  const beaten = best > record();
  if (beaten) store(RECORD, best);
  $('over-score').textContent = best ? `${plural(best)} d'affilée` : 'Aucune grimace d\'affilée';
  $('over-text').textContent = dare && best > dare.score ? `Tu bats ${dare.name || 'ton ami'} ! Renvoie-lui le défi.` : beaten && best > 1 ? 'Nouveau record. Envoie ça à quelqu\'un qui fera moins bien.' : 'Envoie tes têtes à quelqu\'un qui osera faire mieux.';
  $('name').value = store(NAME) || '';
  draw();
  tracker.stop(video);
  $('btn-quit').hidden = true;
  $('p-over').hidden = false;
  say('');
  hud();
}

const site = () => challengeLink(location.href, 1, '').split('?')[0].replace(/^https?:\/\//, '').replace(/\/$/, '');
let sheet = null; // montage courant
function draw() {
  const list = GRIMACES.filter((g) => shots[g.id]).map((g) => ({ canvas: shots[g.id], label: labelOf(g.id) }));
  if (fail && list.length < 9) list.push({ canvas: fail, label: 'Raté !' });
  sheet = poster(list, game.best, decor, cleanName($('name').value), site());
  $('poster').src = sheet.toDataURL('image/jpeg', 0.85);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000 || 0.016);
  last = now;
  const live = mode === 'calm' || mode === 'play';
  if (live) {
    let s = null;
    try {
      s = tracker.read(video, now);
    } catch (e) {
      return menu(`La détection s'est arrêtée : ${e.message}`);
    }
    if (s) {
      sample = s;
      lostAt = now;
      const m = s.face ? measure(s.shapes, s.roll) : null;
      if (mode === 'calm' && m) {
        calm.push(m);
        if (calm.length >= GAME.calm * 20) {
          neutral = neutralOf(calm.slice(-12));
          mode = 'play';
          react(startGame(game));
        }
      }
      scores = m && neutral ? scoresOf(m, neutral) : null;
    } else if (now - lostAt > 2500 && !tracker.alive(video)) {
      // Caméra coupée par le système : on la relance sans perdre la partie.
      lostAt = now + 4000;
      tracker.start(video).catch(() => menu('La caméra ne répond plus. Recharge la page pour rejouer.'));
    }
    mirror();
  }
  if (mode === 'calm' && sample && !sample.face) say('Je ne vois pas ton visage');
  else if (mode === 'calm') say('Regarde-moi, visage détendu…');
  if (mode === 'play' && !lying.matches) {
    const seen = fake || (sample?.face ? scores : null);
    if (game.state === 'play' && !seen) say('Je ne vois plus ton visage');
    react(update(game, dt, seen));
    $('ring').style.setProperty('--p', holding(game).toFixed(2));
    if (debug && scores) $('mesures').textContent = GRIMACES.map((g) => `${scores[g.id] > g.th ? '●' : '○'} ${g.name.padEnd(18)} ${scores[g.id].toFixed(2)} / ${g.th}`).join('\n');
  }
}

// Le joueur comme dans un miroir, avec son bonnet.
function mirror() {
  const c = $('me');
  const dpr = Math.min(2, devicePixelRatio || 1);
  const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
  if (!w || !h || video.readyState < 2) return;
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  const g = c.getContext('2d');
  const vw = video.videoWidth, vh = video.videoHeight;
  const k = Math.max(w / vw, h / vh);
  const sx = (vw - w / k) / 2, sy = (vh - h / k) / 2;
  g.save();
  g.translate(w, 0);
  g.scale(-1, 1);
  g.drawImage(video, sx, sy, w / k, h / k, 0, 0, w, h);
  g.restore();
  if (sample?.face && hat.complete) drawHat(g, mirrored(sample.marks, sx, sy, k, w), hat);
}

$('btn-play').onclick = () => begin($('btn-play'));
$('btn-again').onclick = () => begin($('btn-again'));
$('btn-quit').onclick = () => menu();
$('btn-menu').onclick = () => menu();
$('name').onchange = () => { store(NAME, cleanName($('name').value)); draw(); };
$('name').onkeydown = (e) => { if (e.key === 'Enter') $('name').blur(); };
const link = () => challengeLink(location.href, Math.max(1, game.best), store(NAME) || '');
$('btn-share').onclick = () => sheet.toBlob(async (blob) => {
  const file = new File([blob], 'la-tete-du-lutin.jpg', { type: 'image/jpeg' });
  const text = `${game.best ? `J'ai enchaîné ${plural(game.best)} à « La tête du lutin ».` : 'Je me suis ridiculisé à « La tête du lutin ».'} Fais mieux : ${link()}`;
  try {
    if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], text });
  } catch {
    return; // partage annulé
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}, 'image/jpeg', 0.9);
$('btn-dare').onclick = async () => {
  try {
    await navigator.clipboard.writeText(link());
    $('btn-dare').textContent = 'Lien copié';
  } catch {
    $('btn-dare').textContent = 'La copie a été refusée';
  }
  setTimeout(() => ($('btn-dare').textContent = 'Copier le lien de défi'), 2500);
};
const soundLabel = () => ($('btn-sound').textContent = isEnabled() ? 'Son activé' : 'Son coupé');
$('btn-sound').onclick = () => { setEnabled(!isEnabled()); soundLabel(); };

// La caméra ne reste jamais allumée en arrière-plan.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (mode === 'calm' || mode === 'play')) menu('Partie arrêtée, le jeu est passé en arrière-plan.');
});
addEventListener('resize', () => { if (mode === 'menu') menu($('best').textContent.startsWith('Ton record') ? '' : $('best').textContent); });

document.querySelector('#turn path').setAttribute('d', ROTATE);
$('mesures').hidden = !debug;
$('build').textContent = 'Mis à jour le ' + BUILD;
soundLabel();
menu();
requestAnimationFrame(frame);

// Accès pour les tests : fake impose les scores des grimaces à la place de la caméra.
window.__lutin = { get game() { return game; }, get mode() { return mode; }, get scores() { return scores; }, get shots() { return shots; }, set fake(v) { fake = v; } };
