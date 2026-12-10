// Fa camminare un flusso costruito, fuori da n8n, per le prove (10/12/2026, la sveglia dei senior).
//
// Parte da un nodo con le sue uscite già date e segue i collegamenti come n8n con l'ordine «v1»: un ramo alla volta,
// fino in fondo, e fra due rami parte prima quello più in alto sul foglio (a parità, quello più a sinistra).
// Sa fare i nodi dei flussi che parlano col Pannello:
//   IF (fatto con condizione() di comune.mjs) · Code (con eseguiCodice) · HTTP (la risposta la dà la prova)
//   Telegram (ricorda il testo) · Stop and Error (ferma il giro col messaggio, come quando l'errore va al 99).
// Un nodo HTTP che riceve un guasto si ferma, e ferma il giro, se non ha `onError: 'continueRegularOutput'`; un 4xx o
// 5xx lo ferma anche se non ha `neverError`. Un tipo di nodo che non conosce è un errore della prova, non un salto.

import { eseguiCodice } from './esegui-codice.mjs';

export async function percorri(w, { da, uscite = {}, rispondi = () => ({ statusCode: 200, body: { ok: true } }), statico = {}, adesso } = {}) {
  const fatti = { ...uscite };
  const eseguiti = [];
  const chiamate = [];
  const messaggi = [];
  let errore = null;
  const $ = (nome) => {
    const voci = fatti[nome];
    if (!voci) throw new Error(`l'espressione cita «${nome}», che non ha girato`);
    return { isExecuted: true, first: () => voci[0], last: () => voci[voci.length - 1], all: () => voci };
  };
  // Le espressioni di n8n: «={{ x }}» dà il valore di x; un testo con dentro {{ x }} dà il testo riempito.
  const valuta = (testo, json) => {
    if (typeof testo !== 'string' || !testo.startsWith('=')) return testo;
    const calcola = (e) => new Function('$', '$json', `return (${e});`)($, json);
    const solo = /^=\{\{([\s\S]*)\}\}$/.exec(testo);
    if (solo && !solo[1].includes('}}')) return calcola(solo[1]);
    return testo.slice(1).replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => String(calcola(e)));
  };
  const figli = (nome, uscita = 0) => (((w.connections[nome] || {}).main || [])[uscita] || [])
    .map((c) => { const n = w.nodes.find((x) => x.name === c.node); if (!n) throw new Error(`collegamento verso «${c.node}», che non esiste`); return n; })
    .sort((a, b) => a.position[1] - b.position[1] || a.position[0] - b.position[0]);

  if (!fatti[da]) throw new Error(`mancano le uscite di «${da}», da dove si parte`);
  const pila = figli(da).map((n) => ({ n, input: fatti[da] }));
  while (pila.length && errore === null) {
    const { n, input } = pila.shift();
    eseguiti.push(n.name);
    const json = (input[0] || {}).json || {};
    let out;
    let uscita = 0;
    if (n.type === 'n8n-nodes-base.if') {
      const condizioni = n.parameters.conditions.conditions;
      if (condizioni.length !== 1 || condizioni[0].operator.operation !== 'true') throw new Error(`«${n.name}»: la prova sa leggere solo condizione() di comune.mjs`);
      uscita = valuta(condizioni[0].leftValue, json) === true ? 0 : 1;
      out = input;
    } else if (n.type === 'n8n-nodes-base.code') {
      out = await eseguiCodice(n.parameters.jsCode, { input, nodi: fatti, statico, adesso });
    } else if (n.type === 'n8n-nodes-base.httpRequest') {
      const corpo = n.parameters.jsonBody ? JSON.parse(valuta(n.parameters.jsonBody, json)) : undefined;
      const chiamata = { nodo: n.name, metodo: n.parameters.method, url: valuta(n.parameters.url, json), corpo };
      chiamate.push(chiamata);
      const r = rispondi(chiamata);
      const senzaErrore = n.parameters.options?.response?.response?.neverError === true;
      const guasto = r.error !== undefined || (!senzaErrore && Number(r.statusCode) >= 400);
      if (guasto && n.onError !== 'continueRegularOutput') { errore = `«${n.name}» si è fermato e ha fermato il giro`; break; }
      out = [{ json: r }];
    } else if (n.type === 'n8n-nodes-base.telegram') {
      messaggi.push(valuta(n.parameters.text, json));
      out = [{ json: { ok: true } }];
    } else if (n.type === 'n8n-nodes-base.stopAndError') {
      errore = String(valuta(n.parameters.errorMessage, json));
      break;
    } else {
      throw new Error(`«${n.name}»: tipo di nodo che la prova non sa fare (${n.type})`);
    }
    fatti[n.name] = out;
    if (!out.length) continue;
    pila.unshift(...figli(n.name, uscita).map((m) => ({ n: m, input: out })));
  }
  return { eseguiti, chiamate, messaggi, errore, fatti };
}
