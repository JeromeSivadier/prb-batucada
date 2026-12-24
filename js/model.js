// Modèle de données d'un morceau et compilation en événements sonores.
//
// Song {
//   id, name, style, tempo: { default, min, max }, subdivision: 4 (binaire) | 3 (ternaire),
//   beatsPerBar: 4, origin: 'drive' | 'scan' | 'perso', status: 'valide' | 'a-verifier',
//   sources: [{ title, driveId }], notes,
//   parts: [Part],
//   order: [partId]          // déroulement de référence (fiche de déroulement), facultatif
// }
// Part {
//   id, kind: 'intro' | 'tourne' | 'break' | 'arret' | 'fin' | 'conversation',
//   name, sign: { text, drawing? (svg path), photo? (id de blob) },
//   partial: bool            // break joué par certains pupitres seulement : les autres gardent la tourne
//   feel: { inst, bars, time, gain }, // jeu relevé (placement et accents), voir feelOf
//   dyn: [{ from, gain }],   // nuances écrites, par paliers (temps de départ, force), voir dynAt
//   voices: [Voice], notes, confidence: 'sure' | 'approx'
// }
// Voice {
//   id, inst (id d'instrument ou de groupe), label (texte de la partition, facultatif), level: 'base' | 'avance' | undefined,
//   words: ['Luz'],          // voix seulement : mots criés, un par « v » de la grille, dans l'ordre
//   slot,                    // les voix de même slot sont des alternatives (niveaux)
//   pattern: "s.s. x..o .ss. xs.o | ...",  // un mot par temps, un caractère par frappe
//   seq: [{ label, pattern, times }]       // ou un enchaînement de phrases (ex. Nago tamborims)
// }
//
// Grille : chaque temps est un mot. Ses caractères se répartissent uniformément sur le temps,
// donc "...." = 4 doubles croches, "..." = triolet, "oooooooo" = triples croches.
// "-" = temps vide. "|" = barre de mesure (purement visuel).

import { instrument, wordsOf } from './instruments.js';
import { rendering } from './rendering.js';

export const KINDS = {
  intro: 'Intro',
  tourne: 'Tourne',
  break: 'Break',
  arret: 'Arrêt',
  conversation: 'Questions-réponses',
  fin: 'Break de fin',
};

export function parseBeats(pattern = '') {
  return pattern
    .replace(/\|/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map(tok => (tok === '-' ? '....' : tok).split(''));
}

export const beatsToPattern = (beats, perBar = 4) =>
  beats.map((b, i) => b.join('') + ((i + 1) % perBar === 0 && i + 1 < beats.length ? ' |' : '')).join(' ');

// Break « grave / aigu » (poum / tchac) : une seule grille à l'écran, deux lignes dans la partition.
// Dans la grille commune : s = grave, x = aigu, 2 = les deux ensemble.
export function splitDuo(pattern) {
  const keep = (a, st) => pattern.replace(/[^|\s]/g, c => (c === a || c === '2' ? st : '.'));
  return { graves: keep('s', 's'), aigus: keep('x', 'x') };
}
// Lignes « Graves » et « Aigus » d'une partie, si elles peuvent se lire comme une seule grille.
export function duoOf(part) {
  const [g, ...g2] = part.voices.filter(v => v.inst === 'graves'), [a, ...a2] = part.voices.filter(v => v.inst === 'aigus');
  if (!g || !a || g2.length || a2.length || g.seq || a.seq || /[^s.|\s-]/.test(g.pattern) || /[^x.|\s-]/.test(a.pattern)) return null;
  const G = parseBeats(g.pattern), A = parseBeats(a.pattern);
  return G.length === A.length && G.every((b, i) => b.length === A[i].length) ? { g, a } : null;
}
export function mergeDuo({ g, a }, perBar = 4) {
  const A = parseBeats(a.pattern);
  return beatsToPattern(parseBeats(g.pattern).map((b, i) => b.map((c, k) => (c === 's' ? (A[i][k] === 'x' ? '2' : 's') : A[i][k] === 'x' ? 'x' : '.'))), perBar);
}

// Nom affiché de chaque ligne d'une partie : celui de l'instrument dans les Réglages (ou Graves, Aigus, Tous),
// quel que soit le libellé écrit sur la partition (gardé dans v.label à titre d'information).
// Deux lignes différentes du même instrument sont numérotées ; les variantes base / avancé partagent leur numéro.
export function voiceNames(part) {
  const slots = {};
  for (const v of part.voices) {
    const l = (slots[v.inst] ||= []), k = v.slot || v.id;
    if (!l.includes(k)) l.push(k);
  }
  return new Map(part.voices.map(v => {
    if (v.inst === 'voix') return [v.id, `Voix « ${wordsOf(v).join(', ')} »`];
    const l = slots[v.inst], name = instrument(v.inst).name;
    return [v.id, l.length > 1 ? `${name.replace(/\s*\(.*\)/, '')} ${l.indexOf(v.slot || v.id) + 1}` : name];
  }));
}

// Jeu d'une partie, relevé sur un enregistrement : part.feel = { inst, bars, time, gain }.
// Pour chaque case d'une mesure (4 cases par temps) : décalage en fraction de temps et force. `bars` = mesures concernées.
function feelOf(feel, inst, beat, i, k, perBar) {
  if (rendering.exact || !feel || feel.inst !== inst || k !== 4 || beat >= feel.bars * perBar) return {};
  const c = (beat % perBar) * 4 + i;
  return { dt: feel.time?.[c] || 0, gain: feel.gain?.[c] ?? 1 };
}

// Nuances écrites (crescendo, piano, forte) : part.dyn = [{ from, gain }], la force change à partir du temps `from`.
// Elles font partie de la partition : la grille exacte les garde.
const dynAt = (dyn, beat) => (dyn || []).reduce((g, d) => (beat >= d.from ? d.gain : g), 1);

export function voiceBeats(v) {
  if (v.seq?.length) {
    return v.seq.flatMap(ph => {
      const b = parseBeats(ph.pattern);
      return Array.from({ length: ph.times || 1 }, () => b).flat();
    });
  }
  return parseBeats(v.pattern);
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const lcm = (a, b) => (a && b ? (a * b) / gcd(a, b) : a || b);

// Longueur d'une partie en temps. Une tourne boucle chaque voix sur le PPCM des longueurs.
export function partLength(part, voices = part.voices) {
  const lens = voices.map(v => voiceBeats(v).length).filter(Boolean);
  if (!lens.length) return 4;
  if (part.kind === 'tourne') {
    const l = lens.reduce(lcm, 1);
    return l <= 96 ? l : Math.max(...lens);
  }
  return Math.max(...lens);
}

// Choisit les voix à jouer pour un niveau donné.
export function selectVoices(part, level = 'base') {
  const bySlot = new Map();
  for (const v of part.voices) {
    const k = v.slot || v.id;
    if (!bySlot.has(k)) bySlot.set(k, []);
    bySlot.get(k).push(v);
  }
  const out = [];
  for (const list of bySlot.values()) {
    const exact = list.filter(v => v.level === level);
    out.push(...(exact.length ? exact : list.filter(v => !v.level).length ? list.filter(v => !v.level) : [list[0]]));
  }
  return out;
}

export const findPart = (song, id) => song.parts.find(p => p.id === id);
export const tourneOf = song => song.parts.find(p => p.kind === 'tourne' && p.voices.length) || song.parts.find(p => p.kind === 'tourne');

// Ternaire : sans relief, un flot continu de croches régulières s'entend « deux par deux ».
// On appuie donc la première croche de chaque temps, on allège les deux autres,
// et on raccourcit la résonance des surdos pour qu'elle ne couvre pas la croche suivante.
const TERNARY_GAIN = {
  caixa: [1.2, 0.35, 0.55],
  chocalho: [1.2, 0.35, 0.55],
  timba: [1.15, 0.6, 0.75],
  tamborim: [1.1, 0.8, 0.85],
};
function ternaryFeel(inst, i, k) {
  if (k % 3) return {};
  const pos = Math.floor((i * 3) / k);
  if (inst.startsWith('surdo')) return { gain: pos === 0 ? 1.1 : 0.8, ring: 0.35 };
  const g = TERNARY_GAIN[inst];
  return g ? { gain: g[pos] } : {};
}

// Force d'une frappe écrite, de 0 (fantôme) à 1 (accent).
export function velocity(st) {
  if (st === 'g') return 0.3;
  if (/[SOX]/.test(st)) return 1;
  return 0.75;
}
// Force réellement jouée dans une case (jeu relevé et relief ternaire compris) : la grille s'en sert pour dessiner.
export function forceAt(song, part, inst, beat, i, k, st) {
  const { gain = 1 } = { ...feelOf(part.feel, inst, beat, i, k, song.beatsPerBar || 4), ...(song.subdivision === 3 ? ternaryFeel(inst, i, k) : {}) };
  return velocity(st) * gain * dynAt(part.dyn, beat);
}

// Compile une partie en événements { t (en temps depuis le début du segment), inst, stroke, voice }.
// opts: { level, repeats, loop (boucler les voix courtes), range: [debut, fin] en temps, song, covered }
export function compilePart(song, part, opts = {}) {
  const level = opts.level || 'base';
  const voices = selectVoices(part, level);
  const base = partLength(part, voices);
  const repeats = opts.repeats || 1;
  let length = base * repeats;
  let [from, to] = opts.range || [0, length];
  to = Math.min(to, length);
  const loopVoices = part.kind === 'tourne' || opts.loop;
  const events = [];

  const push = (v, beats, startBeat, loop, dyn = part.dyn) => {
    const n = beats.length;
    if (!n) return;
    // Ligne de voix : chaque cri prend le mot suivant de la liste.
    const words = v.inst === 'voix' && wordsOf(v);
    let k0 = 0;
    const said = words && beats.map(b => b.map(st => (st === 'v' ? words[k0++ % words.length] : null)));
    for (let t = from; t < to; t++) {
      const idx = t - startBeat;
      if (idx < 0) continue;
      if (!loop && idx >= n) break;
      const beat = beats[idx % n];
      const k = beat.length;
      beat.forEach((st, i) => {
        if (st === '.' || st === '-') return;
        const tern = song?.subdivision === 3 ? ternaryFeel(v.inst, i, k) : {};
        const { dt = 0, gain = 1 } = { ...feelOf(part.feel, v.inst, idx, i, k, song?.beatsPerBar || 4), ...tern };
        events.push({ t: t - from + i / k + dt, inst: v.inst, stroke: st, voice: v.id, ...tern, gain: gain * dynAt(dyn, idx % base), ...(said ? { word: said[idx % n][i] } : {}) });
      });
    }
  };

  for (const v of voices) push(v, voiceBeats(v), 0, loopVoices);

  // Break partiel : les pupitres non concernés continuent la tourne.
  if (part.partial && song) {
    const tourne = tourneOf(song);
    if (tourne && tourne !== part) {
      const covered = new Set(voices.map(v => v.inst));
      for (const v of selectVoices(tourne, level)) {
        if (!covered.has(v.inst)) push({ ...v, id: v.id + '@tourne' }, voiceBeats(v), 0, true, null);
      }
    }
  }
  events.sort((a, b) => a.t - b.t);
  return { length: to - from, events, voices };
}

// Plan du morceau complet : intro, tourne, breaks séparés par la tourne, fin.
export function fullSongPlan(song, { tours = 2, shuffle = false } = {}) {
  const P = k => song.parts.filter(p => p.kind === k && p.voices.length);
  const intro = P('intro')[0];
  const tourne = tourneOf(song);
  const fin = P('fin')[0];
  let breaks = song.order?.length
    ? song.order.map(id => findPart(song, id)).filter(p => p && ['break', 'arret', 'conversation'].includes(p.kind))
    : song.parts.filter(p => ['break', 'conversation'].includes(p.kind));
  breaks = breaks.filter(p => p.voices.length);
  if (shuffle) breaks = [...breaks].sort(() => Math.random() - 0.5);
  const plan = [];
  if (intro) plan.push({ part: intro.id, repeats: 1 });
  if (tourne) plan.push({ part: tourne.id, repeats: tours });
  for (const b of breaks) {
    plan.push({ part: b.id, repeats: 1 });
    if (tourne) plan.push({ part: tourne.id, repeats: tours });
  }
  if (fin) plan.push({ part: fin.id, repeats: 1 });
  return plan;
}

export function songStats(song) {
  const insts = new Set();
  song.parts.forEach(p => p.voices.forEach(v => insts.add(v.inst)));
  return {
    parts: song.parts.length,
    breaks: song.parts.filter(p => ['break', 'arret', 'conversation'].includes(p.kind)).length,
    insts: [...insts],
    approx: song.parts.some(p => p.confidence === 'approx'),
  };
}

export const uid = (p = 'id') => p + '-' + Math.random().toString(36).slice(2, 9);

export function validateSong(s) {
  const errs = [];
  if (!s.name) errs.push('Nom manquant');
  if (![3, 4].includes(s.subdivision)) errs.push('Subdivision 3 ou 4 attendue');
  if (!s.parts?.length) errs.push('Aucune partie');
  s.parts?.forEach(p => p.voices.forEach(v => {
    const beats = voiceBeats(v);
    if (!beats.length) errs.push(`${p.name} / ${instrument(v.inst).name} : grille vide`);
    beats.forEach((b, i) => b.forEach(c => { if (!/[.sSoOxXbfghlv]/.test(c)) errs.push(`${p.name} / ${instrument(v.inst).name} temps ${i + 1} : symbole « ${c} » inconnu`); }));
  }));
  return errs;
}
