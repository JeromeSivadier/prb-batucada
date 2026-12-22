// Signes du mestre : répertoire et entraînement (quel break correspond à ce signe ?).

import { songs, signPhoto } from '../state.js';
import { compilePart } from '../model.js';
import { engine, audioCtx } from '../audio.js';
import { esc, signHTML } from '../ui.js';

let quiz = null;

const allSigns = () => songs.flatMap(s => s.parts
  .filter(p => p.kind !== 'intro' && (p.sign?.text && !/^à renseigner/i.test(p.sign.text) || signPhoto(s.id, p.id)))
  .map(p => ({ song: s, part: p })));

function newQuestion() {
  const pool = allSigns();
  if (pool.length < 2) return null;
  const q = pool[Math.floor(Math.random() * pool.length)];
  const shuffle = a => a.sort(() => Math.random() - 0.5);
  const others = [...shuffle(pool.filter(x => x !== q && x.song === q.song)), ...shuffle(pool.filter(x => x.song !== q.song))].slice(0, 3);
  const answers = [q, ...others].sort(() => Math.random() - 0.5);
  return { q, answers, picked: null, score: quiz?.score || 0, total: quiz?.total || 0 };
}

export function signsView() {
  const list = allSigns();
  if (!quiz) quiz = newQuestion();
  const big = quiz ? (() => {
    const { song, part } = quiz.q;
    const photo = signPhoto(song.id, part.id);
    const vis = photo ? `<img src="${photo}" alt="">` : part.sign?.drawing ? `<svg viewBox="0 0 24 24"><path d="${esc(part.sign.drawing)}"/></svg>` : '';
    return `<div class="big">${vis}<b>${esc(part.sign?.text || '')}</b><span class="small">Quel break le mestre annonce-t-il ?</span></div>
      <div class="answers">${quiz.answers.map((a, i) => {
        const cls = quiz.picked == null ? '' : a === quiz.q ? 'ok' : quiz.picked === i ? 'ko' : '';
        return `<button class="btn ${cls}" data-act="answer" data-i="${i}" ${quiz.picked != null ? 'disabled' : ''}>${esc(a.part.name)} · ${esc(a.song.name)}</button>`;
      }).join('')}</div>
      <p style="margin-top:14px">${quiz.total ? `Score : ${quiz.score} / ${quiz.total}` : ''}</p>
      ${quiz.picked != null ? `<div class="row" style="justify-content:center">${quiz.q.part.voices.length ? '<button class="btn" data-act="hear">Écouter ce break</button>' : ''}<button class="btn red" data-act="nextq">Signe suivant</button></div>` : ''}`;
  })() : '<p class="empty">Il faut au moins deux signes renseignés pour s’entraîner.</p>';
  return `<div class="wrap">
    <h1 style="margin-top:18px">Signes du mestre</h1>
    <div class="quiz">${big}</div>
    <h2>Tous les signes</h2>
    <div class="list">${list.map(({ song, part }) => `<div class="inst-row"><div><b>${esc(part.name)}</b> <span class="small muted">${esc(song.name)}</span><br>${signHTML(part.sign, signPhoto(song.id, part.id))}</div>
      <button class="btn sm" data-act="go" data-to="lecteur--${song.id}--${part.id}">Voir</button></div>`).join('')}</div>
    <p class="small muted">Ajoute une photo du geste depuis la page d’un break (« Photo du signe ») : elle remplace le texte dans l’entraînement.</p>
  </div>`;
}

export async function onAction(act, el) {
  if (act === 'answer') {
    const i = +el.dataset.i;
    quiz.picked = i;
    quiz.total++;
    if (quiz.answers[i] === quiz.q) quiz.score++;
    return 'render';
  }
  if (act === 'nextq') { engine.stop(); quiz = newQuestion(); return 'render'; }
  if (act === 'hear') {
    audioCtx();
    const { song, part } = quiz.q;
    let done = false;
    engine.solo = new Set(); engine.muted = new Set(); engine.onEnd = null;
    engine.setTempo(song.tempo?.default || 120);
    engine.start({ next: () => { if (done) return null; done = true; const c = compilePart(song, part, {}); return { key: 'q', label: part.name, part, length: c.length, events: c.events }; } });
    return true;
  }
  return false;
}
