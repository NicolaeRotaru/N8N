#!/usr/bin/env node
// 21 · SENTINELLA DEI DATI — gli occhi a costo zero dell'AD, ogni 15 minuti, in n8n.
//
// 25/11/2026 — Il server dell'AD è spento per sempre (Nicola, 24/11): da allora nessuno guardava i
// payout fermi, i carrelli, le consegne in ritardo. Questo flusso fa il lavoro di
// ad-mycity/cervello/sentinella-dati.mjs (gruppo «azioni»), senza IA e senza token:
//   1. legge il database di MyCity SOLO IN LETTURA (ordini, negozi, carrelli, recensioni);
//   2. valuta le sentinelle con le soglie dell'AD;
//   3. se qualcosa è CAMBIATO rispetto al giro prima — una sentinella si accende, cambia numero o
//      rientra — e la MODALITA è «vero», avvisa Nicola su Telegram. Altrimenti sta zitto.
//
// MODALITA «prova» (di serie): calcola e ricorda, ma non manda niente. Si passa a «vero» nel Config
// o costruendo con --vero.
//
// SVEGLIA (dal 10/12/2026, di serie «spenta»): accesa, dopo la valutazione le sentinelle accese vanno anche alla porta
// della sveglia dei senior del Pannello (POST /api/ufficio/sveglia), che decide se svegliare il senior di quel problema.
// «prova» chiede al Pannello chi sveglierebbe senza svegliare nessuno; accesa, vera, vero, sì, si, on, true (senza badare
// alle maiuscole) sveglia davvero. Ogni altro valore è spenta: il ramo si ferma al primo bivio e il 21 fa esattamente
// quello che faceva prima. È un ramo a parte: un suo guasto non ferma il flusso e non cambia l'avviso a Nicola.
//
// RICARICARE (D1 del collaudo del 10/12/2026): il 21 gira in vero dalle 17:27 del 10/12. Con --manda, senza --vero né
// --prova, il costruttore TIENE la MODALITA e la SVEGLIA del flusso vivo su n8n e lo stampa («Tengo MODALITA=vero dal
// flusso vivo…»). Se il flusso vivo non dice la sua MODALITA si ferma prima di caricare. --vero e --prova vincono sempre.
// --sveglia <valore> scrive la SVEGLIA (per la settimana di prova: --sveglia prova). Una SVEGLIA che sveglia davvero si
// carica solo se il «28c · Sveglia dei senior» su n8n è in vero: è il 28c che dice al 99 quando una sveglia non parte
// (G2 e m5 del terzo collaudo, 11/12/2026). Altrimenti il costruttore si ferma prima di caricare.
//
// Uso: N8N_API_KEY=… node flussi/21-sentinella-dati/costruisci.mjs [--manda] [--vero|--prova] [--sveglia <spenta|prova|vera>] [--marketplace <id>] [--segreto <id>] [--scrivi <path>]

import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { nodoConfig, letturaSupabase, condizione, nodoTelegram, impostazioni, controllaBase, principaleComune, vociDelConfig } from '../comune.mjs';
import { NOMI, trovaFlusso } from '../nomi.mjs';
import { NOME_28, NOME_SEGRETO_28, PANNELLO_URL } from '../28-compito-ufficio/costruisci.mjs';

export const NOME_21 = '21 · Sentinella dei dati';
const QUI = dirname(fileURLToPath(import.meta.url));
const codice = (f) => readFileSync(join(QUI, 'codice', f), 'utf8');

// Il ramo della sveglia dei senior (10/12/2026). SVEGLIA: spenta (di serie) | prova | accesa; un valore storto vale spenta.
export const SVEGLIA_DI_SERIE = 'spenta';
// Le parole che accendono la sveglia DAVVERO, senza badare a maiuscole e spazi (M7 del collaudo: «vero», la parola di
// MODALITA, valeva spenta senza dirlo). La stessa lista è in codice/sveglia-segnali.js: una prova le tiene uguali.
export const SVEGLIA_ACCENDONO = ['accesa', 'vera', 'vero', 'sì', 'si', 'on', 'true'];
// Le voci del Config che, ricaricando con --manda, si tengono dal flusso vivo (comune.mjs, valoriDaTenere). SVEGLIA si
// cambia con --sveglia <valore>.
export const TIENI_21 = ['MODALITA', 'SVEGLIA'];
const normale = (v) => String(v ?? '').trim().toLowerCase();
/** Che cosa fa un valore di SVEGLIA: 'vera' (sveglia davvero), 'prova' o 'spenta'. La stessa regola del bivio. */
export const statoSveglia = (v) => (SVEGLIA_ACCENDONO.includes(normale(v)) ? 'vera' : normale(v) === 'prova' ? 'prova' : 'spenta');
export const PORTA_SVEGLIA = '/api/ufficio/sveglia';
export const SVEGLIA_ACCESA = 'Sveglia accesa?';
export const SVEGLIA_PREPARA = 'Sveglia: prepara i segnali';
export const SVEGLIA_CHIAMA = 'Sveglia: chiama il Pannello';
export const SVEGLIA_ESITO = "Sveglia: com'è andata";
export const RAMO_SVEGLIA = [SVEGLIA_ACCESA, SVEGLIA_PREPARA, SVEGLIA_CHIAMA, SVEGLIA_ESITO];

// Solo le colonne che servono: niente nomi, telefoni o indirizzi dei clienti.
export const LETTURE_21 = [
  // accepted_at, ready_at, picked_up_at: servono a dire da quanto un ordine non fa un passo (9/12/2026).
  ['Leggi gli ordini', 'orders?select=id,user_id,seller_id,payment_status,payment_method,delivery_status,delivery_slot,created_at,accepted_at,ready_at,picked_up_at,delivered_at,canceled_at,payout_at&order=created_at.desc&limit=10000'],
  ['Leggi i negozi', 'profiles?select=id,role,approval_status,approved_at,created_at,store_name&role=eq.seller&limit=10000'],
  // abandoned_carts NON ha la colonna id: chiederla rende la lettura un 400 (il guasto del cervello).
  ['Leggi i carrelli', 'abandoned_carts?select=recovered,recovery_email_sent_at,last_activity&limit=10000'],
  ['Leggi le recensioni dei prodotti', 'reviews?select=rating,created_at&limit=10000'],
  ['Leggi le recensioni dei negozi', 'store_reviews?select=rating,created_at&limit=10000'],
];

export function costruisci({ telegram, chatId, marketplace, errorWorkflow, segreto, elenco, vero = false } = {}) {
  const pos = (i, riga = 0) => [i * 220, riga * 200];
  // La credenziale della porta è quella del 28: con --manda si prende da lì (elenco dei flussi su n8n).
  const delSegreto = segreto || (elenco ? trovaFlusso(elenco, NOME_28)?.nodes?.find((n) => n.type === 'n8n-nodes-base.webhook')?.credentials?.httpHeaderAuth?.id : undefined);
  const nodi = [];
  const collega = {};
  const vai = (da, ...verso) => { collega[da] = { main: verso.map((v) => (v ? [{ node: v, type: 'main', index: 0 }] : [])) }; };

  nodi.push(
    { id: randomUUID(), name: 'Ogni 15 minuti', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: pos(0, -1),
      parameters: { rule: { interval: [{ field: 'minutes', minutesInterval: 15 }] } } },
    { id: randomUUID(), name: 'Avvia a mano', type: 'n8n-nodes-base.manualTrigger', typeVersion: 1, position: pos(0, 1), parameters: {} },
    nodoConfig([
      ['MODALITA', vero ? 'vero' : 'prova'],
      // Di notte (ora di Piacenza) non scrive: gli avvisi della notte arrivano insieme al primo giro dopo.
      // Proposta del 9/12/2026, da confermare con Nicola nella card #336.
      ['SILENZIO', '22-7'],
      ['SUPABASE_URL', 'https://clmpyfvpvfjgeviworth.supabase.co'],
      ['TELEGRAM_CHAT_ID', chatId || 'DA_IMPOSTARE'],
      // Negozi in attesa concordata con Nicola (non sono churn): «id:AAAA-MM-GG», separati da virgola.
      // Fonte: ad-mycity registro-fatti.json, voce negozi.attesa-concordata. Uguale al 17.
      ['NEGOZI_IN_ATTESA', 'c0b240c0-2a86-4218-9d0f-5154f08ff929:2026-11-30'],
      ['ORE_PAYOUT', 24], ['ORE_CARRELLO', 4], ['ORE_ORDINE_FERMO', 2], ['GIORNI_NEGOZIO_FERMO', 14],
      ['CALO_SOGLIA', 0.7], ['CALO_MEDIA_MINIMA', 3], ['GIORNI_MARKETPLACE_FERMO', '3,7,14,30'],
      // La sveglia dei senior (10/12/2026). «prova»: il Pannello risponde chi sveglierebbe e non scrive niente.
      // Accesa, vera, vero, sì, si, on, true: sveglia davvero. Ogni altro valore (anche vuoto) è spenta.
      // Indipendente da MODALITA, che vale solo per Telegram.
      ['SVEGLIA', SVEGLIA_DI_SERIE],
      ['PANNELLO_URL', PANNELLO_URL],
    ], pos(1)),
  );
  vai('Ogni 15 minuti', 'Config');
  vai('Avvia a mano', 'Config');

  let prima = 'Config';
  let i = 2;
  for (const [nome, percorso] of LETTURE_21) {
    nodi.push(letturaSupabase(nome, percorso, pos(i++), marketplace));
    vai(prima, nome); prima = nome;
  }
  nodi.push({ id: randomUUID(), name: 'Valuta le sentinelle', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(i++),
    parameters: { jsCode: readFileSync(join(QUI, 'codice', 'valuta-sentinelle.js'), 'utf8') } });
  vai(prima, 'Valuta le sentinelle');
  nodi.push({ id: randomUUID(), name: 'Avviso da mandare?', type: 'n8n-nodes-base.if', typeVersion: 2.3, position: pos(i++),
    parameters: condizione("={{ $('Valuta le sentinelle').first().json.manda === true }}") });
  vai('Valuta le sentinelle', 'Avviso da mandare?');
  nodi.push(nodoTelegram('Avvisa Nicola', "={{ $('Valuta le sentinelle').first().json.messaggio }}", pos(i++, -1), telegram));
  vai('Avviso da mandare?', 'Avvisa Nicola');

  // Il ramo della sveglia parte anche lui da «Valuta le sentinelle», sotto l'avviso: n8n (ordine v1) fa prima il ramo più
  // in alto, quindi l'avviso parte prima e non aspetta il Pannello. Nessun nodo del ramo può fermare il flusso: il bivio
  // legge solo il Config, il codice non lancia errori, la chiamata non si ferma su un guasto.
  const c = i - 2; // la colonna di «Avviso da mandare?»
  nodi.push(
    { id: randomUUID(), name: SVEGLIA_ACCESA, type: 'n8n-nodes-base.if', typeVersion: 2.3, position: pos(c, 1),
      parameters: condizione(`={{ ${JSON.stringify(['prova', ...SVEGLIA_ACCENDONO])}.includes(String($('Config').first().json.SVEGLIA || '').trim().toLowerCase()) }}`) },
    { id: randomUUID(), name: SVEGLIA_PREPARA, type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(c + 1, 1),
      parameters: { jsCode: codice('sveglia-segnali.js') } },
    { id: randomUUID(), name: SVEGLIA_CHIAMA, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(c + 2, 1),
      // Niente ritentativi: il giro dopo arriva fra 15 minuti. Un guasto non ferma il nodo: lo legge il passo dopo.
      executeOnce: true, onError: 'continueRegularOutput',
      parameters: { method: 'POST', url: `={{ $('Config').first().json.PANNELLO_URL }}${PORTA_SVEGLIA}`,
        authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
        sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json.corpo) }}',
        options: { response: { response: { fullResponse: true, neverError: true } }, timeout: 40000 } },
      credentials: { httpHeaderAuth: { id: delSegreto || 'DA_IMPOSTARE', name: NOME_SEGRETO_28 } } },
    { id: randomUUID(), name: SVEGLIA_ESITO, type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(c + 3, 1),
      parameters: { jsCode: codice('sveglia-esito.js') } },
  );
  collega['Valuta le sentinelle'].main[0].push({ node: SVEGLIA_ACCESA, type: 'main', index: 0 });
  vai(SVEGLIA_ACCESA, SVEGLIA_PREPARA);
  vai(SVEGLIA_PREPARA, SVEGLIA_CHIAMA);
  vai(SVEGLIA_CHIAMA, SVEGLIA_ESITO);
  nodi.push({ id: randomUUID(), name: 'Nota · Leggimi', type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: [0, -660],
    parameters: { width: 760, height: 480, content: [
      '## 21 · Sentinella dei dati',
      '',
      "**Cosa fa.** Ogni 15 minuti legge il database di MyCity (solo lettura) e guarda ordini fermi da più di 2 ore, payout fermi, consegne oltre lo slot, carrelli da recuperare, recensioni basse, negozi fermi, calo ordini, marketplace fermo. Le soglie sono quelle dell'AD (cervello/sentinella-dati.mjs).",
      '',
      "**Quando scrive.** Solo se qualcosa è cambiato dal giro prima, e solo con MODALITA = vero. In «prova» calcola e ricorda ma non manda niente.",
      '',
      '**Regole.** Nessuna IA, nessuna scrittura sul database. Una tabella che non si legge è «non misurato», mai zero.',
      '',
      `**Sveglia dei senior.** SVEGLIA nel Config. Accendono davvero: ${SVEGLIA_ACCENDONO.join(', ')} (maiuscole o no). «prova» chiede al Pannello chi sveglierebbe, senza svegliare nessuno. Ogni altro valore, anche vuoto, è spenta (di serie). Accesa, le sentinelle accese vanno anche al Pannello, che decide se svegliare il senior di quel problema. Un giro cieco non sveglia nessuno; un guasto del Pannello non ferma il flusso e non cambia l'avviso.`,
      '',
      "**Ricaricare.** `costruisci.mjs --manda` tiene MODALITA e SVEGLIA di questo flusso; --vero o --prova scritti cambiano MODALITA.",
      '',
      '**Generato** da `N8N/flussi/21-sentinella-dati/costruisci.mjs`: le modifiche vanno fatte lì.',
    ].join('\n') } });

  return { name: NOME_21, nodes: nodi, connections: collega, settings: impostazioni(errorWorkflow) };
}

/**
 * `tenuti`: i valori presi dal flusso vivo con --manda o scritti nel comando (comune.mjs); senza, valgono quelli di serie.
 * `scritte`: le voci scritte nel comando (--sveglia). `elenco`: i flussi su n8n, solo con --manda.
 */
export function controlla(w, { tenuti, scritte = {}, elenco } = {}) {
  // L'unica scrittura ammessa è la chiamata alla porta della sveglia, mai sul database del marketplace.
  const problemi = controllaBase(w, { scrittureAmmesse: [SVEGLIA_CHIAMA] });
  const n = w.nodes.find((x) => x.name === SVEGLIA_CHIAMA);
  if (!n) return [...problemi, `manca «${SVEGLIA_CHIAMA}»`];
  if (n.parameters.authentication !== 'genericCredentialType' || n.parameters.genericAuthType !== 'httpHeaderAuth') problemi.push(`«${SVEGLIA_CHIAMA}» non porta il segreto`);
  if (n.credentials?.httpHeaderAuth?.name !== NOME_SEGRETO_28) problemi.push(`«${SVEGLIA_CHIAMA}» non usa la credenziale del 28`);
  if (n.parameters.url !== `={{ $('Config').first().json.PANNELLO_URL }}${PORTA_SVEGLIA}`) problemi.push(`«${SVEGLIA_CHIAMA}» non chiama la porta della sveglia del Pannello del Config`);
  if (n.retryOnFail) problemi.push(`«${SVEGLIA_CHIAMA}» ritenta da solo`);
  const risposta = n.parameters.options?.response?.response || {};
  if (risposta.fullResponse !== true || risposta.neverError !== true || n.onError !== 'continueRegularOutput') problemi.push(`un guasto di «${SVEGLIA_CHIAMA}» può fermare il flusso`);
  const cfg = w.nodes.find((x) => x.name === 'Config')?.parameters?.assignments?.assignments || [];
  const sveglia = cfg.find((a) => a.name === 'SVEGLIA')?.value;
  if (tenuti?.SVEGLIA === undefined && sveglia !== SVEGLIA_DI_SERIE) problemi.push(`SVEGLIA non nasce «${SVEGLIA_DI_SERIE}»`);
  if (tenuti?.SVEGLIA !== undefined && sveglia !== tenuti.SVEGLIA) problemi.push(`SVEGLIA non è quella del flusso vivo («${tenuti.SVEGLIA}»)`);
  if (tenuti?.MODALITA !== undefined && cfg.find((a) => a.name === 'MODALITA')?.value !== tenuti.MODALITA) problemi.push(`MODALITA non è quella decisa («${tenuti.MODALITA}»)`);
  // Una SVEGLIA scritta male nel comando non si carica: con M7 varrebbe «spenta» senza dirlo.
  if (scritte.SVEGLIA !== undefined && !['spenta', 'prova', ...SVEGLIA_ACCENDONO].includes(normale(scritte.SVEGLIA))) {
    problemi.push(`--sveglia ${scritte.SVEGLIA}: non lo conosco. Si scrive spenta, prova, oppure ${SVEGLIA_ACCENDONO.join(', ')}`);
  }
  // m5 e G2 del terzo collaudo: una SVEGLIA che sveglia davvero vuole il 28c vivo in vero. Il 21 non dice a nessuno se
  // una sua sveglia non parte: lo dice il 28c al 99. E durante la settimana di prova il 21 resta in prova.
  if (elenco && statoSveglia(sveglia) === 'vera') {
    const c28 = trovaFlusso(elenco, NOMI.svegliaSenior);
    const m28 = c28 ? normale(vociDelConfig(c28)?.MODALITA) : null;
    if (m28 !== 'vero') {
      const stato = !c28 ? 'non c\'è' : m28 === 'prova' ? 'è in prova' : 'non dice la sua MODALITA';
      problemi.push(`SVEGLIA=${sveglia} sveglia davvero, ma il «${NOMI.svegliaSenior}» su n8n ${stato}: è lui che dice al 99 quando una sveglia non parte. `
        + 'Prima il 28c in vero (node flussi/28c-sveglia-senior/costruisci.mjs --manda --vero), poi questo; oppure ricarica il 21 con --sveglia prova');
    }
  }
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(String(cfg.find((a) => a.name === 'PANNELLO_URL')?.value || ''))) problemi.push('PANNELLO_URL non è un indirizzo https senza percorso');
  return problemi;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const argv = process.argv.slice(2);
  const i = argv.indexOf('--segreto');
  const segreto = i >= 0 ? argv[i + 1] : undefined;
  // --segreto <id> vince sulla credenziale trovata nel 28. Con --manda si tengono MODALITA e SVEGLIA del flusso vivo (D1).
  principaleComune(argv, { nome: '21', costruisci: (p) => costruisci({ ...p, ...(segreto ? { segreto } : {}) }), controlla, conMarketplace: true, famiglia: '2x marketplace', tieni: TIENI_21 })
    .catch((e) => { console.error(e.message); process.exit(1); });
}
