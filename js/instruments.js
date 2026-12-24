// Catalogue des instruments et des frappes.
// Un instrument = un pupitre jouable (son propre synthé, ses propres samples).
// Un groupe ("aigus", "graves", "tous") = un libellé de partition qui regroupe plusieurs instruments.

export const STROKES = {
  // symbole de grille -> sens
  '.': { label: 'Silence' },
  's': { label: 'Frappe pleine (■)', glyph: '■' },
  'S': { label: 'Frappe pleine accentuée', glyph: '■', accent: true },
  'o': { label: 'Frappe normale (●)', glyph: '●' },
  'O': { label: 'Frappe accentuée (>●)', glyph: '●', accent: true },
  'x': { label: 'Étouffée / rim / slap (✕)', glyph: '✕' },
  'X': { label: 'Étouffée accentuée', glyph: '✕', accent: true },
  'b': { label: 'Bord (B)', glyph: 'B' },
  'f': { label: 'Fla', glyph: 'ƒ' },
  'g': { label: 'Note fantôme / optionnelle', glyph: '·' },
  'h': { label: 'Cloche aiguë (Ti)', glyph: '▲' },
  'l': { label: 'Cloche grave (TON)', glyph: '▼' },
  'v': { label: 'Cri', glyph: '!' },
};

// Dessin de chaque frappe dans les grilles.
export const DUO = { s: ['■', 'Poum (grave)'], x: ['✕', 'Tchac (aigu)'], 2: ['◈', 'Les deux'] };
export const GLYPH = { 2: '◈', s: '■', S: '■', o: '●', O: '●', x: '✕', X: '✕', b: 'B', f: 'ƒ', g: '•', h: '▲', l: '▼', v: '!' };

// Ordre de cycle quand on touche une case de l'éditeur, par famille d'instrument.
export const CYCLES = {
  surdo: ['.', 's', 'x', 'o', 'S'],
  caixa: ['.', 'o', 'x', 'b', 'f', 'O', 'g'],
  repique: ['.', 'o', 'x', 'O', 'f', 'g'],
  tamborim: ['.', 'x', 'o', 'X', 'g'],
  agogo: ['.', 'l', 'h'],
  chocalho: ['.', 'o', 'O', 'g'],
  timba: ['.', 'o', 'x', 's', 'O', 'f', 'g'],
  voix: ['.', 'v'],
  group: ['.', 'o', 'x', 's', 'O'],
};

// Sons à enregistrer : le minimum par famille. Toutes les autres frappes en sont déduites (voir audio.js).
export const RECORD = {
  surdo: [['s', 'Son clair']],
  caixa: [['o', 'Frappe normale'], ['x', 'Rim']],
  repique: [['o', 'Frappe normale'], ['x', 'Rim']],
  tamborim: [['x', 'Frappe']],
  agogo: [['h', 'Cloche aiguë (Ti)'], ['l', 'Cloche grave (Ton)']],
  chocalho: [['o', 'Frappe']],
  timba: [['s', 'Grave'], ['o', 'Ton ouvert'], ['x', 'Claqué']],
  voix: [], // un son par mot crié, voir wordKey
};

export const INSTRUMENTS = [
  { id: 'surdo-marc', name: 'Surdo marcação', short: 'Marc', family: 'surdo', grave: true, aka: ['marc', 'marcação', 'marcacao', 'surdo de 1ère', '1ère'] },
  { id: 'surdo-contra', name: 'Surdo contra', short: 'Contra', family: 'surdo', grave: true, aka: ['contra', 'resposta', 'surdo de 2ème', '2ème'] },
  { id: 'surdo-centre', name: 'Surdo centre', short: 'Centre', family: 'surdo', grave: true, aka: ['centre', 'corte', 'coupe', 'surdo de 3ème', '3ème'] },
  { id: 'surdo', name: 'Surdo (tous)', short: 'Surdo', family: 'surdo', grave: true, aka: ['surdo', 'surdos'] },
  { id: 'caixa', name: 'Caixa (caisse claire)', short: 'Caixa', family: 'caixa', aka: ['caisse', 'caixa', 'caisses'] },
  { id: 'repique', name: 'Repique', short: 'Repique', family: 'repique', aka: ['repic', 'repique', 'repinique', 'repiq'] },
  { id: 'tamborim', name: 'Tamborim', short: 'Tamb', family: 'tamborim', aka: ['tamb', 'tb', 'tamborim', 'tambourin'] },
  { id: 'agogo', name: 'Agogô', short: 'Agogô', family: 'agogo', aka: ['agogo', 'agogô'] },
  { id: 'chocalho', name: 'Chocalho', short: 'Choc', family: 'chocalho', aka: ['chocalho', 'shaker'] },
  // La troupe ne joue que des timbas : les partitions de djembé sont pour la timba.
  { id: 'timba', name: 'Timba', short: 'Timba', family: 'timba', aka: ['timba', 'djembé', 'djembe'] },
  // Onomatopées criées par toute la troupe (« Luz ! »). Les mots sont dans v.words, un par cri, dans l'ordre.
  { id: 'voix', name: 'Voix', short: 'Voix', family: 'voix', aka: ['voix', 'cri'] },
];

export const GROUPS = [
  { id: 'aigus', name: 'Aigus', family: 'group', members: ['tamborim', 'caixa', 'chocalho', 'repique', 'timba'] },
  { id: 'graves', name: 'Graves', family: 'group', members: ['surdo-marc', 'surdo-contra', 'surdo-centre', 'surdo', 'timba'] },
  { id: 'tous', name: 'Tous', family: 'group', members: INSTRUMENTS.map(i => i.id) },
  { id: 'mestre', name: 'Mestre (appel)', family: 'group', members: [] },
];

// Instruments supprimés -> remplaçant (morceaux et réglages déjà enregistrés sur les téléphones).
export const RENAMED = { djembe: 'timba' };

// Clé de son "inst:frappe" d'une ancienne version -> clé actuelle, ou null si ce son n'est plus utilisé.
export function sampleKey(key) {
  const [id, st = ''] = key.split(':');
  const inst = RENAMED[id] || id;
  if (id === 'voix') return /^[a-z0-9-]{1,30}$/.test(st) ? key : null;
  const def = INSTRUMENTS.find(i => i.id === inst);
  if (!def || inst === 'surdo') return null;
  const s = st.toLowerCase();
  return RECORD[def.family].some(([k]) => k === s) ? `${inst}:${s}` : null;
}

// Mot crié -> clé de son. « Luz », « luz ! » et « LUZ » donnent le même son.
export const wordKey = w => 'voix:' + (String(w || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'he');
export const wordsOf = v => (v.words?.length ? v.words : ['Hé']);

// Pupitres qu'un musicien peut choisir comme le sien.
export const PLAYABLE = INSTRUMENTS.filter(i => i.id !== 'voix');

const BY_ID = Object.fromEntries([...INSTRUMENTS, ...GROUPS].map(i => [i.id, i]));

export const instrument = id => BY_ID[id] || BY_ID[RENAMED[id]] || BY_ID.tous;
export const isGroup = id => GROUPS.some(g => g.id === id);

// Est-ce qu'une voix écrite pour `voiceInst` concerne le musicien qui joue `myInst` ?
export function concerns(voiceInst, myInst) {
  if (!myInst) return false;
  if (voiceInst === myInst || voiceInst === 'voix') return true; // tout le monde crie
  const g = GROUPS.find(g => g.id === voiceInst);
  if (g) return g.members.includes(myInst);
  // "surdo" générique concerne tous les surdos, et inversement.
  if (voiceInst === 'surdo' && myInst.startsWith('surdo')) return true;
  if (myInst === 'surdo' && voiceInst.startsWith('surdo')) return true;
  return false;
}

// Devine l'instrument à partir d'un libellé manuscrit ou de nom de fichier.
export function guessInstrument(label = '') {
  const l = label.toLowerCase().trim();
  for (const g of GROUPS) if (l.startsWith(g.id) || l === g.name.toLowerCase() || (g.id === 'aigus' && l.startsWith('aigu'))) return g.id;
  for (const i of INSTRUMENTS) if (i.aka.some(a => l.includes(a))) return i.id;
  return 'tous';
}
