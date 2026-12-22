// État partagé de l'application.

import { LIBRARY } from './songs.js';
import { db, settings } from './store.js';
import { setSample, hasSample, decode } from './audio.js';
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
  editing: false,
  scan: null,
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
  songs = [...LIBRARY.map(s => structuredClone(s)), ...user];
  // samples personnels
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

export async function saveSong(song) {
  migrate(song);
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
