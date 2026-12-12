#!/usr/bin/env node
// 28 · COMPITO DALL'UFFICIO — i compiti che Nicola dà dall'ufficio del Pannello li fa l'AD sul piano Max.
//
// 8/12/2026, Nicola: «quella che mi consigli». Il server dell'AD è spento per sempre (24/11): la coda `lavori`
// non la legge più nessuno. Il Pannello (ad-mycity, pannello/src/lib/ufficio/via-ad.ts) manda qui il compito,
// col segreto nell'intestazione x-mycity-segreto (N8N_COMPITI_SEGRETO su Vercel). Il flusso:
//   segreto (webhook) → forma del compito → risponde subito «preso» → «90b · Chiedi all'AD per l'Ufficio» (fino a 30
//   minuti), o il «90 · Chiedi all'AD» finché il 90b non è pronto → rimanda la risposta al Pannello
//   (POST <ritorno> = /api/ufficio/compito/esito, con lo stesso segreto).
// Quale dei due lo decide --manda con scegliChiedi(): il 90b solo se è acceso, in «vero», con la routine e la chiave.
// 8/12/2026, Nicola: «A». La routine del 90 vede solo il web; quella del 90b ha i repository, i senior e il database.
// Nessuna API di IA a pagamento: il lavoro lo fa la routine sul piano Max (registro: ad.uso-e-crediti).
//
// Uso: N8N_API_KEY=… node flussi/28-compito-ufficio/costruisci.mjs [--manda] [--segreto <id credenziale>] [--scrivi <file>]

import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { nodoConfig, condizione, impostazioni, controllaBase, pezziDaN8n } from '../comune.mjs';
import { NOMI, trovaFlusso } from '../nomi.mjs';

export const NOME_28 = "28 · Compito dall'Ufficio";
// Il ritorno che riprova dopo tre minuti se il primo cade (9/12/2026).
export const ASPETTA_28 = 'Aspetta 3 minuti e riprova';
export const RIPROVA_28 = 'Rimanda di nuovo al Pannello';
// La coda del tetto (12/12/2026, Nicola: «fai la coda per i compiti oltre il tetto»): oltre le corse dell'ora il compito
// non torna in errore. Il Pannello riceve la nota «in coda», il flusso aspetta il turno, dice «parte» e rifà la domanda.
export const IN_CODA_28 = 'In coda?';
export const NOTA_CODA_28 = 'Dillo al Pannello: in coda';
export const TURNO_28 = 'Aspetta il suo turno';
export const NOTA_PARTE_28 = 'Dillo al Pannello: parte';
export const SI_PARTE_28 = 'Si parte?';
export const PARTE_28 = 'Parte?';
const ATTESA_TURNO = "={{ $(\"Componi l'esito\").first().json.aspetta_secondi }}";
const RITORNO_PARTE = "={{ $(\"Componi l'esito\").first().json.ritorno }}";
const CORPO_PARTE = "={{ JSON.stringify({ lavoro_id: $(\"Componi l'esito\").first().json.corpo.lavoro_id, parte: true }) }}";
const RITORNO_DI_NUOVO = "={{ $(\"Componi l'esito\").first().json.ritorno }}";
const CORPO_DI_NUOVO = "={{ JSON.stringify($(\"Componi l'esito\").first().json.corpo) }}";
export const PERCORSO_WEBHOOK_28 = 'mycity-compito-ufficio';
export const NOME_SEGRETO_28 = "MyCity - Segreto compiti dell'Ufficio";
export const CHIEDI_ID = 'fRtCLoVmjbbWo9uB'; // «90 · Chiedi all'AD»
export const PANNELLO_URL = 'https://ad-mycity.vercel.app'; // il Pannello in produzione: unico indirizzo dove il 28 rimanda la risposta
const AD = { id: CHIEDI_ID, nome: NOMI.chiediAllAd };

/**
 * Quale «Chiedi all'AD» chiamare. Il 90b solo se è pronto davvero: acceso (n8n non fa partire un sotto-flusso spento),
 * in «vero», con l'id della routine e una credenziale. Altrimenti il 90, come prima: un 90b a metà non ferma i compiti.
 */
export function scegliChiedi(elenco) {
  elenco = Array.isArray(elenco) ? elenco : [];
  const u = trovaFlusso(elenco, NOMI.chiediAllAdUfficio);
  const cfg = Object.fromEntries((u?.nodes?.find((n) => n.name === 'Config')?.parameters?.assignments?.assignments || []).map((a) => [a.name, a.value]));
  const cred = u?.nodes?.find((n) => n.name === 'Fai partire la routine')?.credentials?.httpHeaderAuth?.id;
  const perche = !u ? 'non c\'è' : !u.active ? 'è spento' : cfg.MODALITA === undefined ? 'non ha il Config' : cfg.MODALITA !== 'vero' ? 'è in prova' : !/^trig_[A-Za-z0-9]+$/.test(String(cfg.ROUTINE_ID)) ? 'non ha la routine'
    : !cred || cred === 'DA_IMPOSTARE' ? 'non ha la chiave' : null;
  if (!perche) return { id: u.id, nome: NOMI.chiediAllAdUfficio, perche: null };
  const ad = trovaFlusso(elenco, NOMI.chiediAllAd);
  return { id: ad?.id || CHIEDI_ID, nome: NOMI.chiediAllAd, perche: `«${NOMI.chiediAllAdUfficio}» ${perche}` };
}
const QUI = dirname(fileURLToPath(import.meta.url));
const codice = (nome) => readFileSync(join(QUI, 'codice', nome), 'utf8');

export function costruisci({ errorWorkflow, segreto, webhookId, chiedi = AD } = {}) {
  const pos = (i, riga = 0) => [i * 230, riga * 200];
  const cred = { httpHeaderAuth: { id: segreto || 'DA_IMPOSTARE', name: NOME_SEGRETO_28 } };
  const nodi = [];
  const collega = {};
  const vai = (da, ...verso) => { collega[da] = { main: verso.map((v) => (v ? [{ node: v, type: 'main', index: 0 }] : [])) }; };
  const rispondi = (nome, corpo, codiceHttp, position) => ({ id: randomUUID(), name: nome, type: 'n8n-nodes-base.respondToWebhook', typeVersion: 1.1, position,
    parameters: { respondWith: 'json', responseBody: corpo, options: { responseCode: codiceHttp } } });
  nodi.push(
    { id: randomUUID(), name: 'Dal Pannello', type: 'n8n-nodes-base.webhook', typeVersion: 2, position: pos(0), webhookId: webhookId || randomUUID(),
      parameters: { httpMethod: 'POST', path: PERCORSO_WEBHOOK_28, authentication: 'headerAuth', responseMode: 'responseNode', options: {} }, credentials: cred },
    // L'indirizzo del Pannello è fisso (9/12/2026): la risposta dell'AD, col segreto, torna solo lì e mai a un indirizzo scelto da chi manda il compito.
    nodoConfig([['PANNELLO_URL', PANNELLO_URL]], pos(1)),
    { id: randomUUID(), name: 'Controlla il compito', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(2), parameters: { jsCode: codice('controlla-compito.js') } },
    { id: randomUUID(), name: 'Valido?', type: 'n8n-nodes-base.if', typeVersion: 2.3, position: pos(3), parameters: condizione('={{ $json.valido === true }}') },
    rispondi('Rifiuta', '={{ JSON.stringify({ ok: false, errore: $json.motivo }) }}', 400, pos(4, 1)),
    rispondi('Rispondi: preso', "={{ JSON.stringify({ ok: true, lavoro_id: $('Controlla il compito').first().json.lavoro_id }) }}", 202, pos(4)),
    { id: randomUUID(), name: "Per l'AD", type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(5), parameters: { jsCode: codice('per-l-ad.js') } },
    { id: randomUUID(), name: "Chiedi all'AD", type: 'n8n-nodes-base.executeWorkflow', typeVersion: 1.3, position: pos(6), onError: 'continueRegularOutput', alwaysOutputData: true,
      parameters: { source: 'database', workflowId: { __rl: true, mode: 'id', value: chiedi.id, cachedResultName: chiedi.nome },
        workflowInputs: { mappingMode: 'defineBelow', value: {}, matchingColumns: [], schema: [], attemptToConvertTypes: false, convertFieldsToString: true },
        mode: 'once', options: { waitForSubWorkflow: true } } },
    { id: randomUUID(), name: "Componi l'esito", type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(7), parameters: { jsCode: codice('componi-esito.js') } },
    { id: randomUUID(), name: IN_CODA_28, type: 'n8n-nodes-base.if', typeVersion: 2.3, position: pos(8, -1), parameters: condizione('={{ $json.in_coda === true }}') },
    // La nota «in coda»: stesso indirizzo controllato e stesso segreto del ritorno. Se cade, il compito aspetta lo stesso
    // (onError: un compito non si perde per un intoppo). Ma il Pannello non conosce il turno: la riga dice «ci sta
    // lavorando», e se il turno è oltre un'ora il giro degli orfani la chiude in errore, e Nicola lo vede. Al turno la
    // nota «parte» riceve allora 409 e la corsa non si spende (collaudo del 12/12, minore 3).
    { id: randomUUID(), name: NOTA_CODA_28, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(9, -2), retryOnFail: true, maxTries: 5, waitBetweenTries: 5000,
      onError: 'continueRegularOutput',
      parameters: { method: 'POST', url: '={{ $json.ritorno }}', authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
        sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json.corpo) }}', options: { timeout: 20000 } },
      credentials: cred },
    { id: randomUUID(), name: TURNO_28, type: 'n8n-nodes-base.wait', typeVersion: 1.1, position: pos(10, -2), webhookId: randomUUID(),
      parameters: { amount: ATTESA_TURNO, unit: 'seconds' } },
    // Al turno, prima di spendere la corsa: il compito è ancora aperto? Il codice e il corpo della risposta passano a «Si parte?».
    { id: randomUUID(), name: NOTA_PARTE_28, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(11, -2), retryOnFail: true, maxTries: 3, waitBetweenTries: 5000,
      onError: 'continueRegularOutput',
      parameters: { method: 'POST', url: RITORNO_PARTE, authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
        sendBody: true, specifyBody: 'json', jsonBody: CORPO_PARTE, options: { response: { response: { fullResponse: true, neverError: true } }, timeout: 20000 } },
      credentials: cred },
    { id: randomUUID(), name: SI_PARTE_28, type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(12, -2), parameters: { jsCode: codice('si-parte.js') } },
    { id: randomUUID(), name: PARTE_28, type: 'n8n-nodes-base.if', typeVersion: 2.3, position: pos(13, -2), parameters: condizione('={{ $json.parte === true }}') },
    // Se il ritorno cade (il 9/12 alle 20:07 un guasto di rete: l'AD aveva risposto e la risposta si è persa), non si
    // ferma: va sull'uscita d'errore, aspetta tre minuti e riprova. Solo se cade anche lì l'errore va al 99.
    { id: randomUUID(), name: 'Rimanda al Pannello', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(8), retryOnFail: true, maxTries: 5, waitBetweenTries: 5000,
      onError: 'continueErrorOutput',
      parameters: { method: 'POST', url: "={{ $json.ritorno }}", authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
        sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json.corpo) }}', options: { timeout: 20000 } },
      credentials: cred },
    { id: randomUUID(), name: ASPETTA_28, type: 'n8n-nodes-base.wait', typeVersion: 1.1, position: pos(9, 1), webhookId: randomUUID(),
      parameters: { amount: 3, unit: 'minutes' } },
    // Sull'uscita d'errore $json è l'errore, non il compito: indirizzo e corpo si rileggono da «Componi l'esito».
    { id: randomUUID(), name: RIPROVA_28, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(10, 1), retryOnFail: true, maxTries: 5, waitBetweenTries: 5000,
      parameters: { method: 'POST', url: RITORNO_DI_NUOVO, authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
        sendBody: true, specifyBody: 'json', jsonBody: CORPO_DI_NUOVO, options: { timeout: 20000 } },
      credentials: cred },
  );
  vai('Dal Pannello', 'Config');
  vai('Config', 'Controlla il compito');
  vai('Controlla il compito', 'Valido?');
  vai('Valido?', 'Rispondi: preso', 'Rifiuta');
  vai('Rispondi: preso', "Per l'AD");
  vai("Per l'AD", "Chiedi all'AD");
  vai("Chiedi all'AD", "Componi l'esito");
  vai("Componi l'esito", IN_CODA_28);
  vai(IN_CODA_28, NOTA_CODA_28, 'Rimanda al Pannello');
  vai(NOTA_CODA_28, TURNO_28);
  vai(TURNO_28, NOTA_PARTE_28);
  vai(NOTA_PARTE_28, SI_PARTE_28);
  vai(SI_PARTE_28, PARTE_28);
  // Il giro torna a «Per l'AD» solo se il compito è ancora aperto; fermato o sparito, il flusso finisce lì.
  vai(PARTE_28, "Per l'AD", null);
  vai('Rimanda al Pannello', null, ASPETTA_28);
  vai(ASPETTA_28, RIPROVA_28);
  nodi.push({ id: randomUUID(), name: 'Nota · Leggimi', type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: [0, -560],
    parameters: { width: 760, height: 400, content: [
      "## 28 · Compito dall'Ufficio",
      '',
      `**Cosa fa.** Riceve dal Pannello un compito dato dall'ufficio, risponde subito «preso», lo fa fare all'AD con «${chiedi.nome}» (piano Max) e rimanda la risposta al Pannello.`,
      '',
      "**Quale routine.** Il «90b · Chiedi all'AD per l'Ufficio» ha i repository, i senior e il database in lettura. Finché non è pronto (acceso, in «vero», con routine e chiave) il 28 usa il «90 · Chiedi all'AD», che vede solo il web. Lo sceglie `costruisci.mjs --manda`.",
      '',
      "**Per accenderlo.** Credenziale «MyCity - Segreto compiti dell'Ufficio» (Header Auth, nome x-mycity-segreto) con lo stesso valore di N8N_COMPITI_SEGRETO su Vercel (almeno 24 caratteri). Poi accendi il flusso.",
      '',
      '**Conta.** Ogni compito è una corsa della routine: 25 all\'ora, nessun tetto al giorno. Sul 90b il tetto è solo dell\'Ufficio; sul 90 è condiviso con gli altri flussi.',
      '',
      '**La coda del tetto (12/12/2026).** Oltre le 25 corse dell\'ora il compito non torna in errore. «Chiedi all\'AD» gli dà un turno, il Pannello lo mostra «in coda» con l\'ora, e il flusso aspetta. Al turno chiede al Pannello se il compito è ancora aperto: se Nicola l\'ha fermato, la corsa non si spende.',
      '',
      '**Generato** da `N8N/flussi/28-compito-ufficio/costruisci.mjs`.',
    ].join('\n') } });
  return { name: NOME_28, nodes: nodi, connections: collega, settings: impostazioni(errorWorkflow) };
}

export function controlla(w) {
  const problemi = controllaBase(w, { scrittureAmmesse: ['Rimanda al Pannello', RIPROVA_28, NOTA_CODA_28, NOTA_PARTE_28] });
  const webhook = w.nodes.find((n) => n.type === 'n8n-nodes-base.webhook');
  if (!webhook || webhook.parameters.authentication !== 'headerAuth') problemi.push('il webhook non chiede il segreto');
  const ritorno = w.nodes.find((n) => n.name === 'Rimanda al Pannello');
  if (!ritorno || ritorno.parameters.url !== '={{ $json.ritorno }}') problemi.push('la risposta non torna all\'indirizzo controllato');
  if (ritorno && ritorno.credentials?.httpHeaderAuth?.id !== webhook?.credentials?.httpHeaderAuth?.id) problemi.push('il ritorno non porta lo stesso segreto del webhook');
  // La seconda prova: stesso indirizzo controllato, stesso segreto, e ci si arriva solo dall'uscita d'errore del ritorno.
  const riprova = w.nodes.find((n) => n.name === RIPROVA_28);
  if (!riprova || riprova.parameters.url !== RITORNO_DI_NUOVO || riprova.parameters.jsonBody !== CORPO_DI_NUOVO) problemi.push('la seconda prova del ritorno non va all\'indirizzo controllato');
  if (riprova && riprova.credentials?.httpHeaderAuth?.id !== webhook?.credentials?.httpHeaderAuth?.id) problemi.push('la seconda prova del ritorno non porta lo stesso segreto del webhook');
  if (ritorno?.onError !== 'continueErrorOutput' || w.connections['Rimanda al Pannello']?.main?.[1]?.[0]?.node !== ASPETTA_28) problemi.push('se il ritorno cade non si riprova');
  // La coda del tetto: le due note vanno all'indirizzo controllato col segreto del webhook, l'attesa è quella del turno,
  // e il giro torna a «Per l'AD» solo dopo aver chiesto al Pannello se il compito è ancora aperto.
  const segretoDi = (n) => n?.credentials?.httpHeaderAuth?.id;
  const notaCoda = w.nodes.find((n) => n.name === NOTA_CODA_28);
  if (!notaCoda || notaCoda.parameters.url !== '={{ $json.ritorno }}' || segretoDi(notaCoda) !== segretoDi(webhook)) problemi.push('la nota «in coda» non va all\'indirizzo controllato col segreto del webhook');
  if (notaCoda && notaCoda.onError !== 'continueRegularOutput') problemi.push('se la nota «in coda» cade, il compito si ferma invece di aspettare il suo turno');
  const notaParte = w.nodes.find((n) => n.name === NOTA_PARTE_28);
  if (!notaParte || notaParte.parameters.url !== RITORNO_PARTE || notaParte.parameters.jsonBody !== CORPO_PARTE || segretoDi(notaParte) !== segretoDi(webhook)) problemi.push('la nota «parte» non va all\'indirizzo controllato col segreto del webhook');
  const rispostaParte = notaParte?.parameters?.options?.response?.response || {};
  if (rispostaParte.fullResponse !== true || rispostaParte.neverError !== true || notaParte?.onError !== 'continueRegularOutput') problemi.push('la nota «parte» non passa il codice della risposta a «Si parte?»');
  const turno = w.nodes.find((n) => n.name === TURNO_28);
  if (!turno || turno.type !== 'n8n-nodes-base.wait' || turno.parameters.amount !== ATTESA_TURNO || turno.parameters.unit !== 'seconds') problemi.push('il compito in coda non aspetta il suo turno');
  const verso = (da, uscita = 0) => w.connections[da]?.main?.[uscita]?.map((x) => x.node) || [];
  const giro = [["Componi l'esito", 0, IN_CODA_28], [IN_CODA_28, 0, NOTA_CODA_28], [IN_CODA_28, 1, 'Rimanda al Pannello'], [NOTA_CODA_28, 0, TURNO_28], [TURNO_28, 0, NOTA_PARTE_28], [NOTA_PARTE_28, 0, SI_PARTE_28], [SI_PARTE_28, 0, PARTE_28], [PARTE_28, 0, "Per l'AD"]];
  for (const [da, uscita, a] of giro) if (verso(da, uscita).join() !== a) problemi.push(`la coda del tetto è collegata male: «${da}» non porta a «${a}»`);
  if (verso(PARTE_28, 1).length) problemi.push('un compito fermato o sparito rifà lo stesso la domanda all\'AD');
  // Il nodo deve sapere quale flusso chiamare: senza id partirebbe nel vuoto (collaudo dell'8/12).
  const chiedi = w.nodes.find((n) => n.name === "Chiedi all'AD");
  if (!chiedi || !/^[A-Za-z0-9]{8,}$/.test(String(chiedi.parameters?.workflowId?.value ?? ''))) problemi.push('il nodo «Chiedi all\'AD» non sa quale flusso chiamare');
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
    const gia = p.elenco.find((w) => w.name === NOME_28);
    const vecchio = gia?.nodes?.find((n) => n.type === 'n8n-nodes-base.webhook');
    const chiedi = scegliChiedi(p.elenco);
    console.log(chiedi.perche ? `Chiama «${chiedi.nome}»: ${chiedi.perche}.` : `Chiama «${chiedi.nome}».`);
    // La chiave non si legge da qui: n8n non dà il contenuto delle credenziali. Una credenziale col segnaposto conta
    // come chiave, quindi il 90b va messo in «vero» e acceso solo dopo averci incollato la chiave vera.
    if (!chiedi.perche) console.log('Attenzione: la chiave del 90b non si può controllare da qui. Se i compiti tornano con «codice 401», manca la chiave: spegni il 90b e rilancia questo comando.');
    pezzi = { ...pezzi, ...p, chiedi, webhookId: vecchio?.webhookId, segreto: pezzi.segreto || vecchio?.credentials?.httpHeaderAuth?.id };
  }
  const w = costruisci(pezzi);
  if (valore('--scrivi')) (await import('node:fs')).writeFileSync(valore('--scrivi'), JSON.stringify(w, null, 2));
  const problemi = controlla(w).filter((p) => api || !/credenziale|99 · Avvisi errori/.test(p));
  if (problemi.length) { console.error('Il 28 non va bene:\n- ' + problemi.join('\n- ')); process.exit(1); }
  console.log(`28 costruito: ${w.nodes.length} nodi, controlli a posto.`);
  if (api) {
    const esito = await api.creaOAggiorna(w);
    console.log(`${esito.creato ? 'Creato' : 'Aggiornato'} su n8n: id ${esito.id}, ${esito.attivo ? 'ACCESO' : 'spento'}.`);
    await api.etichetta(esito.id, ['9x sistema']);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  principale(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}
