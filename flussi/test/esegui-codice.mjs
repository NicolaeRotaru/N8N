// Esegue il codice di un nodo Code di n8n fuori da n8n, per le prove.
// Imita solo quello che i nostri nodi usano: $('Nodo').first()/last()/all()/isExecuted, $input,
// $getWorkflowStaticData, $execution.resumeUrl. Un nodo «non eseguito» si comporta come in n8n: isExecuted false, e
// first() lancia.

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

// `nascondi`: nomi che nel nodo Code di n8n NON esistono anche se Node li ha (8/12/2026: `URL` manca, e il 28 rifiutava
// ogni compito con «ritorno non leggibile» mentre qui le prove passavano). Si passano come parametri vuoti.
export async function eseguiCodice(codice, { input = [{ json: {} }], nodi = {}, statico = {}, execution = { resumeUrl: 'https://n8n-shdy.sliplane.app/webhook-waiting/1?signature=x' }, nascondi = [] } = {}) {
  const $ = (nome) => {
    const voci = nodi[nome];
    if (voci === undefined) {
      return { isExecuted: false, first() { throw new Error(`nodo non eseguito: ${nome}`); }, last() { throw new Error(`nodo non eseguito: ${nome}`); }, all: () => [] };
    }
    return { isExecuted: true, first: () => voci[0], last: () => voci[voci.length - 1], all: () => voci };
  };
  const $input = { first: () => input[0], last: () => input[input.length - 1], all: () => input };
  const fn = new AsyncFunction('$', '$input', '$getWorkflowStaticData', '$execution', ...nascondi, codice);
  return fn($, $input, () => statico, execution, ...nascondi.map(() => undefined));
}
