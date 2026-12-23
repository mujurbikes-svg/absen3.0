// Aturan hitung & pengolahan data. Tidak menyentuh layar maupun penyimpanan.
export const TOLERANSI = 5;
export const ALASAN = ['Sakit', 'Darurat', 'Lainnya'];
export const MODE = { jam: 'Pakai jam', bebas: 'Jam bebas', off: 'Tidak dicatat', stop: 'Berhenti' };

export const uid = () => crypto.randomUUID();
export const clone = (x) => structuredClone(x);
const pad = (n) => String(n).padStart(2, '0');

/* ---------- tanggal: selalu teks YYYY-MM-DD menurut jam HP ---------- */
export function today(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
const toUTC = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
export const addDays = (s, n) => { const d = toUTC(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const weekday = (s) => toUTC(s).getUTCDay();
export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m: 1-12
export function* range(from, to) { for (let d = from; d <= to; d = addDays(d, 1)) yield d; }
export function isDate(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(toUTC(s)) && toUTC(s).toISOString().slice(0, 10) === s; }
export function isTime(s) { return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s); }
export const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const namaHari = (s) => HARI[weekday(s)];
export const namaBulan = (ym) => `${BULAN[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
export function fmt(s, style = 'pendek') {
  const [y, m, d] = s.split('-').map(Number);
  if (style === 'panjang') return `${HARI[weekday(s)]}, ${d} ${BULAN[m - 1]} ${y}`;
  if (style === 'hari') return `${HARI[weekday(s)].slice(0, 3)}, ${d} ${BULAN[m - 1].slice(0, 3)}`;
  return `${d} ${BULAN[m - 1].slice(0, 3)} ${y}`;
}
export function fmtMenit(n) { return n < 60 ? `${n} mnt` : `${Math.floor(n / 60)} jam${n % 60 ? ` ${n % 60} mnt` : ''}`; }

/** Tanggal gajian di bulan tertentu; tgl 31 jatuh di hari terakhir bila bulannya lebih pendek. */
export function paydayIn(payday, ym) {
  const [y, m] = ym.split('-').map(Number);
  return `${ym}-${pad(Math.min(payday, daysInMonth(y, m)))}`;
}
const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const t = y * 12 + m - 1 + n; return `${Math.floor(t / 12)}-${pad(t % 12 + 1)}`; };
export { shiftMonth };
/** Periode gaji: back 0 = yang ditutup pada gajian terakhir, 1 = sebelumnya, dst., -1 = yang sedang berjalan. */
export function payPeriod(payday, now, back = 0) {
  let ym = now.slice(0, 7);
  if (paydayIn(payday, ym) > now) ym = shiftMonth(ym, -1);
  ym = shiftMonth(ym, -back);
  return { from: paydayIn(payday, shiftMonth(ym, -1)), to: addDays(paydayIn(payday, ym), -1) };
}

/* ---------- data ---------- */
export const emptyState = () => ({ v: 1, employees: [], shifts: [], closures: [], attendance: [], overtime: [], freeSaved: [], imports: [], settings: { lockMin: 5, theme: 'auto' }, lastBackup: null, createdAt: new Date().toISOString() });

export function buildIndex(st) {
  const ix = { emp: new Map(), shift: new Map(), att: new Map(), byDate: new Map(), jamDone: new Set(), free: new Set(st.freeSaved), closed: new Map(), ot: new Map(), merged: new Map() };
  st.employees.forEach((e) => { ix.emp.set(e.id, e); (e.mergedIds || []).forEach((id) => ix.merged.set(id, e.id)); });
  st.shifts.forEach((s) => ix.shift.set(s.id, s));
  st.closures.forEach((c) => ix.closed.set(c.date, c));
  st.attendance.forEach((a) => {
    ix.att.set(a.emp + '|' + a.date, a);
    if (!ix.byDate.has(a.date)) ix.byDate.set(a.date, []);
    ix.byDate.get(a.date).push(a);
    if (a.time) ix.jamDone.add(a.date);
  });
  st.overtime.forEach((o) => ix.ot.set(o.emp + '|' + o.date, o));
  return ix;
}

export function modeAt(emp, date) {
  const p = emp.periods.find((q) => q.from <= date && (!q.to || q.to >= date));
  return p ? p.mode : null;
}
export function currentMode(emp) {
  const p = emp.periods.find((q) => !q.to);
  return p ? p.mode : emp.status === 'stop' ? 'stop' : 'off';
}
/** Ganti jenis absen mulai tanggal tertentu tanpa mengubah hitungan sebelum tanggal itu. */
export function setMode(emp, mode, date) {
  const kept = emp.periods.filter((p) => p.from < date).map((p) => ({ ...p, to: !p.to || p.to >= date ? addDays(date, -1) : p.to }));
  if (mode === 'jam' || mode === 'bebas') {
    const last = kept.at(-1);
    if (last && last.mode === mode && last.to === addDays(date, -1)) last.to = null;
    else kept.push({ from: date, to: null, mode });
    emp.status = 'aktif';
  } else emp.status = mode;
  emp.periods = kept;
}

export function shiftStart(shift, date) {
  const o = (shift.overrides || []).find((x) => x.from <= date && x.to >= date);
  return o ? o.start : shift.start;
}
export function lateMinutes(time, start) { const d = mins(time) - mins(start); return d > TOLERANSI ? d : 0; }
/** Jam datang yang janggal untuk shift-nya: kemungkinan salah pilih shift. */
export function oddTime(time, start) { const d = mins(time) - mins(start); return d <= -240 || d >= 150; }

export const effectiveLate = (a, ix) => (ix.closed.has(a.date) ? 0 : a.late || 0);
/** Apakah absen tanggal ini sudah diinput untuk kelompok pegawai tersebut. */
export const isDone = (mode, date, ix) => (mode === 'bebas' ? ix.free.has(date) : ix.jamDone.has(date));

export function dayStatus(emp, date, ix, now) {
  const a = ix.att.get(emp.id + '|' + date);
  const closed = ix.closed.has(date);
  if (a) return { k: 'hadir', a, late: effectiveLate(a, ix), closed };
  if (date > now) return { k: 'nanti' };
  const mode = modeAt(emp, date);
  if (!mode) return { k: 'luar' };
  if (closed) return { k: 'tutup' };
  if (date === now) return { k: 'hariini' };
  if (!isDone(mode, date, ix)) return { k: 'kosong' };
  const w = weekday(date);
  return { k: w === 0 || w === 6 ? 'bolos' : 'izin' };
}

export function report(emp, from, to, ix, now) {
  const r = { emp, from, to, hadir: 0, tutup: 0, izin: [], bolos: [], telat: [], menit: 0, pulang: [], lembur: [], kosong: [], days: [], counted: false };
  for (const d of range(from, to)) {
    if (ix.ot.has(emp.id + '|' + d)) r.lembur.push(d);
    const s = dayStatus(emp, d, ix, now);
    r.days.push({ date: d, ...s });
    if (s.k !== 'luar' && s.k !== 'nanti') r.counted = true;
    if (s.k === 'hadir') {
      r.hadir++;
      if (s.late > 0) { r.telat.push({ date: d, menit: s.late, time: s.a.time }); r.menit += s.late; }
      if (s.a.early) r.pulang.push({ date: d, ...s.a.early });
    } else if (s.k === 'tutup') { r.hadir++; r.tutup++; }
    else if (s.k === 'izin' || s.k === 'bolos' || s.k === 'kosong') r[s.k].push(d);
  }
  return r;
}

export function missingDates(st, ix, now, back = 14) {
  const out = [];
  for (const d of range(addDays(now, -back), addDays(now, -1))) {
    if (ix.closed.has(d)) continue;
    const need = new Set(st.employees.map((e) => modeAt(e, d)).filter(Boolean));
    const miss = [...need].filter((m) => !isDone(m, d, ix));
    if (miss.length) out.push({ date: d, jam: miss.includes('jam'), bebas: miss.includes('bebas') });
  }
  return out;
}

/* ---------- mengubah absen ---------- */
export function putAttendance(st, rec) {
  const i = st.attendance.findIndex((a) => a.emp === rec.emp && a.date === rec.date);
  if (i >= 0) st.attendance[i] = { ...rec, id: st.attendance[i].id };
  else st.attendance.push({ id: uid(), ...rec });
}
export function setOvertime(st, emp, date, on) {
  const has = st.overtime.some((o) => o.emp === emp && o.date === date);
  if (on && !has) st.overtime.push({ id: uid(), emp, date });
  if (!on && has) st.overtime = st.overtime.filter((o) => !(o.emp === emp && o.date === date));
}
/** Simpan daftar centang jam bebas untuk satu tanggal. */
export function saveFreeList(st, date, presentIds) {
  const on = new Set(presentIds);
  for (const e of st.employees) {
    if (modeAt(e, date) !== 'bebas') continue;
    const i = st.attendance.findIndex((a) => a.emp === e.id && a.date === date);
    if (on.has(e.id) && i < 0) st.attendance.push({ id: uid(), emp: e.id, date, shift: null, time: null, late: 0, early: null });
    if (!on.has(e.id) && i >= 0) { st.attendance.splice(i, 1); setOvertime(st, e.id, date, false); }
  }
  if (!st.freeSaved.includes(date)) st.freeSaved.push(date);
}

/* ---------- tempel daftar ---------- */
const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();
function distance(a, b) {
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1]));
    p = c;
  }
  return p[b.length];
}
/** Cari pegawai dari nama yang tertulis: nama asli dulu, lalu nama lain (alias). */
export const findByName = (name, emps) => { const n = norm(name); return emps.find((e) => norm(e.name) === n) || emps.find((e) => (e.aliases || []).some((a) => norm(a) === n)) || null; };
/** Gabungkan pegawai `from` ke `to` (orang yang sama tercatat dua kali). Bila satu tanggal ada di keduanya, catatan `to` yang dipakai. */
export function mergeEmployees(st, toId, fromId, now) {
  const to = st.employees.find((e) => e.id === toId); const from = st.employees.find((e) => e.id === fromId);
  const openMode = (e) => e.periods.find((p) => !p.to)?.mode; const open = openMode(to) || openMode(from); const last = (e) => e.periods.reduce((m, p) => ((p.to || '9') > m ? p.to || '9' : m), '');
  const all = [...to.periods, ...from.periods]; const start = all.reduce((m, p) => (p.from < m ? p.from : m), now); const end = all.reduce((m, p) => { const x = p.to && p.to > p.from ? p.to : p.from; return x > m ? x : m; }, now); const runs = [];
  for (const d of range(start, end)) { const m = modeAt(to, d) || modeAt(from, d); const r = runs.at(-1); if (!m) continue; if (r && r.mode === m && addDays(r.to, 1) === d) r.to = d; else runs.push({ from: d, to: d, mode: m }); }
  if (open && runs.length) runs.at(-1).to = null;
  to.status = open ? 'aktif' : last(from) > last(to) ? from.status : to.status; to.periods = runs; to.payday ??= from.payday;
  to.aliases = [...new Map([...(to.aliases || []), from.name, ...(from.aliases || [])].filter((a) => norm(a) !== norm(to.name)).map((a) => [norm(a), a])).values()];
  to.mergedIds = [...(to.mergedIds || []), from.id, ...(from.mergedIds || [])];
  for (const k of ['attendance', 'overtime']) { const has = new Set(st[k].filter((x) => x.emp === toId).map((x) => x.date)); st[k] = st[k].filter((x) => x.emp !== fromId || !has.has(x.date)); st[k].forEach((x) => { if (x.emp === fromId) x.emp = toId; }); }
  st.employees = st.employees.filter((e) => e.id !== fromId);
}
export function suggestName(name, emps) {
  const n = norm(name); let best = null; let bd = Infinity;
  for (const e of emps) { const d = Math.min(...[e.name, ...(e.aliases || [])].map((x) => distance(n, norm(x)))); if (d < bd) { bd = d; best = e; } }
  return best && bd <= Math.max(1, Math.floor(n.length / 3)) ? best : null;
}
function parseTime(s) {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(s); if (!m) return null;
  const t = `${pad(+m[1])}:${m[2]}`; return isTime(t) ? t : null;
}
export function parseLine(line) {
  const clean = line.replace(/^\s*(\d+\s*[.)]|[-•*])\s*/, '').trim();
  let parts = clean.split(/[,;\t]/).map((s) => s.trim()).filter(Boolean);
  if (parts.length < 2) {
    const m = /^(.+?)\s+(?:-\s*)?(\d{1,2}[:.]\d{2}|lembur|masuk|hadir|pulang)(?=\s|$)(.*)$/i.exec(clean);
    if (!m) return { error: 'Format belum dikenali' };
    parts = [m[1], m[2].toLowerCase() === 'pulang' ? m[2] + m[3] : m[2], m[2].toLowerCase() === 'pulang' ? '' : m[3].trim()].filter(Boolean);
  }
  const out = { name: parts[0], time: null, present: false, overtime: false, early: null };
  for (const tok of parts.slice(1)) {
    const t = tok.toLowerCase();
    if (t === 'lembur') out.overtime = true;
    else if (t === 'masuk' || t === 'hadir') out.present = true;
    else if (/^pulang\b/.test(t)) {
      let rest = tok.slice(6).replace(/^\s*(awal|cepat)\b/i, '').trim();
      const m = /(\d{1,2}[:.]\d{2})/.exec(rest); let at = null;
      if (m) { at = parseTime(m[1]); if (!at) return { ...out, error: `Jam pulang "${m[1]}" tidak valid` }; rest = rest.replace(m[1], '').replace(/\bjam\b/i, '').replace(/\s+/g, ' ').trim(); }
      const reason = /sakit/i.test(rest) ? 'Sakit' : /darurat|emergency/i.test(rest) ? 'Darurat' : 'Lainnya';
      out.early = { reason, time: at, note: /^(sakit|darurat|emergency|)$/i.test(rest) ? '' : rest };
    } else if (/^\d/.test(t)) {
      const x = parseTime(t); if (!x) return { ...out, error: `Jam "${tok}" tidak valid` };
      if (out.time) return { ...out, error: 'Ada dua jam masuk di satu baris' };
      out.time = x;
    } else return { ...out, error: `"${tok}" tidak dikenali` };
  }
  return out;
}
/** Periksa teks tempelan. alias: {namaNormal: idPegawai} hasil pilihan pengguna. */
export function checkPaste(text, { date, shiftId, dup, alias = {} }, st, ix) {
  const shift = ix.shift.get(shiftId); const seen = new Set(); const rows = [];
  text.split('\n').forEach((raw, i) => {
    if (!raw.trim()) return;
    const p = parseLine(raw); const row = { n: i + 1, raw: raw.trim(), ...p, emp: null, warn: [], state: 'ok' };
    rows.push(row);
    const err = (m) => { row.state = 'error'; row.error = m; };
    if (p.error) return err(p.error);
    row.key = norm(p.name);
    row.emp = findByName(p.name, st.employees) || ix.emp.get(alias[row.key]) || null; row.picked = !!row.emp && !findByName(p.name, st.employees);
    if (!row.emp) { row.unknown = true; row.suggest = suggestName(p.name, st.employees.filter((e) => modeAt(e, date))); return err(`Nama "${p.name}" tidak ada`); }
    const mode = modeAt(row.emp, date);
    if (!mode) return err(`${row.emp.name} tidak aktif pada tanggal ini`);
    const exist = ix.att.get(row.emp.id + '|' + date);
    if (seen.has(row.emp.id)) return err(`${row.emp.name} muncul dua kali`);
    seen.add(row.emp.id);
    row.mode = mode; row.exist = exist;
    const arrives = p.time || p.present;
    if (!arrives) {
      if (p.early && !exist) return err('Belum ada absen masuk untuk ditandai pulang awal');
      if (p.overtime && !exist) row.warn.push('Lembur tanpa absen masuk');
      if (p.overtime && !p.early && ix.ot.has(row.emp.id + '|' + date)) { row.state = 'skip'; row.warn = ['Lembur sudah tercatat']; }
      return;
    }
    if (mode === 'jam') {
      if (!p.time) return err('Pegawai ini perlu jam masuk');
      if (!shift) return err('Pilih shift dulu');
      const start = shiftStart(shift, date);
      row.late = ix.closed.has(date) ? 0 : lateMinutes(p.time, start);
      if (oddTime(p.time, start)) row.warn.push(`Jam jauh dari ${shift.name} (${start}), cek shift-nya`);
    } else if (p.time) row.warn.push('Jam bebas: jamnya tidak disimpan');
    if (exist) {
      if (dup === 'skip') { row.state = 'skip'; row.warn = ['Sudah absen, dilewati']; } else row.warn.push('Menggantikan absen yang sudah ada');
    }
  });
  return rows;
}
export function applyPaste(st, rows, { date, shiftId }) {
  const shift = st.shifts.find((s) => s.id === shiftId); let n = 0;
  for (const r of rows) {
    if (r.state !== 'ok') continue;
    n++;
    if (r.time || r.present) {
      const jam = r.mode === 'jam';
      putAttendance(st, { emp: r.emp.id, date, shift: jam ? shiftId : null, time: jam ? r.time : null, late: jam ? lateMinutes(r.time, shiftStart(shift, date)) : 0, early: r.early });
    } else if (r.early) st.attendance.find((a) => a.emp === r.emp.id && a.date === date).early = r.early;
    if (r.overtime) setOvertime(st, r.emp.id, date, true);
  }
  return n;
}

/* ---------- data dari sistem lama ---------- */
export function readLegacy(text) {
  let d; try { d = JSON.parse(text); } catch { throw new Error('File ini bukan backup yang bisa dibaca.'); }
  if (!d || typeof d !== 'object' || !['pegawai', 'shift', 'libur', 'absen', 'lembur'].every((k) => Array.isArray(d[k]))) throw new Error('File ini bukan backup dari sistem absensi lama.');
  const str = (x, n = 80) => (typeof x === 'string' || typeof x === 'number' ? String(x).slice(0, n) : '');
  const bad = []; const keep = (arr, label, f) => arr.flatMap((x, i) => { const y = x && f(x); if (!y) { bad.push(`${label} ke-${i + 1}`); return []; } return [y]; });
  const seen = new Set();
  return {
    pegawai: keep(d.pegawai, 'Pegawai', (p) => str(p.id) && str(p.nama).trim() && { id: str(p.id), name: str(p.nama).trim(), payday: +p.tanggalGajian >= 1 && +p.tanggalGajian <= 31 ? Math.floor(+p.tanggalGajian) : null }),
    shift: keep(d.shift, 'Shift', (s) => str(s.id) && isTime(s.jam) && { id: str(s.id), name: str(s.nama).trim() || 'Shift', start: s.jam }),
    libur: keep(d.libur, 'Libur', (l) => isDate(l) && l),
    absen: keep(d.absen, 'Absen', (a) => {
      if (!str(a.pegawaiId) || !isDate(a.tanggal) || !isTime(a.jam)) return null;
      const k = a.pegawaiId + '|' + a.tanggal; if (seen.has(k)) return null; seen.add(k);
      return { emp: str(a.pegawaiId), date: a.tanggal, shift: str(a.shiftId), time: a.jam, late: Number.isFinite(+a.keterlambatan) && +a.keterlambatan > 0 ? Math.round(+a.keterlambatan) : 0 };
    }),
    lembur: keep(d.lembur, 'Lembur', (l) => str(l.pegawaiId) && isDate(l.tanggal) && { emp: str(l.pegawaiId), date: l.tanggal }),
    bad,
  };
}
/** Ringkasan sebelum impor: apa yang baru, apa yang janggal, siapa yang perlu dipilih statusnya. */
export function planLegacy(leg0, st, ix) {
  const mapId = (id) => ix.merged.get(id) || id; const once = (arr) => { const seen = new Set(); return arr.map((x) => (mapId(x.emp) === x.emp ? x : { ...x, emp: mapId(x.emp) })).filter((x) => { const k = x.emp + '|' + x.date; if (seen.has(k)) return false; seen.add(k); return true; }); };
  const leg = { ...leg0, pegawai: leg0.pegawai.filter((p) => !ix.merged.has(p.id)), absen: once(leg0.absen), lembur: once(leg0.lembur) };
  const span = new Map();
  leg.absen.forEach((a) => { const s = span.get(a.emp) || { first: a.date, last: a.date, n: 0 }; s.first = a.date < s.first ? a.date : s.first; s.last = a.date > s.last ? a.date : s.last; s.n++; span.set(a.emp, s); });
  leg.lembur.forEach((l) => { if (!span.has(l.emp)) span.set(l.emp, { first: l.date, last: l.date, n: 0 }); });
  const max = leg.absen.reduce((m, a) => (a.date > m ? a.date : m), '');
  const known = new Set(leg.pegawai.map((p) => p.id));
  const orphans = [...span.keys()].filter((id) => !known.has(id) && !ix.emp.has(id)).sort((a, b) => span.get(a).last.localeCompare(span.get(b).last) || a.localeCompare(b));
  const used = st.employees.filter((e) => /^Pegawai Lama \d+$/.test(e.name)).map((e) => +e.name.split(' ')[2]); let n = Math.max(0, ...used);
  const people = [
    ...leg.pegawai.filter((p) => !ix.emp.has(p.id)).map((p) => {
      const s = span.get(p.id); const active = !s || s.last >= addDays(max, -6);
      const clash = st.employees.some((e) => norm(e.name) === norm(p.name));
      return { ...p, name: clash ? `${p.name} (lama)` : p.name, ...s, active, choice: active ? 'jam' : 'off' };
    }),
    ...orphans.map((id) => ({ id, name: `Pegawai Lama ${++n}`, payday: null, ...span.get(id), active: false, orphan: true, choice: 'stop' })),
  ];
  const shiftById = new Map(leg.shift.map((s) => [s.id, s]));
  const fresh = leg.absen.filter((a) => !ix.att.has(a.emp + '|' + a.date));
  const odd = fresh.filter((a) => { const s = shiftById.get(a.shift); return s && mins(a.time) - mins(s.start) <= -240; });
  return {
    people, fresh, odd, max,
    same: leg.absen.length - fresh.length,
    ot: leg.lembur.filter((l) => !ix.ot.has(l.emp + '|' + l.date)),
    shifts: leg.shift.filter((s) => !ix.shift.has(s.id)),
    lostShift: [...new Set(leg.absen.map((a) => a.shift))].filter((id) => !shiftById.has(id) && !ix.shift.has(id)),
    closures: leg.libur.filter((d) => !ix.closed.has(d)),
  };
}
export function applyLegacy(st, plan, now) {
  const imp = uid(); const odd = new Set(plan.odd);
  plan.shifts.forEach((s) => st.shifts.push({ ...s, active: true, overrides: [], imp }));
  plan.lostShift.forEach((id, i) => st.shifts.push({ id, name: `Shift Lama ${i + 1}`, start: '00:00', active: false, overrides: [], imp }));
  plan.people.forEach((p) => {
    const e = { id: p.id, name: p.name, payday: p.payday, status: 'aktif', periods: [{ from: p.first || now, to: null, mode: 'jam' }], imp };
    if (p.choice !== 'jam' && p.last) {
      setMode(e, p.choice === 'bebas' ? 'off' : p.choice, addDays(p.last, 1));
      if (p.choice === 'bebas') setMode(e, 'bebas', now > p.last ? now : addDays(p.last, 1));
    } else if (p.choice !== 'jam') setMode(e, p.choice, now);
    st.employees.push(e);
  });
  plan.closures.forEach((date) => st.closures.push({ date, note: '', imp }));
  plan.fresh.forEach((a) => st.attendance.push({ id: uid(), ...a, early: null, imp, ...(odd.has(a) ? { check: true } : {}) }));
  plan.ot.forEach((o) => st.overtime.push({ id: uid(), ...o, imp }));
  st.imports.push({ id: imp, at: new Date().toISOString(), n: plan.fresh.length, ot: plan.ot.length, people: plan.people.length });
  return imp;
}
export function undoLegacy(st, imp) {
  for (const k of ['attendance', 'overtime', 'closures']) st[k] = st[k].filter((x) => x.imp !== imp);
  const usedE = new Set([...st.attendance, ...st.overtime].map((a) => a.emp)); const usedS = new Set(st.attendance.map((a) => a.shift));
  st.employees = st.employees.filter((e) => e.imp !== imp || usedE.has(e.id));
  st.shifts = st.shifts.filter((s) => s.imp !== imp || usedS.has(s.id));
  st.imports = st.imports.filter((i) => i.id !== imp);
}
/** Pemeriksaan bentuk data hasil pemulihan backup. */
export function validState(s) {
  return !!s && s.v === 1 && ['employees', 'shifts', 'closures', 'attendance', 'overtime', 'freeSaved', 'imports'].every((k) => Array.isArray(s[k])) && !!s.settings
    && s.employees.every((e) => e.id && typeof e.name === 'string' && Array.isArray(e.periods)) && s.attendance.every((a) => a.emp && isDate(a.date) && (a.time === null || isTime(a.time)));
}
