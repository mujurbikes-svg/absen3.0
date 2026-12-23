// Penyimpanan terenkripsi di HP (IndexedDB + AES-GCM). Kunci data acak, dibungkus
// oleh kata sandi dan oleh kode pemulihan. Keduanya tidak pernah disimpan.
const DB = 'absensi-toko'; const STORE = 'brankas'; const ITER = 600000;
const enc = new TextEncoder(); const dec = new TextDecoder();
const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));

let key = null; let rev = 0;
export const isOpen = () => !!key;
export function close() { key = null; }

function open() {
  return new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
}
async function tx(mode, fn) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const t = db.transaction(STORE, mode, { durability: 'strict' }); let out; let fail;
      fn(t.objectStore(STORE), (v) => { out = v; }, (e) => { fail = e; t.abort(); });
      t.oncomplete = () => ok(out); t.onabort = () => no(fail || t.error || new Error('Penyimpanan dibatalkan')); t.onerror = () => {};
    });
  } finally { db.close(); }
}
const read = (k) => tx('readonly', (s, set) => { s.get(k).onsuccess = (e) => set(e.target.result); });

async function kek(secret, salt, iter) {
  const m = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, m, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function wrap(raw, secret) {
  const salt = rnd(16); const iv = rnd(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await kek(secret, salt, ITER), raw);
  return { salt: b64(salt), iv: b64(iv), ct: b64(ct), iter: ITER };
}
async function unwrap(w, secret) {
  if (!(w.iter >= 100000 && w.iter <= 5000000)) throw new Error('File backup tidak valid.');
  try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(w.iv) }, await kek(secret, unb64(w.salt), w.iter), unb64(w.ct))); } catch { return null; }
}
const importKey = (raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
const seal = async (obj, k) => { const iv = rnd(12); return { iv: b64(iv), ct: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(JSON.stringify(obj)))) }; };
const unseal = async (box, k) => JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, k, box.ct)));

const ABJAD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function newRecoveryCode() { return [...rnd(20)].map((b) => ABJAD[b & 31]).join('').replace(/(.{4})(?=.)/g, '$1-'); }
export const cleanCode = (s) => s.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
const secretOf = (kind, s) => (kind === 'kode' ? 'kode:' + cleanCode(s) : 'sandi:' + s.normalize('NFKC'));

export const exists = async () => !!(await read('kunci'));

export async function create(state, password, code, hint = '') {
  const raw = rnd(32); const k = await importKey(raw);
  const keys = { sandi: await wrap(raw, secretOf('sandi', password)), kode: await wrap(raw, secretOf('kode', code)), hint };
  const box = await seal(state, k);
  await tx('readwrite', (s) => { s.put(keys, 'kunci'); s.put({ ...box, rev: 1 }, 'data'); s.delete('sesi'); });
  key = k; rev = 1;
}
/** kind: 'sandi' | 'kode'. Mengembalikan data, atau null bila salah. */
export async function unlock(kind, secret) {
  const keys = await read('kunci'); const raw = await unwrap(keys[kind], secretOf(kind, secret)); if (!raw) return null;
  const k = await importKey(raw); const box = await read('data'); const st = await unseal(box, k);
  key = k; rev = box.rev; return st;
}
export async function verify(password) { const keys = await read('kunci'); return !!(await unwrap(keys.sandi, secretOf('sandi', password))); }

export class Conflict extends Error {}
let queue = Promise.resolve();
export function save(state) {
  const k = key;
  const run = async () => {
    if (!k) throw new Error('Aplikasi terkunci. Buka lagi lalu ulangi.');
    const box = await seal(state, k); const mine = rev;
    await tx('readwrite', (s, _set, fail) => {
      s.get('data').onsuccess = (e) => {
        if (!e.target.result || e.target.result.rev !== mine) return fail(new Conflict('Data berubah di jendela lain. Tutup jendela itu lalu buka ulang aplikasi.'));
        s.put({ ...box, rev: mine + 1 }, 'data');
      };
    });
    rev = mine + 1;
  };
  queue = queue.then(run, run); return queue;
}
/** Ganti kata sandi / kode. `by` = rahasia yang berlaku sekarang; tanpa itu kunci tidak bisa dibungkus ulang. false bila salah. */
export async function setSecret(kind, secret, by, hint) {
  const keys = await read('kunci'); const raw = await unwrap(keys[by.kind], secretOf(by.kind, by.secret)); if (!raw) return false;
  const w = await wrap(raw, secretOf(kind, secret)); await tx('readwrite', (s) => { s.put({ ...keys, [kind]: w, ...(hint === undefined ? {} : { hint }) }, 'kunci'); }); return true;
}
/** Petunjuk kata sandi: sengaja tidak terenkripsi karena harus terbaca sebelum aplikasi dibuka. */
export const getHint = async () => (await read('kunci'))?.hint || '';
export async function setHint(hint) { const keys = await read('kunci'); await tx('readwrite', (s) => { s.put({ ...keys, hint }, 'kunci'); }); }

/* ---------- tetap masuk ----------
   Kunci disimpan sebagai CryptoKey yang tidak bisa diekspor, sampai `until` (null = sampai keluar manual). */
export async function remember(until) { const k = key; if (k) await tx('readwrite', (s) => { s.put({ key: k, until }, 'sesi'); }); }
export const forget = () => tx('readwrite', (s) => { s.delete('sesi'); });
export async function resume() {
  const ses = await read('sesi'); if (!ses) return null; if (ses.until !== null && !(Date.now() < ses.until)) { await forget(); return null; }
  const box = await read('data'); const state = await unseal(box, ses.key); key = ses.key; rev = box.rev; return { state, until: ses.until };
}
export async function wipe() { await tx('readwrite', (s) => { s.clear(); }); key = null; }

/* ---------- file backup ---------- */
export async function backupText(state) {
  const box = await seal(state, key);
  return JSON.stringify({ format: 'absensi-toko-backup', v: 1, at: new Date().toISOString(), keys: await read('kunci'), iv: box.iv, ct: b64(box.ct) });
}
export function parseBackup(text) {
  let f; try { f = JSON.parse(text); } catch { throw new Error('File ini bukan backup yang bisa dibaca.'); }
  if (f?.format !== 'absensi-toko-backup') throw new Error(Array.isArray(f?.pegawai) ? 'Ini backup dari sistem lama. Pakai menu "Impor data sistem lama".' : 'File ini bukan backup aplikasi ini.');
  if (f.v !== 1 || !f.keys?.sandi || !f.keys?.kode || !f.ct) throw new Error('File backup rusak atau dari versi yang lebih baru.');
  return f;
}
export async function openBackup(f, kind, secret) {
  const raw = await unwrap(f.keys[kind], secretOf(kind, secret)); if (!raw) return null;
  try { return { state: await unseal({ iv: f.iv, ct: unb64(f.ct) }, await importKey(raw)), raw, keys: f.keys }; } catch { throw new Error('Isi file backup rusak.'); }
}
/** Pasang backup di HP baru: kata sandi dan kode pemulihan ikut dari backup. */
export async function adopt(opened) {
  const k = await importKey(opened.raw); const box = await seal(opened.state, k);
  await tx('readwrite', (s) => { s.put(opened.keys, 'kunci'); s.put({ ...box, rev: 1 }, 'data'); s.delete('sesi'); });
  key = k; rev = 1;
}
