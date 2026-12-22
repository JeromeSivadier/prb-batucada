// Petits utilitaires d'interface.

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let toastTimer;
export function toast(msg) {
  let t = $('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2800);
}

export function dialog(html, onMount) {
  const d = document.createElement('dialog');
  d.innerHTML = `<div class="in">${html}</div>`;
  document.body.append(d);
  d.addEventListener('close', () => d.remove());
  onMount?.(d);
  d.showModal();
  return d;
}

export const ICONS = {
  songs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v10c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 11c0 1.7 3.6 3 8 3s8-1.3 8-3"/></svg>',
  scan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M7 10h10M7 10v5M10 10v5M13 10v5M16 10v5"/></svg>',
  signs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V3.5a1.5 1.5 0 0 1 3 0V11M14 11V5a1.5 1.5 0 0 1 3 0v7M8 13l-1.5-2a1.6 1.6 0 0 0-2.6 1.8L7 18c1 2 3 3 5 3h1a5 5 0 0 0 5-5v-4"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1.5"/></svg>',
  camera: '<svg viewBox="0 0 24 24"><path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="4"/></svg>',
};

// Soleil-étoile de la troupe, redessiné d'après le logo du site.
export const LOGO = `<svg class="logo" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g stroke="#fff" stroke-width=".6" stroke-linejoin="round"><path d="M47.83,23.09L50.00,2.00L50.00,23.00Z" fill="#111"/><path d="M50.00,23.00L50.00,2.00L52.17,23.09Z" fill="#d90a16"/><path d="M52.54,23.12L58.34,2.73L54.69,23.41Z" fill="#111"/><path d="M54.69,23.41L58.34,2.73L56.81,23.87Z" fill="#d90a16"/><path d="M57.17,23.97L66.42,4.89L59.23,24.63Z" fill="#111"/><path d="M59.23,24.63L66.42,4.89L61.24,25.45Z" fill="#d90a16"/><path d="M61.58,25.61L74.00,8.43L63.50,26.62Z" fill="#111"/><path d="M63.50,26.62L74.00,8.43L65.33,27.78Z" fill="#d90a16"/><path d="M65.64,27.99L80.85,13.23L67.36,29.32Z" fill="#111"/><path d="M67.36,29.32L80.85,13.23L68.96,30.78Z" fill="#d90a16"/><path d="M69.22,31.04L86.77,19.15L70.68,32.64Z" fill="#111"/><path d="M70.68,32.64L86.77,19.15L72.01,34.36Z" fill="#d90a16"/><path d="M72.22,34.67L91.57,26.00L73.38,36.50Z" fill="#111"/><path d="M73.38,36.50L91.57,26.00L74.39,38.42Z" fill="#d90a16"/><path d="M74.55,38.76L95.11,33.58L75.37,40.77Z" fill="#111"/><path d="M75.37,40.77L95.11,33.58L76.03,42.83Z" fill="#d90a16"/><path d="M76.13,43.19L97.27,41.66L76.59,45.31Z" fill="#111"/><path d="M76.59,45.31L97.27,41.66L76.88,47.46Z" fill="#d90a16"/><path d="M76.91,47.83L98.00,50.00L77.00,50.00Z" fill="#111"/><path d="M77.00,50.00L98.00,50.00L76.91,52.17Z" fill="#d90a16"/><path d="M76.88,52.54L97.27,58.34L76.59,54.69Z" fill="#111"/><path d="M76.59,54.69L97.27,58.34L76.13,56.81Z" fill="#d90a16"/><path d="M76.03,57.17L95.11,66.42L75.37,59.23Z" fill="#111"/><path d="M75.37,59.23L95.11,66.42L74.55,61.24Z" fill="#d90a16"/><path d="M74.39,61.58L91.57,74.00L73.38,63.50Z" fill="#111"/><path d="M73.38,63.50L91.57,74.00L72.22,65.33Z" fill="#d90a16"/><path d="M72.01,65.64L86.77,80.85L70.68,67.36Z" fill="#111"/><path d="M70.68,67.36L86.77,80.85L69.22,68.96Z" fill="#d90a16"/><path d="M68.96,69.22L80.85,86.77L67.36,70.68Z" fill="#111"/><path d="M67.36,70.68L80.85,86.77L65.64,72.01Z" fill="#d90a16"/><path d="M65.33,72.22L74.00,91.57L63.50,73.38Z" fill="#111"/><path d="M63.50,73.38L74.00,91.57L61.58,74.39Z" fill="#d90a16"/><path d="M61.24,74.55L66.42,95.11L59.23,75.37Z" fill="#111"/><path d="M59.23,75.37L66.42,95.11L57.17,76.03Z" fill="#d90a16"/><path d="M56.81,76.13L58.34,97.27L54.69,76.59Z" fill="#111"/><path d="M54.69,76.59L58.34,97.27L52.54,76.88Z" fill="#d90a16"/><path d="M52.17,76.91L50.00,98.00L50.00,77.00Z" fill="#111"/><path d="M50.00,77.00L50.00,98.00L47.83,76.91Z" fill="#d90a16"/><path d="M47.46,76.88L41.66,97.27L45.31,76.59Z" fill="#111"/><path d="M45.31,76.59L41.66,97.27L43.19,76.13Z" fill="#d90a16"/><path d="M42.83,76.03L33.58,95.11L40.77,75.37Z" fill="#111"/><path d="M40.77,75.37L33.58,95.11L38.76,74.55Z" fill="#d90a16"/><path d="M38.42,74.39L26.00,91.57L36.50,73.38Z" fill="#111"/><path d="M36.50,73.38L26.00,91.57L34.67,72.22Z" fill="#d90a16"/><path d="M34.36,72.01L19.15,86.77L32.64,70.68Z" fill="#111"/><path d="M32.64,70.68L19.15,86.77L31.04,69.22Z" fill="#d90a16"/><path d="M30.78,68.96L13.23,80.85L29.32,67.36Z" fill="#111"/><path d="M29.32,67.36L13.23,80.85L27.99,65.64Z" fill="#d90a16"/><path d="M27.78,65.33L8.43,74.00L26.62,63.50Z" fill="#111"/><path d="M26.62,63.50L8.43,74.00L25.61,61.58Z" fill="#d90a16"/><path d="M25.45,61.24L4.89,66.42L24.63,59.23Z" fill="#111"/><path d="M24.63,59.23L4.89,66.42L23.97,57.17Z" fill="#d90a16"/><path d="M23.87,56.81L2.73,58.34L23.41,54.69Z" fill="#111"/><path d="M23.41,54.69L2.73,58.34L23.12,52.54Z" fill="#d90a16"/><path d="M23.09,52.17L2.00,50.00L23.00,50.00Z" fill="#111"/><path d="M23.00,50.00L2.00,50.00L23.09,47.83Z" fill="#d90a16"/><path d="M23.12,47.46L2.73,41.66L23.41,45.31Z" fill="#111"/><path d="M23.41,45.31L2.73,41.66L23.87,43.19Z" fill="#d90a16"/><path d="M23.97,42.83L4.89,33.58L24.63,40.77Z" fill="#111"/><path d="M24.63,40.77L4.89,33.58L25.45,38.76Z" fill="#d90a16"/><path d="M25.61,38.42L8.43,26.00L26.62,36.50Z" fill="#111"/><path d="M26.62,36.50L8.43,26.00L27.78,34.67Z" fill="#d90a16"/><path d="M27.99,34.36L13.23,19.15L29.32,32.64Z" fill="#111"/><path d="M29.32,32.64L13.23,19.15L30.78,31.04Z" fill="#d90a16"/><path d="M31.04,30.78L19.15,13.23L32.64,29.32Z" fill="#111"/><path d="M32.64,29.32L19.15,13.23L34.36,27.99Z" fill="#d90a16"/><path d="M34.67,27.78L26.00,8.43L36.50,26.62Z" fill="#111"/><path d="M36.50,26.62L26.00,8.43L38.42,25.61Z" fill="#d90a16"/><path d="M38.76,25.45L33.58,4.89L40.77,24.63Z" fill="#111"/><path d="M40.77,24.63L33.58,4.89L42.83,23.97Z" fill="#d90a16"/><path d="M43.19,23.87L41.66,2.73L45.31,23.41Z" fill="#111"/><path d="M45.31,23.41L41.66,2.73L47.46,23.12Z" fill="#d90a16"/></g><circle cx="50" cy="50" r="27.5" fill="#fff"/><circle cx="50" cy="50" r="25.8" fill="none" stroke="#111" stroke-width="1.6" stroke-dasharray="1.4 1.1"/><circle cx="50" cy="50" r="22" fill="#d90a16"/></svg>`;

// Grande peau de surdo stylisée pour le bandeau d'accueil.
export const SKIN = `<svg class="skin" viewBox="0 0 300 300" aria-hidden="true">
  <circle cx="150" cy="150" r="140" fill="#d90a16"/>
  <circle cx="150" cy="150" r="140" fill="none" stroke="#fff" stroke-width="6"/>
  <circle cx="150" cy="150" r="118" fill="none" stroke="#0b0b0b" stroke-width="3"/>
  ${Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return `<rect x="${150 + Math.cos(a) * 130 - 5}" y="${150 + Math.sin(a) * 130 - 9}" width="10" height="18" rx="2" fill="#0b0b0b" transform="rotate(${(a * 180) / Math.PI + 90} ${150 + Math.cos(a) * 130} ${150 + Math.sin(a) * 130})"/>`; }).join('')}
  <circle cx="150" cy="150" r="34" fill="#0b0b0b" opacity=".18"/>
</svg>`;

export function signHTML(sign, photoUrl) {
  if (!sign && !photoUrl) return '';
  const draw = sign?.drawing ? `<svg viewBox="0 0 24 24"><path d="${esc(sign.drawing)}"/></svg>` : '';
  const img = photoUrl ? `<img src="${photoUrl}" alt="">` : '';
  return `<span class="sign">${img || draw}${esc(sign?.text || '')}</span>`;
}

// Encode un AudioBuffer en WAV 16 bits mono.
export function toWav(buf) {
  const data = buf.getChannelData(0);
  const sr = buf.sampleRate;
  const out = new DataView(new ArrayBuffer(44 + data.length * 2));
  const w = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); out.setUint32(4, 36 + data.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, sr, true); out.setUint32(28, sr * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  w(36, 'data'); out.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 0x7fff, true);
  return new Blob([out], { type: 'audio/wav' });
}
