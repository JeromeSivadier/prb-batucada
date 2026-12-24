// Point d'entrée : routage, accueil, fiche morceau, délégation des événements.

import { state, songs, loadAll, getSong, me, saveSong, deleteSong, signPhoto, driveFolder, isRef, refMoved, revertSong } from './state.js';
import { settings } from './store.js';
import { INSTRUMENTS, PLAYABLE, instrument, concerns } from './instruments.js';
import { KINDS, songStats, uid, partLength, selectVoices } from './model.js';
import { engine, setInstrumentVolume, audioCtx, loadBundled } from './audio.js';
import { esc, ICONS, LOGO, SKIN, signHTML, toast, dialog, $, $$ } from './ui.js';
import * as player from './views/player.js';
import * as scan from './views/scan.js';
import * as sets from './views/settings.js';
import * as signs from './views/signs.js';
import * as editor from './views/editor.js';
import { exportBase, download } from './backup.js';

const main = () => $('#main');

// --- routage par ancre simple : #accueil, #morceau--funk, #lecteur--funk--tourne, #editeur--funk--tourne, #scanner, #signes, #reglages
function parseHash() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'accueil';
  const [view, songId, partId] = h.split('--');
  return { view, songId, partId };
}

export function go(to) {
  if (location.hash.slice(1) === to) route(); else location.hash = to;
}

// Nouvelle version installée en arrière-plan : on recharge dès que cela ne coupe rien.
let updateReady = false;
function onUpdate() {
  updateReady = true;
  if (engine.playing || document.querySelector('dialog[open]') || ['editeur', 'scanner'].includes(state.view)) toast('Nouvelle version prête : elle s’ouvrira au prochain changement d’écran');
  else location.reload();
}

async function route() {
  const { view, songId, partId } = parseHash();
  // quitter l'éditeur : la dernière modification doit être enregistrée avant l'écran suivant
  if (state.view === 'editeur' && (view !== 'editeur' || songId !== state.songId)) await editor.close();
  if (view !== 'lecteur' || songId !== state.songId) {
    if (engine.playing) player.stop();
    state.loop = null;
    state.muted.clear();
    state.soloed.clear();
  }
  if (state.view === 'scanner' && view !== 'scanner') { state.scanFor = null; state.scanDuo = null; }
  state.view = view;
  if (songId) state.songId = songId;
  if (view === 'lecteur') { state.partId = partId || null; if (partId) state.mode = 'partie'; }
  if (view === 'editeur') editor.open(songId, partId);
  if (updateReady) { location.reload(); return; }
  render();
  window.scrollTo(0, 0);
  if (view === 'editeur' && state.addPart !== null) { const k = state.addPart; state.addPart = null; if (getSong(songId)) k === 'duo' ? editor.duoDialog() : editor.addPart(k); }
}

function render() {
  const v = state.view;
  let html;
  if (v === 'morceau') html = songView();
  else if (v === 'lecteur') html = player.playerView();
  else if (v === 'editeur') html = editor.editorView();
  else if (v === 'scanner') html = scan.scanView();
  else if (v === 'signes') html = signs.signsView();
  else if (v === 'reglages') html = sets.settingsView();
  else html = homeView();
  main().innerHTML = html;
  const tab = { accueil: 'accueil', morceau: 'accueil', lecteur: 'accueil', editeur: 'accueil', scanner: 'scanner', signes: 'signes', reglages: 'reglages' }[v] || 'accueil';
  $$('nav.tabs button').forEach(b => b.setAttribute('aria-current', b.dataset.to === tab ? 'page' : 'false'));
  $('#meBtn').textContent = meLabel();
  if (v === 'scanner') scan.afterRender();
  if (v === 'reglages') sets.afterRender();
  document.title = 'PRB Batucada';
}

const meLabel = () => {
  const m = me();
  return m.inst ? `${instrument(m.inst).short} · ${m.level === 'avance' ? 'avancé' : 'base'}` : 'Mon pupitre';
};

// --- accueil
function homeView() {
  const m = me();
  const ready = songs.filter(s => s.parts.some(p => p.voices.length));
  const todo = songs.filter(s => !s.parts.some(p => p.voices.length));
  const card = s => {
    const st = songStats(s);
    const mine = m.inst && s.parts.some(p => p.voices.some(v => concerns(v.inst, m.inst)));
    const badge = s.origin === 'scan' ? '<span class="chip red">Scanné</span>' : s.origin === 'perso' ? '<span class="chip red">Perso</span>' : s.edited ? '<span class="chip red">Modifié</span>' : s.status === 'a-numeriser' ? '<span class="chip out">À numériser</span>' : st.approx ? '<span class="chip out">À vérifier</span>' : '';
    return `<button class="card song ${mine ? 'mine' : ''} ${st.parts ? '' : 'todo'}" data-act="go" data-to="morceau--${s.id}">
      <h3>${esc(s.name)}</h3>
      <div class="row small muted">${esc(s.style || '')}${s.style ? ' · ' : ''}${s.subdivision === 3 ? 'ternaire' : 'binaire'} · ${s.tempo?.default || '?'} bpm</div>
      <div class="row" style="margin-top:8px">${badge}${st.breaks ? `<span class="chip">${st.breaks} break${st.breaks > 1 ? 's' : ''}</span>` : ''}${mine ? `<span class="chip">ta partie</span>` : ''}</div>
    </button>`;
  };
  return `
  <section class="hero">${SKIN}<div class="wrap">
    <h1>Révise tes morceaux,<br>même sans connexion</h1>
    <p>Écoute un morceau en entier ou ton pupitre seul, ralentis, boucle une mesure, entraîne-toi aux signes du mestre.</p>
    <div class="row">${m.inst ? `<button class="btn red" data-act="go" data-to="morceau--${(ready.find(s => s.parts.some(p => p.voices.some(v => concerns(v.inst, m.inst)))) || ready[0]).id}">Reprendre</button>` : '<button class="btn red" data-act="me">Choisir mon pupitre</button>'}
    <button class="btn" data-act="go" data-to="scanner">Scanner une partition</button>
    <button class="btn" data-act="newsong">Créer un morceau</button></div>
  </div></section>
  <div class="wrap">
    <div class="section-title"><h2>Morceaux prêts</h2><span class="small muted">${ready.length}</span></div>
    <div class="songs">${ready.map(card).join('')}</div>
    ${todo.length ? `<div class="section-title"><h2>À numériser</h2><span class="small muted">${todo.length}</span></div>
    <p class="small muted">Partitions présentes dans le Drive, pas encore converties en grilles jouables. Scanne-les pour les ajouter.</p>
    <div class="songs">${todo.map(card).join('')}</div>` : ''}
  </div>`;
}

// --- fiche morceau
function songView() {
  const s = getSong(state.songId);
  if (!s) return '<div class="wrap empty">Morceau introuvable.</div>';
  const m = me();
  const playable = s.parts.some(p => p.voices.length);
  const parts = s.parts.map(p => {
    const vs = selectVoices(p, m.level);
    const bars = p.voices.length ? Math.ceil(partLength(p, vs) / (s.beatsPerBar || 4)) : 0;
    const mine = m.inst && p.voices.some(v => concerns(v.inst, m.inst));
    const insts = [...new Set(p.voices.map(v => instrument(v.inst).name))].join(', ');
    return `<button class="part kind-${p.kind}" data-act="go" data-to="${p.voices.length ? 'lecteur' : 'editeur'}--${s.id}--${p.id}">
      <span class="k">${esc(KINDS[p.kind] || p.kind)}</span>
      <span><b>${esc(p.name)}</b>${mine ? ' <span class="chip red">ta partie</span>' : ''}${p.partial ? ' <span class="chip">partiel</span>' : ''}<br>
        <span class="small muted">${p.voices.length ? `${bars} mesure${bars > 1 ? 's' : ''} · ${esc(insts)}` : 'grille à écrire'}${p.confidence === 'approx' || p.voices.some(v => v.confidence === 'approx') ? ' · à vérifier' : ''}</span>
        ${p.sign ? '<br>' + signHTML(p.sign, signPhoto(s.id, p.id)) : ''}</span>
      <span aria-hidden="true">${p.voices.length ? '▶' : '✎'}</span></button>`;
  }).join('');
  const srcs = s.folder ? `<a href="${driveFolder(s.folder)}" target="_blank" rel="noopener">Dossier Drive du morceau</a>` : '';
  return `<div class="wrap songview">
    <div style="margin-top:12px"><button class="btn ghost sm" data-act="go" data-to="accueil">← Morceaux</button></div>
    <h1 style="margin-top:8px">${esc(s.name)}</h1>
    <div class="row small muted">${s.style ? esc(s.style) + ' · ' : ''}${s.subdivision === 3 ? 'ternaire (3 par temps)' : 'binaire (4 par temps)'} · tempo de référence ${s.tempo?.default || '?'} bpm${s.tempoGuess ? ' (estimé, à confirmer)' : ''}</div>
    ${s.notes ? `<p class="muted" style="margin-top:8px">${esc(s.notes)}</p>` : ''}
    ${playable ? `<div class="row" style="margin:14px 0">
      <button class="btn red" data-act="playmode" data-mode="complet">▶ Morceau complet</button>
      <button class="btn dark" data-act="playmode" data-mode="mestre">Mestre virtuel</button>
      <button class="btn" data-act="playmode" data-mode="partie">Tourne en boucle</button>
      <button class="btn" data-act="go" data-to="editeur--${s.id}">Modifier les partitions</button></div>` : `<div class="notice">Aucune grille saisie pour l’instant.</div><div class="row" style="margin:14px 0"><button class="btn red" data-act="go" data-to="editeur--${s.id}">Écrire les partitions</button></div>`}
    ${s.edited ? `<div class="notice">Modifié sur ce téléphone. Les partitions du Drive ne changent pas.${refMoved(s) ? ' <b>La version de référence a évolué depuis ta modification.</b>' : ''} <button class="btn sm ghost" data-act="revert">Revenir à la référence</button></div>` : ''}
    <h2 style="margin-top:20px">Déroulement</h2>
    <p class="small muted">Intro et break de fin fixes. Entre les deux, le mestre enchaîne les breaks au signe, et on revient toujours à la tourne.</p>
    <div class="parts">${parts}</div>
    <div class="row" style="margin:-8px 0 20px"><button class="btn red" data-act="addpart" data-kind="break">+ Ajouter un break</button>
      <button class="btn" data-act="addpart" data-kind="duo">+ Break poum / tchac</button>
      <button class="btn" data-act="addpart" data-kind="">+ Intro, arrêt ou fin</button></div>
    <div class="row" style="margin-bottom:28px">${srcs}
      ${isRef(s) ? (playable ? '<button class="btn sm" data-act="copy">Créer une copie perso</button>' : '') : '<button class="btn sm" data-act="rename">Renommer</button><button class="btn sm ghost" data-act="delsong">Supprimer de ce téléphone</button>'}
      <button class="btn sm" data-act="scanfor">Scanner une partie pour ce morceau</button>
      <button class="btn sm" data-act="exportsong">Télécharger ce morceau</button>
    </div>
  </div>`;
}

function profileDialog() {
  const m = me();
  const d = dialog(`<h2>Mon pupitre</h2><p class="muted">L’appli met ta partie en avant et te permet de l’isoler ou de jouer « sans toi ».</p>
    <label class="field">Instrument<select id="dlgInst">${PLAYABLE.map(i => `<option value="${i.id}" ${m.inst === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></label>
    <label class="field" style="margin-top:10px">Niveau<select id="dlgLevel"><option value="base">Base</option><option value="avance" ${m.level === 'avance' ? 'selected' : ''}>Avancé</option></select></label>
    <div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn ghost" value="cancel" id="dlgCancel">Annuler</button><button class="btn red" id="dlgOk">Valider</button></div>`, d => {
    d.querySelector('#dlgCancel').onclick = () => d.close();
    d.querySelector('#dlgOk').onclick = async () => {
      await settings.set('inst', d.querySelector('#dlgInst').value);
      await settings.set('level', d.querySelector('#dlgLevel').value);
      await settings.set('playLevel', d.querySelector('#dlgLevel').value);
      d.close();
      render();
    };
  });
  return d;
}

// --- événements délégués
async function handle(result) {
  if (!result) return;
  if (result === 'render' || result === 'render-all') render();
  else if (result === 'render-restart') { const was = engine.playing; if (was) player.stop(); render(); if (was) player.start(); }
  else if (result === 'grid') { const g = $('#grid'); if (g) g.innerHTML = player.gridHTML(getSong(state.songId), player.shown.part); }
  else if (result.go) go(result.go);
}

document.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-act]');
  if (!el || el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
  const act = el.dataset.act;
  audioCtx();
  if (act === 'go') return go(el.dataset.to);
  if (act === 'me') return profileDialog();
  if (act === 'playmode') { state.mode = el.dataset.mode; const s = getSong(state.songId); go(`lecteur--${s.id}`); setTimeout(() => player.start(), 50); return; }
  if (act === 'copy') {
    const s = structuredClone(getSong(state.songId));
    s.id = uid(s.id + '-perso');
    s.name = s.name + ' (perso)';
    s.origin = 'perso';
    delete s.edited;
    delete s.base;
    s.copiedFrom = getSong(state.songId).id;
    await saveSong(s);
    toast('Copie perso créée');
    return go('morceau--' + s.id);
  }
  if (act === 'rename') {
    const s = getSong(state.songId);
    dialog(`<h2>Renommer</h2><label class="field">Nom<input type="text" id="rn" value="${esc(s.name)}"></label><div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn red" id="rnOk">Valider</button></div>`, d => {
      d.querySelector('#rnOk').onclick = async () => { s.name = d.querySelector('#rn').value || s.name; await saveSong(s); d.close(); render(); };
    });
    return;
  }
  if (act === 'delsong') {
    const s = getSong(state.songId);
    dialog(`<h2>Supprimer « ${esc(s.name)} » ?</h2><p>Il sera effacé de ce téléphone. Les partitions du Drive ne sont pas touchées.</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" id="dn">Annuler</button><button class="btn red" id="dy">Supprimer</button></div>`, d => {
      d.querySelector('#dn').onclick = () => d.close();
      d.querySelector('#dy').onclick = async () => { await deleteSong(s.id); d.close(); go('accueil'); };
    });
    return;
  }
  if (act === 'scanfor') {
    const s = getSong(state.songId);
    state.scan = null;
    state.scanFor = s.id;
    state.scanDuo = null;
    return go('scanner');
  }
  if (act === 'addpart') { state.addPart = el.dataset.kind; return go(`editeur--${state.songId}`); }
  if (act === 'newsong') return editor.newSongDialog(go);
  if (act === 'exportsong') {
    const s = getSong(state.songId);
    download(await exportBase({ songId: s.id }), `prb-${s.id}.json`);
    return toast('Morceau téléchargé : il se recharge depuis les Réglages');
  }
  if (act === 'revert') {
    const s = getSong(state.songId);
    dialog(`<h2>Revenir à la référence ?</h2><p>Tes modifications de « ${esc(s.name)} » seront effacées de ce téléphone.</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" id="rvn">Annuler</button><button class="btn red" id="rvy">Effacer mes modifications</button></div>`, d => {
      d.querySelector('#rvn').onclick = () => d.close();
      d.querySelector('#rvy').onclick = async () => { await revertSong(s.id); d.close(); render(); };
    });
    return;
  }
  const mod = { lecteur: player, scanner: scan, reglages: sets, signes: signs, editeur: editor }[state.view];
  if (mod) handle(await mod.onAction(act, el, ev));
});

document.addEventListener('change', async ev => {
  const el = ev.target;
  const mod = { lecteur: player, scanner: scan, reglages: sets }[state.view];
  if (mod?.onChange) handle(await mod.onChange(el));
});

document.addEventListener('input', ev => {
  if (state.view === 'lecteur') player.onInput(ev.target);
  if (state.view === 'reglages') sets.onInput(ev.target);
});

document.addEventListener('keydown', ev => {
  if (state.view === 'lecteur' && ev.code === 'Space' && !/INPUT|SELECT|TEXTAREA/.test(ev.target.tagName)) {
    ev.preventDefault();
    engine.playing ? player.stop() : player.start();
  }
});

document.addEventListener('keydown', ev => { if (state.view === 'editeur') editor.onKey(ev); });
for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) document.addEventListener(t, ev => { if (state.view === 'editeur') editor.onPointer(ev); });

// Au doigt, faire défiler la page en partant d'un curseur (volume, tempo…) changeait sa valeur.
// Quand le navigateur prend le geste pour un défilement (pointercancel), on remet la valeur d'avant.
let slide = null;
document.addEventListener('pointerdown', ev => {
  slide = ev.pointerType === 'touch' && ev.target.matches?.('input[type=range]') ? { el: ev.target, value: ev.target.value } : null;
}, true);
document.addEventListener('pointercancel', () => {
  if (!slide) return;
  const { el, value } = slide;
  slide = null;
  setTimeout(() => {
    if (el.value === value) return;
    el.value = value;
    for (const t of ['input', 'change']) el.dispatchEvent(new Event(t, { bubbles: true }));
  });
}, true);

document.addEventListener('prb:render', render);
window.addEventListener('hashchange', route);
let resizeT;
window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (state.view === 'lecteur') handle('grid'); }, 200); });

// --- démarrage
async function boot() {
  $('#brand').innerHTML = LOGO + '<span><b>PRB</b><span>Peaux Rouges Bateria</span></span>';
  $('nav.tabs').innerHTML = [['accueil', 'Morceaux', ICONS.songs], ['scanner', 'Scanner', ICONS.scan], ['signes', 'Signes', ICONS.signs], ['reglages', 'Réglages', ICONS.settings]]
    .map(([to, l, i]) => `<button data-act="go" data-to="${to}">${i}<span>${l}</span></button>`).join('');
  loadBundled();
  await loadAll();
  player.syncExact();
  for (const i of INSTRUMENTS.filter(i => i.id !== 'surdo')) { const v = settings.get('vol:' + i.id); if (v != null) try { setInstrumentVolume(i.id, v); } catch { /* audio pas encore autorisé */ } }
  const h = window.claude?.hot;
  h?.snapshot?.(() => ({ hash: location.hash }));
  const startHash = h?.data?.hash;
  if (startHash && !location.hash) location.hash = startHash;
  route();
  if (!me().inst) setTimeout(profileDialog, 400);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', onUpdate, { once: true });
    navigator.serviceWorker.register('./sw.js').then(reg => {
      // l'appli installée reste souvent ouverte des jours : on cherche une mise à jour à chaque retour dessus
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => { /* hors PWA (aperçu) : pas de cache hors ligne */ });
  }
}

boot();
