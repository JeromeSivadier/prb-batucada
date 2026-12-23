// État partagé de l'application.

import { LIBRARY } from './songs.js';
import { db, settings } from './store.js';
import { setSample, hasSample, clearSamples, decode } from './audio.js';
import { RENAMED, sampleKey } from './instruments.js';

export const state = {
  view: 'accueil',
  songId: null,
  partId: null,
  mode: 'partie',      // partie | complet | mestre
  loop: null,          // [mesureDébut, mesureFin]
  focus: 'tous',       // tous | moi | sans-moi
  muted: new Set(),
  soloed: new Set(),
  scan: null,
  scanDuo: null,       // { name, sign } : scan d'un break poum / tchac
  addPart: null,       // type de partie à créer en ouvrant l'éditeur ('' = au choix)
  scanFor: null,       // morceau proposé d'office après un scan
};

export let songs = [];
const photoUrls = new Map();

export const me = () => ({ inst: settings.get('inst', null), level: settings.get('level', 'base') });

// Morceaux enregistrés avant la fusion djembé / timba.
function migrate(song) {
  song.parts?.forEach(p => p.voices?.forEach(v => { v.inst = RENAMED[v.inst] || v.inst; }));
  return song;
}

export async function loadAll() {
  await settings.load();
  const inst = settings.get('inst');
  if (RENAMED[inst]) await settings.set('inst', RENAMED[inst]);
  const user = (await db.all('songs').catch(() => [])).map(([, s]) => migrate(s));
  // Un morceau de référence modifié sur ce téléphone garde son identifiant et remplace la version livrée.
  const byId = new Map(user.map(s => [s.id, s]));
  songs = [...LIBRARY.map(s => byId.get(s.id) || structuredClone(s)), ...user.filter(s => !REF.has(s.id))];
  // samples personnels
  clearSamples();
  photoUrls.forEach(u => URL.revokeObjectURL(u));
  photoUrls.clear();
  const blobs = await db.all('blobs').catch(() => []);
  const current = k => sampleKey(k.slice(7)) === k.slice(7);
  blobs.sort(([a], [b]) => current(b) - current(a)); // les clés actuelles d'abord : un ancien son ne les remplace pas
  for (const [k, v] of blobs) {
    if (k.startsWith('sample:')) {
      const key = sampleKey(k.slice(7));
      if (!key || hasSample(key)) continue;
      try { setSample(key, await decode(await v.blob.arrayBuffer())); } catch { /* son illisible */ }
    } else if (k.startsWith('sign:')) {
      photoUrls.set(k.slice(5), URL.createObjectURL(v.blob));
    }
  }
}

export const getSong = id => songs.find(s => s.id === id);

// --- morceaux de référence (livrés avec l'appli) et leurs modifications locales
const REF = new Map(LIBRARY.map(s => [s.id, s]));
export const refSong = id => REF.get(id);
export const isRef = song => REF.has(song.id);
// Contenu musical d'un morceau, sans les champs de gestion : sert à savoir s'il a vraiment changé.
export function content(song) {
  const { edited, base, updatedAt, createdAt, ...rest } = song;
  return JSON.stringify(rest, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
}
export function hash(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
export const isLocal = song => !isRef(song) || !!song.edited;
// La référence livrée a évolué depuis que ce morceau a été modifié ici.
export const refMoved = song => !!song.edited && isRef(song) && song.base !== hash(content(refSong(song.id)));

export async function revertSong(id) {
  await db.del('songs', id).catch(() => {});
  const i = songs.findIndex(s => s.id === id);
  if (i >= 0 && REF.has(id)) songs[i] = structuredClone(REF.get(id));
}

export async function saveSong(song) {
  migrate(song);
  if (isRef(song)) {
    const ref = content(refSong(song.id));
    if (content(song) === ref) { delete song.edited; delete song.base; await revertSong(song.id); return; }
    if (!song.edited) { song.edited = true; song.base = hash(ref); }
  }
  song.updatedAt = Date.now();
  const i = songs.findIndex(s => s.id === song.id);
  if (i >= 0) songs[i] = song; else songs.push(song);
  await db.put('songs', song.id, song).catch(() => {});
}

export async function deleteSong(id) {
  songs = songs.filter(s => s.id !== id);
  await db.del('songs', id).catch(() => {});
}

export const signPhoto = (songId, partId) => photoUrls.get(`${songId}:${partId}`);
export async function setSignPhoto(songId, partId, blob) {
  const k = `${songId}:${partId}`;
  if (photoUrls.has(k)) URL.revokeObjectURL(photoUrls.get(k));
  if (blob) {
    photoUrls.set(k, URL.createObjectURL(blob));
    await db.put('blobs', 'sign:' + k, { blob }).catch(() => {});
  } else {
    photoUrls.delete(k);
    await db.del('blobs', 'sign:' + k).catch(() => {});
  }
}

export const driveFile = id => `https://drive.google.com/file/d/${id}/view`;
export const driveFolder = id => `https://drive.google.com/drive/folders/${id}`;
