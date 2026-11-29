// le prove del 32 · Archivia cliente: si archivia e si riapre senza cancellare niente. Dati finti.
// Si lancia con: node --test "flussi/test/*.test.mjs"

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eseguiCodice } from './esegui-codice.mjs';
import { costruisci, controlla, segretoDelWebhook, NOME_32, PERCORSO } from '../32-archivia-cliente/costruisci.mjs';

const leggi = (nome) => readFileSync(new URL(`../32-archivia-cliente/codice/${nome}`, import.meta.url), 'utf8');
const RICHIESTA = leggi('richiesta.js');
const TROVA = leggi('trova.js');
const CARTELLA = leggi('cartella.js');
const MESSAGGIO = leggi('messaggio.js');
const ID = '0de1905e-7000-4000-8000-000000000001';
const RADICE = 'radice-dei-clienti-0001';
const ARCHIVIO = 'archivio-clienti-0001';

const config = (extra = {}) => [{ json: { SHEET_ID: 'foglio', TELEGRAM_CHAT_ID: '111', CARTELLA_RADICE_CLIENTI: RADICE, MODALITA: 'vero', ...extra } }];
const richiesta = async (body, cfg = config()) => (await eseguiCodice(RICHIESTA, { nodi: { Config: cfg, 'Dal sito': [{ json: { body } }] } }))[0].json;

// La scheda Clienti com'è oggi: niente colonne dell'archivio. Due righe.
const INTESTAZIONI = ['cliente', 'nome_locale', 'attivo', 'risposte_automatiche', 'cartella_drive', 'telefono'];
const clienti = (righe = [
  ['luna-rossa-pizzeria', 'Luna Rossa Pizzeria', 'sì', 'sì', 'https://drive.google.com/drive/folders/cartellaLunaRossa01', '3331112222'],
  ['prova-sdg-attivita', 'Prova SDG', 'no', 'no', '', ''],
], intestazioni = INTESTAZIONI) => [{ json: { values: [intestazioni, ...righe] } }];
const calendario = (righe = [
  ['c1', 'luna-rossa-pizzeria', 'post', '2026-12-01 10:00', 'approvato', ''],
  ['c2', 'luna-rossa-pizzeria', 'storia', '2026-11-20 10:00', 'pubblicato', ''],
  ['c3', 'luna-rossa-pizzeria', 'reel', '2026-12-03 18:00', 'da_scrivere', 'serve la foto'],
  ['c4', 'altro-cliente', 'post', '2026-12-01 10:00', 'approvato', ''],
]) => [{ json: { values: [['id', 'cliente', 'tipo', 'data_ora', 'stato', 'note'], ...righe] } }];

const griglia = (colonne = 40) => [{ json: { sheets: [{ properties: { sheetId: 77, title: 'Clienti', gridProperties: { columnCount: colonne } } },
  { properties: { sheetId: 78, title: 'Calendario', gridProperties: { columnCount: 26 } } }] } }];
const trova = async (r, { cli = clienti(), cal = calendario(), schede = griglia() } = {}) =>
  (await eseguiCodice(TROVA, { nodi: { 'Leggi la richiesta': [{ json: r }], 'Leggi Clienti': cli, 'Leggi Calendario': cal,
    ...(schede ? { 'Leggi le schede': schede } : {}) } }))[0].json;
const celle = (t) => Object.fromEntries((t.corpo?.data || []).map((d) => [d.range, d.values[0][0]]));

/** Applica le scritture al foglio finto, come farebbe values:batchUpdate. */
function applica(valori, t, foglio) {
  const out = valori.map((r) => [...r]);
  for (const d of t.corpo?.data || []) {
    const [tab, a1] = d.range.split('!');
    if (tab !== foglio) continue;
    const m = a1.match(/^([A-Z]+)(\d+)$/);
    const col = [...m[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
    const riga = Number(m[2]) - 1;
    while (out.length <= riga) out.push([]);
    out[riga][col] = d.values[0][0];
  }
  return out;
}

test('la richiesta: tipo e id o chiave; la sola chiave basta (le 4 attività cancellate dal sito)', async () => {
  const r = await richiesta({ tipo: 'archivia', attivita: { id: ID, nome: 'Luna Rossa' }, motivo: 'prezzo' });
  assert.equal(r.ok, true);
  assert.equal(r.id, ID);
  assert.equal(r.prova, false);
  assert.equal((await richiesta({ tipo: 'archivia', chiave: 'movida-cafe' })).ok, true);
  assert.equal((await richiesta({ tipo: 'cancella', chiave: 'movida-cafe' })).ok, false, 'solo archivia o riapri');
  assert.equal((await richiesta({ tipo: 'archivia' })).ok, false, 'senza id né chiave non si tocca niente');
  assert.equal((await richiesta({ tipo: 'archivia', chiave: "x'; DROP" })).ok, false);
  assert.equal((await richiesta({ tipo: 'archivia', chiave: 'a' }, config({ MODALITA: 'prova' }))).prova, true);
  assert.equal((await richiesta({ tipo: 'archivia', chiave: 'a' }, config({ MODALITA: '' }))).prova, true, 'senza MODALITA è una prova');
});

test('archivia: spegne la riga, aggiunge le colonne IN FONDO, ricorda com era, segna il calendario — e non cancella niente', async () => {
  const r = await richiesta({ tipo: 'archivia', attivita: { id: ID, nome: 'Luna Rossa Pizzeria' }, chiave: 'luna-rossa-pizzeria', motivo: 'prezzo' });
  const t = await trova(r);
  assert.equal(t.trovata, true);
  assert.equal(t.riga, 2);
  assert.equal(t.cartella_id, 'cartellaLunaRossa01');
  const dopo = applica(clienti()[0].json.values, t, 'Clienti');
  // Le colonne di prima restano al loro posto, con lo stesso nome; le nuove sono in fondo.
  assert.deepEqual(dopo[0].slice(0, INTESTAZIONI.length), INTESTAZIONI);
  const nuove = dopo[0].slice(INTESTAZIONI.length);
  assert.deepEqual([...nuove].sort(), ['archiviato_il', 'id_mycity', 'prima_dell_archivio', 'stato'].sort());
  const riga = Object.fromEntries(dopo[0].map((h, i) => [h, dopo[1][i]]));
  assert.equal(riga.attivo, 'no');
  assert.equal(riga.risposte_automatiche, 'no');
  assert.equal(riga.stato, 'archiviato');
  assert.match(riga.archiviato_il, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  assert.equal(riga.id_mycity, ID);
  assert.deepEqual(JSON.parse(riga.prima_dell_archivio), { attivo: 'sì', risposte_automatiche: 'sì' });
  assert.equal(riga.telefono, '3331112222', 'i dati della riga restano');
  assert.equal(riga.cartella_drive, 'https://drive.google.com/drive/folders/cartellaLunaRossa01');
  // L'altra riga non si tocca.
  assert.deepEqual(dopo[2], clienti()[0].json.values[2]);
  // Calendario: solo i contenuti di questo cliente non ancora usciti.
  const cal = applica(calendario()[0].json.values, t, 'Calendario');
  assert.deepEqual(cal.map((x) => x[4]), ['stato', 'archiviato', 'pubblicato', 'archiviato', 'approvato']);
  assert.equal(cal[1][5], '[archivio: era approvato]');
  assert.equal(cal[3][5], 'serve la foto [archivio: era da_scrivere]');
  assert.equal(cal.length, 5, 'nessuna riga in più o in meno');
  // Nessuna cella si svuota archiviando.
  assert.ok(t.corpo.data.every((d) => d.values[0][0] !== ''), 'archiviare ha svuotato una cella');
});

test('riapri: rimette attivo e risposte com erano, e il calendario torna allo stato di prima', async () => {
  const a = await trova(await richiesta({ tipo: 'archivia', attivita: { id: ID }, chiave: 'luna-rossa-pizzeria' }));
  const cli = applica(clienti()[0].json.values, a, 'Clienti');
  const cal = applica(calendario()[0].json.values, a, 'Calendario');
  // Riapro dal solo id: adesso la riga lo ha.
  const r = await trova(await richiesta({ tipo: 'riapri', attivita: { id: ID } }), { cli: [{ json: { values: cli } }], cal: [{ json: { values: cal } }] });
  assert.equal(r.trovata, true);
  assert.equal(r.gia, false);
  const cli2 = applica(cli, r, 'Clienti');
  const riga = Object.fromEntries(cli2[0].map((h, i) => [h, cli2[1][i]]));
  assert.equal(riga.attivo, 'sì');
  assert.equal(riga.risposte_automatiche, 'sì');
  assert.equal(riga.stato, 'riaperto');
  assert.ok(riga.riaperto_il);
  const cal2 = applica(cal, r, 'Calendario');
  assert.deepEqual(cal2, calendario()[0].json.values, 'il calendario non è tornato com era');
});

test('due volte archivia: la seconda non cambia niente; riapri chi non è archiviato: niente', async () => {
  const a = await trova(await richiesta({ tipo: 'archivia', chiave: 'luna-rossa-pizzeria' }));
  const cli = applica(clienti()[0].json.values, a, 'Clienti');
  const cal = applica(calendario()[0].json.values, a, 'Calendario');
  const b = await trova(await richiesta({ tipo: 'archivia', chiave: 'luna-rossa-pizzeria' }), { cli: [{ json: { values: cli } }], cal: [{ json: { values: cal } }] });
  assert.equal(b.gia, true);
  assert.equal(b.corpo, null);
  const c = await trova(await richiesta({ tipo: 'riapri', chiave: 'prova-sdg-attivita' }));
  assert.equal(c.gia, true);
  assert.equal(c.corpo, null);
});

test('si trova per nome solo se è uno solo; altrimenti non sceglie', async () => {
  const t = await trova(await richiesta({ tipo: 'archivia', attivita: { id: ID, nome: 'luna  rossa pizzeria' } }));
  assert.equal(t.trovata, true);
  const doppie = clienti([['a', 'Bar Sport', 'no', 'no', '', ''], ['b', 'BAR SPORT', 'no', 'no', '', '']]);
  const d = await trova(await richiesta({ tipo: 'archivia', attivita: { id: ID, nome: 'Bar Sport' } }), { cli: doppie });
  assert.equal(d.trovata, false);
  assert.match(d.avvisi.join(), /2 righe/);
  const no = await trova(await richiesta({ tipo: 'archivia', chiave: 'non-esiste' }));
  assert.equal(no.trovata, false);
  assert.equal(no.corpo, null);
});

test('colonne già presenti (anche con colonne dopo) si riusano: niente doppioni', async () => {
  const intest = [...INTESTAZIONI, 'stato', 'extra'];
  const cli = clienti([['luna-rossa-pizzeria', 'Luna', 'sì', 'sì', '', '', '', 'x']], intest);
  const t = await trova(await richiesta({ tipo: 'archivia', chiave: 'luna-rossa-pizzeria' }), { cli });
  const dopo = applica(cli[0].json.values, t, 'Clienti');
  assert.equal(dopo[0].filter((h) => h === 'stato').length, 1);
  assert.equal(dopo[0][6], 'stato');
  assert.equal(dopo[1][6], 'archiviato');
  assert.equal(dopo[1][7], 'x');
});

test('foglio o calendario che non si leggono: niente scritto sul calendario, lo si dice', async () => {
  const t = await trova(await richiesta({ tipo: 'archivia', chiave: 'luna-rossa-pizzeria' }), { cal: [{ json: { error: { message: '403' } } }] });
  assert.equal(t.calendario.length, 0);
  assert.ok(t.corpo.data.every((d) => d.range.startsWith('Clienti!')));
  assert.match(t.avvisi.join(), /Calendario non si legge/);
  const x = await trova(await richiesta({ tipo: 'archivia', chiave: 'luna-rossa-pizzeria' }), { cli: [{ json: { error: { message: '500' } } }] });
  assert.equal(x.trovata, false);
});

test('PROVA VERA del 29/11 — la scheda piena di colonne si allarga prima di scrivere in fondo', async () => {
  // La scheda Clienti vera aveva la griglia esatta delle sue colonne: Google rifiutava la colonna dopo («exceeds grid limits»).
  const r = await richiesta({ tipo: 'archivia', attivita: { id: ID }, chiave: 'luna-rossa-pizzeria' });
  const piena = await trova(r, { schede: griglia(INTESTAZIONI.length) });
  assert.deepEqual(piena.allarga, { requests: [{ appendDimension: { sheetId: 77, dimension: 'COLUMNS', length: 4 } }] });
  const larga = await trova(r, { schede: griglia(100) });
  assert.equal(larga.allarga, null, 'con la griglia larga non si allarga');
  assert.ok(larga.corpo);
  const cieca = await trova(r, { schede: null });
  assert.equal(cieca.corpo, null, 'senza sapere quante colonne ha la scheda, non si scrive in fondo');
  // Riaprendo nasce riaperto_il: anche lì la griglia piena si allarga, di una colonna sola.
  const a = await trova(r);
  const cli = applica(clienti()[0].json.values, a, 'Clienti');
  const b = await trova(await richiesta({ tipo: 'riapri', attivita: { id: ID } }), { cli: [{ json: { values: cli } }], schede: griglia(cli[0].length) });
  assert.deepEqual(b.allarga, { requests: [{ appendDimension: { sheetId: 77, dimension: 'COLUMNS', length: 1 } }] });
  // Una seconda archiviazione dopo la riapertura: tutte le colonne ci sono, la griglia non serve.
  const cli2 = applica(cli, b, 'Clienti');
  const c = await trova(r, { cli: [{ json: { values: cli2 } }], schede: null });
  assert.ok(c.corpo, 'con tutte le colonne già presenti si scrive anche senza leggere la griglia');
  assert.equal(c.allarga, null);
});

const cartella = async ({ tipo = 'archivia', t = { cartella_id: 'cartellaLunaRossa01', gia: false }, letta, cercato, cfg = config() } = {}) =>
  (await eseguiCodice(CARTELLA, { nodi: {
    Config: cfg, 'Leggi la richiesta': [{ json: { tipo } }], 'Trova il cliente': [{ json: t }],
    ...(letta ? { 'Leggi la cartella': [{ json: letta }] } : {}),
    ...(cercato ? { "Cerca l'archivio": [{ json: cercato }] } : {}),
  } }))[0].json;

test('Drive: archiviando la cartella va in «Archivio clienti» (creato se manca); riaprendo torna nella radice', async () => {
  const letta = { statusCode: 200, body: { id: 'cartellaLunaRossa01', parents: [RADICE] } };
  const conArchivio = await cartella({ letta, cercato: { statusCode: 200, body: { files: [{ id: ARCHIVIO }] } } });
  assert.deepEqual([conArchivio.sposta, conArchivio.crea_archivio, conArchivio.aggiungi, conArchivio.togli], [true, false, ARCHIVIO, RADICE]);
  const senza = await cartella({ letta, cercato: { statusCode: 200, body: { files: [] } } });
  assert.deepEqual([senza.sposta, senza.crea_archivio, senza.aggiungi], [true, true, '']);
  const gia = await cartella({ letta: { statusCode: 200, body: { parents: [ARCHIVIO] } }, cercato: { statusCode: 200, body: { files: [{ id: ARCHIVIO }] } } });
  assert.equal(gia.sposta, false);
  const riapri = await cartella({ tipo: 'riapri', letta: { statusCode: 200, body: { parents: [ARCHIVIO] } }, cercato: { statusCode: 200, body: { files: [{ id: ARCHIVIO }] } } });
  assert.deepEqual([riapri.sposta, riapri.aggiungi, riapri.togli], [true, RADICE, ARCHIVIO]);
});

test('Drive: senza cartella, senza radice o con la cartella che non si legge, non si sposta niente', async () => {
  assert.equal((await cartella({ t: { cartella_id: '', gia: false } })).sposta, false);
  assert.equal((await cartella({ cfg: config({ CARTELLA_RADICE_CLIENTI: '' }), letta: { statusCode: 200, body: { parents: [RADICE] } } })).sposta, false);
  assert.equal((await cartella({ letta: { statusCode: 404, body: { error: {} } } })).sposta, false);
  assert.equal((await cartella({ t: { cartella_id: 'x1234567890', gia: true } })).sposta, false);
});

test('il messaggio a Nicola dice cosa è cambiato, e in prova lo dice', async () => {
  const r = await richiesta({ tipo: 'archivia', chiave: 'luna-rossa-pizzeria', motivo: 'prezzo', nota: 'a marzo' }, config({ MODALITA: 'prova' }));
  const t = await trova(r);
  const m = (await eseguiCodice(MESSAGGIO, { nodi: { 'Leggi la richiesta': [{ json: r }], 'Trova il cliente': [{ json: t }],
    'Decidi lo spostamento': [{ json: { sposta: true, nota: 'sposto la cartella in «Archivio clienti»' } }] } }))[0].json.messaggio;
  assert.match(m, /PROVA/);
  assert.match(m, /Luna Rossa Pizzeria/);
  assert.match(m, /attivo: «sì» → «no»/);
  assert.match(m, /Calendario \(2\)/);
  const nonTrovato = (await eseguiCodice(MESSAGGIO, { nodi: { 'Leggi la richiesta': [{ json: { ...r, prova: false } }], 'Trova il cliente': [{ json: { trovata: false, avvisi: [] } }] } }))[0].json.messaggio;
  assert.match(nonTrovato, /Non trovo la riga/);
  assert.match(nonTrovato, /Niente è stato toccato/);
});

test('il flusso costruito: spento, in prova, nessuna cancellazione, segreto del 26, controlli a posto', () => {
  const finta = (name) => ({ id: 'c1', name });
  const w = costruisci({ sheetId: 'f', chatId: '1', radice: RADICE, telegram: finta('t'), sheets: finta('s'), drive: finta('d'), segreto: finta('MyCity - Segreto nuovo cliente') });
  assert.equal(w.name, NOME_32);
  assert.deepEqual(controlla(w), []);
  assert.equal(w.active, undefined, 'il 32 nasce spento');
  const cfg = Object.fromEntries(w.nodes.find((n) => n.name === 'Config').parameters.assignments.assignments.map((a) => [a.name, a.value]));
  assert.equal(cfg.MODALITA, 'prova');
  const wh = w.nodes.find((n) => n.type === 'n8n-nodes-base.webhook');
  assert.equal(wh.parameters.path, PERCORSO);
  assert.equal(wh.parameters.authentication, 'headerAuth');
  // Il controllo morde: un nodo che cancella, o che chiama altrove, è un problema.
  const rotto = structuredClone(w);
  rotto.nodes.find((n) => n.name === 'Sposta la cartella').parameters.method = 'DELETE';
  assert.match(controlla(rotto).join(), /cancella/);
  const cestino = structuredClone(w);
  cestino.nodes.find((n) => n.name === 'Sposta la cartella').parameters.jsonBody = '={{ JSON.stringify({ trashed: true }) }}';
  assert.match(controlla(cestino).join(), /cancella/);
  const altrove = structuredClone(w);
  altrove.nodes.find((n) => n.name === 'Leggi Clienti').parameters.url = 'https://esempio.it/x';
  assert.match(controlla(altrove).join(), /non è Google/);
  // PROVA VERA del 29/11 — il foglio non scritto e la cartella spostata lo stesso: la cartella si sposta solo
  // se il foglio è stato scritto.
  const sposto = JSON.stringify(w.nodes.find((n) => n.name === 'Sposto?').parameters);
  assert.match(sposto, /Scrivi nel foglio.*statusCode === 200/);
  assert.equal(w.connections['Allargo la scheda?'].main[0][0].node, 'Allarga la scheda');
  assert.equal(w.connections['Allarga la scheda'].main[0][0].node, 'Scrivi nel foglio');
  // Prima di spostare si controlla di sapere dove: mai togliere un genitore senza metterne un altro.
  const conn = w.connections["Creo l'archivio?"].main;
  assert.equal(conn[1][0].node, 'So dove metterla?');
  assert.equal(w.connections['So dove metterla?'].main[0][0].node, 'Sposta la cartella');
});

test('COLLAUDO del 29/11 — il segreto è quello del webhook del 26, non il primo «Header Auth» del flusso', () => {
  const w26 = { nodes: [
    { name: 'Chiave delle fonti', type: 'n8n-nodes-base.httpRequest', credentials: { httpHeaderAuth: { id: 'k1', name: 'Chiave delle fonti' } } },
    { name: 'Da MyCity', type: 'n8n-nodes-base.webhook', credentials: { httpHeaderAuth: { id: 's1', name: 'MyCity - Segreto nuovo cliente' } } },
  ] };
  assert.deepEqual(segretoDelWebhook(w26), { id: 's1', name: 'MyCity - Segreto nuovo cliente' });
  assert.throws(() => segretoDelWebhook({ nodes: [w26.nodes[0]] }), /non indovino/);
});
