// 28b · Com'è andato il giro degli orfani — legge la risposta del Pannello (POST /api/ufficio/orfani).
//
// Il Pannello (ad-mycity, pannello/src/app/api/ufficio/orfani/route.ts) chiude in «errore» i compiti dell'ufficio
// rimasti senza risposta per più di un'ora, e risponde { ok, aperti, chiusi: [{ id, chi, minuti }] }.
// Gira ogni 15 minuti, quindi non manda un errore al 99 a ogni giro: come il «22 · Sito che risponde», scrive a
// Nicola solo quando qualcosa cambia (un compito chiuso, il controllo che smette di funzionare o che riparte).

const cfg = $('Config').first().json;
const VERO = String(cfg.MODALITA || '').trim().toLowerCase() === 'vero';
const statico = $getWorkflowStaticData('global');
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const j = $('Orfani: chiama il Pannello').first().json || {};
const codice = Number(j.statusCode) || 0;
let corpo = j.body !== undefined ? j.body : j.data;
if (typeof corpo === 'string') {
  // Una pagina al posto dei dati (il 404 di Vercel prima che la rotta esista) non si incolla nel messaggio.
  const pagina = /^\s*</.test(corpo);
  try { corpo = JSON.parse(corpo); } catch { corpo = { error: pagina ? `il Pannello ha risposto${codice ? ` ${codice}` : ''} con una pagina invece che coi dati` : corpo.slice(0, 200) }; }
}
if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) corpo = {};
const chiusi = Array.isArray(corpo.chiusi) ? corpo.chiusi.filter((c) => c && typeof c === 'object') : [];

const righe = [];
// Un compito chiuso si dice sempre, anche se il giro ha avuto un intoppo con un altro.
if (chiusi.length) {
  const elenco = chiusi.slice(0, 8).map((c) => `• ${esc(c.chi || 'AD')}, fermo da ${Number(c.minuti) >= 120 ? `${Math.floor(Number(c.minuti) / 60)} ore` : `${Number(c.minuti) || '?'} minuti`}`);
  if (chiusi.length > 8) elenco.push(`• e altri ${chiusi.length - 8}`);
  righe.push(
    `🧹 <b>Coda dell'ufficio</b>: ${chiusi.length === 1 ? 'un compito era rimasto' : `${chiusi.length} compiti erano rimasti`} senza risposta per più di un'ora. ` +
    `${chiusi.length === 1 ? "L'ho chiuso" : 'Li ho chiusi'} in «errore»: il lavoro non è stato consegnato.`,
    ...elenco,
    'Se serve ancora, ridallo dall\'ufficio.',
  );
}

// Un giro riuscito è un 2xx con ok:true. Se ne ha chiusi alcuni ma non tutti, i chiusi si dicono qui sopra e il resto è un
// guasto come gli altri: il Pannello lo riprova al giro dopo, e qui lo si dice una volta sola.
const funziona = codice >= 200 && codice < 300 && corpo.ok === true;
const prima = statico.orfani_guasto || null;
let guasto = null;
if (!funziona) {
  const rete = j.error !== undefined ? (typeof j.error === 'object' && j.error ? j.error.message || j.error.code : j.error) : '';
  guasto = String(corpo.error || rete || (codice ? `il Pannello ha risposto ${codice}` : 'il Pannello non risponde')).slice(0, 200);
}
// Lo stesso guasto con numeri o codici diversi a ogni giro resta lo stesso guasto, e si dice una volta sola (collaudo
// del 10/12): «2 compiti…» e «3 compiti…», un id di compito, o il codice della richiesta che Vercel mette nel suo
// testo di timeout («fra1::abcd-1702…»). Si confronta il testo con ogni parola che contiene una cifra tolta.
const firma = guasto ? guasto.replace(/\S*\d\S*/g, '#') : null;
if (guasto && firma !== prima) {
  righe.push(`⚠️ <b>Il controllo della coda dell'ufficio non riesce</b>: ${esc(guasto)}. Riprovo da solo ogni 15 minuti; te lo dico quando torna a funzionare.`);
} else if (!guasto && prima) {
  righe.push('✅ <b>Il controllo della coda dell\'ufficio funziona di nuovo.</b>');
}
// In prova si ricorda lo stato (come gli altri flussi), ma non si manda niente.
statico.orfani_guasto = firma;

return [{ json: {
  manda: VERO && righe.length > 0,
  esito: guasto ? 'guasto' : chiusi.length ? 'chiusi' : 'niente',
  aperti: Number(corpo.aperti) || 0,
  chiusi: chiusi.length,
  orfani_in_prova: corpo.prova === true && Array.isArray(corpo.orfani) ? corpo.orfani.length : 0,
  messaggio: righe.join('\n'),
} }];
