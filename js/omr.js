// Reconnaissance de grille manuscrite (OMR), 100 % locale, sans dépendance.
// Entrée : image en niveaux de gris (Uint8Array, largeur, hauteur).
// Sortie : lignes de groupes de temps ; chaque groupe = un temps (barre horizontale + 3 ou 4 hampes),
// chaque hampe porte éventuellement une tête : 's' (■), 'o' (●), 'x' (✕).
//
// Principe :
//  1. binarisation adaptative (moyenne locale par image intégrale) ;
//  2. composantes connexes ;
//  3. un « peigne » (barre en haut + hampes régulières qui en descendent) = un temps ;
//  4. pour chaque hampe, on cherche une tête sous son extrémité et on la classe par sa forme ;
//  5. les temps sont regroupés en lignes par leur position verticale.
// Tolérant aux photos de travers (barres inclinées), aux têtes détachées de la hampe et aux
// grilles pré-imprimées pâles (ignorées par le seuil). Ce n'est pas infaillible : l'écran de
// validation permet de corriger chaque case avant d'enregistrer.

export function binarize(gray, w, h, { win = Math.max(15, Math.round(w / 45)) | 1, k = 0.8 } = {}) {
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += gray[y * w + x];
      I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row;
    }
  }
  const r = win >> 1;
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const sum = I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0];
      const mean = sum / ((x1 - x0) * (y1 - y0));
      const g = gray[y * w + x];
      out[y * w + x] = g < mean * k && g < 170 ? 1 : 0;
    }
  }
  return out;
}

function components(bin, w, h) {
  const lab = new Int32Array(w * h);
  const parent = [0];
  const find = a => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
  const union = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[Math.max(a, b)] = Math.min(a, b); };
  let next = 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!bin[i]) continue;
      const n = [];
      if (x > 0 && lab[i - 1]) n.push(lab[i - 1]);
      if (y > 0) {
        if (lab[i - w]) n.push(lab[i - w]);
        if (x > 0 && lab[i - w - 1]) n.push(lab[i - w - 1]);
        if (x < w - 1 && lab[i - w + 1]) n.push(lab[i - w + 1]);
      }
      if (!n.length) { parent.push(next); lab[i] = next++; }
      else { const m = Math.min(...n); lab[i] = m; for (const o of n) union(m, o); }
    }
  }
  const comps = new Map();
  for (let i = 0; i < lab.length; i++) {
    if (!lab[i]) continue;
    const r = find(lab[i]);
    lab[i] = r;
    const x = i % w, y = (i / w) | 0;
    let c = comps.get(r);
    if (!c) comps.set(r, (c = { id: r, x0: x, x1: x, y0: y, y1: y, n: 0 }));
    c.n++;
    if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x;
    if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
  }
  return { lab, comps: [...comps.values()] };
}

const median = a => { const s = [...a].sort((p, q) => p - q); return s.length ? s[s.length >> 1] : 0; };

// Teste si une composante est un peigne (un ou plusieurs temps collés). Renvoie une liste de temps.
function asCombs(c, lab, w) {
  const W = c.x1 - c.x0 + 1, H = c.y1 - c.y0 + 1;
  if (W < 18 || H < 12 || W > w * 0.9 || c.n > W * H * 0.6) return [];
  const top = new Int32Array(W).fill(-1), run = new Int32Array(W);
  for (let dx = 0; dx < W; dx++) {
    const x = c.x0 + dx;
    for (let y = c.y0; y <= c.y1; y++) {
      if (lab[y * w + x] === c.id) {
        top[dx] = y;
        let yy = y;
        while (yy <= c.y1 && lab[yy * w + x] === c.id) yy++;
        run[dx] = yy - y;
        break;
      }
    }
  }
  // barre : présente sur la plupart des colonnes, quasi rectiligne (une barre de mesure collée dépasse au-dessus)
  const tops = [...top].filter(t => t >= 0);
  if (tops.length < W * 0.7) return [];
  const tMed = median(tops);
  const tol = Math.max(5, H * 0.25);
  const onBeam = dx => top[dx] >= 0 && Math.abs(top[dx] - tMed) <= tol;
  let beamCols = 0;
  for (let dx = 0; dx < W; dx++) if (onBeam(dx)) beamCols++;
  if (beamCols < W * 0.65) return [];
  let maxRun = 0;
  for (let dx = 0; dx < W; dx++) if (onBeam(dx)) maxRun = Math.max(maxRun, run[dx]);
  if (maxRun < 10) return [];
  const thr = Math.max(8, maxRun * 0.3);
  const stems = [];
  for (let dx = 0; dx < W; dx++) {
    if (onBeam(dx) && run[dx] >= thr) {
      const last = stems[stems.length - 1];
      if (last && dx - last.dx1 <= 2) { last.dx1 = dx; last.cols.push(dx); }
      else stems.push({ dx0: dx, dx1: dx, cols: [dx] });
    }
  }
  const st = stems.filter(s => s.dx1 - s.dx0 < W * 0.08 + 4).map(s => {
    const mid = s.cols[s.cols.length >> 1];
    return { x: c.x0 + (s.dx0 + s.dx1) / 2, top: top[mid], width: s.dx1 - s.dx0 + 1 };
  });
  if (st.length < 3) return [];
  // découpe en temps : un écart nettement plus grand sépare deux temps
  const gaps = st.slice(1).map((s, i) => s.x - st[i].x);
  const g = median(gaps);
  if (g < 5) return [];
  const chunks = [[st[0]]];
  gaps.forEach((d, i) => {
    if (d > g * 1.3 || chunks[chunks.length - 1].length >= 4 && st.length > 5) chunks.push([st[i + 1]]);
    else chunks[chunks.length - 1].push(st[i + 1]);
  });
  const out = [];
  for (const ch of chunks) {
    if (ch.length < 3 || ch.length > 4) continue;
    const cg = ch.slice(1).map((s, i) => s.x - ch[i].x);
    const sp = median(cg);
    if (cg.some(d => d < sp * 0.55 || d > sp * 1.6)) continue;
    out.push({
      x0: Math.round(ch[0].x - 2), x1: Math.round(ch[ch.length - 1].x + 2), y0: Math.round(tMed), y1: c.y1,
      spacing: sp, stems: ch, beamY: Math.round(tMed),
    });
  }
  return out;
}

// Descend le long d'une hampe dans l'image binaire jusqu'à son extrémité.
function stemEnd(bin, w, h, x, yTop, sw, limit) {
  let y = yTop;
  let miss = 0;
  let lastDark = yTop;
  const xi = Math.round(x);
  while (y < Math.min(h - 1, limit)) {
    let dark = false;
    for (let dx = -Math.ceil(sw / 2) - 1; dx <= Math.ceil(sw / 2) + 1; dx++) if (bin[y * w + xi + dx]) { dark = true; break; }
    if (dark) { lastDark = y; miss = 0; } else if (++miss > 2) break;
    // tête atteinte : la largeur sombre devient grande
    let span = 0;
    for (let dx = -12; dx <= 12; dx++) if (bin[y * w + xi + dx]) span++;
    if (span > sw + 7 && y - yTop > 6) return { end: y, touched: true };
    y++;
  }
  return { end: lastDark, touched: false };
}

// Cherche les têtes de note sous un temps et les attribue chacune à une hampe.
function findHeads(bin, w, h, g, sw) {
  const sp = g.spacing;
  const minLen = Math.min(...g.notes.map(n => n.len));
  const X0 = Math.max(0, Math.round(g.x0 - sp * 0.6)), X1 = Math.min(w - 1, Math.round(g.x1 + sp * 0.6));
  const Y0 = Math.round(Math.min(...g.notes.map(n => n.top)) + Math.max(4, minLen * 0.45));
  const Y1 = Math.min(h - 1, Math.round(Math.max(...g.notes.map(n => n.end)) + sp * 0.9));
  const bw = X1 - X0 + 1, bh = Y1 - Y0 + 1;
  if (bw <= 0 || bh <= 0) return;
  const m = new Uint8Array(bw * bh);
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) m[(y - Y0) * bw + x - X0] = bin[y * w + x];
  // efface les hampes au-dessus de leur extrémité
  for (const n of g.notes) for (let y = Y0; y < n.end - 2; y++) for (let x = Math.round(n.x - sw / 2 - 1); x <= Math.round(n.x + sw / 2 + 1); x++)
    if (x >= X0 && x <= X1) m[(y - Y0) * bw + x - X0] = 0;
  const seen = new Uint8Array(bw * bh);
  const blobs = [];
  for (let i = 0; i < m.length; i++) {
    if (!m[i] || seen[i]) continue;
    const stack = [i]; seen[i] = 1; const px = [];
    while (stack.length) {
      const j = stack.pop(); px.push(j);
      const jx = j % bw, jy = (j / bw) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = jx + dx, ny = jy + dy;
        if (nx < 0 || ny < 0 || nx >= bw || ny >= bh) continue;
        const k = ny * bw + nx;
        if (m[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
      }
    }
    blobs.push(px);
  }
  const minSize = Math.max(4, sw * 2.2, sp * 0.18);
  for (const px of blobs) {
    let a = bw, b = 0, c = bh, d = 0;
    for (const j of px) { const x = j % bw, y = (j / bw) | 0; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); }
    const W = b - a + 1, H = d - c + 1;
    if (W < minSize || H < minSize * 0.6 || px.length < minSize * minSize * 0.3) continue;
    if (W > sp * 2.2 || H > sp * 1.6) continue;
    const bx0 = X0 + a, bx1 = X0 + b, by0 = Y0 + c, by1 = Y0 + d;
    let best = null, bestScore = Infinity;
    for (const n of g.notes) {
      const dxs = n.x < bx0 ? bx0 - n.x : n.x > bx1 ? n.x - bx1 : 0;
      if (dxs > sw + 3) continue;
      const dy = n.end < by0 ? by0 - n.end : n.end > by1 ? n.end - by1 : 0;
      if (dy > sp * 0.6) continue;
      const score = Math.abs(n.x - (bx0 + W * 0.6)) + dy * 2;
      if (score < bestScore) { bestScore = score; best = n; }
    }
    if (!best) continue;
    const head = shape(px, a, c, W, H, bw);
    head.box = { x0: bx0, y0: by0, x1: bx1, y1: by1 };
    head.size = px.length;
    if (!best.head || best.head.size < head.size) best.head = head;
  }
}

function shape(px, a, c, W, H, bw) {
  const set = new Set(px);
  const fill = px.length / (W * H);
  const dens = (fx0, fy0, fx1, fy1) => {
    let n = 0, t = 0;
    for (let y = Math.floor(c + fy0 * H); y < Math.ceil(c + fy1 * H); y++)
      for (let x = Math.floor(a + fx0 * W); x < Math.ceil(a + fx1 * W); x++) { t++; if (set.has(y * bw + x)) n++; }
    return t ? n / t : 0;
  };
  const corners = (dens(0, 0, 0.25, 0.25) + dens(0.75, 0, 1, 0.25) + dens(0, 0.75, 0.25, 1) + dens(0.75, 0.75, 1, 1)) / 4;
  const edges = (dens(0.375, 0, 0.625, 0.2) + dens(0.375, 0.8, 0.625, 1) + dens(0, 0.375, 0.2, 0.625) + dens(0.8, 0.375, 1, 0.625)) / 4;
  const center = dens(0.3, 0.3, 0.7, 0.7);
  let kind;
  if (corners > edges + 0.12 || fill < 0.4) kind = 'x';
  else if (corners > 0.6 || (W / H > 1.4 && fill > 0.62)) kind = 's';
  else kind = 'o';
  return { kind, fill: +fill.toFixed(2), corners: +corners.toFixed(2), edges: +edges.toFixed(2), center: +center.toFixed(2), ratio: +(W / H).toFixed(2) };
}

export function analyze(gray, w, h, opts = {}) {
  const bin = binarize(gray, w, h, opts);
  const { lab, comps } = components(bin, w, h);
  const groups = [];
  for (const c of comps) {
    groups.push(...asCombs(c, lab, w));
  }
  if (!groups.length) return { rows: [], groups: [], bin };
  const hNom = median(groups.map(g => g.spacing));

  for (const g of groups) {
    const sp = g.spacing;
    const sw = median(g.stems.map(s => s.width)) || 2;
    g.notes = g.stems.map(s => {
      const se = stemEnd(bin, w, h, s.x, s.top, sw, g.y1 + sp * 3);
      return { x: s.x, top: s.top, end: se.end, len: se.end - s.top, head: null };
    });
    findHeads(bin, w, h, g, sw);
    const lens = g.notes.map(n => n.len);
    const lmin = Math.min(...lens), lmax = Math.max(...lens);
    g.notes.forEach(n => (n.long = lmax > lmin * 1.45 && n.len > (lmin + lmax) / 2));
  }

  // regroupement en lignes
  groups.sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2);
  const rows = [];
  for (const g of groups) {
    const cy = g.beamY;
    const row = rows.find(r => Math.abs(r.y - cy) < Math.max(hNom * 1.5, 12));
    if (row) { row.groups.push(g); row.y = (row.y * (row.groups.length - 1) + cy) / row.groups.length; }
    else rows.push({ y: cy, groups: [g] });
  }
  rows.forEach(r => r.groups.sort((a, b) => a.x0 - b.x0));
  rows.sort((a, b) => a.y - b.y);
  const big = Math.max(...rows.map(r => r.groups.length));
  for (let i = rows.length - 1; i >= 0; i--) if (rows[i].groups.length < 2 && big >= 4) rows.splice(i, 1);
  const subs = groups.map(g => g.stems.length);
  const subdivision = median(subs) === 3 ? 3 : 4;
  return { rows, groups, bin, subdivision };
}

// Convertit une ligne détectée en grille, selon l'instrument choisi.
export function rowToPattern(row, family) {
  return row.groups.map(g => g.notes.map(n => {
    if (!n.head) return '.';
    if (family === 'agogo') return n.long ? 'l' : 'h';
    const k = n.head.kind;
    if (family === 'surdo') return k;                 // ■ pleine, ● légère, ✕ étouffée
    if (family === 'tamborim') return k === 'o' ? 'o' : 'x';
    if (family === 'chocalho') return 'o';
    if (k === 's') return family === 'djembe' ? 's' : 'o';
    return k;
  }).join('')).join(' ');
}
