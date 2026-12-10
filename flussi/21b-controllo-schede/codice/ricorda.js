// 21b · Ricorda — scrive la memoria del controllo SOLO dopo che Telegram ha preso il messaggio.
//
// Perché (collaudo del 9/12/2026): se la memoria si aggiorna prima dell'invio e Telegram non risponde, il giorno dopo
// i problemi nuovi risultano «già detti» e Nicola non li vede mai. Qui: Telegram ha preso il messaggio → si ricorda;
// Telegram ha dato errore → si ferma con un errore, così il flusso 99 avvisa e domani il messaggio riparte.

const risposta = $input.first().json || {};
if (risposta.error !== undefined || risposta.ok === false) {
  const motivo = typeof risposta.error === 'object' && risposta.error ? (risposta.error.message || JSON.stringify(risposta.error)) : String(risposta.error ?? risposta.description ?? 'risposta senza esito');
  throw new Error(`Telegram non ha preso il messaggio del controllo delle schede (${String(motivo).slice(0, 160)}): la memoria resta com'era, domani riprova.`);
}
// Una risposta senza il numero del messaggio non prova che sia arrivato (collaudo 2): meglio ripetere domani.
const idMessaggio = risposta.message_id ?? (risposta.result && risposta.result.message_id);
if (idMessaggio === undefined || idMessaggio === null) {
  throw new Error('Telegram ha risposto senza il numero del messaggio: non è sicuro che sia arrivato. La memoria resta com\'era, domani riprova.');
}
const nuova = $('Controlla le schede').first().json.memoria_nuova;
if (!nuova || typeof nuova !== 'object') throw new Error('Il controllo delle schede non ha preparato la memoria nuova: niente da ricordare.');
Object.assign($getWorkflowStaticData('global'), nuova);
return [{ json: { ricordato: true, chiavi: Array.isArray(nuova.ultime_chiavi) ? nuova.ultime_chiavi.length : null } }];
