// Le prove del 28b · Turno dei senior: cosa dice a Nicola dopo il turno e dopo il controllo della coda, e il flusso
// costruito (orologi, segreto, prova/vero). Nessuna rete.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eseguiCodice } from './esegui-codice.mjs';
import { costruisci, controlla, NOME_28B, OGNI_MINUTI_ORFANI, QUANDO_TURNO, QUANTI_DI_SERIE } from '../28b-turno-senior/costruisci.mjs';
import { NOME_SEGRETO_28, PANNELLO_URL } from '../28-compito-ufficio/costruisci.mjs';
import { NOMI } from '../nomi.mjs';

const TURNO = readFileSync(new URL('../28b-turno-senior/codice/esito-turno.js', import.meta.url), 'utf8');
const ORFANI = readFileSync(new URL('../28b-turno-senior/codice/esito-orfani.js', import.meta.url), 'utf8');
const cfg = (MODALITA = 'vero') => [{ json: { MODALITA } }];
const risposta = (statusCode, body) => [{ json: { statusCode, body: typeof body === 'string' ? body : JSON.stringify(body) } }];
const turno = async (r, MODALITA) => (await eseguiCodice(TURNO, { nodi: { Config: cfg(MODALITA), 'Turno: chiama il Pannello': r } }))[0].json;
const orfani = async (r, statico = {}, MODALITA) => (await eseguiCodice(ORFANI, { nodi: { Config: cfg(MODALITA), 'Orfani: chiama il Pannello': r }, statico }))[0].json;

test('turno partito: in vero lo dice a Nicola, con quanti senior e dove guardare', async () => {
  const r = await turno(risposta(200, { ok: true, via: 'ad', id: 'abc', quanti: 4 }));
  assert.equal(r.manda, true);
  assert.equal(r.esito, 'partito');
  assert.match(r.messaggio, /4 senior/);
  assert.match(r.messaggio, /Lavori trovati/);
});

test('turno in prova, o già dato: nessun messaggio', async () => {
  for (const MODALITA of ['prova', '', '  ', 'verissimo', 'falso']) {
    assert.equal((await turno(risposta(200, { ok: true, via: 'ad', id: 'abc', quanti: 4 }), MODALITA)).manda, false, `MODALITA ${JSON.stringify(MODALITA)}`);
  }
  assert.equal((await turno(risposta(200, { ok: true, via: 'ad', id: 'abc', quanti: 4 }), ' Vero ')).manda, true);
  const p = await turno(risposta(200, { ok: true, prova: true, richiesta: '[ufficio] …', strada: 'ad' }), 'prova');
  assert.equal(p.esito, 'prova');
  assert.equal(p.manda, false);
  const g = await turno(risposta(200, { ok: true, gia: true, id: 'abc' }));
  assert.equal(g.esito, 'gia');
  assert.equal(g.manda, false);
});

test('turno incerto: lo dice, e dice che il giro degli orfani lo chiuderà se non arriva la risposta', async () => {
  const r = await turno(risposta(200, { ok: true, via: 'incerto', id: 'abc', motivo: 'n8n non ha risposto in tempo <10s>' }));
  assert.equal(r.esito, 'incerto');
  assert.match(r.messaggio, /giro degli orfani/);
  assert.match(r.messaggio, /&lt;10s&gt;/, 'il testo che arriva dalla rete non rompe il messaggio HTML');
});

test('turno non partito: l\'errore ferma il flusso, così arriva al 99 col motivo del Pannello', async () => {
  await assert.rejects(turno(risposta(503, { ok: false, error: 'il turno non parte: manca N8N_COMPITI_SEGRETO su Vercel' })), /manca N8N_COMPITI_SEGRETO/);
  await assert.rejects(turno(risposta(401, { ok: false, error: 'Non autorizzato' })), /Non autorizzato/);
  await assert.rejects(turno(risposta(200, { ok: false })), /non è partito/);
  await assert.rejects(turno(risposta(404, '<html>404</html>')), /404/);
  // La pagina del 404 di Vercel non finisce nell'avviso: si dice cosa è successo (secondo collaudo del 10/12).
  await assert.rejects(turno(risposta(404, '<!DOCTYPE html><html><head><title>404: NOT_FOUND</title>')), (e) => /risposto 404 con una pagina/.test(e.message) && !/DOCTYPE|<html/.test(e.message));
  await assert.rejects(turno([{ json: { error: { message: 'getaddrinfo ENOTFOUND' } } }]), /ENOTFOUND/);
});

test('orfani senza novità: nessun messaggio; con un compito chiuso: lo dice, con chi e da quanto', async () => {
  const quieto = await orfani(risposta(200, { ok: true, aperti: 2, chiusi: [] }));
  assert.equal(quieto.manda, false);
  assert.equal(quieto.esito, 'niente');
  const chiuso = await orfani(risposta(200, { ok: true, aperti: 3, chiusi: [{ id: 'x', chi: 'seo', minuti: 240 }] }));
  assert.equal(chiuso.manda, true);
  assert.equal(chiuso.chiusi, 1);
  assert.match(chiuso.messaggio, /un compito era rimasto/);
  assert.match(chiuso.messaggio, /seo, fermo da 4 ore/);
  assert.match(chiuso.messaggio, /ridallo dall'ufficio/);
});

test('orfani guasti: lo dice una volta, poi tace finché resta uguale, e dice quando riparte', async () => {
  const statico = {};
  const primo = await orfani(risposta(503, { ok: false, error: "la coda dell'ufficio non si legge" }), statico);
  assert.equal(primo.manda, true);
  assert.equal(primo.esito, 'guasto');
  assert.match(primo.messaggio, /non riesce/);
  assert.equal((await orfani(risposta(503, { ok: false, error: "la coda dell'ufficio non si legge" }), statico)).manda, false);
  const altro = await orfani(risposta(401, { ok: false, error: 'Non autorizzato' }), statico);
  assert.equal(altro.manda, true, 'un guasto diverso si dice');
  const torna = await orfani(risposta(200, { ok: true, aperti: 0, chiusi: [] }), statico);
  assert.equal(torna.manda, true);
  assert.match(torna.messaggio, /funziona di nuovo/);
  assert.equal((await orfani(risposta(200, { ok: true, aperti: 0, chiusi: [] }), statico)).manda, false);
});

test('orfani: ne chiude qualcuno ma non tutti: dice i chiusi e il guasto', async () => {
  const r = await orfani(risposta(200, { ok: false, aperti: 3, chiusi: [{ id: 'a', chi: 'AD', minuti: 75 }], error: '1 compiti orfani non si sono potuti chiudere' }));
  assert.equal(r.manda, true);
  assert.match(r.messaggio, /AD, fermo da 75 minuti/);
  assert.match(r.messaggio, /non si sono potuti chiudere/);
});

test('orfani in prova: ricorda ma non manda', async () => {
  const statico = {};
  const r = await orfani(risposta(200, { ok: true, prova: true, aperti: 1, orfani: [{ id: 'a', chi: 'AD', minuti: 90 }] }), statico, 'prova');
  assert.equal(r.manda, false);
  assert.equal(r.orfani_in_prova, 1);
  const g = await orfani(risposta(503, { ok: false, error: 'x' }), statico, 'prova');
  assert.equal(g.manda, false);
  assert.equal(statico.orfani_guasto, 'x');
  // Solo «vero» scrive a Nicola: una MODALITA vuota o storta resta in prova anche qui (collaudo del 10/12).
  const chiuso = risposta(200, { ok: true, aperti: 1, chiusi: [{ id: 'a', chi: 'AD', minuti: 90 }] });
  for (const MODALITA of ['', '  ', 'verissimo', 'falso']) assert.equal((await orfani(chiuso, {}, MODALITA)).manda, false, `MODALITA ${JSON.stringify(MODALITA)}`);
  assert.equal((await orfani(chiuso, {}, ' VERO ')).manda, true);
});

test('orfani: lo stesso guasto con numeri diversi a ogni giro si dice una volta sola (collaudo del 10/12)', async () => {
  const statico = {};
  const guasto = (n) => risposta(200, { ok: false, aperti: n + 1, chiusi: [], error: `${n} compiti orfani non si sono potuti chiudere: riprovo al prossimo giro` });
  assert.equal((await orfani(guasto(2), statico)).manda, true);
  assert.equal((await orfani(guasto(3), statico)).manda, false, 'da 2 a 3 compiti è lo stesso guasto');
  assert.equal((await orfani(guasto(12), statico)).manda, false);
  const diverso = await orfani(risposta(503, { ok: false, error: "la coda dell'ufficio non si legge" }), statico);
  assert.equal(diverso.manda, true, 'un guasto diverso si dice');
});

test('orfani: il timeout di Vercel, col suo codice di richiesta diverso a ogni giro, si dice una volta sola', async () => {
  const statico = {};
  const vercel = (id) => risposta(504, `An error occurred with your deployment\n\nFUNCTION_INVOCATION_TIMEOUT\n\n${id}`);
  const primo = await orfani(vercel('fra1::abcde-1702000000000-9f8e7d6c5b4a'), statico);
  assert.equal(primo.manda, true);
  assert.match(primo.messaggio, /FUNCTION_INVOCATION_TIMEOUT/);
  assert.equal((await orfani(vercel('fra1::wxyzq-1702000900000-1a2b3c4d5e6f'), statico)).manda, false, 'un codice di richiesta nuovo non è un guasto nuovo');
  assert.equal((await orfani(vercel('cdg1::iad1::kkkkk-1702001800000-ffffffffffff'), statico)).manda, false);
  // Lo stesso per un id di compito che cambia nel testo dell'errore.
  const st = {};
  const conId = (id) => risposta(200, { ok: false, aperti: 3, chiusi: [], error: `il compito ${id} non si è potuto chiudere` });
  assert.equal((await orfani(conId('1b2c3d4e-0000-4a4a-8b8b-123456789abc'), st)).manda, true);
  assert.equal((await orfani(conId('9f9f9f9f-1111-4c4c-9d9d-cba987654321'), st)).manda, false);
});

test('orfani: un 200 senza ok:true non conta come giro riuscito', async () => {
  for (const corpo of [{}, { aperti: 2 }, { ok: 'true' }, { ok: 1 }]) {
    const r = await orfani(risposta(200, corpo));
    assert.equal(r.esito, 'guasto', JSON.stringify(corpo));
  }
});

test("orfani: un giro che ne chiude alcuni e ne manca uno dice i chiusi e il guasto; senza chiusi è un guasto lo stesso", async () => {
  const parziale = await orfani(risposta(200, { ok: false, aperti: 2, chiusi: [{ id: 'a', chi: 'AD', minuti: 70 }], error: '1 compiti orfani non si sono potuti chiudere' }));
  assert.equal(parziale.esito, 'guasto');
  assert.match(parziale.messaggio, /AD, fermo da 70 minuti/);
  const statico = {};
  // Dopo un giro parziale, uno pulito dice che è tornato a funzionare; dopo un giro vuoto e rotto, lo stesso.
  await orfani(risposta(200, { ok: false, aperti: 2, chiusi: [{ id: 'a', chi: 'AD', minuti: 70 }], error: 'x' }), statico);
  assert.equal(statico.orfani_guasto, 'x');
  const rotto = await orfani(risposta(200, { ok: false, aperti: 2, chiusi: [] }));
  assert.equal(rotto.esito, 'guasto', 'ok:false senza niente di chiuso non è un giro riuscito');
  assert.match(rotto.messaggio, /non riesce/);
});

test("orfani: la pagina del 404 non finisce nel messaggio", async () => {
  const r = await orfani(risposta(404, '<!DOCTYPE html><html><head><title>404: NOT_FOUND</title>'));
  assert.equal(r.esito, 'guasto');
  assert.match(r.messaggio, /risposto 404 con una pagina/);
  assert.doesNotMatch(r.messaggio, /DOCTYPE|&lt;html/);
});

const finti = { telegram: { id: 'tg', name: 'Telegram - Bot agenzia' }, chatId: '123', errorWorkflow: 'err99', segreto: 'cred28' };

test('il flusso: due orologi, il segreto del 28 su tutte e due le chiamate, nasce in prova', () => {
  const w = costruisci(finti);
  assert.equal(w.name, NOME_28B);
  assert.equal(NOMI.turnoSenior, '28b · Turno dei senior');
  assert.deepEqual(controlla(w), []);
  const lunedi = w.nodes.find((n) => n.name === 'Il lunedì alle 7:43');
  assert.equal(lunedi.parameters.rule.interval[0].expression, QUANDO_TURNO);
  assert.equal(QUANDO_TURNO, '43 7 * * 1');
  assert.equal(w.settings.timezone, 'Europe/Rome', "7:43 di Piacenza, non di Greenwich");
  const voci = Object.fromEntries(w.nodes.find((n) => n.name === 'Config').parameters.assignments.assignments.map((a) => [a.name, a.value]));
  assert.equal(voci.MODALITA, 'prova');
  assert.equal(voci.PANNELLO_URL, PANNELLO_URL);
  assert.equal(voci.QUANTI, QUANTI_DI_SERIE);
  assert.equal(costruisci({ ...finti, vero: true }).nodes.find((n) => n.name === 'Config').parameters.assignments.assignments.find((a) => a.name === 'MODALITA').value, 'vero');
  for (const nome of ['Orfani: chiama il Pannello', 'Turno: chiama il Pannello']) {
    const n = w.nodes.find((x) => x.name === nome);
    assert.equal(n.credentials.httpHeaderAuth.id, 'cred28');
    // il codice dopo legge codice HTTP e corpo: un 503 non deve diventare un errore del nodo che perde il motivo
    assert.deepEqual(n.parameters.options.response.response, { fullResponse: true, neverError: true });
    assert.equal(n.credentials.httpHeaderAuth.name, NOME_SEGRETO_28);
    assert.equal(n.parameters.method, 'POST');
  }
  // l'orologio dei 15 minuti va agli orfani, il lunedì e il tasto a mano al turno
  const orologio = w.nodes.find((n) => n.name === 'Ogni 15 minuti');
  assert.deepEqual(orologio.parameters.rule.interval, [{ field: 'minutes', minutesInterval: 15 }]);
  assert.equal(OGNI_MINUTI_ORFANI, 15);
  assert.match(w.nodes.find((n) => n.name === 'Orfani: chiama il Pannello').parameters.url, /\/api\/ufficio\/orfani$/);
  const bivio = w.connections['Sono gli orfani?'].main;
  assert.equal(bivio[0][0].node, 'Orfani: chiama il Pannello');
  assert.equal(bivio[1][0].node, 'Turno: chiama il Pannello');
  assert.match(JSON.stringify(w.nodes.find((n) => n.name === 'Sono gli orfani?').parameters), /Ogni 15 minuti'\)\.isExecuted/);
  assert.equal(w.connections['Avvia il turno a mano'].main[0][0].node, 'Config');
});

test('il corpo che parte: prova finché MODALITA non è «vero», quanti dal Config, convoca come elenco', () => {
  const w = costruisci(finti);
  const espr = (nome) => w.nodes.find((n) => n.name === nome).parameters.jsonBody.replace(/^=\{\{|\}\}$/g, '');
  const valuta = (codice, Config) => new Function('$', `return ${codice}`)((nome) => ({ first: () => ({ json: Config }) }));
  assert.deepEqual(JSON.parse(valuta(espr('Turno: chiama il Pannello'), { MODALITA: 'prova', QUANTI: 4, CONVOCA: '' })), { quanti: 4, convoca: [], prova: true });
  assert.deepEqual(JSON.parse(valuta(espr('Turno: chiama il Pannello'), { MODALITA: ' Vero ', QUANTI: '6', CONVOCA: 'seo, tech ,' })), { quanti: 6, convoca: ['seo', 'tech'], prova: false });
  assert.deepEqual(JSON.parse(valuta(espr('Turno: chiama il Pannello'), { MODALITA: 'vero', QUANTI: '' })), { quanti: 4, convoca: [], prova: false });
  for (const nome of ['Orfani: chiama il Pannello', 'Turno: chiama il Pannello']) {
    // vuota, storta o mancante: resta una prova (collaudo del 10/12)
    for (const MODALITA of ['prova', '', '  ', undefined, 'verissimo', 'falso']) {
      assert.equal(JSON.parse(valuta(espr(nome), { MODALITA, QUANTI: 4 })).prova, true, `${nome} con MODALITA ${JSON.stringify(MODALITA)}`);
    }
    assert.equal(JSON.parse(valuta(espr(nome), { MODALITA: 'vero', QUANTI: 4 })).prova, false);
  }
  assert.deepEqual(JSON.parse(valuta(espr('Orfani: chiama il Pannello'), { MODALITA: 'vero' })), { prova: false });
});

test('i controlli fermano un flusso storto', () => {
  const senzaSegreto = costruisci(finti);
  senzaSegreto.nodes.find((n) => n.name === 'Turno: chiama il Pannello').parameters.authentication = 'none';
  assert.ok(controlla(senzaSegreto).some((p) => /non porta il segreto/.test(p)));
  const ritenta = costruisci(finti);
  ritenta.nodes.find((n) => n.name === 'Orfani: chiama il Pannello').retryOnFail = true;
  assert.ok(controlla(ritenta).some((p) => /ritenta/.test(p)));
  const muto = costruisci(finti);
  muto.nodes.find((n) => n.name === 'Orfani: chiama il Pannello').parameters.options.response.response = { fullResponse: true };
  assert.ok(controlla(muto).some((p) => /codice e il corpo/.test(p)));
  const fretta = costruisci(finti);
  fretta.nodes.find((n) => n.name === 'Ogni 15 minuti').parameters.rule.interval[0].minutesInterval = 1;
  assert.ok(controlla(fretta).some((p) => /ogni 15 minuti/.test(p)));
  const sbadato = costruisci(finti);
  const corpo = sbadato.nodes.find((n) => n.name === 'Turno: chiama il Pannello').parameters;
  corpo.jsonBody = corpo.jsonBody.replace("!== 'vero'", "=== 'prova'");
  assert.ok(controlla(sbadato).some((p) => /senza MODALITA «vero»/.test(p)));
  const altrove = costruisci(finti);
  altrove.nodes.find((n) => n.name === 'Config').parameters.assignments.assignments.find((a) => a.name === 'PANNELLO_URL').value = 'https://altro.esempio/x';
  assert.ok(controlla(altrove).some((p) => /PANNELLO_URL/.test(p)));
  assert.ok(controlla(costruisci({ ...finti, segreto: undefined })).some((p) => /credenziale/.test(p)));
});
