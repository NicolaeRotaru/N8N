#!/usr/bin/env node
// 32 · ARCHIVIA CLIENTE — quando un'attività non diventa cliente, si archivia: non si cancella niente.
//
// 29/11/2026 — Nicola, verso le 15:35: «un'attività che non diventa cliente, o che smette, si archivia, non si
// cancella. Il lavoro fatto si tiene per riusarlo e per imparare.» Nel sito c'è il tasto «Archivia» (repository
// mycity, POST /api/admin/users/[id]/archivia): avvisa questo flusso, che spegne il cliente anche qui.
//
// Cosa fa, su una richiesta { tipo: 'archivia' | 'riapri', attivita: { id, nome }, chiave?, motivo?, nota? }:
//   · scheda Clienti: trova la riga (per id MyCity, poi per chiave, poi per nome se è uno solo); attivo = no,
//     risposte_automatiche = no, stato = archiviato, archiviato_il; quello che c'era prima in prima_dell_archivio.
//     Le colonne nuove (id_mycity, stato, archiviato_il, riaperto_il, prima_dell_archivio) vanno IN FONDO;
//     nessuna colonna si rinomina o si sposta. L'id MyCity si scrive se manca;
//   · Calendario: i contenuti del cliente non ancora usciti passano ad «archiviato», con lo stato di prima
//     nella nota; il flusso 01 pubblica solo gli «approvato», quindi non escono più;
//   · Drive: la cartella del cliente (dalla colonna cartella_drive) si sposta in «Archivio clienti», sotto
//     CARTELLA_RADICE_CLIENTI. Cambiano solo i genitori: niente si cancella mai. L'archivio si crea la prima volta;
//   · un messaggio a Nicola su Telegram.
// «Riapri» fa il contrario e rimette i valori di prima.
//
// Nasce SPENTO e in MODALITA = prova (legge tutto, non scrive, racconta su Telegram cosa farebbe). Il segreto
// dell'indirizzo è la credenziale «MyCity - Segreto nuovo cliente», la stessa del flusso 26: nel sito
// N8N_ARCHIVIO_SEGRETO, se manca, prende N8N_NUOVO_CLIENTE_SEGRETO.
//
// Uso: N8N_API_KEY=… node flussi/32-archivia-cliente/costruisci.mjs --manda [--vero]
//      node flussi/32-archivia-cliente/costruisci.mjs --scrivi <file.json>
//   --manda   prende chat, foglio, radice di Drive e credenziali dal flusso 26 su n8n, e carica il 32 (spento)
//   --vero    MODALITA = vero (scrive davvero); senza, resta «prova» — o resta com'è se il 32 su n8n è già vero

import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { NOMI, trovaFlusso } from '../nomi.mjs';

export const NOME_32 = NOMI.archiviaCliente;
export const PERCORSO = 'mycity-archivia-cliente';
export const NOME_ARCHIVIO = 'Archivio clienti';
const QUI = dirname(fileURLToPath(import.meta.url));
const codice = (nome) => readFileSync(join(QUI, 'codice', nome), 'utf8');
const CFG = "$('Config').first().json";
const TROVA = "$('Trova il cliente').first().json";
const DECIDI = "$('Decidi lo spostamento').first().json";
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const SEGNAPOSTO = (name) => ({ id: 'DA_IMPOSTARE', name });

export function costruisci({ telegram, sheets, drive, segreto, chatId, sheetId, radice, modalita = 'prova' } = {}) {
  const pos = (i, riga = 0) => [i * 220, riga * 200];
  const nodi = [];
  const collega = {};
  const vai = (da, ...verso) => { collega[da] = { main: verso.map((v) => (v ? [{ node: v, type: 'main', index: 0 }] : [])) }; };
  const credSheets = { googleSheetsOAuth2Api: sheets || SEGNAPOSTO('Google Sheets - Agenzia') };
  const credDrive = { googleDriveOAuth2Api: drive || SEGNAPOSTO('Google Drive - Agenzia') };
  const se = (nome, posizione, expr) => ({ id: randomUUID(), name: nome, type: 'n8n-nodes-base.if', typeVersion: 2.3, position: posizione,
    executeOnce: true,
    parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 3 },
      conditions: [{ id: randomUUID(), leftValue: expr, rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
      combinator: 'and' }, looseTypeValidation: true, options: {} } });
  const codiceNodo = (nome, file, posizione) => ({ id: randomUUID(), name: nome, type: 'n8n-nodes-base.code', typeVersion: 2, position: posizione,
    executeOnce: true, parameters: { jsCode: codice(file) } });
  // Le chiamate a Google: mai un errore che ferma il flusso; la risposta intera (statusCode) la legge il codice.
  const http = (nome, posizione, { metodo = 'GET', url, cred, query = [], corpo, intera = true }) => ({
    id: randomUUID(), name: nome, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: posizione,
    executeOnce: true, alwaysOutputData: true, onError: 'continueRegularOutput',
    parameters: { method: metodo, url, authentication: 'predefinedCredentialType',
      nodeCredentialType: Object.keys(cred)[0],
      ...(query.length ? { sendQuery: true, queryParameters: { parameters: query.map(([name, value]) => ({ name, value })) } } : {}),
      ...(corpo ? { sendBody: true, specifyBody: 'json', jsonBody: corpo } : {}),
      options: { timeout: 30000, ...(intera ? { response: { response: { fullResponse: true, neverError: true } } } : {}) } },
    credentials: cred });

  nodi.push(
    { id: randomUUID(), name: 'Dal sito', type: 'n8n-nodes-base.webhook', typeVersion: 2, position: pos(0), webhookId: randomUUID(),
      parameters: { httpMethod: 'POST', path: PERCORSO, authentication: 'headerAuth', responseMode: 'onReceived', options: {} },
      credentials: { httpHeaderAuth: segreto || SEGNAPOSTO('MyCity - Segreto nuovo cliente') } },
    { id: randomUUID(), name: 'Config', type: 'n8n-nodes-base.set', typeVersion: 3.4, position: pos(1), executeOnce: true,
      parameters: { mode: 'manual', includeOtherFields: false, options: {}, assignments: { assignments: [
        ['SHEET_ID', sheetId || 'DA_IMPOSTARE'],
        ['TELEGRAM_CHAT_ID', chatId || 'DA_IMPOSTARE'],
        ['CARTELLA_RADICE_CLIENTI', radice || ''],
        // «vero» scrive davvero; qualunque altro valore è una prova: legge tutto, non scrive, racconta.
        ['MODALITA', modalita],
      ].map(([name, value]) => ({ id: randomUUID(), name, value, type: 'string' })) } } },
    codiceNodo('Leggi la richiesta', 'richiesta.js', pos(2)),
    se('Richiesta valida?', pos(3), '={{ $json.ok }}'),
    http('Leggi Clienti', pos(4, -1), { url: `=${SHEETS}/{{ ${CFG}.SHEET_ID }}/values/Clienti`, cred: credSheets, intera: false }),
    http('Leggi le schede', pos(5, -2), { url: `=${SHEETS}/{{ ${CFG}.SHEET_ID }}`, cred: credSheets, intera: false,
      query: [['fields', 'sheets.properties(sheetId,title,gridProperties.columnCount)']] }),
    http('Leggi Calendario', pos(5, -1), { url: `=${SHEETS}/{{ ${CFG}.SHEET_ID }}/values/Calendario`, cred: credSheets, intera: false }),
    codiceNodo('Trova il cliente', 'trova.js', pos(6, -1)),
    se('Trovato?', pos(7, -1), '={{ $json.trovata }}'),
    se("C'è la cartella?", pos(8, -2), `={{ !!${TROVA}.cartella_id && !${TROVA}.gia && !!${CFG}.CARTELLA_RADICE_CLIENTI }}`),
    http('Leggi la cartella', pos(9, -3), { url: `=${DRIVE}/{{ ${TROVA}.cartella_id }}`, cred: credDrive,
      query: [['fields', 'id,name,parents,trashed'], ['supportsAllDrives', 'true']] }),
    http("Cerca l'archivio", pos(10, -3), { url: DRIVE, cred: credDrive, query: [
      ['q', `={{ "name = '${NOME_ARCHIVIO}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false and '" + ${CFG}.CARTELLA_RADICE_CLIENTI + "' in parents" }}`],
      ['fields', 'files(id,name)'], ['supportsAllDrives', 'true'], ['includeItemsFromAllDrives', 'true']] }),
    codiceNodo('Decidi lo spostamento', 'cartella.js', pos(11, -2)),
    se('Si scrive davvero?', pos(12, -2), `={{ String(${CFG}.MODALITA).trim().toLowerCase() === 'vero' }}`),
    se('Ci sono celle?', pos(13, -3), `={{ !!${TROVA}.corpo }}`),
    se('Allargo la scheda?', pos(13, -4), `={{ !!${TROVA}.allarga }}`),
    http('Allarga la scheda', pos(13, -5), { metodo: 'POST', url: `=${SHEETS}/{{ ${CFG}.SHEET_ID }}:batchUpdate`, cred: credSheets,
      corpo: `={{ JSON.stringify(${TROVA}.allarga) }}` }),
    http('Scrivi nel foglio', pos(14, -4), { metodo: 'POST', url: `=${SHEETS}/{{ ${CFG}.SHEET_ID }}/values:batchUpdate`, cred: credSheets,
      corpo: `={{ JSON.stringify(${TROVA}.corpo) }}` }),
    // 29/11 (prova vera) — Il foglio non scritto e la cartella spostata lo stesso: le due cose non devono
    // separarsi. Si sposta solo se il foglio è stato scritto (o non c'era niente da scrivere).
    se('Sposto?', pos(15, -3), `={{ ${DECIDI}.sposta && (!$('Scrivi nel foglio').isExecuted || $('Scrivi nel foglio').first().json.statusCode === 200) }}`),
    se("Creo l'archivio?", pos(16, -4), `={{ ${DECIDI}.crea_archivio }}`),
    http("Crea l'archivio", pos(17, -5), { metodo: 'POST', url: DRIVE, cred: credDrive, query: [['supportsAllDrives', 'true'], ['fields', 'id,name']],
      corpo: `={{ JSON.stringify({ name: '${NOME_ARCHIVIO}', mimeType: 'application/vnd.google-apps.folder', parents: [${CFG}.CARTELLA_RADICE_CLIENTI] }) }}` }),
    // Senza la cartella di arrivo non si toglie il genitore: la cartella resterebbe senza casa.
    se('So dove metterla?', pos(18, -4),
      `={{ !!(${DECIDI}.aggiungi || ($('Crea l\\'archivio').isExecuted && (($('Crea l\\'archivio').first().json.body || {}).id))) }}`),
    http('Sposta la cartella', pos(19, -4), { metodo: 'PATCH', url: `=${DRIVE}/{{ ${DECIDI}.cartella_id }}`, cred: credDrive,
      query: [
        ['addParents', `={{ ${DECIDI}.aggiungi || ($('Crea l\\'archivio').first().json.body || {}).id }}`],
        ['removeParents', `={{ ${DECIDI}.togli }}`],
        ['supportsAllDrives', 'true'], ['fields', 'id,parents']],
      corpo: `={{ JSON.stringify({ appProperties: { archiviato_il: $('Leggi la richiesta').first().json.tipo === 'archivia' ? $now.toISO() : '' } }) }}` }),
    codiceNodo('Scrivi a Nicola', 'messaggio.js', pos(20)),
    { id: randomUUID(), name: 'Manda a Nicola', type: 'n8n-nodes-base.telegram', typeVersion: 1.2, position: pos(21), executeOnce: true,
      onError: 'continueRegularOutput',
      parameters: { resource: 'message', operation: 'sendMessage', chatId: `={{ ${CFG}.TELEGRAM_CHAT_ID }}`, text: '={{ $json.messaggio }}',
        additionalFields: { appendAttribution: false, parse_mode: 'HTML', disable_web_page_preview: true } },
      credentials: { telegramApi: telegram || SEGNAPOSTO('Telegram - Bot agenzia') } },
  );
  vai('Dal sito', 'Config');
  vai('Config', 'Leggi la richiesta');
  vai('Leggi la richiesta', 'Richiesta valida?');
  vai('Richiesta valida?', 'Leggi Clienti', 'Scrivi a Nicola');
  vai('Leggi Clienti', 'Leggi le schede');
  vai('Leggi le schede', 'Leggi Calendario');
  vai('Leggi Calendario', 'Trova il cliente');
  vai('Trova il cliente', 'Trovato?');
  vai('Trovato?', "C'è la cartella?", 'Scrivi a Nicola');
  vai("C'è la cartella?", 'Leggi la cartella', 'Decidi lo spostamento');
  vai('Leggi la cartella', "Cerca l'archivio");
  vai("Cerca l'archivio", 'Decidi lo spostamento');
  vai('Decidi lo spostamento', 'Si scrive davvero?');
  vai('Si scrive davvero?', 'Ci sono celle?', 'Scrivi a Nicola');
  vai('Ci sono celle?', 'Allargo la scheda?', 'Sposto?');
  vai('Allargo la scheda?', 'Allarga la scheda', 'Scrivi nel foglio');
  vai('Allarga la scheda', 'Scrivi nel foglio');
  vai('Scrivi nel foglio', 'Sposto?');
  vai('Sposto?', "Creo l'archivio?", 'Scrivi a Nicola');
  vai("Creo l'archivio?", "Crea l'archivio", 'So dove metterla?');
  vai("Crea l'archivio", 'So dove metterla?');
  vai('So dove metterla?', 'Sposta la cartella', 'Scrivi a Nicola');
  vai('Sposta la cartella', 'Scrivi a Nicola');
  vai('Scrivi a Nicola', 'Manda a Nicola');
  nodi.push({ id: randomUUID(), name: 'Nota · Leggimi', type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: [0, -1200],
    parameters: { width: 820, height: 460, content: [
      '## 32 · Archivia cliente',
      '',
      "**Cosa fa.** Quando nel sito si preme «Archivia» (o «Riapri»), spegne il cliente anche qui senza cancellare niente: nella scheda Clienti attivo = no, risposte_automatiche = no, stato = archiviato; nel Calendario i contenuti non ancora usciti passano ad «archiviato»; su Drive la cartella va in «Archivio clienti». Poi scrive a Nicola. «Riapri» rimette i valori di prima.",
      '',
      '**A mano**, per un cliente che nel sito non c\'è più: POST all\'indirizzo con { "tipo": "archivia", "chiave": "<colonna cliente>" } e l\'intestazione del segreto.',
      '',
      '**MODALITA** nel Config: «vero» scrive; altrimenti è una prova (legge, non scrive, racconta su Telegram).',
      '',
      '**Generato** da `N8N/flussi/32-archivia-cliente/costruisci.mjs`: le modifiche vanno fatte lì.',
    ].join('\n') } });

  return {
    name: NOME_32, nodes: nodi, connections: collega,
    settings: { executionOrder: 'v1', timezone: 'Europe/Rome', saveManualExecutions: true, saveDataErrorExecution: 'all',
      saveDataSuccessExecution: 'all', callerPolicy: 'workflowsFromSameOwner',
      // Le prove del 29/11 girano dal collegamento MCP di n8n (execute_workflow): senza, n8n lo rifiuta.
      availableInMCP: true },
  };
}

/** La credenziale del nodo webhook di un flusso (il segreto dell'indirizzo), mai un'altra dello stesso tipo. */
export function segretoDelWebhook(w) {
  const c = (w.nodes || []).find((n) => n.type === 'n8n-nodes-base.webhook')?.credentials?.httpHeaderAuth;
  if (!c) throw new Error('Nel flusso 26 il webhook non ha la credenziale del segreto: non indovino quale usare.');
  return c;
}

/** I problemi del flusso costruito (vuoto = a posto). */
export function controlla(w) {
  const problemi = [];
  const nomi = new Set(w.nodes.map((n) => n.name));
  if (nomi.size !== w.nodes.length) problemi.push('due nodi con lo stesso nome');
  for (const n of w.nodes) {
    const s = JSON.stringify(n.parameters || {});
    for (const m of s.matchAll(/\$\(\\"(.+?)\\"\)|\$\('((?:[^'\\]|\\\\')+)'\)/g)) {
      const citato = (m[1] ?? m[2]).replace(/\\\\'/g, "'");
      if (!nomi.has(citato)) problemi.push(`«${n.name}» cita «${citato}», che non esiste`);
    }
    if (n.type === 'n8n-nodes-base.httpRequest') {
      const url = String(n.parameters.url).replace(/^=/, '');
      if (!url.startsWith(SHEETS) && !url.startsWith(DRIVE)) problemi.push(`«${n.name}» chiama un indirizzo che non è Google Sheets o Drive`);
      // Mai cancellare: né DELETE, né il cestino, né «clear» delle celle.
      if (n.parameters.method === 'DELETE' || /trashed["']?\s*:\s*true|:clear|batchClear/.test(s)) problemi.push(`«${n.name}» cancella`);
    }
    if (n.type === 'n8n-nodes-base.googleDrive' || n.type === 'n8n-nodes-base.googleSheets') problemi.push(`«${n.name}»: qui si usa solo l'API, con le operazioni controllate`);
    for (const c of Object.values(n.credentials || {})) if (c.id === 'DA_IMPOSTARE') problemi.push(`«${n.name}» non ha la credenziale`);
  }
  for (const [da, uscite] of Object.entries(w.connections)) {
    if (!nomi.has(da)) problemi.push(`collegamento da un nodo che non esiste: «${da}»`);
    for (const ramo of uscite.main || []) for (const v of ramo || []) if (!nomi.has(v.node)) problemi.push(`collegamento verso «${v.node}», che non esiste`);
  }
  const cfg = Object.fromEntries(w.nodes.find((n) => n.name === 'Config').parameters.assignments.assignments.map((a) => [a.name, a.value]));
  if (cfg.SHEET_ID === 'DA_IMPOSTARE') problemi.push('manca il foglio (SHEET_ID)');
  if (cfg.TELEGRAM_CHAT_ID === 'DA_IMPOSTARE') problemi.push('manca la chat Telegram di Nicola');
  return problemi;
}

async function principale(argv) {
  const valore = (nome) => { const i = argv.indexOf(nome); return i >= 0 ? argv[i + 1] : undefined; };
  let pezzi = {};
  let api = null;
  if (argv.includes('--manda')) {
    api = await import('../n8n-api.mjs');
    const tutti = await api.elencoFlussi();
    const f26 = trovaFlusso(tutti, NOMI.nuovoClienteDaMyCity);
    if (!f26) throw new Error('Non trovo il flusso 26 su n8n: da lì prendo foglio, chat, radice di Drive e credenziali.');
    const w26 = await api.leggiFlusso(f26.id);
    const cfg = Object.fromEntries((w26.nodes.find((n) => n.name === 'Config')?.parameters?.assignments?.assignments || []).map((a) => [a.name, String(a.value ?? '')]));
    const cred = (tipo) => w26.nodes.map((n) => n.credentials?.[tipo]).find(Boolean);
    const gia = trovaFlusso(tutti, NOME_32);
    const modGia = gia ? (await api.leggiFlusso(gia.id)).nodes.find((n) => n.name === 'Config')?.parameters?.assignments?.assignments?.find((a) => a.name === 'MODALITA')?.value : undefined;
    pezzi = { sheetId: cfg.SHEET_ID, chatId: cfg.TELEGRAM_CHAT_ID, radice: cfg.CARTELLA_RADICE_CLIENTI,
      telegram: cred('telegramApi'), sheets: cred('googleSheetsOAuth2Api'), drive: cred('googleDriveOAuth2Api'),
      // Il segreto è quello del WEBHOOK del 26, non il primo «Header Auth» del flusso: nel 26 ce ne sono altri
      // (la scheda al sito, le chiavi delle fonti). Collaudo del 29/11.
      segreto: segretoDelWebhook(w26),
      modalita: argv.includes('--vero') ? 'vero' : (modGia || 'prova') };
  }
  const w = costruisci(pezzi);
  if (valore('--scrivi')) writeFileSync(valore('--scrivi'), JSON.stringify(w, null, 2));
  const completo = argv.includes('--manda');
  const problemi = controlla(w).filter((p) => completo || !/credenziale|chat Telegram|SHEET_ID/.test(p));
  if (problemi.length) { console.error('Il 32 non va bene:\n- ' + problemi.join('\n- ')); process.exit(1); }
  console.log(`32 costruito: ${w.nodes.length} nodi, controlli a posto.`);
  if (api) {
    const esito = await api.creaOAggiorna(w);
    console.log(`${esito.creato ? 'Creato' : 'Aggiornato'} su n8n: id ${esito.id}, ${esito.attivo ? 'ACCESO' : 'spento'}, MODALITA ${pezzi.modalita}.`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  principale(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}
