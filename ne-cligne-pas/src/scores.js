// Scores gardés sur le téléphone et liens de défi. Les calculs sont purs, le stockage est à part.
const KEY = 'necligne.scores.v2'; // v2 : règles avec chrono, les anciens scores ne sont pas comparables
const NAME = 'necligne.nom';
const MAX = 10;

export const cleanName = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 12);
export const format = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u202f');

// Ajoute un score et renvoie { list, place } (place de 1 à 10, ou 0 si hors classement).
export function insert(list, entry) {
  const next = [...list, entry].sort((a, b) => b.score - a.score).slice(0, MAX);
  return { list: next, place: next.indexOf(entry) + 1 };
}

// Lien de défi : ?defi=4230&par=Thomas. Renvoie null si le lien n'en contient pas un valable.
export function readChallenge(search) {
  const q = new URLSearchParams(search);
  const score = Number(q.get('defi'));
  if (!Number.isInteger(score) || score < 1 || score > 999999) return null;
  return { score, name: cleanName(q.get('par')) };
}
export function challengeLink(href, score, name) {
  const u = new URL(href);
  u.search = '';
  u.hash = '';
  u.searchParams.set('defi', score);
  if (cleanName(name)) u.searchParams.set('par', cleanName(name));
  return u.href;
}

export function load() {
  try {
    const l = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(l) ? l.filter((e) => Number.isFinite(e?.score)) : [];
  } catch {
    return [];
  }
}
export function save(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* sans conséquence */ }
}
export function myName(value) {
  try {
    if (value !== undefined) localStorage.setItem(NAME, cleanName(value));
    return localStorage.getItem(NAME) || '';
  } catch {
    return '';
  }
}
