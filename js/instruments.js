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
};

// Ordre de cycle quand on touche une case de l'éditeur, par famille d'instrument.
export const CYCLES = {
  surdo: ['.', 's', 'x', 'o', 'S'],
  caixa: ['.', 'o', 'x', 'b', 'f', 'O', 'g'],
  repique: ['.', 'o', 'x', 'O', 'f', 'g'],
  tamborim: ['.', 'x', 'o', 'X', 'g'],
  agogo: ['.', 'l', 'h'],
  chocalho: ['.', 'o', 'O', 'g'],
  timba: ['.', 'o', 'x', 's', 'O'],
  djembe: ['.', 's', 'o', 'x', 'g'],
  group: ['.', 'o', 'x', 's', 'O'],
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
  { id: 'timba', name: 'Timba', short: 'Timba', family: 'timba', aka: ['timba'] },
  { id: 'djembe', name: 'Djembé', short: 'Djembé', family: 'djembe', aka: ['djembé', 'djembe'] },
];

export const GROUPS = [
  { id: 'aigus', name: 'Aigus', family: 'group', members: ['tamborim', 'caixa', 'chocalho', 'repique', 'timba'] },
  { id: 'graves', name: 'Graves', family: 'group', members: ['surdo-marc', 'surdo-contra', 'surdo-centre', 'surdo', 'timba'] },
  { id: 'tous', name: 'Tous', family: 'group', members: INSTRUMENTS.map(i => i.id) },
  { id: 'mestre', name: 'Mestre (appel)', family: 'group', members: [] },
];

const BY_ID = Object.fromEntries([...INSTRUMENTS, ...GROUPS].map(i => [i.id, i]));

export const instrument = id => BY_ID[id] || BY_ID.tous;
export const isGroup = id => GROUPS.some(g => g.id === id);

// Est-ce qu'une voix écrite pour `voiceInst` concerne le musicien qui joue `myInst` ?
export function concerns(voiceInst, myInst) {
  if (!myInst) return false;
  if (voiceInst === myInst) return true;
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
