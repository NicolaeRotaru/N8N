// 25 · Prepara il lavoro per l'AD — i numeri li ha già fatti «Calcola i numeri» (lo stesso codice del
// 17). Qui si decide il momento (piano del mattino, punto di mezzogiorno, report della sera, review del
// venerdì) e si scrive il compito per «Chiedi all'AD»: istruzioni per esteso, i numeri come dati, lo schema.
// In MODALITA prova il lavoro parte con «non_mandare»: la routine dell'AD non si accende e non si conta.
//
// Mezzogiorno (dal 9/12/2026) parla solo se qualcosa è cambiato dal giro prima: un numero mosso o un
// segnale nuovo. Il server dell'AD faceva lo stesso col suo «delta-gate». Senza novità, niente AD e niente messaggio.
// La sera (dal 10/12) confronta coi numeri del mattino, non col giro di mezzogiorno di sei ore prima.

const cfg = $('Config').first().json;
const a = $('Calcola i numeri').first().json;
const VERO = String(cfg.MODALITA || '').trim().toLowerCase() === 'vero';
const ora = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
const forzato = String(cfg.MOMENTO || '').trim().toLowerCase();
let daVenerdi = false;
try { daVenerdi = $('Il venerdì alle 15').isExecuted === true; } catch { daVenerdi = false; }
const MOMENTI = ['mattino', 'mezzogiorno', 'sera', 'settimana'];
const momento = MOMENTI.includes(forzato) ? forzato : daVenerdi ? 'settimana' : ora < 10 ? 'mattino' : ora < 15 ? 'mezzogiorno' : 'sera';

// La memoria del flusso (vale solo nei giri automatici, non in quelli a mano).
const memoria = $getWorkflowStaticData('global');
// Un segnale si riconosce dal suo tipo, non dal titolo: «4 ordini fermi» che diventano 3 non è un segnale nuovo.
const chiave = (s) => String(s.id || s.titolo || '');
const accesi = (a.sentinelle || []).map(chiave);
const primaAccesi = Array.isArray(memoria.segnali_prima) ? memoria.segnali_prima : null;
const nuove = (a.sentinelle || []).filter((s) => !primaAccesi || !primaAccesi.includes(chiave(s))).map((s) => String(s.titolo || ''));
// Le finestre «ultime 24 ore» scorrono da sole: un ordine di ieri che esce dalla finestra non è una notizia (collaudo del
// 10/12). Contano i totali che crescono solo quando succede qualcosa, e i problemi che aumentano.
const NOTIZIE = ['ordini_creati', 'ordini_pagati', 'clienti', 'negozi_da_approvare', 'recensioni', 'lead_negozi', 'ordini_fermi', 'pagati_senza_payout', 'carrelli_da_recuperare'];
const mossi = NOTIZIE.filter((k) => typeof (a.delta || {})[k] === 'number' && a.delta[k] > 0);
if (!a.cieco) memoria.segnali_prima = accesi;

// I numeri del mattino restano per la sera dello stesso giorno (giorno di Piacenza).
const giornoDi = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date(iso));
let daStamattina = null;
if (momento === 'sera') {
  const m = memoria.mattino && typeof memoria.mattino === 'object' && memoria.mattino.data && giornoDi(memoria.mattino.data) === giornoDi(a.quando) ? memoria.mattino : null;
  const delta = {};
  for (const [k, v] of Object.entries(a.numeri || {})) {
    const q = m && m.numeri ? m.numeri[k] : undefined;
    if (typeof v === 'number' && typeof q === 'number') delta[k] = Math.round((v - q) * 100) / 100;
  }
  daStamattina = { mattino: m ? m.data : null, delta };
}
if (momento === 'mattino' && !a.cieco) memoria.mattino = { data: a.quando, numeri: a.numeri };

let settimana = null;
if (momento === 'settimana') {
  const p = memoria.settimana_prima && typeof memoria.settimana_prima === 'object' ? memoria.settimana_prima : null;
  const delta = {};
  for (const [k, v] of Object.entries(a.numeri || {})) {
    const q = p && p.numeri ? p.numeri[k] : undefined;
    if (typeof v === 'number' && typeof q === 'number') delta[k] = Math.round((v - q) * 100) / 100;
  }
  settimana = { prima: p ? p.data : null, delta };
  if (!a.cieco) memoria.settimana_prima = { data: a.quando, numeri: a.numeri };
}

const COMUNE = 'Scrivi in italiano semplice, per Nicola, il proprietario di MyCity (il marketplace dei negozi di Piacenza). ' +
  'I numeri nei dati sono misurati dal codice: usali così come sono, non inventarne altri e non ricalcolarli. ' +
  'Un valore null vuol dire «non misurato»: dillo, non scriverlo come zero. «gap» elenca cosa non si è potuto leggere. ' +
  'Niente sigle tecniche, niente percorsi di file. Testo semplice senza markdown.';
const COMPITI = {
  mattino: `${COMUNE} Al massimo 1200 caratteri. È il PIANO DEL MATTINO: apri con «Il punto adesso» (due frasi), poi le tre mosse più utili di oggi per arrivare a più ordini pagati, ognuna con chi la fa e perché, partendo dalle sentinelle accese. Chiudi con una riga «Cosa non ho verificato».`,
  mezzogiorno: `${COMUNE} Al massimo 800 caratteri. È il PUNTO DI MEZZOGIORNO, il controllo di metà giornata: apri con «A metà giornata» (due frasi su cosa è cambiato da stamattina: i numeri mossi sono in «mossi» e «delta», i segnali nuovi in «sentinelle_nuove»), poi al massimo due correzioni di rotta per il pomeriggio, ognuna con chi la fa. Poi «Da Nicola entro sera:» con la cosa che serve da lui, o «niente». Chiudi con una riga «Cosa non ho verificato».`,
  sera: `${COMUNE} Al massimo 1200 caratteri. È il REPORT DELLA SERA: apri con «Com'è andata oggi» (due frasi, coi numeri delle ultime 24 ore e il confronto con stamattina in «da_stamattina.delta»; se «da_stamattina.mattino» è null il giro del mattino oggi non c'è stato e non c'è confronto: dillo), poi cosa resta aperto per domani partendo dalle sentinelle accese. Chiudi con una riga «Cosa non ho verificato».`,
  settimana: `${COMUNE} Al massimo 2000 caratteri. È la REVIEW DELLA SETTIMANA, il venerdì: apri con «La settimana in breve» (due frasi coi numeri degli ultimi 7 giorni e il confronto con la review di una settimana fa in «settimana.delta»; se «settimana.prima» è null è la prima review e non c'è confronto: dillo). Poi cosa ha funzionato e cosa no, guardando numeri, sentinelle e negozi fermi. Poi le tre mosse per la prossima settimana, ognuna con chi la fa e il numero che deve muovere. Poi le decisioni che servono da Nicola. Chiudi con una riga «Cosa non ho verificato».`,
};
const lavoro = {
  flusso: '25 · Numeri del mattino e della sera',
  compito: COMPITI[momento],
  dati: { momento, quando: a.quando, numeri: a.numeri, delta: a.delta, sentinelle: a.sentinelle, negozi_fermi: a.negozi_fermi, gap: a.gap, cieco: a.cieco,
    ...(momento === 'mezzogiorno' ? { mossi, sentinelle_nuove: nuove } : {}),
    ...(daStamattina ? { da_stamattina: daStamattina } : {}),
    ...(settimana ? { settimana } : {}) },
  schema: { type: 'object', properties: { testo: { type: 'string' } }, required: ['testo'] },
};
// Il silenzio di mezzogiorno vale solo se c'è un giro prima con cui confrontare: al primo giro si parla.
const tranquillo = momento === 'mezzogiorno' && !a.cieco && !!a.giro_prima && primaAccesi !== null && !mossi.length && !nuove.length;
if (tranquillo) { lavoro.non_mandare = 'a mezzogiorno niente di nuovo dal giro prima'; lavoro.silenzio = true; }
else if (!VERO) lavoro.non_mandare = 'modalità prova del flusso 25';
else if (a.cieco) lavoro.non_mandare = 'database non leggibile: niente numeri da commentare';
return [{ json: lavoro }];
