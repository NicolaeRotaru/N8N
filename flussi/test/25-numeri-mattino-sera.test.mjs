// Le prove del 25 · Numeri del mattino e della sera: il lavoro per «Chiedi all'AD», il ripiego coi
// soli numeri, la modalità prova e il flusso costruito. Nessuna rete.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eseguiCodice } from './esegui-codice.mjs';
import { costruisci, controlla, QUANDO_GIORNO, QUANDO_VENERDI, TRIGGER_VENERDI } from '../25-numeri-mattino-sera/costruisci.mjs';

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
  const statico = { sentinelle_prima: ['4 ordini aperti da più di 2 ore'] };
  const l = await prepara({ MODALITA: 'vero', MOMENTO: 'mezzogiorno' }, { statico });
  assert.equal(l.dati.momento, 'mezzogiorno');
  assert.equal(l.silenzio, true);
  assert.match(l.non_mandare, /niente di nuovo/);
  const [{ json: m }] = await eseguiCodice(COMPONI, { nodi: nodi({ MODALITA: 'vero' }, { 'Prepara il lavoro': [{ json: l }], 'Chiedi il testo all’AD': [{ json: { ok: false, errore: 'non mandato' } }] }) });
  assert.equal(m.manda, false);
  assert.match(m.messaggio, /Punto di mezzogiorno/);
});

test('mezzogiorno con un numero mosso o un segnale nuovo: parla, e dice all’AD cosa è cambiato', async () => {
  const mosso = await prepara({ MODALITA: 'vero', MOMENTO: 'mezzogiorno' }, { a: { ...conGiroPrima, delta: { ordini_24h: 2 } }, statico: { sentinelle_prima: ['4 ordini aperti da più di 2 ore'] } });
  assert.equal(mosso.silenzio, undefined);
  assert.equal(mosso.non_mandare, undefined);
  assert.deepEqual(mosso.dati.mossi, ['ordini_24h']);
  assert.match(mosso.compito, /PUNTO DI MEZZOGIORNO/);
  const nuovo = await prepara({ MODALITA: 'vero', MOMENTO: 'mezzogiorno' }, { statico: { sentinelle_prima: [] } });
  assert.equal(nuovo.silenzio, undefined);
  assert.deepEqual(nuovo.dati.sentinelle_nuove, ['4 ordini aperti da più di 2 ore']);
});

test('mezzogiorno al primo giro (nessun giro prima da confrontare) parla; in prova non accende l’AD', async () => {
  const primo = await prepara({ MODALITA: 'vero', MOMENTO: 'mezzogiorno' }, { a: { ...conGiroPrima, giro_prima: null } });
  assert.equal(primo.silenzio, undefined);
  const senzaMemoria = await prepara({ MODALITA: 'vero', MOMENTO: 'mezzogiorno' });
  assert.equal(senzaMemoria.silenzio, undefined, 'senza i segnali del giro prima non si può dire «niente di nuovo»');
  const prova = await prepara({ MODALITA: 'prova', MOMENTO: 'mezzogiorno' }, { a: { ...conGiroPrima, delta: { ordini_24h: 1 } } });
  assert.match(prova.non_mandare, /prova/);
});

test('ogni giro ricorda i segnali accesi, ma un giro cieco non cancella il ricordo buono', async () => {
  const statico = {};
  await prepara({ MODALITA: 'prova', MOMENTO: 'mattino' }, { statico });
  assert.deepEqual(statico.sentinelle_prima, ['4 ordini aperti da più di 2 ore']);
  await prepara({ MODALITA: 'prova', MOMENTO: 'sera' }, { a: { ...conGiroPrima, cieco: true, sentinelle: [] }, statico });
  assert.deepEqual(statico.sentinelle_prima, ['4 ordini aperti da più di 2 ore']);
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
