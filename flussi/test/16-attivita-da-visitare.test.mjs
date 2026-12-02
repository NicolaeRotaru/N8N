// Le prove del 16 · Attività da visitare: la domanda alla mappa, la fila (catene, categorie escluse, doppioni,
// già su MyCity, già proposte, senza nome), la mappa che non risponde, il lavoro per l'AD, i messaggi e le righe
// della tabella. Mappa finta, nessuna rete.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eseguiCodice } from './esegui-codice.mjs';
import { costruisci, controlla, CONFIG_16, TABELLA_ID } from '../16-attivita-da-visitare/costruisci.mjs';

const leggi = (n) => readFileSync(new URL(`../16-attivita-da-visitare/codice/${n}`, import.meta.url), 'utf8');
const DOMANDA = leggi('prepara-domanda.js');
const FILA = leggi('metti-in-fila.js');
const LAVORO = leggi('prepara-lavoro.js');
const COMPONI = leggi('componi.js');
const RIGHE = leggi('righe-tabella.js');
// Il ramo verso la mappa del sito (29/11/2026). Letto senza fermare la raccolta se manca: così sul codice vecchio
// diventano rosse solo le prove nuove, non tutte.
const FILA_SITO = (() => { try { return leggi('fila-sito.js'); } catch { return null; } })();

const cfg = (extra = {}) => [{ json: { MODALITA: 'vero', ...CONFIG_16, ...extra } }];
const C = { lat: CONFIG_16.CENTRO_LAT, lon: CONFIG_16.CENTRO_LON };
// ~111 m per millesimo di grado di latitudine
const nodo = (id, tags, dLatMillesimi = 1, tipo = 'node') => (tipo === 'node'
  ? { type: 'node', id, lat: C.lat + dLatMillesimi / 1000, lon: C.lon, tags }
  : { type: tipo, id, center: { lat: C.lat + dLatMillesimi / 1000, lon: C.lon }, tags });
// La forma vera di n8n (risposta «text» con fullResponse): il testo sta in `data` (collaudo G2: le prove usavano `body`).
const mappa = (elements) => [{ json: { statusCode: 200, statusMessage: 'OK', headers: { 'content-type': 'application/json' }, data: JSON.stringify({ version: 0.6, elements }) } }];
const negozi = (nomi) => [{ json: { statusCode: 200, body: nomi.map((store_name, i) => ({ id: `u${i}`, store_name })) } }];
const proposte = (righe) => (righe.length ? righe.map((json) => ({ json })) : [{ json: {} }]);

const ELEMENTI = [
  nodo(1, { name: 'Macelleria Bersani', shop: 'butcher', phone: '+39 0523 000000', 'addr:street': 'Via Roma', 'addr:housenumber': '10' }, 3),
  nodo(2, { name: 'Bar Sport', amenity: 'bar', website: 'https://barsport.example', 'contact:instagram': 'barsport' }, 40),
  nodo(3, { name: 'Conad City', shop: 'supermarket' }, 2),
  nodo(4, { name: 'Pizzeria Marchio', amenity: 'restaurant', brand: 'Marchio', 'brand:wikidata': 'Q1' }, 2),
  nodo(5, { name: 'Tigotà', shop: 'chemist' }, 2),
  nodo(6, { name: 'Scommesse Rossi', shop: 'bookmaker' }, 2),
  nodo(7, { name: 'Frutta & Verdura Da Gino', shop: 'greengrocer' }, 5),
  nodo(77, { name: 'Frutta & Verdura Da Gino', shop: 'greengrocer' }, 5.2, 'way'),
  nodo(8, { name: 'Panificio Pane Quotidiano', shop: 'bakery' }, 1),
  nodo(9, { name: 'Enoteca Già Proposta', shop: 'wine' }, 4),
  nodo(10, { shop: 'florist' }, 4),
  nodo(11, { name: 'Negozio Chiuso', shop: 'clothes', opening_hours: 'closed' }, 4),
  nodo(12, { name: 'Ottica Lontana', shop: 'optician' }, 44),
];

const fila = (extra = {}) => eseguiCodice(FILA, { nodi: {
  Config: cfg(extra.cfg),
  'Chiedi alla mappa': extra.mappa || mappa(ELEMENTI),
  'Leggi i negozi di MyCity': extra.negozi || negozi(['Pane Quotidiano', 'Casa Linda']),
  'Leggi le attività già proposte': extra.proposte || proposte([{ osm: 'node/9', stato: 'visitata' }, { osm: 'node/999', stato: 'si' }]),
  // Senza `sito` il nodo «Leggi gli stati dal sito» non ha girato: «Metti in fila» deve fare come prima, con la tabella.
  ...(extra.sito ? { 'Leggi gli stati dal sito': extra.sito } : {}),
} });

test('la domanda: raggio e centro dal Config, anche chi non ha nome; un Config storto si ferma', async () => {
  const [{ json: d }] = await eseguiCodice(DOMANDA, { nodi: { Config: cfg() } });
  assert.match(d.domanda, /around:5000,45\.0529,9\.6917/);
  assert.match(d.domanda, /\["shop"\];/, 'si chiede shop senza filtrare il nome: chi non ha nome si conta, non sparisce');
  assert.ok(d.url.startsWith('https://overpass-api.de/api/interpreter?data='));
  await assert.rejects(eseguiCodice(DOMANDA, { nodi: { Config: cfg({ RAGGIO_M: 0 }) } }), /raggio/);
  await assert.rejects(eseguiCodice(DOMANDA, { nodi: { Config: cfg({ CENTRO_LAT: 'x' }) } }), /centro/);
});

test('la fila: fuori catene, scommesse, chiusi, doppioni, già su MyCity, già proposte; prima il fresco', async () => {
  const [{ json: r }] = await fila();
  assert.equal(r.letta, true);
  const nomi = r.fila.map((a) => a.nome);
  assert.deepEqual(nomi.slice(0, 2), ['Macelleria Bersani', 'Frutta & Verdura Da Gino'], 'il fresco viene prima');
  for (const fuori of ['Conad City', 'Pizzeria Marchio', 'Tigotà', 'Scommesse Rossi', 'Panificio Pane Quotidiano', 'Enoteca Già Proposta', 'Negozio Chiuso']) {
    assert.ok(!nomi.includes(fuori), `${fuori} non deve stare in fila`);
  }
  assert.equal(nomi.filter((n) => n === 'Frutta & Verdura Da Gino').length, 1, 'punto ed edificio dello stesso negozio contano una volta');
  assert.ok(nomi.indexOf('Bar Sport') > nomi.indexOf('Frutta & Verdura Da Gino'));
  const c = r.conti;
  assert.equal(c.letti, ELEMENTI.length);
  assert.equal(c.catene, 3, 'Conad (per nome), Pizzeria Marchio (marchio), Tigotà (per nome)');
  assert.equal(c.categorie_escluse, 1);
  assert.equal(c.chiuse, 1);
  assert.equal(c.doppioni, 1);
  assert.equal(c.gia_su_mycity, 1);
  assert.equal(c.gia_proposte, 1);
  assert.equal(c.senza_nome, 1, 'chi non ha nome si conta (scorciatoie #11)');
  assert.equal(c.in_fila, 4);
  assert.equal(c.letti, c.senza_nome + c.senza_posizione + c.chiuse + c.catene + c.categorie_escluse + c.doppioni + c.gia_su_mycity + c.gia_proposte + c.fuori_raggio + c.in_fila, 'ogni elemento della mappa finisce in un conto');
  assert.deepEqual(c.stati_finora, { visitata: 1, si: 1 });
  const m = r.fila[0];
  assert.equal(m.osm, 'node/1');
  assert.match(m.perche, /^fresco/);
  assert.doesNotMatch(m.perche, /Pane Quotidiano/, 'dal 1/12 la distanza da Pane Quotidiano non dà priorità');
  assert.match(m.perche, /non ha un sito/);
  assert.match(m.perche, /1 altra attività entro 150 m/, 'l’Enoteca già proposta è a ~111 m');
  assert.equal(m.punteggio, 107, 'fresco 100 + telefono 5 + un vicino 2; niente punti per sito e social mancanti');
  assert.equal(m.offerta, 'sito, social');
  assert.equal(m.indirizzo, 'Via Roma 10');
  assert.ok(m.mappa.startsWith('https://www.google.com/maps/search/?api=1&query=Macelleria%20Bersani'));
  const bar = r.fila.find((a) => a.nome === 'Bar Sport');
  assert.equal(bar.offerta, '', 'ha sito e social: non gli si propone di rifarli a scatola chiusa');
});

test('la priorità dal 1/12/2026: prima chi vende subito, poi chi ha più attività intorno; distanza da Pane Quotidiano, sito e social non contano', async () => {
  const el = [
    // un fresco lontano 4 km, senza telefono e con sito e social: batte comunque i regali sotto casa
    nodo(501, { name: 'Ortofrutta Periferia', shop: 'greengrocer', website: 'https://x.example', 'contact:instagram': 'x' }, 36),
    // regali a 100 m, senza sito né social, col telefono e gli orari: viene dopo
    nodo(502, { name: 'Fiori Sotto Casa', shop: 'florist', phone: '+39 0523 1', opening_hours: 'Mo-Sa 09:00-19:00' }, 1),
    // due macellerie: una in una via con tre negozi intorno, l'altra isolata e più vicina a Pane Quotidiano
    nodo(503, { name: 'Macelleria Isolata', shop: 'butcher' }, 9),
    nodo(504, { name: 'Macelleria in Via Piena', shop: 'butcher' }, 20),
    nodo(505, { name: 'Abbigliamento Uno', shop: 'clothes' }, 20.5),
    nodo(506, { name: 'Scarpe Due', shop: 'shoes' }, 21),
    nodo(507, { name: 'Officina Tre', shop: 'car_repair' }, 19.5),
  ];
  const [{ json: r }] = await fila({ mappa: mappa(el), cfg: { QUANTE_A_SETTIMANA: 30 } });
  const nomi = r.fila.map((a) => a.nome);
  assert.deepEqual(nomi.slice(0, 3), ['Macelleria in Via Piena', 'Macelleria Isolata', 'Ortofrutta Periferia'],
    'fresco prima; dentro il fresco chi ha più attività intorno, non chi è più vicino a Pane Quotidiano');
  assert.ok(nomi.indexOf('Ortofrutta Periferia') < nomi.indexOf('Fiori Sotto Casa'), 'chi vende subito batte i regali, anche a 4 km');
  const piena = r.fila.find((a) => a.nome === 'Macelleria in Via Piena');
  assert.equal(piena.punteggio, 106, 'fresco 100 + 3 attività entro 150 m (2 punti l’una)');
  assert.match(piena.perche, /3 altre attività entro 150 m/);
  assert.equal(r.fila.find((a) => a.nome === 'Macelleria Isolata').punteggio, 100);
  assert.equal(r.fila.find((a) => a.nome === 'Fiori Sotto Casa').punteggio, 78, 'regali 70 + telefono 5 + orari 3; niente punti per sito e social mancanti');
  assert.equal(r.fila.find((a) => a.nome === 'Ortofrutta Periferia').punteggio, 100, 'a 4 km vale quanto sotto casa');
  assert.ok(nomi.includes('Officina Tre'), 'le officine entrano (Nicola, 1/12: «quasi tutte»)');
  // Il tetto: in una via con 12 negozi, ognuno ne ha 11 intorno, ma i punti per i vicini si fermano a 20.
  const via = ['Alfa', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta', 'Iota', 'Kappa', 'Lambda', 'Omicron']
    .map((n, i) => nodo(600 + i, { name: `${n} Moda`, shop: 'clothes', 'addr:housenumber': String(i + 1) }, 30 + i / 10));
  const [{ json: v }] = await fila({ mappa: mappa(via), cfg: { QUANTE_A_SETTIMANA: 30 } });
  assert.equal(v.fila.length, 12);
  for (const a of v.fila) assert.equal(a.punteggio, 45, `${a.nome}: altri negozi 25 + vicini al massimo 20`);
  assert.match(v.fila[0].perche, /11 altre attività entro 150 m/);
});

test('fuori anche quando la mappa li segna altrimenti: compro oro, armerie, ingrosso, usato; i negozi di prova e i demo non sono «già su MyCity» (collaudo del 1/12/2026)', async () => {
  const el = [
    nodo(701, { name: 'Compro Oro Piacenza', shop: 'jewelry' }, 2),
    nodo(702, { name: 'Oro Subito', shop: 'gold_buyer' }, 2.5),
    nodo(703, { name: 'Caccia e Pesca Po', shop: 'hunting' }, 3),
    nodo(704, { name: 'Forniture Edili Rossi', shop: 'trade' }, 3.5),
    nodo(705, { name: 'Bevande Bianchi', shop: 'beverages', wholesale: 'yes' }, 4),
    nodo(706, { name: 'Abiti di Nuovo', shop: 'clothes', second_hand: 'only' }, 4.5),
    nodo(707, { name: 'Mercatino dell’Usato', shop: 'clothes' }, 5),
    nodo(708, { name: 'Cash & Carry Emilia', shop: 'yes' }, 5.5),
    nodo(709, { name: 'Armeria del Corso', shop: 'sports' }, 6),
    // restano dentro: una gioielleria vera, un negozio che vende anche usato, un negozio col nome di un demo
    nodo(710, { name: 'Gioielleria Rossi', shop: 'jewelry' }, 6.5),
    nodo(711, { name: 'Libri Nuovi e Vecchi', shop: 'books', second_hand: 'yes' }, 7),
    nodo(712, { name: 'Casa Linda', shop: 'houseware' }, 7.5),
    nodo(713, { name: 'Raquel Cafè', amenity: 'cafe' }, 8),
    nodo(714, { name: 'Negozio Rifiutato', shop: 'gift' }, 8.5),
  ];
  const venditori = [{ json: { statusCode: 200, body: [
    { id: '11111111-1111-1111-1111-000000000001', store_name: 'Casa Linda', approval_status: 'approved' },
    { id: 'a1', store_name: 'PROVA - Raquel Cafè', approval_status: 'approved' },
    { id: 'a2', store_name: 'Negozio Rifiutato', approval_status: 'rejected' },
    { id: 'a3', store_name: 'Pane Quotidiano', approval_status: 'approved' },
  ] } }];
  const [{ json: r }] = await fila({ mappa: mappa(el), negozi: venditori, cfg: { QUANTE_A_SETTIMANA: 30 } });
  const nomi = r.fila.map((a) => a.nome);
  for (const fuori of ['Compro Oro Piacenza', 'Oro Subito', 'Caccia e Pesca Po', 'Forniture Edili Rossi', 'Bevande Bianchi', 'Abiti di Nuovo', 'Mercatino dell’Usato', 'Cash & Carry Emilia', 'Armeria del Corso']) assert.ok(!nomi.includes(fuori), `${fuori} resta fuori`);
  assert.equal(r.conti.categorie_escluse, 9);
  for (const dentro of ['Gioielleria Rossi', 'Libri Nuovi e Vecchi']) assert.ok(nomi.includes(dentro), `${dentro} entra`);
  assert.ok(nomi.includes('Casa Linda'), 'un negozio vero col nome di un demo resta in fila');
  assert.ok(nomi.includes('Raquel Cafè'), '«PROVA - Raquel Cafè» è un negozio di prova: non toglie il bar vero');
  assert.ok(nomi.includes('Negozio Rifiutato'), 'un venditore rifiutato non è su MyCity');
  assert.equal(r.conti.gia_su_mycity, 0);
  assert.equal(r.conti.negozi_mycity_letti, 1, 'conta solo Pane Quotidiano');
});

test('la mappa anche nella forma con `body`', async () => {
  const [{ json: r }] = await fila({ mappa: [{ json: { statusCode: 200, body: JSON.stringify({ elements: ELEMENTI }) } }] });
  assert.equal(r.letta, true);
  assert.equal(r.conti.letti, ELEMENTI.length);
});

test('ogni barriera delle catene vale da sola; il marchio uguale al proprio nome non fa catena (collaudo M11 e m4)', async () => {
  const el = [
    nodo(21, { name: 'Bottega Qualunque', shop: 'deli', brand: 'Marchio Lontano' }, 2),
    nodo(22, { name: 'Altra Bottega', shop: 'deli', 'brand:wikidata': 'Q99' }, 2.5),
    nodo(23, { name: 'Bottega Sola', shop: 'deli', 'operator:wikidata': 'Q98' }, 3),
    nodo(24, { name: 'Pelletterie Pugni', shop: 'bag', brand: 'PUGNI' }, 3.5),
    nodo(25, { name: 'Pinalli', shop: 'cosmetics' }, 4),
    nodo(26, { name: 'La Piadeneria', amenity: 'fast_food' }, 4.5),
    nodo(27, { name: 'Coin', shop: 'department_store' }, 5),
    nodo(28, { name: 'Bar Coin di Mario', amenity: 'bar' }, 5.5),
    nodo(29, { name: 'Poltronesofà', shop: 'furniture', brand: 'Poltronesofà' }, 6),
    nodo(30, { name: 'Crudo', amenity: 'restaurant', brand: 'Crudo' }, 6.5),
    nodo(31, { name: 'LycaMobile', shop: 'convenience' }, 7),
    nodo(32, { name: 'OBI', shop: 'doityourself' }, 7.5),
  ];
  const [{ json: r }] = await fila({ mappa: mappa(el) });
  assert.deepEqual(r.fila.map((a) => a.nome).sort(), ['Bar Coin di Mario', 'Pelletterie Pugni']);
  assert.equal(r.conti.catene, 10);
});

test('categorie: tabaccherie e ricevitorie fuori anche se segnate come alimentari; supermercati fuori; dal 1/12 telefonia, ricambi ed energia dentro', async () => {
  const el = [
    nodo(31, { name: 'Zilli Paola Tabaccheria', shop: 'convenience' }, 2),
    nodo(32, { name: 'Tabacchi Lotto', shop: 'tobacco' }, 2.5),
    nodo(33, { name: 'Ricevitoria del Corso', shop: 'newsagent' }, 3),
    nodo(34, { name: 'Cover Store', shop: 'mobile_phone_accessories' }, 3.5),
    nodo(35, { name: 'Fumetteria', shop: 'yes' }, 4),
    nodo(36, { name: 'Mini Market Piacenza', shop: 'supermarket' }, 4.5),
    nodo(37, { name: 'Rivendita n. 12', shop: 'tobacco' }, 5),
    nodo(38, { name: 'CANON', shop: 'printer_ink' }, 5.5),
    nodo(39, { name: 'gas sales', shop: 'energy' }, 6),
    nodo(40, { name: 'Società locale', shop: 'gas' }, 6.5),
    nodo(41, { name: 'Baccotabacco', shop: 'newsagent' }, 7),
  ];
  const [{ json: r }] = await fila({ mappa: mappa(el) });
  assert.deepEqual(r.fila.map((a) => a.nome).sort(), ['CANON', 'Cover Store', 'Fumetteria', 'Società locale', 'gas sales'],
    'i supermercati restano fuori (sulla mappa la parola copre catene senza marchio); tabacchi e ricevitorie fuori; il resto entra (Nicola, 1/12: «quasi tutte»)');
  assert.equal(r.conti.categorie_escluse, 6);
});

test('doppioni: stesso negozio con due nomi o con l’apostrofo scritto diverso (collaudo m1)', async () => {
  const pos = (id, nome, lat, lon, shop) => ({ type: 'node', id, lat, lon, tags: { name: nome, shop } });
  const el = [
    pos(41, 'Groppi', 45.05053, 9.69657, 'bakery'),
    pos(42, 'Panetteria Groppi', 45.05061, 9.69650, 'bakery'),
    pos(43, 'forneria', 45.05057, 9.69646, 'bakery'),
    pos(44, "L' Enoteca - Maison du Cognac", 45.0540, 9.6950, 'wine'),
    pos(45, "L'enoteca - Maison du Cognac", 45.05418, 9.6950, 'wine'), // 20 m: la prende solo il nome scritto uguale
    pos(46, 'Macelleria Vicina', 45.05058, 9.69652, 'butcher'),
    { type: 'node', id: 48, lat: 45.0532, lon: 9.6917, tags: { name: 'Grano e Natura', shop: 'food', 'addr:street': 'Via Calzolai', 'addr:housenumber': '34' } },
    { type: 'node', id: 49, lat: 45.05322, lon: 9.69172, tags: { name: "La ca' di sass", shop: 'food', 'addr:street': 'Via Calzolai', 'addr:housenumber': '36/38' } },
    pos(47, 'Groppi', 45.0600, 9.7000, 'bakery'),
    { type: 'node', id: 50, lat: 45.0560, lon: 9.6900, tags: { name: 'Panetteria', shop: 'bakery', 'addr:housenumber': '10' } },
    { type: 'node', id: 51, lat: 45.05603, lon: 9.6900, tags: { name: 'Panetteria Rossi', shop: 'bakery', 'addr:housenumber': '12' } },
    { type: 'node', id: 54, lat: 45.0580, lon: 9.6900, tags: { name: 'Drogheria', shop: 'chemist' } },
    { type: 'node', id: 55, lat: 45.05805, lon: 9.6900, tags: { name: 'La Pecora Nera', shop: 'chemist' } },
    { type: 'node', id: 56, lat: 45.0590, lon: 9.6900, tags: { name: 'M', shop: 'clothes' } },
    { type: 'node', id: 57, lat: 45.05909, lon: 9.6900, tags: { name: 'Moda M', shop: 'clothes' } },
    { type: 'node', id: 58, lat: 45.0600, lon: 9.6800, tags: { name: 'Macelleria', shop: 'butcher' } },
    { type: 'node', id: 59, lat: 45.06004, lon: 9.6800, tags: { name: 'Bar Sport Centro', amenity: 'bar' } },
    { type: 'node', id: 52, lat: 45.0570, lon: 9.6900, tags: { name: 'Forno Bianchi', shop: 'bakery' } },
    { type: 'node', id: 53, lat: 45.05704, lon: 9.6900, tags: { name: 'Pane di Casa', shop: 'bakery' } },
  ];
  // Le prove dei doppioni usano dei forni: qui l'esclusione dei forni (28/11/2026) si spegne, per provare solo i doppioni.
  const [{ json: r }] = await fila({ mappa: mappa(el), cfg: { QUANTE_A_SETTIMANA: 30, ESCLUDI_FORNI: false } });
  assert.equal(r.conti.doppioni, 4);
  const nomi = r.fila.map((a) => a.nome);
  assert.equal(nomi.filter((n) => /Groppi|forneria/.test(n)).length, 2, 'il Groppi lontano 1 km è un altro negozio');
  assert.ok(nomi.includes('Macelleria Vicina'), 'un negozio di altro tipo accanto non è un doppione');
  assert.ok(nomi.includes('Grano e Natura') && nomi.includes("La ca' di sass"), 'due negozi dello stesso tipo a 3 m, con civici diversi, restano due');
  assert.ok(nomi.includes('Panetteria') && nomi.includes('Panetteria Rossi'), 'nome dentro l’altro ma civici diversi: due negozi');
  assert.ok(nomi.includes('Forno Bianchi') && nomi.includes('Pane di Casa'), 'stesso tipo a 4 m con due nomi veri: due negozi');
  assert.ok(nomi.includes('La Pecora Nera') && !nomi.includes('Drogheria'), 'fra due doppioni resta il nome vero, anche se il generico viene prima sulla mappa');
  assert.ok(nomi.includes('M') && nomi.includes('Moda M'), 'un nome di una lettera non è «dentro» un altro nome');
  assert.ok(nomi.includes('Macelleria') && nomi.includes('Bar Sport Centro'), 'un nome generico accanto a un negozio di altro tipo non è un doppione');
  assert.ok(nomi.includes('forneria') === false && nomi.includes('panetteria groppi') === false && nomi.includes('Groppi'), 'del forno Groppi resta il nome vero');
  assert.equal(nomi.filter((n) => /Enoteca/i.test(n)).length, 1);
});

test('gli stati: valgono solo le parole giuste; le frasi e i segni non si indovinano, si contano e si mostrano (collaudo G1, ricollaudo G1-bis)', async () => {
  const righe = [
    ['Visitata', 'A'], ['sì', 'B'], [' si ', 'C'], ['iscritto', 'D'], ['visitata ✓', 'E'], ['', 'F'], ['da_visitare', 'G'],
    ['no grazie', 'H'], ['Sì, iscritta', 'I'], ['boh', 'L'], ['sì, non ancora iscritta', 'M'], ['non visitata', 'N'], ['✅', 'O'], ['ok', 'P'],
  ].map(([stato, nome], k) => ({ osm: `node/${200 + k}`, nome: `Negozio ${nome}`, stato, id: k, createdAt: '2026-11-27T00:45:00.000Z', updatedAt: '2026-11-27T00:45:00.000Z' }));
  const [{ json: r }] = await fila({ proposte: proposte(righe) });
  assert.deepEqual(r.conti.stati_finora, { visitata: 2, si: 2, iscritta: 1, da_visitare: 2, non_capito: 7 });
  assert.equal(r.conti.stati_non_capiti.length, 5, 'al massimo 5 nomi nel messaggio');
  assert.deepEqual(r.conti.stati_non_capiti[0], { nome: 'Negozio H', stato: 'no grazie' });
  const msg = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: r }], 'Prepara il lavoro': [{ json: {} }] } });
  assert.match(msg[0].json.messaggio, /14 proposte · 5 visitate · 3 hanno detto sì · 1 iscritte · 7 con uno stato che non capisco: Negozio H \(«no grazie»\), Negozio I \(«Sì, iscritta»\)/);
  assert.match(msg[0].json.messaggio, /scrivi solo visitata, si, no o iscritta/);
});

test('tabella che non risponde: niente lista, e il messaggio lo dice (collaudo m7)', async () => {
  const [{ json: r }] = await fila({ proposte: [{ json: { error: { message: 'Data table not found' } } }] });
  assert.equal(r.letta, false);
  assert.match(r.motivo, /tabella «Attività da visitare» non ha risposto/);
  const msg = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: r }], 'Prepara il lavoro': [{ json: {} }] } });
  assert.match(msg[0].json.messaggio, /tabella «Attività da visitare» non ha risposto/);
  assert.deepEqual(await eseguiCodice(RIGHE, { nodi: { Config: cfg(), 'Metti in fila': [{ json: r }], 'Componi i messaggi': [{ json: { settimana: '2026-11-30' } }] } }), []);
});

test('terzo collaudo: la boutique «Metrò» non è il Metro all’ingrosso; elenco vuoto = mappa guasta (n.1 e n.5)', async () => {
  const el = [
    { type: 'node', id: 61, lat: 45.0540, lon: 9.6930, tags: { name: 'Metrò', shop: 'clothes', clothes: 'men', 'addr:street': 'Via Camillo Cavour', 'addr:housenumber': '35' } },
    { type: 'node', id: 63, lat: 45.0541, lon: 9.6931, tags: { name: 'Metrò', shop: 'clothes', clothes: 'women', 'addr:street': 'Via Camillo Cavour', 'addr:housenumber': '40' } },
    nodo(62, { name: 'Metro', shop: 'wholesale' }, 4),
    nodo(64, { name: 'Unknown', shop: 'clothes' }, 5),
  ];
  const [{ json: r }] = await fila({ mappa: mappa(el) });
  assert.deepEqual(r.fila.map((a) => a.indirizzo).sort(), ['Via Camillo Cavour 35', 'Via Camillo Cavour 40'], 'due negozi con lo stesso nome e civici diversi restano due');
  assert.equal(r.conti.catene, 0);
  assert.equal(r.conti.senza_nome, 1, '«Unknown» non è un nome');
  const [{ json: v }] = await fila({ mappa: mappa([]) });
  assert.equal(v.letta, false);
  assert.match(v.motivo, /senza nessuna attività/);
  const msg = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: v }], 'Prepara il lavoro': [{ json: {} }] } });
  assert.doesNotMatch(msg[0].json.messaggio, /\b0 attività/);
});

test('terzo collaudo: il 429 vero arriva come errore, e si dice in italiano (n.2)', async () => {
  for (const errore of [
    'Try spacing your requests out using the batching settings under "Options"',
    { message: 'The service is receiving too many requests from you', description: 'Try spacing your requests out', httpCode: '429' },
  ]) {
    const [{ json: r }] = await fila({ mappa: [{ json: { error: errore } }] });
    assert.equal(r.letta, false);
    assert.equal(r.motivo, 'la mappa ha detto «troppe richieste» anche dopo 3 tentativi');
  }
  const [{ json: t }] = await fila({ mappa: [{ json: { error: { message: 'timeout of 150000ms exceeded', code: 'ETIMEDOUT' } } }] });
  assert.match(t.motivo, /non ha risposto in tempo/);
});

test('terzo collaudo: righe doppie contano una volta; un nome già proposto non torna col punto ridisegnato; le emoji non si spezzano (n.3, n.6, n.7)', async () => {
  const base = [{ osm: 'node/301', nome: 'Polleria Bonatti', indirizzo: 'Via Calzolai 40', stato: 'no' }, { osm: 'node/302', nome: 'Forno Due', stato: 'visitata' }, { osm: 'node/304', nome: 'Macelleria', stato: 'no' },
    { osm: 'node/305', nome: "L'Arte della Pizza", indirizzo: 'Via Camillo Cavour 58', stato: 'da_visitare' }, { osm: 'node/306', nome: 'Lavasecco', indirizzo: 'Via Pietro Giordani 15', stato: 'da_visitare' },
    { osm: 'node/307', nome: 'Macelleria', indirizzo: 'Via Roma', stato: 'no' }];
  const righe = [...base, ...base, { osm: 'node/303', nome: `${'x'.repeat(59)}😀😀`, stato: `${'y'.repeat(59)}😀😀` }];
  const el = [nodo(1234, { name: 'Polleria Bonatti', shop: 'butcher', 'addr:street': 'Via Calzolai', 'addr:housenumber': '40' }, 3), nodo(1235, { name: 'Macelleria', shop: 'butcher' }, 9),
    nodo(1236, { name: "L'Arte della Pizza", amenity: 'restaurant', 'addr:street': 'Corso Vittorio Emanuele Secondo', 'addr:housenumber': '137' }, 12),
    nodo(1237, { name: 'Lavasecco', shop: 'dry_cleaning', 'addr:street': 'Via Campagna', 'addr:housenumber': '54' }, 15),
    nodo(1238, { name: 'Polleria Bonatti', shop: 'butcher' }, 30),
    nodo(1239, { name: "L'Arte della Pizza", amenity: 'restaurant', 'addr:street': 'Via Camillo Cavour', 'addr:housenumber': '60' }, 18),
    nodo(1240, { name: 'Macelleria', shop: 'butcher', 'addr:street': 'Via Roma', 'addr:housenumber': '50' }, 21)];
  const [{ json: r }] = await fila({ mappa: mappa(el), proposte: proposte(righe) });
  assert.deepEqual(r.conti.stati_finora, { no: 3, visitata: 1, non_capito: 1, da_visitare: 2 });
  assert.equal(r.conti.proposte_finora, 7);
  assert.ok(r.fila.some((a) => a.osm === 'node/1239'), 'stesso nome e stessa via ma civico diverso: un altro negozio');
  assert.ok(r.fila.some((a) => a.osm === 'node/1240'), 'un nome generico non riconosce un negozio come già proposto');
  assert.ok(r.fila.some((a) => a.nome === "L'Arte della Pizza") && r.fila.some((a) => a.nome === 'Lavasecco'), 'stesso nome in un’altra via: è un altro negozio, non si perde');
  assert.ok(r.fila.some((a) => a.osm === 'node/1238'), 'stesso nome senza indirizzo: non c’è la prova che sia lo stesso, resta in fila');
  assert.ok(r.fila.some((a) => a.nome === 'Macelleria'), 'un nome generico già proposto non blocca un’altra macelleria');
  assert.ok(!r.fila.some((a) => a.osm === 'node/1234'), 'già proposta: stesso nome e stesso indirizzo, anche se la mappa le ha cambiato identificativo');
  assert.equal(r.conti.gia_proposte, 1);
  const nc = r.conti.stati_non_capiti[0];
  for (const v of [nc.nome, nc.stato]) assert.doesNotMatch(v, /[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  const msg = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: r }], 'Prepara il lavoro': [{ json: {} }] } });
  assert.match(msg[0].json.messaggio, /7 proposte · 4 visitate · 0 hanno detto sì · 0 iscritte · 1 con uno stato/, 'il «no» conta fra le visitate');
});

test('terzo collaudo: dossier solo per alcune, identificativo senza «node/», avvisi e fonte dell’AD (n.4)', async () => {
  const f = await filaPronta();
  const parziale = [{ json: { ok: true, avvisi: ['Due indirizzi della mappa sono vecchi'], risultato: { schede: f.fila.slice(0, 2).map((a, k) => ({ osm: k === 0 ? a.osm.split('/')[1] : a.osm, chi_e: `Scheda ${k}`, cosa_ci_guadagna: 'g', come_convincerlo: 'c', cosa_proporre: 'p', fonte: 'https://esempio.it/a?b=1&c=2' })) } } }];
  const out = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: f }], 'Prepara il lavoro': [{ json: {} }], 'Chiedi all’AD i dossier': parziale } });
  const tutto = out.map((o) => o.json.messaggio).join('\n');
  assert.match(tutto, new RegExp(`Senza il dossier dell’AD: ${f.fila.length - 2} attività su ${f.fila.length}`));
  assert.equal((tutto.match(/<i>Senza il dossier dell’AD\.<\/i>/g) || []).length, f.fila.length - 2, 'e lo dice sotto ogni attività senza dossier');
  assert.match(tutto, /Chi è: Scheda 0/, 'riconosciuta anche senza «node/»');
  assert.match(tutto, /Avvisi dell’AD: Due indirizzi della mappa sono vecchi/);
  assert.match(tutto, /<a href="https:\/\/esempio\.it\/a\?b=1&amp;c=2">Fonte del dossier<\/a>/);
  const righe = await eseguiCodice(RIGHE, { nodi: { Config: cfg(), 'Metti in fila': [{ json: f }], 'Componi i messaggi': [{ json: { settimana: '2026-11-30' } }], 'Chiedi all’AD i dossier': parziale } });
  assert.match(righe[0].json.dossier, /Chi è: Scheda 0/);
  assert.match(righe[0].json.dossier, /Fonte: https:\/\/esempio\.it/);
});

test('terzo collaudo: ogni testo che arriva da fuori è protetto nell’HTML di Telegram (n.10)', async () => {
  const brutto = 'A<b>&"x';
  const f = { letta: true, fila: [{ osm: 'node/1', nome: brutto, tipo: brutto, indirizzo: brutto, telefono: brutto, perche: brutto, offerta: brutto, distanza_m: 10, mappa: 'https://www.google.com/maps/search/?api=1&query=A"<b>' }],
    conti: { letti: 1, in_fila: 1, per_segmento: {}, negozi_mycity_letti: 1, proposte_finora: 1, stati_finora: { non_capito: 1 }, stati_non_capiti: [{ nome: brutto, stato: brutto }] } };
  const ad = [{ json: { ok: true, avvisi: [brutto], risultato: { schede: [{ osm: 'node/1', chi_e: brutto, cosa_vende: brutto, cosa_ci_guadagna: brutto, come_convincerlo: brutto, cosa_proporre: brutto, attenzione: brutto }] } } }];
  const pulito = (m) => m.replace(/<\/?(b|i)>|<a href="[^"<>]*">|<\/a>/g, '');
  const out = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: f }], 'Prepara il lavoro': [{ json: {} }], 'Chiedi all’AD i dossier': ad } });
  for (const o of out) { assert.doesNotMatch(pulito(o.json.messaggio), /[<>"]/); assert.doesNotMatch(o.json.messaggio, /&(?!amp;|lt;|gt;|quot;)/); }
  const senza = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: f }], 'Prepara il lavoro': [{ json: {} }], 'Chiedi all’AD i dossier': [{ json: { ok: false, errore: brutto } }] } });
  for (const o of senza) assert.doesNotMatch(pulito(o.json.messaggio), /[<>"]/);
  const nonLetta = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: { letta: false, motivo: brutto, fila: [], conti: null } }], 'Prepara il lavoro': [{ json: {} }] } });
  assert.doesNotMatch(pulito(nonLetta[0].json.messaggio), /[<>"]/);
});

test('quante a settimana: il tetto del Config, mai oltre 30', async () => {
  const [{ json: r }] = await fila({ cfg: { QUANTE_A_SETTIMANA: 2 } });
  assert.equal(r.fila.length, 2);
  const tanti = Array.from({ length: 40 }, (_, i) => nodo(1000 + i, { name: `Bottega numero ${i}`, shop: 'deli' }, 1 + i * 0.2)); // 22 m l'una dall'altra
  const [{ json: t }] = await fila({ cfg: { QUANTE_A_SETTIMANA: 500 }, mappa: mappa(tanti) });
  assert.equal(t.fila.length, 30);
});

test('mappa che non risponde: «non letta», mai «zero attività» (scorciatoie #10)', async () => {
  for (const [nome, risposta, attesa] of [
    ['429', [{ json: { statusCode: 429, body: 'rate limited' } }], /429/],
    ['errore di rete', [{ json: { error: { message: 'ECONNRESET' } } }], /non ha risposto/],
    ['html', [{ json: { statusCode: 200, body: '<html>errore</html>' } }], /illeggibile/],
    ['remark', [{ json: { statusCode: 200, body: JSON.stringify({ elements: [], remark: 'runtime error: Query timed out' }) } }], /fermata/],
  ]) {
    const [{ json: r }] = await fila({ mappa: risposta });
    assert.equal(r.letta, false, nome);
    assert.match(r.motivo, attesa, nome);
    assert.equal(r.conti, null);
  }
});

test('il database di MyCity che non risponde non ferma la fila, e il messaggio lo dice', async () => {
  const [{ json: r }] = await fila({ negozi: [{ json: { statusCode: 500, body: 'errore' } }] });
  assert.equal(r.letta, true);
  assert.equal(r.conti.negozi_mycity_letti, 0);
  const msg = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: r }], 'Prepara il lavoro': [{ json: {} }] } });
  assert.match(msg[0].json.messaggio, /database di MyCity non ha risposto/);
});

const filaPronta = async () => (await fila())[0].json;

test('il lavoro per l’AD: in prova o senza mappa non parte; in vero porta le attività e il listino', async () => {
  const f = await filaPronta();
  const [{ json: v }] = await eseguiCodice(LAVORO, { nodi: { Config: cfg(), 'Metti in fila': [{ json: f }] } });
  assert.equal(v.flusso, '16 · Attività da visitare');
  assert.equal(v.non_mandare, undefined);
  assert.equal(v.dati.attivita.length, f.fila.length);
  assert.match(v.dati.listino, /10%/);
  assert.match(v.compito, /non suggerire mai messaggi WhatsApp o email a freddo/);
  assert.match(v.compito, /Non dire mai «zero commissioni»/);
  for (const [k, def] of Object.entries(v.schema.properties.schede.items.properties)) if (k !== 'osm') assert.equal(def.maxLength, 500, `${k}: il tetto dichiarato all’AD (ricollaudo R9)`);
  const [{ json: p }] = await eseguiCodice(LAVORO, { nodi: { Config: cfg({ MODALITA: 'prova' }), 'Metti in fila': [{ json: f }] } });
  assert.match(p.non_mandare, /prova/);
  const [{ json: n }] = await eseguiCodice(LAVORO, { nodi: { Config: cfg(), 'Metti in fila': [{ json: { letta: false, fila: [] } }] } });
  assert.match(n.non_mandare, /mappa/);
  const [{ json: z }] = await eseguiCodice(LAVORO, { nodi: { Config: cfg(), 'Metti in fila': [{ json: { letta: true, fila: [] } }] } });
  assert.match(z.non_mandare, /nessuna attività/);
});

test('il tetto dei 64 KB si misura in byte, non in caratteri (scorciatoie #39)', async () => {
  const lunga = 'è'.repeat(1500); // 1500 caratteri, 3000 byte
  const f = { letta: true, fila: Array.from({ length: 30 }, (_, i) => ({ osm: `node/${i}`, nome: `N${i}`, perche: lunga })) };
  const [{ json: l }] = await eseguiCodice(LAVORO, { nodi: { Config: cfg(), 'Metti in fila': [{ json: f }] } });
  assert.ok(Buffer.byteLength(JSON.stringify(l), 'utf8') <= 50000, 'sta sotto i 50.000 byte');
  assert.ok(JSON.stringify(l).length < 50000);
  assert.ok(l.dati.attivita.length < 30 && l.dati.attivita.length > 0);
});

const ad = (f) => [{ json: { ok: true, risultato: { schede: f.fila.map((a) => ({ osm: a.osm, chi_e: `Bottega storica <${a.nome}>`, cosa_vende: 'carne', cosa_ci_guadagna: 'clienti nuovi', come_convincerlo: 'canone sospeso', cosa_proporre: 'vetrina', attenzione: '' })) } } }];

test('i messaggi: col dossier dell’AD, testo protetto, mai oltre il limite di Telegram', async () => {
  const f = await filaPronta();
  const out = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: f }], 'Prepara il lavoro': [{ json: {} }], 'Chiedi all’AD i dossier': ad(f) } });
  const tutto = out.map((o) => o.json.messaggio).join('\n');
  assert.ok(out.every((o) => o.json.manda === true && o.json.con_dossier === true));
  assert.match(tutto, /Sulla mappa ci sono 13 attività entro 5 km/);
  assert.match(tutto, /Bottega storica &lt;Macelleria Bersani&gt;/);
  assert.match(tutto, /Frutta &amp; Verdura Da Gino/);
  assert.match(tutto, /Il conto finora: 2 proposte · 2 visitate · 1 hanno detto sì · 0 iscritte/);
  assert.match(tutto, /niente messaggi automatici/);
  assert.ok(out.every((o) => o.json.messaggio.length <= 4096));
  // Trenta attività con dossier lunghi: più messaggi, ognuno sotto il limite.
  const tante = { ...f, fila: Array.from({ length: 30 }, (_, i) => ({ ...f.fila[0], osm: `node/${i}`, nome: `Bottega ${i}` })) };
  const lungo = [{ json: { ok: true, risultato: { schede: tante.fila.map((a) => ({ osm: a.osm, chi_e: 'x'.repeat(300), cosa_ci_guadagna: 'y'.repeat(300), come_convincerlo: 'z'.repeat(300), cosa_proporre: 'w'.repeat(300) })) } } }];
  const molti = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: tante }], 'Prepara il lavoro': [{ json: {} }], 'Chiedi all’AD i dossier': lungo } });
  assert.ok(molti.length > 1);
  assert.ok(molti.every((o) => o.json.messaggio.length <= 4096));
  assert.equal(molti.map((o) => o.json.messaggio).join('').match(/Apri su Google Maps/g).length, 30, 'nessuna attività persa fra un messaggio e l’altro');
});

test('dossier molto più lunghi del chiesto: nessun tag tagliato, nessun messaggio oltre 4.096, nessuna attività persa (collaudo m6, M7, M8)', async () => {
  const f = await filaPronta();
  // Le lunghezze da 200 a 400 fanno blocchi di circa 2.000 caratteri: due insieme cadono fra 4.096 e 4.300 (collaudo M8).
  for (const lung of [...Array.from({ length: 29 }, (_, k) => 200 + k * 7), 665, 700, 2000, 5000]) {
    const lungo = [{ json: { ok: true, risultato: { schede: f.fila.map((a) => ({ osm: a.osm, chi_e: 'à'.repeat(lung), cosa_vende: 'v'.repeat(lung), cosa_ci_guadagna: 'g&'.repeat(lung), come_convincerlo: 'c<'.repeat(lung), cosa_proporre: 'p'.repeat(lung), attenzione: 'a'.repeat(lung) })) } } }];
    const out = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: f }], 'Prepara il lavoro': [{ json: {} }], 'Chiedi all’AD i dossier': lungo } });
    for (const o of out) {
      const m = o.json.messaggio;
      assert.ok(m.length <= 4096, `campi da ${lung}: messaggio di ${m.length}`);
      for (const tag of ['b', 'i', 'a']) assert.equal((m.match(new RegExp(`<${tag}[ >]`, 'g')) || []).length, (m.match(new RegExp(`</${tag}>`, 'g')) || []).length, `campi da ${lung}: <${tag}> aperti e chiusi`);
      assert.doesNotMatch(m.replace(/<\/?(b|i)>|<a href="[^"<>]*">|<\/a>/g, ''), /[<>]/, `campi da ${lung}: niente < o > fuori dai tag`);
    }
    assert.equal(out.map((o) => o.json.messaggio).join('').match(/Apri su Google Maps/g).length, f.fila.length, `campi da ${lung}: tutti i link`);
  }
});

test('un campo tagliato non spezza mai un’emoji a metà (ricollaudo)', async () => {
  const f = await filaPronta();
  const emoji = [{ json: { ok: true, risultato: { schede: f.fila.map((a) => ({ osm: a.osm, chi_e: `${'x'.repeat(498)}😀😀😀`, cosa_ci_guadagna: '😀'.repeat(600), come_convincerlo: 'c', cosa_proporre: 'p' })) } } }];
  const out = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: f }], 'Prepara il lavoro': [{ json: {} }], 'Chiedi all’AD i dossier': emoji } });
  for (const o of out) assert.doesNotMatch(o.json.messaggio, /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/, 'nessuna metà di emoji');
});

test('i messaggi senza AD e con la mappa non letta: lo dicono; in prova non si manda', async () => {
  const f = await filaPronta();
  const senza = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: f }], 'Prepara il lavoro': [{ json: { non_mandare: 'x' } }], 'Chiedi all’AD i dossier': [{ json: { ok: false, errore: 'tetto delle corse raggiunto' } }] } });
  assert.match(senza[0].json.messaggio, /Senza il dossier dell’AD: tetto delle corse raggiunto/);
  assert.match(senza.map((o) => o.json.messaggio).join(''), /Da proporre: sito, social \(da verificare/);
  const nonLetta = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: { letta: false, motivo: 'la mappa ha risposto 504', fila: [], conti: null } }], 'Prepara il lavoro': [{ json: {} }] } });
  assert.equal(nonLetta.length, 1);
  assert.match(nonLetta[0].json.messaggio, /la mappa ha risposto 504/);
  assert.match(nonLetta[0].json.messaggio, /Non vuol dire che non ci sono attività/);
  assert.doesNotMatch(nonLetta[0].json.messaggio, /\b0 attività/);
  const prova = await eseguiCodice(COMPONI, { nodi: { Config: cfg({ MODALITA: 'prova' }), 'Metti in fila': [{ json: f }], 'Prepara il lavoro': [{ json: {} }] } });
  assert.ok(prova.every((o) => o.json.manda === false));
  assert.match(prova[0].json.messaggio, /· prova/);
});

test('le righe della tabella: solo in vero e con la mappa letta; stato «da_visitare» e il dossier dentro', async () => {
  const f = await filaPronta();
  const m = [{ json: { settimana: '2026-11-30' } }];
  const righe = await eseguiCodice(RIGHE, { nodi: { Config: cfg(), 'Metti in fila': [{ json: f }], 'Componi i messaggi': m, 'Chiedi all’AD i dossier': ad(f) } });
  assert.equal(righe.length, f.fila.length);
  assert.equal(righe[0].json.osm, 'node/1');
  assert.equal(righe[0].json.stato, 'da_visitare');
  assert.equal(righe[0].json.settimana, '2026-11-30');
  assert.match(righe[0].json.dossier, /Chi è: Bottega storica/);
  assert.match(righe[0].json.proposta_il, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  assert.deepEqual(await eseguiCodice(RIGHE, { nodi: { Config: cfg({ MODALITA: 'prova' }), 'Metti in fila': [{ json: f }], 'Componi i messaggi': m } }), []);
  assert.deepEqual(await eseguiCodice(RIGHE, { nodi: { Config: cfg(), 'Metti in fila': [{ json: { letta: false, fila: [] } }], 'Componi i messaggi': m } }), []);
});

test('forni e panetterie: dentro di serie dal 1/12 (MyCity gratis); con ESCLUDI_FORNI acceso tornano fuori, la pasticceria e il forno a legna restano', async () => {
  const el = [
    nodo(301, { name: 'Forno Rossi', shop: 'bakery' }, 2),
    nodo(302, { name: 'La Boutique del Pane', shop: 'food' }, 3),
    nodo(303, { name: 'Bio Forno', shop: 'convenience' }, 4),
    nodo(304, { name: 'Il Fornaio di Piazza', craft: 'bakery' }, 5),
    nodo(305, { name: 'Pasticceria del Forno', shop: 'pastry' }, 6),
    nodo(306, { name: 'Pizzeria Forno a Legna', amenity: 'restaurant' }, 7),
    nodo(307, { name: 'Alimentari Forni', shop: 'convenience' }, 8),
    nodo(308, { name: 'Pane e Vino', shop: 'wine' }, 9),
    nodo(311, { name: 'Pane & Salame', shop: 'deli' }, 12),
    nodo(312, { name: 'Pasticceria Rossi', shop: 'bakery' }, 13),
    nodo(313, { name: 'Caffè del Corso', amenity: 'cafe', craft: 'bakery' }, 14),
    nodo(309, { name: 'Fornasari Salumi', shop: 'deli' }, 10),
    nodo(310, { name: 'Panificio Pane Quotidiano', shop: 'bakery' }, 11),
  ];
  // Di serie (Config del flusso, e Config senza la voce): i forni sono dentro come tutti (Nicola, 1/12/2026).
  for (const extra of [{}, { ESCLUDI_FORNI: undefined }]) {
    const [{ json: d }] = await fila({ mappa: mappa(el), cfg: { QUANTE_A_SETTIMANA: 30, ...extra } });
    assert.equal(d.conti.forni, 0, `di serie i forni sono dentro (${JSON.stringify(extra)})`);
    for (const forno of ['Forno Rossi', 'La Boutique del Pane', 'Bio Forno', 'Il Fornaio di Piazza']) assert.ok(d.fila.some((a) => a.nome === forno), `${forno} è in fila`);
    assert.ok(!d.fila.some((a) => a.nome === 'Panificio Pane Quotidiano'), 'Pane Quotidiano resta fuori: è già su MyCity');
  }
  const [{ json: r }] = await fila({ mappa: mappa(el), cfg: { QUANTE_A_SETTIMANA: 30, ESCLUDI_FORNI: 'true' } });
  const nomi = r.fila.map((a) => a.nome);
  for (const fuori of ['Forno Rossi', 'La Boutique del Pane', 'Bio Forno', 'Il Fornaio di Piazza']) assert.ok(!nomi.includes(fuori), `${fuori} è un forno`);
  for (const dentro of ['Pasticceria del Forno', 'Pizzeria Forno a Legna', 'Alimentari Forni', 'Pane e Vino', 'Fornasari Salumi', 'Pane & Salame', 'Pasticceria Rossi', 'Caffè del Corso']) assert.ok(nomi.includes(dentro), `${dentro} non è un forno`);
  assert.equal(r.conti.forni, 4);
  assert.equal(r.conti.gia_su_mycity, 1, 'Pane Quotidiano si conta come già su MyCity, non come forno');
  const c = r.conti;
  assert.equal(c.letti, c.senza_nome + c.senza_posizione + c.chiuse + c.catene + c.categorie_escluse + c.doppioni + c.gia_su_mycity + c.gia_proposte + c.forni + c.fuori_raggio + c.in_fila, 'ogni elemento finisce in un conto');
  const msg = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: r }], 'Prepara il lavoro': [{ json: {} }] } });
  assert.match(msg[0].json.messaggio, /4 forni, concorrenti di Pane Quotidiano/);
  for (const acceso of [true, 'sì', '1', 'vero']) {
    const [{ json: s }] = await fila({ mappa: mappa(el), cfg: { QUANTE_A_SETTIMANA: 30, ESCLUDI_FORNI: acceso } });
    assert.equal(s.conti.forni, 4, `ESCLUDI_FORNI = ${acceso}: i forni escono`);
  }
  for (const spento of [false, 'false', 'no', 'falso', 'spento']) {
    const [{ json: s }] = await fila({ mappa: mappa(el), cfg: { QUANTE_A_SETTIMANA: 30, ESCLUDI_FORNI: spento } });
    assert.equal(s.conti.forni, 0, `ESCLUDI_FORNI = ${spento}: i forni restano dentro`);
    assert.ok(s.fila.some((a) => a.nome === 'Forno Rossi'));
  }
});

test('lo stato «esclusa»: si capisce, non conta fra le visitate, il messaggio lo mostra a parte', async () => {
  const righe = [['esclusa', 'A'], ['Escluso', 'B'], ['visitata', 'C'], ['no', 'D'], ['', 'E']].map(([stato, nome], k) => ({ osm: `node/${400 + k}`, nome: `Negozio ${nome}`, stato }));
  const [{ json: r }] = await fila({ proposte: proposte(righe) });
  assert.deepEqual(r.conti.stati_finora, { esclusa: 2, visitata: 1, no: 1, da_visitare: 1 });
  const msg = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: r }], 'Prepara il lavoro': [{ json: {} }] } });
  assert.match(msg[0].json.messaggio, /3 proposte · 2 visitate · 0 hanno detto sì · 0 iscritte · 2 escluse, non si visitano\./);
});

test('i dossier a giri di 10: un lavoro per giro, ognuno sotto i 50.000 byte; in prova o con poche attività uno solo', async () => {
  const fila30 = { letta: true, fila: Array.from({ length: 30 }, (_, i) => ({ osm: `node/${i}`, nome: `N${i}`, perche: 'è'.repeat(3000) })) };
  const giri = await eseguiCodice(LAVORO, { nodi: { Config: cfg(), 'Metti in fila': [{ json: fila30 }] } });
  assert.equal(giri.length, 3);
  assert.ok(giri.every((g) => g.json.dati.attivita.length >= 1 && g.json.dati.attivita.length <= 10), 'al massimo 10 per giro');
  assert.deepEqual(giri.map((g) => g.json.dati.attivita[0].osm), ['node/0', 'node/10', 'node/20'], 'ogni giro parte dalla sua decina');
  assert.deepEqual(giri.map((g) => g.json.giro), ['1 di 3', '2 di 3', '3 di 3']);
  assert.ok(giri.every((g) => Buffer.byteLength(JSON.stringify(g.json), 'utf8') <= 50000), 'ogni giro ha il suo taglio');
  assert.ok(giri.every((g) => /cerca sul web/.test(g.json.compito) && /10%/.test(g.json.dati.listino) && g.json.schema));
  const piccola = { letta: true, fila: fila30.fila.map((a) => ({ ...a, perche: 'p' })) };
  const tre = await eseguiCodice(LAVORO, { nodi: { Config: cfg(), 'Metti in fila': [{ json: piccola }] } });
  assert.deepEqual(tre.map((g) => g.json.dati.attivita.map((a) => a.osm)).flat(), piccola.fila.map((a) => a.osm), 'nessuna attività persa né doppia');
  assert.equal((await eseguiCodice(LAVORO, { nodi: { Config: cfg({ DOSSIER_PER_GIRO: 15 }), 'Metti in fila': [{ json: piccola }] } })).length, 2);
  assert.equal((await eseguiCodice(LAVORO, { nodi: { Config: cfg({ MODALITA: 'prova' }), 'Metti in fila': [{ json: piccola }] } })).length, 1, 'in prova un lavoro solo');
  assert.equal((await eseguiCodice(LAVORO, { nodi: { Config: cfg(), 'Metti in fila': [{ json: { letta: true, fila: [] } }] } })).length, 1, 'senza attività un lavoro solo');
  assert.equal((await eseguiCodice(LAVORO, { nodi: { Config: cfg(), 'Metti in fila': [{ json: { letta: true, fila: piccola.fila.slice(0, 7) } }] } })).length, 1);
});

const GIRO2 = leggi('giro-dopo.js').replace('__GIRO__', '2');
const GIRO3 = leggi('giro-dopo.js').replace('__GIRO__', '3');

test('secondo e terzo giro: passano il lavoro giusto; un giro che non serve va con «non_mandare» e non conta come fallito', async () => {
  const lavori = [1, 2].map((k) => ({ json: { flusso: '16 · Attività da visitare', compito: 'c', giro: `${k} di 2`, dati: { attivita: [{ osm: `node/${k}` }] } } }));
  const [{ json: g2 }] = await eseguiCodice(GIRO2, { nodi: { 'Prepara il lavoro': lavori } });
  assert.equal(g2.giro, '2 di 2');
  const [{ json: g3 }] = await eseguiCodice(GIRO3, { nodi: { 'Prepara il lavoro': lavori } });
  assert.match(g3.non_mandare, /giro 3 non necessario/);
  const f = await filaPronta();
  const due = { ...f, fila: Array.from({ length: 15 }, (_, i) => ({ ...f.fila[0], osm: `node/${i}`, nome: `Bottega ${i}` })) };
  const scheda = (a) => ({ osm: a.osm, chi_e: `Chi ${a.nome}`, cosa_ci_guadagna: 'g', come_convincerlo: 'c', cosa_proporre: 'p' });
  const nodi = { Config: cfg(), 'Metti in fila': [{ json: due }], 'Prepara il lavoro': lavori,
    'Chiedi all’AD i dossier': [{ json: { ok: true, risultato: { schede: due.fila.slice(0, 10).map(scheda) } } }],
    'Chiedi all’AD · giro 2': [{ json: { ok: true, risultato: { schede: due.fila.slice(10).map(scheda) } } }],
    'Chiedi all’AD · giro 3': [{ json: { ok: false, errore: 'giro 3 non necessario: le attività stanno nei giri prima' } }] };
  const out = await eseguiCodice(COMPONI, { nodi });
  const tutto = out.map((o) => o.json.messaggio).join('\n');
  assert.match(tutto, /Chi è: Chi Bottega 14\b/, 'le schede del secondo giro, da un altro nodo');
  assert.doesNotMatch(tutto, /Senza il dossier|non è andato|non necessario/, 'il terzo giro che non serve non è un errore');
  const righe = await eseguiCodice(RIGHE, { nodi: { ...nodi, 'Componi i messaggi': [{ json: { settimana: '2026-11-30' } }] } });
  assert.ok(righe.every((r) => /Chi è: Chi Bottega/.test(r.json.dossier)));
  assert.match(righe[14].json.dossier, /Chi Bottega 14$/m);
});

test('lo schema del dossier ha la fonte, e il compito la chiede (28/11: senza campo l’AD non cercava sul web)', async () => {
  const f = await filaPronta();
  const [{ json: l }] = await eseguiCodice(LAVORO, { nodi: { Config: cfg(), 'Metti in fila': [{ json: f }] } });
  assert.equal(l.schema.properties.schede.items.properties.fonte.type, 'string');
  assert.match(l.compito, /fonte \(/);
  assert.match(l.compito, /extended/);
  const tante = { letta: true, fila: Array.from({ length: 30 }, (_, i) => ({ osm: `node/${i}`, nome: `N${i}`, perche: 'p' })) };
  const piccoli = await eseguiCodice(LAVORO, { nodi: { Config: cfg({ DOSSIER_PER_GIRO: 5 }), 'Metti in fila': [{ json: tante }] } });
  assert.equal(piccoli.length, 3, 'mai più di 3 giri: i nodi «Chiedi all’AD» sono tre');
});

test('tre giri dell’AD, uno fallito: le schede si uniscono, gli avvisi senza doppioni, il conto «senza dossier» lo dice', async () => {
  const f = await filaPronta();
  const tante = { ...f, fila: Array.from({ length: 30 }, (_, i) => ({ ...f.fila[0], osm: `node/${i}`, nome: `Bottega ${i}` })) };
  const scheda = (a) => ({ osm: a.osm, chi_e: `Chi ${a.nome}`, cosa_ci_guadagna: 'g', come_convincerlo: 'c', cosa_proporre: 'p', fonte: 'https://esempio.it' });
  const tre = [
    { json: { ok: true, avvisi: ['Due indirizzi sono vecchi', 'Cercato sul web'], risultato: { schede: tante.fila.slice(0, 10).map(scheda) } } },
    { json: { error: 'Il sotto-flusso non ha risposto in tempo' } },
    { json: { ok: true, avvisi: ['Cercato sul web'], risultato: { schede: tante.fila.slice(20, 30).map(scheda) } } },
  ];
  const out = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: tante }], 'Prepara il lavoro': [{ json: {} }], 'Chiedi all’AD i dossier': tre } });
  const tutto = out.map((o) => o.json.messaggio).join('\n');
  assert.match(tutto, /Chi è: Chi Bottega 0\b/);
  assert.match(tutto, /Chi è: Chi Bottega 29\b/, 'anche le schede del terzo giro');
  assert.doesNotMatch(tutto, /Chi è: Chi Bottega 15\b/);
  assert.match(tutto, /Senza il dossier dell’AD: 10 attività su 30\. L’AD ha scritto il dossier per le altre 20\. Un giro su 3 non è andato: Il sotto-flusso non ha risposto in tempo\./);
  assert.equal((tutto.match(/Cercato sul web/g) || []).length, 1, 'avvisi uniti senza doppioni');
  assert.match(tutto, /Avvisi dell’AD: Due indirizzi sono vecchi · Cercato sul web/);
  assert.ok(out.every((o) => o.json.messaggio.length <= 4096));
  const righe = await eseguiCodice(RIGHE, { nodi: { Config: cfg(), 'Metti in fila': [{ json: tante }], 'Componi i messaggi': [{ json: { settimana: '2026-11-30' } }], 'Chiedi all’AD i dossier': tre } });
  assert.equal(righe.length, 30);
  assert.match(righe[0].json.dossier, /Chi è: Chi Bottega 0$/m);
  assert.equal(righe[15].json.dossier, '', 'il giro fallito lascia vuoto solo il suo dossier');
  assert.match(righe[29].json.dossier, /Chi è: Chi Bottega 29$/m);
  const tuttiFalliti = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: tante }], 'Prepara il lavoro': [{ json: {} }], 'Chiedi all’AD i dossier': [{ json: { ok: false, errore: 'tetto' } }, { json: { ok: false, errore: 'tetto' } }] } });
  assert.match(tuttiFalliti[0].json.messaggio, /Senza il dossier dell’AD: tetto\.<\/i>/);
});

test('un’attività non prende mai il dossier di un’altra col solo numero; il singolare si scrive al singolare (collaudo n.5, n.6)', async () => {
  const f = await filaPronta();
  const fila = [{ ...f.fila[0], osm: 'node/15', nome: 'Punto' }, { ...f.fila[0], osm: 'way/15', nome: 'Edificio' }, { ...f.fila[0], osm: 'node/16', nome: 'Unico' }];
  const due = { ...f, fila, conti: { ...f.conti, forni: 1, stati_finora: { esclusa: 1, visitata: 1 }, proposte_finora: 2 } };
  const ad = [{ json: { ok: true, risultato: { schede: [{ osm: '15', chi_e: 'CHI 15', cosa_ci_guadagna: 'g', come_convincerlo: 'c', cosa_proporre: 'p' }, { osm: '16', chi_e: 'CHI 16', cosa_ci_guadagna: 'g', come_convincerlo: 'c', cosa_proporre: 'p' }] } } }];
  const righe = await eseguiCodice(RIGHE, { nodi: { Config: cfg(), 'Metti in fila': [{ json: due }], 'Componi i messaggi': [{ json: { settimana: '2026-11-30' } }], 'Chiedi all’AD i dossier': ad } });
  assert.equal(righe[0].json.dossier, '', '«15» non si sa se è il punto o l’edificio');
  assert.equal(righe[1].json.dossier, '');
  assert.match(righe[2].json.dossier, /CHI 16/, 'il numero unico vale ancora');
  const msg = (await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: due }], 'Prepara il lavoro': [{ json: {} }], 'Chiedi all’AD i dossier': ad } })).map((o) => o.json.messaggio).join('\n');
  assert.match(msg, /1 forno, concorrenti/);
  assert.match(msg, /1 proposte · 1 visitate · 0 hanno detto sì · 0 iscritte · 1 esclusa, non si visitano/);
  const vuota = await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: due }], 'Prepara il lavoro': [{ json: {} }], 'Chiedi all’AD i dossier': [{ json: { ok: true, risultato: { schede: [] } } }] } });
  assert.match(vuota[0].json.messaggio, /Senza il dossier dell’AD: l’AD ha risposto senza schede/);
});

test('il flusso chiede al database anche lo stato di approvazione dei venditori: senza, i rifiutati sembrerebbero su MyCity (1/12/2026)', () => {
  const w = costruisci({ telegram: { id: 't', name: 'Telegram' }, chatId: '1', errorWorkflow: 'e', chiedi: 'c', marketplace: 'm', segretoSito: 'cs' });
  const n = w.nodes.find((x) => x.name === 'Leggi i negozi di MyCity');
  assert.ok(n, 'il nodo esiste');
  assert.match(JSON.stringify(n.parameters), /select=id,store_name,approval_status&role=eq\.seller/);
});

test('il flusso: tre giri dell’AD in fila, uno alla volta (mai «each»); il Config ha DOSSIER_PER_GIRO e ESCLUDI_FORNI', () => {
  const w = costruisci({ telegram: { id: 't', name: 'Telegram' }, chatId: '1', errorWorkflow: 'e', chiedi: 'c', marketplace: 'm', segretoSito: 'cs' });
  assert.deepEqual(controlla(w), []);
  for (const nome of ['Chiedi all’AD i dossier', 'Chiedi all’AD · giro 2', 'Chiedi all’AD · giro 3']) {
    const n = w.nodes.find((x) => x.name === nome);
    assert.equal(n.parameters.mode, 'once', `${nome}: con «each» le chiamate partono insieme e n8n perde le risposte dopo la prima (esecuzione 4634)`);
    assert.equal(n.executeOnce, true, `${nome}: un lavoro per chiamata`);
    assert.equal(n.parameters.workflowId.value, 'c');
    assert.equal(n.onError, 'continueRegularOutput', 'un giro fallito non ferma gli altri');
    assert.equal(n.parameters.options.waitForSubWorkflow, true);
  }
  const dopo = (da) => w.connections[da].main[0].map((c) => c.node);
  assert.deepEqual(['Prepara il lavoro', 'Chiedi all’AD i dossier', 'Secondo giro', 'Chiedi all’AD · giro 2', 'Terzo giro', 'Chiedi all’AD · giro 3'].map((x) => dopo(x)[0]),
    ['Chiedi all’AD i dossier', 'Secondo giro', 'Chiedi all’AD · giro 2', 'Terzo giro', 'Chiedi all’AD · giro 3', 'Componi i messaggi']);
  assert.match(w.nodes.find((x) => x.name === 'Terzo giro').parameters.jsCode, /const N = 3;/);
  const voci = w.nodes.find((x) => x.name === 'Config').parameters.assignments.assignments;
  assert.equal(voci.find((a) => a.name === 'DOSSIER_PER_GIRO').value, 10);
  assert.equal(voci.find((a) => a.name === 'ESCLUDI_FORNI').value, 'false', 'dal 1/12/2026 i forni sono dentro');
  assert.equal(w.nodes.find((x) => x.name === 'Componi i messaggi').executeOnce, true, 'tre risposte, un solo messaggio');
  assert.equal(w.nodes.find((x) => x.name === 'Righe per la tabella').executeOnce, true);
});

test('il flusso: controlli a posto, lunedì alle 7:10, tabella giusta, nessuna cancellazione, nessun canale verso le attività', () => {
  const w = costruisci({ telegram: { id: 't', name: 'Telegram' }, chatId: '1', errorWorkflow: 'e', chiedi: 'c', marketplace: 'm', segretoSito: 'cs' });
  assert.deepEqual(controlla(w), []);
  assert.equal(w.name, '16 · Attività da visitare');
  assert.equal(w.nodes.find((n) => n.type === 'n8n-nodes-base.scheduleTrigger').parameters.rule.interval[0].expression, '10 7 * * 1');
  assert.equal(w.settings.timezone, 'Europe/Rome');
  const tabelle = w.nodes.filter((n) => n.type === 'n8n-nodes-base.dataTable');
  assert.ok(tabelle.every((n) => n.parameters.dataTableId.value === TABELLA_ID));
  assert.deepEqual(tabelle.map((n) => n.parameters.operation).sort(), ['get', 'insert']);
  const cfgNodo = w.nodes.find((n) => n.name === 'Config').parameters.assignments.assignments;
  assert.equal(cfgNodo.find((a) => a.name === 'MODALITA').value, 'prova', 'nasce in prova');
  // I due punti che fanno girare il flusso dentro n8n e che le prove del codice non vedono (collaudo M9 e M10).
  const lettura = w.nodes.find((n) => n.name === 'Leggi le attività già proposte');
  assert.equal(lettura.alwaysOutputData, true, 'il primo lunedì la tabella è vuota: senza questa riga il flusso si ferma');
  assert.equal(lettura.parameters.returnAll, true, 'senza returnAll n8n ne legge 50: dalla settimana 6 le proposte tornerebbero in fila');
  assert.equal(lettura.executeOnce, true);
  assert.equal(lettura.onError, undefined, 'tabella che non risponde: il flusso si ferma e avvisa il 99; con «continua» n8n passa avanti l’uscita di prima (ricollaudo m7)');
  assert.equal(w.nodes.find((n) => n.name === 'Chiedi alla mappa').onError, 'continueRegularOutput', 'mappa che non risponde: il messaggio «la lista non c’è» deve arrivare (ricollaudo R2)');
  const mappaNodo = w.nodes.find((n) => n.name === 'Chiedi alla mappa');
  assert.equal(mappaNodo.parameters.options.response.response.neverError, false, 'con neverError un 429 non si riprova (collaudo m8)');
  assert.equal(mappaNodo.retryOnFail, true);
  assert.equal(mappaNodo.parameters.options.response.response.responseFormat, 'text', 'il codice legge il testo in `data`');
  assert.equal(w.nodes.find((n) => n.name === 'Metti in fila').executeOnce, true);
  // Le mutazioni che il controllo deve fermare.
  const conWhatsapp = { ...w, nodes: [...w.nodes, { name: 'Scrivi al negozio', type: 'n8n-nodes-base.whatsApp', parameters: {} }] };
  assert.ok(controlla(conWhatsapp).some((p) => /scriverebbe fuori/.test(p)));
  const conCancella = { ...w, nodes: w.nodes.map((n) => (n.name === 'Scrivi nella tabella' ? { ...n, parameters: { ...n.parameters, operation: 'deleteRows' } } : n)) };
  assert.ok(controlla(conCancella).some((p) => /non si cancella/.test(p)));
  const altraChat = { ...w, nodes: w.nodes.map((n) => (n.name === 'Manda a Nicola' ? { ...n, parameters: { ...n.parameters, chatId: '12345' } } : n)) };
  assert.ok(controlla(altraChat).some((p) => /chat di Nicola/.test(p)));
});

// 28/11/2026 — Il dossier deve cercare in modalità «extended» e mettere in cima «chiuso definitivamente».
// La prova vera: sulle 10 attività della prima settimana la ricerca normale non trovava niente per 6 su 7,
// e 3 su 10 erano chiuse o spostate (I Cucinieri, Pane e Caffè, Le Mille Bontà) senza che nessuno lo vedesse.
test('il dossier chiede le ricerche in modalità «extended» e il controllo dei negozi chiusi', () => {
  const codice = readFileSync(new URL('../16-attivita-da-visitare/codice/prepara-lavoro.js', import.meta.url), 'utf8');
  assert.match(codice, /SEMPRE con WebSearch in modalità «extended», mai «standard»/);
  assert.match(codice, /«chiuso definitivamente» o «cessata attività», scrivilo qui per primo/);
});

// ── 29/11/2026 · La mappa dei clienti da visitare sul sito (pagina /agente/clienti, migrazione 999i del sito) ──
// Il sito tiene prenotazioni e stati; il 16 li rilegge il lunedì prima di «Metti in fila» e gli manda tutta la fila.
// Contratto: docs/agenti/mappa-clienti.md del repo del sito, «Cosa cambia nel flusso 16» e «Le prove da aggiungere».

// La porta del sito (GET /api/agenzia/clienti-da-visitare) come la dà n8n: risposta completa, corpo già letto come JSON.
const statiSito = (stati, conti) => [{ json: { statusCode: 200, statusMessage: 'OK', headers: { 'content-type': 'application/json' }, body: { ok: true, data: { stati, conti } } } }];
const CONTI_SITO = { proposte: 12, prese: 3, visitate: 5, si: 2, iscritte: 1, no: 2, escluse: 1 };
const testoDi = async (r) => (await eseguiCodice(COMPONI, { nodi: { Config: cfg(), 'Metti in fila': [{ json: r }], 'Prepara il lavoro': [{ json: {} }] } })).map((o) => o.json.messaggio).join('\n');

test('mappa del sito: col sito che risponde, chi è preso o visitato sul sito non torna fra le prime 30, e il conto viene dal sito', async () => {
  // node/1 (Macelleria Bersani) l'ha presa un agente; node/7 (Frutta & Verdura) è visitata; node/12 (Ottica Lontana) è
  // già stata proposta; node/2 (Bar Sport) è sul sito ma libera e mai proposta: deve restare in fila.
  const sito = statiSito([
    { osm: 'node/1', proposta: false, presa: true, stato: 'da_visitare' },
    { osm: 'node/7', proposta: false, presa: false, stato: 'visitata' },
    { osm: 'node/12', proposta: true, presa: false, stato: 'da_visitare' },
    { osm: 'node/2', proposta: false, presa: false, stato: 'da_visitare' },
  ], CONTI_SITO);
  const [{ json: r }] = await fila({ sito });
  assert.equal(r.letta, true);
  const osm = r.fila.map((a) => a.osm);
  assert.ok(!osm.includes('node/1'), 'presa da un agente sul sito: non torna in fila');
  assert.ok(!osm.includes('node/7'), 'visitata sul sito: non torna in fila');
  assert.ok(!osm.includes('node/12'), 'già proposta secondo il sito: non torna in fila');
  assert.deepEqual(osm, ['node/2'], 'libera e mai proposta: resta in fila');
  assert.equal(r.conti.gia_proposte, 4, 'node/9 dalla tabella n8n, più le tre del sito');
  assert.equal(r.conti.stati_dal_sito, true);
  assert.deepEqual(r.conti.stati_finora, CONTI_SITO, 'il conto è quello del sito, tale e quale');
  const msg = await testoDi(r);
  assert.match(msg, /Il conto finora, dalla mappa del sito: 12 proposte · 3 prese da un agente · 5 visitate · 2 hanno detto sì · 1 iscritte · 1 esclusa, non si visitano\./);
  assert.doesNotMatch(msg, /Il conto finora: /, 'un conto solo, quello del sito');
  assert.doesNotMatch(msg, /il sito non ha risposto/);
  assert.match(msg, /Dopo la visita segna lo stato sulla mappa del sito, www\.mycity-marketplace\.com\/agente\/clienti: visitata, si, no o iscritta\./);
  assert.doesNotMatch(msg, /scrivi lo stato nella tabella/, 'lo stato non si scrive più a mano nella tabella n8n');
});

test('mappa del sito: col sito giù il conto viene dalla tabella n8n, e il messaggio lo dice', async () => {
  const comePrima = (await fila())[0].json.fila.map((a) => a.osm);
  for (const [come, sito] of [
    ['503: segreto non messo su Vercel', [{ json: { statusCode: 503, body: { ok: false, error: { message: 'porta chiusa' } } } }]],
    ['401: segreto sbagliato, risposta in HTML', [{ json: { statusCode: 401, body: '<html>no</html>' } }]],
    ['tempo scaduto anche dopo 2 tentativi', [{ json: { error: { message: 'timeout of 20000ms exceeded' } } }]],
    ['200 senza ok', [{ json: { statusCode: 200, body: { ok: false } } }]],
    ['200 senza l’elenco degli stati', [{ json: { statusCode: 200, body: { ok: true, data: { conti: CONTI_SITO } } } }]],
    ['nodo che non ha girato', undefined],
  ]) {
    const [{ json: r }] = await fila({ sito });
    assert.equal(r.letta, true, `${come}: il sito giù non ferma la fila`);
    assert.equal(r.conti.stati_dal_sito, false, come);
    assert.deepEqual(r.conti.stati_finora, { visitata: 1, si: 1 }, `${come}: gli stati della tabella n8n, come prima`);
    assert.deepEqual(r.fila.map((a) => a.osm), comePrima, `${come}: la stessa fila di prima`);
    const msg = await testoDi(r);
    assert.match(msg, /Il conto finora: 2 proposte · 2 visitate · 1 hanno detto sì · 0 iscritte/, come);
    assert.match(msg, /<i>Il conto viene dalla tabella n8n: il sito non ha risposto[^<]*<\/i>/, come);
    // Telegram e la tabella non dipendono dal sito: le righe partono lo stesso.
    const righe = await eseguiCodice(RIGHE, { nodi: { Config: cfg(), 'Metti in fila': [{ json: r }], 'Componi i messaggi': [{ json: { settimana: '2026-11-30' } }] } });
    assert.equal(righe.length, r.fila.length, `${come}: la tabella si scrive lo stesso`);
  }
  // Il primo lunedì la mappa del sito è vuota: il conto «0 proposte» sarebbe falso. Si usa la tabella, e lo si dice.
  const [{ json: vuoto }] = await fila({ sito: statiSito([], { proposte: 0, prese: 0, visitate: 0, si: 0, iscritte: 0, no: 0, escluse: 0 }) });
  assert.equal(vuoto.conti.stati_dal_sito, false);
  assert.deepEqual(vuoto.conti.stati_finora, { visitata: 1, si: 1 });
  const msgVuoto = await testoDi(vuoto);
  assert.match(msgVuoto, /Il conto finora: 2 proposte/);
  assert.match(msgVuoto, /<i>Il conto viene dalla tabella n8n: sul sito la mappa è ancora vuota\.<\/i>/);
});

test('mappa del sito: le candidate portano lat e lon; «tutte» è la fila intera, «fila» le prime della settimana', async () => {
  const [{ json: r }] = await fila();
  const m = r.fila.find((a) => a.osm === 'node/1');
  assert.equal(m.lat, C.lat + 3 / 1000);
  assert.equal(m.lon, C.lon);
  assert.equal(r.tutte.length, r.conti.in_fila, 'tutta la fila, non solo le prime');
  assert.ok(r.tutte.every((a) => Number.isFinite(a.lat) && Number.isFinite(a.lon)), 'ogni candidata ha la posizione');
  // Un edificio della mappa (way) ha la posizione nel centro.
  const [{ json: e }] = await fila({ mappa: mappa([nodo(50, { name: 'Gastronomia Edificio', shop: 'deli' }, 8, 'way')]) });
  assert.deepEqual([e.tutte[0].osm, e.tutte[0].lat, e.tutte[0].lon], ['way/50', C.lat + 8 / 1000, C.lon]);
  const [{ json: due }] = await fila({ cfg: { QUANTE_A_SETTIMANA: 2 } });
  assert.equal(due.fila.length, 2);
  assert.equal(due.tutte.length, 4);
  assert.deepEqual(due.fila, due.tutte.slice(0, 2));
});

test('mappa del sito: le già proposte escono in gia_proposte con la posizione, la settimana e lo stato della tabella', async () => {
  const [{ json: r }] = await fila({ proposte: proposte([{ osm: 'node/9', nome: 'Enoteca Già Proposta', settimana: '2026-11-23', stato: 'visitata', dossier: 'Il dossier di giovedì' }, { osm: 'node/999', stato: 'si' }]) });
  assert.ok(!r.fila.some((a) => a.osm === 'node/9'));
  assert.equal(r.gia_proposte.length, 1);
  const g = r.gia_proposte[0];
  assert.deepEqual([g.osm, g.nome, g.tipo, g.lat, g.lon, g.settimana, g.stato, g.dossier], ['node/9', 'Enoteca Già Proposta', 'enoteca', C.lat + 4 / 1000, C.lon, '2026-11-23', 'visitata', 'Il dossier di giovedì']);
  assert.ok(g.mappa.startsWith('https://www.google.com/maps/'));
  assert.equal(typeof g.punteggio, 'number');
  assert.equal(typeof g.distanza_m, 'number');
  // Presa sul sito ma mai scritta nella tabella: va al sito senza settimana, se no la mappa la spegnerebbe.
  const [{ json: presa }] = await fila({ sito: statiSito([{ osm: 'node/1', proposta: false, presa: true, stato: 'da_visitare' }], CONTI_SITO) });
  const p = presa.gia_proposte.find((a) => a.osm === 'node/1');
  assert.ok(p, 'la presa sul sito resta sulla mappa');
  assert.deepEqual([p.settimana, p.stato, p.lat], [null, '', C.lat + 3 / 1000]);
  // Punto ridisegnato sulla mappa (identificativo nuovo, stesso nome e indirizzo): settimana e stato della riga vecchia.
  const [{ json: ri }] = await fila({
    mappa: mappa([nodo(60, { name: 'Enoteca Ridisegnata', shop: 'wine', 'addr:street': 'Via Verdi', 'addr:housenumber': '3' }, 6)]),
    proposte: proposte([{ osm: 'node/59', nome: 'Enoteca Ridisegnata', indirizzo: 'Via Verdi 3', settimana: '2026-11-16', stato: 'si' }]),
  });
  assert.deepEqual(ri.gia_proposte.map((a) => [a.osm, a.settimana, a.stato]), [['node/60', '2026-11-16', 'si']]);
  // Un forno già proposto: dal 1/12/2026 resta sulla mappa come tutti; solo con ESCLUDI_FORNI acceso ne esce (Nicola, 28/11).
  const fornoVecchio = { mappa: mappa([nodo(70, { name: 'Forno Vecchio', shop: 'bakery' }, 6)]), proposte: proposte([{ osm: 'node/70', settimana: '2026-11-23', stato: '' }]) };
  const [{ json: dentro }] = await fila(fornoVecchio);
  assert.deepEqual(dentro.gia_proposte.map((a) => a.osm), ['node/70'], 'di serie il forno già proposto resta sulla mappa');
  const [{ json: forno }] = await fila({ ...fornoVecchio, cfg: { ESCLUDI_FORNI: 'true' } });
  assert.equal(forno.conti.gia_proposte, 1);
  assert.deepEqual(forno.gia_proposte, []);
});

test('mappa del sito: «Fila per il sito» manda tutte più le già proposte, col dossier solo sulle prime 30', async () => {
  assert.ok(FILA_SITO, 'manca codice/fila-sito.js');
  const el = Array.from({ length: 35 }, (_, i) => nodo(100 + i, { name: `Bottega Numero ${i}`, shop: 'deli' }, 0.5 * (i + 1))); // 55 m l'una dall'altra
  el.push(nodo(9, { name: 'Enoteca Già Proposta', shop: 'wine' }, 30));
  // 29/11: la già proposta porta il dossier scritto giovedì nella tabella. Nicola: «hai già fatto l'analisi, come mai non
  // l'hai inserita?» — l'analisi già fatta deve arrivare sulla mappa, non restare solo nella tabella di n8n.
  const [{ json: f }] = await fila({ mappa: mappa(el), proposte: proposte([{ osm: 'node/9', settimana: '2026-11-23', stato: 'Visitata', dossier: 'Dossier di giovedì: chiedere di Marco' }]) });
  assert.deepEqual([f.fila.length, f.tutte.length, f.gia_proposte.length], [30, 35, 1]);
  const m = [{ json: { settimana: '2026-11-30' } }];
  const righe = await eseguiCodice(RIGHE, { nodi: { Config: cfg(), 'Metti in fila': [{ json: f }], 'Componi i messaggi': m, 'Chiedi all’AD i dossier': ad(f) } });
  const out = await eseguiCodice(FILA_SITO, { nodi: { Config: cfg(), 'Metti in fila': [{ json: f }], 'Componi i messaggi': m, 'Righe per la tabella': righe } });
  assert.equal(out.length, 1, 'una chiamata sola, con tutta la fila');
  const { giro, attivita } = out[0].json.corpo;
  assert.equal(giro, new Date(giro).toISOString(), 'il giro è un istante ISO');
  assert.ok(Math.abs(Date.parse(giro) - Date.now()) < 60000, 'il giro è adesso: il sito rifiuta un giro lontano più di un giorno');
  assert.equal(attivita.length, 36, '35 in fila più 1 già proposta');
  const prime = new Set(f.fila.map((a) => a.osm));
  const dossierRiga = Object.fromEntries(righe.map((x) => [x.json.osm, x.json.dossier]));
  for (const a of attivita) {
    assert.match(a.osm, /^(node|way|relation)\/[0-9]{1,15}$/, 'la forma che il sito accetta');
    assert.ok(a.nome);
    assert.ok(Number.isFinite(a.lat) && Number.isFinite(a.lon), `${a.osm}: con la posizione`);
    assert.ok(a.mappa.startsWith('https://www.google.com/maps/'), 'il sito tiene solo i link di Google Maps');
    assert.equal(typeof a.distanza_m, 'number');
    assert.equal(typeof a.punteggio, 'number');
    if (prime.has(a.osm)) {
      assert.equal(a.settimana, '2026-11-30', `${a.osm}: fra le prime 30, la settimana del messaggio`);
      assert.ok(a.dossier.length > 0);
      assert.equal(a.dossier, dossierRiga[a.osm], `${a.osm}: lo stesso testo della tabella`);
    } else if (a.osm === 'node/9') {
      assert.deepEqual([a.settimana, a.stato_tabella, a.dossier], ['2026-11-23', 'Visitata', 'Dossier di giovedì: chiedere di Marco'], 'già proposta: la sua settimana, lo stato e il dossier della tabella n8n');
    } else {
      assert.deepEqual([a.settimana, a.dossier], [null, ''], `${a.osm}: oltre le prime 30, niente settimana né dossier`);
    }
  }
  assert.equal(attivita.filter((a) => a.dossier).length, 31, 'il dossier nuovo solo sulle prime 30, più quello già scritto della già proposta');
  assert.ok(Buffer.byteLength(JSON.stringify(out[0].json.corpo), 'utf8') < 2 * 1024 * 1024, 'sotto il tetto di 2 MB del sito');
});

test('mappa del sito: in prova o con la mappa non letta al sito non parte niente', async () => {
  assert.ok(FILA_SITO, 'manca codice/fila-sito.js');
  const f = await filaPronta();
  const m = [{ json: { settimana: '2026-11-30' } }];
  const manda = (config, mf) => eseguiCodice(FILA_SITO, { nodi: { Config: config, 'Metti in fila': [{ json: mf }], 'Componi i messaggi': m } });
  assert.deepEqual(await manda(cfg({ MODALITA: 'prova' }), f), [], 'in prova al sito non parte niente');
  const nonLetta = (await fila({ mappa: [{ json: { statusCode: 504, body: 'gateway timeout' } }] }))[0].json;
  assert.equal(nonLetta.letta, false);
  assert.deepEqual([nonLetta.tutte, nonLetta.gia_proposte], [[], []]);
  assert.deepEqual(await manda(cfg(), nonLetta), [], 'mappa non letta: una fila vuota spegnerebbe la mappa del sito');
  const tabellaRotta = (await fila({ proposte: [{ json: { error: { message: 'Data table not found' } } }] }))[0].json;
  assert.deepEqual(await manda(cfg(), tabellaRotta), [], 'tabella che non risponde: niente al sito');
  assert.deepEqual(await manda(cfg(), { letta: true, motivo: '', fila: [], tutte: [], gia_proposte: [], conti: {} }), [], 'niente da mandare: il sito rifiuterebbe una fila vuota');
  // In vero e con la mappa letta parte, una volta sola.
  assert.equal((await manda(cfg(), f)).length, 1);
});

test('il flusso: la porta del sito fra la tabella e «Metti in fila», e il ramo che manda la fila; il sito non ferma mai il flusso', () => {
  const pezzi = { telegram: { id: 't', name: 'Telegram' }, chatId: '1', errorWorkflow: 'e', chiedi: 'c', marketplace: 'm' };
  const w = costruisci({ ...pezzi, segretoSito: 'cs' });
  assert.deepEqual(controlla(w), []);
  const n = (x) => w.nodes.find((y) => y.name === x);
  const dopo = (da) => w.connections[da].main[0].map((c) => c.node);
  assert.equal(n('Config').parameters.assignments.assignments.find((a) => a.name === 'SITO_URL').value, 'https://www.mycity-marketplace.com');
  assert.deepEqual(dopo('Leggi le attività già proposte'), ['Leggi gli stati dal sito']);
  assert.deepEqual(dopo('Leggi gli stati dal sito'), ['Metti in fila']);
  assert.deepEqual(dopo('Componi i messaggi'), ['Da mandare?', 'Righe per la tabella', 'Fila per il sito']);
  assert.deepEqual(dopo('Fila per il sito'), ['Manda la fila al sito']);
  const cred = { httpHeaderAuth: { id: 'cs', name: 'MyCity · clienti da visitare' } };
  const leggiSito = n('Leggi gli stati dal sito');
  assert.equal(leggiSito.type, 'n8n-nodes-base.httpRequest');
  assert.equal(leggiSito.parameters.method, 'GET');
  assert.equal(leggiSito.parameters.url, "={{ $('Config').first().json.SITO_URL }}/api/agenzia/clienti-da-visitare");
  assert.deepEqual([leggiSito.parameters.authentication, leggiSito.parameters.genericAuthType], ['genericCredentialType', 'httpHeaderAuth']);
  assert.deepEqual(leggiSito.credentials, cred);
  assert.equal(leggiSito.executeOnce, true);
  assert.equal(leggiSito.onError, 'continueRegularOutput', 'sito giù: la fila si fa con la tabella n8n');
  assert.deepEqual(leggiSito.parameters.options.response.response, { fullResponse: true, neverError: true });
  assert.equal(leggiSito.parameters.options.timeout, 20000);
  assert.deepEqual([leggiSito.retryOnFail, leggiSito.maxTries], [true, 2]);
  const fs = n('Fila per il sito');
  assert.equal(fs.type, 'n8n-nodes-base.code');
  assert.equal(fs.executeOnce, true);
  assert.equal(fs.parameters.jsCode, FILA_SITO);
  const ms = n('Manda la fila al sito');
  assert.equal(ms.parameters.method, 'POST');
  assert.equal(ms.parameters.url, "={{ $('Config').first().json.SITO_URL }}/api/agenzia/clienti-da-visitare");
  assert.deepEqual([ms.parameters.sendBody, ms.parameters.specifyBody, ms.parameters.jsonBody], [true, 'json', '={{ JSON.stringify($json.corpo) }}']);
  assert.deepEqual(ms.credentials, cred);
  assert.equal(ms.onError, 'continueRegularOutput', 'se il sito non prende la fila, Telegram e la tabella sono già andati');
  assert.deepEqual([ms.retryOnFail, ms.maxTries, ms.parameters.options.timeout], [true, 2, 60000]);
  // n8n fa i rami di un'uscita dall'alto in basso: la tabella (e il suo dossier) prima del sito.
  assert.ok(n('Righe per la tabella').position[1] < fs.position[1], '«Righe per la tabella» gira prima di «Fila per il sito»');
  assert.ok(n('Da mandare?').position[1] < fs.position[1], 'Telegram parte prima del sito');
  // Senza la credenziale il flusso non si carica; senza «continua» il sito fermerebbe tutto.
  assert.ok(controlla(costruisci(pezzi)).some((p) => /Leggi gli stati dal sito.*credenziale/.test(p)));
  for (const nome of ['Leggi gli stati dal sito', 'Manda la fila al sito']) {
    const rotto = { ...w, nodes: w.nodes.map((x) => (x.name === nome ? { ...x, onError: undefined } : x)) };
    assert.ok(controlla(rotto).some((p) => p.includes(nome) && /fermerebbe il flusso/.test(p)), `${nome} senza «continua»`);
  }
  const senzaRamo = { ...w, nodes: w.nodes.filter((x) => x.name !== 'Manda la fila al sito') };
  assert.ok(controlla(senzaRamo).some((p) => /manca «Manda la fila al sito»/.test(p)));
  // Nessun canale verso le attività: il sito è di MyCity, la porta parla solo con lui.
  const nota = n('Nota · Leggimi').parameters.content;
  assert.match(nota, /www\.mycity-marketplace\.com\/agente\/clienti/);
});
