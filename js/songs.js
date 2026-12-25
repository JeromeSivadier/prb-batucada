// Morceaux de référence, retranscrits à la main depuis les partitions du Drive « Partitions ».
// Le Drive reste la source de vérité : ces données sont en lecture seule dans l'appli,
// toute modification crée une copie « perso » stockée sur le téléphone.
// confidence: 'approx' = lecture difficile de la photo, à vérifier à l'écoute.

export const LIBRARY_VERSION = 10;

const DRIVE = id => ({ driveId: id });
const S = (id, kind, name, voices, extra = {}) => ({ id, kind, name, voices, ...extra });
const V = (id, inst, label, pattern, extra = {}) => ({ id, inst, label, pattern, ...extra });

const R = n => Array(n).fill('-').join(' ');
const rep = (pat, n) => Array(n).fill(pat).join(' | ');
// Enchaîne plusieurs sections (ex. intro I, II, III) en une seule partie :
// chaque voix est complétée par des temps vides là où elle ne joue pas.
const chain = (sections, prefix) => {
  const keys = [...new Set(sections.flatMap(sec => Object.keys(sec.voices)))];
  return keys.map(k => {
    const def = sections.find(sec => sec.voices[k]).voices[k];
    const pattern = sections.map(sec => sec.voices[k]?.[2] ?? R(sec.len)).join(' | ');
    return V(`${prefix}-${k}`, def[0], def[1], pattern, def[3] || {});
  });
};
// Une voix découpée en mesures de 4 temps : { 1: '...', 5: '...' }, le reste en silence.
const bars = (n, map) => Array.from({ length: n }, (_, i) => map[i + 1] ?? R(4)).join(' | ');

// Arrêt Tippy Reggae (repris au début de plusieurs breaks).
const TA = '..oo ..f. ooo.........o... ....';
const TS = 's... ss.. .... s...';
const fuckVoices = () => {
  const sec = (len, voices) => ({ len, voices });
  const ag = p => ['aigus', 'TB / caisse / repique', p];
  const su = p => ['surdo', 'Surdos', p];
  const m12 = { len: 4, voices: { aigus: ag('..oo ..oo ..oo ..O.'), surdo: su('s... s... s... ....') } };
  const m12tb = { len: 8, voices: { tb: ['tamborim', 'TB', 'ooxo ..oo xo.. ooxo | .... oo.o oo.o oo.o'], surdo: su('.... s... ..s. .... | s.s. .... .... ....') } };
  const list = [
    sec(4, { aigus: ag(TA), surdo: su(TS) }),
    m12tb, m12tb,
    sec(4, { aigus: ag('o... .... o... ....'), surdo: su('.... ..s. .... ..s.') }),
    sec(4, { aigus: ag('o... o... o... ....'), surdo: su('.... .... ...s ....') }),
    sec(4, { aigus: ag('.... ..oo o... xxxx'), surdo: su('s.s. s... .... ....') }),
    sec(4, { aigus: ag('.... o... ...o o.oo'), surdo: su('s.s. ..s. s... ....') }),
    sec(4, { aigus: ag('.... o... .... o..o'), surdo: su('s.s. ..s. s..s ..s.') }),
    sec(4, { aigus: ag('.... o... ooo. ..o.'), surdo: su('s.s. ..s. ...s ....') }),
    sec(4, { aigus: ag('.... oooo .... o.o.'), surdo: su('s... .... s.s. ....') }),
    m12, m12, m12,
    sec(4, { aigus: ag('... ooo o... ....'), surdo: su('sss ... s... ....'), centre: ['surdo-centre', 'Centre', '- - - ssss'] }),
  ];
  const voices = chain(list, 'bf');
  // Timba et agogô jouent avec leur pupitre à partir de la mesure 5.
  const start = 4 + 16;
  const beats = p => p.split(/\s+/).filter(w => w && w !== '|');
  const aig = beats(voices.find(v => v.id === 'bf-aigus').pattern);
  const sur = beats(voices.find(v => v.id === 'bf-surdo').pattern);
  const from = (b, f = x => x) => [...Array(start).fill('-'), ...b.slice(start).map(f)].join(' ');
  voices.push(V('bf-djembe', 'timba', 'Timba', from(aig)));
  voices.push(V('bf-agogo', 'agogo', 'Agogô', from(sur, w => w.replace(/s/g, 'l')), { confidence: 'approx' }));
  return voices;
};

const funk = {
  id: 'funk',
  name: 'Funk',
  style: 'Funk',
  subdivision: 4,
  beatsPerBar: 4,
  tempo: { default: 80, min: 60, max: 200, rev: 2 },
  origin: 'drive',
  status: 'a-verifier',
  folder: '10z_J7588sB4oc1KpRbIP9tBXyXi6Q3__',
  notes: 'Breaks « 3 » et « hum tcha » pas encore retranscrits (partitions présentes dans le Drive).',
  parts: [
    S('intro', 'intro', 'Intro', [
      V('i-surdo', 'surdo', 'Surdos',
        's.s. ..s. .... ...s | s.s. .... .... ...s | s.s. ..s. .... ...s | s.s. .... .... ...s | ' +
        's.s. ..s. .... ...s | s.s. .... .... ...s | s.s. ..s. .... ...s | s... s... s... ....'),
      V('i-tamb', 'tamborim', 'Tamborims (TB)',
        '- - - - | - - - - | - - - - | - - oooo o... | - - - - | - - oooo o... | - - - - | - - - -'),
      V('i-aigus', 'aigus', 'Aigus',
        '- - - - | - - - - | - - - - | - - - - | - - - - | - - - - | - - - - | o... o... o... ..xx'),
    ], { sign: { text: 'Lancement par le mestre' }, sources: [DRIVE('1QW4mjA-xFaqpBFJxFh9jqpsFhZwZ6hU7')], notes: 'Les « o » et flèches rouges de la partition ne sont pas interprétés.' }),

    S('tourne', 'tourne', 'Tourne', [
      V('t-surdo-av', 'surdo', 'Surdo', 's.s. x.o. .oo. xo.o | s.s. x.o. .oo. x...', { slot: 'surdo', level: 'avance' }),
      V('t-surdo-base', 'surdo', 'Surdo', 's.s. x... .... x... | s.s. x... ..s. x...', { slot: 'surdo', level: 'base' }),
      V('t-caixa1', 'caixa', 'Caisse 1', 'b.o. x... b.o. x...'),
      V('t-caixa2', 'caixa', 'Caisse 2', 'oooo xooo oooo xooo | oooo xooo oooo x...'),
      V('t-caixa3', 'caixa', 'Caisse 3',
        'oooo xooo oooo xoox | oooo xooo oooo x.xx | oooo xooo oooo xoox | oooo xooo oooo xxxx', { confidence: 'approx' }),
      V('t-agogo', 'agogo', 'Agogô', 'll.. h... l... h... | ll.. h... ..l. h... | ll.. h... l... h... | ll.. h.ll l.l. h...'),
    ], { sources: [DRIVE('1jytpiVuD-h5o3wLZNvok8f6Cgo8pvRIg'), DRIVE('1QhcGQ73ML-Ok86i24Af0hiuc2iywQlNL'), DRIVE('1RqN-aBk3dnW3csLALVMMS_BpwWs7yBzm'), DRIVE('1HmkJ3_MsFpy0XxjsAu-D9mpgM0IIh4SR')] }),

    S('break-main', 'break', 'Break main', [
      V('bm-djembe', 'timba', 'Timba', 'o.oo o.o. o... x... | oooo .... .... f...'),
      V('bm-repique', 'repique', 'Repique', 'o.oo o.o. o... O... | .... oooo .... O...'),
      V('bm-caixa', 'caixa', 'Caisse', 'o.oo o.o. o... f... | .... .... oooo f...'),
      V('bm-surdo', 'surdo', 'Surdos', 's.ss s.s. s... x... | - - - -'),
    ], { sign: { text: 'Main levée (à confirmer)' }, confidence: 'approx', sources: [DRIVE('1tZixcC0Nbm_1AHwAvp22DApk_dVivMXM')], notes: 'Les 4 premiers temps = « arrêt spécial ».' }),

    S('arret', 'arret', 'Arrêt', [
      V('a-caixa', 'tous', 'Tous (rythme de la caisse)', 'x.xx .xx. x... f...'),
    ], { sign: { text: 'À renseigner' }, sources: [DRIVE('1RqN-aBk3dnW3csLALVMMS_BpwWs7yBzm')] }),

    S('arret-special', 'arret', 'Arrêt spécial', [
      V('as-caixa', 'tous', 'Tous (rythme de la caisse)', 'x.xx x.x. x... f...'),
    ], { sign: { text: 'À renseigner' }, sources: [DRIVE('1RqN-aBk3dnW3csLALVMMS_BpwWs7yBzm')] }),

    S('fin', 'fin', 'Break de fin', [
      V('f-aigus', 'aigus', 'Aigus', '.... X... .... X... | o... o... - -'),
      V('f-djembe', 'timba', 'Timba', 's..o x.oo .oo. x..o | o.o. - - -'),
      V('f-surdo', 'surdo', 'Surdos', 's.s. x.ss .ss. x..s | s.s. - - -'),
    ], { sign: { text: 'À renseigner' }, notes: 'Mention « Pas d’arrêt !!! » sur la partition.', sources: [DRIVE('1RJBLfmBMjdFQw_9nljTtivrYHc0rbcP_')] }),
  ],
};

const nago = {
  id: 'nago',
  name: 'Nago',
  style: 'Afro (ternaire)',
  subdivision: 3,
  beatsPerBar: 4,
  tempo: { default: 92, min: 60, max: 200, rev: 2 },
  origin: 'drive',
  status: 'a-verifier',
  folder: '1EPdHGPTwZpoJmy89c3ZX9LagFkRonPqH',
  notes: 'Départ vers 92 bpm, accélération progressive jusqu’à 128, puis ≈ 160 bpm à la fin (vidéo de Bruniquel 2023). +1, +2, +3 = nombre de fois où chaque phrase de tamborim est jouée.',
  parts: [
    S('tourne', 'tourne', 'Tournes', [
      V('n-contra', 'surdo-contra', 'Contra', '..s ... ..s ... | ..s ... ..s ...'),
      V('n-centre', 'surdo-centre', 'Centre', '... .ss ... .ss | ... .ss .ss .ss'),
      V('n-marc', 'surdo-marc', 'Marc', 's.. s.. s.. s.. | s.. s.. s.. s..'),
      {
        id: 'n-tamb', inst: 'tamborim', label: 'Tamborims (Tamb 3 ×1, Tamb 1 ×2, Tamb 2 ×3)',
        seq: [
          { label: 'Tamb 3 (+1)', pattern: 'x.x xx. x.x .xx | x.x xxx x.x ...', times: 1 },
          { label: 'Tamb 1 (+2)', pattern: '.xx x.. .xx x.. | .xx x.x .xx x..', times: 2 },
          { label: 'Tamb 2 (+3)', pattern: 'x.x .x. x.x .xx | x.x .x. x.x ...', times: 3 },
        ],
      },
      V('n-dj1', 'timba', 'Timba 1', 'x.o x.. x.o xo. | x.o x.. x.o xog'),
      V('n-dj2', 'timba', 'Timba 2', 'sx. sx. sx. sxo | sx. sx. sx. sxo'),
      V('n-caixa1', 'caixa', 'Caixa 1', 'xoo xoo xoo xoo | xoo xoo xoo xoo'),
      V('n-choc', 'chocalho', 'Chocalho (« shaker »)', 'Ooo Ooo Ooo Ooo | Ooo Ooo Ooo Ooo'),
      V('n-caixa2', 'caixa', 'Caixa 2', 'xox ooo xox ooo | xox ooo xox ooo'),
    ], { sources: [DRIVE('1o8xrG-QbjZtlLcvUm1TACjOWsKbKyCcQ')] }),
  ],
};

const CROSS = 'M12 3v18M3 12h18';

const tippy = {
  id: 'tippy-reggae',
  name: 'Tippy Reggae',
  style: 'Samba-reggae',
  subdivision: 4,
  beatsPerBar: 4,
  tempo: { default: 80, min: 60, max: 200 },
  origin: 'drive',
  status: 'a-verifier',
  folder: '1lrGxOq2m3YvFLcVFDygDfURpfE15F2ge',
  notes: 'Déroulement de référence et signes repris de la fiche TippyReggae_deroulement.',
  order: ['croix', 'g', 'poing', 'fuck', 'chut'],
  parts: [
    S('intro', 'intro', 'Intro', [
      V('ti-mestre', 'mestre', 'Chef (appel)', 'oo.o o... .ooo .... | oooo oo.o o... .... | - - - - | - - - - | - - - - | - - - -', { confidence: 'approx' }),
      V('ti-tous', 'tous', 'Tous',
        '.... ..o. .... ..o. | .... .... ..o. ..o. | o..o ..o. ..o. ..o. | oo.o o.o. ..o. ..o. | o..o ..o. ..o. ..o. | - - - -'),
      V('ti-contra', 'surdo-contra', 'Contra', '- - - - | - - - - | - - - - | - - - - | - - - - | x... - - -'),
      V('ti-repique', 'repique', 'Repique', '- - - - | - - - - | - - - - | - - - - | - - - - | - X... X... -'),
      V('ti-centre', 'surdo-centre', 'Centre', '- - - - | - - - - | - - - - | - - - - | - - - - | - - - oooo'),
    ], { sign: { text: 'Appel du chef' }, sources: [DRIVE('1Lt9x_JIdcKQGfO6HWLp8MF2lRCxZKD_0')] }),

    S('tourne', 'tourne', 'Tourne', [
      V('tt-contra', 'surdo-contra', 'Contra (2ème / resposta)', 's... x... s... x...', { slot: 'contra', level: 'base' }),
      V('tt-contra4', 'surdo-contra', 'Contra 4', 'o..o .... oooo ....', { slot: 'contra', level: 'avance' }),
      V('tt-centre', 'surdo-centre', 'Centre (3ème / corte)', '.... o.o. .... oooo'),
      V('tt-marc', 'surdo-marc', 'Marcação (1ère)', 'x... s... x... s...'),
      V('tt-tamb', 'tamborim', 'Tamborim', 'o..o ..o. o... o.o. | o..o ..o. oo.o o...', { confidence: 'approx' }),
    ], { notes: '△ (main posée sur la peau) est joué comme une frappe étouffée.', sources: [DRIVE('11MP405KV0D1jz4sI--cR5_1KKPjFQE0k'), DRIVE('1lzMyTaMXYqQoXhXOzP7Pgs8PGEF1P_kB')] }),

    S('croix', 'break', 'Break croix', [
      V('bc-aigus', 'aigus', 'Autres / aigus', '..oo ..f. ooo.........o... .... | o... .... x.x. .... | .... .... x.x. ....'),
      V('bc-djembe', 'timba', 'Timba', '- - - - | o.oo .o.o o.o. oo.o | .o.o o.o. o.o. oooo'),
      V('bc-surdo', 'surdo', 'Surdos', 's... ss.. .... s... | s... .... .... ss.s | .s.. .... s.s. ....'),
      V('bc-centre', 'surdo-centre', 'Centre', '- - - - | - - - - | - - - oooo'),
    ], { sign: { text: 'Croix avec les baguettes', drawing: CROSS }, sources: [DRIVE('1mxs4Qt6oinF6TFjy63KJ_AddC5nE4-7D')] }),

    S('g', 'break', 'Break G', [
      V('bg-aigus', 'aigus', 'Aigus', `${TA} | ${R(8)} | o.oo .o.o o.o. o... | o... o... oooo OOOO`),
      V('bg-rep', 'repique', 'Repique', `${R(4)} | oooo o.oo .o.o o.oo | ${R(4)} | .... .... .... ..xx | ..xx ..xx oooo OOOO`),
      V('bg-surdo', 'surdo', 'Surdos', `${TS} | ${R(4)} | s.ss .s.s s.ss s... | ${R(4)} | s... s... ssss SSSS`),
    ], { sign: { text: 'Griffes avec la main' }, notes: 'Arrêt Tippy puis 4 mesures. Dernière mesure : de pas fort à très fort.', sources: [DRIVE('19wdDpbENhZ_ndoz6GHbeFdvj_2n-bisL')] }),
    S('poing', 'break', 'Break poing', [
      V('bp-aigus', 'aigus', 'Tamb / caisse / repique', `${TA} | ${R(12)} | .... .... oooo oooo`),
      V('bp-agogo', 'agogo', 'Agogô', `${R(4)} | hhlh ..ll hhll .... | hhlh ..ll h.h. l... | hhlh ..ll hhll .... | hhhh llll hhhh llll`),
      V('bp-djembe', 'timba', 'Timba', `${R(16)} | .... oooo .... oooo`),
      V('bp-surdo', 'surdo', 'Surdos', `${TS} | ..s. ..ss ..ss .... | ..s. ..ss .... s... | ..s. ..ss ..ss .... | .... .... .... ssss`),
    ], { sign: { text: 'Poing fermé' }, notes: 'Agogô : ● = Ti (aigu), ▬ = Ton (grave), selon la légende de la fiche.', sources: [DRIVE('1VVhjO1QZjIo9wYdxofJKBIAgpZSsLZCM')] }),
    S('fuck', 'break', 'Break fuck', fuckVoices(), { sign: { text: 'Index et auriculaire levés' }, confidence: 'approx',
      notes: 'Arrêt, mesures 1-2 deux fois (TB + surdos), mesures 5 à 11, mesure 12 trois fois, puis la fin en triolets. Les têtes en « c » du TB sont lues comme étouffées. L’agogô double les surdos sur la cloche grave.',
      sources: [DRIVE('1pqt3CA9KM67Zei8Dwx35VkMEocE_ZDEu'), DRIVE('1TyKScTfzzmrmmwu4BbWahIJ5Vyeq6lgw')] }),

    S('chut', 'break', 'Break chut', [
      V('bh-aigus', 'aigus', 'Aigus', '..oo ..f. ooo.........o... .... | - - - -'),
      V('bh-surdo', 'surdo', 'Surdos', 's... ss.. .... s... | - - - -'),
      V('bh-centre', 'surdo-centre', 'Centre', '- - - - | - - - ssss'),
    ], { sign: { text: 'Index sur la bouche' }, sources: [DRIVE('1zfijcKSU6vyigNjgoQQno1u3f9k0znQt')] }),

    S('arret', 'arret', 'Arrêt', [
      V('ta-aigus', 'aigus', 'Autres', '..oo ..o. ooo.........o... ....'),
      V('ta-surdo', 'surdo', 'Surdo', 's... ss.. .... s...'),
    ], { sign: { text: 'À renseigner' }, sources: [DRIVE('11MP405KV0D1jz4sI--cR5_1KKPjFQE0k')] }),

    S('fin', 'fin', 'Break de fin', [
      V('tf-aigus', 'aigus', 'Aigus', '..oo ..f. ooo.........o... ..oo | ..f. ooo.........o... ..oo ..f. | ooo.........o... .... X... ....'),
      V('tf-surdo', 'surdo', 'Surdos', 's... ss.. .... s... | ss.. .... s... ss.. | .... .... s... ....'),
    ], { sign: { text: 'Baguette sur le cou' }, confidence: 'approx', sources: [DRIVE('158uxE7s0FQscQWiViBDzlJbXBRfYSZjV')] }),
  ],
};

const T_DRAW = 'M4 6h16M12 6v14';

const zoukae = {
  id: 'zoukae',
  name: 'Zoukaé',
  style: 'Zouk / samba-reggae',
  subdivision: 4,
  beatsPerBar: 4,
  tempo: { default: 146, min: 60, max: 200, rev: 2 },
  origin: 'drive',
  status: 'a-verifier',
  folder: '1maeAFM9K5DXEZzlBMIqYyIorL67RlXRt',
  notes: '« Contra + » et « Marc + » sont classés en niveau avancé (hypothèse). Agogô : ▬ lu comme cloche grave, ✕ comme cloche aiguë (hypothèse).',
  // Ordre relevé sur la vidéo des Festéjades 2024 (1:49, 2:31, 3:01, 3:29, 6:46). Break T non repéré ;
  // 3:01 et 3:29 = un même break dont Jerome cherche le nom (ce n'est pas le T).
  order: ['point', 'corcovado', 'a-nommer', 'a-nommer', 'corcovado'],
  parts: [
    S('intro', 'intro', 'Intro surdos', [
      V('zi-base', 'surdo', 'Surdos (base)', 's... - - - | - - - - | s... - - - | - - s... s... | s... - - - | - - - ..s. | s... - - - | - - x.x. x.x.', { slot: 'surdo', level: 'base' }),
      V('zi-av', 'surdo', 'Surdos (avancé)', 's..x g.o. o... o.x. | X... g... g... .... | s..x g.o. o... o.xx | s... .... s..o s... | s..x x.o. o... o.x. | X... .... .... ..s. | s..x ..o. o.xo o.xx | O... .... x.x. x.x.', { slot: 'surdo', level: 'avance' }),
    ], { notes: 'Au 2e passage, les deux derniers temps se jouent en frappes ouvertes (■).', sources: [DRIVE('1QqRW53701x8ToWknogv-xNzZ5r0-jpZh'), DRIVE('1DXHN4LEh45YVrn-SpfOETbHpqRTiSQPZ')] }),

    S('intro-aigus', 'intro', 'Intro aigus', [
      V('zia-aigus', 'aigus', 'Aigus', 'o..x o.x. o..x o.x. | o..x o.x. X..x o.x.', { confidence: 'approx' }),
    ], { notes: 'Les têtes notées « P » sont lues comme des frappes normales (hypothèse).', sources: [DRIVE('1w546JH_6HvkT0f5p3molManDX7K3vQ0a')] }),

    S('tourne', 'tourne', 'Tourne', [
      V('zt-contra-av', 'surdo-contra', 'Contra +', 'x... x.s. x... x.s. | x... x.s. xs.. x.s.', { slot: 'contra', level: 'avance' }),
      V('zt-contra', 'surdo-contra', 'Contra', 'x... s... x... s... | x... s... x... s...', { slot: 'contra', level: 'base' }),
      V('zt-centre', 'surdo-centre', 'Centre', 's... s.s. s... s.s. | s... s.s. ss.. s.s.'),
      V('zt-marc-av', 'surdo-marc', 'Marc +', 's... o... o... o... | s... o... o... o...', { slot: 'marc', level: 'avance' }),
      V('zt-marc', 'surdo-marc', 'Marc', 's... x... s... x... | s... x... s... x...', { slot: 'marc', level: 'base' }),
      V('zt-caixa', 'caixa', 'Caixa', 'x..x ..x. x... .... | x..x ..x. x.x. x...', { slot: 'caixa', level: 'base', confidence: 'approx' }),
      V('zt-caixa-av', 'caixa', 'Caixa +', 'xxxx ..x. x... .... | xxxx ..x. x.x. x...', { slot: 'caixa', level: 'avance', confidence: 'approx' }),
      V('zt-tamb', 'tamborim', 'Tamborim', 'x.xx ..x. x... x.x. | x..x x..x ..xx ..x.'),
      V('zt-agogo', 'agogo', 'Agogô', 'l..h h.h. h.l. l.h. | l..h h.h. h.l. l...', { slot: 'agogo', level: 'base', confidence: 'approx' }),
      {
        id: 'zt-agogo-var', inst: 'agogo', label: 'Agogô (variations)', slot: 'agogo', level: 'avance', confidence: 'approx',
        seq: [
          { label: 'Variation 1', pattern: 'l..h h.h. h.l. l.h. | l..h h.h. h.l. l...', times: 1 },
          { label: 'Variation 2', pattern: 'l..h h.h. h... .... | l..h h.h. h... l...', times: 1 },
          { label: 'Variation 3', pattern: 'l..h h.h. h.l. l... | l..h h.h. h... ....', times: 1 },
          { label: 'Variation 4', pattern: 'l..h h.h. h.l. l... | l..h h.h. h.l. l...', times: 1 },
        ],
      },
    ], { notes: 'Caixa, base : « Zou’kez com’ ça… Zou’kez com’ ça com’ ça ». Avancé : « Tagadagam Tam Tam… Tagadagam Ta’ta ta’tam ». Calé sur l’enregistrement chanté de Jerome.', sources: [DRIVE('1SaO-xDbEf-Q9IRhSFVGzmTk_oBNtEytK'), DRIVE('1KarxJ_PXCmz4F0P2AIskIk8UTPC4UdUn'), DRIVE('1dIP-ogN3JtZGZBokSKJ1nQhTmPv_5r6V')] }),

    S('a-nommer', 'break', 'Break à nommer', [
      V('zn-aigus', 'aigus', 'Aigus', 'x.x. x.x. ..x. x...'),
    ], { sign: { text: 'À renseigner' }, confidence: 'approx', notes: 'Relevé à l’oreille sur la vidéo des Festéjades 2024 (3:01 et 3:29), à confirmer. Nom et partie des surdos inconnus.' }),
    S('t', 'break', 'Break T', [], { sign: { text: 'Les mains forment un T', drawing: T_DRAW }, confidence: 'todo' }),
    S('point', 'break', 'Break point', [
      V('zp-surdo', 'graves', 'Surdos', 's... s... s... s...'),
    ], { sign: { text: 'Poing contre la main levée à plat' }, confidence: 'approx', sources: [DRIVE('1vUp4HX98e31jNQzhQHQcNYSavXchX5wk')] }),
    S('corcovado', 'break', 'Break corcovado', [
      V('zc-aigus', 'aigus', 'Aigus', 'x.xx x.x. x..x x.x. | O.O. O.O. O.O. O.O.'),
      V('zc-surdo', 'surdo', 'Surdos', 's... s.s. s... s.s. | S.S. S.S. .... ....', { confidence: 'approx' }),
    ], { sign: { text: 'Bras écartés' }, confidence: 'approx', notes: 'Relevé à l’oreille sur la vidéo des Festéjades 2024 (pas de partition dans le Drive), à confirmer : appel x..x x.x. sur les temps 3 et 4, puis huit croches à l’unisson.' }),
  ],
};

const swing = {
  id: 'swing',
  name: 'Swing',
  style: 'Swing (joué binaire)',
  subdivision: 4,
  beatsPerBar: 4,
  tempo: { default: 150, min: 60, max: 200, rev: 2 },
  origin: 'drive',
  status: 'a-verifier',
  folder: '1UjpQ_IH6Hm64YyFR72_JmGmRiM13LyEc',
  notes: 'Swing joué binaire (le balancement n’est pas noté).',
  order: ['egyptien'],
  parts: [
    S('intro', 'intro', 'Intro (I, II, III)', chain([
      { len: 40, voices: {
        aigus: ['aigus', 'Aigus', `..xx ..xx .... .... | ..xx ..xx .... x... | ..xx ..xx .... .... | ..xx ..xx .... x... | ${R(24)}`],
        graves: ['graves', 'Surdos', `s... .... s... .... | s... .... s.s. .... | s... .... s... .... | s... .... ..s. .... | ${R(24)}`],
        caixa: ['caixa', 'Caisses', `${R(16)} | ${rep('..x. ..x. ..x. ..xx', 6)}`],
        marc: ['surdo-marc', 'Marc', `${R(16)} | ${rep('s... s... s... s...', 6)}`],
        tamb: ['tamborim', 'Tamborim', `${R(32)} | x.x. x.x. x..x .... | x.x. x.x. x.xx ....`],
      } },
      { len: 8, voices: {
        choc: ['chocalho', 'Chocalho', rep('..o. ..o. ..o. ..o.', 2)],
        caixa: ['caixa', 'Caisses', rep('..x. ..x. ..x. ..xx', 2)],
        graves: ['graves', 'Surdos', 's... .... .... .... | s... .... .... ....'],
      } },
      { len: 8, voices: {
        rep: ['repique', 'Repique', 'o.x. o.x. o.x. ogx. | o.x. o.x. o.x. ogx.'],
        choc: ['chocalho', 'Chocalho', rep('..o. ..o. ..o. ..o.', 2)],
        caixa: ['caixa', 'Caisses', rep('..x. ..x. ..x. ..xx', 2)],
      } },
    ], 'si'), { confidence: 'approx', notes: 'Intro I (systèmes 1 et 2, caisses et marc ×2, entrée des tamborims), puis intro II (chocalho), puis intro III (repique), enchaînées.', sources: [DRIVE('1XNQ4rIg2JTfglOYvLwcTNXMJkgpKjalK'), DRIVE('1FXMR9wHK2rJtrbTHIANlW-D3crex5I0J'), DRIVE('1LkrqWJ-mIiST2vECcn1nXWXBmxbyIJXP')] }),

    S('tourne', 'tourne', 'Tourne', [
      V('st-contra-av', 'surdo-contra', 'Contra +', '..s. s.s. s.s. s.s. | .... ..s. s... s... | ..s. s.s. s... .... | ..ss s.ss s... s...', { slot: 'contra', level: 'avance' }),
      V('st-contra', 'surdo-contra', 'Contra', rep('.... s... .... s...', 4), { slot: 'contra', level: 'base' }),
      V('st-centre', 'surdo-centre', 'Centre', 's... .... .... .... | s... ..ss s... s... | s... .... s..s s.s. | s... .... .... ..s.'),
      V('st-marc-av', 'surdo-marc', 'Marc (noires)', rep('s... s... s... s...', 4), { slot: 'marc', level: 'avance' }),
      V('st-marc', 'surdo-marc', 'Marc', rep('s... .... s... ....', 4), { slot: 'marc', level: 'base' }),
    ], { sources: [DRIVE('1cHFmvGq14SAFFptRktzJ0MyHnq-YE3v1')] }),

    S('egyptien', 'break', 'Break égyptien', [
      V('se-surdo', 'graves', 'Surdos', rep('s... .... s... ....', 14)),
      V('se-contra', 'surdo-contra', 'Contra', `${R(16)} | ${rep('.... x... .... ..x. | .... x... .... x...', 3)} | .... x... .... ..x. | .... x... x... ....`),
      V('se-centre', 'surdo-centre', 'Centre', `${R(16)} | ${rep('o... o... o.s. o... | o... o... o.s. o...', 3)} | o... o... o.s. o... | o.s. o.s. s... ....`),
    ], { sign: { text: 'À renseigner' }, confidence: 'approx', notes: 'Surdos 4 fois seuls, puis contra et centre 3 fois, puis la fin.', sources: [DRIVE('1rKMQYtLTGGgyLAVzdVXsfHk9XEwtpkBV')] }),
  ],
};

// ---------------------------------------------------------------------------
// Morceaux ajoutés en v3 (import complet du Drive). Lecture de photos manuscrites :
// les passages incertains sont marqués confidence: 'approx'.

const SA = 'oo.o o.o. o... ....'; // arrêt samba, aigus
const SS = 's... ..s. s... ....'; // arrêt samba, surdos
const samba = {
  id: 'samba',
  name: 'Danse du feu (Samba)',
  style: 'Samba',
  subdivision: 4,
  beatsPerBar: 4,
  tempo: { default: 163, min: 60, max: 200, rev: 2 },
  origin: 'drive',
  status: 'a-verifier',
  folder: '1QdiNawdhmSwTBHO4zYDUsKtWGFZFhs20',
  notes: 'Aucune grille de tourne dans le Drive : la tourne proposée est une samba générique à remplacer. La plupart des breaks commencent par l’arrêt samba.',
  order: ['win', 'yo', 'gun', 'poisson', 'qr', 'p', 'cyril', 'courts'],
  parts: [
    S('intro', 'intro', 'Intro', [
      V('si-rep', 'repique', 'Repique', 'oo.o o... oo.o o... | oo.o o.oo .oo. O...'),
      V('si-tous', 'tous', 'Tous', '.... ..s. .... ..s. | .... .... .... ..s.'),
    ], { sources: [DRIVE('15yKpDWrm3LDggiKqe9ZE9ThtZ-DwLX8Q')] }),
    S('tourne', 'tourne', 'Tourne (générique)', [
      V('st-marc', 'surdo-marc', 'Marcação', 'x... s... x... s...'),
      V('st-contra', 'surdo-contra', 'Contra', 's... x... s... x...'),
      V('st-centre', 'surdo-centre', 'Centre', '.... ..s. .... s.s.'),
      V('st-caixa', 'caixa', 'Caixa', 'x.xx x.xx x.xx x.xx'),
      V('st-tamb', 'tamborim', 'Tamborim', 'x.xx .xx. x.xx .xx.'),
    ], { confidence: 'approx', notes: 'Pas de partition de tourne dans le Drive : grille de samba standard, à remplacer par la vraie.' }),
    S('arret', 'arret', 'Arrêt samba', [
      V('sa-aigus', 'aigus', 'Aigus', SA), V('sa-surdo', 'surdo', 'Surdos', SS),
    ], { sources: [DRIVE('1ftekCZhpghc4YNF2xPxdKyNz8mkgU7KK')] }),
    S('win', 'break', 'Break win', [
      V('sw-aigus', 'aigus', 'Aigus', `${SA} | o... ..o. o... ..o.`),
      V('sw-surdo', 'surdo', 'Surdos', `${SS} | s... ..s. s... ..s.`),
    ], { sign: { text: 'À renseigner' }, notes: 'Le dernier temps des aigus est entre parenthèses (optionnel).', sources: [DRIVE('1ftekCZhpghc4YNF2xPxdKyNz8mkgU7KK')] }),
    S('yo', 'break', 'Break yo !', [
      V('sy-timba', 'timba', 'TB (timba)', [R(4),
        '.... o... .... o... | .... o... .... o...', '.... o... .... o... | .... o... .... oo..',
        '.... o... .... o... | .... o... o.o. o...', '.... o... .... o... | .... o... .... oooo',
        '.... o... .... o... | ..oo o... o.o. o...', '.... o... .... o... | ..oo o... o.o. o.o.'].join(' | ')),
      V('sy-aigus', 'aigus', 'Aigus', `${SA} | ${rep('.... f... .... f... | .... f... .... f...', 6)}`),
      V('sy-surdo', 'surdo', 'Surdos', `${SS} | ${rep('s... ..s. ..s. ..s. | s... ..s. .... ....', 6)}`),
    ], { sign: { text: 'À renseigner' }, notes: 'Le dernier système se répète à volonté.', sources: [DRIVE('1igR2r34T2ETg0eYugzz4gog45PDCzaot'), DRIVE('1z0idNBEvgCC5t8BVMtdyF8fNZO4Cw1uR')] }),
    S('gun', 'break', 'Break gun', [
      V('sg-aigus', 'aigus', 'Aigus', `${SA} | o..o ..o. o.o. ..o.`),
      V('sg-surdo', 'surdo', 'Surdos (arrêt)', `${SS} | ${R(4)}`),
      V('sg-contra', 'surdo-contra', 'Contra', `${R(4)} | o..o .... .... ....`),
      V('sg-centre', 'surdo-centre', 'Centre', `${R(4)} | .... .... o... o...`),
      V('sg-marc', 'surdo-marc', 'Marcação', `${R(4)} | .... ..o. ..o. ....`),
    ], { sign: { text: '« Pistolet »' }, notes: 'Les 4 derniers temps tournent en boucle jusqu’au signe suivant.', sources: [DRIVE('1CuNNDoxm1Q41zRGb_GBUJBTzCfReSG4Z')] }),
    S('poisson', 'break', 'Break poisson', [
      V('sp-rep', 'repique', 'Repique', `${rep(`o.o. o.o. o.o. o.o. | ${R(4)}`, 3)} | o.o. o.o. o.o. o.o. | O... - - -`),
      V('sp-tous', 'tous', 'Tous', `${R(8)} | g.g. g.g. g.g. g.g. | ${R(4)} | o.o. o.o. o.o. o.o. | ${R(4)} | O.O. O.O. O.O. O.O. | O... - - -`),
    ], { sign: { text: 'Joues gonflées' }, confidence: 'approx', notes: 'Quatre passages : repique seul, puis tous de plus en plus fort (piano, mi-fort, fort). Entre deux appels, on reprend la tourne (laissée vide ici).', sources: [DRIVE('1OsHKb52-mMMEfxqJOUs0uWUE3iGQquDS')] }),
    S('qr', 'conversation', 'Questions-réponses', (() => {
      // Le repique pose les questions, tous répondent selon la partition (pas toujours la même phrase).
      const r = p => ['repique', 'Repique (questions)', p], t = p => ['tous', 'Tous (réponses)', p];
      const s1 = { len: 8, voices: { rep: r('ooo o.o ooo o.o | ooo ooo ooo o..'), tous: t('... ... ... ... | ... ... ... ..s') } };
      const s2 = { len: 8, voices: { rep: r('... ... ... ... | ... ... ... ..o'), tous: t('sss s.s sss s.s | sss sss sss s..') } };
      const s3 = { len: 8, voices: { rep: r('x.o. o.x. x.o. o... | - - - -'), tous: t('- - - - | s.s. ..s. s.s. s...') } };
      const s4 = { len: 8, voices: { rep: r('ooo...o. x... ooo...o. x... | ooo...o. x... - -'), tous: t('- - - - | - - s... s...') } };
      const s5 = { len: 8, voices: { rep: r('o.o o.o ooo o.. | ... ... ... ...'), tous: t('... ... ... ... | s.s s.s sss s..') } };
      const s6 = { len: 8, voices: { rep: r('o.o. o... o.o. o... | o.o. oo.o o.o. o...') } };
      const s7 = { len: 8, voices: { tous: t('s.s. s... s.s. s... | s.s. ss.s s.s. s...') } };
      return chain([s1, s2, s1, s2, s3, s3, s4, s4, s5, s5, s6, s7, s6, s7], 'sq');
    })(), { confidence: 'approx', notes: 'Le repique pose les questions, tous répondent en suivant la partition (la réponse n’est pas toujours la même phrase). Anacrouse du repique (..o) avant le début. Plusieurs passages en triolets.', sources: [DRIVE('1leTiTVfCxuEFppUrNu_NYA9LZMEA-aLe'), DRIVE('1ZA6u2GnS8zEQ4DfvgVzwpfrmeYPOSvs6')] }),
    S('p', 'break', 'Break P', [
      V('sP-aigus', 'aigus', 'Aigus', `${SA} | ...o .... ...o ....`),
      V('sP-contra', 'surdo-contra', 'Contra', `${SS} | .... ..s. .... ..s.`),
      V('sP-marc', 'surdo-marc', 'Marc + centre', 's... ..s. s... s... | s... s... s... s...'),
      V('sP-centre', 'surdo-centre', 'Centre', 's... ..s. s... s... | s... s... s... s...'),
    ], { sign: { text: 'Baguette et 2 doigts' }, notes: 'Les 4 derniers temps se répètent.', sources: [DRIVE('1F5eV2fv7f4ps9LWIy7uShfz_oQEE2x9a')] }),
    S('cyril', 'break', 'Break Cyril', [
      V('sc-aigus', 'aigus', 'Aigus', `${SA} | ..o. o... ..o. o... | ..o. ..o. ..o. ..o.`),
      V('sc-surdo', 'surdo', 'Surdos', 's... ..s. s... ..s. | s... ..s. s... ..s. | s... s... s... s...'),
    ], { sign: { text: '2 doigts devant les yeux' }, sources: [DRIVE('1aTLtxzIoIaorS0jwUfs_n6PHUm5Xl_dE')] }),
    S('courts', 'break', 'Breaks courts', [
      V('sk-aigus', 'aigus', 'Aigus', 'oo.o o.o. o... ....'),
      V('sk-surdo', 'surdo', 'Surdos', 'ss.s s.s. s... ....'),
      V('sk-centre', 'surdo-centre', 'Centre', '.... .... .... ..s.'),
    ], { sign: { text: 'C avec 2 doigts' }, sources: [DRIVE('1Z2rQYWyqcImngfSSr8QweF7Z3QpPhRJg')] }),
    S('fin', 'fin', 'Break de fin', [
      V('sf-aigus', 'aigus', 'Aigus', 'o..o ..o. .O.. o.o. | o... ..o. .O.. o.o. | o..o ..o. .O.. o.o. | o... - - -'),
      V('sf-surdo', 'surdo', 'Surdos', 'x..x ..x. .s.. x.x. | s..x ..x. .s.. x.x. | x..x ..x. .s.. x.x. | x... - - -'),
    ], { sign: { text: '4 coups de sifflet' }, notes: 'Pas d’arrêt avant. Point sur la note = note fermée (étouffée).', sources: [DRIVE('1nfkonOt7JaSx6QgelbnBsf2KExSuxkO9')] }),
  ],
};

const gwadalada = {
  id: 'gwadalada',
  name: 'Gwadalada',
  style: 'Gwoka / samba-reggae',
  subdivision: 4,
  beatsPerBar: 4,
  tempo: { default: 157, min: 60, max: 200, rev: 2 },
  origin: 'drive',
  status: 'a-verifier',
  folder: '1-YPFHxkkU4ijvdTEqnphwVcbPCTrTYwp',
  notes: 'Le break 5 est construit autour de la clave 3-2.',
  // Ordre relevé sur la vidéo des Festéjades 2024 (1:56, 2:22, 3:11, 4:06). Break 1-4 non repéré.
  order: ['b2', 'sans-surdos', 'b5', 'b13'],
  parts: [
    S('intro', 'intro', 'Intro', [
      V('gi-aigus', 'aigus', 'Aigus', '- - - - | - f.f. - f... | - - - - | - g.gg o.oo O.OO | OOO. - f... - | f... - f... - | f... - f... ..oo | o... - - -'),
      V('gi-timba', 'timba', 'Timba', `- - - - | - - o.o. ..oo | o... - - - | - - - - | ${R(16)}`),
      V('gi-double', 'surdo', 'Surdo double (double mailloche)', 's.ss s.ss s.ss sss. | S... - - - | ...s ss.. s... s.s. | s.s. - - - | - s..s ..s. s... | - s..s ..s. s... | - s..s ..s. s... | - ssss s... -'),
      V('gi-s2', 'surdo', 'Surdo 2', 'S... s... s... s... | s... - - - | - s... s... s... | s... - - - | - s..s ..s. s... | - s..s ..s. s... | - s..s ..s. s... | - s... s... -'),
    ], { confidence: 'approx', sources: [DRIVE('1pD6Mfx2tjJbSTKuiy9_PbRfwWoA-uVfr')] }),
    S('tourne', 'tourne', 'Tourne', [
      V('gt-contra', 'surdo-contra', 'Contra', 'x... s... x... s... | x... s... x... s...'),
      V('gt-centre', 'surdo-centre', 'Centre', '.... ..s. .... ..s. | .... ..s. ..s. ..s. | .... ..s. .... ..s. | .... ..ss ..s. ..s.', { slot: 'centre', level: 'base' }),
      V('gt-centre-d', 'surdo-centre', 'Centre doble', '.... s.ss .... ssss | .... s.ss s.s. s.ss', { slot: 'centre', level: 'avance' }),
      V('gt-marc', 'surdo-marc', 'Marcação', 's... x... s... x... | s... x... s... x...'),
      V('gt-agogo', 'agogo', 'Agogô', 'h..h ..h. ..h. h...', { confidence: 'approx' }),
    ], { notes: '△ joué comme une frappe étouffée.', sources: [DRIVE('19n8Vu8ltpEEbnxZ-PxwTzJI9i_vlES8u'), DRIVE('1uUbBJM-xj6VjIIZqjBInZOey8kVCkTC8')] }),
    S('b14', 'break', 'Break 1-4', [
      V('g14-aigus', 'aigus', 'Aigus', rep('..f. ..f. ..f. ..f.', 2)),
      V('g14-surdo', 'surdo', 'Surdos', 's... s... s... s... | s.s. s.s. s.s. s.s.'),
    ], { sign: { text: 'À renseigner' }, sources: [DRIVE('1zAL5zXeo8rrhPj62UUvbXAOVnolzhQew')] }),
    S('b13', 'break', 'Break 1-3', [
      V('g13-aigus', 'aigus', 'Aigus', rep('..f. ..f. ..f. ..f.', 2)),
      V('g13-surdo', 'surdo', 'Surdos', 's... s... s... s... | s... s.s. s... s.s.'),
    ], { sign: { text: 'À renseigner' }, notes: 'Puis retour à la tourne.', sources: [DRIVE('1zAL5zXeo8rrhPj62UUvbXAOVnolzhQew')] }),
    S('b2', 'break', 'Break 2', [
      V('g2-tous', 'tous', 'Tous', 'g..g g.g. g.g. OO..'),
    ], { sign: { text: 'À renseigner' }, notes: '« C’est le break de Gua-da-LA-DA » : piano puis accents.', sources: [DRIVE('1oZzosJBBYv6cK70kB3X8iHlUzYxT9iwW')] }),
    S('b5', 'break', 'Break 5', [
      V('g5-tous', 'tous', 'Tous', 'o... .... .... .... | o... .... ..o. o... | o... .... .... o... | o... ..o. .... .... | o... ..o. .... o... | o..o ..o. .... .... | o..o ..o. ..o. o... | o..g ..g. ..o. o...'),
    ], { sign: { text: 'À renseigner' }, confidence: 'approx', notes: 'La clave 3-2 se construit petit à petit, puis retour à la tourne.', sources: [DRIVE('115kMUozJWxReRrHsrgArXdcpwnYCJ4ik')] }),
    S('sans-surdos', 'break', 'Passage sans surdos', [
      V('gss-agogo', 'agogo', 'Agogô (clave)', rep('h..h ..h. ..h. h...', 16)),
    ], { sign: { text: 'À renseigner' }, confidence: 'approx', notes: 'Relevé sur la vidéo des Festéjades 2024 (2:22 à 2:45, 15 ou 16 mesures), à confirmer : les surdos se retirent, la clave ressort. Les autres aigus continuent, mais leur tourne n’est pas dans le Drive.' }),
    S('fin', 'fin', 'Break de fin', [
      V('gf-tous', 'tous', 'Tous', 'o..o ..o. ..o. O...'),
    ], { sign: { text: 'À renseigner' }, confidence: 'approx', notes: 'Relevé à l’oreille sur la vidéo des Festéjades 2024 (pas de partition dans le Drive), à confirmer : une clave complète, puis silence.' }),
  ],
};

const luz = {
  id: 'luz',
  name: 'Luz',
  style: 'Samba-reggae',
  subdivision: 4,
  beatsPerBar: 4,
  tempo: { default: 150, min: 60, max: 200 },
  origin: 'drive',
  status: 'a-verifier',
  folder: '1bJaDkChJpf8zf-vwtMYHihV7N_jcduu7',
  notes: '',
  order: ['frontale', 'electrique', 'lumiere', 'stop'],
  parts: [
    // Relevée sur un enregistrement de la troupe (24/12/2026) : 22 temps, l'appel part 2 temps après la fin du débit.
    S('intro', 'intro', 'Intro', [
      V('li-caixa', 'caixa', 'Caisse (débit accentué, puis appel)', `${rep('OooO OooO OooO OOoO', 3)} | O... .... O.O. .ogo | O.O. O... .... .... | .... ....`),
      V('li-tous', 'tous', 'Tous (1 2 3 4 5)', `${R(18)} O.O. O.O. | O... ....`),
      V('li-voix', 'voix', 'Cri', `${R(20)} | .... v...`, { words: ['Luz'] }),
    ], {
      // Placement et force mesurés sur l'enregistrement : la dernière double croche arrive tôt, le 1 est appuyé.
      feel: {
        inst: 'caixa', bars: 3,
        time: [0, 0.01, -0.025, -0.025, 0, 0.01, -0.025, -0.025, 0, 0.01, -0.025, -0.025, 0, 0.05, -0.05, 0.01],
        gain: [1.3, 0.5, 0.42, 0.8, 0.78, 0.42, 0.45, 0.78, 0.78, 0.48, 0.5, 0.82, 0.78, 0.85, 0.55, 0.85],
      },
      sign: { text: 'À renseigner' }, notes: 'La caisse joue 3 mesures de débit accentué, s’arrête 2 temps, puis fait l’appel (4 temps). Tous répondent 1 2 3 4 5, crient « Luz ! », et la tourne démarre.' }),
    S('tourne', 'tourne', 'Tourne', [
      V('lt-contra', 'surdo-contra', 'Contra', 's... .... s... ....'),
      V('lt-centre', 'surdo-centre', 'Centre', '.... ..s. .... ..s. | .... ..s. ..s. ..s. | .... ..s. .... ..s. | .... ..s. ..s. ....'),
      V('lt-marc', 'surdo-marc', 'Marcação', '.... s... .... s...'),
    ], { sources: [DRIVE('1aHwpUm_xdU1DtGHXTeUHwY5ajqKleCl0')] }),
    S('frontale', 'break', 'Break frontale', [
      V('lf-aigus', 'aigus', 'Aigus', '...x x.x. ..x. .... | ...x x.x. x... .... | ...x x.x. x.x. x... | - - - - | ...x x.x. ..x. .... | ...x x.x. x.x. x... | ...x x.x. .... x... | x.x. x.x. x... ....'),
      V('lf-surdo', 'surdo', 'Surdos', 's... .... .... s... | s... .... .... .... | s... .... .... .... | s.s. ..s. ..s. s... | s... .... .... s... | s... .... .... .... | s... .... s.s. .... | s.s. s.s. s... ....'),
    ], { sign: { text: 'À renseigner' }, notes: 'Fin : roulement, frappe de départ, puis le centre relance.', sources: [DRIVE('16QKCitB8sq3JnThrQV0hK0DOL2Cp8Px6')] }),
    S('electrique', 'break', 'Break électrique', [
      V('le-tous', 'tous', 'Tous', rep('s... .... .... ..s. | s... .... .... s.s. | s... .... ..s. s.s. | s... .... .... ....', 4)),
      V('le-centre', 'surdo-centre', 'Centre (fin)', `${R(56)} | .... .... .... .... | .... ..s. ..s. ..s.`),
      V('le-contra', 'surdo-contra', 'Contra (fin)', `${R(56)} | .... .... .... .... | .... .... x... x...`),
    ], { sign: { text: 'À renseigner' }, notes: 'Deux phrases A et B jouées 4 fois, le dernier B se termine par l’appel du centre et du contra.', sources: [DRIVE('17FbGlJQmwW3sfm_bOiqjC-tBSy7d3vIL')] }),
    S('lumiere', 'break', 'Break lumière', [
      V('ll-contra', 'surdo-contra', 'Contra', `${rep('s... .... ..s. s... | s... .... .... ....', 3)} | s... .... .... .... | s.s. s.s. s... ....`),
      V('ll-centre', 'surdo-centre', 'Centre', `${rep('s... .... ..s. s... | s... .... .... ....', 3)} | s..s s.s. s.s. s... | s.s. s.s. s... ....`),
      V('ll-marc', 'surdo-marc', 'Marcação', `${rep('s... .... ..s. s... | s... .... .... ....', 3)} | s... .... .... .... | s.s. s.s. s... ....`),
      V('ll-aigus', 'aigus', 'Aigus (base)', `${rep('x... x.x. ..x. x... | x... - - -', 3)} | x... x.x. ..x. x... | x.x. x.x. X... O...`),
    ], { sign: { text: 'À renseigner' }, notes: 'De piano à fort sur le dernier passage.', sources: [DRIVE('1Amq0Xlg5tdxIBCbtNsX6LX2RHevCOtIz'), DRIVE('1OvkxxL_O03boY_GRuERnmUnPrGtJIJWt')] }),
    S('stop', 'break', 'Break stop', [
      V('ls-choc', 'chocalho', 'Chocalho', [rep('o.o. o.o. o.o. o.o. | o... - - -', 2), rep('o.o. o.o. o... -', 2), 'o... o... o... o... | o... o... o... -'].join(' | ')),
      V('ls-caixa', 'caixa', 'Caixa', [rep('x..x x.x. ..xx x.x. | x... - - -', 2), rep('x..x x.x. - -', 2), 'x..x x.x. ..xx x.x. | x.x. x.x. x... -'].join(' | ')),
      V('ls-tamb', 'tamborim', 'Tamborim', [rep('x.x. ..xx x.x. x..x | x... - - -', 2), rep('x.x. ..xx x... -', 2), 'x.x. ..xx x.x. x..x | x.x. x.x. x... -'].join(' | ')),
      V('ls-rep', 'repique', 'Repique', [rep('x.x. ..xx x.x. x..x | x... - - -', 2), rep('x.x. ..xx x... -', 2), 'x.x. ..xx x.x. x..x | x.x. x.x. x... -'].join(' | ')),
      V('ls-timba', 'timba', 'Timba', [rep('x... s.oo ..o. s..x | x... - - -', 2), rep('x... s... s... -', 2), 'x... s.oo ..o. s..x | o.o. o.o. o... -'].join(' | ')),
      V('ls-agogo', 'agogo', 'Agogô', [rep('l... h.h. ..h. h... | l... - - -', 2), rep('l... h.h. - -', 2), 'l... h.h. ..h. h... | l.l. l.l. l... -'].join(' | ')),
      V('ls-contra', 'surdo-contra', 'Contra', [rep('s... .... s... .... | s... - - -', 2), rep('s... .... s... -', 2), 's... .... s... .... | s... s... s... -'].join(' | ')),
      V('ls-centre', 'surdo-centre', 'Centre', [rep('.... ..s. .... ..s. | - - - -', 2), rep('.... ..s. - -', 2), '.... ..s. .... ..s. | s.s. s.s. s... -'].join(' | ')),
      V('ls-marc', 'surdo-marc', 'Marcação', [rep('.... s... .... s... | - - - -', 2), rep('.... s... - -', 2), '.... s... .... s... | s... s... s... -'].join(' | ')),
    ], { sign: { text: 'À renseigner' }, notes: 'Un seul break en trois temps : stop 1 (cinq temps puis silence, deux fois), stop 2 (deux cellules de trois temps), stop 3 (sept temps puis silence).', sources: [DRIVE('1HD28-VXE4pZd9vyFornbKddORlskcIe8'), DRIVE('1MPfB9-7eT2dRmL80pB-qNcj-WAXOP8sA'), DRIVE('1l8aVSKds0LyAQBTUUXfsFsg2rqurd0gj')] }),
    S('fin', 'fin', 'Break de fin', [
      V('lz-surdo', 'surdo', 'Surdos', 's..s ..s. .... .... | s..s ..s. .... .... | s... .... s.s. .... | s.s. s.s. s... .... | - - - - | - - - -'),
      V('lz-aigus', 'aigus', 'Aigus', '.... .... ..x. x... | .... .... ..x. x.x. | ...x x.x. .... x... | x.x. x.x. x... .... | - - - - | - - - -'),
      V('lz-tous', 'tous', 'Tous (poum final)', `${R(16)} | - - - - | O... - - -`),
    ], { sign: { text: 'À renseigner' }, notes: 'Après la phrase, 4 temps de silence puis un « poum » de tous les instruments sur le 1.', sources: [DRIVE('1rWzvr_Q-5AS4K0dMA5XqneS8D2qvKv8u')] }),
  ],
};

const AYO_P = 'xxx.x.x. x.xx ..xxx... x.xx';
const AYO_C = '..xx ..x. ..xx ..x.';
const AYO_D = '..ss ..s. s.ss .ss.';
const ayo = {
  id: 'ayo',
  name: 'Ayo',
  style: 'Samba-reggae',
  subdivision: 4,
  beatsPerBar: 4,
  tempo: { default: 150, min: 60, max: 200, rev: 3 },
  origin: 'drive',
  status: 'a-verifier',
  folder: '1dIx6zjcsZlj9aYOGTYFVL1ORt2EWeR3Q',
  notes: '',
  // Ordre relevé sur la vidéo des Festéjades 2024 (0:34, 3:05, 3:52). Break 8 et conversation non joués.
  order: ['break2', 'break1', 'break2'],
  parts: [
    S('intro', 'intro', 'Intro', [
      V('ai-rep', 'repique', 'Repique', `${R(20)} | ${AYO_P} | ${R(4)} | ${R(8)} | ${AYO_P} | ${R(4)} | ${AYO_P} | xxx.x... xxx.x... xxx.x... x...`),
      V('ai-tous', 'tous', 'Tous', `${rep('s.s. s.s. s.s. s.s.', 4)} | ${R(4)} | ${R(8)} | ${AYO_P} | x... - - - | ${R(16)}`),
      V('ai-surdo', 'surdo', 'Surdos', `${R(20)} | ` + '- - - - | s... - - - | - - - - | s... - - - | s... - - - | s... - - - | s... - - - | s... - - -'),
      V('ai-aigus', 'aigus', 'Aigus', `${R(20)} | ${R(16)} | - x... - x... | - x... - x... | - x... - x... | - - - -`),
    ], {
      // Crescendo de 4 × 8 coups à deux coups par temps, puis 4 temps de silence (relevé sur l'enregistrement de Jerome).
      dyn: [{ from: 0, gain: 0.04 }, { from: 4, gain: 0.16 }, { from: 8, gain: 0.5 }, { from: 12, gain: 1.3 }, { from: 16, gain: 1 }],
      notes: 'Crescendo : tous jouent 4 × 8 coups, deux par temps, de quasi inaudible à très fort, un palier tous les 8 coups. 4 temps de silence, puis phrase d’appel du repique (en triples croches), reprise par tous au 2e passage.', sources: [DRIVE('1d2LCREHe-4DjbYaoEmMEqqG55a3lgYtW')] }),
    S('tourne', 'tourne', 'Tourne', [
      V('at-contra', 'surdo-contra', 'Contra', 's... x... s... x...'),
      V('at-marc', 'surdo-marc', 'Marcação', 'x... s... x... s...'),
      V('at-double', 'surdo', 'Surdo double (double mailloche)', `..ss ..s. s.ss .ss. | ...s ..s. - - | ..ss ..s. s.ss .ss. | - ..s. ..s. - | ${rep('..ss ..s. s.ss .ss. | ...s ..s. ..s. -', 2)}`, { confidence: 'approx' }),
      V('at-rep', 'repique', 'Repique', 'x.xo ..o. o... o.o. | x.xo ..o. o... o.xo | x.xo ..o. o... o.o. | x.xo ..o. oxo. o.f.'),
      V('at-agogo', 'agogo', 'Agogô', 'l... ..l. l... l... | l..h h.l. h.l. l.h. | l... ..l. l... l... | l..h h.l. h... ....'),
      V('at-tamb', 'tamborim', 'Tamborim', 'x... ..x. x... x.x. | x..x ..x. x.x. x... | x..x ..x. x... x.x. | x..x ..xx ..x. x.g. | x... x... x... x.x. | x.xx ..x. x... .... | x... x... x.x. x.xx | ..xx .x.. x.x. ..x.'),
    ], { notes: '△ joué comme une frappe étouffée. Agogô : ■ = grave. À la 4e fois, l’agogô finit par l..h h.l. h.l. l.l.', sources: [DRIVE('156w5eXw9KuU6OcyJs9V8r43wQLsTTO3S'), DRIVE('1nJKpgd_rrADeVeD_rNjtTFPG4hCqNA7x'), DRIVE('1yVl7AlxXDsdTOeQ5Q8I2cxlTj8INE_01'), DRIVE('1Go4mcZ-AFZenVySwcTmHcG-dE3iDhpm5')] }),
    S('break1', 'break', 'Break 1', [
      V('a1-timba', 'timba', 'Timba', `${rep('s.oo s.x. s.oo s.x. | x..o s.o. s.x. s.x.', 3)} | x.xx x.x. x.x. x... | - - - -`),
      V('a1-tous', 'tous', 'Tous', `s... - - - | s... - - - | s... - - - | s... - - - | s... - s... - | s... s... s... s... | ${R(8)}`),
      V('a1-double', 'surdo', 'Surdo double (double mailloche)', `${R(24)} | s.ss s.s. s.ss .ss. | - - - -`),
      V('a1-surdo', 'surdo', 'Surdos', `${R(24)} | s.s. s.s. s.s. s... | - - - -`),
      V('a1-caixa', 'caixa', 'Caixa', `${R(24)} | xxxx xxxx xxxx x... | O... - - -`),
      V('a1-tamb', 'tamborim', 'Tamborim', `${R(24)} | x.x. x.x. x.x. x.x. | x... - - -`),
      V('a1-rep', 'repique', 'Repique', `${R(24)} | x.x. x.x. x.x. x... | ooo...O. O...ooo. ..O.O.O. O...`),
    ], { sign: { text: 'À renseigner' }, confidence: 'approx', notes: 'La timba joue sa phrase 3 fois pendant que tous marquent les temps, puis la fin à tous.', sources: [DRIVE('1MxmtLeBzK07cYiB8ltEEyR4cD-zCc8ii')] }),
    S('break2', 'break', 'Break 2', [
      V('a2-caixa', 'caixa', 'Caixa', bars(17, { ...Object.fromEntries(Array.from({ length: 14 }, (_, i) => [i + 1, AYO_C])), 15: 'ooo ooo ooo x..' })),
      V('a2-aigus', 'aigus', 'Aigus', bars(17, { 1: 'o... - - -', 7: '...xxx.. x.x. ...xxx.. xxx.', 9: '..xx xxx. x.x. ..xx' })),
      V('a2-timba', 'timba', 'Timba', bars(17, { 11: 'xxx ooo x...xxx. x.xx' })),
      V('a2-agogo', 'agogo', 'Agogô', bars(17, { 13: 'l..h h.h. h.l. l..l', 14: 'l... - - -' })),
      V('a2-double', 'surdo', 'Surdo double (double mailloche)', bars(17, { 1: 's... - - -', 2: AYO_D, 4: AYO_D, 6: AYO_D, 8: AYO_D, 10: AYO_D, 12: AYO_D, 14: AYO_D, 16: 's.ss s.s. s.s. s..s', 17: 's... - - -' })),
      V('a2-surdo', 'surdo', 'Surdos', bars(17, { 1: 's... - - -', 3: 's... - - -', 5: 's... - - -', 6: 's... - - -', 7: 's... - - -', 8: 's... - - -', 9: 's... - - -', 10: 's... - s... -', 11: 's... - s... -', 12: 's... - s... -', 13: 's... - s... -', 14: 's... - s... -', 15: 's... - - -', 16: 's.s. s.s. s.s. s...' })),
      V('a2-rep', 'repique', 'Repique', bars(17, { 17: 'xxx.x.x. X...xxx. xxx. X...' })),
    ], { sign: { text: 'À renseigner' }, confidence: 'approx', notes: '17 mesures : les pupitres entrent un par un sur le motif de la caisse.', sources: [DRIVE('1NYFUr0_Hi61X6qO6DHX5SX_GotYkrX1g'), DRIVE('1luWChKpBUN2Edq12luExbLIDuTEHeDoX'), DRIVE('1Ydqa2_qJMb-4DPRjwNl-vgyPgwV-YqC9')] }),
    S('break8', 'break', 'Break 8', [
      V('a8-tous', 'tous', 'Tous', `s... ${R(7)} | s... ${R(7)} | s... - - - s... - - - | s... - s... - s.s. s.s. s... - | ${R(32)}`),
      V('a8-marc', 'surdo-marc', 'Marcação', `${R(32)} | ${rep('s... - s... - s... - s... -', 4)}`),
      V('a8-contra', 'surdo-contra', 'Contra', `${R(32)} | ${rep('- s... - s... - s... - s...', 4)}`),
      V('a8-double', 'surdo', 'Surdo double (double mailloche)', `${R(32)} | ${rep('s.ss ...s s.s. ...s s.s. s.s. s.s. -', 4)}`),
    ], { sign: { text: 'À renseigner' }, confidence: 'approx', loopFrom: 32, notes: 'Après l’appel de tous, les surdos enchaînent une nouvelle phrase qui tourne en boucle, sans blanc, jusqu’au signe suivant.', sources: [DRIVE('12iJEhRpUehAyodQtCtLLIgdcDbZyWn_r')] }),
    S('conversation', 'conversation', 'Conversation des surdos', [
      V('ac-surdo', 'surdo', 'Surdos', [
        '..ss ..s. s.ss sss. | ...s ..s. s... s.s. | ...s ..s. ..s. .... | - - - -',
        '..ss sss. .... ..s. | .ss. s.s. ..s. ..s. | ..ss ..s. ..ss sss. | - - - -',
        '..ss ..ss ..ss ..ss | ...s ..s. s.ss ss.. | ..ss ..ss ..s. s..s | - - - -',
        '..s. s..s ..s. s... | ...s .s.s ..s. s... | ..s. s..s ..ss sss. | - - - -'].join(' | ')),
    ], { confidence: 'approx', notes: 'Lecture difficile de la photo, à vérifier avec l’enregistrement.', sources: [DRIVE('1MMQ_Gi2pnfPa9cckfaRMKRIHBabtr5ZD')] }),
    S('fin', 'fin', 'Break de fin', [
      V('af-tous', 'tous', 'Tous', 'o.o. ..o. o.o. .... | O... - - -'),
    ], { sign: { text: 'À renseigner' }, confidence: 'approx', notes: 'Relevé à l’oreille sur la vidéo des Festéjades 2024 (pas de partition dans le Drive), à confirmer.' }),
  ],
};

const Z1 = 'x..x ..x. x..x x... | xxox ..x. x..x x.x. | x..x x.x. x..x x... | .x.x .x.x .x.x x...';
const Z2 = 'xxox ..x. .x.x x... | .x.x x.x. .x.x xxx. | xxox ..x. .x.x x... | x... .xx xxx x...';
const zoulou = {
  id: 'zoulougoudoum',
  name: 'Zoulougoudoum',
  style: 'Samba-reggae',
  subdivision: 4,
  beatsPerBar: 4,
  tempo: { default: 92, min: 60, max: 200 },
  origin: 'drive',
  status: 'a-verifier',
  folder: '1ebG1vjZT46e9zfjeZ5_11P_2zl2iy42J',
  notes: 'Tempo 92 noté sur la fiche tamborim.',
  order: ['triangle', 'b4', 'surdo', 'requin', 'omg'],
  parts: [
    S('tourne', 'tourne', 'Tourne', [
      V('zt-contra', 'surdo-contra', 'Contra', 'x... s... x... s...', { slot: 'contra', level: 'base' }),
      V('zt-contra-d', 'surdo-contra', 'Contra double / +', '...s s.s. .... ..s. | ...s s.s. .... ..ss | ...s s.s. .... ..s. | ...s s.s. ..s. ..s.', { slot: 'contra', level: 'avance' }),
      V('zt-centre', 'surdo-centre', 'Centre', 's... .... ...s s.ss | s... .... ...s s.ss | s... .... ...s s.ss | s.s. s..s s.s. s..s'),
      V('zt-marc', 'surdo-marc', 'Marcação', 's... x... s... x... | s... x... s... x... | s... .... s... .... | s... .... s... ....'),
      V('zt-tamb', 'tamborim', 'Tamborim', 'x..x ..x. x... x... | x..x ..x. x... x.x. | x..x ..x. x... x... | x... .... .... x...', { slot: 'tamb', level: 'base' }),
      { id: 'zt-tamb-av', inst: 'tamborim', label: 'Tamborim avancé', slot: 'tamb', level: 'avance',
        seq: [{ label: '①', pattern: Z1, times: 2 }, { label: '②', pattern: Z2, times: 2 }] },
    ], { sources: [DRIVE('1M0-wYF_kwutUxRv1EvhMI0SP-9cFlP-U'), DRIVE('1z0WU4lbI2QlR00Rf24RHf3zurxa3wDqG')] }),
    S('triangle', 'break', 'Break triangle', [
      V('zb-aigus', 'aigus', 'Aigus', 'f... ..f. .... f...'),
      V('zb-double', 'surdo', 'Surdos doubles', '..ss s... sss. ....', { slot: 'surdo', level: 'avance' }),
      V('zb-surdo', 'surdo', 'Surdos', '..s. s... s.s. ....', { slot: 'surdo', level: 'base' }),
    ], { sign: { text: 'À renseigner' }, sources: [DRIVE('1NKkgucPXszJPrjw0wznykXbgjofxnhnH')] }),
    S('b4', 'break', 'Break 4', [
      V('z4-tous', 'tous', 'Tous (unisson)', 's..s ss.s ss.s s.s. | - - - -'),
      V('z4-graves', 'graves', 'Surdos', `${R(4)} | s... - - -`),
      V('z4-djembe', 'timba', 'Timba', `${R(4)} | s.f. ..o. ..x. ooo.`),
      V('z4-caixa', 'caixa', 'Caixa', `${R(4)} | o... .ggo Oggo O...`),
      V('z4-tamb', 'tamborim', 'Tamborim', `${R(4)} | oxxx xx.x xxxx x...`),
      V('z4-rep', 'repique', 'Repique', `${R(4)} | o... ooo. ooo. o...`),
    ], { sign: { text: 'À renseigner' }, confidence: 'approx', sources: [DRIVE('1YxiVrdESHCRqJQc3oCEg-iDCmwf5w6wX')] }),
    S('surdo', 'break', 'Break surdo', [
      V('zs-contra-d', 'surdo-contra', 'Contra double', `${rep('s..s ssss s.s. s...s.ss', 8)} | s... - - -`, { slot: 'contra', level: 'avance' }),
      V('zs-contra', 'surdo-contra', 'Contra', `${rep('s... s.s. ..s. s.s.', 8)} | s... - - -`, { slot: 'contra', level: 'base' }),
      V('zs-centre', 'surdo-centre', 'Centre', `${rep('s..s ssss s.s. s.ss', 8)} | s... - - -`),
      V('zs-marc', 'surdo-marc', 'Marcação', `${rep('s..s s..s s.s. s...', 8)} | s... - - -`),
      V('zs-tamb', 'tamborim', 'Tamborim avancé', `${Z1} | ${Z2} | - - - -`),
    ], { sign: { text: 'À renseigner' }, notes: 'Les surdos jouent seuls 2 fois 4 mesures, puis STOP. Le tamborim avancé joue ① puis ② une fois.', sources: [DRIVE('1pIEeLA409NFbwAO1e5HXBG-TuBUzKLpi')] }),
    S('requin', 'break', 'Break requin', [
      V('zr-surdo', 'surdo', 'Surdos', 's... ...s s.s. ss..'),
      V('zr-caixa', 'caixa', 'Caixa', '..xx f... .... ..f.'),
      V('zr-tamb', 'tamborim', 'Tamborim', '..xx x.x. x... ....'),
      V('zr-rep1', 'repique', 'Repique 1', '.... x.xx x... ....', { slot: 'rep', level: 'base' }),
      V('zr-rep2', 'repique', 'Repique 2', '.... x...xxx. x... ....', { slot: 'rep', level: 'avance' }),
      V('zr-timba', 'timba', 'Timba', 's.xx x..o ooo. ....'),
      V('zr-agogo', 'agogo', 'Agogô', '..ll .h.h .... l...'),
    ], { sign: { text: 'À renseigner' }, sources: [DRIVE('1uyi6nCgtl8qRO49gwVhSR0mE0qyprHvi')] }),
    S('omg', 'break', 'Break OMG', (() => {
      const a = p => ['aigus', 'Aigus', p], s = p => ['surdo', 'Surdos', p], r = p => ['repique', 'Repique', p];
      return chain([
        { len: 16, voices: { aigus: a('..xx .xx. x..x ..x. | ..xx .xx. x.x. x.xx | ..xx .xxO x..x ..x. | ..xx .xx. x.xx Oxx.'), surdo: s('- - s..s ..s. | - - s.s. s.ss | - - s..s ..s. | - - s... -') } },
        { len: 4, voices: { surdo: s('s..s ss.s s..s ss.s') } },
        { len: 4, voices: { surdo: s('s..s ss.s ss.s s.s.') } },
        { len: 4, voices: { surdo: s('s.. ... ... ...'), aigus: a('xxx ... xxx ...'), rep: r('... ooo ... ooo') } },
        { len: 4, voices: { aigus: a('xx.x .xOx x.xx .xx.') } },
        { len: 4, voices: { surdo: s('s..s ss.s S... ....'), aigus: a('.... .... .... ...g') } },
        { len: 4, voices: { surdo: s('s..s ss.s s... ....'), aigus: a('.... .... ...x x.f.') } },
        { len: 4, voices: { surdo: s('s..s ss.s S.S. s.s.'), aigus: a('x..x xx.x x.x. x.x.') } },
        { len: 4, voices: { surdo: s('sss sss s..X X.X.'), aigus: a('xxx xxx x... ....') } },
      ], 'zo');
    })(), { sign: { text: 'À renseigner' }, confidence: 'approx', notes: 'Trois parties enchaînées (a, b, c), avec un passage en triolets.', sources: [DRIVE('1rcsG_punZwT3OQORr7i7CbIVF6lhuryx'), DRIVE('1V2uFXIb2Sg5lyzMCt-epgxJY8lytt_Q5'), DRIVE('1NlYZ5-4LJefH6yHVK8DkG7UhpTpVx50r')] }),
  ],
};

const tipreg = {
  id: 'tipreg',
  name: 'Tip’Reg',
  style: 'Reggae',
  subdivision: 4,
  beatsPerBar: 4,
  tempo: { default: 90, min: 60, max: 200 },
  origin: 'drive',
  status: 'a-verifier',
  folder: '1l0nTFZ_-i_kM2FSAjIK1jYkawj5PxTus',
  notes: 'À ne pas confondre avec Tippy Reggae. Agogô : TON = cloche grave, Ti = cloche aiguë (écrit en toutes lettres).',
  order: ['arret'],
  parts: [
    S('tourne', 'tourne', 'Tourne', [
      V('rt-contra', 'surdo-contra', 'Contra', 's... .... s... ....', { slot: 'contra', level: 'base' }),
      V('rt-contra-d', 'surdo-contra', 'Contra double', 's... ..ss .... ..ss', { slot: 'contra', level: 'avance' }),
      V('rt-centre', 'surdo-centre', 'Centre', '...s s... s..s s...'),
      V('rt-marc', 'surdo-marc', 'Marcação', '.... s... .... s...'),
      V('rt-caixa', 'caixa', 'Caixa (bord ta-ta)', 'b.xx b.xx b.xx b.xx'),
      V('rt-agogo', 'agogo', 'Agogô', 'l.h. h.h. h... l.l. | ..h. h.h. h... ....'),
      V('rt-tamb', 'tamborim', 'Tamborim', 'o..o ..o. o.o. oo.o | o..o ..o. o... .... | o..o o.o. o.o. o..o | o..o ..oo ..o. o..o | o... ...o oo.o ..o. | o... ...o oo.o ..o. | o... ...o oo.o ...o | oo.o o..o o..o oo..'),
    ], { sources: [DRIVE('1K1q9ZQAS6htVvGZKySuVymCZLOANmabS'), DRIVE('1-5IyOagTAk8Ag0oqXmQVjwNCyWrpRhM2'), DRIVE('1YgFAXk7l7EMizNlD0-kQ6mvyKynqCpms'), DRIVE('1ekugb2brzINhdDmnu4uvs8Bls4LGZouE')] }),
    S('arret', 'arret', 'Arrêt', [
      V('ra-caixa', 'caixa', 'Caisse', '..xx ..xx ..xx ....', { slot: 'caixa', level: 'base' }),
      V('ra-caixa-av', 'caixa', 'Caisse (avancé)', '..xx ..xxx.x. ..xx ....', { slot: 'caixa', level: 'avance' }),
      V('ra-tamb', 'tamborim', 'TB', '..oo ..oo ..oo ....'),
      V('ra-agogo', 'agogo', 'Agogô', 'l.hh ..hh l.hh l...'),
      V('ra-surdo', 'surdo', 'Surdos', 's... .... s..s s...'),
    ], { sign: { text: 'À renseigner' }, sources: [DRIVE('1Q4Q3Vjchz0kSGEn5kFoqiA5T_yngWsnZ')] }),
    S('fin', 'fin', 'Phrase de fin (tamborim)', [
      V('rf-tamb', 'tamborim', 'Tamborim', '.... xx.x .... x...'),
    ], { confidence: 'approx', notes: 'Seule la phrase du tamborim est dans le Drive.', sources: [DRIVE('1sG1AUHcYgSxb4SUMDuiRwGKExisnyjQ-')] }),
  ],
};


export const LIBRARY = [
  funk, nago, tippy, zoukae, swing, samba, gwadalada, luz, ayo, zoulou, tipreg,
];
