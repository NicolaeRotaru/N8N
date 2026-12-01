// 32 · Trova il cliente — legge la scheda Clienti e il Calendario (risposte dell'API di Google Sheets) e prepara
// le scritture: una sola richiesta «values:batchUpdate» con le celle da cambiare. Mai una riga cancellata.
//   · si cerca la riga per id MyCity (colonna id_mycity), poi per chiave (colonna cliente), poi per nome del
//     locale se è uno solo;
//   · archivia: attivo = no, risposte_automatiche = no, stato = archiviato, archiviato_il; quello che c'era
//     prima va in prima_dell_archivio, perché «riapri» lo rimetta. L'id MyCity si scrive se manca;
//   · le colonne nuove (id_mycity, stato, archiviato_il, riaperto_il, prima_dell_archivio) si aggiungono IN
//     FONDO alla riga 1: nessuna colonna si sposta o si rinomina;
//   · Calendario: i contenuti di questo cliente non ancora usciti passano a «archiviato», e la nota ricorda
//     lo stato di prima («[archivio: era approvato]»); riaprendo tornano com'erano.
const r = $('Leggi la richiesta').first().json;
const testo = (v) => (v === null || v === undefined ? '' : String(v)).trim();
const norm = (s) => testo(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const lettera = (n) => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const leggi = (j) => {
  if (!j || j.error || !Array.isArray(j.values)) return { ok: false, intestazioni: [], righe: [] };
  const intestazioni = (j.values[0] || []).map((x) => testo(x));
  const righe = j.values.slice(1).map((v, i) => {
    const o = { row_number: i + 2 };
    intestazioni.forEach((h, k) => { if (h) o[h] = v[k] === undefined ? '' : v[k]; });
    return o;
  });
  return { ok: true, intestazioni, righe };
};
const ora = new Date();
const quando = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
  .format(ora).replace('T', ' ');

const clienti = leggi($('Leggi Clienti').first().json);
const esito = { trovata: false, gia: false, avvisi: [], cambi: [], calendario: [], corpo: null, chiave: r.chiave, nome: r.nome, riga: 0, cartella_id: '' };
if (!clienti.ok) { esito.avvisi.push('la scheda Clienti non si legge'); return [{ json: esito }]; }

let riga = null;
if (r.id && clienti.intestazioni.includes('id_mycity')) riga = clienti.righe.find((x) => testo(x.id_mycity).toLowerCase() === r.id) || null;
if (!riga && r.chiave) riga = clienti.righe.find((x) => testo(x.cliente).toLowerCase() === r.chiave) || null;
if (!riga && r.nome) {
  const stessi = clienti.righe.filter((x) => norm(x.nome_locale) && norm(x.nome_locale) === norm(r.nome));
  if (stessi.length === 1) riga = stessi[0];
  else if (stessi.length > 1) esito.avvisi.push(`${stessi.length} righe col nome «${r.nome}»: non scelgo io, serve la chiave`);
}
if (!riga) return [{ json: esito }];

esito.trovata = true;
esito.riga = riga.row_number;
esito.chiave = testo(riga.cliente);
esito.nome = testo(riga.nome_locale) || r.nome;
const m = testo(riga.cartella_drive).match(/\/folders\/([A-Za-z0-9_-]{10,})/);
esito.cartella_id = m ? m[1] : '';

// Le colonne che servono, aggiunte in fondo se mancano.
const intestazioni = [...clienti.intestazioni];
const data = [];
const colonna = (nome) => {
  let i = intestazioni.indexOf(nome);
  if (i < 0) {
    intestazioni.push(nome);
    i = intestazioni.length - 1;
    data.push({ range: `Clienti!${lettera(i + 1)}1`, values: [[nome]] });
    esito.avvisi.push(`colonna nuova in fondo alla scheda Clienti: ${nome}`);
  }
  return i;
};
const scrivi = (nome, valore) => {
  const prima = testo(riga[nome]);
  if (prima === testo(valore)) return;
  const i = colonna(nome);
  data.push({ range: `Clienti!${lettera(i + 1)}${riga.row_number}`, values: [[valore]] });
  esito.cambi.push(`${nome}: «${prima}» → «${valore}»`);
};

const archiviata = testo(riga.stato).toLowerCase() === 'archiviato';
if (r.tipo === 'archivia') {
  if (archiviata) esito.gia = true;
  else {
    scrivi('prima_dell_archivio', JSON.stringify({ attivo: testo(riga.attivo), risposte_automatiche: testo(riga.risposte_automatiche) }));
    scrivi('attivo', 'no');
    scrivi('risposte_automatiche', 'no');
    scrivi('stato', 'archiviato');
    scrivi('archiviato_il', quando);
  }
  if (r.id && !testo(riga.id_mycity)) scrivi('id_mycity', r.id);
} else {
  if (!archiviata) esito.gia = true;
  else {
    let prima = {};
    try { prima = JSON.parse(testo(riga.prima_dell_archivio) || '{}') || {}; } catch { prima = {}; }
    scrivi('attivo', testo(prima.attivo) || 'no');
    scrivi('risposte_automatiche', testo(prima.risposte_automatiche) || 'no');
    scrivi('stato', 'riaperto');
    scrivi('riaperto_il', quando);
    scrivi('prima_dell_archivio', '');
  }
}

// Il Calendario: i contenuti non ancora usciti.
const USCITI = ['pubblicato', 'in_pubblicazione', 'annullato', 'archiviato'];
const SEGNO = /\s*\[archivio: era ([a-z_]+)\]\s*$/;
const cal = leggi($('Leggi Calendario').first().json);
if (!cal.ok) esito.avvisi.push('il Calendario non si legge: i contenuti non sono stati toccati');
else if (!esito.gia) {
  const iStato = cal.intestazioni.indexOf('stato');
  const iNote = cal.intestazioni.indexOf('note');
  if (iStato < 0 || iNote < 0) esito.avvisi.push('nel Calendario mancano le colonne stato o note: i contenuti non sono stati toccati');
  else {
    for (const c of cal.righe.filter((x) => testo(x.cliente).toLowerCase() === esito.chiave.toLowerCase())) {
      const stato = testo(c.stato).toLowerCase();
      const note = testo(c.note);
      let nuovo = null;
      let nota = note;
      if (r.tipo === 'archivia' && stato && !USCITI.includes(stato)) { nuovo = 'archiviato'; nota = `${note} [archivio: era ${stato}]`.trim(); }
      if (r.tipo === 'riapri' && stato === 'archiviato' && SEGNO.test(note)) { nuovo = note.match(SEGNO)[1]; nota = note.replace(SEGNO, ''); }
      if (!nuovo) continue;
      data.push({ range: `Calendario!${lettera(iStato + 1)}${c.row_number}`, values: [[nuovo]] });
      data.push({ range: `Calendario!${lettera(iNote + 1)}${c.row_number}`, values: [[nota]] });
      esito.calendario.push(`riga ${c.row_number} (${testo(c.tipo) || 'contenuto'} del ${testo(c.data_ora) || '?'}): ${stato} → ${nuovo}`);
    }
  }
}
if (data.length) esito.corpo = { valueInputOption: 'RAW', data };
// 29/11 (prova vera) — Google non scrive oltre la griglia della scheda: la scheda Clienti aveva 32 colonne, e la
// 33ª era rifiutata («exceeds grid limits»). Le colonne nuove si aggiungono prima alla griglia (appendDimension):
// è un allargamento, non tocca niente di quello che c'è.
const schede = (($('Leggi le schede').isExecuted && $('Leggi le schede').first().json) || {}).sheets || [];
const scheda = schede.map((x) => x && x.properties).find((p) => p && p.title === 'Clienti');
const servono = intestazioni.length - Number(scheda && scheda.gridProperties && scheda.gridProperties.columnCount || 0);
esito.allarga = null;
if (esito.corpo && intestazioni.length > clienti.intestazioni.length) {
  if (!scheda) { esito.corpo = null; esito.avvisi.push('non so quante colonne ha la scheda Clienti: per sicurezza non scrivo'); }
  else if (servono > 0) esito.allarga = { requests: [{ appendDimension: { sheetId: scheda.sheetId, dimension: 'COLUMNS', length: servono } }] };
}
return [{ json: esito }];
