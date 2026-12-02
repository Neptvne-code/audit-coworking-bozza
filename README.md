# Audit Coworking Partner — bozza

App web statica (HTML/CSS/JS, nessun backend) per compilare gli audit dei centri coworking partner.
I dati restano nel browser (localStorage); backup/ripristino tramite file JSON.

- Criteri, livelli e suggerimenti: dal foglio Excel (31 voci, 8 aree, 5 requisiti obbligatori, soglie 85/70/50).
- Impostazioni → Idoneità: requisiti, gestione di «Non verificato», fasce/soglie/nomi, minimi facoltativi.
- Dettatura vocale (Web Speech API it-IT) e «Compila da dettatura» (`voice.js`).
- PDF su carta intestata con jsPDF (`pdf.js`, `vendor/jspdf.umd.min.js`, MIT) e loghi in `img/`.
- Report mensili in CSV (`;` + UTF-8 BOM).
- `public/` contiene tutto il sito, nessuna build. In locale: `cd public && python3 -m http.server`.

Bozza da rivedere.
