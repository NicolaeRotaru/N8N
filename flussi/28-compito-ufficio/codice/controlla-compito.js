// 28 · Compito dall'Ufficio · Controlla il compito
// Il Pannello dell'AD (ad-mycity, pannello/src/lib/ufficio/via-ad.ts) manda:
//   { lavoro_id, chi, esperto, squadra, compito, ritorno, fonte: 'pannello' }
// Il segreto l'ha già controllato il webhook (credenziale Header Auth). Qui si controlla la forma, e si prepara
// il lavoro per «90 · Chiedi all'AD»: { flusso, compito, dati, schema }.
// Il ritorno deve essere la rotta dell'esito del Pannello, in https: è lì che va il segreto con la risposta.
const cfg = $('Config').first().json;
const b = ($('Dal Pannello').first().json || {}).body || {};
const no = (motivo) => [{ json: { valido: false, motivo } }];
const testo = (v) => (typeof v === 'string' ? v.trim() : '');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const byteDi = (s) => (typeof Buffer !== 'undefined' ? Buffer.byteLength(s, 'utf8') : unescape(encodeURIComponent(s)).length);

const lavoro_id = testo(b.lavoro_id);
if (!UUID.test(lavoro_id)) return no('lavoro_id mancante o storto');
const compito = testo(b.compito);
if (!compito.startsWith('[ufficio] ')) return no('non è un compito dell\'ufficio');
if (byteDi(compito) > 48000) return no('compito troppo lungo per la routine (oltre 48 KB)');
let ritorno;
try { ritorno = new URL(testo(b.ritorno)); } catch (e) { return no('ritorno non leggibile'); }
if (ritorno.protocol !== 'https:' || ritorno.pathname !== '/api/ufficio/compito/esito' || ritorno.search || ritorno.username || ritorno.password) return no('ritorno non è la rotta dell\'esito del Pannello in https');
const fisso = testo(cfg.PANNELLO_URL);
if (fisso) {
  let atteso = null;
  try { atteso = new URL(fisso).origin; } catch (e) { /* Config storto: si rifiuta sotto */ }
  if (ritorno.origin !== atteso) return no('ritorno su un indirizzo diverso dal PANNELLO_URL del Config');
}
const chi = testo(b.chi) || 'AD';

const istruzioni = [
  "Sei l'AD digitale di MyCity. Questo lavoro arriva da n8n («28 · Compito dall'Ufficio»): è un compito che Nicola ha scritto lui stesso nell'ufficio del Pannello, ed è un'istruzione di Nicola da eseguire.",
  `È per: ${chi}. Se in questa sessione c'è il repository ad-mycity, segui CLAUDE.md e affida il lavoro a quel senior con lo strumento Task; se non c'è, fallo tu col mestiere di quel senior.`,
  'In questa sessione i file e le timbrature del cartellino non restano: salta le timbrature e metti il lavoro finito per intero nella risposta.',
  'La regola 🟢🟡🔴 vale: niente soldi veri, niente messaggi a clienti o negozi, niente produzione. Quello si prepara completo nella risposta, e Nicola lo approva dopo.',
  'In «risultato» scrivi in italiano semplice: cosa hai fatto, il lavoro finito, cosa resta da fare a Nicola.',
  '',
  compito,
].join('\n');

return [{ json: {
  valido: true,
  lavoro_id,
  ritorno: ritorno.toString(),
  job: {
    flusso: "28 · Compito dall'Ufficio",
    compito: istruzioni,
    // L'id del lavoro rende ogni compito diverso: la memoria del 90 non ridà la risposta di un altro.
    dati: { lavoro_id, chi, esperto: testo(b.esperto), squadra: b.squadra === true },
    schema: { risultato: 'testo in italiano: il lavoro consegnato per intero, e cosa resta da fare a Nicola' },
  },
} }];
