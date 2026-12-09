// 21b · Elenca le foto — un elemento per ogni foto dei prodotti, senza doppioni, per il nodo che le apre (HEAD).
//
// Le foto stanno in products.images: di solito un elenco di indirizzi, a volte di oggetti { url }. Ogni indirizzo
// si apre una volta sola anche se sta in più schede: il nodo dopo ne legge la risposta (stato, tipo, peso, impronta
// «etag») e «Controlla le schede» la riporta a ogni scheda che la usa.
//
// Senza prodotti letti, o senza foto, esce un elemento solo con salta = true: il nodo dopo non apre niente e il
// controllo delle schede lo sa (le foto restano «non controllate», mai «a posto»).

const cfg = $('Config').first().json;
const MAX_FOTO = Math.max(1, Math.floor(Number(cfg.MAX_FOTO)) || 500);

const j = $('Leggi i prodotti').isExecuted ? ($('Leggi i prodotti').first().json || {}) : {};
let righe = j.body;
if (typeof righe === 'string') { try { righe = JSON.parse(righe); } catch { righe = null; } }
const codice = Number(j.statusCode) || 0;
if (!Array.isArray(righe) || codice < 200 || codice >= 300) return [{ json: { salta: true, url: '', motivo: 'prodotti non letti' } }];

const indirizzo = (x) => (typeof x === 'string' ? x : x && typeof x === 'object' ? (x.url || x.src || '') : '');
const viste = new Map();
for (const p of righe) {
  const foto = Array.isArray(p.images) ? p.images : [];
  for (const x of foto) {
    const url = String(indirizzo(x) || '').trim();
    if (!/^https?:\/\//i.test(url)) continue;
    if (!viste.has(url)) viste.set(url, []);
    if (!viste.get(url).includes(p.id)) viste.get(url).push(p.id);
  }
}
if (!viste.size) return [{ json: { salta: true, url: '', motivo: 'nessuna foto' } }];
const tutte = [...viste.entries()];
return tutte.slice(0, MAX_FOTO).map(([url, prodotti], i) => ({ json: { salta: false, url, prodotti, n: i, oltre: Math.max(0, tutte.length - MAX_FOTO) } }));
