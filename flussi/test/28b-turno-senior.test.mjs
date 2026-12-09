// Le prove del 28b · Turno dei senior: cosa dice a Nicola dopo il turno e dopo il controllo della coda, e il flusso
// costruito (orologi, segreto, prova/vero). Nessuna rete.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eseguiCodice } from './esegui-codice.mjs';
import { costruisci, controlla, NOME_28B, QUANDO_TURNO, QUANTI_DI_SERIE } from '../28b-turno-senior/costruisci.mjs';
import { NOME_SEGRETO_28, PANNELLO_URL } from '../28-compito-ufficio/costruisci.mjs';
import { NOMI } from '../nomi.mjs';

const TURNO = readFileSync(new URL('../28b-turno-senior/codice/esito-turno.js', import.meta.url), 'utf8');
const BATTITO = readFileSync(new URL('../28b-turno-senior/codice/esito-battito.js', import.meta.url), 'utf8');
const cfg = (MODALITA = 'vero') => [{ json: { MODALITA } }];
const risposta = (statusCode, body) => [{ json: { statusCode, body: typeof body === 'string' ? body : JSON.stringify(body) } }];
const turno = async (r, MODALITA) => (await eseguiCodice(TURNO, { nodi: { Config: cfg(MODALITA), 'Turno: chiama il Pannello': r } }))[0].json;
const battito = async (r, statico = {}, MODALITA) => (await eseguiCodice(BATTITO, { nodi: { Config: cfg(MODALITA), 'Battito: chiama il Pannello': r }, statico }))[0].json;

test('turno partito: in vero lo dice a Nicola, con quanti senior e dove guardare', async () => {
  const r = await turno(risposta(200, { ok: true, via: 'ad', id: 'abc', quanti: 4 }));
  assert.equal(r.manda, true);
  assert.equal(r.esito, 'partito');
  assert.match(r.messaggio, /4 senior/);
  assert.match(r.messaggio, /Lavori trovati/);
});

test('turno in prova, o già dato: nessun messaggio', async () => {
  assert.equal((await turno(risposta(200, { ok: true, via: 'ad', id: 'abc', quanti: 4 }), 'prova')).manda, false);
  const p = await turno(risposta(200, { ok: true, prova: true, richiesta: '[ufficio] …', strada: 'ad' }), 'prova');
  assert.equal(p.esito, 'prova');
  assert.equal(p.manda, false);
  const g = await turno(risposta(200, { ok: true, gia: true, id: 'abc' }));
  assert.equal(g.esito, 'gia');
  assert.equal(g.manda, false);
});

test('turno incerto: lo dice, e dice che il controllo della coda lo chiuderà se non arriva la risposta', async () => {
  const r = await turno(risposta(200, { ok: true, via: 'incerto', id: 'abc', motivo: 'n8n non ha risposto in tempo <10s>' }));
  assert.equal(r.esito, 'incerto');
  assert.match(r.messaggio, /controllo della coda/);
  assert.match(r.messaggio, /&lt;10s&gt;/, 'il testo che arriva dalla rete non rompe il messaggio HTML');
});

test('turno non partito: l\'errore ferma il flusso, così arriva al 99 col motivo del Pannello', async () => {
  await assert.rejects(turno(risposta(503, { ok: false, error: 'il turno non parte: manca N8N_COMPITI_SEGRETO su Vercel' })), /manca N8N_COMPITI_SEGRETO/);
  await assert.rejects(turno(risposta(401, { ok: false, error: 'Non autorizzato' })), /Non autorizzato/);
  await assert.rejects(turno(risposta(200, { ok: false })), /non è partito/);
  await assert.rejects(turno(risposta(404, '<html>404</html>')), /404/);
  await assert.rejects(turno([{ json: { error: { message: 'getaddrinfo ENOTFOUND' } } }]), /ENOTFOUND/);
});

test('battito senza novità: nessun messaggio; con un compito chiuso: lo dice, con chi e da quanto', async () => {
  const quieto = await battito(risposta(200, { ok: true, aperti: 2, chiusi: [] }));
  assert.equal(quieto.manda, false);
  assert.equal(quieto.esito, 'niente');
  const chiuso = await battito(risposta(200, { ok: true, aperti: 3, chiusi: [{ id: 'x', chi: 'seo', minuti: 240 }] }));
  assert.equal(chiuso.manda, true);
  assert.equal(chiuso.chiusi, 1);
  assert.match(chiuso.messaggio, /un compito era rimasto/);
  assert.match(chiuso.messaggio, /seo, fermo da 4 ore/);
  assert.match(chiuso.messaggio, /ridallo dall'ufficio/);
});

test('battito guasto: lo dice una volta, poi tace finché resta uguale, e dice quando riparte', async () => {
  const statico = {};
  const primo = await battito(risposta(503, { ok: false, error: "la coda dell'ufficio non si legge" }), statico);
  assert.equal(primo.manda, true);
  assert.equal(primo.esito, 'guasto');
  assert.match(primo.messaggio, /non riesce/);
  assert.equal((await battito(risposta(503, { ok: false, error: "la coda dell'ufficio non si legge" }), statico)).manda, false);
  const altro = await battito(risposta(401, { ok: false, error: 'Non autorizzato' }), statico);
  assert.equal(altro.manda, true, 'un guasto diverso si dice');
  const torna = await battito(risposta(200, { ok: true, aperti: 0, chiusi: [] }), statico);
  assert.equal(torna.manda, true);
  assert.match(torna.messaggio, /funziona di nuovo/);
  assert.equal((await battito(risposta(200, { ok: true, aperti: 0, chiusi: [] }), statico)).manda, false);
});

test('battito che chiude qualcosa ma non tutto: dice i chiusi e il guasto', async () => {
  const r = await battito(risposta(200, { ok: false, aperti: 3, chiusi: [{ id: 'a', chi: 'AD', minuti: 75 }], error: '1 compiti orfani non si sono potuti chiudere' }));
  assert.equal(r.manda, true);
  assert.match(r.messaggio, /AD, fermo da 75 minuti/);
  assert.match(r.messaggio, /non si sono potuti chiudere/);
});

test('battito in prova: ricorda ma non manda', async () => {
  const statico = {};
  const r = await battito(risposta(200, { ok: true, prova: true, aperti: 1, orfani: [{ id: 'a', chi: 'AD', minuti: 90 }] }), statico, 'prova');
  assert.equal(r.manda, false);
  assert.equal(r.orfani_in_prova, 1);
  const g = await battito(risposta(503, { ok: false, error: 'x' }), statico, 'prova');
  assert.equal(g.manda, false);
  assert.equal(statico.battito_guasto, 'x');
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
  for (const nome of ['Battito: chiama il Pannello', 'Turno: chiama il Pannello']) {
    const n = w.nodes.find((x) => x.name === nome);
    assert.equal(n.credentials.httpHeaderAuth.id, 'cred28');
    assert.equal(n.credentials.httpHeaderAuth.name, NOME_SEGRETO_28);
    assert.equal(n.parameters.method, 'POST');
  }
  // il battito va al battito, il lunedì e il tasto a mano al turno
  const bivio = w.connections['È il battito?'].main;
  assert.equal(bivio[0][0].node, 'Battito: chiama il Pannello');
  assert.equal(bivio[1][0].node, 'Turno: chiama il Pannello');
  assert.match(JSON.stringify(w.nodes.find((n) => n.name === 'È il battito?').parameters), /Ogni 15 minuti'\)\.isExecuted/);
  assert.equal(w.connections['Avvia il turno a mano'].main[0][0].node, 'Config');
});

test('il corpo che parte: prova finché MODALITA non è «vero», quanti dal Config, convoca come elenco', () => {
  const w = costruisci(finti);
  const espr = (nome) => w.nodes.find((n) => n.name === nome).parameters.jsonBody.replace(/^=\{\{|\}\}$/g, '');
  const valuta = (codice, Config) => new Function('$', `return ${codice}`)((nome) => ({ first: () => ({ json: Config }) }));
  assert.deepEqual(JSON.parse(valuta(espr('Turno: chiama il Pannello'), { MODALITA: 'prova', QUANTI: 4, CONVOCA: '' })), { quanti: 4, convoca: [], prova: true });
  assert.deepEqual(JSON.parse(valuta(espr('Turno: chiama il Pannello'), { MODALITA: ' Vero ', QUANTI: '6', CONVOCA: 'seo, tech ,' })), { quanti: 6, convoca: ['seo', 'tech'], prova: false });
  assert.deepEqual(JSON.parse(valuta(espr('Turno: chiama il Pannello'), { MODALITA: 'vero', QUANTI: '' })), { quanti: 4, convoca: [], prova: false });
  assert.deepEqual(JSON.parse(valuta(espr('Battito: chiama il Pannello'), { MODALITA: 'prova' })), { prova: true });
  assert.deepEqual(JSON.parse(valuta(espr('Battito: chiama il Pannello'), { MODALITA: 'vero' })), { prova: false });
});

test('i controlli fermano un flusso storto', () => {
  const senzaSegreto = costruisci(finti);
  senzaSegreto.nodes.find((n) => n.name === 'Turno: chiama il Pannello').parameters.authentication = 'none';
  assert.ok(controlla(senzaSegreto).some((p) => /non porta il segreto/.test(p)));
  const ritenta = costruisci(finti);
  ritenta.nodes.find((n) => n.name === 'Battito: chiama il Pannello').retryOnFail = true;
  assert.ok(controlla(ritenta).some((p) => /ritenta/.test(p)));
  const altrove = costruisci(finti);
  altrove.nodes.find((n) => n.name === 'Config').parameters.assignments.assignments.find((a) => a.name === 'PANNELLO_URL').value = 'https://altro.esempio/x';
  assert.ok(controlla(altrove).some((p) => /PANNELLO_URL/.test(p)));
  assert.ok(controlla(costruisci({ ...finti, segreto: undefined })).some((p) => /credenziale/.test(p)));
});
