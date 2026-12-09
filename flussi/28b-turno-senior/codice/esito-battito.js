// 28b · Com'è andato il controllo della coda — legge la risposta del Pannello (POST /api/ufficio/battito).
//
// Il Pannello (ad-mycity, pannello/src/app/api/ufficio/battito/route.ts) chiude in «errore» i compiti dell'ufficio
// rimasti senza risposta per più di un'ora, e risponde { ok, aperti, chiusi: [{ id, chi, minuti }] }.
// Gira ogni 15 minuti, quindi non manda un errore al 99 a ogni giro: come il «22 · Sito che risponde», scrive a
// Nicola solo quando qualcosa cambia (un compito chiuso, il controllo che smette di funzionare o che riparte).

const cfg = $('Config').first().json;
const VERO = String(cfg.MODALITA || '').trim().toLowerCase() === 'vero';
const statico = $getWorkflowStaticData('global');
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const j = $('Battito: chiama il Pannello').first().json || {};
const codice = Number(j.statusCode) || 0;
let corpo = j.body !== undefined ? j.body : j.data;
if (typeof corpo === 'string') {
  try { corpo = JSON.parse(corpo); } catch { corpo = { error: corpo.slice(0, 200) }; }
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

const funziona = codice >= 200 && codice < 300 && (corpo.ok === true || (corpo.ok === false && chiusi.length > 0));
const prima = statico.battito_guasto || null;
let guasto = null;
if (!funziona) {
  const rete = j.error !== undefined ? (typeof j.error === 'object' && j.error ? j.error.message || j.error.code : j.error) : '';
  guasto = String(corpo.error || rete || (codice ? `il Pannello ha risposto ${codice}` : 'il Pannello non risponde')).slice(0, 200);
} else if (corpo.ok === false && corpo.error) {
  // Ha chiuso qualcosa ma non tutto: lo riprova al giro dopo, e lo dice una volta sola.
  guasto = String(corpo.error).slice(0, 200);
}
if (guasto && guasto !== prima) {
  righe.push(`⚠️ <b>Il controllo della coda dell'ufficio non riesce</b>: ${esc(guasto)}. Riprovo da solo ogni 15 minuti; te lo dico quando torna a funzionare.`);
} else if (!guasto && prima) {
  righe.push('✅ <b>Il controllo della coda dell\'ufficio funziona di nuovo.</b>');
}
// In prova si ricorda lo stato (come gli altri flussi), ma non si manda niente.
statico.battito_guasto = guasto;

return [{ json: {
  manda: VERO && righe.length > 0,
  esito: guasto ? 'guasto' : chiusi.length ? 'chiusi' : 'niente',
  aperti: Number(corpo.aperti) || 0,
  chiusi: chiusi.length,
  orfani_in_prova: corpo.prova === true && Array.isArray(corpo.orfani) ? corpo.orfani.length : 0,
  messaggio: righe.join('\n'),
} }];
