// 21 · Sveglia: com'è andata — ricorda l'ultima risposta della porta della sveglia, e NON ferma mai il flusso.
//
// L'avviso a Nicola su Telegram va per conto suo (ramo «Avviso da mandare?», che gira prima di questo): qualunque cosa
// risponda la porta, qui non cambia niente e non si lancia nessun errore. I guasti della porta li dice al 99 il
// «28c · Sveglia dei senior», che chiama la stessa porta 4 volte all'ora. Qui l'ultima risposta resta nella memoria del
// flusso (sveglia_ultima), per chi guarda.

const memoria = $getWorkflowStaticData('global');
let esito;
try {
  const j = $('Sveglia: chiama il Pannello').first().json || {};
  const codice = Number(j.statusCode) || 0;
  let corpo = j.body !== undefined ? j.body : j.data;
  if (typeof corpo === 'string') { try { corpo = JSON.parse(corpo); } catch { corpo = { error: `risposta che non si legge (${codice || 'senza codice'})` }; } }
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) corpo = {};
  const ok = codice >= 200 && codice < 300 && corpo.ok === true;
  const rete = j.error !== undefined ? (typeof j.error === 'object' && j.error ? j.error.message || j.error.code : j.error) : '';
  esito = {
    ok, codice, prova: corpo.prova !== false,
    scelti: Array.isArray(corpo.scelti) ? corpo.scelti.length : 0,
    scartati: Array.isArray(corpo.scartati) ? corpo.scartati.length : 0,
    errore: ok ? null : String(corpo.error || rete || (codice ? `il Pannello ha risposto ${codice}` : 'il Pannello non risponde')).slice(0, 200),
  };
} catch (e) {
  esito = { ok: false, codice: 0, errore: `risposta non letta: ${String((e && e.message) || e).slice(0, 160)}` };
}
memoria.sveglia_ultima = { quando: new Date().toISOString(), ...esito };
return [{ json: esito }];
