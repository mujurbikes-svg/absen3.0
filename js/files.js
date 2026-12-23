// Pembuat file Excel (.xlsx) dan PDF tanpa pustaka luar.
const te = new TextEncoder();
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (u) => { let c = ~0; for (const b of u) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(files) {
  const out = []; const dir = []; let off = 0;
  const head = (sig, n) => { const v = new DataView(new ArrayBuffer(n)); v.setUint32(0, sig, true); return v; };
  for (const [name, text] of files) {
    const nm = te.encode(name); const body = te.encode(text); const c = crc(body);
    const l = head(0x04034b50, 30); l.setUint16(4, 20, true); l.setUint16(6, 0x800, true); l.setUint16(12, 0x5c21, true); l.setUint32(14, c, true); l.setUint32(18, body.length, true); l.setUint32(22, body.length, true); l.setUint16(26, nm.length, true);
    const d = head(0x02014b50, 46); d.setUint16(4, 20, true); d.setUint16(6, 20, true); d.setUint16(8, 0x800, true); d.setUint16(14, 0x5c21, true); d.setUint32(16, c, true); d.setUint32(20, body.length, true); d.setUint32(24, body.length, true); d.setUint16(28, nm.length, true); d.setUint32(42, off, true);
    out.push(l, nm, body); dir.push(d, nm); off += 30 + nm.length + body.length;
  }
  const size = dir.reduce((s, x) => s + x.byteLength, 0);
  const e = head(0x06054b50, 22); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...out, ...dir, e], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const x = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const col = (i) => (i >= 26 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
/** sheets: [{name, title, head:[..], rows:[[..]], widths:[..]}] */
export function xlsx(sheets) {
  const NS = 'http://schemas.openxmlformats.org'; const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const cell = (v, r, c, s) => (v === '' || v == null ? '' : typeof v === 'number' ? `<c r="${col(c)}${r}" s="${s}"><v>${v}</v></c>` : `<c r="${col(c)}${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`);
  const sheet = (s) => {
    const rows = [`<row r="1">${cell(s.title, 1, 0, 2)}</row>`, `<row r="3">${s.head.map((h, i) => cell(h, 3, i, 1)).join('')}</row>`, ...s.rows.map((r, j) => `<row r="${j + 4}">${r.map((v, i) => cell(v, j + 4, i, 0)).join('')}</row>`)];
    return `${H}<worksheet xmlns="${NS}/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData>${s.rows.length ? `<autoFilter ref="A3:${col(s.head.length - 1)}${s.rows.length + 3}"/>` : ''}</worksheet>`;
  };
  const CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml'; const RT = `${NS}/officeDocument/2006/relationships`;
  return zip([
    ['[Content_Types].xml', `${H}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CT}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${H}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${RT}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${H}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${RT}"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="${NS}/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${RT}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId99" Type="${RT}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${H}<styleSheet xmlns="${NS}/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2B3A80"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf fontId="0" fillId="0" borderId="0"/><xf fontId="1" fillId="2" borderId="0" applyFont="1" applyFill="1"/><xf fontId="2" fillId="0" borderId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheet(s)]),
  ]);
}

/** PDF tabel A4. tables: [{title, head, rows, widths(proporsi), num:[indeks kolom angka]}] */
export function pdf(title, subtitle, tables, notes = []) {
  const W = 842; const Ht = 595; const M = 36; const pages = []; let ops; let y;
  const win = (s) => [...String(s)].map((c) => { const n = c.charCodeAt(0); if (c === '–' || c === '—') return '-'; if (n < 32 || n > 255 || (n > 126 && n < 160)) return '?'; return '\\()'.includes(c) ? '\\' + c : n > 126 ? '\\' + n.toString(8).padStart(3, '0') : c; }).join('');
  const wd = (s, z) => [...String(s)].reduce((t, c) => t + (/[0-9]/.test(c) ? 0.556 : /[ijl.,:;'|I ]/.test(c) ? 0.27 : /[mwMW]/.test(c) ? 0.86 : /[A-Z]/.test(c) ? 0.69 : 0.54), 0) * z;
  const text = (s, tx, ty, z, bold, c = '0.08 0.13 0.12') => ops.push(`BT /${bold ? 'F2' : 'F1'} ${z} Tf ${c} rg ${tx.toFixed(1)} ${ty.toFixed(1)} Td (${win(s)}) Tj ET`);
  const page = () => { ops = []; pages.push(ops); y = Ht - M; };
  const wrapText = (s, w, z) => { const lines = []; let l = ''; for (const p of String(s).split(' ')) { if (l && wd(l + ' ' + p, z) > w) { lines.push(l); l = p; } else l = l ? l + ' ' + p : p; } lines.push(l); return lines; };
  page(); text(title, M, y - 14, 17, true); text(subtitle, M, y - 31, 10, false, '0.35 0.4 0.39'); y -= 50;
  for (const t of tables) {
    const sum = t.widths.reduce((a, b) => a + b, 0); const w = t.widths.map((v) => v / sum * (W - 2 * M));
    const headRow = () => { ops.push(`0.169 0.227 0.502 rg ${M} ${y - 20} ${W - 2 * M} 20 re f`); let cx = M; t.head.forEach((h, i) => { text(h, t.num.includes(i) ? cx + w[i] - 6 - wd(h, 9) * 1.05 : cx + 6, y - 13.5, 9, true, '1 1 1'); cx += w[i]; }); y -= 20; };
    if (y < 120) page();
    if (t.title) { text(t.title, M, y - 12, 12, true); y -= 20; }
    headRow();
    for (const r of t.rows) {
      const cells = r.map((v, i) => (t.num.includes(i) ? [String(v)] : wrapText(v ?? '', w[i] - 12, 9))); const h = Math.max(...cells.map((c) => c.length)) * 11 + 7;
      if (y - h < M + 14) { page(); headRow(); }
      let cx = M; cells.forEach((ls, i) => { ls.forEach((l, j) => text(l, t.num.includes(i) ? cx + w[i] - 6 - wd(l, 9) : cx + 6, y - 12 - j * 11, 9)); cx += w[i]; });
      y -= h; ops.push(`0.85 0.88 0.87 RG 0.5 w ${M} ${y.toFixed(1)} m ${W - M} ${y.toFixed(1)} l S`);
    }
    y -= 18;
  }
  for (const n of notes) for (const l of wrapText(n, W - 2 * M, 9)) { if (y < M + 26) page(); text(l, M, y - 6, 9, false, '0.35 0.4 0.39'); y -= 13; }
  pages.forEach((p, i) => { ops = p; text(`Halaman ${i + 1} dari ${pages.length}`, W - M - 72, 22, 8, false, '0.45 0.5 0.49'); });
  const obj = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
  pages.forEach((p, i) => { const s = p.join('\n'); obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${Ht}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`); });
  let out = '%PDF-1.4\n'; const pos = []; obj.forEach((o, i) => { pos.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xr = out.length; out += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${pos.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`;
  return new Blob([out], { type: 'application/pdf' });
}
