// 28c · Com'è andata — legge la risposta della porta della sveglia (POST /api/ufficio/sveglia) e decide cosa dire.
//
// Il Pannello (ad-mycity, pannello/src/app/api/ufficio/sveglia/route.ts) risponde:
//   { ok, prova, scelti: [{ senior, chiave, colore, motivo }], scartati: [{ chiave, senior?, motivo }],
//     conti: { ultime_24_ore, rossi_24_ore, ultima_ora }, avvisi: [], id?, via?, niente? }
// Quasi sempre non c'è niente da dire: chi è stato svegliato si vede nell'ufficio del Pannello, e il lavoro dell'AD
// torna da lì. Si parla solo quando la porta non funziona.
//
// Un errore vero (la porta risponde 4xx o 5xx, non risponde, risponde una cosa che non si legge o non dice «ok») va al
// «99 · Avvisi errori» UNA volta sola, finché non torna a funzionare: il flusso gira 4 volte all'ora, e lo stesso guasto
// detto 96 volte al giorno sarebbe rumore. Si fa come gli orfani del 28b: il guasto si ricorda nella memoria del flusso,
// senza le parole che contengono una cifra (un id, il codice della richiesta di Vercel), e si ridice solo se cambia.
// Questo nodo NON lancia l'errore: lo prepara. Lo lancia «Manda il guasto al 99», dopo. Così questo nodo finisce bene e
// la memoria che scrive arriva a n8n anche quando il giro finisce in errore.
// Quando la porta torna a funzionare dopo un guasto detto, Nicola lo sa su Telegram (in prova e in vero, come il guasto).

const statico = $getWorkflowStaticData('global');
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const j = $('Chiama la sveglia del Pannello').first().json || {};
const codice = Number(j.statusCode) || 0;
let corpo = j.body !== undefined ? j.body : j.data;
if (typeof corpo === 'string') {
  // Una pagina al posto dei dati (il 404 di Vercel prima che la rotta esista) non si incolla nell'avviso.
  const pagina = /^\s*</.test(corpo);
  try { corpo = JSON.parse(corpo); } catch { corpo = { error: pagina ? `il Pannello ha risposto${codice ? ` ${codice}` : ''} con una pagina invece che coi dati` : `risposta che non si legge: ${corpo.slice(0, 200)}` }; }
}
// Senza corpo il motivo lo danno l'errore di rete o il codice HTTP, qui sotto.
if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) corpo = {};

// Un giro riuscito è un 2xx con ok:true. Tutto il resto è un guasto.
const funziona = codice >= 200 && codice < 300 && corpo.ok === true;
let guasto = null;
if (!funziona) {
  const rete = j.error !== undefined ? (typeof j.error === 'object' && j.error ? j.error.message || j.error.code : j.error) : '';
  guasto = String(corpo.error || rete || (codice ? `il Pannello ha risposto ${codice}` : 'il Pannello non risponde')).slice(0, 300);
}
const prima = statico.sveglia_guasto || null;
const firma = guasto ? `${codice}|${guasto.replace(/\S*\d\S*/g, '#')}` : null;
statico.sveglia_guasto = firma;

if (guasto) {
  const nuovo = firma !== prima;
  return [{ json: {
    al_99: nuovo, manda: false, esito: nuovo ? 'guasto' : 'guasto già detto', codice, guasto,
    messaggio: `La sveglia dei senior non riesce: ${guasto}. Riprovo da sola ai minuti 7, 22, 37 e 52 di ogni ora; ` +
      'te lo ridico solo se il guasto cambia, e ti scrivo quando torna a funzionare.',
  } }];
}

// La porta funziona: si riassume chi è stato scelto e perché gli altri no.
const elenco = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const scelti = elenco(corpo.scelti);
const scartati = elenco(corpo.scartati);
const prova = corpo.prova !== false;
const motivi = {};
for (const s of scartati) { const m = String(s.motivo || 'senza motivo').slice(0, 80); motivi[m] = (motivi[m] || 0) + 1; }
const perMotivo = Object.entries(motivi).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([m, n]) => `${n} ${m}`);
const chi = scelti.slice(0, 6).map((s) => `${String(s.senior || '?').slice(0, 40)} (${String(s.colore || '?').slice(0, 10)}: ${String(s.motivo || s.chiave || '').slice(0, 80)})`);
if (scelti.length > 6) chi.push(`e altri ${scelti.length - 6}`);
const riassunto = [
  scelti.length ? `${prova ? 'In prova sveglierebbe' : 'Svegliati'}: ${chi.join('; ')}.` : `${prova ? 'In prova: nessuno' : 'Nessuno'} da svegliare.`,
  scartati.length ? `Scartati ${scartati.length}: ${perMotivo.join(', ')}.` : '',
].filter(Boolean).join(' ');

const tornata = prima !== null;
return [{ json: {
  al_99: false,
  manda: tornata,
  esito: prova ? 'prova' : scelti.length ? 'svegliati' : 'niente',
  prova,
  scelti: scelti.length,
  scartati: scartati.length,
  conti: corpo.conti && typeof corpo.conti === 'object' ? corpo.conti : null,
  avvisi: Array.isArray(corpo.avvisi) ? corpo.avvisi.slice(0, 5).map((a) => String(a).slice(0, 200)) : [],
  id: corpo.id || null,
  via: corpo.via || null,
  riassunto,
  messaggio: tornata ? `✅ <b>La sveglia dei senior funziona di nuovo.</b> ${esc(riassunto)}` : '',
} }];
