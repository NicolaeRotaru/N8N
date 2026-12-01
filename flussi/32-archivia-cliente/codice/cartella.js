// 32 · Decidi lo spostamento — la cartella Drive del cliente va in «Archivio clienti» (sotto CARTELLA_RADICE_CLIENTI)
// archiviando, e torna nella radice riaprendo. Cambiano solo i genitori della cartella: niente si cancella.
// L'archivio si crea la prima volta, se non c'è.
const cfg = $('Config').first().json;
const r = $('Leggi la richiesta').first().json;
const t = $('Trova il cliente').first().json;
const testo = (v) => (v === null || v === undefined ? '' : String(v)).trim();
const radice = testo(cfg.CARTELLA_RADICE_CLIENTI);
const esito = { sposta: false, crea_archivio: false, cartella_id: t.cartella_id, archivio_id: '', aggiungi: '', togli: '', nota: '' };
if (t.gia) { esito.nota = 'niente da spostare: era già così'; return [{ json: esito }]; }
if (!t.cartella_id) { esito.nota = 'la riga non ha la cartella Drive: niente da spostare'; return [{ json: esito }]; }
if (!radice) { esito.nota = 'manca CARTELLA_RADICE_CLIENTI nel Config: la cartella resta dov\'è'; return [{ json: esito }]; }
const letta = $('Leggi la cartella').isExecuted ? ($('Leggi la cartella').first().json || {}) : {};
const corpo = letta.body || letta;
if (letta.statusCode && letta.statusCode !== 200 || !Array.isArray(corpo.parents)) {
  esito.nota = 'la cartella Drive non si legge: resta dov\'è';
  return [{ json: esito }];
}
const cercato = $('Cerca l\'archivio').isExecuted ? ($('Cerca l\'archivio').first().json || {}) : {};
const trovati = ((cercato.body || cercato).files || []).filter((f) => f && f.id);
esito.archivio_id = trovati[0] ? trovati[0].id : '';
const genitori = corpo.parents;
if (r.tipo === 'archivia') {
  if (esito.archivio_id && genitori.includes(esito.archivio_id)) { esito.nota = 'la cartella è già nell\'archivio'; return [{ json: esito }]; }
  esito.crea_archivio = !esito.archivio_id;
  esito.aggiungi = esito.archivio_id;
  esito.togli = genitori.join(',');
  esito.sposta = true;
  esito.nota = esito.crea_archivio ? 'creo «Archivio clienti» e ci sposto la cartella' : 'sposto la cartella in «Archivio clienti»';
} else {
  if (genitori.includes(radice)) { esito.nota = 'la cartella è già nella radice dei clienti'; return [{ json: esito }]; }
  esito.aggiungi = radice;
  esito.togli = genitori.join(',');
  esito.sposta = true;
  esito.nota = 'riporto la cartella fra i clienti';
}
return [{ json: esito }];
