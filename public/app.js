/* Audit Coworking Partner — bozza statica. Nessun backend: i dati stanno in localStorage. */
(function () {
'use strict';
const D = window.AUDIT_DATA;
const AC = window.AC = {};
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
    adviceOv: {}, tipOv: {},
    idoneita: {
      nonVerificato: 'avviso',          // 'blocca' | 'avviso' | 'ignora'
      minTotale: null, minArea: null,    // % minime facoltative
      fasce: { molto: 'Potenzialità molto elevata', buona: 'Buona potenzialità', sviluppo: 'Potenzialità da sviluppare', bassa: 'Potenzialità bassa' },
      effetti: { molto: 'idoneo', buona: 'idoneo', sviluppo: 'condizionato', bassa: 'non' },
      etichette: { idoneo: 'Idoneo', condizionato: 'Idoneo con interventi mirati', non: 'Non idoneo' }
    },
    letterhead: { logo: 'orizzontale', stile: 'chiaro', footer: '', pagine: true, customLogo: null },
    theme: 'chiaro'   // 'chiaro' | 'scuro' | 'auto'
  };
}
function mergeSettings(def, saved) {
  const out = Object.assign({}, def, saved || {});
  out.thresholds = Object.assign({}, def.thresholds, (saved || {}).thresholds);
  out.idoneita = Object.assign({}, def.idoneita, (saved || {}).idoneita);
  ['fasce', 'effetti', 'etichette'].forEach(k => { out.idoneita[k] = Object.assign({}, def.idoneita[k], ((saved || {}).idoneita || {})[k]); });
  out.letterhead = Object.assign({}, def.letterhead, (saved || {}).letterhead);
  return out;
}
let store = { version: APP_VERSION, settings: defaultSettings(), audits: [], lastBackup: null };
let storageOK = true;
function load() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && Array.isArray(s.audits)) store = { version: APP_VERSION, settings: mergeSettings(defaultSettings(), s.settings), audits: s.audits, lastBackup: s.lastBackup || null };
    }
    // il tema è già applicato dallo script in <head>; allinea la preferenza salvata nel backup, se manca la chiave dedicata
    try { if (!localStorage.getItem(THEME_KEY) && store.settings.theme) localStorage.setItem(THEME_KEY, store.settings.theme); } catch (e) { /* ignore */ }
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

/* ------------------------------------------------------------------ tema (chiaro / scuro / automatico) */
const THEME_KEY = 'auditCoworking.theme';
const THEME_OPTS = [
  { v: 'chiaro', label: 'Chiaro', desc: 'Sfondo chiaro e testo scuro.' },
  { v: 'scuro', label: 'Scuro', desc: 'Sfondo scuro e testo chiaro, più comodo di sera o in ambienti poco illuminati.' },
  { v: 'auto', label: 'Automatico', desc: 'Segue il tema del sistema (chiaro o scuro).' }
];
function themePref() {
  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t === 'chiaro' || t === 'scuro' || t === 'auto') return t;
  } catch (e) { /* ignore */ }
  const fromStore = store && store.settings && store.settings.theme;
  if (fromStore === 'chiaro' || fromStore === 'scuro' || fromStore === 'auto') return fromStore;
  return 'chiaro';
}
function effectiveTheme(pref) {
  pref = pref || themePref();
  if (pref === 'auto') return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'scuro' : 'chiaro';
  return pref;
}
function applyTheme(pref) {
  if (pref !== 'chiaro' && pref !== 'scuro' && pref !== 'auto') pref = 'chiaro';
  const eff = effectiveTheme(pref);
  const root = document.documentElement;
  root.setAttribute('data-theme', eff);
  root.setAttribute('data-theme-pref', pref);
  root.style.colorScheme = eff === 'scuro' ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = eff === 'scuro' ? '#16181c' : '#ffffff';
  const btn = $('#themeBtn'), lbl = $('#themeLbl');
  if (btn) {
    const names = { chiaro: 'Chiaro', scuro: 'Scuro', auto: 'Automatico' };
    const title = pref === 'auto' ? 'Tema: Automatico (ora ' + names[eff].toLowerCase() + '). Tocca per cambiare.' : 'Tema: ' + names[pref] + '. Tocca per cambiare.';
    btn.title = title;
    btn.setAttribute('aria-label', title);
  }
  if (lbl) lbl.textContent = pref === 'auto' ? 'Auto' : (pref === 'scuro' ? 'Scuro' : 'Chiaro');
  $$('#themeOpts input[name=theme]').forEach(el => { el.checked = el.value === pref; });
}
function setTheme(pref) {
  try { localStorage.setItem(THEME_KEY, pref); } catch (e) { /* ignore */ }
  if (store && store.settings) { store.settings.theme = pref; scheduleSave(); }
  applyTheme(pref);
}
function cycleTheme() {
  const cur = themePref(), next = { chiaro: 'scuro', scuro: 'auto', auto: 'chiaro' }[cur] || 'chiaro';
  setTheme(next);
  const names = { chiaro: 'Tema chiaro', scuro: 'Tema scuro', auto: 'Tema automatico (segue il sistema)' };
  toast(names[next]);
}
try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (themePref() === 'auto') applyTheme('auto'); }); } catch (e) { /* ignore */ }


/* ------------------------------------------------------------------ settings helpers */
const S = () => store.settings;
function advice(areaIdx, band) { const k = areaIdx + '.' + band; return S().adviceOv[k] != null ? S().adviceOv[k] : AREAS[areaIdx].advice[band]; }
function tip(c) { return S().tipOv[c.id] != null ? S().tipOv[c.id] : c.tip; }
const BAND_KEYS = ['bassa', 'sviluppo', 'buona', 'molto'];
const BANDS = BAND_KEYS.map((key, idx) => ({
  key, idx, cls: key,
  get label() { return S().idoneita.fasce[key] || key; },
  get short() { const t = this.label.replace(/^Potenzialit[àa]\s+(di\s+)?/i, '').replace(/\s+potenzialit[àa]$/i, ''); return t.charAt(0).toUpperCase() + t.slice(1); },
  get effect() { return S().idoneita.effetti[key]; }
}));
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
  const d = decide({ pct, areas: areas.map((x, i) => ({ name: AREAS[i].name, pct: x.pct })), nNo, nNv, answered, total: CRIT.length });
  return Object.assign({ sum, cnt, answered, na, total: CRIT.length, pct, areas, reqs, nNo, nNv, nSi, lvl }, d);
}

/* Regole di idoneità: funzione pura, usata da audit, report, classifica, CSV e simulatore in Impostazioni */
function decide({ pct, areas, nNo, nNv, answered, total }) {
  const id = S().idoneita, E = id.etichette, mode = id.nonVerificato;
  const lvl = band(pct), reasons = [];
  const incomplete = answered < total;
  const pend = [];
  if (mode === 'avviso' && nNv > 0) pend.push(nNv + (nNv > 1 ? ' requisiti non verificati' : ' requisito non verificato'));
  if (incomplete) pend.push((total - answered) + (total - answered > 1 ? ' voci da compilare' : ' voce da compilare'));
  let verdict, excluded = false, text, provisional = false;
  if (nNo > 0) {
    verdict = 'non'; excluded = true;
    text = E.non + ': ' + (nNo > 1 ? 'mancano ' + nNo + ' requisiti obbligatori' : 'manca un requisito obbligatorio');
  } else if (mode === 'blocca' && nNv > 0) {
    verdict = 'non'; excluded = true;
    text = E.non + ': ' + nNv + (nNv > 1 ? ' requisiti obbligatori non verificati' : ' requisito obbligatorio non verificato') + ' (da verificare prima di decidere)';
  } else if (pct == null) {
    verdict = 'nd'; provisional = true; text = 'Esito provvisorio: nessuna voce ancora compilata';
  } else {
    verdict = lvl.effect === 'idoneo' ? 'idoneo' : lvl.effect === 'condizionato' ? 'condizionato' : 'non';
    if (id.minTotale != null && Math.round(pct * 100) < id.minTotale) { verdict = 'non'; reasons.push('punteggio totale ' + pctTxt(pct) + ' sotto il minimo richiesto (' + id.minTotale + '%)'); }
    if (id.minArea != null) {
      const low = areas.filter(x => x.pct != null && Math.round(x.pct * 100) < id.minArea);
      if (low.length) { verdict = 'non'; reasons.push((low.length > 1 ? 'aree' : 'area') + ' sotto il minimo del ' + id.minArea + '%: ' + low.map(x => x.name + ' ' + pctTxt(x.pct)).join(', ')); }
    }
    if (!reasons.length && verdict === 'non') reasons.push('punteggio ' + pctTxt(pct) + ' nella fascia «' + lvl.label + '»');
    const lab = E[verdict];
    if (verdict === 'non') text = lab + ': ' + reasons.join('; ');
    else if (verdict === 'condizionato') text = lab + ': requisiti rispettati, ' + lvl.label.toLowerCase();
    else text = lab + ': ' + (nNv > 0 ? 'nessun requisito mancante' : 'tutti i requisiti obbligatori rispettati');
    provisional = pend.length > 0;
    if (provisional) text = 'Esito provvisorio (' + lab + '). Da completare: ' + pend.join(' e ');
  }
  const verdictLabel = verdict === 'nd' ? 'Da completare' : E[verdict] + (provisional ? ' (provvisorio)' : '');
  const outcome = verdict === 'non' ? 'bad' : (verdict === 'idoneo' && !provisional) ? 'ok' : 'warn';
  return { verdict, verdictLabel, provisional, outcome, outcomeText: text, reasons, hasNo: excluded, excluded };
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
  document.title = 'Audit Coworking Partner · bozza';
  if (AC.voice && AC.voice.stop) AC.voice.stop();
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
  if (parts[0] === 'mensili') { $('[data-nav=monthly]').classList.add('on'); return viewMonthly(parts[1] || new URLSearchParams(h.split('?')[1] || '').get('m')); }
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
  return '<span class="badge ' + ({ ok: 'b-ok', warn: 'b-warn', bad: 'b-bad' }[c.outcome]) + '">' + esc(c.verdictLabel) + '</span>';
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
              ${c.nNv && S().idoneita.nonVerificato !== 'ignora' ? '<span class="badge b-info">' + c.nNv + ' requisiti non verificati</span>' : ''}
              ${warn ? '<span class="badge b-warn">⚠ ' + warn + ' da controllare</span>' : ''}</div></div>
          <div class="pct-big">${pctTxt(c.pct)}</div>
          <div class="actions">
            <a class="btn sm" href="#/audit/${a.id}">Apri</a><a class="btn sm" href="#/report/${a.id}">Report</a><button class="btn sm" data-act="pdf" data-id="${a.id}">PDF</button>
            <a class="btn sm" href="#/nuovo?da=${a.id}">Nuovo audit per questo centro</a>
            <button class="btn sm danger" data-act="del" data-id="${a.id}">Elimina</button></div></div>`;
      }).join('');
  };
  $('#q').addEventListener('input', draw); draw();
}

/* ------------------------------------------------------------------ AUDIT FORM */
const MIC_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 15a4 4 0 0 0 4-4V6a4 4 0 0 0-8 0v5a4 4 0 0 0 4 4zm6-4a1 1 0 1 0-2 0 4 4 0 0 1-8 0 1 1 0 1 0-2 0 6 6 0 0 0 5 5.9V19H9a1 1 0 1 0 0 2h6a1 1 0 1 0 0-2h-2v-2.1A6 6 0 0 0 18 11z"/></svg>';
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

    <div class="row between" style="margin-top:1.8rem"><h2 class="section-t" style="margin:0">Racconto della visita</h2>
      <button type="button" class="btn" data-act="dictate">${MIC_SVG} Compila da dettatura</button></div>
    <p class="muted small">Appena uscita dal centro, racconta a voce com'è andata: impressioni, cliente, cosa ti ha colpito. Il testo finisce nel report e l'app lo legge per segnalarti incoerenze con i voti. Tocca il microfono per dettare, oppure usa “Compila da dettatura” per dire anche i voti (es. «pulizia 2, wifi tre, CR-027 1»).</p>
    <div class="ta-wrap"><textarea id="f-story" data-f="story" rows="5" placeholder="Es. Centro luminoso, la titolare è molto disponibile, il Wi-Fi però cadeva spesso…">${esc(a.story)}</textarea>
      <button type="button" class="mic" data-act="mic" data-target="story" aria-label="Detta il racconto della visita" title="Detta con la voce">${MIC_SVG}</button></div>
    <div class="voice-msg small" data-voicemsg="story" role="status"></div>
    <p class="tiny muted" id="voiceSupport"></p>

    <h2 class="section-t">Requisiti obbligatori</h2>
    <p class="muted small">Se anche uno solo è “No”, il centro non è idoneo. “Non verificato” è trattato come impostato in Impostazioni → Idoneità (ora: ${({ blocca: 'bloccante', avviso: 'avviso, esito provvisorio', ignora: 'ignorato' })[S().idoneita.nonVerificato]}). Puoi modificare l'elenco dei requisiti lì.</p>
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
        <div class="ta-wrap"><textarea data-note="${x.id}" rows="2" placeholder="Note / evidenze / interventi">${esc(a.notes[x.id] || '')}</textarea>
          <button type="button" class="mic" data-act="mic" data-target="note:${x.id}" aria-label="Detta la nota ${x.id}" title="Detta la nota">${MIC_SVG}</button></div>
        <div class="voice-msg small" data-voicemsg="note:${x.id}" role="status"></div>
        <div class="warns" data-cw="${x.id}"></div>
      </div>`).join('')}</details>`).join('')}
    <div class="bottom-actions"><a class="btn primary" href="#/report/${a.id}">Vedi report</a><a class="btn" href="#/">Torna alla classifica</a></div>`;
  refreshLive(a);
  if (AC.voice) $('#voiceSupport').textContent = AC.voice.supportNote();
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
  else if (c.nNv && S().idoneita.nonVerificato === 'blocca') { rs.className = 'status-box bad'; rs.textContent = c.nNv + ' di ' + c.reqs.length + ' requisiti “Non verificato”: bloccano l\'idoneità finché non li verifichi'; }
  else if (c.nNv && S().idoneita.nonVerificato === 'avviso') { rs.className = 'status-box warn'; rs.textContent = c.nNv + ' di ' + c.reqs.length + ' requisiti ancora “Non verificato”: esito provvisorio'; }
  else if (c.nNv) { rs.className = 'status-box ok'; rs.textContent = 'Nessun requisito mancante (' + c.nNv + ' non verificati, ignorati per le impostazioni)'; }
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
  else if (act === 'mic') AC.voice.toggle(b.dataset.target);
  else if (act === 'dictate') AC.voice.openDictation(a);
  else if (act === 'pdf') {
    const x = findAudit(b.dataset.id), msg = $('#pdfMsg') || {}; b.disabled = true; msg.textContent = 'Creo il PDF…'; if (!$('#pdfMsg')) toast('Creo il PDF…');
    try { await AC.pdf.download(x); msg.textContent = 'PDF scaricato.'; } catch (err) { msg.textContent = 'Errore nella creazione del PDF: ' + err.message; console.error(err); }
    b.disabled = false;
  }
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
    if (choice === 'replace') { const mg = mergeSettings(defaultSettings(), ds); s.idoneita = mg.idoneita; s.letterhead = mg.letterhead; if (mg.theme) { s.theme = mg.theme; try { localStorage.setItem(THEME_KEY, mg.theme); } catch (e) {} applyTheme(mg.theme); } if (ds.thresholds) Object.assign(s.thresholds, ds.thresholds); if (ds.adviceOv) s.adviceOv = ds.adviceOv; if (ds.tipOv) s.tipOv = ds.tipOv; if (ds.evaluator) s.evaluator = ds.evaluator; }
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
function sampleAudit() {
  const a = newAuditObj(); a.center = { name: 'Spazio Lavoro Padova (esempio)', address: 'Padova', web: '', referent: '' };
  a.date = '2026-12-02'; a.evaluator = 'Giulia'; a.story = 'Centro luminoso, titolare disponibile. Due gradini all\'ingresso senza rampa.';
  [1, 3, 3, 1, 2, 3, 2, 3, 3, 0, 3, 0, 3, 2, 2, 3, 1, 1, 3, 2, 3, 3, 3, 2, 2, 3, 3, 1, 1, 3, 1].forEach((v, i) => a.scores[cid(i + 1)] = v);
  a.notes['CR-003'] = 'Ingresso luminoso e curato'; a.notes['CR-027'] = 'Due gradini all\'ingresso, manca la rampa';
  const ant = S().requisiti.find(r => /antincendio/i.test(r.text)); if (ant) a.req[ant.id] = { v: 'no', note: '' };
  return a;
}
function loadSample() { store.audits.push(sampleAudit()); saveNow(); toast('Audit di esempio caricato'); route(); }

/* ------------------------------------------------------------------ REPORT */
const LOGO_FILES = {
  orizzontale: { chiaro: 'img/logo-orizzontale-nero.png', scuro: 'img/logo-orizzontale-bianco.png' },
  verticale: { chiaro: 'img/logo-verticale-nero.png', scuro: 'img/logo-verticale-bianco.png' },
  icona: { chiaro: 'img/logo-icona-nero.png', scuro: 'img/logo-icona-bianco.png' }
};
function logoSrc() {
  const L = S().letterhead;
  if (L.logo === 'nessuno') return null;
  if (L.logo === 'custom') return L.customLogo || null;
  const f = LOGO_FILES[L.logo] || LOGO_FILES.orizzontale;
  return f[L.stile === 'scuro' ? 'scuro' : 'chiaro'];
}
function reportModel(a) {
  const c = compute(a), t = S().thresholds;
  const act = activeWarnings(a);
  const warns = act.filter(x => x.type !== 'nota'), hasNoteWarn = act.some(x => x.type === 'nota');
  const prevA = store.audits.filter(z => z.id !== a.id && centerKey(z) && centerKey(z) === centerKey(a) && z.date <= a.date).sort((x, y) => y.date.localeCompare(x.date) || y.updatedAt - x.updatedAt)[0];
  let trend = null;
  if (prevA) { const pc = compute(prevA); trend = { date: prevA.date, pct: pc.pct, delta: (pc.pct != null && c.pct != null) ? Math.round(c.pct * 100) - Math.round(pc.pct * 100) : null }; }
  const order = AREAS.map((ar, i) => i).sort((x, y) => (c.areas[x].pct == null ? 2 : c.areas[x].pct) - (c.areas[y].pct == null ? 2 : c.areas[y].pct));
  const strengths = CRIT.filter(x => a.scores[x.id] === 3);
  const crit01 = CRIT.filter(x => a.scores[x.id] === 0 || a.scores[x.id] === 1);
  const prio = crit01.slice().sort((x, y) => a.scores[x.id] - a.scores[y.id] || x.n - y.n);
  const areaAdvice = order.filter(i => c.areas[i].pct != null).map(i => {
    const l = band(c.areas[i].pct);
    return { i, name: AREAS[i].name, pct: c.areas[i].pct, band: l, text: advice(i, l.idx),
      items: CRIT.filter(k => k.area === i && (a.scores[k.id] === 0 || a.scores[k.id] === 1)).sort((p, q) => a.scores[p.id] - a.scores[q.id]).map(k => ({ crit: k, score: a.scores[k.id], tip: tip(k) })),
      notes: CRIT.filter(k => k.area === i && (a.notes[k.id] || '').trim()).map(k => ({ crit: k, note: a.notes[k.id] })) };
  });
  const E = S().idoneita;
  const footnote = 'Soglie: ' + t.molto + '–100% ' + E.fasce.molto.toLowerCase() + ' · ' + t.buona + '–' + (t.molto - 1) + '% ' + E.fasce.buona.toLowerCase() + ' · ' + t.sviluppo + '–' + (t.buona - 1) + '% ' + E.fasce.sviluppo.toLowerCase() + ' · 0–' + (t.sviluppo - 1) + '% ' + E.fasce.bassa.toLowerCase() +
    (E.minTotale != null ? ' · minimo totale per l\'idoneità: ' + E.minTotale + '%' : '') + (E.minArea != null ? ' · minimo per area: ' + E.minArea + '%' : '') +
    '. Il punteggio supporta la decisione e non sostituisce la valutazione del potenziale commerciale, della compatibilità con la rete e dei requisiti obbligatori, verificati separatamente.';
  return { a, c, t, warns, hasNoteWarn, trend, order, strengths, crit01, prio, areaAdvice, footnote, generated: Date.now() };
}
const trendHTML = tr => !tr ? '<span class="muted">primo audit di questo centro</span>' :
  tr.delta == null ? 'audit precedente del ' + fmtDate(tr.date) :
  'rispetto all\'audit del ' + fmtDate(tr.date) + ' (' + pctTxt(tr.pct) + '): <span class="' + (tr.delta >= 0 ? 'up' : 'down') + '">' + (tr.delta > 0 ? '+' : '') + tr.delta + ' punti</span>';
function viewReport(a) {
  currentAuditId = a.id;
  const m = reportModel(a), c = m.c, L = S().letterhead, src = logoSrc();
  const outCls = { ok: 'b-ok', warn: 'b-warn', bad: 'b-bad' }[c.outcome];
  const cls = l => l ? 'c-' + l.cls : 'c-nd';
  app.innerHTML = `
    <div class="report-tools"><a class="btn" href="#/audit/${a.id}">← Modifica audit</a><button class="btn primary" data-act="pdf" data-id="${a.id}" id="btnPdf">⬇ Scarica PDF</button><button class="btn" data-act="print">Stampa</button><a class="btn" href="#/">Classifica</a>
      <span class="small muted" id="pdfMsg" role="status"></span></div>
    <article class="report">
      <div class="lh-head ${L.stile === 'scuro' ? 'dark' : ''}">${src ? `<img class="lh-logo lh-${esc(L.logo)}" src="${esc(src)}" alt="Logo">` : '<span></span>'}<div class="lh-tag">Audit centro coworking partner<br>uso interno</div></div>
      <div class="rep-head"><div>
        <h1>${esc(a.center.name || 'Centro senza nome')}</h1>
        <div class="muted small">${esc(a.center.address || '')}${a.center.address && a.center.web ? ' · ' : ''}${esc(a.center.web || '')}</div></div>
        <div class="small" style="text-align:right">${fmtDate(a.date)}<br>Valutatore: ${esc(a.evaluator || '—')}${a.center.referent ? '<br>Referente: ' + esc(a.center.referent) : ''}</div></div>
      <div class="rep-hero"><div class="hero-pct ${cls(c.lvl)}" style="color:var(--c)">${pctTxt(c.pct)}</div>
        <div><div style="font-family:var(--serif);font-size:1.5rem;font-weight:600">${c.lvl ? esc(c.lvl.label) : 'Nessun voto inserito'}</div>
          <div style="margin:.35rem 0"><span class="badge ${outCls}" style="font-size:.9rem;padding:.25rem .8rem">${esc(c.outcomeText)}</span></div>
          <div class="small muted">${c.answered} voci su ${c.total} compilate${c.na ? ' (' + c.na + ' N.A.)' : ''} · <span class="trend">${trendHTML(m.trend)}</span></div>
          ${c.answered < c.total ? '<div class="small" style="color:var(--warn);margin-top:.2rem">Percentuale calcolata solo sulle voci compilate: valutazione non definitiva.</div>' : ''}</div></div>

      ${a.story.trim() ? `<section class="rep-sec"><h3>Racconto della visita</h3><p style="white-space:pre-wrap">${esc(a.story)}</p></section>` : ''}

      ${m.warns.length || m.hasNoteWarn ? `<section class="rep-sec"><h3>Da verificare prima di decidere</h3><ul style="margin:0;padding-left:1.1rem">${m.warns.map(x => '<li>' + esc(x.text) + '</li>').join('')}${m.hasNoteWarn ? '<li>Alcune voci a 0 o N.A. non hanno una motivazione negli appunti.</li>' : ''}</ul></section>` : ''}

      <section class="rep-sec"><h3>Punteggio per area</h3><div class="bars">
        ${AREAS.map((ar, i) => { const x = c.areas[i], l = band(x.pct); return `<div class="bar-row"><div>${esc(ar.name)}</div><div class="bar"><i class="${cls(l)}" style="width:${x.pct == null ? 0 : Math.round(x.pct * 100)}%"></i></div><div class="bar-pct">${pctTxt(x.pct)}</div></div>`; }).join('')}</div></section>

      <section class="rep-sec"><h3>Requisiti obbligatori</h3><ul class="req-list">
        ${c.reqs.map(r => `<li><span class="badge ${r.v === 'si' ? 'b-ok' : r.v === 'no' ? 'b-bad' : 'b-neutral'}" style="min-width:7.2rem;text-align:center">${r.v === 'si' ? 'Sì' : r.v === 'no' ? 'NO' : 'Non verificato'}</span><span>${esc(r.text)}${r.note ? '<span class="muted small"> — ' + esc(r.note) + '</span>' : ''}</span></li>`).join('') || '<li class="muted">Nessun requisito configurato</li>'}</ul></section>

      ${m.prio.length ? `<section class="rep-sec"><h3>Priorità di intervento</h3><p class="small muted">${m.crit01.filter(x => a.scores[x.id] === 0).length} voci a 0 e ${m.crit01.filter(x => a.scores[x.id] === 1).length} voci a 1. Le prime da affrontare:</p><ol style="margin:.3rem 0 0;padding-left:1.2rem;font-size:.92rem">${m.prio.slice(0, 5).map(x => `<li><b>${esc(x.title)}</b> (voto ${a.scores[x.id]}): ${esc(tip(x))}</li>`).join('')}</ol></section>` : ''}

      <section class="rep-sec"><h3>Consigli per settore</h3>
        ${m.areaAdvice.map(g => `<div class="advice"><h4>${esc(g.name)} – ${pctTxt(g.pct)} <span class="muted" style="font-weight:500">(${esc(g.band.label)})</span></h4>
            <p style="margin:.15rem 0;font-size:.93rem">${esc(g.text)}</p>
            ${g.items.length ? '<ul>' + g.items.map(k => `<li><b>${esc(k.crit.title)}</b> (voto ${k.score}): ${esc(k.tip)}</li>`).join('') + '</ul>' : ''}
            ${g.notes.map(k => `<div class="note"><b>Appunti ${k.crit.id}:</b> ${esc(k.note)}</div>`).join('')}</div>`).join('')}</section>

      <section class="rep-sec"><h3>Punti di forza</h3>${m.strengths.length ? '<ul class="two-col" style="margin:0;padding-left:1.1rem">' + m.strengths.map(x => '<li>' + esc(x.title) + '</li>').join('') + '</ul>' : '<p class="muted">Nessuna voce con voto 3.</p>'}</section>

      <section class="rep-sec"><h3>Dettaglio delle voci</h3><table class="det"><tbody>
        ${CRIT.map(x => { const v = a.scores[x.id]; return `<tr><td class="id">${x.id}</td><td>${esc(x.title)}${(a.notes[x.id] || '').trim() ? '<div class="muted tiny">Appunti: ' + esc(a.notes[x.id]) + '</div>' : ''}</td><td class="s">${v === undefined || v === null ? '–' : v === 'na' ? 'N.A.' : v}</td><td>${v === undefined || v === null ? '<span class="muted">non compilata</span>' : v === 'na' ? 'Non applicabile' : esc(x.levels[v])}</td></tr>`; }).join('')}</tbody></table></section>

      <div class="rep-foot">${esc(m.footnote)} · Generato il ${fmtDateTime(m.generated)}.
        ${L.footer.trim() ? '<div class="lh-foot">' + esc(L.footer).replace(/\n/g, '<br>') + '</div>' : ''}</div>
    </article>`;
  document.title = 'Report – ' + (a.center.name || 'Audit') + ' – ' + fmtDate(a.date);
}

/* ------------------------------------------------------------------ SETTINGS */
function explainIdoneita() {
  const s = S(), id = s.idoneita, E = id.etichette, t = s.thresholds, n = s.requisiti.length;
  const eff = k => '«' + E[id.effetti[k]] + '»';
  const nv = {
    blocca: '<b>«Non verificato» è bloccante.</b> Finché anche un solo requisito resta non verificato il centro risulta «' + esc(E.non) + '» (da verificare) e va in fondo alla classifica.',
    avviso: '<b>«Non verificato» è un avviso.</b> L\'esito viene calcolato sul punteggio ma resta <i>provvisorio</i> finché non verifichi tutti i requisiti.',
    ignora: '<b>«Non verificato» viene ignorato.</b> Contano solo i requisiti segnati Sì o No: quelli non verificati non cambiano l\'esito e non generano avvisi.'
  }[id.nonVerificato];
  const mins = [];
  if (id.minTotale != null) mins.push('il punteggio totale deve essere almeno <b>' + id.minTotale + '%</b>');
  if (id.minArea != null) mins.push('ogni area con voti deve arrivare ad almeno <b>' + id.minArea + '%</b>');
  return '<ol class="explain">' +
    '<li><b>Requisiti obbligatori (' + n + ').</b> Se anche uno solo è «No», il centro è «' + esc(E.non) + '», qualunque sia il punteggio.</li>' +
    '<li>' + nv + '</li>' +
    '<li><b>Punteggio.</b> La percentuale totale è la somma dei voti compilati rapportata al massimo possibile (le voci N.A. sono escluse). Fasce:<ul>' +
      '<li>da ' + t.molto + '% — «' + esc(id.fasce.molto) + '» → ' + esc(eff('molto')) + '</li>' +
      '<li>da ' + t.buona + '% — «' + esc(id.fasce.buona) + '» → ' + esc(eff('buona')) + '</li>' +
      '<li>da ' + t.sviluppo + '% — «' + esc(id.fasce.sviluppo) + '» → ' + esc(eff('sviluppo')) + '</li>' +
      '<li>sotto ' + t.sviluppo + '% — «' + esc(id.fasce.bassa) + '» → ' + esc(eff('bassa')) + '</li></ul></li>' +
    '<li><b>Minimi facoltativi.</b> ' + (mins.length ? 'Per essere idoneo ' + mins.join(' e ') + '; altrimenti il centro è «' + esc(E.non) + '».' : 'Nessun minimo impostato: conta solo la fascia.') + '</li>' +
    '<li><b>Esito provvisorio.</b> Finché restano voci da compilare' + (id.nonVerificato === 'avviso' ? ' o requisiti non verificati' : '') + ' l\'esito è indicato come «provvisorio».</li></ol>';
}
function viewSettings() {
  const s = S(), id = s.idoneita, L = s.letterhead;
  const num = v => v == null ? '' : v;
  app.innerHTML = `
    <h1>Impostazioni</h1>
    <nav class="jumps small"><a href="#sez-aspetto" data-act="goto">Aspetto</a> · <a href="#sez-idoneita" data-act="goto">Idoneità</a> · <a href="#sez-consigli" data-act="goto">Consigli</a> · <a href="#sez-pdf" data-act="goto">PDF e carta intestata</a> · <a href="#sez-dati" data-act="goto">Backup e dati</a></nav>
    <h2>Valutatore</h2>
    <div class="grid3"><div><label class="lbl" for="s-eval">Valutatore predefinito</label><input type="text" id="s-eval" value="${esc(s.evaluator)}"></div></div>

    <h2 id="sez-aspetto">Aspetto</h2>
    <p class="muted small">Scegli il tema dell'app. Il PDF su carta intestata resta sempre chiaro, come un documento stampato. Puoi cambiare tema anche dal pulsante in alto a destra.</p>
    <div class="radios" id="themeOpts">
      ${THEME_OPTS.map(o => `<label class="radio"><input type="radio" name="theme" value="${o.v}" ${themePref() === o.v ? 'checked' : ''}><span><b>${o.label}</b>${o.v === 'auto' ? ' <span class="muted">(segue il sistema)</span>' : ''}<br><span class="muted small">${o.desc}${o.v === 'auto' ? ' Ora è ' + (effectiveTheme('auto') === 'scuro' ? 'scuro' : 'chiaro') + '.' : ''}</span></span></label>`).join('')}
    </div>

    <h2 id="sez-idoneita">Idoneità</h2>
    <p class="muted small">Qui decidi quando un centro è idoneo. Audit, classifica, report, PDF e CSV usano sempre queste regole, anche per gli audit già salvati.</p>
    <div class="panel"><h3>Come viene decisa l'idoneità</h3><div id="explain">${explainIdoneita()}</div></div>

    <h3 class="sec-h">1. Requisiti obbligatori</h3>
    <p class="muted small">Modifica il testo direttamente. I requisiti nuovi compaiono in tutti gli audit; in quelli già fatti risultano “non verificato”.</p>
    <div id="reqList">${s.requisiti.map(r => `<div class="setrow"><input type="text" data-rq="${r.id}" value="${esc(r.text)}" aria-label="Requisito ${r.id}"><button class="btn danger" data-rm="${r.id}">Rimuovi</button></div>`).join('')}</div>
    <div class="setrow"><input type="text" id="newReq" placeholder="Nuovo requisito"><button class="btn" id="addReq">Aggiungi</button></div>

    <h3 class="sec-h">2. Come trattare “Non verificato”</h3>
    <div class="radios" id="nvOpts">
      ${[['blocca', 'Bloccante', 'Un requisito non verificato impedisce l\'idoneità: il centro risulta non idoneo finché non lo verifichi.'],
        ['avviso', 'Avviso (consigliato)', 'L\'esito è calcolato ma segnato come provvisorio finché restano requisiti non verificati.'],
        ['ignora', 'Ignorato', 'I requisiti non verificati non contano e non generano avvisi.']].map(([v, t, d]) => `
      <label class="radio"><input type="radio" name="nv" value="${v}" ${id.nonVerificato === v ? 'checked' : ''}><span><b>${t}</b><br><span class="muted small">${d}</span></span></label>`).join('')}
    </div>

    <h3 class="sec-h">3. Fasce di potenzialità e loro effetto</h3>
    <p class="muted small">Soglie in percentuale (predefinite 85 / 70 / 50), nome di ogni fascia e che esito comporta.</p>
    <div class="bands">
      ${[['molto', 3], ['buona', 2], ['sviluppo', 1], ['bassa', 0]].map(([k, i]) => `
      <div class="band-row">
        <div class="band-from">${k === 'bassa' ? '<span class="muted small">sotto la soglia precedente</span>' : `<label class="lbl" for="t-${k}">Da (%)</label><input type="number" id="t-${k}" min="1" max="100" value="${s.thresholds[k]}">`}</div>
        <div><label class="lbl" for="fl-${k}">Nome della fascia</label><input type="text" id="fl-${k}" data-fascia="${k}" value="${esc(id.fasce[k])}"></div>
        <div><label class="lbl" for="ef-${k}">Esito</label><select id="ef-${k}" data-effetto="${k}">
          ${[['idoneo', 'Idoneo'], ['condizionato', 'Idoneo con interventi'], ['non', 'Non idoneo']].map(([v, t]) => `<option value="${v}" ${id.effetti[k] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      </div>`).join('')}
    </div>
    <p class="tiny muted" id="t-msg">Le soglie devono essere in ordine decrescente.</p>

    <h3 class="sec-h">4. Nomi degli esiti</h3>
    <div class="grid3">
      ${[['idoneo', 'Idoneo'], ['condizionato', 'Idoneo con condizioni'], ['non', 'Non idoneo']].map(([k, t]) => `<div><label class="lbl" for="et-${k}">${t}</label><input type="text" id="et-${k}" data-etichetta="${k}" value="${esc(id.etichette[k])}"></div>`).join('')}
    </div>

    <h3 class="sec-h">5. Minimi facoltativi</h3>
    <p class="muted small">Se compilati, un centro sotto il minimo è non idoneo anche se la fascia lo permetterebbe. Lascia vuoto per non usarli.</p>
    <div class="grid3">
      <div><label class="lbl" for="min-tot">Punteggio totale minimo (%)</label><input type="number" id="min-tot" min="0" max="100" placeholder="non impostato" value="${num(id.minTotale)}"></div>
      <div><label class="lbl" for="min-area">Minimo per ogni area (%)</label><input type="number" id="min-area" min="0" max="100" placeholder="non impostato" value="${num(id.minArea)}"></div>
    </div>

    <div class="panel"><h3>Prova le regole</h3>
      <div class="grid4">
        <div><label class="lbl" for="sim-pct">Punteggio totale (%)</label><input type="number" id="sim-pct" min="0" max="100" value="71"></div>
        <div><label class="lbl" for="sim-area">Area più debole (%)</label><input type="number" id="sim-area" min="0" max="100" value="50"></div>
        <div><label class="lbl" for="sim-req">Requisiti</label><select id="sim-req"><option value="si">Tutti rispettati</option><option value="no">Uno mancante</option><option value="nv">Uno non verificato</option></select></div></div>
      <div class="status-box warn" id="sim-out" style="margin-top:.7rem"></div></div>
    <button class="btn sm" id="resetId">Ripristina le regole di idoneità originali</button>

    <h2 id="sez-consigli">Consigli e suggerimenti per settore</h2>
    <p class="muted small">Per ogni settore: il consiglio generale che compare nel report in base al livello del settore, e il suggerimento di ogni voce quando prende 0 o 1. Si salva da solo.</p>
    ${AREAS.map((ar, i) => `<details class="sec"><summary>${esc(ar.name)}</summary><div class="in">
      ${BANDS.slice().reverse().map(b => `<p class="sub">${esc(b.label)}</p><textarea rows="2" data-adv="${i}.${b.idx}">${esc(advice(i, b.idx))}</textarea>`).join('')}
      <p class="sub" style="margin-top:1.2rem">Suggerimenti per le singole voci (voto 0–1)</p>
      ${CRIT.filter(c => c.area === i).map(c => `<label class="lbl" style="margin-top:.6rem">${c.id} · ${esc(c.title)}</label><textarea rows="2" data-tip="${c.id}">${esc(tip(c))}</textarea>`).join('')}
      <p><button class="btn sm" data-resetarea="${i}" style="margin-top:.8rem">Ripristina i testi originali di questo settore</button></p></div></details>`).join('')}

    <h2 id="sez-pdf">PDF e carta intestata</h2>
    <p class="muted small">Il report si scarica in PDF su carta intestata: logo in alto, testo a piè di pagina e numero di pagina.</p>
    <div class="grid3">
      <div><label class="lbl" for="lh-logo">Logo</label><select id="lh-logo">
        ${[['orizzontale', 'Orizzontale (Changes Coworking)'], ['verticale', 'Verticale (Changes Coworking)'], ['icona', 'Solo simbolo'], ['custom', 'Logo personalizzato (caricato)'], ['nessuno', 'Nessun logo']].map(([v, t]) => `<option value="${v}" ${L.logo === v ? 'selected' : ''} ${v === 'custom' && !L.customLogo ? 'disabled' : ''}>${t}</option>`).join('')}</select></div>
      <div><label class="lbl" for="lh-stile">Intestazione</label><select id="lh-stile"><option value="chiaro" ${L.stile !== 'scuro' ? 'selected' : ''}>Chiara (logo nero su bianco)</option><option value="scuro" ${L.stile === 'scuro' ? 'selected' : ''}>Banda scura (logo bianco)</option></select></div>
      <div><label class="lbl" for="lh-file">Carica un altro logo (PNG, JPG, SVG)</label><input type="file" id="lh-file" accept="image/png,image/jpeg,image/svg+xml,image/webp"></div>
    </div>
    <label class="lbl" for="lh-foot" style="margin-top:.8rem">Testo a piè di pagina (dati dell'azienda)</label>
    <textarea id="lh-foot" rows="3" placeholder="Da compilare: ragione sociale · indirizzo · P.IVA / C.F. · telefono · email · sito">${esc(L.footer)}</textarea>
    <label class="radio" style="margin-top:.5rem"><input type="checkbox" id="lh-pag" ${L.pagine ? 'checked' : ''}><span>Mostra “Uso interno · pagina X di Y”</span></label>
    <div class="lh-prev" id="lh-prev"></div>
    <div class="row" style="margin-top:.8rem"><button class="btn primary" id="pdfTest">⬇ Scarica un PDF di prova</button><span class="small muted" id="pdfTestMsg"></span></div>

    <h2 id="sez-dati">Backup e dati</h2>
    <div class="card"><p class="small muted">Tutto resta solo in questo browser. Scarica un backup JSON di tanto in tanto e importalo per spostare i dati su un altro dispositivo.</p>
      <div class="row"><button class="btn primary" data-act="export">Esporta backup (JSON)</button><button class="btn" id="imp">Importa backup</button><button class="btn" data-act="csv">Esporta classifica (CSV)</button><a class="btn" href="#/mensili">Report mensili (CSV)</a></div>
      <p class="tiny muted" style="margin-top:.6rem">${store.audits.length} audit salvati${store.lastBackup ? ' · ultimo backup: ' + fmtDateTime(store.lastBackup) : ' · nessun backup ancora'}</p></div>
    <div class="row" style="margin-top:1rem"><button class="btn" data-act="sample">Carica audit di esempio</button><button class="btn danger" id="wipe">Cancella tutti i dati</button></div>
    <p class="tiny muted" style="margin-top:1.5rem">Bozza da rivedere · dati salvati nel browser (localStorage) · nessun server.</p>`;
  const bind = (sel, fn, ev = 'input') => $$(sel).forEach(el => el.addEventListener(ev, () => fn(el)));
  const upd = () => { $('#explain').innerHTML = explainIdoneita(); drawSim(); drawPrev(); };
  bind('#s-eval', el => { s.evaluator = el.value; scheduleSave(); });
  bind('#themeOpts input[name=theme]', el => setTheme(el.value), 'change');
  // requisiti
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
  // non verificato
  bind('input[name=nv]', el => { id.nonVerificato = el.value; scheduleSave(); upd(); }, 'change');
  // fasce
  const thr = () => {
    const m = +$('#t-molto').value, b = +$('#t-buona').value, d = +$('#t-sviluppo').value, msg = $('#t-msg');
    if (m > b && b > d && d > 0 && m <= 100) { Object.assign(s.thresholds, { molto: m, buona: b, sviluppo: d }); msg.textContent = 'Soglie salvate.'; msg.style.color = ''; scheduleSave(); upd(); }
    else { msg.textContent = 'Le soglie devono essere in ordine decrescente (es. 85 > 70 > 50): non salvate.'; msg.style.color = 'var(--bad)'; }
  };
  bind('#t-molto,#t-buona,#t-sviluppo', thr);
  bind('[data-fascia]', el => { id.fasce[el.dataset.fascia] = el.value.trim() || defaultSettings().idoneita.fasce[el.dataset.fascia]; scheduleSave(); upd(); });
  bind('[data-effetto]', el => { id.effetti[el.dataset.effetto] = el.value; scheduleSave(); upd(); }, 'change');
  bind('[data-etichetta]', el => { id.etichette[el.dataset.etichetta] = el.value.trim() || defaultSettings().idoneita.etichette[el.dataset.etichetta]; scheduleSave(); upd(); });
  const minv = v => { v = String(v).trim(); if (v === '') return null; const n = +v; return isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : null; };
  bind('#min-tot', el => { id.minTotale = minv(el.value); scheduleSave(); upd(); });
  bind('#min-area', el => { id.minArea = minv(el.value); scheduleSave(); upd(); });
  // simulatore
  function drawSim() {
    const p = Math.max(0, Math.min(100, +$('#sim-pct').value || 0)) / 100, ap = Math.max(0, Math.min(100, +$('#sim-area').value || 0)) / 100, rq = $('#sim-req').value;
    const d = decide({ pct: p, areas: [{ name: 'area più debole', pct: Math.min(ap, p) }], nNo: rq === 'no' ? 1 : 0, nNv: rq === 'nv' ? 1 : 0, answered: 31, total: 31 });
    const el = $('#sim-out'); el.className = 'status-box ' + d.outcome; el.textContent = d.outcomeText;
  }
  bind('#sim-pct,#sim-area,#sim-req', drawSim, 'input');
  $('#resetId').addEventListener('click', async () => {
    if (await confirmDlg('Ripristinare le regole?', 'Soglie, fasce, esiti, nomi, minimi e gestione di “Non verificato” tornano ai valori originali. I requisiti obbligatori non cambiano.', 'Ripristina', false)) {
      const d = defaultSettings(); s.thresholds = d.thresholds; s.idoneita = d.idoneita; saveNow(); viewSettings(); toast('Regole ripristinate');
    }
  });
  // consigli
  bind('[data-adv]', el => { const [i, bnd] = el.dataset.adv.split('.'); if (el.value === AREAS[i].advice[bnd]) delete s.adviceOv[el.dataset.adv]; else s.adviceOv[el.dataset.adv] = el.value; scheduleSave(); });
  bind('[data-tip]', el => { const c = critById[el.dataset.tip]; if (el.value === c.tip) delete s.tipOv[c.id]; else s.tipOv[c.id] = el.value; scheduleSave(); });
  $$('[data-resetarea]').forEach(b => b.addEventListener('click', async () => {
    const i = +b.dataset.resetarea;
    if (await confirmDlg('Ripristinare i testi?', 'I consigli e i suggerimenti di «' + AREAS[i].name + '» tornano a quelli del foglio Excel.', 'Ripristina', false)) {
      for (let k = 0; k < 4; k++) delete s.adviceOv[i + '.' + k]; CRIT.filter(c => c.area === i).forEach(c => delete s.tipOv[c.id]); saveNow(); viewSettings(); toast('Testi ripristinati');
    }
  }));
  // carta intestata
  function drawPrev() {
    const src = logoSrc(), dark = L.stile === 'scuro';
    $('#lh-prev').innerHTML = `<div class="lh-head ${dark ? 'dark' : ''}">${src ? `<img class="lh-logo lh-${esc(L.logo)}" src="${esc(src)}" alt="">` : '<span class="muted small">(nessun logo)</span>'}<div class="lh-tag">Audit centro coworking partner<br>uso interno</div></div>
      <div class="lh-body muted small">… contenuto del report …</div>
      <div class="lh-foot">${L.footer.trim() ? esc(L.footer).replace(/\n/g, '<br>') : '<span class="muted">(testo a piè di pagina non compilato)</span>'}${L.pagine ? '<div class="tiny muted" style="margin-top:.3rem">Uso interno · pagina 1 di 1</div>' : ''}</div>`;
  }
  bind('#lh-logo', el => { L.logo = el.value; scheduleSave(); drawPrev(); }, 'change');
  bind('#lh-stile', el => { L.stile = el.value; scheduleSave(); drawPrev(); }, 'change');
  bind('#lh-foot', el => { L.footer = el.value; scheduleSave(); drawPrev(); });
  bind('#lh-pag', el => { L.pagine = el.checked; scheduleSave(); drawPrev(); }, 'change');
  $('#lh-file').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try { L.customLogo = await shrinkImage(f); L.logo = 'custom'; saveNow(); viewSettings(); toast('Logo caricato'); }
    catch (err) { toast('Immagine non valida: ' + err.message); }
  });
  $('#pdfTest').addEventListener('click', async () => {
    const msg = $('#pdfTestMsg'); msg.textContent = 'Creo il PDF…';
    try { await AC.pdf.download(sampleAudit(), 'Prova'); msg.textContent = 'PDF scaricato.'; } catch (err) { msg.textContent = 'Errore: ' + err.message; }
  });
  $$('[data-act=goto]').forEach(el => el.addEventListener('click', e => { e.preventDefault(); $(el.getAttribute('href')).scrollIntoView({ behavior: 'smooth' }); }));
  // dati
  $('#imp').addEventListener('click', () => $('#importFile').click());
  $('#wipe').addEventListener('click', async () => {
    if (await confirmDlg('Cancellare tutti i dati?', 'Audit, requisiti e testi personalizzati verranno eliminati da questo dispositivo. Esporta prima un backup se ti serve.', 'Cancella tutto', true)) {
      store = { version: APP_VERSION, settings: defaultSettings(), audits: [], lastBackup: null }; try { localStorage.setItem(THEME_KEY, 'chiaro'); } catch (e) {} applyTheme('chiaro'); saveNow(); viewSettings(); toast('Dati cancellati');
    }
  });
  drawSim(); drawPrev();
}
function shrinkImage(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const w0 = img.naturalWidth || 600, h0 = img.naturalHeight || 200;
      let w = Math.min(900, w0), h = Math.round(h0 * w / w0);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(img, 0, 0, w, h);
      let out = cv.toDataURL('image/png');
      if (out.length > 450000) { w = Math.round(w * .6); h = Math.round(h * .6); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(img, 0, 0, w, h); out = cv.toDataURL('image/png'); }
      URL.revokeObjectURL(url); res(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('formato non leggibile')); };
    img.src = url;
  });
}

/* ------------------------------------------------------------------ REPORT MENSILI (CSV) */
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const monthLabel = ym => { const [y, m] = ym.split('-'); return MESI[+m - 1] + ' ' + y; };
const fmtDateIT = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : iso || ''; };
const decimal = n => n == null ? '' : Math.round(n * 10) / 10;
function monthlyData(ym) {
  const list = store.audits.filter(a => (a.date || '').slice(0, 7) === ym)
    .sort((x, y) => x.date.localeCompare(y.date) || x.center.name.localeCompare(y.center.name)).map(a => ({ a, c: compute(a) }));
  const withPct = list.filter(x => x.c.pct != null);
  const avg = arr => arr.length ? arr.reduce((p, q) => p + q, 0) / arr.length : null;
  const count = f => list.filter(f).length;
  const centers = new Set(list.map(x => centerKey(x.a) || x.a.id));
  const areaAvg = AREAS.map((ar, i) => avg(list.filter(x => x.c.areas[i].pct != null).map(x => x.c.areas[i].pct * 100)));
  const reqStats = S().requisiti.map(r => ({ text: r.text, no: list.filter(x => x.c.reqs.find(q => q.id === r.id).v === 'no').length, nv: list.filter(x => !x.c.reqs.find(q => q.id === r.id).v).length }));
  const critAvg = CRIT.map(cr => ({ cr, m: avg(list.map(x => x.a.scores[cr.id]).filter(v => typeof v === 'number')) })).filter(x => x.m != null).sort((p, q) => p.m - q.m).slice(0, 5);
  const best = withPct.slice().sort((p, q) => q.c.pct - p.c.pct)[0], worst = withPct.slice().sort((p, q) => p.c.pct - q.c.pct)[0];
  return {
    ym, list, n: list.length, centers: centers.size,
    avgPct: avg(withPct.map(x => x.c.pct * 100)), minPct: worst, maxPct: best,
    idonei: count(x => x.c.verdict === 'idoneo'), condizionati: count(x => x.c.verdict === 'condizionato'),
    non: count(x => x.c.verdict === 'non'), nd: count(x => x.c.verdict === 'nd'), provvisori: count(x => x.c.provisional),
    bands: BANDS.slice().reverse().map(b => ({ label: b.label, n: withPct.filter(x => x.c.lvl && x.c.lvl.key === b.key).length })),
    areaAvg, reqStats, critAvg
  };
}
function monthlyCSV(ym) {
  const M = monthlyData(ym), q = v => { let t = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
  const n = v => v == null ? '' : v, rows = [];
  const R = (...cells) => rows.push(cells.map(c => typeof c === 'number' ? String(c).replace('.', ',') : q(c)).join(';'));
  R('REPORT MENSILE AUDIT COWORKING PARTNER'); R('Mese', monthLabel(ym)); R('Generato il', fmtDateIT(todayISO())); rows.push('');
  R('DETTAGLIO AUDIT DEL MESE');
  R('Centro', 'Indirizzo', 'Referente', 'Data audit', 'Valutatore', 'Voci compilate', '% totale', 'Fascia', 'Idoneità', 'Esito', ...AREAS.map(x => '% ' + x.name), 'Requisiti non rispettati (n)', 'Requisiti non rispettati', 'Requisiti non verificati (n)', 'Requisiti non verificati', 'Voci a 0', 'Voci a 1');
  for (const { a, c } of M.list) {
    const no = c.reqs.filter(r => r.v === 'no'), nv = c.reqs.filter(r => !r.v);
    const vals = Object.values(a.scores).filter(v => typeof v === 'number');
    R(a.center.name, a.center.address, a.center.referent, fmtDateIT(a.date), a.evaluator, c.answered + '/' + c.total, n(c.pct == null ? null : Math.round(c.pct * 100)), c.lvl ? c.lvl.label : '', c.verdictLabel, c.outcomeText,
      ...c.areas.map(x => n(x.pct == null ? null : Math.round(x.pct * 100))), no.length, no.map(r => r.text).join(' | '), nv.length, nv.map(r => r.text).join(' | '), vals.filter(v => v === 0).length, vals.filter(v => v === 1).length);
  }
  if (!M.list.length) R('Nessun audit in questo mese');
  rows.push(''); R('RIEPILOGO DEL MESE'); R('Indicatore', 'Valore');
  R('Audit effettuati', M.n); R('Centri valutati', M.centers);
  R('% totale media', decimal(M.avgPct));
  R('% totale più alta', M.maxPct ? Math.round(M.maxPct.c.pct * 100) + ' — ' + M.maxPct.a.center.name : '');
  R('% totale più bassa', M.minPct ? Math.round(M.minPct.c.pct * 100) + ' — ' + M.minPct.a.center.name : '');
  R(S().idoneita.etichette.idoneo, M.idonei); R(S().idoneita.etichette.condizionato, M.condizionati); R(S().idoneita.etichette.non, M.non); R('Da completare (nessuna voce compilata)', M.nd); R('Di cui con esito provvisorio (voci o requisiti da completare)', M.provvisori);
  rows.push(''); R('AUDIT PER FASCIA', 'N. audit'); M.bands.forEach(b => R(b.label, b.n));
  rows.push(''); R('% MEDIA PER AREA', '% media'); AREAS.forEach((ar, i) => R(ar.name, decimal(M.areaAvg[i])));
  rows.push(''); R('REQUISITI OBBLIGATORI', 'Audit con requisito non rispettato', 'Audit con requisito non verificato'); M.reqStats.forEach(r => R(r.text, r.no, r.nv));
  rows.push(''); R('5 VOCI CON MEDIA PIÙ BASSA', 'Media (0-3)'); M.critAvg.forEach(x => R(x.cr.id + ' ' + x.cr.title, Math.round(x.m * 100) / 100));
  return '\ufeff' + rows.join('\r\n') + '\r\n';
}
function viewMonthly(ymArg) {
  const months = [...new Set(store.audits.map(a => (a.date || '').slice(0, 7)).filter(Boolean))].sort().reverse();
  const ym = /^\d{4}-\d{2}$/.test(ymArg || '') ? ymArg : (months[0] || todayISO().slice(0, 7));
  const M = monthlyData(ym);
  app.classList.add('wide');
  app.innerHTML = `
    <div class="head"><div><h1>Report mensili</h1><p class="muted small">Riepilogo finale del mese in CSV: una riga per ogni audit del mese più un riepilogo con medie, esiti, fasce, aree e requisiti. Il file si apre direttamente in Excel (separatore «;», codifica UTF-8).</p></div></div>
    <div class="card row" style="align-items:flex-end">
      <div><label class="lbl" for="mm">Mese</label><input type="month" id="mm" value="${ym}" style="min-width:12rem"></div>
      <button class="btn primary" id="dlCsv" ${M.n ? '' : 'disabled'}>⬇ Scarica CSV di ${esc(monthLabel(ym))}</button>
      <span class="small muted">${M.n ? M.n + ' audit' : 'Nessun audit in questo mese'}${months.length ? ' · mesi con audit: ' + months.slice(0, 6).map(m => '<a href="#/mensili/' + m + '">' + monthLabel(m) + '</a>').join(', ') : ''}</span>
    </div>
    ${M.n ? `
    <div class="kpis">
      <div class="kpi"><b>${M.n}</b><span>audit (${M.centers} centri)</span></div>
      <div class="kpi"><b>${M.avgPct == null ? '—' : Math.round(M.avgPct) + '%'}</b><span>% media</span></div>
      <div class="kpi"><b>${M.idonei + M.condizionati}</b><span>idonei${M.condizionati ? ' (' + M.condizionati + ' con condizioni)' : ''}</span></div>
      <div class="kpi"><b>${M.non}</b><span>non idonei</span></div>
      <div class="kpi"><b>${M.provvisori}</b><span>con esito provvisorio</span></div></div>
    <div class="tablewrap"><table class="mt"><thead><tr><th>Centro</th><th>Data</th><th>Valutatore</th><th>%</th><th>Fascia</th><th>Idoneità</th><th>Req. No</th><th>Req. n.v.</th></tr></thead><tbody>
      ${M.list.map(({ a, c }) => `<tr><td><a href="#/report/${a.id}">${esc(a.center.name || 'Centro senza nome')}</a></td><td>${fmtDateIT(a.date)}</td><td>${esc(a.evaluator)}</td><td><b>${pctTxt(c.pct)}</b></td><td>${c.lvl ? esc(c.lvl.short) : '—'}</td><td>${outcomeBadge(c)}</td><td>${c.nNo}</td><td>${c.nNv}</td></tr>`).join('')}</tbody></table></div>
    <p class="small muted">Il CSV include inoltre la % di ogni area, i requisiti non rispettati/non verificati (con testo) e il riepilogo del mese.</p>` : ''}`;
  $('#mm').addEventListener('change', e => { if (/^\d{4}-\d{2}$/.test(e.target.value)) location.hash = '#/mensili/' + e.target.value; });
  $('#dlCsv').addEventListener('click', () => { download('report-mensile-' + ym + '.csv', monthlyCSV(ym), 'text/csv;charset=utf-8'); toast('CSV scaricato'); });
}

/* ------------------------------------------------------------------ boot */
Object.assign(AC, { S, store: () => store, themePref, effectiveTheme, setTheme, applyTheme, cycleTheme, compute, decide, band, BANDS, reportModel, logoSrc, pctTxt, fmtDate, fmtDateTime, fmtDateIT, esc, norm, CRIT, AREAS, critById, advice, tip, toast, findAudit, persist, refreshLive: a => refreshLive(a), currentAudit: () => currentAuditId && findAudit(currentAuditId), sampleAudit, monthlyCSV, monthlyData, download, warnings, trendHTML, dialog, todayISO, cid });
window.__audit = AC; // utile per i test
function boot() {
  load();
  applyTheme(themePref());
  const tb = $('#themeBtn'); if (tb) tb.addEventListener('click', cycleTheme);
  if (!location.hash) history.replaceState(null, '', '#/');
  route();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
