#!/usr/bin/env node
// 16 · ATTIVITÀ DA VISITARE — la macchina che trova i clienti di MyCity.
//
// Nicola, 27/11/2026: «sei in grado di creare anche una macchina che trova clienti per mycity?» … «fallo».
// Il buco che chiude: c'era la scheda del cliente (14, l'agente incolla il link di Google Maps) e c'era il
// preventivo (20), ma nessuno trovava le attività da visitare e le metteva in fila. La regola era già scritta e
// mai eseguita (ad-mycity registro-fatti: negozi.ingresso — «la squadra mappa tutti i negozi di fresco entro
// 5 km e li mette in fila per chi conviene di più», col dossier completo sui primi della fila). I dossier erano 10
// a settimana; dal 28/11/2026 sono 30, i più prioritari (Nicola: «30 dossier a settimana di quelli prioritari»).
//
// Ogni lunedì alle 7:10: chiede alla mappa libera (OpenStreetMap, servizio Overpass: gratis, licenza ODbL) le
// attività entro 5 km da Pane Quotidiano; toglie catene, categorie dove MyCity non entra, doppioni, negozi già
// su MyCity (sola lettura) e attività già proposte; le mette in fila; sulle prime 30 chiede all'AD il dossier
// (90 · Chiedi all'AD, piano Max, nessuna API a pagamento); manda la lista a Nicola su Telegram e la scrive
// nella tabella «Attività da visitare», dove chi visita segna lo stato.
//
// Dal 29/11/2026 parla anche con la mappa dei clienti del sito (pagina /agente/clienti, migrazione 999i del sito):
// prima di «Metti in fila» rilegge da lì gli stati (chi è preso da un agente, visitato, escluso), e alla fine gli
// manda tutta la fila con le posizioni. Lo stato si segna sul sito, non più a mano nella tabella. Se il sito non
// risponde il flusso va avanti come prima: Telegram e la tabella non dipendono dal sito.
//
// Trova e prepara, non scrive mai alle attività: il primo contatto lo fa una persona (privacy, art. 130 del
// Codice; regole di WhatsApp; CONTESTO_BUSINESS §4.8).
//
// Uso: N8N_API_KEY=… node flussi/16-attivita-da-visitare/costruisci.mjs [--manda] [--vero] [--scrivi <path>] [--segreto-sito <id>]
//   --segreto-sito  l'id della credenziale «Header Auth» «MyCity · clienti da visitare» (intestazione x-mycity-segreto,
//                   lo stesso valore di N8N_CLIENTI_DA_VISITARE_SEGRETO su Vercel). Senza, la si riprende dal 16 già
//                   su n8n; se non c'è nemmeno lì, --manda si ferma: la credenziale la crea Nicola su n8n.

import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { nodoConfig, condizione, nodoTelegram, nodoChiediAllAD, letturaSupabase, impostazioni, controllaBase, principaleComune } from '../comune.mjs';
import { NOMI, trovaFlusso } from '../nomi.mjs';

export const NOME_16 = NOMI.attivitaDaVisitare;
export const TABELLA = 'Attività da visitare';
export const TABELLA_ID = 'ym5WaeuBbBf0ZuQe';
// La credenziale della porta del sito: Header Auth, intestazione x-mycity-segreto. Il valore sta solo su n8n e su Vercel.
export const NOME_SEGRETO_SITO = 'MyCity · clienti da visitare';
export const PORTA_SITO = '/api/agenzia/clienti-da-visitare';
const QUI = dirname(fileURLToPath(import.meta.url));
const codice = (nome) => readFileSync(join(QUI, 'codice', nome), 'utf8');

// Il centro: Pane Quotidiano, Via Calzolai 25 (ad-mycity registro-fatti: negozio.faro). Il listino: registro-fatti
// sdg.abbonamenti (26/11, il più recente), sdg.pagamento e pricing.commissione al 27/11/2026 — se cambiano lì, si cambia qui.
export const CONFIG_16 = {
  CENTRO_NOME: 'Pane Quotidiano (Via Calzolai 25)',
  CENTRO_LAT: 45.0529,
  CENTRO_LON: 9.6917,
  RAGGIO_M: 5000,
  QUANTE_A_SETTIMANA: 30,
  // Dal 28/11/2026: i dossier si chiedono all'AD a giri di 10 (con 30 in una richiesta tornavano vuoti). Forni e
  // panetterie: fuori dal 28/11, di nuovo dentro dal 1/12/2026 (Nicola: con MyCity gratis si inseriscono tutte le
  // attività). ESCLUDI_FORNI = true li toglierebbe di nuovo.
  DOSSIER_PER_GIRO: 10,
  ESCLUDI_FORNI: 'false',
  OVERPASS_URL: 'https://overpass-api.de/api/interpreter',
  // La mappa dei clienti da visitare del sito (dal 29/11/2026): lì si leggono gli stati e si manda la fila.
  SITO_URL: 'https://www.mycity-marketplace.com',
  LISTINO: 'Vetrina su MyCity: il 10% sui prodotti venduti tramite il sito. ' +
    'Tre abbonamenti mensili ai servizi di MyCity, fatti col partner SDG (foto e video, social, sito web, scheda Google, in misura crescente): ' +
    'Base 100 €, Business 200 €, Premium 300 € al mese. Primo mese a metà prezzo, nessun vincolo, disdetta con 30 giorni di preavviso; per ora si pagano in contanti, di persona.',
};

const tabella = () => ({ __rl: true, mode: 'id', value: TABELLA_ID, cachedResultName: TABELLA });
const COLONNE = [['osm', 'string'], ['settimana', 'string'], ['proposta_il', 'string'], ['nome', 'string'], ['tipo', 'string'], ['segmento', 'string'],
  ['indirizzo', 'string'], ['telefono', 'string'], ['sito', 'string'], ['distanza_m', 'number'], ['punteggio', 'number'], ['perche', 'string'],
  ['offerta', 'string'], ['mappa', 'string'], ['dossier', 'string'], ['stato', 'string'], ['esito', 'string']];

export function costruisci({ telegram, chatId, errorWorkflow, chiedi, marketplace, segretoSito, vero = false } = {}) {
  const pos = (i, riga = 0) => [i * 220, riga * 200];
  const nodi = [];
  const collega = {};
  const vai = (da, ...verso) => { collega[da] = { main: [verso.filter(Boolean).map((v) => ({ node: v, type: 'main', index: 0 }))] }; };
  const credSito = { httpHeaderAuth: { id: segretoSito || 'DA_IMPOSTARE', name: NOME_SEGRETO_SITO } };
  const urlSito = `={{ $('Config').first().json.SITO_URL }}${PORTA_SITO}`;
  nodi.push(
    { id: randomUUID(), name: 'Ogni lunedì alle 7:10', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: pos(0, -1),
      parameters: { rule: { interval: [{ field: 'cronExpression', expression: '10 7 * * 1' }] } } },
    { id: randomUUID(), name: 'Avvia a mano', type: 'n8n-nodes-base.manualTrigger', typeVersion: 1, position: pos(0, 1), parameters: {} },
    nodoConfig([['MODALITA', vero ? 'vero' : 'prova'], ['TELEGRAM_CHAT_ID', chatId || 'DA_IMPOSTARE'], ['SUPABASE_URL', 'https://clmpyfvpvfjgeviworth.supabase.co'],
      ...Object.entries(CONFIG_16)], pos(1)),
    { id: randomUUID(), name: 'Prepara la domanda', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(2), parameters: { jsCode: codice('prepara-domanda.js') } },
    // Senza neverError un 429 o un 504 di Overpass è un errore del nodo: così la riprova scatta davvero (collaudo m8).
    // Dopo 3 tentativi esce un elemento con `error`, che «Metti in fila» legge come «mappa non letta».
    { id: randomUUID(), name: 'Chiedi alla mappa', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(3),
      onError: 'continueRegularOutput', retryOnFail: true, maxTries: 3, waitBetweenTries: 5000,
      parameters: { method: 'GET', url: '={{ $json.url }}', sendHeaders: true,
        headerParameters: { parameters: [{ name: 'User-Agent', value: 'MyCity-Piacenza/1.0 (attivita-da-visitare; n8n)' }, { name: 'Accept', value: 'application/json' }] },
        options: { response: { response: { fullResponse: true, neverError: false, responseFormat: 'text' } }, timeout: 150000 } } },
    letturaSupabase('Leggi i negozi di MyCity', 'profiles?select=id,store_name,approval_status&role=eq.seller&limit=10000', pos(4), marketplace),
    { id: randomUUID(), name: 'Leggi le attività già proposte', type: 'n8n-nodes-base.dataTable', typeVersion: 1.1, position: pos(5), alwaysOutputData: true, executeOnce: true,
      // Niente onError: se la tabella non risponde il flusso si ferma e il «99 · Avvisi errori» avvisa Nicola. Con «continua»
      // n8n passerebbe avanti l'uscita del nodo prima, e le attività già proposte tornerebbero in fila (ricollaudo m7).
      parameters: { resource: 'row', operation: 'get', dataTableId: tabella(), returnAll: true } },
    // Gli stati dalla mappa del sito. Con «continua» e neverError il sito giù non ferma niente: «Metti in fila» legge il
    // codice di risposta e, se non è 200 con ok, fa come prima con la tabella n8n (e il messaggio lo dice).
    { id: randomUUID(), name: 'Leggi gli stati dal sito', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(5.5, 1),
      executeOnce: true, onError: 'continueRegularOutput', retryOnFail: true, maxTries: 2, waitBetweenTries: 3000,
      parameters: { method: 'GET', url: urlSito, authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
        options: { response: { response: { fullResponse: true, neverError: true } }, timeout: 20000 } },
      credentials: credSito },
    { id: randomUUID(), name: 'Metti in fila', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(6), executeOnce: true, parameters: { jsCode: codice('metti-in-fila.js') } },
    { id: randomUUID(), name: 'Prepara il lavoro', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(7), parameters: { jsCode: codice('prepara-lavoro.js') } },
    // Tre giri da 10 in fila, una chiamata alla volta (mode «once»). Non «each»: il 90 aspetta la routine con un Wait, e
    // con più chiamate insieme n8n riprende il flusso alla prima risposta e perde le altre (esecuzione 4634, 28/11/2026).
    // executeOnce: al primo giro va solo il primo lavoro; gli altri li passano «Secondo giro» e «Terzo giro».
    { ...nodoChiediAllAD('Chiedi all’AD i dossier', chiedi, pos(8)), executeOnce: true },
    { id: randomUUID(), name: 'Secondo giro', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(8, 1), executeOnce: true, parameters: { jsCode: codice('giro-dopo.js').replace('__GIRO__', '2') } },
    { ...nodoChiediAllAD('Chiedi all’AD · giro 2', chiedi, pos(9, 1)), executeOnce: true },
    { id: randomUUID(), name: 'Terzo giro', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(8, 2), executeOnce: true, parameters: { jsCode: codice('giro-dopo.js').replace('__GIRO__', '3') } },
    { ...nodoChiediAllAD('Chiedi all’AD · giro 3', chiedi, pos(9, 2)), executeOnce: true },
    { id: randomUUID(), name: 'Componi i messaggi', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(9), executeOnce: true, parameters: { jsCode: codice('componi.js') } },
    { id: randomUUID(), name: 'Da mandare?', type: 'n8n-nodes-base.if', typeVersion: 2.3, position: pos(10, -1),
      parameters: condizione('={{ $json.manda === true }}') },
    nodoTelegram('Manda a Nicola', '={{ $json.messaggio }}', pos(11, -1), telegram),
    { id: randomUUID(), name: 'Righe per la tabella', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(10, 1), executeOnce: true, parameters: { jsCode: codice('righe-tabella.js') } },
    { id: randomUUID(), name: 'Scrivi nella tabella', type: 'n8n-nodes-base.dataTable', typeVersion: 1.1, position: pos(11, 1), retryOnFail: true, maxTries: 3, waitBetweenTries: 2000,
      parameters: { resource: 'row', operation: 'insert', dataTableId: tabella(),
        columns: { mappingMode: 'autoMapInputData', value: {}, matchingColumns: [],
          schema: COLONNE.map(([id, type]) => ({ id, displayName: id, required: false, defaultMatch: false, display: true, type, canBeUsedToMatch: true })),
          attemptToConvertTypes: false, convertFieldsToString: false }, options: {} } },
    // Il ramo del sito sta più in basso degli altri due: n8n fa i rami di un'uscita dall'alto in basso, così Telegram e
    // la tabella partono prima, e «Fila per il sito» trova già il dossier in «Righe per la tabella».
    { id: randomUUID(), name: 'Fila per il sito', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(10, 2), executeOnce: true, parameters: { jsCode: codice('fila-sito.js') } },
    // Se il sito non prende la fila, Telegram e la tabella sono già andati: «continua», e la mappa resta com'era.
    // Senza neverError un 5xx è un errore e la riprova scatta; rimandare è innocuo (stesso giro, stesse righe).
    { id: randomUUID(), name: 'Manda la fila al sito', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(11, 2),
      onError: 'continueRegularOutput', retryOnFail: true, maxTries: 2, waitBetweenTries: 5000,
      parameters: { method: 'POST', url: urlSito, authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
        sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json.corpo) }}',
        options: { response: { response: { fullResponse: true, neverError: false } }, timeout: 60000 } },
      credentials: credSito },
  );
  const fila = ['Config', 'Prepara la domanda', 'Chiedi alla mappa', 'Leggi i negozi di MyCity', 'Leggi le attività già proposte', 'Leggi gli stati dal sito', 'Metti in fila', 'Prepara il lavoro', 'Chiedi all’AD i dossier', 'Secondo giro', 'Chiedi all’AD · giro 2', 'Terzo giro', 'Chiedi all’AD · giro 3', 'Componi i messaggi'];
  vai('Ogni lunedì alle 7:10', 'Config');
  vai('Avvia a mano', 'Config');
  for (let k = 0; k < fila.length - 1; k++) vai(fila[k], fila[k + 1]);
  vai('Componi i messaggi', 'Da mandare?', 'Righe per la tabella', 'Fila per il sito');
  vai('Da mandare?', 'Manda a Nicola');
  vai('Righe per la tabella', 'Scrivi nella tabella');
  vai('Fila per il sito', 'Manda la fila al sito');
  nodi.push({ id: randomUUID(), name: 'Nota · Leggimi', type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: [0, -700],
    parameters: { width: 900, height: 480, content: [
      '## 16 · Attività da visitare',
      '',
      "**Cosa fa.** Ogni lunedì alle 7:10 prende dalla mappa libera (OpenStreetMap) le attività entro 5 km da Pane Quotidiano, toglie catene, categorie dove MyCity non entra, doppioni, negozi già su MyCity e attività già proposte (dalla tabella e dalla mappa del sito), e le mette in fila: prima chi vende subito su MyCity (il fresco, poi regali, cura della persona, bar e ristoranti, artigiani), e dentro la stessa categoria chi ha più attività intorno. Dal 1/12/2026 entrano quasi tutte le categorie e anche forni e panetterie: MyCity è gratis, si inseriscono tutte. Sulle prime 30 l'AD scrive il dossier (90 · Chiedi all'AD).",
      '',
      "**Cosa manda.** La lista a Nicola su Telegram, una riga per attività nella tabella «Attività da visitare» (l'archivio delle settimane) e tutta la fila, con le posizioni, alla mappa del sito. Solo con MODALITA = vero.",
      '',
      "**Cosa fai tu.** Dopo la visita segna lo stato sulla mappa del sito, www.mycity-marketplace.com/agente/clienti: visitata, si, no o iscritta. Non si cancella niente. Il lunedì dopo il messaggio porta il conto.",
      '',
      "**Il sito.** Gli stati si leggono da lì (credenziale «MyCity · clienti da visitare»). Se il sito non risponde, il flusso usa la tabella come prima e il messaggio lo dice.",
      '',
      "**Mai.** Messaggi automatici alle attività: il primo contatto lo fa una persona.",
      '',
      '**Generato** da `N8N/flussi/16-attivita-da-visitare/costruisci.mjs`. Centro, raggio, quante a settimana e listino stanno nel Config.',
    ].join('\n') } });
  return { name: NOME_16, nodes: nodi, connections: collega, settings: impostazioni(errorWorkflow, { availableInMCP: true }) };
}

export function controlla(w) {
  const problemi = controllaBase(w, { scrittureAmmesse: ['Manda la fila al sito'] });
  // La mappa del sito: i due nodi ci sono e non fermano mai il flusso (Telegram e la tabella non dipendono dal sito).
  for (const nome of ['Leggi gli stati dal sito', 'Manda la fila al sito']) {
    const n = w.nodes.find((x) => x.name === nome);
    if (!n) problemi.push(`manca «${nome}»: la mappa dei clienti del sito resterebbe vuota`);
    else {
      if (n.onError !== 'continueRegularOutput') problemi.push(`«${nome}» fermerebbe il flusso se il sito non risponde: Telegram e la tabella non dipendono dal sito`);
      if (n.credentials?.httpHeaderAuth?.name !== NOME_SEGRETO_SITO) problemi.push(`«${nome}» non usa la credenziale «${NOME_SEGRETO_SITO}»`);
      if (!String(n.parameters?.url || '').endsWith(`.SITO_URL }}${PORTA_SITO}`)) problemi.push(`«${nome}» non va alla porta del sito (${PORTA_SITO})`);
    }
  }
  if (JSON.stringify(w).match(/deleteRows|"operation":"(clear|delete|deleteRows)"/)) problemi.push('nella tabella non si cancella niente');
  // Nessun canale verso le attività: questo flusso parla solo con Nicola.
  const canali = w.nodes.filter((n) => /whatsapp|gmail|emailSend|sendGrid|mailgun|twilio|resend/i.test(n.type) || /graph\.facebook\.com|api\.resend\.com|api\.twilio\.com/.test(JSON.stringify(n.parameters || {})));
  for (const n of canali) problemi.push(`«${n.name}» scriverebbe fuori: il flusso 16 parla solo con Nicola`);
  const tg = w.nodes.filter((n) => n.type === 'n8n-nodes-base.telegram');
  for (const n of tg) if (!/TELEGRAM_CHAT_ID/.test(n.parameters.chatId)) problemi.push(`«${n.name}» non scrive alla chat di Nicola`);
  return problemi;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const argv = process.argv.slice(2);
  const i = argv.indexOf('--segreto-sito');
  const daRiga = i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : undefined;
  // La credenziale del sito: da --segreto-sito, o dal 16 già su n8n (con --manda l'elenco dei flussi arriva da lì).
  const conSegreto = (pezzi) => costruisci({ ...pezzi, segretoSito: daRiga || trovaFlusso(pezzi.elenco || [], NOME_16)?.nodes
    ?.map((n) => n.credentials?.httpHeaderAuth).find((c) => c?.name === NOME_SEGRETO_SITO && c.id !== 'DA_IMPOSTARE')?.id });
  principaleComune(argv, { nome: '16', costruisci: conSegreto, controlla, conMarketplace: true, famiglia: '1x clienti e materiali' })
    .catch((e) => { console.error(e.message); process.exit(1); });
}
