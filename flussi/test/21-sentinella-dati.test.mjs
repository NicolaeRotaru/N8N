// Le prove del 21 · Sentinella dei dati. Dati finti costruiti qui, più la copia (senza dati
// personali) degli ordini veri del 25/11/2026: nessun database, nessun n8n.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eseguiCodice } from './esegui-codice.mjs';
import { costruisci, controlla, LETTURE_21 } from '../21-sentinella-dati/costruisci.mjs';
import { CREDENZIALE_MARKETPLACE } from '../comune.mjs';

const CODICE = readFileSync(new URL('../21-sentinella-dati/codice/valuta-sentinelle.js', import.meta.url), 'utf8');
const ORA = 3600000;
const fa = (ore) => new Date(Date.now() - ore * ORA).toISOString();
const risposta = (righe) => [{ json: { statusCode: 200, headers: { 'content-range': `0-${Math.max(righe.length - 1, 0)}/${righe.length}` }, body: righe } }];
const errore400 = [{ json: { statusCode: 400, body: { message: 'column abandoned_carts.id does not exist' } } }];
const config = (extra = {}) => [{ json: { MODALITA: 'vero', NEGOZI_IN_ATTESA: '', ORE_PAYOUT: 24, ORE_CARRELLO: 4, ORE_ORDINE_FERMO: 2,
  GIORNI_NEGOZIO_FERMO: 14, CALO_SOGLIA: 0.7, CALO_MEDIA_MINIMA: 3, GIORNI_MARKETPLACE_FERMO: '3,7,14,30', ...extra } }];

const base = (extra = {}) => ({
  Config: config(),
  'Leggi gli ordini': risposta([]),
  'Leggi i negozi': risposta([]),
  'Leggi i carrelli': risposta([]),
  'Leggi le recensioni dei prodotti': risposta([]),
  'Leggi le recensioni dei negozi': risposta([]),
  ...extra,
});
const esegui = async (nodi, statico = {}) => (await eseguiCodice(CODICE, { nodi, statico }))[0].json;

test('i carrelli si contano dalle colonne che esistono (il guasto del cervello: select=id → 400)', async () => {
  const r = await esegui(base({ 'Leggi i carrelli': risposta([
    { recovered: false, recovery_email_sent_at: null, last_activity: fa(6) },
    { recovered: false, recovery_email_sent_at: null, last_activity: fa(30) },
    { recovered: false, recovery_email_sent_at: fa(1), last_activity: fa(30) }, // email già partita
    { recovered: true, recovery_email_sent_at: null, last_activity: fa(30) }, // recuperato
    { recovered: false, recovery_email_sent_at: null, last_activity: fa(1) }, // troppo fresco
  ]) }));
  assert.equal(r.numeri.carrelli_da_recuperare, 2);
  assert.ok(r.sentinelle.some((s) => s.id === 'carrelli'));
});

test('se la lettura dei carrelli fallisce è «non misurato», mai zero, e lo dice', async () => {
  const r = await esegui(base({ 'Leggi i carrelli': errore400 }));
  assert.equal(r.numeri.carrelli_da_recuperare, null);
  assert.ok(r.gap.some((g) => /carrelli: non letti \(risposta 400/.test(g)));
});

test('la lettura dei carrelli nel flusso non chiede la colonna id', () => {
  const carrelli = LETTURE_21.find(([n]) => n === 'Leggi i carrelli')[1];
  assert.doesNotMatch(carrelli, /select=[^&]*\bid\b/);
});

test('gli ordini veri del 25/11: 4 oltre lo slot (il cervello cercava expected_delivery, che non esiste)', async () => {
  // Copia degli ordini veri, senza dati personali. Alle 12:10 UTC del 25/11 erano tutti oltre lo slot.
  const veri = [
    { seller_id: 'c0b240c0', created_at: '2026-06-24T08:28:40Z', delivery_slot: 'Stasera · 18:00–20:00', delivery_status: 'CANCELED', payment_status: 'PENDING', payment_method: 'cod', canceled_at: '2026-07-03T15:38:22Z' },
    { seller_id: 'c0b240c0', created_at: '2026-11-13T13:56:48Z', delivery_slot: 'Oggi · 16:30–18:00', delivery_status: 'READY', payment_status: 'PENDING', payment_method: 'cod' },
    { seller_id: 'c0b240c0', created_at: '2026-11-16T09:55:32Z', delivery_slot: 'Oggi · 11:00–13:00', delivery_status: 'NEW', payment_status: 'PENDING', payment_method: 'cod' },
    { seller_id: 'c0b240c0', created_at: '2026-11-21T01:23:51Z', delivery_slot: 'Oggi · 9:00–11:00', delivery_status: 'READY', payment_status: 'PENDING', payment_method: 'cod' },
    { seller_id: 'c0b240c0', created_at: '2026-11-23T19:07:37Z', delivery_slot: 'Domani · 11:00–13:00', delivery_status: 'NEW', payment_status: 'PENDING', payment_method: 'cod' },
  ];
  const r = await esegui(base({ 'Leggi gli ordini': risposta(veri) }));
  assert.equal(r.numeri.ordini_in_ritardo, 4);
  assert.equal(r.numeri.pagati_senza_payout, 0);
  assert.ok(r.sentinelle.some((s) => s.id === 'consegne-in-ritardo'));
});

test("lo slot si legge nell'ora di Piacenza: «Domani» è il giorno dopo, d'inverno e d'estate", async () => {
  // Uno script minimo che espone scadenzaSlot dal codice vero, senza copiarla.
  const solo = CODICE.split('// ---- i numeri')[0] + '\nreturn [{ json: { f: [scadenzaSlot(\'Domani · 11:00–13:00\', \'2026-11-23T19:07:37Z\'), scadenzaSlot(\'Oggi · 9:00–11:00\', \'2026-07-10T06:00:00Z\'), scadenzaSlot(\'Stasera · 18:00–20:00\', \'2026-03-28T23:30:00Z\'), scadenzaSlot(\'quando vuoi\', \'2026-07-10T06:00:00Z\')] } }];';
  const [{ json: { f } }] = await eseguiCodice(solo, { nodi: base() });
  assert.equal(new Date(f[0]).toISOString(), '2026-11-24T12:00:00.000Z'); // 13:00 a Piacenza, inverno (+1)
  assert.equal(new Date(f[1]).toISOString(), '2026-07-10T09:00:00.000Z'); // 11:00 a Piacenza, estate (+2)
  // 23:30 UTC del 28/3 = 00:30 del 29/3 a Piacenza, giorno del cambio d'ora: 20:00 estive = 18:00 UTC
  assert.equal(new Date(f[2]).toISOString(), '2026-03-29T18:00:00.000Z');
  assert.ok(Number.isNaN(f[3]));
});

test('un ordine con lo slot ancora davanti non è in ritardo; uno consegnato nemmeno', async () => {
  const domani = new Date(Date.now() + 30 * ORA);
  const r = await esegui(base({ 'Leggi gli ordini': risposta([
    { seller_id: 's', created_at: fa(0.5), delivery_slot: 'Domani · 20:00–22:00', delivery_status: 'NEW', payment_status: 'PENDING' },
    { seller_id: 's', created_at: fa(48), delivery_slot: 'Oggi · 9:00–11:00', delivery_status: 'DELIVERED', delivered_at: fa(40), payment_status: 'PAID', payment_method: 'cod' },
  ]) }));
  assert.ok(domani);
  assert.equal(r.numeri.ordini_in_ritardo, 0);
});

test('payout fermo: carta pagata da più di 24 ore senza payout; i contanti no', async () => {
  const r = await esegui(base({ 'Leggi gli ordini': risposta([
    { seller_id: 's', created_at: fa(30), payment_status: 'PAID', payment_method: 'card', delivery_status: 'DELIVERED', delivered_at: fa(29) },
    { seller_id: 's', created_at: fa(30), payment_status: 'PAID', payment_method: 'cod', delivery_status: 'DELIVERED', delivered_at: fa(29) },
    { seller_id: '11111111-1111-1111-1111-000000000001', created_at: fa(30), payment_status: 'PAID', payment_method: 'card', delivery_status: 'DELIVERED', delivered_at: fa(29) },
  ]) }));
  assert.equal(r.numeri.pagati_senza_payout, 1);
  assert.equal(r.sentinelle.find((s) => s.id === 'payout-fermo').colore, '🔴');
});

test("l'avviso parte solo quando qualcosa cambia, e dice cosa è rientrato", async () => {
  const statico = {};
  const conCarrello = base({ 'Leggi i carrelli': risposta([{ recovered: false, recovery_email_sent_at: null, last_activity: fa(6) }]) });
  const primo = await esegui(conCarrello, statico);
  assert.equal(primo.manda, true);
  const secondo = await esegui(conCarrello, statico);
  assert.equal(secondo.manda, false, 'stesso stato: zitto');
  const terzo = await esegui(base(), statico);
  assert.equal(terzo.manda, true);
  assert.deepEqual(terzo.rientrate, ['carrelli']);
  assert.match(terzo.messaggio, /Rientrate: carrelli/);
});

test('in MODALITA prova non manda mai, ma ricorda; passando a vero manda lo stato vero', async () => {
  const statico = {};
  const prova = await esegui({ ...base(), Config: config({ MODALITA: 'prova' }) }, statico);
  assert.equal(prova.cambiato, true);
  assert.equal(prova.manda, false);
  const vero = await esegui(base(), statico);
  assert.equal(vero.manda, true, 'il cambio di modalità conta come cambiamento');
});

test('un giro cieco lo dice e non spegne le sentinelle accese prima', async () => {
  const statico = {};
  await esegui(base({ 'Leggi i carrelli': risposta([{ recovered: false, recovery_email_sent_at: null, last_activity: fa(6) }]) }), statico);
  const giu = [{ json: { error: { message: 'getaddrinfo ENOTFOUND' } } }];
  const cieco = await esegui({ Config: config(), 'Leggi gli ordini': giu, 'Leggi i negozi': giu, 'Leggi i carrelli': giu,
    'Leggi le recensioni dei prodotti': giu, 'Leggi le recensioni dei negozi': giu }, statico);
  assert.equal(cieco.cieco, true);
  assert.equal(cieco.manda, true);
  assert.match(cieco.messaggio, /Non riesco a leggere il database/);
  assert.deepEqual(statico.ultime_accese, ['carrelli']);
});

test('negozio fermo: approvato da più di 14 giorni senza ordini, tranne quelli in attesa concordata', async () => {
  const r = await esegui({ ...base({ 'Leggi i negozi': risposta([
    { id: 'a', role: 'seller', approval_status: 'approved', approved_at: fa(24 * 30), store_name: 'Bottega Ferma' },
    { id: 'b', role: 'seller', approval_status: 'approved', approved_at: fa(24 * 30), store_name: 'In Attesa' },
    { id: 'c', role: 'seller', approval_status: 'approved', approved_at: fa(24 * 3), store_name: 'Appena Arrivato' },
  ]) }), Config: config({ NEGOZI_IN_ATTESA: 'b:2999-12-31' }) });
  assert.deepEqual(r.negozi_fermi, ['Bottega Ferma']);
});

test('recensione bassa: al primo giro fissa la base, poi suona solo sulle nuove', async () => {
  const statico = {};
  const vecchia = { rating: 1, created_at: fa(100) }; // lo stesso istante nei due giri
  const vecchie = risposta([vecchia]);
  const primo = await esegui(base({ 'Leggi le recensioni dei prodotti': vecchie }), statico);
  assert.equal(primo.numeri.recensioni_basse_nuove, 0);
  const secondo = await esegui(base({ 'Leggi le recensioni dei prodotti': risposta([vecchia, { rating: 2, created_at: fa(1) }]) }), statico);
  assert.equal(secondo.numeri.recensioni_basse_nuove, 1);
});

test('il flusso 21: ogni 15 minuti, sola lettura, errori al 99, controlli a posto', () => {
  // segreto: dal 10/12/2026 il ramo della sveglia dei senior chiama il Pannello con la credenziale del 28.
  const w = costruisci({ telegram: { id: 't', name: 'T' }, chatId: '1', marketplace: 'm', errorWorkflow: 'e', segreto: 's' });
  assert.deepEqual(controlla(w), []);
  const trigger = w.nodes.find((n) => n.type === 'n8n-nodes-base.scheduleTrigger');
  assert.deepEqual(trigger.parameters.rule.interval[0], { field: 'minutes', minutesInterval: 15 });
  for (const n of w.nodes.filter((x) => x.credentials?.supabaseApi)) {
    assert.equal(n.parameters.method, 'GET');
    assert.equal(n.credentials.supabaseApi.name, CREDENZIALE_MARKETPLACE.name);
  }
  assert.equal(w.settings.errorWorkflow, 'e');
  assert.equal(w.nodes.find((n) => n.name === 'Config').parameters.assignments.assignments.find((a) => a.name === 'MODALITA').value, 'prova');
});

test('il controllo ferma un flusso che scrive sul marketplace', () => {
  const w = costruisci({ telegram: { id: 't', name: 'T' }, chatId: '1', marketplace: 'm', errorWorkflow: 'e' });
  w.nodes.find((n) => n.name === 'Leggi i carrelli').parameters.method = 'PATCH';
  assert.ok(controlla(w).some((p) => /marketplace per scrivere/.test(p)));
});

test('collaudo 25/11: una sentinella con la tabella cieca non è «rientrata» e non torna «nuova»', async () => {
  const statico = {};
  const pagato = risposta([{ seller_id: 's', created_at: fa(30), payment_status: 'PAID', payment_method: 'card', delivery_status: 'DELIVERED', delivered_at: fa(29) }]);
  await esegui(base({ 'Leggi gli ordini': pagato }), statico);
  const cieco = await esegui(base({ 'Leggi gli ordini': [{ json: { statusCode: 503, body: '' } }] }), statico);
  assert.deepEqual(cieco.rientrate, []);
  const torna = await esegui(base({ 'Leggi gli ordini': pagato }), statico);
  assert.deepEqual(torna.nuove, []);
});

test('collaudo 25/11: «Dopodomani» e la fascia che finisce a mezzanotte', async () => {
  // L'ora è ferma, non quella vera. Con «creato 12 minuti fa» la prova cadeva ogni notte fra le 00:00 e le 00:12 di Roma
  // (9/12/2026, ore 00:07): l'ordine era della sera prima e la sua fascia era finita davvero. Il codice contava giusto.
  const ordini = risposta([
    // Creato il 24/11: «Dopodomani» è il 26/11, fino alle 23:00. Letto come «Domani» scadrebbe il 25/11 alle 23:00.
    { seller_id: 's', created_at: '2026-11-24T09:00:00Z', delivery_slot: 'Dopodomani · 21:00–23:00', delivery_status: 'NEW', payment_status: 'PENDING' },
    // Creato alle 21:40 del 25/11: la fascia finisce alla mezzanotte fra il 25 e il 26, non all'inizio del 25.
    { seller_id: 's', created_at: '2026-11-25T20:40:00Z', delivery_slot: 'Stasera · 22:00–00:00', delivery_status: 'NEW', payment_status: 'PENDING' },
  ]);
  const inRitardoAlle = async (adesso) => (await eseguiCodice(CODICE, { nodi: base({ 'Leggi gli ordini': ordini }), adesso }))[0].json.numeri.ordini_in_ritardo;
  assert.equal(await inRitardoAlle('2026-11-25T22:50:00Z'), 0, '23:50 del 25/11 a Roma: tutti e due in tempo');
  assert.equal(await inRitardoAlle('2026-11-25T23:07:00Z'), 1, '00:07 del 26/11 a Roma: la fascia di mezzanotte è finita da 7 minuti, «Dopodomani» no');
});

// ── 9/12/2026 · gli ordini fermi da più di 2 ore ─────────────────────────────────────────────────
// Nicola: un avviso su Telegram quando un ordine resta fermo più di due ore. Tutto qui gira su copie:
// nessun database vero, nessun n8n. L'ora è ferma, così la prova non dipende da quando la si lancia.
const PANE = 'c0b240c0-2a86-4218-9d0f-5154f08ff929';
// Approvato «da pochi giorni» apposta: con una data vecchia la sentinella del negozio fermo si accenderebbe
// nel giro senza ordini e rientrerebbe in quello dopo, e quel cambio farebbe partire un avviso che non
// c'entra con gli ordini fermi (trovato dalla prima esecuzione di questa prova).
const negoziPane = risposta([{ id: PANE, role: 'seller', approval_status: 'approved', approved_at: '2026-12-05T00:00:00Z', store_name: 'Pane Quotidiano' }]);

test('9/12: la copia degli ordini veri di quel giorno fa suonare tutti e 5 gli ordini fermi', async () => {
  // Copia degli ordini aperti letti il 9/12/2026 alle 01:45 UTC (sola lettura), senza dati personali.
  const veri = [
    { id: '0d5c8c5c-372b-5c70-9e3f-b89108170638', seller_id: PANE, created_at: '2026-11-13T13:56:48Z', accepted_at: '2026-11-13T13:57:32Z', ready_at: '2026-11-13T13:57:41Z', delivery_slot: 'Oggi · 16:30–18:00', delivery_status: 'READY', payment_status: 'PENDING', payment_method: 'cod' },
    { id: 'c04fc6cc-7bf0-561f-a83b-f5ccefbfb16b', seller_id: PANE, created_at: '2026-11-16T09:55:32Z', delivery_slot: 'Oggi · 11:00–13:00', delivery_status: 'NEW', payment_status: 'PENDING', payment_method: 'cod' },
    { id: 'a7a4dab6-115d-52c6-a2a1-8e573e459df0', seller_id: PANE, created_at: '2026-11-21T01:23:51Z', accepted_at: '2026-11-23T01:51:19Z', ready_at: '2026-11-23T01:51:27Z', delivery_slot: 'Oggi · 9:00–11:00', delivery_status: 'READY', payment_status: 'PENDING', payment_method: 'cod' },
    { id: '210f7d33-6bdf-52d2-8af1-206370a73e3d', seller_id: PANE, created_at: '2026-11-23T19:07:37Z', delivery_slot: 'Domani · 11:00–13:00', delivery_status: 'NEW', payment_status: 'PENDING', payment_method: 'cod' },
    { id: '0c967187-160e-5e7c-8780-c03a4b305f3e', seller_id: PANE, created_at: '2026-12-01T16:07:44Z', delivery_slot: 'Oggi · 18:00–19:30', delivery_status: 'NEW', payment_status: 'PENDING', payment_method: 'cod' },
    { id: '58094956-4b9b-49b4-9299-7a5c645d7cb3', seller_id: PANE, created_at: '2026-06-24T08:28:40Z', delivery_slot: 'Stasera · 18:00–20:00', delivery_status: 'CANCELED', payment_status: 'PENDING', payment_method: 'cod', canceled_at: '2026-07-03T15:38:22Z' },
  ];
  const [{ json: r }] = await eseguiCodice(CODICE, { nodi: base({ 'Leggi gli ordini': risposta(veri), 'Leggi i negozi': negoziPane }), adesso: '2026-12-09T01:45:00Z' });
  assert.equal(r.numeri.ordini_fermi, 5, "l'annullato di giugno non conta");
  assert.equal(r.manda, true);
  const s = r.sentinelle.find((x) => x.id === 'ordini-fermi');
  assert.equal(s.colore, '🔴');
  // Il più vecchio per primo: pronto dal 13/11, cioè 25 giorni e mezzo prima del 9/12.
  assert.match(r.messaggio, /5 ordini fermi da più di 2 ore:\n {3}· #0d5c8c5c · Pane Quotidiano · pronto, da ritirare da 25 giorni/);
  assert.match(r.messaggio, /#0c967187 · Pane Quotidiano · da confermare da 7 giorni/);
});

test("9/12: un ordine finto vecchio fa partire l'avviso, uno fresco no", async () => {
  // Le 11:00 a Piacenza del 9/12. Prima un giro senza ordini, per fissare la base come farebbe il flusso.
  const adesso = '2026-12-09T10:00:00Z';
  const statico = {};
  const giro = async (ordini) => (await eseguiCodice(CODICE, { nodi: base({ 'Leggi gli ordini': risposta(ordini), 'Leggi i negozi': negoziPane }), statico, adesso }))[0].json;
  await giro([]);

  // Fresco: arrivato 30 minuti fa, ancora da confermare. Il negozio ha tempo: zitto.
  const fresco = { id: 'fresco00-0000-4000-8000-000000000001', seller_id: PANE, created_at: '2026-12-09T09:30:00Z', delivery_slot: 'Oggi · 12:00–13:00', delivery_status: 'NEW', payment_status: 'PENDING', payment_method: 'cod' };
  const r1 = await giro([fresco]);
  assert.equal(r1.numeri.ordini_fermi, 0);
  assert.equal(r1.manda, false, 'un ordine di 30 minuti non deve svegliare nessuno');

  // Finto vecchio: arrivato 3 ore e 10 minuti fa, mai confermato. La sua fascia è stasera, ma il
  // negozio doveva rispondere: suona, anche se la consegna non è ancora in ritardo.
  const vecchio = { id: 'vecchio0-0000-4000-8000-000000000002', seller_id: PANE, created_at: '2026-12-09T06:50:00Z', delivery_slot: 'Oggi · 18:00–19:30', delivery_status: 'NEW', payment_status: 'PENDING', payment_method: 'cod' };
  const r2 = await giro([fresco, vecchio]);
  assert.equal(r2.numeri.ordini_fermi, 1);
  assert.equal(r2.numeri.ordini_in_ritardo, 0, 'la fascia è stasera: non è ancora una consegna in ritardo');
  assert.equal(r2.manda, true);
  assert.deepEqual(r2.nuove, ['ordini-fermi']);
  assert.match(r2.messaggio, /1 ordine fermo da più di 2 ore:\n {3}· #vecchio0 · Pane Quotidiano · da confermare da 3 ore/);

  // Stesso stato al giro dopo: non ripete l'avviso ogni 15 minuti.
  const r3 = await giro([fresco, vecchio]);
  assert.equal(r3.manda, false);
});

test('9/12: confermato in attesa della sua fascia non è fermo; pronto con la fascia finita da ore sì', async () => {
  const adesso = '2026-12-09T10:00:00Z'; // 11:00 a Piacenza
  const ordini = [
    // Confermato 5 ore fa, consegna stasera: sta aspettando la sua fascia, non è fermo.
    { id: 'aspetta0-0000-4000-8000-000000000001', seller_id: PANE, created_at: '2026-12-09T04:50:00Z', accepted_at: '2026-12-09T05:00:00Z', delivery_slot: 'Oggi · 18:00–19:30', delivery_status: 'ACCEPTED', payment_status: 'PENDING' },
    // Pronto da 4 ore, la fascia è finita alle 9:00 di Piacenza: fermo.
    { id: 'pronto00-0000-4000-8000-000000000002', seller_id: PANE, created_at: '2026-12-09T05:00:00Z', ready_at: '2026-12-09T06:00:00Z', delivery_slot: 'Oggi · 8:00–9:00', delivery_status: 'READY', payment_status: 'PENDING' },
    // Fascia finita, ma il fattorino l'ha ritirato un'ora fa: si sta muovendo, non è fermo (è solo in ritardo).
    { id: 'muove000-0000-4000-8000-000000000003', seller_id: PANE, created_at: '2026-12-09T05:00:00Z', picked_up_at: '2026-12-09T09:00:00Z', delivery_slot: 'Oggi · 8:00–9:00', delivery_status: 'PICKED_UP', payment_status: 'PENDING' },
    // Fascia che non si sa leggere e fermo da 3 ore: fermo.
    { id: 'slotboh0-0000-4000-8000-000000000004', seller_id: PANE, created_at: '2026-12-09T06:00:00Z', accepted_at: '2026-12-09T07:00:00Z', delivery_slot: 'quando passi', delivery_status: 'ACCEPTED', payment_status: 'PENDING' },
    // Consegnato e annullato: mai fermi.
    { id: 'fatto000-0000-4000-8000-000000000005', seller_id: PANE, created_at: '2026-12-08T05:00:00Z', delivered_at: '2026-12-08T09:00:00Z', delivery_slot: 'Oggi · 8:00–9:00', delivery_status: 'DELIVERED', payment_status: 'PAID' },
    { id: 'annull00-0000-4000-8000-000000000006', seller_id: PANE, created_at: '2026-12-08T05:00:00Z', canceled_at: '2026-12-08T06:00:00Z', delivery_slot: 'Oggi · 8:00–9:00', delivery_status: 'CANCELED', payment_status: 'PENDING' },
  ];
  const [{ json: r }] = await eseguiCodice(CODICE, { nodi: base({ 'Leggi gli ordini': risposta(ordini), 'Leggi i negozi': negoziPane }), adesso });
  const elencati = [...r.messaggio.matchAll(/#(\w{8}) ·/g)].map((m) => m[1]);
  assert.deepEqual(elencati, ['pronto00', 'slotboh0']);
  assert.equal(r.numeri.ordini_fermi, 2);
});

test('9/12: un ordine nuovo che si ferma fa suonare anche se il numero resta uguale', async () => {
  const adesso = '2026-12-09T10:00:00Z';
  const statico = {};
  const giro = async (ordini) => (await eseguiCodice(CODICE, { nodi: base({ 'Leggi gli ordini': risposta(ordini) }), statico, adesso }))[0].json;
  const a = { id: 'aaaaaaaa-0000-4000-8000-000000000001', seller_id: 's', created_at: '2026-12-09T06:00:00Z', delivery_slot: 'Oggi · 18:00–19:30', delivery_status: 'NEW', payment_status: 'PENDING' };
  const b = { id: 'bbbbbbbb-0000-4000-8000-000000000002', seller_id: 's', created_at: '2026-12-09T06:30:00Z', delivery_slot: 'Oggi · 18:00–19:30', delivery_status: 'NEW', payment_status: 'PENDING' };
  assert.equal((await giro([a])).manda, true);
  // «a» è stato confermato da 10 minuti e aspetta la sua fascia; «b» si è fermato. Sempre 1 ordine fermo.
  const r = await giro([{ ...a, delivery_status: 'ACCEPTED', accepted_at: '2026-12-09T09:50:00Z' }, b]);
  assert.equal(r.numeri.ordini_fermi, 1);
  assert.equal(r.manda, true, 'è un altro ordine: va detto');
  assert.match(r.messaggio, /#bbbbbbbb/);
});

test('9/12: la lettura degli ordini chiede i passi (conferma, pronto, ritiro) e nessun dato del cliente', () => {
  const ordini = LETTURE_21.find(([n]) => n === 'Leggi gli ordini')[1];
  for (const c of ['accepted_at', 'ready_at', 'picked_up_at']) assert.match(ordini, new RegExp(`[=,]${c}[,&]`), c);
  assert.doesNotMatch(ordini, /delivery_(full_name|phone|address|notes)/);
});

// ── 9/12/2026 · i difetti trovati dal collaudo, ognuno con la sua prova ─────────────────────────
test('collaudo 9/12: di notte non scrive; al primo giro dopo il silenzio manda un messaggio solo con tutto', async () => {
  const statico = {};
  const cfg = config({ SILENZIO: '22-7' });
  const giro = async (ordini, adesso) => (await eseguiCodice(CODICE, { nodi: { ...base({ 'Leggi gli ordini': risposta(ordini) }), Config: cfg }, statico, adesso }))[0].json;
  await giro([], '2026-12-09T16:00:00Z'); // le 17:00: base vuota, detta
  // Due ordini arrivati alle 22:00 e alle 22:30 per domani, mai confermati.
  const a = { id: 'notte001-0000-4000-8000-000000000001', seller_id: 's', created_at: '2026-12-09T21:00:00Z', delivery_slot: 'Domani · 11:00–13:00', delivery_status: 'NEW', payment_status: 'PENDING', payment_method: 'cod' };
  const b = { ...a, id: 'notte002-0000-4000-8000-000000000002', created_at: '2026-12-09T21:30:00Z' };
  const mezzanotte = await giro([a], '2026-12-09T23:15:00Z'); // 00:15 a Piacenza
  assert.equal(mezzanotte.numeri.ordini_fermi, 1, 'lo vede');
  assert.equal(mezzanotte.in_silenzio, true);
  assert.equal(mezzanotte.manda, false, 'ma di notte non scrive');
  assert.equal((await giro([a, b], '2026-12-10T01:00:00Z')).manda, false, "anche col secondo ordine: niente all'una");
  const mattino = await giro([a, b], '2026-12-10T06:05:00Z'); // 07:05 a Piacenza
  assert.equal(mattino.in_silenzio, false);
  assert.equal(mattino.manda, true, 'alle 7 arriva tutto insieme');
  assert.match(mattino.messaggio, /2 ordini fermi/);
  assert.equal((await giro([a, b], '2026-12-10T06:20:00Z')).manda, false, 'e una volta sola');
});

test('collaudo 9/12: senza SILENZIO, o con un valore che non si legge, non tace mai', async () => {
  const a = { id: 'giorno01-0000-4000-8000-000000000001', seller_id: 's', created_at: '2026-12-09T20:00:00Z', delivery_slot: 'Domani · 11:00–13:00', delivery_status: 'NEW', payment_status: 'PENDING', payment_method: 'cod' };
  for (const SILENZIO of ['', 'di notte', '7-7', '25-6']) {
    const [{ json: r }] = await eseguiCodice(CODICE, { nodi: { ...base({ 'Leggi gli ordini': risposta([a]) }), Config: config({ SILENZIO }) }, adesso: '2026-12-09T23:15:00Z' });
    assert.equal(r.in_silenzio, false, `«${SILENZIO}»`);
    assert.equal(r.manda, true);
  }
});

test('collaudo 9/12: da pronto ad affidato al fattorino non risuona, e non dice «affidato da 7 ore»', async () => {
  const statico = {};
  const adesso = '2026-12-09T17:00:00Z';
  const pronto = { id: 'rider001-0000-4000-8000-000000000001', seller_id: 's', created_at: '2026-12-09T09:00:00Z', ready_at: '2026-12-09T10:00:00Z', delivery_slot: 'Oggi · 14:00–15:00', delivery_status: 'READY', payment_status: 'PENDING', payment_method: 'cod' };
  const giro = async (o) => (await eseguiCodice(CODICE, { nodi: base({ 'Leggi gli ordini': risposta([o]) }), statico, adesso }))[0].json;
  assert.equal((await giro(pronto)).manda, true);
  const affidato = await giro({ ...pronto, delivery_status: 'ASSIGNED' });
  assert.equal(affidato.numeri.ordini_fermi, 1);
  assert.equal(affidato.manda, false, 'stesso ordine, stesso avviso');
  assert.match(affidato.messaggio, /affidato al fattorino, ultimo passo con l'ora 7 ore fa/);
  assert.doesNotMatch(affidato.messaggio, /affidato al fattorino da/);
});

test('collaudo 9/12: date vuote non sono «1970», e una data nel futuro non nasconde un ordine fermo', async () => {
  const adesso = '2026-12-09T17:00:00Z';
  const senzaDate = { id: 'nulle001-0000-4000-8000-000000000001', seller_id: 's', created_at: null, delivery_slot: 'quando passi', delivery_status: 'NEW', payment_status: 'PENDING', payment_method: 'cod' };
  const sfasato = { id: 'futuro01-0000-4000-8000-000000000002', seller_id: 's', created_at: '2026-12-09T20:00:00Z', accepted_at: '2026-12-09T12:00:00Z', delivery_slot: 'Oggi · 14:00–15:00', delivery_status: 'ACCEPTED', payment_status: 'PENDING', payment_method: 'cod' };
  const [{ json: r }] = await eseguiCodice(CODICE, { nodi: base({ 'Leggi gli ordini': risposta([senzaDate, sfasato]) }), adesso });
  assert.doesNotMatch(r.messaggio, /20\d{3} giorni/);
  assert.deepEqual([...r.messaggio.matchAll(/#(\w{8}) ·/g)].map((m) => m[1]), ['futuro01']);
});

test('collaudo 9/12: un ordine con carta mai pagato non è fermo; uno con carta pagato sì', async () => {
  const adesso = '2026-12-09T17:00:00Z';
  const base0 = { seller_id: 's', created_at: '2026-12-09T10:00:00Z', delivery_slot: 'Oggi · 18:00–19:30', delivery_status: 'NEW' };
  const [{ json: r }] = await eseguiCodice(CODICE, { nodi: base({ 'Leggi gli ordini': risposta([
    { ...base0, id: 'cartano1-0000-4000-8000-000000000001', payment_method: 'card', payment_status: 'PENDING' },
    { ...base0, id: 'cartasi1-0000-4000-8000-000000000002', payment_method: 'card', payment_status: 'PAID' },
    { ...base0, id: 'contant1-0000-4000-8000-000000000003', payment_method: 'cod', payment_status: 'PENDING' },
  ]) }), adesso });
  assert.deepEqual([...r.messaggio.matchAll(/#(\w{8}) ·/g)].map((m) => m[1]), ['cartasi1', 'contant1']);
});

test('collaudo 9/12: un nome di negozio lunghissimo con «&» non spezza il messaggio a metà di un carattere', async () => {
  const nome = `${'X'.repeat(875)}&`;
  const negozi = risposta([{ id: 's', role: 'seller', approval_status: 'approved', approved_at: '2026-12-05T00:00:00Z', store_name: nome }]);
  const ordini = Array.from({ length: 7 }, (_, i) => ({ id: `lungo00${i}-0000-4000-8000-00000000000${i}`, seller_id: 's', created_at: '2026-12-09T10:00:00Z', delivery_slot: 'Oggi · 18:00–19:30', delivery_status: 'NEW', payment_status: 'PENDING', payment_method: 'cod' }));
  const [{ json: r }] = await eseguiCodice(CODICE, { nodi: base({ 'Leggi gli ordini': risposta(ordini), 'Leggi i negozi': negozi }), adesso: '2026-12-09T17:00:00Z' });
  assert.ok(r.messaggio.length <= 3900);
  assert.doesNotMatch(r.messaggio, /&[#\w]*$|<[^>]*$/, 'niente entità o tag lasciati a metà in fondo');
  assert.match(r.messaggio, /X{39}…/, 'il nome è accorciato a 40 caratteri');
  assert.match(r.messaggio, /e altri 2/);
});

test('il flusso 21 nasce col silenzio di notte proposto: dalle 22 alle 7', () => {
  const w = costruisci({ telegram: { id: 't', name: 'T' }, chatId: '1', marketplace: 'm', errorWorkflow: 'e' });
  assert.equal(w.nodes.find((n) => n.name === 'Config').parameters.assignments.assignments.find((a) => a.name === 'SILENZIO').value, '22-7');
});

test('collaudo 9/12: il taglio dei 3900 caratteri non lascia mai un «&amp;» a metà', async () => {
  // Cinque negozi fermi con nomi lunghi e «&»: il messaggio supera i 3900 caratteri e va tagliato.
  // Il primo nome da solo supera il taglio: cambiando di una lettera quello che gli sta davanti, il taglio cade
  // in ognuno dei cinque caratteri di «&amp;» (la prima versione di questa prova cadeva sempre nello stesso).
  let tagliati = 0;
  for (let lungo = 0; lungo < 10; lungo++) {
    const negozi = risposta(Array.from({ length: 5 }, (_, i) => ({ id: `n${i}`, role: 'seller', approval_status: 'approved', approved_at: '2026-06-01T00:00:00Z', store_name: `${'a'.repeat(lungo)}${'&'.repeat(800)}` })));
    const [{ json: r }] = await eseguiCodice(CODICE, { nodi: base({ 'Leggi i negozi': negozi }), adesso: '2026-12-09T17:00:00Z' });
    assert.ok(r.messaggio.length <= 3900);
    if (r.messaggio.length > 3890) tagliati++;
    assert.doesNotMatch(r.messaggio, /&[#\w]*$/, `lunghezza ${lungo}`);
  }
  assert.ok(tagliati > 0, 'la prova deve arrivare davvero al taglio');
});
