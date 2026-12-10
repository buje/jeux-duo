// Page de test : guide le joueur étape par étape et compare ce qu'il fait à ce que la caméra voit.
import { PROTOCOL as P, DETECT } from './config.js';
import { createDetector, step, setFront } from './blink.js';
import { matchBeeps, judge, packTrace } from './report.js';
import * as tracker from './tracker.js';
import { BUILD } from './version.js';
import { unlock, ready, tone } from '../../shared/sound.js';

const $ = (id) => document.getElementById(id);
const video = $('cam');
const panes = ['p-start', 'p-ready', 'p-step', 'p-ask', 'p-end'];
const show = (id) => panes.forEach((p) => ($(p).hidden = p !== id));
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const clock = () => performance.now() / 1000;
$('build').textContent = 'Mis à jour le ' + BUILD;

let det = createDetector();
let run = null; // mesure en cours : { phase, samples, events }
let runId = 0; // change quand un test est interrompu, pour arrêter ses étapes
let last = null;
let seenSince = null;
let blinkCount = 0;
let lid = 0;
let tickId = 0;

function drawEye(closed) {
  const h = 78 * (1 - closed);
  const d = `M12 85 Q150 ${85 - h * 2} 288 85 Q150 ${85 + h * 1.5} 12 85 Z`;
  $('opening').setAttribute('d', d);
  $('rim').setAttribute('d', d);
}
drawEye(0);

function beep(freq = 880) {
  if (ready()) tone({ freq, dur: 0.12, type: 'triangle', gain: 0.5 });
  $('top').classList.add('flash');
  setTimeout(() => $('top').classList.remove('flash'), 180);
}

function tick(now) {
  tickId = requestAnimationFrame(tick);
  let s;
  try {
    s = tracker.read(video, now);
  } catch (e) {
    return fail(e);
  }
  if (s) {
    last = s;
    const events = step(det, s);
    if (run) {
      run.samples.push({ ...s, phase: run.phase });
      for (const e of events) run.events.push({ ...e, phase: run.phase });
    }
    blinkCount += events.filter((e) => e.type === 'blink').length;
    if (!s.face) seenSince = null;
    else if (seenSince === null) seenSince = s.t;
    if (!$('p-ready').hidden) {
      const ok = s.face && s.t - seenSince > 0.8;
      $('b-go').disabled = !ok;
      $('ready-text').textContent = ok ? 'Je te vois' : 'Je cherche ton visage…';
    }
    $('live').textContent = !s.face ? 'Visage non visible' : det.away ? 'Tu regardes ailleurs' : run ? '' : `Clignements vus : ${blinkCount}`;
  }
  const base = det.base ?? 0;
  const goal = last?.face ? Math.max(0, Math.min(1, (last.blink - base * 0.6) / 0.45)) : 1;
  lid += (goal - lid) * 0.6;
  drawEye(lid);
}

function halt() {
  cancelAnimationFrame(tickId);
  tracker.stop(video);
  runId++;
  run = null;
  $('target').hidden = true;
}

function fail(e) {
  halt();
  show('p-start');
  $('b-cam').disabled = false;
  $('b-cam').textContent = 'Réessayer';
  const denied = e?.name === 'NotAllowedError';
  $('live').textContent = denied ? 'Caméra refusée. Autorise-la pour ce site puis réessaie.' : `Ça n'a pas démarré : ${e?.message || e}`;
}

async function open() {
  unlock();
  $('b-cam').disabled = true;
  $('b-cam').textContent = 'Chargement…';
  $('live').textContent = 'Premier chargement : environ 13 Mo';
  try {
    await tracker.start(video);
  } catch (e) {
    return fail(e);
  }
  if (document.hidden) return fail(new Error('page mise en arrière-plan'));
  det = createDetector();
  last = null;
  seenSince = null;
  blinkCount = 0;
  $('b-cam').disabled = false;
  show('p-ready');
  cancelAnimationFrame(tickId);
  tickId = requestAnimationFrame(tick);
}

function order(n, text, low = false) {
  $('step-n').textContent = `Étape ${n} sur 4`;
  $('step-text').textContent = text;
  $('p-step').classList.toggle('low', low);
  bar(0);
  show('p-step');
}
const bar = (k) => ($('bar').firstElementChild.style.transform = `scaleX(${k})`);

function ask() {
  show('p-ask');
  return new Promise((done) => {
    [...$('ask').children].forEach((b, i) => (b.onclick = () => done(i)));
  });
}

function tapTargets(total, alive) {
  const el = $('target');
  return new Promise((done) => {
    let n = 0;
    const place = () => {
      // La zone évite la consigne en haut et les bords.
      el.style.left = 14 + Math.random() * 72 + '%';
      el.style.top = 42 + Math.random() * 42 + '%';
    };
    place();
    el.hidden = false;
    el.onpointerdown = (e) => {
      e.preventDefault();
      if (!alive()) return;
      bar(++n / total);
      if (ready()) tone({ freq: 500 + n * 30, dur: 0.06, gain: 0.25 });
      if (n >= total) {
        el.hidden = true;
        done();
      } else place();
    };
  });
}

async function test() {
  unlock();
  const id = ++runId;
  const alive = () => id === runId;
  const data = { samples: [], events: [], phase: null };
  const record = (phase) => {
    data.phase = phase;
    run = phase ? data : null;
  };
  const blinksIn = (phase) => data.events.filter((e) => e.phase === phase && e.type === 'blink');
  const r = { fps: 0, turns: { hits: 0, total: P.turns } };
  if (last?.face) setFront(det, last.yaw);

  order(1, 'Regarde l\'œil en haut. Ne cligne pas.');
  await wait(2.5);
  if (!alive()) return;
  if (last?.face) setFront(det, last.yaw);
  beep(660);
  record('open');
  for (let k = 0; k <= 40 && alive(); k++) {
    bar(k / 40);
    await wait(P.open / 40);
  }
  if (!alive()) return;
  record(null);
  beep(440);
  r.open = { seen: blinksIn('open').length, real: await ask() };
  if (!alive()) return;

  order(2, 'Cligne une fois à chaque bip');
  await wait(2.5);
  if (!alive()) return;
  record('beeps');
  const beeps = [];
  for (let k = 0; k < P.blinks; k++) {
    beeps.push(clock());
    beep();
    bar((k + 1) / P.blinks);
    await wait(P.blinkGap[0] + Math.random() * (P.blinkGap[1] - P.blinkGap[0]));
    if (!alive()) return;
  }
  record(null);
  const match = matchBeeps(beeps, blinksIn('beeps').map((e) => e.t), P.hitWindow);
  r.beeps = { hits: match.hits, total: P.blinks, extra: match.extra };

  order(3, 'Touche les ronds sans cligner', true);
  await wait(1.8);
  if (!alive()) return;
  record('down');
  await tapTargets(P.taps, alive);
  if (!alive()) return;
  record(null);
  r.down = { seen: blinksIn('down').length, real: await ask() };
  if (!alive()) return;

  order(4, 'Regarde l\'œil en haut');
  await wait(2);
  if (!alive()) return;
  if (last?.face) setFront(det, last.yaw);
  record('turns');
  for (let k = 0; k < P.turns; k++) {
    const from = clock();
    $('step-text').textContent = k % 2 ? 'Tourne la tête à droite' : 'Tourne la tête à gauche';
    beep(990);
    await wait(P.turnTime);
    if (!alive()) return;
    if (data.events.some((e) => e.type === 'away' && e.t >= from)) r.turns.hits++;
    $('step-text').textContent = 'Reviens face à l\'écran';
    beep(550);
    bar((k + 1) / P.turns);
    await wait(P.turnTime);
    if (!alive()) return;
  }
  record(null);

  // Cadence réelle : temps entre deux analyses, hors pauses entre les étapes.
  const gaps = [];
  data.samples.forEach((s, i) => {
    const p = data.samples[i - 1];
    if (p && p.phase === s.phase) gaps.push(s.t - p.t);
  });
  r.fps = gaps.length ? gaps.length / gaps.reduce((a, b) => a + b, 0) : 0;
  finish(r, match, data, beeps);
}

function finish(r, match, data, beeps) {
  const { lines, verdict } = judge(r);
  $('end-title').textContent = verdict.title;
  $('end-text').textContent = verdict.text;
  $('end-lines').replaceChildren(
    ...lines.map((l) => {
      const li = document.createElement('li');
      li.className = 'n' + l.note;
      const b = document.createElement('b');
      const em = document.createElement('em');
      b.textContent = l.value;
      em.textContent = ['Faible', 'Moyen', 'Bon'][l.note];
      li.append(l.label, b, em);
      return li;
    }),
  );
  const round = (v) => Math.round(v * 100) / 100;
  const phases = {};
  for (const name of ['open', 'beeps', 'down', 'turns']) {
    const s = data.samples.filter((x) => x.phase === name);
    const t0 = s[0]?.t ?? 0;
    phases[name] = {
      sec: round((s.at(-1)?.t ?? 0) - t0),
      images: s.length,
      perdues: s.filter((x) => !x.face).length,
      yaw: s.length ? [Math.round(Math.min(...s.map((x) => x.yaw))), Math.round(Math.max(...s.map((x) => x.yaw)))] : [],
      ev: data.events.filter((e) => e.phase === name).map((e) => [e.type, round(e.t - t0), ...(e.type === 'blink' ? [round(e.dur), round(e.base), round(e.peak)] : [])]),
      trace: name === 'turns' ? undefined : packTrace(s),
    };
    if (name === 'beeps') phases[name].bips = beeps.map((b) => round(b - t0));
  }
  $('raw').value = JSON.stringify({
    test: 'ne-cligne-pas', build: BUILD, verdict: verdict.key, r: { ...r, fps: round(r.fps) }, delais: match.delays.map(round),
    moteur: tracker.info, ecran: [innerWidth, innerHeight, devicePixelRatio], ua: navigator.userAgent, reglages: DETECT, phases,
  });
  $('raw').hidden = true;
  $('b-copy').textContent = 'Copier le résultat pour Claude';
  show('p-end');
}

$('b-cam').onclick = open;
$('b-go').onclick = test;
$('b-again').onclick = () => {
  blinkCount = 0;
  show('p-ready');
};
$('b-copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('raw').value);
    $('b-copy').textContent = 'Copié, colle-le dans la conversation';
  } catch {
    $('raw').hidden = false;
    $('raw').focus();
    $('raw').select();
    $('b-copy').textContent = 'Copie le texte ci-dessous';
  }
};
// La caméra ne reste jamais allumée en arrière-plan. Un résultat déjà affiché est conservé.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || !video.srcObject) return;
  const done = !$('p-end').hidden;
  halt();
  if (done) {
    $('b-again').onclick = open;
    return;
  }
  show('p-start');
  $('b-cam').disabled = false;
  $('b-cam').textContent = 'Activer la caméra';
  $('live').textContent = 'Caméra coupée, relance le test.';
});
