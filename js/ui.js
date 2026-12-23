// Pembuat elemen. Semua teks masuk sebagai teks biasa, tidak pernah sebagai HTML.
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.'); const el = document.createElement(name || 'div'); if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className += ' ' + v;
    else if (k === 'css') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b);
    else if (k in el && !['list', 'role'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((x) => x != null && x !== false)); return el;
}
const P = {
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z', pen: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z', users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2', gear: 'M4 6h10M18 6h2M4 12h2M10 12h10M4 18h8M16 18h4M16 4v4M8 10v4M14 16v4', left: 'M15 18l-6-6 6-6', right: 'M9 18l6-6-6-6', x: 'M18 6L6 18M6 6l12 12', plus: 'M12 5v14M5 12h14', check: 'M20 6L9 17l-5-5',
  warn: 'M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z', lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4', clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M12 6v6l4 2', wallet: 'M3 6h16a2 2 0 0 1 2 2v11H5a2 2 0 0 1-2-2zM3 6l13-3v3M17 13h.01',
  eye: 'M1.5 12S5.500 5 12 5s10.500 7 10.500 7-4 7-10.500 7S1.500 12 1.500 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6', eyeoff: 'M1.500 12S5.500 5 12 5s10.500 7 10.500 7-4 7-10.500 7S1.500 12 1.500 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M3 3l18 18', bulb: 'M9 18h6M10 21.500h4M12 2.500a6.500 6.500 0 0 0-4 11.600c.7.600 1 1.400 1 2.400h6c0-1 .3-1.800 1-2.400a6.500 6.500 0 0 0-4-11.600',
  save: 'M12 3v12M7 10l5 5 5-5M4 21h16', upload: 'M12 15V3M7 8l5-5 5 5M4 21h16', store: 'M3 9l2-6h14l2 6M4 9v12h16V9M9 21v-6h6v6', exit: 'M9 21H4V3h5M16 17l5-5-5-5M21 12H9', cal: 'M3 5h18v16H3zM3 10h18M8 2v5M16 2v5', key: 'M8 20a5 5 0 1 0 0-10 5 5 0 0 0 0 10M11.5 11.5L20 3M16 7l3 3', search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16M21 21l-4.3-4.3', trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14', moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
};
export function icon(name) { const NS = 'http://www.w3.org/2000/svg'; const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(NS, 'path'); p.setAttribute('d', P[name]); s.append(p); return s; }

let tt;
// Pesan harus tampil di atas panel yang terbuka; di luar panel ia tertutup dan tidak bisa disentuh.
function raise(t) { if (t.matches(':popover-open')) t.hidePopover(); ([...document.querySelectorAll('dialog[open]')].at(-1) || document.body).append(t); t.showPopover(); }
export function toast(msg, bad = false, action) {
  const t = document.getElementById('toast'); clearTimeout(tt);
  t.replaceChildren(h('div.toast', { class: bad ? 'bad' : '' }, icon(bad ? 'warn' : 'check'), h('span', null, msg), action && h('button', { type: 'button', onclick: action.fn }, action.label)));
  raise(t);
  if (!action) tt = setTimeout(() => t.hidePopover(), bad ? 7000 : 3200);
}
/** Panel dari bawah. build(close) mengembalikan isi. Hasil janji = nilai close(). */
export function sheet(title, build) {
  return new Promise((ok) => {
    let val; const d = h('dialog.sheet', { 'aria-label': title }); const close = (v) => { val = v; d.close(); };
    d.append(h('div.sheet-in', null, h('header.sheet-h', null, h('h2', null, title), h('button.icbtn', { type: 'button', 'aria-label': 'Tutup', onclick: () => close() }, icon('x'))), h('div.sheet-b', null, build(close))));
    d.addEventListener('click', (e) => { if (e.target === d) close(); }); d.addEventListener('close', () => { const t = document.getElementById('toast'); const on = d.contains(t) && t.matches(':popover-open'); if (d.contains(t)) document.body.append(t); d.remove(); if (on) raise(t); ok(val); });
    document.body.append(d); d.showModal();
  });
}
export const ask = (title, text, yes, danger = false) => sheet(title, (close) => [h('p.lead', null, text), h('div.row', null, h('button.btn.ghost', { type: 'button', onclick: () => close(false) }, 'Batal'), h('button.btn', { type: 'button', class: danger ? 'danger' : '', onclick: () => close(true) }, yes))]);
/** Kolom kata sandi dengan tombol mata. Pakai lewat field(). */
export function password(autocomplete) {
  const i = h('input', { type: 'password', autocomplete, autocapitalize: 'off' });
  const b = h('button.eye', { type: 'button', 'aria-label': 'Tampilkan', 'aria-pressed': 'false', onclick: () => { const on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.replaceChildren(icon(on ? 'eyeoff' : 'eye')); b.setAttribute('aria-pressed', String(on)); i.focus(); } }, icon('eye'));
  i.wrapper = h('div.pw', null, i, b); return i;
}
export function field(label, input, hint) { const id = 'f' + Math.random().toString(36).slice(2); input.id = id; return h('div.field', null, h('label', { htmlFor: id }, label), input.wrapper || input, hint && h('small', null, hint)); }
export const select = (opts, value, props = {}) => { const s = h('select', props, opts.map(([v, t]) => h('option', { value: v }, t))); s.value = value ?? ''; return s; };
export function segment(opts, value, on, label) { return h('div.seg', { role: 'group', 'aria-label': label }, opts.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === value), onclick: () => on(v) }, t))); }
export async function busy(btn, text, fn) { const old = [...btn.childNodes]; btn.disabled = true; btn.replaceChildren(text); try { await new Promise((r) => setTimeout(r, 30)); return await fn(); } finally { btn.disabled = false; btn.replaceChildren(...old); } }
export function download(blob, name) { const u = URL.createObjectURL(blob); const a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
export function canShare(file) { try { return !!navigator.canShare?.({ files: [file] }); } catch { return false; } }
