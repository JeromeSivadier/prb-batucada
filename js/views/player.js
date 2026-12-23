// Lecteur de révision : grille synchronisée, tempo, boucle de mesures, isolement d'un pupitre,
// morceau complet et mestre virtuel.

import { state, getSong, me, saveSong, signPhoto, setSignPhoto } from '../state.js';
import { settings } from '../store.js';
import { engine, audioCtx, preview } from '../audio.js';
import { voiceBeats, selectVoices, partLength, KINDS, beatsToPattern, parseBeats, findPart, tourneOf, uid } from '../model.js';
import { instrument, concerns, CYCLES, STROKES, isGroup } from '../instruments.js';
import { loopConductor, planConductor, mestreConductor } from '../conductor.js';
import { esc, ICONS, signHTML, toast, $, $$ } from '../ui.js';

const GLYPH = { s: '■', S: '■', o: '●', O: '●', x: '✕', X: '✕', b: 'B', f: 'ƒ', g: '•', h: '▲', l: '▼' };
let cellIdx = [];
let shown = null; // { part, voices, length }
let conductor = null;
let raf = 0;
let wake = null;

const level = () => settings.get('playLevel', me().level || 'base');

// `tempo.rev` augmente quand le tempo de référence est corrigé : le réglage mémorisé d'avant est alors oublié.
const tempoKey = song => (song.tempo?.rev ? `tempo3.${song.tempo.rev}:` : 'tempo3:') + song.id;
function tempoFor(song) { return settings.get(tempoKey(song), song.tempo?.default || 120); }

export function playerView() {
  const song = getSong(state.songId);
  if (!song) return '<div class="wrap empty">Morceau introuvable.</div>';
  const part = findPart(song, state.partId) || tourneOf(song) || song.parts[0];
  if (!part) return `<div class="wrap empty">Ce morceau n’a pas encore de grille. Scanne une partition pour l’ajouter.</div>`;
  state.partId = part.id;
  const t = tempoFor(song);
  const lv = level();
  const modeTabs = [['partie', 'Cette partie'], ['complet', 'Morceau complet'], ['mestre', 'Mestre virtuel']]
    .map(([m, l]) => `<button class="btn sm" data-act="mode" data-mode="${m}" aria-pressed="${state.mode === m}">${l}</button>`).join('');
  const playable = song.parts.filter(p => p.voices.length);
  const partBtns = playable.map(p => `<button class="btn sm ${p.kind === 'tourne' ? '' : 'ghost'}" data-act="part" data-part="${p.id}" aria-pressed="${p.id === part.id && state.mode === 'partie'}">${esc(p.name)}</button>`).join('');
  const breaks = song.parts.filter(p => ['break', 'arret', 'conversation'].includes(p.kind) && p.voices.length);
  const mestre = state.mode === 'mestre' ? `
    <div class="notice">Le mestre lance un break : touche-le, il partira au prochain tour de tourne, puis retour à la tourne.</div>
    <div class="row">${breaks.map(b => `<button class="btn" data-act="call" data-part="${b.id}">${esc(b.name)}</button>`).join('')}
      <button class="btn red" data-act="callfin">Break de fin</button>
      <button class="btn sm" data-act="auto" aria-pressed="${!!settings.get('autoMestre', false)}">Mestre automatique</button></div>` : '';
  const editable = state.editing && song.origin !== 'drive';
  return `
  <div class="player-head"><div class="wrap">
    <div class="row" style="justify-content:space-between">
      <div><button class="btn ghost sm" data-act="go" data-to="morceau--${song.id}">← ${esc(song.name)}</button></div>
      <div class="row small muted">${song.subdivision === 3 ? 'Ternaire' : 'Binaire'} · réf. ${song.tempo?.default || '?'} bpm${song.tempoGuess ? ' (estimé)' : ''}</div>
    </div>
    <div class="transport">
      <button class="play" data-act="play" aria-label="Lecture" id="playbtn">${engine.playing ? ICONS.stop : ICONS.play}</button>
      <div class="tempo">
        <button class="btn" data-act="tempo" data-d="-5" aria-label="Moins vite">−</button>
        <input type="range" id="tempo" min="40" max="220" step="1" value="${t}" aria-label="Tempo">
        <button class="btn" data-act="tempo" data-d="5" aria-label="Plus vite">+</button>
        <output id="tempoOut">${t}</output>
      </div>
    </div>
    <div class="row opts">
      <button class="btn sm" data-act="level" aria-pressed="${lv === 'avance'}">Niveau ${lv === 'avance' ? 'avancé' : 'base'}</button>
      <button class="btn sm" data-act="focus" data-f="moi" aria-pressed="${state.focus === 'moi'}">Mon pupitre seul</button>
      <button class="btn sm" data-act="focus" data-f="sans-moi" aria-pressed="${state.focus === 'sans-moi'}">Sans moi</button>
      <button class="btn sm" data-act="metro" aria-pressed="${!!settings.get('metro', false)}">Métronome</button>
      <button class="btn sm" data-act="count" aria-pressed="${!!settings.get('count', false)}">Décompte</button>
    </div>
    <div class="nowbar"><span id="nowLabel">${esc(part.name)}</span><span class="bar"><i id="nowProg"></i></span><span id="loopInfo" class="small muted">${state.loop ? `Boucle mesures ${state.loop[0] + 1} à ${state.loop[1] + 1}` : ''}</span></div>
  </div></div>
  <div class="wrap">
    <div class="row" style="margin-top:12px">${modeTabs}</div>
    ${state.mode === 'partie' ? `<div class="row" style="margin-top:8px">${partBtns}</div>` : ''}
    ${mestre}
    <div class="callout" id="callout" hidden></div>
    <div id="partInfo">${partInfo(song, part)}</div>
    <div id="grid" class="${editable ? 'editor' : ''}">${gridHTML(song, part)}</div>
    <p class="legend"><b>M</b> muet : coupe la ligne · <b>S</b> solo : n’entendre qu’elle</p>
    ${song.origin !== 'drive' ? `<div class="row" style="margin:16px 0"><button class="btn" data-act="edit" aria-pressed="${state.editing}">${state.editing ? 'Terminer la modification' : 'Modifier la grille'}</button></div>` : `<p class="small muted" style="margin:16px 0">Morceau de référence (Drive) en lecture seule. Pour le modifier, crée une copie perso depuis la fiche du morceau.</p>`}
    ${editable ? `<div class="notice">Touche une case pour changer la frappe. Les symboles suivent la famille de l’instrument : ${esc(Object.entries(STROKES).filter(([k]) => k !== '.').map(([k, v]) => `${GLYPH[k] || k} ${v.label}`).join(' · '))}.</div>` : ''}
  </div>`;
}

function partInfo(song, part) {
  const photo = signPhoto(song.id, part.id);
  const sign = (part.sign || photo) ? `<div class="row" style="margin:12px 0 4px">${signHTML(part.sign, photo)}
    <label class="btn sm ghost">Photo du signe<input type="file" accept="image/*" capture="environment" data-act="signphoto" hidden></label>
    ${photo ? '<button class="btn sm ghost" data-act="signphoto-del">Retirer la photo</button>' : ''}</div>` : '';
  const warn = part.confidence === 'approx' || part.voices.some(v => v.confidence === 'approx')
    ? '<div class="notice">Retranscription approximative (photo difficile à lire) : vérifie à l’oreille avec l’enregistrement du Drive.</div>' : '';
  const notes = part.notes ? `<p class="small muted">${esc(part.notes)}</p>` : '';
  const partial = part.partial ? '<p class="small"><span class="chip red">Break partiel</span> les pupitres absents de la grille continuent la tourne.</p>' : '';
  return `<h2 style="margin-top:14px">${esc(KINDS[part.kind] || '')}${part.kind !== 'tourne' ? ' · ' + esc(part.name) : ''}</h2>${sign}${partial}${warn}${notes}`;
}

export function gridHTML(song, part) {
  const lv = level();
  const voices = selectVoices(part, lv);
  const bpb = song.beatsPerBar || 4;
  const L = partLength(part, voices);
  shown = { part, voices, length: L };
  const loopAll = part.kind === 'tourne';
  const perSys = window.innerWidth >= 760 ? 2 : 1;
  const bars = Math.ceil(L / bpb);
  const my = me().inst;
  const editable = state.editing && song.origin !== 'drive';
  const beatsOf = voices.map(v => voiceBeats(v));
  cellIdx = voices.map(() => []);
  let html = '';
  for (let s = 0; s < bars; s += perSys) {
    const barIds = Array.from({ length: Math.min(perSys, bars - s) }, (_, i) => s + i);
    html += `<div class="system"><div class="sys-head"><span class="small muted" style="padding:4px 6px">Mesure</span><div class="bars" style="grid-template-columns:repeat(${barIds.length},minmax(0,1fr))">${barIds.map(b => `<button data-act="loopbar" data-bar="${b}" class="${state.loop && b >= state.loop[0] && b <= state.loop[1] ? 'inloop' : ''}">${b + 1}</button>`).join('')}</div></div>`;
    voices.forEach((v, vi) => {
      const inst = instrument(v.inst);
      const mine = concerns(v.inst, my);
      const off = isOff(v, voices);
      html += `<div class="voice ${mine ? 'mine' : ''} ${off ? 'off' : ''}"><div class="lab"><b title="${esc(v.label || inst.name)}">${esc(v.label || inst.name)}</b>
        <span class="vbtns"><button data-act="mute" data-v="${esc(v.id)}" aria-pressed="${state.muted.has(v.id)}" title="Muet : couper cette ligne" aria-label="Muet : couper cette ligne">M</button><button data-act="solo" data-v="${esc(v.id)}" aria-pressed="${state.soloed.has(v.id)}" title="Solo : n’entendre que cette ligne" aria-label="Solo : n’entendre que cette ligne">S</button></span></div><div class="cells">`;
      const B = beatsOf[vi];
      const n = B.length;
      for (const bar of barIds) {
        for (let k = 0; k < bpb; k++) {
          const b = bar * bpb + k;
          if (b >= L) break;
          const rep = n && b >= n;
          const tok = n && (loopAll || b < n) ? B[b % n] : Array(song.subdivision || 4).fill('.');
          html += `<div class="beat ${k === 0 ? 'bar1' : ''}">` + tok.map((st, i) => {
            const cls = `c k-${st} ${rep ? 'rep' : ''} ${STROKES[st]?.accent ? 'acc' : ''}`;
            const g = GLYPH[st] || '';
            return editable && !v.seq && !rep
              ? `<button class="${cls}" data-act="cell" data-vi="${vi}" data-b="${b}" data-i="${i}" id="c${vi}_${b}_${i}" aria-label="Temps ${b + 1}, case ${i + 1}">${g}</button>`
              : `<span class="${cls}" id="c${vi}_${b}_${i}">${g}</span>`;
          }).join('') + '</div>';
        }
      }
      html += '</div></div>';
    });
    html += '</div>';
  }
  if (!voices.length) html = '<div class="empty">Grille pas encore saisie pour cette partie.</div>';
  return html;
}

const isOff = (v, voices) => silentIn(voices).has(v.id);

// Lignes coupées dans une partie. « Muet » l'emporte toujours ; un « Solo » posé à la main
// l'emporte sur « Mon pupitre seul » et « Sans moi ».
function silentIn(voices, song = getSong(state.songId)) {
  const my = me().inst;
  const mine = v => concerns(v.inst, my);
  let keep = v => state.focus === 'tous' || !my || (state.focus === 'moi' ? mine(v) : !mine(v));
  // « Mon pupitre seul » dans une partie où il ne joue pas : silence voulu.
  if (voices.some(v => state.soloed.has(v.id))) keep = v => state.soloed.has(v.id);
  else {
    // Solo posé dans une autre partie du morceau : on suit le même instrument s'il joue ici.
    const insts = new Set(song.parts.flatMap(p => p.voices).filter(v => state.soloed.has(v.id)).map(v => v.inst));
    if (voices.some(v => insts.has(v.inst))) keep = v => insts.has(v.inst);
  }
  return new Set(voices.filter(v => state.muted.has(v.id) || !keep(v)).map(v => v.id));
}

function applyMix() {
  const song = getSong(state.songId);
  engine.muted = new Set(song.parts.flatMap(p => [...silentIn(p.voices, song)]));
}

function buildConductor(song) {
  const lv = level();
  const count = settings.get('count', false);
  if (state.mode === 'complet') return planConductor(song, { level: lv, count, tours: settings.get('tours', 2) });
  if (state.mode === 'mestre') return mestreConductor(song, { level: lv, count, auto: settings.get('autoMestre', false) });
  const part = findPart(song, state.partId);
  const bpb = song.beatsPerBar || 4;
  const range = state.loop ? [state.loop[0] * bpb, (state.loop[1] + 1) * bpb] : null;
  return loopConductor(song, part, { level: lv, range, count });
}

export async function start() {
  const song = getSong(state.songId);
  audioCtx();
  applyMix();
  engine.setTempo(tempoFor(song));
  engine.metronome = settings.get('metro', false);
  engine.subdivision = song.subdivision;
  conductor = buildConductor(song);
  engine.onEnd = () => { stop(); toast('Fin du morceau'); };
  engine.start(conductor);
  try { wake = await navigator.wakeLock?.request('screen'); } catch { wake = null; }
  const b = $('#playbtn');
  if (b) { b.innerHTML = ICONS.stop; b.setAttribute('aria-label', 'Arrêt'); }
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
}

export function stop() {
  engine.stop();
  cancelAnimationFrame(raf);
  wake?.release?.().catch(() => {});
  wake = null;
  $$('.c.now').forEach(e => e.classList.remove('now'));
  const b = $('#playbtn');
  if (b) { b.innerHTML = ICONS.play; b.setAttribute('aria-label', 'Lecture'); }
  const c = $('#callout');
  if (c) c.hidden = true;
}

export const restartIfPlaying = () => { if (engine.playing) start(); };

let lastNow = [];
function frame() {
  raf = requestAnimationFrame(frame);
  const pos = engine.position();
  if (!pos?.seg) return;
  const song = getSong(state.songId);
  const seg = pos.seg;
  const lab = $('#nowLabel');
  if (!seg.part) {
    if (lab) lab.textContent = 'Décompte ' + (Math.floor(pos.beat) + 1);
    return;
  }
  if (shown?.part !== seg.part && state.mode !== 'partie') {
    state.partId = seg.part.id;
    const g = $('#grid');
    if (g) g.innerHTML = gridHTML(song, seg.part);
    const pi = $('#partInfo');
    if (pi) pi.innerHTML = partInfo(song, seg.part);
    lastNow = [];
  }
  if (lab) lab.textContent = seg.label;
  const prog = $('#nowProg');
  if (prog) prog.style.width = Math.min(100, (pos.beat / seg.length) * 100) + '%';
  // tête de lecture
  lastNow.forEach(e => e.classList.remove('now'));
  lastNow = [];
  const L = shown.length;
  const b = pos.beat + (seg.offset || 0);
  const bi = Math.floor(b) % L;
  shown.voices.forEach((v, vi) => {
    const first = document.getElementById(`c${vi}_${bi}_0`);
    if (!first) return;
    const k = first.parentElement.children.length;
    const i = Math.min(k - 1, Math.floor((b % 1) * k));
    const el = first.parentElement.children[i];
    if (el && el.classList.contains('c') && !el.classList.contains('k-.')) { el.classList.add('now'); lastNow.push(el); }
  });
  // prochain break : affiche le signe du mestre
  const up = conductor?.upcoming?.();
  const c = $('#callout');
  if (c) {
    if (up && up.kind !== 'tourne') {
      const photo = signPhoto(song.id, up.id);
      const visual = photo ? `<img src="${photo}" alt="">` : up.sign?.drawing ? `<svg viewBox="0 0 24 24"><path d="${esc(up.sign.drawing)}"/></svg>` : '<svg viewBox="0 0 24 24"><path d="M12 4v10M12 18v2"/></svg>';
      const html = `${visual}<div><small>Au prochain tour</small><b>${esc(up.name)}</b>${esc(up.sign?.text || '')}</div>`;
      if (c.dataset.k !== up.id) { c.innerHTML = html; c.dataset.k = up.id; }
      c.hidden = false;
    } else c.hidden = true;
  }
}

export async function onAction(act, el, ev) {
  const song = getSong(state.songId);
  switch (act) {
    case 'play':
      engine.playing ? stop() : start();
      return true;
    case 'tempo': {
      const r = $('#tempo');
      r.value = +r.value + +el.dataset.d;
      setTempo(song, +r.value);
      return true;
    }
    case 'mode':
      state.mode = el.dataset.mode;
      state.loop = null;
      if (state.mode === 'partie') state.partId = state.partId || tourneOf(song)?.id;
      return 'render-restart';
    case 'part':
      state.partId = el.dataset.part;
      state.loop = null;
      return 'render-restart';
    case 'level':
      await settings.set('playLevel', level() === 'avance' ? 'base' : 'avance');
      return 'render-restart';
    case 'focus':
      state.focus = state.focus === el.dataset.f ? 'tous' : el.dataset.f;
      if (!me().inst) toast('Choisis ton pupitre (en haut à droite) pour utiliser ce réglage.');
      applyMix();
      return 'render';
    case 'metro':
      await settings.set('metro', !settings.get('metro', false));
      engine.metronome = settings.get('metro');
      el.setAttribute('aria-pressed', engine.metronome);
      return true;
    case 'count':
      await settings.set('count', !settings.get('count', false));
      el.setAttribute('aria-pressed', settings.get('count'));
      return true;
    case 'mute':
    case 'solo': {
      const set = act === 'mute' ? state.muted : state.soloed;
      const id = el.dataset.v;
      set.has(id) ? set.delete(id) : set.add(id);
      applyMix();
      return 'grid';
    }
    case 'loopbar': {
      if (state.mode !== 'partie') { state.mode = 'partie'; }
      const b = +el.dataset.bar;
      if (!state.loop) state.loop = [b, b];
      else if (state.loop[0] === b && state.loop[1] === b) state.loop = null;
      else if (b < state.loop[0]) state.loop = [b, state.loop[1]];
      else if (b > state.loop[1]) state.loop = [state.loop[0], b];
      else state.loop = [b, b];
      return 'render-restart';
    }
    case 'call':
      if (!engine.playing) await start();
      conductor?.call?.(el.dataset.part);
      toast(`${findPart(song, el.dataset.part).name} au prochain tour`);
      return true;
    case 'callfin':
      if (!engine.playing) return true;
      conductor?.callFin?.();
      toast('Break de fin au prochain tour');
      return true;
    case 'auto':
      await settings.set('autoMestre', !settings.get('autoMestre', false));
      return 'render-restart';
    case 'edit':
      state.editing = !state.editing;
      if (engine.playing) stop();
      return 'render';
    case 'cell': {
      const part = findPart(song, state.partId);
      const v = shown.voices[+el.dataset.vi];
      const beats = parseBeats(v.pattern);
      const b = +el.dataset.b, i = +el.dataset.i;
      const fam = instrument(v.inst).family;
      const cyc = CYCLES[fam] || CYCLES.group;
      const cur = beats[b][i];
      const nxt = cyc[(cyc.indexOf(cur) + 1) % cyc.length];
      beats[b][i] = nxt;
      v.pattern = beatsToPattern(beats, song.beatsPerBar);
      const pv = part.voices.find(x => x.id === v.id);
      if (pv) pv.pattern = v.pattern;
      el.textContent = GLYPH[nxt] || '';
      el.className = `c k-${nxt} ${STROKES[nxt]?.accent ? 'acc' : ''}`;
      if (nxt !== '.') preview(v.inst, nxt);
      await saveSong(song);
      return true;
    }
    case 'signphoto-del':
      await setSignPhoto(song.id, state.partId, null);
      return 'render';
  }
  return false;
}

export async function onChange(el) {
  const song = getSong(state.songId);
  if (el.id === 'tempo') { setTempo(song, +el.value); return true; }
  if (el.dataset.act === 'signphoto' && el.files[0]) {
    await setSignPhoto(song.id, state.partId, el.files[0]);
    return 'render';
  }
  return false;
}

export function onInput(el) {
  if (el.id === 'tempo') { $('#tempoOut').textContent = el.value; engine.setTempo(+el.value); }
}

function setTempo(song, t) {
  t = Math.max(40, Math.min(220, t));
  $('#tempoOut').textContent = t;
  engine.setTempo(t);
  settings.set(tempoKey(song), t);
}

export { shown };
