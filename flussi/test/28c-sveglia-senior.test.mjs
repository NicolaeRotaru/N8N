// Le prove del 28c · Sveglia dei senior: il corpo che parte verso la porta del Pannello, cosa si dice dopo (gli errori al
// 99 una volta sola, il ritorno su Telegram) e il flusso costruito (orologio, segreto, prova di serie). Nessuna rete:
// il flusso cammina su risposte finte (test/percorri-flusso.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eseguiCodice } from './esegui-codice.mjs';
import { percorri } from './percorri-flusso.mjs';
import { costruisci, controlla, NOME_28C, QUANDO_SVEGLIA, OROLOGIO, PREPARA, CHIAMATA, ESITO, FERMA, FALLITI, N8N_URL } from '../28c-sveglia-senior/costruisci.mjs';
import { CREDENZIALE_N8N } from '../98-salute-n8n/costruisci.mjs';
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
  assert.deepEqual(w.connections.Config.main[0].map((c) => c.node), [FALLITI]);
  assert.deepEqual(w.connections[FALLITI].main[0].map((c) => c.node), [PREPARA]);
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
  assert.equal(r.chiamate.length, 2, 'la lettura dei flussi in errore e la sveglia');
  assert.deepEqual([r.chiamate[0].nodo, r.chiamate[0].metodo], [FALLITI, 'GET']);
  const sveglia = r.chiamate.find((c) => c.nodo === CHIAMATA);
  assert.deepEqual(sveglia.corpo, { prova: true }, 'una lettura che non dà esecuzioni non aggiunge segnali');
  assert.equal(sveglia.url, `${PANNELLO_URL}/api/ufficio/sveglia`);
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
  assert.deepEqual(giroBuono.eseguiti, [FALLITI, PREPARA, CHIAMATA, ESITO, 'Guasto nuovo?', 'Da dire a Nicola?']);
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

// ---------- L'INGRESSO UNICO (11/12/2026): i flussi n8n in errore ----------
// ROSSE SUL CODICE VECCHIO: il 28c non leggeva le esecuzioni, e un flusso fermo in errore non lo sapeva nessun senior.

const ADESSO = '2026-12-11T09:00:00.000Z';
const esecuzione = (id, workflowId, ora, extra = {}) => ({ id, workflowId, status: 'error', mode: 'trigger', startedAt: ora, stoppedAt: ora, ...extra });
const corpoCon = async (lettura, Config = {}) => (await eseguiCodice(PREPARA_JS, { nodi: { Config: [{ json: { MODALITA: 'prova', SENIOR: '', ORE_FALLITI: 24, ESCLUDI_FLUSSI: 'wf28', ...Config } }], [FALLITI]: [{ json: lettura }] }, adesso: ADESSO }))[0].json.corpo;

test('flussi in errore: un segnale per operatore-automazioni, con la firma che cambia solo quando si rompe un flusso nuovo', async () => {
  const dati = { data: [
    esecuzione('901', 'wfB', '2026-12-11T08:30:00.000Z'),
    esecuzione('880', 'wfB', '2026-12-11T06:00:00.000Z'),
    esecuzione('870', 'wfA', '2026-12-10T20:00:00.000Z'),
    esecuzione('700', 'wfC', '2026-12-09T20:00:00.000Z'),
    esecuzione('905', 'wfD', '2026-12-11T08:40:00.000Z', { mode: 'manual' }),
    esecuzione('906', 'wf28', '2026-12-11T08:41:00.000Z'),
    esecuzione('907', 'wfE', '2026-12-11T08:42:00.000Z', { mode: 'retry' }),
  ] };
  const c = await corpoCon(risposta(200, dati));
  assert.equal(c.segnali.length, 1);
  const s = c.segnali[0];
  assert.equal(s.id, 'flusso-in-errore');
  assert.equal(s.colore, 'giallo');
  assert.equal(s.firma, 'wfA|wfB', 'fuori le prove e le riprese a mano, il 28 e gli errori oltre le 24 ore');
  assert.match(s.titolo, /^2 flussi n8n hanno esecuzioni finite in errore nelle ultime 24 ore$/);
  assert.match(s.cosa_fare, /flusso wfB: 2 in errore, l'ultima il 11\/12, 09:30 \(esecuzione 901\)/);
  assert.ok(s.cosa_fare.length <= 400 && s.firma.length <= 500);
  // Lo stesso errore letto di nuovo dà la stessa firma.
  assert.equal((await corpoCon(risposta(200, dati))).segnali[0].firma, s.firma);
  // Lo stesso flusso che fallisce di nuovo al giro dopo resta lo stesso guasto: stessa firma, nessuna sveglia in più
  // (collaudo dell'11/12: con l'id dell'esecuzione nella firma prendeva 3 sveglie gialle su 3 al giorno).
  const ripete = { data: [esecuzione('950', 'wfB', '2026-12-11T08:55:00.000Z'), ...dati.data] };
  const ancora = (await corpoCon(risposta(200, ripete))).segnali[0];
  assert.equal(ancora.firma, s.firma);
  assert.match(ancora.cosa_fare, /flusso wfB: 3 in errore, l'ultima il 11\/12, 09:55 \(esecuzione 950\)/, 'il conto e l\'ultima esecuzione restano nel testo');
  // Un flusso nuovo che si rompe cambia la firma.
  const altro = { data: [esecuzione('960', 'wfF', '2026-12-11T08:58:00.000Z'), ...dati.data] };
  assert.equal((await corpoCon(risposta(200, altro))).segnali[0].firma, 'wfA|wfB|wfF');
  // Una ripresa a mano da sola non fa segnale.
  assert.deepEqual(await corpoCon(risposta(200, { data: [esecuzione('970', 'wfG', '2026-12-11T08:50:00.000Z', { mode: 'retry' })] })), { prova: true });
});

test('flussi in errore: senza chiave, con una lettura storta o senza errori, nessun segnale e la sveglia gira come prima', async () => {
  for (const lettura of [
    risposta(401, { message: 'unauthorized' }),
    risposta(200, '<html>pagina</html>'),
    risposta(200, { data: 'non un elenco' }),
    risposta(200, { data: [] }),
    { error: { message: 'Credential not found' } },
    risposta(200, { data: [esecuzione('1', 'wf 28; rm', '2026-12-11T08:30:00.000Z'), esecuzione('x"y', 'wfA', '2026-12-11T08:30:00.000Z')] }),
  ]) {
    assert.deepEqual(await corpoCon(lettura), { prova: true }, JSON.stringify(lettura).slice(0, 80));
  }
  // Il passo della lettura non c'è (un flusso vecchio): il corpo resta quello di prima.
  assert.deepEqual(await corpoDa({ MODALITA: 'prova', SENIOR: '' }), { prova: true });
});

test('flussi in errore: il segnale arriva alla porta della sveglia nel giro intero del flusso', async () => {
  const w = costruisci({ ...finti, escludi: 'wf28', credenzialeN8n: { id: 'cred-n8n', name: CREDENZIALE_N8N.name } });
  assert.deepEqual(controlla(w), []);
  const f = w.nodes.find((n) => n.name === FALLITI);
  assert.deepEqual(f.credentials.httpHeaderAuth, { id: 'cred-n8n', name: CREDENZIALE_N8N.name });
  assert.equal(voci(w).ESCLUDI_FLUSSI, 'wf28');
  assert.equal(voci(w).N8N_URL, N8N_URL);
  const r = await percorri(w, {
    da: 'Config', uscite: { Config: [{ json: voci(w) }] }, adesso: ADESSO,
    rispondi: (c) => (c.nodo === FALLITI ? risposta(200, { data: [esecuzione('901', 'wfB', '2026-12-11T08:30:00.000Z')] }) : BUONA),
  });
  assert.equal(r.errore, null);
  assert.equal(r.chiamate[0].url, `${N8N_URL}/api/v1/executions?status=error&limit=100`);
  assert.deepEqual(r.chiamate[1].corpo.segnali.map((x) => [x.id, x.firma]), [['flusso-in-errore', 'wfB']]);
  // Senza la chiave vera porta il segnaposto del 98: il controllo lo lascia passare, come per il 98.
  assert.deepEqual(costruisci(finti).nodes.find((n) => n.name === FALLITI).credentials.httpHeaderAuth, CREDENZIALE_N8N);
  // Il controllo ferma una lettura che scrive o che usa un'altra chiave.
  const storto = costruisci(finti);
  storto.nodes.find((n) => n.name === FALLITI).parameters.method = 'POST';
  assert.ok(controlla(storto).some((x) => /non è una lettura/.test(x)));
  const altra = costruisci(finti);
  altra.nodes.find((n) => n.name === FALLITI).credentials.httpHeaderAuth = { id: 'x', name: NOME_SEGRETO_28 };
  assert.ok(controlla(altra).some((x) => /chiave di lettura/.test(x)));
});
