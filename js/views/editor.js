// Éditeur de partitions : toutes les lignes d'une partie, une ligne ouverte à la fois en grandes cases.
// On choisit une frappe dans la palette, puis on touche ou on glisse sur les cases.
// Tout est enregistré au fur et à mesure, avec annuler / rétablir.

import { state, getSong, saveSong, me } from '../state.js';
import { engine, audioCtx, preview, instrumentVolume } from '../audio.js';
import { parseBeats, beatsToPattern, voiceBeats, voiceNames, compilePart, partLength, tourneOf, KINDS, uid, duoOf, mergeDuo, splitDuo } from '../model.js';
import { INSTRUMENTS, GROUPS, instrument, CYCLES, STROKES, GLYPH, DUO, concerns, wordsOf } from '../instruments.js';
import { esc, ICONS, toast, dialog, $, $$ } from '../ui.js';
import { openAudioImport } from './audio-import.js';

let ed = null;       // { song, partId, voiceId, phrase, brush, cur, undo, redo, clip, menu, solo }
let saveTimer = 0;
let raf = 0;

const part = () => ed.song.parts.find(p => p.id === ed.partId);
const voice = () => (ed.voiceId === 'duo' ? duoVoice() : part()?.voices.find(v => v.id === ed.voiceId));

// Break « poum / tchac » : les lignes Graves et Aigus se modifient comme une seule grille. Cette ligne
// n'existe pas dans la partition ; écrire dedans répartit les frappes entre les deux vraies lignes.
const duo = () => (part() && !ed.split ? duoOf(part()) : null);
function duoVoice() {
  if (!duo()) return undefined;
  return {
    id: 'duo', inst: 'duo', label: 'Graves et aigus',
    get pattern() { return mergeDuo(duo(), perBar()); },
    set pattern(p) { const { g, a } = duo(), s = splitDuo(p); g.pattern = s.graves; a.pattern = s.aigus; },
  };
}
// Lignes affichées : les vraies, ou la grille commune à la place des deux siennes.
function shownVoices() {
  const d = duo();
  return d ? part().voices.filter(v => v !== d.a).map(v => (v === d.g ? duoVoice() : v)) : part().voices;
}
const labelOf = (inst, st) => (inst === 'duo' ? DUO[st]?.[1] : STROKES[st]?.label);
const playStroke = (inst, st) => { if (inst !== 'duo') { preview(inst, st, inst === 'voix' ? wordsOf(voice())[0] : undefined); return; } if (st !== 'x') preview('graves', 's'); if (st !== 's') preview('aigus', 'x'); };
const sub = () => ed.song.subdivision || 4;
const perBar = () => ed.song.beatsPerBar || 4;
const emptyBeat = () => Array(sub()).fill('.');
const emptyPattern = beats => beatsToPattern(Array.from({ length: beats }, emptyBeat), perBar());

// Une ligne est soit une grille, soit un enchaînement de phrases : on édite toujours une seule grille à la fois.
const track = v => (v.seq?.length ? v.seq[Math.min(ed.phrase, v.seq.length - 1)] : v);
const beatsOf = v => parseBeats(track(v).pattern);
const setBeats = (v, beats) => { track(v).pattern = beatsToPattern(beats, perBar()); };

// --- historique et enregistrement ---------------------------------------------------------------

function snap() {
  ed.undo.push(JSON.stringify(ed.song));
  if (ed.undo.length > 100) ed.undo.shift();
  ed.redo = [];
}
function change(fn) { snap(); fn(); save(); }

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 300);
}
async function flush() {
  if (!saveTimer || !ed) return;
  clearTimeout(saveTimer);
  saveTimer = 0;
  await saveSong(structuredClone(ed.song));
  const s = $('#edSaved');
  if (s) s.textContent = 'Enregistré';
}
function travel(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(ed.song));
  ed.song = JSON.parse(from.pop());
  if (!part()) ed.partId = ed.song.parts[0]?.id;
  if (!voice()) ed.voiceId = duo() ? 'duo' : part()?.voices[0]?.id;
  save();
  draw();
}

// --- ouverture ----------------------------------------------------------------------------------

export function open(songId, partId) {
  const song = getSong(songId);
  if (!song) { ed = null; return; }
  if (ed?.song.id !== songId) ed = { song: structuredClone(song), undo: [], redo: [], phrase: 0, brush: null, cur: null, menu: null, solo: false, clip: ed?.clip || null };
  if (!ed.song.parts.length) ed.song.parts.push(newPart('tourne', 'Tourne'));
  const p = ed.song.parts.find(x => x.id === partId) || part() || tourneOf(ed.song) || ed.song.parts[0];
  selectPart(p.id);
}
export async function close() {
  stop();
  await flush();
  ed = null;
}
function selectPart(id) {
  ed.partId = id;
  ed.menu = null;
  ed.split = false;
  if (duo()) { selectVoice('duo'); return; }
  selectVoice(part().voices.some(v => v.id === ed.voiceId) ? ed.voiceId : (part().voices.find(v => concerns(v.inst, me().inst) && v.level !== (me().level === 'avance' ? 'base' : 'avance')) || part().voices[0])?.id);
}
function selectVoice(id) {
  if (ed.voiceId !== id) { ed.phrase = 0; ed.menu = null; }
  ed.voiceId = id;
  ed.cur = null;
  const pal = voice() ? palette(voice()) : [];
  if (!pal.includes(ed.brush)) ed.brush = pal[0] || null;
}

const newPart = (kind, name) => ({ id: uid('p'), kind, name, voices: [] });

function newVoice(inst, beats = 8) {
  return { id: uid('v'), inst, pattern: emptyPattern(beats) };
}

// Frappes proposées : celles de l'instrument, plus celles déjà écrites sur la ligne.
function palette(v) {
  if (v.inst === 'duo') return ['s', 'x', '2'];
  const base = (CYCLES[instrument(v.inst).family] || CYCLES.group).filter(s => s !== '.');
  const used = new Set(voiceBeats(v).flat().filter(s => s !== '.' && s !== '-'));
  return [...new Set([...base, ...used])];
}

// Création d'un morceau vide, depuis l'accueil ou l'écran Scanner.
export function newSongDialog(go) {
  const picks = ['surdo-marc', 'surdo-contra', 'surdo-centre', 'caixa', 'repique', 'tamborim', 'agogo', 'chocalho', 'timba'];
  dialog(`<h2>Nouveau morceau</h2>
    <label class="field">Nom<input type="text" id="nsName" placeholder="ex. Baião"></label>
    <div class="grid2" style="margin-top:10px">
      <label class="field">Rythme<select id="nsSub"><option value="4">Binaire (4 par temps)</option><option value="3">Ternaire (3 par temps)</option></select></label>
      <label class="field">Tempo<input type="number" id="nsTempo" min="40" max="220" value="110"></label>
    </div>
    <p class="field-t">Instruments de la tourne</p>
    <div class="ed-picks">${picks.map(i => `<label><input type="checkbox" value="${i}" ${['surdo-marc', 'caixa'].includes(i) ? 'checked' : ''}><span>${esc(instrument(i).name)}</span></label>`).join('')}</div>
    <div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn ghost" id="nsNo">Annuler</button><button class="btn red" id="nsOk">Créer</button></div>`, d => {
    d.querySelector('#nsNo').onclick = () => d.close();
    d.querySelector('#nsOk').onclick = async () => {
      const s = +d.querySelector('#nsSub').value;
      const blank = Array(8).fill('.'.repeat(s));
      const song = {
        id: uid('perso'), name: d.querySelector('#nsName').value.trim() || 'Nouveau morceau', style: '', subdivision: s, beatsPerBar: 4,
        tempo: { default: Math.max(40, Math.min(220, +d.querySelector('#nsTempo').value || 110)), min: 40, max: 220 },
        origin: 'perso', status: 'valide', createdAt: Date.now(),
        parts: [{ id: uid('p'), kind: 'tourne', name: 'Tourne', voices: [...d.querySelectorAll('.ed-picks input:checked')].map(c => ({ id: uid('v'), inst: c.value, pattern: beatsToPattern(blank.map(b => b.split(''))) })) }],
      };
      await saveSong(song);
      d.close();
      go(`editeur--${song.id}`);
    };
  });
}

// --- affichage ----------------------------------------------------------------------------------

export function editorView() {
  if (!ed) return '<div class="wrap empty">Morceau introuvable.</div>';
  return `<div class="ed" id="ed">${inner()}</div>`;
}
function draw() {
  const root = $('#ed');
  if (!root) return;
  const x = $('.ed-parts', root)?.scrollLeft || 0;
  root.innerHTML = inner();
  const parts = $('.ed-parts', root);
  if (parts) parts.scrollLeft = x;
}

function inner() {
  const s = ed.song, p = part(), v = voice();
  return `
  <div class="ed-top"><div class="wrap">
    <button class="btn ghost sm" data-act="go" data-to="morceau--${s.id}" aria-label="Retour au morceau">←<span class="ed-name">${esc(s.name)}</span></button>
    <span class="small muted" id="edSaved" role="status"></span>
    <span class="ed-tools">
      <button class="btn sm" data-act="ed-undo" ${ed.undo.length ? '' : 'disabled'} aria-label="Annuler">↶</button>
      <button class="btn sm" data-act="ed-redo" ${ed.redo.length ? '' : 'disabled'} aria-label="Rétablir">↷</button>
      <button class="btn sm" data-act="ed-song" aria-label="Tempo et infos du morceau">♩ ${s.tempo?.default || 120}</button>
      <button class="play ed-play" data-act="ed-play" id="edPlay" aria-label="${engine.playing ? 'Arrêt' : 'Lecture'}">${engine.playing ? ICONS.stop : ICONS.play}</button>
    </span>
  </div></div>
  <div class="wrap">
    <div class="ed-parts">${s.parts.map(q => `<button class="btn sm ${q.kind === 'tourne' ? '' : 'ghost'}" data-act="ed-part" data-id="${q.id}" aria-pressed="${q.id === p.id}">${esc(q.name)}</button>`).join('')}
    </div>
    <div class="row ed-new"><button class="btn sm red" data-act="ed-newpart" data-kind="break">+ Break</button><button class="btn sm" data-act="ed-duo">+ Break poum / tchac</button><button class="btn sm" data-act="ed-newpart" data-kind="">+ Autre partie</button></div>
    <div class="ed-parthead"><h2>${esc(KINDS[p.kind] || '')}${p.name !== KINDS[p.kind] ? ' · ' + esc(p.name) : ''}</h2>
      <button class="btn sm ghost" data-act="ed-partinfo">Infos de la partie</button></div>
    ${shownVoices().map(q => (q.id === v?.id ? openVoice(q) : closedVoice(q))).join('')}
    ${p.voices.length ? '' : '<p class="muted">Cette partie est vide. Ajoute un instrument, ou pars d’un enregistrement.</p>'}
    <div class="row ed-add"><button class="btn" data-act="ed-addvoice">+ Instrument</button>
      <button class="btn" data-act="ed-audio" data-new="1">${MIC} Nouvelle ligne depuis un audio</button></div>
  </div>
  ${v ? dock(v) : ''}`;
}

const MIC = '<svg class="ed-mic" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>';
const levelChip = v => (v.level ? `<span class="chip">${v.level === 'avance' ? 'avancé' : 'base'}</span>` : '');
const nameOf = v => esc(voiceNames(part()).get(v.id) || instrument(v.inst).name);

function closedVoice(v) {
  const beats = voiceBeats(v);
  return `<button class="ed-voice" data-act="ed-voice" data-id="${esc(v.id)}">
    <span class="ed-vname"><b>${nameOf(v)}</b>${levelChip(v)}</span>
    <span class="ed-mini" aria-hidden="true">${beats.slice(0, 16).map((b, i) => `<span class="${i % perBar() ? '' : 'bar1'}">${b.map(st => `<i>${GLYPH[st] || ''}</i>`).join('')}</span>`).join('')}</span>
    ${beats.length > 16 ? `<span class="small muted">${Math.ceil(beats.length / perBar())} mesures au total</span>` : ''}</button>`;
}

function openVoice(v) {
  const beats = beatsOf(v), n = perBar();
  const bars = [];
  for (let b = 0; b < beats.length; b += n) bars.push(beats.slice(b, b + n));
  const phrases = v.seq?.length ? `<div class="ed-phrases">${v.seq.map((ph, i) => `<button class="btn sm" data-act="ed-phrase" data-i="${i}" aria-pressed="${i === ed.phrase}">${esc(ph.label || 'Phrase ' + (i + 1))} ×${ph.times || 1}</button>`).join('')}
      <button class="btn sm ghost" data-act="ed-times" data-d="-1" aria-label="Une répétition de moins">−</button><button class="btn sm ghost" data-act="ed-times" data-d="1" aria-label="Une répétition de plus">+</button>
      <button class="btn sm ghost" data-act="ed-addphrase">+ Phrase</button><button class="btn sm ghost" data-act="ed-delphrase">Retirer la phrase</button></div>` : '';
  return `<section class="ed-voice open" aria-label="${nameOf(v)}">
    <div class="ed-vhead"><span class="ed-vname"><b>${nameOf(v)}</b>${levelChip(v)}</span>
      <span class="row"><button class="btn sm" data-act="ed-solo" aria-pressed="${ed.solo}">Écouter seul</button>
      <button class="btn sm" data-act="ed-audio">${MIC} Depuis un audio</button>
      <button class="btn sm ghost" data-act="ed-voiceinfo">Options</button></span></div>
    ${phrases}
    <div class="ed-bars">${bars.map((bar, bi) => `<div class="ed-bar">
      <div class="ed-barhead"><button data-act="ed-menu" data-bar="${bi}" aria-expanded="${ed.menu === bi}">Mesure ${bi + 1} ▾</button></div>
      ${ed.menu === bi ? `<div class="ed-menu">
        <button class="btn sm" data-act="ed-bar" data-op="copy" data-bar="${bi}">Copier</button>
        <button class="btn sm" data-act="ed-bar" data-op="paste" data-bar="${bi}" ${ed.clip ? '' : 'disabled'}>Coller</button>
        <button class="btn sm" data-act="ed-bar" data-op="dup" data-bar="${bi}">Dupliquer</button>
        <button class="btn sm" data-act="ed-bar" data-op="clear" data-bar="${bi}">Vider</button>
        <button class="btn sm" data-act="ed-bar" data-op="del" data-bar="${bi}" ${beats.length > n ? '' : 'disabled'}>Supprimer</button></div>` : ''}
      <div class="ed-beats">${bar.map((beat, k) => beatHTML(beat, bi * n + k)).join('')}</div></div>`).join('')}
    </div>
    <div class="row"><button class="btn sm ghost" data-act="ed-bar" data-op="add">+ Mesure</button></div>
  </section>`;
}

function beatHTML(beat, b) {
  return `<div class="ed-beat ${beat.length === sub() ? '' : 'odd'} ${ed.voiceId === 'duo' ? 'duo' : ''}" data-b="${b}">${beat.map((st, i) => cellHTML(st, b, i)).join('')}</div>`;
}
const cellHTML = (st, b, i) => `<button class="ed-c ${STROKES[st]?.accent ? 'acc' : ''} ${ed.cur && ed.cur.b === b && ed.cur.i === i ? 'cur' : ''}" data-b="${b}" data-i="${i}" data-st="${st}" id="e${b}_${i}" aria-label="Temps ${b + 1}, case ${i + 1} : ${esc((ed.voiceId === 'duo' ? DUO[st]?.[1] : STROKES[st]?.label) || 'Silence')}">${GLYPH[st] || ''}</button>`;

function dock(v) {
  const name = s => (labelOf(v.inst, s) || s).replace(/\s*\(.*\)/, '');
  return `<div class="ed-dock"><div class="wrap"><div class="ed-palette" role="group" aria-label="Frappe à poser">
    <button data-act="ed-brush" data-s="." aria-pressed="${ed.brush === '.'}"><b>⌫</b><span>Gomme</span></button>
    ${palette(v).map(s => `<button data-act="ed-brush" data-s="${s}" aria-pressed="${ed.brush === s}"><b class="${STROKES[s]?.accent ? 'acc' : ''}">${GLYPH[s]}</b><span>${esc(name(s))}</span></button>`).join('')}
    <button data-act="ed-brush" data-s="#" aria-pressed="${ed.brush === '#'}"><b>÷</b><span>Découper</span></button></div>
    ${ed.brush === '#' ? `<p class="small muted">Touche un temps pour changer son nombre de cases (3 = triolet, 4 = doubles, 6 ou 8 = roulement).</p>` : ''}</div></div>`;
}

// --- peinture des cases -------------------------------------------------------------------------

let paint = null; // frappe posée pendant le glissé

function put(b, i, st) {
  const v = voice(), beats = beatsOf(v);
  if (!beats[b] || beats[b][i] === undefined || beats[b][i] === st) return;
  beats[b][i] = st;
  setBeats(v, beats);
  const el = $(`#e${b}_${i}`);
  if (el) { el.textContent = GLYPH[st] || ''; el.dataset.st = st; el.classList.toggle('acc', !!STROKES[st]?.accent); }
  if (st !== '.' && !engine.playing) playStroke(v.inst, st);
  save();
}

export function onPointer(ev) {
  if (!ed) return;
  if (ev.type === 'pointerup' || ev.type === 'pointercancel') {
    if (paint !== null) { paint = null; const u = $('[data-act="ed-undo"]'); if (u) u.disabled = !ed.undo.length; const r = $('[data-act="ed-redo"]'); if (r) r.disabled = !ed.redo.length; }
    return;
  }
  const el = ev.type === 'pointerdown' ? ev.target.closest?.('.ed-c') : document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.ed-c');
  if (!el) return;
  const b = +el.dataset.b, i = +el.dataset.i;
  if (ev.type === 'pointerdown') {
    if (ev.button) return;
    audioCtx();
    el.releasePointerCapture?.(ev.pointerId);
    if (ed.brush === '#') { resize(b); return; }
    const now = beatsOf(voice())[b][i];
    snap();
    paint = now === ed.brush ? '.' : ed.brush;
    setCursor(b, i);
    put(b, i, paint);
  } else if (paint !== null) put(b, i, paint);
}

// Change le nombre de cases d'un temps, en gardant chaque frappe au plus près de sa place.
function resize(b) {
  const sizes = sub() === 3 ? [3, 6, 4, 2] : [4, 3, 6, 8];
  change(() => {
    const v = voice(), beats = beatsOf(v), old = beats[b];
    const n = sizes[(sizes.indexOf(old.length) + 1) % sizes.length];
    const next = Array(n).fill('.');
    old.forEach((st, i) => { if (st !== '.') next[Math.min(n - 1, Math.round((i / old.length) * n))] = st; });
    beats[b] = next;
    setBeats(v, beats);
  });
  draw();
}

function setCursor(b, i) {
  $$('.ed-c.cur').forEach(e => e.classList.remove('cur'));
  ed.cur = { b, i };
  $(`#e${b}_${i}`)?.classList.add('cur');
}

export function onKey(ev) {
  if (!ed || document.querySelector('dialog[open]') || /INPUT|SELECT|TEXTAREA/.test(ev.target.tagName)) return;
  const mod = ev.ctrlKey || ev.metaKey;
  const k = ev.key;
  const done = () => ev.preventDefault();
  if (mod && k.toLowerCase() === 'z') { done(); ev.shiftKey ? travel(ed.redo, ed.undo) : travel(ed.undo, ed.redo); return; }
  if (mod && k.toLowerCase() === 'y') { done(); travel(ed.redo, ed.undo); return; }
  if (ev.code === 'Space') { done(); toggle(); return; }
  if (!voice()) return;
  const beats = beatsOf(voice());
  if (mod && ed.cur && 'cv'.includes(k.toLowerCase())) { done(); barOp(k.toLowerCase() === 'c' ? 'copy' : 'paste', Math.floor(ed.cur.b / perBar())); return; }
  if (mod || ev.altKey) return;
  const step = d => {
    let { b, i } = ed.cur || { b: 0, i: d > 0 ? -1 : 0 };
    i += d;
    if (i < 0) { b = (b - 1 + beats.length) % beats.length; i = beats[b].length - 1; } else if (i >= beats[b].length) { b = (b + 1) % beats.length; i = 0; }
    setCursor(b, i);
  };
  if (k === 'ArrowRight') { done(); step(1); } else if (k === 'ArrowLeft') { done(); step(-1); }
  else if (k === 'ArrowDown' || k === 'ArrowUp') {
    const vs = shownVoices(), j = vs.findIndex(v => v.id === ed.voiceId) + (k === 'ArrowDown' ? 1 : -1);
    if (vs[j]) { done(); const c = ed.cur; selectVoice(vs[j].id); draw(); if (c && beatsOf(voice())[c.b]?.[c.i] !== undefined) setCursor(c.b, c.i); }
  } else if (ed.cur && (k === 'Delete' || k === 'Backspace' || k === '.')) { done(); snap(); put(ed.cur.b, ed.cur.i, '.'); step(k === 'Backspace' ? -1 : 1); }
  else if (ed.cur && k.length === 1 && palette(voice()).includes(k)) { done(); snap(); put(ed.cur.b, ed.cur.i, k); step(1); }
}

// --- lecture ------------------------------------------------------------------------------------

function mix() { engine.muted = new Set(ed.solo && voice() ? part().voices.filter(v => (ed.voiceId === 'duo' ? !['graves', 'aigus'].includes(v.inst) : v.id !== ed.voiceId)).map(v => v.id) : []); }

function toggle() { engine.playing ? stop() : start(); }
function start() {
  audioCtx();
  const off = [...new Set(part().voices.map(v => v.inst))].filter(i => instrumentVolume(i) < 0.05);
  if (off.length) toast(`Volume à zéro dans les Réglages : ${off.map(i => instrument(i).name).join(', ')}`);
  mix();
  engine.setTempo(ed.song.tempo?.default || 120);
  engine.metronome = false;
  engine.subdivision = sub();
  engine.onEnd = stop;
  // La grille est relue à chaque tour : les corrections s'entendent sans arrêter la lecture.
  engine.start({
    next() {
      const p = part(), v = voice();
      // la variante ouverte passe devant celles du même groupe (base / avancé)
      const alt = v ? p.voices.filter(x => x === v || !(v.slot && x.slot === v.slot)) : p.voices;
      const c = compilePart(ed.song, { ...p, voices: alt }, { level: v?.level || 'base', loop: true });
      return { key: p.id, label: p.name, part: p, length: Math.max(1, c.length), events: c.events };
    },
  });
  button();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
}
function stop() {
  if (engine.playing) engine.stop();
  cancelAnimationFrame(raf);
  $$('.ed-c.now').forEach(e => e.classList.remove('now'));
  button();
}
function button() {
  const b = $('#edPlay');
  if (b) { b.innerHTML = engine.playing ? ICONS.stop : ICONS.play; b.setAttribute('aria-label', engine.playing ? 'Arrêt' : 'Lecture'); }
}
let lit = null;
function frame() {
  if (!engine.playing || !ed) return;
  raf = requestAnimationFrame(frame);
  const pos = engine.position(), v = voice();
  if (!pos?.seg || !v) return;
  // temps joué -> temps de la grille affichée (une seule phrase est visible)
  const map = v.seq?.length ? v.seq.flatMap((ph, j) => Array.from({ length: ph.times || 1 }, () => parseBeats(ph.pattern).map((_, b) => [j, b])).flat()) : beatsOf(v).map((_, b) => [ed.phrase, b]);
  if (!map.length || pos.beat < 0) return;
  const [ph, b] = map[Math.floor(pos.beat) % map.length];
  const n = $(`.ed-beat[data-b="${b}"]`)?.children.length || 1;
  const el = !v.seq?.length || ph === ed.phrase ? $(`#e${b}_${Math.min(n - 1, Math.floor((pos.beat % 1) * n))}`) : null;
  if (el === lit) return;
  lit?.classList.remove('now');
  el?.classList.add('now');
  lit = el;
}

// --- mesures ------------------------------------------------------------------------------------

function barOp(op, bar) {
  const v = voice(), n = perBar(), beats = beatsOf(v), at = bar * n;
  if (op === 'copy') { ed.clip = beats.slice(at, at + n); ed.menu = null; toast(`Mesure ${bar + 1} copiée`); draw(); return; }
  if (op === 'paste' && !ed.clip) return;
  change(() => {
    if (op === 'paste') beats.splice(at, n, ...structuredClone(ed.clip));
    else if (op === 'dup') beats.splice(at + n, 0, ...structuredClone(beats.slice(at, at + n)));
    else if (op === 'clear') for (let b = at; b < Math.min(beats.length, at + n); b++) beats[b] = emptyBeat();
    else if (op === 'del') { if (beats.length > n) beats.splice(at, n); }
    else if (op === 'add') { const full = beats.length % n ? n - (beats.length % n) : n; for (let i = 0; i < full; i++) beats.push(emptyBeat()); }
    setBeats(v, beats);
  });
  ed.menu = null;
  draw();
}

// --- fenêtres -----------------------------------------------------------------------------------

const instOptions = sel => [...INSTRUMENTS, ...GROUPS].map(i => `<option value="${i.id}" ${sel === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('');
const kindOptions = sel => Object.entries(KINDS).map(([k, l]) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${l}</option>`).join('');
const okRow = (label = 'Valider') => `<div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn ghost" data-x="no">Annuler</button><button class="btn red" data-x="ok">${label}</button></div>`;

function form(html, onOk, extra) {
  dialog(html, d => {
    d.addEventListener('click', ev => {
      const x = ev.target.closest('[data-x]')?.dataset.x;
      if (!x) return;
      if (x === 'no') { d.close(); return; }
      const q = id => d.querySelector('#' + id);
      if (x === 'ok') { if (onOk(q) === false) return; } else extra?.[x]?.(q);
      d.close();
      draw();
    });
  });
}

function addVoiceDialog() {
  form(`<h2>Ajouter un instrument</h2><label class="field">Instrument<select id="avInst">${instOptions('caixa')}</select></label>
    <label class="field" style="margin-top:10px">Longueur<select id="avLen">${[1, 2, 4, 8].map(n => `<option value="${n}" ${n === Math.max(1, Math.min(8, barsOfPart())) ? 'selected' : ''}>${n} mesure${n > 1 ? 's' : ''}</option>`).join('')}</select></label>${okRow('Ajouter')}`, q => {
    change(() => { const v = newVoice(q('avInst').value, +q('avLen').value * perBar()); part().voices.push(v); selectVoice(v.id); });
  });
}
const barsOfPart = () => (part().voices.length ? Math.ceil(partLength(part()) / perBar()) : 2);

// Graves et aigus -> une ligne par pupitre (ceux de la tourne), la timba jouant les deux.
function spread() {
  const { g, a } = duo(), vs = part().voices;
  const used = new Set((tourneOf(ed.song)?.voices || []).map(v => v.inst));
  const keep = list => { const k = list.filter(i => used.has(i)); return k.length ? k : list; };
  const both = parseBeats(mergeDuo({ g, a }));
  const line = (inst, f) => ({ ...newVoice(inst), pattern: beatsToPattern(both.map(b => b.map(f)), perBar()) });
  const lines = [
    ...keep(['surdo-marc', 'surdo-contra', 'surdo-centre', 'surdo']).filter((i, _, l) => i !== 'surdo' || l.length === 1).map(i => line(i, c => ('s2'.includes(c) ? 's' : '.'))),
    ...keep(['caixa', 'repique', 'tamborim', 'chocalho']).map(i => line(i, c => ('x2'.includes(c) ? (i === 'chocalho' ? 'o' : 'x') : '.'))),
    ...(used.has('timba') || !used.size ? [line('timba', c => (c === '2' ? 's' : c))] : []),
  ];
  vs.splice(vs.indexOf(g), 1, ...lines);
  vs.splice(vs.indexOf(a), 1);
  selectVoice(lines[0].id);
}

function duoOptions() {
  form(`<h2>Graves et aigus</h2><p class="muted">Poum : surdos et basse de la timba. Tchac : les autres instruments. Chaque musicien voit cette grille comme sa partie.</p>
    <div class="row"><button class="btn sm" data-x="spread">Répartir en une ligne par instrument</button><button class="btn sm" data-x="split">Modifier les deux lignes séparément</button>
    <button class="btn sm" data-x="swap">Inverser grave et aigu</button></div>
    <div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn ghost" data-x="no">Fermer</button></div>`, () => {}, {
    spread: () => change(spread),
    split: () => { const { g } = duo(); ed.split = true; selectVoice(g.id); },
    swap: () => change(() => { const v = voice(); v.pattern = v.pattern.replace(/[sx]/g, c => (c === 's' ? 'x' : 's')); }),
  });
}

// Crée un break à deux sons, vide, rempli depuis un audio, ou depuis une photo de partition.
export function duoDialog() {
  const make = q => {
    const t = newPart('break', q('dName').value.trim() || freeName('break'));
    const sign = q('dSign').value.trim();
    if (sign) t.sign = { text: sign };
    const blank = emptyPattern(+q('dLen').value * perBar());
    t.voices = ['graves', 'aigus'].map(inst => ({ id: uid('v'), inst, pattern: blank }));
    change(() => { ed.song.parts.push(t); if (ed.song.order?.length) ed.song.order.push(t.id); selectPart(t.id); });
  };
  form(`<h2>Break poum / tchac</h2><p class="muted">Deux sons seulement. Poum : surdos et basse de la timba. Tchac : les aigus.</p>
    <label class="field">Nom<input type="text" id="dName" placeholder="${esc(freeName('break'))}"></label>
    <div class="grid2" style="margin-top:10px"><label class="field">Signe du mestre<input type="text" id="dSign"></label>
    <label class="field">Longueur (grille vide)<select id="dLen">${[1, 2, 4].map(n => `<option value="${n}" ${n === 2 ? 'selected' : ''}>${n} mesure${n > 1 ? 's' : ''}</option>`).join('')}</select></label></div>
    <div class="ed-start"><button class="btn red" data-x="sing">${MIC} Chanter ou importer un audio</button>
      <button class="btn" data-x="write">Écrire la grille</button><button class="btn" data-x="scan">Photographier une partition</button></div>
    <div class="row" style="margin-top:12px;justify-content:flex-end"><button class="btn ghost" data-x="no">Annuler</button></div>`, () => {}, {
    write: make,
    sing: q => { make(q); audioImport(false); },
    scan: q => { state.scan = null; state.scanFor = ed.song.id; state.scanDuo = { name: q('dName').value.trim() || freeName('break'), sign: q('dSign').value.trim() }; location.hash = 'scanner'; },
  });
}

function voiceDialog() {
  if (ed.voiceId === 'duo') { duoOptions(); return; }
  const v = voice(), vs = part().voices, i = vs.indexOf(v);
  const move = d => () => change(() => { vs.splice(i, 1); vs.splice(i + d, 0, v); });
  form(`<h2>${nameOf(v)}</h2>
    <label class="field">Instrument<select id="vInst">${instOptions(v.inst)}</select></label>
    ${v.label ? `<p class="small muted" style="margin:6px 0 0">Écrit sur la partition : « ${esc(v.label)} »</p>` : ''}
    ${v.inst === 'voix' ? `<label class="field" style="margin-top:10px">Mots criés, dans l’ordre, séparés par des virgules<input type="text" id="vWords" value="${esc(wordsOf(v).join(', '))}" placeholder="ex. Luz"></label><p class="small muted" style="margin:6px 0 0">Un « ! » dans la grille = un cri. Pour mettre vos vraies voix : Réglages, Sons des instruments, Voix.</p>` : ''}
    <label class="field" style="margin-top:10px">Niveau<select id="vLevel"><option value="">Tous les niveaux</option><option value="base" ${v.level === 'base' ? 'selected' : ''}>Base</option><option value="avance" ${v.level === 'avance' ? 'selected' : ''}>Avancé</option></select></label>
    <div class="row" style="margin-top:14px">
      <button class="btn sm" data-x="twin">Créer la version ${v.level === 'avance' ? 'de base' : 'avancée'}</button>
      <button class="btn sm" data-x="dup">Dupliquer</button>
      ${v.seq?.length ? '' : '<button class="btn sm" data-x="seq">Enchaîner plusieurs phrases</button>'}
      <button class="btn sm" data-x="up" ${i ? '' : 'disabled'}>Monter</button>
      <button class="btn sm" data-x="down" ${i < vs.length - 1 ? '' : 'disabled'}>Descendre</button>
      <button class="btn sm ghost" data-x="del">Supprimer la ligne</button></div>${okRow()}`, q => {
    change(() => {
      const inst = q('vInst').value;
      if (inst !== v.inst) { delete v.label; delete v.words; }
      const words = v.inst === 'voix' && inst === 'voix' && q('vWords').value.split(',').map(w => w.trim().slice(0, 30)).filter(Boolean);
      if (words) v.words = words.length ? words : ['Hé'];
      v.inst = inst;
      if (q('vLevel').value) v.level = q('vLevel').value; else { delete v.level; delete v.slot; }
      selectVoice(v.id);
    });
  }, {
    twin: () => change(() => {
      const other = v.level === 'avance' ? 'base' : 'avance';
      v.level ||= 'base';
      v.slot ||= v.id;
      const c = { ...structuredClone(v), id: uid('v'), level: other };
      delete c.label;
      vs.splice(i + 1, 0, c);
      selectVoice(c.id);
    }),
    dup: () => change(() => { const c = { ...structuredClone(v), id: uid('v') }; delete c.slot; delete c.level; vs.splice(i + 1, 0, c); selectVoice(c.id); }),
    seq: () => change(() => { v.seq = [{ label: 'Phrase 1', pattern: v.pattern, times: 1 }, { label: 'Phrase 2', pattern: v.pattern, times: 1 }]; delete v.pattern; ed.phrase = 1; }),
    up: move(-1), down: move(1),
    del: () => { change(() => { vs.splice(i, 1); selectVoice((vs[i] || vs[i - 1])?.id); }); toast('Ligne supprimée (↶ pour annuler)'); },
  });
}

// Type proposé pour « + Autre partie » : la première qui manque au morceau.
const missingKind = () => ['intro', 'fin', 'arret'].find(k => !ed.song.parts.some(p => p.kind === k)) || 'arret';

// Nom par défaut : « Break », puis « Break 2 », « Break 3 »…
function freeName(kind) {
  const names = new Set(ed.song.parts.map(p => p.name));
  let n = 1, name = KINDS[kind];
  while (names.has(name)) name = `${KINDS[kind]} ${++n}`;
  return name;
}

export const addPart = kind => partDialog(true, kind || missingKind());

function partDialog(isNew, kind) {
  const p = isNew ? { kind, name: '' } : part();
  const ps = ed.song.parts, i = ps.indexOf(p);
  const move = d => () => change(() => { ps.splice(i, 1); ps.splice(i + d, 0, p); });
  form(`<h2>${isNew ? (kind === 'break' ? 'Nouveau break' : 'Nouvelle partie') : 'Infos de la partie'}</h2>
    <label class="field">Type<select id="pKind">${kindOptions(p.kind)}</select></label>
    <label class="field" style="margin-top:10px">Nom<input type="text" id="pName" value="${esc(p.name)}" placeholder="ex. Break point"></label>
    <label class="field" style="margin-top:10px">Signe du mestre<input type="text" id="pSign" value="${esc(p.sign?.text || '')}" placeholder="ex. poing fermé"></label>
    ${isNew ? `<label class="field" style="margin-top:10px">Départ<select id="pFrom"><option value="">Lignes vides, mêmes instruments que la tourne</option><option value="copy">Copie de « ${esc(part().name)} »</option><option value="none">Aucune ligne</option></select></label>` : `<label class="field" style="margin-top:10px">Notes<input type="text" id="pNotes" value="${esc(p.notes || '')}"></label>`}
    <label class="ed-check"><input type="checkbox" id="pPartial" ${p.partial ? 'checked' : ''}> Les instruments absents de cette partie continuent la tourne</label>
    ${isNew ? '' : `<div class="row" style="margin-top:14px"><button class="btn sm" data-x="up" ${i ? '' : 'disabled'}>← Avancer</button><button class="btn sm" data-x="down" ${i < ps.length - 1 ? '' : 'disabled'}>Reculer →</button>
      <button class="btn sm ghost" data-x="del" ${ps.length > 1 ? '' : 'disabled'}>Supprimer la partie</button></div>`}${okRow(isNew ? 'Créer' : 'Valider')}`, q => {
    change(() => {
      let t = p;
      if (isNew) {
        t = newPart('break', '');
        const from = q('pFrom').value, src = tourneOf(ed.song);
        if (from === 'copy') t.voices = structuredClone(part().voices);
        else if (!from && src) {
          const seen = new Set();
          t.voices = src.voices.filter(v => !seen.has(v.inst) && seen.add(v.inst)).map(v => newVoice(v.inst, 8));
        }
        const slots = new Map();
        t.voices.forEach(v => { v.id = uid('v'); if (v.slot) { if (!slots.has(v.slot)) slots.set(v.slot, uid('s')); v.slot = slots.get(v.slot); } });
        ps.push(t);
      }
      t.kind = q('pKind').value;
      t.name = q('pName').value.trim() || (isNew ? freeName(t.kind) : KINDS[t.kind]);
      const sign = q('pSign').value.trim();
      if (sign) t.sign = { ...t.sign, text: sign }; else delete t.sign;
      if (q('pPartial').checked) t.partial = true; else delete t.partial;
      if (!isNew) { const n = q('pNotes').value.trim(); if (n) t.notes = n; else delete t.notes; }
      // un nouveau break entre dans le déroulement du morceau complet
      if (isNew && ed.song.order?.length && ['break', 'arret', 'conversation'].includes(t.kind)) ed.song.order.push(t.id);
      if (isNew) selectPart(t.id);
    });
  }, {
    up: move(-1), down: move(1),
    del: () => { change(() => { ps.splice(i, 1); if (ed.song.order) ed.song.order = ed.song.order.filter(id => id !== p.id); selectPart((ps[i] || ps[i - 1]).id); }); toast('Partie supprimée (↶ pour annuler)'); },
  });
}

function songDialog() {
  const s = ed.song;
  form(`<h2>Infos du morceau</h2><label class="field">Nom<input type="text" id="sName" value="${esc(s.name)}"></label>
    <label class="field" style="margin-top:10px">Style<input type="text" id="sStyle" value="${esc(s.style || '')}"></label>
    <label class="field" style="margin-top:10px">Tempo de référence<input type="number" id="sTempo" min="40" max="220" value="${s.tempo?.default || 120}"></label>${okRow()}`, q => {
    change(() => {
      s.name = q('sName').value.trim() || s.name;
      s.style = q('sStyle').value.trim();
      setTempo(+q('sTempo').value);
    });
  });
}
function setTempo(bpm) {
  const t = Math.round(Math.max(40, Math.min(220, bpm || 120)));
  const s = ed.song;
  if (t === s.tempo?.default) return;
  // `rev` : le lecteur oublie alors le tempo qu'il avait mémorisé pour ce morceau
  s.tempo = { min: 40, max: 220, ...s.tempo, default: t, rev: (s.tempo?.rev || 0) + 1 };
  delete s.tempoGuess;
  engine.setTempo(t);
}

// --- depuis un audio ----------------------------------------------------------------------------

function mainStroke(v) {
  const n = {};
  voiceBeats(v).flat().forEach(s => { if (s !== '.' && s !== '-') n[s] = (n[s] || 0) + 1; });
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0];
}

function audioImport(asNew) {
  stop();
  const v = asNew ? null : voice();
  if (v?.id === 'duo') {
    openAudioImport({
      duo: true, sub: sub(), perBar: perBar(), tempo: ed.song.tempo?.default, inst: 'duo', lines: [],
      onInsert({ pattern, bpm }) { change(() => { if (bpm) setTempo(bpm); voice().pattern = pattern; }); draw(); },
    });
    return;
  }
  openAudioImport({
    sub: sub(), perBar: perBar(), tempo: ed.song.tempo?.default, inst: v?.inst || 'caixa', target: v?.id,
    lines: part().voices.map(x => ({ id: x.id, name: voiceNames(part()).get(x.id) + (x.level === 'avance' ? ' (avancé)' : x.level ? ' (base)' : ''), inst: x.inst, main: mainStroke(x) })),
    // reçoit la grille validée ; la fenêtre reste ouverte pour traiter un autre passage du même enregistrement
    onInsert({ pattern, inst, level, replace, bpm }) {
      change(() => {
        if (bpm) setTempo(bpm);
        const cur = replace && part().voices.find(x => x.id === replace);
        if (cur) { selectVoice(cur.id); track(cur).pattern = pattern; delete cur.confidence; return; }
        const n = newVoice(inst);
        n.pattern = pattern;
        if (level) {
          n.level = level;
          // même instrument à l'autre niveau : les deux lignes deviennent des variantes l'une de l'autre
          const twin = part().voices.find(x => x.inst === inst && x.level !== level && (!x.slot || !part().voices.some(y => y.slot === x.slot && y.level === level)));
          if (twin) { twin.slot ||= twin.id; twin.level ||= level === 'base' ? 'avance' : 'base'; n.slot = twin.slot; }
        }
        part().voices.push(n);
        selectVoice(n.id);
      });
      draw();
    },
  });
}

// --- événements ---------------------------------------------------------------------------------

export async function onAction(act, el) {
  if (!ed) return false;
  const v = voice();
  switch (act) {
    case 'ed-undo': travel(ed.undo, ed.redo); return true;
    case 'ed-redo': travel(ed.redo, ed.undo); return true;
    case 'ed-play': toggle(); return true;
    case 'ed-song': songDialog(); return true;
    case 'ed-part': {
      const on = engine.playing;
      stop();
      selectPart(el.dataset.id);
      history.replaceState(null, '', `#editeur--${ed.song.id}--${ed.partId}`);
      state.partId = ed.partId;
      draw();
      if (on) start();
      return true;
    }
    case 'ed-newpart': addPart(el.dataset.kind); return true;
    case 'ed-duo': duoDialog(); return true;
    case 'ed-partinfo': partDialog(false); return true;
    case 'ed-voice': selectVoice(el.dataset.id); mix(); draw(); $('.ed-voice.open')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return true;
    case 'ed-voiceinfo': voiceDialog(); return true;
    case 'ed-addvoice': addVoiceDialog(); return true;
    case 'ed-audio': audioImport(!!el.dataset.new); return true;
    case 'ed-solo': ed.solo = !ed.solo; mix(); draw(); return true;
    case 'ed-brush':
      ed.brush = el.dataset.s;
      if (!'.#'.includes(ed.brush)) playStroke(v.inst, ed.brush);
      draw();
      return true;
    case 'ed-menu': ed.menu = ed.menu === +el.dataset.bar ? null : +el.dataset.bar; draw(); return true;
    case 'ed-bar': barOp(el.dataset.op, +el.dataset.bar || 0); return true;
    case 'ed-phrase': ed.phrase = +el.dataset.i; ed.cur = null; draw(); return true;
    case 'ed-times': change(() => { const ph = track(v); ph.times = Math.max(1, Math.min(16, (ph.times || 1) + +el.dataset.d)); }); draw(); return true;
    case 'ed-addphrase': change(() => { v.seq.push({ label: `Phrase ${v.seq.length + 1}`, pattern: track(v).pattern, times: 1 }); ed.phrase = v.seq.length - 1; }); draw(); return true;
    case 'ed-delphrase':
      change(() => {
        v.seq.splice(ed.phrase, 1);
        ed.phrase = Math.max(0, ed.phrase - 1);
        if (v.seq.length === 1) { v.pattern = v.seq[0].pattern; delete v.seq; }
      });
      draw();
      return true;
  }
  return false;
}
