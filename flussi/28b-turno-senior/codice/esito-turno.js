// 28b · Com'è andato il turno — legge la risposta del Pannello (POST /api/ufficio/turno) e decide cosa dire a Nicola.
//
// Il Pannello (ad-mycity, pannello/src/app/api/ufficio/turno/route.ts) risponde:
//   { ok: true, via: 'ad', id, quanti }          il compito è partito verso l'AD (flusso 28)
//   { ok: true, via: 'incerto', id, motivo }     è nella coda, ma n8n non ha confermato di averlo preso
//   { ok: true, gia: true, id }                  un turno c'è già nelle ultime 20 ore: niente di nuovo
//   { ok: true, prova: true, richiesta }         in prova: niente è partito
//   { ok: false, error }                         non è partito: l'errore va al «99 · Avvisi errori»
// Il turno gira una volta a settimana: se non parte, è giusto che l'avviso arrivi subito.

const cfg = $('Config').first().json;
const VERO = String(cfg.MODALITA || '').trim().toLowerCase() === 'vero';
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const j = $('Turno: chiama il Pannello').first().json || {};
const codice = Number(j.statusCode) || 0;
let corpo = j.body !== undefined ? j.body : j.data;
if (typeof corpo === 'string') {
  // Una pagina al posto dei dati (il 404 di Vercel prima che la rotta esista) non si incolla nell'avviso.
  const pagina = /^\s*</.test(corpo);
  try { corpo = JSON.parse(corpo); } catch { corpo = { error: pagina ? `il Pannello ha risposto${codice ? ` ${codice}` : ''} con una pagina invece che coi dati` : corpo.slice(0, 200) }; }
}
if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) corpo = {};

if (codice < 200 || codice >= 300 || corpo.ok !== true) {
  const rete = j.error !== undefined ? (typeof j.error === 'object' && j.error ? j.error.message || j.error.code : j.error) : '';
  const motivo = String(corpo.error || rete || (codice ? `il Pannello ha risposto ${codice}` : 'il Pannello non risponde')).slice(0, 300);
  throw new Error(`Il turno dei senior non è partito: ${motivo}`);
}
if (corpo.gia === true) return [{ json: { manda: false, esito: 'gia', id: corpo.id || null } }];
if (corpo.prova === true) return [{ json: { manda: false, esito: 'prova', strada: corpo.strada || null, richiesta: String(corpo.richiesta || '').slice(0, 4000) } }];

const quanti = Number(corpo.quanti) || 0;
const messaggio = corpo.via === 'incerto'
  ? `🎽 <b>Turno dei senior</b>: il compito è nella coda dell'ufficio, ma n8n non ha confermato di averlo preso (${esc(corpo.motivo)}). ` +
    `Se fra un'ora non c'è la risposta, il giro degli orfani lo chiude e te lo dice.`
  : `🎽 <b>Turno dei senior partito</b>: l'AD mette al lavoro ${quanti || 'i'} senior, che cercano lavoro da soli. ` +
    `La risposta arriva nell'ufficio del Pannello entro mezz'ora, e i lavori trovati nella casella «Lavori trovati».`;
return [{ json: { manda: VERO, esito: corpo.via === 'incerto' ? 'incerto' : 'partito', id: corpo.id || null, messaggio } }];
