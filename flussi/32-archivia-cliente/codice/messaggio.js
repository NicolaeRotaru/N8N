// 32 · Scrivi a Nicola — il riassunto su Telegram: cosa è stato spento, segnato e spostato (o cosa non si è fatto).
const r = $('Leggi la richiesta').first().json;
const testo = (v) => (v === null || v === undefined ? '' : String(v)).trim();
const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fatto = (n) => $(n).isExecuted;
const righe = [];
const titolo = r.tipo === 'riapri' ? '♻️ <b>Cliente riaperto</b>' : '🗄️ <b>Cliente archiviato</b>';
righe.push(`${r.prova ? '🧪 PROVA (non ho scritto niente) · ' : ''}${titolo}`);
if (!r.ok) {
  righe.push(`Richiesta scartata: ${esc(r.errori.join('; '))}.`);
  return [{ json: { messaggio: righe.join('\n') } }];
}
const t = fatto('Trova il cliente') ? $('Trova il cliente').first().json : null;
if (!t || !t.trovata) {
  righe.push(`Non trovo la riga nella scheda Clienti (id ${esc(r.id || '—')}, chiave ${esc(r.chiave || '—')}, nome ${esc(r.nome || '—')}).`);
  for (const a of (t && t.avvisi) || []) righe.push(`• ${esc(a)}`);
  righe.push('Niente è stato toccato.');
  return [{ json: { messaggio: righe.join('\n') } }];
}
righe.push(`<b>${esc(t.nome)}</b> (${esc(t.chiave)}, riga ${t.riga})`);
if (r.motivo) righe.push(`Motivo: ${esc(r.motivo)}${r.nota ? ` · «${esc(r.nota)}»` : ''}`);
if (t.gia) righe.push(r.tipo === 'riapri' ? 'Non era archiviato: niente da riaprire.' : 'Era già archiviato: niente da rifare.');
for (const c of t.cambi) righe.push(`• ${esc(c)}`);
if (t.calendario.length) { righe.push(`Calendario (${t.calendario.length}):`); for (const c of t.calendario) righe.push(`• ${esc(c)}`); }
else if (!t.gia) righe.push('Calendario: nessun contenuto da cambiare.');
const scritto = fatto('Scrivi nel foglio') ? $('Scrivi nel foglio').first().json : null;
if (scritto && scritto.statusCode && scritto.statusCode !== 200) righe.push(`⚠️ Il foglio NON è stato scritto (errore ${scritto.statusCode}).`);
const d = fatto('Decidi lo spostamento') ? $('Decidi lo spostamento').first().json : null;
if (d) {
  const spostata = fatto('Sposta la cartella') ? $('Sposta la cartella').first().json : null;
  if (d.sposta && spostata && spostata.statusCode && spostata.statusCode !== 200) righe.push(`⚠️ Drive: la cartella NON si è spostata (errore ${spostata.statusCode}).`);
  else righe.push(`Drive: ${esc(d.nota)}${d.sposta && !spostata && !r.prova ? ' (non fatto)' : ''}.`);
}
for (const a of t.avvisi) righe.push(`ℹ️ ${esc(a)}`);
return [{ json: { messaggio: righe.join('\n').slice(0, 4000) } }];
