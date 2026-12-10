// I pezzi comuni ai flussi che portano in n8n il lavoro meccanico dell'AD (21, 22, 23, 98).
//
// Il repository è pubblico: chat Telegram, credenziali e l'indirizzo del «99 · Avvisi errori» non
// stanno qui. Si prendono da n8n quando si carica il flusso (--manda).

import { randomUUID } from 'node:crypto';
import { NOMI, trovaFlusso } from './nomi.mjs';

// I nomi dei flussi stanno in nomi.mjs: trovaFlusso trova anche il nome di prima della numerazione nuova.
export const NOME_AVVISI_ERRORI = NOMI.avvisiErrori;
export const NOME_MODULO_12 = NOMI.nuovoCliente;
export const NOME_CHIEDI = NOMI.chiediAllAd;
export const CREDENZIALE_MARKETPLACE = { id: 'SEGNAPOSTO_SUPABASE_MARKETPLACE', name: 'Supabase MyCity - Marketplace (lettura)' };

/** Una voce del nodo Config. */
export const voce = ([name, value]) => ({ id: randomUUID(), name, value, type: typeof value === 'number' ? 'number' : 'string' });

/** Il nodo Config (un Set) con le voci date. */
export const nodoConfig = (voci, position = [220, 0]) => ({
  id: randomUUID(), name: 'Config', type: 'n8n-nodes-base.set', typeVersion: 3.4, position,
  parameters: { mode: 'manual', includeOtherFields: false, options: {}, assignments: { assignments: voci.map(voce) } },
});

/** Una lettura del database di MyCity, sola lettura, che non ferma il flusso se fallisce. */
export const letturaSupabase = (nome, percorso, position, marketplace) => ({
  id: randomUUID(), name: nome, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position,
  executeOnce: true, onError: 'continueRegularOutput', retryOnFail: true, maxTries: 2, waitBetweenTries: 3000,
  parameters: { method: 'GET', url: `={{ $('Config').first().json.SUPABASE_URL }}/rest/v1/${percorso}`,
    authentication: 'predefinedCredentialType', nodeCredentialType: 'supabaseApi',
    sendHeaders: true, headerParameters: { parameters: [{ name: 'Prefer', value: 'count=exact' }] },
    options: { response: { response: { fullResponse: true, neverError: true } }, timeout: 30000 } },
  credentials: { supabaseApi: marketplace ? { id: marketplace, name: CREDENZIALE_MARKETPLACE.name } : CREDENZIALE_MARKETPLACE },
});

/** Un IF che passa quando l'espressione è vera. */
export const condizione = (expr) => ({ conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 3 },
  conditions: [{ id: randomUUID(), leftValue: expr, rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
  combinator: 'and' }, looseTypeValidation: true, options: {} });

/** Il nodo che manda il testo a Nicola su Telegram. */
export const nodoTelegram = (nome, testoExpr, position, telegram) => ({
  id: randomUUID(), name: nome, type: 'n8n-nodes-base.telegram', typeVersion: 1.2, position, onError: 'continueRegularOutput',
  parameters: { resource: 'message', operation: 'sendMessage', chatId: "={{ $('Config').first().json.TELEGRAM_CHAT_ID }}",
    text: testoExpr, additionalFields: { appendAttribution: false, parse_mode: 'HTML', disable_web_page_preview: true } },
  credentials: { telegramApi: telegram || { id: 'DA_IMPOSTARE', name: 'Telegram - Bot agenzia' } },
});

/**
 * Il nodo che chiama il sotto-flusso «Chiedi all'AD» (sessione B): aspetta la risposta (al massimo
 * 15 minuti dentro il sotto-flusso) e non ferma il flusso se si guasta: c'è sempre un ripiego.
 */
export const nodoChiediAllAD = (nome, idChiedi, position) => ({
  id: randomUUID(), name: nome, type: 'n8n-nodes-base.executeWorkflow', typeVersion: 1.3, position, onError: 'continueRegularOutput',
  parameters: { source: 'database', workflowId: { __rl: true, mode: 'id', value: idChiedi || 'DA_IMPOSTARE', cachedResultName: NOME_CHIEDI },
    workflowInputs: { mappingMode: 'defineBelow', value: {}, matchingColumns: [], schema: [], attemptToConvertTypes: false, convertFieldsToString: true },
    mode: 'once', options: { waitForSubWorkflow: true } },
});

/** Le impostazioni comuni: ogni errore va al 99, gli esiti buoni non si salvano (girano spesso). */
export const impostazioni = (errorWorkflow, extra = {}) => ({
  executionOrder: 'v1', timezone: 'Europe/Rome', saveManualExecutions: true, saveDataErrorExecution: 'all',
  saveDataSuccessExecution: 'none', callerPolicy: 'workflowsFromSameOwner',
  ...(errorWorkflow ? { errorWorkflow } : {}), ...extra,
});

/**
 * I controlli comuni (vuoto = a posto): nomi unici, citazioni $('…') verso nodi che esistono,
 * collegamenti sani, credenziali presenti, chat impostata, e la chiave del marketplace mai usata
 * per scrivere. `scrittureAmmesse` = nomi dei nodi HTTP che possono fare POST (mai sul marketplace).
 */
export function controllaBase(w, { scrittureAmmesse = [] } = {}) {
  const problemi = [];
  const nomi = new Set(w.nodes.map((n) => n.name));
  if (nomi.size !== w.nodes.length) problemi.push('due nodi con lo stesso nome');
  for (const n of w.nodes) {
    const s = JSON.stringify(n.parameters || {});
    for (const m of s.matchAll(/\$\(\\"(.+?)\\"\)|\$\('([^']+)'\)/g)) {
      const citato = m[1] ?? m[2];
      if (!nomi.has(citato)) problemi.push(`«${n.name}» cita «${citato}», che non esiste`);
    }
    const metodo = n.parameters?.method || 'GET';
    if (n.type === 'n8n-nodes-base.httpRequest' && !['GET', 'HEAD'].includes(metodo) && !scrittureAmmesse.includes(n.name)) {
      problemi.push(`«${n.name}» scrive (${metodo}) e non è tra le scritture ammesse`);
    }
    if (n.credentials?.supabaseApi?.name === CREDENZIALE_MARKETPLACE.name && !['GET', 'HEAD'].includes(metodo)) {
      problemi.push(`«${n.name}» usa la chiave del marketplace per scrivere`);
    }
    for (const c of Object.values(n.credentials || {})) if (c.id === 'DA_IMPOSTARE') problemi.push(`«${n.name}» non ha la credenziale`);
  }
  for (const [da, uscite] of Object.entries(w.connections)) {
    if (!nomi.has(da)) problemi.push(`collegamento da un nodo che non esiste: «${da}»`);
    for (const ramo of uscite.main || []) for (const v of ramo || []) if (!nomi.has(v.node)) problemi.push(`collegamento verso «${v.node}», che non esiste`);
  }
  for (const n of w.nodes.filter((x) => x.type === 'n8n-nodes-base.executeWorkflow')) {
    if (n.parameters.workflowId?.value === 'DA_IMPOSTARE') problemi.push(`«${n.name}» non sa quale flusso chiamare`);
  }
  const cfg = w.nodes.find((n) => n.name === 'Config');
  const chat = cfg?.parameters?.assignments?.assignments?.find((a) => a.name === 'TELEGRAM_CHAT_ID');
  if (chat && chat.value === 'DA_IMPOSTARE') problemi.push('manca la chat Telegram di Nicola');
  if (!w.settings?.errorWorkflow) problemi.push('gli errori non vanno al «99 · Avvisi errori»');
  return problemi;
}

/** Da n8n: chat e credenziale Telegram (dal modulo 12) e l'id del 99. Mai scritti nel repository. */
export async function pezziDaN8n(api) {
  const elenco = await api.elencoFlussi();
  const m12 = trovaFlusso(elenco, NOME_MODULO_12);
  if (!m12) throw new Error(`Non trovo «${NOME_MODULO_12}» su n8n: da lì prendo chat e credenziale Telegram.`);
  const avvisi = trovaFlusso(elenco, NOME_AVVISI_ERRORI);
  if (!avvisi) throw new Error(`Non trovo «${NOME_AVVISI_ERRORI}» su n8n.`);
  const telegram = m12.nodes.find((n) => n.type === 'n8n-nodes-base.telegram')?.credentials?.telegramApi;
  const chat = m12.nodes.find((n) => n.name === 'Config')?.parameters?.assignments?.assignments?.find((a) => a.name === 'TELEGRAM_CHAT_ID')?.value;
  const chiedi = trovaFlusso(elenco, NOME_CHIEDI)?.id;
  return { telegram, chatId: chat ? String(chat) : undefined, errorWorkflow: avvisi.id, chiedi, elenco };
}

/** Le voci del Config di un flusso, per nome. null se il flusso non ha l'elenco dei nodi (non si è letto). */
export function vociDelConfig(w) {
  if (!Array.isArray(w?.nodes)) return null;
  const voci = w.nodes.find((n) => n.name === 'Config')?.parameters?.assignments?.assignments;
  return Array.isArray(voci) ? Object.fromEntries(voci.map((a) => [a.name, a.value])) : null;
}

/**
 * Con --manda, le voci del Config che decidono se un flusso agisce davvero si TENGONO dal flusso vivo su n8n.
 *
 * Perché (collaudo del 10/12/2026, difetto D1): il 21 gira in vero dalle 17:27 del 10/12. Ricaricato col comando del
 * LEGGIMI, senza --vero, tornava in prova; il PUT di creaOAggiorna sostituisce tutti i nodi, quindi il flusso restava
 * acceso e gli avvisi degli ordini fermi smettevano di arrivare su Telegram, senza una riga che lo dicesse.
 *
 * Le regole:
 *   · --vero e --prova scritti vincono sempre su MODALITA. Tutti e due insieme: ci si ferma.
 *   · Senza, MODALITA si legge dal flusso vivo, trovato con lo stesso elenco (GET /workflows) e lo stesso nome con cui
 *     creaOAggiorna trova l'id da aggiornare. Vale «vero» o «prova», senza badare a maiuscole e spazi. Se il flusso vivo
 *     c'è ma i suoi nodi non si leggono, o la MODALITA manca o è un'altra parola, ci si ferma PRIMA del PUT: scegliere
 *     da soli vorrebbe dire spegnere un flusso vero.
 *   · Le altre voci chieste (per il 21, SVEGLIA) si tengono com'erano sul flusso vivo. Se il flusso vivo non le ha,
 *     valgono quelle del flusso costruito: il flusso vivo non aveva quel pezzo, quindi quel pezzo era spento.
 *   · Un flusso che su n8n non c'è ancora nasce con i valori costruiti (MODALITA prova, o vero con --vero).
 * Non chiama la rete: riceve l'elenco già letto. Restituisce { valori, righe }: i valori da mettere nel Config e le
 * righe da stampare, così chi carica vede cosa va su n8n.
 */
/**
 * Le voci del Config scritte nel comando, per le voci da tenere diverse da MODALITA: `--sveglia prova` scrive SVEGLIA.
 * Il nome dell'opzione è la voce in minuscolo. Un'opzione senza valore ferma tutto: meglio fermarsi che tenere quella vecchia.
 */
export function vociScritte(argv, voci = []) {
  const scritte = {};
  for (const k of voci) {
    if (k === 'MODALITA') continue;
    const op = `--${k.toLowerCase()}`;
    const i = argv.indexOf(op);
    if (i < 0) continue;
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--') || !v.trim()) throw new Error(`${op} vuole un valore (per esempio ${op} prova).`);
    scritte[k] = v.trim();
  }
  return scritte;
}

export function valoriDaTenere(argv, { costruito, elenco, voci = ['MODALITA'] }) {
  const scritto = argv.includes('--vero') ? 'vero' : argv.includes('--prova') ? 'prova' : null;
  const scritte = vociScritte(argv, voci);
  if (argv.includes('--vero') && argv.includes('--prova')) throw new Error('Hai scritto --vero e --prova insieme: scegline uno.');
  const nuovo = vociDelConfig(costruito);
  if (!nuovo) throw new Error(`«${costruito?.name}» costruito senza Config: non so cosa tenere.`);
  const vivo = trovaFlusso(Array.isArray(elenco) ? elenco : [], costruito.name);
  const prima = vivo ? vociDelConfig(vivo) : null;
  const dove = vivo ? `dal flusso vivo «${vivo.name}» (id ${vivo.id})` : '';
  const valori = {};
  const righe = [];
  for (const k of voci) {
    if (!(k in nuovo)) throw new Error(`«${costruito.name}» non ha la voce ${k} nel Config: non so dove metterla.`);
    if (k === 'MODALITA') {
      const allora = prima ? String(prima.MODALITA ?? '').trim().toLowerCase() : undefined;
      if (scritto) {
        valori.MODALITA = scritto;
        const cambia = allora && allora !== scritto ? ` Il flusso vivo era MODALITA=${allora}: ${scritto === 'prova' ? 'da adesso non agisce più davvero' : 'da adesso agisce davvero'}.` : '';
        righe.push(`MODALITA=${scritto} perché hai scritto --${scritto}.${cambia}`);
      } else if (!vivo) {
        valori.MODALITA = String(nuovo.MODALITA);
        righe.push(`«${costruito.name}» su n8n non c'è ancora: nasce MODALITA=${valori.MODALITA}.`);
      } else if (!prima) {
        throw new Error(`Non riesco a leggere il Config del flusso vivo «${vivo.name}» (id ${vivo.id}): non so se gira in vero o in prova, `
          + 'e non scelgo da solo. Ricarica scrivendo --vero (manda davvero) oppure --prova (non manda niente).');
      } else if (allora !== 'vero' && allora !== 'prova') {
        const visto = prima.MODALITA === undefined ? 'non ha la voce MODALITA nel Config' : `ha MODALITA=${JSON.stringify(prima.MODALITA)}, che non so leggere`;
        throw new Error(`Il flusso vivo «${vivo.name}» (id ${vivo.id}) ${visto}: non scelgo da solo. `
          + 'Ricarica scrivendo --vero (manda davvero) oppure --prova (non manda niente).');
      } else {
        valori.MODALITA = allora;
        righe.push(`Tengo MODALITA=${allora} ${dove}.`);
      }
      continue;
    }
    if (k in scritte) {
      valori[k] = scritte[k];
      const allora = prima && k in prima ? String(prima[k] ?? '') : null;
      righe.push(`${k}=${valori[k]} perché hai scritto --${k.toLowerCase()} ${valori[k]}.${allora !== null && allora !== valori[k] ? ` Il flusso vivo era ${k}=${allora}.` : ''}`);
    } else if (prima && k in prima) {
      valori[k] = String(prima[k] ?? '');
      righe.push(`Tengo ${k}=${valori[k]} ${dove}.`);
    } else {
      valori[k] = String(nuovo[k]);
      righe.push(vivo ? `Il flusso vivo non ha ${k}: resta ${valori[k]}, quella di serie.` : `${k}=${valori[k]}, quella di serie.`);
    }
  }
  return { valori, righe, scritte };
}

/** Mette i valori nelle voci del Config che ci sono già (stesso nome). Una voce che non c'è è un errore di chi chiama. */
export function mettiNelConfig(w, valori) {
  const voci = w.nodes.find((n) => n.name === 'Config')?.parameters?.assignments?.assignments || [];
  for (const [k, v] of Object.entries(valori)) {
    const a = voci.find((x) => x.name === k);
    if (!a) throw new Error(`«${w.name}» non ha la voce ${k} nel Config.`);
    a.value = v;
    a.type = 'string';
  }
  return w;
}

/**
 * La riga di comando comune: costruisce, controlla, e con --manda carica su n8n SPENTO.
 * `tieni`: le voci del Config da tenere dal flusso vivo con --manda (valoriDaTenere). Vuoto, di serie: --manda senza
 * --vero carica in prova, come prima. Oggi lo chiede solo il 21 (MODALITA e SVEGLIA); gli altri flussi che passano di
 * qui (16, 21b, 22, 24, 25, 98) non sono cambiati.
 */
export async function principaleComune(argv, { nome, costruisci, controlla, conMarketplace = false, famiglia, tieni = [] }) {
  const valore = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const manda = argv.includes('--manda');
  if (tieni.length && argv.includes('--vero') && argv.includes('--prova')) throw new Error('Hai scritto --vero e --prova insieme: scegline uno.');
  let pezzi = {};
  let api = null;
  if (manda) {
    api = await import('./n8n-api.mjs');
    pezzi = await pezziDaN8n(api);
    if (conMarketplace) pezzi.marketplace = valore('--marketplace') || trovaFlusso(pezzi.elenco, NOMI.analisiMarketplace)
      ?.nodes?.find((n) => n.credentials?.supabaseApi?.name === CREDENZIALE_MARKETPLACE.name)?.credentials?.supabaseApi?.id;
  }
  let w = costruisci({ ...pezzi, vero: argv.includes('--vero') });
  let tenuti = null;
  let scritte = {};
  if (manda && tieni.length) {
    const deciso = valoriDaTenere(argv, { costruito: w, elenco: pezzi.elenco, voci: tieni });
    for (const r of deciso.righe) console.log(r);
    // Si ricostruisce con la MODALITA decisa, così segue anche quello che il flusso lega a «vero»; poi le altre voci.
    w = mettiNelConfig(costruisci({ ...pezzi, vero: deciso.valori.MODALITA === 'vero' }), deciso.valori);
    tenuti = deciso.valori;
    scritte = deciso.scritte;
  } else if (tieni.length) {
    // Senza --manda non c'è un flusso vivo: valgono quelle di serie, più le voci scritte nel comando (per --scrivi).
    scritte = vociScritte(argv, tieni);
    if (Object.keys(scritte).length) { mettiNelConfig(w, scritte); tenuti = { ...scritte }; }
  }
  if (valore('--scrivi')) (await import('node:fs')).writeFileSync(valore('--scrivi'), JSON.stringify(w, null, 2));
  const problemi = controlla(w, { tenuti, scritte, elenco: manda ? pezzi.elenco : undefined }).filter((p) => manda || !/credenziale|chat Telegram|99 · Avvisi errori|quale flusso chiamare/.test(p));
  if (problemi.length) { console.error(`${nome} non va bene:\n- ` + problemi.join('\n- ')); process.exit(1); }
  console.log(`${nome} costruito: ${w.nodes.length} nodi, controlli a posto.`);
  if (api) {
    const esito = await api.creaOAggiorna(w);
    console.log(`${esito.creato ? 'Creato' : 'Aggiornato'} su n8n: id ${esito.id}, ${esito.attivo ? 'ACCESO' : 'spento'}.`);
    if (famiglia) console.log(`Etichetta «${famiglia}»: ${(await api.etichetta(esito.id, [famiglia])) ? 'messa' : 'non trovata su n8n'}.`);
  }
  return w;
}
