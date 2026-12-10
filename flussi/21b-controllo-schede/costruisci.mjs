#!/usr/bin/env node
// 21b · CONTROLLO DELLE SCHEDE PRODOTTO — ogni mattina guarda ogni scheda del marketplace e dice cosa non combacia.
//
// 9/12/2026 — Nicola: «analizzare ogni singolo prodotto dentro il marketplace, ogni cosa che c'è dentro la scheda
// del prodotto, e controllare che tutto combaci e sia giusto». Il flusso:
//   1. legge il database di MyCity SOLO IN LETTURA: prodotti, categorie, negozi, varianti;
//   2. apre ogni foto con una richiesta HEAD (stato, tipo, peso, impronta del file): rotte, doppie, la stessa in
//      due schede;
//   3. controlla ogni scheda con le regole di «Controlla le schede» (nome, prezzo, descrizione, foto, categoria,
//      scorte, varianti, e per gli alimenti allergeni, ingredienti, peso, marca, e se combaciano fra loro);
//   4. se qualcosa è CAMBIATO dall'ultimo controllo (o il lunedì, se restano problemi) e MODALITA è «vero», lo
//      scrive a Nicola su Telegram. Altrimenti sta zitto.
// Nessuna IA, nessuna scrittura sul sito: le correzioni le fa il negozio, o Admin, o l'AD con la firma di Nicola.
//
// Numero: la famiglia 2x (marketplace) è piena dal 20 al 29. È il gemello del 21 (stessa lettura in sola lettura,
// stesse regole del silenzio e del «solo quando cambia»), quindi «21b», come «90b» per il gemello del 90.
//
// Uso: N8N_API_KEY=… node flussi/21b-controllo-schede/costruisci.mjs [--manda] [--vero] [--marketplace <id>] [--scrivi <path>]

import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { nodoConfig, letturaSupabase, condizione, nodoTelegram, impostazioni, controllaBase, principaleComune } from '../comune.mjs';
import { NOMI } from '../nomi.mjs';

export const NOME_21B = NOMI.controlloSchede;
const QUI = dirname(fileURLToPath(import.meta.url));

// Solo le colonne che servono alla scheda: niente dati dei clienti. I negozi: nome, stato di approvazione, ruolo.
export const LETTURE_21B = [
  ['Leggi i prodotti', 'products?select=id,name,description,price,compare_at_price,images,seller_id,status,category_id,stock,attributes,unit,condition,tags,has_variants,non_recedibile,tipo,tolto_dallo_staff_at,created_at&order=created_at.desc&limit=10000'],
  ['Leggi le categorie', 'categories?select=id,name,slug,parent_id,richiede_dichiarazioni_alimentari&limit=2000'],
  ['Leggi i negozi', 'profiles?select=id,store_name,approval_status&role=eq.seller&limit=10000'],
  ['Leggi le varianti', 'product_variants?select=id,product_id,label,stock&limit=20000'],
];

export function costruisci({ telegram, chatId, marketplace, errorWorkflow, vero = false } = {}) {
  const pos = (i, riga = 0) => [i * 220, riga * 200];
  const nodi = [];
  const collega = {};
  const vai = (da, ...verso) => { collega[da] = { main: verso.map((v) => (v ? [{ node: v, type: 'main', index: 0 }] : [])) }; };

  nodi.push(
    { id: randomUUID(), name: 'Ogni mattina alle 7:20', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: pos(0, -1),
      parameters: { rule: { interval: [{ field: 'cronExpression', expression: '20 7 * * *' }] } } },
    { id: randomUUID(), name: 'Avvia a mano', type: 'n8n-nodes-base.manualTrigger', typeVersion: 1, position: pos(0, 1), parameters: {} },
    nodoConfig([
      ['MODALITA', vero ? 'vero' : 'prova'],
      ['SILENZIO', '22-7'],
      ['SUPABASE_URL', 'https://clmpyfvpvfjgeviworth.supabase.co'],
      ['TELEGRAM_CHAT_ID', chatId || 'DA_IMPOSTARE'],
      // Quante foto si aprono al massimo in un giro, e da quando una foto è «piccola» o «pesante».
      ['MAX_FOTO', 500], ['FOTO_MIN_KB', 15], ['FOTO_MAX_MB', 8],
      // Oltre questo prezzo un alimento è «da controllare»: un errore di battitura (2,05 → 205) si vede subito.
      ['PREZZO_ALTO_ALIMENTI', 200],
      // Per zittire un falso allarme: «id-prodotto|regola» (o il solo id), separati da virgole. Vuoto = nessuno.
      ['IGNORA', ''],
    ], pos(1)),
  );
  vai('Ogni mattina alle 7:20', 'Config');
  vai('Avvia a mano', 'Config');

  let prima = 'Config';
  let i = 2;
  for (const [nome, percorso] of LETTURE_21B) {
    // neverError spento: un 5xx diventa errore, si riprova, e se resta rotto arriva come «non letto» (mai come vuoto).
    const nodo = letturaSupabase(nome, percorso, pos(i++), marketplace);
    nodo.parameters.options.response.response.neverError = false;
    nodi.push(nodo);
    vai(prima, nome); prima = nome;
  }
  nodi.push({ id: randomUUID(), name: 'Elenca le foto', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(i++),
    parameters: { jsCode: readFileSync(join(QUI, 'codice', 'elenca-foto.js'), 'utf8') } });
  vai(prima, 'Elenca le foto');
  // Una richiesta HEAD per foto: non scarica l'immagine, legge solo stato, tipo, peso e impronta (etag).
  // Un elemento «salta» non apre niente: l'indirizzo vuoto fa un errore che non ferma il flusso.
  nodi.push({ id: randomUUID(), name: 'Controlla le foto', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(i++),
    onError: 'continueRegularOutput', alwaysOutputData: true, retryOnFail: true, maxTries: 2, waitBetweenTries: 2000,
    parameters: { method: 'HEAD', url: '={{ $json.salta ? "" : $json.url }}',
      options: { response: { response: { fullResponse: true, neverError: true } }, timeout: 15000,
        batching: { batch: { batchSize: 10, batchInterval: 200 } } } } });
  vai('Elenca le foto', 'Controlla le foto');
  nodi.push({ id: randomUUID(), name: 'Controlla le schede', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(i++),
    parameters: { jsCode: readFileSync(join(QUI, 'codice', 'controlla-schede.js'), 'utf8') } });
  vai('Controlla le foto', 'Controlla le schede');
  nodi.push({ id: randomUUID(), name: 'Messaggio da mandare?', type: 'n8n-nodes-base.if', typeVersion: 2.3, position: pos(i++),
    parameters: condizione("={{ $('Controlla le schede').first().json.manda === true }}") });
  vai('Controlla le schede', 'Messaggio da mandare?');
  nodi.push(nodoTelegram('Scrivi a Nicola', "={{ $('Controlla le schede').first().json.messaggio }}", pos(i++, -1), telegram));
  vai('Messaggio da mandare?', 'Scrivi a Nicola');
  // La memoria si scrive solo dopo l'invio: se Telegram non prende il messaggio, domani riparte.
  nodi.push({ id: randomUUID(), name: 'Ricorda', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(i++, -1),
    parameters: { jsCode: readFileSync(join(QUI, 'codice', 'ricorda.js'), 'utf8') } });
  vai('Scrivi a Nicola', 'Ricorda');
  nodi.push({ id: randomUUID(), name: 'Nota · Leggimi', type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: [0, -660],
    parameters: { width: 820, height: 400, content: [
      '## 21b · Controllo delle schede prodotto',
      '',
      "**Cosa fa.** Ogni mattina alle 7:20 legge dal database di MyCity (solo lettura) tutte le schede prodotto, apre ogni foto (solo l'intestazione) e controlla che tutto combaci: nome, prezzo (anche quello scritto nel nome), prezzo barrato, descrizione, foto rotte o doppie o uguali in due schede, categoria, scorte, varianti. Per gli alimenti: allergeni, ingredienti, peso, marca, conservazione, e se combaciano fra loro (latte negli ingredienti e allergeni che non lo dicono, «vegano» col latte, peso del nome diverso dal campo peso).",
      '',
      "**Quando scrive.** Solo se qualcosa è cambiato dall'ultimo controllo (anche una fonte che non si legge più), più un riepilogo il lunedì se restano problemi. I problemi nuovi sono sempre in cima, per nome. Solo con MODALITA = vero. Di notte (SILENZIO) sta zitto, al massimo per un giorno. Un falso allarme si zittisce in Config, alla voce IGNORA.",
      '',
      "**Regole.** Nessuna IA, nessuna scrittura sul sito. Una tabella che non si legge è «non controllata», mai «a posto», e un problema già visto resta aperto finché non si ricontrolla davvero. La memoria si aggiorna dopo che Telegram ha preso il messaggio (nodo «Ricorda»). Ogni esecuzione si salva: l'elenco intero dei problemi è lì.",
      '',
      '**Generato** da `N8N/flussi/21b-controllo-schede/costruisci.mjs`: le modifiche vanno fatte lì.',
    ].join('\n') } });

  return { name: NOME_21B, nodes: nodi, connections: collega, settings: impostazioni(errorWorkflow, { saveDataSuccessExecution: 'all', availableInMCP: true }) };
}

export const controlla = (w) => controllaBase(w);

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  principaleComune(process.argv.slice(2), { nome: '21b', costruisci, controlla, conMarketplace: true, famiglia: '2x marketplace' })
    .catch((e) => { console.error(e.message); process.exit(1); });
}
