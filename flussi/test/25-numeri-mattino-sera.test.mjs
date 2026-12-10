// Le prove del 25 · Numeri del mattino e della sera: il lavoro per «Chiedi all'AD», il ripiego coi
// soli numeri, la modalità prova e il flusso costruito. Nessuna rete.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eseguiCodice } from './esegui-codice.mjs';
import { costruisci, controlla, saluteDa, QUANDO_GIORNO, QUANDO_VENERDI, TRIGGER_VENERDI, SALUTE_N8N, E_MATTINO } from '../25-numeri-mattino-sera/costruisci.mjs';
import { costruisci as costruisci98 } from '../98-salute-n8n/costruisci.mjs';

const leggi = (n) => readFileSync(new URL(`../25-numeri-mattino-sera/codice/${n}`, import.meta.url), 'utf8');
const PREPARA = leggi('prepara-lavoro.js');
const COMPONI = leggi('componi.js');
const calcolati = { quando: '2026-11-25T05:00:00Z', numeri: { ordini_24h: 0, ordini_7g: 2, incasso_7g: null, consegne_in_corso: 4, ordini_fermi: 4, nuovi_clienti_24h: 0, carrelli_da_recuperare: 4 },
  delta: {}, sentinelle: [{ colore: 'giallo', titolo: '4 ordini aperti da più di 2 ore' }], negozi_fermi: [], gap: ['lead dei negozi: non letti (risposta 401)'], cieco: false };
const nodi = (cfg, extra = {}) => ({ Config: [{ json: cfg }], 'Calcola i numeri': [{ json: calcolati }], ...extra });

test('il lavoro per l’AD: compito per esteso, numeri come dati, schema; il momento si può forzare', async () => {
  const [{ json: l }] = await eseguiCodice(PREPARA, { nodi: nodi({ MODALITA: 'vero', MOMENTO: 'sera' }) });
  assert.equal(l.flusso, '25 · Numeri del mattino e della sera');
  assert.match(l.compito, /REPORT DELLA SERA/);
  assert.match(l.compito, /null vuol dire «non misurato»/);
  assert.equal(l.dati.numeri.incasso_7g, null);
  assert.deepEqual(l.schema.required, ['testo']);
  assert.equal(l.non_mandare, undefined);
});

test('in prova il lavoro non accende l’AD; col database cieco nemmeno', async () => {
  const [{ json: p }] = await eseguiCodice(PREPARA, { nodi: nodi({ MODALITA: 'prova', MOMENTO: 'mattino' }) });
  assert.match(p.non_mandare, /prova/);
  const cieco = { ...nodi({ MODALITA: 'vero' }), 'Calcola i numeri': [{ json: { ...calcolati, cieco: true } }] };
  const [{ json: c }] = await eseguiCodice(PREPARA, { nodi: cieco });
  assert.match(c.non_mandare, /database non leggibile/);
});

test('col testo dell’AD il messaggio lo usa; «non misurato» resta scritto così', async () => {
  const [{ json: l }] = await eseguiCodice(PREPARA, { nodi: nodi({ MODALITA: 'vero', MOMENTO: 'mattino' }) });
  const [{ json: m }] = await eseguiCodice(COMPONI, { nodi: nodi({ MODALITA: 'vero' }, { 'Prepara il lavoro': [{ json: l }],
    'Chiedi il testo all’AD': [{ json: { ok: true, risultato: { testo: 'Il punto adesso: 4 ordini fermi da Pane Quotidiano.' } } }] }) });
  assert.equal(m.con_testo_ad, true);
  assert.match(m.messaggio, /Piano del mattino/);
  assert.match(m.messaggio, /4 ordini fermi da Pane Quotidiano/);
  assert.match(m.messaggio, /Incasso 7 giorni: non misurato/);
  assert.equal(m.manda, true);
});

test('se l’AD non risponde arrivano i soli numeri, col motivo', async () => {
  const [{ json: l }] = await eseguiCodice(PREPARA, { nodi: nodi({ MODALITA: 'vero', MOMENTO: 'sera' }) });
  const [{ json: m }] = await eseguiCodice(COMPONI, { nodi: nodi({ MODALITA: 'vero' }, { 'Prepara il lavoro': [{ json: l }],
    'Chiedi il testo all’AD': [{ json: { ok: false, errore: 'tetto del giorno raggiunto' } }] }) });
  assert.equal(m.con_testo_ad, false);
  assert.match(m.messaggio, /Solo i numeri: tetto del giorno raggiunto/);
  assert.match(m.messaggio, /🟡 4 ordini aperti/);
});

test('in prova il messaggio si compone ma non si manda', async () => {
  const [{ json: l }] = await eseguiCodice(PREPARA, { nodi: nodi({ MODALITA: 'prova', MOMENTO: 'sera' }) });
  const [{ json: m }] = await eseguiCodice(COMPONI, { nodi: nodi({ MODALITA: 'prova' }, { 'Prepara il lavoro': [{ json: l }], 'Chiedi il testo all’AD': [{ json: { ok: false, errore: 'non mandato' } }] }) });
  assert.equal(m.manda, false);
  assert.match(m.messaggio, /🧪 prova/);
});

test('il flusso 25: alle 6, alle 12, alle 18 e il venerdì alle 15, sola lettura, chiama Chiedi all’AD e lo aspetta, errori al 99', () => {
  const w = costruisci({ telegram: { id: 't', name: 'T' }, chatId: '1', marketplace: 'm', errorWorkflow: 'e', chiedi: 'c' });
  assert.deepEqual(controlla(w), []);
  const orologi = w.nodes.filter((n) => n.type === 'n8n-nodes-base.scheduleTrigger');
  assert.deepEqual(orologi.map((n) => n.parameters.rule.interval[0].expression), ['0 6,12,18 * * *', '0 15 * * 5']);
  assert.equal(QUANDO_GIORNO, '0 6,12,18 * * *');
  assert.equal(QUANDO_VENERDI, '0 15 * * 5');
  assert.equal(w.settings.timezone, 'Europe/Rome');
  for (const o of orologi) assert.equal(w.connections[o.name].main[0][0].node, 'Config');
  // «Prepara il lavoro» riconosce il venerdì dal nome del suo orologio: se il nome cambia, la review non parte più.
  assert.ok(w.nodes.find((n) => n.name === 'Prepara il lavoro').parameters.jsCode.includes(`$('${TRIGGER_VENERDI}').isExecuted`));
  const ch = w.nodes.find((n) => n.type === 'n8n-nodes-base.executeWorkflow');
  assert.equal(ch.parameters.options.waitForSubWorkflow, true);
  assert.equal(ch.parameters.workflowId.value, 'c');
  for (const n of w.nodes.filter((x) => x.credentials?.supabaseApi)) assert.ok(['GET', 'HEAD'].includes(n.parameters.method));
});

// ---- dal 9/12/2026: il punto di mezzogiorno e la review del venerdì ----

const conGiroPrima = { ...calcolati, giro_prima: '2026-12-09T05:00:00Z', delta: { ordini_24h: 0, consegne_in_corso: 0 } };
const prepara = async (cfg, { a = conGiroPrima, statico = {}, extra = {} } = {}) =>
  (await eseguiCodice(PREPARA, { nodi: { Config: [{ json: cfg }], 'Calcola i numeri': [{ json: a }], ...extra }, statico }))[0].json;

test('mezzogiorno senza novità: niente AD e niente messaggio, anche in vero', async () => {
  const statico = { segnali_prima: ['4 ordini aperti da più di 2 ore'] };
  const l = await prepara({ MODALITA: 'vero', MOMENTO: 'mezzogiorno' }, { statico });
  assert.equal(l.dati.momento, 'mezzogiorno');
  assert.equal(l.silenzio, true);
  assert.match(l.non_mandare, /niente di nuovo/);
  const [{ json: m }] = await eseguiCodice(COMPONI, { nodi: nodi({ MODALITA: 'vero' }, { 'Prepara il lavoro': [{ json: l }], 'Chiedi il testo all’AD': [{ json: { ok: false, errore: 'non mandato' } }] }) });
  assert.equal(m.manda, false);
  assert.match(m.messaggio, /Punto di mezzogiorno/);
});

test('mezzogiorno con un numero mosso o un segnale nuovo: parla, e dice all’AD cosa è cambiato', async () => {
  const mosso = await prepara({ MODALITA: 'vero', MOMENTO: 'mezzogiorno' }, { a: { ...conGiroPrima, delta: { ordini_creati: 2, ordini_24h: 2 } }, statico: { segnali_prima: ['4 ordini aperti da più di 2 ore'] } });
  assert.equal(mosso.silenzio, undefined);
  assert.equal(mosso.non_mandare, undefined);
  assert.deepEqual(mosso.dati.mossi, ['ordini_creati']);
  assert.match(mosso.compito, /PUNTO DI MEZZOGIORNO/);
  const nuovo = await prepara({ MODALITA: 'vero', MOMENTO: 'mezzogiorno' }, { statico: { segnali_prima: [] } });
  assert.equal(nuovo.silenzio, undefined);
  assert.deepEqual(nuovo.dati.sentinelle_nuove, ['4 ordini aperti da più di 2 ore']);
});

test('mezzogiorno al primo giro (nessun giro prima da confrontare) parla; in prova non accende l’AD', async () => {
  // i segnali di prima ci sono, ma i numeri no: senza un giro prima non si può dire «niente di nuovo»
  const primo = await prepara({ MODALITA: 'vero', MOMENTO: 'mezzogiorno' }, { a: { ...conGiroPrima, giro_prima: null }, statico: { segnali_prima: ['4 ordini aperti da più di 2 ore'] } });
  assert.equal(primo.silenzio, undefined);
  const senzaMemoria = await prepara({ MODALITA: 'vero', MOMENTO: 'mezzogiorno' });
  assert.equal(senzaMemoria.silenzio, undefined, 'senza i segnali del giro prima non si può dire «niente di nuovo»');
  const prova = await prepara({ MODALITA: 'prova', MOMENTO: 'mezzogiorno' }, { a: { ...conGiroPrima, delta: { ordini_24h: 1 } } });
  assert.match(prova.non_mandare, /prova/);
});

test('ogni giro ricorda i segnali accesi, ma un giro cieco non cancella il ricordo buono', async () => {
  const statico = {};
  await prepara({ MODALITA: 'prova', MOMENTO: 'mattino' }, { statico });
  assert.deepEqual(statico.segnali_prima, ['4 ordini aperti da più di 2 ore']);
  await prepara({ MODALITA: 'prova', MOMENTO: 'sera' }, { a: { ...conGiroPrima, cieco: true, sentinelle: [] }, statico });
  assert.deepEqual(statico.segnali_prima, ['4 ordini aperti da più di 2 ore']);
});

test('il venerdì alle 15 è la review della settimana, anche senza MOMENTO, e confronta con la settimana prima', async () => {
  const statico = {};
  const prima = await prepara({ MODALITA: 'vero' }, { statico, extra: { [TRIGGER_VENERDI]: [{ json: {} }] } });
  assert.equal(prima.dati.momento, 'settimana');
  assert.match(prima.compito, /REVIEW DELLA SETTIMANA/);
  assert.match(prima.compito, /2000 caratteri/);
  assert.equal(prima.dati.settimana.prima, null);
  assert.deepEqual(statico.settimana_prima.numeri, calcolati.numeri);
  const dopo = await prepara({ MODALITA: 'vero', MOMENTO: 'settimana' }, { a: { ...conGiroPrima, quando: '2026-12-11T14:00:00Z', numeri: { ...calcolati.numeri, ordini_7g: 7 } }, statico });
  assert.equal(dopo.dati.settimana.prima, calcolati.quando);
  assert.equal(dopo.dati.settimana.delta.ordini_7g, 5);
  const [{ json: m }] = await eseguiCodice(COMPONI, { nodi: nodi({ MODALITA: 'vero' }, { 'Prepara il lavoro': [{ json: dopo }],
    'Chiedi il testo all’AD': [{ json: { ok: true, risultato: { testo: 'La settimana in breve: 7 ordini.' } } }] }) });
  assert.match(m.messaggio, /Review della settimana/);
  assert.match(m.messaggio, /Rispetto a una settimana fa: ordini in 7 giorni \+5 · incasso non misurato/);
  assert.equal(m.manda, true);
});

test('senza l’orologio del venerdì e senza MOMENTO, il momento lo dà l’ora di Piacenza (mai la review)', async () => {
  const alle = async (iso) => (await eseguiCodice(PREPARA, { nodi: nodi({ MODALITA: 'prova' }), adesso: iso }))[0].json.dati;
  // dicembre: Piacenza è un'ora avanti a Greenwich
  assert.equal((await alle('2026-12-11T05:00:20Z')).momento, 'mattino');
  assert.equal((await alle('2026-12-11T11:00:20Z')).momento, 'mezzogiorno');
  assert.equal((await alle('2026-12-11T14:00:20Z')).momento, 'sera', 'il venerdì alle 15, senza il suo orologio, non è la review');
  assert.equal((await alle('2026-12-11T17:00:20Z')).momento, 'sera');
  // luglio: due ore avanti
  assert.equal((await alle('2026-07-10T10:00:20Z')).momento, 'mezzogiorno');
  assert.equal((await alle('2026-12-11T14:00:20Z')).settimana, undefined);
});

// ---- dal 10/12/2026 (collaudo): mezzogiorno conta le novità vere, la sera confronta col mattino ----

test('mezzogiorno: le finestre che scorrono e i problemi che calano non sono notizie', async () => {
  const statico = { segnali_prima: ['4 ordini aperti da più di 2 ore'] };
  const scorre = await prepara({ MODALITA: 'vero', MOMENTO: 'mezzogiorno' }, {
    a: { ...conGiroPrima, delta: { ordini_24h: -1, nuovi_clienti_24h: -2, ordini_7g: -1, carrelli_abbandonati_7g: -3, consegne_in_corso: 2, ordini_fermi: -1 } }, statico });
  assert.equal(scorre.silenzio, true, 'un ordine di ieri che esce dalle 24 ore non fa parlare l’AD');
  for (const [k, atteso] of [['ordini_creati', true], ['ordini_pagati', true], ['clienti', true], ['negozi_da_approvare', true], ['recensioni', true], ['lead_negozi', true], ['ordini_fermi', true], ['pagati_senza_payout', true], ['carrelli_da_recuperare', true], ['nuovi_clienti_24h', false], ['incasso_7g', false], ['consegne_in_corso', false]]) {
    const l = await prepara({ MODALITA: 'vero', MOMENTO: 'mezzogiorno' }, { a: { ...conGiroPrima, delta: { [k]: 1 } }, statico: { segnali_prima: ['4 ordini aperti da più di 2 ore'] } });
    assert.equal(l.silenzio !== true, atteso, `${k} +1: ${atteso ? 'è' : 'non è'} una notizia`);
  }
});

test('mezzogiorno: un segnale si riconosce dal tipo, non dal numero nel titolo', async () => {
  const a = { ...conGiroPrima, sentinelle: [{ id: 'ordini-fermi', colore: 'giallo', titolo: '3 ordini aperti da più di 2 ore' }] };
  const stesso = await prepara({ MODALITA: 'vero', MOMENTO: 'mezzogiorno' }, { a, statico: { segnali_prima: ['ordini-fermi'] } });
  assert.equal(stesso.silenzio, true, 'da 4 a 3 ordini fermi non è un segnale nuovo');
  const altro = await prepara({ MODALITA: 'vero', MOMENTO: 'mezzogiorno' }, { a, statico: { segnali_prima: ['carrelli'] } });
  assert.deepEqual(altro.dati.sentinelle_nuove, ['3 ordini aperti da più di 2 ore']);
});

test('mezzogiorno col database cieco non tace: dice che non può leggere', async () => {
  const l = await prepara({ MODALITA: 'vero', MOMENTO: 'mezzogiorno' }, { a: { ...conGiroPrima, cieco: true }, statico: { segnali_prima: ['4 ordini aperti da più di 2 ore'] } });
  assert.equal(l.silenzio, undefined);
  assert.match(l.non_mandare, /database non leggibile/);
});

test('la review del venerdì col database cieco non cancella la settimana buona di prima', async () => {
  const statico = { settimana_prima: { data: '2026-12-04T14:00:00Z', numeri: { ordini_7g: 3 } } };
  const l = await prepara({ MODALITA: 'vero', MOMENTO: 'settimana' }, { a: { ...conGiroPrima, cieco: true, numeri: {} }, statico });
  assert.equal(l.dati.settimana.prima, '2026-12-04T14:00:00Z');
  assert.deepEqual(statico.settimana_prima, { data: '2026-12-04T14:00:00Z', numeri: { ordini_7g: 3 } });
});

test('la sera confronta coi numeri del mattino dello stesso giorno, non col giro di mezzogiorno', async () => {
  const statico = {};
  const numeriMattino = { ...calcolati.numeri, ordini_creati: 10, ordini_pagati: 6, clienti: 40 };
  await prepara({ MODALITA: 'prova', MOMENTO: 'mattino' }, { a: { ...conGiroPrima, quando: '2026-12-10T05:00:00Z', numeri: numeriMattino }, statico });
  assert.deepEqual(statico.mattino, { data: '2026-12-10T05:00:00Z', numeri: numeriMattino });
  // a mezzogiorno il ricordo del mattino non si tocca
  await prepara({ MODALITA: 'prova', MOMENTO: 'mezzogiorno' }, { a: { ...conGiroPrima, quando: '2026-12-10T11:00:00Z', numeri: { ...numeriMattino, ordini_creati: 12 } }, statico });
  assert.equal(statico.mattino.data, '2026-12-10T05:00:00Z');
  const sera = await prepara({ MODALITA: 'vero', MOMENTO: 'sera' }, { a: { ...conGiroPrima, quando: '2026-12-10T17:00:00Z', delta: { ordini_creati: 1 }, numeri: { ...numeriMattino, ordini_creati: 13, ordini_pagati: 8, clienti: 41 } }, statico });
  assert.equal(sera.dati.da_stamattina.mattino, '2026-12-10T05:00:00Z');
  assert.equal(sera.dati.da_stamattina.delta.ordini_creati, 3, 'tre ordini da stamattina, non uno da mezzogiorno');
  assert.match(sera.compito, /da_stamattina/);
  const [{ json: m }] = await eseguiCodice(COMPONI, { nodi: nodi({ MODALITA: 'vero' }, { 'Prepara il lavoro': [{ json: sera }],
    'Chiedi il testo all’AD': [{ json: { ok: true, risultato: { testo: 'Com’è andata oggi: tre ordini.' } } }] }) });
  assert.match(m.messaggio, /Rispetto a stamattina: ordini nuovi \+3 · pagati \+2 · clienti nuovi \+1/);
});

test('la sera senza il mattino di oggi lo dice, e un mattino cieco non diventa il confronto', async () => {
  const ieri = { mattino: { data: '2026-12-09T05:00:00Z', numeri: { ordini_creati: 1 } } };
  const sera = await prepara({ MODALITA: 'vero', MOMENTO: 'sera' }, { a: { ...conGiroPrima, quando: '2026-12-10T17:00:00Z' }, statico: ieri });
  assert.equal(sera.dati.da_stamattina.mattino, null, 'il mattino di ieri non vale per stasera');
  assert.deepEqual(sera.dati.da_stamattina.delta, {});
  const [{ json: m }] = await eseguiCodice(COMPONI, { nodi: nodi({ MODALITA: 'vero' }, { 'Prepara il lavoro': [{ json: sera }], 'Chiedi il testo all’AD': [{ json: { ok: false, errore: 'x' } }] }) });
  assert.match(m.messaggio, /Stamattina il giro non c'è stato/);
  const statico = { mattino: { data: '2026-12-10T05:00:00Z', numeri: { ordini_creati: 4 } } };
  await prepara({ MODALITA: 'prova', MOMENTO: 'mattino' }, { a: { ...conGiroPrima, quando: '2026-12-10T05:30:00Z', cieco: true, numeri: {} }, statico });
  assert.deepEqual(statico.mattino, { data: '2026-12-10T05:00:00Z', numeri: { ordini_creati: 4 } });
});

// ---- dal 10/12/2026: la salute di n8n (flusso 98) in fondo al piano del mattino ----

const pezzi = { telegram: { id: 't', name: 'T' }, chatId: '1', marketplace: 'm', errorWorkflow: 'e', chiedi: 'c' };
const uscite = (w, nome) => (w.connections[nome]?.main || []).map((ramo) => (ramo || []).map((x) => x.node));

test('senza il 98 il 25 resta com’era: dall’AD dritto al messaggio, e i controlli sono a posto', () => {
  const w = costruisci(pezzi);
  assert.deepEqual(controlla(w), []);
  assert.ok(!w.nodes.some((n) => n.name === SALUTE_N8N || n.name === E_MATTINO));
  assert.deepEqual(uscite(w, 'Chiedi il testo all’AD'), [['Componi il messaggio']]);
});

test('col 98 il 25 lo chiama solo al mattino, dopo l’AD, lo aspetta e non si ferma se si guasta', () => {
  const w = costruisci({ ...pezzi, salute: 's98' });
  assert.deepEqual(controlla(w), []);
  // L'AD riceve ancora il lavoro: «Chiedi all'AD» passa al sotto-flusso quello che gli arriva.
  assert.deepEqual(uscite(w, 'Prepara il lavoro'), [['Chiedi il testo all’AD']]);
  assert.deepEqual(uscite(w, 'Chiedi il testo all’AD'), [[E_MATTINO]]);
  assert.deepEqual(uscite(w, E_MATTINO), [[SALUTE_N8N], ['Componi il messaggio']]);
  assert.deepEqual(uscite(w, SALUTE_N8N), [['Componi il messaggio']]);
  const se = w.nodes.find((n) => n.name === E_MATTINO);
  assert.match(JSON.stringify(se.parameters), /\$\('Prepara il lavoro'\)\.first\(\)\.json\.dati\.momento === 'mattino'/);
  const s98 = w.nodes.find((n) => n.name === SALUTE_N8N);
  assert.equal(s98.type, 'n8n-nodes-base.executeWorkflow');
  assert.equal(s98.parameters.workflowId.value, 's98');
  assert.equal(s98.parameters.options.waitForSubWorkflow, true);
  assert.equal(s98.onError, 'continueRegularOutput');
  assert.equal(s98.alwaysOutputData, true);
  // Il nome che il messaggio cerca è quello del nodo.
  assert.ok(w.nodes.find((n) => n.name === 'Componi il messaggio').parameters.jsCode.includes(`$('${SALUTE_N8N}').isExecuted`));
});

const SALUTE = '<b>⚙️ Salute di n8n</b>\n🟢 9 flussi accesi, nessun giro fallito nelle ultime 24 ore.';
const componi = async (momento, extra) => {
  const [{ json: l }] = await eseguiCodice(PREPARA, { nodi: nodi({ MODALITA: 'vero', MOMENTO: momento }) });
  return (await eseguiCodice(COMPONI, { nodi: nodi({ MODALITA: 'vero' }, { 'Prepara il lavoro': [{ json: l }],
    'Chiedi il testo all’AD': [{ json: { ok: true, risultato: { testo: 'Il punto adesso: 4 ordini fermi.' } } }], ...extra }) }))[0].json;
};

test('al mattino la salute di n8n va in fondo al messaggio, così com’è (è già HTML)', async () => {
  const m = await componi('mattino', { [SALUTE_N8N]: [{ json: { letto: true, testo: SALUTE } }] });
  assert.ok(m.messaggio.endsWith(SALUTE), m.messaggio);
  assert.match(m.messaggio, /4 ordini fermi/);
  assert.equal(m.manda, true);
});

test('se il 98 non risponde il piano del mattino parte lo stesso e lo dice fra le cose non misurate', async () => {
  for (const r of [{ error: { message: 'Workflow does not exist' } }, {}, { testo: '   ' }]) {
    const m = await componi('mattino', { [SALUTE_N8N]: [{ json: r }] });
    assert.match(m.messaggio, /<b>Non misurato<\/b>[\s\S]*salute di n8n: il flusso 98 non ha risposto/);
    assert.match(m.messaggio, /lead dei negozi: non letti/);
    assert.equal(m.manda, true);
  }
});

test('se il 98 non riesce a leggere n8n, il suo avviso arriva in fondo così com’è (è la forma vera del 98)', async () => {
  const avviso = '<b>⚙️ Salute di n8n</b>\n⛔ Non riesco a leggere n8n (risposta 401): la salute dei flussi non è misurata.';
  const m = await componi('mattino', { [SALUTE_N8N]: [{ json: { letto: false, testo: avviso } }] });
  assert.ok(m.messaggio.endsWith(avviso), m.messaggio);
  assert.ok(!m.messaggio.includes('flusso 98 non ha risposto'));
  assert.equal(m.manda, true);
});

test('la condizione del mattino, valutata davvero, è vera solo alle 6', () => {
  const se = costruisci({ ...pezzi, salute: 's98' }).nodes.find((x) => x.name === E_MATTINO);
  const c = se.parameters.conditions.conditions[0];
  assert.deepEqual(c.operator, { type: 'boolean', operation: 'true', singleValue: true });
  const expr = c.leftValue.replace(/^=\{\{\s*/, '').replace(/\s*\}\}$/, '');
  for (const [momento, atteso] of [['mattino', true], ['mezzogiorno', false], ['sera', false], ['settimana', false]]) {
    const $ = (nome) => ({ first: () => ({ json: nome === 'Prepara il lavoro' ? { dati: { momento } } : {} }) });
    assert.equal(new Function('$', `return (${expr});`)($), atteso, momento);
  }
});

test('col 98 collegato, i controlli vedono ancora una citazione rotta nel 25', () => {
  const w = costruisci({ ...pezzi, salute: 's98' });
  w.nodes.find((x) => x.name === 'Componi il messaggio').parameters.jsCode += "\nconst y = $('Nodo che non c’è').first();";
  assert.ok(controlla(w).some((p) => p.includes('Nodo che non c’è')));
});

test('la salute di n8n sta solo nel piano del mattino; senza il 98 nessuna riga in più', async () => {
  for (const momento of ['mezzogiorno', 'sera', 'settimana']) {
    const m = await componi(momento, { [SALUTE_N8N]: [{ json: { letto: true, testo: SALUTE } }] });
    assert.ok(!m.messaggio.includes('Salute di n8n'), momento);
    assert.ok(!m.messaggio.includes('flusso 98'), momento);
  }
  const senza = await componi('mattino', {});
  assert.ok(!senza.messaggio.includes('Salute di n8n'));
  assert.ok(!senza.messaggio.includes('flusso 98'));
});

test('il 25 collega il 98 solo se su n8n c’è e legge con una chiave vera', () => {
  const conChiave = { ...costruisci98({ errorWorkflow: 'e', credenzialeN8n: { id: 'k1', name: 'n8n - API (lettura)' } }), id: 'id98' };
  const segnaposto = { ...costruisci98({ errorWorkflow: 'e' }), id: 'id98' };
  const altri = [{ id: 'x', name: '21 · Sentinella dei dati', nodes: [] }];
  assert.equal(saluteDa([...altri, conChiave]), 'id98');
  assert.equal(saluteDa([...altri, segnaposto]), undefined);
  assert.equal(saluteDa(altri), undefined);
  assert.equal(saluteDa(undefined), undefined);
  // JSON andata e ritorno, la forma che arriva dall'API: un oggetto credenziale per nodo. Con structuredClone
  // il costruttore condivide lo stesso oggetto fra i nodi, e cambiarne uno li cambierebbe tutti.
  const mezza = JSON.parse(JSON.stringify(conChiave));
  const http = mezza.nodes.filter((n) => n.type === 'n8n-nodes-base.httpRequest');
  assert.ok(http.length > 1);
  http[http.length - 1].credentials.httpHeaderAuth.id = 'SEGNAPOSTO_N8N_API';
  assert.equal(http[0].credentials.httpHeaderAuth.id, 'k1');
  assert.equal(saluteDa([mezza]), undefined, 'una sola chiamata col segnaposto basta a non collegarlo');
});
