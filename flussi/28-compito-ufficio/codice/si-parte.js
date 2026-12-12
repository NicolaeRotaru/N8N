// 28 · Compito dall'Ufficio · Si parte?
// Al suo turno il compito che era in fila dice al Pannello «parte» e legge la risposta PRIMA di spendere la corsa
// (12/12/2026, la coda del tetto):
//   - 200 con «ignorato»: Nicola ha fermato il compito mentre era in fila → l'AD non parte;
//   - 409: la riga non è più aperta (chiusa dal giro degli orfani, o non c'è) → l'AD non parte;
//   - tutto il resto (200, il Pannello giù, un guasto di rete, un 400 o un 401) → l'AD parte: un compito non si perde
//     per un intoppo. Un 400 viene da un Pannello che non conosce ancora le note (ordine di accensione sbagliato), un 401
//     da un segreto sbagliato: in tutti e due i casi la risposta finale cade, e lo dice al 99.
// Il nodo prima risponde col codice e il corpo (fullResponse, neverError); un guasto di rete arriva come { error }.
const r = $input.first().json || {};
const codice = Number(r.statusCode);
let corpo = r.body;
if (typeof corpo === 'string') { try { corpo = JSON.parse(corpo); } catch (e) { corpo = null; } }
const fermato = codice === 200 && !!corpo && typeof corpo === 'object' && corpo.ignorato === true;
const sparito = codice === 409;
return [{ json: { parte: !(fermato || sparito), motivo: fermato ? 'fermato da Nicola mentre era in fila' : sparito ? 'la riga del Pannello non è più aperta' : '' } }];
