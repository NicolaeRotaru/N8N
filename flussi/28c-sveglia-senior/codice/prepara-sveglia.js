// 28c · Prepara la chiamata — il corpo per la porta della sveglia del Pannello (POST /api/ufficio/sveglia).
//
// Chi svegliare lo decide il Pannello, in un posto solo (ad-mycity, pannello/src/lib/ufficio/sveglia.ts). Qui si dice
// solo se è una prova e, se il Config lo chiede, quali senior guardare.
//   MODALITA  solo «vero» (anche « Vero ») sveglia davvero. Vuota, «prova» o storta resta una prova: il Pannello
//             risponde chi sveglierebbe e non scrive niente.
//   SENIOR    vuoto = il gruppo di prova del Pannello, e allora nel corpo non si mette niente. «tutti» = tutti i senior.
//             Altrimenti nomi separati da virgola («operations, finanza»). Un nome che il Pannello non conosce lo fa
//             rispondere 400: l'errore arriva al 99 col motivo, invece di svegliare qualcun altro di nascosto.
//             Anche «tutti, finanza» va come elenco di nomi e prende il 400: «tutti» vale solo da solo.
//
// I FLUSSI IN ERRORE (ingresso unico, 11/12/2026: «così è sicuro che ogni cosa che cambia viene subito notata»). Il
// passo prima legge da n8n le esecuzioni finite in errore, con la chiave «n8n - API (lettura)». Se in ORE_FALLITI ore
// c'è un flusso con un'esecuzione in errore, nel corpo va UN segnale «flusso-in-errore» per operatore-automazioni.
// La firma è l'elenco dei flussi rotti, senza l'id dell'esecuzione: il Pannello non risveglia per la stessa firma per
// 24 ore. Un flusso che fallisce a ogni giro resta lo stesso guasto, e sveglia una volta al giorno; un flusso nuovo
// che si rompe cambia la firma. (Collaudo dell'11/12: con l'id dell'ultima esecuzione nella firma, lo stesso guasto
// prendeva 3 sveglie gialle su 3 al giorno.) Restano fuori le prove a mano e le riprese a mano dall'elenco delle
// esecuzioni (mode «manual» e «retry»), questo flusso e i flussi di ESCLUDI_FLUSSI (il 28, che porta le sveglie
// all'AD): un loro errore farebbe una sveglia che passa di nuovo da loro.
// Senza la chiave, o se la lettura non riesce, nessun segnale: la sveglia gira come prima.
const cfg = $('Config').first().json;
const prova = String(cfg.MODALITA || '').trim().toLowerCase() !== 'vero';
const scritto = String(cfg.SENIOR ?? '').trim();
const corpo = { prova };
if (scritto.toLowerCase() === 'tutti') {
  corpo.senior = 'tutti';
} else {
  const nomi = [...new Set(scritto.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))];
  if (nomi.length) corpo.senior = nomi;
}
const segnali = [];
let lettura = null;
try {
  lettura = $('Leggi i giri falliti').first().json;
} catch {
  lettura = null;
}
let datiN8n = lettura && lettura.body !== undefined ? lettura.body : lettura && lettura.data;
if (typeof datiN8n === 'string') {
  try { datiN8n = JSON.parse(datiN8n); } catch { datiN8n = null; }
}
const esecuzioni = Number(lettura && lettura.statusCode) === 200 && datiN8n && Array.isArray(datiN8n.data) ? datiN8n.data : null;
if (esecuzioni) {
  const ore = Number(cfg.ORE_FALLITI) > 0 ? Number(cfg.ORE_FALLITI) : 24;
  const dal = Date.now() - ore * 3600000;
  const io = typeof $workflow !== 'undefined' && $workflow && $workflow.id ? String($workflow.id) : '';
  const fuori = new Set([io, ...String(cfg.ESCLUDI_FLUSSI || '').split(',').map((x) => x.trim())].filter(Boolean));
  const perFlusso = new Map();
  for (const e of esecuzioni) {
    if (!e || typeof e !== 'object' || e.mode === 'manual' || e.mode === 'retry') continue;
    const flusso = String(e.workflowId ?? '').trim();
    const id = String(e.id ?? '').trim();
    const t = Date.parse(e.stoppedAt || e.startedAt || '');
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(flusso) || !/^[A-Za-z0-9_-]{1,40}$/.test(id) || !Number.isFinite(t) || t < dal || fuori.has(flusso)) continue;
    const p = perFlusso.get(flusso) || { flusso, ultima: id, ms: t, quante: 0 };
    p.quante += 1;
    if (t >= p.ms) { p.ultima = id; p.ms = t; }
    perFlusso.set(flusso, p);
  }
  const flussi = [...perFlusso.values()].sort((a, b) => (a.flusso < b.flusso ? -1 : 1)).slice(0, 10);
  if (flussi.length) {
    const quando = (ms) => new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
    segnali.push({
      id: 'flusso-in-errore',
      colore: 'giallo',
      firma: flussi.map((f) => f.flusso).join('|').slice(0, 500),
      titolo: `${flussi.length === 1 ? 'Un flusso n8n ha' : `${flussi.length} flussi n8n hanno`} esecuzioni finite in errore nelle ultime ${ore} ore`,
      cosa_fare: `Guarda gli errori e di' cosa si è fermato. ${flussi.map((f) => `flusso ${f.flusso}: ${f.quante} in errore, l'ultima il ${quando(f.ms)} (esecuzione ${f.ultima})`).join('; ')}`.slice(0, 400),
    });
  }
}
if (segnali.length) corpo.segnali = segnali;
return [{ json: { corpo } }];
