# Piano del Tropico del 5/12/2026: 5 contenuti con la forma della versione 3 dei video, ma senza voce né musica.
# Nicola, 5/12 sera: «i stessi contenuti della versione 3 però non video, ma contenuti grafica, immagini… oppure video però
# silenziosi», «dovevano essere creati per tropico latino»; temi: «il piano di dicembre»; immagini: «foto vere + ai».
# Forma della versione 3: la frase che aggancia nel primo secondo, una frase per scena, una chiamata sola alla fine.
# Temi dalle righe «idea» del piano di dicembre nel Calendario (lette il 5/12 alle 23:00): quiz «dal 1992» (6/12),
# vegetariano (11/12), nachos dal delicato al piccante (13/12), asporto su WhatsApp (16/12). Il reel della cena di Natale
# (riga nuova, prima il 12/12 e poi anticipata al 9/12) viene dall'idea «Sere di festa: prenota il tuo tavolo» del 23/12, anticipata e senza orari delle feste.
# Fatti: sito eltropicolatino.it letto il 5/12 (dal 1992, palazzo del Settecento, due sale con oltre 100 posti, gruppi e cena
# aziendale, asporto su WhatsApp 331 217 3684 con «piatti, orario di ritiro, nome»); menu.html letto il 5/12 (8 piatti con la
# foglia vegetariana, 9 nachos coi segni piccante e molto piccante, «tutti anche in porzione piccola»); scheda Clienti (orari).
# Foto vere: fotografo del 14/11 (_MG_0267 bancone, 0286 parete col logo, 0292 drink al bancone, 0437 e 0449 mani che portano un piatto;
# 0437v = la foto intera su un fondo sfocato, per avere le mani in verticale)
# e studio 2015 (T73). Nessun nome di piatto sopra una foto. AI: la clip del portico con le luci, già pagata il 5/12 su vast.ai
# per MyCity (fotogrammi in clip/portico/), dichiarata con «Video creato con l'AI». Credito per foto AI nuove: finito.
# Video muti (muto=True): nessuna traccia audio.
import json
INDIR = "📍 Via Mazzini 77/A, Piacenza\n📞 Prenota: 0523 335932"
def didasc(testo, tag): return f"{testo}\n\n{INDIR}\n\n#eltropicolatino #piacenza {tag}"
VEG = '<span style="font:700 36px Testo;color:var(--secondo);margin-left:10px">vegetariano</span>'
VEG_SCURO = '<span style="font:700 36px Testo;color:var(--scuro);margin-left:10px">vegetariano</span>'  # sul giallo il verde non si legge (3,3 a 1)
GRANDE = lambda t: f'<span style="font-size:92px;font-family:Titoli;font-weight:800">{t}</span>'
FINE = ["Prenota il tavolo", GRANDE("0523 335932"), "Via Mazzini 77/A · Piacenza"]
P = []
# Secondo giro (6/12 00:20), dopo il giudizio del direttore creativo: frase e foto si parlano, il Jalisco va fra i piccanti
# (col chile con carne, che il menu segna «piccante» in tutti gli altri piatti), una chiamata sola, numeri più a lungo a schermo.

# ---------- domenica 6/12, 19:00 · storia · quiz «da che anno?» (riga idea del piano) ----------
P.append(dict(tipo="storia", formato="storia", data_ora="2026-12-06 19:00", muto=True, copertina_t=1.0,
    scene=[dict(foto="0286", fx=62, d=3.0, lab="Da che anno siamo<br>in via Mazzini?", fs=84, y=1230, z0=1.0, z1=1.08, senza_logo=True),
           dict(foto="0267", fx=55, d=2.2, num="1992", lab="In un palazzo<br>del Settecento", y=820, z0=1.08, z1=1.0, senza_logo=True),
           dict(colore="nero", d=2.8, outro=FINE)]))

# ---------- venerdì 11/12, 19:00 · carosello di 2 · vegetariano (riga idea del piano, che era una storia) ----------
P.append(dict(tipo="carosello", data_ora="2026-12-11 19:00",
    slide=[dict(modello="post-testo", colore="verde", titolo="C'è un<br>vegetariano<br>nel gruppo?", fs=132, y=330, piede=False, cont="1/2",
                sotto="Al Tropico ne trova otto. Sfoglia →", ys=900),
           dict(modello="post-testo", colore="chiaro", titolo="Otto piatti<br>vegetariani", fs=104, y=300, yl=560, fsr=56, cont="2/2",
                righe=[["", "Burrito de verduras"], ["", "Vegetables burger"], ["", "Tortilla yerba buena"], ["", "Guacamole (contorno)"],
                       ["", "Quattro nachos: tipicos, del sol, palmeros e con verduras"]])],
    didascalia=didasc("C'è un vegetariano nel gruppo? 🌿\nNel nostro menu otto piatti sono vegetariani: il burrito de verduras, il vegetables burger, la tortilla yerba buena, il guacamole come contorno e quattro nachos (tipicos, del sol, palmeros e con verduras).\nPer allergie e intolleranze chiedi al personale.\nIl menu intero è su eltropicolatino.it/menu.html", "#vegetariano #cucinamessicana"),
    primo_commento="Il tuo piatto vegetariano preferito? 👇"))

# ---------- mercoledì 9/12, 19:15 · reel muto · la cena di Natale (riga nuova, anticipata dal 12/12) ----------
P.append(dict(tipo="reel", data_ora="2026-12-09 19:15", muto=True,
    copertina=dict(foto="0437v", lab="Cena di Natale:<br>avete già un posto?", y=1330, z0=1.0, z1=1.0),
    scene=[dict(clip="portico", fotogrammi=105, vel=1.0, d=2.4, lab="Cena di Natale:<br>avete già un posto?", y=1250, ai="Video creato con l'AI", senza_logo=True),
           dict(foto="0437v", d=2.6, lab="Con i colleghi<br>o con gli amici", y=1330, z0=1.0, z1=1.08),
           dict(colore="giallo", d=2.4, lab="Due sale,<br>oltre 100 posti", fs=100, y=760),
           dict(foto="T63v", d=2.6, lab="Piatti da dividere,<br>al centro del tavolo", y=1330, z0=1.0, z1=1.10),
           dict(foto="0292", fx=50, d=2.4, lab="E prima, l'aperitivo<br>dalle 18:30", y=1250, z0=1.10, z1=1.0),
           dict(colore="nero", d=3.6, outro=["Per i gruppi,<br>scrivici su WhatsApp", GRANDE("331 217 3684"), "Quanti siete e che giorno"])],
    didascalia=didasc("La cena di Natale, con i colleghi o con gli amici? 🎄\nAl Tropico ci sono due sale con oltre 100 posti, e piatti da dividere al centro del tavolo.\nPer i gruppi scrivici su WhatsApp, al 331 217 3684: dicci quanti siete e che giorno.\nL'aperitivo comincia alle 18:30. Siamo aperti da martedì a domenica, il lunedì è chiuso.\n(La prima scena, il portico con le luci, è un video creato con l'AI.)", "#cenadinatale #cenaaziendale"),
    primo_commento="Quanti siete? 👇"))

# ---------- domenica 13/12, 18:30 · carosello · nove nachos (riga idea del piano) ----------
P.append(dict(tipo="carosello", data_ora="2026-12-13 18:30",
    slide=[dict(modello="post-foto", foto="T73", titolo="Quanto piccante <em>lo vuoi?</em>", sotto="Sono nove. Sfoglia e trova il tuo →", cont="1/5"),
           dict(modello="post-testo", colore="chiaro", titolo="Delicati", fs=120, y=330, yl=540, fsr=58, piede=False, cont="2/5",
                righe=[["1", "Nachos blanco"], ["2", "Nachos del sol" + VEG], ["3", "Nachos con verduras" + VEG], ["4", "Nachos del pueblo"]],
                sotto="Del pueblo: jalapeños solo se li chiedi.", ys=1010),
           dict(modello="post-testo", colore="giallo", titolo="Piccanti", fs=120, y=330, yl=540, fsr=64, piede=False, cont="3/5",
                righe=[["1", "Nachos tipicos" + VEG_SCURO], ["2", "Nachos palmeros" + VEG_SCURO], ["3", "Nachos del tigre"], ["4", "Nachos Jalisco"]],
                sotto="Del tigre: coi frutti di mare.<br>Jalisco: col chile con carne.", ys=1010),
           dict(modello="post-testo", colore="nero", titolo="Molto piccante:<br>uno solo", fs=110, y=330, piede=False, cont="4/5",
                sotto='<span style="font:800 70px/1.1 Titoli">Nachos Guanajuato</span><br><br>Pollo, salsa barbacoa, pomodori, prezzemolo e jalapeños.', ys=680),
           dict(modello="post-testo", colore="verde", titolo="Scegli il tuo,<br>poi prenota", fs=124, y=330, piede=False, cont="5/5",
                sotto='Tutti anche in porzione piccola.<br><br><br><span style="font:800 96px/1.1 Titoli;color:var(--accento)">0523 335932</span>', ys=720)],
    didascalia=didasc("Nove nachos, nove caratteri. 🌶️\nDelicati: blanco, del sol, con verduras e del pueblo (i jalapeños solo se li chiedi).\nPiccanti: tipicos, palmeros, del tigre coi frutti di mare e Jalisco col chile con carne.\nMolto piccante: uno solo, il Guanajuato.\nTutti anche in porzione piccola. Sfoglia e scegli il tuo.", "#nachos #cucinamessicana"),
    primo_commento="Tu quale prendi? 👇"))

# ---------- mercoledì 16/12, 18:30 · storia · asporto (riga idea del piano) ----------
P.append(dict(tipo="storia", formato="storia", data_ora="2026-12-16 18:30", muto=True, copertina_t=1.0,
    scene=[dict(foto="0449", fx=50, d=2.4, lab="Stasera resti<br>a casa?", fs=96, y=1150, z0=1.0, z1=1.08),
           dict(colore="giallo", d=2.2, lab="Il Tropico<br>da asporto", fs=110, y=700),
           dict(colore="nero", d=3.2, outro=["Scrivici su WhatsApp", GRANDE("331 217 3684"), "Poi lo ritiri in via Mazzini 77/A"])]))

for x in P:
    d, o = x["data_ora"].split(" ")
    x["id"] = x.pop("id_riga", None) or "tropico-latino-" + d.replace("-", "") + "-" + o.replace(":", "")
P.sort(key=lambda x: x["data_ora"])
json.dump(P, open("piano.json", "w"), ensure_ascii=False, indent=1)
from collections import Counter
ids = Counter(x["id"] for x in P)
print(len(P), dict(Counter(x["tipo"] for x in P)), "doppioni:", [k for k, v in ids.items() if v > 1])
