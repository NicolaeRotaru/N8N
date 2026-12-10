// Le regole nate dalla corsa del 9/12/2026 (10 senior sulla prima pagina di Google), che il 28 mette in testa a
// ogni compito, e il peso del lavoro che parte verso la routine. File a parte per non scontrarsi con le prove del
// secondo invio, che stanno in 28-compito-ufficio.test.mjs (ramo della sessione dei turni dei senior).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eseguiCodice } from './esegui-codice.mjs';

const CONTROLLA = readFileSync(new URL('../28-compito-ufficio/codice/controlla-compito.js', import.meta.url), 'utf8');
const ID = '3f2b8c1e-0a4d-4e5f-9a7b-1c2d3e4f5a6b';
const corpo = (extra = {}) => ({ lavoro_id: ID, chi: 'tech', esperto: 'tech', squadra: false, compito: "[ufficio] Compito di Nicola per «tech»\n\nIl compito:\nTrova il bug", ritorno: 'https://ad-mycity.vercel.app/api/ufficio/compito/esito', fonte: 'pannello', ...extra });
const controlla_ = async (body, PANNELLO_URL = '') =>
  (await eseguiCodice(CONTROLLA, { nodi: { Config: [{ json: { PANNELLO_URL } }], 'Dal Pannello': [{ json: { body } }] }, nascondi: ['URL', 'URLSearchParams'] }))[0].json;

test('il compito porta le regole nate dalla corsa del 9/12 e non dice più che i file non restano', async () => {
  const c = (await controlla_(corpo())).job.compito;
  assert.doesNotMatch(c, /non restano/, 'la frase che vietava di salvare non deve tornare');
  assert.match(c, /in una PR/);
  assert.match(c, /mai main, mai unire/);
  assert.match(c, /sotto i 12\.000 caratteri/);
  assert.match(c, /Senza PR metti il lavoro intero, fino a 45\.000/, 'senza PR il lavoro non si taglia a 12.000');
  assert.match(c, /non segni FATTO nessuna card/, '«ok 41» non approva una card dalla chat');
  assert.match(c, /Nei file mai nomi, mail, telefoni o indirizzi di clienti/);
  assert.match(c, /mai il nome, la mail o il telefono di Nicola/);
  assert.match(c, /Gli esempi sono fatti/);
  assert.match(c, /non è Google/);
  assert.match(c, /AZIONI-IN-ATTESA\.md se c'è già/);
  assert.match(c, /Trova il bug$/, "l'ordine di Nicola resta l'ultima cosa");
});

test('col compito più lungo ammesso, istruzioni e conversazione restano sotto il limite della routine', async () => {
  const lungo = '[ufficio] ' + 'è'.repeat(23990); // circa 48.000 byte, il massimo che si accetta
  const conv = 'à'.repeat(30000);
  const c = await controlla_(corpo({ compito: lungo, conversazione: conv }));
  assert.equal(c.valido, true);
  const byte = Buffer.byteLength(JSON.stringify({ compito: c.job.compito, dati: c.job.dati }), 'utf8');
  assert.ok(byte <= 62000, `${byte} byte: con l'involucro del 90b supererebbe i 65.024`);
});

test('anche col turno e con la sveglia (le prime righe più lunghe) il compito più lungo resta sotto il limite', async () => {
  const lungo = '[ufficio] ' + 'è'.repeat(23990);
  const conv = 'à'.repeat(30000);
  for (const fonte of ['turno', 'sveglia']) {
    const c = await controlla_(corpo({ compito: lungo, conversazione: conv, fonte }));
    assert.equal(c.valido, true);
    assert.equal(c.job.dati.fonte, fonte);
    const byte = Buffer.byteLength(JSON.stringify({ compito: c.job.compito, dati: c.job.dati }), 'utf8');
    assert.ok(byte <= 62000, `${fonte}: ${byte} byte, con l'involucro del 90b supererebbe i 65.024`);
  }
});
