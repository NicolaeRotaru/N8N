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
// anche: allergeni, ingredienti, peso, conservazione, marca, e se combaciano fra loro (un ingrediente col latte e gli
// allergeni che non lo dicono, «vegano» col latte, il peso nel nome diverso dal campo peso).
//
// Regole che non si toccano: sola lettura, nessuna IA, nessuna scrittura sul sito. Una tabella che non si legge è
// «non controllata», mai «tutto a posto». Il messaggio parte solo quando qualcosa CAMBIA (un problema nuovo o uno
// risolto), più un riepilogo il lunedì se restano problemi.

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
const gap = [];
for (const [k, l] of Object.entries(L)) {
  if (!l.ok) gap.push(`${k}: non letti (${l.motivo})`);
  else if (l.parziale) gap.push(`${k}: letti ${l.righe.length} su ${l.totale}`);
}

// ---- le foto (dal nodo che le apre) --------------------------------------------------------------
const fotoInfo = new Map(); // url → { stato, tipo, byte, etag, errore }
let fotoNonControllate = 0;
let fotoOltre = 0;
if ($('Elenca le foto').isExecuted && $('Controlla le foto').isExecuted) {
  const elenco = $('Elenca le foto').all();
  const risposte = $('Controlla le foto').all();
  elenco.forEach((e, i) => {
    const d = e.json || {};
    if (d.salta || !d.url) return;
    fotoOltre = Math.max(fotoOltre, numero(d.oltre, 0));
    const r = (risposte[i] && risposte[i].json) || {};
    const h = r.headers || {};
    if (r.error !== undefined || !numero(r.statusCode, 0)) {
      fotoInfo.set(d.url, { errore: true });
      fotoNonControllate++;
      return;
    }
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
const attr = (p, k) => { const v = attributi(p)[k]; if (v == null) return ''; return typeof v === 'object' ? JSON.stringify(v) : testo(v); };
const SI = new Set(['true', 'sì', 'si', 'yes', '1', 'vero']);
const NO = new Set(['false', 'no', '0', 'falso']);
const attrSi = (p, k) => SI.has(minuscolo(attr(p, k)));
const attrNo = (p, k) => NO.has(minuscolo(attr(p, k)));
const indirizzo = (x) => (typeof x === 'string' ? x : x && typeof x === 'object' ? (x.url || x.src || '') : '');
const nomeFile = (url) => { const ultimo = String(url).split('?')[0].split('/').pop() || ''; return ultimo.replace(/^\d{10,}-[a-z0-9]{4,8}-/i, ''); };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const euro = (n) => `${Number(n).toFixed(2).replace('.', ',')} €`;
const PAROLE_VUOTE = new Set(['biologico', 'biologica', 'biologici', 'biologiche', 'senza', 'parzialmente', 'scremato', 'scremata',
  'intero', 'intera', 'magro', 'magra', 'fresco', 'fresca', 'freschi', 'classico', 'classica', 'naturale', 'artigianale', 'artigianali',
  'confezione', 'pezzo', 'pezzi', 'grammi', 'alla', 'allo', 'alle', 'agli', 'della', 'delle', 'dello', 'degli', 'dalla', 'nella',
  'con', 'per', 'tipo', 'gusto', 'misto', 'mista', 'grande', 'piccolo', 'piccola', 'speciale', 'offerta', 'nuovo', 'nuova']);

// Le quantità nette: 400g, 1,5 kg, 200 ml, 75 cl, 1 l. Massa in grammi, volume in millilitri.
const RE_QUANTITA = /(\d+(?:[.,]\d+)?)\s*(kg|chili|chilo|grammi|gr|g|ml|cl|litri|litro|lt|l)(?![a-zà-ù])/gi;
function quantita(s, soloDopoContenitore) {
  const out = [];
  const t = String(s || '');
  for (const m of t.matchAll(RE_QUANTITA)) {
    if (soloDopoContenitore) {
      const prima = t.slice(Math.max(0, m.index - 24), m.index).toLowerCase();
      if (!/(\bda\s*$|confezion|vasett|bottigli|barattol|format|peso|nett|brick|pacc|sacchett|vaschett|lattin|busta|scatol)/.test(prima)) continue;
    }
    const v = Number(m[1].replace(',', '.'));
    const u = m[2].toLowerCase();
    if (!Number.isFinite(v) || v <= 0) continue;
    if (['kg', 'chili', 'chilo'].includes(u)) out.push({ dim: 'massa', v: v * 1000, scritto: m[0].trim() });
    else if (['g', 'gr', 'grammi'].includes(u)) out.push({ dim: 'massa', v, scritto: m[0].trim() });
    else if (u === 'ml') out.push({ dim: 'volume', v, scritto: m[0].trim() });
    else if (u === 'cl') out.push({ dim: 'volume', v: v * 10, scritto: m[0].trim() });
    else out.push({ dim: 'volume', v: v * 1000, scritto: m[0].trim() });
  }
  return out;
}
const diverse = (a, b) => a.dim === b.dim && Math.abs(a.v - b.v) > Math.max(1, 0.02 * Math.max(a.v, b.v));

// I 14 allergeni (Reg. UE 1169/2011, allegato II): come si riconoscono negli ingredienti e nel campo allergeni.
const ALLERGENI = [
  { id: 'glutine', nome: 'glutine', ingr: /\b(grano|frumento|orzo|segale|avena|farro|kamut|spelta|glutine|semola|seitan|malto)\b/,
    togli: /grano saraceno|senza glutine|privo di glutine|priva di glutine/g, campo: /glutine|frumento|grano|cereal/ },
  { id: 'crostacei', nome: 'crostacei', ingr: /\b(gamber\w*|scamp\w*|aragost\w*|astic\w*|granchi\w*|crostace\w*|mazzancoll\w*)/, campo: /crostace/ },
  { id: 'uova', nome: 'uova', ingr: /\b(uovo|uova|tuorl\w*|albume)\b/, togli: /senza uova|sen?za uovo/g, campo: /uov/ },
  { id: 'pesce', nome: 'pesce', ingr: /\b(pesce|acciug\w*|alici|tonno|salmone|merluzz\w*|baccal\w*|sgombr\w*|sardin\w*|colatura)\b/, campo: /pesce/ },
  { id: 'arachidi', nome: 'arachidi', ingr: /arachid/, campo: /arachid/ },
  { id: 'soia', nome: 'soia', ingr: /\b(soia|soja|tofu|edamame)\b/, togli: /senza soia/g, campo: /soia|soja/ },
  { id: 'latte', nome: 'latte', ingr: /\b(latte|lattosio|burro|panna|formagg\w*|yogurt|kefir|mozzarella|ricotta|parmigiano|grana padano|pecorino|caseina|siero di latte|stracchino|mascarpone)\b/,
    togli: /latte di (cocco|riso|soia|mandorl\w*|avena|nocciol\w*|anacard\w*|canapa)|burro di (cacao|karit\w*|arachid\w*)|senza lattosio|delattosat\w*/g, campo: /latte|lattosio|latticin/ },
  { id: 'frutta_a_guscio', nome: 'frutta a guscio', ingr: /\b(mandorl\w*|nocciol\w*|noci|anacard\w*|pistacch\w*|pecan|macadamia)\b|\bnoce\b(?! (moscata|di cocco))/,
    campo: /guscio|mandorl|nocciol|noci|pistacch|anacard|pecan|macadamia/ },
  { id: 'sedano', nome: 'sedano', ingr: /\bsedano\b/, campo: /sedano/ },
  { id: 'senape', nome: 'senape', ingr: /\bsenape\b/, campo: /senape/ },
  { id: 'sesamo', nome: 'sesamo', ingr: /\b(sesamo|tahin\w*)\b/, campo: /sesamo/ },
  { id: 'solfiti', nome: 'solfiti', ingr: /solfit|solforos|\be ?22[0-8]\b/, campo: /solfit|solforos/ },
  { id: 'lupini', nome: 'lupini', ingr: /lupin/, campo: /lupin/ },
  { id: 'molluschi', nome: 'molluschi', ingr: /\b(cozz\w*|vongol\w*|calamar\w*|polpo|polpi|seppi\w*|mollusc\w*|ostric\w*|totan\w*)/, campo: /mollusc/ },
];
const NESSUN_ALLERGENE = /nessuno dei 14|nessun allergene|senza allergeni/;
const NON_VEGANO = /\b(latte|burro|panna|formagg\w*|yogurt|kefir|mozzarella|ricotta|uovo|uova|miele|pollo|manzo|maiale|vitello|prosciutto|salame|strutto|gelatina|pesce|tonno|acciug\w*)\b/;

// ---- categorie e negozi --------------------------------------------------------------------------
const categorie = new Map(L.categorie.righe.map((c) => [c.id, c]));
const radiceDi = (c) => { let x = c; for (let i = 0; x && x.parent_id && i < 10; i++) x = categorie.get(x.parent_id) || null; return x; };
const profondita = (c) => { let n = 0; let x = c; while (x && x.parent_id && n < 10) { n++; x = categorie.get(x.parent_id); } return n; };
const eAlimento = (c) => { const r = radiceDi(c); return !!(r && (r.richiede_dichiarazioni_alimentari === true || /^alimentar/.test(minuscolo(r.slug)))); };
const negozi = new Map(L.negozi.righe.map((s) => [s.id, s]));
const variantiDi = new Map();
for (const v of L.varianti.righe) { if (!variantiDi.has(v.product_id)) variantiDi.set(v.product_id, []); variantiDi.get(v.product_id).push(v); }

// ---- il controllo, scheda per scheda -------------------------------------------------------------
const prodotti = L.prodotti.righe;
const etagUsatoDa = new Map(); // etag → [id prodotto]
for (const p of prodotti) {
  for (const x of Array.isArray(p.images) ? p.images : []) {
    const info = fotoInfo.get(String(indirizzo(x)).trim());
    if (info && info.etag) { if (!etagUsatoDa.has(info.etag)) etagUsatoDa.set(info.etag, new Set()); etagUsatoDa.get(info.etag).add(p.id); }
  }
}
const nomeDi = new Map(prodotti.map((p) => [p.id, testo(p.name) || '(senza nome)']));
const paroleTipo = (p) => {
  const marca = new Set(minuscolo(attr(p, 'marca')).split(/[^a-zà-ù]+/).filter(Boolean));
  return new Set(minuscolo(p.name).split(/[^a-zà-ù]+/).filter((w) => w.length >= 4 && !PAROLE_VUOTE.has(w) && !marca.has(w)));
};
const tipi = new Map(prodotti.map((p) => [p.id, paroleTipo(p)]));

const schede = [];
for (const p of prodotti) {
  const problemi = [];
  const metti = (regola, gravita, frase) => problemi.push({ regola, gravita, frase });
  const nome = testo(p.name);
  const descr = testo(p.description);
  const servizio = minuscolo(p.tipo) === 'servizio';
  const cat = p.category_id ? categorie.get(p.category_id) : null;
  const alimento = !servizio && L.categorie.ok && !!cat && eAlimento(cat);
  const negozio = negozi.get(p.seller_id);
  const prezzo = p.price == null ? null : Number(p.price);
  const inVendita = p.status === 'available' && !!negozio && negozio.approval_status === 'approved' && !p.tolto_dallo_staff_at;
  const tuttoIlTesto = `${nome}\n${descr}`;

  // nome
  if (nome.length < 3) metti('nome-manca', 'grave', 'manca il nome del prodotto');
  else {
    if (nome.length > 120) metti('nome-lungo', 'minore', `il nome è lunghissimo (${nome.length} caratteri): nell'elenco si taglia`);
    if (nome.length > 6 && nome === nome.toUpperCase() && /[A-Z]/.test(nome)) metti('nome-maiuscolo', 'minore', 'il nome è tutto in maiuscolo');
  }
  if (/lorem ipsum|\btodo\b|segnaposto|da completare|xxx|\[inserire/i.test(tuttoIlTesto)) metti('testo-segnaposto', 'grave', 'nel nome o nella descrizione c’è un testo segnaposto, non definitivo');

  // prezzo
  if (prezzo == null || !Number.isFinite(prezzo) || prezzo <= 0) metti('prezzo-manca', 'grave', 'manca il prezzo, o è zero');
  else {
    if (alimento && prezzo > PREZZO_ALTO_ALIMENTI) metti('prezzo-alto', 'medio', `prezzo di ${euro(prezzo)} per un alimento: controlla che non sia un errore di battitura`);
    if (Math.abs(prezzo * 100 - Math.round(prezzo * 100)) > 1e-6) metti('prezzo-centesimi', 'minore', `il prezzo ha più di due decimali (${prezzo})`);
    const nelNome = [...nome.matchAll(/(\d+(?:[.,]\d{1,2})?)\s*(?:€|euro\b)|€\s*(\d+(?:[.,]\d{1,2})?)/gi)].map((m) => Number(String(m[1] || m[2]).replace(',', '.')));
    for (const v of nelNome) if (Number.isFinite(v) && Math.abs(v - prezzo) > 0.005) { metti('prezzo-nel-nome', 'grave', `il nome dice ${euro(v)}, ma il prezzo della scheda è ${euro(prezzo)}`); break; }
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
    if (new Set(foto).size < foto.length) metti('foto-doppia', 'minore', 'la stessa foto è caricata due volte');
    const etagQui = new Map();
    const rotte = [];
    const nonImmagini = [];
    for (const url of foto) {
      if (!/^https:\/\//i.test(url)) metti('foto-non-sicura', 'medio', 'una foto ha un indirizzo senza https: il browser può bloccarla');
      const info = fotoInfo.get(url);
      if (!info || info.errore) continue;
      if (info.stato >= 400) { rotte.push(info.stato); continue; }
      if (info.tipo && !/^image\//i.test(info.tipo)) nonImmagini.push(info.tipo);
      if (info.byte != null && info.byte < FOTO_MIN_KB * 1024) metti('foto-piccola', 'minore', `una foto pesa solo ${Math.round(info.byte / 1024)} KB: sul telefono sembra sgranata`);
      if (info.byte != null && info.byte > FOTO_MAX_MB * 1048576) metti('foto-pesante', 'minore', `una foto pesa ${(info.byte / 1048576).toFixed(1).replace('.', ',')} MB: la pagina si apre lenta`);
      if (info.etag) etagQui.set(info.etag, (etagQui.get(info.etag) || 0) + 1);
    }
    if (rotte.length) metti('foto-rotta', 'grave', `${rotte.length === 1 ? 'una foto non si apre' : `${rotte.length} foto non si aprono`} (risposta ${[...new Set(rotte)].join(', ')})`);
    if (nonImmagini.length) metti('foto-non-immagine', 'grave', `una foto non è un’immagine (${esc(nonImmagini[0])})`);
    const doppie = [...etagQui.values()].filter((n) => n > 1).reduce((s, n) => s + n - 1, 0);
    if (doppie && new Set(foto).size === foto.length) metti('foto-doppia', 'minore', `ha ${foto.length} foto, ma solo ${foto.length - doppie} diverse: ${doppie === 1 ? 'una è caricata' : `${doppie} sono caricate`} due volte`);
    const altre = new Set();
    for (const e of etagQui.keys()) for (const id of etagUsatoDa.get(e) || []) if (id !== p.id) altre.add(id);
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
  if (!negozio) metti('negozio-manca', 'grave', 'il negozio della scheda non esiste');
  if (p.stock != null && Number(p.stock) < 0) metti('scorte-negative', 'grave', `le scorte sono negative (${p.stock})`);
  if (!servizio && p.status === 'available' && p.stock != null && Number(p.stock) === 0 && !p.has_variants) metti('in-vendita-senza-scorte', 'medio', 'è segnato in vendita ma le scorte sono a zero');
  if (p.tolto_dallo_staff_at && p.status === 'available') metti('tolto-ma-in-vendita', 'grave', 'lo staff l’ha tolto, ma risulta ancora in vendita');

  // unità, condizione, parole chiave
  if (!servizio) {
    if (!testo(p.unit)) metti('unita-manca', 'minore', 'manca l’unità di vendita (pezzo, kg, …)');
    if (!testo(p.condition)) metti('condizione-manca', 'minore', 'manca la condizione (nuovo)');
    else if (minuscolo(p.condition) === 'usato') metti('usato', 'medio', 'è segnato «usato»: MyCity non vende l’usato');
    const tag = Array.isArray(p.tags) ? p.tags.map(minuscolo).filter(Boolean) : [];
    if (!tag.length) metti('parole-chiave-mancano', 'minore', 'non ha parole chiave: la ricerca lo trova meno');
    else if (new Set(tag).size < tag.length) metti('parole-chiave-doppie', 'minore', 'una parola chiave è ripetuta');
  }

  // varianti
  const vv = variantiDi.get(p.id) || [];
  if (L.varianti.ok) {
    if (p.has_variants && !vv.length) metti('varianti-mancano', 'grave', 'dice di avere varianti (taglie, gusti…) ma non ne ha nessuna: non si può comprare');
    if (!p.has_variants && vv.length) metti('varianti-nascoste', 'medio', `ha ${vv.length} varianti che la scheda non mostra`);
    if (vv.some((v) => v.stock != null && Number(v.stock) < 0)) metti('varianti-scorte-negative', 'grave', 'una variante ha le scorte negative');
    if (vv.some((v) => !testo(v.label))) metti('variante-senza-nome', 'medio', 'una variante non ha il nome');
  }

  // alimenti
  if (alimento) {
    const allergeni = minuscolo(attr(p, 'allergeni'));
    const ingredienti = minuscolo(attr(p, 'ingredienti'));
    const peso = attr(p, 'peso');
    const cerca = (t) => ALLERGENI.filter((a) => a.ingr.test(a.togli ? t.replace(a.togli, ' ') : t));
    const trovati = ingredienti ? cerca(ingredienti) : [];
    const nelTestoAll = ingredienti ? [] : cerca(minuscolo(`${nome} ${descr} ${(Array.isArray(p.tags) ? p.tags : []).join(' ')}`));
    if (!allergeni) {
      const indizio = trovati.length ? ` (dagli ingredienti risulta: ${trovati.map((a) => a.nome).join(', ')})`
        : nelTestoAll.length ? ` (il testo della scheda parla di ${nelTestoAll.map((a) => a.nome).join(', ')})` : '';
      metti('allergeni-mancano', 'grave', `mancano gli allergeni${indizio}: per legge vanno mostrati prima dell’acquisto`);
    }
    if (!ingredienti) metti('ingredienti-mancano', 'grave', 'mancano gli ingredienti: per legge vanno mostrati prima dell’acquisto');
    if (!attr(p, 'conservazione')) metti('conservazione-manca', 'minore', 'manca come si conserva (frigorifero, luogo fresco…)');
    if (!attr(p, 'marca')) metti('marca-manca', 'medio', 'manca la marca o il produttore');

    // allergeni contro ingredienti
    if (ingredienti) {
      const tracce = /tracce|può contenere|puo contenere/.test(ingredienti);
      if (allergeni && NESSUN_ALLERGENE.test(allergeni) && trovati.length) {
        metti('allergeni-contraddetti', 'grave', `gli allergeni dicono «nessuno», ma negli ingredienti c’è ${trovati.map((a) => a.nome).join(', ')}`);
      } else if (allergeni) {
        const mancano = trovati.filter((a) => !a.campo.test(allergeni));
        if (mancano.length) metti('allergene-non-dichiarato', tracce ? 'medio' : 'grave', `negli ingredienti c’è ${mancano.map((a) => a.nome).join(', ')}, ma gli allergeni non lo dicono`);
      }
      const vegano = attrSi(p, 'vegano') || (Array.isArray(p.tags) && p.tags.some((t) => /^vegan[oa]?$/i.test(testo(t)))) || /\bvegan[oa]?\b/i.test(nome);
      if (vegano && NON_VEGANO.test(ingredienti.replace(/latte di (cocco|riso|soia|mandorl\w*|avena|nocciol\w*|anacard\w*)|burro di (cacao|karit\w*|arachid\w*)/g, ' '))) {
        metti('vegano-falso', 'grave', 'è detto vegano, ma negli ingredienti c’è un prodotto animale');
      }
      const senzaLattosio = attrSi(p, 'senza_lattosio') || /senza lattosio/i.test(nome) || (Array.isArray(p.tags) && p.tags.some((t) => /senza lattosio/i.test(testo(t))));
      if (senzaLattosio && /\b(latte|panna|formagg\w*|burro)\b/.test(ingredienti) && !/delattosat|senza lattosio|lattasi/.test(ingredienti)) {
        metti('senza-lattosio-da-verificare', 'medio', 'è detto senza lattosio, ma negli ingredienti c’è latte senza la parola «delattosato»');
      }
    } else {
      const vegano = attrSi(p, 'vegano') || (Array.isArray(p.tags) && p.tags.some((t) => /^vegan[oa]?$/i.test(testo(t))));
      if (vegano) metti('vegano-senza-prova', 'medio', 'è detto vegano, ma senza ingredienti non si può controllare');
    }

    // biologico
    const diceBio = /\bbio\b|biologic/i.test(nome);
    if (diceBio && attrNo(p, 'bio')) metti('bio-contraddetto', 'medio', 'il nome dice biologico, ma il campo «bio» dice di no');

    // il peso
    const pesoCampo = quantita(peso, false);
    const nelTesto = [...quantita(nome, false), ...quantita(attr(p, 'alt_text'), false), ...quantita(descr, true)];
    if (pesoCampo.length) {
      const contro = nelTesto.find((q) => diverse(q, pesoCampo[0]));
      if (contro) metti('peso-diverso', 'grave', `il testo dice ${esc(contro.scritto)}, ma il campo peso dice ${esc(peso)}`);
    } else if (nelTesto.length) {
      const contro = nelTesto.find((q) => diverse(q, nelTesto[0]));
      if (contro) metti('peso-diverso', 'grave', `il testo dice due pesi diversi: ${esc(nelTesto[0].scritto)} e ${esc(contro.scritto)}`);
      else metti('peso-solo-nel-testo', 'minore', `il peso (${esc(nelTesto[0].scritto)}) è scritto solo nel testo: va anche nel campo peso`);
    } else {
      metti('peso-manca', 'medio', 'manca il peso o la quantità della confezione');
    }
  }

  // un problema solo per regola: si tiene il più grave
  const ordine = { grave: 0, medio: 1, minore: 2 };
  const unici = new Map();
  for (const x of problemi) if (!unici.has(x.regola) || ordine[x.gravita] < ordine[unici.get(x.regola).gravita]) unici.set(x.regola, x);
  schede.push({
    id: p.id, nome: nome || '(senza nome)', negozio: negozio ? testo(negozio.store_name) || '(negozio senza nome)' : '(negozio sconosciuto)',
    in_vendita: inVendita, alimento, servizio,
    problemi: [...unici.values()].sort((a, b) => ordine[a.gravita] - ordine[b.gravita]),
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
const chiavi = cieco ? ['cieco'] : schede.flatMap((s) => s.problemi.map((x) => `${s.id}|${x.regola}`)).sort();

// ---- la memoria e quando scrivere ----------------------------------------------------------------
const memoria = $getWorkflowStaticData('global');
const prima = Array.isArray(memoria.ultime_chiavi) ? memoria.ultime_chiavi : null;
const primaVolta = prima === null;
const modalitaCambiata = memoria.modalita !== undefined && memoria.modalita !== (VERO ? 'vero' : 'prova');
const setPrima = new Set(prima || []);
const setOra = new Set(chiavi);
const nuove = chiavi.filter((k) => !setPrima.has(k));
const risolte = (prima || []).filter((k) => !setOra.has(k));
const oggi = oraRoma({ year: 'numeric', month: '2-digit', day: '2-digit' });
const lunedi = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', weekday: 'short' }).format(new Date(ADESSO)) === 'Mon';
const riepilogo = lunedi && !cieco && conProblemi.length > 0 && memoria.ultimo_riepilogo !== oggi;
const cambiato = primaVolta || modalitaCambiata || nuove.length > 0 || risolte.length > 0;
const manda = VERO && !SILENZIO && (cambiato || riepilogo);

// ---- il messaggio --------------------------------------------------------------------------------
const PAROLA = { grave: 'da sistemare subito', medio: 'da sistemare', minore: 'da migliorare' };
const quando = `${oggi} ${oraRoma({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`;
const righe = [`<b>Controllo delle schede prodotto</b> · ${quando}${VERO ? '' : ' · prova'}`, ''];
if (cieco) {
  righe.push(`Oggi non ho potuto leggere i prodotti (${esc(L.prodotti.motivo)}). Non vuol dire che sono a posto: riprovo domani, o lo si avvia a mano da n8n.`);
} else {
  righe.push(`Ho guardato ${numeri.schede} schede di ${numeri.negozi} ${numeri.negozi === 1 ? 'negozio' : 'negozi'}. ${conProblemi.length ? `${conProblemi.length} hanno qualcosa che non combacia: ${numeri.gravi} ${PAROLA.grave}, ${numeri.medi} ${PAROLA.medio}, ${numeri.minori} ${PAROLA.minore}.` : 'Tutte combaciano.'}`);
  if (!primaVolta && (nuove.length || risolte.length)) righe.push(`Rispetto all’ultimo controllo: ${nuove.length} ${nuove.length === 1 ? 'problema nuovo' : 'problemi nuovi'}, ${risolte.length} ${risolte.length === 1 ? 'risolto' : 'risolti'}.`);
  else if (riepilogo && !cambiato) righe.push('Niente è cambiato dall’ultimo controllo: è il riepilogo del lunedì.');
}
const corpo = [];
const tagliati = { n: 0 };
if (!cieco) {
  const perNegozio = new Map();
  for (const s of conProblemi.sort((a, b) => Number(b.in_vendita) - Number(a.in_vendita) || a.nome.localeCompare(b.nome))) {
    if (!perNegozio.has(s.negozio)) perNegozio.set(s.negozio, []);
    perNegozio.get(s.negozio).push(s);
  }
  for (const [neg, elenco] of perNegozio) {
    corpo.push({ g: -1, t: `\n<b>${esc(neg)}</b>` });
    for (const s of elenco) {
      corpo.push({ g: -1, t: `• <b>${esc(s.nome)}</b>${s.in_vendita ? '' : ' (non in vendita)'}` });
      for (const x of s.problemi) {
        const nuovo = !primaVolta && setOra.has(`${s.id}|${x.regola}`) && !setPrima.has(`${s.id}|${x.regola}`);
        corpo.push({ g: { grave: 0, medio: 1, minore: 2 }[x.gravita], t: `   – ${PAROLA[x.gravita]}: ${x.frase}${nuovo ? ' <i>(nuovo)</i>' : ''}` });
      }
    }
  }
}
// Se il messaggio è troppo lungo si tolgono prima i minori, poi i medi: i gravi restano sempre.
let testoCorpo = corpo.map((c) => c.t).join('\n');
const coda = [];
if (gap.length) coda.push(`\n<i>Non controllato: ${esc(gap.join(' · '))}.</i>`);
coda.push('\nNon ho cambiato niente sul sito: le schede le corregge il negozio dal suo pannello, o Admin.');
const lunghezza = () => righe.join('\n').length + testoCorpo.length + coda.join('\n').length;
for (const soglia of [2, 1]) {
  if (lunghezza() <= MAX_CARATTERI) break;
  const tolti = corpo.filter((c) => c.g >= soglia).length;
  tagliati.n += tolti;
  for (let i = corpo.length - 1; i >= 0; i--) if (corpo[i].g >= soglia) corpo.splice(i, 1);
  testoCorpo = corpo.map((c) => c.t).join('\n');
}
// Ancora troppo lungo: si raggruppa per tipo di problema, con tre schede di esempio. Così nessun grave sparisce.
if (lunghezza() > MAX_CARATTERI) {
  const gruppi = new Map();
  for (const s of conProblemi) for (const x of s.problemi) {
    if (x.gravita === 'minore') continue;
    const k = `${x.gravita}|${x.regola}`;
    if (!gruppi.has(k)) gruppi.set(k, { gravita: x.gravita, etichetta: x.frase.split(/ \(|: |, ma /)[0], nomi: [] });
    gruppi.get(k).nomi.push(s.nome);
  }
  const ordinati = [...gruppi.values()].sort((a, b) => (a.gravita === b.gravita ? b.nomi.length - a.nomi.length : a.gravita === 'grave' ? -1 : 1));
  testoCorpo = '\n<b>Per tipo di problema</b>\n' + ordinati.map((g) => `• ${PAROLA[g.gravita]}: ${g.etichetta} — ${g.nomi.length === 1 ? '1 scheda' : `${g.nomi.length} schede`}: ${esc(g.nomi.slice(0, 3).join(', '))}${g.nomi.length > 3 ? ` e altre ${g.nomi.length - 3}` : ''}`).join('\n');
  tagliati.n = numeri ? numeri.minori : 0;
}
if (tagliati.n) coda.unshift(`\n<i>E altre ${tagliati.n} cose meno urgenti: sono nell’esecuzione del flusso su n8n.</i>`);
if (lunghezza() > MAX_CARATTERI) testoCorpo = testoCorpo.slice(0, MAX_CARATTERI - righe.join('\n').length - coda.join('\n').length - 20) + '\n…';
const messaggio = [...righe, testoCorpo, ...coda].join('\n').replace(/\n{3,}/g, '\n\n');

// La memoria si aggiorna solo fuori dal silenzio: il primo giro dopo la notte confronta con l'ultimo stato detto.
if (!SILENZIO) {
  memoria.ultime_chiavi = chiavi;
  memoria.modalita = VERO ? 'vero' : 'prova';
  if (manda && riepilogo) memoria.ultimo_riepilogo = oggi;
}
memoria.ultimo_giro = new Date(ADESSO).toISOString();

return [{ json: { manda, cambiato, riepilogo, silenzio: SILENZIO, prova: !VERO, cieco, numeri, gap, nuove, risolte, schede, messaggio } }];
