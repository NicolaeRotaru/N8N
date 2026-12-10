// 28c · Com'è andata — legge la risposta della porta della sveglia (POST /api/ufficio/sveglia) e decide cosa dire.
//
// Il Pannello (ad-mycity, pannello/src/app/api/ufficio/sveglia/route.ts) risponde:
//   { ok, prova, scelti: [{ senior, chiave, colore, motivo }], scartati: [{ chiave, senior?, motivo }],
//     conti: { ultime_24_ore, rossi_24_ore, ultima_ora }, avvisi: [], id?, via?, niente?, guasto_aperto? }
// guasto_aperto = { da, motivo }: l'ultima sveglia vera non è partita e dopo nessuna è partita (G2 del terzo collaudo,
// 11/12/2026). Il nome è quello deciso col coordinatore finché lo SPEC non ne scrive un altro.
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
// «Torna a funzionare» vuol dire che la porta lo ha DIMOSTRATO (m1 del ricollaudo del 10/12/2026): una sveglia presa da
// n8n (via «ad») o una risposta in prova andata a buon fine. Non bastano un 200 «niente» (nessuno da svegliare: non ha
// mandato niente a n8n) né un id con via «incerto» (la riga è scritta, ma n8n non ha detto di averla presa: m6 e m-D del
// terzo collaudo). Un 200 che non dimostra lascia il guasto ricordato e non manda niente.
//
// Il guasto aperto (G2 del terzo collaudo): il 28c chiama senza segnali. Se il 28 rifiuta le sveglie che partono dai rossi
// del 21 e la caccia non ha niente per i senior di prova (di notte sempre), la porta risponde 200 «niente», e prima il
// guasto restava muto fino alle 07:07. Ora una risposta con guasto_aperto è un guasto, anche se è un 200: va al 99 una
// volta sola, anche di notte, e finché il campo c'è non si scrive «funziona di nuovo». Il guasto aperto ha la stessa
// firma del 502 con cui la porta dice lo stesso rifiuto («la sveglia non è partita: <motivo>»): il 99 non lo ridice
// quando la porta passa dall'una all'altra risposta.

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

// Un giro riuscito è un 2xx con ok:true e senza un guasto aperto. Tutto il resto è un guasto.
const funziona = codice >= 200 && codice < 300 && corpo.ok === true;
const ga = corpo.guasto_aperto;
const aperto = ga !== undefined && ga !== null && ga !== false;
let guasto = null;
let codiceFirma = codice;
let dalle = '';
if (!funziona) {
  const rete = j.error !== undefined ? (typeof j.error === 'object' && j.error ? j.error.message || j.error.code : j.error) : '';
  guasto = String(corpo.error || rete || (codice ? `il Pannello ha risposto ${codice}` : 'il Pannello non risponde')).slice(0, 300);
} else if (aperto) {
  const motivo = String((ga && typeof ga === 'object' ? ga.motivo : '') ?? '').replace(/^\s*la sveglia non è partita\s*:\s*/i, '').trim();
  guasto = `la sveglia non è partita: ${motivo || "n8n non ha preso l'ultima sveglia"}`.slice(0, 300);
  codiceFirma = 502; // come il 502 della porta per lo stesso rifiuto
  const t = Date.parse(ga && typeof ga === 'object' ? ga.da : '');
  if (Number.isFinite(t)) dalle = new Date(t).toLocaleString('it-IT', { timeZone: 'Europe/Rome', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
}
const prima = statico.sveglia_guasto || null;
const firma = guasto ? `${codiceFirma}|${guasto.replace(/\S*\d\S*/g, '#')}` : null;
// Le prove che la sveglia funziona davvero: solo in un 2xx con ok:true e senza guasto aperto.
const presa = !guasto && corpo.via === 'ad';
const inProva = !guasto && corpo.prova === true;
const dimostra = presa || inProva;
if (guasto) statico.sveglia_guasto = firma;
else if (dimostra) statico.sveglia_guasto = null;
// Altrimenti (un 200 «niente») il guasto ricordato resta com'era: non si chiude e non si ridice.

if (guasto) {
  const nuovo = firma !== prima;
  return [{ json: {
    al_99: nuovo, manda: false, esito: nuovo ? 'guasto' : 'guasto già detto', codice, guasto, aperto: funziona && aperto,
    messaggio: `La sveglia dei senior non riesce: ${guasto}. ` +
      (funziona && aperto ? `L'ultima sveglia vera non è partita${dalle ? ` (dalle ${dalle})` : ''} e dopo nessuna è partita: anche i rossi della sentinella non arrivano ai senior. ` : '') +
      'Riprovo da sola ai minuti 7, 22, 37 e 52 di ogni ora; te lo ridico solo se il guasto cambia, e ti scrivo quando torna a funzionare.',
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

const tornata = prima !== null && dimostra;
return [{ json: {
  al_99: false,
  manda: tornata,
  esito: prova ? 'prova' : scelti.length ? 'svegliati' : 'niente',
  // Un guasto detto e non ancora smentito da una sveglia presa o da una prova riuscita.
  guasto_ricordato: statico.sveglia_guasto !== null && statico.sveglia_guasto !== undefined,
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
