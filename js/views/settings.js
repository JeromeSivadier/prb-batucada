// Réglages : pupitre et niveau, volumes, sons personnels (admin), sauvegarde des données.

import { state, songs, me, saveSong, loadAll } from '../state.js';
import { settings, db } from '../store.js';
import { INSTRUMENTS, RECORD, sampleKey } from '../instruments.js';
import { preview, setSample, hasSample, decode, audioCtx, setInstrumentVolume } from '../audio.js';
import { esc, toast, toWav, $ } from '../ui.js';

let rec = null;

export function settingsView() {
  const m = me();
  const canRec = !!navigator.mediaDevices?.getUserMedia && 'MediaRecorder' in window;
  const user = songs.filter(s => s.origin !== 'drive');
  return `<div class="wrap">
    <h1 style="margin-top:18px">Réglages</h1>
    <h2>Mon pupitre</h2>
    <div class="grid2">
      <label class="field">Instrument<select id="setInst"><option value="">Non choisi</option>${INSTRUMENTS.map(i => `<option value="${i.id}" ${m.inst === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></label>
      <label class="field">Niveau<select id="setLevel"><option value="base" ${m.level === 'base' ? 'selected' : ''}>Base</option><option value="avance" ${m.level === 'avance' ? 'selected' : ''}>Avancé</option></select></label>
      <label class="field">Tours de tourne entre deux breaks (morceau complet)<input type="number" id="setTours" min="1" max="8" value="${settings.get('tours', 2)}"></label>
    </div>

    <h2 style="margin-top:24px">Sons des instruments</h2>
    <p class="muted">Par défaut, l’appli synthétise chaque frappe. Tu peux enregistrer les sons de base de tes instruments${canRec ? ' (micro ou fichier)' : ' (fichier audio : WAV, MP3, OGG)'} : accents, frappes étouffées, flas et notes fantômes en sont déduits. Tout reste sur ce téléphone.</p>
    ${canRec ? '' : '<div class="notice">Le micro n’est pas accessible dans cette fenêtre : l’enregistrement direct marche une fois l’appli installée sur le téléphone. L’import de fichier marche partout.</div>'}
    <div class="list">${INSTRUMENTS.filter(i => i.id !== 'surdo').map(i => instRow(i, canRec)).join('')}</div>

    <h2>Mes données</h2>
    <p class="muted">${user.length} morceau(x) scanné(s) ou modifié(s) sur ce téléphone. Les morceaux du Drive restent la référence et ne sont jamais modifiés.</p>
    <div class="row">
      <button class="btn" data-act="export">Copier la sauvegarde</button>
      <button class="btn" data-act="exportfile">Télécharger la sauvegarde</button>
      <label class="btn">Restaurer une sauvegarde<input type="file" accept="application/json,.json" data-act="import" hidden></label>
    </div>
    <h2 style="margin-top:24px">À propos</h2>
    <p class="small muted">PRB Batucada, premier jet. Application installable, tout fonctionne hors connexion, aucune donnée ne quitte le téléphone. Code et dépendances : aucune bibliothèque externe.</p>
  </div>`;
}

function instRow(i, canRec) {
  const vol = settings.get('vol:' + i.id, 1);
  return `<div><div class="inst-row"><b>${esc(i.name)}</b><input class="vol" type="range" min="0" max="1.5" step="0.05" value="${vol}" data-act="vol" data-inst="${i.id}" aria-label="Volume ${esc(i.name)}"></div>
    <div class="strokes">${RECORD[i.family].map(([s, label]) => {
      const key = `${i.id}:${s}`;
      const custom = hasSample(key);
      return `<span class="row" style="gap:2px"><button class="btn ${custom ? 'custom' : ''}" data-act="prev" data-inst="${i.id}" data-s="${s}" >${esc(label)}</button>
        <label class="btn ghost" title="Importer un son">⤒<input type="file" accept="audio/*" data-act="sample" data-key="${key}" hidden></label>
        ${canRec ? `<button class="btn ghost" data-act="rec" data-key="${key}" title="Enregistrer au micro">●</button>` : ''}
        ${custom ? `<button class="btn ghost" data-act="unsample" data-key="${key}" title="Revenir au son synthétisé">↺</button>` : ''}</span>`;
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
  const buf = trim(await decode(arrayBuffer));
  setSample(key, buf);
  await db.put('blobs', 'sample:' + key, { blob: toWav(buf) });
}

export async function onAction(act, el) {
  switch (act) {
    case 'prev': preview(el.dataset.inst, el.dataset.s); return true;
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
          } catch { toast('Son illisible, réessaie'); }
          document.dispatchEvent(new CustomEvent('prb:render'));
        };
        rec.start();
        el.textContent = '■';
        toast('Frappe maintenant… (arrêt auto dans 2 s)');
        setTimeout(() => rec?.stop(), 2000);
      } catch { toast('Micro refusé'); rec = null; }
      return true;
    }
    case 'export':
      try { await navigator.clipboard.writeText(backup()); toast('Sauvegarde copiée'); } catch { toast('Copie refusée par le navigateur'); }
      return true;
    case 'exportfile': {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([backup()], { type: 'application/json' }));
      a.download = `prb-sauvegarde-${new Date().toLocaleDateString('fr-FR').replace(/\//g, '-')}.json`;
      a.click();
      return true;
    }
  }
  return false;
}

function backup() {
  return JSON.stringify({ app: 'prb-batucada', version: 1, date: new Date().toISOString(), songs: songs.filter(s => s.origin !== 'drive') }, null, 1);
}

export async function onChange(el) {
  if (el.id === 'setInst') { await settings.set('inst', el.value || null); return 'render-all'; }
  if (el.id === 'setLevel') { await settings.set('level', el.value); await settings.set('playLevel', el.value); return 'render-all'; }
  if (el.id === 'setTours') { await settings.set('tours', Math.max(1, Math.min(8, +el.value || 2))); return true; }
  if (el.dataset.act === 'vol') { setInstrumentVolume(el.dataset.inst, +el.value); await settings.set('vol:' + el.dataset.inst, +el.value); return true; }
  if (el.dataset.act === 'sample' && el.files[0]) {
    try { await storeSample(el.dataset.key, await el.files[0].arrayBuffer()); toast('Son importé'); } catch { toast('Format audio non reconnu'); }
    return 'render';
  }
  if (el.dataset.act === 'import' && el.files[0]) {
    try {
      const data = JSON.parse(await el.files[0].text());
      if (data.app !== 'prb-batucada' || !Array.isArray(data.songs)) throw new Error();
      for (const s of data.songs) if (s?.id && Array.isArray(s.parts)) await saveSong(s);
      toast(`${data.songs.length} morceau(x) restauré(s)`);
    } catch { toast('Fichier de sauvegarde invalide'); }
    return 'render';
  }
  return false;
}
