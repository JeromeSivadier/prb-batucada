// Scan d'une partition : photo -> reconnaissance -> validation case par case -> lecture / enregistrement.

import { state, songs, getSong, saveSong } from '../state.js';
import { analyze, rowToPattern } from '../omr.js';
import { INSTRUMENTS, GROUPS, instrument, CYCLES, GLYPH } from '../instruments.js';
import { parseBeats, beatsToPattern, uid, KINDS, compilePart, splitDuo } from '../model.js';
import { engine, audioCtx, preview } from '../audio.js';
import { loopConductor } from '../conductor.js';
import { esc, ICONS, toast, $ } from '../ui.js';

const MAXW = 1400;

export function scanView() {
  const sc = state.scan;
  const intro = `
  <div class="wrap">
    <h1 style="margin-top:18px">Scanner une partition</h1>
    <p class="muted">Photographie une grille (de face, bien éclairée, une page à la fois). La reconnaissance se fait sur le téléphone, rien n’est envoyé. Tu valides ensuite chaque ligne avant de jouer ou d’enregistrer.</p>`;
  if (!sc) {
    return intro + `
    <div class="drop">
      ${ICONS.camera}
      <label class="btn red">Prendre une photo<input type="file" accept="image/*" capture="environment" data-act="scanfile" hidden></label>
      <label class="btn">Choisir une image<input type="file" accept="image/*" data-act="scanfile" hidden></label>
      <button class="btn ghost" data-act="newsong">Créer sans photo, dans l’éditeur</button>
    </div>
    <div class="notice">Format reconnu : la grille pré-imprimée de la troupe (4 doubles croches par temps, ou 3 en ternaire), têtes ■ surdo, ● frappe normale, ✕ étouffée. Les manuscrits moins structurés passent souvent, mais demandent plus de corrections.</div>
  </div>`;
  }
  const rows = sc.rows;
  const target = songs;
  return intro + `
    <div class="scanbox">
      <div>${!sc.img ? '' : `<div class="preview"><canvas id="scanCanvas"></canvas></div>
        <p class="small muted">${sc.found} temps reconnus sur ${rows.length} ligne(s). Cadres rouges = temps détectés, points = frappes lues.</p>`}
        <div class="row"><button class="btn ghost" data-act="scanreset">Nouvelle photo</button></div>
      </div>
      <div>
        <div class="grid2">
          <label class="field">Morceau
            <select id="scSong"><option value="">Nouveau morceau</option>${target.map(s => `<option value="${s.id}" ${sc.songId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
          <label class="field">Nom du morceau<input type="text" id="scName" value="${esc(sc.name)}"></label>
          <label class="field">Partie
            <select id="scKind">${Object.entries(KINDS).map(([k, l]) => `<option value="${k}" ${sc.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="field">Nom de la partie<input type="text" id="scPart" value="${esc(sc.partName)}"></label>
          <label class="field">Subdivision
            <select id="scSub"><option value="4" ${sc.sub === 4 ? 'selected' : ''}>Binaire (4 par temps)</option><option value="3" ${sc.sub === 3 ? 'selected' : ''}>Ternaire (3 par temps)</option></select></label>
          <label class="field">Tempo<input type="number" id="scTempo" min="40" max="220" value="${sc.tempo}"></label>
          <label class="field">Signe du mestre<input type="text" id="scSign" value="${esc(sc.sign)}" placeholder="ex. poing fermé"></label>
        </div>
        ${rows.map((r, ri) => rowCard(r, ri)).join('')}
        <p class="small muted">Même instrument et même voix : les lignes se suivent. Voix 2, 3 ou 4 : elles se jouent en même temps (ex. Caixa 1 et Caixa 2).</p>
        <div class="row"><button class="btn ghost" data-act="addrow">Ajouter une ligne</button></div>
        <div class="row" style="margin:16px 0 28px">
          <button class="btn red" data-act="scanplay" id="scanPlay">${engine.playing ? 'Arrêter' : 'Écouter'}</button>
          <button class="btn dark" data-act="scansave">Valider et enregistrer</button>
        </div>
      </div>
    </div>
  </div>`;
}

function rowCard(r, ri) {
  const opts = `<option value="duo" ${r.inst === 'duo' ? 'selected' : ''}>Graves et aigus (■ poum, ✕ tchac)</option>` + [...GROUPS.filter(g => g.id !== 'mestre'), ...INSTRUMENTS].map(i => `<option value="${i.id}" ${r.inst === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('');
  const beats = parseBeats(r.pattern);
  return `<div class="rowcard ${r.off ? 'voice off' : ''}">
    <div class="row">
      <label class="field" style="flex:1">Ligne ${ri + 1} : instrument<select data-act="rowinst" data-r="${ri}">${opts}</select></label>
      <label class="field">Voix<select data-act="rownum" data-r="${ri}" title="Deux lignes du même instrument et de la même voix se suivent. Une autre voix se joue en même temps.">${[1, 2, 3, 4].map(n => `<option ${n === (r.num || 1) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    </div>
    <div class="cells editor">${beats.map((b, bi) => `<div class="beat ${bi % 4 === 0 ? 'bar1' : ''}">${b.map((st, i) => `<button class="c k-${st}" data-act="scell" data-r="${ri}" data-b="${bi}" data-i="${i}">${GLYPH[st] || ''}</button>`).join('')}</div>`).join('')}</div>
    <div class="row" style="margin-top:6px">
      <button class="btn sm ghost" data-act="rowbeat" data-r="${ri}" data-d="1">+ temps</button>
      <button class="btn sm ghost" data-act="rowbeat" data-r="${ri}" data-d="-1">− temps</button>
      <button class="btn sm ghost" data-act="rowoff" data-r="${ri}">${r.off ? 'Inclure' : 'Ignorer cette ligne'}</button>
      <span class="small muted">${beats.length} temps</span>
    </div>
  </div>`;
}

async function loadImage(file) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  await img.decode();
  const s = Math.min(1, MAXW / img.naturalWidth);
  const w = Math.round(img.naturalWidth * s), h = Math.round(img.naturalHeight * s);
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, w, h);
  URL.revokeObjectURL(url);
  const d = g.getImageData(0, 0, w, h).data;
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) gray[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  return { cv, gray, w, h };
}

function drawOverlay() {
  const sc = state.scan;
  const cv = $('#scanCanvas');
  if (!cv || !sc?.img) return;
  cv.width = sc.img.w; cv.height = sc.img.h;
  const g = cv.getContext('2d');
  g.drawImage(sc.img.cv, 0, 0);
  g.lineWidth = 2;
  sc.result.rows.forEach((r, ri) => {
    g.fillStyle = '#d90a16';
    g.font = 'bold 22px sans-serif';
    if (r.groups[0]) g.fillText(String(ri + 1), Math.max(2, r.groups[0].x0 - 26), r.y + 18);
    for (const gr of r.groups) {
      g.strokeStyle = 'rgba(217,10,22,.85)';
      g.strokeRect(gr.x0 - 3, gr.beamY - 4, gr.x1 - gr.x0 + 6, Math.max(...gr.notes.map(n => n.end)) - gr.beamY + 10);
      for (const n of gr.notes) {
        if (!n.head) continue;
        g.fillStyle = n.head.kind === 's' ? '#0050ff' : n.head.kind === 'x' ? '#ff8a00' : '#00a650';
        const b = n.head.box;
        g.beginPath(); g.arc((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 6, 0, 7); g.fill();
      }
    }
  });
}

export async function afterRender() { drawOverlay(); }

function readForm() {
  const sc = state.scan;
  if (!sc) return;
  sc.songId = $('#scSong')?.value || '';
  sc.name = $('#scName')?.value || sc.name;
  sc.kind = $('#scKind')?.value || sc.kind;
  sc.partName = $('#scPart')?.value || sc.partName;
  sc.sub = +($('#scSub')?.value || sc.sub);
  sc.tempo = +($('#scTempo')?.value || sc.tempo);
  sc.sign = $('#scSign')?.value ?? sc.sign;
}

function buildSong() {
  readForm();
  const sc = state.scan;
  const existing = sc.songId ? getSong(sc.songId) : null;
  const song = existing ? structuredClone(existing) : {
    id: uid('scan'), name: sc.name || 'Morceau scanné', style: '', subdivision: sc.sub, beatsPerBar: 4,
    tempo: { default: sc.tempo, min: 40, max: 220 }, origin: 'scan', status: 'valide', parts: [], createdAt: Date.now(),
    notes: 'Créé par scan sur ce téléphone.',
  };
  const part = {
    id: uid('p'), kind: sc.kind, name: sc.partName || KINDS[sc.kind],
    sign: sc.sign ? { text: sc.sign } : undefined,
    voices: sc.rows.filter(r => !r.off).flatMap(r => {
      if (r.inst !== 'duo') return [{ id: uid('v'), inst: r.inst, num: r.num || 1, pattern: r.pattern }];
      const d = splitDuo(r.pattern);
      return [{ id: uid('v'), inst: 'graves', pattern: d.graves }, { id: uid('v'), inst: 'aigus', pattern: d.aigus }];
    }),
  };
  // les lignes d'un même instrument se suivent (plusieurs systèmes) : on les concatène
  const merged = [];
  for (const v of part.voices) {
    const prev = merged.find(m => m.inst === v.inst && m.num === v.num);
    if (prev) prev.pattern += ' | ' + v.pattern; else merged.push(v);
  }
  merged.forEach(v => delete v.num);
  part.voices = merged;
  return { song, part };
}

export async function onAction(act, el) {
  const sc = state.scan;
  switch (act) {
    case 'scanreset':
      engine.stop();
      state.scan = null;
      return 'render';
    case 'addrow':
      readForm();
      sc.rows.push(blankRow('tamborim', sc.sub));
      return 'render';
    case 'rowoff':
      readForm();
      sc.rows[+el.dataset.r].off = !sc.rows[+el.dataset.r].off;
      return 'render';
    case 'rowbeat': {
      readForm();
      const r = sc.rows[+el.dataset.r];
      const b = parseBeats(r.pattern);
      if (+el.dataset.d > 0) b.push(Array(sc.sub).fill('.')); else if (b.length > 1) b.pop();
      r.pattern = beatsToPattern(b);
      return 'render';
    }
    case 'scell': {
      const r = sc.rows[+el.dataset.r];
      const b = parseBeats(r.pattern);
      const bi = +el.dataset.b, i = +el.dataset.i;
      const cyc = r.inst === 'duo' ? ['.', 's', 'x', '2'] : CYCLES[instrument(r.inst).family] || CYCLES.group;
      const nxt = cyc[(cyc.indexOf(b[bi][i]) + 1) % cyc.length];
      b[bi][i] = nxt;
      r.pattern = beatsToPattern(b);
      el.textContent = GLYPH[nxt] || '';
      el.className = `c k-${nxt}`;
      if (nxt !== '.' && r.inst !== 'duo') preview(r.inst, nxt);
      if (r.inst === 'duo') { if ('s2'.includes(nxt)) preview('graves', 's'); if ('x2'.includes(nxt)) preview('aigus', 'x'); }
      return true;
    }
    case 'scanplay': {
      if (engine.playing) { engine.stop(); el.textContent = 'Écouter'; return true; }
      audioCtx();
      const { song, part } = buildSong();
      song.subdivision = sc.sub;
      if (!part.voices.length) { toast('Aucune ligne à jouer'); return true; }
      engine.muted = new Set();
      engine.metronome = false;
      engine.setTempo(sc.tempo);
      engine.onEnd = null;
      engine.start(loopConductor(song, { ...part, kind: 'tourne' }, { level: 'base' }));
      el.textContent = 'Arrêter';
      return true;
    }
    case 'scansave': {
      engine.stop();
      const { song, part } = buildSong();
      if (!part.voices.length) { toast('Aucune ligne à enregistrer'); return true; }
      song.parts.push(part);
      await saveSong(song);
      state.scan = null;
      toast('Partition enregistrée sur ce téléphone');
      state.scanFor = null;
      state.scanDuo = null;
      return { go: `editeur--${song.id}--${part.id}` };
    }
  }
  return false;
}

export async function onChange(el) {
  if (el.dataset.act === 'scanfile' && el.files[0]) {
    toast('Analyse de la partition…');
    await new Promise(r => setTimeout(r, 30));
    const img = await loadImage(el.files[0]);
    const t0 = performance.now();
    const result = analyze(img.gray, img.w, img.h);
    const sub = result.subdivision || 4;
    const rows = result.rows.map((r, i) => {
      const lens = r.groups.flatMap(g => g.notes.filter(n => n.head).map(n => n.long));
      const agogo = lens.some(Boolean) && lens.some(l => !l);
      const hasS = r.groups.some(g => g.notes.some(n => n.head?.kind === 's'));
      const inst = state.scanDuo ? 'duo' : agogo ? 'agogo' : hasS ? 'surdo' : 'caixa';
      return { inst, pattern: readRow(r, inst), raw: r };
    });
    state.scan = newScan({ rows: rows.length ? rows : [blankRow(state.scanDuo ? 'duo' : 'surdo', sub)], img, result, sub, found: result.groups.length, ms: performance.now() - t0 });
    if (!rows.length) toast('Aucune grille reconnue : complète la grille à la main ou reprends la photo.');
    return 'render';
  }
  if (el.dataset.act === 'rowinst') {
    readForm();
    const r = state.scan.rows[+el.dataset.r];
    r.inst = el.value;
    if (r.raw) r.pattern = readRow(r.raw, r.inst);
    else if (r.inst === 'duo') r.pattern = toDuo(r.pattern);
    return 'render';
  }
  if (el.dataset.act === 'rownum') { state.scan.rows[+el.dataset.r].num = +el.value; return true; }
  if (el.id === 'scSub') {
    readForm();
    return true;
  }
  return false;
}

// Partition à deux sons : ■ = grave, toute autre frappe = aigu.
const toDuo = p => p.replace(/[^|\s.]/g, c => ('sS2'.includes(c) ? (c === '2' ? '2' : 's') : 'x'));
const readRow = (raw, inst) => (inst === 'duo' ? toDuo(rowToPattern(raw, 'surdo')) : rowToPattern(raw, instrument(inst).family));

function newScan(extra) {
  if (state.scanDuo) extra = { kind: 'break', partName: state.scanDuo.name, sign: state.scanDuo.sign, tempo: getSong(state.scanFor)?.tempo?.default || 120, ...extra };
  return { name: '', kind: 'tourne', partName: 'Tourne', sub: 4, tempo: 120, sign: '', songId: state.scanFor || '', found: 0, ...extra };
}

function blankRow(inst, sub = 4) {
  return { inst, pattern: Array.from({ length: 8 }, () => '.'.repeat(sub)).join(' ') };
}
