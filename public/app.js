/* Audit Coworking Partner — bozza statica. Nessun backend: i dati stanno in localStorage. */
(function () {
'use strict';
const D = window.AUDIT_DATA;
const CRIT = D.criteria, AREAS = D.areas;
const LS_KEY = 'auditCoworking.v1';
const APP_VERSION = 1;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const fmtDate = iso => { if (!iso) return '—'; const d = new Date(iso + 'T12:00:00'); return isNaN(d) ? iso : d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', ''); };
const fmtTime = ts => new Date(ts).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const fmtDateTime = ts => new Date(ts).toLocaleString('it-IT', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const pctTxt = p => p == null ? '—' : Math.round(p * 100) + '%';
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const cid = n => 'CR-' + String(n).padStart(3, '0');
const critById = Object.fromEntries(CRIT.map(c => [c.id, c]));

/* ------------------------------------------------------------------ store */
function defaultSettings() {
  return {
    evaluator: 'Giulia',
    thresholds: { ...D.thresholds },
    requisiti: D.requisiti.map((t, i) => ({ id: 'RQ-' + String(i + 1).padStart(3, '0'), text: t })),
    nextReq: D.requisiti.length + 1,
    adviceOv: {}, tipOv: {}
  };
}
let store = { version: APP_VERSION, settings: defaultSettings(), audits: [], lastBackup: null };
let storageOK = true;
function load() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && Array.isArray(s.audits)) {
        store = { version: APP_VERSION, settings: Object.assign(defaultSettings(), s.settings || {}), audits: s.audits, lastBackup: s.lastBackup || null };
        store.settings.thresholds = Object.assign({ ...D.thresholds }, store.settings.thresholds);
      }
    }
  } catch (e) { storageOK = false; }
}
let saveTimer = null;
function setStatus(t) { const el = $('#saveStatus'); if (el) el.textContent = t; }
function saveNow() {
  clearTimeout(saveTimer); saveTimer = null;
  try { localStorage.setItem(LS_KEY, JSON.stringify(store)); setStatus('Salvato alle ' + fmtTime(Date.now()) + ' · solo su questo dispositivo'); }
  catch (e) { storageOK = false; setStatus('⚠ Impossibile salvare nel browser (navigazione privata o memoria piena): esporta un backup'); }
}
function scheduleSave() { setStatus('Salvataggio…'); clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 350); }
window.addEventListener('beforeunload', () => { if (saveTimer) saveNow(); });

/* ------------------------------------------------------------------ settings helpers */
const S = () => store.settings;
function advice(areaIdx, band) { const k = areaIdx + '.' + band; return S().adviceOv[k] != null ? S().adviceOv[k] : AREAS[areaIdx].advice[band]; }
function tip(c) { return S().tipOv[c.id] != null ? S().tipOv[c.id] : c.tip; }
const BANDS = [
  { key: 'bassa', idx: 0, label: 'Potenzialità bassa', short: 'Bassa', desc: 'Potenzialità bassa – non idoneo allo stato attuale', cls: 'bassa' },
  { key: 'sviluppo', idx: 1, label: 'Potenzialità da sviluppare', short: 'Da sviluppare', desc: 'Potenzialità da sviluppare – servono interventi mirati per valorizzarlo', cls: 'sviluppo' },
  { key: 'buona', idx: 2, label: 'Buona potenzialità', short: 'Buona', desc: 'Buona potenzialità – idoneo, con margini di miglioramento', cls: 'buona' },
  { key: 'molto', idx: 3, label: 'Potenzialità molto elevata', short: 'Molto elevata', desc: 'Potenzialità molto elevata – centro pronto per la rete', cls: 'molto' }
];
function band(p) {
  if (p == null) return null;
  const t = S().thresholds;
  const r = Math.round(p * 1000) / 1000;
  if (r >= t.molto / 100) return BANDS[3];
  if (r >= t.buona / 100) return BANDS[2];
  if (r >= t.sviluppo / 100) return BANDS[1];
  return BANDS[0];
}

/* ------------------------------------------------------------------ audit model */
function newAuditObj(from) {
  return {
    id: uid(), createdAt: Date.now(), updatedAt: Date.now(),
    center: { name: from ? from.name : '', address: from ? from.address : '', web: from ? from.web : '', referent: from ? from.referent : '' },
    date: todayISO(), evaluator: S().evaluator || '', story: '',
    req: {}, scores: {}, notes: {}, dismissed: []
  };
}
const centerKey = a => norm(a.center.name).replace(/\s+/g, ' ').trim();
function reqState(a, id) { const r = a.req[id]; return r ? r.v || null : null; }

function compute(a) {
  let sum = 0, cnt = 0, answered = 0, na = 0;
  const areas = AREAS.map(() => ({ sum: 0, cnt: 0, answered: 0, total: 0 }));
  for (const c of CRIT) {
    const v = a.scores[c.id], ar = areas[c.area]; ar.total++;
    if (v === undefined || v === null) continue;
    answered++; ar.answered++;
    if (v === 'na') { na++; continue; }
    sum += v; cnt += 1; ar.sum += v; ar.cnt += 1;
  }
  const pct = cnt ? sum / (cnt * 3) : null;
  areas.forEach(x => { x.pct = x.cnt ? x.sum / (x.cnt * 3) : null; });
  const reqs = S().requisiti.map(r => ({ id: r.id, text: r.text, v: reqState(a, r.id), note: (a.req[r.id] && a.req[r.id].note) || '' }));
  const nNo = reqs.filter(r => r.v === 'no').length, nSi = reqs.filter(r => r.v === 'si').length;
  const nNv = reqs.length - nNo - nSi;
  const lvl = band(pct);
  let outcome, outcomeText;
  if (nNo > 0) { outcome = 'bad'; outcomeText = 'Non idoneo: ' + (nNo > 1 ? 'mancano ' + nNo + ' requisiti obbligatori' : 'manca un requisito obbligatorio'); }
  else if (answered < CRIT.length || nNv > 0 || pct == null) {
    outcome = 'warn';
    const parts = [];
    if (nNv > 0) parts.push(nNv + (nNv > 1 ? ' requisiti non verificati' : ' requisito non verificato'));
    if (answered < CRIT.length) parts.push((CRIT.length - answered) + (CRIT.length - answered > 1 ? ' voci da compilare' : ' voce da compilare'));
    outcomeText = 'Esito provvisorio – da completare: ' + parts.join(' e ');
  }
  else if (lvl.idx === 0) { outcome = 'bad'; outcomeText = 'Non idoneo allo stato attuale: punteggio sotto la soglia del ' + S().thresholds.sviluppo + '%'; }
  else if (lvl.idx === 1) { outcome = 'warn'; outcomeText = 'Idoneo con interventi mirati: requisiti rispettati, potenzialità da sviluppare'; }
  else { outcome = 'ok'; outcomeText = 'Idoneo: tutti i requisiti obbligatori rispettati'; }
  const hasNo = nNo > 0;
  return { sum, cnt, answered, na, total: CRIT.length, pct, areas, reqs, nNo, nSi, nNv, lvl, outcome, outcomeText, hasNo };
}

/* ------------------------------------------------------------------ consistency engine */
const GENERIC_NEG = ['manca', 'mancan', 'assent', 'non funzion', "non c'e", 'non ci sono', 'non presente', 'non presenti', 'non e presente', 'non adegua', 'non sufficient', 'rott', 'guast', 'sporc', 'rumor', 'problem', 'carent', 'insufficien', 'inadegua', 'cade ', 'cadut', 'lent', 'instabil', 'danneggiat', 'vecchi', 'scomod', 'difett', 'critic', 'malfunzion', 'disconness', 'umid', 'muffa', 'scadut', 'da rifare', 'da sistemare', 'non a norma', 'insoddisf'];
const POS = ['ottim', 'perfett', 'impeccabil', 'eccellent', 'curatissim', 'bellissim', 'spettacolar', 'moderno', 'moderna', 'completissim'];
const SPEC = {
  'CR-001': ['sporc', 'disordin', 'polvere'],
  'CR-002': ['crepe', 'infiltraz', 'scrostat', 'macchi', 'muffa'],
  'CR-004': ['freddo', 'caldo', 'afa', 'umid', 'buio', 'poca luce', 'viziata', 'non climatizz', 'senza climatizz'],
  'CR-009': ['senza serratur', 'senza chiav', 'non si chiude', 'non chiude'],
  'CR-012': ['rumor', 'chiasso', 'sente tutto', 'sentono tutto'],
  'CR-019': ['cade ', 'cadeva', 'cadono', 'disconness', 'debole', 'instabil', 'lento', 'lenta'],
  'CR-022': ['non presidiat', 'solo su appuntamento', 'chiuso'],
  'CR-026': ['senza parcheggi', 'no parcheggio', 'parcheggio difficile', 'difficile da raggiung', 'lontan'],
  'CR-027': ['gradin', 'scalin', 'senza rampa', 'senza ascensore', 'non accessibil', 'inaccessibil', 'barrier', 'strett'],
  'CR-028': ['non a norma', 'scadut', 'ostruit', 'bloccat', 'chius', 'senza estintor', 'senza uscit', 'non segnalat']
};
const DEPS = { 'CR-006': ['CR-007', 'CR-008', 'CR-009'], 'CR-010': ['CR-011', 'CR-012', 'CR-013'], 'CR-014': ['CR-015', 'CR-016', 'CR-017'] };
const REQ_MAP = [
  { re: /wi-?fi|connession/i, crit: 'CR-019', name: 'Wi-Fi' },
  { re: /antincendio|emergenza|vie di fuga/i, crit: 'CR-028', name: 'antincendio' },
  { re: /igienic|bagn/i, crit: 'CR-027', name: 'servizi igienici' },
  { re: /sala riunion/i, crit: 'CR-014', name: 'sala riunioni' },
  { re: /referente/i, crit: 'CR-029', name: 'referente' }
];
const NEGATION = /(?:nessun[a-z]*|niente|nulla|zero|senza|privo di|assenza di|no)\s+(?:[a-z']+\s+)?$/;
const stemRe = stems => new RegExp('(?<![a-z])(?:' + stems.map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')[a-z]*', 'g');
const GEN_RE = stemRe(GENERIC_NEG), POS_RE = stemRe(POS);
const SPEC_RE = Object.fromEntries(Object.entries(SPEC).map(([k, v]) => [k, stemRe(v)]));
function findMatches(text, re) {
  const n = norm(text), out = []; re.lastIndex = 0; let m;
  while ((m = re.exec(n))) {
    const before = n.slice(Math.max(0, m.index - 22), m.index);
    // "senza ..." è già una negazione: lo scartiamo solo se lo stem non lo contiene
    if (!/^senza/.test(m[0]) && NEGATION.test(before)) { if (m[0] === '') re.lastIndex++; continue; }
    const same = n.length === String(text).length;
    let excerpt = m[0];
    if (same) {
      const t = String(text);
      if (t.length <= 110) excerpt = t.trim();
      else {
        let a = Math.max(0, m.index - 45), b = Math.min(t.length, m.index + m[0].length + 45);
        if (a > 0) { const sp = t.indexOf(' ', a); if (sp > -1 && sp < m.index) a = sp + 1; }
        if (b < t.length) { const sp = t.lastIndexOf(' ', b); if (sp > m.index + m[0].length) b = sp; }
        excerpt = (a > 0 ? '…' : '') + t.slice(a, b).trim() + (b < t.length ? '…' : '');
      }
    }
    out.push({ stem: m[0].trim(), excerpt });
    if (m[0] === '') re.lastIndex++;
  }
  return out;
}

function warnings(a) {
  const W = [];
  const sc = id => a.scores[id];
  const isNum = v => typeof v === 'number';
  const cname = id => '«' + critById[id].title.replace(/:.*/, '') + '»';
  for (const c of CRIT) {
    const v = sc(c.id), note = (a.notes[c.id] || '').trim();
    // 1. note / racconto vs voto
    if (isNum(v) && v >= 2) {
      const found = [];
      if (note) {
        const hits = v >= 3 ? findMatches(note, GEN_RE) : [];
        if (SPEC_RE[c.id]) hits.push(...findMatches(note, SPEC_RE[c.id]));
        if (hits.length) found.push({ src: 'negli appunti', ex: hits[0].excerpt, stems: hits.map(h => h.stem) });
      }
      if (SPEC_RE[c.id] && a.story) {
        const hits = findMatches(a.story, SPEC_RE[c.id]);
        if (hits.length) found.push({ src: 'nel racconto della visita', ex: hits[0].excerpt, stems: hits.map(h => h.stem) });
      }
      if (found.length) {
        const key = 'txt:' + c.id + ':' + found.flatMap(f => f.stems).filter((x, i, arr) => arr.indexOf(x) === i).sort().join('|');
        W.push({ key, crit: c.id, kind: 'w', type: 'testo', title: 'Voto alto ma segnali negativi',
          text: c.id + ' ha voto ' + v + ', ma ' + found.map(f => f.src + ' compare «' + f.ex + '»').join(' e ') + '. Il voto è davvero giusto?' });
      }
    }
    if (isNum(v) && v <= 1 && note) {
      const pos = findMatches(note, POS_RE), neg = findMatches(note, GEN_RE);
      if (pos.length && !neg.length && !/\b(ma|pero|tuttavia)\b/.test(norm(note))) {
        W.push({ key: 'pos:' + c.id + ':' + pos.map(p => p.stem).join('|'), crit: c.id, kind: 'i', type: 'testo', title: 'Voto basso ma appunti positivi',
          text: c.id + ' ha voto ' + v + ', ma negli appunti compare «' + pos[0].excerpt + '». Controlla il voto o specifica cosa non va.' });
      }
    }
    // 5. note mancanti
    if ((v === 0 || v === 'na') && !note) {
      W.push({ key: 'nota:' + c.id, crit: c.id, kind: 'i', type: 'nota', title: 'Manca la motivazione',
        text: v === 0 ? 'Voto 0 senza appunti: annota cosa manca o cosa hai visto.' : 'Voce non applicabile (N.A.): annota il motivo, così il report resta attendibile.' });
    }
  }
  // 3. dipendenze presenza → qualità
  for (const [p, deps] of Object.entries(DEPS)) {
    if (sc(p) === 0) {
      const bad = deps.filter(d => isNum(sc(d)) && sc(d) >= 1);
      if (bad.length) W.push({ key: 'dep:' + p + ':' + bad.map(d => d + '=' + sc(d)).join(','), crit: p, kind: 'w', type: 'dipendenza', title: 'Voti in contraddizione',
        text: cname(p) + ' è a 0 (assente), ma ' + bad.map(d => d + ' ' + cname(d) + ' ha voto ' + sc(d)).join('; ') + '. Se l\'elemento non esiste, usa 0 oppure N.A. sulle voci collegate.' });
    }
  }
  // 4. requisiti vs voci
  for (const r of S().requisiti) {
    const m = REQ_MAP.find(x => x.re.test(r.text)); if (!m) continue;
    const st = reqState(a, r.id), v = sc(m.crit);
    if (st === 'si' && v === 0) W.push({ key: 'req:' + r.id + ':si0', crit: m.crit, kind: 'w', type: 'requisito', title: 'Requisito e voto non coerenti',
      text: 'Requisito «' + r.text + '» segnato Sì, ma ' + m.crit + ' ha voto 0.' });
    if (st === 'no' && isNum(v) && v >= 3) W.push({ key: 'req:' + r.id + ':no3', crit: m.crit, kind: 'w', type: 'requisito', title: 'Requisito e voto non coerenti',
      text: 'Requisito «' + r.text + '» segnato No, ma ' + m.crit + ' ha voto 3.' });
  }
  // 6. voti tutti uguali / troppi N.A.
  const answered = CRIT.filter(c => sc(c.id) !== undefined && sc(c.id) !== null);
  const nums = answered.filter(c => isNum(sc(c.id)));
  if (nums.length >= 12 && nums.every(c => sc(c.id) === sc(nums[0].id)))
    W.push({ key: 'glob:uguali', crit: null, kind: 'i', type: 'globale', title: 'Tutti i voti sono uguali', text: 'Tutte le voci hanno voto ' + sc(nums[0].id) + ': verifica di non aver compilato di fretta.' });
  const naN = answered.filter(c => sc(c.id) === 'na').length;
  if (naN >= 8) W.push({ key: 'glob:na', crit: null, kind: 'w', type: 'globale', title: 'Molte voci non applicabili', text: naN + ' voci su 31 sono N.A.: la percentuale si basa su poche voci ed è poco attendibile.' });
  if (a.date && a.date > todayISO()) W.push({ key: 'glob:data', crit: null, kind: 'i', type: 'globale', title: 'Data nel futuro', text: 'La data dell\'audit è successiva a oggi.' });
  return W;
}
const activeWarnings = a => warnings(a).filter(w => !a.dismissed.includes(w.key));

/* ------------------------------------------------------------------ toasts / dialogs */
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
function dialog(title, body, buttons) {
  return new Promise(res => {
    const d = $('#dlg');
    d.innerHTML = '<h3>' + esc(title) + '</h3><div>' + body + '</div><div class="row">' +
      buttons.map((b, i) => '<button class="btn ' + (b.cls || '') + '" data-i="' + i + '">' + esc(b.label) + '</button>').join('') + '</div>';
    const done = v => { d.close(); res(v); };
    d.onclick = e => { const b = e.target.closest('button[data-i]'); if (b) done(buttons[+b.dataset.i].value); };
    d.oncancel = () => res(null);
    d.showModal();
  });
}
const confirmDlg = (title, text, ok, danger) => dialog(title, '<p>' + esc(text) + '</p>', [{ label: 'Annulla', value: false }, { label: ok, value: true, cls: danger ? 'danger' : 'primary' }]);

/* ------------------------------------------------------------------ router */
let pending = null; // audit nuovo non ancora salvato
let currentAuditId = null;
const app = $('#app');
function route() {
  const h = location.hash.replace(/^#/, '') || '/';
  const parts = h.split('?')[0].split('/').filter(Boolean);
  $$('.nav a').forEach(a => a.classList.remove('on'));
  app.classList.remove('wide');
  window.scrollTo(0, 0);
  if (parts[0] === 'nuovo') {
    const fromId = new URLSearchParams(h.split('?')[1] || '').get('da');
    const src = fromId && findAudit(fromId);
    pending = newAuditObj(src ? src.center : null);
    history.replaceState(null, '', '#/audit/' + pending.id);
    return route();
  }
  if (parts[0] === 'audit') {
    $('[data-nav=audit]').classList.add('on');
    const a = findAudit(parts[1]);
    if (!a) { location.hash = '#/'; return; }
    return viewAudit(a);
  }
  if (parts[0] === 'report') {
    const a = findAudit(parts[1]);
    if (!a) { location.hash = '#/'; return; }
    app.classList.add('wide');
    return viewReport(a);
  }
  if (parts[0] === 'impostazioni') { $('[data-nav=settings]').classList.add('on'); return viewSettings(); }
  $('[data-nav=home]').classList.add('on');
  viewHome();
}
function findAudit(id) { return store.audits.find(a => a.id === id) || (pending && pending.id === id ? pending : null); }
function persist(a) {
  a.updatedAt = Date.now();
  if (pending && a.id === pending.id && !store.audits.includes(a)) { store.audits.push(a); pending = null; }
  scheduleSave();
}
window.addEventListener('hashchange', route);

/* ------------------------------------------------------------------ HOME: classifica */
function rankedCenters() {
  const latest = new Map();
  for (const a of store.audits) {
    const k = centerKey(a) || a.id;
    const cur = latest.get(k);
    if (!cur || a.date > cur.date || (a.date === cur.date && a.updatedAt > cur.updatedAt)) latest.set(k, a);
  }
  const counts = {}; store.audits.forEach(a => { const k = centerKey(a) || a.id; counts[k] = (counts[k] || 0) + 1; });
  const list = [...latest.entries()].map(([k, a]) => ({ a, c: compute(a), n: counts[k] }));
  list.sort((x, y) => (x.c.hasNo - y.c.hasNo) || ((y.c.pct == null ? -1 : y.c.pct) - (x.c.pct == null ? -1 : x.c.pct)) || x.a.center.name.localeCompare(y.a.center.name));
  return list;
}
function outcomeBadge(c) {
  const m = { ok: ['b-ok', 'Idoneo'], warn: [c.answered < c.total || c.nNv > 0 ? 'b-warn' : 'b-warn', c.answered < c.total || c.nNv > 0 ? 'Da completare' : 'Idoneo con interventi'], bad: ['b-bad', 'Non idoneo'] }[c.outcome];
  return '<span class="badge ' + m[0] + '">' + m[1] + '</span>';
}
function viewHome() {
  const showBackup = store.audits.length > 0 && (!store.lastBackup || Date.now() - store.lastBackup > 7 * 864e5);
  app.innerHTML = `
    ${!storageOK ? '<div class="banner"><b>Attenzione:</b> il browser non permette di salvare i dati (navigazione privata?). Esporta spesso un backup JSON.</div>' : ''}
    ${showBackup ? '<div class="banner"><b>Backup consigliato.</b> I dati restano solo su questo dispositivo' + (store.lastBackup ? ' (ultimo backup: ' + fmtDate(new Date(store.lastBackup).toISOString().slice(0, 10)) + ')' : ' e non hai ancora fatto un backup') + '. <button class="btn sm" data-act="export">Esporta backup</button></div>' : ''}
    <div class="head"><div><h1>Classifica dei centri</h1>
      <p class="muted small">Ordinati per percentuale. I centri a cui manca un requisito obbligatorio finiscono in fondo, qualunque sia il punteggio.</p></div>
      <a class="btn primary" href="#/nuovo">+ Nuovo audit</a></div>
    <input type="search" id="q" placeholder="Cerca un centro" aria-label="Cerca un centro" style="max-width:340px">
    <div id="list"></div>`;
  const draw = () => {
    const q = norm($('#q').value), all = rankedCenters();
    const list = all.filter(x => !q || norm(x.a.center.name + ' ' + x.a.center.address).includes(q));
    if (!all.length) { $('#list').innerHTML = '<div class="empty"><p>Nessun audit ancora. Tocca “Nuovo audit” per iniziare il primo sopralluogo.</p><p><button class="btn" data-act="sample">Carica un audit di esempio</button> <span class="small">(Spazio Lavoro Padova, dal report di prova)</span></p></div>'; return; }
    if (!list.length) { $('#list').innerHTML = '<div class="empty">Nessun centro corrisponde alla ricerca.</div>'; return; }
    let pos = 0;
    $('#list').innerHTML = '<div class="row between" style="margin-top:.6rem"><span class="small muted">' + list.length + ' centr' + (list.length === 1 ? 'o' : 'i') + '</span><button class="btn sm ghost" data-act="csv">Esporta classifica (CSV)</button></div>' +
      list.map(({ a, c, n }) => {
        const out = c.hasNo; if (!out) pos++;
        const warn = activeWarnings(a).filter(w => w.kind === 'w').length;
        return `<div class="center-row ${out ? 'out' : ''}">
          <div class="rank">${out ? '–' : pos}</div>
          <div><div class="center-name">${esc(a.center.name || 'Centro senza nome')}</div>
            <div class="small muted">${esc(a.center.address || '')}${a.center.address ? ' · ' : ''}audit del ${fmtDate(a.date)}${a.evaluator ? ' · ' + esc(a.evaluator) : ''}${n > 1 ? ' · ' + n + ' audit' : ''}</div>
            <div class="badges">${outcomeBadge(c)}${c.lvl ? '<span class="badge b-neutral">' + c.lvl.short + '</span>' : ''}
              <span class="badge b-neutral">${c.answered}/${c.total} voci</span>
              ${c.nNv ? '<span class="badge b-info">' + c.nNv + ' requisiti non verificati</span>' : ''}
              ${warn ? '<span class="badge b-warn">⚠ ' + warn + ' da controllare</span>' : ''}</div></div>
          <div class="pct-big">${pctTxt(c.pct)}</div>
          <div class="actions">
            <a class="btn sm" href="#/audit/${a.id}">Apri</a><a class="btn sm" href="#/report/${a.id}">Report</a>
            <a class="btn sm" href="#/nuovo?da=${a.id}">Nuovo audit per questo centro</a>
            <button class="btn sm danger" data-act="del" data-id="${a.id}">Elimina</button></div></div>`;
      }).join('');
  };
  $('#q').addEventListener('input', draw); draw();
}

/* ------------------------------------------------------------------ AUDIT FORM */
function viewAudit(a) {
  currentAuditId = a.id;
  const c = a.center;
  app.innerHTML = `
    <div class="sticky-bar" id="stick">
      <div class="row between"><div class="sum-line" id="sumLine">0/31 voci · –</div>
        <div class="row"><a href="#avvisi" class="btn sm" id="warnJump" data-act="jumpwarn" hidden></a><a class="btn primary" href="#/report/${a.id}" data-act="report">Vedi report</a></div></div>
      <div class="progress" aria-hidden="true"><i id="prog"></i></div></div>

    <h2 class="section-t" style="margin-top:.6rem">Dati del centro</h2>
    <div class="grid4">
      <div><label class="lbl" for="f-name">Centro / ragione sociale</label><input type="text" id="f-name" data-f="center.name" value="${esc(c.name)}" autocomplete="off"></div>
      <div><label class="lbl" for="f-addr">Indirizzo</label><input type="text" id="f-addr" data-f="center.address" value="${esc(c.address)}" autocomplete="street-address"></div>
      <div><label class="lbl" for="f-web">Sito web / social</label><input type="text" id="f-web" data-f="center.web" value="${esc(c.web)}" autocomplete="off"></div>
      <div><label class="lbl" for="f-ref">Referente</label><input type="text" id="f-ref" data-f="center.referent" value="${esc(c.referent)}" autocomplete="off"></div>
    </div>
    <div class="grid4" style="margin-top:.8rem">
      <div><label class="lbl" for="f-date">Data audit</label><input type="date" id="f-date" data-f="date" value="${esc(a.date)}"></div>
      <div><label class="lbl" for="f-eval">Valutatore</label><input type="text" id="f-eval" data-f="evaluator" value="${esc(a.evaluator)}"></div>
    </div>

    <h2 class="section-t">Racconto della visita</h2>
    <p class="muted small">Appena uscita dal centro, racconta a voce com'è andata: impressioni, cliente, cosa ti ha colpito. Il testo finisce nel report. Sul telefono usa il microfono della tastiera per dettare. L'app lo legge anche per segnalarti incoerenze con i voti.</p>
    <textarea id="f-story" data-f="story" rows="5" placeholder="Es. Centro luminoso, la titolare è molto disponibile, il Wi-Fi però cadeva spesso…">${esc(a.story)}</textarea>

    <h2 class="section-t">Requisiti obbligatori</h2>
    <p class="muted small">Se anche uno solo è “No”, il centro non è idoneo. “Non verificato” resta tale finché non lo confermi: l'esito del centro è provvisorio finché non hai risposto a tutti. Puoi modificare l'elenco in Impostazioni.</p>
    <div id="reqs">${S().requisiti.map(r => `
      <div class="req" data-req="${r.id}"><div>${esc(r.text)}</div>
        <div class="seg-group" role="group" aria-label="${esc(r.text)}">
          <button type="button" class="seg si" data-act="req" data-id="${r.id}" data-v="si" aria-pressed="false">Sì</button>
          <button type="button" class="seg no" data-act="req" data-id="${r.id}" data-v="no" aria-pressed="false">No</button>
          <button type="button" class="seg nv" data-act="req" data-id="${r.id}" data-v="" aria-pressed="true">Non verificato</button></div>
        <div class="req-note"><input type="text" data-reqnote="${r.id}" placeholder="Nota sul requisito (facoltativa)" value="${esc((a.req[r.id] && a.req[r.id].note) || '')}"></div>
      </div>`).join('')}</div>
    <div class="status-box warn" id="reqStatus"></div>

    <div class="panel" id="avvisi"><h3>Controllo di coerenza</h3>
      <p class="muted small">L'app confronta voti, appunti, racconto e requisiti e ti segnala ciò che non torna. Sono suggerimenti: se il voto è giusto, premi “Confermo”.</p>
      <div class="warns" id="warnList"></div></div>

    <h2 class="section-t" style="margin-bottom:.2rem">Criteri di valutazione</h2>
    <p class="muted small">Voto da 0 a 3 per ogni voce, oppure N.A. se non pertinente (annota il motivo). Tocca un voto già selezionato per toglierlo.</p>
    ${AREAS.map((ar, ai) => `<details class="area" open data-area="${ai}"><summary><span class="area-title">${esc(ar.name)}</span><span class="area-meta" data-areameta="${ai}"></span></summary>
      ${CRIT.filter(x => x.area === ai).map(x => `
      <div class="crit" id="crit-${x.id}" data-crit="${x.id}">
        <div class="crit-h"><span class="crit-id">${x.id}</span><span class="crit-t">${esc(x.title)}</span></div>
        <div class="crit-full">${esc(x.full)}</div>
        <div class="seg-group" role="group" aria-label="Voto ${x.id}">
          ${[0, 1, 2, 3].map(v => `<button type="button" class="seg" data-act="score" data-id="${x.id}" data-v="${v}" aria-pressed="false">${v}</button>`).join('')}
          <button type="button" class="seg na" data-act="score" data-id="${x.id}" data-v="na" aria-pressed="false" title="Non applicabile">N.A.</button></div>
        <div class="level-now" data-level="${x.id}"></div>
        <details class="levels"><summary>Vedi i 4 livelli</summary><ol start="0">${x.levels.map(l => '<li>' + esc(l) + '</li>').join('')}</ol></details>
        <textarea data-note="${x.id}" rows="2" placeholder="Note / evidenze / interventi">${esc(a.notes[x.id] || '')}</textarea>
        <div class="warns" data-cw="${x.id}"></div>
      </div>`).join('')}</details>`).join('')}
    <div class="bottom-actions"><a class="btn primary" href="#/report/${a.id}">Vedi report</a><a class="btn" href="#/">Torna alla classifica</a></div>`;
  refreshLive(a);
  const stick = $('.topbar').offsetHeight; $('#stick').style.setProperty('--stick', stick + 'px');
  if (!storageOK) setStatus('⚠ Salvataggio nel browser non disponibile: esporta un backup');
  else if (pending && pending.id === a.id) setStatus('Nuovo audit: verrà salvato appena inserisci qualcosa');
}

function renderWarn(w, a) {
  return `<div class="warn ${w.kind}"><span class="ico">${w.kind === 'w' ? '⚠' : 'ℹ'}</span>
    <div class="wt"><b>${esc(w.title)}.</b> ${esc(w.text)}</div>
    <button type="button" data-act="dismiss" data-key="${esc(w.key)}">Confermo</button></div>`;
}
function refreshLive(a) {
  const c = compute(a);
  $('#sumLine').textContent = c.answered + '/' + c.total + ' voci · ' + pctTxt(c.pct) + (c.lvl ? ' · ' + c.lvl.short : '');
  $('#prog').style.width = Math.round(c.answered / c.total * 100) + '%';
  // requisiti
  $$('#reqs .req').forEach(el => {
    const st = reqState(a, el.dataset.req) || '';
    $$('.seg', el).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === st)));
  });
  const rs = $('#reqStatus');
  if (c.nNo) { rs.className = 'status-box bad'; rs.textContent = 'Non idoneo: ' + (c.nNo > 1 ? c.nNo + ' requisiti mancanti' : 'manca un requisito obbligatorio'); }
  else if (c.nNv) { rs.className = 'status-box warn'; rs.textContent = c.nNv + ' di ' + c.reqs.length + ' requisiti ancora “Non verificato”: esito provvisorio'; }
  else { rs.className = 'status-box ok'; rs.textContent = 'Tutti i requisiti obbligatori rispettati'; }
  // voci
  for (const x of CRIT) {
    const v = a.scores[x.id], el = $('#crit-' + x.id);
    $$('[data-act=score]', el).forEach(b => b.setAttribute('aria-pressed', String(String(v) === b.dataset.v)));
    $('[data-level=' + x.id + ']', el).innerHTML = v === undefined || v === null ? '<span class="muted">Non ancora valutata</span>' :
      v === 'na' ? '<b>N.A.</b> – esclusa dal calcolo' : '<b>' + v + '</b> – ' + esc(x.levels[v]);
  }
  AREAS.forEach((ar, i) => { const x = c.areas[i]; $('[data-areameta="' + i + '"]').textContent = x.answered + '/' + x.total + ' · ' + pctTxt(x.pct); });
  // avvisi
  const all = warnings(a), act = all.filter(w => !a.dismissed.includes(w.key)), ign = all.length - act.length;
  const notes = act.filter(w => w.type === 'nota'), main = act.filter(w => w.type !== 'nota');
  let html = main.map(w => renderWarn(w, a).replace('<div class="wt">', '<div class="wt">' + (w.crit ? '<a class="jump" href="#crit-' + w.crit + '" data-act="jump" data-id="' + w.crit + '">' + w.crit + '</a> · ' : ''))).join('');
  if (notes.length) html += '<div class="warn i"><span class="ico">ℹ</span><div class="wt"><b>Motivazioni mancanti.</b> ' + notes.length + ' voci a 0 o N.A. senza appunti: ' + notes.map(w => '<a class="jump" href="#crit-' + w.crit + '" data-act="jump" data-id="' + w.crit + '">' + w.crit + '</a>').join(', ') + '.</div></div>';
  if (!html) html = '<div class="status-box ok" style="margin:0">' + (c.answered ? 'Nessuna incoerenza rilevata.' : 'Compila le voci: qui compariranno gli avvisi di coerenza.') + '</div>';
  if (ign) html += '<div class="small muted">' + ign + ' avvis' + (ign > 1 ? 'i confermati' : 'o confermato') + '. <button type="button" class="btn sm ghost" data-act="restore">Ripristina</button></div>';
  $('#warnList').innerHTML = html;
  const nw = main.length + (notes.length ? 1 : 0);
  const jb = $('#warnJump'); jb.hidden = !nw; jb.textContent = '⚠ ' + nw + ' avvis' + (nw === 1 ? 'o' : 'i');
  $$('[data-cw]').forEach(el => {
    const mine = act.filter(w => w.crit === el.dataset.cw);
    el.innerHTML = mine.map(w => renderWarn(w, a)).join('');
  });
}

/* ------------------------------------------------------------------ events */
document.addEventListener('input', e => {
  const t = e.target, a = currentAuditId && findAudit(currentAuditId);
  if (location.hash.startsWith('#/audit/') && a) {
    if (t.dataset.f) {
      const parts = t.dataset.f.split('.'); let o = a; while (parts.length > 1) o = o[parts.shift()]; o[parts[0]] = t.value;
      persist(a); refreshLive(a);
    } else if (t.dataset.note) {
      const v = t.value; if (v.trim()) a.notes[t.dataset.note] = v; else delete a.notes[t.dataset.note];
      persist(a); refreshLive(a);
    } else if (t.dataset.reqnote) {
      a.req[t.dataset.reqnote] = Object.assign(a.req[t.dataset.reqnote] || {}, { note: t.value }); persist(a);
    }
  }
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act, a = currentAuditId && findAudit(currentAuditId);
  const onAudit = location.hash.startsWith('#/audit/') && a;
  if (act === 'score' && onAudit) {
    const id = b.dataset.id, v = b.dataset.v === 'na' ? 'na' : +b.dataset.v;
    if (a.scores[id] === v) delete a.scores[id]; else a.scores[id] = v;
    persist(a); refreshLive(a);
  } else if (act === 'req' && onAudit) {
    const id = b.dataset.id; a.req[id] = Object.assign(a.req[id] || {}, { v: b.dataset.v || null });
    persist(a); refreshLive(a);
  } else if (act === 'dismiss' && onAudit) {
    if (!a.dismissed.includes(b.dataset.key)) a.dismissed.push(b.dataset.key); persist(a); refreshLive(a);
  } else if (act === 'restore' && onAudit) { a.dismissed = []; persist(a); refreshLive(a); }
  else if (act === 'jump') {
    e.preventDefault(); const el = $('#crit-' + b.dataset.id); if (el) { const d = el.closest('details'); if (d) d.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  } else if (act === 'jumpwarn') { e.preventDefault(); $('#avvisi').scrollIntoView({ behavior: 'smooth' }); }
  else if (act === 'report') { if (pending && pending.id === currentAuditId) { /* audit vuoto non salvato */ } }
  else if (act === 'export') exportJSON();
  else if (act === 'csv') exportCSV();
  else if (act === 'print') window.print();
  else if (act === 'sample') { loadSample(); }
  else if (act === 'del') {
    const x = store.audits.find(z => z.id === b.dataset.id);
    if (x && await confirmDlg('Eliminare questo audit?', '«' + (x.center.name || 'Centro senza nome') + '» del ' + fmtDate(x.date) + ' verrà cancellato da questo dispositivo. Se non hai un backup non si può recuperare.', 'Elimina', true)) {
      store.audits = store.audits.filter(z => z.id !== x.id); saveNow(); viewHome(); toast('Audit eliminato');
    }
  }
});
$('#importFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { await importJSON(JSON.parse(await f.text())); } catch (err) { toast('File non valido: ' + err.message); }
});

/* ------------------------------------------------------------------ backup */
function download(name, text, mime) {
  const url = URL.createObjectURL(new Blob([text], { type: mime })); const l = document.createElement('a');
  l.href = url; l.download = name; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportJSON() {
  store.lastBackup = Date.now(); saveNow();
  const payload = { app: 'audit-coworking-partner', version: APP_VERSION, exportedAt: new Date().toISOString(), settings: store.settings, audits: store.audits };
  download('audit-coworking-backup-' + todayISO() + '.json', JSON.stringify(payload, null, 1), 'application/json');
  toast('Backup scaricato (' + store.audits.length + ' audit)');
  if (location.hash === '#/' || location.hash === '') viewHome();
}
function sanitizeAudit(x) {
  if (!x || typeof x !== 'object' || typeof x.id !== 'string') throw new Error('audit senza id');
  const a = newAuditObj(); a.id = x.id; a.createdAt = +x.createdAt || Date.now(); a.updatedAt = +x.updatedAt || Date.now();
  const c = x.center || {}; a.center = { name: String(c.name || ''), address: String(c.address || ''), web: String(c.web || ''), referent: String(c.referent || '') };
  a.date = String(x.date || todayISO()); a.evaluator = String(x.evaluator || ''); a.story = String(x.story || '');
  for (const [k, v] of Object.entries(x.scores || {})) if (critById[k] && (v === 'na' || (Number.isInteger(v) && v >= 0 && v <= 3))) a.scores[k] = v;
  for (const [k, v] of Object.entries(x.notes || {})) if (critById[k] && typeof v === 'string' && v.trim()) a.notes[k] = v;
  for (const [k, v] of Object.entries(x.req || {})) if (v && typeof v === 'object') a.req[k] = { v: v.v === 'si' || v.v === 'no' ? v.v : null, note: String(v.note || '') };
  a.dismissed = Array.isArray(x.dismissed) ? x.dismissed.map(String) : [];
  return a;
}
async function importJSON(data) {
  if (!data || !Array.isArray(data.audits)) throw new Error('non è un backup di questa app');
  const incoming = data.audits.map(sanitizeAudit);
  const choice = await dialog('Importa backup', '<p>Il file contiene <b>' + incoming.length + '</b> audit' + (data.exportedAt ? ' (esportato il ' + esc(fmtDate(String(data.exportedAt).slice(0, 10))) + ')' : '') + '.</p><p class="small muted">“Unisci” aggiunge gli audit mancanti e aggiorna quelli già presenti se il file è più recente. “Sostituisci” cancella i dati attuali.</p>',
    [{ label: 'Annulla', value: null }, { label: 'Sostituisci tutto', value: 'replace', cls: 'danger' }, { label: 'Unisci', value: 'merge', cls: 'primary' }]);
  if (!choice) return;
  if (choice === 'replace') store.audits = incoming;
  else for (const n of incoming) { const i = store.audits.findIndex(z => z.id === n.id); if (i < 0) store.audits.push(n); else if (n.updatedAt > store.audits[i].updatedAt) store.audits[i] = n; }
  if (data.settings && typeof data.settings === 'object') {
    const ds = data.settings, s = S();
    if (Array.isArray(ds.requisiti) && ds.requisiti.every(r => r && r.id && typeof r.text === 'string')) {
      if (choice === 'replace') { s.requisiti = ds.requisiti.map(r => ({ id: String(r.id), text: r.text })); s.nextReq = +ds.nextReq || s.requisiti.length + 1; }
      else for (const r of ds.requisiti) if (!s.requisiti.some(q => q.id === r.id)) s.requisiti.push({ id: String(r.id), text: r.text });
    }
    if (choice === 'replace') { if (ds.thresholds) Object.assign(s.thresholds, ds.thresholds); if (ds.adviceOv) s.adviceOv = ds.adviceOv; if (ds.tipOv) s.tipOv = ds.tipOv; if (ds.evaluator) s.evaluator = ds.evaluator; }
  }
  saveNow(); toast('Backup importato'); route();
}
function exportCSV() {
  const rows = [['Posizione', 'Centro', 'Indirizzo', 'Referente', 'Data audit', 'Valutatore', 'Percentuale', 'Livello', 'Esito', 'Requisiti No', 'Requisiti non verificati', 'Voci compilate']];
  let pos = 0;
  rankedCenters().forEach(({ a, c }) => { if (!c.hasNo) pos++; rows.push([c.hasNo ? '' : pos, a.center.name, a.center.address, a.center.referent, a.date, a.evaluator, c.pct == null ? '' : Math.round(c.pct * 100), c.lvl ? c.lvl.label : '', c.outcomeText, c.nNo, c.nNv, c.answered + '/' + c.total]); });
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  download('classifica-coworking-' + todayISO() + '.csv', '\ufeff' + rows.map(r => r.map(q).join(';')).join('\r\n'), 'text/csv');
}
function loadSample() {
  const a = newAuditObj(); a.center = { name: 'Spazio Lavoro Padova (esempio)', address: 'Padova', web: '', referent: '' };
  a.date = '2026-12-02'; a.evaluator = 'Giulia'; a.story = 'Centro luminoso, titolare disponibile. Due gradini all\'ingresso senza rampa.';
  [1, 3, 3, 1, 2, 3, 2, 3, 3, 0, 3, 0, 3, 2, 2, 3, 1, 1, 3, 2, 3, 3, 3, 2, 2, 3, 3, 1, 1, 3, 1].forEach((v, i) => a.scores[cid(i + 1)] = v);
  a.notes['CR-003'] = 'Ingresso luminoso e curato'; a.notes['CR-027'] = 'Due gradini all\'ingresso, manca la rampa';
  const ant = S().requisiti.find(r => /antincendio/i.test(r.text)); if (ant) a.req[ant.id] = { v: 'no', note: '' };
  store.audits.push(a); saveNow(); toast('Audit di esempio caricato'); route();
}

/* ------------------------------------------------------------------ REPORT */
function viewReport(a) {
  currentAuditId = a.id;
  const c = compute(a), t = S().thresholds, w = activeWarnings(a).filter(x => x.type !== 'nota');
  const hasNoteWarn = activeWarnings(a).some(x => x.type === 'nota');
  const prev = store.audits.filter(z => z.id !== a.id && centerKey(z) && centerKey(z) === centerKey(a) && z.date <= a.date).sort((x, y) => y.date.localeCompare(x.date) || y.updatedAt - x.updatedAt)[0];
  let trend = '<span class="muted">primo audit di questo centro</span>';
  if (prev) { const pc = compute(prev); if (pc.pct != null && c.pct != null) { const d = Math.round(c.pct * 100) - Math.round(pc.pct * 100); trend = 'rispetto all\'audit del ' + fmtDate(prev.date) + ' (' + pctTxt(pc.pct) + '): <span class="' + (d >= 0 ? 'up' : 'down') + '">' + (d > 0 ? '+' : '') + d + ' punti</span>'; } else trend = 'audit precedente del ' + fmtDate(prev.date); }
  const order = AREAS.map((ar, i) => i).sort((x, y) => (c.areas[x].pct == null ? 2 : c.areas[x].pct) - (c.areas[y].pct == null ? 2 : c.areas[y].pct));
  const strengths = CRIT.filter(x => a.scores[x.id] === 3);
  const crit01 = CRIT.filter(x => a.scores[x.id] === 0 || a.scores[x.id] === 1);
  const prio = crit01.slice().sort((x, y) => a.scores[x.id] - a.scores[y.id] || x.n - y.n);
  const outCls = { ok: 'b-ok', warn: 'b-warn', bad: 'b-bad' }[c.outcome];
  const cls = l => l ? 'c-' + l.cls : 'c-nd';
  app.innerHTML = `
    <div class="report-tools"><a class="btn" href="#/audit/${a.id}">← Modifica audit</a><button class="btn primary" data-act="print">Stampa / salva PDF</button><a class="btn" href="#/">Classifica</a></div>
    <article class="report">
      <div class="rep-head"><div><div class="rep-kicker">Audit centro coworking partner · uso interno</div>
        <h1 style="margin-top:.3rem">${esc(a.center.name || 'Centro senza nome')}</h1>
        <div class="muted small">${esc(a.center.address || '')}${a.center.address && a.center.web ? ' · ' : ''}${esc(a.center.web || '')}</div></div>
        <div class="small" style="text-align:right">${fmtDate(a.date)}<br>Valutatore: ${esc(a.evaluator || '—')}${a.center.referent ? '<br>Referente: ' + esc(a.center.referent) : ''}</div></div>
      <div class="rep-hero"><div class="hero-pct ${cls(c.lvl)}" style="color:var(--c)">${pctTxt(c.pct)}</div>
        <div><div style="font-family:var(--serif);font-size:1.5rem;font-weight:600">${c.lvl ? c.lvl.label : 'Nessun voto inserito'}</div>
          <div style="margin:.35rem 0"><span class="badge ${outCls}" style="font-size:.9rem;padding:.25rem .8rem">${esc(c.outcomeText)}</span></div>
          <div class="small muted">${c.answered} voci su ${c.total} compilate${c.na ? ' (' + c.na + ' N.A.)' : ''} · <span class="trend">${trend}</span></div>
          ${c.answered < c.total ? '<div class="small" style="color:var(--warn);margin-top:.2rem">Percentuale calcolata solo sulle voci compilate: valutazione non definitiva.</div>' : ''}</div></div>

      ${a.story.trim() ? `<section class="rep-sec"><h3>Racconto della visita</h3><p style="white-space:pre-wrap">${esc(a.story)}</p></section>` : ''}

      ${w.length || hasNoteWarn ? `<section class="rep-sec"><h3>Da verificare prima di decidere</h3><ul style="margin:0;padding-left:1.1rem">${w.map(x => '<li>' + esc(x.text) + '</li>').join('')}${hasNoteWarn ? '<li>Alcune voci a 0 o N.A. non hanno una motivazione negli appunti.</li>' : ''}</ul></section>` : ''}

      <section class="rep-sec"><h3>Punteggio per area</h3><div class="bars">
        ${AREAS.map((ar, i) => { const x = c.areas[i], l = band(x.pct); return `<div class="bar-row"><div>${esc(ar.name)}</div><div class="bar"><i class="${cls(l)}" style="width:${x.pct == null ? 0 : Math.round(x.pct * 100)}%"></i></div><div class="bar-pct">${pctTxt(x.pct)}</div></div>`; }).join('')}</div></section>

      <section class="rep-sec"><h3>Requisiti obbligatori</h3><ul class="req-list">
        ${c.reqs.map(r => `<li><span class="badge ${r.v === 'si' ? 'b-ok' : r.v === 'no' ? 'b-bad' : 'b-neutral'}" style="min-width:7.2rem;text-align:center">${r.v === 'si' ? 'Sì' : r.v === 'no' ? 'NO' : 'Non verificato'}</span><span>${esc(r.text)}${r.note ? '<span class="muted small"> — ' + esc(r.note) + '</span>' : ''}</span></li>`).join('') || '<li class="muted">Nessun requisito configurato</li>'}</ul></section>

      ${prio.length ? `<section class="rep-sec"><h3>Priorità di intervento</h3><p class="small muted">${crit01.filter(x => a.scores[x.id] === 0).length} voci a 0 e ${crit01.filter(x => a.scores[x.id] === 1).length} voci a 1. Le prime da affrontare:</p><ol style="margin:.3rem 0 0;padding-left:1.2rem;font-size:.92rem">${prio.slice(0, 5).map(x => `<li><b>${esc(x.title)}</b> (voto ${a.scores[x.id]}): ${esc(tip(x))}</li>`).join('')}</ol></section>` : ''}

      <section class="rep-sec"><h3>Consigli per settore</h3>
        ${order.map(i => { const x = c.areas[i]; if (x.pct == null) return ''; const l = band(x.pct);
          const items = CRIT.filter(k => k.area === i && (a.scores[k.id] === 0 || a.scores[k.id] === 1)).sort((p, q) => a.scores[p.id] - a.scores[q.id]);
          const notes = CRIT.filter(k => k.area === i && (a.notes[k.id] || '').trim());
          return `<div class="advice"><h4>${esc(AREAS[i].name)} – ${pctTxt(x.pct)} <span class="muted" style="font-weight:500">(${l.label})</span></h4>
            <p style="margin:.15rem 0;font-size:.93rem">${esc(advice(i, l.idx))}</p>
            ${items.length ? '<ul>' + items.map(k => `<li><b>${esc(k.title)}</b> (voto ${a.scores[k.id]}): ${esc(tip(k))}</li>`).join('') + '</ul>' : ''}
            ${notes.map(k => `<div class="note"><b>Appunti ${k.id}:</b> ${esc(a.notes[k.id])}</div>`).join('')}</div>`; }).join('')}</section>

      <section class="rep-sec"><h3>Punti di forza</h3>${strengths.length ? '<ul class="two-col" style="margin:0;padding-left:1.1rem">' + strengths.map(x => '<li>' + esc(x.title) + '</li>').join('') + '</ul>' : '<p class="muted">Nessuna voce con voto 3.</p>'}</section>

      <section class="rep-sec"><h3>Dettaglio delle voci</h3><table class="det"><tbody>
        ${CRIT.map(x => { const v = a.scores[x.id]; return `<tr><td class="id">${x.id}</td><td>${esc(x.title)}${(a.notes[x.id] || '').trim() ? '<div class="muted tiny">Appunti: ' + esc(a.notes[x.id]) + '</div>' : ''}</td><td class="s">${v === undefined || v === null ? '–' : v === 'na' ? 'N.A.' : v}</td><td>${v === undefined || v === null ? '<span class="muted">non compilata</span>' : v === 'na' ? 'Non applicabile' : esc(x.levels[v])}</td></tr>`; }).join('')}</tbody></table></section>

      <div class="rep-foot">Soglie: ${t.molto}–100% potenzialità molto elevata · ${t.buona}–${t.molto - 1}% buona · ${t.sviluppo}–${t.buona - 1}% da sviluppare · 0–${t.sviluppo - 1}% bassa. Il punteggio supporta la decisione e non sostituisce la valutazione del potenziale commerciale, della compatibilità con la rete e dei requisiti obbligatori, verificati separatamente. · Generato il ${fmtDateTime(Date.now())}.</div>
    </article>`;
  document.title = 'Report – ' + (a.center.name || 'Audit') + ' – ' + fmtDate(a.date);
}

/* ------------------------------------------------------------------ SETTINGS */
function viewSettings() {
  const s = S();
  app.innerHTML = `
    <h1>Impostazioni</h1>
    <h2>Valutatore e soglie</h2>
    <div class="grid3">
      <div><label class="lbl" for="s-eval">Valutatore predefinito</label><input type="text" id="s-eval" value="${esc(s.evaluator)}"></div></div>
    <p class="sub">Soglie di potenzialità (%)</p>
    <div class="grid3">
      <div><label class="lbl" for="t-molto">Molto elevata da</label><input type="number" id="t-molto" min="1" max="100" value="${s.thresholds.molto}"></div>
      <div><label class="lbl" for="t-buona">Buona da</label><input type="number" id="t-buona" min="1" max="100" value="${s.thresholds.buona}"></div>
      <div><label class="lbl" for="t-sviluppo">Da sviluppare da</label><input type="number" id="t-sviluppo" min="1" max="100" value="${s.thresholds.sviluppo}"></div></div>
    <p class="tiny muted" id="t-msg">Valori del foglio Excel: 85 / 70 / 50. Sotto l'ultima soglia la potenzialità è “bassa”.</p>

    <h2>Requisiti obbligatori</h2>
    <p class="muted small">Modifica il testo direttamente. I requisiti nuovi compaiono in tutti gli audit; in quelli già fatti risultano “non verificato”.</p>
    <div id="reqList">${s.requisiti.map(r => `<div class="setrow"><input type="text" data-rq="${r.id}" value="${esc(r.text)}" aria-label="Requisito ${r.id}"><button class="btn danger" data-rm="${r.id}">Rimuovi</button></div>`).join('')}</div>
    <div class="setrow"><input type="text" id="newReq" placeholder="Nuovo requisito"><button class="btn" id="addReq">Aggiungi</button></div>

    <h2>Consigli e suggerimenti per settore</h2>
    <p class="muted small">Per ogni settore: il consiglio generale che compare nel report in base al livello del settore, e il suggerimento di ogni voce quando prende 0 o 1. Si salva da solo.</p>
    ${AREAS.map((ar, i) => `<details class="sec"><summary>${esc(ar.name)}</summary><div class="in">
      ${BANDS.slice().reverse().map(b => `<p class="sub">${b.label}</p><textarea rows="2" data-adv="${i}.${b.idx}">${esc(advice(i, b.idx))}</textarea>`).join('')}
      <p class="sub" style="margin-top:1.2rem">Suggerimenti per le singole voci (voto 0–1)</p>
      ${CRIT.filter(c => c.area === i).map(c => `<label class="lbl" style="margin-top:.6rem">${c.id} · ${esc(c.title)}</label><textarea rows="2" data-tip="${c.id}">${esc(tip(c))}</textarea>`).join('')}
      <p><button class="btn sm" data-resetarea="${i}" style="margin-top:.8rem">Ripristina i testi originali di questo settore</button></p></div></details>`).join('')}

    <h2>Backup e dati</h2>
    <div class="card"><p class="small muted">Tutto resta solo in questo browser. Scarica un backup JSON di tanto in tanto e importalo per spostare i dati su un altro dispositivo.</p>
      <div class="row"><button class="btn primary" data-act="export">Esporta backup (JSON)</button><button class="btn" id="imp">Importa backup</button><button class="btn" data-act="csv">Esporta classifica (CSV)</button></div>
      <p class="tiny muted" style="margin-top:.6rem">${store.audits.length} audit salvati${store.lastBackup ? ' · ultimo backup: ' + fmtDateTime(store.lastBackup) : ' · nessun backup ancora'}</p></div>
    <div class="row" style="margin-top:1rem"><button class="btn" data-act="sample">Carica audit di esempio</button><button class="btn danger" id="wipe">Cancella tutti i dati</button></div>
    <p class="tiny muted" style="margin-top:1.5rem">Bozza da rivedere · dati salvati nel browser (localStorage) · nessun server.</p>`;
  const bind = (sel, fn, ev = 'input') => $$(sel).forEach(el => el.addEventListener(ev, () => fn(el)));
  bind('#s-eval', el => { s.evaluator = el.value; scheduleSave(); });
  const thr = () => {
    const m = +$('#t-molto').value, b = +$('#t-buona').value, d = +$('#t-sviluppo').value, msg = $('#t-msg');
    if (m > b && b > d && d > 0 && m <= 100) { Object.assign(s.thresholds, { molto: m, buona: b, sviluppo: d }); msg.textContent = 'Soglie salvate.'; msg.style.color = ''; scheduleSave(); }
    else { msg.textContent = 'Le soglie devono essere in ordine decrescente (es. 85 > 70 > 50): non salvate.'; msg.style.color = 'var(--bad)'; }
  };
  bind('#t-molto,#t-buona,#t-sviluppo', thr);
  bind('[data-rq]', el => { const r = s.requisiti.find(x => x.id === el.dataset.rq); if (r) { r.text = el.value; scheduleSave(); } });
  $$('[data-rm]').forEach(b => b.addEventListener('click', async () => {
    const r = s.requisiti.find(x => x.id === b.dataset.rm);
    if (await confirmDlg('Rimuovere il requisito?', '«' + r.text + '» non comparirà più negli audit e nei report (i dati già inseriti restano nel backup).', 'Rimuovi', true)) { s.requisiti = s.requisiti.filter(x => x.id !== r.id); saveNow(); viewSettings(); }
  }));
  $('#addReq').addEventListener('click', () => {
    const v = $('#newReq').value.trim(); if (!v) return;
    s.requisiti.push({ id: 'RQ-' + String(s.nextReq++).padStart(3, '0'), text: v }); saveNow(); viewSettings();
  });
  $('#newReq').addEventListener('keydown', e => { if (e.key === 'Enter') $('#addReq').click(); });
  bind('[data-adv]', el => { const [i, bnd] = el.dataset.adv.split('.'); if (el.value === AREAS[i].advice[bnd]) delete s.adviceOv[el.dataset.adv]; else s.adviceOv[el.dataset.adv] = el.value; scheduleSave(); });
  bind('[data-tip]', el => { const c = critById[el.dataset.tip]; if (el.value === c.tip) delete s.tipOv[c.id]; else s.tipOv[c.id] = el.value; scheduleSave(); });
  $$('[data-resetarea]').forEach(b => b.addEventListener('click', async () => {
    const i = +b.dataset.resetarea;
    if (await confirmDlg('Ripristinare i testi?', 'I consigli e i suggerimenti di «' + AREAS[i].name + '» tornano a quelli del foglio Excel.', 'Ripristina', false)) {
      for (let k = 0; k < 4; k++) delete s.adviceOv[i + '.' + k]; CRIT.filter(c => c.area === i).forEach(c => delete s.tipOv[c.id]); saveNow(); viewSettings(); toast('Testi ripristinati');
    }
  }));
  $('#imp').addEventListener('click', () => $('#importFile').click());
  $('#wipe').addEventListener('click', async () => {
    if (await confirmDlg('Cancellare tutti i dati?', 'Audit, requisiti e testi personalizzati verranno eliminati da questo dispositivo. Esporta prima un backup se ti serve.', 'Cancella tutto', true)) {
      store = { version: APP_VERSION, settings: defaultSettings(), audits: [], lastBackup: null }; saveNow(); viewSettings(); toast('Dati cancellati');
    }
  });
}

/* ------------------------------------------------------------------ boot */
load();
if (!location.hash) history.replaceState(null, '', '#/');
route();
window.__audit = { compute, warnings, store: () => store, band }; // utile per i test
})();
