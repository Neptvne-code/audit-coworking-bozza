/* Dettatura vocale (Web Speech API, it-IT) e "Compila da dettatura" con regole semplici. */
(function () {
'use strict';
const AC = window.AC;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = AC.esc;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const SUPPORT_OK = 'Dettatura vocale disponibile (italiano). Funziona in Chrome, Edge e Safari; richiede il permesso del microfono. Chrome ed Edge inviano l\'audio al servizio di riconoscimento del produttore del browser.';
const SUPPORT_KO = 'Questo browser non supporta il riconoscimento vocale (succede ad esempio con Firefox). Usa Chrome, Edge o Safari, oppure il microfono della tastiera del telefono: il testo dettato finisce comunque nel campo.';

/* ---------------------------------------------------------------- dettatura in un campo */
let cur = null; // { target, el, rec, base, committed, session, wanted, errored, restarts }
const supportNote = () => SR ? SUPPORT_OK : SUPPORT_KO;
function elFor(target) {
  if (target === 'story') return $('#f-story');
  if (target === 'dict') return $('#dictTxt');
  if (target.startsWith('note:')) return $('[data-note="' + target.slice(5) + '"]');
  return null;
}
function say(target, text, kind) {
  const m = $('[data-voicemsg="' + target + '"]'); if (!m) { if (text && target !== 'dict') AC.toast(text); return; }
  m.textContent = text || ''; m.style.color = kind === 'err' ? 'var(--bad)' : kind === 'rec' ? 'var(--accent-d)' : 'var(--muted)';
}
function setBtn(target, on) {
  $$('.mic').forEach(b => { const me = b.dataset.target === target; b.classList.toggle('rec', on && me); b.setAttribute('aria-pressed', String(on && me)); });
}
function join(base, add) {
  add = add.trim(); if (!add) return base;
  if (!base) return add.charAt(0).toUpperCase() + add.slice(1);
  const sep = /\s$/.test(base) ? '' : ' ';
  const cap = /[.!?]\s*$/.test(base) ? add.charAt(0).toUpperCase() + add.slice(1) : add;
  return base + sep + cap;
}
function write() {
  if (!cur) return;
  cur.el.value = join(cur.base, (cur.committed + ' ' + cur.session).trim());
  cur.el.dispatchEvent(new Event('input', { bubbles: true }));
}
function stop() {
  if (!cur) return;
  const c = cur; c.wanted = false;
  try { c.rec.stop(); } catch (e) { }
  finish(c);
}
function finish(c) {
  if (cur !== c) return;
  c.committed = (c.committed + ' ' + c.session).trim(); c.session = '';
  write(); cur = null; setBtn(c.target, false);
  if (!c.errored) say(c.target, c.committed ? 'Dettatura terminata.' : '', 'info');
}
function start(target) {
  const el = elFor(target);
  if (!SR) { say(target, SUPPORT_KO, 'err'); if (target === 'dict') AC.toast('Riconoscimento vocale non supportato da questo browser'); return; }
  if (!el) return;
  if (cur) stop();
  const rec = new SR();
  rec.lang = 'it-IT'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
  const c = cur = { target, el, rec, base: el.value, committed: '', session: '', wanted: true, errored: false, restarts: 0, t0: Date.now() };
  rec.onstart = () => { setBtn(target, true); say(target, '● In ascolto… parla ora; tocca di nuovo il microfono per fermare.', 'rec'); };
  rec.onresult = e => {
    if (cur !== c) return;
    c.session = Array.from(e.results).map(r => r[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
    write();
  };
  rec.onerror = e => {
    const msgs = {
      'not-allowed': 'Permesso al microfono negato. Consentilo dall\'icona a sinistra dell\'indirizzo (o nelle impostazioni del sito) e riprova.',
      'service-not-allowed': 'Il browser non consente il riconoscimento vocale su questo sito o dispositivo (su iPhone attiva la dettatura in Impostazioni › Generali › Tastiera).',
      'audio-capture': 'Nessun microfono trovato o utilizzabile.',
      'network': 'Il servizio di riconoscimento vocale non è raggiungibile: controlla la connessione a internet.',
      'language-not-supported': 'Lingua italiana non supportata dal riconoscimento vocale di questo browser.'
    };
    if (e.error === 'no-speech') { say(target, 'Non ho sentito nulla: parla più vicino al microfono.', 'err'); return; }
    if (e.error === 'aborted') return;
    c.errored = true; c.wanted = false;
    say(target, msgs[e.error] || ('Errore del riconoscimento vocale (' + e.error + ').'), 'err');
  };
  rec.onend = () => {
    if (cur !== c) return;
    c.committed = (c.committed + ' ' + c.session).trim(); c.session = '';
    if (c.wanted && !c.errored && c.restarts < 60 && Date.now() - c.t0 < 10 * 60 * 1000) {
      c.restarts++; setTimeout(() => { try { if (cur === c) rec.start(); } catch (e) { finish(c); } }, 200);
    } else finish(c);
  };
  try { rec.start(); } catch (e) { cur = null; say(target, 'Impossibile avviare il microfono: ' + e.message, 'err'); }
}
function toggle(target) { if (cur && cur.target === target) stop(); else start(target); }

/* ---------------------------------------------------------------- parser "compila da dettatura" */
const KW = {
  1: ['pulizia', 'pulizie', 'ordine', 'pulito', 'ambienti puliti'],
  2: ['manutenzione', 'stato manutentivo', 'manutentivo', 'pavimenti', 'infissi'],
  3: ['ingresso', 'accoglienza', 'segnaletica', 'immagine', 'insegna'],
  4: ['illuminazione', 'climatizzazione', 'ricambio aria', 'ricambio d aria', 'temperatura', 'aria condizionata'],
  5: ['break', 'break area', 'area break', 'aree comuni', 'area comune', 'zona break'],
  6: ['uffici privati', 'ufficio privato', 'uffici', 'capienze'],
  7: ['qualita uffici', 'qualita degli uffici', 'comfort uffici'],
  8: ['arredi uffici', 'uffici arredati', 'ufficio arredato', 'uffici pronti'],
  9: ['serrature', 'controllo accessi', 'custodia', 'armadietti', 'chiavi'],
  10: ['open space', 'postazioni condivise', 'coworking condiviso', 'postazioni', 'postazione'],
  11: ['qualita postazioni', 'scrivanie', 'sedute ergonomiche', 'ergonomia'],
  12: ['privacy', 'rumore', 'acustica', 'comfort acustico', 'distanza postazioni'],
  13: ['formule', 'flessibilita', 'utilizzo flessibile', 'giornaliero', 'abbonamenti', 'carnet'],
  14: ['sale riunioni', 'sala riunioni', 'sale riunione', 'riunioni'],
  15: ['dimensioni sale', 'sale diverse', 'sale di dimensioni diverse', 'capienza sale'],
  16: ['dotazioni sale', 'proiettore', 'schermo', 'videoconferenza', 'lavagna', 'audio'],
  17: ['arredi sale', 'comfort sale', 'acustica sale'],
  18: ['corsi', 'eventi', 'formazione', 'spazio eventi', 'sala eventi', 'spazi eventi'],
  19: ['wifi', 'wi fi', 'connessione', 'internet', 'rete ospiti'],
  20: ['prese', 'cablaggio', 'dotazioni tecnologiche', 'tecnologia'],
  21: ['stampante', 'stampa', 'fotocopiatrice', 'scanner'],
  22: ['reception', 'presidio', 'orari', 'segreteria'],
  23: ['ospiti', 'accoglienza clienti', 'corrispondenza', 'pacchi', 'posta'],
  24: ['servizi accessori', 'coffee point', 'caffe', 'cucina', 'locker', 'distributori', 'acqua'],
  25: ['prenotazione', 'prenotazioni', 'tariffe', 'regolamento', 'listino', 'prezzi'],
  26: ['parcheggio', 'parcheggi', 'trasporto pubblico', 'mezzi pubblici', 'raggiungere', 'raggiungibilita', 'posizione'],
  27: ['accessibilita', 'disabili', 'rampa', 'barriere architettoniche', 'barriere', 'servizi igienici', 'bagni', 'bagno', 'toilette'],
  28: ['sicurezza', 'antincendio', 'emergenze', 'emergenza', 'estintori', 'badge', 'uscite emergenza'],
  29: ['organizzazione', 'procedure', 'referente'],
  30: ['condividere standard', 'condivisione', 'collaborazione', 'partnership', 'disponibilita rete', 'disponibilita'],
  31: ['potenziale commerciale', 'potenziale', 'coerenza offerta', 'offerta', 'posizionamento', 'target']
};
const NUMW = { zero: 0, uno: 1, due: 2, tre: 3 };
const QUAL = {
  3: ['ottimo', 'ottima', 'ottimi', 'ottime', 'eccellente', 'perfetto', 'perfetta', 'impeccabile'],
  2: ['adeguato', 'adeguata', 'adeguati', 'adeguate', 'buono', 'buona', 'buoni', 'buone', 'sufficiente', 'discreto', 'discreta', 'ok'],
  1: ['carente', 'carenti', 'scarso', 'scarsa', 'insufficiente', 'mediocre', 'migliorabile'],
  0: ['assente', 'assenti', 'inesistente', 'inesistenti', 'pessimo', 'pessima', 'inadeguato', 'inadeguata', 'manca', 'mancano']
};
const QUALMAP = {}; Object.entries(QUAL).forEach(([v, ws]) => ws.forEach(w => QUALMAP[w] = +v));
const FILL = new Set(['voto', 'punteggio', 'punti', 'punto', 'a', 'di', 'da', 'con', 'e', 'pari', 'vale', 'il', 'la', 'lo', 'l', 'un', 'del', 'dato', 'assegno', 'metto', 'do', 'valutazione', 'uguale', 'e', 'sta', 'sono', 'era', 'stato']);
const PREFIXV = new Set(['voto', 'punteggio', 'valutazione', 'metto', 'do', 'diamo', 'assegno']);
const PREPS = new Set(['a', 'al', 'alla', 'allo', 'ai', 'alle', 'per', 'su', 'di', 'della', 'del', 'sulla', 'sul', 'in']);
const NOTEW = new Set(['nota', 'note', 'appunto', 'appunti']);

function cmap(text) { // normalizza carattere per carattere (mantiene le posizioni)
  let out = '';
  for (const ch of text) { const r = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); out += r.length === 1 ? r : (r[0] || ' '); }
  return out.length === text.length ? out : text.toLowerCase();
}
function tokenize(text) {
  const n = cmap(text), toks = [], re = /[a-z0-9]+/g; let m;
  while ((m = re.exec(n))) toks.push({ t: m[0], s: m.index, e: m.index + m[0].length });
  return { n, toks };
}
const PHRASES = []; Object.entries(KW).forEach(([id, list]) => list.forEach(p => PHRASES.push({ id: +id, w: tokenize(p).toks.map(x => x.t), p })));
PHRASES.sort((a, b) => b.w.length - a.w.length || b.p.length - a.p.length);

function sentenceBounds(text) {
  const b = [], re = /[.;!?\n]/g; let m;
  while ((m = re.exec(text))) {
    const i = m.index;
    if (text[i] === '.' && (/(^|[^A-Za-z])[A-Za-z]$/.test(text.slice(Math.max(0, i - 2), i)) || /\d$/.test(text.slice(0, i)) && /^\d/.test(text.slice(i + 1)))) continue; // "n.a." e decimali
    b.push(i);
  }
  return b;
}
function scoreAt(toks, j) {
  const t = toks[j]; if (!t) return null;
  if (/^\d+$/.test(t.t)) { const v = +t.t; return v <= 3 ? { v, len: 1, how: 'cifra' } : { bad: v, len: 1 }; }
  if (t.t in NUMW) return { v: NUMW[t.t], len: 1, how: 'parola' };
  if (t.t === 'na' || (t.t === 'n' && toks[j + 1] && toks[j + 1].t === 'a')) return { v: 'na', len: t.t === 'na' ? 1 : 2, how: 'N.A.' };
  if (t.t === 'non') {
    const t1 = toks[j + 1]; if (!t1) return null;
    if (t1.t === 'applicabile') return { v: 'na', len: 2, how: 'N.A.' };
    if (['adeguato', 'adeguata', 'presente', 'presenti', 'adeguati', 'adeguate'].includes(t1.t)) return { v: 0, len: 2, how: 'a parole ("' + t.t + ' ' + t1.t + '")' };
    if (t1.t === 'c' && toks[j + 2] && toks[j + 2].t === 'e') return { v: 0, len: 3, how: 'a parole ("non c\'è")' };
  }
  if (t.t in QUALMAP) return { v: QUALMAP[t.t], len: 1, how: 'a parole ("' + t.t + '")' };
  return null;
}
function parseDictation(text, audit) {
  const { toks } = tokenize(text), bounds = sentenceBounds(text);
  const sentOf = pos => { let k = 0; while (k < bounds.length && bounds[k] < pos) k++; return k; };
  const sentEnd = k => k < bounds.length ? bounds[k] : text.length;
  // 1. candidati
  const cand = []; // {i, j(end token idx exclusive), id, kind}
  for (let i = 0; i < toks.length;) {
    const t = toks[i].t; let m;
    if ((m = /^cr0*(\d{1,2})$/.exec(t)) && +m[1] >= 1 && +m[1] <= 31) { cand.push({ i, j: i + 1, id: +m[1], kind: 'id' }); i++; continue; }
    if ((t === 'cr' || t === 'criterio' || t === 'codice') && toks[i + 1] && /^0*\d{1,2}$/.test(toks[i + 1].t) && +toks[i + 1].t >= 1 && +toks[i + 1].t <= 31) { cand.push({ i, j: i + 2, id: +toks[i + 1].t, kind: 'id' }); i += 2; continue; }
    const ph = PHRASES.find(p => p.w.every((w, k) => toks[i + k] && toks[i + k].t === w));
    if (ph) { cand.push({ i, j: i + ph.w.length, id: ph.id, kind: 'kw' }); i += ph.w.length; continue; }
    i++;
  }
  // 2. risoluzione del voto
  const used = new Set(), items = [], bad = [];
  const resolved = [];
  cand.forEach((c, ci) => {
    const nextStart = ci + 1 < cand.length ? cand[ci + 1].i : toks.length;
    const sent = sentOf(toks[c.i].s);
    let sc = null, k = c.j, lastTok = c.j - 1, noteFlag = false;
    // note esplicite
    let kk = c.j; while (toks[kk] && (FILL.has(toks[kk].t) || toks[kk].t === 'a') && kk < c.j + 2) kk++;
    // voto dopo la parola chiave
    for (let step = 0; step < 4 && k < toks.length && k < nextStart + 0 && sentOf(toks[k].s) === sent; step++) {
      const s = scoreAt(toks, k);
      if (s) { if (!used.has(k)) sc = Object.assign({ at: k }, s); break; }
      if (FILL.has(toks[k].t)) { k++; continue; }
      if (NOTEW.has(toks[k].t)) { noteFlag = true; lastTok = k; }
      break;
    }
    if (sc && sc.bad != null) { bad.push({ id: c.id, v: sc.bad }); sc = null; }
    if (sc) { for (let q = sc.at; q < sc.at + sc.len; q++) used.add(q); lastTok = sc.at + sc.len - 1; }
    // voto prima ("voto 2 alla pulizia")
    if (!sc && c.kind !== 'xx') {
      let b = c.i - 1; while (b >= 0 && PREPS.has(toks[b].t) && sentOf(toks[b].s) === sent) b--;
      if (b >= 0 && sentOf(toks[b].s) === sent && !used.has(b)) {
        // cerca score che termina in b
        for (const len of [3, 2, 1]) {
          const st = b - len + 1; if (st < 0) continue;
          const s = scoreAt(toks, st);
          if (s && s.len === len && s.bad == null && st > 0 && PREFIXV.has(toks[st - 1].t) && !used.has(st)) { sc = Object.assign({ at: st }, s); for (let q = st; q < st + len; q++) used.add(q); lastTok = c.j - 1; break; }
        }
      }
    }
    if (!sc && !noteFlag) {
      // nota esplicita senza voto: "CR-027 nota ...", "appunto accessibilità: ..."
      const nx = toks[c.j]; const pv = toks[c.i - 1];
      if (nx && NOTEW.has(nx.t) && sentOf(nx.s) === sent) { noteFlag = true; lastTok = c.j; }
      else if (pv && NOTEW.has(pv.t) && sentOf(pv.s) === sent) { noteFlag = true; lastTok = c.j - 1; }
    }
    if (sc || noteFlag) resolved.push({ c, sc, noteFlag, lastTok, sent });
  });
  // 3. note: testo dopo il voto fino alla prossima voce risolta o fine frase
  resolved.forEach((r, ri) => {
    const from = toks[r.lastTok].e;
    const nextR = resolved[ri + 1];
    let to = sentEnd(r.sent);
    if (nextR && toks[nextR.c.i].s < to) to = toks[nextR.c.i].s;
    // se il prossimo è "voto 2 alla X" il voto precede la parola chiave
    if (nextR && nextR.sc && nextR.sc.at < nextR.c.i) { const st = toks[nextR.sc.at - 1] ? toks[nextR.sc.at - 1].s : toks[nextR.sc.at].s; if (st < to && st > from) to = st; }
    let note = text.slice(from, Math.max(from, to)).replace(/^[\s,:;\-–—]+/, '').replace(/^(nota|note|appunto|appunti)\b[\s:,\-–—]*/i, '').replace(/\s+(e|poi|invece|mentre|ancora|inoltre)$/i, '').replace(/[\s,:;\-–—]+$/, '').trim();
    if (note.length < 3 || /^\d+$/.test(note)) note = '';
    const id = 'CR-' + String(r.c.id).padStart(3, '0');
    const phrase = text.slice(toks[r.c.i].s, toks[r.c.j - 1].e);
    if (!note && r.sc == null) return;
    items.push({ id, score: r.sc ? r.sc.v : undefined, how: r.sc ? r.sc.how : '', phrase, note, dup: false });
  });
  // duplicati: vince l'ultimo
  const seen = {}; items.forEach((it, i) => { if (seen[it.id] != null) { items[seen[it.id]].drop = true; it.dup = true; } seen[it.id] = i; });
  const final = items.filter(x => !x.drop);
  // frasi non riconosciute
  const resolvedSents = new Set(resolved.map(r => r.sent)), unknown = [];
  let startPos = 0;
  for (let k = 0; k <= bounds.length; k++) {
    const end = k < bounds.length ? bounds[k] : text.length, seg = text.slice(startPos, end).trim();
    if (seg.length > 3 && !resolvedSents.has(k) && /[a-zA-ZÀ-ÿ]{3}/.test(seg)) unknown.push(seg);
    startPos = end + 1;
  }
  return { items: final, unknown, bad };
}

/* ---------------------------------------------------------------- finestra di conferma */
function openDictation(a) {
  if (!a) return;
  const d = $('#dlg');
  d.classList.add('wide');
  d.innerHTML = `<h3>Compila da dettatura</h3>
    <p class="small muted">Detta (o incolla) un unico messaggio con i voti e, se vuoi, le note. Esempio: <i>«Pulizia 2. Wifi tre, ma cade spesso. CR-027 1, due gradini senza rampa. Reception 3.»</i><br>Parole riconosciute: nome della voce (pulizia, wifi, reception, accessibilità…) oppure «CR-027» / «criterio 27», seguito da un voto 0-3 (cifra o parola) oppure «N.A.». Prima di applicare vedrai tutto e potrai correggere.</p>
    <div class="ta-wrap"><textarea id="dictTxt" rows="6" placeholder="Detta o scrivi qui…"></textarea>
      <button type="button" class="mic" data-act="mic" data-target="dict" aria-label="Detta" title="Detta con la voce">${$('.mic') ? $('.mic').innerHTML : ''}</button></div>
    <div class="voice-msg small" data-voicemsg="dict" role="status"></div>
    <p class="tiny muted">${esc(supportNote())}</p>
    <div class="row" style="justify-content:flex-start"><button class="btn primary" id="dictGo">Analizza</button><button class="btn" id="dictCancel">Chiudi</button></div>
    <div id="dictOut"></div>`;
  const close = () => { stop(); d.close(); d.classList.remove('wide'); };
  d.onclose = () => { stop(); d.classList.remove('wide'); };
  d.oncancel = () => { stop(); };
  d.onclick = e => {
    const mb = e.target.closest('.mic'); if (mb) { toggle('dict'); return; }
    if (e.target.id === 'dictCancel') close();
    if (e.target.id === 'dictGo') analyze();
    if (e.target.id === 'dictApply') apply();
  };
  let last = null;
  function analyze() {
    if (cur) stop();
    const text = $('#dictTxt').value.trim(), out = $('#dictOut');
    if (!text) { out.innerHTML = '<p class="small" style="color:var(--bad)">Scrivi o detta prima qualcosa.</p>'; return; }
    last = AC.parseDictation(text, a);
    const P = last;
    if (!P.items.length) { out.innerHTML = '<div class="status-box warn" style="margin-top:1rem">Non ho trovato voci con un voto. Prova con «pulizia 2», «wifi tre» o «CR-027 1».</div>' + (P.unknown.length ? unknownHTML(P) : ''); return; }
    out.innerHTML = `<h4 style="margin:1rem 0 .4rem">Da applicare (${P.items.length})</h4>
      <div class="tablewrap"><table class="mt dict"><thead><tr><th></th><th>Voce</th><th>Voto</th><th>Nota</th></tr></thead><tbody>
      ${P.items.map((it, i) => {
        const c = AC.critById[it.id], curS = a.scores[it.id], curN = (a.notes[it.id] || '').trim();
        const curTxt = curS === undefined || curS === null ? '' : (curS === 'na' ? 'N.A.' : curS);
        return `<tr data-i="${i}"><td><input type="checkbox" class="dk" checked aria-label="Applica ${it.id}"></td>
          <td><b>${it.id}</b> ${esc(c.title.slice(0, 60))}<div class="tiny muted">capito: «${esc(it.phrase)}»${it.how ? ' · ' + esc(it.how) : ''}${it.dup ? ' · detta più volte: vale l\'ultima' : ''}</div></td>
          <td><select class="ds" aria-label="Voto ${it.id}"><option value="">(invariato)</option>${[0, 1, 2, 3].map(v => `<option value="${v}" ${it.score === v ? 'selected' : ''}>${v}</option>`).join('')}<option value="na" ${it.score === 'na' ? 'selected' : ''}>N.A.</option></select>
            ${curTxt !== '' && it.score !== undefined ? `<div class="tiny ${String(curTxt) !== String(it.score === 'na' ? 'N.A.' : it.score) ? 'down' : 'muted'}">ora: ${curTxt}</div>` : ''}</td>
          <td><input type="text" class="dn" value="${esc(it.note)}" aria-label="Nota ${it.id}" placeholder="(nessuna nota)">${curN && it.note ? `<div class="tiny muted">c'è già: «${esc(curN.slice(0, 60))}» — la nuova sarà aggiunta</div>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div>
      ${P.bad.length ? `<p class="small down">Voti fuori scala ignorati (solo 0–3): ${P.bad.map(b => 'CR-' + String(b.id).padStart(3, '0') + ' → ' + b.v).join(', ')}.</p>` : ''}
      ${P.unknown.length ? unknownHTML(P) : ''}
      <div class="row" style="margin-top:1rem"><button class="btn primary" id="dictApply">Applica selezionati</button></div>`;
  }
  function unknownHTML(P) {
    return `<label class="radio" style="margin-top:.8rem"><input type="checkbox" id="dictStory" checked><span>Aggiungi al <b>racconto della visita</b> le frasi senza voto:<br><span class="small muted">${P.unknown.map(u => '«' + esc(u) + '»').join(' ')}</span></span></label>`;
  }
  function apply() {
    let nS = 0, nN = 0;
    $$('#dictOut tr[data-i]').forEach(tr => {
      if (!$('.dk', tr).checked) return;
      const it = last.items[+tr.dataset.i], sv = $('.ds', tr).value, nt = $('.dn', tr).value.trim();
      if (sv !== '') { a.scores[it.id] = sv === 'na' ? 'na' : +sv; nS++; }
      if (nt) {
        const old = (a.notes[it.id] || '').trim();
        a.notes[it.id] = old && !old.includes(nt) ? old + ' · ' + nt : (old || nt); nN++;
        const ta = $('[data-note="' + it.id + '"]'); if (ta) ta.value = a.notes[it.id];
      }
    });
    const st = $('#dictStory');
    if (st && st.checked && last.unknown.length) {
      a.story = (a.story ? a.story.replace(/\s+$/, '') + ' ' : '') + last.unknown.join('. ').replace(/\.?$/, '.');
      const ta = $('#f-story'); if (ta) ta.value = a.story;
    }
    AC.persist(a); AC.refreshLive(a);
    close(); AC.toast('Applicati ' + nS + ' voti e ' + nN + ' note');
  }
  d.showModal();
  if (!SR) $('#dictTxt').placeholder = 'Il riconoscimento vocale non è disponibile: scrivi o incolla qui il testo.';
  $('#dictTxt').focus();
}

AC.parseDictation = parseDictation;
AC.voice = { supported: !!SR, supportNote, toggle, stop, start, openDictation };
})();
