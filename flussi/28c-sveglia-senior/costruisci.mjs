#!/usr/bin/env node
// 28c · SVEGLIA DEI SENIOR — l'orologio che sveglia un senior quando c'è un lavoro suo che si può fare adesso.
//
// 10/12/2026, Nicola: «voglio che siano proprio tutti i senior che da soli si accendono, si svegliano, vedono se il
// lavoro che possono fare lo possono fare adesso». Nessun senior resta acceso ad aspettare: si spendono token solo quando
// c'è un lavoro vero. Il contratto: ad-mycity, consegne/automazioni/2026-12-10-sveglia-dei-senior/SPEC.md.
//
// Questo flusso non pensa: ai minuti 7, 22, 37 e 52 di ogni ora chiama la porta del Pannello (POST /api/ufficio/sveglia).
// Il Pannello legge la caccia al lavoro e il registro delle sveglie, controlla i tetti (silenzio di notte, al massimo 2
// risvegli all'ora, 3 al giorno più 4 rossi) e, se qualcuno va svegliato, scrive UN compito «sveglia» nella coda
// dell'ufficio e lo manda al «28 · Compito dall'Ufficio». Lo stesso fa il «21 · Sentinella dei dati» coi suoi segnali.
// I minuti 7/22/37/52 e non 0/15/30/45: non cade insieme al 21 e agli orfani del 28b, che girano ogni 15 minuti.
// Niente IA qui dentro: il flusso costa zero; ogni risveglio costa i token dell'AD e del senior (~175 mila).
//
// Uso: N8N_API_KEY=… node flussi/28c-sveglia-senior/costruisci.mjs [--manda] [--vero|--prova] [--segreto <id>] [--scrivi <path>]
// Con --manda il flusso si carica SPENTO. Nasce in MODALITA prova: il Pannello risponde chi sveglierebbe e non scrive niente.
// Ricaricato con --manda, senza --vero né --prova, TIENE la MODALITA del flusso vivo su n8n e lo stampa: il giorno che
// sarà in vero, un ricarico non lo rimette in prova di nascosto (D1 del collaudo del 10/12/2026, comune.mjs,
// valoriDaTenere). Se il flusso vivo non dice la sua MODALITA si ferma prima di caricare. --vero e --prova vincono sempre.

import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { nodoConfig, condizione, nodoTelegram, impostazioni, controllaBase, pezziDaN8n, valoriDaTenere, mettiNelConfig } from '../comune.mjs';
import { NOMI, trovaFlusso } from '../nomi.mjs';
import { NOME_28, NOME_SEGRETO_28, PANNELLO_URL } from '../28-compito-ufficio/costruisci.mjs';
import { CREDENZIALE_N8N, credenzialeDa } from '../98-salute-n8n/costruisci.mjs';

export const NOME_28C = NOMI.svegliaSenior;
/** Ai minuti 7, 22, 37 e 52 di ogni ora. Il fuso (Europe/Rome) è nelle impostazioni del flusso. */
export const QUANDO_SVEGLIA = '7,22,37,52 * * * *';
export const PORTA_SVEGLIA = '/api/ufficio/sveglia';
export const OROLOGIO = 'Ai minuti 7, 22, 37 e 52';
export const PREPARA = 'Prepara la chiamata';
export const CHIAMATA = 'Chiama la sveglia del Pannello';
export const ESITO = "Com'è andata";
export const FERMA = 'Manda il guasto al 99';
/** Legge le esecuzioni finite in errore (ingresso unico, 11/12/2026), con la stessa chiave di lettura del 98. */
export const FALLITI = 'Leggi i giri falliti';
export const N8N_URL = 'https://n8n-shdy.sliplane.app';
const QUI = dirname(fileURLToPath(import.meta.url));
const codice = (f) => readFileSync(join(QUI, 'codice', f), 'utf8');

export function costruisci({ telegram, chatId, errorWorkflow, segreto, vero = false, credenzialeN8n, escludi } = {}) {
  const chiaveN8n = credenzialeN8n || CREDENZIALE_N8N;
  const pos = (i, riga = 0) => [i * 240, riga * 200];
  const nodi = [];
  const collega = {};
  const vai = (da, ...verso) => { collega[da] = { main: verso.map((v) => (v ? [{ node: v, type: 'main', index: 0 }] : [])) }; };
  nodi.push(
    { id: randomUUID(), name: OROLOGIO, type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: pos(0, -1),
      parameters: { rule: { interval: [{ field: 'cronExpression', expression: QUANDO_SVEGLIA }] } } },
    { id: randomUUID(), name: 'Avvia a mano', type: 'n8n-nodes-base.manualTrigger', typeVersion: 1, position: pos(0, 1), parameters: {} },
    nodoConfig([
      ['MODALITA', vero ? 'vero' : 'prova'],
      ['PANNELLO_URL', PANNELLO_URL],
      // Vuoto = il gruppo di prova del Pannello. «tutti», oppure nomi separati da virgola.
      ['SENIOR', ''],
      ['TELEGRAM_CHAT_ID', chatId || 'DA_IMPOSTARE'],
      // I flussi n8n in errore: da dove si leggono, quante ore indietro, e quali flussi non contano (il 28: porta le sveglie).
      ['N8N_URL', N8N_URL],
      ['ORE_FALLITI', 24],
      ['ESCLUDI_FLUSSI', escludi || ''],
    ], pos(1)),
    // Sola lettura (GET) dell'API di n8n. Senza la chiave vera porta il segnaposto del 98: la lettura non riesce e la
    // sveglia gira come prima, senza il segnale dei flussi in errore. Niente ritentativi: il giro dopo arriva fra 15 minuti.
    { id: randomUUID(), name: FALLITI, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(2, 1),
      executeOnce: true, onError: 'continueRegularOutput',
      parameters: { method: 'GET', url: "={{ $('Config').first().json.N8N_URL }}/api/v1/executions?status=error&limit=100",
        authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
        options: { response: { response: { fullResponse: true, neverError: true } }, timeout: 15000 } },
      credentials: { httpHeaderAuth: chiaveN8n } },
    { id: randomUUID(), name: PREPARA, type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(2), parameters: { jsCode: codice('prepara-sveglia.js') } },
    { id: randomUUID(), name: CHIAMATA, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(3),
      // Niente ritentativi: il giro dopo arriva fra 15 minuti, e due chiamate di fila potrebbero passare il tetto di uno
      // (limite scritto nello SPEC). Un guasto non ferma il nodo: lo legge il passo dopo.
      executeOnce: true, onError: 'continueRegularOutput',
      parameters: { method: 'POST', url: `={{ $('Config').first().json.PANNELLO_URL }}${PORTA_SVEGLIA}`,
        authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
        sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json.corpo) }}',
        options: { response: { response: { fullResponse: true, neverError: true } }, timeout: 40000 } },
      credentials: { httpHeaderAuth: { id: segreto || 'DA_IMPOSTARE', name: NOME_SEGRETO_28 } } },
    { id: randomUUID(), name: ESITO, type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(4), parameters: { jsCode: codice('esito-sveglia.js') } },
    { id: randomUUID(), name: 'Guasto nuovo?', type: 'n8n-nodes-base.if', typeVersion: 2.3, position: pos(5),
      parameters: condizione('={{ $json.al_99 === true }}') },
    // Ferma il giro con il motivo: è così che l'errore arriva al «99 · Avvisi errori».
    { id: randomUUID(), name: FERMA, type: 'n8n-nodes-base.stopAndError', typeVersion: 1, position: pos(6, -1),
      parameters: { errorType: 'errorMessage', errorMessage: '={{ $json.messaggio }}' } },
    { id: randomUUID(), name: 'Da dire a Nicola?', type: 'n8n-nodes-base.if', typeVersion: 2.3, position: pos(6, 1),
      parameters: condizione('={{ $json.manda === true }}') },
    nodoTelegram('Avvisa Nicola', '={{ $json.messaggio }}', pos(7, 1), telegram),
  );
  vai(OROLOGIO, 'Config');
  vai('Avvia a mano', 'Config');
  vai('Config', FALLITI);
  vai(FALLITI, PREPARA);
  vai(PREPARA, CHIAMATA);
  vai(CHIAMATA, ESITO);
  vai(ESITO, 'Guasto nuovo?');
  vai('Guasto nuovo?', FERMA, 'Da dire a Nicola?');
  vai('Da dire a Nicola?', 'Avvisa Nicola');
  nodi.push({ id: randomUUID(), name: 'Nota · Leggimi', type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: [0, -660],
    parameters: { width: 760, height: 400, content: [
      `## ${NOME_28C}`,
      '',
      `**Cosa fa.** Ai minuti 7, 22, 37 e 52 di ogni ora chiede al Pannello se c'è un senior da svegliare. Chi svegliare lo decide il Pannello (lavori trovati gialli o rossi che nessuno ha preso, passaggi fermi, promesse scadute, i segnali del 21), con i suoi tetti: niente gialli di notte, al massimo 2 risvegli all'ora e 3 al giorno, più 4 rossi. Se qualcuno va svegliato, il compito passa dal «${NOME_28}».`,
      '',
      "**Config.** MODALITA: prova (di serie) o vero. SENIOR: vuoto = il gruppo di prova del Pannello; «tutti»; oppure nomi separati da virgola. Ricaricato con `costruisci.mjs --manda` tiene la MODALITA di questo flusso; --vero o --prova la cambiano.",
      '',
      "**Prova e vero.** In prova il Pannello risponde chi sveglierebbe e non scrive niente. Un guasto della porta va al «99 · Avvisi errori» una volta sola, finché non torna a funzionare; quando torna, Nicola lo sa su Telegram.",
      '',
      `**Credenziale.** La stessa del 28: «${NOME_SEGRETO_28}», col valore di N8N_COMPITI_SEGRETO. Il Pannello deve avere la porta /api/ufficio/sveglia (ad-mycity, dal 10/12/2026): prima risponde 401 o 404.`,
      '',
      `**Flussi in errore.** «${FALLITI}» legge le esecuzioni finite in errore con la credenziale «${CREDENZIALE_N8N.name}» (la stessa del 98). Se un flusso ha un errore nuovo nelle ultime ORE_FALLITI ore, il Pannello sveglia operatore-automazioni. Senza la chiave non succede niente: la sveglia gira come prima. ESCLUDI_FLUSSI: gli id dei flussi da non contare (di serie il 28).`,
      '',
      '**Generato** da `N8N/flussi/28c-sveglia-senior/costruisci.mjs`: le modifiche vanno fatte lì.',
    ].join('\n') } });
  return { name: NOME_28C, nodes: nodi, connections: collega, settings: impostazioni(errorWorkflow) };
}

export function controlla(w) {
  const problemi = controllaBase(w, { scrittureAmmesse: [CHIAMATA] });
  const nodo = (nome) => w.nodes.find((x) => x.name === nome);
  const n = nodo(CHIAMATA);
  if (!n) problemi.push(`manca «${CHIAMATA}»`);
  else {
    if (n.parameters.authentication !== 'genericCredentialType' || n.parameters.genericAuthType !== 'httpHeaderAuth') problemi.push(`«${CHIAMATA}» non porta il segreto`);
    if (n.credentials?.httpHeaderAuth?.name !== NOME_SEGRETO_28) problemi.push(`«${CHIAMATA}» non usa la credenziale del 28`);
    if (n.parameters.url !== `={{ $('Config').first().json.PANNELLO_URL }}${PORTA_SVEGLIA}`) problemi.push(`«${CHIAMATA}» non chiama la porta della sveglia del Pannello del Config`);
    if (n.retryOnFail) problemi.push(`«${CHIAMATA}» ritenta da solo`);
    // Il codice dopo legge il codice HTTP e il corpo: senza queste, un 503 diventa un errore del nodo e il motivo si perde.
    const risposta = n.parameters.options?.response?.response || {};
    if (risposta.fullResponse !== true || risposta.neverError !== true || n.onError !== 'continueRegularOutput') problemi.push(`«${CHIAMATA}» non passa il codice e il corpo della risposta al passo dopo`);
    if (n.parameters.jsonBody !== '={{ JSON.stringify($json.corpo) }}') problemi.push(`«${CHIAMATA}» non manda il corpo preparato da «${PREPARA}»`);
  }
  // Si sveglia davvero solo con MODALITA «vero»: vuota o storta, resta una prova. (La prova vera è nei test: qui si
  // ferma solo chi riscrive la regola al contrario.)
  if (!/\.trim\(\)\.toLowerCase\(\) !== 'vero'/.test(String(nodo(PREPARA)?.parameters?.jsCode))) problemi.push(`«${PREPARA}» può svegliare davvero senza MODALITA «vero»`);
  // La lettura dei flussi in errore: solo GET, solo l'API di n8n del Config, solo con la chiave di lettura del 98.
  const f = nodo(FALLITI);
  if (!f) problemi.push(`manca «${FALLITI}»`);
  else {
    if ((f.parameters.method || 'GET') !== 'GET') problemi.push(`«${FALLITI}» non è una lettura`);
    if (!String(f.parameters.url).startsWith("={{ $('Config').first().json.N8N_URL }}/api/v1/executions?")) problemi.push(`«${FALLITI}» non legge le esecuzioni dall'n8n del Config`);
    if (f.credentials?.httpHeaderAuth?.name !== CREDENZIALE_N8N.name) problemi.push(`«${FALLITI}» non usa la chiave di lettura «${CREDENZIALE_N8N.name}»`);
    if (f.onError !== 'continueRegularOutput' || f.retryOnFail) problemi.push(`«${FALLITI}» deve lasciar girare la sveglia anche se non legge, senza ritentare`);
  }
  const orologio = nodo(OROLOGIO)?.parameters?.rule?.interval?.[0];
  if (orologio?.field !== 'cronExpression' || orologio?.expression !== QUANDO_SVEGLIA) problemi.push('la sveglia non gira ai minuti 7, 22, 37 e 52');
  if (w.settings?.timezone !== 'Europe/Rome') problemi.push("l'orologio non è sull'ora di Piacenza");
  // Il guasto ferma il giro solo dal ramo «sì» di «Guasto nuovo?»: un giro buono non deve mai arrivare al 99.
  if (nodo(FERMA)?.type !== 'n8n-nodes-base.stopAndError') problemi.push(`manca «${FERMA}»`);
  const verso = Object.entries(w.connections).flatMap(([da, u]) => (u.main || []).flatMap((r, i) => (r || []).filter((v) => v.node === FERMA).map(() => `${da}#${i}`)));
  if (verso.join() !== 'Guasto nuovo?#0') problemi.push(`«${FERMA}» si raggiunge da un ramo che non è il guasto nuovo`);
  const cfg = nodo('Config')?.parameters?.assignments?.assignments || [];
  const url = cfg.find((a) => a.name === 'PANNELLO_URL')?.value;
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(String(url || ''))) problemi.push('PANNELLO_URL non è un indirizzo https senza percorso');
  if (w.active === true) problemi.push('il flusso nasce acceso');
  for (const x of w.nodes.filter((y) => y.type === 'n8n-nodes-base.httpRequest')) {
    if (/anthropic\.com/.test(JSON.stringify(x.parameters))) problemi.push(`«${x.name}» chiama l'API di Claude a pagamento`);
  }
  return problemi;
}

async function principale(argv) {
  const valore = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  if (argv.includes('--vero') && argv.includes('--prova')) throw new Error('Hai scritto --vero e --prova insieme: scegline uno.');
  let pezzi = { segreto: valore('--segreto') };
  let api = null;
  if (argv.includes('--manda')) {
    api = await import('../n8n-api.mjs');
    const p = await pezziDaN8n(api);
    // La credenziale è quella del 28: la stessa chiave che il Pannello controlla su tutte le porte di n8n.
    const del28 = trovaFlusso(p.elenco, NOME_28)?.nodes?.find((x) => x.type === 'n8n-nodes-base.webhook')?.credentials?.httpHeaderAuth?.id;
    if (!pezzi.segreto && !del28) throw new Error(`Non trovo la credenziale «${NOME_SEGRETO_28}» nel «${NOME_28}»: passa --segreto <id>.`);
    // La chiave di lettura del 98, cercata per nome: se Nicola non l'ha ancora creata, resta il segnaposto e lo si dice.
    // Un elenco che non si legge (chiave senza quel permesso, n8n vecchio) non ferma il ricarico della sveglia.
    let credenzialeN8n = null;
    try {
      credenzialeN8n = credenzialeDa(await api.elencoCredenziali());
      console.log(credenzialeN8n
        ? `Credenziale «${CREDENZIALE_N8N.name}» trovata: il 28c legge i flussi in errore.`
        : `La credenziale «${CREDENZIALE_N8N.name}» non c'è ancora: il 28c si carica senza leggere i flussi in errore.`);
    } catch (e) {
      console.log(`Non riesco a leggere le credenziali di n8n (${String(e.message || e).slice(0, 120)}): il 28c si carica senza leggere i flussi in errore.`);
    }
    // Il 28 porta le sveglie all'AD: un suo errore non deve fare una sveglia che passa di nuovo da lui.
    const id28 = trovaFlusso(p.elenco, NOME_28)?.id;
    pezzi = { ...pezzi, ...p, segreto: pezzi.segreto || del28, credenzialeN8n: credenzialeN8n || undefined, escludi: id28 ? String(id28) : '' };
  }
  let w = costruisci({ ...pezzi, vero: argv.includes('--vero') });
  if (api) {
    // La MODALITA del flusso vivo si tiene: stesso elenco e stesso nome con cui creaOAggiorna trova l'id.
    const { valori, righe } = valoriDaTenere(argv, { costruito: w, elenco: pezzi.elenco, voci: ['MODALITA'] });
    for (const r of righe) console.log(r);
    w = mettiNelConfig(costruisci({ ...pezzi, vero: valori.MODALITA === 'vero' }), valori);
  }
  if (valore('--scrivi')) (await import('node:fs')).writeFileSync(valore('--scrivi'), JSON.stringify(w, null, 2));
  const problemi = controlla(w).filter((x) => api || !/credenziale|chat Telegram|99 · Avvisi errori/.test(x));
  if (problemi.length) { console.error('Il 28c non va bene:\n- ' + problemi.join('\n- ')); process.exit(1); }
  console.log(`28c costruito: ${w.nodes.length} nodi, controlli a posto.`);
  if (api) {
    const esito = await api.creaOAggiorna(w);
    console.log(`${esito.creato ? 'Creato' : 'Aggiornato'} su n8n: id ${esito.id}, ${esito.attivo ? 'ACCESO' : 'spento'}.`);
    await api.etichetta(esito.id, ['9x sistema']);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  principale(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}
