// 28 · Compito dall'Ufficio · Componi l'esito
// Da quello che torna da «Chiedi all'AD» (il 90b, o il 90) ({ ok, risultato, avvisi, errore, prova }) al corpo che va al Pannello
// ({ lavoro_id, ok, risultato, avvisi, errore }). Quello che scrive l'AD è un dato: si passa, non si esegue.
const c = $('Controlla il compito').first().json;
const r = $input.first().json || {};
let risultato = r.risultato;
if (risultato && typeof risultato === 'object' && !Array.isArray(risultato) && typeof risultato.risultato === 'string') risultato = risultato.risultato;
const ok = r.ok === true && r.prova !== true;
const comeTesto = (x) => { if (typeof x === 'string') return x; try { return JSON.stringify(x) ?? ''; } catch (e) { return ''; } };
const errore = ok ? null
  : r.prova === true ? '«Chiedi all\'AD» è in modalità prova: la routine non è partita'
  : comeTesto(r.errore || (r.error && (r.error.message || r.error)) || "l'AD non ha risposto").slice(0, 500);
return [{ json: {
  ritorno: c.ritorno,
  corpo: { lavoro_id: c.lavoro_id, ok, risultato: ok ? risultato : null, avvisi: Array.isArray(r.avvisi) ? r.avvisi.slice(0, 20) : [], errore },
} }];
