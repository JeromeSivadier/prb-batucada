// Partition depuis un audio : enregistrement au micro ou fichier, repérage des passages répétés,
// lecture proposée, corrections (sensibilité, premier temps, frappes), écoute comparée, puis envoi à l'éditeur.

import { engine, audioCtx, decode, instrumentVolume, setInstrumentVolume } from '../audio.js';
import { settings } from '../store.js';
import { detectOnsets, detectHits, looksPlayed, labelHits, kindsOf, readHits, takesOf, mergeSibilants, findPassages, readPassage, readOnce, readBreak, classify, classifyDuo, toPattern } from '../transcribe.js';
import { INSTRUMENTS, GROUPS, instrument, CYCLES, STROKES, GLYPH } from '../instruments.js';
import { parseBeats, compilePart, splitDuo } from '../model.js';
import { esc, ICONS, toast, dialog } from '../ui.js';

const MAX_S = 180;
const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>';

// Frappes par défaut : [grave ou unique, aiguë]
const DEFAULTS = { surdo: ['s', 'x'], caixa: ['o', 'x'], repique: ['o', 'x'], tamborim: ['x', 'x'], agogo: ['l', 'h'], chocalho: ['o', 'o'], timba: ['s', 'o'], group: ['o', 'x'] };

export function openAudioImport(opt) {
  const A = {
    step: 'source', buf: null, mono: null, onsets: [], passages: [], sel: null, readings: [], ri: 0, mi: -1, shift: 0,
    voice: true, sens: 0.5, timbres: 0, strokes: null, inst: opt.inst, level: '', dest: opt.target || 'new', useTempo: false, done: new Set(),
  };
  let rec = null, stream = null, tick = 0, src = null, raf = 0, startAt = 0, closed = false;

  const d = dialog('<div id="ai"></div>', el => el.classList.add('ed-audio'));
  const root = d.querySelector('#ai');
  d.addEventListener('close', () => { closed = true; stopPlay(); stopRec(true); });

  // --- source -----------------------------------------------------------------------------------
  const canRec = !!navigator.mediaDevices?.getUserMedia && 'MediaRecorder' in window;

  function render() {
    if (A.step === 'source') {
      root.innerHTML = `${head('Partition depuis un audio')}
        <p class="muted">${opt.duo ? 'Chante le break une fois, bien détaché : « poum » pour les graves, « tchac » pour les aigus. Un surdo et une caisse marchent aussi.' : 'Un seul instrument, ou le rythme chanté. Répète le motif au moins deux fois : l’appli s’en sert pour trouver le tempo et corriger les frappes manquées.'}</p>
        ${canRec ? `<button class="ai-rec" data-x="rec" aria-pressed="${!!rec}">${rec ? ICONS.stop : MIC}<span id="aiTime">${rec ? '0:00' : 'Enregistrer'}</span></button><div class="ai-level"><i id="aiLevel"></i></div>` : '<div class="notice">Le micro n’est pas accessible ici. L’import d’un fichier marche partout.</div>'}
        <div class="row" style="justify-content:center"><label class="btn">Choisir un fichier audio ou vidéo<input type="file" accept="audio/*,video/*" id="aiFile" hidden></label></div>`;
      return;
    }
    if (A.step === 'wait') { root.innerHTML = `${head('Partition depuis un audio')}<p class="empty">Analyse du rythme…</p>`; return; }
    renderResult();
  }
  const head = t => `<div class="ai-head"><h2>${t}</h2><button class="btn sm ghost" data-x="close">Fermer</button></div>`;

  async function startRec() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch { toast('Micro refusé. Autorise-le dans les réglages du navigateur, ou importe un fichier.'); return; }
    if (closed) { stream.getTracks().forEach(t => t.stop()); return; }
    const chunks = [];
    rec = new MediaRecorder(stream);
    rec.ondataavailable = e => chunks.push(e.data);
    rec.onstop = () => {
      const cancel = rec.cancelled;
      rec = null;
      clearInterval(tick);
      stream.getTracks().forEach(t => t.stop());
      if (!cancel) load(new Blob(chunks));
    };
    const ctx = audioCtx(), an = ctx.createAnalyser(), data = new Float32Array(1024);
    ctx.createMediaStreamSource(stream).connect(an);
    an.fftSize = 1024;
    const t0 = performance.now();
    rec.start();
    render();
    tick = setInterval(() => {
      const s = (performance.now() - t0) / 1000, t = root.querySelector('#aiTime'), l = root.querySelector('#aiLevel');
      an.getFloatTimeDomainData(data);
      if (t) t.textContent = `${clock(s)} · toucher pour terminer`;
      if (l) l.style.width = Math.min(100, 140 * Math.max(...data.map(Math.abs))) + '%';
      if (s > MAX_S) rec?.stop();
    }, 80);
  }
  function stopRec(cancel) { if (rec) { rec.cancelled = cancel; rec.stop(); } }

  async function load(blob) {
    A.step = 'wait';
    render();
    await new Promise(r => setTimeout(r, 40));
    try { A.buf = await decode(await blob.arrayBuffer()); } catch { toast('Ce fichier ne contient pas d’audio lisible.'); A.step = 'source'; render(); return; }
    if (closed) return;
    const n = Math.min(A.buf.length, MAX_S * A.buf.sampleRate);
    if (n < A.buf.length) toast('Fichier long : seules les 3 premières minutes sont analysées.');
    A.mono = new Float32Array(n);
    for (let c = 0; c < A.buf.numberOfChannels; c++) { const x = A.buf.getChannelData(c); for (let i = 0; i < n; i++) A.mono[i] += x[i] / A.buf.numberOfChannels; }
    A.raw = detectOnsets(A.mono, A.buf.sampleRate).onsets;
    A.hits = detectHits(A.mono, A.buf.sampleRate);
    A.sep = labelHits(A.hits);
    A.voice = !!opt.duo || !looksPlayed(A.hits);
    analyse();
    A.step = 'result';
    if (!A.onsets.length) { toast('Aucune frappe entendue. Enregistre plus près, ou plus fort.'); A.step = 'source'; }
    render();
  }

  // --- analyse ----------------------------------------------------------------------------------
  const played = () => !A.voice && !opt.duo;
  function filterOnsets() {
    const k = 1.6 - 1.2 * A.sens; // curseur : à droite, on garde aussi les frappes les plus douces
    if (played()) { A.onsets = A.hits.filter(o => o.strength > 0.15 * k && o.level > 0.1 * k); return; }
    A.onsets = (A.voice ? mergeSibilants(A.raw) : A.raw).filter(o => o.strength > 0.12 * k && o.level > 0.15 * k);
  }
  function analyse() {
    filterOnsets();
    // un break se lit d'un bloc : ses mesures se ressemblent, sans être des répétitions
    A.passages = opt.duo ? [] : played() ? takesOf(A.onsets) : findPassages(A.onsets);
    if (played() && A.passages.length === 1) A.passages = [];
    A.done.clear();
    if (A.passages.length) pick(A.passages[0], 0); else pickRange(0, A.mono.length / A.buf.sampleRate);
  }
  function pick(p, i) {
    A.sel = { from: p.start, to: p.end, passage: p, i };
    A.shift = 0;
    read();
  }
  function pickRange(from, to) {
    const inside = A.onsets.filter(o => o.t >= from && o.t <= to);
    if (opt.duo || played()) { A.sel = { from, to, passage: null, i: -1 }; A.shift = 0; read(); return; }
    // une sélection à la main contient peut-être un motif répété
    const p = findPassages(inside, { minSim: 0.65 }).sort((a, b) => b.score - a.score)[0];
    const full = p && p.end - p.start > 0.6 * ((inside.at(-1)?.t ?? to) - (inside[0]?.t ?? from));
    A.sel = { from, to, passage: full ? p : null, i: -1 };
    A.shift = 0;
    read();
  }
  function read() {
    const inside = A.onsets.filter(o => o.t >= A.sel.from - 0.06 && o.t <= A.sel.to + 0.06);
    const o = { sub: opt.sub, tempo: opt.tempo };
    A.mi = -1;
    A.readings = (played() ? readHits(inside, { ...o, perBar: opt.perBar }) : opt.duo ? readBreak(inside, { ...o, perBar: opt.perBar }) : A.sel.passage ? readPassage(A.onsets, A.sel.passage, o) : readOnce(inside, o)).filter(r => r.notes.length).slice(0, 4);
    A.ri = 0;
  }
  const muteNow = () => !opt.duo && instrumentVolume(A.inst) < 0.05;
  const reading = () => A.readings[A.ri]?.motifs?.[A.mi] || A.readings[A.ri];
  const fam = () => instrument(A.inst).family;
  // Une ligne à remplacer garde sa frappe la plus courante ; sinon, la frappe usuelle de l'instrument.
  const strokesNow = () => {
    const def = DEFAULTS[fam()] || DEFAULTS.group, main = opt.lines.find(l => l.id === A.dest)?.main;
    return A.strokes || (main && main !== def[0] && fam() !== 'agogo' ? [main, def.find(s => s !== main) || main] : def);
  };
  function result() {
    const r = reading();
    if (!r) return null;
    const c = opt.duo ? classifyDuo(r.notes) : classify(r.notes, A.timbres);
    if (played()) {
      // sans choix de l'utilisateur, on garde les sons que l'enregistrement distingue vraiment
      const two = A.timbres ? A.timbres > 1 : A.sep > 3.2, soft = CYCLES[fam()].includes('g') && (!A.timbres || A.timbres === 3);
      const labels = kindsOf(r.notes, { two, soft }), st = [...strokesNow().slice(0, 2), A.strokes?.[2] || 'g'];
      return { r, two, three: soft && (labels.includes(2) || r.notes.some(n => n.double)), canSoft: CYCLES[fam()].includes('g'), strokes: st, pattern: toPattern(r, { sub: opt.sub, strokes: st, labels, shift: A.shift, perBar: opt.perBar, doubles: soft }) };
    }
    const st = opt.duo ? (A.swap ? ['x', 's'] : ['s', 'x']) : strokesNow();
    return { r, two: c.classes === 2, strokes: st, pattern: toPattern(r, { sub: opt.sub, strokes: st, labels: c.labels, shift: A.shift, perBar: opt.perBar }) };
  }

  // --- écran de résultat ------------------------------------------------------------------------
  function renderResult() {
    const res = result();
    const bpm = r => Math.round(r.bpm);
    const strokeSel = (k, v) => `<select data-k="${k}">${CYCLES[fam()].filter(s => s !== '.').map(s => `<option value="${s}" ${s === v ? 'selected' : ''}>${GLYPH[s]} ${esc((STROKES[s].label || '').replace(/\s*\(.*\)/, ''))}</option>`).join('')}</select>`;
    const y = d.scrollTop;
    root.innerHTML = `${head('Partition depuis un audio')}
      <canvas class="ai-wave" id="aiWave" aria-label="Forme d’onde : glisser pour choisir un extrait"></canvas>
      <div class="row ai-pass">${A.passages.map((p, i) => `<button class="btn sm" data-x="pass" data-i="${i}" aria-pressed="${A.sel.i === i}">${played() ? 'Prise' : 'Passage'} ${i + 1} · ${clock(p.start)}${A.done.has(i) ? ' ✓' : ''}</button>`).join('')}
        <button class="btn sm ghost" data-x="all" aria-pressed="${A.sel.i === -1 && A.sel.from === 0}">Tout l’audio</button></div>
      <p class="small muted">${opt.duo ? '' : played() ? 'Instrument joué : toute la prise est lue d’un bloc. ' : A.passages.length ? `${A.passages.length} motif${A.passages.length > 1 ? 's répétés trouvés' : ' répété trouvé'}. ` : 'Aucun motif répété trouvé. '}Glisse sur l’onde pour choisir un autre extrait.</p>
      ${res ? `<div class="ai-grid">${gridHTML(res.pattern)}</div>
      <div class="row"><button class="btn dark" data-x="play" data-m="both">${A.playing === 'both' ? 'Arrêter' : 'Comparer'}</button>
        <button class="btn" data-x="play" data-m="audio">${A.playing === 'audio' ? 'Arrêter' : 'Audio seul'}</button>
        <button class="btn" data-x="play" data-m="grid">${A.playing === 'grid' ? 'Arrêter' : 'Grille seule'}</button></div>
      ${muteNow() ? `<div class="notice">Le volume de « ${esc(instrument(A.inst).name)} » est à zéro dans les Réglages : la grille est muette. <button class="btn sm" data-x="unmute">Remettre le volume</button></div>` : ''}
      <div class="ai-set">
        <div><span class="field-t">Lecture du rythme</span><div class="row">${A.readings.map((r, i) => `<button class="btn sm" data-x="reading" data-i="${i}" aria-pressed="${A.ri === i}">${r.beats} temps à ${bpm(r)}</button>`).join('')}</div></div>
        ${A.readings[A.ri].motifs?.length ? `<div><span class="field-t">Garder</span><div class="row"><button class="btn sm" data-x="motif" data-i="-1" aria-pressed="${A.mi < 0}">Toute la prise</button>${A.readings[A.ri].motifs.map((m, i) => `<button class="btn sm" data-x="motif" data-i="${i}" aria-pressed="${A.mi === i}">Mesure jouée ${m.times} fois · ${clock(m.start)}</button>`).join('')}</div></div>` : ''}
        <div><span class="field-t">Premier temps</span><div class="row"><button class="btn sm" data-x="shift" data-d="-1">← Avancer</button><button class="btn sm" data-x="shift" data-d="1">Retarder →</button></div></div>
        <label class="field">Sensibilité (à droite : garde les frappes douces)<input type="range" id="aiSens" min="0" max="1" step="0.05" value="${A.sens}"></label>
        <div><span class="field-t">Source</span><div class="row"><button class="btn sm" data-x="src" data-v="1" aria-pressed="${A.voice}">Voix</button><button class="btn sm" data-x="src" data-v="" aria-pressed="${!A.voice}">Instrument</button></div></div>
        ${opt.duo ? '<div><span class="field-t">■ poum, ✕ tchac</span><div class="row"><button class="btn sm" data-x="swap">Inverser grave et aigu</button></div></div>' : `<div><span class="field-t">Frappes différentes</span><div class="row"><button class="btn sm" data-x="tim" data-n="1" aria-pressed="${!res.two && !res.three}">Une seule</button><button class="btn sm" data-x="tim" data-n="2" aria-pressed="${res.two && !res.three}">Deux</button>${res.canSoft ? `<button class="btn sm" data-x="tim" data-n="3" aria-pressed="${res.two && res.three}">Trois</button>` : ''}</div></div>
        <div class="grid2"><label class="field">${res.two ? (played() ? 'Frappe pleine' : 'Son grave ou sourd') : 'Frappe'}${strokeSel(0, res.strokes[0])}</label>${res.two ? `<label class="field">${played() ? 'Son clair (main, rim)' : 'Son aigu ou clair'}${strokeSel(1, res.strokes[1])}</label>` : ''}${res.three ? `<label class="field">Léger ou rebond${strokeSel(2, res.strokes[2])}</label>` : ''}</div>`}
      </div>
      <div class="ai-dest">
        ${opt.duo ? '' : `<label class="field">Où la mettre<select id="aiDest"><option value="new">Nouvelle ligne</option>${opt.lines.map(l => `<option value="${esc(l.id)}" ${A.dest === l.id ? 'selected' : ''}>Remplacer « ${esc(l.name)} »</option>`).join('')}</select></label>`}
        ${A.dest === 'new' && !opt.duo ? `<div class="grid2"><label class="field">Instrument<select id="aiInst">${[...INSTRUMENTS, ...GROUPS].map(i => `<option value="${i.id}" ${A.inst === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></label>
        <label class="field">Niveau<select id="aiLevel2"><option value="">Tous les niveaux</option><option value="base" ${A.level === 'base' ? 'selected' : ''}>Base</option><option value="avance" ${A.level === 'avance' ? 'selected' : ''}>Avancé</option></select></label></div>` : ''}
        <label class="ed-check"><input type="checkbox" id="aiTempo" ${A.useTempo ? 'checked' : ''}> Régler aussi le morceau sur ${bpm(res.r)} bpm (actuel : ${opt.tempo})</label>
        <div class="row"><button class="btn red" data-x="insert">Mettre dans la partition</button><button class="btn ghost" data-x="again">Autre enregistrement</button></div>
      </div>` : '<p class="empty">Pas assez de frappes dans cet extrait. Élargis la sélection ou monte la sensibilité.</p><label class="field">Sensibilité<input type="range" id="aiSens" min="0" max="1" step="0.05" value="' + A.sens + '"></label><div class="row"><button class="btn ghost" data-x="again">Autre enregistrement</button></div>'}`;
    d.scrollTop = y;
    wave();
  }
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  function gridHTML(pattern) {
    const beats = parseBeats(pattern), n = opt.perBar, bars = [];
    for (let b = 0; b < beats.length; b += n) bars.push(beats.slice(b, b + n));
    return bars.map((bar, i) => `<div class="ai-bar">${bar.map((bt, k) => `<span class="ed-beat ${bt.length > opt.sub ? 'fine' : ''}">${bt.map((s, j) => `<i class="ed-c" id="a${i * n + k}_${j}">${GLYPH[s] || ''}</i>`).join('')}</span>`).join('')}</div>`).join('');
  }

  // --- forme d'onde -----------------------------------------------------------------------------
  let drag = null;
  function wave(head = null) {
    const cv = root.querySelector('#aiWave');
    if (!cv) return;
    const css = getComputedStyle(cv), dpr = Math.min(2, devicePixelRatio || 1);
    const w = cv.clientWidth, h = cv.clientHeight, dur = A.mono.length / A.buf.sampleRate;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const X = t => (t / dur) * w;
    const red = css.getPropertyValue('--red'), ink = css.color;
    A.passages.forEach(p => { g.fillStyle = ink; g.globalAlpha = 0.08; g.fillRect(X(p.start), 0, X(p.end) - X(p.start), h); });
    const s = drag ? { from: Math.min(drag.a, drag.b), to: Math.max(drag.a, drag.b) } : A.sel;
    g.globalAlpha = 0.2; g.fillStyle = red; g.fillRect(X(s.from), 0, Math.max(1, X(s.to) - X(s.from)), h);
    g.globalAlpha = 1;
    if (!A.peaks || A.peaks.length !== w) {
      const k = A.mono.length / w;
      A.peaks = Float32Array.from({ length: w }, (_, x) => { let m = 0; for (let i = Math.floor(x * k), e = Math.min(A.mono.length, (x + 1) * k); i < e; i += 4) m = Math.max(m, Math.abs(A.mono[i])); return m; });
      const top = Math.max(...A.peaks) || 1;
      A.peaks = A.peaks.map(v => v / top);
    }
    g.fillStyle = ink;
    A.peaks.forEach((v, x) => { const y = Math.max(1, v * (h - 18)); g.fillRect(x, (h - 10 - y) / 2 + 2, 1, y); });
    g.fillStyle = red;
    A.onsets.forEach(o => g.fillRect(X(o.t) - 0.75, h - 9, 1.5, 9));
    if (head !== null) g.fillRect(X(head) - 1, 0, 2, h);
  }
  root.addEventListener('pointerdown', ev => {
    if (ev.target.id !== 'aiWave') return;
    ev.target.setPointerCapture(ev.pointerId);
    const t = timeAt(ev);
    drag = { a: t, b: t };
  });
  root.addEventListener('pointermove', ev => { if (drag) { drag.b = timeAt(ev); wave(); } });
  root.addEventListener('pointerup', () => {
    if (!drag) return;
    const a = Math.min(drag.a, drag.b), b = Math.max(drag.a, drag.b);
    drag = null;
    stopPlay();
    if (b - a > 0.4) pickRange(a, b);
    else { const i = A.passages.findIndex(p => a >= p.start && a <= p.end); if (i >= 0) pick(A.passages[i], i); }
    render();
  });
  root.addEventListener('pointercancel', () => { drag = null; });
  const timeAt = ev => { const r = root.querySelector('#aiWave').getBoundingClientRect(); return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * (A.mono.length / A.buf.sampleRate); };

  // --- écoute -----------------------------------------------------------------------------------
  function stopPlay() {
    if (engine.playing) engine.stop();
    try { src?.stop(); } catch { /* déjà arrêté */ }
    src = null;
    cancelAnimationFrame(raf);
    A.playing = null;
  }
  function play(mode) {
    const was = A.playing;
    stopPlay();
    if (was === mode) { render(); return; }
    const res = result();
    if (!res) return;
    const { r, pattern } = res, ctx = audioCtx();
    const two = opt.duo && splitDuo(pattern);
    const voices = two ? [{ id: 'ai', inst: 'graves', pattern: two.graves }, { id: 'ai2', inst: 'aigus', pattern: two.aigus }] : [{ id: 'ai', inst: A.inst, pattern }];
    engine.muted = new Set(mode === 'audio' ? ['ai', 'ai2'] : []);
    engine.metronome = false;
    engine.onEnd = null;
    engine.setTempo(r.bpm);
    const song = { subdivision: opt.sub, beatsPerBar: opt.perBar, parts: [] };
    engine.start({ next() { const c = compilePart(song, { kind: 'tourne', voices }, {}); return { key: 'ai', part: null, length: c.length, events: c.events }; } });
    startAt = engine.anchorTime;
    const cell = r.len / r.cells, span = Math.min(A.buf.duration - r.start, r.len * r.reps);
    const offset = (((-A.shift % r.cells) + r.cells) % r.cells) * cell;
    if (mode !== 'grid') {
      src = ctx.createBufferSource();
      src.buffer = A.buf;
      src.loop = true;
      src.loopStart = r.start;
      src.loopEnd = r.start + span;
      const g = ctx.createGain();
      g.gain.value = 0.9;
      src.connect(g).connect(ctx.destination);
      src.start(startAt, r.start + Math.min(offset, span - 0.01));
    }
    A.playing = mode;
    render();
    let lit = null;
    const beatLen = parseBeats(pattern).map(x => x.length);
    const frame = () => {
      if (!A.playing) return;
      raf = requestAnimationFrame(frame);
      const el = ctx.currentTime - startAt;
      if (el < 0) return;
      wave(r.start + ((el + offset) % span));
      const b = (el * r.bpm) / 60 % r.beats, i = Math.floor((b % 1) * (beatLen[Math.floor(b)] || opt.sub));
      const c = root.querySelector(`#a${Math.floor(b)}_${i}`);
      if (c !== lit) { lit?.classList.remove('now'); c?.classList.add('now'); lit = c; }
    };
    frame();
  }

  // --- événements -------------------------------------------------------------------------------
  root.addEventListener('click', ev => {
    const el = ev.target.closest('[data-x]');
    if (!el) return;
    const x = el.dataset.x;
    if (x === 'close') { d.close(); return; }
    if (x === 'rec') { audioCtx(); rec ? rec.stop() : startRec(); return; }
    if (x === 'play') { play(el.dataset.m); return; }
    stopPlay();
    if (x === 'unmute') { setInstrumentVolume(A.inst, 1); settings.set('vol:' + A.inst, 1); play('grid'); return; }
    if (x === 'again') { A.step = 'source'; A.peaks = null; }
    else if (x === 'pass') pick(A.passages[+el.dataset.i], +el.dataset.i);
    else if (x === 'all') pickRange(0, A.mono.length / A.buf.sampleRate);
    else if (x === 'reading') { A.ri = +el.dataset.i; A.mi = -1; A.shift = 0; }
    else if (x === 'motif') { A.mi = +el.dataset.i; A.shift = 0; }
    else if (x === 'shift') A.shift += +el.dataset.d;
    else if (x === 'src') { A.voice = !!el.dataset.v; analyse(); }
    else if (x === 'swap') A.swap = !A.swap;
    else if (x === 'tim') A.timbres = +el.dataset.n;
    else if (x === 'insert') {
      const res = result();
      opt.onInsert({ pattern: res.pattern, inst: A.inst, level: A.dest === 'new' ? A.level : '', replace: A.dest === 'new' ? null : A.dest, bpm: A.useTempo ? Math.round(res.r.bpm) : null });
      if (A.useTempo) { opt.tempo = Math.round(res.r.bpm); A.useTempo = false; }
      if (A.sel.i >= 0) A.done.add(A.sel.i);
      const left = A.passages.findIndex((_, i) => !A.done.has(i));
      if (A.sel.i < 0 || left < 0) { toast('Ajouté à la partition'); d.close(); return; }
      // il reste un passage : on l'ouvre, prêt à devenir une nouvelle ligne
      toast(`Ajouté. Passage ${left + 1} : à ajouter aussi, ou ferme la fenêtre.`);
      const next = opt.lines[opt.lines.findIndex(l => l.id === A.dest) + 1];
      setDest(A.dest !== 'new' && next?.inst === A.inst ? next.id : 'new');
      pick(A.passages[left], left);
    }
    render();
  });
  function setDest(id) {
    A.dest = id;
    A.strokes = null;
    const l = opt.lines.find(x => x.id === id);
    if (l) A.inst = l.inst;
  }
  root.addEventListener('change', ev => {
    const el = ev.target;
    if (el.id === 'aiFile' && el.files[0]) { load(el.files[0]); return; }
    if (el.id === 'aiTempo') { A.useTempo = el.checked; return; }
    if (el.id === 'aiLevel2') { A.level = el.value; return; }
    stopPlay();
    if (el.id === 'aiDest') setDest(el.value);
    else if (el.id === 'aiInst') { A.inst = el.value; A.strokes = null; }
    else if (el.id === 'aiSens') {
      A.sens = +el.value;
      filterOnsets();
      const { from, to, passage, i } = A.sel;
      if (passage) { const s = A.shift; read(); A.shift = s; A.sel = { from, to, passage, i }; } else if (played() && i >= 0) { read(); } else pickRange(from, to);
    } else if (el.dataset.k !== undefined) { const st = [...strokesNow()]; if (played()) st[2] ??= 'g'; st[+el.dataset.k] = el.value; A.strokes = st; }
    render();
  });

  render();
}
