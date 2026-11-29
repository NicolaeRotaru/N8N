// 32 · Leggi la richiesta — il sito (o Nicola a mano) chiede di archiviare o riaprire un cliente.
// Corpo: { tipo: 'archivia' | 'riapri', attivita: { id, nome }, chiave?, motivo?, nota? }.
// Basta anche la sola chiave della riga Clienti: le 4 attività cancellate dal sito il 29/11 non hanno più un id.
// Niente si cancella mai: questo flusso spegne, segna e sposta.
const cfg = $('Config').first().json;
const testo = (v) => (v === null || v === undefined ? '' : String(v)).trim();
const arrivo = $('Dal sito').first().json || {};
const b = (arrivo.body && typeof arrivo.body === 'object') ? arrivo.body : {};
const a = (b.attivita && typeof b.attivita === 'object') ? b.attivita : {};
const tipo = testo(b.tipo).toLowerCase();
const id = testo(a.id || b.id).toLowerCase();
const chiave = testo(b.chiave).toLowerCase();
const errori = [];
if (!['archivia', 'riapri'].includes(tipo)) errori.push(`tipo «${testo(b.tipo) || 'vuoto'}»: deve essere archivia o riapri`);
const idValido = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);
if (id && !idValido) errori.push('l\'id MyCity non è un id valido');
if (!idValido && !chiave) errori.push('manca sia l\'id MyCity sia la chiave del cliente');
if (chiave && !/^[a-z0-9][a-z0-9-]{0,80}$/.test(chiave)) errori.push('la chiave del cliente ha caratteri che non può avere');
return [{ json: {
  ok: errori.length === 0, errori, tipo,
  id: idValido ? id : '', chiave, nome: Array.from(testo(a.nome)).slice(0, 120).join(''),
  motivo: Array.from(testo(b.motivo)).slice(0, 40).join(''), nota: Array.from(testo(b.nota)).slice(0, 500).join(''),
  prova: testo(cfg.MODALITA).toLowerCase() !== 'vero',
} }];
