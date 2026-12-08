// Le prove del 28 · Compito dall'Ufficio: la forma del compito, il ritorno solo verso la rotta dell'esito,
// l'esito della routine e il flusso costruito. Nessuna rete.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eseguiCodice } from './esegui-codice.mjs';
import { costruisci, controlla } from '../28-compito-ufficio/costruisci.mjs';

const leggi = (n) => readFileSync(new URL(`../28-compito-ufficio/codice/${n}`, import.meta.url), 'utf8');
const CONTROLLA = leggi('controlla-compito.js');
const ESITO = leggi('componi-esito.js');
const ID = '3f2b8c1e-0a4d-4e5f-9a7b-1c2d3e4f5a6b';
const corpo = (extra = {}) => ({ lavoro_id: ID, chi: 'tech', esperto: 'tech', squadra: false, compito: "[ufficio] Compito di Nicola per «tech»\n\nIl compito:\nTrova il bug", ritorno: 'https://ad-mycity.vercel.app/api/ufficio/compito/esito', fonte: 'pannello', ...extra });
const controlla_ = async (body, PANNELLO_URL = '') =>
  (await eseguiCodice(CONTROLLA, { nodi: { Config: [{ json: { PANNELLO_URL } }], 'Dal Pannello': [{ json: { body } }] }, nascondi: ['URL', 'URLSearchParams'] }))[0].json;

test('un compito giusto diventa un lavoro per «90 · Chiedi all\'AD», con l\'id che lo rende unico', async () => {
  const c = await controlla_(corpo());
  assert.equal(c.valido, true);
  assert.equal(c.job.dati.lavoro_id, ID);
  assert.match(c.job.compito, /Trova il bug$/);
  assert.ok(c.job.schema.risultato);
});

test('il ritorno va solo alla rotta dell\'esito in https, e al PANNELLO_URL se il Config lo fissa', async () => {
  for (const r of ['http://ad-mycity.vercel.app/api/ufficio/compito/esito', 'https://ad-mycity.vercel.app/api/lavori', 'https://x.it/api/ufficio/compito/esito?a=1', 'https://u:p@x.it/api/ufficio/compito/esito', 'non un indirizzo']) {
    assert.equal((await controlla_(corpo({ ritorno: r }))).valido, false, r);
  }
  assert.equal((await controlla_(corpo(), 'https://altro.vercel.app')).valido, false);
  assert.equal((await controlla_(corpo(), 'https://ad-mycity.vercel.app')).valido, true);
  const buono = await controlla_(corpo());
  assert.equal(buono.valido, true, buono.motivo);
  assert.equal(buono.ritorno, 'https://ad-mycity.vercel.app/api/ufficio/compito/esito');
  assert.equal((await controlla_(corpo(), 'https://ad-mycity.vercel.app/')).valido, true, 'PANNELLO_URL con la barra finale');
});

test('id storto, testo che non è dell\'ufficio o troppo lungo: rifiutato', async () => {
  assert.equal((await controlla_(corpo({ lavoro_id: 'x' }))).valido, false);
  assert.equal((await controlla_(corpo({ compito: 'Giro di perlustrazione' }))).valido, false);
  assert.equal((await controlla_(corpo({ compito: '[ufficio] ' + 'è'.repeat(25000) }))).valido, false, 'il tetto si misura in byte');
});

test('l\'esito: la risposta dell\'AD passa; prova, errore e sotto-flusso rotto diventano ok:false col motivo', async () => {
  const esito = async (r) => (await eseguiCodice(ESITO, { nodi: { 'Controlla il compito': [{ json: { lavoro_id: ID, ritorno: 'https://p.test/api/ufficio/compito/esito' } }] }, input: [{ json: r }] }))[0].json;
  const buono = await esito({ ok: true, risultato: { risultato: 'Fatto.' }, avvisi: ['a'] });
  assert.deepEqual(buono.corpo, { lavoro_id: ID, ok: true, risultato: 'Fatto.', avvisi: ['a'], errore: null });
  assert.match((await esito({ ok: false, prova: true })).corpo.errore, /modalità prova/);
  assert.equal((await esito({ ok: true, prova: true, risultato: 'x' })).corpo.ok, false);
  assert.match((await esito({ error: { message: 'sotto-flusso rotto' } })).corpo.errore, /sotto-flusso rotto/);
});

test('il flusso costruito passa i suoi controlli: segreto sul webhook, stesso segreto sul ritorno, niente API a pagamento', () => {
  const w = costruisci({ segreto: 'cred1' });
  assert.deepEqual(controlla(w).filter((p) => !/99 · Avvisi errori/.test(p)), []);
  const rotto = costruisci({ segreto: 'cred1' });
  rotto.nodes.find((n) => n.name === 'Rimanda al Pannello').credentials = { httpHeaderAuth: { id: 'altra' } };
  assert.ok(controlla(rotto).some((p) => /stesso segreto/.test(p)));
});
