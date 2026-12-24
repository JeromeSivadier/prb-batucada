// Moteur audio : synthèse des frappes (Web Audio, aucun fichier son requis),
// remplacement par des samples enregistrés ou importés, et séquenceur à anticipation.

import { instrument, GROUPS, RECORD, wordKey } from './instruments.js';
import { velocity } from './model.js';
import { rendering } from './rendering.js';

let ctx = null;
let master, comp, noiseBuf;
const instGain = new Map();
const SURDOS = ['surdo-marc', 'surdo-contra', 'surdo-centre'];
const samples = new Map(); // clé "inst:frappe" (frappes de RECORD) -> AudioBuffer

// Sons livrés avec l'appli (dossier sons/), joués tant que l'utilisateur n'a pas mis les siens.
// Repique : baguette en bois (o), main qui claque (x) et rebond de baguette (g), tirés d'un enregistrement du mestre.
// Caixa : trois frappes différentes d'une vraie caisse, timbre compris (le « dzz » des fils sur la peau).
const BUNDLED = { 'caixa:o': 0.32, 'repique:o': 0.5, 'repique:x': 0.5, 'repique:g': 0.5, 'voix:luz': 0.9 }; // clé -> niveau
const VARIANTS = { 'caixa:o': 3 }; // prises différentes de la même frappe, jouées à tour de rôle
const bundled = new Map(); // clé -> prises
let turn = 0;
const take = key => { const l = bundled.get(key); return l[turn++ % l.length]; };
export async function loadBundled() {
  const dec = new OfflineAudioContext(1, 1, 44100); // décode sans attendre un geste de l'utilisateur
  await Promise.all(Object.keys(BUNDLED).map(async key => {
    try {
      const files = Array.from({ length: VARIANTS[key] || 1 }, (_, i) => `./sons/${key.replace(':', '-')}${i ? i + 1 : ''}.wav`);
      bundled.set(key, await Promise.all(files.map(async f => {
        const res = await fetch(f);
        if (!res.ok) throw new Error(f);
        return dec.decodeAudioData(await res.arrayBuffer());
      })));
    } catch { /* la synthèse prend le relais */ }
  }));
}

export function audioCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint: 'interactive' });
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(comp).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function bus(inst) {
  if (!instGain.has(inst)) {
    const g = ctx.createGain();
    g.connect(master);
    instGain.set(inst, g);
  }
  return instGain.get(inst);
}

export function setInstrumentVolume(inst, v) {
  audioCtx();
  bus(inst).gain.value = v;
  if (SURDOS.includes(inst)) bus('surdo').gain.value = SURDOS.reduce((a, i) => a + bus(i).gain.value, 0) / SURDOS.length;
}

export const instrumentVolume = inst => instGain.get(inst)?.gain.value ?? 1;

// Un enregistrement vide (micro coupé, fichier muet) rendrait l'instrument silencieux partout.
export function isSilent(buffer) {
  const d = buffer.getChannelData(0);
  for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > 0.01) return false;
  return true;
}

export function setSample(key, buffer) {
  if (buffer && isSilent(buffer)) return; // on garde le son synthétisé
  if (buffer) samples.set(key, buffer); else samples.delete(key);
}
export const clearSamples = () => samples.clear();
export const hasSample = key => samples.has(key);

export async function decode(arrayBuffer) {
  return await audioCtx().decodeAudioData(arrayBuffer.slice(0));
}

// --- briques de synthèse -------------------------------------------------

function env(g, t, peak, attack, decay) {
  g.gain.value = 0; // sinon le premier échantillon peut passer à plein volume (clic)
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone(out, t, { type = 'sine', f0, f1 = f0, sweep = 0.04, peak = 1, attack = 0.002, decay = 0.3 }) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + sweep);
  env(g, t, peak, attack, decay);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + attack + decay + 0.05);
}

function noise(out, t, { type = 'bandpass', f = 3000, q = 1, peak = 1, attack = 0.001, decay = 0.1, hp = 0 }) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const flt = ctx.createBiquadFilter();
  flt.type = type;
  flt.frequency.value = f;
  flt.Q.value = q;
  const g = ctx.createGain();
  env(g, t, peak, attack, decay);
  let node = s.connect(flt);
  if (hp) {
    const h = ctx.createBiquadFilter();
    h.type = 'highpass';
    h.frequency.value = hp;
    node = node.connect(h);
  }
  node.connect(g).connect(out);
  s.start(t, Math.random() * 0.5);
  s.stop(t + attack + decay + 0.05);
}

const SURDO_F = { 'surdo-marc': 55, 'surdo-contra': 68, 'surdo-centre': 86, surdo: 66 };

const SYNTH = {
  surdo(out, t, st, v, inst, ring = 1) {
    const f = SURDO_F[inst] || 66;
    if (st === 'x' || st === 'X') {
      tone(out, t, { f0: f * 2, f1: f, sweep: 0.03, peak: v, decay: 0.09 });
      noise(out, t, { type: 'lowpass', f: 900, peak: v * 0.5, decay: 0.03 });
      return;
    }
    const soft = st === 'o' || st === 'g';
    tone(out, t, { f0: f * 2.4, f1: f, sweep: 0.06, peak: v * (soft ? 0.6 : 1), decay: (soft ? 0.45 : 0.9) * ring });
    tone(out, t, { f0: f * 3.1, f1: f * 1.5, sweep: 0.05, peak: v * 0.15, decay: 0.2 });
    noise(out, t, { type: 'lowpass', f: 1400, peak: v * 0.35, decay: 0.025 });
  },
  caixa(out, t, st, v) {
    if (st === 'b') {
      tone(out, t, { type: 'square', f0: 1250, peak: v * 0.35, decay: 0.03 });
      noise(out, t, { f: 4500, q: 3, peak: v * 0.3, decay: 0.03 });
      return;
    }
    if (st === 'f') {
      SYNTH.caixa(out, t - 0.028, 'g', v * 0.4);
      st = 'O';
    }
    const rim = st === 'x' || st === 'X';
    noise(out, t, { f: rim ? 3800 : 2600, q: 0.7, peak: v * (rim ? 1 : 0.8), decay: rim ? 0.14 : 0.17, hp: 900 });
    tone(out, t, { type: 'triangle', f0: rim ? 420 : 240, f1: rim ? 380 : 200, peak: v * 0.45, decay: 0.05 });
    if (rim) tone(out, t, { type: 'square', f0: 1700, peak: v * 0.25, decay: 0.015 });
  },
  repique(out, t, st, v) {
    if (st === 'f') { SYNTH.repique(out, t - 0.028, 'g', v); st = 'O'; }
    const rim = st === 'x' || st === 'X';
    tone(out, t, { f0: rim ? 620 : 360, f1: rim ? 520 : 320, sweep: 0.03, peak: v * 0.8, decay: rim ? 0.12 : 0.22 });
    noise(out, t, { f: rim ? 4200 : 2800, q: 1.2, peak: v * (rim ? 0.7 : 0.35), decay: rim ? 0.06 : 0.05 });
  },
  tamborim(out, t, st, v) {
    tone(out, t, { type: 'triangle', f0: 980, f1: 820, sweep: 0.02, peak: v * 0.8, decay: st === 'o' ? 0.05 : 0.08 });
    noise(out, t, { f: 6000, q: 1.5, peak: v * 0.45, decay: 0.02 });
  },
  agogo(out, t, st, v) {
    const f = st === 'l' ? 830 : 1240;
    tone(out, t, { f0: f, peak: v * 0.55, decay: 0.38 });
    tone(out, t, { f0: f * 2.71, peak: v * 0.18, decay: 0.12 });
    tone(out, t, { type: 'square', f0: f * 4.2, peak: v * 0.05, decay: 0.01 });
  },
  chocalho(out, t, st, v) {
    noise(out, t, { type: 'highpass', f: 5500, q: 0.7, peak: v * 0.55, attack: 0.008, decay: 0.07 });
  },
  timba(out, t, st, v) {
    if (st === 'f') { SYNTH.timba(out, t - 0.028, 'g', v * 0.4); st = 'O'; }
    if (st === 's' || st === 'S') {
      tone(out, t, { f0: 160, f1: 85, sweep: 0.05, peak: v, decay: 0.35 });
    } else if (st === 'x' || st === 'X') {
      noise(out, t, { f: 1800, q: 0.8, peak: v * 0.8, decay: 0.07 });
      tone(out, t, { f0: 520, f1: 420, peak: v * 0.5, decay: 0.06 });
    } else {
      tone(out, t, { f0: 330, f1: 280, sweep: 0.03, peak: v * 0.8, decay: 0.16 });
    }
  },
  // Cri sans enregistrement : quelques voix de synthèse sur la voyelle du mot.
  voix(out, t, st, v, inst, ring, word = 'hé') {
    const w = word.toLowerCase();
    const V = /ou|u/.test(w) ? [360, 900] : /o|ô/.test(w) ? [480, 900] : /a|â/.test(w) ? [800, 1300] : /i/.test(w) ? [320, 2300] : [480, 1900];
    for (const [f, d] of [[165, 0], [196, 0.012], [294, 0.006], [330, 0.02]]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 1.08, t + d);
      o.frequency.linearRampToValueAtTime(f * 0.94, t + d + 0.3);
      V.forEach((F, i) => {
        const b = ctx.createBiquadFilter(), g = ctx.createGain();
        b.type = 'bandpass'; b.frequency.value = F; b.Q.value = 5;
        env(g, t + d, v * (i ? 0.3 : 0.5), 0.02, 0.32);
        o.connect(b).connect(g).connect(out);
      });
      o.start(t + d);
      o.stop(t + d + 0.4);
    }
  },
  click(out, t, st, v) {
    tone(out, t, { type: 'square', f0: st === 'O' ? 1800 : 1200, peak: v * 0.3, decay: 0.025 });
  },
};

// Sons des groupes de la partition ("aigus", "tous"...).
const GROUP_SOUND = {
  aigus: [['caixa', 0.6], ['tamborim', 0.5]],
  graves: [['surdo', 1], ['timba', 0.4]], // surdos et basse de la timba
  // « Tous » = tous les instruments frappent ensemble.
  tous: [['surdo', 0.8], ['caixa', 0.5], ['repique', 0.45], ['tamborim', 0.35], ['chocalho', 0.3], ['timba', 0.35]],
  mestre: [['repique', 0.9]],
};

// Niveau relatif des sons synthétisés : les caisses (bruit large bande) masquaient les autres.
const SYNTH_LEVEL = { caixa: 0.45, repique: 0.8 };

// Frappe absente -> son enregistré le plus proche, et transformation à lui appliquer.
// rate : hauteur ; decay : durée en s ; lp / hp : filtre passe-bas / passe-haut en Hz.
const DERIVE = {
  surdo: { x: [['s', { decay: 0.09, lp: 700 }]], o: [['s', { gain: 0.8, decay: 0.45 }]] },
  caixa: { x: [['o', { rate: 1.25, hp: 1200 }]], o: [['x', { rate: 0.85 }]], b: [['x', { decay: 0.05, hp: 1500 }], ['o', { rate: 1.4, decay: 0.05, hp: 2000 }]] },
  repique: { x: [['o', { rate: 1.5, decay: 0.12 }]], o: [['x', { rate: 0.7 }]] },
  tamborim: { o: [['x', { gain: 0.8, decay: 0.06 }]] },
  agogo: { l: [['h', { rate: 0.67 }]], h: [['l', { rate: 1.5 }]] },
  chocalho: { x: [['o', {}]] },
  timba: {
    s: [['o', { rate: 0.5, lp: 900 }], ['x', { rate: 0.35, lp: 700 }]],
    o: [['x', { rate: 0.65 }], ['s', { rate: 2, decay: 0.18 }]],
    x: [['o', { rate: 1.6, decay: 0.08, hp: 500 }], ['s', { rate: 3, decay: 0.07, hp: 500 }]],
  },
};

// Accents, notes fantômes et flas ne sont jamais des sons à part : seule la force de frappe change.
const plain = (fam, st) => {
  const s = st.toLowerCase();
  if (s === 'g' || s === 'f') return RECORD[fam]?.some(([k]) => k === 'o') ? 'o' : RECORD[fam]?.[0][0];
  if (RECORD[fam]?.some(([k]) => k === s) || DERIVE[fam]?.[s]) return s;
  return RECORD[fam]?.[0][0];
};

function findSample(inst, fam, st) {
  const s = plain(fam, st);
  if (samples.has(`${inst}:${s}`)) return [samples.get(`${inst}:${s}`), {}];
  for (const [src, fx] of DERIVE[fam]?.[s] || []) {
    if (samples.has(`${inst}:${src}`)) return [samples.get(`${inst}:${src}`), fx];
  }
  const own = `${inst}:${st === 'g' ? 'g' : s}`;
  if (bundled.has(own)) return [take(own), { gain: BUNDLED[own], live: true }];
  for (const [src, fx] of DERIVE[fam]?.[s] || []) {
    const key = `${inst}:${src}`;
    if (bundled.has(key)) return [take(key), { ...fx, gain: BUNDLED[key] * (fx.gain ?? 1), live: true }];
  }
  return null;
}

function playSample(out, t, buffer, v, { gain = 1, rate = 1, decay = 0, lp = 0, hp = 0, live = false } = {}) {
  if (live) {
    // Main humaine : jamais deux frappes identiques, et une frappe douce est aussi plus sourde.
    const r = k => (rendering.exact ? 1 : 1 + (Math.random() * 2 - 1) * k);
    if (!rendering.exact) t += Math.random() * 0.005;
    gain *= r(0.08);
    rate *= r(0.012);
    if (!lp && v < 0.6) lp = 2500 + 12000 * v;
  }
  t = Math.max(t, ctx.currentTime);
  const s = ctx.createBufferSource();
  s.buffer = buffer;
  s.playbackRate.value = rate;
  let node = s;
  for (const [type, f] of [['lowpass', lp], ['highpass', hp]]) {
    if (!f) continue;
    const flt = ctx.createBiquadFilter();
    flt.type = type;
    flt.frequency.value = f;
    node = node.connect(flt);
  }
  const g = ctx.createGain();
  g.gain.value = 0;
  g.gain.setValueAtTime(v * gain, t);
  if (decay) g.gain.setTargetAtTime(0.0001, t + decay * 0.3, decay * 0.25);
  node.connect(g).connect(out);
  s.start(t);
  if (decay) s.stop(t + decay * 2);
}

// Joue une frappe à l'instant t (temps du contexte audio).
// ring : part de la résonance gardée par les surdos (1 = entière).
// word : mot crié, pour l'instrument « voix ».
export function hit(inst, stroke, t, gainMul = 1, ring = 1, word = undefined) {
  audioCtx();
  if (stroke === '.' || stroke === '-') return;
  const v = velocity(stroke) * gainMul;
  const out = bus(inst);
  if (inst === 'voix') {
    const key = wordKey(word), buf = samples.get(key) || bundled.get(key)?.[0];
    if (buf) playSample(out, t, buf, gainMul, { gain: samples.has(key) ? 0.9 : BUNDLED[key] });
    else SYNTH.voix(out, t, stroke, gainMul, inst, 1, word);
    return;
  }
  if (GROUP_SOUND[inst]) {
    for (const [i, m] of GROUP_SOUND[inst]) hitInto(out, i, stroke, t, v * m, ring);
    return;
  }
  hitInto(out, inst, stroke, t, v, ring);
}

function hitInto(out, inst, stroke, t, v, ring) {
  const fam = inst === 'click' ? 'click' : instrument(inst).family;
  // « Surdos » sans précision : les surdos enregistrés jouent ensemble.
  const rec = inst === 'surdo' ? SURDOS.filter(i => samples.has(`${i}:s`)) : [inst];
  const found = rec.map(i => findSample(i, fam, stroke)).filter(Boolean);
  if (found.length) {
    const m = v / Math.sqrt(found.length);
    for (const [buf, fx] of found) {
      const f = ring < 1 && !fx.decay ? { ...fx, decay: 0.9 * ring } : fx;
      if (stroke === 'f') playSample(out, t - 0.028, buf, m * 0.4, f);
      playSample(out, t, buf, m, f);
    }
    return;
  }
  (SYNTH[fam] || SYNTH.caixa)(out, t, stroke, v * (SYNTH_LEVEL[fam] ?? 1), inst, ring);
}

export function preview(inst, stroke, word) {
  const c = audioCtx();
  hit(inst, stroke, c.currentTime + 0.02, 1, 1, word);
}

// --- séquenceur ----------------------------------------------------------
// Le "chef d'orchestre" (conductor) fournit les segments à jouer, l'un après l'autre :
//   next() -> { key, label, part, length (en temps), events: [{t, inst, stroke, voice}] } | null

export class Engine {
  constructor() {
    this.bpm = 120;
    this.muted = new Set();
    this.metronome = false;
    this.subdivision = 4; // 3 : le métronome fait aussi entendre les croches du ternaire
    this.playing = false;
    this.segments = []; // segments planifiés : { seg, startBeat }
    this.onEnd = null;
  }

  setTempo(bpm) {
    if (this.playing) {
      const now = ctx.currentTime;
      this.anchorBeat = this.beatAt(now);
      this.anchorTime = now;
    }
    this.bpm = bpm;
  }

  spb() { return 60 / this.bpm; }
  timeOf(beat) { return this.anchorTime + (beat - this.anchorBeat) * this.spb(); }
  beatAt(time) { return this.anchorBeat + (time - this.anchorTime) / this.spb(); }

  audible(voiceId, inst) {
    const base = voiceId?.split('@')[0];
    return !this.muted.has(base) && !this.muted.has('inst:' + inst);
  }

  start(conductor) {
    audioCtx();
    this.stop();
    this.conductor = conductor;
    this.anchorTime = ctx.currentTime + 0.12;
    this.anchorBeat = 0;
    this.segments = [];
    this.cursorBeat = 0; // fin du dernier segment planifié
    this.current = null;
    this.playing = true;
    this.lastMetro = -1;
    this.pull();
    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
  }

  stop() {
    clearInterval(this.timer);
    this.playing = false;
    if (ctx && instGain.size) {
      // coupe net ce qui a déjà été planifié
      for (const [inst, g] of instGain) {
        const v = g.gain.value;
        g.disconnect();
        const ng = ctx.createGain();
        ng.gain.value = v;
        ng.connect(master);
        instGain.set(inst, ng);
      }
    }
  }

  pull() {
    const seg = this.conductor.next();
    if (!seg) { this.current = null; return false; }
    this.current = { seg, startBeat: this.cursorBeat, idx: 0 };
    this.segments.push(this.current);
    if (this.segments.length > 8) this.segments.shift();
    this.cursorBeat += seg.length;
    return true;
  }

  tick() {
    if (!this.playing) return;
    const horizon = ctx.currentTime + 0.15;
    while (this.current) {
      const { seg, startBeat } = this.current;
      const evs = seg.events;
      while (this.current.idx < evs.length) {
        const e = evs[this.current.idx];
        const t = this.timeOf(startBeat + e.t);
        if (t > horizon) break;
        if (t >= ctx.currentTime - 0.05 && this.audible(e.voice, e.inst)) hit(e.inst, e.stroke, t, e.gain, e.ring, e.word);
        this.current.idx++;
      }
      if (this.current.idx < evs.length) break;
      if (this.timeOf(startBeat + seg.length) > horizon) break;
      if (!this.pull()) break;
    }
    // métronome
    if (this.metronome) {
      const bEnd = Math.floor(this.beatAt(horizon));
      for (let b = Math.max(this.lastMetro + 1, Math.ceil(this.beatAt(ctx.currentTime))); b <= bEnd; b++) {
        if (b < this.cursorBeat) {
          hit('click', b % 4 === 0 ? 'O' : 'o', this.timeOf(b));
          if (this.subdivision === 3) for (const k of [1, 2]) hit('click', 'o', this.timeOf(b + k / 3), 0.35);
        }
        this.lastMetro = b;
      }
    } else {
      this.lastMetro = Math.floor(this.beatAt(horizon));
    }
    if (!this.current && ctx.currentTime > this.timeOf(this.cursorBeat) + 0.3) {
      this.stop();
      this.onEnd?.();
    }
  }

  // Position audible : { seg, beat (dans le segment), abs }
  position() {
    if (!this.playing || !ctx) return null;
    const abs = this.beatAt(ctx.currentTime);
    for (let i = this.segments.length - 1; i >= 0; i--) {
      const s = this.segments[i];
      if (abs >= s.startBeat) return { seg: s.seg, beat: abs - s.startBeat, abs };
    }
    return { seg: this.segments[0]?.seg, beat: abs, abs };
  }
}

export const engine = new Engine();
export const groupMembers = id => GROUPS.find(g => g.id === id)?.members || [];
