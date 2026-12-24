// Réglages : pupitre et niveau, volumes, sons personnels (admin), sauvegarde des données.

import { songs, me, isLocal } from '../state.js';
import { settings, db } from '../store.js';
import { INSTRUMENTS, PLAYABLE, RECORD, sampleKey, wordKey, wordsOf } from '../instruments.js';
import { preview, setSample, hasSample, decode, audioCtx, setInstrumentVolume, isSilent } from '../audio.js';
import { syncExact } from './player.js';
import { esc, toast, toWav, dialog } from '../ui.js';
import { exportBase, download, readBackup, applyBackup, undoImport, canUndo, mediaSize } from '../backup.js';

let rec = null;

export function settingsView() {
  const m = me();
  const canRec = !!navigator.mediaDevices?.getUserMedia && 'MediaRecorder' in window;
  const user = songs.filter(isLocal);
  return `<div class="wrap">
    <h1 style="margin-top:18px">Réglages</h1>
    <h2>Mon pupitre</h2>
    <div class="grid2">
      <label class="field">Instrument<select id="setInst"><option value="">Non choisi</option>${PLAYABLE.map(i => `<option value="${i.id}" ${m.inst === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></label>
      <label class="field">Niveau<select id="setLevel"><option value="base" ${m.level === 'base' ? 'selected' : ''}>Base</option><option value="avance" ${m.level === 'avance' ? 'selected' : ''}>Avancé</option></select></label>
      <label class="field">Tours de tourne entre deux breaks (morceau complet)<input type="number" id="setTours" min="1" max="8" value="${settings.get('tours', 2)}"></label>
    </div>

    <h2 style="margin-top:24px">Options avancées</h2>
    <label class="ed-check"><input type="checkbox" id="setExact" ${settings.get('exactOption', false) ? 'checked' : ''}> <span>Bouton « Jeu réel / Grille exacte » dans le lecteur<br><span class="small muted">Pour musiciens expérimentés. Certaines parties (l’intro de Luz) sont jouées avec la force et le placement d’un vrai enregistrement. La grille exacte joue strictement ce qui est écrit.</span></span></label>

    <h2 style="margin-top:24px">Sons des instruments</h2>
    <p class="muted">Par défaut, l’appli synthétise chaque frappe (sauf la caisse et le repique, tirés de vrais enregistrements, et le cri « Luz »). Tu peux enregistrer les sons de base de tes instruments${canRec ? ' (micro ou fichier)' : ' (fichier audio : WAV, MP3, OGG)'} : accents, frappes étouffées, flas et notes fantômes en sont déduits. Tout reste sur ce téléphone.</p>
    ${canRec ? '' : '<div class="notice">Le micro n’est pas accessible dans cette fenêtre : l’enregistrement direct marche une fois l’appli installée sur le téléphone. L’import de fichier marche partout.</div>'}
    <div class="list">${INSTRUMENTS.filter(i => i.id !== 'surdo').map(i => instRow(i, canRec)).join('')}</div>
    <div class="row" style="margin:-8px 0 20px"><button class="btn sm" data-act="volreset">Remettre tous les volumes à 100 %</button></div>

    <h2>Base de données</h2>
    <p class="muted">Tout ce que contient l’appli sur cet appareil, dans un seul fichier : ${songs.length} morceaux (dont ${user.length} créé${user.length > 1 ? 's' : ''} ou modifié${user.length > 1 ? 's' : ''} ici), réglages, sons enregistrés et photos des signes. Recharge-le sur un autre téléphone ou sur PC pour retrouver la même chose.</p>
    <label class="ed-check"><input type="checkbox" id="dbMedia" checked> <span>Inclure les sons et les photos <span class="muted" id="dbSize"></span></span></label>
    <div class="row">
      <button class="btn red" data-act="exportfile">Télécharger la base</button>
      <label class="btn">Recharger une base<input type="file" accept="application/json,.json" data-act="import" hidden></label>
    </div>
    <div id="dbUndo" class="set-undo"></div>
    <h2 style="margin-top:24px">À propos</h2>
    <p class="small muted">PRB Batucada. Application installable, tout fonctionne hors connexion, aucune donnée ne quitte le téléphone. Code et dépendances : aucune bibliothèque externe. <span id="appVersion"></span></p>
  </div>`;
}

const volText = v => (v < 0.05 ? 'muet' : `${Math.round(v * 100)} %`);

export function onInput(el) {
  if (el.dataset.act !== 'vol') return;
  const out = el.nextElementSibling;
  out.textContent = volText(+el.value);
  out.classList.toggle('zero', +el.value < 0.05);
}

// Mots criés dans les morceaux : un son à enregistrer pour chacun.
function spoken() {
  const by = new Map();
  for (const s of songs) for (const p of s.parts) for (const v of p.voices) if (v.inst === 'voix') wordsOf(v).forEach(w => by.set(wordKey(w).slice(5), w));
  return [...by].map(([k, w]) => [k, `« ${w} »`, w]);
}

function instRow(i, canRec) {
  const vol = settings.get('vol:' + i.id, 1);
  return `<div><div class="inst-row"><b>${esc(i.name)}</b><input class="vol" type="range" min="0" max="1.5" step="0.05" value="${vol}" data-act="vol" data-inst="${i.id}" aria-label="Volume ${esc(i.name)}"><output class="volout ${vol < 0.05 ? 'zero' : ''}">${volText(vol)}</output></div>
    <div class="strokes">${(i.id === 'voix' ? spoken() : RECORD[i.family]).map(([s, label, word]) => {
      const key = `${i.id}:${s}`;
      const custom = hasSample(key);
      return `<span class="row" style="gap:2px"><button class="btn ${custom ? 'custom' : ''}" data-act="prev" data-inst="${i.id}" data-s="${s}" ${word ? `data-word="${esc(word)}"` : ''}>${esc(label)}</button>
        <label class="btn ghost" title="Importer un son">⤒<input type="file" accept="audio/*" data-act="sample" data-key="${key}" hidden></label>
        ${canRec ? `<button class="btn ghost" data-act="rec" data-key="${key}" title="Enregistrer au micro">●</button>` : ''}
        ${custom ? `<button class="btn ghost" data-act="unsample" data-key="${key}" title="Revenir au son d’origine">↺</button>` : ''}</span>`;
    }).join('')}</div></div>`;
}

// retire le silence du début et coupe à 1,5 s
function trim(buf) {
  const d = buf.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  let s = 0;
  while (s < d.length && Math.abs(d[s]) < peak * 0.12) s++;
  s = Math.max(0, s - 64);
  const len = Math.min(d.length - s, Math.round(buf.sampleRate * 1.5));
  const ctx = audioCtx();
  const out = ctx.createBuffer(1, len, buf.sampleRate);
  const o = out.getChannelData(0);
  for (let i = 0; i < len; i++) o[i] = (d[s + i] / (peak || 1)) * 0.9 * Math.min(1, (len - i) / (buf.sampleRate * 0.05));
  return out;
}

async function storeSample(key, arrayBuffer) {
  const raw = await decode(arrayBuffer);
  if (isSilent(raw)) throw new Error('silence');
  const buf = trim(raw);
  setSample(key, buf);
  await db.put('blobs', 'sample:' + key, { blob: toWav(buf) });
}

export async function onAction(act, el) {
  switch (act) {
    case 'prev': preview(el.dataset.inst, el.dataset.s, el.dataset.word); return true;
    case 'unsample':
      setSample(el.dataset.key, null);
      // supprime aussi les anciens enregistrements qui donnaient ce son
      for (const [k] of await db.all('blobs')) if (k.startsWith('sample:') && sampleKey(k.slice(7)) === el.dataset.key) await db.del('blobs', k);
      return 'render';
    case 'rec': {
      if (rec) { rec.stop(); return true; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
        const chunks = [];
        rec = new MediaRecorder(stream);
        rec.ondataavailable = e => chunks.push(e.data);
        rec.onstop = async () => {
          stream.getTracks().forEach(t => t.stop());
          rec = null;
          try {
            await storeSample(el.dataset.key, await new Blob(chunks).arrayBuffer());
            toast('Son enregistré');
          } catch (e) { toast(e.message === 'silence' ? 'Aucun son capté : l’ancien son est gardé. Vérifie le micro.' : 'Son illisible, réessaie'); }
          document.dispatchEvent(new CustomEvent('prb:render'));
        };
        rec.start();
        el.textContent = '■';
        toast(`${el.dataset.key.startsWith('voix:') ? 'Crie' : 'Frappe'} maintenant… (arrêt auto dans 2 s)`);
        setTimeout(() => rec?.stop(), 2000);
      } catch { toast('Micro refusé'); rec = null; }
      return true;
    }
    case 'exportfile': {
      const media = document.querySelector('#dbMedia').checked;
      const d = new Date(), p = n => String(n).padStart(2, '0');
      try {
        download(await exportBase({ media }), `prb-base-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`);
        toast('Base téléchargée');
      } catch { toast('Téléchargement impossible. Réessaie sans les sons et les photos.'); }
      return true;
    }
    case 'volreset':
      for (const i of INSTRUMENTS) if (settings.get('vol:' + i.id) != null) await settings.set('vol:' + i.id, 1);
      restoreVolumes();
      toast('Volumes remis à 100 %');
      return 'render';
    case 'undoimport':
      await undoImport();
      restoreVolumes();
      toast('Base d’avant le rechargement remise en place');
      return 'render-all';
  }
  return false;
}

function restoreVolumes() {
  for (const i of INSTRUMENTS.filter(i => i.id !== 'surdo')) setInstrumentVolume(i.id, settings.get('vol:' + i.id, 1));
}

export async function afterRender() {
  const [{ count, bytes }, undo] = await Promise.all([mediaSize(), canUndo()]);
  const ver = document.querySelector('#appVersion');
  if (ver && 'caches' in window) caches.keys().then(k => { const v = k.find(x => x.startsWith('prb-')); if (v) ver.textContent = `Version ${v.slice(4)}.`; }).catch(() => {});
  const size = document.querySelector('#dbSize'), u = document.querySelector('#dbUndo');
  if (size) size.textContent = count ? `(${count} fichier${count > 1 ? 's' : ''}, ${(bytes / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo)` : '(aucun pour l’instant)';
  if (u && undo) u.innerHTML = `<button class="btn sm ghost" data-act="undoimport">Annuler le rechargement du ${new Date(undo).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</button>`;
}

// Montre ce que contient le fichier avant de toucher à la base.
function importDialog(b) {
  const by = k => b.songs.filter(s => s.status === k);
  const names = l => l.map(s => esc(s.song.name)).join(', ');
  const n = (c, un, plus) => `${c} ${c > 1 ? plus : un}`;
  const lines = [
    by('nouveau').length && `<li><b>${n(by('nouveau').length, 'nouveau morceau', 'nouveaux morceaux')}</b> : ${names(by('nouveau'))}</li>`,
    by('modifie').length && `<li><b>${n(by('modifie').length, 'morceau différent', 'morceaux différents')}</b>, remplacé${by('modifie').length > 1 ? 's' : ''} par la version du fichier : ${names(by('modifie'))}</li>`,
    by('identique').length + by('reference').length > 0 && `<li>${n(by('identique').length + by('reference').length, 'morceau déjà à jour', 'morceaux déjà à jour')}</li>`,
    b.blobs.length && `<li>${n(b.blobs.length, 'son ou photo', 'sons et photos')}</li>`,
    b.settings && '<li>Réglages (pupitre, volumes, tempos)</li>',
  ].filter(Boolean).join('');
  const drop = songs.filter(s => isLocal(s) && !b.songs.some(x => x.song.id === s.id && !x.untouched));
  dialog(`<h2>Recharger cette base ?</h2>
    ${b.date ? `<p class="muted">Fichier du ${esc(new Date(b.date).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }))}</p>` : ''}
    <ul class="db-list">${lines || '<li>Rien à recharger.</li>'}</ul>
    ${b.errors.length ? `<div class="notice"><b>${n(b.errors.length, 'morceau ignoré', 'morceaux ignorés')}, illisible${b.errors.length > 1 ? 's' : ''} :</b><br>${b.errors.map(esc).join('<br>')}</div>` : ''}
    <div class="row" style="margin-top:14px"><button class="btn red" data-m="fusion">Ajouter à ma base</button>
      ${b.scope === 'base' ? '<button class="btn" data-m="remplacer">Remplacer toute ma base</button>' : ''}<button class="btn ghost" data-m="">Annuler</button></div>
    ${b.scope === 'base' ? `<p class="small muted" style="margin-top:10px">${drop.length ? `« Remplacer » efface aussi ce qui n’est pas dans le fichier : ${drop.map(s => esc(s.name)).join(', ')}. ` : ''}Tu pourras annuler le rechargement depuis cet écran.</p>` : ''}`, d => {
    d.addEventListener('click', async ev => {
      const m = ev.target.closest('[data-m]');
      if (!m) return;
      d.close();
      if (!m.dataset.m) return;
      try { await applyBackup(b, m.dataset.m); restoreVolumes(); toast('Base rechargée'); } catch { toast('Le rechargement a échoué. Utilise « Annuler le rechargement » pour revenir en arrière.'); }
      document.dispatchEvent(new CustomEvent('prb:render'));
    });
  });
}

export async function onChange(el) {
  if (el.id === 'setInst') { await settings.set('inst', el.value || null); return 'render-all'; }
  if (el.id === 'setLevel') { await settings.set('level', el.value); await settings.set('playLevel', el.value); return 'render-all'; }
  if (el.id === 'setExact') { await settings.set('exactOption', el.checked); if (!el.checked) await settings.set('exact', false); syncExact(); return true; }
  if (el.id === 'setTours') { await settings.set('tours', Math.max(1, Math.min(8, +el.value || 2))); return true; }
  if (el.dataset.act === 'vol') { setInstrumentVolume(el.dataset.inst, +el.value); await settings.set('vol:' + el.dataset.inst, +el.value); return true; }
  if (el.dataset.act === 'sample' && el.files[0]) {
    try { await storeSample(el.dataset.key, await el.files[0].arrayBuffer()); toast('Son importé'); } catch (e) { toast(e.message === 'silence' ? 'Ce fichier est muet : l’ancien son est gardé' : 'Format audio non reconnu'); }
    return 'render';
  }
  if (el.dataset.act === 'import' && el.files[0]) {
    const file = el.files[0];
    el.value = '';
    try { importDialog(readBackup(await file.text())); } catch (e) { toast(e.message); }
    return true;
  }
  return false;
}
