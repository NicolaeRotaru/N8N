// 21 · Sveglia: prepara i segnali — le sentinelle accese diventano i «segnali» della sveglia dei senior.
//
// 10/12/2026, Nicola: «voglio che siano proprio tutti i senior che da soli si accendono». Il 21 vede un problema (ordini
// fermi, payout fermi, carrelli…) e lo dice al Pannello (POST /api/ufficio/sveglia). Il Pannello decide se svegliare il
// senior che se ne occupa (ordini-fermi → operations, payout-fermo → finanza…) e con quali tetti. Qui non si decide
// niente: si prepara il corpo.
//
// Si arriva qui solo se «Sveglia accesa?» ha detto sì. SVEGLIA, senza badare a maiuscole e spazi: «prova» chiede al
// Pannello chi sveglierebbe senza svegliare nessuno; accesa, vera, vero, sì, si, on, true svegliano davvero (la stessa
// lista di SVEGLIA_ACCENDONO in costruisci.mjs); ogni altro valore è spenta e qui non si chiama niente.
// Si chiama il Pannello solo se ci sono sentinelle accese e il giro NON è cieco: senza il database letto nessun segnale
// è sicuro, e non si sveglia nessuno.
// Le misure sono quelle della porta: al massimo 20 segnali, id di 2-40 lettere minuscole, cifre o trattini, firma fino a
// 500 caratteri, titolo fino a 600, colore rosso/giallo/verde (anche col pallino). Un segnale fuori misura si scarta qui,
// così non fa rifiutare (400) anche gli altri. Restituire niente ferma questo ramo: l'avviso a Nicola non c'entra.

const cfg = $('Config').first().json;
const v = $('Valuta le sentinelle').first().json || {};
const SVEGLIA = String(cfg.SVEGLIA || '').trim().toLowerCase();
const ACCENDONO = ['accesa', 'vera', 'vero', 'sì', 'si', 'on', 'true'];
const prova = SVEGLIA === 'prova';
if (!prova && !ACCENDONO.includes(SVEGLIA)) return [];
if (v.cieco !== false) return [];

const COLORI = { '🔴': 'rosso', '🟡': 'giallo', '🟢': 'verde', rosso: 'rosso', giallo: 'giallo', verde: 'verde' };
const PRIMA = { rosso: 0, giallo: 1, verde: 2 };
// Il taglio non lascia mezza emoji (una coppia di caratteri spezzata a metà).
const taglia = (s, n) => {
  let t = String(s ?? '').trim();
  if (t.length <= n) return t;
  t = t.slice(0, n - 1);
  if (/[\uD800-\uDBFF]$/.test(t)) t = t.slice(0, -1);
  return `${t}…`;
};
// La firma dice al Pannello se è lo stesso problema di prima. Se supera 500 caratteri (gli ordini fermi la fanno con
// l'elenco degli id) si tiene l'inizio più un'impronta di tutta: due firme lunghe diverse restano diverse.
const impronta = (s) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
};
const firmaCorta = (s) => {
  const f = String(s ?? '').trim();
  if (f.length <= 500) return f;
  let t = f.slice(0, 490);
  if (/[\uD800-\uDBFF]$/.test(t)) t = t.slice(0, -1);
  return `${t}#${impronta(f)}`;
};

const segnali = (Array.isArray(v.sentinelle) ? v.sentinelle : [])
  .filter((s) => s && typeof s === 'object')
  .map((s, ordine) => ({ ordine, id: String(s.id ?? ''), colore: COLORI[String(s.colore ?? '').trim().toLowerCase()],
    firma: firmaCorta(s.firma), titolo: taglia(s.titolo, 600), cosa_fare: taglia(s.cosa_fare, 600) }))
  .filter((s) => /^[a-z0-9-]{2,40}$/.test(s.id) && s.colore && s.firma && s.titolo)
  // Se fossero più di 20 (oggi le sentinelle sono 8), restano prima i rossi.
  .sort((a, b) => PRIMA[a.colore] - PRIMA[b.colore] || a.ordine - b.ordine)
  .slice(0, 20)
  .map(({ id, colore, firma, titolo, cosa_fare }) => ({ id, colore, firma, titolo, ...(cosa_fare ? { cosa_fare } : {}) }));
if (!segnali.length) return [];

return [{ json: { corpo: { prova, segnali } } }];
