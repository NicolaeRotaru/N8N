// 28 · Compito dall'Ufficio · Per l'AD
// Un solo lavoro per «Chiedi all'AD»: { flusso, compito, dati, schema }. Dal 12/12/2026 (la coda del tetto) dice anche
// che sa aspettare il suo turno (`coda: true`). Quando torna dalla fila porta il turno che il tetto gli aveva dato e
// l'ora in cui è entrato in fila: «Chiedi all'AD» toglie la sua prenotazione e non lo tiene in fila oltre 12 ore.
const job = $('Controlla il compito').first().json.job;
const giro = $("Componi l'esito").isExecuted ? $("Componi l'esito").first().json : null;
const dallaFila = !!giro && giro.in_coda === true && Number(giro.turno) > 0;
return [{ json: { ...job, coda: true, ...(dallaFila ? { turno: Number(giro.turno), coda_dal: Number(giro.coda_dal) || Date.now() } : {}) } }];
