// Le mutazioni della coda del tetto (12/12/2026, Nicola: «fai la coda per i compiti oltre il tetto»): «Chiedi all'AD» dà
// un turno a chi sa aspettare, il 28 aspetta il turno e chiede al Pannello se il compito è ancora aperto.
// Uso: copia il repo in una cartella tua, poi `node flussi/test/mutazioni-coda-tetto.mjs <copia>`. Ognuna deve far
// diventare rossa almeno una delle tre prove. Scrive SOLO nella copia e rimette ogni file com'era. Esce 1 se una
// mutazione sopravvive o non trova il suo pezzo. Non è una prova della raccolta: il nome non finisce in .test.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const COPIA = process.argv[2];
if (!COPIA) { console.error('uso: node flussi/test/mutazioni-coda-tetto.mjs <copia del repo>'); process.exit(2); }
const P = 'flussi/chiedi-all-ad/codice/prepara-lavoro.js';
const R = 'flussi/chiedi-all-ad/codice/componi-risposta.js';
const E = 'flussi/28-compito-ufficio/codice/componi-esito.js';
const A = 'flussi/28-compito-ufficio/codice/per-l-ad.js';
const S = 'flussi/28-compito-ufficio/codice/si-parte.js';
const K = 'flussi/28-compito-ufficio/costruisci.mjs';
const M = [
  ['T1 chi arriva adesso non lascia il posto alla fila', P, ': memoria.partenze.length + turni.length >= tettoOra;', ': memoria.partenze.length >= tettoOra;'],
  ['T2 anche chi torna dalla fila conta i turni', P, 'const pieno = turnoMio ? memoria.partenze.length >= tettoOra', 'const pieno = turnoMio ? memoria.partenze.length + turni.length >= tettoOra'],
  ['T3 la prenotazione di chi torna resta', P, ' && t !== turnoMio);', ');'],
  ['T4 i turni non scadono', P, ' && t > ora - SCADENZA_TURNO_MS', ''],
  ['T5 la fila anche per chi non sa aspettare', P, "if (!inCoda || tettoOra < 1) return", 'if (tettoOra < 1) return'],
  ['T6 il turno non va dietro all\'ultimo', P, 'const turno = Math.max(ora + 1000, posto, ultimo);', 'const turno = Math.max(ora + 1000, posto);'],
  ['T7 il turno non guarda le partenze', P, 'const turno = Math.max(ora + 1000, posto, ultimo);', 'const turno = Math.max(ora + 1000, ultimo);'],
  ['T8 turni attaccati', P, 'Math.max(...turni) + PASSO_TURNI_MS', 'Math.max(...turni)'],
  ['T9 fila senza fine', P, 'if (turno > dal + MAX_CODA_MS || turni.length >= MAX_TURNI) {', 'if (turni.length >= MAX_TURNI) {'],
  ['T10 turno non prenotato', P, '  memoria.turni = [...turni, turno];\n', ''],
  ['T11 coda_dal nel futuro allunga la fila', P, ' && Number(voci[0].coda_dal) <= ora', ''],
  ['T12 la memoria cambia anche senza fila', P, 'if (Array.isArray(memoria.turni)) memoria.turni = turni;', 'memoria.turni = turni;'],
  ['C1 il turno non arriva al 28', R, "prep.tetto === true ? { tetto: true, turno: prep.turno } : {}", '{}'],
  ['E1 il compito in fila torna in errore', E, "if (r.tetto === true && Number.isFinite(turno) && turno > 0) {", 'if (false) {'],
  ['E2 si aspetta fino al turno senza margine', E, 'Math.max(1, Math.ceil((turno - Date.now()) / 1000)) + 5,', 'Math.max(1, Math.ceil((turno - Date.now()) / 1000)),'],
  ['E3 l\'ora di entrata in fila riparte a ogni giro', E, "const dal = Number(prima.coda_dal) > 0 ? Number(prima.coda_dal) : Date.now();", 'const dal = Date.now();'],
  ['E4 la nota non dice quando riparte', E, ', riparte_alle: new Date(turno).toISOString() }', ' }'],
  ['A1 il 28 non dice che sa aspettare', A, '{ ...job, coda: true,', '{ ...job,'],
  ['A2 al ritorno dalla fila il turno si perde', A, "...(dallaFila ? { turno: Number(giro.turno), coda_dal: Number(giro.coda_dal) || Date.now() } : {})", '...{}'],
  ['S1 fermato da Nicola, parte lo stesso', S, 'const fermato = codice === 200 && !!corpo', 'const fermato = false && !!corpo'],
  ['S2 la riga sparita fa partire l\'AD', S, 'const sparito = codice === 409;', 'const sparito = false;'],
  ['S3 un guasto del Pannello ferma il compito', S, "parte: !(fermato || sparito)", "parte: !(fermato || sparito) && codice === 200"],
  ['S4 il corpo in testo non si legge', S, "if (typeof corpo === 'string') { try { corpo = JSON.parse(corpo); } catch (e) { corpo = null; } }", ''],
  ['K1 la nota «parte» senza il codice della risposta', K, "options: { response: { response: { fullResponse: true, neverError: true } }, timeout: 20000 } },\n      credentials: cred },\n    { id: randomUUID(), name: SI_PARTE_28", "options: { timeout: 20000 } },\n      credentials: cred },\n    { id: randomUUID(), name: SI_PARTE_28"],
  ['K2 il giro torna anche quando non si parte', K, 'vai(PARTE_28, "Per l\'AD", null);', 'vai(PARTE_28, "Per l\'AD", "Per l\'AD");'],
  ['K3 il compito in fila va dritto al ritorno', K, "vai(IN_CODA_28, NOTA_CODA_28, 'Rimanda al Pannello');", "vai(IN_CODA_28, 'Rimanda al Pannello', 'Rimanda al Pannello');"],
  ['K4 si aspetta un minuto e basta', K, "parameters: { amount: ATTESA_TURNO, unit: 'seconds' } },", "parameters: { amount: 1, unit: 'minutes' } },"],
  ['K5 se la nota «in coda» cade il compito si ferma', K, "position: pos(9, -2), retryOnFail: true, maxTries: 5, waitBetweenTries: 5000,\n      onError: 'continueRegularOutput',\n", "position: pos(9, -2), retryOnFail: true, maxTries: 5, waitBetweenTries: 5000,\n"],
  ['S5 un 4xx che non è 409 ferma il compito', S, 'const sparito = codice === 409;', 'const sparito = codice >= 400 && codice < 500;'],
];
const PROVE = 'node --test flussi/test/chiedi-all-ad.test.mjs flussi/test/28-compito-ufficio.test.mjs flussi/test/allegati-ad.test.mjs';
let male = 0;
for (const [nome, file, da, a] of M) {
  const p = `${COPIA}/${file}`;
  const orig = readFileSync(p, 'utf8');
  const volte = orig.split(da).length - 1;
  if (volte !== 1) { console.log(`${nome}: SALTATA (${volte})`); male++; continue; }
  writeFileSync(p, orig.replace(da, a));
  let esito;
  try { execSync(PROVE, { cwd: COPIA, stdio: 'pipe' }); esito = 'VERDE (sopravvive)'; male++; } catch { esito = 'rossa'; }
  writeFileSync(p, orig);
  console.log(`${nome}: ${esito}`);
}
console.log(male ? `\n${male} mutazioni non uccise o saltate` : `\ntutte e ${M.length} le mutazioni rendono rossa una prova`);
process.exit(male ? 1 : 0);
