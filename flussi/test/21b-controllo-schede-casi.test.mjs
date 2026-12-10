// 21b · Controllo delle schede — i casi del secondo collaudo (9/12/2026), diventati prova fissa.
//
// Il secondo collaudo indipendente ha bocciato il flusso con 8 difetti gravi: 29 allergeni su 31 non visti, 17 schede
// giuste su 40 segnate «da sistemare subito», pesi scritti a pezzi letti male, novità nascoste, fonti cieche zitte.
// Qui ci sono i suoi casi, uguali, e una prova per ogni difetto riparato. node --test flussi/test/21b-controllo-schede-casi.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { giorno, scheda, cat, risposta, rotta, foto, VERI, NEG } from './21b-banco-del-collaudo.mjs';

const D = cat('alimentari-dispensa'), LAT = cat('alimentari-latticini'), DOL = cat('alimentari-dolci'), AB = cat('abbigliamento');
const A = (o) => o;
const forti = (s) => s.problemi.filter((x) => x.gravita !== 'minore').map((x) => `${x.gravita}:${x.regola}`);
const prob = (r, id, regola) => (r.schede.find((s) => s.id === id)?.problemi || []).find((x) => x.regola === regola);
const MARTEDI = '2026-12-08T06:20:00Z';
const giornoDopo = (iso, n = 1) => new Date(Date.parse(iso) + n * 864e5).toISOString();

const GIUSTE = [
  // FORNO
  scheda({ id: 'forno-pane', name: 'Pane casereccio 1 kg', category_id: D, attributes: { peso: '1 kg', allergeni: 'Glutine', ingredienti: 'Farina di grano tenero tipo 0, acqua, lievito madre, sale' } }),
  scheda({ id: 'forno-pizza-base', name: 'Base per pizza stesa 400 g', category_id: D, description: 'Base per pizza già stesa e precotta nel forno a legna, da completare con i tuoi ingredienti preferiti.', attributes: { peso: '400 g', allergeni: 'Glutine', ingredienti: 'Farina di grano tenero tipo 00, acqua, olio extravergine di oliva, sale, lievito di birra' } }),
  scheda({ id: 'forno-grissini', name: 'Grissini stirati a mano 250 g', category_id: D, attributes: { peso: '250 g', allergeni: 'Glutine. Può contenere sesamo', ingredienti: "Farina di grano tenero tipo 0, olio extravergine d'oliva, sale, lievito, malto d'orzo. Può contenere tracce di sesamo." } }),
  scheda({ id: 'forno-focaccia-sg', name: 'Focaccia senza glutine 300 g', category_id: D, attributes: { peso: '300 g', allergeni: 'Senza glutine – contiene: uova, latte', ingredienti: 'Farina di riso, amido di mais, uova, latte, olio di girasole, sale, lievito' } }),
  scheda({ id: 'forno-avena-sg', name: "Fiocchi d'avena senza glutine 500 g", category_id: D, attributes: { peso: '500 g', allergeni: 'Avena senza glutine (certificata, meno di 20 ppm)', ingredienti: "Fiocchi di avena senza glutine 100%" } }),
  // PASTICCERIA
  scheda({ id: 'past-baci', name: 'Baci di dama 200 g', category_id: DOL, attributes: { peso: '200 g', allergeni: 'Glutine, latte, frutta a guscio (nocciole)', ingredienti: 'Farina di frumento, burro, nocciole, zucchero, cioccolato fondente (pasta di cacao, zucchero, burro di cacao)' } }),
  scheda({ id: 'past-presenza', name: 'Torta di nocciole 500 g', category_id: DOL, attributes: { peso: '500 g', allergeni: 'Glutine, latte, uova. Presenza di nocciole.', ingredienti: 'Farina di frumento, burro, uova, zucchero, nocciole tostate 20%' } }),
  scheda({ id: 'past-possibile', name: 'Biscotti di frolla 300 g', category_id: DOL, attributes: { peso: '300 g', allergeni: 'Glutine, latte, uova. Possibile presenza di frutta a guscio e soia.', ingredienti: 'Farina di frumento, burro, zucchero, uova. Può contenere tracce di frutta a guscio e soia.' } }),
  scheda({ id: 'past-vegan', name: 'Biscotti vegani 250 g', category_id: DOL, tags: ['vegano', 'biscotti'], attributes: { peso: '250 g', allergeni: 'Glutine, frutta a guscio', ingredienti: "Farina di frumento, zucchero di canna, olio di girasole, latte d'avena, latte di mandorla" } }),
  scheda({ id: 'past-vegan-curly', name: 'Muffin vegano 2 x 80 g', category_id: DOL, tags: ['vegano'], attributes: { peso: '160 g', allergeni: 'Glutine', ingredienti: 'Farina di frumento, zucchero, latte d’avena, olio di semi, lievito' } }),
  scheda({ id: 'past-gelato', name: 'Torta gelato al pistacchio 700 g', category_id: DOL, attributes: { peso: '700 g', allergeni: 'Latte, frutta a guscio (pistacchio), uova', ingredienti: 'Latte, panna, zucchero, pasta di pistacchio 10%, tuorlo d’uovo' } }),
  // GASTRONOMIA
  scheda({ id: 'gastro-vitello', name: 'Vitello tonnato 250 g', category_id: D, attributes: { peso: '250 g', allergeni: 'Pesce, uova', ingredienti: 'Noce di vitello 60%, salsa tonnata (tonno, uova, olio di semi di girasole, capperi, succo di limone), sale' } }),
  scheda({ id: 'gastro-tonno-soia', name: "Tonno all'olio di soia 160 g", category_id: D, attributes: { peso: '160 g', allergeni: 'Pesce', ingredienti: 'Tonno, olio di soia, sale' } }),
  scheda({ id: 'gastro-olive', name: 'Olive taggiasche in salamoia 180 g', category_id: D, description: 'Olive taggiasche denocciolate in salamoia, raccolte a mano. Vasetto da 180 g, peso sgocciolato 100 g.', attributes: { peso: '180 g', allergeni: 'Nessuno dei 14 allergeni', ingredienti: 'Olive taggiasche, acqua, sale. Attenzione: può contenere noccioli o frammenti di nocciolo.' } }),
  scheda({ id: 'gastro-lasagne', name: 'Lasagne alla bolognese 1 kg', category_id: D, attributes: { peso: '1 kg', allergeni: 'Glutine, uova, latte, sedano', ingredienti: "Pasta all'uovo (farina di grano tenero, uova), ragù (carne di bovino, pomodoro, sedano, carota, cipolla), besciamella (latte, burro, farina), Parmigiano Reggiano" } }),
  scheda({ id: 'gastro-insalata', name: 'Insalata di mare 300 g', category_id: D, attributes: { peso: '300 g', allergeni: 'Molluschi, crostacei', ingredienti: 'Polpo, seppie, gamberi, cozze, olio extravergine, prezzemolo, limone' } }),
  scheda({ id: 'gastro-sciroppo', name: 'Crema spalmabile al cacao 350 g', category_id: D, attributes: { peso: '350 g', allergeni: 'Latte, frutta a guscio (nocciole), soia', ingredienti: 'Zucchero, nocciole 13%, sciroppo di glucosio (da frumento), latte scremato in polvere, cacao, lecitina di soia' } }),
  // SALUMERIA
  scheda({ id: 'sal-coppa', name: 'Coppa piacentina DOP affettata 100 g', category_id: D, attributes: { peso: '100 g', allergeni: 'Nessuno dei 14 allergeni', ingredienti: 'Carne di suino, sale, pepe, spezie, zucchero, conservanti: nitrito di sodio (E250), nitrato di potassio (E252)' } }),
  scheda({ id: 'sal-salame-kg', name: 'Salame piacentino DOP 500 g (24 €/kg)', price: 12, category_id: D, attributes: { peso: '500 g', allergeni: 'Nessuno dei 14 allergeni', ingredienti: 'Carne di suino, sale, vino, pepe, aglio, destrosio, conservanti: E250, E252' } }),
  scheda({ id: 'sal-mortadella', name: 'Mortadella Bologna IGP con pistacchi 200 g', category_id: D, attributes: { peso: '200 g', allergeni: 'Frutta a guscio (pistacchi)', ingredienti: 'Carne di suino, trippino di suino, sale, pistacchi 1%, spezie, aromi, conservante: nitrito di sodio' } }),
  scheda({ id: 'sal-noce', name: 'Prosciutto cotto di noce 150 g', category_id: D, attributes: { peso: '150 g', allergeni: 'Nessuno dei 14 allergeni', ingredienti: 'Noce di suino, sale, destrosio, aromi naturali, antiossidante: ascorbato di sodio, conservante: nitrito di sodio' } }),
  // CASEIFICIO
  scheda({ id: 'cas-grana', name: 'Grana Padano DOP 16 mesi 1 kg', category_id: LAT, attributes: { peso: '1 kg', allergeni: 'Latte, uova (lisozima)', ingredienti: "Latte, sale, caglio, conservante: lisozima da uovo" } }),
  scheda({ id: 'cas-mozz', name: 'Mozzarella di bufala campana DOP 250 g', category_id: LAT, description: 'Mozzarella di bufala in busta con il suo liquido di governo. Peso netto 250 g, peso sgocciolato 125 g.', attributes: { peso: '250 g', allergeni: 'Latte', ingredienti: 'Latte di bufala, sale, caglio, siero innesto naturale' } }),
  scheda({ id: 'cas-burrata', name: 'Burrata pugliese 2 pezzi da 125 g', category_id: LAT, attributes: { peso: '250 g', allergeni: 'Latte', ingredienti: 'Latte vaccino, panna, sale, caglio' } }),
  scheda({ id: 'cas-yogurt-vegan', name: 'Yogurt vegetale al cocco 125 g', category_id: LAT, tags: ['vegano'], attributes: { peso: '125 g', allergeni: 'Nessuno dei 14 allergeni', ingredienti: 'Yogurt di cocco (latte di cocco, fermenti), zucchero' } }),
  scheda({ id: 'cas-formaggio-vegano', name: 'Formaggio vegano di anacardi 150 g', category_id: LAT, tags: ['vegano'], attributes: { peso: '150 g', allergeni: 'Frutta a guscio (anacardi)', ingredienti: 'Formaggio vegano di anacardi (anacardi, acqua, fermenti, sale)' } }),
  // ENOTECA (sotto Dispensa per avere l'obbligo)
  scheda({ id: 'eno-gutt', name: 'Gutturnio Superiore DOC 2022 75 cl', price: 11.9, category_id: D, attributes: { peso: '75 cl', allergeni: 'Contiene solfiti', ingredienti: 'Uve Barbera e Croatina, conservante: anidride solforosa' } }),
  scheda({ id: 'eno-box', name: 'Box 6 bottiglie Ortrugo DOC (8,50 € l’una)', price: 51, category_id: D, attributes: { peso: '6 x 75 cl', allergeni: 'Contiene solfiti', ingredienti: 'Uve Ortrugo, anidride solforosa' } }),
  scheda({ id: 'eno-birra', name: 'Birra artigianale bionda 33 cl', price: 4, category_id: D, attributes: { peso: '33 cl', allergeni: 'Glutine (orzo)', ingredienti: "Acqua, malto d'orzo, luppolo, lievito" } }),
  // ORTOFRUTTA
  scheda({ id: 'orto-mele', name: 'Mele Golden della Val di Non', unit: 'kg', price: 2.4, category_id: D, attributes: { allergeni: 'Nessuno dei 14 allergeni', ingredienti: 'Mele Golden' } }),
  scheda({ id: 'orto-pomodori', name: 'Pomodori datterini 500 g (4,90 €/kg)', price: 2.45, category_id: D, attributes: { peso: '500 g', allergeni: 'Nessuno dei 14 allergeni', ingredienti: 'Pomodori datterini' } }),
  scheda({ id: 'orto-sedano', name: 'Sedano verde 1 cespo', unit: 'pezzo', category_id: D, attributes: { peso: 'circa 600 g', allergeni: 'Sedano', ingredienti: 'Sedano' } }),
  // DISPENSA
  scheda({ id: 'disp-cioccolato', name: 'Cioccolato fondente 70% 100 g', category_id: DOL, attributes: { peso: '100 g', allergeni: 'Soia. Può contenere latte e frutta a guscio', ingredienti: 'Pasta di cacao, zucchero, burro di cacao, emulsionante: lecitina di soia. Può contenere tracce di latte e frutta a guscio.' } }),
  scheda({ id: 'disp-pasta-sg', name: 'Pasta di mais e riso senza glutine 500 g', category_id: D, attributes: { peso: '500 g', allergeni: 'Nessuno dei 14 allergeni', ingredienti: 'Farina di mais bianco, farina di riso integrale, emulsionante: mono e digliceridi degli acidi grassi' } }),
  scheda({ id: 'disp-codex', name: 'Pane in cassetta senza glutine 300 g', category_id: D, attributes: { peso: '300 g', allergeni: 'Nessuno dei 14 allergeni (senza glutine, frumento deglutinato)', ingredienti: 'Amido di frumento deglutinato, acqua, olio di girasole, lievito, sale' } }),
  // NON ALIMENTARI
  scheda({ id: 'na-segnaposto', name: 'Segnaposto in legno per matrimonio (10 pezzi)', category_id: AB, attributes: {} }),
  scheda({ id: 'na-album', name: 'Album figurine Calciatori 2026', category_id: AB, description: 'Album ufficiale da completare con le figurine della stagione, con le pagine di tutte le squadre.', attributes: {} }),
  scheda({ id: 'na-maglia', name: 'Maglione di lana merino taglia XXX-Large', category_id: AB, attributes: {} }),
  scheda({ id: 'na-candela', name: 'Candela profumata alla noce di cocco 200 g', category_id: AB, attributes: {} }),
  scheda({ id: 'na-tovaglia', name: 'Tovaglia di lino 6 posti — 39 € invece di 49 €', price: 39, category_id: AB, attributes: {} }),
];

const NASCOSTI = [
  ['farina-sola', 'Farina, acqua, lievito madre, sale', 'Nessuno dei 14 allergeni', 'glutine'],
  ['farina-tipo1', 'Farina tipo 1 macinata a pietra, acqua, sale, lievito', 'Nessuno dei 14 allergeni', 'glutine'],
  ['farina-manitoba', 'Farina Manitoba, zucchero, burro, uova, lievito', 'Latte, uova', 'glutine'],
  ['farina-semintegrale', 'Farina semintegrale, acqua, sale', 'Nessuno dei 14 allergeni', 'glutine'],
  ['pane-grattugiato', 'Carne di bovino, pane grattugiato, Grana Padano DOP, uova, sale', 'Latte, uova', 'glutine'],
  ['savoiardi', 'Mascarpone, uova, zucchero, savoiardi, caffè, cacao amaro', 'Latte, uova', 'glutine'],
  ['piadina', 'Piadina, prosciutto crudo, squacquerone, rucola', 'Nessuno dei 14 allergeni', 'glutine'],
  ['squacquerone', 'Piadina, prosciutto crudo, squacquerone, rucola', 'Glutine', 'latte'],
  ['gorgonzola', 'Riso Carnaroli, gorgonzola DOP, brodo vegetale, vino bianco', 'Solfiti', 'latte'],
  ['taleggio', 'Polenta (farina di mais, acqua, sale), taleggio, fontina', 'Nessuno dei 14 allergeni', 'latte'],
  ['scamorza', 'Patate, scamorza affumicata, provola, sale, rosmarino', 'Nessuno dei 14 allergeni', 'latte'],
  ['latte-alta-qualita', 'Latte di alta qualità intero, fermenti lattici vivi', 'Nessuno dei 14 allergeni', 'latte'],
  ['latte-montagna', 'Latte di montagna, caglio, sale', 'Nessuno dei 14 allergeni', 'latte'],
  ['panna-latte-vaccino', 'Panna di latte vaccino pastorizzata, correttore di acidità: acido citrico', 'Nessuno dei 14 allergeni', 'latte'],
  ['latte-capre', 'Latte di capre allevate al pascolo, caglio, sale', 'Nessuno dei 14 allergeni', 'latte'],
  ['formaggio-fossa', 'Formaggio di fossa stagionato in grotta', 'Nessuno dei 14 allergeni', 'latte'],
  ['yogurt-naturale', 'Yogurt al naturale, fragole 20%, zucchero', 'Nessuno dei 14 allergeni', 'latte'],
  ['burro-tartufo', 'Burro al tartufo 95%, tartufo nero 5%', 'Nessuno dei 14 allergeni', 'latte'],
  ['besciamella', 'Pasta di semola di grano duro, besciamella, prosciutto cotto', 'Glutine', 'latte'],
  ['gelato', 'Gelato alla crema, biscotto (farina di frumento, zucchero)', 'Glutine', 'latte'],
  ['albumi', 'Albumi, zucchero', 'Nessuno dei 14 allergeni', 'uova'],
  ['maionese', 'Patate, carote, piselli, maionese, sale', 'Nessuno dei 14 allergeni', 'uova'],
  ['ovoprodotti', 'Farina di riso, ovoprodotti, zucchero', 'Nessuno dei 14 allergeni', 'uova'],
  ['frutta-a-guscio-tracce', 'Riso, mais, zucchero. Può contenere tracce di frutta a guscio.', 'Nessuno dei 14 allergeni', 'frutta a guscio'],
  ['frutta-a-guscio', 'Fiocchi di mais, miele, frutta a guscio tostata 15%', 'Nessuno dei 14 allergeni', 'frutta a guscio'],
  ['torrone', 'Torrone morbido a pezzetti, cioccolato fondente', 'Nessuno dei 14 allergeni', 'frutta a guscio'],
  ['triglia', 'Filetti di triglia, olio extravergine, prezzemolo', 'Nessuno dei 14 allergeni', 'pesce'],
  ['anguilla', 'Anguilla marinata, aceto, sale, alloro', 'Nessuno dei 14 allergeni', 'pesce'],
  ['birra-ingrediente', 'Carne di suino, birra, sale, pepe', 'Nessuno dei 14 allergeni', 'glutine'],
  ['mostarda', 'Frutta candita, zucchero, essenza di senape', 'Nessuno dei 14 allergeni', 'senape'],
  ['so2', 'Uve, anidride solforosa', 'Contiene SO2', 'solfiti (FALSO ALLARME se esce: SO2 è dichiarato)'],
];

const PESI = [
  ['nome «125 g x 2»', 'Mozzarella fior di latte 125 g x 2', '', '250 g'],
  ['campo «80 g x 3»', 'Tonno all’olio d’oliva 3 x 80 g', '', '80 g x 3'],
  ['descr «6 vasetti di yogurt da 125 g»', 'Yogurt intero ai frutti di bosco', 'Confezione famiglia: 6 vasetti di yogurt intero da 125 g, ideali per la colazione dei bambini.', '750 g'],
  ['descr «6 pezzi, ognuno da 80 g»', 'Brioche al burro', 'Confezione da 6 pezzi, ognuno da 80 g, sfogliate a mano ogni mattina nel nostro laboratorio.', '480 g'],
  ['descr «2 mozzarelle di bufala da 125 g»', 'Mozzarella di bufala campana DOP', 'Busta con 2 mozzarelle di bufala da 125 g nel loro liquido di governo, prodotte a Battipaglia.', '250 g'],
  ['descr peso sgocciolato', 'Carciofini sott’olio', 'Vasetto in vetro. Peso netto 280 g, peso sgocciolato 170 g, olio extravergine di oliva.', '280 g'],
];

test('40 schede italiane giuste: nessun «da sistemare», tranne il pane senza glutine con frumento deglutinato', async () => {
  const r = await giorno({ prodotti: GIUSTE, statico: {} });
  const falsi = r.schede.flatMap((s) => forti(s).map((x) => `${s.id} ${x}`));
  // L'amido di frumento deglutinato si può usare nel «senza glutine», ma resta frumento: per il Reg. UE 1169/2011
  // va fra gli allergeni anche lì. «Nessuno dei 14 allergeni» su quella scheda è un errore vero, non un falso allarme.
  assert.deepEqual(falsi, ['disp-codex grave:allergeni-contraddetti']);
});

test('31 allergeni scritti con parole italiane vere: tutti visti (e «SO2» vale come solfiti dichiarati)', async () => {
  const prodotti = NASCOSTI.map(([id, ingr, all]) => scheda({ id, name: `Prova ${id}`, category_id: D, attributes: { peso: '300 g', ingredienti: ingr, allergeni: all } }));
  const r = await giorno({ prodotti, statico: {} });
  for (const [id, , , atteso] of NASCOSTI) {
    const all = r.schede.find((s) => s.id === id).problemi.filter((x) => /allerg|tracce/.test(x.regola));
    if (id === 'so2') { assert.equal(all.length, 0, 'SO2 dichiarato: niente da dire'); continue; }
    assert.ok(all.some((x) => x.frase.includes(atteso)), `${id}: atteso ${atteso}, visto ${JSON.stringify(all.map((x) => x.frase))}`);
  }
});

test('pesi scritti come li scrive un negozio («125 g x 2», «6 vasetti da 125 g», «ognuno da 80 g»): nessun falso allarme', async () => {
  const prodotti = PESI.map(([id, name, description, peso]) => scheda({ id, name, ...(description ? { description } : {}), category_id: D, attributes: { peso, allergeni: 'Latte', ingredienti: 'Latte, sale, caglio' } }));
  const r = await giorno({ prodotti, statico: {} });
  for (const [id] of PESI) assert.deepEqual(r.schede.find((s) => s.id === id).problemi.filter((x) => x.regola.startsWith('peso')), [], id);
  const due = await giorno({ prodotti: [scheda({ id: 'x', name: 'Pane 500 g', description: 'Pane in confezione da 500 g, anche confezione da 1 kg per famiglie numerose.', category_id: D, attributes: { allergeni: 'Glutine', ingredienti: 'farina di frumento, acqua' } })], statico: {} });
  assert.match(prob(due, 'x', 'peso-diverso').frase, /500 g e 1 kg/, '«500 g, formato da 1 kg» non sono 500 pezzi da 1 kg');
});

test('da prova a vero mentre i prodotti non si leggono: il messaggio parte (prima restava zitto per sempre)', async () => {
  const statico = {};
  const p = [scheda({ id: 'a', category_id: D })];
  await giorno({ prodotti: p, statico, cfg: { MODALITA: 'prova' }, letture: { prodotti: rotta(401) } });
  const r = await giorno({ prodotti: p, statico, adesso: giornoDopo(MARTEDI), letture: { prodotti: rotta(401) } });
  assert.equal(r.cieco, true);
  assert.equal(r.manda, true);
});

test('una fonte che smette di leggersi è una novità, e anche quando torna; il giorno in mezzo sta zitto', async () => {
  const statico = {};
  const p = [scheda({ id: 'a', category_id: D, attributes: { peso: '300 g', allergeni: 'Glutine', ingredienti: 'farina di frumento' } })];
  await giorno({ prodotti: p, statico });
  const g2 = await giorno({ prodotti: p, statico, adesso: giornoDopo(MARTEDI, 1), letture: { negozi: rotta(500) } });
  assert.equal(g2.manda, true);
  assert.match(g2.messaggio, /Da oggi non riesco a controllare: negozi non letti/);
  const g3 = await giorno({ prodotti: p, statico, adesso: giornoDopo(MARTEDI, 2), letture: { negozi: rotta(500) } });
  assert.equal(g3.manda, false);
  const g4 = await giorno({ prodotti: p, statico, adesso: giornoDopo(MARTEDI, 3) });
  assert.equal(g4.manda, true);
  assert.match(g4.messaggio, /Di nuovo controllato: negozi non letti/);
});

test('un problema nuovo si vede per nome in cima anche quando l’elenco si raggruppa', async () => {
  const statico = {};
  const torte = Array.from({ length: 40 }, (_, i) => scheda({ id: `t${i}`, name: `Torta della casa numero ${i}`, category_id: DOL, attributes: { peso: '1 kg', ingredienti: 'farina di frumento, uova, burro' } }));
  await giorno({ prodotti: torte, statico });
  const nuova = scheda({ id: 'zz', name: 'Zuppa inglese della domenica', category_id: DOL, attributes: { peso: '1 kg', ingredienti: 'savoiardi, uova, latte' } });
  const r = await giorno({ prodotti: [...torte, nuova], statico, adesso: giornoDopo(MARTEDI) });
  assert.equal(r.raggruppato, true);
  const novita = r.messaggio.split('<b>Novità</b>')[1] || '';
  assert.match(novita.split('<b>Per tipo')[0], /Zuppa inglese della domenica/);
});

test('la stessa foto in due schede non è «risolta» se una delle foto oggi non si apre (rete o tetto)', async () => {
  const statico = {};
  const p = [scheda({ id: 'A', images: [foto('uno')] }), scheda({ id: 'B', images: [foto('due')] })];
  const teste = { [foto('uno')]: [200, 'image/jpeg', 90000, 'stessa'], [foto('due')]: [200, 'image/jpeg', 90000, 'stessa'] };
  await giorno({ prodotti: p, statico, teste });
  const rete = await giorno({ prodotti: p, statico, adesso: giornoDopo(MARTEDI), teste: { ...teste, [foto('due')]: 'rete' } });
  assert.deepEqual(rete.risolte, []);
  const tetto = await giorno({ prodotti: p, statico, adesso: giornoDopo(MARTEDI, 2), teste, cfg: { MAX_FOTO: 1 } });
  assert.deepEqual(tetto.risolte, []);
  assert.ok(tetto.portate.some((k) => k.startsWith('A|foto-in-altra-scheda')));
});

test('categorie o negozi letti a metà: niente «categoria che non esiste» né «negozio che non esiste»', async () => {
  const meta = (righe, totale) => risposta(righe.slice(0, 1), totale);
  const r = await giorno({ prodotti: [scheda({ id: 'a', category_id: D, seller_id: 'altro' })], statico: {},
    letture: { categorie: meta(VERI.categorie, VERI.categorie.length), negozi: meta(VERI.negozi, VERI.negozi.length + 5) } });
  assert.equal(prob(r, 'a', 'categoria-inesistente'), undefined);
  assert.equal(prob(r, 'a', 'negozio-manca'), undefined);
  assert.ok(r.gap.some((g) => /categorie: letti 1 su/.test(g)));
});

test('dentro la stessa regola: un allergene in più è una novità', async () => {
  const statico = {};
  const p = (ingr) => [scheda({ id: 'a', category_id: DOL, attributes: { peso: '300 g', allergeni: 'Glutine', ingredienti: ingr } })];
  await giorno({ prodotti: p('farina di frumento, latte'), statico });
  const r = await giorno({ prodotti: p('farina di frumento, latte, uova'), statico, adesso: giornoDopo(MARTEDI) });
  assert.equal(r.manda, true);
  assert.equal(r.nuove.length, 1);
});

test('una bozza non è urgente; lo sfuso non ha bisogno del peso della confezione', async () => {
  const bozza = await giorno({ prodotti: [scheda({ id: 'b', status: 'draft', category_id: DOL, attributes: { peso: '1 kg' } })], statico: {} });
  assert.deepEqual(bozza.schede[0].problemi.filter((x) => x.gravita === 'grave'), []);
  assert.ok(prob(bozza, 'b', 'allergeni-mancano'), 'il problema resta, solo meno urgente');
  const sfuso = await giorno({ prodotti: [scheda({ id: 's', name: 'Olive taggiasche sfuse', unit: 'kg', category_id: D, attributes: { allergeni: 'Nessuno dei 14 allergeni', ingredienti: 'olive, sale' } })], statico: {} });
  assert.equal(prob(sfuso, 's', 'peso-manca'), undefined);
});

test('un sito che rifiuta la richiesta HEAD (405) o blocca i robot (403 fuori da Supabase) non fa «foto rotta»', async () => {
  const fuori = 'https://cdn.esempio.it/foto/a.jpg';
  const r = await giorno({ prodotti: [scheda({ id: 'a', images: [fuori] })], statico: {}, teste: { [fuori]: [405, 'text/html', 0, ''] } });
  assert.equal(prob(r, 'a', 'foto-rotta'), undefined);
  assert.ok(r.gap.some((g) => /non aperte/.test(g)));
  const bloccata = await giorno({ prodotti: [scheda({ id: 'b', images: [foto('b')] })], statico: {}, teste: { [foto('b')]: [403, 'application/json', 80, ''] } });
  assert.equal(prob(bloccata, 'b', 'foto-rotta').gravita, 'grave', 'su Supabase un 403 è una foto rotta davvero');
});

test('«Ricorda» non scrive la memoria se Telegram risponde senza il numero del messaggio', async () => {
  const statico = {};
  const r = await giorno({ prodotti: [scheda({ id: 'a', stock: 0 })], statico, telegram: { ok: true } });
  assert.equal(r.manda, true);
  assert.match(r.ricorda.errore, /senza il numero del messaggio/);
  assert.equal(statico.ultime_chiavi, undefined);
});

test('un SILENZIO che copre le 7:20 rimanda il messaggio di un giorno, non per sempre', async () => {
  const statico = {};
  const p = [scheda({ id: 'a', stock: 0 })];
  const g1 = await giorno({ prodotti: p, statico, cfg: { SILENZIO: '6-9' } });
  assert.equal(g1.manda, false);
  const g2 = await giorno({ prodotti: p, statico, cfg: { SILENZIO: '6-9' }, adesso: giornoDopo(MARTEDI) });
  assert.equal(g2.manda, true);
  assert.equal(statico.rimandato_dal, null, 'mandato il messaggio, il rinvio si azzera');
});

test('il riepilogo del lunedì perso per Telegram giù parte il martedì', async () => {
  const statico = {};
  const p = [scheda({ id: 'g1', name: 'Torta 1 kg', category_id: DOL, attributes: { peso: '1 kg' } })];
  await giorno({ prodotti: p, statico, adesso: '2026-12-13T06:20:00Z' });
  const lun = await giorno({ prodotti: p, statico, adesso: '2026-12-14T06:20:00Z', telegram: 'errore' });
  assert.equal(lun.riepilogo, true);
  const mar = await giorno({ prodotti: p, statico, adesso: '2026-12-15T06:20:00Z' });
  assert.equal(mar.riepilogo, true);
  const mer = await giorno({ prodotti: p, statico, adesso: '2026-12-16T06:20:00Z' });
  assert.equal(mer.manda, false, 'partito il martedì, il mercoledì sta zitto');
});

test('IGNORA zittisce un falso allarme e lo dice in fondo', async () => {
  const r = await giorno({ prodotti: [scheda({ id: 'a', stock: 0 })], statico: {}, cfg: { IGNORA: 'a|in-vendita-senza-scorte' } });
  assert.equal(prob(r, 'a', 'in-vendita-senza-scorte'), undefined);
  assert.match(r.messaggio, /1 problema messo a tacere in Config/);
});

test('le regole del sito: prodotti vietati, contatti per comprare fuori, prezzi impossibili', async () => {
  const r = await giorno({ statico: {}, prodotti: [
    scheda({ id: 'v', name: 'Sigarette elettroniche usa e getta', category_id: AB }),
    scheda({ id: 'c', category_id: AB, description: 'Per ordini scrivete a ordini@bottega.it oppure chiamate il 347 123 4567, grazie.' }),
    scheda({ id: 'p', category_id: AB, price: 0.05 }),
  ] });
  assert.equal(prob(r, 'v', 'vietato').gravita, 'grave');
  assert.equal(prob(r, 'c', 'contatti').gravita, 'medio');
  assert.equal(prob(r, 'p', 'prezzo-impossibile').gravita, 'grave');
});

test('una scheda sola: «1 scheda», «1 ha»; un nome di 5.000 caratteri non riempie il messaggio', async () => {
  const r = await giorno({ prodotti: [scheda({ id: 'a', stock: 0, name: 'Pane '.repeat(1000) })], statico: {} });
  assert.match(r.messaggio, /Ho guardato 1 scheda di 1 negozio\. 1 ha qualcosa/);
  assert.equal(r.raggruppato, false);
  assert.ok(r.messaggio.length < 1500);
});

test('l’indizio dal testo non prende il pane di «per condire pane e verdure» (hummus vero del 9/12)', async () => {
  const r = await giorno({ statico: {}, prodotti: [scheda({ id: 'h', name: 'Hummus di ceci senza aglio biologico', category_id: D,
    description: 'Hummus di ceci biologico senza aglio, ricco di fibre e pronto al consumo. Ideale come antipasto, accompagnamento o per condire pane e verdure crude.',
    attributes: { peso: '200 g' } })] });
  assert.doesNotMatch(prob(r, 'h', 'allergeni-mancano').frase, /glutine/);
});

test('regole del sito allineate a mycity#433 (134464b): le scuse del sito valgono anche qui', async () => {
  const r = await giorno({ statico: {}, prodotti: [
    scheda({ id: 'arance', name: 'Arance tarocco di Sicilia', category_id: AB }),
    scheda({ id: 'pistola', name: 'Pistola professionale per silicone', category_id: AB }),
    scheda({ id: 'borsa', name: 'Borsa in pelle tabacco', category_id: AB }),
    scheda({ id: 'libro', name: 'Libro: l’eroina dei due mondi', category_id: AB }),
    scheda({ id: 'codice', category_id: AB, description: 'Ricambio originale, Art. 3456789012, compatibile con tutti i modelli della serie.' }),
    scheda({ id: 'grammo', category_id: AB, price: 0.05, unit: 'g' }),
    scheda({ id: 'cbd', name: 'Olio CBD 10%', category_id: AB }),
    scheda({ id: 'sex', name: 'Sex-toy in silicone', category_id: AB }),
    scheda({ id: 'minori', category_id: AB, description: 'Prodotto vietato ai minori di 18 anni, consegna con verifica dell’età.' }),
  ] });
  for (const id of ['arance', 'pistola', 'borsa', 'libro']) assert.equal(prob(r, id, 'vietato'), undefined, id);
  assert.equal(prob(r, 'codice', 'contatti'), undefined, 'un codice articolo non è un telefono');
  assert.equal(prob(r, 'grammo', 'prezzo-impossibile'), undefined, 'al grammo 5 centesimi è normale');
  for (const id of ['cbd', 'sex', 'minori']) assert.equal(prob(r, id, 'vietato').gravita, 'grave', id);
});
