// 28c · Prepara la chiamata — il corpo per la porta della sveglia del Pannello (POST /api/ufficio/sveglia).
//
// Chi svegliare lo decide il Pannello, in un posto solo (ad-mycity, pannello/src/lib/ufficio/sveglia.ts). Qui si dice
// solo se è una prova e, se il Config lo chiede, quali senior guardare.
//   MODALITA  solo «vero» (anche « Vero ») sveglia davvero. Vuota, «prova» o storta resta una prova: il Pannello
//             risponde chi sveglierebbe e non scrive niente.
//   SENIOR    vuoto = il gruppo di prova del Pannello, e allora nel corpo non si mette niente. «tutti» = tutti i senior.
//             Altrimenti nomi separati da virgola («operations, finanza»). Un nome che il Pannello non conosce lo fa
//             rispondere 400: l'errore arriva al 99 col motivo, invece di svegliare qualcun altro di nascosto.
//             Anche «tutti, finanza» va come elenco di nomi e prende il 400: «tutti» vale solo da solo.
const cfg = $('Config').first().json;
const prova = String(cfg.MODALITA || '').trim().toLowerCase() !== 'vero';
const scritto = String(cfg.SENIOR ?? '').trim();
const corpo = { prova };
if (scritto.toLowerCase() === 'tutti') {
  corpo.senior = 'tutti';
} else {
  const nomi = [...new Set(scritto.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))];
  if (nomi.length) corpo.senior = nomi;
}
return [{ json: { corpo } }];
