// Le prove del ramo «sveglia dei senior» del 21 · Sentinella dei dati (10/12/2026). Il flusso costruito cammina come in
// n8n (test/percorri-flusso.mjs) a partire dall'uscita vera di «Valuta le sentinelle», calcolata su dati finti.
// Le regole che si provano:
//   · SVEGLIA spenta (di serie, vuota o storta): il 21 fa esattamente quello che faceva prima, e la porta non si chiama;
//   · SVEGLIA prova, o accesa (accesa, vera, vero, sì, si, on, true): una chiamata alla porta, col corpo nelle misure
//     dello SPEC, DOPO l'avviso a Nicola; «vero», la parola di MODALITA, accende come «vera» (M7 del collaudo);
//   · giro cieco: nessuna chiamata;
//   · un guasto della porta non ferma il flusso e non cambia l'avviso.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eseguiCodice } from './esegui-codice.mjs';
import { percorri } from './percorri-flusso.mjs';
import { costruisci, controlla, RAMO_SVEGLIA, SVEGLIA_ACCESA, SVEGLIA_PREPARA, SVEGLIA_CHIAMA, SVEGLIA_ESITO, SVEGLIA_ACCENDONO } from '../21-sentinella-dati/costruisci.mjs';
import { NOME_28, NOME_SEGRETO_28, PANNELLO_URL } from '../28-compito-ufficio/costruisci.mjs';

const leggi = (f) => readFileSync(new URL(`../21-sentinella-dati/codice/${f}`, import.meta.url), 'utf8');
const VALUTA = leggi('valuta-sentinelle.js');
const SEGNALI = leggi('sveglia-segnali.js');
const ESITO = leggi('sveglia-esito.js');
const ORA = 3600000;
const ADESSO = Date.parse('2026-12-10T10:30:00Z'); // le 11:30 di Piacenza: fuori dal silenzio di notte
const fa = (ore) => new Date(ADESSO - ore * ORA).toISOString();
const risposta = (righe) => [{ json: { statusCode: 200, headers: { 'content-range': `0-${Math.max(righe.length - 1, 0)}/${righe.length}` }, body: righe } }];
const config = (extra = {}) => [{ json: { MODALITA: 'vero', SILENZIO: '22-7', NEGOZI_IN_ATTESA: '', ORE_PAYOUT: 24, ORE_CARRELLO: 4, ORE_ORDINE_FERMO: 2,
  GIORNI_NEGOZIO_FERMO: 14, CALO_SOGLIA: 0.7, CALO_MEDIA_MINIMA: 3, GIORNI_MARKETPLACE_FERMO: '3,7,14,30', PANNELLO_URL, ...extra } }];
// Un payout fermo (rosso) e un carrello da recuperare (giallo).
const letture = {
  'Leggi gli ordini': risposta([{ id: 'o1', seller_id: 's', created_at: fa(30), payment_status: 'PAID', payment_method: 'card', delivery_status: 'DELIVERED', delivered_at: fa(29) }]),
  'Leggi i negozi': risposta([]),
  'Leggi i carrelli': risposta([{ recovered: false, recovery_email_sent_at: null, last_activity: fa(6) }]),
  'Leggi le recensioni dei prodotti': risposta([]),
  'Leggi le recensioni dei negozi': risposta([]),
};
const valuta = async (Config, statico = {}, altre = letture) => (await eseguiCodice(VALUTA, { nodi: { Config, ...altre }, statico, adesso: ADESSO }))[0].json;
const finti = { telegram: { id: 't', name: 'T' }, chatId: '1', marketplace: 'm', errorWorkflow: 'e', segreto: 'cred28' };
const OK = { statusCode: 200, body: JSON.stringify({ ok: true, prova: true, scelti: [], scartati: [] }) };
const vietata = () => { throw new Error('la porta della sveglia non doveva essere chiamata'); };
const dal21 = (w, Config, uscita, rispondi = vietata, statico = {}) =>
  percorri(w, { da: 'Valuta le sentinelle', uscite: { Config, 'Valuta le sentinelle': [{ json: uscita }] }, rispondi, statico, adesso: ADESSO });
// Il 21 com'era prima del 10/12: lo stesso flusso senza il ramo della sveglia.
const senzaRamo = (w) => {
  const v = structuredClone(w);
  v.nodes = v.nodes.filter((n) => !RAMO_SVEGLIA.includes(n.name));
  for (const nome of RAMO_SVEGLIA) delete v.connections[nome];
  v.connections['Valuta le sentinelle'].main[0] = v.connections['Valuta le sentinelle'].main[0].filter((c) => !RAMO_SVEGLIA.includes(c.node));
  return v;
};
const segnaliDa = async (sentinelle, SVEGLIA = 'prova', cieco = false) =>
  eseguiCodice(SEGNALI, { nodi: { Config: config({ SVEGLIA }), 'Valuta le sentinelle': [{ json: { cieco, sentinelle } }] } });

test('SVEGLIA nasce spenta, e spenta (o vuota, o storta) il 21 fa esattamente quello che faceva prima', async () => {
  const w = costruisci(finti);
  assert.equal(w.nodes.find((n) => n.name === 'Config').parameters.assignments.assignments.find((a) => a.name === 'SVEGLIA').value, 'spenta');
  // L'avviso: stessi nodi, stessa condizione, stesso testo, stesso collegamento.
  const avviso = w.nodes.find((n) => n.name === 'Avviso da mandare?');
  assert.equal(avviso.parameters.conditions.conditions[0].leftValue, "={{ $('Valuta le sentinelle').first().json.manda === true }}");
  assert.equal(w.nodes.find((n) => n.name === 'Avvisa Nicola').parameters.text, "={{ $('Valuta le sentinelle').first().json.messaggio }}");
  assert.deepEqual(w.connections['Avviso da mandare?'].main, [[{ node: 'Avvisa Nicola', type: 'main', index: 0 }]]);
  assert.equal(w.nodes.find((n) => n.name === 'Valuta le sentinelle').parameters.jsCode, VALUTA);
  // La stessa uscita: la valutazione non legge SVEGLIA.
  const senza = { ...config()[0].json };
  delete senza.SVEGLIA;
  const uscita = await valuta([{ json: senza }]);
  for (const SVEGLIA of ['spenta', 'prova', 'vera']) assert.deepEqual(await valuta(config({ SVEGLIA })), uscita, `SVEGLIA ${SVEGLIA}`);
  assert.equal(uscita.cieco, false);
  assert.deepEqual(uscita.sentinelle.map((s) => s.id), ['payout-fermo', 'carrelli']);
  assert.equal(uscita.manda, true);
  // Lo stesso percorso: il ramo si ferma al bivio, la porta non si chiama, l'avviso parte uguale.
  const prima = await dal21(senzaRamo(w), config(), uscita);
  assert.deepEqual(prima.eseguiti, ['Avviso da mandare?', 'Avvisa Nicola']);
  for (const SVEGLIA of ['spenta', undefined, null, '', '  ', 'SPENTA', 'spento', 'no', 'off', 'false', 'veri', 'vero!', 1]) {
    const r = await dal21(w, config({ SVEGLIA }), uscita);
    assert.deepEqual(r.chiamate, [], `SVEGLIA ${JSON.stringify(SVEGLIA)}`);
    assert.deepEqual(r.eseguiti, [...prima.eseguiti, SVEGLIA_ACCESA], `SVEGLIA ${JSON.stringify(SVEGLIA)}`);
    assert.deepEqual(r.messaggi, prima.messaggi);
    assert.equal(r.errore, null);
  }
  assert.deepEqual(prima.messaggi, [uscita.messaggio]);
  // Anche quando non c'è niente da dire.
  const zitta = { ...uscita, manda: false };
  assert.deepEqual((await dal21(w, config(), zitta)).eseguiti, [...(await dal21(senzaRamo(w), config(), zitta)).eseguiti, SVEGLIA_ACCESA]);
});

test('SVEGLIA prova o vera: dopo l\'avviso, una chiamata alla porta con le sentinelle accese come segnali', async () => {
  const w = costruisci(finti);
  const uscita = await valuta(config());
  const attesi = [
    { id: 'payout-fermo', colore: 'rosso', firma: uscita.sentinelle[0].firma, titolo: uscita.sentinelle[0].titolo, cosa_fare: uscita.sentinelle[0].cosa_fare },
    { id: 'carrelli', colore: 'giallo', firma: uscita.sentinelle[1].firma, titolo: uscita.sentinelle[1].titolo, cosa_fare: uscita.sentinelle[1].cosa_fare },
  ];
  for (const [SVEGLIA, prova] of [['prova', true], [' Prova ', true], ['vera', false], ['VERA', false]]) {
    const statico = {};
    const r = await dal21(w, config({ SVEGLIA }), uscita, () => OK, statico);
    assert.equal(r.chiamate.length, 1, SVEGLIA);
    assert.equal(r.chiamate[0].metodo, 'POST');
    assert.equal(r.chiamate[0].url, `${PANNELLO_URL}/api/ufficio/sveglia`);
    assert.deepEqual(r.chiamate[0].corpo, { prova, segnali: attesi }, SVEGLIA);
    assert.deepEqual(r.eseguiti, ['Avviso da mandare?', 'Avvisa Nicola', SVEGLIA_ACCESA, SVEGLIA_PREPARA, SVEGLIA_CHIAMA, SVEGLIA_ESITO], "prima l'avviso, poi la sveglia");
    assert.deepEqual(r.messaggi, [uscita.messaggio]);
    assert.equal(statico.sveglia_ultima.ok, true);
  }
  // Il segnale va anche quando l'avviso tace: chi svegliare e quando lo decide il Pannello, coi suoi tetti.
  assert.equal((await dal21(w, config({ SVEGLIA: 'vera' }), { ...uscita, manda: false }, () => OK)).chiamate.length, 1);
  // La credenziale è quella del 28.
  assert.deepEqual(w.nodes.find((n) => n.name === SVEGLIA_CHIAMA).credentials.httpHeaderAuth, { id: 'cred28', name: NOME_SEGRETO_28 });
});

test('M7: SVEGLIA accende con accesa, vera, vero, sì, si, on, true (maiuscole o no); «prova» resta prova; il resto è spenta', async () => {
  // La lista attesa è scritta qui a mano, non presa dal codice che si controlla.
  assert.deepEqual(SVEGLIA_ACCENDONO, ['accesa', 'vera', 'vero', 'sì', 'si', 'on', 'true']);
  const w = costruisci(finti);
  const uscita = await valuta(config());
  // Il flusso intero: il bivio e il codice devono dire la stessa cosa, altrimenti il giro si ferma a metà senza chiamare.
  const accese = ['vero', 'VERO', ' Vero ', 'vera', 'Vera', 'accesa', 'ACCESA', 'sì', 'Sì', 'SÌ', 'si', 'SI', 'on', 'ON', 'true', 'True', true];
  for (const SVEGLIA of accese) {
    const r = await dal21(w, config({ SVEGLIA }), uscita, () => OK);
    assert.equal(r.chiamate.length, 1, `SVEGLIA ${JSON.stringify(SVEGLIA)} deve svegliare davvero`);
    assert.equal(r.chiamate[0].corpo.prova, false, `SVEGLIA ${JSON.stringify(SVEGLIA)}: prova:false`);
    assert.deepEqual(r.messaggi, [uscita.messaggio]);
  }
  for (const SVEGLIA of ['prova', 'PROVA', ' Prova ']) {
    const r = await dal21(w, config({ SVEGLIA }), uscita, () => OK);
    assert.equal(r.chiamate.length, 1, `SVEGLIA ${JSON.stringify(SVEGLIA)}`);
    assert.equal(r.chiamate[0].corpo.prova, true, `SVEGLIA ${JSON.stringify(SVEGLIA)}: resta una prova`);
  }
  for (const SVEGLIA of ['spenta', 'spento', '', '   ', null, undefined, 'no', 'off', 'false', '0', 1, 0, false, 'acceso', 'veri', 'vero!', 'sii', 'o n', 'provaa', 'vero vero']) {
    const r = await dal21(w, config({ SVEGLIA }), uscita, () => OK);
    assert.deepEqual(r.chiamate, [], `SVEGLIA ${JSON.stringify(SVEGLIA)} è spenta`);
    assert.equal(r.eseguiti.at(-1), SVEGLIA_ACCESA, `SVEGLIA ${JSON.stringify(SVEGLIA)}: si ferma al bivio`);
  }
  // Il codice da solo, senza il bivio davanti: stessa risposta.
  const s1 = { id: 'carrelli', colore: '🟡', firma: 'carrelli:1', titolo: 't' };
  for (const SVEGLIA of accese) assert.equal((await segnaliDa([s1], SVEGLIA))[0]?.json?.corpo?.prova, false, `codice, SVEGLIA ${JSON.stringify(SVEGLIA)}`);
  // La nota del flusso dice quali valori accendono.
  const nota = w.nodes.find((n) => n.name === 'Nota · Leggimi').parameters.content;
  for (const parola of ['accesa', 'vera', 'vero', 'sì', 'si', 'on', 'true']) assert.match(nota, new RegExp(`[ :,]${parola}[,( ]`), `la nota nomina «${parola}»`);
});

test('le misure della porta: al massimo 20 segnali (prima i rossi), titolo e firma tagliati, i segnali storti scartati', async () => {
  const s = (i, colore = '🟡', extra = {}) => ({ id: `segnale-${i}`, colore, firma: `segnale-${i}:1`, titolo: `titolo ${i}`, cosa_fare: 'fai', ...extra });
  const tanti = [...Array.from({ length: 22 }, (_, i) => s(i)), s(22, '🔴'), s(23, '🔴'), s(24, '🟢')];
  const [{ json: { corpo } }] = await segnaliDa(tanti);
  assert.equal(corpo.segnali.length, 20);
  assert.deepEqual(corpo.segnali.slice(0, 2).map((x) => x.id), ['segnale-22', 'segnale-23'], 'prima i rossi');
  assert.deepEqual(corpo.segnali.slice(2).map((x) => x.id), Array.from({ length: 18 }, (_, i) => `segnale-${i}`), 'poi nell\'ordine del 21');
  // Titolo fino a 600, senza spezzare una emoji; firma fino a 500, e due firme lunghe diverse restano diverse.
  const lungo = 'a'.repeat(598) + '😀' + 'b'.repeat(100);
  const base = 'ordini-fermi:' + Array.from({ length: 20 }, (_, i) => `1b2c3d4e-0000-4a4a-8b8b-${String(i).padStart(12, '0')}`).join('|');
  const [{ json: { corpo: c2 } }] = await segnaliDa([s(1, '🔴', { titolo: lungo, cosa_fare: 'c'.repeat(900), firma: base + '|x' }), s(2, '🔴', { firma: base + '|y' }), s(3, 'rosso', { firma: 'f'.repeat(500) })]);
  const [a, b, c] = c2.segnali;
  assert.ok(a.titolo.length <= 600 && a.titolo.endsWith('…'));
  assert.doesNotMatch(a.titolo, /[\uD800-\uDBFF](?![\uDC00-\uDFFF])/, 'nessuna emoji spezzata');
  assert.ok(a.cosa_fare.length <= 600);
  assert.ok(a.firma.length <= 500 && b.firma.length <= 500);
  assert.notEqual(a.firma, b.firma);
  assert.equal(c.firma, 'f'.repeat(500), 'una firma di 500 caratteri resta com\'è');
  assert.ok(base.length > 500);
  // Gli storti si scartano: non devono far rifiutare (400) anche i segnali buoni.
  const [{ json: { corpo: c3 } }] = await segnaliDa([null, 'x', s(1, '🟣'), { ...s(2), id: 'Ordini_Fermi' }, { ...s(3), id: 'x' }, { ...s(4), titolo: '  ' }, { ...s(5), firma: '' }, s(6, '🟢', { cosa_fare: '' })]);
  assert.deepEqual(c3.segnali, [{ id: 'segnale-6', colore: 'verde', firma: 'segnale-6:1', titolo: 'titolo 6' }]);
  assert.deepEqual(await segnaliDa([s(1, '🟣')]), [], 'nessun segnale buono: nessuna chiamata');
  // E il codice da solo non chiama con SVEGLIA spenta, anche se il bivio prima sbagliasse.
  for (const SVEGLIA of ['spenta', '', 'no', null, 'off', 'acceso']) assert.deepEqual(await segnaliDa([s(1)], SVEGLIA), [], `SVEGLIA ${JSON.stringify(SVEGLIA)}`);
});

test('giro cieco, nessuna sentinella accesa o cieco non detto: nessuna chiamata, e l\'avviso parte uguale', async () => {
  const w = costruisci(finti);
  const uscita = await valuta(config());
  // Cieco con le sentinelle ancora dentro: la regola del cieco deve bastare da sola.
  for (const strana of [{ ...uscita, cieco: true }, { ...uscita, cieco: undefined }, { ...uscita, cieco: 'no' }, { ...uscita, sentinelle: [] }, { ...uscita, sentinelle: undefined }]) {
    const r = await dal21(w, config({ SVEGLIA: 'vera' }), strana);
    assert.deepEqual(r.chiamate, [], JSON.stringify({ cieco: strana.cieco, sentinelle: strana.sentinelle?.length }));
    assert.equal(r.eseguiti.at(-1), SVEGLIA_PREPARA);
    assert.deepEqual(r.messaggi, [uscita.messaggio]);
  }
  assert.deepEqual(await segnaliDa([{ id: 'carrelli', colore: '🟡', firma: 'carrelli:1', titolo: 't' }], 'vera', true), []);
  // Il giro cieco vero: il database non si legge.
  const giu = [{ json: { error: { message: 'getaddrinfo ENOTFOUND' } } }];
  const cieco = await valuta(config(), {}, Object.fromEntries(Object.keys(letture).map((k) => [k, giu])));
  assert.equal(cieco.cieco, true);
  const r = await dal21(w, config({ SVEGLIA: 'vera' }), cieco);
  assert.deepEqual(r.chiamate, []);
  assert.deepEqual(r.messaggi, [cieco.messaggio], "l'avviso del giro cieco parte lo stesso");
});

test('un guasto della porta non ferma il flusso e non cambia l\'avviso', async () => {
  const w = costruisci(finti);
  const uscita = await valuta(config());
  const guasti = [
    { statusCode: 503, body: JSON.stringify({ ok: false, error: "la coda dell'ufficio non si legge" }) },
    { statusCode: 401, body: { ok: false, error: 'Non autorizzato' } },
    { statusCode: 404, body: '<!DOCTYPE html><html><title>404: NOT_FOUND</title>' },
    { statusCode: 200, body: 'non è JSON' },
    { statusCode: 200, body: { ok: false } },
    { error: { message: 'connect ECONNREFUSED' } },
    {},
  ];
  for (const g of guasti) {
    const statico = {};
    const r = await dal21(w, config({ SVEGLIA: 'vera' }), uscita, () => g, statico);
    assert.equal(r.errore, null, `il flusso non si ferma: ${JSON.stringify(g)}`);
    assert.deepEqual(r.messaggi, [uscita.messaggio], "l'avviso parte uguale");
    assert.ok(r.eseguiti.indexOf('Avvisa Nicola') < r.eseguiti.indexOf(SVEGLIA_CHIAMA), "l'avviso non aspetta il Pannello");
    assert.equal(r.eseguiti.at(-1), SVEGLIA_ESITO);
    assert.equal(statico.sveglia_ultima.ok, false);
    assert.ok(statico.sveglia_ultima.errore);
  }
  assert.match((await dal21(w, config({ SVEGLIA: 'vera' }), uscita, () => guasti[0])).fatti[SVEGLIA_ESITO][0].json.errore, /non si legge/);
  // Il nodo dell'esito non lancia nemmeno se la chiamata non ha girato o ha dato una voce vuota.
  assert.equal((await eseguiCodice(ESITO, { nodi: {} }))[0].json.ok, false);
  assert.equal((await eseguiCodice(ESITO, { nodi: { [SVEGLIA_CHIAMA]: [{}] } }))[0].json.ok, false);
});

test('i controlli fermano un 21 con il ramo della sveglia storto', () => {
  const storto = (cambia) => { const w = costruisci(finti); cambia(w); return controlla(w); };
  const nodo = (w, nome) => w.nodes.find((n) => n.name === nome);
  assert.deepEqual(controlla(costruisci(finti)), []);
  assert.ok(storto((w) => { nodo(w, 'Config').parameters.assignments.assignments.find((a) => a.name === 'SVEGLIA').value = 'prova'; }).some((p) => /SVEGLIA non nasce/.test(p)));
  assert.ok(storto((w) => { delete nodo(w, SVEGLIA_CHIAMA).onError; }).some((p) => /può fermare il flusso/.test(p)));
  assert.ok(storto((w) => { nodo(w, SVEGLIA_CHIAMA).parameters.options.response.response = { fullResponse: true }; }).some((p) => /può fermare il flusso/.test(p)));
  assert.ok(storto((w) => { nodo(w, SVEGLIA_CHIAMA).retryOnFail = true; }).some((p) => /ritenta/.test(p)));
  assert.ok(storto((w) => { nodo(w, SVEGLIA_CHIAMA).credentials.httpHeaderAuth.name = 'Altro'; }).some((p) => /credenziale del 28/.test(p)));
  assert.ok(storto((w) => { nodo(w, SVEGLIA_CHIAMA).parameters.url = 'https://altro.esempio/api/ufficio/sveglia'; }).some((p) => /porta della sveglia/.test(p)));
  assert.ok(controlla(costruisci({ ...finti, segreto: undefined })).some((p) => /credenziale/.test(p)));
  // Con --manda la credenziale arriva dal 28 su n8n.
  const dal28 = costruisci({ ...finti, segreto: undefined, elenco: [{ name: NOME_28, nodes: [{ type: 'n8n-nodes-base.webhook', credentials: { httpHeaderAuth: { id: 'id-del-28' } } }] }] });
  assert.equal(nodo(dal28, SVEGLIA_CHIAMA).credentials.httpHeaderAuth.id, 'id-del-28');
  assert.deepEqual(controlla(dal28), []);
});
