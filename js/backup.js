// Base de données de l'appli en un seul fichier JSON : morceaux, réglages, sons enregistrés, photos des signes.
//
// { app: 'prb-batucada', version: 2, date, scope: 'base' | 'morceau',
//   songs: [Song], refs: { idMorceau: empreinte }, settings: {...}, blobs: { clé: dataURL } }
//
// `refs` liste les morceaux de référence exportés tels quels : au rechargement, ils ne comptent comme
// modifiés que si leur contenu a été changé dans le fichier. La version 1 ne contenait que `songs`.

import { songs, saveSong, loadAll, getSong, isRef, content, hash, revertSong } from './state.js';
import { db, settings } from './store.js';
import { INSTRUMENTS, GROUPS, RENAMED, sampleKey } from './instruments.js';
import { KINDS, validateSong } from './model.js';

const toDataURL = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });

function toBlob(url) {
  const m = /^data:((?:audio|image)\/[\w.+-]+)(?:;[^,]*)?;base64,([A-Za-z0-9+/=\s]+)$/.exec(url || '');
  if (!m) return null;
  try { return new Blob([Uint8Array.from(atob(m[2]), c => c.charCodeAt(0))], { type: m[1] }); } catch { return null; }
}

export async function exportBase({ media = true, songId = null } = {}) {
  const list = songId ? [getSong(songId)] : songs;
  const out = {
    app: 'prb-batucada', version: 2, date: new Date().toISOString(), scope: songId ? 'morceau' : 'base',
    songs: list, refs: Object.fromEntries(list.filter(s => isRef(s) && !s.edited).map(s => [s.id, hash(content(s))])),
  };
  if (!songId) out.settings = settings.cache;
  if (media) {
    out.blobs = {};
    for (const [k, v] of await db.all('blobs')) {
      if (songId && !k.startsWith(`sign:${songId}:`)) continue;
      const b = v.blob.type ? v.blob : new Blob([v.blob], { type: k.startsWith('sign:') ? 'image/jpeg' : 'audio/wav' });
      out.blobs[k] = await toDataURL(b);
    }
  }
  return JSON.stringify(out, null, 1);
}

export async function mediaSize() {
  const all = await db.all('blobs').catch(() => []);
  return { count: all.length, bytes: all.reduce((a, [, v]) => a + (v.blob?.size || 0), 0) };
}

export function download(text, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// --- lecture d'un fichier : tout est vérifié avant de toucher à la base -------------------------

const ID = /^\w+(-\w+)*$/;
const INST = new Set([...INSTRUMENTS, ...GROUPS].map(i => i.id));
const num = (v, d, lo, hi) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : d);

function cleanSong(raw) {
  if (!raw || typeof raw !== 'object') return { error: 'morceau illisible' };
  const s = structuredClone(raw);
  const name = String(s.name || s.id || '?');
  const fail = error => ({ error: `${name} : ${error}` });
  if (!ID.test(s.id || '')) return fail('identifiant invalide');
  if (!Array.isArray(s.parts)) return fail('aucune partie');
  if (!['drive', 'scan', 'perso'].includes(s.origin)) s.origin = 'perso';
  if (s.folder && !/^[\w-]+$/.test(s.folder)) delete s.folder;
  if (s.sources && !Array.isArray(s.sources)) delete s.sources;
  if (s.order && !Array.isArray(s.order)) delete s.order;
  s.beatsPerBar = num(s.beatsPerBar, 4, 1, 12);
  s.tempo = { ...s.tempo, default: num(s.tempo?.default, 120, 40, 220), min: num(s.tempo?.min, 40, 20, 220), max: num(s.tempo?.max, 220, 40, 300) };
  if (s.tempo.rev !== undefined) s.tempo.rev = num(s.tempo.rev, 1, 0, 1e6);
  for (const p of s.parts) {
    if (!p || !ID.test(p.id || '')) return fail('identifiant de partie invalide');
    if (!KINDS[p.kind]) return fail(`type de partie inconnu (${p.kind})`);
    if (!Array.isArray(p.voices)) return fail(`${p.name} : lignes manquantes`);
    if (p.feel !== undefined) {
      const f = p.feel, list = (a, lo, hi, d) => (Array.isArray(a) ? a.slice(0, 48).map(x => num(x, d, lo, hi)) : undefined);
      if (f && INST.has(f.inst)) p.feel = { inst: f.inst, bars: num(f.bars, 1, 0, 1000), time: list(f.time, -0.12, 0.12, 0), gain: list(f.gain, 0, 2, 1) }; else delete p.feel;
    }
    if (p.dyn !== undefined) {
      p.dyn = (Array.isArray(p.dyn) ? p.dyn : []).filter(d => d && typeof d === 'object').slice(0, 64).map(d => ({ from: num(d.from, 0, 0, 1000), gain: num(d.gain, 1, 0, 2) }));
      if (!p.dyn.length) delete p.dyn;
    }
    if (p.loopFrom != null) p.loopFrom = num(p.loopFrom, 0, 0, 1000);
    for (const v of p.voices) {
      if (!v || typeof v.id !== 'string' || !/^[\w@.-]+$/.test(v.id)) return fail(`${p.name} : identifiant de ligne invalide`);
      v.inst = RENAMED[v.inst] || v.inst;
      if (!INST.has(v.inst)) return fail(`${p.name} : instrument inconnu (${v.inst})`);
      if (v.seq && !Array.isArray(v.seq)) return fail(`${p.name} : phrases illisibles`);
      if (v.words !== undefined) { v.words = Array.isArray(v.words) ? v.words.filter(w => typeof w === 'string' && w.trim()).map(w => w.slice(0, 30)).slice(0, 50) : []; if (!v.words.length) delete v.words; }
      v.seq?.forEach(ph => { ph.times = num(ph.times, 1, 1, 64); });
      if (![undefined, 'base', 'avance'].includes(v.level)) delete v.level;
    }
  }
  try {
    const errs = validateSong(s);
    if (errs.length) return fail(errs[0]);
  } catch { return fail('grille illisible'); }
  return { song: s };
}

function cleanSettings(raw) {
  const out = {};
  for (const [k, v] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
    if (k === 'inst') { if (v === null || INST.has(RENAMED[v] || v)) out[k] = v; }
    else if (k === 'level' || k === 'playLevel') { if (v === 'base' || v === 'avance') out[k] = v; }
    else if (k === 'tours') out[k] = num(v, 2, 1, 8);
    else if (/^vol:[\w-]+$/.test(k)) out[k] = num(v, 1, 0, 1.5);
    else if (/^tempo[\w.]*:[\w-]+$/.test(k)) out[k] = num(v, 120, 40, 220);
    else if (typeof v === 'boolean') out[k] = v;
  }
  return out;
}

export function readBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Ce fichier n’est pas du JSON valide.'); }
  if (data?.app !== 'prb-batucada' || !Array.isArray(data.songs)) throw new Error('Ce fichier n’est pas une base PRB Batucada.');
  const errors = [], list = [];
  const seen = new Set();
  for (const raw of data.songs) {
    const { song, error } = cleanSong(raw);
    if (error) { errors.push(error); continue; }
    if (seen.has(song.id)) continue;
    seen.add(song.id);
    // Référence exportée sans modification : rien à recharger, la version livrée avec l'appli fait foi.
    const untouched = data.refs?.[song.id] && data.refs[song.id] === hash(content(song));
    const mine = getSong(song.id);
    const same = mine && content(mine) === content(song);
    list.push({ song, untouched: !!untouched, status: untouched ? 'reference' : same ? 'identique' : mine ? 'modifie' : 'nouveau' });
  }
  const blobs = Object.entries(data.blobs || {}).map(([k, v]) => [k, toBlob(v)])
    .filter(([k, b]) => b && ((k.startsWith('sample:') && sampleKey(k.slice(7)) && b.type.startsWith('audio/')) || (/^sign:[\w-]+:[\w-]+$/.test(k) && b.type.startsWith('image/'))));
  return {
    version: data.version || 1, date: typeof data.date === 'string' ? data.date : null, scope: data.scope === 'morceau' ? 'morceau' : 'base',
    songs: list, errors, blobs, hasMedia: !!data.blobs, settings: data.settings ? cleanSettings(data.settings) : null,
  };
}

const UNDO = 'undo-import';
export const canUndo = async () => (await db.get('kv', UNDO).catch(() => null))?.date || null;

const snapshot = async () => ({ date: Date.now(), songs: await db.all('songs'), blobs: await db.all('blobs'), settings: structuredClone(settings.cache) });

// mode 'fusion' : ajoute et met à jour ; mode 'remplacer' : la base devient celle du fichier.
export async function applyBackup(b, mode = 'fusion') {
  await db.put('kv', UNDO, await snapshot());
  if (mode === 'remplacer') {
    for (const [k] of await db.all('songs')) await db.del('songs', k);
    if (b.hasMedia) for (const [k] of await db.all('blobs')) await db.del('blobs', k);
    await loadAll();
  }
  for (const { song, untouched } of b.songs) {
    if (untouched) { if (mode === 'remplacer') await revertSong(song.id); continue; }
    await saveSong(song);
  }
  for (const [k, blob] of b.blobs) await db.put('blobs', k, { blob });
  if (b.settings) await replaceSettings(mode === 'remplacer' ? b.settings : { ...settings.cache, ...b.settings });
  await loadAll();
}

async function replaceSettings(v) {
  settings.cache = v;
  await db.put('kv', 'settings', v);
}

export async function undoImport() {
  const s = await db.get('kv', UNDO);
  if (!s) return;
  for (const store of ['songs', 'blobs']) {
    for (const [k] of await db.all(store)) await db.del(store, k);
    for (const [k, v] of s[store]) await db.put(store, k, v);
  }
  await replaceSettings(s.settings);
  await db.del('kv', UNDO);
  await loadAll();
}
