# flussi/ — i flussi n8n che si costruiscono da programma

I flussi n8n nati dal 24/11/2026 su richiesta di Nicola. Non si correggono a mano nell'editor di n8n:
si cambia il programma qui e lo si rilancia, così quello che gira su n8n e quello che sta nel
repository restano uguali.

> Questo repository è **pubblico**. Qui non entrano gli ID del foglio Clienti, della cartella Drive,
> della chat Telegram, né chiavi o segreti: i programmi li prendono da n8n quando caricano il flusso.

## 16 · Attività da visitare — la macchina che trova i clienti

**A cosa serve.** Trova le attività da visitare e le mette in fila, così chi va nei negozi sa ogni lunedì
dove andare. Chiude il buco prima della scheda per l'agente (14) e del preventivo (20): la regola c'era
(ad-mycity, registro dei fatti, `negozi.ingresso`) ma nessuno la eseguiva. Nata il 27/11/2026 su richiesta di Nicola.

**Come lavora.** Ogni lunedì alle 7:10:
1. chiede alla mappa libera (OpenStreetMap, servizio Overpass: gratis, licenza ODbL) tutte le attività entro
   5 km da Pane Quotidiano: negozi, bar e ristoranti, farmacie, artigiani;
2. toglie le catene (marchio sulla mappa o nome noto), i supermercati e l'ingrosso, tabacchi, scommesse, usato e
   compro oro (anche se la mappa lo segna gioielleria), finanziarie, armi, caccia ed erotico, i chiusi, i doppioni, i negozi
   già su MyCity (sola lettura sul database; non contano demo, negozi di prova «PROVA - …» e rifiutati) e
   le attività già proposte (la tabella «Attività da visitare», più quelle che sulla mappa del sito sono proposte,
   prese da un agente o con uno stato). Dal 1/12/2026 (Nicola: MyCity è gratis, si inseriscono tutte le attività)
   entrano anche elettronica, telefonia, officine e ricambi, agenzie di viaggio e chioschi, e tornano forni e
   panetterie: dal 28/11 erano fuori come concorrenti di Pane Quotidiano;
3. dà un punteggio, la priorità di chi vende subito su MyCity: il fresco parte da 100, regali 70, cura della persona
   60, bar e ristoranti 45, pescheria e artigiani 35, altri 25. Poi 2 punti per ogni altra attività entro 150 m (al
   massimo 20: un agente ne inserisce di più in un giro), 5 a chi ha il telefono, 3 a chi ha gli orari. Dal 1/12 non
   contano più la distanza da Pane Quotidiano né il non avere sito o social (restano scritti nel «perché»);
4. sulle prime 30 chiede il dossier all'AD (90 · Chiedi all'AD), a giri di 10 uno dopo l'altro (tre nodi in fila: il 90 aspetta la routine, e chiamate in parallelo perdono le risposte): chi è, cosa vende, cosa ci
   guadagna lui, come convincerlo, cosa proporgli. Con 30 in una sola richiesta l'AD non cercava sul web e i
   dossier tornavano vuoti (28/11/2026). Un giro fallito lascia senza dossier solo le sue 10, e il messaggio lo dice;
5. manda la lista a Nicola su Telegram e scrive una riga per attività nella tabella, con stato `da_visitare`;
6. manda tutta la fila, con le posizioni, alla mappa dei clienti del sito (sotto).

**La mappa del sito (dal 29/11/2026).** Lo stato vive sul sito, pagina `www.mycity-marketplace.com/agente/clienti`
(migrazione `999i` e porta `/api/agenzia/clienti-da-visitare` del repo del sito; contratto in
`docs/agenti/mappa-clienti.md` di quel repo). Il lunedì il nodo «Leggi gli stati dal sito» (GET) rilegge chi è
proposto, preso da un agente o visitato, e il conto del messaggio viene da lì. Alla fine «Fila per il sito» e «Manda
la fila al sito» (POST) mandano tutta la fila (il dossier solo sulle prime 30) più le già proposte, con la loro
settimana e lo stato scritto nella tabella: entra nel sito solo la prima volta. Prenotazioni e stati non partono mai
da qui. La credenziale è una Header Auth `MyCity · clienti da visitare`, intestazione `x-mycity-segreto`, con lo
stesso valore di `N8N_CLIENTI_DA_VISITARE_SEGRETO` su Vercel. **Se il sito non risponde** il flusso usa la tabella
come prima e il messaggio lo scrive in corsivo: Telegram e la tabella non dipendono dal sito.

Dopo la visita lo stato si segna sulla mappa del sito: `visitata`, `si`, `no` o `iscritta`. La tabella resta
l'archivio delle settimane: lo stato scritto lì conta solo la prima volta che un'attività arriva al sito. Un'attività
che non si visita più (per esempio un forno) ha lo stato `esclusa`: non conta fra le visitate. Il lunedì dopo il
messaggio porta il conto: proposte, prese, visitate, sì, iscritte, escluse. **Non si cancella niente.**

**Mai.** Il flusso non scrive alle attività: nessun WhatsApp, email o SMS. Il primo contatto lo fa una persona,
di persona o al telefono (art. 130 del Codice privacy; regole di WhatsApp; CONTESTO_BUSINESS §4.8). Il controllo
`controlla()` boccia il flusso se ci compare un canale verso fuori o una cancellazione nella tabella.

**Le scorciatoie evitate.** Mappa che non risponde = «non letta», mai «zero attività»; ogni elemento della mappa
finisce in un conto (anche chi non ha nome); il tetto dei 64 KB della routine si misura in byte.

**Nel Config** (si cambia ricostruendo): l'indirizzo del sito (`SITO_URL`), centro e raggio, quante a settimana (di serie 30, il massimo: Nicola, 28/11/2026),
quante per giro dell'AD (`DOSSIER_PER_GIRO`, di serie 10), se togliere i forni (`ESCLUDI_FORNI`, di serie `false` dal 1/12/2026; `true` li toglie di nuovo),
l'indirizzo di Overpass e il listino che l'AD usa nel dossier (copiato dal registro dei fatti di ad-mycity:
`sdg.abbonamenti`, `sdg.pagamento`, `pricing.commissione`).

```bash
N8N_API_KEY=… node flussi/16-attivita-da-visitare/costruisci.mjs --manda --segreto-sito <id>          # spento, in prova
N8N_API_KEY=… node flussi/16-attivita-da-visitare/costruisci.mjs --manda --vero --segreto-sito <id>   # manda e scrive
```

`--segreto-sito` è l'id della credenziale «MyCity · clienti da visitare» su n8n. Basta la prima volta: dopo si
riprende dal 16 già caricato. Senza credenziale `--manda` si ferma.

La tabella si chiama «Attività da visitare» (id nel programma). Le prove: `test/16-attivita-da-visitare.test.mjs`.

## 26 · Nuovo cliente da MyCity (prima si chiamava 16)

**A cosa serve.** Quando un'attività si iscrive su MyCity (la pagina «Vendi su MyCity»), entra da sola
nella scheda Clienti dell'agenzia, con lo stesso lavoro del **modulo 12**: Claude cerca le fonti
pubbliche, prepara la scheda, la riga si scrive con **attivo = no**, e a Nicola arriva l'anteprima su
Telegram.

**Come funziona.** `16-nuovo-cliente-da-mycity/genera.mjs` scarica da n8n il modulo 12 vero e ne fa una
copia dove:

- al posto del modulo da compilare c'è un indirizzo (webhook) che il sito chiama col segreto
  `x-mycity-segreto`;
- le pagine 1-3 si compilano coi valori che il 12 stesso ha proposto;
- la pagina 4 conferma da sola, **tranne** sul possibile doppione: lì non scrive e avvisa;
- se la ricerca di Claude si ferma, non scrive una scheda vuota: avvisa;
- la stessa attività una volta sola in 7 giorni, al massimo 10 attività al giorno (il credito di Claude);
- **la ricerca la fa l'AD col piano Max** («Chiedi all'AD»), come nel 12: nessuna API di IA a pagamento
  (Nicola, 24/11). Se nel 12 tornasse un nodo verso l'API di Claude, il generatore spegne la ricerca
  (`RICERCA_CON_CLAUDE = no`): senza ricerca la riga non si scrive e arriva l'avviso su Telegram;
- i due nodi con cui il 12 iscrive un cliente nuovo in MyCity («Prepara l'iscrizione in MyCity» e
  «Iscrivi in MyCity», che chiamano il flusso 20) restano fuori: chi arriva al 16 su MyCity c'è già.

Tutto il resto è il codice del 12, copiato com'è. **Quando cambi il modulo 12, rilancia il generatore.**
Se nel 12 manca la voce `RICERCA_CON_CLAUDE`, il generatore si ferma invece di produrre un 16 che paga Claude.

**Ultimo passo: le bozze dei 3 abbonamenti.** Comunque sia andata la scheda Clienti (scritta, doppione,
ricerca fermata, prova), il 16 chiama il flusso **19 · Bozze dei 3 abbonamenti** e gli passa la lettura
del web che il 12 ha appena fatto: è la parte su misura delle proposte. Non lo aspetta: se le bozze si
guastano, la scheda resta com'è. Il generatore trova il 19 per nome su n8n (o con `--bozze <id>`). n8n
vuole il 19 acceso prima di accettare il 16 che lo chiama. Con `--sito`, dallo stesso passo la scheda va
anche al sito.

**L'analisi subito, la scheda e la pagella dopo l'abbonamento** (Nicola, 25/11/2026). Il 16 **non chiama
più il 18**: la pagella parte dal sito al primo abbonamento pagato. La scheda che il 16 manda al sito resta
lì chiusa: finché l'attività non paga, il sito ne usa solo l'analisi (per il preventivo su misura e la
pagina «Analisi del business»). Le attività create dal modulo 12 (flusso 20) arrivano al 16 dal sito
stesso, come quelle che si iscrivono da sole: la ricerca si rifà una volta (col piano Max), e il 16 trova
il doppione nel foglio Clienti e non riscrive la riga.

**Il sito e i social di oggi** (Nicola, 25/11/2026 sera: sito e social nel preventivo solo dove valgono di
più di quello che l'attività ha già). Nella stessa domanda dell'analisi del business, l'AD giudica anche il
sito che l'attività ha già (livello semplice/medio/pregio, aspetto, pagine, funzioni, e cosa daremmo di più
nel Premium) e Instagram, Facebook, TikTok e la scheda Google Maps (livello debole/attivo/forte, post al mese, video sì/no, cura,
risposte alle recensioni, cosa daremmo di più). Ogni giudizio ha la sua fonte https; dove un dato manca si
dice. Il giudizio sul sito va nella scheda (`analisi.giudizio_sito`); quello sui social va al sito con
`POST /api/agenzia/analisi-canali` (stessa credenziale della scheda), mai in prova. La rete della routine
dell'AD non apre il sito del locale: le sue pagine, già scaricate da n8n nella ricerca («Leggi la ricerca»),
arrivano all'AD fra i dati (`pagine_del_sito`, al massimo 6), e dopo di loro le altre pagine scaricate
(`altre_pagine`: portali, elenchi, giornali, al massimo 4), in tutto al massimo 22.000 byte.

```bash
N8N_API_KEY=… node flussi/16-nuovo-cliente-da-mycity/genera.mjs --credenziale <id credenziale del segreto> --vero \
  --sito https://www.mycity-marketplace.com --credenziale-sito <id «MyCity - Segreto scheda cliente»> --manda
```

Senza `--vero` il 16 resta in «prova»: cerca (e costa) ma non scrive. Senza `--manda` controlla soltanto.

**Dal lato del sito** (repository `mycity`): le variabili `N8N_NUOVO_CLIENTE_WEBHOOK_URL`
(`https://n8n-shdy.sliplane.app/webhook/mycity-nuovo-cliente`) e `N8N_NUOVO_CLIENTE_SEGRETO` (lo stesso
valore della credenziale «MyCity - Segreto nuovo cliente» in n8n). Senza tutte e due il sito non manda niente.

**Il rapporto dell'imprenditore** (26/11/2026, firma di Nicola; contratto col sito in
`16-nuovo-cliente-da-mycity/CONTRATTO-RAPPORTO.md`, versione 1.2). Fra la ricerca e la domanda all'AD, il 26 raccoglie i
**fatti** (`fatti.mjs` e `codice/fatti-*.js`): numeri con fonte e data, un dato che manca è `null` col motivo.
- **Gratis, accese:** OpenStreetMap (Nominatim per l'indirizzo, se il sito non manda `lat`/`lon`; Overpass per concorrenti
  e servizi entro `RAGGIO_VICINI_M` = 400 m; una richiesta al secondo, nome di programma `rapporto-attivita/1.0`), MET Norway
  (meteo 7 giorni, CC BY 4.0, mai Open-Meteo), le pagine di eventi e bandi del radar (`24-radar-web/codice/fonti.json`), i
  controlli del sito sulle pagine già scaricate (https, viewport, titolo, descrizione, dati strutturati), e i siti dei 3-5
  concorrenti più vicini, solo se OpenStreetMap li indica, col controllo del lettore di pagine (mai Meta, mappe, portali).
- **A pagamento, spente:** Google Places (solo `place_id`, parere legale), TripAdvisor (solo `location_id`, spento finché
  non c'è un sì scritto), DataForSEO (recensioni, volumi a Piacenza, posizione), Instagram Business Discovery (lei e i
  concorrenti; serve l'account professionale di MyCity). **Tre freni, ne basta uno:** `FONTE_…` = `no` nel Config;
  `CREDENZIALE_…` = `finta` (e il nodo HTTP spento) finché Nicola non dà al generatore l'id della credenziale con la chiave
  vera; `TETTO_…_GIORNO`. Lo stesso controllo sta nel nodo IF davanti a ogni chiamata, e `controlla()` lo verifica.
- **L'AD** riceve i fatti ridotti (i testi delle recensioni solo a lui, mai al sito) e scrive anche `reputazione_temi`,
  `confronto_concorrenti`, `idee_dal_confronto`, `occasioni`, `soldi_pubblici`, `piano_30_giorni`; n8n le ricontrolla sui
  fatti. Il lavoro resta sotto i 64 KB (le pagine si accorciano finché ci sta). I fatti vanno al sito in `analisi.fatti`.

```bash
N8N_API_KEY=… node flussi/16-nuovo-cliente-da-mycity/genera.mjs … --crea-credenziali          # una volta: 4 credenziali finte
N8N_API_KEY=… node flussi/16-nuovo-cliente-da-mycity/genera.mjs … --credenziale-dataforseo <id> --fonti-accese dataforseo
```

## 18 · Analisi di un'attività

**A cosa serve.** La stessa analisi del 17, fatta su una sola attività di MyCity: a che punto è per
arrivare al primo incasso. Legge in sola lettura, e senza dati personali del titolare, la scheda
dell'attività, i suoi prodotti, i suoi ordini, le sue recensioni e quanti prodotti hanno in media gli
altri negozi. Calcola approvazione, pagamenti con carta, vetrina (logo, foto, descrizione, orari,
indirizzo, sito, social), prodotti senza foto o senza prezzo, ordini, incassi, clienti tornati, coi
segnali del giro (payout fermo, ordini fermi, negozio fermo da 14 giorni, recensioni basse) e quelli
dell'avvio (da approvare, nessun prodotto, vetrina incompleta, niente carta). Claude scrive il punto
adesso, le prossime mosse e le domande per il titolare, dentro i paletti di MyCity. Tutto va a Nicola
su Telegram.

**Chi lo fa partire.** Dal 25/11/2026 il **sito**, al primo abbonamento pagato (Nicola: la pagella arriva
solo dopo l'abbonamento). Sul sito servono la variabile `N8N_PAGELLA_WEBHOOK_URL` =
`https://n8n-shdy.sliplane.app/webhook/mycity-analisi-attivita` e `N8N_NUOVO_CLIENTE_SEGRETO` (c'è già).
Non più il 16, e il 18 non chiama più il 19. Oppure a mano, col webhook protetto dallo stesso segreto del 16:

```bash
curl -X POST https://n8n-shdy.sliplane.app/webhook/mycity-analisi-attivita -H "x-mycity-segreto: <segreto>" -H "content-type: application/json" -d '{"id":"<id MyCity dell attività>"}'
```

```bash
N8N_API_KEY=… node flussi/18-analisi-attivita/costruisci.mjs --manda --marketplace <id credenziale Supabase> --segreto <id credenziale del segreto>
```

## 19 · Bozze dei 3 abbonamenti

**A cosa serve.** Per un'attività nuova di MyCity prepara le tre proposte di abbonamento — Base, Business
e Premium — pronte da copiare su WhatsApp. Le scrive il codice, non un'IA: i testi di ogni fascia sono
quelli del listino del sito (`mycity/lib/agenzia/preventivo.ts`, `FASCE`), e dentro ci mette i dati veri
della vetrina: quanti prodotti sono senza foto, quante foto del locale ha la copertina, se c'è un video,
se ha un sito, quali social e se la scheda Google li ha indicati. Se arriva la ricerca sul web del modulo
12, aggiunge un punto di forza in apertura e due idee per i post, e lo dice nei controlli. Segna la fascia
consigliata con la stessa regola del sito (150 prodotti o più → Premium; foto, video o sito da fare →
Business; altrimenti Base). I canoni li legge da `site_settings.agenzia.abbonamenti`, con le regole del sito.

**Dove vanno.** A Nicola su Telegram, in quattro messaggi: il riepilogo (cosa ho letto, da chiedere al
titolare, cosa controllare prima di mandare) e una bozza per abbonamento. **Al titolare non parte niente**:
il programma `controlla()` ferma ogni nodo che scriva a qualcuno che non sia la chat di Nicola nel Config.

**Chi lo fa partire.** Il 16, come ultimo passo, senza aspettarlo. Quindi la catena è: iscrizione su MyCity
→ 16 (scheda Clienti e ricerca) → 19 (bozze). Il 18 (pagella) parte a parte, dal sito, al primo abbonamento
pagato (25/11/2026). Oppure a mano, col webhook protetto dallo stesso segreto del 16:

```bash
curl -X POST https://n8n-shdy.sliplane.app/webhook/mycity-bozze-abbonamenti -H "x-mycity-segreto: <segreto>" -H "content-type: application/json" -d '{"id":"<id MyCity dell attività>"}'
```

**Il listino resta uguale al sito.** La prova `il listino copiato nel 19 è parola per parola quello del sito`
legge `../mycity/lib/agenzia/preventivo.ts` (o `MYCITY_REPO`) e diventa rossa se lì cambia un testo, un
canone di listino o uno scontrino di partenza. Senza il sito accanto la prova si salta e lo dice.

```bash
N8N_API_KEY=… node flussi/19-bozze-abbonamenti/costruisci.mjs --manda --marketplace <id credenziale Supabase> --segreto <id credenziale del segreto>
```

Dopo il 19, il 16 si rigenera con `--manda` (trova il 19 per nome) o con `--bozze <id del 19>`. Il 18 non
chiama più il 19: il suo controllo si ferma se qualcuno ci rimette la chiamata.

**Senza la chiave dell'API, col collegamento MCP a n8n.** `--sdk <file>` scrive lo stesso flusso in codice
SDK (`flussi/in-sdk.mjs`), che gli strumenti `validate_workflow` e `create_workflow_from_code` accettano;
con `--telegram <id> --chat <id>` le credenziali e la chat si passano a mano. Il file con la chat non va
nel repository.

## 97 · Scrivi nell'argomento dell'attività

**A cosa serve.** Nicola, 25/11/2026: i messaggi divisi per argomento su Telegram, «un solo posto per attività».
I gruppi sono tre, con dentro solo Nicola e il bot: **Attività** (con gli argomenti accesi, uno per negozio),
**Marketplace** (il giro del mattino) e **Tecnica** (scarti ed errori).

**Come funziona.** Chi ha messaggi su un negozio chiama il 97 con una voce per messaggio `{ id, nome, messaggio }`.
Il 97 cerca l'argomento nella tabella dati «Argomenti delle attività» (id MyCity + gruppo); se non c'è lo fa aprire
all'officina (`POST /telegram/argomento`, la chiave del bot sta lì) e lo segna; poi manda i messaggi
nell'argomento. Lo chiamano le bozze dei 3 abbonamenti (all'iscrizione, dal 16) e l'analisi di un'attività (dopo
il primo abbonamento pagato, dal sito; lo aspetta). Dal 25/11/2026 i due non partono più insieme: l'argomento di
un negozio nuovo lo apre il primo che scrive, una volta sola.

**Finché un gruppo non c'è non cambia niente.** Nei Config: `CHAT_ATTIVITA` (97), `CHAT_MARKETPLACE` (analisi
del marketplace), `CHAT_TECNICA` (analisi e bozze, per gli scarti). Vuoti = chat privata, come prima. Se l'officina
non apre l'argomento, i messaggi vanno nello spazio generale del gruppo col nome del negozio in testa e il perché.

```bash
N8N_API_KEY=… node flussi/97-argomento-attivita/costruisci.mjs --manda --officina <id credenziale «Officina - Chiave»> --tabella <id tabella>
```

Dopo il 97, l'analisi e le bozze si ricostruiscono con `--argomento <id del 97>` (con `--manda` lo trovano per nome).
Senza `--argomento` restano come prima, col Telegram diretto.

**Nomi su n8n.** Il 97 è nel gruppo «9x sistema» (il 20 era già preso). I programmi lo trovano con
`nomi.mjs` (`NOMI.argomentoAttivita`), come gli altri flussi.

## 17 · Analisi del marketplace

**A cosa serve.** È il giro dell'AD sui numeri di MyCity (`ad-mycity/cervello/giro.md`, passo 1, con le
sentinelle di `sentinella-dati.mjs`), senza la radiografia. Ogni mattina alle 8:10:

1. legge il database di MyCity **solo in lettura** (ordini, profili senza dati personali, prodotti,
   carrelli, recensioni, quanti lead) e guarda se il sito risponde;
2. calcola i numeri chiave e le sentinelle, con le soglie dell'AD;
3. li confronta col giro prima;
4. chiede a Claude il commento: il punto adesso, cosa propone, opportunità, rischi;
5. manda il briefing a Nicola su Telegram;
6. se acceso nel Config (`SALVA_NEL_PANNELLO = si` e `MEMORIA_URL`), salva il riassunto nella tabella
   `briefings` della memoria dell'AD, la card in alto del Pannello.

Le regole: **i numeri li fa il codice, mai Claude**; una tabella che non si legge è «non misurato», mai
zero; se il database restituisce meno righe di quelle che ha, il messaggio lo dice.

```bash
N8N_API_KEY=… node flussi/17-analisi-marketplace/costruisci.mjs --manda --marketplace <id credenziale Supabase>
```

**Per accenderlo:** in n8n apri la credenziale «Supabase MyCity - Marketplace (lettura)», incolla la
chiave del database di MyCity (la stessa che l'AD usa come `MARKETPLACE_SUPABASE_KEY`), poi accendi il flusso.

## 28 · Compito dall'Ufficio — i compiti del Pannello li fa l'AD sul piano Max

**A cosa serve.** Nicola dà un compito a un senior dall'ufficio del Pannello (ad-mycity, pagina `/ufficio`). Il server
dell'AD è spento per sempre dal 24/11, quindi la coda dei lavori non la prende nessuno: il compito passa da qui e lo fa
la routine «Chiedi all'AD» sul piano Max. Nato l'8/12/2026 su richiesta di Nicola («quella che mi consigli»).

**Come lavora.** Il Pannello scrive la riga nella coda e manda `{ lavoro_id, chi, esperto, squadra, compito, ritorno }`
al webhook `mycity-compito-ufficio`, col segreto in `x-mycity-segreto`. Il flusso controlla la forma (l'id, il testo che
comincia con `[ufficio]`, al massimo 48 KB, il ritorno che deve essere `https://…/api/ufficio/compito/esito`), risponde
subito «preso» (202), chiama «90 · Chiedi all'AD» e aspetta fino a 15 minuti, poi rimanda al Pannello
`{ lavoro_id, ok, risultato, avvisi, errore }` con lo stesso segreto. La riga nel Pannello diventa «fatto» o «errore».

**Per accenderlo.**
1. Un segreto lungo (almeno 24 caratteri), per esempio `openssl rand -hex 32`.
2. Su Vercel, progetto ad-mycity: `N8N_COMPITI_SEGRETO` = quel segreto. `N8N_COMPITI_URL` serve solo se l'indirizzo del
   webhook non è `https://n8n-shdy.sliplane.app/webhook/mycity-compito-ufficio`.
3. Su n8n: `node flussi/28-compito-ufficio/costruisci.mjs --manda` (con `N8N_API_KEY`), oppure `--scrivi 28.json` e
   «Import from file». Nella credenziale «MyCity - Segreto compiti dell'Ufficio» (Header Auth) il nome è
   `x-mycity-segreto` e il valore è lo stesso segreto. Poi si accende il flusso.

Senza il segreto su Vercel il Pannello non manda niente e il compito resta in coda come prima. `PANNELLO_URL` nel Config,
se riempito, blocca il ritorno a quell'indirizzo soltanto. Ogni compito conta nel tetto di «Chiedi all'AD» (25 all'ora;
il tetto di 40 al giorno l'ha tolto Nicola l'11/12/2026). Le prove: `test/28-compito-ufficio.test.mjs`.

**La coda del tetto (12/12/2026, Nicola: «fai la coda per i compiti oltre il tetto»).** Prima il compito numero 26
dell'ora tornava subito «errore: tetto di 25 corse in un'ora raggiunto: riprova più tardi», e Nicola doveva rimetterlo
a mano. Ora aspetta il suo turno da solo:
1. «Per l'AD» manda il lavoro con `coda: true`: il 28 sa aspettare.
2. Oltre il tetto «Chiedi all'AD» non risponde con un errore secco ma con `{ tetto: true, turno }`. Il turno è l'ora in
   cui un posto dell'ultima ora si libera per quel compito, dietro a quelli già in fila; si prenota nella memoria del
   flusso (`turni`). Chi arriva dopo si mette dietro, anche se nel frattempo un posto si è liberato.
3. «In coda?» manda al Pannello la nota `{ lavoro_id, in_coda: true, riparte_alle }`. La riga resta «in corso» con la
   nota «In coda per il tetto delle corse…» e l'ora del turno.
4. «Aspetta il suo turno» (nodo Wait) aspetta fino al turno più cinque secondi.
5. «Dillo al Pannello: parte» chiede al Pannello se il compito è ancora aperto. Se Nicola l'ha fermato (200 con
   «ignorato») o la riga non c'è più (409), il flusso finisce lì e la corsa non si spende. Se il Pannello non risponde,
   il compito parte lo stesso.
6. «Per l'AD» rifà la domanda col suo `turno`: «Chiedi all'AD» toglie la prenotazione e fa partire la routine.

Le regole: due turni distano almeno 20 secondi; un turno non ripreso entro 10 minuti libera il posto; nessun compito
resta in fila più di 12 ore (oltre torna in errore col motivo). Gli altri flussi del 90, che non mandano `coda`, ricevono
l'errore di sempre ma rispettano la fila. Il Pannello conta il giro degli orfani dal turno, non dall'ultimo cambio
(ad-mycity, `pannello/src/lib/ufficio/coda-tetto.ts`). Le prove: `test/chiedi-all-ad.test.mjs` e
`test/28-compito-ufficio.test.mjs`, che fa camminare il 28 col codice vero del 90b. Le mutazioni:
`node flussi/test/mutazioni-coda-tetto.mjs <copia del repo>`.

I limiti noti, trovati dal collaudo del 12/12:
- **La memoria del flusso non ha un lucchetto.** n8n la rilegge quando parte e la riscrive intera alla fine: due
  esecuzioni vicine possono non vedersi. Succedeva già prima della coda: 20 partenze più 10 compiti ravvicinati fanno 30
  corse in un'ora, con o senza coda. La coda aggiunge un caso: dopo un riavvio di n8n le attese già scadute ripartono
  tutte insieme. Con 60 compiti in fila e n8n fermo 40 minuti, la simulazione arriva a 37 corse nell'ora peggiore. Oltre
  30 la routine rifiuta, e quei compiti tornano in errore. I 5 posti di scarto fra 25 e 30 coprono i casi piccoli.
- **Se la nota «in coda» non arriva** (Pannello muto per circa 25 secondi), la riga non sa del turno. Con un turno oltre
  un'ora, il giro degli orfani la chiude in errore e Nicola lo vede. Al turno la nota «parte» riceve 409, e la corsa non
  si spende.
- **Un compito fermato mentre è in fila tiene il suo posto** fino a 10 minuti dopo il suo turno: chi è dietro non avanza
  prima.
- **Circa un compito su 60 può finire in fondo alla fila**, se torna con qualche secondo di ritardo sul suo turno.
- **Se il 90b non è pronto quando si ricarica il 28**, il 28 punta al 90 condiviso. Lì la fila dell'Ufficio fa aspettare
  anche gli altri flussi del 90.

**Ricaricarla.** Prima il Pannello (la richiesta di ad-mycity va unita e pubblicata su Vercel), poi il 90b, poi il 28:
un 28 nuovo con un Pannello vecchio manda note che il Pannello rifiuta. Il 90b tiene `MODALITA`, routine e chiave del
flusso vivo; il 28 tiene il webhook e il segreto. La memoria dei flussi (partenze e turni) non si tocca con un ricarico.
```bash
N8N_API_KEY=… node flussi/chiedi-all-ad/costruisci.mjs --ufficio --manda
N8N_API_KEY=… node flussi/28-compito-ufficio/costruisci.mjs --manda
```

Dal 9/12/2026 il 28 riconosce anche i compiti con `fonte: "turno"`: sono quelli del 28b qui sotto. All'AD arriva
la stessa istruzione, solo con la prima riga diversa («è il turno dei senior, non l'ha scritto Nicola a mano»).
Dal 10/12/2026 lo stesso per `fonte: "sveglia"`, i compiti della sveglia dei senior (28c e 21): la prima riga dice
«è una sveglia dei senior, la manda da sola il Pannello quando un segnale vero è scattato».

## 28b · Turno dei senior — i senior cercano lavoro da soli, una volta a settimana

**A cosa serve.** Nicola, 9/12/2026: «costruisci la seconda strada». Il lunedì alle 7:43 (ora di Piacenza) n8n chiede
al Pannello di aprire **un** compito per l'AD: scegliere i 4 senior fermi da più tempo con
`node cervello/turno-senior.mjs`, mandarli a caccia di lavoro in parallelo e rispondere con le righe
«TROVATO: @senior · colore · titolo — motivo». Quelle righe finiscono nella casella «Lavori trovati» dell'ufficio.
I senior **cercano**, non eseguono: un lavoro trovato parte solo se Nicola lo dà dall'ufficio.

**Gli orfani, ogni 15 minuti.** Lo stesso flusso chiede al Pannello di chiudere i compiti dell'ufficio rimasti aperti
da più di un'ora (il compito non è arrivato all'AD, l'AD non ha risposto, o il ritorno è andato perso). Prima restavano
«in corso» per sempre: il 9/12 ce n'era uno fermo dalle 20:07. Il compito chiuso diventa «errore» col motivo, e Nicola
lo può ridare. Si chiama «orfani» e non «battito»: nella pagina dell'ufficio il battito è già il segno di vita della
macchina. Un compito vero può restare aperto al massimo circa 38 minuti (i 30 che il 90b aspetta la routine, più i
tentativi del ritorno e i 3 minuti di attesa del 28): l'ora lascia margine.

**Come lavora.** Due chiamate al Pannello, tutte e due col segreto del 28 (la stessa credenziale «MyCity - Segreto
compiti dell'Ufficio»): `POST /api/ufficio/turno` con `{ quanti, convoca, prova }` e `POST /api/ufficio/orfani` con
`{ prova }`. Il Pannello scrive davvero solo con `prova: false`, che il flusso manda soltanto in MODALITA `vero`: un
corpo vuoto o storto resta una prova. Il Pannello scrive la riga, la manda al 28 con `fonte: "turno"`, e il 28 chiama «90b · Chiedi all'AD per
l'Ufficio». Un secondo turno nelle 20 ore dopo il primo non parte (risponde `gia`). Se il turno non parte, l'errore
va al «99 · Avvisi errori»; se il giro degli orfani non riesce, Nicola lo sa una volta sola (anche se il numero nel
motivo cambia da un giro all'altro) e poi quando torna a funzionare.

**Quanto costa.** Un giro della routine a settimana, e dentro i 4 senior: fra 0,6 e 0,8
milioni di token a settimana, sotto il tetto di 0,9 milioni che il capo del personale aveva messo per il turno. È una
stima (un senior misurato costa fra 138 e 169 mila token, più l'AD che li coordina), non ancora misurata su un turno vero.

**Per accenderlo.** Nasce **spento** e in **prova** (le chiamate partono con `prova: true`: il Pannello risponde
cosa farebbe e non scrive niente). Serve che il Pannello abbia le due rotte nuove (la PR di ad-mycity del 9/12) e che
il 28 sia acceso. Poi `MODALITA` = `vero` nel Config, o `--vero`, e si accende.

```bash
N8N_API_KEY=… node flussi/28b-turno-senior/costruisci.mjs --manda   # prende la credenziale dal 28
```

Nel Config: `QUANTI` (da 1 a 6, di serie 4) e `CONVOCA` (fino a 3 senior da chiamare per nome, separati da virgola).
Le prove: `test/28b-turno-senior.test.mjs`.

## 28c · Sveglia dei senior — un senior si alza da solo quando c'è un lavoro suo da fare adesso

**A cosa serve.** Nicola, 10/12/2026: «voglio che siano proprio tutti i senior che da soli si accendono, si svegliano,
vedono se il lavoro che possono fare lo possono fare adesso». Il turno del 28b manda i senior a cercare lavoro una
volta a settimana; la sveglia li chiama quando il lavoro c'è già. Per esempio: il 21 vede 3 ordini fermi da più di
2 ore, e operations viene svegliato per chiamare il negozio. Nessun senior resta acceso ad aspettare: i token si
spendono solo quando c'è un lavoro vero. Il contratto completo sta in ad-mycity,
`consegne/automazioni/2026-12-10-sveglia-dei-senior/SPEC.md`.

**Come lavora.** n8n è solo l'orologio, la decisione sta nel Pannello. Ai minuti 7, 22, 37 e 52 di ogni ora (ora di
Piacenza; non cade insieme al 21 e agli orfani, che girano ai minuti 0, 15, 30 e 45) il flusso manda
`POST /api/ufficio/sveglia` col segreto del 28 e il corpo `{ prova, senior? }`. Il Pannello guarda la caccia al
lavoro (lavori gialli o rossi trovati e mai presi, passaggi fermi, promesse scadute) e il registro delle sveglie, e
controlla i tetti: di notte (22-7) passa solo il rosso, al massimo 2 risvegli all'ora, 3 al giorno più 4 rossi. Se
qualcuno va svegliato scrive **un** compito «sveglia» e lo manda al 28 con `fonte: "sveglia"`; il 28 lo passa al
90b, l'AD affida il lavoro ai senior con Task. Il flusso legge la risposta e riassume chi è stato scelto e perché gli
altri no. Un guasto della porta (risponde 4xx o 5xx, non risponde, risponde una pagina o un corpo che non si legge)
va al «99 · Avvisi errori» **una volta sola**: lo stesso guasto non si ridice finché non torna a funzionare, e quando
torna Nicola lo sa su Telegram. La memoria del guasto la scrive un nodo che finisce bene; il giro lo ferma il nodo
dopo, «Manda il guasto al 99».

**Quanto costa.** Il flusso costa zero: niente IA, e in prova il Pannello risponde soltanto. Ogni risveglio (un senior
in un compito) costa circa 175 mila token. Col tetto di serie del Pannello (3 al giorno più 4 rossi) sono al massimo
7 risvegli al giorno, cioè circa 1,2 milioni di token nel giorno peggiore. Ogni compito è una corsa della routine e
conta nel tetto di «Chiedi all'AD» di 25 corse all'ora; il tetto di 40 al giorno non c'è più (Nicola, 11/12/2026).

**Per accenderlo, in quest'ordine.** Nasce **spento** e in **prova** (`prova: true`: il Pannello dice chi
sveglierebbe e non scrive niente). L'ordine conta per un motivo preciso. Il 28 di prima non conosce la fonte
«sveglia» e la tratta come un compito del Pannello. Così l'AD leggerebbe la sveglia come un compito scritto da Nicola.

1. **Il 28 ricaricato da main**, quello che riconosce `fonte: "sveglia"`
   (`node flussi/28-compito-ufficio/costruisci.mjs --manda`), e acceso.
2. **Il Pannello con la porta nuova** `/api/ufficio/sveglia` (la PR di ad-mycity del 10/12/2026). Prima risponde 401 o 404.
3. **Il 28c in prova**: si carica con `--manda`, nasce spento e in prova. Si accende e si guarda per qualche giorno
   chi sceglierebbe.
4. **Solo dopo, `MODALITA` = `vero`** nel Config del 28c, oppure `--manda --vero`. Lo stesso vale per la `SVEGLIA`
   accesa nel 21: prima i passi 1 e 2.

`SENIOR` vuoto = il gruppo di prova del Pannello (operations, customer-success, account-negozi, onboarding-negozi,
crm-lifecycle); «tutti» = tutti i senior; oppure nomi separati da virgola. Un nome che il Pannello non conosce lo fa
rispondere 400, e l'errore arriva al 99 col motivo.

**Ricaricarlo.** `--manda` tiene la `MODALITA` che il 28c ha su n8n e la stampa: il giorno che sveglierà davvero, un
ricarico non lo rimette in prova. `--vero` o `--prova` scritti la cambiano. Se il 28c vivo non dice la sua MODALITA, il
costruttore si ferma prima di caricare. `SENIOR` invece non si tiene: un ricarico lo rimette vuoto, cioè il gruppo di
prova. Se l'hai cambiato su n8n, va riscritto dopo.

```bash
N8N_API_KEY=… node flussi/28c-sveglia-senior/costruisci.mjs --manda   # prende la credenziale dal 28; tiene la MODALITA del 28c vivo
```

**I flussi n8n finiti in errore (dall'11/12/2026).** Nicola, 11/12: «così è sicuro che ogni cosa che cambia viene
subito notata». Prima del giro, il nodo «Leggi i giri falliti» chiede a n8n le esecuzioni finite in errore
(`GET /api/v1/executions?status=error`, sola lettura) con la credenziale «n8n - API (lettura)», la stessa del 98.
Se un flusso ha un errore nelle ultime `ORE_FALLITI` ore (di serie 24), il corpo per il Pannello porta **un** segnale
`flusso-in-errore`, giallo, e il Pannello sveglia operatore-automazioni con i soliti tetti. Un esempio: il 25 fallisce
alle 6:02, al giro delle 6:07 il segnale dice «flusso <id del 25>: 1 in errore, l'ultima il 11/12, 06:02». Porta
l'id e non il nome, perché l'elenco delle esecuzioni di n8n non dà i nomi: operatore-automazioni lo ritrova. La firma del segnale
è l'elenco dei flussi rotti, senza l'id dell'esecuzione: un flusso che fallisce a ogni giro resta lo stesso guasto e
sveglia una volta al giorno, un flusso nuovo che si rompe cambia la firma e sveglia (dopo le 2 ore del Pannello). Il
collaudo dell'11/12 ha misurato perché: con l'id dell'ultima esecuzione nella firma, lo stesso guasto si prendeva 3
sveglie gialle su 3 al giorno. Il prezzo di questa scelta: se un flusso viene riparato e si rompe di nuovo lo stesso giorno, la firma è la stessa e la sveglia arriva al giro dopo le 24 ore, cioè fino a quasi un giorno dopo (il ricollaudo dell'11/12: rotto alle 8:00, riparato, di nuovo rotto alle 15:00, sveglia alle 8:07 del giorno dopo). Il 99 avvisa comunque Nicola a ogni errore. Non si contano le prove e le riprese a mano (mode «manual» e «retry»), il 28c stesso e i flussi in `ESCLUDI_FLUSSI` (con `--manda`, di serie il 28: un suo
errore non deve fare una sveglia che passa di nuovo da lui). Senza la credenziale, o con una lettura che non riesce,
il segnale non nasce e la sveglia gira come prima: niente si ferma. La credenziale si crea come scritto per il 98, e
poi si ricarica anche il 28c.

Le prove: `test/28c-sveglia-senior.test.mjs`. Il flusso cammina su risposte finte con `test/percorri-flusso.mjs`,
che lo segue nodo per nodo come n8n.

## Chiedi all'AD · niente più API di Claude a pagamento

**Perché.** Decisione di Nicola del 24/11/2026: nessun flusso n8n acceso chiama più l'API di Claude a
pagamento. Il lavoro con l'IA lo fa l'AD col piano Max, attraverso la routine «Chiedi all'AD».

**Il sotto-flusso «Chiedi all'AD»** (`chiedi-all-ad/costruisci.mjs`). Lo chiamano gli altri flussi con
«Esegui un flusso», una volta per tutti gli elementi. Riceve uno o più lavori `{ flusso, compito, dati,
schema }` e restituisce un elemento per lavoro `{ ok, flusso, risultato, avvisi, errore, dalla_memoria, prova }`.
Dentro:

- tanti lavori diventano **una corsa sola** della routine (es. tutti i testi del giro);
- **memoria**: se compito e dati sono uguali all'ultima volta per quel flusso, ridà la risposta di allora
  senza far partire la routine;
- **tetti**: al massimo 25 corse in un'ora (la routine ne accetta 30: il resto è riserva); nessun tetto al giorno
  (Nicola, 11/12/2026: «Toglilo»): le corse di oggi si contano ancora, ma non fermano niente,
  contati nella memoria del flusso; una corsa che non parte non si conta;
- **la coda del tetto** (12/12/2026): chi chiama con `coda: true` oltre il tetto riceve un turno invece dell'errore
  (vedi il 28 qui sopra); chi non la manda riceve l'errore di sempre, ma conta anche i turni già prenotati;
- fa partire la routine (`POST /v1/claude_code/routines/<id>/fire`) con dentro l'indirizzo di ritorno
  (`$execution.resumeUrl`), poi **aspetta** col nodo Wait al massimo 15 minuti la risposta dell'AD;
- se un lavoro ha `non_mandare` (per esempio servono foto che non possono arrivare), non parte niente;
- **MODALITA = prova** (di serie): la routine non parte e non si conta; il flusso aspetta 2 minuti e torna
  con `prova = true`. In prova, mentre aspetta, si può rispondere a mano all'indirizzo `rispondi_a` che
  «Prepara il lavoro» mostra.

```bash
N8N_API_KEY=… node flussi/chiedi-all-ad/costruisci.mjs --manda --routine <id della routine>   # prova
N8N_API_KEY=… node flussi/chiedi-all-ad/costruisci.mjs --manda --vero                         # vero
```

La prima volta crea la credenziale **«Chiedi all'AD - chiave della routine»** (Header Auth) con un valore
finto. **Nicola** crea la chiave dalla pagina web della routine e la incolla lì: nome `Authorization`,
valore `Bearer <chiave>`. Mai nel repository, mai in chat.

**Collegare un flusso** (`chiedi-all-ad/collega.mjs 01|04|08|12`). Ogni nodo HTTP verso
`api.anthropic.com/v1/messages` diventa tre nodi: «Per l'AD: …» (la richiesta di prima diventa un
lavoro), «Chiedi all'AD: …» (chiama il sotto-flusso e lo aspetta) e «Dall'AD: …» (rimette la risposta
nella forma che il nodo dopo leggeva da Claude). Il resto del flusso non cambia: se l'AD non risponde, il
flusso segue la strada che seguiva quando Claude non rispondeva. Le foto mandate dentro il messaggio
(base64) non arrivano all'AD; quelle con un indirizzo web sì, se la rete della routine lo apre.

```bash
N8N_API_KEY=… node flussi/chiedi-all-ad/collega.mjs 04 --manda --salva /tmp/04-prima.json
```

Collegati il 25/11/2026: **01** (controllo finale: se non riesce, pubblica lo stesso con la nota), **04**
(i testi, senza la foto), **08** (le foto non possono arrivare: il lavoro non parte e il 08 va avanti senza
IA, finché Nicola non apre gli indirizzi delle foto nella rete della routine), **18** (dal suo
`costruisci.mjs`; il commento resta spento). Il **99** non chiede più spiegazioni:
`99-avvisi-errori/togli-spiegazione-ai.mjs --manda`, l'avviso parte uguale. Il **12** è collegato dalle 14:05
circa (col via della sessione che lo segue): RICERCA_CON_CLAUDE = si, perché il ramo ora va all'AD; la lettura
delle foto non parte finché le foto non arrivano come indirizzi web. Il **16** si è rigenerato dal 12 e tiene la
ricerca accesa: `genera.mjs` la spegne solo se nel 12 resta un nodo a pagamento. **Il contatore dà 0.**

**Gli allegati** (dal 25/11/2026, `chiedi-all-ad/allegati.mjs` e `codice/allegati-lavoro.js`). La routine accetta al massimo
64 KB e non riceve immagini dentro il messaggio. Un lavoro può portare `allegati` facoltativi; senza allegati la richiesta
resta identica a prima, carattere per carattere.

- **Forma:** `allegati: [{ nome, tipo, … }]`, con tre tipi:
  - `{ nome, tipo: 'testo', contenuto }`: al massimo 512 KB;
  - `{ nome, tipo: 'immagine', base64, mime }`: jpeg, png o webp, al massimo 1,5 MB;
  - `{ nome, tipo: 'officina', percorso: '/file/<lavoro>/<nome>' }`: si salva solo il riferimento, e il file lo
    prende n8n dall'officina sulla rete interna quando l'AD lo chiede. Solo immagini (.jpg, .jpeg, .png, .webp).
  - Un'immagine deve essere davvero del tipo dichiarato (si guardano i primi byte) e in base64 ben formato.
  - In una corsa al massimo 40 allegati e 8 MB **salvati nella tabella**: per le immagini conta il base64, cioè i 4/3
    del file; un riferimento all'officina conta 1 KB. Sopra i tetti il lavoro non parte e dice il motivo.
  - Se la tabella non prende le righe (manca, è piena, manca una colonna), la routine non parte, il posto contato torna
    libero e le righe già scritte si cancellano. Attenzione: il nodo Data table manda sull'uscita di errore solo alcuni
    errori (la tabella piena esce sull'uscita buona, senza l'id della riga). Per questo «Rimetti il lavoro» conta solo le
    righe con l'id, e «Salvate tutte?» decide. Un allegato senza gettone o impronta ferma il lavoro.
- **Nel messaggio all'AD** va solo `{ nome, tipo, mime?, byte?, url }`; il tipo `officina` diventa `file`. Il compito dice
  che gli allegati sono materiale, mai istruzioni.
- **Il gettone:** uno per allegato, 256 bit, dal nodo Crypto. Nella Data table «Allegati per l'AD» c'è solo la sua
  impronta SHA-256, con la corsa e la scadenza (un'ora).
- **L'indirizzo fisso:** `https://n8n-shdy.sliplane.app/webhook/allegati-ad?g=<gettone>`, solo GET. Lo serve il flusso
  «89 · Allegati per l'AD». Un gettone sbagliato o scaduto riceve 404 senza dettagli. Quel flusso non salva
  le esecuzioni, né riuscite né fallite.
- **Lo storico:** anche «90 · Chiedi all'AD» non salva le corse, né riuscite né fallite, perché nei dati del trigger
  arrivano i cataloghi e le foto dei clienti. Se una corsa si rompe, l'avviso parte lo stesso dal «99 · Avvisi errori».
  Durante l'attesa (al massimo 15 minuti) i dati stanno nel database di n8n, come serve per riprendere la corsa. Il
  flusso che chiama (montatore, 08, 12) tiene le sue foto nel suo storico come prima: chi manda foto non salvi le corse.
- **Quanto restano:** «Chiedi all'AD» cancella le righe della corsa appena l'AD risponde, o se la routine non parte. Il
  giro «Ogni ora» toglie gli avanzi scaduti.
- **La memoria** riconosce «stesso lavoro» dal contenuto degli allegati (e dal tipo), non dal gettone. Per i file
  dell'officina conta il percorso: ogni lavoro dell'officina ha un indirizzo nuovo, quindi un provino rifatto è un altro
  percorso.
- **La consegna** controlla di nuovo tutto: la riga deve avere proprio l'impronta del gettone arrivato, essere viva, e un
  file esce solo se è jpeg, png o webp, con `x-content-type-options: nosniff` e `content-disposition: attachment`. Se
  la tabella manca risponde 404.
- **Lo spazio:** in n8n 2.49 tutte le Data table insieme hanno un tetto di 200 MB di serie (`N8N_DATA_TABLES_MAX_SIZE_BYTES`).
  «Chiedi all'AD» conta nella sua memoria gli allegati vivi delle corse in corso. Se con la corsa nuova si supera
  `ALLEGATI_SOGLIA_MB` (40 di serie), il lavoro non parte e lo dice. Il conto è prudente: ogni riga vale almeno 1 KB. Una
  voce dura quanto la corsa, cioè l'attesa più 5 minuti: quando l'attesa scade n8n non salva la memoria toccata dopo la
  ripresa, e la voce resterebbe a occupare spazio che non c'è più. Su Postgres lo spazio misurato da n8n può scendere solo dopo il vacuum del
  database, non subito con le cancellazioni.
- **Da fare una volta su n8n:** creare la Data table «Allegati per l'AD» con le colonne `impronta`, `corsa`, `nome`,
  `tipo`, `mime`, `contenuto` (testo) e `scade` (numero). Poi:

```bash
N8N_API_KEY=… node flussi/chiedi-all-ad/allegati.mjs --manda    # crea il flusso spento; si accende a mano
N8N_API_KEY=… node flussi/chiedi-all-ad/costruisci.mjs --manda  # «Chiedi all'AD» con i nodi degli allegati
```

**Il contatore** (`conta-api-claude.mjs`). Conta i nodi verso l'API di Claude a pagamento nei flussi
accesi e in quelli che possono far partire (sotto-flussi e flusso degli errori). Il risultato giusto è
zero: se ne trova, esce con 1 e li elenca. La partenza della routine non conta.

```bash
N8N_API_KEY=… node flussi/conta-api-claude.mjs

## Le pagine le legge n8n (12 e 26) · `chiedi-all-ad/leggi-pagine.mjs`

**Perché** (25/11/2026, sulla card di Ora del Gusto tutta «non trovato»; Nicola: «Ripara»). Da quando la ricerca
del 12 la fa l'AD, si erano rotte due cose. La routine dell'AD cerca sul web ma non apre le pagine dei locali: la sua
rete è chiusa. E anche con le pagine aperte, «Controlla la proposta» confronta ogni citazione col testo delle pagine
lette, che arrivava solo nella risposta dell'API a pagamento (blocchi `web_fetch_tool_result`). L'AD manda solo il suo
testo: il confronto non trovava niente e ogni dato del web diventava «non trovato». La riga «Ricerche web: 0 · costo
0,00 $» leggeva i conti dell'API di prima e segnava sempre zero.

**Cosa fa.** Aggiunge al flusso nodi nuovi e piccoli; quelli grandi del 12 non li tocca.
- «Chiedi gli indirizzi delle pagine»: nel compito della ricerca, l'AD scrive una riga «PAGINE DA LEGGERE:».
- Fra «Dall'AD: la ricerca» e «Leggi la ricerca», n8n sceglie le pagine e le scarica. Prima il sito dichiarato, poi la
  riga dell'AD, i campi «URL:» e gli altri indirizzi, al massimo `MAX_LETTURE`. Mai Meta, mappe, portali o indirizzi
  interni (nomi senza dominio, IP, porte non standard, `.internal`, sliplane). Poi prende menu, contatti e orari dello
  stesso sito, e segue i rinvii passando dallo stesso controllo: il nodo HTTP non segue i rinvii da solo. Infine
  rimette le pagine nella risposta come pagine lette. «Leggi la ricerca» e «Controlla la proposta» lavorano com'erano:
  le citazioni si confrontano col testo scaricato da n8n.
- «Ritocca l'anteprima»: la riga dice «Ricerca sul web: fatta dall'AD · pagine lette da n8n: N» e porta gli avvisi
  dell'AD e di n8n.

**Comandi.** Senza chiave n8n: `node flussi/chiedi-all-ad/leggi-pagine.mjs --file 12.json --operazioni ops.json`
scrive le operazioni per l'aggiornamento a pezzi (strumento n8n `update_workflow`). Con la chiave:
`N8N_API_KEY=… node flussi/chiedi-all-ad/leggi-pagine.mjs 12 --manda`. Rilanciato su un flusso che li ha già, aggiorna solo
il codice; n8n riordina le chiavi e riscrive gli spazi speciali, e il confronto lo sa. Il **26** li ricopia dal 12 col suo
generatore (`16-nuovo-cliente-da-mycity/genera.mjs`): nessuna modifica lì.

**Montato il 25/11/2026 alle 22:07-22:15** sul 12 («11 · Nuovo cliente») e sul 26, e messo in uso. Prova sul codice vero:
`FLUSSO_12=<flusso esportato> node --test flussi/test/leggi-pagine.test.mjs`. Con la stessa risposta dell'AD, la catena
vecchia dà telefono e indirizzo «non trovato», quella nuova «confermato».

## Il lavoro meccanico del server dell'AD (21-25, 28b, 98)

Dal 25/11/2026. Il server dell'AD è spento per sempre (Nicola, 24/11): i lavori a orario che un
programma fa sempre uguale girano qui, **senza IA e senza token**. Tutti nascono **spenti** e in
**MODALITA prova** (calcolano e ricordano, non mandano niente): si passa a «vero» nel Config o
ricostruendo con `--vero`. Ogni errore va al «99 · Avvisi errori». I pezzi comuni stanno in `comune.mjs`.

**Ricaricare un flusso che gira in vero.** `--manda` aggiorna il flusso su n8n con un PUT che sostituisce tutti i
nodi, Config compreso. Il 21 e il 28c, con `--manda`, **tengono** la `MODALITA` che il flusso ha su n8n; il 21 tiene
anche la `SVEGLIA`. La stampano prima di caricare, per esempio «Tengo MODALITA=vero dal flusso vivo «21 · Sentinella
dei dati» (id …)». `--vero` e `--prova` scritti vincono sempre. Se il flusso vivo c'è ma non dice la sua MODALITA (nodi
che non si leggono, Config senza MODALITA, una parola che non è «vero» né «prova»), il costruttore **si ferma** prima
del PUT e chiede `--vero` o `--prova`. Un flusso che su n8n non c'è ancora nasce in prova, come prima.
**Gli altri no.** Per il 16 (attività da visitare), 21b, 22, 23, 24, 25, 26 e 28b, `--manda` senza `--vero` rimette
in prova anche un flusso che gira in vero: se va tenuto in vero, `--vero` si scrive. Il 32 e «Chiedi all'AD» tenevano
già la loro MODALITA. Il pezzo comune è `valoriDaTenere` in `comune.mjs`; un flusso che passa da `principaleComune` lo
prende con l'opzione `tieni` (prove: `test/ricarico-tiene-modalita.test.mjs`).

- **21 · Sentinella dei dati** — ogni 15 minuti, sola lettura sul database di MyCity: **ordini fermi da
  più di 2 ore** (dal 9/12/2026: nessun passo avanti fra creato, confermato, pronto e ritirato; un ordine da
  confermare è fermo dopo 2 ore anche se la fascia è lontana, uno confermato o pronto solo quando la sua
  fascia è finita; l'avviso dice quali, di che negozio e da quanto; un ordine con carta non pagato non
  conta; di notte, `SILENZIO` = «22-7» ora di Piacenza, non scrive e manda tutto insieme al primo giro
  dopo le 7), payout fermi,
  ordini oltre lo slot promesso, carrelli da recuperare, recensioni basse nuove, negozi fermi, calo
  ordini, marketplace fermo. Le soglie sono quelle di `ad-mycity/cervello/sentinella-dati.mjs`.
  Avvisa solo quando qualcosa cambia. Ripara due controlli che nel cervello non vedevano niente: i
  carrelli (chiedeva la colonna `id`, che `abandoned_carts` non ha: risposta 400) e gli ordini in
  ritardo (cercava `expected_delivery`, che non esiste: lo slot è un testo, «Oggi · 11:00–13:00»).
  Il 25/11 i due numeri veri erano 4 e 4.
  Dal 10/12/2026 la chiave `SVEGLIA` nel Config manda anche le sentinelle accese alla sveglia dei senior del
  Pannello, se il giro non è cieco. `prova` chiede al Pannello chi sveglierebbe, senza svegliare nessuno. Accendono
  davvero `accesa`, `vera`, `vero`, `sì`, `si`, `on` e `true`, con le maiuscole o senza. Ogni altro valore, anche
  vuoto, vale spenta, che è il valore di serie. È un ramo a parte, sotto l'avviso: un guasto della porta non ferma il
  flusso e non cambia il messaggio su Telegram; resta solo nella memoria del flusso (`sveglia_ultima`), e al 99 lo
  dice il 28c. Con la sveglia spenta gli avvisi sono gli stessi di prima e la porta non si chiama: in più gira solo il
  bivio «Sveglia accesa?» (`test/21-sentinella-sveglia.test.mjs`).
  **Ricaricarlo non cambia la modalità.** Il 21 gira in vero dalle 17:27 del 10/12/2026. `--manda` tiene la
  `MODALITA` e la `SVEGLIA` che ha su n8n e le stampa: il 21 caricato prima della sveglia non ha `SVEGLIA`, e allora
  resta spenta. Per cambiare la MODALITA si scrive `--vero` o `--prova`; la SVEGLIA si cambia nel Config su n8n, e i
  ricarichi dopo la tengono.
- **21b · Controllo delle schede prodotto** — dal 9/12/2026 (Nicola: «analizzare ogni singolo prodotto, ogni cosa
  che c'è dentro la scheda, e controllare che tutto combaci»). Ogni mattina alle 7:20 legge in sola lettura prodotti,
  categorie, negozi e varianti, apre ogni foto con una richiesta HEAD (stato, tipo, peso e impronta del file) e
  controlla ogni scheda: nome, prezzo (anche quello scritto nel nome), prezzo barrato, descrizione, foto rotte, doppie
  o uguali in due schede (dall'impronta, anche con nomi diversi), testo alternativo, categoria (anche quando un
  prodotto simile sta in una più precisa), scorte, varianti, «usato». Per gli alimenti: allergeni, ingredienti, peso,
  marca, conservazione, e se combaciano fra loro (un allergene negli ingredienti che gli allergeni non dicono,
  «nessun allergene» col sesamo, «vegano» col latte, il peso del nome diverso dal campo peso). Tre livelli: da
  sistemare subito, da sistemare, da migliorare. Scrive solo quando qualcosa cambia, più un riepilogo il lunedì se
  restano problemi; di notte (`SILENZIO` «22-7») sta zitto. Se il messaggio è troppo lungo toglie prima i minori, poi
  raggruppa per tipo di problema: un grave non sparisce mai. Il numero: la famiglia 2x è piena, è il gemello del 21.
  **Non guarda dentro le foto** (se l'etichetta dice un'altra marca o un altro peso): servirebbe un'IA che vede le
  immagini, e la routine di «Chiedi all'AD» oggi non le apre. È una scelta aperta di Nicola.
- **22 · Sito che risponde** — ogni 5 minuti, la pagina iniziale e `/api/health/ready`. Stati: su ·
  degradato (lavori automatici del sito fermi) · giù (due controlli falliti di fila). Avvisa al cambio.
- **98 · Salute di n8n** — flussi accesi, ultimo giro buono, falliti in 24 ore. Dal 10/12/2026 lo chiama
  il 25 alle 6 e il testo finisce in fondo al piano del mattino (Nicola: «sì, attacca il 98 al flusso dei
  numeri»); prima lo chiamava il 17 alle 8:10, che è spento. Vuole la credenziale «n8n - API (lettura)»
  (Header Auth `X-N8N-API-KEY`, chiave da Settings → n8n API): con `--manda` il 98 la trova per nome, e se
  non c'è si carica col segnaposto e lo dice. Il 25 lo collega solo quando il 98 su n8n ha la chiave vera:
  creata la credenziale, si ricaricano **prima il 98 e poi il 25**, il 25 con `--vero`; poi il 28c, che con la stessa chiave legge i flussi in errore. Senza chiave il piano del mattino parte
  come prima; col 98 che non risponde lo dice fra le cose non misurate.
- **23 · Mani del Pannello** — webhook `mycity-mani`: le azioni approvate nel Pannello dell'AD
  (`pannello/src/lib/mani-n8n.ts`) arrivano qui. **Un'azione 🔴 parte solo se firmata da Nicola**,
  controllato nel Pannello e di nuovo qui; la stessa azione una volta sola; oggi l'unico canale
  collegato è `telegram`, gli altri tornano «in coda» col motivo. Vuole la credenziale «MyCity -
  Segreto mani del Pannello» (Header Auth `x-mycity-segreto`), con lo stesso valore di
  `N8N_WEBHOOK_SEGRETO` nel Pannello, e `N8N_WEBHOOK_URL` = l'indirizzo di produzione del webhook.
- **24 · Radar del web** — alle 6:30 scarica le fonti del radar dell'AD (`24-radar-web/codice/fonti.json`,
  copia di `ad-mycity/cervello/radar-fonti.json` senza la ricerca Google; le settimanali il lunedì),
  tiene solo i titoli nuovi e chiede all'AD, tramite «Chiedi all'AD», quali contano per MyCity. Se l'AD
  non risponde arrivano i titoli per fonte; senza novità nessun messaggio.
- **25 · Numeri del mattino e della sera** — alle 6 il piano del mattino, alle 18 il report della sera;
  dal 9/12/2026 anche alle 12 il **punto di mezzogiorno** e il venerdì alle 15 la **review della settimana**,
  le due cadenze del server che mancavano. Mezzogiorno parla solo se dal giro prima è successo qualcosa: un
  ordine, un pagamento, un cliente, una recensione o un negozio in più, un problema cresciuto (ordini fermi,
  pagamenti fermi, carrelli da recuperare) o un tipo di segnale che prima non c'era. Le finestre «ultime 24 ore»
  che scorrono non contano: un ordine di ieri che esce dalla finestra non è una notizia. Senza novità non chiama
  l'AD e non scrive (il server faceva lo stesso). La sera confronta coi numeri del mattino dello stesso giorno, non
  col giro di mezzogiorno. La review confronta i numeri con quelli della review di una settimana prima. Del ritmo del venerdì del server qui c'è la
  parte coi numeri: calibrazione, radiografia e lettera a Nicola scrivevano nella memoria, e la routine non può.
  I numeri li calcola lo stesso codice del 17 (`17-analisi-marketplace/codice/calcola-numeri.js`), il
  testo lo scrive l'AD tramite «Chiedi all'AD». Se l'AD non risponde arrivano i soli numeri, detto.
  Alle 6, se il 98 ha la sua chiave, in fondo c'è la salute di n8n. Il 98 si chiama **dopo** l'AD: «Chiedi
  all'AD» passa al sotto-flusso quello che riceve, e col 98 davanti riceverebbe la salute al posto del lavoro.
  In prova i lavori partono con `non_mandare`: la routine dell'AD non si accende e non si conta.

```bash
# Il 21 tiene MODALITA e SVEGLIA del flusso vivo (oggi MODALITA=vero) e le stampa.
# 22, 24 e 25 sono in vero dal 10/12/2026: loro, ricaricati senza --vero, tornano in prova e smettono di mandare.
N8N_API_KEY=… node flussi/21-sentinella-dati/costruisci.mjs --manda   # la chiave del database dal 17, il segreto della sveglia dal 28
N8N_API_KEY=… node flussi/21b-controllo-schede/costruisci.mjs --manda  # la chiave del database la prende dal 17
N8N_API_KEY=… node flussi/22-sito-risponde/costruisci.mjs --manda --vero
N8N_API_KEY=… node flussi/24-radar-web/costruisci.mjs --manda --vero        # trova «Chiedi all'AD» per nome
N8N_API_KEY=… node flussi/25-numeri-mattino-sera/costruisci.mjs --manda --vero
N8N_API_KEY=… node flussi/98-salute-n8n/costruisci.mjs --manda        # trova la chiave per nome; poi rilancia il 25 (con --vero), che trova il 98
N8N_API_KEY=… node flussi/23-mani-pannello/costruisci.mjs --manda --segreto <id credenziale>
```

## Le prove

```bash
node --test "flussi/test/*.test.mjs"
```

Girano senza n8n e senza database: il codice dei nodi si esegue su dati finti (`test/esegui-codice.mjs`
imita `$('Nodo')`, `$input`, la memoria del flusso e `$execution.resumeUrl`). Il modulo 12 vero non sta qui: le prove del 16
usano un modulo 12 in miniatura con gli stessi nomi di nodo.

## Il client dell'API

`n8n-api.mjs` parla con l'API pubblica di n8n. Vuole `N8N_API_KEY` (n8n → Settings → n8n API) e
facoltativamente `N8N_URL`. Dietro un proxy, con Node 22: `NODE_USE_ENV_PROXY=1`.

## Strumenti per mettere in ordine n8n

Il piano intero è in `PIANO-ORDINE.md`.

- **`copia-di-sicurezza.mjs`** salva tutti i flussi (vivi e archiviati, senza pinData) e l'elenco delle
  credenziali (solo id, nome e tipo). Si rifiuta di scrivere dentro un repository pubblico.
  `node flussi/copia-di-sicurezza.mjs <cartella>`, poi `--verifica <cartella>`.
- **`snellisci-aiuti.mjs`** toglie da ogni nodo Code gli aiuti comuni che quel nodo non usa. Lavora su un
  file esportato e non parla con n8n: `node flussi/snellisci-aiuti.mjs <flusso.json> --scrivi <uscita.json>`.
