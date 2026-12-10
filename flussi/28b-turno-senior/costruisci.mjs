#!/usr/bin/env node
// 28b · TURNO DEI SENIOR — l'orologio dell'ufficio del Pannello, al posto del server dell'AD.
//
// 9/12/2026, Nicola: «costruisci la seconda strada e fai fare a n8n tutto quello che fa il server che n8n ancora non
// fa». Il server (spento per sempre dal 24/11) faceva due cose che nessuno faceva più:
//   ① metteva al lavoro i senior da soli (il giro, ogni 2 ore, sei senior);
//   ② chiudeva i lavori rimasti appesi (la sentinella della coda, ogni 3 minuti).
// Questo flusso non pensa: chiama il Pannello a orario, e il Pannello fa il resto.
//   ① il lunedì alle 7:43 → POST /api/ufficio/turno → il Pannello scrive un compito per l'AD nella coda dell'ufficio e
//      lo manda al «28 · Compito dall'Ufficio». L'AD, nella routine coi senior, lancia cervello/turno-senior.mjs e
//      affida a ognuno la caccia al lavoro. Le righe TROVATO arrivano nella casella «Lavori trovati».
//   ② ogni 15 minuti → POST /api/ufficio/orfani → il Pannello chiude in «errore» i compiti senza risposta da più di
//      un'ora, col motivo. Nicola lo sa su Telegram solo quando qualcosa cambia. Si chiama «orfani» e non «battito»:
//      nella pagina dell'ufficio il battito è già il segno di vita della macchina.
// Niente IA qui dentro: il turno costa i token dell'AD (quattro senior ≈ 0,6-0,7 milioni a settimana, una stima), gli
// orfani zero.
//
// Uso: N8N_API_KEY=… node flussi/28b-turno-senior/costruisci.mjs [--manda] [--vero] [--scrivi <path>]
// Con --manda il flusso si carica SPENTO. Nasce in MODALITA prova: il Pannello risponde senza creare né chiudere niente.

import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { nodoConfig, condizione, nodoTelegram, impostazioni, controllaBase, pezziDaN8n } from '../comune.mjs';
import { NOMI, trovaFlusso } from '../nomi.mjs';
import { NOME_28, NOME_SEGRETO_28, PANNELLO_URL } from '../28-compito-ufficio/costruisci.mjs';

export const NOME_28B = NOMI.turnoSenior;
/** Il lunedì alle 7:43 di Piacenza (il fuso è nelle impostazioni del flusso): fuori dalle ore di punta della routine. */
export const QUANDO_TURNO = '43 7 * * 1';
export const OGNI_MINUTI_ORFANI = 15;
export const QUANTI_DI_SERIE = 4;
const QUI = dirname(fileURLToPath(import.meta.url));
const codice = (f) => readFileSync(join(QUI, 'codice', f), 'utf8');

const corpoTurno =
  "={{ JSON.stringify({ quanti: Number($('Config').first().json.QUANTI) || " + QUANTI_DI_SERIE + ", " +
  "convoca: String($('Config').first().json.CONVOCA || '').split(',').map(s => s.trim()).filter(Boolean), " +
  "prova: String($('Config').first().json.MODALITA || '').trim().toLowerCase() !== 'vero' }) }}";
const corpoOrfani = "={{ JSON.stringify({ prova: String($('Config').first().json.MODALITA || '').trim().toLowerCase() !== 'vero' }) }}";

const chiamaPannello = (nome, percorso, corpo, position, cred) => ({
  id: randomUUID(), name: nome, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position,
  // Niente ritentativi: il Pannello non raddoppia un turno, e un giro degli orfani in più arriva fra 15 minuti comunque.
  executeOnce: true, onError: 'continueRegularOutput',
  parameters: { method: 'POST', url: `={{ $('Config').first().json.PANNELLO_URL }}${percorso}`,
    authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
    sendBody: true, specifyBody: 'json', jsonBody: corpo,
    options: { response: { response: { fullResponse: true, neverError: true } }, timeout: 40000 } },
  credentials: cred,
});

export function costruisci({ telegram, chatId, errorWorkflow, segreto, vero = false } = {}) {
  const pos = (i, riga = 0) => [i * 240, riga * 200];
  const cred = { httpHeaderAuth: { id: segreto || 'DA_IMPOSTARE', name: NOME_SEGRETO_28 } };
  const nodi = [];
  const collega = {};
  const vai = (da, ...verso) => { collega[da] = { main: verso.map((v) => (v ? [{ node: v, type: 'main', index: 0 }] : [])) }; };
  nodi.push(
    { id: randomUUID(), name: 'Il lunedì alle 7:43', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: pos(0, -1),
      parameters: { rule: { interval: [{ field: 'cronExpression', expression: QUANDO_TURNO }] } } },
    { id: randomUUID(), name: 'Avvia il turno a mano', type: 'n8n-nodes-base.manualTrigger', typeVersion: 1, position: pos(0, 0), parameters: {} },
    { id: randomUUID(), name: `Ogni ${OGNI_MINUTI_ORFANI} minuti`, type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: pos(0, 1),
      parameters: { rule: { interval: [{ field: 'minutes', minutesInterval: OGNI_MINUTI_ORFANI }] } } },
    nodoConfig([
      ['MODALITA', vero ? 'vero' : 'prova'],
      ['PANNELLO_URL', PANNELLO_URL],
      ['QUANTI', QUANTI_DI_SERIE],
      ['CONVOCA', ''],
      ['TELEGRAM_CHAT_ID', chatId || 'DA_IMPOSTARE'],
    ], pos(1)),
    // Gli orfani partono dal loro orologio; il lunedì e il tasto a mano portano al turno.
    { id: randomUUID(), name: 'Sono gli orfani?', type: 'n8n-nodes-base.if', typeVersion: 2.3, position: pos(2),
      parameters: condizione(`={{ $('Ogni ${OGNI_MINUTI_ORFANI} minuti').isExecuted }}`) },
    chiamaPannello('Orfani: chiama il Pannello', '/api/ufficio/orfani', corpoOrfani, pos(3, 1), cred),
    { id: randomUUID(), name: "Orfani: com'è andata", type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(4, 1), parameters: { jsCode: codice('esito-orfani.js') } },
    chiamaPannello('Turno: chiama il Pannello', '/api/ufficio/turno', corpoTurno, pos(3, -1), cred),
    { id: randomUUID(), name: "Turno: com'è andata", type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(4, -1), parameters: { jsCode: codice('esito-turno.js') } },
    { id: randomUUID(), name: 'Da dire a Nicola?', type: 'n8n-nodes-base.if', typeVersion: 2.3, position: pos(5),
      parameters: condizione('={{ $json.manda === true }}') },
    nodoTelegram('Avvisa Nicola', '={{ $json.messaggio }}', pos(6), telegram),
  );
  vai('Il lunedì alle 7:43', 'Config');
  vai('Avvia il turno a mano', 'Config');
  vai(`Ogni ${OGNI_MINUTI_ORFANI} minuti`, 'Config');
  vai('Config', 'Sono gli orfani?');
  vai('Sono gli orfani?', 'Orfani: chiama il Pannello', 'Turno: chiama il Pannello');
  vai('Orfani: chiama il Pannello', "Orfani: com'è andata");
  vai('Turno: chiama il Pannello', "Turno: com'è andata");
  vai("Orfani: com'è andata", 'Da dire a Nicola?');
  vai("Turno: com'è andata", 'Da dire a Nicola?');
  vai('Da dire a Nicola?', 'Avvisa Nicola');
  nodi.push({ id: randomUUID(), name: 'Nota · Leggimi', type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: [0, -640],
    parameters: { width: 760, height: 380, content: [
      `## ${NOME_28B}`,
      '',
      `**Il turno.** Il lunedì alle 7:43 chiede al Pannello di dare all'AD il turno dei senior: ${QUANTI_DI_SERIE} senior (QUANTI nel Config, massimo 6) cercano lavoro da soli. Il compito passa dal «${NOME_28}», e i lavori trovati arrivano nella casella «Lavori trovati» dell'ufficio. CONVOCA = nomi separati da virgole, per chiamare qualcuno per nome (massimo 3). Un turno solo ogni 20 ore: se riparte, il Pannello non ne dà un secondo.`,
      '',
      `**Gli orfani.** Ogni ${OGNI_MINUTI_ORFANI} minuti chiede al Pannello di chiudere i compiti dell'ufficio rimasti senza risposta per più di un'ora. Scrive a Nicola solo quando ne chiude uno, o quando il controllo smette o riprende a funzionare.`,
      '',
      `**Prova e vero.** In MODALITA prova il Pannello risponde senza creare né chiudere niente, e non parte nessun messaggio. Il Pannello deve avere le rotte del turno e degli orfani (ad-mycity, dal 10/12/2026): prima, risponde 401 o 404.`,
      '',
      `**Credenziale.** La stessa del 28: «${NOME_SEGRETO_28}», col valore di N8N_COMPITI_SEGRETO.`,
      '',
      '**Generato** da `N8N/flussi/28b-turno-senior/costruisci.mjs`: le modifiche vanno fatte lì.',
    ].join('\n') } });
  return { name: NOME_28B, nodes: nodi, connections: collega, settings: impostazioni(errorWorkflow) };
}

export function controlla(w) {
  const problemi = controllaBase(w, { scrittureAmmesse: ['Orfani: chiama il Pannello', 'Turno: chiama il Pannello'] });
  for (const nome of ['Orfani: chiama il Pannello', 'Turno: chiama il Pannello']) {
    const n = w.nodes.find((x) => x.name === nome);
    if (!n) { problemi.push(`manca «${nome}»`); continue; }
    if (n.parameters.authentication !== 'genericCredentialType' || n.parameters.genericAuthType !== 'httpHeaderAuth') problemi.push(`«${nome}» non porta il segreto`);
    if (n.credentials?.httpHeaderAuth?.name !== NOME_SEGRETO_28) problemi.push(`«${nome}» non usa la credenziale del 28`);
    if (!String(n.parameters.url).startsWith("={{ $('Config').first().json.PANNELLO_URL }}/api/ufficio/")) problemi.push(`«${nome}» non chiama il Pannello del Config`);
    if (n.retryOnFail) problemi.push(`«${nome}» ritenta da solo`);
    // Il codice dopo legge il codice HTTP e il corpo: senza queste due, un 503 diventa un errore del nodo e il motivo si perde.
    const risposta = n.parameters.options?.response?.response || {};
    if (risposta.fullResponse !== true || risposta.neverError !== true) problemi.push(`«${nome}» non passa il codice e il corpo della risposta al passo dopo`);
    // Si scrive davvero solo con MODALITA «vero»: vuota o storta, resta una prova.
    if (!/\.trim\(\)\.toLowerCase\(\) !== 'vero'/.test(String(n.parameters.jsonBody))) problemi.push(`«${nome}» può scrivere davvero senza MODALITA «vero»`);
  }
  const orologio = w.nodes.find((n) => n.name === `Ogni ${OGNI_MINUTI_ORFANI} minuti`)?.parameters?.rule?.interval?.[0];
  if (orologio?.field !== 'minutes' || orologio?.minutesInterval !== OGNI_MINUTI_ORFANI) problemi.push(`gli orfani non girano ogni ${OGNI_MINUTI_ORFANI} minuti`);
  const cfg = w.nodes.find((n) => n.name === 'Config')?.parameters?.assignments?.assignments || [];
  const url = cfg.find((a) => a.name === 'PANNELLO_URL')?.value;
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(String(url || ''))) problemi.push('PANNELLO_URL non è un indirizzo https senza percorso');
  for (const n of w.nodes.filter((x) => x.type === 'n8n-nodes-base.httpRequest')) {
    if (/anthropic\.com/.test(JSON.stringify(n.parameters))) problemi.push(`«${n.name}» chiama l'API di Claude a pagamento`);
  }
  return problemi;
}

async function principale(argv) {
  const valore = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  let pezzi = { segreto: valore('--segreto') };
  let api = null;
  if (argv.includes('--manda')) {
    api = await import('../n8n-api.mjs');
    const p = await pezziDaN8n(api);
    // La credenziale è quella del 28: la stessa chiave che il Pannello controlla su tutte e tre le porte di n8n.
    const del28 = trovaFlusso(p.elenco, NOME_28)?.nodes?.find((n) => n.type === 'n8n-nodes-base.webhook')?.credentials?.httpHeaderAuth?.id;
    if (!pezzi.segreto && !del28) throw new Error(`Non trovo la credenziale «${NOME_SEGRETO_28}» nel «${NOME_28}»: passa --segreto <id>.`);
    pezzi = { ...pezzi, ...p, segreto: pezzi.segreto || del28 };
  }
  const w = costruisci({ ...pezzi, vero: argv.includes('--vero') });
  if (valore('--scrivi')) (await import('node:fs')).writeFileSync(valore('--scrivi'), JSON.stringify(w, null, 2));
  const problemi = controlla(w).filter((x) => api || !/credenziale|chat Telegram|99 · Avvisi errori/.test(x));
  if (problemi.length) { console.error('Il 28b non va bene:\n- ' + problemi.join('\n- ')); process.exit(1); }
  console.log(`28b costruito: ${w.nodes.length} nodi, controlli a posto.`);
  if (api) {
    const esito = await api.creaOAggiorna(w);
    console.log(`${esito.creato ? 'Creato' : 'Aggiornato'} su n8n: id ${esito.id}, ${esito.attivo ? 'ACCESO' : 'spento'}.`);
    await api.etichetta(esito.id, ['9x sistema']);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  principale(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}
