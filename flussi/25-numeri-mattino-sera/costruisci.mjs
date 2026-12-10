#!/usr/bin/env node
// 25 · NUMERI DEL MATTINO E DELLA SERA — il piano del mattino (06:00), il punto di mezzogiorno (12:00), il
// report della sera (18:00) e la review del venerdì (15:00) che faceva il server dell'AD
// (cervello/ritmo.sh mattino|mezzogiorno|sera|settimana), spento per sempre il 24/11.
//
// La parte meccanica la fa n8n: legge il database di MyCity in sola lettura e calcola i numeri con lo
// STESSO codice del 17 (17-analisi-marketplace/codice/calcola-numeri.js). Il testo lo scrive l'AD
// tramite il sotto-flusso «Chiedi all'AD» (sessione B, piano Max, nessuna API a pagamento). Se l'AD
// non risponde, a Nicola arrivano i soli numeri, detto chiaramente.
//
// MODALITA «prova» (di serie): calcola, NON accende l'AD (lavoro con «non_mandare») e non manda niente.
//
// Dal 10/12/2026 (Nicola: «sì, attacca il 98 al flusso dei numeri») alle 6 chiede anche la salute di n8n al
// flusso 98 e la mette in fondo al piano del mattino, come faceva il 17 alle 8:10. Con --manda il 98 si
// collega solo se su n8n legge con una chiave vera: senza chiave il 25 resta com'era e lo dice.
//
// Uso: N8N_API_KEY=… node flussi/25-numeri-mattino-sera/costruisci.mjs [--manda] [--vero] [--marketplace <id>] [--scrivi <path>]

import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { nodoConfig, letturaSupabase, condizione, nodoTelegram, nodoChiediAllAD, impostazioni, controllaBase, principaleComune } from '../comune.mjs';
import { LETTURE } from '../17-analisi-marketplace/costruisci.mjs';
import { NOME_98, haChiaveVera } from '../98-salute-n8n/costruisci.mjs';
import { trovaFlusso } from '../nomi.mjs';

// Il nome resta quello di prima: su n8n il flusso si ritrova per nome, cambiarlo ne farebbe un secondo.
export const NOME_25 = '25 · Numeri del mattino e della sera';
// Alle 6 il piano del mattino, alle 12 il punto di mezzogiorno (dal 9/12/2026), alle 18 il report della sera.
export const QUANDO_GIORNO = '0 6,12,18 * * *';
export const QUANDO_VENERDI = '0 15 * * 5';
export const TRIGGER_GIORNO = 'Alle 6, alle 12 e alle 18';
// Il nome lo legge «Prepara il lavoro» ($('Il venerdì alle 15').isExecuted): si cambia insieme.
export const TRIGGER_VENERDI = 'Il venerdì alle 15';
// Il nome lo legge «Componi il messaggio» ($('Chiedi la salute di n8n').isExecuted): si cambia insieme.
export const SALUTE_N8N = 'Chiedi la salute di n8n';
export const E_MATTINO = 'È il mattino?';
const QUI = dirname(fileURLToPath(import.meta.url));
const codice = (nome) => readFileSync(join(QUI, 'codice', nome), 'utf8');
const calcolo17 = () => readFileSync(join(QUI, '..', '17-analisi-marketplace', 'codice', 'calcola-numeri.js'), 'utf8');

export function costruisci({ telegram, chatId, marketplace, errorWorkflow, chiedi, salute, vero = false } = {}) {
  const pos = (i, riga = 0) => [i * 220, riga * 200];
  const nodi = [];
  const collega = {};
  const vai = (da, ...verso) => { collega[da] = { main: verso.map((v) => (v ? [{ node: v, type: 'main', index: 0 }] : [])) }; };
  nodi.push(
    { id: randomUUID(), name: TRIGGER_GIORNO, type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: pos(0, -2),
      parameters: { rule: { interval: [{ field: 'cronExpression', expression: QUANDO_GIORNO }] } } },
    // Dal 9/12/2026: la review del venerdì che faceva il server dell'AD (ritmo.sh settimana, venerdì alle 15).
    { id: randomUUID(), name: TRIGGER_VENERDI, type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: pos(0, -1),
      parameters: { rule: { interval: [{ field: 'cronExpression', expression: QUANDO_VENERDI }] } } },
    { id: randomUUID(), name: 'Avvia a mano', type: 'n8n-nodes-base.manualTrigger', typeVersion: 1, position: pos(0, 1), parameters: {} },
    nodoConfig([
      ['MODALITA', vero ? 'vero' : 'prova'],
      // vuoto = dall'ora (prima delle 10 mattino, prima delle 15 mezzogiorno, poi sera; il venerdì alle 15 la
      // review della settimana); «mattino», «mezzogiorno», «sera» o «settimana» per provarlo a mano.
      ['MOMENTO', ''],
      ['SUPABASE_URL', 'https://clmpyfvpvfjgeviworth.supabase.co'],
      ['SITO_URL', 'https://www.mycity-marketplace.com'],
      ['TELEGRAM_CHAT_ID', chatId || 'DA_IMPOSTARE'],
      // Le voci che il calcolo del 17 legge, con gli stessi valori del 17.
      ['NEGOZI_IN_ATTESA', 'c0b240c0-2a86-4218-9d0f-5154f08ff929:2026-11-30'],
      ['ORE_ORDINE_FERMO', 2], ['ORE_PAYOUT', 24], ['ORE_CARRELLO', 4], ['GIORNI_NEGOZIO_FERMO', 14],
      ['CALO_SOGLIA', 0.7], ['CALO_MEDIA_MINIMA', 3],
    ], pos(1)),
  );
  vai(TRIGGER_GIORNO, 'Config');
  vai(TRIGGER_VENERDI, 'Config');
  vai('Avvia a mano', 'Config');
  let prima = 'Config';
  let i = 2;
  for (const [nome, percorso] of LETTURE) { nodi.push(letturaSupabase(nome, percorso, pos(i++), marketplace)); vai(prima, nome); prima = nome; }
  const lead = letturaSupabase('Leggi i lead dei negozi', 'merchants_leads?select=*', pos(i++), marketplace);
  lead.parameters.method = 'HEAD';
  nodi.push(lead); vai(prima, lead.name); prima = lead.name;
  for (const [nome, percorso] of [['Guarda il sito', '/'], ['Guarda il controllo «pronto»', '/api/health/ready']]) {
    nodi.push({ id: randomUUID(), name: nome, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(i++), executeOnce: true, onError: 'continueRegularOutput',
      parameters: { method: 'GET', url: `={{ $('Config').first().json.SITO_URL }}${percorso}`,
        options: { response: { response: { fullResponse: true, neverError: true, responseFormat: 'text' } }, timeout: 20000 } } });
    vai(prima, nome); prima = nome;
  }
  nodi.push({ id: randomUUID(), name: 'Calcola i numeri', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(i++), parameters: { jsCode: calcolo17() } });
  vai(prima, 'Calcola i numeri');
  nodi.push({ id: randomUUID(), name: 'Prepara il lavoro', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(i++), parameters: { jsCode: codice('prepara-lavoro.js') } });
  vai('Calcola i numeri', 'Prepara il lavoro');
  nodi.push(nodoChiediAllAD('Chiedi il testo all’AD', chiedi, pos(i++)));
  vai('Prepara il lavoro', 'Chiedi il testo all’AD');
  // La salute di n8n (flusso 98) solo alle 6, e DOPO l'AD: «Chiedi all'AD» passa al sotto-flusso quello che riceve,
  // e col 98 davanti riceverebbe la salute al posto del lavoro. Se il 98 si guasta il messaggio parte lo stesso.
  if (salute) {
    nodi.push({ id: randomUUID(), name: E_MATTINO, type: 'n8n-nodes-base.if', typeVersion: 2.3, position: pos(i, -1),
      parameters: condizione("={{ $('Prepara il lavoro').first().json.dati.momento === 'mattino' }}") });
    // alwaysOutputData: se il 98 rendesse zero elementi, il messaggio partirebbe lo stesso (e direbbe che il 98 non ha risposto).
    nodi.push({ id: randomUUID(), name: SALUTE_N8N, type: 'n8n-nodes-base.executeWorkflow', typeVersion: 1.3, position: pos(i++, -2),
      onError: 'continueRegularOutput', alwaysOutputData: true,
      parameters: { source: 'database', workflowId: { __rl: true, mode: 'id', value: salute, cachedResultName: NOME_98 },
        workflowInputs: { mappingMode: 'defineBelow', value: {}, matchingColumns: [], schema: [], attemptToConvertTypes: false, convertFieldsToString: true },
        mode: 'once', options: { waitForSubWorkflow: true } } });
    vai('Chiedi il testo all’AD', E_MATTINO);
    vai(E_MATTINO, SALUTE_N8N, 'Componi il messaggio');
    vai(SALUTE_N8N, 'Componi il messaggio');
  } else {
    vai('Chiedi il testo all’AD', 'Componi il messaggio');
  }
  nodi.push({ id: randomUUID(), name: 'Componi il messaggio', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(i++), parameters: { jsCode: codice('componi.js') } });
  nodi.push({ id: randomUUID(), name: 'Da mandare?', type: 'n8n-nodes-base.if', typeVersion: 2.3, position: pos(i++),
    parameters: condizione("={{ $('Componi il messaggio').first().json.manda === true }}") });
  vai('Componi il messaggio', 'Da mandare?');
  nodi.push(nodoTelegram('Manda a Nicola', "={{ $('Componi il messaggio').first().json.messaggio }}", pos(i++, -1), telegram));
  vai('Da mandare?', 'Manda a Nicola');
  nodi.push({ id: randomUUID(), name: 'Nota · Leggimi', type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: [0, -600],
    parameters: { width: 760, height: 340, content: [
      '## 25 · Numeri del mattino e della sera',
      '',
      "**Cosa fa.** Alle 6 il piano del mattino, alle 12 il punto di mezzogiorno (solo se è cambiato qualcosa dal giro prima), alle 18 il report della sera, il venerdì alle 15 la review della settimana. I numeri li calcola il codice del 17 (sola lettura sul database); il testo lo scrive l'AD tramite «Chiedi all'AD». Se l'AD non risponde, arrivano i soli numeri.",
      '',
      "**MODALITA.** In «prova» calcola ma non accende l'AD e non manda niente. «vero» per accenderlo.",
      '',
      "**Salute di n8n.** Alle 6 chiede al 98 quali flussi girano e la mette in fondo al piano del mattino. Il 98 si collega solo quando ha la sua chiave «n8n - API (lettura)».",
      '',
      '**Generato** da `N8N/flussi/25-numeri-mattino-sera/costruisci.mjs`: il calcolo è quello del 17, si cambia lì.',
    ].join('\n') } });
  return { name: NOME_25, nodes: nodi, connections: collega, settings: impostazioni(errorWorkflow) };
}

// La salute di n8n è facoltativa: «Componi il messaggio» la cerca dentro un try, anche quando il nodo non c'è.
export const controlla = (w) => controllaBase(w).filter((p) => !p.includes(`cita «${SALUTE_N8N}»`));

/** L'id del 98 da chiamare: solo se su n8n c'è e legge con una chiave vera, altrimenti nessuno. */
export function saluteDa(elenco) {
  const f98 = trovaFlusso(elenco || [], NOME_98);
  return f98 && haChiaveVera(f98) ? f98.id : undefined;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const conSalute = (pezzi) => {
    if (!pezzi.elenco) return costruisci(pezzi);
    const salute = saluteDa(pezzi.elenco);
    console.log(salute
      ? `Il 98 ha la sua chiave: alle 6 il 25 chiede la salute di n8n.`
      : `Il 98 non c'è o non ha ancora la chiave «n8n - API (lettura)»: il 25 parte senza la salute di n8n.`);
    return costruisci({ ...pezzi, salute });
  };
  principaleComune(process.argv.slice(2), { nome: '25', costruisci: conSalute, controlla, conMarketplace: true, famiglia: '2x marketplace' })
    .catch((e) => { console.error(e.message); process.exit(1); });
}
