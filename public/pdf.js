/* Generazione PDF su carta intestata (jsPDF, caricato solo quando serve). Testo vettoriale selezionabile. */
(function () {
'use strict';
const AC = window.AC;
let jsPromise = null;
function loadJsPDF() {
  if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
  if (!jsPromise) jsPromise = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'vendor/jspdf.umd.min.js';
    s.onload = () => window.jspdf && window.jspdf.jsPDF ? res(window.jspdf.jsPDF) : rej(new Error('libreria PDF non valida'));
    s.onerror = () => { jsPromise = null; rej(new Error('libreria PDF non raggiungibile (sei offline?)')); };
    document.head.appendChild(s);
  });
  return jsPromise;
}
function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      cv.getContext('2d').drawImage(img, 0, 0);
      res({ data: cv.toDataURL('image/png'), w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = () => rej(new Error('logo non caricabile'));
    img.src = src;
  });
}
// caratteri non rappresentabili nei font standard del PDF (Windows-1252) -> sostituiti
const T = s => String(s == null ? '' : s)
  .replace(/[\u2010\u2011\u2212]/g, '-').replace(/\u2192/g, '->').replace(/\u2265/g, '>=').replace(/\u2264/g, '<=')
  .replace(/[\u2000-\u200B\u202F\u00A0]/g, ' ').replace(/[\u200C-\u200F\uFE0F]/g, '')
  .replace(/[^\x09\x0A\x20-\x7E\u00A1-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/g, '?');
const INK = [20, 23, 28], MUTED = [91, 100, 112], LINE = [227, 230, 234], ACCENT = [217, 38, 28];
const BAND_COL = { molto: [21, 115, 71], buona: [47, 143, 91], sviluppo: [217, 138, 0], bassa: [198, 45, 34], nd: [154, 163, 173] };
const OUT = { ok: { bg: [231, 245, 236], fg: [21, 115, 71] }, warn: { bg: [255, 244, 224], fg: [163, 90, 0] }, bad: { bg: [253, 236, 234], fg: [180, 35, 24] } };
const slug = s => AC.norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'centro';

async function build(a) {
  const JsPDF = await loadJsPDF();
  const m = AC.reportModel(a), c = m.c, L = AC.S().letterhead, dark = L.stile === 'scuro';
  const src = AC.logoSrc();
  let logo = null; if (src) { try { logo = await loadImage(src); } catch (e) { logo = null; } }
  const doc = new JsPDF({ unit: 'mm', format: 'a4', compress: true });
  const W = 210, H = 297, ML = 18, MR = 18, CW = W - ML - MR;
  const PT = 0.3528; // mm per punto
  // ---- piè di pagina: calcolo altezza
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
  const footLines = L.footer.trim() ? doc.splitTextToSize(T(L.footer.trim()), CW).slice(0, 5) : [];
  const footH = (footLines.length ? footLines.length * 3.1 + 2 : 0) + (L.pagine ? 4 : 0);
  const BOT = H - 10 - footH - (footH ? 4 : 0);
  let y = 0, page = 1;
  const setF = (fam, style, size, col) => { doc.setFont(fam, style); doc.setFontSize(size); doc.setTextColor(...(col || INK)); };
  const lh = (size, k = 1.38) => size * PT * k;

  function logoBox(maxW, maxH) {
    const r = logo.w / logo.h; let w = maxW, h = w / r; if (h > maxH) { h = maxH; w = h * r; } return { w, h };
  }
  function drawHeader(first) {
    if (first) {
      const hh = logo ? Math.min(L.logo === 'verticale' ? 24 : 17, 24) : 10;
      const top = dark ? 0 : 12;
      if (dark) { doc.setFillColor(17, 17, 17); doc.rect(0, 0, W, hh + 16, 'F'); doc.setFillColor(...ACCENT); doc.rect(0, hh + 16, W, 1.2, 'F'); }
      if (logo) {
        const b = logoBox(L.logo === 'verticale' ? 40 : 62, hh), ly = dark ? 8 : 12;
        if (dark && L.logo === 'custom') { doc.setFillColor(255, 255, 255); doc.roundedRect(ML - 2, ly - 2, b.w + 4, b.h + 4, 1.5, 1.5, 'F'); }
        doc.addImage(logo.data, 'PNG', ML, ly, b.w, b.h);
      }
      setF('helvetica', 'bold', 7.5, dark ? [225, 225, 225] : MUTED);
      doc.text(['AUDIT CENTRO COWORKING PARTNER', 'USO INTERNO'], W - MR, (dark ? 10 : 14), { align: 'right', lineHeightFactor: 1.5 });
      if (!dark) { doc.setDrawColor(...INK); doc.setLineWidth(0.7); doc.line(ML, 12 + hh + 4, W - MR, 12 + hh + 4); }
      y = (dark ? hh + 16 : 12 + hh + 4) + 9;
    } else {
      if (logo) { const b = logoBox(30, 8); if (dark) { doc.setFillColor(17, 17, 17); doc.rect(ML - 2, 8, b.w + 4, b.h + 4, 'F'); } doc.addImage(logo.data, 'PNG', ML, 10, b.w, b.h); }
      setF('helvetica', 'normal', 7.5, MUTED);
      doc.text(T((a.center.name || 'Audit') + ' · ' + AC.fmtDate(a.date)), W - MR, 14, { align: 'right' });
      doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.line(ML, 21, W - MR, 21);
      y = 28;
    }
  }
  function newPage() {
    const f = doc.getFont(), sz = doc.getFontSize(), col = doc.getTextColor();
    doc.addPage(); page++; drawHeader(false);
    doc.setFont(f.fontName, f.fontStyle); doc.setFontSize(sz); doc.setTextColor(col);
  }
  const ensure = h => { if (y + h > BOT) newPage(); };

  function para(txt, o = {}) {
    const size = o.size || 9.5, x = o.x == null ? ML : o.x, w = o.w || CW, line = lh(size, o.k || 1.4);
    setF(o.fam || 'helvetica', o.style || 'normal', size, o.color);
    const ls = doc.splitTextToSize(T(txt), w);
    ls.forEach(l => { ensure(line); doc.text(l, x, y + size * PT * 0.8, { align: o.align || 'left', maxWidth: w }); y += line; });
    y += o.after == null ? 1.5 : o.after;
  }
  function h3(title) {
    ensure(32); y += 3;
    setF('times', 'bold', 13, INK); doc.text(T(title), ML, y + 4); y += 6.5;
    doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.line(ML, y, W - MR, y); y += 3;
  }
  function bulletRich(bold, rest, o = {}) {
    const size = o.size || 9, x0 = ML + 5, full = CW - 5, line = lh(size, 1.38);
    ensure(line * 2);
    setF('helvetica', 'bold', size);
    const bw = bold ? doc.getTextWidth(T(bold)) + 1.4 : 0;
    doc.setFillColor(...INK); doc.circle(ML + 2, y + size * PT * 0.5, 0.5, 'F');
    if (bw > full * 0.65) {
      doc.text(doc.splitTextToSize(T(bold), full).map((l, i, arr) => { return l; }), x0, y + size * PT * 0.8, { lineHeightFactor: 1.38 });
      const n = doc.splitTextToSize(T(bold), full).length; y += n * line;
      setF('helvetica', 'normal', size);
      doc.splitTextToSize(T(rest), full).forEach(l => { ensure(line); doc.text(l, x0, y + size * PT * 0.8); y += line; });
    } else {
      doc.text(T(bold), x0, y + size * PT * 0.8);
      setF('helvetica', 'normal', size);
      const first = doc.splitTextToSize(T(rest), full - bw)[0] || '';
      doc.text(first, x0 + bw, y + size * PT * 0.8); y += line;
      const remain = T(rest).slice(first.length).trim();
      if (remain) doc.splitTextToSize(remain, full).forEach(l => { ensure(line); doc.text(l, x0, y + size * PT * 0.8); y += line; });
    }
    y += 0.8;
  }

  // =================== PAGINA 1
  drawHeader(true);
  // titolo centro
  setF('times', 'bold', 21, INK);
  const nameLines = doc.splitTextToSize(T(a.center.name || 'Centro senza nome'), CW - 46);
  nameLines.forEach((l, i) => doc.text(l, ML, y + 6 + i * 8.5));
  const rx = W - MR; setF('helvetica', 'normal', 8.5, INK);
  const right = [AC.fmtDate(a.date), 'Valutatore: ' + (a.evaluator || '-')].concat(a.center.referent ? ['Referente: ' + a.center.referent] : []);
  doc.text(right.map(T), rx, y + 3.5, { align: 'right', lineHeightFactor: 1.5 });
  y += 6 + nameLines.length * 8.5 - 2;
  const sub = [a.center.address, a.center.web].filter(Boolean).join(' · ');
  if (sub) { para(sub, { size: 9, color: MUTED, after: 1 }); }
  y += 3;

  // hero
  const band = c.lvl ? c.lvl.key : 'nd', bc = BAND_COL[band];
  ensure(36);
  setF('times', 'bold', 44, bc); doc.text(T(AC.pctTxt(c.pct)), ML, y + 14);
  const hx = ML + 50;
  setF('times', 'bold', 15, INK); doc.text(T(c.lvl ? c.lvl.label : 'Nessun voto inserito'), hx, y + 5);
  const oc = OUT[c.outcome];
  setF('helvetica', 'bold', 8.5, oc.fg);
  const pill = doc.splitTextToSize(T(c.outcomeText), W - MR - hx - 6);
  const ph = pill.length * lh(8.5, 1.35) + 3.2;
  doc.setFillColor(...oc.bg); doc.roundedRect(hx, y + 8, W - MR - hx, ph, 2, 2, 'F');
  pill.forEach((l, i) => doc.text(l, hx + 3, y + 8 + 2.4 + 8.5 * PT * 0.8 + i * lh(8.5, 1.35)));
  let hy = y + 8 + ph + 2;
  let meta = c.answered + ' voci su ' + c.total + ' compilate' + (c.na ? ' (' + c.na + ' N.A.)' : '');
  if (!m.trend) meta += ' · primo audit di questo centro';
  else if (m.trend.delta != null) meta += ' · rispetto al ' + AC.fmtDate(m.trend.date) + ' (' + AC.pctTxt(m.trend.pct) + '): ' + (m.trend.delta > 0 ? '+' : '') + m.trend.delta + ' punti';
  setF('helvetica', 'normal', 8.5, MUTED); doc.text(doc.splitTextToSize(T(meta), W - MR - hx), hx, hy + 3);
  hy += doc.splitTextToSize(T(meta), W - MR - hx).length * lh(8.5, 1.35) + 1;
  if (c.answered < c.total) { setF('helvetica', 'normal', 8.5, OUT.warn.fg); doc.text(T('Percentuale calcolata solo sulle voci compilate: valutazione non definitiva.'), hx, hy + 3); hy += 5; }
  y = Math.max(y + 18, hy) + 2;

  if (a.story.trim()) { h3('Racconto della visita'); para(a.story, { size: 9.5 }); }
  if (m.warns.length || m.hasNoteWarn) {
    h3('Da verificare prima di decidere');
    m.warns.forEach(w => bulletRich('', w.text));
    if (m.hasNoteWarn) bulletRich('', 'Alcune voci a 0 o N.A. non hanno una motivazione negli appunti.');
  }

  h3('Punteggio per area');
  AC.AREAS.forEach((ar, i) => {
    const x = c.areas[i], l = AC.band(x.pct), col = BAND_COL[l ? l.key : 'nd'];
    ensure(7);
    setF('helvetica', 'normal', 9, INK); doc.text(T(ar.name), ML, y + 3.4);
    const bx = ML + 64, bw = CW - 64 - 14;
    doc.setFillColor(236, 238, 240); doc.roundedRect(bx, y + 0.8, bw, 3.2, 1.6, 1.6, 'F');
    if (x.pct != null && x.pct > 0) { doc.setFillColor(...col); doc.roundedRect(bx, y + 0.8, Math.max(2, bw * x.pct), 3.2, 1.6, 1.6, 'F'); }
    setF('helvetica', 'bold', 9, INK); doc.text(T(AC.pctTxt(x.pct)), W - MR, y + 3.4, { align: 'right' });
    y += 6.6;
  });

  h3('Requisiti obbligatori');
  if (!c.reqs.length) para('Nessun requisito configurato', { color: MUTED });
  c.reqs.forEach(r => {
    const lab = r.v === 'si' ? 'Sì' : r.v === 'no' ? 'NO' : 'Non verificato';
    const col = r.v === 'si' ? OUT.ok : r.v === 'no' ? OUT.bad : { bg: [238, 240, 242], fg: [68, 76, 87] };
    setF('helvetica', 'normal', 9, INK);
    const ls = doc.splitTextToSize(T(r.text + (r.note ? ' - ' + r.note : '')), CW - 29), hgt = Math.max(5.2, ls.length * lh(9, 1.35));
    ensure(hgt + 1.5);
    doc.setFillColor(...col.bg); doc.roundedRect(ML, y, 25, 5, 2.5, 2.5, 'F');
    setF('helvetica', 'bold', 7.5, col.fg); doc.text(T(lab), ML + 12.5, y + 3.4, { align: 'center' });
    setF('helvetica', 'normal', 9, INK); ls.forEach((l, i) => doc.text(l, ML + 29, y + 3.5 + i * lh(9, 1.35)));
    y += hgt + 1.6;
  });

  if (m.prio.length) {
    h3('Priorità di intervento');
    const n0 = m.crit01.filter(x => a.scores[x.id] === 0).length, n1 = m.crit01.length - n0;
    para(n0 + ' voci a 0 e ' + n1 + ' voci a 1. Le prime da affrontare:', { size: 8.5, color: MUTED });
    m.prio.slice(0, 5).forEach((x, i) => bulletRich(x.title + ' (voto ' + a.scores[x.id] + '):', AC.tip(x)));
  }

  h3('Consigli per settore');
  m.areaAdvice.forEach(g => {
    ensure(22);
    setF('helvetica', 'bold', 10, INK);
    const head = g.name + ' - ' + AC.pctTxt(g.pct);
    doc.text(T(head), ML, y + 3.6); const hw = doc.getTextWidth(T(head));
    setF('helvetica', 'normal', 9, MUTED); doc.text(T('(' + g.band.label + ')'), ML + hw + 2, y + 3.6);
    y += 5.6;
    para(g.text, { size: 9, after: 1 });
    g.items.forEach(k => bulletRich(k.crit.title + ' (voto ' + k.score + '):', k.tip, { size: 8.8 }));
    g.notes.forEach(k => {
      setF('helvetica', 'italic', 8.5, INK);
      const ls = doc.splitTextToSize(T('Appunti ' + k.crit.id + ': ' + k.note), CW - 6), hh = ls.length * lh(8.5, 1.35) + 1.6;
      ensure(hh + 1); doc.setFillColor(246, 247, 248); doc.rect(ML, y, CW, hh, 'F'); doc.setFillColor(201, 206, 212); doc.rect(ML, y, 0.8, hh, 'F');
      ls.forEach((l, i) => doc.text(l, ML + 3, y + 0.8 + 8.5 * PT * 0.8 + i * lh(8.5, 1.35))); y += hh + 1.4;
    });
    y += 2.5;
  });

  h3('Punti di forza');
  if (!m.strengths.length) para('Nessuna voce con voto 3.', { color: MUTED });
  else {
    const colW = CW / 2 - 2; setF('helvetica', 'normal', 8.8, INK);
    const blocks = m.strengths.map(x => doc.splitTextToSize(T(x.title), colW - 4));
    const half = Math.ceil(blocks.length / 2);
    const colH = arr => arr.reduce((s, b) => s + b.length * lh(8.8, 1.3) + 0.9, 0);
    ensure(Math.min(colH(blocks.slice(0, half)), 60));
    let yy = [y, y];
    blocks.forEach((b, i) => {
      const col = i < half ? 0 : 1; const hgt = b.length * lh(8.8, 1.3) + 0.9;
      if (col === 0 && yy[0] + hgt > BOT) { /* continua sulla pagina dopo */ newPage(); yy = [y, y]; }
      doc.setFillColor(...INK); doc.circle(ML + col * (colW + 4) + 1.5, yy[col] + 1.6, 0.45, 'F');
      b.forEach((l, k) => doc.text(l, ML + col * (colW + 4) + 4, yy[col] + 2.4 + k * lh(8.8, 1.3)));
      yy[col] += hgt;
    });
    y = Math.max(yy[0], yy[1]) + 1;
  }

  h3('Dettaglio delle voci');
  const cx = [ML, ML + 15, ML + 100, ML + 112];
  AC.CRIT.forEach(x => {
    const v = a.scores[x.id], vt = v === undefined || v === null ? '-' : v === 'na' ? 'N.A.' : String(v);
    const lvl = v === undefined || v === null ? 'non compilata' : v === 'na' ? 'Non applicabile' : x.levels[v];
    setF('helvetica', 'normal', 8.3, INK);
    const tl = doc.splitTextToSize(T(x.title), 82), note = (a.notes[x.id] || '').trim();
    const nl = note ? doc.splitTextToSize(T('Appunti: ' + note), 82) : [];
    const ll = doc.splitTextToSize(T(lvl), CW - 112);
    const hgt = Math.max(tl.length * lh(8.3, 1.3) + nl.length * lh(7.3, 1.3), ll.length * lh(8.3, 1.3)) + 1.8;
    ensure(hgt);
    setF('helvetica', 'normal', 7.8, MUTED); doc.text(x.id, cx[0], y + 3);
    setF('helvetica', 'normal', 8.3, INK); tl.forEach((l, i) => doc.text(l, cx[1], y + 3 + i * lh(8.3, 1.3)));
    if (nl.length) { setF('helvetica', 'italic', 7.3, MUTED); nl.forEach((l, i) => doc.text(l, cx[1], y + 3 + tl.length * lh(8.3, 1.3) + i * lh(7.3, 1.3))); }
    setF('helvetica', 'bold', 8.8, INK); doc.text(vt, cx[2] + 4, y + 3, { align: 'center' });
    setF('helvetica', 'normal', 8.3, INK); ll.forEach((l, i) => doc.text(l, cx[3], y + 3 + i * lh(8.3, 1.3)));
    y += hgt; doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.line(ML, y - 0.6, W - MR, y - 0.6);
  });

  y += 4; para(m.footnote + ' Generato il ' + AC.fmtDateTime(m.generated) + '.', { size: 7.3, color: MUTED });

  // =================== piè di pagina su ogni pagina
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    const fy = H - 10 - footH;
    if (footH) { doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.line(ML, fy - 1.5, W - MR, fy - 1.5); }
    let ty = fy + 1.5;
    if (footLines.length) { setF('helvetica', 'normal', 7.5, [68, 76, 87]); footLines.forEach((l, i) => doc.text(T(l), W / 2, ty + i * 3.1 + 1.6, { align: 'center' })); ty += footLines.length * 3.1 + 2; }
    if (L.pagine) { setF('helvetica', 'normal', 7.5, MUTED); doc.text('Uso interno · pagina ' + p + ' di ' + total, W - MR, ty + 2.4, { align: 'right' }); }
  }
  doc.setProperties({ title: 'Audit ' + T(a.center.name) + ' ' + a.date, subject: 'Audit centro coworking partner', creator: 'Audit Coworking Partner' });
  return doc;
}
async function download(a, nameOverride) {
  const doc = await build(a);
  const name = 'Audit_' + slug(nameOverride || a.center.name) + '_' + (a.date || AC.todayISO()) + '.pdf';
  doc.save(name);
  return name;
}
AC.pdf = { build, download };
})();
