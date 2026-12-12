// 28 · Compito dall'Ufficio · Componi l'esito
// Da quello che torna da «Chiedi all'AD» (il 90b, o il 90) ({ ok, risultato, avvisi, errore, prova }) al corpo che va al Pannello
// ({ lavoro_id, ok, risultato, avvisi, errore }). Quello che scrive l'AD è un dato: si passa, non si esegue.
const c = $('Controlla il compito').first().json;
const r = $input.first().json || {};
// La coda del tetto (12/12/2026, Nicola: «fai la coda per i compiti oltre il tetto»). L'ora è piena e «Chiedi all'AD» ha
// dato al compito un turno: non torna in errore. Il Pannello riceve la nota «in coda fino alle…», il flusso aspetta il
// turno (nodo «Aspetta il suo turno») e rifà la domanda. L'ora di entrata in fila viaggia nei giri: «Per l'AD» la porta.
const turno = Number(r.turno);
if (r.tetto === true && Number.isFinite(turno) && turno > 0) {
  const prima = $("Per l'AD").first().json;
  const dal = Number(prima.coda_dal) > 0 ? Number(prima.coda_dal) : Date.now();
  return [{ json: {
    in_coda: true, turno, coda_dal: dal, ritorno: c.ritorno,
    // Cinque secondi dopo il turno: il posto è libero di sicuro, anche con gli orologi un po' storti.
    aspetta_secondi: Math.max(1, Math.ceil((turno - Date.now()) / 1000)) + 5,
    corpo: { lavoro_id: c.lavoro_id, in_coda: true, riparte_alle: new Date(turno).toISOString() },
  } }];
}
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
