// 21b · Controlla le schede — guarda ogni scheda prodotto del marketplace e dice cosa non combacia.
//
// Perché (Nicola, 9/12/2026): «analizzare ogni singolo prodotto dentro il marketplace, ogni cosa che c'è dentro la
// scheda del prodotto, e controllare che tutto combaci e sia giusto». Il server dell'AD è spento dal 24/11: la
// supervisione dei dati mancanti (ad-mycity, cervello/supervisione-negozi.mjs) non gira più da sola. Il guardiano del
// database (migrazione 363) ferma un alimento senza allergeni solo quando lo si salva: i prodotti entrati prima
// restano in vendita senza. Il 9/12 erano 3 su 4 nella categoria Alimentari.
//
// Cosa guarda, per ogni scheda: nome, prezzo (anche quello scritto nel nome), prezzo barrato, descrizione, foto
// (si aprono? sono immagini? doppie? la stessa in due schede?), testo alternativo, categoria (e se un prodotto simile
// sta in una categoria più precisa), stato e scorte, unità, condizione, varianti, parole chiave. Per gli alimenti
// anche: allergeni, ingredienti, peso, conservazione, marca, e se combaciano fra loro.
//
// Regole che non si toccano: sola lettura, nessuna IA, nessuna scrittura sul sito. Quello che non si è potuto
// misurare è «non controllato», mai «a posto» e mai «risolto»: un problema già visto resta in memoria finché la sua
// fonte non si rilegge davvero (collaudo del 9/12/2026: una lettura vuota faceva scrivere «tutte combaciano, 2
// risolti»). Il messaggio parte solo quando qualcosa CAMBIA, più un riepilogo il lunedì se restano problemi. La
// memoria si aggiorna dopo che Telegram ha preso il messaggio (nodo «Ricorda»), non prima.

const cfg = $('Config').first().json;
const ADESSO = Date.now();
const numero = (v, seVuoto) => { const n = Number(v); return Number.isFinite(n) ? n : seVuoto; };
const VERO = String(cfg.MODALITA || '').trim().toLowerCase() === 'vero';
const FOTO_MIN_KB = numero(cfg.FOTO_MIN_KB, 15);
const FOTO_MAX_MB = numero(cfg.FOTO_MAX_MB, 8);
const PREZZO_ALTO_ALIMENTI = numero(cfg.PREZZO_ALTO_ALIMENTI, 200);
const MAX_CARATTERI = 3800; // Telegram ne prende 4096

const oraRoma = (campo) => new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', ...campo }).format(new Date(ADESSO));
const SILENZIO = (() => {
  const m = String(cfg.SILENZIO || '').match(/^\s*(\d{1,2})\s*-\s*(\d{1,2})\s*$/);
  if (!m) return false;
  const [da, a] = [Number(m[1]), Number(m[2])];
  if (da > 23 || a > 23 || da === a) return false;
  const ora = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', hourCycle: 'h23' }).format(new Date(ADESSO)));
  return da < a ? ora >= da && ora < a : ora >= da || ora < a;
})();

// ---- le letture (stessa forma del 21) ------------------------------------------------------------
function lettura(nome) {
  if (!$(nome).isExecuted) return { ok: false, righe: [], motivo: 'non eseguita' };
  const j = $(nome).first().json || {};
  if (j.error !== undefined) {
    const m = typeof j.error === 'object' && j.error ? (j.error.message || JSON.stringify(j.error)) : String(j.error);
    return { ok: false, righe: [], motivo: String(m).slice(0, 140) };
  }
  const codice = numero(j.statusCode, 0);
  if (codice < 200 || codice >= 300) {
    const spieg = j.body && typeof j.body === 'object' && j.body.message ? String(j.body.message) : typeof j.body === 'string' ? j.body : '';
    return { ok: false, righe: [], motivo: `risposta ${codice || 'assente'}${spieg ? ': ' + spieg.slice(0, 80) : ''}` };
  }
  let righe = j.body;
  if (typeof righe === 'string') { try { righe = JSON.parse(righe); } catch { righe = null; } }
  if (!Array.isArray(righe)) return { ok: false, righe: [], motivo: 'la risposta non è un elenco' };
  const cr = String((j.headers || {})['content-range'] || '');
  const totale = cr.includes('/') ? numero(cr.split('/')[1], righe.length) : righe.length;
  return { ok: true, righe, totale, parziale: totale > righe.length };
}
const L = {
  prodotti: lettura('Leggi i prodotti'),
  categorie: lettura('Leggi le categorie'),
  negozi: lettura('Leggi i negozi'),
  varianti: lettura('Leggi le varianti'),
};
const memoria = $getWorkflowStaticData('global');
// Zero schede lette è una lettura sbagliata (chiave, permessi), non un catalogo vuoto: il 9/12 erano 8, e un marketplace
// senza prodotti non dice «tutte combaciano» (collaudo: anche al primo giro, senza memoria).
if (L.prodotti.ok && !L.prodotti.righe.length) {
  const ieri = numero(memoria.ultimo_numero_schede, 0);
  L.prodotti = { ok: false, righe: [], motivo: `0 schede lette${ieri ? `, l'ultima volta erano ${ieri}` : ''}` };
}
const gap = [];
for (const [k, l] of Object.entries(L)) {
  if (!l.ok) gap.push(`${k}: non letti (${l.motivo})`);
  else if (l.parziale) gap.push(`${k}: letti ${l.righe.length} su ${l.totale}`);
}

// ---- le foto (dal nodo che le apre) --------------------------------------------------------------
const fotoInfo = new Map(); // url → { stato, tipo, byte, etag } | { errore: true }
let fotoNonControllate = 0;
let fotoOltre = 0;
if ($('Elenca le foto').isExecuted && $('Controlla le foto').isExecuted) {
  const elenco = $('Elenca le foto').all();
  const risposte = $('Controlla le foto').all();
  // n8n dà un elemento in uscita per ogni elemento in entrata, nello stesso ordine. Se i conti non tornano, nessuna
  // risposta si attribuisce a una foto sbagliata: tutte «non aperte».
  const allineate = risposte.length === elenco.length;
  elenco.forEach((e, i) => {
    const d = e.json || {};
    if (d.salta || !d.url) return;
    fotoOltre = Math.max(fotoOltre, numero(d.oltre, 0));
    const r = allineate ? ((risposte[i] && risposte[i].json) || {}) : { error: 'risposte non allineate' };
    const h = r.headers || {};
    if (r.error !== undefined || !numero(r.statusCode, 0)) { fotoInfo.set(d.url, { errore: true }); fotoNonControllate++; return; }
    fotoInfo.set(d.url, {
      stato: numero(r.statusCode, 0),
      tipo: String(h['content-type'] || ''),
      byte: numero(h['content-length'], null),
      etag: String(h.etag || '').replace(/^W\//, '').replace(/"/g, '') || null,
    });
  });
} else if (L.prodotti.ok) {
  gap.push('foto: non aperte');
}
if (fotoOltre) gap.push(`foto: ${fotoOltre} oltre il tetto, non aperte`);
if (fotoNonControllate) gap.push(`foto: ${fotoNonControllate} non aperte (errore di rete)`);

// ---- gli aiuti -----------------------------------------------------------------------------------
const testo = (v) => (v == null ? '' : String(v)).trim();
const minuscolo = (v) => testo(v).toLowerCase();
const attributi = (p) => (p.attributes && typeof p.attributes === 'object' && !Array.isArray(p.attributes) ? p.attributes : {});
// Un elenco vuoto, un oggetto vuoto o un trattino non sono un valore (collaudo: allergeni = [] passava per dichiarato).
const VUOTI = new Set(['', '-', '–', '—', '.', 'n/d', 'nd', 'n.d.', 'null', 'undefined', '[]', '{}']);
const attr = (p, k) => {
  const v = attributi(p)[k];
  if (v == null) return '';
  const t = Array.isArray(v) ? v.map((x) => testo(typeof x === 'object' && x ? JSON.stringify(x) : x)).filter((x) => !VUOTI.has(x.toLowerCase())).join(', ')
    : typeof v === 'object' ? (Object.keys(v).length ? JSON.stringify(v) : '') : testo(v);
  return VUOTI.has(t.toLowerCase()) ? '' : t;
};
const SI = new Set(['true', 'sì', 'si', 'yes', '1', 'vero']);
const NO = new Set(['false', 'no', '0', 'falso']);
const attrSi = (p, k) => SI.has(minuscolo(attr(p, k)));
const attrNo = (p, k) => NO.has(minuscolo(attr(p, k)));
const indirizzo = (x) => (typeof x === 'string' ? x : x && typeof x === 'object' ? (x.url || x.src || '') : '');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const euro = (n) => `${Number(n).toFixed(2).replace('.', ',')} €`;
const tagDi = (p) => (Array.isArray(p.tags) ? p.tags.map((t) => minuscolo(t)).filter(Boolean) : []);
const PAROLE_VUOTE = new Set(['biologico', 'biologica', 'biologici', 'biologiche', 'senza', 'parzialmente', 'scremato', 'scremata',
  'intero', 'intera', 'magro', 'magra', 'fresco', 'fresca', 'freschi', 'classico', 'classica', 'naturale', 'artigianale', 'artigianali',
  'confezione', 'pezzo', 'pezzi', 'grammi', 'alla', 'allo', 'alle', 'agli', 'della', 'delle', 'dello', 'degli', 'dalla', 'nella',
  'con', 'per', 'tipo', 'gusto', 'misto', 'mista', 'grande', 'piccolo', 'piccola', 'speciale', 'offerta', 'nuovo', 'nuova']);

// Le quantità nette: 400g, 1,5 kg, 1.000 g, 1/2 kg, 2 hg, 75 cl, 2 x 125 g (= 250 g). Massa in grammi, volume in ml.
// Si saltano gli intervalli («450-500 g») e i pezzi di una confezione («20 filtri da 2 g», «2 pezzi da 125 g»).
const UNITA = { kg: ['massa', 1000], chili: ['massa', 1000], chilo: ['massa', 1000], hg: ['massa', 100], etti: ['massa', 100], etto: ['massa', 100],
  grammi: ['massa', 1], gr: ['massa', 1], g: ['massa', 1], ml: ['volume', 1], cl: ['volume', 10], dl: ['volume', 100],
  litri: ['volume', 1000], litro: ['volume', 1000], lt: ['volume', 1000], l: ['volume', 1000] };
const RE_QUANTITA = /(?:(\d+)\s*(?:x|×)\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?)\s*(kg|chili|chilo|hg|etti|etto|grammi|gr|g|ml|cl|dl|litri|litro|lt|l)(?![a-zà-ù])/gi;
const leggiNumero = (s) => {
  const t = String(s).replace(/\s/g, '');
  if (t.includes('/')) { const [a, b] = t.split('/').map(Number); return b ? a / b : NaN; }
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  return Number(t.replace(',', '.'));
};
function quantita(s, soloDopoContenitore, conPezzi = false) {
  const out = [];
  const t = String(s || '');
  for (const m of t.matchAll(RE_QUANTITA)) {
    const prima = t.slice(Math.max(0, m.index - 24), m.index).toLowerCase();
    if (/\d\s*[-–]\s*$/.test(prima)) continue; // intervallo
    const pezzo = /\d+\s+[a-zà-ù]+\s+da\s*$/.test(prima); // pezzi di una confezione
    if (pezzo && !conPezzi) continue;
    if (soloDopoContenitore && !/(\bda\s*$|confezion|vasett|bottigli|barattol|format|peso|pesa|nett|brick|pacc|sacchett|vaschett|lattin|busta|scatol)/.test(prima)) continue;
    const v = leggiNumero(m[2]) * (m[1] ? Number(m[1]) : 1);
    const [dim, per] = UNITA[m[3].toLowerCase()];
    if (!Number.isFinite(v) || v <= 0) continue;
    out.push({ dim, v: v * per, scritto: m[0].trim(), pezzo });
  }
  return out;
}
const uguali = (a, b) => a.dim === b.dim && Math.abs(a.v - b.v) <= Math.max(1, 0.02 * Math.max(a.v, b.v));

// I 14 allergeni (Reg. UE 1169/2011, allegato II): come si riconoscono negli ingredienti (`ingr`, dopo `togli`) e nel
// campo allergeni (`campo`, oppure le stesse parole degli ingredienti: «Farro», «Cozze», «E220», «Tahina»).
const NON_ANIMALE = '(?!capra|pecora|bufala|vacca|mucca|asina)[a-zà-ù]+';
const ALLERGENI = [
  { id: 'glutine', nome: 'glutine',
    ingr: /\b(grano|frumento|orzo|segale|avena|farro|kamut|spelta|glutine|semola|semolin\w*|seitan|malto|pangrattat\w*|cous ?cous|bulgur|crusca|triticale|grani antichi|pasta)\b|farin[ae] (?:di (?:grano|frumento|farro|orzo|segale|avena|kamut|spelta)|(?:tipo )?0{1,2}\b|integrale)/,
    togli: /grano saraceno|senza glutine|privo di glutine|priva di glutine|semol\w* di (mais|riso)|malto di (mais|riso)|pasta di (mandorl\w*|nocciol\w*|pistacch\w*|sesamo|olive|acciug\w*|zucchero|cacao|arachid\w*)/g,
    campo: /glutine|frumento|grano|cereal/ },
  { id: 'crostacei', nome: 'crostacei', ingr: /\b(gamber\w*|scamp\w*|aragost\w*|astic\w*|granchi\w*|crostace\w*|mazzancoll\w*|canocch\w*|krill)/, campo: /crostace/ },
  { id: 'uova', nome: 'uova', ingr: /\b(uovo|uova|tuorl\w*|albume)\b/, togli: /senza uova|senza uovo/g, campo: /uov/ },
  { id: 'pesce', nome: 'pesce', ingr: /\b(pesce|pesci|acciug\w*|alici|tonno|salmone|merluzz\w*|baccal\w*|sgombr\w*|sardin\w*|colatura|trota|branzino|orata|spigola|sogliola|nasello|platessa|surimi|aring\w*|stoccafisso|pangasio|cernia|dentice|bottarga)\b/, campo: /pesc/ },
  { id: 'arachidi', nome: 'arachidi', ingr: /arachid|noccioline/, campo: /arachid|noccioline/ },
  { id: 'soia', nome: 'soia', ingr: /\b(soia|soja|tofu|edamame|miso|tempeh|shoyu|tamari)\b/, togli: /senza soia/g, campo: /soia|soja/ },
  { id: 'latte', nome: 'latte',
    ingr: /\b(latte|lattosio|burro|panna|formagg\w*|yogurt|kefir|mozzarella|ricotta|parmigiano|pecorino|caseina|caseinat\w*|siero|stracchino|mascarpone|lattoproteine|latticello)\b|grana (?:padano|trentino)|\bgrana\b(?!\s+(grossa|fine|media))/,
    togli: new RegExp(`(latte|panna|yogurt|burro|formaggio|gelato|bevanda) (?:di|al|alla|d') ?${NON_ANIMALE}|(panna|yogurt|burro|formaggio) vegetal\\w*|burro di (cacao|karit\\w*|arachid\\w*)`, 'g'),
    campo: /latte|lattosio|latticin|lattier|casear/ },
  { id: 'frutta_a_guscio', nome: 'frutta a guscio',
    ingr: /\b(mandorl\w*|nocciol(?!ine)\w*|anacard\w*|pistacch\w*|pecan|macadamia|giandui\w*|marzapane|pralinat\w*|frangipane)\b|\bnoci\b(?! d[ie]l? cocco)|\bnoce\b(?! (moscata|di cocco))/,
    campo: /guscio|frutta secca|mandorl|nocciol|noci|pistacch|anacard|pecan|macadamia/ },
  { id: 'sedano', nome: 'sedano', ingr: /\bsedano\b/, campo: /sedano/ },
  { id: 'senape', nome: 'senape', ingr: /\bsenape\b/, campo: /senape/ },
  { id: 'sesamo', nome: 'sesamo', ingr: /\b(sesamo|tahin\w*|gomasio)\b/, campo: /sesamo/ },
  { id: 'solfiti', nome: 'solfiti', ingr: /solfit|solforos|\be[\s-]?22[0-8]\b/, campo: /solfit|solforos/ },
  { id: 'lupini', nome: 'lupini', ingr: /lupin/, campo: /lupin/ },
  { id: 'molluschi', nome: 'molluschi', ingr: /\b(cozz\w*|vongol\w*|calamar\w*|polpo|polpi|seppi\w*|mollusc\w*|ostric\w*|totan\w*|capesant\w*|lumach\w*|fasolar\w*|tellin\w*|cannolicch\w*|moscardin\w*)/, campo: /mollusc/ },
];
const cerca = (t) => ALLERGENI.filter((a) => a.ingr.test(a.togli ? t.replace(a.togli, ' ') : t));
// Il campo allergeni può NEGARE («Senza glutine», «Non contiene latte»): la negazione non è una dichiarazione.
const togliNegazioni = (t) => t.replace(/(senza|non contiene|privo di|priva di|esente da)\s+[^,.;]{0,40}/g, ' ');
const dichiarato = (a, campo) => a.campo.test(campo) || a.ingr.test(a.togli ? campo.replace(a.togli, ' ') : campo);
const NESSUN_ALLERGENE = /nessuno dei 14|nessun allergene|senza allergeni/;
const NON_VEGANO = /\b(latte|burro|panna|formagg\w*|yogurt|kefir|mozzarella|ricotta|uovo|uova|miele|pollo|manzo|maiale|vitello|prosciutto|salame|strutto|gelatina|pesce|tonno|acciug\w*)\b/;
const NON_VEGANO_TOGLI = new RegExp(`(latte|panna|yogurt|burro|formaggio|gelato) (?:di|al|alla) ${NON_ANIMALE}|(panna|yogurt|burro|formaggio) vegetal\\w*|burro di (cacao|karit\\w*|arachid\\w*)`, 'g');

// ---- categorie e negozi --------------------------------------------------------------------------
const categorie = new Map(L.categorie.righe.map((c) => [c.id, c]));
const profondita = (c) => { let n = 0; let x = c; while (x && x.parent_id && n < 10) { n++; x = categorie.get(x.parent_id); } return n; };
// Come il guardiano del database (migrazione 363): alimento se la categoria o una di quelle sopra ha l'obbligo,
// e come rete il nome tecnico «alimentari…» lungo la stessa catena.
const eAlimento = (c) => { let x = c; for (let i = 0; x && i < 10; i++) { if (x.richiede_dichiarazioni_alimentari === true || /^alimentar/.test(minuscolo(x.slug))) return true; x = x.parent_id ? categorie.get(x.parent_id) : null; } return false; };
const negozi = new Map(L.negozi.righe.map((s) => [s.id, s]));
const variantiDi = new Map();
for (const v of L.varianti.righe) { if (!variantiDi.has(v.product_id)) variantiDi.set(v.product_id, []); variantiDi.get(v.product_id).push(v); }

// Le regole e le loro fonti: se la fonte non si è letta, la regola non si è misurata.
const REGOLE_ALIMENTI = ['allergeni-mancano', 'ingredienti-mancano', 'conservazione-manca', 'marca-manca', 'allergeni-contraddetti', 'allergene-non-dichiarato',
  'tracce-non-dichiarate', 'vegano-falso', 'vegano-senza-prova', 'senza-glutine-falso', 'senza-lattosio-da-verificare', 'bio-contraddetto', 'peso-diverso',
  'peso-solo-nel-testo', 'peso-manca', 'prezzo-alto'];
const REGOLE_CATEGORIA = ['categoria-inesistente', 'categoria-incoerente', 'categoria-generica'];
const REGOLE_FOTO_APERTE = ['foto-rotta', 'foto-non-immagine', 'foto-piccola', 'foto-pesante', 'foto-in-altra-scheda', 'foto-doppia'];
const REGOLE_VARIANTI = ['varianti-mancano', 'varianti-nascoste', 'varianti-scorte-negative', 'variante-senza-nome'];
// Le regole che confrontano due schede: con i prodotti letti a metà, se oggi non scattano non vuol dire «risolto».
const REGOLE_INCROCIATE = ['foto-in-altra-scheda', 'categoria-incoerente'];

// Un'etichetta fissa per regola: serve al riepilogo per tipo, quando il messaggio è troppo lungo.
const ETICHETTA = {
  'nome-manca': 'manca il nome', 'nome-lungo': 'nome lunghissimo', 'nome-maiuscolo': 'nome tutto maiuscolo', 'testo-segnaposto': 'testo segnaposto',
  'prezzo-manca': 'manca il prezzo', 'prezzo-alto': 'prezzo da controllare', 'prezzo-centesimi': 'prezzo con più di due decimali',
  'prezzo-nel-nome': 'prezzo nel nome diverso dal prezzo', 'prezzo-barrato': 'prezzo barrato non più alto', 'descrizione-manca': 'manca la descrizione',
  'descrizione-corta': 'descrizione cortissima', 'descrizione-uguale': 'descrizione uguale al nome', 'foto-manca': 'nessuna foto',
  'foto-doppia': 'foto caricate due volte', 'foto-non-sicura': 'foto senza https', 'foto-piccola': 'foto molto piccola', 'foto-pesante': 'foto pesante',
  'foto-rotta': 'foto che non si apre', 'foto-non-immagine': 'foto che non è un’immagine', 'foto-in-altra-scheda': 'stessa foto in due schede',
  'alt-manca': 'manca il testo alternativo', 'categoria-manca': 'manca la categoria', 'categoria-inesistente': 'categoria che non esiste più',
  'categoria-incoerente': 'prodotti simili in categorie diverse', 'categoria-generica': 'categoria troppo generale', 'negozio-manca': 'negozio che non esiste',
  'scorte-negative': 'scorte negative', 'in-vendita-senza-scorte': 'in vendita con scorte a zero', 'tolto-ma-in-vendita': 'tolto dallo staff ma in vendita',
  'unita-manca': 'manca l’unità', 'condizione-manca': 'manca la condizione', usato: 'segnato «usato»', 'parole-chiave-mancano': 'mancano le parole chiave',
  'parole-chiave-doppie': 'parole chiave ripetute', 'varianti-mancano': 'varianti promesse ma assenti', 'varianti-nascoste': 'varianti che la scheda non mostra',
  'varianti-scorte-negative': 'variante con scorte negative', 'variante-senza-nome': 'variante senza nome', 'allergeni-mancano': 'mancano gli allergeni',
  'ingredienti-mancano': 'mancano gli ingredienti', 'conservazione-manca': 'manca la conservazione', 'marca-manca': 'manca la marca',
  'allergeni-contraddetti': '«nessun allergene» ma ce ne sono', 'allergene-non-dichiarato': 'allergene negli ingredienti non dichiarato',
  'tracce-non-dichiarate': 'tracce non dichiarate', 'vegano-falso': '«vegano» con prodotti animali', 'vegano-senza-prova': '«vegano» senza ingredienti',
  'senza-glutine-falso': '«senza glutine» col glutine', 'senza-lattosio-da-verificare': '«senza lattosio» da verificare',
  'bio-contraddetto': 'biologico contraddetto', 'peso-diverso': 'pesi che non combaciano', 'peso-solo-nel-testo': 'peso solo nel testo', 'peso-manca': 'manca il peso',
};

// ---- il controllo, scheda per scheda -------------------------------------------------------------
const prodotti = L.prodotti.righe;
const chiaveFoto = (url) => { const i = fotoInfo.get(url); return i && i.etag ? `etag:${i.etag}` : `url:${url}`; };
const fotoUsataDa = new Map(); // impronta (o indirizzo) → id prodotti
for (const p of prodotti) {
  for (const x of Array.isArray(p.images) ? p.images : []) {
    const url = String(indirizzo(x)).trim();
    if (!url) continue;
    const k = chiaveFoto(url);
    if (!fotoUsataDa.has(k)) fotoUsataDa.set(k, new Set());
    fotoUsataDa.get(k).add(p.id);
  }
}
const nomeDi = new Map(prodotti.map((p) => [p.id, testo(p.name) || '(senza nome)']));
const paroleTipo = (p) => {
  const marca = new Set(minuscolo(attr(p, 'marca')).split(/[^a-zà-ù]+/).filter(Boolean));
  return new Set(minuscolo(p.name).split(/[^a-zà-ù]+/).filter((w) => w.length >= 4 && !PAROLE_VUOTE.has(w) && !marca.has(w)));
};
const tipi = new Map(prodotti.map((p) => [p.id, paroleTipo(p)]));

const schede = [];
const nonMisurate = new Map(); // id → Set di regole che oggi non si sono potute misurare
for (const p of prodotti) {
  const problemi = [];
  const metti = (regola, gravita, frase) => problemi.push({ regola, gravita, frase });
  const salta = new Set();
  const nome = testo(p.name);
  const descr = testo(p.description);
  const servizio = minuscolo(p.tipo) === 'servizio';
  const cat = p.category_id ? categorie.get(p.category_id) : null;
  const alimento = !servizio && L.categorie.ok && !!cat && eAlimento(cat);
  const negozio = negozi.get(p.seller_id);
  const prezzo = p.price == null ? null : Number(p.price);
  const vv = variantiDi.get(p.id) || [];
  const conVarianti = !!p.has_variants || vv.length > 0;
  const inVendita = p.status === 'available' && (!L.negozi.ok || (!!negozio && negozio.approval_status === 'approved')) && !p.tolto_dallo_staff_at;
  const tuttoIlTesto = `${nome}\n${descr}`;
  if (!L.categorie.ok && !servizio) { REGOLE_ALIMENTI.forEach((r) => salta.add(r)); REGOLE_CATEGORIA.forEach((r) => salta.add(r)); }
  if (!L.negozi.ok) salta.add('negozio-manca');
  if (!L.varianti.ok || L.varianti.parziale) REGOLE_VARIANTI.forEach((r) => salta.add(r));

  // nome
  if (nome.length < 3) metti('nome-manca', 'grave', 'manca il nome del prodotto');
  else {
    if (nome.length > 120) metti('nome-lungo', 'minore', `il nome è lunghissimo (${nome.length} caratteri): nell'elenco si taglia`);
    if (nome.length > 6 && nome === nome.toUpperCase() && /[A-Z]/.test(nome)) metti('nome-maiuscolo', 'minore', 'il nome è tutto in maiuscolo');
  }
  if (/lorem ipsum|\btodo\b|segnaposto|da completare|\bxxx\b|\[inserire/i.test(tuttoIlTesto)) metti('testo-segnaposto', 'grave', 'nel nome o nella descrizione c’è un testo segnaposto, non definitivo');

  // prezzo
  if (prezzo == null || !Number.isFinite(prezzo) || prezzo <= 0) metti('prezzo-manca', 'grave', 'manca il prezzo, o è zero');
  else {
    if (alimento && prezzo > PREZZO_ALTO_ALIMENTI) metti('prezzo-alto', 'medio', `prezzo di ${euro(prezzo)} per un alimento: controlla che non sia un errore di battitura`);
    if (Math.abs(prezzo * 100 - Math.round(prezzo * 100)) > 1e-6) metti('prezzo-centesimi', 'minore', `il prezzo ha più di due decimali (${prezzo})`);
    // Il prezzo nel nome: contano solo le cifre che sono il prezzo, non «2 € di sconto», «da 1 €», «era 15 €», «ogni 100 g 3 €».
    const nelNome = [];
    for (const m of nome.matchAll(/(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:€|euro\b)|€\s*(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/gi)) {
      const prima = nome.slice(Math.max(0, m.index - 16), m.index).toLowerCase();
      const dopo = nome.slice(m.index + m[0].length, m.index + m[0].length + 28).toLowerCase();
      if (/(sconto|\bda|sopra|oltre|ogni|\bera|risparmi\w*|meno|fino a|[-–]|\bper|\bg|\bkg|\bml|\bl)\s*$/.test(prima) || /^\s*(di sconto|in meno|di risparmio)/.test(dopo)
        || /^\s*(?:(?:al|all['’]|a|ogni|per) ?(?:mese|anno|settimana|giorno)\s*)?(\+\s*iva|più iva|iva esclusa|escluso iva|oltre iva)/.test(dopo)) continue;
      const v = leggiNumero(m[1] || m[2]);
      if (Number.isFinite(v)) nelNome.push(v);
    }
    if (nelNome.length && !nelNome.some((v) => Math.abs(v - prezzo) <= 0.005)) metti('prezzo-nel-nome', 'grave', `il nome dice ${euro(nelNome[0])}, ma il prezzo della scheda è ${euro(prezzo)}`);
  }
  if (p.compare_at_price != null && prezzo != null && Number(p.compare_at_price) <= prezzo) {
    metti('prezzo-barrato', 'medio', `il prezzo barrato (${euro(p.compare_at_price)}) non è più alto del prezzo (${euro(prezzo)}): lo sconto mostrato non c’è`);
  }

  // descrizione
  if (!descr) metti('descrizione-manca', 'medio', 'manca la descrizione');
  else if (descr.length < 40) metti('descrizione-corta', 'minore', `la descrizione è cortissima (${descr.length} caratteri)`);
  else if (minuscolo(descr) === minuscolo(nome)) metti('descrizione-uguale', 'minore', 'la descrizione ripete solo il nome');

  // foto
  const foto = (Array.isArray(p.images) ? p.images : []).map((x) => String(indirizzo(x)).trim()).filter(Boolean);
  if (!foto.length) { if (!servizio) metti('foto-manca', 'grave', 'non ha nessuna foto'); }
  else {
    if (foto.some((u) => { const i = fotoInfo.get(u); return !i || i.errore; })) REGOLE_FOTO_APERTE.forEach((r) => salta.add(r));
    const chiaviQui = new Map();
    const rotte = [];
    const nonImmagini = [];
    for (const url of foto) {
      if (!/^https:\/\//i.test(url)) metti('foto-non-sicura', 'medio', 'una foto ha un indirizzo senza https: il browser può bloccarla');
      chiaviQui.set(chiaveFoto(url), (chiaviQui.get(chiaveFoto(url)) || 0) + 1);
      const info = fotoInfo.get(url);
      if (!info || info.errore) continue;
      if (info.stato >= 400) { rotte.push(info.stato); continue; }
      if (info.tipo && !/^image\//i.test(info.tipo)) nonImmagini.push(info.tipo);
      if (info.byte != null && info.byte < FOTO_MIN_KB * 1024) metti('foto-piccola', 'minore', `una foto pesa solo ${Math.round(info.byte / 1024)} KB: sul telefono sembra sgranata`);
      if (info.byte != null && info.byte > FOTO_MAX_MB * 1048576) metti('foto-pesante', 'minore', `una foto pesa ${(info.byte / 1048576).toFixed(1).replace('.', ',')} MB: la pagina si apre lenta`);
    }
    if (rotte.length) metti('foto-rotta', 'grave', `${rotte.length === 1 ? 'una foto non si apre' : `${rotte.length} foto non si aprono`} (risposta ${[...new Set(rotte)].join(', ')})`);
    if (nonImmagini.length) metti('foto-non-immagine', 'grave', `una foto non è un’immagine (${esc(nonImmagini[0])})`);
    const doppie = [...chiaviQui.values()].reduce((s, n) => s + n - 1, 0);
    if (doppie) metti('foto-doppia', 'minore', `ha ${foto.length} foto, ma solo ${foto.length - doppie} diverse: ${doppie === 1 ? 'una è caricata' : `${doppie} sono caricate`} due volte`);
    const altre = new Set();
    for (const k of chiaviQui.keys()) for (const id of fotoUsataDa.get(k) || []) if (id !== p.id) altre.add(id);
    if (altre.size) metti('foto-in-altra-scheda', 'medio', `una foto è la stessa della scheda «${esc(nomeDi.get([...altre][0]))}»${altre.size > 1 ? ` e di altre ${altre.size - 1}` : ''}: una delle due è sbagliata`);
    if (!attr(p, 'alt_text')) metti('alt-manca', 'minore', 'manca la descrizione della foto per chi non vede (testo alternativo)');
  }

  // categoria
  if (!servizio) {
    if (!p.category_id) metti('categoria-manca', 'medio', 'non ha una categoria: non si trova sfogliando il catalogo');
    else if (L.categorie.ok && !cat) metti('categoria-inesistente', 'grave', 'la categoria della scheda non esiste più');
    else if (cat) {
      const mie = tipi.get(p.id);
      for (const q of prodotti) {
        if (q.id === p.id || !q.category_id || q.category_id === p.category_id || minuscolo(q.tipo) === 'servizio') continue;
        const comune = [...tipi.get(q.id)].find((w) => mie.has(w));
        if (!comune) continue;
        const altra = categorie.get(q.category_id);
        if (!altra) continue;
        if (profondita(altra) > profondita(cat)) { metti('categoria-incoerente', 'minore', `un prodotto simile («${esc(nomeDi.get(q.id))}») sta in «${esc(altra.name)}», più precisa di «${esc(cat.name)}»`); break; }
        if (profondita(altra) === profondita(cat)) { metti('categoria-incoerente', 'minore', `un prodotto simile («${esc(nomeDi.get(q.id))}») sta in un’altra categoria: «${esc(altra.name)}» invece di «${esc(cat.name)}»`); break; }
      }
      const figlie = L.categorie.righe.filter((c) => c.parent_id === cat.id).map((c) => c.name);
      if (figlie.length && !problemi.some((x) => x.regola === 'categoria-incoerente')) {
        metti('categoria-generica', 'minore', `sta nella categoria generale «${esc(cat.name)}», che ha ${figlie.length} sottocategorie (${esc(figlie.slice(0, 3).join(', '))}${figlie.length > 3 ? '…' : ''}): con una più precisa si trova meglio`);
      }
    }
  }

  // stato e scorte
  if (L.negozi.ok && !negozio) metti('negozio-manca', 'grave', 'il negozio della scheda non esiste');
  if (p.stock != null && Number(p.stock) < 0) metti('scorte-negative', 'grave', `le scorte sono negative (${p.stock})`);
  if (!servizio && p.status === 'available' && p.stock != null && Number(p.stock) === 0 && !p.has_variants) metti('in-vendita-senza-scorte', 'medio', 'è segnato in vendita ma le scorte sono a zero');
  if (p.tolto_dallo_staff_at && p.status === 'available') metti('tolto-ma-in-vendita', 'grave', 'lo staff l’ha tolto, ma risulta ancora in vendita');

  // unità, condizione, parole chiave
  if (!servizio) {
    if (!testo(p.unit)) metti('unita-manca', 'minore', 'manca l’unità di vendita (pezzo, kg, …)');
    if (!testo(p.condition)) metti('condizione-manca', 'minore', 'manca la condizione (nuovo)');
    else if (minuscolo(p.condition) === 'usato') metti('usato', 'medio', 'è segnato «usato»: MyCity non vende l’usato');
    const tag = tagDi(p);
    if (!tag.length) metti('parole-chiave-mancano', 'minore', 'non ha parole chiave: la ricerca lo trova meno');
    else if (new Set(tag).size < tag.length) metti('parole-chiave-doppie', 'minore', 'una parola chiave è ripetuta');
  }

  // varianti
  if (L.varianti.ok && !L.varianti.parziale) {
    if (p.has_variants && !vv.length) metti('varianti-mancano', 'grave', 'dice di avere varianti (taglie, gusti…) ma non ne ha nessuna: non si può comprare');
    if (!p.has_variants && vv.length) metti('varianti-nascoste', 'medio', `ha ${vv.length} varianti che la scheda non mostra`);
    if (vv.some((v) => v.stock != null && Number(v.stock) < 0)) metti('varianti-scorte-negative', 'grave', 'una variante ha le scorte negative');
    if (vv.some((v) => !testo(v.label))) metti('variante-senza-nome', 'medio', 'una variante non ha il nome');
  }

  // alimenti
  if (alimento) {
    const allergeniOriginale = minuscolo(attr(p, 'allergeni'));
    const allergeni = togliNegazioni(allergeniOriginale);
    const ingredienti = minuscolo(attr(p, 'ingredienti'));
    const peso = attr(p, 'peso');
    // Le tracce («può contenere tracce di soia») si guardano a parte: abbassano solo quello che sta nella loro frase.
    const iTracce = ingredienti.search(/tracce|può contenere|puo contenere|prodotto in uno stabilimento|lavorat\w* in uno stabilimento/);
    let principale = ingredienti;
    let tracce = '';
    if (iTracce >= 0) {
      const fine = ingredienti.indexOf('.', iTracce);
      tracce = ingredienti.slice(iTracce, fine < 0 ? undefined : fine + 1);
      principale = ingredienti.slice(0, iTracce) + (fine < 0 ? '' : ingredienti.slice(fine + 1));
    }
    const trovati = principale ? cerca(principale) : [];
    const soloTracce = tracce ? cerca(tracce).filter((a) => !trovati.includes(a)) : [];
    // L'indizio dal testo, quando mancano gli ingredienti: le parole chiave e gli abbinamenti («pronto per la pasta»,
    // «da spalmare sul pane») non sono ingredienti, e si tolgono (il 9/12 il pesto «senza glutine» risultava «glutine»).
    const ABBINAMENTI = /\b(per|sulla|sul|sullo|sui|sulle|condire|accompagnare|abbinare|spalmare|ideale con|perfett\w* con|da abbinare a)\s+(?:(?:la|il|lo|i|le|gli|l['’]|un|una)\s*)?[a-zà-ù]+/g;
    const nelTestoAll = ingredienti ? [] : cerca(minuscolo(`${nome} ${descr}`).replace(ABBINAMENTI, ' '));

    if (!allergeniOriginale) {
      const indizio = trovati.length ? ` (dagli ingredienti risulta: ${trovati.map((a) => a.nome).join(', ')})`
        : nelTestoAll.length ? ` (il testo della scheda parla di ${nelTestoAll.map((a) => a.nome).join(', ')})` : '';
      metti('allergeni-mancano', 'grave', `mancano gli allergeni${indizio}: per legge vanno mostrati prima dell’acquisto`);
    }
    if (!ingredienti) metti('ingredienti-mancano', 'grave', 'mancano gli ingredienti: per legge vanno mostrati prima dell’acquisto');
    if (!attr(p, 'conservazione')) metti('conservazione-manca', 'minore', 'manca come si conserva (frigorifero, luogo fresco…)');
    if (!attr(p, 'marca')) metti('marca-manca', 'medio', 'manca la marca o il produttore');

    if (ingredienti && allergeniOriginale) {
      if (NESSUN_ALLERGENE.test(allergeniOriginale)) {
        if (trovati.length) metti('allergeni-contraddetti', 'grave', `gli allergeni dicono «nessuno», ma negli ingredienti c’è ${trovati.map((a) => a.nome).join(', ')}`);
        else if (soloTracce.length) metti('tracce-non-dichiarate', 'medio', `gli allergeni dicono «nessuno», ma ci possono essere tracce di ${soloTracce.map((a) => a.nome).join(', ')}`);
      } else {
        const mancano = trovati.filter((a) => !dichiarato(a, allergeni));
        if (mancano.length) metti('allergene-non-dichiarato', 'grave', `negli ingredienti c’è ${mancano.map((a) => a.nome).join(', ')}, ma gli allergeni non lo dicono`);
        const tracceMancano = soloTracce.filter((a) => !dichiarato(a, allergeni));
        if (tracceMancano.length) metti('tracce-non-dichiarate', 'medio', `ci possono essere tracce di ${tracceMancano.map((a) => a.nome).join(', ')}, e gli allergeni non lo dicono`);
      }
    }
    const tag = tagDi(p);
    const vegano = attrSi(p, 'vegano') || tag.some((t) => /^vegan[oa]?$/.test(t)) || /\bvegan[oa]?\b/i.test(nome);
    if (vegano && ingredienti && NON_VEGANO.test(ingredienti.replace(NON_VEGANO_TOGLI, ' '))) metti('vegano-falso', 'grave', 'è detto vegano, ma negli ingredienti c’è un prodotto animale');
    if (vegano && !ingredienti) metti('vegano-senza-prova', 'medio', 'è detto vegano, ma senza ingredienti non si può controllare');
    const senzaGlutine = attrSi(p, 'senza_glutine') || /senza glutine|gluten free/i.test(nome) || tag.some((t) => /senza glutine|gluten free/.test(t)) || /senza glutine/.test(allergeniOriginale);
    if (senzaGlutine && trovati.some((a) => a.id === 'glutine')) metti('senza-glutine-falso', 'grave', 'è detto senza glutine, ma negli ingredienti c’è un cereale col glutine');
    const senzaLattosio = attrSi(p, 'senza_lattosio') || /senza lattosio/i.test(nome) || tag.some((t) => /senza lattosio/.test(t));
    const LATTE = ALLERGENI.find((a) => a.id === 'latte');
    if (senzaLattosio && /\b(latte|panna|formagg\w*|burro)\b/.test(principale.replace(LATTE.togli, ' ')) && !/delattosat|senza lattosio|lattasi/.test(ingredienti)) {
      metti('senza-lattosio-da-verificare', 'medio', 'è detto senza lattosio, ma negli ingredienti c’è latte senza la parola «delattosato»');
    }
    if (/\bbio\b|biologic/i.test(nome) && attrNo(p, 'bio')) metti('bio-contraddetto', 'medio', 'il nome dice biologico, ma il campo «bio» dice di no');

    // il peso (non sui prodotti con varianti: ogni variante può avere il suo)
    if (!conVarianti) {
      const pesoCampo = quantita(peso, false);
      // Il campo può dire anche i pezzi («250 g (2 pezzi da 125 g)»): un nome con 125 g non lo contraddice.
      const accettati = quantita(peso, false, true);
      const combacia = (q) => accettati.some((c) => uguali(q, c));
      const nelNome = quantita(nome, false);
      const nelResto = [...quantita(attr(p, 'alt_text'), false), ...quantita(descr, true)];
      const nelTesto = [...nelNome, ...nelResto];
      if (pesoCampo.length === 1) {
        // Prima il nome, che è quello che il cliente legge: se ha un peso, deve essere quello del campo. Se il nome non
        // ha pesi si guarda il resto del testo, dove basta che UNO dei pesi sia quello del campo (porzioni, pezzi…).
        const stessa = (l) => l.filter((q) => q.dim === pesoCampo[0].dim);
        const nomeQ = stessa(nelNome);
        const restoQ = stessa(nelResto);
        const diverso = nomeQ.length ? (nomeQ.some(combacia) ? null : ['il nome', nomeQ[0]])
          : restoQ.length && !restoQ.some(combacia) ? ['il testo', restoQ[0]] : null;
        if (diverso) metti('peso-diverso', 'grave', `${diverso[0]} dice ${esc(diverso[1].scritto)}, ma il campo peso dice ${esc(peso)}`);
      } else if (!pesoCampo.length && !testo(peso)) {
        const diversi = nelTesto.filter((q, i) => !nelTesto.slice(0, i).some((r) => uguali(q, r)));
        if (diversi.length > 1) metti('peso-diverso', 'medio', `il testo dice pesi diversi (${esc(diversi[0].scritto)} e ${esc(diversi[1].scritto)}) e il campo peso è vuoto`);
        else if (diversi.length === 1) metti('peso-solo-nel-testo', 'minore', `il peso (${esc(diversi[0].scritto)}) è scritto solo nel testo: va anche nel campo peso`);
        else metti('peso-manca', 'medio', 'manca il peso o la quantità della confezione');
      }
    }
  }

  // un problema solo per regola: si tiene il più grave
  const ordine = { grave: 0, medio: 1, minore: 2 };
  const unici = new Map();
  for (const x of problemi) if (!unici.has(x.regola) || ordine[x.gravita] < ordine[unici.get(x.regola).gravita]) unici.set(x.regola, x);
  nonMisurate.set(p.id, salta);
  schede.push({
    id: p.id, nome: nome || '(senza nome)', negozio: negozio ? testo(negozio.store_name) || '(negozio senza nome)' : L.negozi.ok ? '(negozio sconosciuto)' : '(negozi non letti)',
    in_vendita: inVendita, alimento, servizio,
    problemi: [...unici.values()].filter((x) => !salta.has(x.regola)).sort((a, b) => ordine[a.gravita] - ordine[b.gravita]),
  });
}

// ---- i conti -------------------------------------------------------------------------------------
const cieco = !L.prodotti.ok;
const conProblemi = schede.filter((s) => s.problemi.length);
const conta = (g) => schede.reduce((n, s) => n + s.problemi.filter((x) => x.gravita === g).length, 0);
const numeri = cieco ? null : {
  schede: schede.length,
  negozi: new Set(prodotti.map((p) => p.seller_id)).size,
  in_vendita: schede.filter((s) => s.in_vendita).length,
  con_problemi: conProblemi.length,
  gravi: conta('grave'), medi: conta('medio'), minori: conta('minore'),
  foto_aperte: [...fotoInfo.values()].filter((f) => !f.errore).length,
};

// ---- la memoria e quando scrivere ----------------------------------------------------------------
// Un problema già visto e oggi non misurabile (la sua fonte non si è letta, la scheda non è arrivata perché la lettura
// è parziale) si porta avanti: non è «risolto».
const prima = Array.isArray(memoria.ultime_chiavi) ? memoria.ultime_chiavi : null;
const primaVolta = prima === null;
const presenti = new Set(prodotti.map((p) => p.id));
const misurate = schede.flatMap((s) => s.problemi.map((x) => `${s.id}|${x.regola}`));
const portate = cieco ? (prima || []) : (prima || []).filter((k) => {
  const [id, regola] = k.split('|');
  if (!presenti.has(id)) return L.prodotti.parziale;
  if (L.prodotti.parziale && REGOLE_INCROCIATE.includes(regola)) return true;
  return (nonMisurate.get(id) || new Set()).has(regola);
});
const chiavi = [...new Set([...misurate, ...portate])].sort();
const setPrima = new Set(prima || []);
const setOra = new Set(chiavi);
const nuove = cieco ? [] : chiavi.filter((k) => !setPrima.has(k));
const risolte = cieco ? [] : (prima || []).filter((k) => !setOra.has(k));
const oggi = oraRoma({ year: 'numeric', month: '2-digit', day: '2-digit' });
const lunedi = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', weekday: 'short' }).format(new Date(ADESSO)) === 'Mon';
const riepilogo = lunedi && !cieco && conProblemi.length > 0 && memoria.ultimo_riepilogo !== oggi;
const modalitaCambiata = memoria.modalita !== undefined && memoria.modalita !== (VERO ? 'vero' : 'prova');
const cambiato = cieco ? memoria.ultimo_cieco !== true : (primaVolta || modalitaCambiata || nuove.length > 0 || risolte.length > 0 || memoria.ultimo_cieco === true);
const manda = VERO && !SILENZIO && (cambiato || riepilogo);

// ---- il messaggio --------------------------------------------------------------------------------
const PAROLA = { grave: 'da sistemare subito', medio: 'da sistemare', minore: 'da migliorare' };
const ORD = { grave: 0, medio: 1, minore: 2 };
const quando = `${oggi} ${oraRoma({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`;
const testa = [`<b>Controllo delle schede prodotto</b> · ${quando}${VERO ? '' : ' · prova'}`, ''];
if (cieco) {
  testa.push(`Oggi non ho potuto leggere i prodotti (${esc(L.prodotti.motivo)}). Non vuol dire che sono a posto: tengo i problemi di ieri e riprovo domani, o lo si avvia a mano da n8n.`);
} else {
  const esito = conProblemi.length
    ? `${conProblemi.length} hanno qualcosa che non combacia: ${numeri.gravi} ${PAROLA.grave}, ${numeri.medi} ${PAROLA.medio}, ${numeri.minori} ${PAROLA.minore}.`
    : gap.length ? 'Fra quello che ho potuto controllare, tutte combaciano.' : 'Tutte combaciano.';
  testa.push(`Ho guardato ${numeri.schede} schede di ${numeri.negozi} ${numeri.negozi === 1 ? 'negozio' : 'negozi'}. ${esito}`);
  if (!primaVolta && (nuove.length || risolte.length)) testa.push(`Rispetto all’ultimo controllo: ${nuove.length} ${nuove.length === 1 ? 'problema nuovo' : 'problemi nuovi'}, ${risolte.length} ${risolte.length === 1 ? 'risolto' : 'risolti'}.`);
  else if (riepilogo && !cambiato) testa.push('Niente è cambiato dall’ultimo controllo: è il riepilogo del lunedì.');
  if (portate.length) testa.push(`<i>${portate.length} ${portate.length === 1 ? 'problema già visto non si è potuto ricontrollare: resta' : 'problemi già visti non si sono potuti ricontrollare: restano'} aperti.</i>`);
}
const coda = [];
if (gap.length) coda.push(`\n<i>Non controllato: ${esc(gap.join(' · '))}.</i>`);
coda.push('\nNon ho cambiato niente sul sito: le schede le corregge il negozio dal suo pannello, o Admin.');

// L'elenco: negozio → scheda → problemi. Se è troppo lungo si tolgono prima i minori, poi i medi (le schede rimaste
// senza righe spariscono con loro); se ancora non basta si raggruppa per tipo di problema. Un grave non sparisce mai.
const perNegozio = new Map();
for (const s of [...conProblemi].sort((a, b) => Number(b.in_vendita) - Number(a.in_vendita) || a.nome.localeCompare(b.nome))) {
  if (!perNegozio.has(s.negozio)) perNegozio.set(s.negozio, []);
  perNegozio.get(s.negozio).push(s);
}
const riga = (s, x) => {
  const nuovo = !primaVolta && !setPrima.has(`${s.id}|${x.regola}`);
  return `   – ${PAROLA[x.gravita]}: ${x.frase}${nuovo ? ' <i>(nuovo)</i>' : ''}`;
};
const disegna = (maxG) => [...perNegozio].map(([neg, elenco]) => {
  const blocchi = elenco.map((s) => {
    const r = s.problemi.filter((x) => ORD[x.gravita] <= maxG);
    return r.length ? [`• <b>${esc(s.nome)}</b>${s.in_vendita ? '' : ' (non in vendita)'}`, ...r.map((x) => riga(s, x))].join('\n') : '';
  }).filter(Boolean);
  return blocchi.length ? `\n<b>${esc(neg)}</b>\n${blocchi.join('\n')}` : '';
}).filter(Boolean).join('\n');
const lunghezza = (corpo, extra = []) => testa.join('\n').length + corpo.length + [...extra, ...coda].join('\n').length + 2;
let corpo = '';
let tolte = 0;
let raggruppato = false;
for (const maxG of [2, 1, 0]) {
  corpo = disegna(maxG);
  tolte = schede.reduce((n, s) => n + s.problemi.filter((x) => ORD[x.gravita] > maxG).length, 0);
  if (lunghezza(corpo, ['x'.repeat(120)]) <= MAX_CARATTERI) break;
}
if (!cieco && lunghezza(corpo, ['x'.repeat(120)]) > MAX_CARATTERI) {
  raggruppato = true;
  const gruppi = new Map();
  for (const s of conProblemi) for (const x of s.problemi) {
    if (x.gravita === 'minore') continue;
    const k = `${x.gravita}|${x.regola}`;
    if (!gruppi.has(k)) gruppi.set(k, { gravita: x.gravita, etichetta: ETICHETTA[x.regola] || x.regola, nomi: [] });
    gruppi.get(k).nomi.push(s.nome);
  }
  const ordinati = [...gruppi.values()].sort((a, b) => ORD[a.gravita] - ORD[b.gravita] || b.nomi.length - a.nomi.length);
  corpo = '\n<b>Per tipo di problema</b>\n' + ordinati.map((g) => `• ${PAROLA[g.gravita]}: ${g.etichetta} — ${g.nomi.length === 1 ? '1 scheda' : `${g.nomi.length} schede`}: ${esc(g.nomi.slice(0, 3).map((n) => (n.length > 40 ? n.slice(0, 39) + '…' : n)).join(', '))}${g.nomi.length > 3 ? ` e altre ${g.nomi.length - 3}` : ''}`).join('\n');
  tolte = numeri ? numeri.minori : 0;
}
const avvisi = [];
if (tolte) avvisi.push(`\n<i>E altre ${tolte} cose meno urgenti: l’elenco intero è nell’esecuzione di oggi del flusso su n8n.</i>`);
// Ultima rete: si taglia a una riga intera (ogni riga chiude i suoi tag e le sue entità), mai a metà.
if (lunghezza(corpo, avvisi) > MAX_CARATTERI) {
  const spazio = MAX_CARATTERI - lunghezza('', avvisi) - 120;
  const righe = corpo.split('\n');
  let tenuto = '';
  for (const r of righe) { if (tenuto.length + r.length + 1 > spazio) break; tenuto += (tenuto ? '\n' : '') + r; }
  corpo = tenuto;
  avvisi.unshift(`\n<i>L’elenco continua, anche con problemi da sistemare subito: è intero nell’esecuzione di oggi del flusso su n8n.</i>`);
}
const messaggio = [...testa, corpo, ...avvisi, ...coda].join('\n').replace(/\n{3,}/g, '\n\n');

// La memoria nuova. Senza messaggio da mandare si scrive subito; con un messaggio la scrive «Ricorda», dopo che
// Telegram l'ha preso. Di notte non si scrive: il primo giro dopo il silenzio confronta con l'ultimo stato detto.
const memoriaNuova = cieco
  ? { ultimo_cieco: true }
  : { ultime_chiavi: chiavi, modalita: VERO ? 'vero' : 'prova', ultimo_cieco: false, ultimo_numero_schede: schede.length,
    ...(riepilogo ? { ultimo_riepilogo: oggi } : {}) };
if (!SILENZIO && !manda) Object.assign(memoria, memoriaNuova);
memoria.ultimo_giro = new Date(ADESSO).toISOString();

return [{ json: { manda, cambiato, riepilogo, silenzio: SILENZIO, prova: !VERO, cieco, raggruppato, numeri, gap, nuove, risolte, portate, schede, messaggio, memoria_nuova: memoriaNuova } }];
