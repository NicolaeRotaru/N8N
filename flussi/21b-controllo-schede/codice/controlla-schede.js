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
//
// Secondo collaudo (9/12/2026, bocciato): le parole degli allergeni si cercano per famiglie (formaggi per nome, farina
// da sola = glutine, latte vegetale da un elenco chiuso), i pesi a pezzi («6 vasetti da 125 g») tornano al totale, i
// problemi nuovi stanno sempre in cima per nome, e una fonte che smette di leggersi è una novità da dire.
// Le regole «vietato», «contatti» e «numeri» sono le stesse del controllo del sito (mycity, lib/products/
// controllo-della-scheda.ts, commit 134464b): stesse parole, stesse scuse, stesse soglie.

const cfg = $('Config').first().json;
const ADESSO = Date.now();
const numero = (v, seVuoto) => { const n = Number(v); return Number.isFinite(n) ? n : seVuoto; };
const VERO = String(cfg.MODALITA || '').trim().toLowerCase() === 'vero';
const FOTO_MIN_KB = numero(cfg.FOTO_MIN_KB, 15);
const FOTO_MAX_MB = numero(cfg.FOTO_MAX_MB, 8);
const PREZZO_ALTO_ALIMENTI = numero(cfg.PREZZO_ALTO_ALIMENTI, 200);
const MAX_CARATTERI = 3800; // Telegram ne prende 4096
// I falsi allarmi messi a tacere da Nicola: «id|regola» o il solo id.
const IGNORA = new Set(String(cfg.IGNORA || '').split(/[,\n;]+/).map((x) => x.trim()).filter(Boolean));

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
const gapChiavi = []; // la forma stabile delle fonti cieche: se cambia, è una novità da dire (collaudo 2)
for (const [k, l] of Object.entries(L)) {
  if (!l.ok) { gap.push(`${k}: non letti (${l.motivo})`); if (k !== 'prodotti') gapChiavi.push(`${k} non letti`); }
  else if (l.parziale) { gap.push(`${k}: letti ${l.righe.length} su ${l.totale}`); gapChiavi.push(`${k} letti a metà`); }
}
// Categorie o negozi letti a metà non sono un elenco intero: «non esiste», «non in vendita» non si possono dire.
const catPiene = L.categorie.ok && !L.categorie.parziale;
const negPieni = L.negozi.ok && !L.negozi.parziale;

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
    // Un sito che non accetta la richiesta HEAD (405, 501), che rallenta (429) o che blocca i robot (403, fuori da
    // Supabase) non dice che la foto è rotta: la foto resta «non aperta» (collaudo 2).
    const stato = numero(r.statusCode, 0);
    const host = (String(d.url).match(/^https?:\/\/([^/?#:]+)/i) || [])[1] || '';
    const rifiuto = [405, 429, 501].includes(stato) || (stato === 403 && !/\.supabase\.co$/i.test(host));
    if (r.error !== undefined || !stato || rifiuto) { fotoInfo.set(d.url, { errore: true }); fotoNonControllate++; return; }
    fotoInfo.set(d.url, {
      stato: numero(r.statusCode, 0),
      tipo: String(h['content-type'] || ''),
      byte: numero(h['content-length'], null),
      etag: String(h.etag || '').replace(/^W\//, '').replace(/"/g, '') || null,
    });
  });
} else if (L.prodotti.ok) {
  gap.push('foto: non aperte');
  gapChiavi.push('foto non aperte');
}
if (fotoOltre) { gap.push(`foto: ${fotoOltre} oltre il tetto, non aperte`); gapChiavi.push('foto oltre il tetto'); }
// Con una foto non aperta, «la stessa foto in due schede» può sfuggire: oggi non dice «risolto».
const fotoIncomplete = fotoOltre > 0 || fotoNonControllate > 0 || gapChiavi.includes('foto non aperte');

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

// Le quantità nette: 400g, 1,5 kg, 1.000 g, 1/2 kg, 2 hg, 75 cl, «2 x 125 g» e «125 g x 2» (= 250 g). Massa in
// grammi, volume in ml. Si saltano gli intervalli («450-500 g»). I pezzi di una confezione («20 filtri da 2 g»,
// «6 vasetti di yogurt intero da 125 g», «6 pezzi, ognuno da 80 g») tornano al totale: `v` è il totale, `uno` il pezzo.
const UNITA = { kg: ['massa', 1000], chili: ['massa', 1000], chilo: ['massa', 1000], hg: ['massa', 100], etti: ['massa', 100], etto: ['massa', 100],
  grammi: ['massa', 1], gr: ['massa', 1], g: ['massa', 1], ml: ['volume', 1], cl: ['volume', 10], dl: ['volume', 100],
  litri: ['volume', 1000], litro: ['volume', 1000], lt: ['volume', 1000], l: ['volume', 1000] };
const UNI = 'kg|chili|chilo|hg|etti|etto|grammi|gr|g|ml|cl|dl|litri|litro|lt|l';
const RE_QUANTITA = new RegExp(`(?:(\\d+)\\s*(?:x|×)\\s*)?(\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d+\\s*\\/\\s*\\d+|\\d+(?:[.,]\\d+)?)\\s*(${UNI})(?![a-zà-ù])(?:\\s*(?:x|×)\\s*(\\d+)(?![.,]?\\d)(?!\\s*(?:${UNI})(?![a-zà-ù])))?`, 'gi');
const leggiNumero = (s) => {
  const t = String(s).replace(/\s/g, '');
  if (t.includes('/')) { const [a, b] = t.split('/').map(Number); return b ? a / b : NaN; }
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  return Number(t.replace(',', '.'));
};
function quantita(s, soloDopoContenitore) {
  const out = [];
  const t = String(s || '');
  for (const m of t.matchAll(RE_QUANTITA)) {
    const prima = t.slice(Math.max(0, m.index - 60), m.index).toLowerCase();
    if (/\d\s*[-–]\s*$/.test(prima)) continue; // intervallo
    // il numero dei pezzi è un numero intero seguito da una parola che non è un'unità («500 g, formato da 1 kg» no)
    const pz = prima.match(new RegExp(`(?<![\\d.,])(\\d+)\\s+(?!(?:${UNI})(?![a-zà-ù]))(?:[a-zà-ù’'.]+[\\s,]+){1,6}?(?:ognun[oa]\\s+|ciascun[oa]\\s+|l['’]un[oa]\\s+)?da\\s*$`));
    if (soloDopoContenitore && !pz && !/(\bda\s*$|confezion|vasett|bottigli|barattol|format|peso|pesa|nett|brick|pacc|sacchett|vaschett|lattin|busta|scatol)/.test(prima.slice(-24))) continue;
    const [dim, per] = UNITA[m[3].toLowerCase()];
    const uno = leggiNumero(m[2]) * per;
    const volte = Number(m[1] || m[4] || (pz && pz[1]) || 1);
    if (!Number.isFinite(uno) || uno <= 0 || !volte) continue;
    out.push({ dim, v: uno * volte, uno, scritto: pz && !m[1] && !m[4] ? `${pz[1]} da ${m[0].trim()}` : m[0].trim() });
  }
  return out;
}
const vicini = (x, y) => Math.abs(x - y) <= Math.max(1, 0.02 * Math.max(x, y));
const uguali = (a, b) => a.dim === b.dim && vicini(a.v, b.v);
// Due quantità combaciano se il totale o il pezzo dell'una è il totale o il pezzo dell'altra («3 x 80 g» e «80 g»).
const combaciano = (a, b) => a.dim === b.dim && [a.v, a.uno].some((x) => [b.v, b.uno].some((y) => vicini(x, y)));

// I 14 allergeni (Reg. UE 1169/2011, allegato II): come si riconoscono negli ingredienti (`ingr`, dopo `togli`) e nel
// campo allergeni (`campo`, oppure le stesse parole degli ingredienti: «Farro», «Cozze», «E220», «Tahina»).
// `togli` toglie quello che NON è l'allergene: le esenzioni dell'allegato II (sciroppo di glucosio da frumento, olio di
// soia raffinato, distillati), i prodotti «senza glutine» col loro nome, il latte vegetale.
// Il latte vegetale è un elenco chiuso (collaudo 2: «latte di» + qualsiasi parola cancellava «latte di montagna»,
// «latte di capre», «formaggio di fossa»). «Al»/«alla» vale solo per le bevande: «gelato al pistacchio» ha il latte.
const VEGETALI = '(?:soia|soja|riso|avena|mandorl\\w*|cocco|nocciol\\w*|anacard\\w*|pistacch\\w*|castagn\\w*|canapa|piselli|ceci|quinoa|farro|miglio|kamut|cereali|grano saraceno|arachid\\w*|sesamo|semi di \\w+)';
const FINTO_LATTE = new RegExp(`\\b(?:(?:latte|bevanda|drink) (?:(?:di|d['’]|al|alla|all['’]|a base di) ?${VEGETALI}|vegetal\\w*)`
  + `|(?:panna|yogurt|burro|formaggio|formaggi|gelato|ricotta|mozzarella|spalmabile)(?: (?:vegetal\\w*|vegan\\w*))?(?: (?:di|d['’]|a base di) ?${VEGETALI})`
  + `|(?:panna|yogurt|burro|formaggio|formaggi|gelato|ricotta|mozzarella|spalmabile) (?:vegetal\\w*|vegan\\w*)`
  + '|burro di (?:cacao|karit\\w*|arachid\\w*|mandorl\\w*|nocciol\\w*|anacard\\w*|cocco|sesamo))', 'g');
const SENZA_GLUTINE = /\b[a-zà-ù]+ (?:certificat\w* )?(?:senza glutine|gluten free|privo di glutine|priva di glutine)|\bsenza glutine|\bgluten free/g;
const ALLERGENI = [
  { id: 'glutine', nome: 'glutine',
    ingr: /\b(grano|frumento|orzo|segale|avena|farro|kamut|spelta|glutine|semola|semolin\w*|seitan|malto|pangrattat\w*|pane|panko|piadin\w*|savoiard\w*|birr\w*|biscott\w*|grissin\w*|cracker\w*|fette biscottate|pan di spagna|wafer|cous ?cous|bulgur|crusca|triticale|grani antichi|pasta|manitoba|farin[ae]|tagliatell\w*|spaghett\w*|lasagn\w*|tortellin\w*|ravioli|frisell\w*|taralli)\b/,
    togli: new RegExp([SENZA_GLUTINE.source, 'grano saraceno', 'lievito (?:di|da) birra',
      "farin[ae] (?:di|d['’]) ?(?:riso|mais|ceci|castagn\\w*|grano saraceno|mandorl\\w*|cocco|legumi|lenticchi\\w*|piselli|soia|nocciol\\w*|quinoa|amaranto|miglio|tapioca|patat\\w*|teff|sorgo|lupin\\w*|canapa|carrub\\w*|fave|cicerchi\\w*|lino|banana|manioca|pesce|arachid\\w*|noci|pistacch\\w*|semi di \\w+)",
      'semol\\w* di (?:mais|riso)', 'malto di (?:mais|riso)', 'maltodestrin\\w*(?: ?\\(?(?:da|di) (?:frumento|grano)\\)?)?',
      'sciropp\\w* di glucosio(?: ?\\(?(?:da|di|dal) (?:frumento|grano|orzo)\\)?)?', 'destrosio(?: ?\\(?(?:da|di) (?:frumento|grano)\\)?)?',
      '(?:alcool|alcol|distillat\\w*|acquavite) (?:di|da) (?:frumento|grano|orzo|segale)',
      'pasta (?:di|d[\'’]) ?(?:mandorl\\w*|nocciol\\w*|pistacch\\w*|sesamo|olive|acciug\\w*|zucchero|cacao|arachid\\w*|riso|mais|legumi|lenticchi\\w*|ceci|piselli|quinoa|fagioli|konjac)'].join('|'), 'g'),
    campo: /glutine|frumento|grano|cereal/ },
  { id: 'crostacei', nome: 'crostacei', ingr: /\b(gamber\w*|scamp\w*|aragost\w*|astic\w*|granchi\w*|crostace\w*|mazzancoll\w*|canocch\w*|krill)/, campo: /crostace/ },
  { id: 'uova', nome: 'uova', ingr: /\b(uovo|uova|tuorl\w*|album\w*|maiones\w*|ovoprodott\w*|ovoalbumin\w*|meringh\w*|meringa|lisozima)\b/,
    togli: /\bsenza uov[ao]\b|uova di (?:lompo|salmone|pesce|trota|storione|aringa|riccio)/g, campo: /uov/ },
  { id: 'pesce', nome: 'pesce', ingr: /\b(pesce|pesci|acciug\w*|alici|tonno|salmone|merluzz\w*|baccal\w*|sgombr\w*|sardin\w*|sarde|colatura|trota|branzino|orata|spigola|sogliola|nasello|platessa|surimi|aring\w*|stoccafisso|pangasio|cernia|dentice|bottarga|triglia|triglie|anguill\w*|palombo|ricciola|cefal\w*|alalunga|caviale|storione|coregon\w*|persico|luccio|salmerino|lompo|scorfano|sugarello|muggine|lampuga|tilapia|halibut|eglefino|rana pescatrice)\b/, campo: /pesc/ },
  { id: 'arachidi', nome: 'arachidi', ingr: /arachid|nocciolin[ae]/, campo: /arachid|nocciolin/ },
  { id: 'soia', nome: 'soia', ingr: /\b(soia|soja|tofu|edamame|miso|tempeh|shoyu|tamari)\b/,
    togli: /\bsenza soia\b|olio (?:raffinato )?(?:di )?(?:semi di )?soia(?: raffinato)?|(?:tocoferol\w*|fitosterol\w*)[^,;]{0,30}soia/g, campo: /soia|soja/ },
  { id: 'latte', nome: 'latte',
    ingr: /\b(latte|lattosio|burro|panna|formagg\w*|yogurt|kefir|mozzarell\w*|ricotta|parmigiano|pecorino|caseina|caseinat\w*|siero|stracchino|mascarpone|lattoproteine|latticello|latticini|gorgonzola|taleggio|fontina|scamorz\w*|provol\w*|squacquerone|besciamella|gelato|asiago|montasio|emmental\w*|groviera|gruviera|caciocavall\w*|caciott\w*|crescenza|robiola|burrata|quark|feta|brie|camembert|cheddar|ghee|caprino|tomino|primo ?sale|quartirolo|casatella|lattoalbumin\w*|lattoglobulin\w*)\b|crème fraîche|creme fraiche|grana (?:padano|trentino)|\bgrana\b(?!\s+(grossa|fine|media))/,
    togli: FINTO_LATTE,
    campo: /latte|lattosio|latticin|lattier|casear/ },
  { id: 'frutta_a_guscio', nome: 'frutta a guscio',
    ingr: /\b(mandorl\w*|nocciol(?:a|e|at[ao])|anacard\w*|pistacch\w*|pecan|macadamia|giandui\w*|marzapane|pralinat\w*|frangipane|torron\w*|frutta a guscio|noc[ei] del (?:brasile|queensland))\b|\bnoci\b(?! d[ie]l? cocco)|\bnoce\b(?! (?:moscata|d[ie]l? cocco|d[ie]l? (?:vitello|suino|maiale|manzo|bovino|tacchino|agnello|prosciutto|burro)))/,
    campo: /guscio|frutta secca|mandorl|nocciol|noci|pistacch|anacard|pecan|macadamia/ },
  { id: 'sedano', nome: 'sedano', ingr: /\bsedano\b/, campo: /sedano/ },
  { id: 'senape', nome: 'senape', ingr: /\b(senape|mostard\w*)\b/, campo: /senape/ },
  { id: 'sesamo', nome: 'sesamo', ingr: /\b(sesamo|tahin\w*|gomasio)\b/, campo: /sesamo/ },
  { id: 'solfiti', nome: 'solfiti', ingr: /solfit|solforos|\be[\s-]?22[0-8]\b|\bso2\b|so₂/, campo: /solfit|solforos|\bso2\b|so₂|\be[\s-]?22[0-8]\b/ },
  { id: 'lupini', nome: 'lupini', ingr: /lupin/, campo: /lupin/ },
  { id: 'molluschi', nome: 'molluschi', ingr: /\b(cozz\w*|vongol\w*|calamar\w*|polpo|polpi|seppi\w*|mollusc\w*|ostric\w*|totan\w*|capesant\w*|lumach\w*|fasolar\w*|tellin\w*|cannolicch\w*|moscardin\w*)/, campo: /mollusc/ },
];
const cerca = (t) => ALLERGENI.filter((a) => a.ingr.test(a.togli ? t.replace(a.togli, ' ') : t));
// Il campo allergeni può NEGARE («Senza glutine», «Non contiene latte»): la negazione non è una dichiarazione. Si
// ferma a una parola intera («presenza» non è «senza») e alla frase dopo («Senza glutine: contiene latte»).
const togliNegazioni = (t) => t.replace(/\b(senza|non contiene|privo di|priva di|esente da)\b(?:(?!\b(?:contiene|contenere|può|puo|tracce|ma|però)\b)[^,.;:–—()\n]){0,40}/g, ' ');
const dichiarato = (a, campo) => a.campo.test(campo) || a.ingr.test(a.togli ? campo.replace(a.togli, ' ') : campo);
const NESSUN_ALLERGENE = /nessuno dei 14|nessun allergene|senza allergeni/;
const NON_VEGANO = /\b(latte|burro|panna|formagg\w*|yogurt|kefir|mozzarella|ricotta|uovo|uova|miele|pollo|manzo|maiale|vitello|prosciutto|salame|strutto|gelatina|pesce|tonno|acciug\w*)\b/;
const NON_VEGANO_TOGLI = FINTO_LATTE;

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
  vietato: 'prodotto che MyCity non può vendere', contatti: 'contatti per comprare fuori dal sito', 'prezzo-impossibile': 'prezzo impossibile',
  'scorte-impossibili': 'scorte oltre 10.000',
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
// Un nome di 5.000 caratteri non deve riempire il messaggio (collaudo 2): nel messaggio si accorcia.
const corto = (n, max = 80) => (n.length > max ? n.slice(0, max - 1) + '…' : n);
const nomeDi = new Map(prodotti.map((p) => [p.id, corto(testo(p.name) || '(senza nome)')]));

// Le regole del controllo del sito (mycity, lib/products/controllo-della-scheda.ts, commit 134464b della mycity#433),
// copiate uguali: i prodotti che MyCity non può vendere (con le loro scuse: «pistola per silicone», «pantalone a
// sigaretta», «borsa color tabacco»), i contatti per comprare fuori dal sito (non i codici: «Art. 3456789012»), i
// numeri impossibili. Uno spazio nella parola vale anche un trattino («sex-toy»).
const normalizza = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`´]/g, "'").toLowerCase().replace(/\s+/g, ' ').trim();
const ECCEZIONI = Object.freeze({
  // Anche con qualche parola in mezzo: «Pistola professionale per silicone», «Pistola in metallo per cartucce di
  // silicone» (collaudo del 10/12).
  'pistol*': {
    dopo: /^\s+(per|da|a|ad|termica|termiche|sparapunti|sparachiodi|incollatrice|graffatrice|silicone|colla|lavaggio|spruzzo|aria|soffiante|giocattolo|verniciatura)\b|^(\s+[a-z]+){1,4}\s+(per|da|di)\s+(cartucc[a-z]*\s+(di\s+)?)?(silicone|silicon[a-z]*|sigillant[a-z]*|colla|vernic[a-z]*|pittura|schiuma|aria|acqua|lavaggio|grasso|rivetti|chiodi|punti)\b/,
  },
  'fucil*': { dopo: /^\s+(affila[a-z]*|per affilare|da cucina|da macellaio)\b/ },
  'farmac*': { prima: /(porta|portapillole|borsa|borsello|astuccio|scatola|scatolina|contenitore|organizer|armadietto)\s*(per\s+(i\s+)?|dei\s+|da\s+)?$/ },
  'medicinal*': {
    prima: /(porta|astuccio|scatola|contenitore|organizer|armadietto|erbe|erba|piante|pianta|piantine)\s*(per\s+(i\s+)?|dei\s+|da\s+)?$/,
    dopo: /^\s+(da giardino|aromatic|in vaso)/,
  },
  'sigarett*': { prima: /((^|\s)a|pantalon[ei]|jeans|gonna|taglio|modello|linea)\s*$/ },
  // «sigar*» trova anche «sigaretta»: le stesse scuse del pantalone a sigaretta.
  'sigar*': { prima: /((^|\s)a|pantalon[ei]|jeans|gonna|taglio|modello|linea)\s*$/ },
  // Il colore anche senza «color»: «Borsa in pelle tabacco», «Giacca tabacco» (collaudo del 10/12).
  'tabacc*': {
    prima: /(color|colore|colori|tinta|tonalita|marrone|pelle|camoscio|cuoio|scamosciat[a-z]*|velluto|suede|giacca|giubbotto|cappotto|borsa|borsetta|zaino|cintura|scarpe|scarpa|stivali|stivaletti|mocassini|sneakers|portafoglio|pantalon[ei]|maglion[ei]|divano|poltrona)\s*$/,
    dopo: /^\s+(scuro|chiaro)\b/,
  },
  'replica': { prima: /(modellino|modello)\s*$/, dopo: /^\s+in scala\b/ },
  'imitazion*': { dopo: /^\s+(pelle|legno|marmo|pietra|cuoio|corno|osso|madreperla|tartaruga|pelliccia|coccodrillo|rettile|pitone|perla|perle)\b/ },
  'ecologic*': { prima: /(pelle|ecopelle|similpelle|pelliccia|cuoio)\s*$/ },
  'previen*': {
    dopo: /^\s+(la |il |lo |l'|i |le |gli )?(corrosione|ruggine|graffi|macchie|pieghe|cattivi odori|odori|muffa|calcare|umidita|scivolamenti|furti|ammaccature|urti)\b/,
  },
  'n. 1': { dopo: /^[,.]\d/ },
  'n.1': { dopo: /^[,.]\d/ },
  'numero 1': { dopo: /^[,.]\d/ },
  noce: { dopo: /^\s+(moscata|di cocco)\b/ },
  noci: { dopo: /^\s+(moscate|di cocco)\b/ },
  'garantit*': { dopo: /^\s+(dal|dalla|dai|per legge|di legge)\b/ },
});
const trovaVoce = (t, voce, eccezione = ECCEZIONI[voce]) => {
  const radice = voce.endsWith('*');
  const pulita = radice ? voce.slice(0, -1) : voce;
  const corpo = pulita.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[\\s-]+');
  const confineDopo = pulita.endsWith("'") ? '' : '(?![a-z0-9])';
  const re = new RegExp(`(?:^|[^a-z0-9])(${corpo}${radice ? '[a-z]*' : ''})${confineDopo}`, 'g');
  for (let m = re.exec(t); m; m = re.exec(t)) {
    const inizio = m.index + m[0].length - m[1].length;
    const fine = inizio + m[1].length;
    if (eccezione && eccezione.prima && eccezione.prima.test(t.slice(Math.max(0, inizio - 40), inizio))) continue;
    if (eccezione && eccezione.dopo && eccezione.dopo.test(t.slice(fine, fine + 40))) continue;
    return m[1];
  }
  return null;
};
const VIETATI = ['arma da fuoco', 'armi da fuoco', 'munizion*', 'proiettil*', 'polvere da sparo', 'pistol*', 'fucil*', 'revolver', 'tirapugni',
  'cocaina', 'marijuana', 'hashish', 'cannabis', 'canapa light', 'cbd', 'thc', 'stupefacent*',
  'farmac*', 'medicinal*', 'antibiotic*', 'ricetta medica', 'su ricetta', 'con obbligo di ricetta',
  'sigarett*', 'sigar*', 'tabacc*', 'svapo', 'e-cig', 'nicotina',
  'replica', 'repliche', 'imitazion*', "falso d'autore", 'taroccat*', 'contraffatt*',
  'sex toy', 'vibrator*', 'erotic*', 'porno*', 'solo per adulti', 'vietato ai minori', 'vietata ai minori'];
const CONTATTI = [
  { re: /([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/, cosa: 'un’email' },
  { re: /((?:https?:\/\/|www\.)\S+)/, cosa: 'un sito' },
  { re: /(?:^|[^a-z0-9@.-])([a-z][a-z0-9-]+\.(?:it|com|net|org|eu|shop|store))(?![a-z0-9])/, cosa: 'un sito' },
  { re: /(?:^|[^a-z0-9.@])(@[a-z0-9_.]{3,})/, cosa: 'un profilo social' },
  { re: /(?:^|\D)((?:\+39[\s./-]?)?(?:3\d{2}|0\d{1,3})[\s./-]?\d{3}[\s./-]?\d{3,5})(?!\d)/, cosa: 'un telefono',
    scusa: /(art|articolo|cod|codice|rif|riferimento|sku|ean|lotto|matricola|serie|p\.?\s?iva|partita iva|c\.?\s?f)\.?\s*(n\.?|n°|nr\.?|#|:)?\s*$/ },
  { re: /(it\d{2}[a-z]\d{10}[0-9a-z]{12})/, cosa: 'un IBAN', senzaSpazi: true },
];
const trovaContatto = (testoN, c) => {
  const t = c.senzaSpazi ? testoN.replace(/\s+/g, '') : testoN;
  const re = new RegExp(c.re.source, 'g');
  for (let m = re.exec(t); m; m = re.exec(t)) {
    const inizio = m.index + m[0].length - m[1].length;
    if (c.scusa && c.scusa.test(t.slice(Math.max(0, inizio - 24), inizio))) continue;
    return m[1];
  }
  return null;
};
// Un prezzo sotto i 10 centesimi è normale se è al grammo o al millilitro (come il sito).
const UNITA_PICCOLE = new Set(['g', 'ml']);
const testiDi = (p) => [testo(p.name), testo(p.description), ...(Array.isArray(p.tags) ? p.tags.filter((x) => typeof x === 'string') : []),
  ...Object.values(attributi(p)).filter((v) => typeof v === 'string')].map(normalizza).filter(Boolean);
const paroleTipo = (p) => {
  const marca = new Set(minuscolo(attr(p, 'marca')).split(/[^a-zà-ù]+/).filter(Boolean));
  return new Set(minuscolo(p.name).split(/[^a-zà-ù]+/).filter((w) => w.length >= 4 && !PAROLE_VUOTE.has(w) && !marca.has(w)));
};
const tipi = new Map(prodotti.map((p) => [p.id, paroleTipo(p)]));

const schede = [];
const nonMisurate = new Map(); // id → Set di regole che oggi non si sono potute misurare
let ignorati = 0;

for (const p of prodotti) {
  const problemi = [];
  // `dettaglio`: quello che cambia dentro la stessa regola (quali allergeni, quale peso). Entra nella chiave della
  // memoria, così «manca il latte» che diventa «manca il latte e le uova» è una novità (collaudo 2).
  const metti = (regola, gravita, frase, dettaglio = '') => problemi.push({ regola, gravita, frase, dettaglio: String(dettaglio) });
  const salta = new Set();
  const nome = testo(p.name);
  const descr = testo(p.description);
  const servizio = minuscolo(p.tipo) === 'servizio';
  const cat = p.category_id ? categorie.get(p.category_id) : null;
  const alimento = !servizio && catPiene && !!cat && eAlimento(cat);
  const negozio = negozi.get(p.seller_id);
  const prezzo = p.price == null ? null : Number(p.price);
  const vv = variantiDi.get(p.id) || [];
  const conVarianti = !!p.has_variants || vv.length > 0;
  const inVendita = p.status === 'available' && (!negPieni || (!!negozio && negozio.approval_status === 'approved')) && !p.tolto_dallo_staff_at;
  const tuttoIlTesto = `${nome}\n${descr}`;
  if (!catPiene && !servizio) { REGOLE_ALIMENTI.forEach((r) => salta.add(r)); REGOLE_CATEGORIA.forEach((r) => salta.add(r)); }
  if (!negPieni) salta.add('negozio-manca');
  if (!L.varianti.ok || L.varianti.parziale) REGOLE_VARIANTI.forEach((r) => salta.add(r));

  // nome
  if (nome.length < 3) metti('nome-manca', 'grave', 'manca il nome del prodotto');
  else {
    if (nome.length > 120) metti('nome-lungo', 'minore', `il nome è lunghissimo (${nome.length} caratteri): nell'elenco si taglia`);
    if (nome.length > 6 && nome === nome.toUpperCase() && /[A-Z]/.test(nome)) metti('nome-maiuscolo', 'minore', 'il nome è tutto in maiuscolo');
  }
  // Non «da completare» né «segnaposto» (collaudo 2: «album da completare», «Segnaposto in legno», «XXX-Large»).
  if (/lorem ipsum|\btodo\b|\[\s*inserire|inserire qui|testo di esempio|(?<![-\w])xxx(?![-\w])/i.test(tuttoIlTesto)) metti('testo-segnaposto', 'grave', 'nel nome o nella descrizione c’è un testo segnaposto, non definitivo');
  // vietato e contatti, su tutti i testi della scheda (come il sito)
  const testi = testiDi(p);
  const vietata = VIETATI.map((v) => testi.map((t) => trovaVoce(t, v)).find(Boolean)).find(Boolean);
  if (vietata) metti('vietato', 'grave', `la scheda parla di «${esc(vietata)}»: sembra un prodotto che MyCity non può vendere`, vietata);
  const contatto = CONTATTI.map((c) => { for (const t of testi) { const m = trovaContatto(t, c); if (m) return [c.cosa, m]; } return null; }).find(Boolean);
  if (contatto) metti('contatti', 'medio', `nella scheda c’è ${contatto[0]} («${esc(corto(contatto[1].trim(), 40))}»): si compra dal sito, non fuori`, contatto[0]);

  // prezzo
  if (prezzo == null || !Number.isFinite(prezzo) || prezzo <= 0) metti('prezzo-manca', 'grave', 'manca il prezzo, o è zero');
  else {
    if (prezzo < 0.1 && !UNITA_PICCOLE.has(minuscolo(p.unit))) metti('prezzo-impossibile', 'grave', `il prezzo è di ${euro(prezzo)}: sotto i 10 centesimi è quasi certo un errore`, 'prezzo basso');
    else if (prezzo > 10000) metti('prezzo-impossibile', 'medio', `il prezzo è di ${euro(prezzo)}: sopra i 10.000 € controlla che non sia un errore`, 'prezzo alto');
    if (alimento && prezzo > PREZZO_ALTO_ALIMENTI) metti('prezzo-alto', 'medio', `prezzo di ${euro(prezzo)} per un alimento: controlla che non sia un errore di battitura`);
    if (Math.abs(prezzo * 100 - Math.round(prezzo * 100)) > 1e-6) metti('prezzo-centesimi', 'minore', `il prezzo ha più di due decimali (${prezzo})`);
    // Il prezzo nel nome: contano solo le cifre che sono il prezzo, non «2 € di sconto», «da 1 €», «era 15 €», «ogni 100 g 3 €».
    const nelNome = [];
    for (const m of nome.matchAll(/(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:€|euro\b)|€\s*(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/gi)) {
      const prima = nome.slice(Math.max(0, m.index - 16), m.index).toLowerCase();
      const dopo = nome.slice(m.index + m[0].length, m.index + m[0].length + 28).toLowerCase();
      // …né il prezzo al chilo o al pezzo: «12 €/kg», «2 € l’una», «1,50 € cad.» (collaudo 2).
      if (/^\s*(?:\/\s*|al |a |per |all['’]\s*)(?:kg|chilo|chili|etto|hg|g|gr|grammi|l|lt|litro|litri|ml|pezzo|pz|confezione|cad\w*)\b/.test(dopo)
        || /^\s*(?:l['’]\s*un[oa]|cad\b|cadaun[oa]|ciascun[oa]|ognun[oa])/.test(dopo)) continue;
      if (/(sconto|\bda|sopra|oltre|ogni|\bera|risparmi\w*|meno|fino a|[-–]|\bper|\bg|\bkg|\bml|\bl)\s*$/.test(prima) || /^\s*(di sconto|in meno|di risparmio)/.test(dopo)
        || /^\s*(?:(?:al|all['’]|a|ogni|per) ?(?:mese|anno|settimana|giorno)\s*)?(\+\s*iva|più iva|iva esclusa|escluso iva|oltre iva)/.test(dopo)) continue;
      const v = leggiNumero(m[1] || m[2]);
      if (Number.isFinite(v)) nelNome.push(v);
    }
    if (nelNome.length && !nelNome.some((v) => Math.abs(v - prezzo) <= 0.005)) metti('prezzo-nel-nome', 'grave', `il nome dice ${euro(nelNome[0])}, ma il prezzo della scheda è ${euro(prezzo)}`, nelNome[0]);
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
    else if (catPiene && !cat) metti('categoria-inesistente', 'grave', 'la categoria della scheda non esiste più');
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
  if (negPieni && !negozio) metti('negozio-manca', 'grave', 'il negozio della scheda non esiste');
  if (p.stock != null && Number(p.stock) < 0) metti('scorte-negative', 'grave', `le scorte sono negative (${p.stock})`);
  if (p.stock != null && Number(p.stock) > 10000) metti('scorte-impossibili', 'minore', `le scorte sono più di 10.000 (${p.stock}): controlla che non sia un errore`, 'scorte');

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
    // «per condire pane e verdure»: le parole si concatenano, e l'elenco dopo («pane e verdure») si toglie tutto.
    const ABBINAMENTI = /(?:\b(?:per|sulla|sul|sullo|sui|sulle|condire|accompagnare|abbinare|spalmare|ideale con|perfett\w* con|da abbinare a|servire con|gustare con|insieme a|insieme al)\s+)+(?:(?:la|il|lo|i|le|gli|l['’]|un|una)\s*)?[a-zà-ù]+(?:\s*(?:,|\be\b|\bo\b|\bed\b|\boppure\b)\s*(?:(?:la|il|lo|i|le|gli|l['’])\s*)?[a-zà-ù]+)*/g;
    const nelTestoAll = ingredienti ? [] : cerca(minuscolo(`${nome} ${descr}`).replace(ABBINAMENTI, ' '));
    const ids = (l) => l.map((a) => a.id).sort().join('+');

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
        if (trovati.length) metti('allergeni-contraddetti', 'grave', `gli allergeni dicono «nessuno», ma negli ingredienti c’è ${trovati.map((a) => a.nome).join(', ')}`, ids(trovati));
        else if (soloTracce.length) metti('tracce-non-dichiarate', 'medio', `gli allergeni dicono «nessuno», ma ci possono essere tracce di ${soloTracce.map((a) => a.nome).join(', ')}`, ids(soloTracce));
      } else {
        const mancano = trovati.filter((a) => !dichiarato(a, allergeni));
        if (mancano.length) metti('allergene-non-dichiarato', 'grave', `negli ingredienti c’è ${mancano.map((a) => a.nome).join(', ')}, ma gli allergeni non lo dicono`, ids(mancano));
        const tracceMancano = soloTracce.filter((a) => !dichiarato(a, allergeni));
        if (tracceMancano.length) metti('tracce-non-dichiarate', 'medio', `ci possono essere tracce di ${tracceMancano.map((a) => a.nome).join(', ')}, e gli allergeni non lo dicono`, ids(tracceMancano));
      }
    }
    const tag = tagDi(p);
    const vegano = attrSi(p, 'vegano') || tag.some((t) => /^vegan[oa]?$/.test(t)) || /\bvegan[oa]?\b/i.test(nome);
    if (vegano && ingredienti && NON_VEGANO.test(ingredienti.replace(NON_VEGANO_TOGLI, ' '))) metti('vegano-falso', 'grave', 'è detto vegano, ma negli ingredienti c’è un prodotto animale');
    if (vegano && !ingredienti) metti('vegano-senza-prova', 'medio', 'è detto vegano, ma senza ingredienti non si può controllare');
    const senzaGlutine = attrSi(p, 'senza_glutine') || /senza glutine|gluten free/i.test(nome) || tag.some((t) => /senza glutine|gluten free/.test(t)) || /senza glutine/.test(allergeniOriginale);
    // L'amido di frumento deglutinato è ammesso nel «senza glutine» (resta frumento: va fra gli allergeni).
    const GLUTINE = ALLERGENI[0];
    const glutineVero = GLUTINE.ingr.test(principale.replace(/(?:amido di )?(?:frumento|grano) deglutinat\w*/g, ' ').replace(GLUTINE.togli, ' '));
    if (senzaGlutine && glutineVero) metti('senza-glutine-falso', 'grave', 'è detto senza glutine, ma negli ingredienti c’è un cereale col glutine');
    const senzaLattosio = attrSi(p, 'senza_lattosio') || /senza lattosio/i.test(nome) || tag.some((t) => /senza lattosio/.test(t));
    const LATTE = ALLERGENI.find((a) => a.id === 'latte');
    if (senzaLattosio && /\b(latte|panna|formagg\w*|burro)\b/.test(principale.replace(LATTE.togli, ' ')) && !/delattosat|senza lattosio|lattasi/.test(ingredienti)) {
      metti('senza-lattosio-da-verificare', 'medio', 'è detto senza lattosio, ma negli ingredienti c’è latte senza la parola «delattosato»');
    }
    if (/\bbio\b|biologic/i.test(nome) && attrNo(p, 'bio')) metti('bio-contraddetto', 'medio', 'il nome dice biologico, ma il campo «bio» dice di no');

    // il peso (non sui prodotti con varianti: ogni variante può avere il suo)
    if (!conVarianti) {
      // Il campo può dire anche i pezzi («250 g (2 pezzi da 125 g)», «80 g x 3»): conta un totale solo, e un nome con
      // il peso del pezzo non lo contraddice.
      const pesoCampo = quantita(peso, false);
      const totali = pesoCampo.filter((q, i) => !pesoCampo.slice(0, i).some((r) => uguali(q, r)));
      // il totale scritto nel testo deve essere il totale del campo, o il pezzo che il campo dichiara («80 g x 3»);
      // non il contrario: «Yogurt 2x125 g» con il campo «125 g» non combacia.
      const combacia = (q) => pesoCampo.some((c) => c.dim === q.dim && (vicini(q.v, c.v) || vicini(q.v, c.uno)));
      const nelNome = quantita(nome, false);
      const nelResto = [...quantita(attr(p, 'alt_text'), false), ...quantita(descr, true)];
      const nelTesto = [...nelNome, ...nelResto];
      // Lo sfuso si pesa al banco: il peso della confezione non c'è (collaudo 2).
      const sfuso = /^(kg|g|gr|grammi|hg|etto|etti|l|lt|litro|litri)$/i.test(testo(p.unit)) || /\bsfus[oiae]\b|\bal (?:kg|chilo|litro)\b|all['’]etto|\ba(?:l)? peso\b/i.test(tuttoIlTesto);
      if (totali.length === 1) {
        // Prima il nome, che è quello che il cliente legge: se ha un peso, deve essere quello del campo. Se il nome non
        // ha pesi si guarda il resto del testo, dove basta che UNO dei pesi sia quello del campo (porzioni, pezzi…).
        const stessa = (l) => l.filter((q) => q.dim === pesoCampo[0].dim);
        const nomeQ = stessa(nelNome);
        const restoQ = stessa(nelResto);
        const diverso = nomeQ.length ? (nomeQ.some(combacia) ? null : ['il nome', nomeQ[0]])
          : restoQ.length && !restoQ.some(combacia) ? ['il testo', restoQ[0]] : null;
        if (diverso) metti('peso-diverso', 'grave', `${diverso[0]} dice ${esc(diverso[1].scritto)}, ma il campo peso dice ${esc(peso)}`, Math.round(diverso[1].v));
      } else if (!pesoCampo.length && !testo(peso)) {
        const diversi = nelTesto.filter((q, i) => !nelTesto.slice(0, i).some((r) => combaciano(q, r)));
        if (diversi.length > 1) metti('peso-diverso', 'medio', `il testo dice pesi diversi (${esc(diversi[0].scritto)} e ${esc(diversi[1].scritto)}) e il campo peso è vuoto`, diversi.map((q) => Math.round(q.v)).join('+'));
        else if (diversi.length === 1) metti('peso-solo-nel-testo', 'minore', `il peso (${esc(diversi[0].scritto)}) è scritto solo nel testo: va anche nel campo peso`);
        else if (!sfuso) metti('peso-manca', 'medio', 'manca il peso o la quantità della confezione');
      }
    }
  }

  // Una scheda che non è in vendita (bozza, negozio non approvato, tolta dallo staff) non è urgente: i suoi «da
  // sistemare subito» scendono a «da sistemare» (collaudo 2). Restano gravi «tolto ma in vendita» e «negozio che non esiste».
  if (!inVendita) for (const x of problemi) if (x.gravita === 'grave' && !['tolto-ma-in-vendita', 'negozio-manca'].includes(x.regola)) x.gravita = 'medio';
  // un problema solo per regola: si tiene il più grave
  const ordine = { grave: 0, medio: 1, minore: 2 };
  const unici = new Map();
  for (const x of problemi) if (!unici.has(x.regola) || ordine[x.gravita] < ordine[unici.get(x.regola).gravita]) unici.set(x.regola, x);
  nonMisurate.set(p.id, salta);
  const zittiti = [...unici.values()].filter((x) => IGNORA.has(p.id) || IGNORA.has(`${p.id}|${x.regola}`));
  ignorati += zittiti.length;
  schede.push({
    id: p.id, nome: corto(nome || '(senza nome)'), negozio: negozio ? corto(testo(negozio.store_name) || '(negozio senza nome)', 60) : negPieni ? '(negozio sconosciuto)' : '(negozi non letti)',
    in_vendita: inVendita, alimento, servizio,
    problemi: [...unici.values()].filter((x) => !salta.has(x.regola) && !zittiti.includes(x)).sort((a, b) => ordine[a.gravita] - ordine[b.gravita]),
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
// La chiave di un problema: scheda | regola | gravità | dettaglio. Un problema già visto e oggi non misurabile (la sua
// fonte non si è letta, la scheda non è arrivata perché la lettura è parziale, una foto non si è aperta) si porta
// avanti: non è «risolto».
const chiave = (s, x) => [s.id, x.regola, x.gravita, ...(x.dettaglio ? [x.dettaglio] : [])].join('|');
const prima = Array.isArray(memoria.ultime_chiavi) ? memoria.ultime_chiavi : null;
const primaVolta = prima === null;
const presenti = new Set(prodotti.map((p) => p.id));
const misurate = schede.flatMap((s) => s.problemi.map((x) => chiave(s, x)));
const misurateOggi = new Set(misurate.map((k) => k.split('|').slice(0, 2).join('|')));
const incerte = new Set([...(L.prodotti.parziale ? REGOLE_INCROCIATE : []), ...(fotoIncomplete ? ['foto-in-altra-scheda'] : [])]);
const portate = cieco ? (prima || []) : (prima || []).filter((k) => {
  const [id, regola] = k.split('|');
  if (misurateOggi.has(`${id}|${regola}`)) return false;
  if (IGNORA.has(id) || IGNORA.has(`${id}|${regola}`)) return false;
  if (!presenti.has(id)) return L.prodotti.parziale;
  if (incerte.has(regola)) return true;
  return (nonMisurate.get(id) || new Set()).has(regola);
});
const chiavi = [...new Set([...misurate, ...portate])].sort();
const setPrima = new Set(prima || []);
const setOra = new Set(chiavi);
const nuove = cieco ? [] : chiavi.filter((k) => !setPrima.has(k));
const risolte = cieco ? [] : (prima || []).filter((k) => !setOra.has(k));
// Le fonti cieche: una che smette di leggersi (o torna) è una novità, anche se nessun problema cambia (collaudo 2).
const gapPrima = new Set(Array.isArray(memoria.ultimi_gap) ? memoria.ultimi_gap : []);
const gapNuovi = cieco ? [] : gapChiavi.filter((g) => !gapPrima.has(g));
const gapTornati = cieco ? [] : [...gapPrima].filter((g) => !gapChiavi.includes(g));
const oggi = oraRoma({ year: 'numeric', month: '2-digit', day: '2-digit' });
const oggiIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ADESSO));
// Il riepilogo della settimana: dovuto dal lunedì, finché non è partito (se il lunedì Telegram non l'ha preso, parte il
// martedì), quando resta qualcosa da dire: problemi aperti, fonti cieche, prodotti non letti.
const giornoSettimana = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', weekday: 'short' }).format(new Date(ADESSO)));
const lunediIso = new Date(Date.parse(oggiIso) - Math.max(0, giornoSettimana) * 864e5).toISOString().slice(0, 10);
const ultimoRiepilogo = /^\d{4}-\d{2}-\d{2}$/.test(String(memoria.ultimo_riepilogo || '')) ? memoria.ultimo_riepilogo : '';
const daDire = cieco || conProblemi.length > 0 || gapChiavi.length > 0 || portate.length > 0;
const riepilogo = daDire && ultimoRiepilogo < lunediIso;
const modalitaCambiata = memoria.modalita !== undefined && memoria.modalita !== (VERO ? 'vero' : 'prova');
// Cieco: si dice la prima volta, e di nuovo se cambia la modalità (prova → vero da ciechi, collaudo 2).
const cambiato = cieco ? (memoria.ultimo_cieco !== true || modalitaCambiata)
  : (primaVolta || modalitaCambiata || nuove.length > 0 || risolte.length > 0 || memoria.ultimo_cieco === true || gapNuovi.length > 0 || gapTornati.length > 0);
// Il silenzio della notte rimanda il messaggio, al massimo di 20 ore: un SILENZIO che copre le 7:20 non zittisce per sempre.
let silenzio = SILENZIO;
if (SILENZIO && VERO && (cambiato || riepilogo)) {
  const dal = Date.parse(String(memoria.rimandato_dal || ''));
  if (!Number.isFinite(dal)) memoria.rimandato_dal = new Date(ADESSO).toISOString();
  else if (ADESSO - dal > 20 * 3600e3) silenzio = false;
}
const manda = VERO && !silenzio && (cambiato || riepilogo);

// ---- il messaggio --------------------------------------------------------------------------------
const PAROLA = { grave: 'da sistemare subito', medio: 'da sistemare', minore: 'da migliorare' };
const ORD = { grave: 0, medio: 1, minore: 2 };
const plurale = (n, uno, tanti) => (n === 1 ? uno : tanti);
const quando = `${oggi} ${oraRoma({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`;
const testa = [`<b>Controllo delle schede prodotto</b> · ${quando}${VERO ? '' : ' · prova'}`, ''];
if (cieco) {
  testa.push(`Oggi non ho potuto leggere i prodotti (${esc(L.prodotti.motivo)}). Non vuol dire che sono a posto: tengo i problemi dell’ultimo controllo e riprovo domani alle 7:20.`);
  if (riepilogo && !cambiato) testa.push('È il promemoria del lunedì: i prodotti non si leggono ancora.');
} else {
  const n = numeri.con_problemi;
  const esito = n
    ? `${n} ${plurale(n, 'ha', 'hanno')} qualcosa che non combacia: ${numeri.gravi} ${PAROLA.grave}, ${numeri.medi} ${PAROLA.medio}, ${numeri.minori} ${PAROLA.minore}.`
    : gap.length ? 'Fra quello che ho potuto controllare, tutte combaciano.' : 'Tutte combaciano.';
  testa.push(`Ho guardato ${numeri.schede} ${plurale(numeri.schede, 'scheda', 'schede')} di ${numeri.negozi} ${plurale(numeri.negozi, 'negozio', 'negozi')}. ${esito}`);
  if (!primaVolta && (nuove.length || risolte.length)) testa.push(`Rispetto all’ultimo controllo: ${nuove.length} ${plurale(nuove.length, 'problema nuovo', 'problemi nuovi')}, ${risolte.length} ${plurale(risolte.length, 'risolto', 'risolti')}.`);
  else if (riepilogo && !cambiato) testa.push('Niente è cambiato dall’ultimo controllo: è il riepilogo del lunedì.');
  if (gapNuovi.length) testa.push(`<i>Da oggi non riesco a controllare: ${esc(gapNuovi.join(', '))}.</i>`);
  if (gapTornati.length) testa.push(`<i>Di nuovo controllato: ${esc(gapTornati.join(', '))}.</i>`);
  if (portate.length) testa.push(`<i>${portate.length} ${plurale(portate.length, 'problema già visto non si è potuto ricontrollare: resta aperto', 'problemi già visti non si sono potuti ricontrollare: restano aperti')}.</i>`);
  // Le novità per nome, in cima e prima di tutto il resto: anche quando l'elenco si raggruppa o si taglia, un
  // problema nuovo non finisce in «e altre 38» (collaudo 2).
  if (!primaVolta && nuove.length) {
    const perChiave = new Map();
    for (const s of schede) for (const x of s.problemi) perChiave.set(chiave(s, x), [s, x]);
    const elenco = nuove.map((k) => perChiave.get(k)).filter(Boolean).sort((a, b) => ORD[a[1].gravita] - ORD[b[1].gravita]);
    const righeNuove = [];
    let spazio = 1400;
    for (const [s, x] of elenco) {
      const r = `• <b>${esc(s.nome)}</b> (${esc(s.negozio)}): ${PAROLA[x.gravita]}, ${x.frase}`;
      if (r.length > spazio) break;
      righeNuove.push(r); spazio -= r.length + 1;
    }
    if (righeNuove.length) {
      testa.push('', '<b>Novità</b>', ...righeNuove);
      if (righeNuove.length < elenco.length) testa.push(`<i>…e ${plurale(elenco.length - righeNuove.length, 'un’altra novità, segnata', `altre ${elenco.length - righeNuove.length} novità, segnate`)} «(nuovo)» qui sotto o nell’esecuzione di oggi su n8n.</i>`);
    }
  }
}
const coda = [];
if (gap.length) coda.push(`\n<i>Non controllato: ${esc(gap.join(' · '))}.</i>`);
if (ignorati) coda.push(`<i>${ignorati} ${plurale(ignorati, 'problema messo', 'problemi messi')} a tacere in Config (IGNORA).</i>`);
coda.push('\nNon ho cambiato niente sul sito: le schede le corregge il negozio dal suo pannello, o Admin.');

// L'elenco: negozio → scheda → problemi. Se è troppo lungo si tolgono prima i minori, poi i medi (le schede rimaste
// senza righe spariscono con loro); se ancora non basta si raggruppa per tipo di problema. Un grave non sparisce mai.
const perNegozio = new Map();
for (const s of [...conProblemi].sort((a, b) => Number(b.in_vendita) - Number(a.in_vendita) || a.nome.localeCompare(b.nome))) {
  if (!perNegozio.has(s.negozio)) perNegozio.set(s.negozio, []);
  perNegozio.get(s.negozio).push(s);
}
const riga = (s, x) => {
  const nuovo = !primaVolta && !setPrima.has(chiave(s, x));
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
  corpo = '\n<b>Per tipo di problema</b>\n' + ordinati.map((g) => {
    const altri = g.nomi.length - 3;
    return `• ${PAROLA[g.gravita]}: ${g.etichetta} — ${plurale(g.nomi.length, '1 scheda', `${g.nomi.length} schede`)}: ${esc(g.nomi.slice(0, 3).map((n) => corto(n, 40)).join(', '))}${altri > 0 ? ` ${plurale(altri, 'e un’altra', `e altre ${altri}`)}` : ''}`;
  }).join('\n');
  tolte = numeri ? numeri.minori : 0;
}
const avvisi = [];
if (tolte) avvisi.push(`\n<i>${plurale(tolte, 'E un’altra cosa meno urgente', `E altre ${tolte} cose meno urgenti`)}: l’elenco intero è nell’esecuzione di oggi del flusso su n8n.</i>`);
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
const memoriaNuova = {
  ...(cieco ? { ultimo_cieco: true }
    : { ultime_chiavi: chiavi, ultimi_gap: gapChiavi, ultimo_cieco: false, ultimo_numero_schede: schede.length }),
  modalita: VERO ? 'vero' : 'prova', rimandato_dal: null,
  ...(riepilogo ? { ultimo_riepilogo: oggiIso } : {}),
};
if (!silenzio && !manda) Object.assign(memoria, memoriaNuova);
memoria.ultimo_giro = new Date(ADESSO).toISOString();

return [{ json: { manda, cambiato, riepilogo, silenzio, prova: !VERO, cieco, raggruppato, numeri, gap, nuove, risolte, portate, ignorati, schede, messaggio, memoria_nuova: memoriaNuova } }];
