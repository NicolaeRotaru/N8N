// D1 del collaudo del 10/12/2026: ricaricare un flusso che gira in VERO non deve rimetterlo in prova di nascosto.
//
// Il fatto: il 21 · Sentinella dei dati gira in vero dalle 17:27 del 10/12 (avvisi degli ordini fermi su Telegram). Il
// comando del LEGGIMI per ricaricarlo era `costruisci.mjs --manda`, senza --vero: il costruttore metteva MODALITA=prova e
// il PUT sostituiva tutti i nodi. Il flusso restava acceso e muto.
//
// Qui si lancia il comando VERO (lo stesso processo, lo stesso client n8n-api.mjs) contro un n8n finto su 127.0.0.1,
// che risponde all'elenco dei flussi come l'API pubblica e ricorda cosa riceve col PUT. Nessuna rete fuori.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { valoriDaTenere, vociDelConfig } from '../comune.mjs';
import { costruisci as costruisci21, NOME_21 } from '../21-sentinella-dati/costruisci.mjs';
import { costruisci as costruisci28c, NOME_28C } from '../28c-sveglia-senior/costruisci.mjs';
import { NOME_28 } from '../28-compito-ufficio/costruisci.mjs';
import { NOMI } from '../nomi.mjs';

const COSTRUTTORE_21 = fileURLToPath(new URL('../21-sentinella-dati/costruisci.mjs', import.meta.url));
const COSTRUTTORE_28C = fileURLToPath(new URL('../28c-sveglia-senior/costruisci.mjs', import.meta.url));

// I flussi che il costruttore cerca su n8n: da qui prende chat, credenziali e l'id del 99 (comune.mjs, pezziDaN8n).
const config = (voci) => ({ name: 'Config', type: 'n8n-nodes-base.set', parameters: { assignments: { assignments: Object.entries(voci).map(([name, value]) => ({ name, value, type: 'string' })) } } });
const DI_CONTORNO = [
  { id: 'id-11', name: NOMI.nuovoCliente, nodes: [config({ TELEGRAM_CHAT_ID: '123' }), { name: 'Telegram', type: 'n8n-nodes-base.telegram', credentials: { telegramApi: { id: 'tg', name: 'Telegram - Bot agenzia' } } }] },
  { id: 'id-99', name: NOMI.avvisiErrori, nodes: [] },
  { id: 'id-28', name: NOME_28, nodes: [{ name: 'Webhook', type: 'n8n-nodes-base.webhook', credentials: { httpHeaderAuth: { id: 'cred28', name: "MyCity - Segreto compiti dell'Ufficio" } } }] },
  { id: 'id-27', name: NOMI.analisiMarketplace, nodes: [{ name: 'Leggi', type: 'n8n-nodes-base.httpRequest', credentials: { supabaseApi: { id: 'sb', name: 'Supabase MyCity - Marketplace (lettura)' } } }] },
];
// Il 21 com'è oggi su n8n: caricato con --manda --vero da main, prima della sveglia, quindi senza la voce SVEGLIA.
const VIVO_21 = (voci = { MODALITA: 'vero', SILENZIO: '22-7' }) => ({ id: 'id-21', name: NOME_21, active: true, nodes: [config(voci)] });
const VIVO_28C = (voci = { MODALITA: 'vero', SENIOR: '' }) => ({ id: 'id-28c', name: NOME_28C, active: true, nodes: [config(voci)] });

/** Un n8n finto: GET /workflows, PUT e POST dei flussi, le etichette. Ricorda ogni scrittura. */
async function n8nFinto(flussi) {
  const scritture = [];
  const server = createServer((req, res) => {
    let corpo = '';
    req.on('data', (c) => { corpo += c; });
    req.on('end', () => {
      const manda = (stato, dati) => { res.writeHead(stato, { 'content-type': 'application/json' }); res.end(JSON.stringify(dati)); };
      if (req.headers['x-n8n-api-key'] !== 'chiave-finta') return manda(401, { message: 'unauthorized' });
      const url = new URL(req.url, 'http://x');
      if (req.method === 'GET' && url.pathname === '/api/v1/workflows') return manda(200, { data: flussi, nextCursor: null });
      if (req.method === 'GET' && url.pathname === '/api/v1/tags') return manda(200, { data: [] });
      const m = /^\/api\/v1\/workflows\/([^/]+)$/.exec(url.pathname);
      if (req.method === 'PUT' && m) { scritture.push({ metodo: 'PUT', id: m[1], corpo: JSON.parse(corpo) }); return manda(200, { id: m[1], active: true }); }
      if (req.method === 'POST' && url.pathname === '/api/v1/workflows') { scritture.push({ metodo: 'POST', corpo: JSON.parse(corpo) }); return manda(200, { id: 'id-nuovo', active: false }); }
      return manda(404, { message: `non lo so fare: ${req.method} ${url.pathname}` });
    });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${server.address().port}`, scritture, chiudi: () => new Promise((ok) => server.close(ok)) };
}

/** Lancia il costruttore come lo lancia chi segue il LEGGIMI, contro il n8n finto. Ambiente minimo: niente proxy. */
async function lancia(costruttore, argv, flussi) {
  const n8n = await n8nFinto(flussi);
  try {
    const r = await new Promise((ok) => {
      execFile(process.execPath, [costruttore, ...argv], { env: { PATH: process.env.PATH, N8N_URL: n8n.url, N8N_API_KEY: 'chiave-finta' }, timeout: 30000 },
        (errore, stdout, stderr) => ok({ codice: errore ? (errore.code ?? 1) : 0, stdout, stderr }));
    });
    return { ...r, scritture: n8n.scritture };
  } finally {
    await n8n.chiudi();
  }
}
const configDi = (scrittura) => vociDelConfig(scrittura.corpo);

test('D1 · il 21 vivo in vero, ricaricato col comando del LEGGIMI (--manda, senza --vero): resta in vero, e lo dice', async () => {
  const r = await lancia(COSTRUTTORE_21, ['--manda'], [...DI_CONTORNO, VIVO_21()]);
  assert.equal(r.codice, 0, r.stderr);
  assert.equal(r.scritture.length, 1, 'un PUT solo');
  assert.equal(r.scritture[0].metodo, 'PUT');
  assert.equal(r.scritture[0].id, 'id-21', 'aggiorna il flusso vivo, non ne crea un altro');
  const cfg = configDi(r.scritture[0]);
  assert.equal(cfg.MODALITA, 'vero', 'il PUT non deve rimettere in prova un 21 che gira in vero');
  assert.equal(cfg.SVEGLIA, 'spenta', 'il 21 vivo non aveva la sveglia: resta spenta');
  assert.match(r.stdout, /Tengo MODALITA=vero dal flusso vivo «21 · Sentinella dei dati» \(id id-21\)/);
  assert.match(r.stdout, /Il flusso vivo non ha SVEGLIA: resta spenta/);
});

test('D1 · il 21 tiene anche la SVEGLIA del flusso vivo, e la MODALITA prova se era in prova', async () => {
  const r = await lancia(COSTRUTTORE_21, ['--manda'], [...DI_CONTORNO, VIVO_21({ MODALITA: 'prova', SVEGLIA: 'prova' })]);
  assert.equal(r.codice, 0, r.stderr);
  const cfg = configDi(r.scritture[0]);
  assert.equal(cfg.MODALITA, 'prova');
  assert.equal(cfg.SVEGLIA, 'prova');
  assert.match(r.stdout, /Tengo SVEGLIA=prova dal flusso vivo/);
  // Maiuscole e spazi nella MODALITA viva: si capisce lo stesso, e va su n8n scritta pulita.
  const r2 = await lancia(COSTRUTTORE_21, ['--manda'], [...DI_CONTORNO, VIVO_21({ MODALITA: ' Vero ', SVEGLIA: 'vera' })]);
  assert.equal(r2.codice, 0, r2.stderr);
  assert.equal(configDi(r2.scritture[0]).MODALITA, 'vero');
  assert.equal(configDi(r2.scritture[0]).SVEGLIA, 'vera');
});

test('D1 · --vero e --prova scritti vincono sempre; tutti e due insieme: si ferma senza scrivere', async () => {
  const p = await lancia(COSTRUTTORE_21, ['--manda', '--prova'], [...DI_CONTORNO, VIVO_21()]);
  assert.equal(p.codice, 0, p.stderr);
  assert.equal(configDi(p.scritture[0]).MODALITA, 'prova');
  assert.match(p.stdout, /MODALITA=prova perché hai scritto --prova\. Il flusso vivo era MODALITA=vero: da adesso non agisce più davvero/);
  const v = await lancia(COSTRUTTORE_21, ['--manda', '--vero'], [...DI_CONTORNO, VIVO_21({ MODALITA: 'prova' })]);
  assert.equal(configDi(v.scritture[0]).MODALITA, 'vero');
  // Con --vero scritto, anche un flusso vivo che non si legge si carica: la scelta l'ha fatta chi lancia.
  const cieco = await lancia(COSTRUTTORE_21, ['--manda', '--vero'], [...DI_CONTORNO, { id: 'id-21', name: NOME_21 }]);
  assert.equal(cieco.codice, 0, cieco.stderr);
  assert.equal(configDi(cieco.scritture[0]).MODALITA, 'vero');
  const doppio = await lancia(COSTRUTTORE_21, ['--manda', '--vero', '--prova'], [...DI_CONTORNO, VIVO_21()]);
  assert.equal(doppio.codice, 1);
  assert.match(doppio.stderr, /--vero e --prova insieme/);
  assert.deepEqual(doppio.scritture, []);
});

test('D1 · il flusso vivo che non dice la sua MODALITA: il costruttore si ferma PRIMA del PUT, con un messaggio chiaro', async () => {
  const casi = [
    ['nodi che non si leggono', { id: 'id-21', name: NOME_21 }],
    ['senza Config', { id: 'id-21', name: NOME_21, nodes: [{ name: 'Altro', type: 'n8n-nodes-base.code', parameters: {} }] }],
    ['senza MODALITA', VIVO_21({ SILENZIO: '22-7' })],
    ['MODALITA vuota', VIVO_21({ MODALITA: '' })],
    ['MODALITA storta', VIVO_21({ MODALITA: 'vera' })],
  ];
  for (const [perche, vivo] of casi) {
    const r = await lancia(COSTRUTTORE_21, ['--manda'], [...DI_CONTORNO, vivo]);
    assert.equal(r.codice, 1, `${perche}: deve fermarsi`);
    assert.deepEqual(r.scritture, [], `${perche}: niente PUT`);
    assert.match(r.stderr, /non scelgo da solo\. Ricarica scrivendo --vero \(manda davvero\) oppure --prova \(non manda niente\)/, perche);
  }
});

test('D1 · un 21 che su n8n non c\'è ancora nasce in prova, come prima (e non tocca altri flussi)', async () => {
  const r = await lancia(COSTRUTTORE_21, ['--manda'], DI_CONTORNO);
  assert.equal(r.codice, 0, r.stderr);
  assert.equal(r.scritture.length, 1);
  assert.equal(r.scritture[0].metodo, 'POST');
  assert.equal(configDi(r.scritture[0]).MODALITA, 'prova');
  assert.match(r.stdout, /su n8n non c'è ancora: nasce MODALITA=prova/);
});

test('D1 · il 28c: stessa regola sulla MODALITA (vivo in vero resta in vero; nuovo nasce in prova; illeggibile si ferma)', async () => {
  const vivo = await lancia(COSTRUTTORE_28C, ['--manda'], [...DI_CONTORNO, VIVO_28C()]);
  assert.equal(vivo.codice, 0, vivo.stderr);
  assert.equal(vivo.scritture.length, 1);
  assert.equal(vivo.scritture[0].id, 'id-28c');
  assert.equal(configDi(vivo.scritture[0]).MODALITA, 'vero', 'il PUT non deve rimettere in prova un 28c che sveglia davvero');
  assert.match(vivo.stdout, /Tengo MODALITA=vero dal flusso vivo «28c · Sveglia dei senior»/);
  const nuovo = await lancia(COSTRUTTORE_28C, ['--manda'], DI_CONTORNO);
  assert.equal(nuovo.codice, 0, nuovo.stderr);
  assert.equal(nuovo.scritture[0].metodo, 'POST');
  assert.equal(configDi(nuovo.scritture[0]).MODALITA, 'prova');
  const prova = await lancia(COSTRUTTORE_28C, ['--manda', '--prova'], [...DI_CONTORNO, VIVO_28C()]);
  assert.equal(configDi(prova.scritture[0]).MODALITA, 'prova');
  const storto = await lancia(COSTRUTTORE_28C, ['--manda'], [...DI_CONTORNO, VIVO_28C({ SENIOR: '' })]);
  assert.equal(storto.codice, 1);
  assert.deepEqual(storto.scritture, []);
  assert.match(storto.stderr, /non scelgo da solo/);
});

test('D1 · i comandi di ricarico scritti nel LEGGIMI, presi così come sono: il 21 e il 28c vivi in vero restano in vero', async () => {
  const leggimi = readFileSync(new URL('../LEGGIMI.md', import.meta.url), 'utf8');
  for (const [cartella, costruttore, vivo, id] of [['21-sentinella-dati', COSTRUTTORE_21, VIVO_21(), 'id-21'], ['28c-sveglia-senior', COSTRUTTORE_28C, VIVO_28C(), 'id-28c']]) {
    const righe = [...leggimi.matchAll(new RegExp(`^N8N_API_KEY=… node flussi/${cartella}/costruisci\\.mjs([^#\\n]*)`, 'gm'))];
    assert.ok(righe.length >= 1, `nel LEGGIMI c'è il comando di ricarico del ${cartella}`);
    for (const riga of righe) {
      const argv = riga[1].trim().split(/\s+/).filter(Boolean);
      assert.ok(argv.includes('--manda'), riga[0]);
      const r = await lancia(costruttore, argv, [...DI_CONTORNO, vivo]);
      assert.equal(r.codice, 0, `${riga[0]}\n${r.stderr}`);
      assert.equal(r.scritture[0]?.id, id, riga[0]);
      assert.equal(configDi(r.scritture[0]).MODALITA, 'vero', `il comando del LEGGIMI «${riga[0].trim()}» rimette in prova un flusso vivo in vero`);
    }
  }
});

test('valoriDaTenere da solo: le regole, senza rete', () => {
  const w = costruisci21({});
  const elenco = (voci) => [{ id: 'x', name: NOME_21, nodes: [config(voci)] }];
  const tieni = (argv, e) => valoriDaTenere(argv, { costruito: w, elenco: e, voci: ['MODALITA', 'SVEGLIA'] }).valori;
  assert.deepEqual(tieni([], elenco({ MODALITA: 'vero' })), { MODALITA: 'vero', SVEGLIA: 'spenta' });
  assert.deepEqual(tieni([], elenco({ MODALITA: 'PROVA', SVEGLIA: 'accesa' })), { MODALITA: 'prova', SVEGLIA: 'accesa' });
  assert.deepEqual(tieni(['--vero'], elenco({ MODALITA: 'prova' })), { MODALITA: 'vero', SVEGLIA: 'spenta' });
  assert.deepEqual(tieni(['--prova'], elenco({ MODALITA: 'vero', SVEGLIA: 'vera' })), { MODALITA: 'prova', SVEGLIA: 'vera' });
  assert.deepEqual(tieni([], []), { MODALITA: 'prova', SVEGLIA: 'spenta' });
  // Un flusso archiviato con lo stesso nome non conta (trovaFlusso, come creaOAggiorna): vale quello vivo.
  assert.deepEqual(tieni([], [{ id: 'a', name: NOME_21, isArchived: true, nodes: [config({ MODALITA: 'prova' })] }, ...elenco({ MODALITA: 'vero' })]).MODALITA, 'vero');
  assert.throws(() => tieni([], elenco({ MODALITA: 'si' })), /non so leggere/);
  assert.throws(() => tieni(['--vero', '--prova'], elenco({ MODALITA: 'vero' })), /insieme/);
  assert.throws(() => valoriDaTenere([], { costruito: costruisci28c({}), elenco: [], voci: ['SVEGLIA'] }), /non ha la voce SVEGLIA/);
});
