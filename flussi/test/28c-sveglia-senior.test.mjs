// Le prove del 28c · Sveglia dei senior: il corpo che parte verso la porta del Pannello, cosa si dice dopo (gli errori al
// 99 una volta sola, il ritorno su Telegram) e il flusso costruito (orologio, segreto, prova di serie). Nessuna rete:
// il flusso cammina su risposte finte (test/percorri-flusso.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eseguiCodice } from './esegui-codice.mjs';
import { percorri } from './percorri-flusso.mjs';
import { costruisci, controlla, NOME_28C, QUANDO_SVEGLIA, OROLOGIO, PREPARA, CHIAMATA, ESITO, FERMA } from '../28c-sveglia-senior/costruisci.mjs';
import { NOME_SEGRETO_28, PANNELLO_URL } from '../28-compito-ufficio/costruisci.mjs';
import { NOMI } from '../nomi.mjs';

const PREPARA_JS = readFileSync(new URL('../28c-sveglia-senior/codice/prepara-sveglia.js', import.meta.url), 'utf8');
const ESITO_JS = readFileSync(new URL('../28c-sveglia-senior/codice/esito-sveglia.js', import.meta.url), 'utf8');
const finti = { telegram: { id: 'tg', name: 'Telegram - Bot agenzia' }, chatId: '123', errorWorkflow: 'err99', segreto: 'cred28' };
const voci = (w) => Object.fromEntries(w.nodes.find((n) => n.name === 'Config').parameters.assignments.assignments.map((a) => [a.name, a.value]));
const corpoDa = async (Config) => (await eseguiCodice(PREPARA_JS, { nodi: { Config: [{ json: Config }] } }))[0].json.corpo;
const risposta = (statusCode, body) => ({ statusCode, body: typeof body === 'string' ? body : JSON.stringify(body) });
const esito = async (r, statico = {}) => (await eseguiCodice(ESITO_JS, { nodi: { [CHIAMATA]: [{ json: r }] }, statico }))[0].json;
// Un giro intero del flusso, dal Config in poi, con la risposta finta della porta.
const giro = (w, r, statico, Config = voci(w)) => percorri(w, { da: 'Config', uscite: { Config: [{ json: Config }] }, rispondi: () => r, statico });
const BUONA = risposta(200, { ok: true, prova: true, scelti: [{ senior: 'operations', chiave: 's:ordini-fermi:ab12', colore: 'rosso', motivo: 'ordini fermi' }],
  scartati: [{ chiave: 's:payout-fermo:cd34', senior: 'finanza', motivo: 'fuori dal gruppo di prova' }, { chiave: 't:t-aaaaaa', motivo: 'fuori dal gruppo di prova' }, { chiave: 't:t-bbbbbb', motivo: 'tetto del giorno' }],
  conti: { ultime_24_ore: 1, rossi_24_ore: 0, ultima_ora: 0 }, avvisi: [] });

test('il flusso: orologio ai minuti 7, 22, 37 e 52 di Roma, avvio a mano, nasce spento e in prova', () => {
  const w = costruisci(finti);
  assert.equal(w.name, NOME_28C);
  assert.equal(NOMI.svegliaSenior, '28c · Sveglia dei senior');
  assert.deepEqual(controlla(w), []);
  assert.notEqual(w.active, true, 'nasce spento');
  const orologio = w.nodes.find((n) => n.name === OROLOGIO);
  assert.equal(orologio.type, 'n8n-nodes-base.scheduleTrigger');
  assert.deepEqual(orologio.parameters.rule.interval, [{ field: 'cronExpression', expression: QUANDO_SVEGLIA }]);
  // Le cinque parti del cron: minuti, ore, giorno, mese, giorno della settimana. Solo i minuti sono fissati.
  const [minuti, ...resto] = QUANDO_SVEGLIA.split(' ');
  assert.deepEqual(minuti.split(',').map(Number), [7, 22, 37, 52]);
  assert.deepEqual(resto, ['*', '*', '*', '*']);
  assert.equal(w.settings.timezone, 'Europe/Rome');
  assert.equal(w.settings.errorWorkflow, 'err99', 'gli errori vanno al 99');
  assert.equal(w.connections[OROLOGIO].main[0][0].node, 'Config');
  assert.equal(w.connections['Avvia a mano'].main[0][0].node, 'Config');
  assert.equal(w.nodes.find((n) => n.name === 'Avvia a mano').type, 'n8n-nodes-base.manualTrigger');
  const v = voci(w);
  assert.equal(v.MODALITA, 'prova');
  assert.equal(v.PANNELLO_URL, PANNELLO_URL);
  assert.equal(v.SENIOR, '', 'vuoto = il gruppo di prova del Pannello');
  assert.equal(voci(costruisci({ ...finti, vero: true })).MODALITA, 'vero');
});

test('la chiamata: POST alla porta della sveglia, col segreto del 28, senza ritentare, e il guasto passa al passo dopo', () => {
  const w = costruisci(finti);
  const n = w.nodes.find((x) => x.name === CHIAMATA);
  assert.equal(n.parameters.method, 'POST');
  assert.equal(n.parameters.url, "={{ $('Config').first().json.PANNELLO_URL }}/api/ufficio/sveglia");
  assert.deepEqual(n.credentials.httpHeaderAuth, { id: 'cred28', name: NOME_SEGRETO_28 });
  assert.equal(n.parameters.genericAuthType, 'httpHeaderAuth');
  assert.deepEqual(n.parameters.options.response.response, { fullResponse: true, neverError: true });
  assert.equal(n.onError, 'continueRegularOutput');
  assert.notEqual(n.retryOnFail, true);
  assert.deepEqual(w.connections.Config.main[0].map((c) => c.node), [PREPARA]);
  assert.deepEqual(w.connections[PREPARA].main[0].map((c) => c.node), [CHIAMATA]);
  assert.deepEqual(w.connections[CHIAMATA].main[0].map((c) => c.node), [ESITO]);
});

test('il corpo: prova finché MODALITA non è «vero»; un valore vuoto o storto resta prova', async () => {
  for (const MODALITA of ['prova', '', '  ', undefined, null, 'verissimo', 'falso', 'vera', 'si', 1]) {
    assert.equal((await corpoDa({ MODALITA, SENIOR: '' })).prova, true, `MODALITA ${JSON.stringify(MODALITA)}`);
  }
  for (const MODALITA of ['vero', ' Vero ', 'VERO']) assert.equal((await corpoDa({ MODALITA, SENIOR: '' })).prova, false, MODALITA);
  // Il Config di serie, nel flusso costruito: parte una prova, senza «senior».
  const r = await giro(costruisci(finti), BUONA, {});
  assert.equal(r.chiamate.length, 1);
  assert.deepEqual(r.chiamate[0].corpo, { prova: true });
  assert.equal(r.chiamate[0].url, `${PANNELLO_URL}/api/ufficio/sveglia`);
});

test('il corpo: SENIOR vuoto non manda niente; «tutti» da solo vale tutti; altrimenti un elenco di nomi', async () => {
  for (const SENIOR of ['', '  ', undefined, null, ',', ' , ,']) assert.equal('senior' in (await corpoDa({ MODALITA: 'prova', SENIOR })), false, JSON.stringify(SENIOR));
  for (const SENIOR of ['tutti', ' Tutti ', 'TUTTI']) assert.equal((await corpoDa({ MODALITA: 'prova', SENIOR })).senior, 'tutti');
  assert.deepEqual((await corpoDa({ MODALITA: 'vero', SENIOR: 'operations, Finanza ,operations,' })), { prova: false, senior: ['operations', 'finanza'] });
  // «tutti» insieme a un nome non sveglia tutti di nascosto: va come nome, e il Pannello risponde 400.
  assert.deepEqual((await corpoDa({ MODALITA: 'prova', SENIOR: 'tutti, finanza' })).senior, ['tutti', 'finanza']);
});

test('la porta risponde bene: riassume scelti e scartati, niente al 99 e niente a Nicola', async () => {
  const r = await esito(BUONA);
  assert.equal(r.al_99, false);
  assert.equal(r.manda, false);
  assert.equal(r.esito, 'prova');
  assert.equal(r.scelti, 1);
  assert.equal(r.scartati, 3);
  assert.match(r.riassunto, /In prova sveglierebbe: operations \(rosso: ordini fermi\)/);
  assert.match(r.riassunto, /Scartati 3: 2 fuori dal gruppo di prova, 1 tetto del giorno/);
  const vero = await esito(risposta(200, { ok: true, prova: false, scelti: [{ senior: 'operations', colore: 'rosso', motivo: 'ordini fermi' }], scartati: [], id: 'abc', via: 'ad' }));
  assert.equal(vero.esito, 'svegliati');
  assert.match(vero.riassunto, /^Svegliati: operations/);
  assert.equal(vero.id, 'abc');
  const niente = await esito(risposta(200, { ok: true, prova: false, niente: true, scelti: [], scartati: [] }));
  assert.equal(niente.esito, 'niente');
  assert.equal(niente.riassunto, 'Nessuno da svegliare.');
  const giroBuono = await giro(costruisci(finti), BUONA, {});
  assert.equal(giroBuono.errore, null);
  assert.deepEqual(giroBuono.messaggi, []);
  assert.deepEqual(giroBuono.eseguiti, [PREPARA, CHIAMATA, ESITO, 'Guasto nuovo?', 'Da dire a Nicola?']);
});

test('gli errori veri vanno al 99: 5xx, 4xx, nessuna risposta, una pagina, un corpo che non si legge, un 200 senza ok', async () => {
  const casi = [
    [risposta(503, { ok: false, error: "la coda dell'ufficio non si legge" }), /la coda dell'ufficio non si legge/],
    [risposta(401, { ok: false, error: 'Non autorizzato' }), /Non autorizzato/],
    [risposta(400, { ok: false, error: 'senior sconosciuto: finanz' }), /senior sconosciuto: finanz/],
    [risposta(404, '<!DOCTYPE html><html><head><title>404: NOT_FOUND</title>'), /risposto 404 con una pagina/],
    [risposta(200, 'non è JSON'), /risposta che non si legge: non è JSON/],
    [risposta(200, { scelti: [] }), /risposto 200/],
    [risposta(200, { ok: 'true' }), /risposto 200/],
    [{ error: { message: 'getaddrinfo ENOTFOUND ad-mycity.vercel.app' } }, /ENOTFOUND/],
    [{ statusCode: 502 }, /risposto 502/],
  ];
  for (const [r, motivo] of casi) {
    const e = await esito(r, {});
    assert.equal(e.al_99, true, JSON.stringify(r));
    assert.match(e.messaggio, motivo);
    assert.doesNotMatch(e.messaggio, /DOCTYPE|<html/);
    const g = await giro(costruisci(finti), r, {});
    assert.match(String(g.errore), motivo, 'il giro si ferma col motivo: così arriva al 99');
    assert.equal(g.eseguiti.at(-1), FERMA);
  }
});

test('lo stesso guasto si dice una volta sola, finché non torna a funzionare; quando torna, Nicola lo sa su Telegram', async () => {
  const w = costruisci(finti);
  const statico = {};
  const rotta = risposta(503, { ok: false, error: "la coda dell'ufficio non si legge" });
  assert.match(String((await giro(w, rotta, statico)).errore), /non si legge/);
  const secondo = await giro(w, rotta, statico);
  assert.equal(secondo.errore, null, 'lo stesso guasto non torna al 99');
  assert.deepEqual(secondo.messaggi, []);
  assert.equal((await esito(rotta, statico)).esito, 'guasto già detto');
  const altro = await giro(w, risposta(401, { ok: false, error: 'Non autorizzato' }), statico);
  assert.match(String(altro.errore), /Non autorizzato/, 'un guasto diverso si dice');
  const torna = await giro(w, BUONA, statico);
  assert.equal(torna.errore, null);
  assert.equal(torna.messaggi.length, 1);
  assert.match(torna.messaggi[0], /funziona di nuovo/);
  assert.match(torna.messaggi[0], /operations/);
  assert.deepEqual((await giro(w, BUONA, statico)).messaggi, [], 'dopo il ritorno, zitto');
  assert.match(String((await giro(w, rotta, statico)).errore), /non si legge/, 'un guasto dopo il ritorno si dice di nuovo');
});

// m1 del ricollaudo del 10/12/2026. Le 96 risposte VERE della porta in 24 ore col 28 spento e la sveglia in vero (prese
// dalla rotta del Pannello con database e n8n finti, prova «RICOLLAUDO D2 seq»): dalle 08:07 rifiutata o ferma dal blocco
// di un'ora (502, stesse parole), dalle 22:07 alle 06:52 «niente» (200: di notte il giallo tace), dalle 07:07 di nuovo 502.
const ROTTO_24_ORE = JSON.parse(readFileSync(new URL('./fixture/sveglia-28-rifiuta-24-ore.json', import.meta.url), 'utf8'));
const NIENTE_CORPO = () => ({ ok: true, niente: true, prova: false, scelti: [], scartati: [{ chiave: 't:t-5e02d8', senior: 'customer-success', motivo: 'silenzio di notte: passa solo il rosso' }], conti: { ultime_24_ore: 0, rossi_24_ore: 0, ultima_ora: 0 }, avvisi: [] });
const NIENTE = risposta(200, NIENTE_CORPO());
const PRESA = (extra) => risposta(200, { ok: true, prova: false, scelti: [{ senior: 'operations', chiave: 's:ordini-fermi:ab12', colore: 'rosso', motivo: 'ordini fermi' }], scartati: [], conti: { ultime_24_ore: 1, rossi_24_ore: 1, ultima_ora: 1 }, avvisi: [], ...extra });
const RIFIUTO = risposta(502, { ok: false, error: 'la sveglia non è partita: n8n ha risposto 404: flusso spento', prova: false, scelti: [], scartati: [], niente: true, riprovo_dopo: '2026-12-10T08:00:00.000Z' });

test('m1 · col 28 che rifiuta per 24 ore (risposte vere della porta): 1 avviso al 99 e nessun falso «funziona di nuovo»', async () => {
  assert.equal(ROTTO_24_ORE.length, 96, '24 ore, 4 giri all\'ora');
  // Il conto atteso si fa sul dato grezzo, non col codice che si controlla: 60 risposte 502, 36 risposte 200 «niente».
  assert.equal(ROTTO_24_ORE.filter((r) => r.statusCode === 502).length, 60);
  assert.ok(ROTTO_24_ORE.filter((r) => r.statusCode === 200).every((r) => r.body.ok === true && r.body.niente === true && r.body.prova === false && !r.body.id && !r.body.via));
  const w = costruisci({ ...finti, vero: true });
  const statico = {};
  const al99 = [];
  const telegram = [];
  for (const [i, r] of ROTTO_24_ORE.entries()) {
    const g = await giro(w, r, statico);
    if (g.errore) al99.push(i);
    telegram.push(...g.messaggi.map((m) => [i, m]));
  }
  assert.deepEqual(al99, [0], 'il guasto si dice una volta sola, alle 08:07: non di nuovo alle 07:07 del giorno dopo');
  assert.deepEqual(telegram, [], 'nessun «funziona di nuovo»: alle 22:07 il 28 era ancora spento');
  assert.equal((await esito(ROTTO_24_ORE[60], statico)).guasto_ricordato, true, 'di notte il guasto resta ricordato');
});

test('m1 · dopo un guasto vero: un 200 «niente» non chiude il guasto né manda niente; una sveglia presa (via «ad») o una prova riuscita sì', async () => {
  const w = costruisci({ ...finti, vero: true });
  // Una sveglia presa da n8n (via «ad», con l'id della riga): «funziona di nuovo», una volta.
  let statico = {};
  assert.match(String((await giro(w, RIFIUTO, statico)).errore), /flusso spento/);
  for (let k = 0; k < 3; k++) {
    const g = await giro(w, NIENTE, statico);
    assert.equal(g.errore, null);
    assert.deepEqual(g.messaggi, [], 'un «niente» non dice che la sveglia funziona');
  }
  assert.equal((await giro(w, RIFIUTO, statico)).errore, null, 'lo stesso guasto dopo un «niente» non torna al 99');
  const torna = await giro(w, PRESA({ via: 'ad', id: 'lav-1' }), statico);
  assert.equal(torna.messaggi.length, 1);
  assert.match(torna.messaggi[0], /funziona di nuovo/);
  assert.match(torna.messaggi[0], /Svegliati: operations/);
  assert.deepEqual((await giro(w, PRESA({ via: 'ad', id: 'lav-2' }), statico)).messaggi, [], 'dopo il ritorno, zitto');
  assert.match(String((await giro(w, RIFIUTO, statico)).errore), /flusso spento/, 'un guasto dopo il ritorno si dice di nuovo');
  // Ognuna delle due prove da sola chiude il guasto: via «ad» (anche senza id); una prova riuscita.
  for (const [perche, r] of [['via ad', PRESA({ via: 'ad' })], ['prova riuscita', risposta(200, { ok: true, prova: true, scelti: [], scartati: [] })]]) {
    statico = {};
    await giro(w, RIFIUTO, statico);
    const g = await giro(w, r, statico);
    assert.equal(g.messaggi.length, 1, perche);
    assert.match(g.messaggi[0], /funziona di nuovo/, perche);
  }
  // Un 200 che non prova niente: senza prova scritta, senza via «ad». Non chiude, non manda. Anche un id scritto con via
  // «incerto»: la riga c'è, ma n8n non ha detto di averla presa (m6 e m-D del terzo collaudo).
  for (const r of [risposta(200, { ok: true, niente: true }), risposta(200, { ok: true, prova: false }), PRESA({ via: 'incerto', id: 'lav-3' }), PRESA({ id: 'lav-4' }), PRESA({ via: 'coda' })]) {
    statico = {};
    await giro(w, RIFIUTO, statico);
    const g = await giro(w, r, statico);
    assert.deepEqual(g.messaggi, [], JSON.stringify(r.body).slice(0, 80));
    assert.equal((await giro(w, RIFIUTO, statico)).errore, null, `guasto ancora ricordato dopo ${JSON.stringify(r.body).slice(0, 60)}`);
  }
  // Senza un guasto prima, un «niente» resta zitto come sempre.
  assert.deepEqual((await giro(w, NIENTE, {})).messaggi, []);
});

// G2 del terzo collaudo (lente B). Le risposte VERE della porta sul banco della lente B: il 21 manda un rosso «ordini
// fermi» ogni 15 minuti, il 28 rifiuta, e il 28c (che chiama senza segnali) riceve 200 «niente». Due giornate:
//   · notte: il 28 si spegne alle 22:30; 40 giri del 28c dalle 22:37; i primi 34 sono 200 «niente», poi 502 dalle 07:07;
//   · giorno: il 28 risponde 404 dalle 08:00; 96 giri dalle 08:07, tutti 200 «niente».
// Il Pannello aggiungerà guasto_aperto { da, motivo } (l'ultima sveglia vera non è partita e dopo nessuna è partita):
// qui lo si aggiunge come lo manderà, da quando il primo rosso è stato rifiutato.
const fixture = (f) => JSON.parse(readFileSync(new URL(`./fixture/${f}`, import.meta.url), 'utf8'));
const NOTTE = fixture('sveglia-21-rossi-28-spento-notte.json');
const GIORNO_404 = fixture('sveglia-21-rossi-28-404-24-ore.json');
const MOTIVO_404 = 'n8n ha risposto 404: flusso spento';
const conAperto = (seq, da, { anche502 = true } = {}) => seq.map((r) => (r.statusCode !== 200 && !anche502 ? r
  : { ...r, body: { ...r.body, guasto_aperto: { da, motivo: MOTIVO_404 } } }));
const cammina = async (seq) => {
  const w = costruisci({ ...finti, vero: true });
  const statico = {};
  const al99 = [];
  const telegram = [];
  for (const [i, r] of seq.entries()) {
    const g = await giro(w, r, statico);
    if (g.errore) al99.push(i);
    telegram.push(...g.messaggi);
  }
  return { al99, telegram, statico };
};

test('G2 · i rossi del 21 rifiutati dal 28: il guasto aperto va al 99 al primo giro, anche di notte, e una volta sola', async () => {
  // Il dato grezzo, contato a parte: di notte 34 risposte 200 «niente» prima del primo 502; di giorno 96 su 96.
  assert.equal(NOTTE.length, 40);
  assert.equal(NOTTE.findIndex((r) => r.statusCode !== 200), 34);
  assert.ok(NOTTE.slice(0, 34).every((r) => r.body.ok === true && r.body.niente === true && r.body.guasto_aperto === undefined));
  assert.equal(GIORNO_404.length, 96);
  assert.ok(GIORNO_404.every((r) => r.statusCode === 200 && r.body.niente === true && r.body.guasto_aperto === undefined));
  // Senza il campo del Pannello il 28c non può vederlo: il primo avviso arriva alle 07:07 (giro 34), di giorno mai.
  assert.deepEqual((await cammina(NOTTE)).al99, [34], 'il limite di oggi, senza il campo');
  assert.deepEqual((await cammina(GIORNO_404)).al99, []);
  // Col campo: al 99 al giro 0 (22:37, il primo dopo il rifiuto delle 22:30), e poi mai più; nessun «funziona di nuovo».
  for (const [nome, seq] of [['notte', conAperto(NOTTE, '2026-12-10T21:30:00.000Z')], ['notte, 502 senza il campo', conAperto(NOTTE, '2026-12-10T21:30:00.000Z', { anche502: false })], ['giorno 404', conAperto(GIORNO_404, '2026-12-10T07:00:00.000Z')]]) {
    const r = await cammina(seq);
    assert.deepEqual(r.al99, [0], `${nome}: al 99 al primo giro, e non uno ogni giro`);
    assert.deepEqual(r.telegram, [], `${nome}: nessun «funziona di nuovo» mentre il guasto è aperto`);
    assert.ok(r.statico.sveglia_guasto, `${nome}: il guasto resta ricordato`);
  }
});

test('G2 · guasto_aperto: un 200 col campo è un guasto; finché il campo resta non si scrive «funziona di nuovo»', async () => {
  const w = costruisci({ ...finti, vero: true });
  const aperto = { da: '2026-12-10T21:30:00.000Z', motivo: MOTIVO_404 };
  const statico = {};
  const primo = await esito(risposta(200, { ...NIENTE_CORPO(), guasto_aperto: aperto }), statico);
  assert.equal(primo.al_99, true);
  assert.equal(primo.aperto, true);
  assert.match(primo.messaggio, /la sveglia non è partita: n8n ha risposto 404: flusso spento/);
  assert.match(primo.messaggio, /dalle 10\/12, 22:30/, "l'ora di Piacenza da cui il guasto è aperto");
  assert.match(primo.messaggio, /anche i rossi della sentinella non arrivano ai senior/);
  assert.equal((await esito(risposta(200, { ...NIENTE_CORPO(), guasto_aperto: aperto }), statico)).al_99, false, 'una volta sola');
  assert.equal((await giro(w, RIFIUTO, statico)).errore, null, 'il 502 della porta per lo stesso rifiuto è lo stesso guasto');
  // Il campo vince anche su via «ad» e sulla prova: finché c'è, il guasto non si chiude.
  for (const r of [PRESA({ via: 'ad', id: 'x', guasto_aperto: aperto }), risposta(200, { ok: true, prova: true, scelti: [], scartati: [], guasto_aperto: aperto })]) {
    const g = await giro(w, r, statico);
    assert.equal(g.errore, null);
    assert.deepEqual(g.messaggi, []);
  }
  assert.deepEqual((await giro(w, NIENTE, statico)).messaggi, [], 'campo sparito ma un «niente» non dimostra niente');
  const torna = await giro(w, PRESA({ via: 'ad', id: 'lav-9' }), statico);
  assert.equal(torna.messaggi.length, 1);
  assert.match(torna.messaggi[0], /funziona di nuovo/);
  // Un campo senza motivo (o solo «true») è un guasto lo stesso; false o null no.
  for (const ga of [true, {}, { da: 'non è una data' }]) {
    const e = await esito(risposta(200, { ...NIENTE_CORPO(), guasto_aperto: ga }), {});
    assert.equal(e.al_99, true, JSON.stringify(ga));
    assert.match(e.messaggio, /la sveglia non è partita: n8n non ha preso l'ultima sveglia/);
  }
  for (const ga of [false, null]) assert.equal((await esito(risposta(200, { ...NIENTE_CORPO(), guasto_aperto: ga }), {})).al_99, false, JSON.stringify(ga));
});

test('il timeout di Vercel, col codice della richiesta diverso a ogni giro, va al 99 una volta sola', async () => {
  const statico = {};
  const vercel = (id) => risposta(504, `An error occurred with your deployment\n\nFUNCTION_INVOCATION_TIMEOUT\n\n${id}`);
  const primo = await esito(vercel('fra1::abcde-1702000000000-9f8e7d6c5b4a'), statico);
  assert.equal(primo.al_99, true);
  assert.match(primo.messaggio, /FUNCTION_INVOCATION_TIMEOUT/);
  assert.equal((await esito(vercel('fra1::wxyzq-1702000900000-1a2b3c4d5e6f'), statico)).al_99, false);
  assert.equal((await esito(risposta(503, `An error occurred with your deployment\n\nFUNCTION_INVOCATION_TIMEOUT\n\nx`), statico)).al_99, true, 'un codice HTTP diverso è un guasto diverso');
});

test('i controlli fermano un 28c storto', () => {
  const storto = (cambia) => { const w = costruisci(finti); cambia(w); return controlla(w); };
  const nodo = (w, nome) => w.nodes.find((n) => n.name === nome);
  assert.ok(storto((w) => { nodo(w, CHIAMATA).parameters.authentication = 'none'; }).some((p) => /non porta il segreto/.test(p)));
  assert.ok(storto((w) => { nodo(w, CHIAMATA).retryOnFail = true; }).some((p) => /ritenta/.test(p)));
  assert.ok(storto((w) => { delete nodo(w, CHIAMATA).onError; }).some((p) => /codice e il corpo/.test(p)));
  assert.ok(storto((w) => { nodo(w, CHIAMATA).parameters.url = "={{ $('Config').first().json.PANNELLO_URL }}/api/ufficio/turno"; }).some((p) => /porta della sveglia/.test(p)));
  assert.ok(storto((w) => { nodo(w, OROLOGIO).parameters.rule.interval[0].expression = '*/15 * * * *'; }).some((p) => /minuti 7, 22, 37 e 52/.test(p)));
  assert.ok(storto((w) => { w.settings.timezone = 'UTC'; }).some((p) => /Piacenza/.test(p)));
  assert.ok(storto((w) => { nodo(w, PREPARA).parameters.jsCode = nodo(w, PREPARA).parameters.jsCode.replace("!== 'vero'", "=== 'prova'"); }).some((p) => /senza MODALITA «vero»/.test(p)));
  assert.ok(storto((w) => { w.connections[ESITO] = { main: [[{ node: FERMA, type: 'main', index: 0 }]] }; }).some((p) => /guasto nuovo/.test(p)));
  assert.ok(storto((w) => { w.connections['Guasto nuovo?'].main.reverse(); }).some((p) => /guasto nuovo/.test(p)));
  assert.ok(storto((w) => { nodo(w, 'Config').parameters.assignments.assignments.find((a) => a.name === 'PANNELLO_URL').value = 'https://altro.esempio/x'; }).some((p) => /PANNELLO_URL/.test(p)));
  assert.ok(storto((w) => { w.active = true; }).some((p) => /nasce acceso/.test(p)));
  assert.ok(controlla(costruisci({ ...finti, segreto: undefined })).some((p) => /credenziale/.test(p)));
});
