// 16 · Fila per il sito — tutta la fila del lunedì, con le posizioni, alla mappa dei clienti da visitare del sito
// (pagina www.mycity-marketplace.com/agente/clienti; porta POST /api/agenzia/clienti-da-visitare; migrazione 999i del
// sito). Da qui partono solo i dati delle attività: prenotazioni e stati li scrive il sito, e non si toccano mai.
// Il corpo è { giro, attivita }: le attività che in questo giro non ci sono, il sito le spegne (non le cancella).
//  · le attività di «tutte»: le prime della settimana (oggi 30) con la settimana del messaggio e il dossier, lo stesso
//    testo di «Righe per la tabella»; le altre senza settimana e senza dossier (il sito tiene quello di prima);
//  · più le già proposte, con la loro settimana e lo stato scritto nella tabella n8n (stato_tabella): vale solo per
//    un'attività che il sito non ha ancora. E col dossier già scritto nella tabella (29/11, Nicola: «hai già fatto
//    l'analisi, come mai non l'hai inserita?»): senza, le attività già analizzate arriverebbero sulla mappa vuote.
// Solo in modalità vero e con la mappa letta. In prova, o se la mappa (o la tabella) non ha risposto, al sito non
// parte niente: una fila vuota spegnerebbe la mappa, e il sito comunque la rifiuta.
const cfg = $('Config').first().json;
const f = $('Metti in fila').first().json;
const m = $('Componi i messaggi').first().json;
const VERO = String(cfg.MODALITA || '').trim().toLowerCase() === 'vero';
if (!VERO || !f.letta) return [];
// Il dossier si prende da «Righe per la tabella»: così è lo stesso testo, scritto in un posto solo. Gira prima di questo
// nodo perché sta più in alto nel disegno (n8n fa i rami di un'uscita dall'alto in basso). Se non c'è, il dossier
// resta vuoto e il sito tiene quello di prima.
const dossier = new Map();
try {
  if ($('Righe per la tabella').isExecuted) for (const r of $('Righe per la tabella').all()) if (r.json && r.json.osm) dossier.set(String(r.json.osm), String(r.json.dossier || ''));
} catch { /* senza dossier si manda lo stesso la fila: posizioni e stati contano di più */ }
const prime = new Set((f.fila || []).map((a) => String(a.osm)));
// Solo i campi che il sito legge (lib/agenti/clienti.ts del sito, pulisciFila): il resto resterebbe per strada.
const campi = (a) => ({ osm: a.osm, nome: a.nome, tipo: a.tipo, segmento: a.segmento, indirizzo: a.indirizzo, telefono: a.telefono, sito: a.sito,
  perche: a.perche, offerta: a.offerta, lat: a.lat, lon: a.lon, distanza_m: a.distanza_m, punteggio: a.punteggio, mappa: a.mappa });
const attivita = [
  ...(f.tutte || []).map((a) => (prime.has(String(a.osm))
    ? { ...campi(a), settimana: m.settimana, dossier: dossier.get(String(a.osm)) || '' }
    : { ...campi(a), settimana: null, dossier: '' })),
  ...(f.gia_proposte || []).map((a) => ({ ...campi(a), settimana: a.settimana || null, dossier: String(a.dossier || ''), stato_tabella: String(a.stato ?? '') })),
];
if (!attivita.length) return [];
return [{ json: { corpo: { giro: new Date().toISOString(), attivita }, quante: attivita.length } }];
