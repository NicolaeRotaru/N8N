// Il banco di prova del secondo collaudo del flusso 21b (9/12/2026): simula un giorno intero del flusso (le quattro
// letture, le foto, il controllo, Telegram, «Ricorda») e la memoria fra un giorno e l'altro. Lo usa 21b-controllo-schede-casi.test.mjs.
// Banco del secondo collaudo del 21b: stessi nodi Code veri, più giorni di fila con la stessa memoria.
import { readFileSync } from 'node:fs';
import { eseguiCodice } from './esegui-codice.mjs';

const QUI = new URL('../21b-controllo-schede/codice/', import.meta.url);
export const ELENCA = readFileSync(new URL('elenca-foto.js', QUI), 'utf8');
export const RICORDA = readFileSync(new URL('ricorda.js', QUI), 'utf8');
export const CONTROLLA = readFileSync(new URL('controlla-schede.js', QUI), 'utf8');
export const VERI = JSON.parse(readFileSync(new URL('./fixture/schede-prodotto-2026-12-09.json', import.meta.url), 'utf8'));

export const ALIM = '128a1859-a058-4af3-ab79-24eeefcd9f2b';
export const LATT = '1dcaf385-c1b2-4315-9ab9-5dc3fe0ac4b8';
export const NEG = 'c0b240c0-2a86-4218-9d0f-5154f08ff929';
export const cat = (slug) => VERI.categorie.find((c) => c.slug === slug).id;

export const risposta = (righe, totale = righe.length) => [{ json: { statusCode: 200, headers: { 'content-range': `0-${Math.max(righe.length - 1, 0)}/${totale}` }, body: righe } }];
export const rotta = (codice = 500) => [{ json: { error: { message: `Request failed with status code ${codice}` } } }];
const config = (extra = {}) => [{ json: { MODALITA: 'vero', SILENZIO: '22-7', MAX_FOTO: 500, FOTO_MIN_KB: 15, FOTO_MAX_MB: 8, PREZZO_ALTO_ALIMENTI: 200, ...extra } }];
let n = 0;
export const foto = (k) => `https://clmpyfvpvfjgeviworth.supabase.co/storage/v1/object/public/products/x/${k}.jpg`;

export const scheda = (extra = {}) => {
  const id = extra.id || `p-${++n}`;
  return {
    id, name: 'Prodotto', description: 'Descrizione abbastanza lunga da non essere cortissima, scritta dal negozio.',
    price: 3.5, compare_at_price: null, images: [foto(id)], seller_id: NEG, status: 'available', category_id: cat('alimentari-dispensa'), stock: 10,
    unit: 'pezzo', condition: 'nuovo', tags: ['x', 'y'], has_variants: false, non_recedibile: false, tipo: 'prodotto', tolto_dallo_staff_at: null,
    ...extra, attributes: { marca: 'Bottega', alt_text: 'Foto del prodotto', conservazione: 'Luogo fresco', ...(extra.attributes || {}) },
  };
};

// telegram: 'ok' | 'errore' | la risposta esatta. modo: 'trigger' (n8n salva la memoria) | 'manual' (n8n NON salva la memoria statica).
export async function giorno({ prodotti, categorie = VERI.categorie, negozi = VERI.negozi, varianti = [], teste = {}, cfg = {}, statico, adesso = '2026-12-08T06:20:00Z', letture = {}, telegram = 'ok', modo = 'trigger' }) {
  const lavoro = modo === 'manual' ? structuredClone(statico) : statico;
  const nodi = {
    Config: config(cfg),
    'Leggi i prodotti': letture.prodotti || risposta(prodotti),
    'Leggi le categorie': letture.categorie || risposta(categorie),
    'Leggi i negozi': letture.negozi || risposta(negozi),
    'Leggi le varianti': letture.varianti || risposta(varianti),
  };
  const elenco = await eseguiCodice(ELENCA, { nodi, nascondi: ['URL'] });
  nodi['Elenca le foto'] = elenco;
  nodi['Controlla le foto'] = elenco.map((e) => {
    if (e.json.salta) return { json: { error: { message: 'URL parameter must be a string, got ""' } } };
    const k = e.json.url.split('/').pop().replace('.jpg', '');
    const t = teste[e.json.url] ?? VERI.foto[k] ?? [200, 'image/jpeg', 90000, `etag-${k}`];
    if (t === 'rete') return { json: { error: { message: 'ECONNRESET' } } };
    return { json: { statusCode: t[0], headers: { 'content-type': t[1], 'content-length': String(t[2]), ...(t[3] ? { etag: `"${t[3]}"` } : {}) } } };
  });
  const r = (await eseguiCodice(CONTROLLA, { nodi, statico: lavoro, nascondi: ['URL'], adesso }))[0].json;
  let ricorda = null;
  if (r.manda) {
    nodi['Controlla le schede'] = [{ json: r }];
    const input = telegram === 'ok' ? [{ json: { ok: true, result: { message_id: 1 } } }]
      : telegram === 'errore' ? [{ json: { error: { message: 'Bad Request: chat not found' } } }] : [{ json: telegram }];
    ricorda = await eseguiCodice(RICORDA, { nodi, statico: lavoro, input }).then((x) => x[0].json, (e) => ({ errore: e.message }));
  }
  return { ...r, ricorda };
}
export const regole = (r, id) => (r.schede.find((s) => s.id === id)?.problemi || []).map((x) => `${x.gravita}:${x.regola}`);
export const riassumi = (r) => ({ manda: r.manda, cambiato: r.cambiato, nuove: r.nuove, risolte: r.risolte, portate: r.portate, gap: r.gap });
