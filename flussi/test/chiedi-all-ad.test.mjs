// Le prove di «Chiedi all'AD»: un lavoro o tanti in una corsa, la memoria (stesso lavoro = nessuna corsa),
// i tetti, la prova, la risposta dell'AD, l'attesa scaduta e il flusso costruito. Dati finti.
// Si lancia con: node --test "flussi/test/*.test.mjs"

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eseguiCodice } from './esegui-codice.mjs';
import { costruisci, controlla, PARTI, ASPETTA, URL_ROUTINE, VARIANTI } from '../chiedi-all-ad/costruisci.mjs';

const leggi = (nome) => readFileSync(new URL(`../chiedi-all-ad/codice/${nome}`, import.meta.url), 'utf8');
const PREPARA = leggi('prepara-lavoro.js');
const COMPONI = leggi('componi-risposta.js');
const CFG = { MODALITA: 'vero', ROUTINE_ID: 'trig_x', TETTO_ORA: 25, ATTESA_MINUTI: 15, PROVA_ATTESA_MINUTI: 2 };
const lavoro = (extra = {}) => ({ json: { flusso: '04 · Scrivi i testi', compito: 'Scrivi la didascalia', dati: { piatto: 'tortelli' }, schema: { type: 'object' }, ...extra } });
const prepara = (lavori, { cfg = CFG, statico = {} } = {}) => eseguiCodice(PREPARA, { nodi: { Config: [{ json: cfg }], 'Da un altro flusso': lavori }, statico });

test('un lavoro: parte la routine, col testo che la routine si aspetta e l\'indirizzo di ritorno', async () => {
  const statico = {};
  const [r] = await prepara([lavoro()], { statico });
  assert.equal(r.json.azione, 'parti');
  const testo = JSON.parse(r.json.corpo.text);
  assert.deepEqual(Object.keys(testo).sort(), ['compito', 'dati', 'flusso', 'rispondi_a', 'schema']);
  assert.match(testo.rispondi_a, /^https:\/\/n8n-shdy\.sliplane\.app\/webhook-waiting\//);
  assert.equal(statico.corse_oggi, 1);
  assert.equal(statico.partenze.length, 1);
});

test('tanti lavori: una corsa sola, con la lista e lo schema dei risultati', async () => {
  const statico = {};
  const out = await prepara([lavoro({ dati: { n: 1 } }), lavoro({ dati: { n: 2 } }), lavoro({ dati: { n: 3 } })], { statico });
  assert.equal(out.length, 1);
  assert.equal(out[0].json.n_lavori, 3);
  const testo = JSON.parse(out[0].json.corpo.text);
  assert.equal(testo.dati.lavori.length, 3);
  assert.deepEqual(testo.dati.lavori.map((l) => l.indice), [0, 1, 2]);
  assert.ok(testo.schema.properties.risultati);
  assert.equal(statico.corse_oggi, 1, 'tre lavori contano una corsa');
});

test('stesso compito e stessi dati dell\'ultima volta: niente corsa, si ridà la risposta di allora', async () => {
  const statico = {};
  const [primo] = await prepara([lavoro()], { statico });
  // L'AD risponde e la risposta si tiene in memoria.
  await eseguiCodice(COMPONI, { input: [{ json: { headers: {}, body: { ok: true, flusso: 'x', risultato: { testo: 'ciao' }, avvisi: [] } } }],
    nodi: { 'Prepara il lavoro': [primo], [ASPETTA]: [{ json: {} }] }, statico });
  const [secondo] = await prepara([lavoro()], { statico });
  assert.equal(secondo.json.azione, 'memoria');
  assert.equal(statico.corse_oggi, 1, 'la seconda volta non si conta');
  const [fine] = await eseguiCodice(COMPONI, { input: [secondo], nodi: { 'Prepara il lavoro': [secondo] }, statico });
  assert.equal(fine.json.ok, true);
  assert.equal(fine.json.dalla_memoria, true);
  assert.deepEqual(fine.json.risultato, { testo: 'ciao' });
  const [diverso] = await prepara([lavoro({ dati: { piatto: 'anolini' } })], { statico });
  assert.equal(diverso.json.azione, 'parti', 'dati diversi = lavoro nuovo');
});

test('i tetti: nessuno al giorno (Nicola, 11/12/2026: «Toglilo»), 25 nell\'ultima ora; il giorno nuovo riparte da zero', async () => {
  const oggi = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
  // Il difetto dell'11/12 alle 23:32: alla corsa numero 41 il compito dell'Ufficio tornava «tetto di 40 corse al
  // giorno raggiunto: riprova domani». Ora parte, anche con un vecchio TETTO_GIORNO rimasto nel Config.
  for (const cfg of [CFG, { ...CFG, TETTO_GIORNO: 40 }]) {
    const st = { giorno: oggi, corse_oggi: 1000, partenze: [] };
    const [giorno] = await prepara([lavoro()], { cfg, statico: st });
    assert.equal(giorno.json.azione, 'parti', 'nessun tetto al giorno');
    assert.equal(st.corse_oggi, 1001, 'le corse di oggi si contano ancora');
  }
  const pieno = Array.from({ length: 25 }, () => Date.now() - 60000);
  const [ora] = await prepara([lavoro()], { statico: { giorno: oggi, corse_oggi: 25, partenze: pieno } });
  assert.match(ora.json.errore, /25 corse in un'ora/);
  const vecchie = Array.from({ length: 25 }, () => Date.now() - 2 * 3600000);
  const statico = { giorno: '2000-01-01', corse_oggi: 40, partenze: vecchie };
  const [ieri] = await prepara([lavoro()], { statico });
  assert.equal(ieri.json.azione, 'parti');
  assert.equal(statico.corse_oggi, 1);
  assert.equal(statico.partenze.length, 1, 'le partenze di più di un\'ora fa non contano');
  // Un tetto all'ora sopra 29 non passa: la routine ne accetta 30.
  const [sopra] = await prepara([lavoro()], { cfg: { ...CFG, TETTO_ORA: 50 }, statico: { giorno: oggi, corse_oggi: 0, partenze: Array.from({ length: 29 }, () => Date.now()) } });
  assert.equal(sopra.json.azione, 'errore');
});

test('MODALITA = prova: la routine non parte e non si conta', async () => {
  const statico = {};
  const [r] = await prepara([lavoro()], { cfg: { ...CFG, MODALITA: 'prova' }, statico });
  assert.equal(r.json.azione, 'prova');
  assert.equal(r.json.corpo, undefined);
  assert.equal(statico.corse_oggi || 0, 0);
  const [fine] = await eseguiCodice(COMPONI, { input: [r], nodi: { 'Prepara il lavoro': [r], [ASPETTA]: [r] }, statico });
  assert.equal(fine.json.ok, false);
  assert.equal(fine.json.prova, true);
});

test('lavori sbagliati, troppo grandi o da non mandare non partono e non si contano', async () => {
  const statico = {};
  const [fermo] = await prepara([lavoro({ non_mandare: 'servono le foto' }), lavoro()], { statico });
  assert.equal(fermo.json.azione, 'errore');
  assert.equal(fermo.json.errore, 'servono le foto');
  assert.equal(statico.corse_oggi || 0, 0);
  const [senza] = await prepara([lavoro({ compito: '  ' })]);
  assert.equal(senza.json.azione, 'errore');
  const [grande] = await prepara([lavoro({ dati: { foto: 'x'.repeat(70000) } })]);
  assert.equal(grande.json.azione, 'errore');
  assert.match(grande.json.errore, /troppo grande/);
});

test('la risposta dell\'AD torna divisa per lavoro, nello stesso ordine', async () => {
  const [prep] = await prepara([lavoro({ dati: 1 }), lavoro({ dati: 2 })]);
  const risposta = { ok: true, flusso: 'x', avvisi: ['un avviso'], risultato: { risultati: [{ indice: 1, risultato: 'due' }, { indice: 0, risultato: 'uno' }] } };
  const out = await eseguiCodice(COMPONI, { input: [{ json: { headers: {}, body: risposta } }], nodi: { 'Prepara il lavoro': [prep], [ASPETTA]: [{ json: {} }] } });
  assert.deepEqual(out.map((o) => o.json.risultato), ['uno', 'due']);
  assert.ok(out.every((o) => o.json.ok && o.json.avvisi[0] === 'un avviso'));
  const manca = { ...risposta, risultato: { risultati: [{ indice: 0, risultato: 'uno' }] } };
  const parziale = await eseguiCodice(COMPONI, { input: [{ json: { body: manca } }], nodi: { 'Prepara il lavoro': [prep], [ASPETTA]: [{ json: {} }] } });
  assert.equal(parziale[1].json.ok, false, 'un lavoro senza risposta è un errore, non un vuoto');
});

test('gli errori: routine non partita, AD che non risponde, AD che dice no', async () => {
  const statico = {};
  const [prep] = await prepara([lavoro()], { statico });
  assert.equal(statico.corse_oggi, 1);
  const [nonPartita] = await eseguiCodice(COMPONI, { input: [{ json: { statusCode: 401, body: { error: { message: 'invalid token' } } } }], nodi: { 'Prepara il lavoro': [prep], [PARTI]: [{ json: {} }] }, statico });
  assert.equal(statico.corse_oggi, 0, 'una corsa non partita non si conta');
  assert.equal(statico.partenze.length, 0);
  assert.equal(nonPartita.json.ok, false);
  assert.match(nonPartita.json.errore, /non è partita \(codice 401\)/);
  // L'attesa scade: al nodo dopo arriva la risposta della partenza, non quella dell'AD.
  const partita = { statusCode: 200, body: { type: 'routine_fire', claude_code_session_id: 's' } };
  const [scaduta] = await eseguiCodice(COMPONI, { input: [{ json: partita }], nodi: { 'Prepara il lavoro': [prep], [PARTI]: [{ json: partita }], [ASPETTA]: [{ json: partita }] } });
  assert.match(scaduta.json.errore, /non ha risposto in tempo/);
  // anche se il corpo della partenza avesse un «ok», dopo un'attesa scaduta non è la risposta dell'AD
  const conOk = { statusCode: 200, body: { ok: true, risultato: null } };
  const [finta] = await eseguiCodice(COMPONI, { input: [{ json: conOk }], nodi: { 'Prepara il lavoro': [prep], [PARTI]: [{ json: conOk }], [ASPETTA]: [{ json: conOk }] } });
  assert.deepEqual([finta.json.ok, /non ha risposto in tempo/.test(finta.json.errore)], [false, true]);
  const [no] = await eseguiCodice(COMPONI, { input: [{ json: { body: { ok: false, flusso: 'x', errore: 'dati mancanti' } } }], nodi: { 'Prepara il lavoro': [prep], [ASPETTA]: [{ json: {} }] } });
  assert.equal(no.json.errore, 'dati mancanti');
});

test('il flusso costruito: attesa con tempo massimo, nessuna chiamata a pagamento, tetti dentro i limiti', () => {
  const w = costruisci({ routine: 'trig_abc', chiave: 'cred1', vero: true });
  assert.deepEqual(controlla(w), []);
  const parti = w.nodes.find((n) => n.name === PARTI);
  assert.ok(parti.parameters.url.startsWith(`=${URL_ROUTINE}`));
  assert.equal(parti.credentials.httpHeaderAuth.id, 'cred1');
  assert.ok(!JSON.stringify(w).includes('/v1/messages'));
  assert.deepEqual(controlla(costruisci({ chiave: 'c' })), [], 'in prova l\'id della routine può mancare');
  assert.ok(controlla(costruisci({ chiave: 'c', vero: true })).some((p) => /routine/.test(p)));
  assert.ok(controlla(costruisci({ routine: 'trig_a' })).some((p) => /credenziale/.test(p)));
});

test("la versione per l'Ufficio è un flusso a parte: altro nome, altra chiave, mezz'ora di attesa; il 90 non cambia", () => {
  const cfg = (w) => Object.fromEntries(w.nodes.find((n) => n.name === 'Config').parameters.assignments.assignments.map((a) => [a.name, a.value]));
  const ad = costruisci({ routine: 'trig_abc', chiave: 'cred1', vero: true });
  const uff = costruisci({ routine: 'trig_def', chiave: 'cred2', vero: true, variante: 'ufficio' });
  assert.deepEqual(controlla(uff), []);
  assert.equal(ad.name, "90 · Chiedi all'AD");
  assert.equal(uff.name, "90b · Chiedi all'AD per l'Ufficio");
  assert.equal(cfg(ad).ATTESA_MINUTI, 15);
  assert.equal(cfg(uff).ATTESA_MINUTI, 30);
  assert.equal(cfg(uff).ROUTINE_ID, 'trig_def');
  const chiave = (w) => w.nodes.find((n) => n.name === PARTI).credentials.httpHeaderAuth.name;
  assert.equal(chiave(ad), "Chiedi all'AD - chiave della routine");
  assert.equal(chiave(uff), VARIANTI.ufficio.chiave);
  assert.notEqual(chiave(uff), chiave(ad), 'una chiave per routine: chi ha la chiave del 90 non fa partire la routine coi repository');
  assert.match(uff.nodes.find((n) => n.name === 'Nota · Leggimi').parameters.content, /Solo per l'Ufficio/);
  const nota = (w) => w.nodes.find((n) => n.name === 'Nota · Leggimi').parameters.content;
  assert.ok(nota(ad).startsWith("## Chiedi all'AD\n"), 'la nota del 90 ha il titolo di prima');
  assert.match(nota(ad), /La chiave si crea dalla pagina web della routine, e si incolla solo lì\./, 'e la frase della chiave di prima');
  assert.throws(() => costruisci({ variante: 'sconosciuta' }), /variante/);
});

// ── La coda del tetto (12/12/2026, Nicola: «fai la coda per i compiti oltre il tetto») ─────────────────────────────────
// Chi chiama con `coda: true` (il 28) oltre il tetto riceve un turno prenotato in memoria, dietro a quelli già in fila.
// Gli orari sono fermi: ADESSO e le partenze stanno a minuti precisi, così ogni turno si può scrivere in chiaro.
const ADESSO = Date.parse('2026-12-12T00:30:00Z');
const MIN = 60000;
const fila = (lavori, statico, adesso = ADESSO, cfg = CFG) => eseguiCodice(PREPARA, { nodi: { Config: [{ json: cfg }], 'Da un altro flusso': lavori }, statico, adesso });
const oggiA = new Date(ADESSO).toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
// 25 partenze, una al minuto, la più vecchia 50 minuti fa: il primo posto si libera fra 10 minuti.
const oraPiena = () => ({ giorno: oggiA, corse_oggi: 25, partenze: Array.from({ length: 25 }, (_, i) => ADESSO - (50 - i) * MIN) });

test('coda: oltre il tetto chi sa aspettare riceve un turno, dietro a quelli già in fila; chi non sa aspettare riceve l\'errore di sempre', async () => {
  const st = oraPiena();
  const [primo] = await fila([lavoro({ coda: true })], st);
  assert.equal(primo.json.azione, 'errore');
  assert.equal(primo.json.tetto, true);
  assert.equal(primo.json.turno, ADESSO + 10 * MIN, 'il turno è quando la partenza più vecchia esce dall\'ultima ora');
  assert.match(primo.json.errore, /in fila, il turno è alle 01:40/);
  assert.deepEqual(st.turni, [ADESSO + 10 * MIN]);
  // Il secondo: dopo il primo, quando esce la seconda partenza più vecchia (fra 11 minuti).
  const [secondo] = await fila([lavoro({ coda: true, dati: { n: 2 } })], st, ADESSO + 1000);
  assert.equal(secondo.json.turno, ADESSO + 11 * MIN);
  // Chi chiama senza coda (gli altri flussi del 90) riceve l'errore di prima e non prenota niente.
  const [senza] = await fila([lavoro({ dati: { n: 3 } })], st, ADESSO + 2000);
  assert.equal(senza.json.tetto, undefined);
  assert.match(senza.json.errore, /^tetto di 25 corse in un'ora raggiunto: riprova più tardi$/);
  // Senza nessuno in fila la memoria resta com'era prima della coda: nessuna lista dei turni.
  const sola = oraPiena();
  await fila([lavoro()], sola);
  assert.equal('turni' in sola, false);
  assert.equal(st.turni.length, 2);
  assert.equal(st.corse_oggi, 25, 'chi entra in fila non conta una corsa');
  // La risposta al 28 porta il turno; agli altri flussi, solo l'errore.
  const [verso28] = await eseguiCodice(COMPONI, { input: [primo], nodi: { 'Prepara il lavoro': [primo] }, statico: st });
  assert.deepEqual([verso28.json.ok, verso28.json.tetto, verso28.json.turno], [false, true, ADESSO + 10 * MIN]);
  const [versoAltri] = await eseguiCodice(COMPONI, { input: [senza], nodi: { 'Prepara il lavoro': [senza] }, statico: st });
  assert.equal(versoAltri.json.tetto, undefined);
});

test('coda: due turni distano almeno 20 secondi, anche se due posti si liberano nello stesso istante', async () => {
  const st = { giorno: oggiA, corse_oggi: 25, partenze: Array.from({ length: 25 }, () => ADESSO - 50 * MIN) };
  const [a] = await fila([lavoro({ coda: true })], st);
  const [b] = await fila([lavoro({ coda: true, dati: { n: 2 } })], st);
  assert.equal(a.json.turno, ADESSO + 10 * MIN);
  assert.equal(b.json.turno, ADESSO + 10 * MIN + 20000);
});

test('coda: al suo turno il lavoro parte e la sua prenotazione sparisce; chi arriva adesso lascia il posto alla fila', async () => {
  const st = oraPiena();
  const [primo] = await fila([lavoro({ coda: true })], st);
  const turno = primo.json.turno;
  // Due secondi dopo il turno la partenza più vecchia è uscita: 24 nell'ultima ora. Un lavoro nuovo arrivato adesso,
  // prima che quello in fila torni, NON prende quel posto (c'è un turno prenotato): si mette in fila dietro.
  const [nuovo] = await fila([lavoro({ coda: true, dati: { n: 9 } })], st, turno + 2000);
  assert.equal(nuovo.json.tetto, true);
  assert.ok(nuovo.json.turno > turno, 'il nuovo va dietro');
  // Il lavoro in fila torna col suo turno: parte, e la sua prenotazione esce dal conto.
  const [torna] = await fila([lavoro({ coda: true, turno, coda_dal: ADESSO })], st, turno + 5000);
  assert.equal(torna.json.azione, 'parti');
  assert.ok(!st.turni.includes(turno));
  assert.equal(st.turni.length, 1, 'resta solo il turno del nuovo');
  assert.ok(st.partenze.includes(turno + 5000));
});

test('coda: se al turno l\'ora è ancora piena, il lavoro rientra in fila in fondo e il vecchio turno si libera', async () => {
  const st = oraPiena();
  const [primo] = await fila([lavoro({ coda: true })], st);
  // Qualcuno ha preso il posto (una partenza in più, per esempio da un 90 condiviso): al turno è ancora pieno.
  st.partenze.push(ADESSO + 5 * MIN);
  const [ancora] = await fila([lavoro({ coda: true, turno: primo.json.turno, coda_dal: ADESSO })], st, primo.json.turno + 5000);
  assert.equal(ancora.json.tetto, true);
  assert.ok(ancora.json.turno > primo.json.turno);
  assert.deepEqual(st.turni, [ancora.json.turno], 'il vecchio turno non resta a occupare un posto');
});

test('coda: un turno non ripreso entro 10 minuti libera il posto', async () => {
  const st = { giorno: oggiA, corse_oggi: 0, partenze: [], turni: [ADESSO - 11 * MIN, ADESSO - 9 * MIN] };
  const [r] = await fila([lavoro()], st);
  assert.equal(r.json.azione, 'parti');
  assert.deepEqual(st.turni, [ADESSO - 9 * MIN]);
});

test('coda: oltre 12 ore di fila il lavoro torna in errore senza prenotare; con un tetto a zero non c\'è fila', async () => {
  const st = oraPiena();
  // In fila da 11 ore e 55 minuti: il turno (fra 10 minuti) passerebbe le 12 ore.
  const [tardi] = await fila([lavoro({ coda: true, coda_dal: ADESSO - (11 * 60 + 55) * MIN })], st);
  assert.equal(tardi.json.tetto, undefined);
  assert.match(tardi.json.errore, /la fila è troppo lunga/);
  assert.equal((st.turni || []).length, 0);
  // Un coda_dal nel futuro non allunga la fila: vale adesso. Con 300 turni davanti il prossimo cadrebbe dopo 12 ore.
  const lunga = { ...oraPiena(), turni: Array.from({ length: 300 }, (_, i) => ADESSO + (10 + i * 2.4) * MIN) };
  const [futuro] = await fila([lavoro({ coda: true, coda_dal: ADESSO + 5 * 60 * MIN })], lunga);
  assert.match(futuro.json.errore, /la fila è troppo lunga/);
  assert.equal(lunga.turni.length, 300);
  const [normale] = await fila([lavoro({ coda: true, coda_dal: ADESSO + 99 * 60 * MIN })], oraPiena());
  assert.equal(normale.json.tetto, true);
  const [zero] = await fila([lavoro({ coda: true })], { giorno: oggiA, corse_oggi: 0, partenze: [] }, ADESSO, { ...CFG, TETTO_ORA: 0 });
  assert.equal(zero.json.tetto, undefined);
  assert.match(zero.json.errore, /tetto di 0 corse/);
});

test('coda: in prova non si fa la fila (la routine non parte comunque)', async () => {
  const st = oraPiena();
  const [r] = await fila([lavoro({ coda: true })], st, ADESSO, { ...CFG, MODALITA: 'prova' });
  assert.equal(r.json.azione, 'prova');
  assert.equal((st.turni || []).length, 0);
});
