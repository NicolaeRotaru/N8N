// Le prove del 21b · Controllo delle schede prodotto. Le 8 schede vere del 9/12/2026 (fixture, catalogo pubblico)
// più schede finte costruite qui per ogni regola: nessun database, nessun n8n.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eseguiCodice } from './esegui-codice.mjs';
import { costruisci, controlla, LETTURE_21B } from '../21b-controllo-schede/costruisci.mjs';

const QUI = new URL('../21b-controllo-schede/codice/', import.meta.url);
const ELENCA = readFileSync(new URL('elenca-foto.js', QUI), 'utf8');
const CONTROLLA = readFileSync(new URL('controlla-schede.js', QUI), 'utf8');
const VERI = JSON.parse(readFileSync(new URL('./fixture/schede-prodotto-2026-12-09.json', import.meta.url), 'utf8'));

const MARTEDI = '2026-12-08T06:20:00Z'; // martedì 8/12, 7:20 a Roma
const LUNEDI = '2026-12-07T06:20:00Z';
const NOTTE = '2026-12-08T23:30:00Z'; // 0:30 a Roma
const risposta = (righe) => [{ json: { statusCode: 200, headers: { 'content-range': `0-${Math.max(righe.length - 1, 0)}/${righe.length}` }, body: righe } }];
const config = (extra = {}) => [{ json: { MODALITA: 'vero', SILENZIO: '22-7', MAX_FOTO: 500, FOTO_MIN_KB: 15, FOTO_MAX_MB: 8, PREZZO_ALTO_ALIMENTI: 200, ...extra } }];
const ALIM = '128a1859-a058-4af3-ab79-24eeefcd9f2b';
const LATT = '1dcaf385-c1b2-4315-9ab9-5dc3fe0ac4b8';
const NEG = 'c0b240c0-2a86-4218-9d0f-5154f08ff929';
const foto = (n) => `https://clmpyfvpvfjgeviworth.supabase.co/storage/v1/object/public/products/x/17816${n}-abc123-${n}.jpg`;

/** Una scheda alimentare a posto: ogni prova ne rompe un pezzo solo. */
const buona = (extra = {}) => ({
  id: 'p-buona', name: 'Pane di grano duro 500 g', description: 'Pane di semola di grano duro cotto nel forno a legna, crosta croccante. Confezione da 500 g.',
  price: 3.5, compare_at_price: null, images: [foto(1), foto(2)], seller_id: NEG, status: 'available', category_id: LATT, stock: 10,
  attributes: { peso: '500 g', marca: 'Pane Quotidiano', alt_text: 'Pagnotta di pane', allergeni: 'Glutine', ingredienti: 'Semola di grano duro, acqua, lievito madre, sale', conservazione: 'Luogo fresco e asciutto' },
  unit: 'pezzo', condition: 'nuovo', tags: ['pane', 'semola'], has_variants: false, non_recedibile: false, tipo: 'prodotto', tolto_dallo_staff_at: null, ...extra,
});

/** Esegue i due nodi Code come in n8n. `teste`: url → [stato, tipo, byte, etag] | 'rete' (errore di rete). */
async function gira({ prodotti = [buona()], categorie = VERI.categorie, negozi = VERI.negozi, varianti = [], teste = {}, cfg = {}, statico = {}, adesso = MARTEDI, letture = {} } = {}) {
  const nodi = {
    Config: config(cfg),
    'Leggi i prodotti': letture.prodotti || risposta(prodotti),
    'Leggi le categorie': letture.categorie || risposta(categorie),
    'Leggi i negozi': letture.negozi || risposta(negozi),
    'Leggi le varianti': letture.varianti || risposta(varianti),
  };
  const elenco = await eseguiCodice(ELENCA, { nodi, nascondi: ['URL'] });
  nodi['Elenca le foto'] = elenco;
  nodi['Controlla le foto'] = elenco.map((e) => {
    if (e.json.salta) return { json: { error: { message: 'URL parameter must be a string, got ""' } } };
    const k = e.json.url.split('/').pop().replace('.jpg', '');
    const t = teste[e.json.url] ?? VERI.foto[k] ?? [200, 'image/jpeg', 90000, `etag-${k}`];
    if (t === 'rete') return { json: { error: { message: 'ECONNRESET' } } };
    return { json: { statusCode: t[0], headers: { 'content-type': t[1], 'content-length': String(t[2]), etag: `"${t[3]}"` } } };
  });
  const r = (await eseguiCodice(CONTROLLA, { nodi, statico, nascondi: ['URL'], adesso }))[0].json;
  return { ...r, elenco };
}
const regole = (r, id = 'p-buona') => (r.schede.find((s) => s.id === id)?.problemi || []).map((x) => x.regola);
const problema = (r, regola, id = 'p-buona') => r.schede.find((s) => s.id === id)?.problemi.find((x) => x.regola === regola);

// ---- le 8 schede vere ------------------------------------------------------------------------------

test('le 8 schede vere: 5 con problemi, 7 gravi, e sono quelli giusti', async () => {
  const r = await gira({ prodotti: VERI.prodotti });
  assert.equal(r.numeri.schede, 8);
  assert.equal(r.numeri.con_problemi, 5);
  assert.equal(r.numeri.gravi, 7);
  const hummus = 'faa5f3ac-b696-4b79-96c1-c08814708008';
  const kefirCapra = '90386a8f-f342-479b-8588-7583a4c2ef27';
  const pudding = 'e6ba0473-1f7b-4213-a98b-856fd3b12929';
  const berchtesgadener = '418b20af-8a08-4bec-8924-1acc40e8f6fb';
  assert.deepEqual(regole(r, hummus).filter((x) => problema(r, x, hummus).gravita === 'grave').sort(), ['allergeni-mancano', 'ingredienti-mancano']);
  assert.match(problema(r, 'allergeni-mancano', kefirCapra).frase, /dagli ingredienti risulta: latte/);
  assert.match(problema(r, 'foto-doppia', kefirCapra).frase, /4 foto, ma solo 2 diverse/);
  assert.match(problema(r, 'allergeni-mancano', pudding).frase, /il testo della scheda parla di latte/);
  assert.ok(problema(r, 'vegano-senza-prova', hummus));
  assert.match(problema(r, 'categoria-incoerente', berchtesgadener).frase, /Latticini/);
  assert.deepEqual(regole(r, berchtesgadener), ['categoria-incoerente'], 'il kefir con tutto in regola ha solo la categoria');
  assert.equal(r.schede.filter((s) => s.negozio === 'SDG Agenzia' && s.problemi.length).length, 0, 'un servizio non chiede la foto del prodotto');
});

test('2,05 € non è «un prezzo con più di due decimali» (2.05 × 100 = 204,999…)', async () => {
  const r = await gira({ prodotti: [buona({ price: 2.05 })] });
  assert.ok(!regole(r).includes('prezzo-centesimi'));
  const r2 = await gira({ prodotti: [buona({ price: 2.055 })] });
  assert.ok(regole(r2).includes('prezzo-centesimi'));
});

test('la scheda a posto non ha problemi e il messaggio dice che tutte combaciano', async () => {
  const r = await gira();
  assert.deepEqual(regole(r), []);
  assert.match(r.messaggio, /Tutte combaciano/);
});

// ---- prezzo ----------------------------------------------------------------------------------------

test('il prezzo scritto nel nome diverso dal prezzo della scheda è grave', async () => {
  const r = await gira({ prodotti: [buona({ name: 'Abbonamento Base — 100 € al mese', price: 120, tipo: 'servizio' })] });
  assert.equal(problema(r, 'prezzo-nel-nome').gravita, 'grave');
  assert.match(problema(r, 'prezzo-nel-nome').frase, /100,00 €.*120,00 €/);
  const giusto = await gira({ prodotti: [buona({ name: 'Abbonamento Base — 100 € al mese', price: 100, tipo: 'servizio' })] });
  assert.ok(!regole(giusto).includes('prezzo-nel-nome'));
});

test('prezzo mancante, prezzo barrato non più alto, alimento carissimo', async () => {
  assert.ok(regole(await gira({ prodotti: [buona({ price: 0 })] })).includes('prezzo-manca'));
  assert.ok(regole(await gira({ prodotti: [buona({ compare_at_price: 3.5 })] })).includes('prezzo-barrato'));
  assert.ok(!regole(await gira({ prodotti: [buona({ compare_at_price: 4.2 })] })).includes('prezzo-barrato'));
  assert.ok(regole(await gira({ prodotti: [buona({ price: 350 })] })).includes('prezzo-alto'));
});

// ---- alimenti: allergeni contro ingredienti ----------------------------------------------------------

test('un allergene negli ingredienti che gli allergeni non dicono è grave', async () => {
  const r = await gira({ prodotti: [buona({ attributes: { ...buona().attributes, ingredienti: 'Farina di frumento, uova, burro, zucchero', allergeni: 'Glutine' } })] });
  const p = problema(r, 'allergene-non-dichiarato');
  assert.equal(p.gravita, 'grave');
  assert.match(p.frase, /uova/);
  assert.match(p.frase, /latte/);
  assert.doesNotMatch(p.frase, /glutine/);
});

test('latte di cocco, grano saraceno, noce moscata e burro di cacao non sono allergeni falsi', async () => {
  const r = await gira({ prodotti: [buona({ attributes: { ...buona().attributes, ingredienti: 'Latte di cocco, farina di grano saraceno, noce moscata, burro di cacao', allergeni: 'Nessuno dei 14 allergeni' } })] });
  assert.ok(!regole(r).includes('allergeni-contraddetti'), JSON.stringify(r.schede[0].problemi));
  assert.ok(!regole(r).includes('allergene-non-dichiarato'));
});

test('«nessun allergene» con il sesamo negli ingredienti è una contraddizione grave', async () => {
  const r = await gira({ prodotti: [buona({ attributes: { ...buona().attributes, ingredienti: 'Ceci, tahina, olio, limone', allergeni: 'Nessuno dei 14 allergeni' } })] });
  assert.match(problema(r, 'allergeni-contraddetti').frase, /sesamo/);
});

test('le «tracce» non dichiarate sono da sistemare, non da sistemare subito', async () => {
  const r = await gira({ prodotti: [buona({ attributes: { ...buona().attributes, ingredienti: 'Semola di grano duro, acqua. Può contenere tracce di soia', allergeni: 'Glutine' } })] });
  assert.equal(problema(r, 'allergene-non-dichiarato').gravita, 'medio');
});

test('«vegano» col latte negli ingredienti è grave; senza ingredienti è da controllare', async () => {
  const r = await gira({ prodotti: [buona({ tags: ['vegano'], attributes: { ...buona().attributes, ingredienti: 'Semola, latte, sale', allergeni: 'Glutine, latte' } })] });
  assert.equal(problema(r, 'vegano-falso').gravita, 'grave');
  const cocco = await gira({ prodotti: [buona({ tags: ['vegano'], attributes: { ...buona().attributes, ingredienti: 'Semola, latte di cocco, sale' } })] });
  assert.ok(!regole(cocco).includes('vegano-falso'));
});

test('mancano allergeni e ingredienti solo negli alimenti, non nei vestiti', async () => {
  const vestito = buona({ category_id: 'e23a7aab-8204-4b73-80c4-04c18a232384', attributes: { alt_text: 'Maglione' }, name: 'Maglione di lana' });
  const r = await gira({ prodotti: [vestito] });
  assert.ok(!regole(r).some((x) => /allergeni|ingredienti|peso/.test(x)));
  const cibo = await gira({ prodotti: [buona({ attributes: { alt_text: 'x', peso: '500 g', marca: 'x', conservazione: 'x' } })] });
  assert.ok(regole(cibo).includes('allergeni-mancano'));
  assert.ok(regole(cibo).includes('ingredienti-mancano'));
});

// ---- alimenti: il peso ---------------------------------------------------------------------------------

test('il peso nel nome diverso dal campo peso è grave', async () => {
  const r = await gira({ prodotti: [buona({ name: 'Kefir 400g', attributes: { ...buona().attributes, peso: '500 g' } })] });
  assert.match(problema(r, 'peso-diverso').frase, /400g.*500 g/);
  const kg = await gira({ prodotti: [buona({ name: 'Farina 1 kg', description: 'Farina di grano tenero, sacchetto da 1000 g, macinata a pietra.', attributes: { ...buona().attributes, peso: '1000 g' } })] });
  assert.ok(!regole(kg).includes('peso-diverso'), '1 kg e 1000 g sono lo stesso peso');
});

test('i grammi di proteine nella descrizione non sono il peso della confezione', async () => {
  const r = await gira({ prodotti: [buona({ description: 'Pane proteico: 12 g di proteine ogni 100 g. Pagnotta da 500 g, ottimo per la colazione.' })] });
  assert.ok(!regole(r).includes('peso-diverso'), JSON.stringify(r.schede[0].problemi));
});

test('due pesi diversi nel testo e nessun campo peso: grave; uno solo: va messo nel campo', async () => {
  const due = await gira({ prodotti: [buona({ name: 'Pesto 120g', description: 'Pesto genovese in vasetto da 130 g, pronto per la pasta di ogni giorno.', attributes: { ...buona().attributes, peso: '' } })] });
  assert.equal(problema(due, 'peso-diverso').gravita, 'grave');
  const uno = await gira({ prodotti: [buona({ name: 'Pesto 120g', description: 'Pesto genovese pronto per la pasta di ogni giorno, fatto a mano.', attributes: { ...buona().attributes, peso: '' } })] });
  assert.equal(problema(uno, 'peso-solo-nel-testo').gravita, 'minore');
});

// ---- foto ------------------------------------------------------------------------------------------------

test('una foto che non si apre è grave; un errore di rete è «non controllato», mai «a posto»', async () => {
  const rotta = await gira({ teste: { [foto(1)]: [400, 'application/json', 80, 'x'] } });
  assert.equal(problema(rotta, 'foto-rotta').gravita, 'grave');
  const rete = await gira({ teste: { [foto(1)]: 'rete' } });
  assert.ok(!regole(rete).includes('foto-rotta'));
  assert.ok(rete.gap.some((g) => /non aperte \(errore di rete\)/.test(g)));
  assert.match(rete.messaggio, /Non controllato/);
});

test('la stessa foto in due schede si vede dall’impronta del file, anche con nomi diversi', async () => {
  const altra = buona({ id: 'p-altra', name: 'Grissini', images: [foto(3)] });
  const r = await gira({ prodotti: [buona(), altra], teste: { [foto(1)]: [200, 'image/jpeg', 90000, 'uguale'], [foto(3)]: [200, 'image/jpeg', 90000, 'uguale'] } });
  assert.match(problema(r, 'foto-in-altra-scheda').frase, /Grissini/);
  assert.match(problema(r, 'foto-in-altra-scheda', 'p-altra').frase, /Pane di grano duro/);
});

test('un alimento senza foto è grave, una foto non immagine è grave, una foto minuscola è da migliorare', async () => {
  assert.equal(problema(await gira({ prodotti: [buona({ images: [] })] }), 'foto-manca').gravita, 'grave');
  assert.ok(regole(await gira({ teste: { [foto(1)]: [200, 'text/html', 5000, 'h'] } })).includes('foto-non-immagine'));
  assert.ok(regole(await gira({ teste: { [foto(2)]: [200, 'image/jpeg', 4000, 'p'] } })).includes('foto-piccola'));
});

test('ogni foto si apre una volta sola anche se sta in più schede; senza foto non si apre niente', async () => {
  const r = await gira({ prodotti: [buona(), buona({ id: 'p2', images: [foto(1)] })] });
  assert.equal(r.elenco.length, 2);
  assert.deepEqual(r.elenco.find((e) => e.json.url === foto(1)).json.prodotti, ['p-buona', 'p2']);
  const vuoto = await gira({ prodotti: [buona({ images: [] })] });
  assert.equal(vuoto.elenco.length, 1);
  assert.equal(vuoto.elenco[0].json.salta, true);
  const tetto = await gira({ prodotti: [buona({ images: [foto(1), foto(2), foto(3)] })], cfg: { MAX_FOTO: 2 } });
  assert.equal(tetto.elenco.length, 2);
  assert.ok(tetto.gap.some((g) => /1 oltre il tetto/.test(g)));
});

// ---- stato, scorte, varianti, condizione -------------------------------------------------------------

test('stato e scorte: in vendita a zero, scorte negative, tolto dallo staff ma in vendita', async () => {
  assert.equal(problema(await gira({ prodotti: [buona({ stock: 0 })] }), 'in-vendita-senza-scorte').gravita, 'medio');
  assert.equal(problema(await gira({ prodotti: [buona({ stock: -2 })] }), 'scorte-negative').gravita, 'grave');
  assert.equal(problema(await gira({ prodotti: [buona({ tolto_dallo_staff_at: '2026-12-01T10:00:00Z' })] }), 'tolto-ma-in-vendita').gravita, 'grave');
});

test('varianti promesse e non presenti sono gravi; varianti nascoste da sistemare', async () => {
  assert.equal(problema(await gira({ prodotti: [buona({ has_variants: true })] }), 'varianti-mancano').gravita, 'grave');
  const r = await gira({ varianti: [{ id: 'v1', product_id: 'p-buona', label: 'Grande', stock: 3 }] });
  assert.equal(problema(r, 'varianti-nascoste').gravita, 'medio');
});

test('«usato» si segnala: MyCity non vende l’usato', async () => {
  assert.equal(problema(await gira({ prodotti: [buona({ condition: 'usato' })] }), 'usato').gravita, 'medio');
});

test('un negozio che non esiste è grave; un negozio non approvato fa la scheda «non in vendita»', async () => {
  assert.equal(problema(await gira({ prodotti: [buona({ seller_id: 'nessuno' })] }), 'negozio-manca').gravita, 'grave');
  const r = await gira({ negozi: [{ id: NEG, store_name: 'Pane Quotidiano', approval_status: 'pending' }], prodotti: [buona({ stock: 0 })] });
  assert.equal(r.schede[0].in_vendita, false);
  assert.match(r.messaggio, /\(non in vendita\)/);
});

// ---- letture cieche, memoria, silenzio, riepilogo ------------------------------------------------------

test('se i prodotti non si leggono è «non controllato», mai «tutte combaciano»', async () => {
  const r = await gira({ letture: { prodotti: [{ json: { statusCode: 500, body: { message: 'boom' } } }] } });
  assert.equal(r.cieco, true);
  assert.equal(r.numeri, null);
  assert.match(r.messaggio, /non ho potuto leggere i prodotti/);
  assert.doesNotMatch(r.messaggio, /combaciano/);
});

test('se le categorie non si leggono gli alimenti non si controllano, e lo dice', async () => {
  const r = await gira({ letture: { categorie: [{ json: { statusCode: 400, body: { message: 'column x does not exist' } } }] } });
  assert.ok(!regole(r).includes('allergeni-mancano'));
  assert.ok(r.gap.some((g) => /categorie: non letti/.test(g)));
});

test('scrive solo quando cambia: stesso stato zitto, un problema risolto lo dice', async () => {
  const statico = {};
  const rotta = { prodotti: [buona({ stock: 0 })] };
  const r1 = await gira({ ...rotta, statico });
  assert.equal(r1.manda, true);
  const r2 = await gira({ ...rotta, statico });
  assert.equal(r2.manda, false);
  const r3 = await gira({ statico });
  assert.equal(r3.manda, true);
  assert.equal(r3.risolte.length, 1);
  assert.match(r3.messaggio, /0 problemi nuovi, 1 risolto/);
});

test('di notte sta zitto e non aggiorna la memoria: la mattina dice tutto', async () => {
  const statico = {};
  await gira({ statico });
  const notte = await gira({ prodotti: [buona({ stock: 0 })], statico, adesso: NOTTE });
  assert.equal(notte.manda, false);
  const mattina = await gira({ prodotti: [buona({ stock: 0 })], statico });
  assert.equal(mattina.manda, true);
  assert.equal(mattina.nuove.length, 1);
});

test('il lunedì, se restano problemi, manda il riepilogo una volta sola', async () => {
  const statico = {};
  const rotta = { prodotti: [buona({ stock: 0 })] };
  await gira({ ...rotta, statico, adesso: '2026-12-06T06:20:00Z' });
  const l1 = await gira({ ...rotta, statico, adesso: LUNEDI });
  assert.equal(l1.manda, true);
  assert.match(l1.messaggio, /riepilogo del lunedì/);
  const l2 = await gira({ ...rotta, statico, adesso: '2026-12-07T09:00:00Z' });
  assert.equal(l2.manda, false);
});

test('in prova calcola ma non manda', async () => {
  const r = await gira({ prodotti: [buona({ stock: 0 })], cfg: { MODALITA: 'prova' } });
  assert.equal(r.manda, false);
  assert.match(r.messaggio, /· prova/);
});

test('con tantissimi problemi il messaggio resta sotto il limite di Telegram e i gravi restano', async () => {
  const tante = Array.from({ length: 120 }, (_, i) => buona({ id: `p${i}`, name: `Prodotto numero ${i} senza niente`, attributes: {}, tags: [], unit: null }));
  tante.push(buona({ id: 'grave', name: 'Quello grave', price: 0 }));
  const r = await gira({ prodotti: tante });
  assert.ok(r.messaggio.length <= 4096, `lunghezza ${r.messaggio.length}`);
  assert.match(r.messaggio, /altre \d+ cose meno urgenti/);
  assert.match(r.messaggio, /manca il prezzo/);
});

test('i nomi dei negozi e dei prodotti non rompono l’HTML di Telegram', async () => {
  const r = await gira({ prodotti: [buona({ name: 'Pane <b>speciale</b> & co', stock: 0 })] });
  assert.match(r.messaggio, /Pane &lt;b&gt;speciale&lt;\/b&gt; &amp; co/);
});

// ---- il flusso ----------------------------------------------------------------------------------------

test('il flusso: controlli a posto, solo letture, nessuna colonna dei clienti, alle 7:20', () => {
  const w = costruisci({ telegram: { id: 't', name: 'T' }, chatId: '1', marketplace: 'm', errorWorkflow: 'e' });
  assert.deepEqual(controlla(w), []);
  for (const n of w.nodes.filter((x) => x.type === 'n8n-nodes-base.httpRequest')) assert.ok(['GET', 'HEAD'].includes(n.parameters.method || 'GET'), n.name);
  for (const [, percorso] of LETTURE_21B) assert.doesNotMatch(percorso, /email|phone|telefono|address|indirizzo|iban|fiscal|vat/i);
  assert.equal(w.nodes.find((n) => n.type === 'n8n-nodes-base.scheduleTrigger').parameters.rule.interval[0].expression, '20 7 * * *');
  assert.equal(w.nodes.find((n) => n.name === 'Config').parameters.assignments.assignments.find((a) => a.name === 'MODALITA').value, 'prova');
  assert.ok(!w.nodes.some((n) => /anthropic|openai|gemini|lmChat/i.test(n.type)), 'nessuna IA');
});
