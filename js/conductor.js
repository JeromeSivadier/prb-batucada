// Chefs d'orchestre : ils décident quel segment le moteur joue ensuite.

import { compilePart, findPart, tourneOf, fullSongPlan, partLength, selectVoices } from './model.js';

const countIn = n => ({
  key: 'count', label: 'Décompte', part: null, length: n,
  events: Array.from({ length: n }, (_, i) => ({ t: i, inst: 'click', stroke: i === 0 ? 'O' : 'o', voice: 'count' })),
});

// Boucle une partie (ou une plage de mesures) indéfiniment.
export function loopConductor(song, part, { level, range, count } = {}) {
  let first = true;
  return {
    next() {
      if (first && count) { first = false; return countIn(song.beatsPerBar || 4); }
      first = false;
      const c = compilePart(song, part, { level, range, loop: true });
      return { key: part.id, label: part.name, part, length: c.length, events: c.events, offset: range ? range[0] : 0 };
    },
  };
}

// Joue le morceau complet selon un plan figé (intro, tourne, breaks, fin).
export function planConductor(song, { level, tours = 2, shuffle = false, count } = {}) {
  const plan = fullSongPlan(song, { tours, shuffle });
  let i = -1;
  let counted = !count;
  const conductor = {
    plan,
    index: () => i,
    next() {
      if (!counted) { counted = true; return countIn(song.beatsPerBar || 4); }
      i++;
      if (i >= plan.length) return null;
      const part = findPart(song, plan[i].part);
      const c = compilePart(song, part, { level, repeats: plan[i].repeats });
      return { key: part.id + ':' + i, label: part.name, part, length: c.length, events: c.events, step: i };
    },
    upcoming() {
      const n = plan[i + 1];
      return n ? findPart(song, n.part) : null;
    },
  };
  return conductor;
}

// Mestre virtuel : la tourne tourne en boucle ; un break demandé part au prochain tour,
// puis on revient à la tourne. Mode auto : le mestre choisit seul après un nombre aléatoire de tours.
export function mestreConductor(song, { level, auto = false, count, minTours = 2, maxTours = 4 } = {}) {
  const tourne = tourneOf(song);
  const intro = song.parts.find(p => p.kind === 'intro' && p.voices.length);
  const breaks = song.parts.filter(p => ['break', 'arret', 'conversation'].includes(p.kind) && p.voices.length);
  const fin = song.parts.find(p => p.kind === 'fin' && p.voices.length);
  let queue = [];
  let started = false;
  let counted = !count;
  let ended = false;
  let toursLeft = rnd();
  // Break dont la fin tourne en boucle (loopFrom) : elle remplace la tourne jusqu'au signe suivant.
  let tail = null;
  function rnd() { return minTours + Math.floor(Math.random() * (maxTours - minTours + 1)); }
  const seg = (part, repeats = 1) => {
    const c = compilePart(song, part, { level, repeats });
    return { key: part.id + ':' + Math.random(), label: part.name, part, length: c.length, events: c.events };
  };
  const tourneCycle = () => {
    const vs = selectVoices(tourne, level);
    const len = partLength(tourne, vs);
    // un cycle de tourne court (≤ 8 temps) est joué deux fois pour laisser le temps de réagir
    return seg(tourne, len <= 8 ? 2 : 1);
  };
  return {
    queue: () => queue,
    call(partId) {
      const p = findPart(song, partId);
      if (p && !queue.includes(p)) queue.push(p);
    },
    callFin() { if (fin) queue = [fin]; ended = true; },
    next() {
      if (!counted) { counted = true; return countIn(song.beatsPerBar || 4); }
      if (!started) { started = true; if (intro) return seg(intro); }
      if (queue.length) {
        const p = queue.shift();
        tail = p.loopFrom != null ? p : null;
        if (p.kind === 'fin') { ended = true; return seg(p); }
        return seg(p);
      }
      if (ended) return null;
      if (auto && breaks.length) {
        if (--toursLeft <= 0) {
          toursLeft = rnd();
          queue.push(breaks[Math.floor(Math.random() * breaks.length)]);
        }
      }
      if (tail) {
        const len = partLength(tail, selectVoices(tail, level));
        const c = compilePart(song, tail, { level, range: [tail.loopFrom, len] });
        return { key: tail.id + ':tail:' + Math.random(), label: tail.name + ' (boucle)', part: tail, length: c.length, events: c.events, offset: tail.loopFrom };
      }
      return tourne ? tourneCycle() : null;
    },
    upcoming: () => queue[0] || null,
  };
}
