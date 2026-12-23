import * as C from './core.js'; import * as V from './vault.js'; import { xlsx, pdf } from './files.js';
import { h, icon, toast, sheet, ask, field, password, select, segment, busy, download, canShare } from './ui.js';
const root = document.getElementById('root');
let S = null; let ix = null;
const fresh = () => ({ date: C.today(), tab: 'tempel', text: '', shift: null, dup: 'skip', rows: null, alias: {}, free: null, search: '', stopped: false, preset: 'ini', from: null, to: null, pp: 'gaji', back: 0, pFrom: null, pTo: null, remember: {}, sort: 'nama', desc: false, bar: null, legacy: null });
let U = fresh();

/* ---------- simpan ---------- */
async function commit(fn, okMsg) {
  const next = C.clone(S); let out;
  try { out = fn(next); await V.save(next); } catch (e) {
    console.error(e); toast(e instanceof V.Conflict || /terkunci/.test(e.message) ? e.message : e.name === 'QuotaExceededError' ? 'GAGAL disimpan: memori HP penuh.' : 'GAGAL disimpan. Data belum berubah, coba lagi.', true); return false;
  }
  if (!V.isOpen()) return false;
  S = next; ix = C.buildIndex(S); render(); if (okMsg) toast(typeof okMsg === 'function' ? okMsg(out) : okMsg); return true;
}

/* ---------- kunci otomatis ---------- */
let lastTouch = Date.now();
const touch = () => { if (S) lastTouch = Date.now(); };
['pointerdown', 'keydown', 'input'].forEach((e) => addEventListener(e, touch, { passive: true, capture: true }));
async function lock() { V.close(); V.forget().catch((e) => console.error(e)); S = ix = null; U.free = null; U.rows = null; U.legacy = null; document.querySelectorAll('dialog').forEach((d) => d.close()); gateLogin(); }
const askMode = () => S.settings.ask || '30'; let until = null;
const checkLock = () => { if (S && (askMode() === 'always' ? Date.now() - lastTouch > S.settings.lockMin * 60000 : until && Date.now() >= until)) lock(); };
/** Dipanggil setiap kata sandi baru saja diisi, atau pilihannya diganti. */
async function startSession() { const m = askMode(); until = m === '30' ? Date.now() + 30 * 864e5 : null; try { if (m === 'always') await V.forget(); else await V.remember(until); } catch (e) { console.error(e); } }
setInterval(checkLock, 5000); document.addEventListener('visibilitychange', () => { if (!document.hidden) checkLock(); });
function enter(st, typed = true) { S = st; ix = C.buildIndex(S); lastTouch = Date.now(); if (U.date > C.today()) U.date = C.today(); if (typed) startSession(); render(); scrollTo(0, 0); }

/* ---------- tema ---------- */
const mq = matchMedia('(prefers-color-scheme: dark)');
function theme() { const t = localStorage.getItem('absensi-toko-tema') || 'auto'; document.documentElement.dataset.theme = t === 'auto' ? (mq.matches ? 'dark' : 'light') : t; }
mq.addEventListener('change', theme); theme();

/* ---------- gerbang: buka, buat baru, pulihkan ---------- */
function gate(title, lead, ...body) { root.replaceChildren(h('div.gate', null, h('div.brand', null, h('img', { src: 'icons/icon-192.png', alt: '' }), h('h1', null, 'Absensi Toko'), h('p', null, 'Data hanya tersimpan di HP ini')), h('section', null, h('h2', null, title), lead && h('p.lead', null, lead), body))); }
const pw = password;
const TRY = 'absensi-toko-coba';
const tries = () => { try { return JSON.parse(localStorage.getItem(TRY)) || { n: 0, t: 0 }; } catch { return { n: 0, t: 0 }; } };
const waitLeft = () => { const { n, t } = tries(); return n < 5 ? 0 : Math.max(0, Math.ceil((t + Math.min(900, 30 * 2 ** (n - 5)) * 1000 - Date.now()) / 1000)); };
async function attempt(kind, secret, err) {
  const w = waitLeft(); if (w) { err.textContent = `Terlalu banyak percobaan. Tunggu ${C.fmtMenit(Math.ceil(w / 60))}.`; return null; }
  let st; try { st = await V.unlock(kind, secret); } catch (e) { console.error(e); err.textContent = 'Data tidak bisa dibaca. Pulihkan dari file backup.'; return null; }
  if (!st) { const { n } = tries(); localStorage.setItem(TRY, JSON.stringify({ n: n + 1, t: Date.now() })); err.textContent = kind === 'kode' ? 'Kode pemulihan salah.' : 'Kata sandi salah.'; return null; }
  localStorage.removeItem(TRY); return st;
}
const form = (fn, ...kids) => h('form', { noValidate: true, onsubmit: (e) => { e.preventDefault(); fn(e.target.querySelector('button[type=submit]')); } }, kids);
const submit = (t) => h('button.btn', { type: 'submit' }, t);
const linkBtn = (t, fn) => h('button.link', { type: 'button', onclick: fn }, t);
function gateLogin() {
  const p = pw('current-password'); const err = h('p.err', { role: 'alert' }); const hint = h('div');
  gate('Buka aplikasi', null, form((b) => busy(b, 'Membuka…', async () => { const st = await attempt('sandi', p.value, err); if (st) return enter(st); p.select(); const t = await V.getHint().catch(() => ''); hint.replaceChildren(...(t ? [h('div.note.calm', null, icon('bulb'), h('div', null, 'Petunjuk', h('small', null, t)))] : [])); }), field('Kata sandi', p), err, hint, submit('Buka')), linkBtn('Lupa kata sandi', gateForgot)); p.focus();
}
function gateForgot() {
  const c = h('input', { autocomplete: 'off', autocapitalize: 'characters', placeholder: 'XXXX-XXXX-XXXX-XXXX-XXXX' }); const err = h('p.err', { role: 'alert' });
  gate('Pakai kode pemulihan', 'Masukkan kode yang Anda simpan saat pertama memasang aplikasi.', form((b) => busy(b, 'Memeriksa…', async () => { const st = await attempt('kode', c.value, err); if (st) gateNewPassword(st, c.value); }), field('Kode pemulihan', c), err, submit('Lanjut')), linkBtn('Kembali', gateLogin));
}
const leaks = (hint, pass) => hint.toLowerCase().includes(pass.toLowerCase());
const hintField = (i) => field('Petunjuk (opsional)', i, 'Muncul kalau kata sandi salah. Siapa pun yang memegang HP ini bisa membacanya, jadi jangan tulis kata sandinya.');
function passFields() { const a = pw('new-password'); const b = pw('new-password'); const t = h('input', { maxLength: 80, autocomplete: 'off' }); return { a, b, hint: () => t.value.trim(), check: () => (a.value.length < 8 ? 'Kata sandi minimal 8 karakter.' : a.value !== b.value ? 'Kedua kata sandi belum sama.' : leaks(t.value, a.value) ? 'Petunjuk tidak boleh berisi kata sandinya.' : ''), els: [field('Kata sandi baru', a, 'Minimal 8 karakter. Gabungan beberapa kata mudah diingat dan kuat.'), field('Ulangi kata sandi', b), hintField(t)] }; }
function gateNewPassword(st, code) {
  const f = passFields(); const err = h('p.err', { role: 'alert' });
  gate('Buat kata sandi baru', null, form((b) => { err.textContent = f.check(); if (err.textContent) return; busy(b, 'Menyimpan…', async () => { await V.setSecret('sandi', f.a.value, { kind: 'kode', secret: code }, f.hint()); enter(st); toast('Kata sandi baru sudah berlaku'); }); }, f.els, err, submit('Simpan')));
}
function gateStart() {
  gate('Selamat datang', 'Mulai dengan data kosong, atau pulihkan backup dari HP sebelumnya. Data dari sistem lama bisa diimpor setelah ini.', h('button.btn', { type: 'button', onclick: gateCreate }, 'Mulai baru'), h('button.link', { type: 'button', onclick: () => restoreFlow(true) }, 'Pulihkan dari backup'));
}
function gateCreate() {
  const f = passFields(); const err = h('p.err', { role: 'alert' });
  gate('Buat kata sandi', 'Untuk mengenkripsi semua data. Ditanyakan lagi setiap 30 hari atau setelah Anda keluar; bisa diubah di Atur.', form(() => { err.textContent = f.check(); if (!err.textContent) gateCode(f.a.value, f.hint()); }, f.els, err, submit('Lanjut')), linkBtn('Kembali', gateStart));
}
function codeBox(code) { return [h('p.code', null, code), h('button.btn.ghost', { type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(code); toast('Kode disalin'); } catch { toast('Salin manual dari layar', true); } } }, 'Salin kode')]; }
function gateCode(pass, hint) {
  const code = V.newRecoveryCode(); const c = h('input', { autocomplete: 'off', autocapitalize: 'characters', maxLength: 4 }); const err = h('p.err', { role: 'alert' });
  gate('Simpan kode pemulihan', 'Tulis di kertas atau simpan di luar HP ini. Kalau kata sandi dan kode ini sama-sama hilang, data tidak bisa dibuka lagi oleh siapa pun.', codeBox(code), h('div.row'), form((b) => {
    if (V.cleanCode(c.value) !== code.slice(-4)) { err.textContent = 'Belum cocok. Lihat 4 karakter terakhir kodenya.'; return; }
    busy(b, 'Menyiapkan…', async () => { try { const st = C.emptyState(); await V.create(st, pass, code, hint); navigator.storage?.persist?.(); enter(st); } catch (e) { console.error(e); err.textContent = 'Penyimpanan tidak bisa dipakai. Pastikan bukan mode penyamaran.'; } });
  }, field('Ketik 4 karakter terakhir kode di atas', c), err, submit('Saya sudah menyimpannya')));
}

/* ---------- kerangka ---------- */
const TABS = [['beranda', 'Beranda', 'home'], ['input', 'Absen', 'pen'], ['pegawai', 'Pegawai', 'users'], ['laporan', 'Laporan', 'chart'], ['atur', 'Atur', 'gear']];
const go = (p) => { location.hash = '#/' + p; };
let shown = '';
function render() {
  if (!S) return; const [tab, id] = (location.hash.slice(2) || 'beranda').split('/'); const views = { beranda: vHome, input: vInput, pegawai: id ? () => vPerson(id) : vPeople, laporan: vReport, atur: vSettings };
  const y = scrollY; const same = shown === location.hash; shown = location.hash;
  root.replaceChildren(h('main', null, (views[tab] || vHome)()), h('nav', { 'aria-label': 'Menu utama' }, h('div', null, TABS.map(([k, t, i]) => h('a', { href: '#/' + k, 'aria-current': k === tab || (k === 'beranda' && !views[tab]) ? 'page' : null }, h('span', null, icon(i)), t)))));
  scrollTo(0, same ? y : 0);
}
addEventListener('hashchange', render);
const top = (title, sub, right) => h('div.top', null, h('div', null, h('h1', null, title), sub && h('div.mut', null, sub)), right);
const initials = (n) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const avatar = (n) => h('span.av', { 'aria-hidden': 'true' }, initials(n));
const byName = (a, b) => a.name.localeCompare(b.name, 'id', { numeric: true });
const earlyText = (e) => ['Pulang awal', e.time, e.reason === 'Lainnya' && e.note ? e.note : e.reason].filter(Boolean).join(' · ');
/** Buka halaman pegawai: periode gajian terakhir, atau rentang yang sama dengan laporan asalnya. */
const person = (id, r) => { Object.assign(U, r ? { pp: 'atur', pFrom: r.from, pTo: r.to } : { pp: 'gaji', back: 0 }); go('pegawai/' + id); };
const logout = async () => { if (await ask('Keluar?', 'Kata sandi diminta lagi saat aplikasi dibuka.', 'Keluar')) lock(); };
const names = (title, items) => sheet(title, (close) => (items.length ? h('div.list', null, items.map(([e, t]) => h('button.li', { type: 'button', onclick: () => { close(); person(e.id); } }, avatar(e.name), h('span.g', null, h('b', null, e.name), t && h('small', null, t)), icon('right')))) : h('p.empty', null, 'Tidak ada.')));

/* ---------- beranda ---------- */
function vHome() {
  const now = C.today(); const any = (d) => (ix.byDate.get(d) || []).length;
  if (!S.employees.length) return [top('Halo!', C.fmt(now, 'panjang')), h('section.card', null, h('h2', null, 'Mulai dari sini'), h('p.lead', null, 'Kalau punya backup dari sistem lama, impor dulu supaya pegawai, shift, dan semua absennya langsung masuk.'), h('button.btn', { type: 'button', onclick: legacyFlow }, icon('upload'), 'Impor data sistem lama'), h('div.row', null, h('button.btn.ghost', { type: 'button', onclick: () => editPerson() }, 'Tambah pegawai'), h('button.btn.ghost', { type: 'button', onclick: () => editShift() }, 'Tambah shift')))];
  const last = [...ix.byDate.keys()].filter((d) => d <= now).sort().at(-1); const day = any(now) || !last ? now : last;
  const recs = (ix.byDate.get(day) || []).map((a) => [ix.emp.get(a.emp), a]).filter(([e]) => e); const need = S.employees.filter((e) => C.modeAt(e, day) || ix.att.has(e.id + '|' + day));
  const telat = recs.filter(([, a]) => C.effectiveLate(a, ix) > 0); const pulang = recs.filter(([, a]) => a.early); const absen = need.filter((e) => !ix.att.has(e.id + '|' + day)); const closed = ix.closed.has(day);
  const miss = C.missingDates(S, ix, now); const pay = S.employees.filter((e) => e.status !== 'stop' && e.payday && C.paydayIn(e.payday, now.slice(0, 7)) === now); const odd = S.attendance.filter((a) => a.check);
  const age = S.lastBackup ? Math.floor((Date.now() - new Date(S.lastBackup)) / 864e5) : null; const days = [...C.range(C.addDays(now, -13), now)]; const max = Math.max(1, ...days.map(any)); const sel = days.includes(U.bar) ? U.bar : null;
  return [
    top('Beranda', C.fmt(now, 'panjang'), h('button.icbtn', { type: 'button', 'aria-label': 'Keluar', onclick: logout }, icon('exit'))),
    h('section.hero', null, h('div.mut', null, day === now ? 'Hadir hari ini' : `Terakhir diinput: ${C.fmt(day, 'hari')}`), h('div.big', null, h('b', null, recs.length), h('span', null, `dari ${need.length} pegawai`)), h('div.meter', { css: { '--w': (need.length ? recs.length / need.length * 100 : 0) + '%' } }, h('i')), closed && h('p.mut', null, 'Toko tutup: yang tidak masuk tetap dihitung hadir.'),
      h('div.tri', null, h('button', { type: 'button', onclick: () => names('Terlambat', telat.map(([e, a]) => [e, `${a.time} · telat ${C.fmtMenit(a.late)}`])) }, h('b', null, telat.length), h('span', null, 'Terlambat')), h('button', { type: 'button', onclick: () => names(day === now ? 'Belum absen' : 'Tidak masuk', absen.map((e) => [e])) }, h('b', null, absen.length), h('span', null, day === now ? 'Belum absen' : 'Tidak masuk')), h('button', { type: 'button', onclick: () => names('Pulang awal', pulang.map(([e, a]) => [e, earlyText(a.early)])) }, h('b', null, pulang.length), h('span', null, 'Pulang awal')))),
    pay.length > 0 && h('button.note.calm', { type: 'button', onclick: () => names('Gajian hari ini', pay.map((e) => [e])) }, icon('wallet'), h('div', null, 'Gajian hari ini', h('small', null, pay.map((e) => e.name).join(', '))), icon('right')),
    miss.length > 0 && h('button.note', { type: 'button', onclick: () => sheet('Belum diinput', (close) => [h('p.lead', null, 'Tanggal ini belum dihitung izin atau bolos. Kalau toko memang tutup, tandai di Atur → Toko tutup.'), h('div.list', null, miss.slice().reverse().map((m) => h('button.li', { type: 'button', onclick: () => { close(); openDay(m.date, m.jam ? 'tempel' : 'bebas'); } }, h('span.g', null, h('b', null, C.fmt(m.date, 'panjang')), h('small', null, m.jam && m.bebas ? 'Semua pegawai' : m.jam ? 'Pegawai pakai jam' : 'Pegawai jam bebas')), icon('right'))))]) }, icon('cal'), h('div', null, `${miss.length} tanggal belum diinput`, h('small', null, 'Dalam 14 hari terakhir')), icon('right')),
    odd.length > 0 && h('button.note', { type: 'button', onclick: () => sheet('Perlu dicek', (close) => [h('p.lead', null, 'Jam datangnya jauh sebelum shift yang tercatat, jadi mungkin salah pilih shift. Ketuk untuk memperbaiki atau menandai sudah benar.'), h('div.list', null, odd.map((a) => h('button.li', { type: 'button', onclick: () => { close(); editAtt(a.emp, a.date); } }, h('span.g', null, h('b', null, ix.emp.get(a.emp)?.name), h('small', null, `${C.fmt(a.date)} · ${ix.shift.get(a.shift)?.name}`)), h('span.tm', null, a.time))))]) }, icon('warn'), h('div', null, `${odd.length} absen perlu dicek`, h('small', null, 'Jam tidak cocok dengan shift')), icon('right')),
    S.attendance.length > 0 && (age === null || age >= 7) && h('button.note', { type: 'button', onclick: backupSheet }, icon('save'), h('div', null, age === null ? 'Belum pernah backup' : `Backup terakhir ${age} hari lalu`, h('small', null, 'Kalau HP hilang, data ikut hilang')), icon('right')),
    h('section.card', null, h('h2', null, 'Hadir 14 hari terakhir'), h('div.bars', null, days.map((d) => h('button', { type: 'button', 'aria-pressed': String(d === sel), 'aria-label': `${C.fmt(d, 'hari')}: ${any(d)} hadir`, title: `${C.fmt(d, 'hari')}: ${any(d)} hadir`, onclick: () => { U.bar = d; render(); } }, any(d) ? [h('b', null, any(d)), h('i', { css: { '--v': any(d) / max * 82 + '%' } })] : h('i.nil')))), h('div.xs', { 'aria-hidden': 'true' }, days.map((d) => h('span', null, +d.slice(8)))),
      sel && h('div.row', null, h('p', null, h('b', null, C.fmt(sel, 'hari')), h('br'), h('small', null, ix.closed.has(sel) ? 'Toko tutup' : any(sel) ? `${any(sel)} hadir, ${(ix.byDate.get(sel) || []).filter((a) => C.effectiveLate(a, ix) > 0).length} telat` : 'Belum ada absen')), h('button.btn.ghost.sm.fit', { type: 'button', onclick: () => openDay(sel, 'tempel') }, 'Lihat tanggal ini'))),
  ];
}
function openDay(d, tab) { Object.assign(U, { date: d, tab, rows: null, free: null }); go('input'); render(); }

/* ---------- input absen ---------- */
function vInput() {
  const d = U.date; const now = C.today(); const act = S.shifts.filter((s) => s.active); const move = (x) => { if (!C.isDate(x) || x > now) return; Object.assign(U, { date: x, rows: null, free: null }); render(); };
  const jam = S.employees.filter((e) => C.modeAt(e, d) === 'jam').sort(byName); const bebas = S.employees.filter((e) => C.modeAt(e, d) === 'bebas').sort(byName); if (!act.some((s) => s.id === U.shift)) U.shift = act[0]?.id || null; if (U.tab === 'bebas' && !bebas.length) U.tab = 'tempel';
  const di = h('input', { type: 'date', value: d, max: now, 'aria-label': 'Pilih tanggal', onchange: (e) => move(e.target.value), onclick: (e) => { try { e.target.showPicker(); } catch { /* tidak didukung */ } } });
  const shifts = h('div', null, h('span.lab', null, 'Shift'), act.length ? h('div.chips.wrap', { role: 'group', 'aria-label': 'Shift' }, act.map((s) => h('button', { type: 'button', 'aria-pressed': String(s.id === U.shift), onclick: () => { U.shift = s.id; if (U.rows) runCheck(); render(); } }, `${s.name} ${C.shiftStart(s, d)}`))) : h('button.btn.ghost', { type: 'button', onclick: () => editShift() }, 'Tambah shift dulu'));
  let body;
  if (!S.employees.length) body = h('section.card', null, h('p.empty', null, 'Tambah pegawai dulu di halaman Pegawai.'));
  else if (U.tab === 'tempel') body = U.rows ? preview(shifts) : h('section.card', null, shifts, field('Daftar absen', h('textarea', { value: U.text, placeholder: 'Andi, 07:21\nSiti, 08:00\nBudi, Lembur\nDoni, Masuk\nRina, 07:55, pulang sakit', autocapitalize: 'off', spellcheck: false, oninput: (e) => { U.text = e.target.value; } }), 'Satu pegawai per baris: nama, lalu jam. Bisa ditambah Lembur atau Pulang.'), h('span.lab', null, 'Kalau sudah absen'), segment([['skip', 'Lewati'], ['replace', 'Ganti']], U.dup, (v) => { U.dup = v; render(); }, 'Kalau sudah absen'), h('button.btn', { type: 'button', onclick: () => { if (!U.text.trim()) return toast('Tempel daftarnya dulu', true); runCheck(); render(); scrollTo(0, 0); } }, 'Periksa daftar'));
  else if (U.tab === 'satu') { const left = jam.filter((e) => !ix.att.has(e.id + '|' + d)); body = h('section.card', null, h('h2', null, `Belum absen (${left.length})`), left.length ? h('div.list', null, left.map((e) => h('button.li', { type: 'button', onclick: () => editAtt(e.id, d) }, avatar(e.name), h('span.g', null, h('b', null, e.name)), icon('plus')))) : h('p.empty', null, 'Semua pegawai pakai jam sudah tercatat.')); }
  else {
    if (!U.free) U.free = new Set(bebas.filter((e) => ix.att.has(e.id + '|' + d)).map((e) => e.id));
    body = h('section.card', null, h('div.ch', null, h('h2', null, 'Siapa yang masuk?'), h('button.btn.ghost.sm', { type: 'button', onclick: () => { U.free = new Set(bebas.map((e) => e.id)); render(); } }, 'Semua masuk')), h('p.mut', null, ix.free.has(d) ? 'Daftar hari ini sudah disimpan. Bisa diubah lagi.' : 'Yang tidak dicentang dihitung tidak masuk setelah disimpan.'), h('div.ckl.list', null, bebas.map((e) => h('label.ck', null, h('input', { type: 'checkbox', checked: U.free.has(e.id), onchange: (v) => { v.target.checked ? U.free.add(e.id) : U.free.delete(e.id); } }), h('span', null, e.name)))), h('div.row'), h('div', { css: { 'margin-top': '28px' } }, h('button.btn', { type: 'button', onclick: async () => {
      const lost = bebas.filter((e) => !U.free.has(e.id) && ix.att.get(e.id + '|' + d)); if (lost.length && !(await ask('Hapus tanda masuk?', `${lost.map((e) => e.name).join(', ')} sebelumnya tercatat masuk pada tanggal ini.`, 'Ya, simpan'))) return;
      const ids = [...U.free]; U.free = null; commit((s) => C.saveFreeList(s, d, ids), `Tersimpan: ${ids.length} masuk`);
    } }, 'Simpan daftar')));
  }
  const recs = (ix.byDate.get(d) || []).map((a) => [ix.emp.get(a.emp), a]).filter(([e]) => e).sort((a, b) => (a[1].time || '99').localeCompare(b[1].time || '99') || byName(a[0], b[0]));
  const loneOt = S.overtime.filter((o) => o.date === d && !ix.att.has(o.emp + '|' + d) && ix.emp.has(o.emp));
  return [top('Input Absen'), h('div.datebar', null, h('button.icbtn', { type: 'button', 'aria-label': 'Hari sebelumnya', onclick: () => move(C.addDays(d, -1)) }, icon('left')), h('label', null, C.fmt(d, 'panjang'), h('small', null, d === now ? 'Hari ini' : 'Ketuk untuk ganti tanggal'), di), h('button.icbtn', { type: 'button', 'aria-label': 'Hari berikutnya', disabled: d >= now, onclick: () => move(C.addDays(d, 1)) }, icon('right'))),
    ix.closed.has(d) && h('div.note.calm', null, icon('store'), h('div', null, 'Toko tutup', h('small', null, 'Semua dihitung hadir, dan tidak ada yang telat'))),
    !U.rows && segment([['tempel', 'Tempel daftar'], ['satu', 'Satu-satu'], ...(bebas.length ? [['bebas', 'Jam bebas']] : [])], U.tab, (v) => { U.tab = v; U.free = null; render(); }, 'Cara input'), body,
    !U.rows && h('section.card', null, h('h2', null, `Tercatat (${recs.length})`), recs.length + loneOt.length ? h('div.list', null, recs.map(([e, a]) => { const late = C.effectiveLate(a, ix); return h('button.li', { type: 'button', onclick: () => editAtt(e.id, d) }, h('span.g', null, h('b', null, e.name), a.shift ? h('small', null, ix.shift.get(a.shift)?.name, ' ') : null, late > 0 && h('span.tag.telat', null, `Telat ${C.fmtMenit(late)}`), a.early && h('span.tag.pulang', null, earlyText(a.early)), ix.ot.has(e.id + '|' + d) && h('span.tag.hadir', null, 'Lembur'), a.check && h('span.tag.telat', null, 'Perlu dicek')), h('span.tm', null, a.time || 'Masuk')); }), loneOt.map((o) => h('button.li', { type: 'button', onclick: async () => { if (await ask('Hapus lembur?', `${ix.emp.get(o.emp).name}, ${C.fmt(d)}. Tidak ada absen masuk di tanggal ini.`, 'Hapus', true)) commit((s) => C.setOvertime(s, o.emp, d, false), 'Lembur dihapus'); } }, h('span.g', null, h('b', null, ix.emp.get(o.emp).name), h('span.tag.telat', null, 'Lembur tanpa absen masuk'))))) : h('p.empty', null, 'Belum ada absen untuk tanggal ini.'))];
}
const runCheck = () => { U.rows = C.checkPaste(U.text, { date: U.date, shiftId: U.shift, dup: U.dup, alias: U.alias }, S, ix); };
function preview(shifts) {
  const n = (k) => U.rows.filter((r) => r.state === k).length; const pick = S.employees.filter((e) => C.modeAt(e, U.date)).sort(byName); const order = { error: 0, ok: 1, skip: 2 };
  return h('section.card', null, h('h2', null, 'Periksa dulu'), h('p.mut', null, `${n('ok')} siap disimpan · ${n('error')} bermasalah · ${n('skip')} dilewati`), h('div', null, shifts), h('div', null, U.rows.slice().sort((a, b) => (a.state !== b.state ? order[a.state] - order[b.state] : (b.warn.length > 0) - (a.warn.length > 0) || a.n - b.n)).map((r) => h('div.pv', { class: r.state }, h('div.t', null, h('span', null, r.emp?.name || r.raw), h('span', null, r.time || (r.present ? 'Masuk' : ''))),
    r.state !== 'error' && h('div', null, r.late > 0 && h('span.tag.telat', null, `Telat ${C.fmtMenit(r.late)}`), r.overtime && h('span.tag.hadir', null, 'Lembur'), r.early && h('span.tag.pulang', null, earlyText(r.early))), r.error && h('p.e', null, `Baris ${r.n}: ${r.error}`), r.warn.map((w) => h('p.w', null, w)),
    r.unknown && select([['', 'Pilih pegawai yang dimaksud'], ...pick.map((e) => [e.id, e.name + (e === r.suggest ? ' (mirip)' : '')])], '', { 'aria-label': `Pegawai untuk ${r.name}`, onchange: (e) => { U.alias[r.key] = e.target.value; U.remember[r.key] = true; runCheck(); render(); } }), r.picked && h('label.ck.in', null, h('input', { type: 'checkbox', checked: !!U.remember[r.key], onchange: (e) => { U.remember[r.key] = e.target.checked; } }), h('span', null, `Ingat "${r.name}" sebagai alias ${r.emp.name}`))))),
  h('div.row', null, h('button.btn.ghost', { type: 'button', onclick: () => { U.rows = null; render(); } }, 'Ubah daftar'), h('button.btn', { type: 'button', disabled: !n('ok'), onclick: async () => {
    if (n('error') && !(await ask('Ada baris bermasalah', `${n('error')} baris tidak akan disimpan. Simpan ${n('ok')} baris lainnya?`, 'Simpan yang siap'))) return;
    const { rows, date, shift } = U; const bad = rows.filter((r) => r.state === 'error').map((r) => r.raw).join('\n'); const old = { rows, text: U.text }; const learn = rows.filter((r) => r.state === 'ok' && r.picked && U.remember[r.key]); U.rows = null; U.text = bad;
    if (!(await commit((s) => { learn.forEach((r) => { const p = s.employees.find((x) => x.id === r.emp.id); p.aliases = [...(p.aliases || []), r.name]; }); return C.applyPaste(s, rows, { date, shiftId: shift }); }, (k) => `${k} baris tersimpan${bad ? '. Yang bermasalah masih di kotak daftar' : ''}`))) { Object.assign(U, old); render(); }
  } }, `Simpan ${n('ok')}`)));
}
function editAtt(empId, date) {
  const e = ix.emp.get(empId); const a = ix.att.get(empId + '|' + date); const mode = a ? (a.time ? 'jam' : 'bebas') : C.modeAt(e, date);
  if (!a && !mode) return toast(`${e.name} tidak dicatat pada tanggal ini`, true); if (date > C.today()) return toast('Tanggal ini belum terjadi', true);
  const list = S.shifts.filter((s) => s.active || s.id === a?.shift); if (mode === 'jam' && !list.length) return toast('Tambah shift dulu di halaman Atur', true);
  return sheet(e.name, (close) => {
    const sh = select(list.map((s) => [s.id, `${s.name} (${C.shiftStart(s, date)})`]), a?.shift || U.shift || list[0]?.id); const tm = h('input', { type: 'time', value: a?.time || '' }); const ot = h('input', { type: 'checkbox', checked: ix.ot.has(empId + '|' + date) }); const er = h('input', { type: 'checkbox', checked: !!a?.early });
    const rs = select(C.ALASAN.map((x) => [x, x]), a?.early?.reason || 'Sakit'); const et = h('input', { type: 'time', value: a?.early?.time || '' }); const nt = h('input', { value: a?.early?.note || '', maxLength: 120, placeholder: 'Boleh dikosongkan' }); const more = h('div', { hidden: !er.checked }, h('div.row', null, field('Alasan', rs), field('Jam pulang (opsional)', et)), field('Keterangan', nt)); er.onchange = () => { more.hidden = !er.checked; };
    const err = h('p.err', { role: 'alert' });
    return form(async () => {
      if (mode === 'jam' && !C.isTime(tm.value)) { err.textContent = 'Isi jam masuk dulu.'; return; }
      const s0 = ix.shift.get(sh.value); const keep = a && a.shift === sh.value && a.time === tm.value; // jam & shift tetap: menit telat lama tidak dihitung ulang
      const rec = { emp: empId, date, shift: mode === 'jam' ? sh.value : null, time: mode === 'jam' ? tm.value : null, late: mode !== 'jam' ? 0 : keep ? a.late : C.lateMinutes(tm.value, C.shiftStart(s0, date)), early: er.checked ? { reason: rs.value, time: et.value || null, note: nt.value.trim() } : null, ...(a?.imp ? { imp: a.imp } : {}) };
      if (await commit((s) => { C.putAttendance(s, rec); C.setOvertime(s, empId, date, ot.checked); }, `${e.name} tersimpan`)) { if (mode === 'jam') U.shift = sh.value; close(); }
    }, h('p.lead', null, C.fmt(date, 'panjang')), a?.check && h('div.note', null, icon('warn'), h('div', null, 'Jam tidak cocok dengan shift', h('small', null, 'Ganti shift-nya, atau simpan saja kalau sudah benar'))), mode === 'jam' ? h('div.row', null, field('Shift', sh), field('Jam masuk', tm)) : h('p', null, h('span.tag.hadir', null, 'Jam bebas'), ' Dicatat masuk tanpa jam.'), h('div.ckl', null, h('label.ck', null, h('span', null, 'Pulang awal', h('br'), h('small', null, 'Tetap dihitung hadir')), er)), more, h('div.ckl', null, h('label.ck', null, h('span', null, 'Lembur'), ot)), err, h('div.row', null, a && h('button.btn.ghost.fit', { type: 'button', 'aria-label': 'Hapus absen', onclick: async () => { if (await ask('Hapus absen ini?', `${e.name}, ${C.fmt(date)}. Catatan lembur di tanggal ini ikut dihapus.`, 'Hapus', true) && await commit((s) => { s.attendance = s.attendance.filter((x) => x.id !== a.id); C.setOvertime(s, empId, date, false); }, 'Absen dihapus')) close(); } }, icon('trash')), submit('Simpan')));
  });
}

/* ---------- pegawai ---------- */
const info = (e) => [C.MODE[C.currentMode(e)], e.payday && `gajian tgl ${e.payday}`, e.aliases?.length && `alias ${e.aliases.join(', ')}`].filter(Boolean).join(' · ');
function vPeople() {
  const box = h('div.list'); const draw = () => { const q = U.search.toLowerCase(); const l = S.employees.filter((e) => (U.stopped ? e.status !== 'aktif' : e.status === 'aktif') && [e.name, ...(e.aliases || [])].some((x) => x.toLowerCase().includes(q))).sort(byName); box.replaceChildren(...(l.length ? l.map((e) => h('a.li', { href: '#/pegawai/' + e.id, onclick: () => person(e.id) }, avatar(e.name), h('span.g', null, h('b', null, e.name), h('small', null, info(e))), icon('right'))) : [h('p.empty', null, q ? 'Tidak ada nama yang cocok.' : 'Belum ada pegawai di sini.')])); };
  draw(); const n = S.employees.filter((e) => e.status === 'aktif').length;
  return [top('Pegawai', `${n} dicatat, ${S.employees.length - n} tidak`, h('button.btn.sm', { type: 'button', onclick: () => editPerson() }, icon('plus'), 'Tambah')), segment([[false, 'Dicatat'], [true, 'Tidak dicatat / berhenti']], U.stopped, (v) => { U.stopped = v; render(); }, 'Kelompok'), h('section.card', null, h('input', { type: 'search', placeholder: 'Cari nama', 'aria-label': 'Cari nama', value: U.search, oninput: (e) => { U.search = e.target.value; draw(); } }), box)];
}
function editPerson(id) {
  const e = id && ix.emp.get(id); const cur = e ? C.currentMode(e) : 'jam'; const now = C.today();
  return sheet(e ? 'Ubah pegawai' : 'Tambah pegawai', (close) => {
    const nm = h('input', { value: e?.name || '', maxLength: 60, autocomplete: 'off' }); const al = h('input', { value: (e?.aliases || []).join(', '), maxLength: 200, autocomplete: 'off', placeholder: 'Misal: Man, Dirman' }); const pd = h('input', { type: 'number', inputMode: 'numeric', min: 1, max: 31, value: e?.payday || '', placeholder: '1–31' }); const md = select(Object.entries(C.MODE).filter(([k]) => e || k === 'jam' || k === 'bebas'), cur); const dt = h('input', { type: 'date', value: now }); const dw = field(e ? 'Berlaku mulai' : 'Mulai dicatat', dt, e ? 'Hitungan sebelum tanggal ini tidak berubah.' : 'Izin dan bolos dihitung mulai tanggal ini.'); const err = h('p.err', { role: 'alert' });
    const st = e?.periods[0] && h('input', { type: 'date', value: e.periods[0].from }); dw.hidden = !!e; md.onchange = () => { dw.hidden = e && md.value === cur; };
    return form(async () => {
      const name = nm.value.trim().replace(/\s+/g, ' '); const pay = pd.value ? +pd.value : null; const fail = (m) => { err.textContent = m; };
      if (!name) return fail('Isi nama dulu.'); if (/[,;]/.test(name)) return fail('Nama tidak boleh berisi koma atau titik koma.'); const taken = C.findByName(name, S.employees.filter((x) => x.id !== id)); if (taken) return fail(taken.name.toLowerCase() === name.toLowerCase() ? 'Nama ini sudah dipakai.' : `Nama ini sudah menjadi alias ${taken.name}.`);
      const aliases = [...new Map(al.value.split(/[,;]/).map((x) => x.trim().replace(/\s+/g, ' ')).filter((x) => x && x.toLowerCase() !== name.toLowerCase()).map((x) => [x.toLowerCase(), x])).values()]; const merge = [];
      if (pay !== null && !(Number.isInteger(pay) && pay >= 1 && pay <= 31)) return fail('Tanggal gajian harus 1–31.'); const change = !e || md.value !== cur; if (change && !C.isDate(dt.value)) return fail('Isi tanggalnya dulu.');
      if (st && st.value !== e.periods[0].from) { if (!C.isDate(st.value) || (e.periods[0].to && st.value > e.periods[0].to) || (!e.periods[0].to && st.value > now)) return fail('Tanggal mulai tidak valid.'); }
      for (const a of aliases) {
        const x = C.findByName(a, S.employees.filter((y) => y.id !== id)); if (!x) continue; if (x.name.toLowerCase() !== a.toLowerCase()) return fail(`"${a}" sudah menjadi alias ${x.name}.`);
        if (!e) return fail(`"${a}" sudah ada sebagai pegawai sendiri.`);
        const ds = S.attendance.filter((r) => r.emp === x.id).map((r) => r.date).sort(); const both = ds.filter((d) => ix.att.has(id + '|' + d)).length;
        if (!(await ask(`${x.name} dan ${name} orang yang sama?`, `"${x.name}" sudah ada sebagai pegawai sendiri${ds.length ? ` dengan ${ds.length} absen (${C.fmt(ds[0])} – ${C.fmt(ds.at(-1))})` : ', tanpa absen'}. Kalau orangnya sama, semua catatannya dipindahkan ke ${name}.${both ? ` Di ${both} tanggal yang tercatat di keduanya, catatan ${name} yang dipakai.` : ''} Penggabungan tidak bisa dibatalkan. Kalau orangnya berbeda, ketuk Batal dan pakai alias lain.`, 'Ya, gabungkan'))) return fail(`"${a}" masih dipakai pegawai lain. Hapus dari alias, atau gabungkan.`);
        merge.push(x.id);
      }
      if (await commit((s) => { let p = s.employees.find((x) => x.id === id); if (!p) { p = { id: C.uid(), periods: [], status: 'aktif' }; s.employees.push(p); } p.name = name; p.payday = pay; p.aliases = aliases; if (st) p.periods[0].from = st.value; if (change) C.setMode(p, md.value, dt.value); merge.forEach((m) => C.mergeEmployees(s, id, m, now)); }, `${name} tersimpan`)) close();
    }, field('Nama', nm, 'Nama utama yang tampil di laporan.'), field('Alias (opsional)', al, 'Nama panggilan yang kadang tertulis di daftar absen. Pisahkan dengan koma.'), field('Tanggal gajian (opsional)', pd), field('Jenis absen', md), dw, st && field('Mulai dicatat', st, 'Izin dan bolos dihitung mulai tanggal ini.'), err, h('div.row', null, e && h('button.btn.ghost.fit', { type: 'button', 'aria-label': 'Hapus pegawai', onclick: async () => {
      if (S.attendance.some((a) => a.emp === id) || S.overtime.some((a) => a.emp === id)) return fail2(err); if (await ask('Hapus pegawai?', `${e.name} belum punya absen, jadi aman dihapus.`, 'Hapus', true)) { close(); go('pegawai'); commit((s) => { s.employees = s.employees.filter((x) => x.id !== id); }, 'Pegawai dihapus'); }
    } }, icon('trash')), submit('Simpan')));
  });
}
const fail2 = (err) => { err.textContent = 'Pegawai ini punya riwayat absen. Ubah jenis absennya menjadi Berhenti supaya riwayatnya tetap ada.'; };

/* ---------- laporan ---------- */
// Laporan semua pegawai dan halaman pegawai punya pilihan periode masing-masing.
const presetOf = (e) => (!e ? U.preset : U.pp === 'gaji' && !e.payday ? 'ini' : U.pp);
function getRange(e) {
  const now = C.today(); const ym = now.slice(0, 7); const end = (m) => C.addDays(C.shiftMonth(m, 1) + '-01', -1); const p = presetOf(e);
  if (p === 'lalu') { const m = C.shiftMonth(ym, -1); return { from: m + '-01', to: end(m) }; } if (p === 'gaji') return C.payPeriod(e.payday, now, U.back); if (p === 'atur') return e ? { from: U.pFrom, to: U.pTo } : { from: U.from, to: U.to }; return { from: ym + '-01', to: now };
}
function periodNav(e) {
  const now = C.today(); const own = [...S.attendance.filter((a) => a.emp === e.id).map((a) => a.date), ...e.periods.map((p) => p.from)].sort()[0] || now; const opts = [];
  for (let b = -1; b < 60; b++) { const r = C.payPeriod(e.payday, now, b); if (b > 0 && r.to < own) break; opts.push([String(b), `${C.fmt(r.from).slice(0, -5)} – ${C.fmt(r.to)}${b === -1 ? ' (berjalan)' : b === 0 ? ' (terakhir)' : ''}`]); }
  const max = opts.length - 2; U.back = Math.min(U.back, max); const to = (b) => { U.back = b; render(); };
  return h('div.pnav', null, h('button.icbtn', { type: 'button', 'aria-label': 'Periode sebelumnya', disabled: U.back >= max, onclick: () => to(U.back + 1) }, icon('left')), select(opts, String(U.back), { 'aria-label': 'Pilih periode gajian', onchange: (x) => to(+x.target.value) }), h('button.icbtn', { type: 'button', 'aria-label': 'Periode berikutnya', disabled: U.back <= -1, onclick: () => to(U.back - 1) }, icon('right')));
}
function rangePicker(emp) {
  const cur = presetOf(emp); const nav = cur === 'gaji' ? periodNav(emp) : null; const r = getRange(emp); const [kF, kT, kP] = emp ? ['pFrom', 'pTo', 'pp'] : ['from', 'to', 'preset']; const set = (k) => (e) => { const v = e.target.value; const f = k === kF ? v : U[kF]; const t = k === kT ? v : U[kT]; if (!C.isDate(v)) return render(); if (f > t) { toast('Tanggal awal harus sebelum tanggal akhir', true); return render(); } if (C.addDays(f, 1100) < t) { toast('Paling lama 3 tahun', true); return render(); } U[k] = v; render(); };
  return [h('div.chips', { role: 'group', 'aria-label': 'Periode' }, (emp ? [...(emp.payday ? [['gaji', 'Periode gajian']] : []), ['atur', 'Atur sendiri'], ['ini', 'Bulan ini'], ['lalu', 'Bulan lalu']] : [['ini', 'Bulan ini'], ['lalu', 'Bulan lalu'], ['atur', 'Atur sendiri']]).map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === cur), onclick: () => { if (k === 'atur') { U[kF] = r.from; U[kT] = r.to; } if (k === 'gaji') U.back = 0; U[kP] = k; render(); } }, t))),
    nav || (cur === 'atur' ? h('div.row', { css: { margin: '0 0 2px' } }, field('Dari', h('input', { type: 'date', value: r.from, onchange: set(kF) })), field('Sampai', h('input', { type: 'date', value: r.to, onchange: set(kT) }))) : h('p.mut', { css: { margin: '0 0 12px' } }, `${C.fmt(r.from)} – ${C.fmt(r.to)}`))];
}
const COLS = [['nama', 'Nama', (r) => r.emp.name], ['izin', 'Izin', (r) => r.izin.length], ['bolos', 'Bolos', (r) => r.bolos.length], ['telat', 'Telat', (r) => r.telat.length], ['menit', 'Menit', (r) => r.menit], ['hadir', 'Hadir', (r) => r.hadir], ['pulang', 'Plg awal', (r) => r.pulang.length], ['lembur', 'Lembur', (r) => r.lembur.length]];
function gaps(rs, from, to) { const now = C.today(); const set = new Set(rs.flatMap((r) => r.kosong)); return [set.size > 0 && `${set.size} tanggal belum diinput dan tidak dihitung izin/bolos: ${[...set].sort().slice(0, 6).map((d) => C.fmt(d, 'hari')).join('; ')}${set.size > 6 ? '; …' : ''}`, from <= now && to >= now && 'Yang belum absen hari ini baru dihitung izin/bolos besok.'].filter(Boolean); }
function vReport() {
  const { from, to } = getRange(); const now = C.today(); const rs = S.employees.map((e) => C.report(e, from, to, ix, now)).filter((r) => r.counted || r.lembur.length); const c = COLS.find((x) => x[0] === U.sort); const s = U.desc ? -1 : 1;
  rs.sort((a, b) => (c[0] === 'nama' ? s * byName(a.emp, b.emp) : s * (c[2](a) - c[2](b)) || byName(a.emp, b.emp))); const T = (k) => rs.reduce((t, r) => t + r[k].length, 0); const cls = { izin: 'izin', bolos: 'bolos', telat: 'telat' }; const g = gaps(rs, from, to);
  return [top('Laporan', 'Semua pegawai'), rangePicker(), rs.length ? [h('section.card', null, h('div.stats', null, h('div.izin', null, h('b', null, T('izin')), h('span', null, 'Izin')), h('div.bolos', null, h('b', null, T('bolos')), h('span', null, 'Bolos')), h('div.telat', null, h('b', null, T('telat')), h('span', null, 'Kali telat'))), h('div.tbl', null, h('table', null, h('thead', null, h('tr', null, COLS.map(([k, t]) => h('th', { scope: 'col', 'aria-sort': k === U.sort ? (U.desc ? 'descending' : 'ascending') : null }, h('button', { type: 'button', onclick: () => { U.desc = U.sort === k ? !U.desc : k !== 'nama'; U.sort = k; render(); } }, t + (k === U.sort ? (U.desc ? ' ↓' : ' ↑') : '')))))), h('tbody', null, rs.map((r) => h('tr', null, COLS.map(([k, , f]) => { const v = f(r); return k === 'nama' ? h('td', null, h('a', { href: '#/pegawai/' + r.emp.id, onclick: () => person(r.emp.id, { from, to }) }, v)) : h('td', { class: v ? '' : 'z' }, v && cls[k] ? h('span.tag', { class: cls[k] }, v) : v); }))))))),
    g.map((t) => h('p.mut', { css: { 'margin-bottom': '8px' } }, t)), exportRow(rs, from, to)] : h('section.card', null, h('p.empty', null, 'Tidak ada data di periode ini.'))];
}
const exportRow = (rs, from, to) => h('div.row', null, h('button.btn.ghost', { type: 'button', onclick: () => exportAs('xlsx', rs, from, to) }, icon('save'), 'Excel'), h('button.btn.ghost', { type: 'button', onclick: () => exportAs('pdf', rs, from, to) }, icon('save'), 'PDF'));
function events(r) { return [...r.izin.map((d) => [d, 'Izin', '']), ...r.bolos.map((d) => [d, 'Bolos', '']), ...r.telat.map((t) => [t.date, 'Telat', `${t.menit} menit, datang ${t.time}`]), ...r.pulang.map((p) => [p.date, 'Pulang awal', [p.reason, p.time && `jam ${p.time}`, p.note].filter(Boolean).join(', ')]), ...r.lembur.map((d) => [d, 'Lembur', ''])].sort((a, b) => a[0].localeCompare(b[0])); }
async function exportAs(kind, rs, from, to) {
  try {
    const one = rs.length === 1 ? rs[0].emp.name : null; const per = `${C.fmt(from)} - ${C.fmt(to)}`; const head = ['Nama', 'Hadir', 'Izin', 'Bolos', 'Kali telat', 'Total menit telat', 'Pulang awal', 'Lembur']; const rows = rs.map((r) => [r.emp.name, r.hadir, r.izin.length, r.bolos.length, r.telat.length, r.menit, r.pulang.length, r.lembur.length]);
    const det = rs.flatMap((r) => events(r).map((e) => [r.emp.name, C.fmt(e[0], 'hari') + ' ' + e[0].slice(0, 4), e[1], e[2]])); const dh = ['Nama', 'Tanggal', 'Kejadian', 'Keterangan']; const base = `laporan_absensi_${one ? one.replace(/[^\p{L}\p{N}]+/gu, '_') + '_' : ''}${from}_${to}`;
    const blob = kind === 'xlsx' ? xlsx([{ name: 'Rekap', title: `Rekap absensi ${per}`, head, rows, widths: [24, 10, 10, 10, 12, 18, 14, 10] }, { name: 'Rincian', title: `Rincian ${per}`, head: dh, rows: det, widths: [24, 20, 16, 44] }]) : pdf(one ? `Laporan absensi: ${one}` : 'Rekap absensi pegawai', per, [{ head, rows, widths: [26, 10, 10, 10, 12, 17, 13, 10], num: [1, 2, 3, 4, 5, 6, 7] }, { title: 'Rincian', head: dh, rows: det, widths: [26, 22, 16, 44], num: [] }], gaps(rs, from, to));
    const file = new File([blob], `${base}.${kind}`, { type: blob.type }); if (kind === 'pdf' && canShare(file)) return sheet('PDF siap', (close) => h('div.row', null, h('button.btn.ghost', { type: 'button', onclick: () => { download(file, file.name); close(); } }, 'Simpan di HP'), h('button.btn', { type: 'button', onclick: async () => { try { await navigator.share({ files: [file] }); close(); } catch (e) { if (e.name !== 'AbortError') toast('Tidak bisa dibagikan, simpan di HP saja', true); } } }, 'Bagikan')));
    download(file, file.name); toast('File tersimpan di folder Download');
  } catch (e) { console.error(e); toast('File gagal dibuat', true); }
}
const KC = { hadir: 'H', tutup: 'TT', izin: 'I', bolos: 'B', kosong: '?' };
function vPerson(id) {
  const e = ix.emp.get(id); if (!e) return [top('Pegawai tidak ditemukan'), h('a.btn', { href: '#/pegawai' }, 'Kembali')];
  const now = C.today(); const picker = rangePicker(e); const { from, to } = getRange(e); const r = C.report(e, from, to, ix, now); const pad = (C.weekday(from) + 6) % 7; const st = (k, n, t) => h('div', { class: k }, h('b', null, n), h('span', null, t));
  const det = (t, items) => items.length > 0 && h('details', null, h('summary', null, `${t} (${items.length})`), h('ul', null, items.map(([d, x]) => h('li', null, h('span', null, C.fmt(d, 'hari')), h('span.mut', null, x)))));
  const cell = (d) => { const late = d.k === 'hadir' && d.late > 0; const early = d.k === 'hadir' && d.a.early; const code = late ? 'T' : early ? 'P' : KC[d.k] || ''; const k = late ? 'telat' : early ? 'pulang' : d.k === 'tutup' ? 'hadir' : d.k; return h('button', { type: 'button', class: k, 'aria-label': `${C.fmt(d.date, 'hari')} ${late ? 'telat' : early ? 'pulang awal' : d.k}`, onclick: () => editAtt(id, d.date) }, +d.date.slice(8), h('span', null, code || '\u00a0')); };
  return [h('div.top', null, h('button.icbtn', { type: 'button', 'aria-label': 'Kembali', onclick: () => (history.length > 1 ? history.back() : go('pegawai')) }, icon('left')), h('div', { css: { flex: 1 } }, h('h1', null, e.name), h('div.mut', null, info(e))), h('button.btn.ghost.sm', { type: 'button', onclick: () => editPerson(id) }, 'Ubah')),
    picker, h('section.card', null, h('div.stats', null, st('hadir', r.hadir, 'Hadir'), st('izin', r.izin.length, 'Izin'), st('bolos', r.bolos.length, 'Bolos'), st('telat', r.telat.length, r.menit ? `Telat, ${C.fmtMenit(r.menit)}` : 'Telat'), st('pulang', r.pulang.length, 'Pulang awal'), st('hadir', r.lembur.length, 'Lembur'))),
    r.days.length <= 100 && h('section.card', null, h('h2', null, 'Kalender'), h('div.calg', null, ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => h('small', null, d)), Array.from({ length: pad }, () => h('span')), r.days.map(cell)), h('div.leg', null, h('span.tag.hadir', null, 'H hadir'), h('span.tag.telat', null, 'T telat'), h('span.tag.pulang', null, 'P pulang awal'), h('span.tag.izin', null, 'I izin'), h('span.tag.bolos', null, 'B bolos'), r.tutup > 0 && h('span.tag.hadir', null, 'TT toko tutup'), r.kosong.length > 0 && h('span.tag', null, '? belum diinput')), h('p.mut', null, 'Ketuk tanggal untuk mengubah absen.')),
    events(r).length > 0 && h('section.card', null, h('h2', null, 'Rincian'), h('div', null, det('Izin', r.izin.map((d) => [d, ''])), det('Bolos', r.bolos.map((d) => [d, ''])), det('Telat', r.telat.map((t) => [t.date, `${t.time} · ${C.fmtMenit(t.menit)}`])), det('Pulang awal', r.pulang.map((p) => [p.date, [p.reason, p.time, p.note].filter(Boolean).join(' · ')])), det('Lembur', r.lembur.map((d) => [d, ''])))),
    gaps([r], from, to).map((t) => h('p.mut', null, t)), exportRow([r], from, to)];
}

/* ---------- atur ---------- */
const ASK = { 30: 'Setiap 30 hari', manual: 'Hanya setelah keluar', always: 'Setiap kali dibuka' };
async function editHint() {
  const now = await V.getHint();
  return sheet('Petunjuk kata sandi', (close) => { const t = h('input', { value: now, maxLength: 80, autocomplete: 'off' }); const o = pw('current-password'); const err = h('p.err', { role: 'alert' }); return form((b) => busy(b, 'Memeriksa…', async () => { if (!(await V.verify(o.value))) { err.textContent = 'Kata sandi salah.'; return; } if (leaks(t.value, o.value)) { err.textContent = 'Petunjuk tidak boleh berisi kata sandinya.'; return; } await V.setHint(t.value.trim()); close(); toast(t.value.trim() ? 'Petunjuk tersimpan' : 'Petunjuk dihapus'); }), hintField(t), field('Kata sandi sekarang', o), err, submit('Simpan')); });
}
function vSettings() {
  const now = C.today(); const li = (i, t, s, fn) => h('button.li', { type: 'button', onclick: fn }, icon(i), h('span.g', null, h('b', null, t), s && h('small', null, s)), icon('right')); const cl = S.closures.slice().sort((a, b) => b.date.localeCompare(a.date));
  return [top('Atur'), h('section.card', null, h('div.ch', null, h('h2', null, 'Shift'), h('button.btn.ghost.sm', { type: 'button', onclick: () => editShift() }, 'Tambah')), h('div.list', null, S.shifts.length ? S.shifts.map((s) => { const o = (s.overrides || []).filter((x) => x.to >= now); return h('button.li', { type: 'button', onclick: () => editShift(s.id) }, h('span.g', null, h('b', null, s.name), h('small', null, s.active ? o.length ? o.map((x) => `${x.start} pada ${C.fmt(x.from)} – ${C.fmt(x.to)}`).join('; ') : 'Ketuk untuk ubah jam atau atur jam puasa' : 'Tidak dipakai')), h('span.tm', null, C.shiftStart(s, now))); }) : h('p.empty', null, 'Belum ada shift.'))),
    h('section.card', null, h('div.ch', null, h('h2', null, 'Toko tutup'), h('button.btn.ghost.sm', { type: 'button', onclick: addClosure }, 'Tambah')), h('div.list', null, cl.length ? cl.slice(0, 40).map((c) => h('button.li', { type: 'button', onclick: async () => { if (await ask('Hapus tanggal tutup?', `${C.fmt(c.date, 'panjang')}. Pegawai yang tidak masuk tidak lagi dihitung hadir.`, 'Hapus', true)) commit((s) => { s.closures = s.closures.filter((x) => x.date !== c.date); }, 'Dihapus'); } }, h('span.g', null, h('b', null, C.fmt(c.date, 'panjang')), c.note && h('small', null, c.note)), icon('trash'))) : h('p.empty', null, 'Belum ada. Di tanggal tutup, semua pegawai dihitung hadir.'))),
    h('section.card', null, h('h2', null, 'Data'), h('div.list', null, li('save', 'Backup', S.lastBackup ? `Terakhir ${C.fmt(C.today(new Date(S.lastBackup)))}` : 'Belum pernah', backupSheet), li('upload', 'Pulihkan backup', 'Mengganti semua data di HP ini', () => restoreFlow(false)), li('store', 'Impor data sistem lama', 'Menambahkan tanpa menimpa', legacyFlow), S.imports.map((i) => li('trash', `Batalkan impor ${C.fmt(C.today(new Date(i.at)))}`, `${i.n} absen, ${i.ot} lembur, ${i.people} pegawai`, async () => { if (await ask('Batalkan impor ini?', 'Absen yang masuk lewat impor ini dihapus, termasuk yang sudah Anda ubah. Absen yang diinput sesudahnya tetap ada.', 'Batalkan impor', true)) commit((s) => C.undoLegacy(s, i.id), 'Impor dibatalkan'); })))),
    h('section.card', null, h('h2', null, 'Keamanan'), h('div.list', null, li('key', 'Ganti kata sandi', null, changePassword), li('lock', 'Buat kode pemulihan baru', 'Kode yang lama tidak berlaku lagi', newCode), li('bulb', 'Petunjuk kata sandi', 'Muncul kalau kata sandi salah', editHint), li('clock', 'Minta kata sandi', ASK[askMode()], () => sheet('Minta kata sandi', (close) => [h('p.lead', null, 'Selama tidak diminta, siapa pun yang bisa membuka HP ini juga bisa membuka aplikasinya. Pastikan HP memakai PIN atau sidik jari.'), h('div.list', null, Object.entries(ASK).map(([k, t]) => h('button.li', { type: 'button', onclick: async () => { close(); if (await commit((s) => { s.settings.ask = k; }, 'Tersimpan')) startSession(); } }, h('span.g', null, h('b', null, t)), k === askMode() && icon('check'))))])), li('exit', 'Keluar', 'Kata sandi diminta saat dibuka lagi', logout))),
    h('section.card', null, h('h2', null, 'Tampilan'), segment([['auto', 'Ikuti HP'], ['light', 'Terang'], ['dark', 'Gelap']], localStorage.getItem('absensi-toko-tema') || 'auto', (v) => { localStorage.setItem('absensi-toko-tema', v); theme(); render(); }, 'Tema')),
    h('section.card', null, h('h2', null, 'Hapus semua data'), h('p.mut', null, 'Menghapus pegawai, absen, dan kata sandi dari HP ini.'), h('button.btn.ghost', { type: 'button', onclick: wipeFlow }, 'Hapus semua data…'))];
}
function editShift(id) {
  const s0 = id && ix.shift.get(id); const now = C.today();
  return sheet(s0 ? 'Ubah shift' : 'Tambah shift', (close) => {
    const nm = h('input', { value: s0?.name || '', maxLength: 40, placeholder: 'Misal: Shift Pagi' }); const tm = h('input', { type: 'time', value: s0?.start || '' }); const on = h('input', { type: 'checkbox', checked: s0 ? s0.active : true }); const err = h('p.err', { role: 'alert' }); let ov = C.clone(s0?.overrides || []); const box = h('div'); const a = h('input', { type: 'date' }); const b = h('input', { type: 'date' }); const c = h('input', { type: 'time' });
    const pending = () => a.value || b.value || c.value; const add = () => { if (!C.isDate(a.value) || !C.isDate(b.value) || !C.isTime(c.value)) return 'Lengkapi tanggal dan jam khususnya.'; if (a.value > b.value) return 'Tanggal awal harus sebelum tanggal akhir.'; if (ov.some((o) => o.from <= b.value && o.to >= a.value)) return 'Tanggalnya bertabrakan dengan jam khusus lain.'; ov.push({ from: a.value, to: b.value, start: c.value }); a.value = b.value = c.value = ''; draw(); return ''; };
    const draw = () => box.replaceChildren(...ov.sort((p, q) => p.from.localeCompare(q.from)).map((o) => h('div.pv', null, h('div.t', null, h('span', null, `${C.fmt(o.from)} – ${C.fmt(o.to)}`), h('span', null, o.start)), h('button.link', { type: 'button', onclick: () => { ov = ov.filter((x) => x !== o); draw(); } }, 'Hapus')))); draw();
    return form(async () => {
      const name = nm.value.trim(); if (!name || !C.isTime(tm.value)) { err.textContent = 'Isi nama dan jam masuk.'; return; } if (S.shifts.some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) { err.textContent = 'Nama shift ini sudah ada.'; return; } if (pending()) { err.textContent = add(); if (err.textContent) return; }
      if (await commit((s) => { let x = s.shifts.find((y) => y.id === id); if (!x) { x = { id: C.uid() }; s.shifts.push(x); } Object.assign(x, { name, start: tm.value, active: on.checked, overrides: ov }); }, 'Shift tersimpan')) close();
    }, h('div.row', null, field('Nama', nm), field('Jam masuk', tm)), s0 && h('p.mut', null, 'Perubahan jam hanya berlaku untuk absen yang diinput setelah ini.'), h('h3', { css: { margin: '16px 0 4px' } }, 'Jam khusus, misalnya bulan puasa'), h('p.lead', null, 'Di antara dua tanggal ini shift memakai jam khusus, lalu kembali normal sendiri.'), box, h('div.row', null, field('Dari', a), field('Sampai', b)), field('Jam masuk khusus', c), h('button.btn.ghost', { type: 'button', onclick: () => { err.textContent = add(); } }, 'Tambah jam khusus'), s0 && h('div.ckl', { css: { 'margin-top': '14px' } }, h('label.ck', null, h('span', null, 'Masih dipakai'), on)), err, h('div.row', null, s0 && !S.attendance.some((x) => x.shift === id) && h('button.btn.ghost.fit', { type: 'button', 'aria-label': 'Hapus shift', onclick: async () => { if (await ask('Hapus shift?', s0.name, 'Hapus', true)) { close(); commit((s) => { s.shifts = s.shifts.filter((x) => x.id !== id); }, 'Shift dihapus'); } } }, icon('trash')), submit('Simpan')));
  });
}
function addClosure() {
  return sheet('Toko tutup', (close) => { const a = h('input', { type: 'date', value: C.today() }); const b = h('input', { type: 'date' }); const n = h('input', { maxLength: 80, placeholder: 'Misal: Lebaran' }); const err = h('p.err', { role: 'alert' });
    return form(async () => { const to = b.value || a.value; if (!C.isDate(a.value) || to < a.value || C.addDays(a.value, 60) < to) { err.textContent = 'Tanggalnya belum benar (paling lama 60 hari).'; return; } if (await commit((s) => { for (const d of C.range(a.value, to)) if (!s.closures.some((c) => c.date === d)) s.closures.push({ date: d, note: n.value.trim() }); }, 'Tanggal tutup tersimpan')) close(); }, h('p.lead', null, 'Semua pegawai yang tidak masuk tetap dihitung hadir.'), h('div.row', null, field('Tanggal', a), field('Sampai (opsional)', b)), field('Keterangan', n), err, submit('Simpan')); });
}
/* ---------- backup ---------- */
async function makeBackup(ext) { const at = new Date().toISOString(); const t = await V.backupText({ ...S, lastBackup: at }); const n = `backup_absensi_toko_${C.today()}.${ext}`; return { at, file: new File([t], n, { type: ext === 'txt' ? 'text/plain' : 'application/json' }) }; }
const mark = (at) => commit((s) => { s.lastBackup = at; }, 'Backup selesai');
async function backupSheet() {
  let j; let t; try { j = await makeBackup('json'); t = await makeBackup('txt'); } catch (e) { console.error(e); return toast('Backup gagal dibuat', true); }
  return sheet('Backup', (close) => [h('p.lead', null, `${S.employees.length} pegawai, ${S.attendance.length} absen. File ini terenkripsi: untuk membukanya perlu kata sandi Anda yang sekarang, atau kode pemulihan. Simpan juga salinannya di luar HP, misalnya Google Drive.`), canShare(t.file) && h('button.btn', { type: 'button', onclick: async () => { try { await navigator.share({ files: [t.file], title: 'Backup absensi' }); close(); mark(t.at); } catch (e) { if (e.name !== 'AbortError') toast('Tidak bisa dibagikan, simpan di HP saja', true); } } }, icon('upload'), 'Kirim ke Drive / WhatsApp'), h('div.row', null, h('button.btn', { type: 'button', class: canShare(t.file) ? 'ghost' : '', onclick: () => { download(j.file, j.file.name); close(); mark(j.at); } }, icon('save'), 'Simpan di HP'))]);
}
const pickFile = () => new Promise((ok) => { const i = h('input', { type: 'file', hidden: true, onchange: () => { ok(i.files[0]); i.remove(); }, oncancel: () => { ok(null); i.remove(); } }); document.body.append(i); i.click(); });
async function restoreFlow(first) {
  const f = await pickFile(); touch(); if (!f) return; let b; try { b = V.parseBackup(await f.text()); } catch (e) { return toast(e.message, true); }
  const opened = await sheet('Buka backup', (close) => { let kind = 'sandi'; const p = pw('off'); const err = h('p.err', { role: 'alert' }); const lab = field('Kata sandi saat backup dibuat', p); const sw = linkBtn('Pakai kode pemulihan', () => { kind = kind === 'sandi' ? 'kode' : 'sandi'; p.type = kind === 'kode' ? 'text' : 'password'; p.value = ''; lab.firstChild.textContent = kind === 'kode' ? 'Kode pemulihan' : 'Kata sandi saat backup dibuat'; sw.textContent = kind === 'kode' ? 'Pakai kata sandi' : 'Pakai kode pemulihan'; });
    return form((btn) => busy(btn, 'Membuka…', async () => { try { const o = await V.openBackup(b, kind, p.value); if (!o) { err.textContent = 'Tidak cocok dengan backup ini.' + (kind === 'sandi' && typeof b.keys.hint === 'string' && b.keys.hint ? ` Petunjuk: ${b.keys.hint}` : ''); return; } if (!C.validState(o.state)) { err.textContent = 'Isi backup rusak.'; return; } close(o); } catch (e) { err.textContent = e.message; } }), lab, err, submit('Buka'), sw); });
  if (!opened) return; const st = opened.state;
  if (first) { try { await V.adopt(opened); navigator.storage?.persist?.(); enter(st); toast('Backup dipulihkan'); } catch (e) { console.error(e); toast('Penyimpanan tidak bisa dipakai', true); } return; }
  if (!S || !(await ask('Ganti semua data?', `Backup berisi ${st.employees.length} pegawai dan ${st.attendance.length} absen. Data di HP ini (${S.attendance.length} absen) akan diganti. Data sekarang di-backup dulu ke folder Download.`, 'Ganti data', true))) return;
  const { file } = await makeBackup('json'); download(file, 'sebelum_pulih_' + file.name); commit((s) => { const mine = s.settings; for (const k of Object.keys(s)) delete s[k]; Object.assign(s, st, { settings: mine }); }, 'Backup dipulihkan. Kata sandi tetap yang sekarang');
}
async function changePassword() {
  return sheet('Ganti kata sandi', (close) => { const o = pw('current-password'); const f = passFields(); const err = h('p.err', { role: 'alert' }); return form((b) => { err.textContent = f.check(); if (err.textContent) return; busy(b, 'Menyimpan…', async () => { if (!(await V.setSecret('sandi', f.a.value, { kind: 'sandi', secret: o.value }, f.hint()))) { err.textContent = 'Kata sandi sekarang salah.'; return; } close(); toast('Kata sandi diganti. Buat backup baru juga'); }); }, field('Kata sandi sekarang', o), f.els, h('p.mut', null, 'File backup lama tetap dibuka dengan kata sandi lama.'), err, submit('Ganti')); });
}
function needPassword(title, text, yes, danger) { return sheet(title, (close) => { const o = pw('current-password'); const err = h('p.err', { role: 'alert' }); const b = submit(yes); if (danger) b.classList.add('danger'); return form((x) => busy(x, 'Memeriksa…', async () => { if (await V.verify(o.value)) close(o.value); else err.textContent = 'Kata sandi salah.'; }), h('p.lead', null, text), field('Kata sandi', o), err, b); }); }
async function newCode() {
  const pass = await needPassword('Kode pemulihan baru', 'Kode lama tidak bisa dipakai lagi untuk membuka aplikasi di HP ini.', 'Buat kode'); if (!pass) return; const code = V.newRecoveryCode(); await V.setSecret('kode', code, { kind: 'sandi', secret: pass }); sheet('Simpan kode ini', (close) => [h('p.lead', null, 'Kode ini hanya ditampilkan sekali. Tulis di kertas atau simpan di luar HP ini.'), codeBox(code), h('div.row', null, h('button.btn', { type: 'button', onclick: () => close() }, 'Sudah saya simpan'))]);
}
async function wipeFlow() {
  if (!(await needPassword('Hapus semua data', 'Semua data di HP ini dihapus permanen. Backup terakhir dibuat dulu ke folder Download.', 'Hapus semua', true))) return; const { file } = await makeBackup('json'); download(file, 'terakhir_' + file.name); try { await V.wipe(); } catch { return toast('Gagal menghapus', true); } S = null; U = fresh(); localStorage.removeItem(TRY); location.hash = ''; gateStart();
}
/* ---------- impor sistem lama ---------- */
async function legacyFlow() {
  const f = await pickFile(); touch(); if (!f || !S) return; let leg; try { leg = C.readLegacy(await f.text()); } catch (e) { return toast(e.message, true); }
  const plan = C.planLegacy(leg, S, ix); const total = plan.fresh.length + plan.ot.length + plan.people.length + plan.shifts.length + plan.closures.length; if (!total) return toast('Semua isi file ini sudah ada di aplikasi');
  const ask2 = plan.people.filter((p) => !p.active);
  sheet('Impor data sistem lama', (close) => {
    const line = (t, n) => h('div.ck', null, h('span', null, t), h('b', null, n));
    return form((b) => busy(b, 'Mengimpor…', async () => { if (await commit((s) => { C.applyLegacy(s, plan, C.today()); }, `${plan.fresh.length} absen berhasil diimpor`)) { close(); go('beranda'); } }),
      h('p.lead', null, 'Belum ada yang disimpan. Periksa dulu, lalu ketuk Impor.'), h('div.ckl', null, line('Absen baru', plan.fresh.length), plan.same > 0 && line('Absen sudah ada, dilewati', plan.same), line('Lembur', plan.ot.length), line('Pegawai', plan.people.length), line('Shift', plan.shifts.length), plan.closures.length > 0 && line('Tanggal libur', plan.closures.length)),
      leg.bad.length > 0 && h('div.note', null, icon('warn'), h('div', null, `${leg.bad.length} data rusak atau ganda dilewati`, h('small', null, leg.bad.slice(0, 5).join(', ')))), plan.odd.length > 0 && h('div.note', null, icon('warn'), h('div', null, `${plan.odd.length} absen jamnya tidak cocok dengan shift`, h('small', null, `${[...new Set(plan.odd.map((a) => C.fmt(a.date)))].slice(0, 4).join(', ')}. Diimpor apa adanya, lalu ditandai di Beranda.`))),
      ask2.length > 0 && [h('h3', { css: { margin: '18px 0 4px' } }, 'Tidak punya absen belakangan ini'), h('p.lead', null, 'Pilih keadaan mereka sekarang. Selain Pakai jam, izin dan bolos berhenti dihitung setelah absen terakhir. Bisa diubah nanti.'), ask2.map((p) => h('div.field', null, h('label', { htmlFor: 'lg' + p.id }, p.name, ' ', h('small', null, p.n ? `${p.orphan ? 'namanya sudah terhapus, ' : ''}${p.n} absen, ${C.fmt(p.first)} – ${C.fmt(p.last)}` : 'tanpa absen')), select([['off', 'Tidak dicatat'], ['stop', 'Berhenti'], ['bebas', 'Jam bebas, dicatat mulai hari ini'], ['jam', 'Pakai jam, tetap dihitung']], p.choice, { id: 'lg' + p.id, onchange: (e) => { p.choice = e.target.value; } })))], h('div.row', null, submit('Impor sekarang')));
  });
}

/* ---------- mulai ---------- */
if (window.top !== window.self) root.textContent = 'Aplikasi ini tidak bisa dibuka di dalam halaman lain.';
else V.exists().then(async (x) => { if (!x) return gateStart(); const r = await V.resume().catch((e) => { console.error(e); return null; }); if (!r) return gateLogin(); until = r.until; enter(r.state, false); }).catch((e) => { console.error(e); gate('Tidak bisa dibuka', 'Penyimpanan browser tidak tersedia. Buka lewat Chrome biasa, bukan mode penyamaran.'); });
if ('serviceWorker' in navigator) {
  let asked = false; navigator.serviceWorker.register('sw.js').then((r) => { const tell = (w) => { if (w && navigator.serviceWorker.controller) toast('Versi baru tersedia', false, { label: 'Perbarui', fn: () => { asked = true; w.postMessage('aktifkan'); } }); }; tell(r.waiting); r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed') tell(w); }); }); }).catch((e) => console.error(e));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
}
