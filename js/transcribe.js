// Transcription d'un audio (un instrument seul, ou un rythme chanté) en grille.
// Aucune dépendance et aucun accès au DOM : on lui donne des échantillons mono, il rend des frappes calées.
//
//   detectOnsets(samples, sampleRate)  -> { onsets: [{ t, strength, feat }] }
//   fitGrid(onsets, opts)              -> { sections: [{ notes: [{ onset, n }], period }], bpm }
//   toBars / findLoop / toPattern      -> grille écrite comme dans model.js

const HOP = 0.005; // pas d'analyse : 5 ms
const WIN = 1024;

// --- FFT réelle (radix 2, en place) ---------------------------------------
function makeFFT(n) {
  const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), rev = new Uint32Array(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = -Math.sin((2 * Math.PI * i) / n); }
  const bits = Math.log2(n);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
  const re = new Float32Array(n), im = new Float32Array(n);
  return frame => {
    for (let i = 0; i < n; i++) { re[i] = frame[rev[i]]; im[i] = 0; }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2, step = n / size;
      for (let s = 0; s < n; s += size) {
        for (let j = 0; j < half; j++) {
          const c = cos[j * step], d = sin[j * step], a = s + j, b = a + half;
          const tr = re[b] * c - im[b] * d, ti = re[b] * d + im[b] * c;
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
    }
    return { re, im };
  };
}

// Ramène à ~22 kHz : suffisant pour des percussions, et deux fois plus rapide.
function decimate(x, sr) {
  const k = Math.max(1, Math.floor(sr / 22000));
  if (k === 1) return { x, sr };
  const out = new Float32Array(Math.floor(x.length / k));
  for (let i = 0; i < out.length; i++) { let s = 0; for (let j = 0; j < k; j++) s += x[i * k + j]; out[i] = s / k; }
  return { x: out, sr: sr / k };
}

const median = a => { const b = [...a].sort((p, q) => p - q); return b.length ? b[b.length >> 1] : 0; };
const quantile = (a, q) => { const b = [...a].sort((p, r) => p - r); return b.length ? b[Math.min(b.length - 1, Math.floor(q * b.length))] : 0; };

// Bandes à largeur croissante, de 40 Hz à 10 kHz.
function bandsFor(sr) {
  const edges = Array.from({ length: 25 }, (_, i) => 40 * Math.pow(250, i / 24));
  const out = [];
  for (let i = 0; i < 24; i++) {
    const lo = Math.max(1, Math.floor((edges[i] * WIN) / sr)), hi = Math.max(lo + 1, Math.ceil((edges[i + 1] * WIN) / sr));
    if (hi < WIN / 2) out.push([lo, hi]);
  }
  return out;
}

export function detectOnsets(samples, sampleRate) {
  const { x, sr } = decimate(samples, sampleRate);
  const hop = Math.round(sr * HOP);
  const dt = hop / sr;
  const N = Math.max(0, Math.floor((x.length - WIN) / hop));
  const fft = makeFFT(WIN);
  const bands = bandsFor(sr);
  const win = Float32Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WIN));
  const frame = new Float32Array(WIN);
  const spec = [];           // énergie par bande
  const level = new Float32Array(N);
  for (let f = 0; f < N; f++) {
    for (let i = 0; i < WIN; i++) frame[i] = x[f * hop + i] * win[i];
    const { re, im } = fft(frame);
    const e = new Float32Array(bands.length);
    let tot = 0;
    bands.forEach(([lo, hi], b) => { let s = 0; for (let k = lo; k < hi; k++) s += re[k] * re[k] + im[k] * im[k]; e[b] = Math.sqrt(s / WIN); tot += s; });
    spec.push(e);
    level[f] = Math.sqrt(tot / WIN);
  }
  if (!N) return { onsets: [], dt, level };
  // Compression logarithmique au-dessus du bruit de fond : les frappes douces comptent, le souffle non.
  const floor = bands.map((_, b) => quantile(spec.map(e => e[b]), 0.2));
  const top = quantile(level, 0.98) || 1e-6;
  const lg = spec.map(e => e.map((v, b) => Math.log1p(v / (floor[b] * 1.5 + top * 0.02))));
  const LAG = 4;             // montée mesurée sur 20 ms (attaques de voix comprises)
  const flux = new Float32Array(N);
  for (let f = LAG; f < N; f++) {
    let s = 0;
    for (let b = 0; b < bands.length; b++) s += Math.max(0, lg[f][b] - lg[f - LAG][b]);
    flux[f] = s / bands.length;
  }
  const smooth = flux.map((_, i) => { let s = 0, n = 0; for (let k = -2; k <= 2; k++) if (flux[i + k] !== undefined) { s += flux[i + k]; n++; } return s / n; });
  const peak = quantile(smooth, 0.99) || 1;
  const cand = [];
  const R = Math.round(0.03 / dt), W = Math.round(0.15 / dt);
  for (let f = 1; f < N - 1; f++) {
    let ok = true;
    for (let k = Math.max(0, f - R); k <= Math.min(N - 1, f + R) && ok; k++) if (smooth[k] > smooth[f] || (smooth[k] === smooth[f] && k < f)) ok = false;
    if (!ok) continue;
    const loc = median(smooth.subarray(Math.max(0, f - W), f + W));
    const strength = (smooth[f] - loc) / peak;
    if (strength > 0.04) cand.push({ f, strength });
  }
  const onsets = cand.map(({ f, strength }) => {
    // niveau et timbre des 60 ms qui suivent
    const to = Math.min(N, f + Math.round(0.06 / dt));
    const e = new Float32Array(bands.length);
    let lv = 0;
    for (let k = f; k < to; k++) { bands.forEach((_, b) => { e[b] += spec[k][b]; }); lv = Math.max(lv, level[k]); }
    const sum = e.reduce((a, b) => a + b, 0) || 1;
    let end = f;
    while (end < N - 1 && end < f + 0.6 / dt && level[end] > lv * 0.25) end++;
    const centroid = e.reduce((a, v, b) => a + v * b, 0) / sum / bands.length;
    return { t: f * dt + (WIN / 2 / sr), strength, level: lv / top, feat: { centroid, decay: (end - f) * dt, shape: Array.from(e, v => v / sum) } };
  });
  // deux pics à moins de 55 ms : on garde le plus net (une syllabe « ts-a » fait souvent deux attaques)
  const out = [];
  for (const o of onsets) {
    const p = out[out.length - 1];
    if (p && o.t - p.t < 0.055) { if (o.strength > p.strength) out[out.length - 1] = o; } else out.push(o);
  }
  return { onsets: out, dt, level };
}

// Instrument à percussion : attaques franches, souvent serrées (rebonds de baguette, roulés) et de timbres variés.
// Fenêtre quatre fois plus courte que pour la voix, et timbre mesuré sur ce que la frappe ajoute
// à la résonance de la précédente.
const HWIN = 256;
export function detectHits(samples, sampleRate) {
  const { x, sr } = decimate(samples, sampleRate);
  const hop = Math.round(sr * 0.002), dt = hop / sr, N = Math.max(0, Math.floor((x.length - HWIN) / hop));
  if (N < 20) return [];
  const fft = makeFFT(HWIN), win = Float32Array.from({ length: HWIN }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / HWIN));
  const edges = [100, 500, 1200, 2500, 5000, 10000].map(f => Math.max(1, Math.round((f * HWIN) / sr)));
  const B = edges.length - 1, lg = Array.from({ length: N }, () => new Float32Array(B)), fr = new Float32Array(HWIN);
  let top = 0;
  for (let f = 0; f < N; f++) {
    for (let i = 0; i < HWIN; i++) fr[i] = x[f * hop + i] * win[i];
    const { re, im } = fft(fr);
    for (let b = 0; b < B; b++) { let s = 0; for (let k = edges[b]; k < edges[b + 1]; k++) s += re[k] * re[k] + im[k] * im[k]; lg[f][b] = s; top = Math.max(top, s); }
  }
  for (const e of lg) for (let b = 0; b < B; b++) e[b] = 10 * Math.log10(e[b] + top * 1e-6);
  // montée moyenne en dB sur 10 ms
  const LAG = 5, flux = new Float32Array(N);
  for (let f = LAG; f < N; f++) { let s = 0; for (let b = 0; b < B; b++) s += Math.max(0, lg[f][b] - lg[f - LAG][b]); flux[f] = s / B; }
  const R = Math.round(0.024 / dt), cand = [];
  for (let f = LAG; f < N - 1; f++) {
    if (flux[f] < 3.5) continue;
    let ok = true, lo = flux[f];
    for (let k = Math.max(0, f - R); k <= Math.min(N - 1, f + R) && ok; k++) { if (flux[k] > flux[f] || (flux[k] === flux[f] && k < f)) ok = false; lo = Math.min(lo, flux[k]); }
    if (ok && flux[f] - lo > 2.6) cand.push(f);
  }
  const big = makeFFT(WIN), bands = bandsFor(sr), hann = Float32Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WIN));
  const at = a => {
    const w = new Float32Array(WIN);
    let p = 0;
    for (let i = 0; i < WIN; i++) { const v = x[a + i] || 0; w[i] = v * hann[i]; p += w[i] * w[i]; }
    const { re, im } = big(w);
    return { e: bands.map(([lo, hi]) => { let s = 0; for (let k = lo; k < hi; k++) s += re[k] * re[k] + im[k] * im[k]; return s; }), rms: Math.sqrt(p / WIN) };
  };
  const hits = cand.map(f => {
    const a = f * hop + HWIN / 2 - Math.round(0.002 * sr);
    const post = at(a), pre = at(a - WIN);
    // la résonance d'avant a déjà un peu baissé : on en retire la moitié
    const e = post.e.map((v, b) => Math.sqrt(Math.max(v * 0.02, v - 0.5 * pre.e[b])));
    const sum = e.reduce((p, v) => p + v, 0) || 1;
    return { t: a / sr, flux: flux[f], rms: post.rms, gain: post.rms / (pre.rms + 1e-6), e, sum };
  });
  const ref = quantile(hits.map(h => h.rms), 0.75) || 1e-6;
  return hits.filter(h => h.rms > 0.04 * ref).map(h => ({
    t: h.t, strength: Math.min(1, h.flux / 20), level: h.rms / ref, hit: true,
    feat: { centroid: h.e.reduce((p, v, b) => p + v * b, 0) / h.sum / bands.length, decay: 0, shape: h.e.map(v => v / h.sum) },
  }));
}

// Voix : une consonne sifflante (« z », « s », « t ») s'entend juste avant la voyelle qui porte le rythme.
// On ne garde que la voyelle.
export function mergeSibilants(onsets) {
  const out = [];
  onsets.forEach((o, i) => {
    const n = onsets[i + 1], p = onsets[i - 1];
    const hiss = (a, b) => a && b && b.t - a.t < 0.125 && a.feat.centroid - b.feat.centroid > 0.2 && b.strength > a.strength * 0.8;
    if (hiss(o, n)) return;
    // fin de syllabe (« poum », « tchac ») : une petite attaque juste après une forte n'est pas une frappe
    const q = out[out.length - 1];
    if (q && o.t - q.t < 0.14 && o.strength < q.strength * 0.4 && o.level < q.level * 0.5) return;
    // la voyelle garde la trace de sa consonne : « tchac » reste ainsi bien plus clair que « poum »
    out.push(hiss(p, o) ? { ...o, attack: p.feat.centroid } : o);
  });
  return out;
}

// --- calage sur une grille --------------------------------------------------
// Suivi de pulsation par programmation dynamique : on cherche la suite de cases (doubles croches,
// ou croches de triolet) qui passe par le plus de frappes, en laissant le tempo flotter un peu.
// Ce que coûte un changement de tempo, et une case jouée un peu trop tôt ou trop tard.
const DRIFT = [0.3, 0.08];
export function fitGrid(onsets, { sub = 4, bpm = null, center = 110, minBpm = 50, maxBpm = 200 } = {}) {
  if (onsets.length < 2) return null;
  const FR = 0.01, t0 = onsets[0].t - 0.05, t1 = onsets[onsets.length - 1].t + 0.05;
  const N = Math.ceil((t1 - t0) / FR) + 1;
  const act = new Float32Array(N);
  for (const o of onsets) {
    const c = (o.t - t0) / FR, w = Math.sqrt(Math.min(1, o.strength));
    for (let k = Math.max(0, Math.floor(c - 6)); k <= Math.min(N - 1, c + 6); k++) act[k] = Math.max(act[k], w * Math.exp(-0.5 * ((k - c) / 2.2) ** 2));
  }
  // périodes candidates d'une case, en pas de 2,5 %
  const pMin = 60 / ((bpm ? bpm * 1.08 : maxBpm) * sub) / FR, pMax = 60 / ((bpm ? bpm * 0.92 : minBpm) * sub) / FR;
  const P = [];
  for (let p = pMin; p <= pMax * 1.001; p *= 1.025) P.push(p);
  const total = onsets.reduce((a, o) => a + Math.sqrt(Math.min(1, o.strength)), 0);
  const best = P.map(() => new Float32Array(N).fill(-1e9)), from = P.map(() => new Int32Array(N).fill(-1));
  // Une case vide coûte un peu : sinon une grille deux fois trop fine passerait toujours par toutes les frappes.
  const EMPTY = 0.2;
  for (let t = 0; t < N; t++) {
    for (let j = 0; j < P.length; j++) {
      let b = t <= 10 ? 0 : -1e9, bf = -1;
      for (let d = -1; d <= 1; d++) {
        const q = j + d;
        if (q < 0 || q >= P.length) continue;
        for (let e = -1; e <= 1; e++) {
          const pt = Math.round(t - P[j]) + e;
          if (pt < 0) continue;
          const v = best[q][pt] - (d ? DRIFT[0] : 0) - (e ? DRIFT[1] : 0);
          if (v > b) { b = v; bf = pt * P.length + q; }
        }
      }
      best[j][t] = b + act[t] - EMPTY;
      from[j][t] = bf;
    }
  }
  let res = null;
  for (let j = 0; j < P.length; j++) {
    const b = 60 / (P[j] * FR * sub);
    const prior = -0.12 * total * Math.log2(b / center) ** 2;
    for (let t = N - 11; t < N; t++) if (!res || best[j][t] + prior > res.s) res = { s: best[j][t] + prior, j, t };
  }
  const ticks = [];
  for (let j = res.j, t = res.t; t >= 0;) {
    ticks.push(t0 + t * FR);
    const f = from[j][t];
    if (f < 0) break;
    t = Math.floor(f / P.length); j = f % P.length;
  }
  ticks.reverse();
  const period = (ticks[ticks.length - 1] - ticks[0]) / Math.max(1, ticks.length - 1);
  return { ticks, period, bpm: 60 / (period * sub), score: res.s / total };
}

// Case la plus proche de chaque frappe.
export function snap(onsets, ticks) {
  const cells = new Array(ticks.length).fill(null);
  let k = 0;
  for (const o of onsets) {
    while (k + 1 < ticks.length && Math.abs(ticks[k + 1] - o.t) <= Math.abs(ticks[k] - o.t)) k++;
    if (!cells[k] || o.strength > cells[k].strength) cells[k] = o;
  }
  return cells;
}

// --- passages répétés ---------------------------------------------------------
// On enregistre presque toujours un motif joué plusieurs fois. Repérer la répétition donne la longueur
// exacte du motif (donc le tempo), et permet de corriger une frappe ratée par les autres tours.
const weight = o => Math.sqrt(Math.min(1, o.strength));

function windowOf(onsets, a, D) {
  return onsets.filter(q => q.t >= a - 0.06 && q.t < a + D - 0.06).map(q => ({ u: q.t - a, w: weight(q) }));
}
// B peut être joué un peu plus vite ou plus lentement que A (voix, solo sans métronome).
function similarity(A, B, tol) {
  let best = 0;
  for (const k of [0.94, 0.97, 1, 1.03, 1.06]) {
    let m = 0, t = 0;
    for (const [P, Q, r] of [[A, B, k], [B, A, 1 / k]]) {
      for (const p of P) {
        let b = 0;
        for (const q of Q) b = Math.max(b, Math.exp(-0.5 * ((p.u - q.u * r) / tol) ** 2));
        t += p.w; m += p.w * b;
      }
    }
    if (t) best = Math.max(best, m / t);
  }
  return best;
}

export function findPassages(onsets, { minSim = 0.72, tol = 0.045 } = {}) {
  const near = t => onsets.reduce((b, q) => (Math.abs(q.t - t) <= 0.15 && (!b || Math.abs(q.t - t) < Math.abs(b.t - t)) ? q : b), null);
  const found = [];
  onsets.forEach((s, si) => {
    const gap = si ? s.t - onsets[si - 1].t : 1;
    for (let D = 0.8; D < 10; D += 0.03) {
      let a = s.t, A = windowOf(onsets, a, D), S = 0;
      if (A.length < 2) continue;
      const anchors = [a];
      for (;;) {
        const n = near(a + D);
        if (!n) break;
        const B = windowOf(onsets, n.t, D);
        if (B.length < 2) break;
        const v = similarity(A, B, tol);
        if (v < minSim) break;
        S += v; a = n.t; A = B; anchors.push(a);
      }
      if (anchors.length < 2) continue;
      const len = (a - s.t) / (anchors.length - 1), sim = S / (anchors.length - 1);
      // Un motif commence plutôt après un silence ; à couverture égale, le plus court gagne.
      const score = (sim - 0.66 - 0.012 * len) * len * anchors.length * (0.9 + 0.2 * Math.min(1, gap / 0.5));
      if (score > 0.3) found.push({ start: s.t, len, anchors, end: a + len, sim, score });
    }
  });
  // Ensemble de passages sans chevauchement qui explique le mieux l'enregistrement.
  // (chaque passage a un coût fixe, pour préférer un long passage à plusieurs petits)
  found.sort((p, q) => p.end - q.end);
  const best = [];
  found.forEach((p, i) => {
    let lo = 0, hi = i;
    while (lo < hi) { const m = (lo + hi) >> 1; if (found[m].end <= p.start + 0.2) lo = m + 1; else hi = m; }
    const take = p.score - 0.3 + (lo ? best[lo - 1].v : 0), skip = i ? best[i - 1].v : 0;
    best.push(take > skip ? { v: take, prev: lo - 1, p } : { v: skip, prev: i - 1 });
  });
  const out = [];
  for (let i = best.length - 1; i >= 0; i = best[i].prev) if (best[i].p) out.unshift(best[i].p);
  return out;
}

// Place des positions (en cases, à virgule) sur la grille. Les cases fortes sont un peu plus attirantes.
const pull = (c, sub) => { const k = ((c % sub) + sub) % sub; return k === 0 ? 0 : sub === 4 && k === 2 ? 0.05 : 0.2; };
function place(pos, sub) {
  const f = Math.floor(pos);
  const a = Math.abs(pos - f) + pull(f, sub), b = Math.abs(pos - f - 1) + pull(f + 1, sub);
  return a <= b ? { c: f, cost: a } : { c: f + 1, cost: b };
}
function quantize(items, cells, sub) {
  // À la voix, on presse souvent dans la mesure puis on attend le « 1 » suivant : pour chaque mesure,
  // on cherche la petite correction de vitesse qui tombe le plus juste.
  const bar = sub * 4;
  const bars = new Map();
  for (const it of items) { const b = Math.floor((it.pos + 0.4) / bar); if (!bars.has(b)) bars.set(b, []); bars.get(b).push(it); }
  const placed = [];
  let err = 0, tot = 0;
  for (const [b, list] of bars) {
    const o = b * bar, W = list.reduce((a, i) => a + i.w, 0);
    let best = null;
    for (let k = 0.9; k <= 1.121; k += 0.01) {
      const r = list.map(i => place((i.pos - o) * k, sub));
      const lost = list.length - new Set(r.map(x => x.c)).size;
      const cost = r.reduce((a, x, i) => a + x.cost * list[i].w, 0) / W + 1.2 * Math.abs(k - 1) + 0.3 * lost;
      if (!best || cost < best.cost - 1e-6) best = { cost, k, r };
    }
    list.forEach((it, i) => { placed.push({ it, c: o + best.r[i].c }); err += it.w * (Math.abs((it.pos - o) * best.k - best.r[i].c) + Math.abs(best.k - 1) + 0.5 * pull(best.r[i].c, sub)); });
    tot += W;
  }
  const by = new Map();
  for (const { it, c: raw } of placed) {
    const c = ((raw % cells) + cells) % cells;
    if (!by.has(c) || by.get(c).w < it.w) by.set(c, { ...it, cell: c });
  }
  return { notes: [...by.values()].sort((a, b) => a.cell - b.cell), err: tot ? err / tot : 1, lost: items.length - by.size };
}

// Superpose les tours d'un passage : une frappe est gardée si elle revient dans assez de tours.
function fold(onsets, p) {
  const all = [];
  p.anchors.forEach((a, i) => {
    const len = i + 1 < p.anchors.length ? p.anchors[i + 1] - a : p.len;
    for (const o of onsets) if (o.t >= a - 0.06 && o.t < a + len - 0.06) all.push({ u: Math.max(0, (o.t - a) / len), w: weight(o), o, rep: i });
  });
  all.sort((a, b) => a.u - b.u);
  const groups = [];
  const width = 0.09 / p.len;
  for (const h of all) {
    const g = groups[groups.length - 1];
    if (g && h.u - g.u < width && !g.hits.some(x => x.rep === h.rep)) {
      g.hits.push(h);
      const W = g.hits.reduce((a, x) => a + x.w, 0);
      g.u = g.hits.reduce((a, x) => a + x.u * x.w, 0) / W;
    } else groups.push({ u: h.u, hits: [h] });
  }
  return groups.map(g => ({ u: g.u, w: g.hits.reduce((a, x) => a + x.w, 0) / p.anchors.length, onsets: g.hits.map(h => h.o) }));
}

const BEATS_COST = { 4: 0, 8: 0, 16: 0.05, 2: 0.15, 12: 0.25, 6: 0.3, 1: 0.4, 3: 0.4, 24: 0.4, 32: 0.3 };

// Lit un passage répété. Rend les lectures possibles (nombre de temps, tempo), la plus plausible d'abord.
// `tempo` : tempo connu du morceau, s'il y en a un (on chante souvent un peu plus lentement).
export function readPassage(onsets, p, { sub = 4, tempo = null, keep = 0.3 } = {}) {
  const out = [];
  // Un motif d'un ou deux temps se lit mieux regroupé en mesures entières.
  for (const m of [1, 2, 4]) {
    if (m > 1 && p.anchors.length % m && p.anchors.length < 2 * m) continue;
    const g = m === 1 ? p : { ...p, len: p.len * m, anchors: p.anchors.filter((_, i) => i % m === 0 && i + m <= p.anchors.length) };
    if (!g.anchors.length || (m > 1 && g.len > 10)) continue;
    const items = fold(onsets, g).filter(x => x.w >= keep);
    for (let beats = 1; beats <= 32; beats++) {
      const bpm = (60 * beats) / g.len;
      if (bpm < 45 || bpm > 220 || (m > 1 && beats % 4)) continue;
      let cells = beats * sub;
      const q = quantize(items.map(x => ({ pos: x.u * cells, w: x.w, onsets: x.onsets })), cells, sub);
      const cost = q.err * 2.5 + (q.lost / Math.max(4, items.length)) * 1.5 + (BEATS_COST[beats] ?? 0.6) + tempoCost(bpm, tempo)
        + (m > 1 && g.anchors.length < 2 ? 0.2 : 0); // un seul tour : plus rien pour corriger les frappes manquées
      let r = { start: g.start, len: g.len, reps: g.anchors.length, beats, cells, bpm, cost, notes: q.notes };
      while (r.beats >= 8 && r.beats % 8 === 0) { const h = halve(r); if (!h) break; r = h; }
      out.push(r);
    }
  }
  out.sort((a, b) => a.cost - b.cost);
  return out.filter((r, i) => out.findIndex(q => Math.abs(q.bpm / r.bpm - 1) < 0.03 && q.beats === r.beats) === i);
}

const tempoCost = (bpm, tempo) => (tempo ? 0.8 * Math.max(0, Math.abs(Math.log2(bpm / tempo)) - 0.1) ** 2 : 0.35 * Math.log2(bpm / 115) ** 2);

// Deux moitiés identiques : on n'en garde qu'une.
function halve(r) {
  const h = r.cells / 2;
  const a = r.notes.filter(n => n.cell < h), b = r.notes.filter(n => n.cell >= h);
  if (a.length !== b.length || a.some((n, i) => n.cell !== b[i].cell - h)) return null;
  if (classify(r.notes).classes === 2) { const l = classify(r.notes).labels; if (a.some((_, i) => l[i] !== l[i + a.length])) return null; }
  return { ...r, len: r.len / 2, reps: r.reps * 2, beats: r.beats / 2, cells: h, notes: a.map((n, i) => ({ ...n, onsets: [...n.onsets, ...b[i].onsets] })) };
}

// Lit une sélection jouée une seule fois : le tempo vient du suivi de pulsation, ou du nombre de temps imposé.
export function readOnce(onsets, { sub = 4, tempo = null, end = null, beats = null } = {}) {
  if (!onsets.length) return [];
  const start = onsets[0].t;
  const as = (pos, period, len, n) => {
    const cells = n * sub;
    const q = quantize(pos.map((x, i) => ({ pos: x, w: weight(onsets[i]), onsets: [onsets[i]] })), cells, sub);
    return { start, len, reps: 1, beats: n, cells, bpm: 60 / (period * sub), notes: q.notes, cost: q.err * 2.5 + q.lost * 0.15 };
  };
  if (beats) {
    const len = (end ?? onsets[onsets.length - 1].t + 0.2) - start;
    const period = len / (beats * sub);
    return [as(onsets.map(o => (o.t - start) / period), period, len, beats)];
  }
  const out = [];
  for (let c = 60; c < 200; c *= 1.13) {
    const g = fitGrid(onsets, { sub, bpm: c });
    if (!g || out.some(r => Math.abs(r.bpm / g.bpm - 1) < 0.03)) continue;
    const pos = onsets.map(o => {
      let k = 0;
      while (k + 2 < g.ticks.length && g.ticks[k + 1] <= o.t) k++;
      return k + (o.t - g.ticks[k]) / ((g.ticks[k + 1] ?? g.ticks[k] + g.period) - g.ticks[k]);
    });
    const p0 = Math.round(pos[0]);
    const n = Math.max(4, Math.ceil((pos[pos.length - 1] - p0 + 1) / sub / 4 - 0.01) * 4);
    const r = as(pos.map(x => x - p0), g.period, n * sub * g.period, n);
    r.cost += tempoCost(r.bpm, tempo) - g.score;
    out.push(r);
  }
  return out.sort((a, b) => a.cost - b.cost);
}

// Sépare les frappes en un ou deux timbres (aigu / grave, clair / étouffé).
export function classify(notes, force = 0) {
  const feats = notes.map(n => {
    const os = n.onsets, dim = os[0].feat.shape.length;
    const v = Array.from({ length: dim }, (_, i) => os.reduce((a, o) => a + Math.sqrt(o.feat.shape[i]), 0) / os.length);
    v.push(Math.min(1, os.reduce((a, o) => a + o.feat.decay, 0) / os.length / 0.4) * 0.35);
    return v;
  });
  const bright = i => notes[i].onsets.reduce((a, o) => a + o.feat.centroid, 0) / notes[i].onsets.length;
  const D = (a, b) => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0));
  const one = { classes: 1, labels: notes.map(() => 0), sep: 0 };
  if (notes.length < 3 || force === 1) return one;
  const mean = ids => feats[0].map((_, k) => ids.reduce((a, i) => a + feats[i][k], 0) / ids.length);
  const all = feats.map((_, i) => i).sort((a, b) => bright(a) - bright(b));
  let c = [feats[all[0]], feats[all[all.length - 1]]], lab = [];
  for (let it = 0; it < 12; it++) {
    lab = feats.map(f => (D(f, c[0]) <= D(f, c[1]) ? 0 : 1));
    const g = [0, 1].map(k => lab.flatMap((l, i) => (l === k ? [i] : [])));
    if (!g[0].length || !g[1].length) return one;
    c = g.map(mean);
  }
  const spread = feats.reduce((a, f, i) => a + D(f, c[lab[i]]), 0) / feats.length;
  const sep = D(c[0], c[1]) / (spread || 1e-6);
  if (force !== 2 && sep < 3) return { ...one, sep };
  // classe 0 = la plus grave
  const m = [0, 1].map(k => { const ids = lab.flatMap((l, i) => (l === k ? [i] : [])); return ids.reduce((a, i) => a + bright(i), 0) / ids.length; });
  return { classes: 2, labels: m[0] <= m[1] ? lab : lab.map(l => 1 - l), sep };
}

// Sépare « poum » (grave, 0) et « tchac » (aigu, 1) d'après la clarté de chaque frappe.
export function classifyDuo(notes) {
  const v = notes.map(n => median(n.onsets.map(o => Math.max(o.feat.centroid, o.attack || 0))));
  const lo = Math.min(...v), hi = Math.max(...v);
  let cut = 0.42; // sans contraste net, tout est du même côté
  if (hi - lo > 0.1) {
    // coupure qui sépare le mieux les deux groupes
    const s = [...v].sort((a, b) => a - b), mean = a => a.reduce((x, y) => x + y, 0) / a.length;
    let best = -1;
    for (let i = 1; i < s.length; i++) {
      const d = i * (s.length - i) * (mean(s.slice(i)) - mean(s.slice(0, i))) ** 2;
      if (d > best) { best = d; cut = (s[i - 1] + s[i]) / 2; }
    }
  }
  return { classes: 2, labels: v.map(x => (x > cut ? 1 : 0)), values: v };
}

// Voix ou instrument ? Une percussion attaque presque toujours d'un coup, une syllabe monte plus lentement.
export function looksPlayed(hits) {
  const s = hits.filter(h => h.level > 0.5).map(h => h.strength).sort((a, b) => a - b);
  return s.length > 3 && s[Math.floor(s.length * 0.25)] > 0.65;
}

// Instrument : trois sons possibles. Frappe pleine, son clair (main qui claque, rim, cloche aiguë) et
// frappe légère (la baguette qui rebondit, note fantôme). On compare toutes les frappes de l'enregistrement.
export function labelHits(hits) {
  hits.forEach(h => { h.soft = Math.min(h.strength, h.level) < 0.5; });
  const c = h => h.feat.centroid;
  const full = hits.filter(h => !h.soft).map(c).sort((a, b) => a - b);
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  let cut = Infinity, sep = 0, best = -1;
  for (let i = 1; i < full.length; i++) {
    const a = full.slice(0, i), b = full.slice(i), ma = mean(a), mb = mean(b), d = i * b.length * (mb - ma) ** 2;
    if (d <= best) continue;
    best = d;
    cut = (full[i - 1] + full[i]) / 2;
    const sd = Math.sqrt((a.reduce((s, v) => s + (v - ma) ** 2, 0) + b.reduce((s, v) => s + (v - mb) ** 2, 0)) / full.length);
    sep = (mb - ma) / (sd + 0.004);
  }
  hits.forEach(h => { h.bright = c(h) > cut; });
  return sep;
}
// Son de chaque note d'une lecture, à la majorité des tours : 0 plein, 1 clair, 2 léger.
export const kindsOf = (notes, { two = true, soft = true } = {}) => notes.map(n => {
  const most = f => n.onsets.filter(f).length * 2 > n.onsets.length;
  return two && most(o => o.bright) ? 1 : soft && most(o => o.soft) ? 2 : 0;
});

// Prises séparées par un silence : chacune a son propre départ.
export function takesOf(hits, gap = 1.3) {
  const out = [];
  for (const h of hits) { const p = out[out.length - 1]; if (p && h.t - p.last < gap) { p.last = h.t; p.n++; } else out.push({ start: h.t, last: h.t, n: 1 }); }
  return out.filter(p => p.n > 2).map(p => ({ start: p.start, end: p.last + 0.3 }));
}

// Lit un instrument joué : une seule grille pour toute la prise, puis les mesures qui reviennent.
// Un solo n'est pas une boucle : on ne raccourcit que si toute la prise se répète.
export function readHits(hits, { sub = 4, tempo = null, perBar = 4 } = {}) {
  // Rebond double : une deuxième attaque, faible, avant la case suivante.
  const main = [], extra = [];
  for (const h of hits) { const p = main[main.length - 1]; (p && h.t - p.t < 0.095 && h.strength < 0.5 ? extra : main).push(h); }
  while (main.length && main[0].soft) main.shift(); // un bruit avant la première vraie frappe décalerait tout
  while (main.length && main[main.length - 1].soft) main.pop();
  if (main.length < 2) return [];
  return readOnce(main, { sub, tempo }).map(r => {
    const cell = 60 / (r.bpm * sub);
    for (const n of r.notes) n.double = n.onsets.some(o => extra.some(e => { const d = (e.t - o.t) / cell; return d > 0.35 && d < 0.65; }));
    const bar = perBar * sub, bars = Array.from({ length: Math.ceil(r.cells / bar) }, (_, b) => r.notes.filter(n => Math.floor(n.cell / bar) === b));
    const key = n => `${n.cell % bar}${n.onsets[0].bright ? 'x' : 'o'}`;
    const like = (a, b) => { const A = new Set(a.map(key)), B = new Set(b.map(key)); let k = 0; A.forEach(x => { if (B.has(x)) k++; }); return A.size && B.size ? k / Math.max(A.size, B.size) : 0; };
    // superpose des groupes de mesures : une frappe reste si elle revient dans au moins la moitié des tours
    const stack = (starts, n) => {
      const by = new Map();
      for (const s of starts) for (let i = 0; i < n; i++) for (const x of bars[s + i] || []) { const c = i * bar + (x.cell % bar); if (!by.has(c)) by.set(c, []); by.get(c).push(x); }
      const notes = [...by].filter(([, l]) => l.length * 2 >= starts.length).sort((a, b) => a[0] - b[0])
        .map(([c, l]) => ({ ...l[0], cell: c, onsets: l.flatMap(x => x.onsets), double: l.filter(x => x.double).length * 2 > l.length }));
      const first = bars[starts[0]][0], len = n * bar * cell;
      return { ...r, start: first.onsets[0].t - (first.cell % bar) * cell, len, reps: 1, beats: n * perBar, cells: n * bar, notes, times: starts.length };
    };
    const full = bars.length > 1 && bars[bars.length - 1].length < bars[0].length * 0.6 ? bars.length - 1 : bars.length;
    for (const n of [1, 2, 4]) {
      if (full < 2 * n) break;
      const starts = Array.from({ length: Math.floor(full / n) }, (_, i) => i * n);
      if (starts.slice(1).every(s => Array.from({ length: n }, (_, i) => like(bars[i], bars[s + i])).every(v => v >= 0.8))) return { ...stack(starts, n), reps: starts.length, motifs: [] };
    }
    const motifs = [], used = new Set();
    bars.forEach((a, i) => {
      if (used.has(i) || a.length < 3) return;
      const g = bars.flatMap((b, k) => (k >= i && !used.has(k) && (k === i || like(a, b) >= 0.8) ? [k] : []));
      if (g.length < 2) return;
      g.forEach(k => used.add(k));
      motifs.push(stack(g, 1));
    });
    return { ...r, motifs: motifs.sort((a, b) => b.times - a.times).slice(0, 4) };
  });
}

// Écrit une lecture comme une grille : un mot par temps, « | » entre les mesures.
export function toPattern(reading, { sub = 4, strokes = ['o', 'x'], labels = null, shift = 0, perBar = 4, doubles = false } = {}) {
  const cells = new Array(reading.cells).fill('.'), twice = new Set();
  reading.notes.forEach((n, i) => {
    const c = (((n.cell + shift) % reading.cells) + reading.cells) % reading.cells;
    cells[c] = strokes[labels ? labels[i] : 0] || 'o';
    if (doubles && n.double) twice.add(c);
  });
  let s = '';
  for (let b = 0; b < reading.beats; b++) {
    const ids = Array.from({ length: sub }, (_, k) => b * sub + k);
    // un rebond double s'écrit en triples croches : ce temps-là est découpé deux fois plus fin
    const fine = ids.some(c => twice.has(c));
    s += (b ? (b % perBar ? ' ' : ' | ') : '') + ids.map(c => cells[c] + (fine ? (twice.has(c) ? strokes[2] || 'g' : '.') : '')).join('');
  }
  return s;
}

// Lit un break « poum / tchac ». Ses mesures se ressemblent sans être identiques : on lit donc la prise
// entière, et on ne la raccourcit que si le break a été chanté plusieurs fois à l'identique.
export function readBreak(onsets, { sub = 4, tempo = null, perBar = 4 } = {}) {
  if (onsets.length < 2) return [];
  // Chanté plusieurs fois presque à l'identique : les tours se corrigent entre eux.
  const span = onsets[onsets.length - 1].t - onsets[0].t;
  const p = findPassages(onsets, { minSim: 0.93 }).find(x => x.start - onsets[0].t < 0.2 && x.end - x.start > 0.85 * span);
  const folded = p ? readPassage(onsets, p, { sub, tempo }).filter(r => r.beats % perBar === 0) : [];
  const out = readOnce(onsets, { sub, tempo }).map(r => {
    const labels = classifyDuo(r.notes).labels;
    const at = new Map(r.notes.map((n, i) => [n.cell, { n, l: labels[i] }]));
    for (let beats = perBar; beats <= r.beats / 2; beats += perBar) {
      const L = beats * sub;
      let miss = 0, hits = 0;
      for (let c = L; c < r.cells; c++) {
        const a = at.get(c - L), b = at.get(c);
        if (!a && !b) continue;
        hits++;
        if (!a || !b || a.l !== b.l) miss++;
      }
      if (!hits || miss / hits > 0.12) continue;
      const reps = Math.ceil(r.beats / beats), notes = [];
      for (let c = 0; c < L; c++) {
        const all = Array.from({ length: reps }, (_, k) => at.get(c + k * L)).filter(Boolean);
        if (all.length * 2 >= reps) notes.push({ ...all[0].n, cell: c, onsets: all.flatMap(x => x.n.onsets) });
      }
      return { ...r, beats, cells: L, len: (r.len * beats) / r.beats, reps, notes };
    }
    return r;
  }).sort((a, b) => a.cost - b.cost);
  // en tête : la meilleure lecture repliée, puis les lectures de la prise entière
  return [...folded.slice(0, 1), ...out, ...folded.slice(1)];
}
