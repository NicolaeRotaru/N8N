# Piano del Tropico del 5/12/2026: 5 contenuti con la forma della versione 3 dei video, ma senza voce né musica.
# Nicola, 5/12 sera: «i stessi contenuti della versione 3 però non video, ma contenuti grafica, immagini… oppure video però
# silenziosi», «dovevano essere creati per tropico latino»; temi: «il piano di dicembre»; immagini: «foto vere + ai».
# Forma della versione 3: la frase che aggancia nel primo secondo, una frase per scena, una chiamata sola alla fine.
# Temi dalle righe «idea» del piano di dicembre nel Calendario (lette il 5/12 alle 23:00): quiz «dal 1992» (6/12),
# vegetariano (11/12), nachos dal delicato al piccante (13/12), asporto su WhatsApp (16/12). Il reel della cena di Natale
# (12/12, riga nuova) viene dall'idea «Sere di festa: prenota il tuo tavolo» del 23/12, anticipata e senza orari delle feste.
# Fatti: sito eltropicolatino.it letto il 5/12 (dal 1992, palazzo del Settecento, due sale con oltre 100 posti, gruppi e cena
# aziendale, asporto su WhatsApp 331 217 3684 con «piatti, orario di ritiro, nome»); menu.html letto il 5/12 (8 piatti con la
# foglia vegetariana, 9 nachos coi segni piccante e molto piccante, «tutti anche in porzione piccola»); scheda Clienti (orari).
# Foto vere: fotografo del 14/11 (_MG_0267 bancone, 0286 parete col logo, 0292 drink al bancone, 0405 un piatto servito in sala)
# e studio 2015 (T73). Nessun nome di piatto sopra una foto. AI: la clip del portico con le luci, già pagata il 5/12 su vast.ai
# per MyCity (fotogrammi in clip/portico/), dichiarata con «Video creato con l'AI». Credito per foto AI nuove: finito.
# Video muti (muto=True): nessuna traccia audio.
import json
INDIR = "📍 Via Mazzini 77/A, Piacenza\n📞 Prenota: 0523 335932"
def didasc(testo, tag): return f"{testo}\n\n{INDIR}\n\n#eltropicolatino #piacenza {tag}"
VEG = '<span style="font:700 32px Testo;color:var(--secondo);margin-left:10px">vegetariano</span>'
GRANDE = lambda t: f'<span style="font-size:92px;font-family:Titoli;font-weight:800">{t}</span>'
FINE = ["Prenota il tavolo", GRANDE("0523 335932"), "Via Mazzini 77/A · Piacenza"]
P = []

# ---------- domenica 6/12, 19:00 · storia · quiz «da che anno?» (riga idea del piano) ----------
P.append(dict(tipo="storia", formato="storia", data_ora="2026-12-06 19:00", muto=True, copertina_t=1.0,
    scene=[dict(foto="0286", fx=62, d=2.3, lab="Da che anno siamo<br>in via Mazzini?", fs=84, y=1230, z0=1.0, z1=1.08),
           dict(foto="0267", fx=55, d=2.0, num="1992", lab="In un palazzo<br>del Settecento", y=820, z0=1.08, z1=1.0),
           dict(colore="nero", d=1.7, outro=FINE)]))

# ---------- venerdì 11/12, 19:00 · post · vegetariano (riga idea del piano, che era una storia) ----------
P.append(dict(tipo="post", data_ora="2026-12-11 19:00", modello="post-testo", colore="verde", fs=112, y=250, yl=640,
    titolo='Mangi vegetariano?<div style="font:700 44px/1.3 Testo;letter-spacing:0;margin-top:26px">Nel menu, otto piatti hanno la foglia:</div>',
    righe=[["1", "Burrito de verduras"], ["2", "Vegetables burger"], ["3", "Tortilla yerba buena"], ["4", "Guacamole"],
           ["5", "Quattro nachos: tipicos, del sol, palmeros e con verduras"]],
    didascalia=didasc("Mangi vegetariano? 🌿\nNel nostro menu otto piatti hanno la foglia: il burrito de verduras, il vegetables burger, la tortilla yerba buena, il guacamole e quattro nachos (tipicos, del sol, palmeros e con verduras).\nPer allergie e intolleranze chiedi al personale.\nIl menu intero è su eltropicolatino.it/menu.html", "#vegetariano #cucinamessicana"),
    primo_commento="Il tuo piatto vegetariano preferito? 👇"))

# ---------- sabato 12/12, 18:30 · reel muto · la cena di Natale (riga nuova) ----------
P.append(dict(tipo="reel", data_ora="2026-12-12 18:30", muto=True, copertina_t=1.0,
    scene=[dict(clip="portico", fotogrammi=105, vel=1.0, d=2.4, lab="Cena di Natale:<br>avete già un posto?", y=1250, ai="Video creato con l'AI"),
           dict(foto="0267", fx=50, d=2.6, lab="Con i colleghi<br>o con gli amici", y=1250, z0=1.0, z1=1.10),
           dict(foto="0286", fx=62, d=2.6, lab="Due sale,<br>oltre 100 posti", y=1250, z0=1.10, z1=1.0),
           dict(foto="0405", fx=38, d=2.6, lab="Piatti da dividere,<br>al centro del tavolo", y=1250, z0=1.0, z1=1.10),
           dict(foto="0292", fx=50, d=2.4, lab="E prima, l'aperitivo<br>dalle 18:30", y=1250, z0=1.10, z1=1.0),
           dict(colore="nero", d=3.4, outro=FINE)],
    didascalia=didasc("La cena di Natale, con i colleghi o con gli amici? 🎄\nAl Tropico ci sono due sale con oltre 100 posti, e piatti da dividere al centro del tavolo.\nL'aperitivo comincia alle 18:30. Per i gruppi puoi scriverci anche su WhatsApp: 331 217 3684.\nSiamo aperti da martedì a domenica, il lunedì è chiuso.\n(La prima scena, il portico con le luci, è un video creato con l'AI.)", "#cenadinatale #cenaaziendale"),
    primo_commento="Quanti siete? 👇"))

# ---------- domenica 13/12, 18:30 · carosello · nove nachos (riga idea del piano) ----------
P.append(dict(tipo="carosello", data_ora="2026-12-13 18:30",
    slide=[dict(modello="post-foto", foto="T73", titolo="Uno solo <em>è molto piccante</em>", sotto="Sono nove. Sfoglia e trova il tuo →", cont="1/5"),
           dict(modello="post-testo", colore="chiaro", titolo="Senza piccante", fs=110, y=330, yl=520, piede=False, cont="2/5", sotto="Il del pueblo ha i jalapeños solo se li chiedi.", ys=1010,
                righe=[["1", "Nachos blanco"], ["2", "Nachos del sol" + VEG], ["3", "Nachos con verduras" + VEG], ["4", "Nachos del pueblo"], ["5", "Nachos Jalisco"]]),
           dict(modello="post-testo", colore="giallo", titolo="Piccanti", fs=110, y=330, yl=520, piede=False, cont="3/5",
                righe=[["1", "Nachos tipicos" + VEG], ["2", "Nachos palmeros" + VEG], ["3", "Nachos del tigre"]],
                sotto="Il del tigre è coi frutti di mare.", ys=850),
           dict(modello="post-testo", colore="nero", titolo="Molto piccante:<br>uno solo", fs=110, y=330, piede=False, cont="4/5",
                sotto='<span style="font:800 70px/1.1 Titoli">Nachos Guanajuato</span><br><br>Pollo, salsa barbacoa, pomodori, prezzemolo e jalapeños.', ys=680),
           dict(modello="post-testo", colore="verde", titolo="Tu quale<br>scegli?", fs=140, y=330, piede=False, cont="5/5",
                sotto='Tutti anche in porzione piccola.<br><br><br>Prenota<br><span style="font:800 96px/1.1 Titoli;color:var(--accento)">0523 335932</span>', ys=720)],
    didascalia=didasc("Nove nachos, nove caratteri. 🌶️\nSenza piccante: blanco, del sol, con verduras, del pueblo e Jalisco.\nPiccanti: tipicos, palmeros e del tigre, coi frutti di mare.\nMolto piccante: uno solo, il Guanajuato.\nTutti anche in porzione piccola. Sfoglia e scegli il tuo.", "#nachos #cucinamessicana"),
    primo_commento="Tu quale prendi? 👇"))

# ---------- mercoledì 16/12, 18:30 · storia · asporto (riga idea del piano) ----------
P.append(dict(tipo="storia", formato="storia", data_ora="2026-12-16 18:30", muto=True, copertina_t=1.0,
    scene=[dict(foto="0278", fx=50, d=2.2, lab="Stasera resti<br>a casa?", fs=96, y=1150, z0=1.0, z1=1.08),
           dict(colore="giallo", d=2.1, lab="Il Tropico<br>si ordina<br>da asporto", fs=96, sotto="Lo ritiri tu, in via Mazzini 77/A", y=640),
           dict(colore="nero", d=1.7, outro=["Scrivici su WhatsApp", GRANDE("331 217 3684"), "Piatti, orario di ritiro e nome"])]))

for x in P:
    d, o = x["data_ora"].split(" ")
    x["id"] = x.pop("id_riga", None) or "tropico-latino-" + d.replace("-", "") + "-" + o.replace(":", "")
P.sort(key=lambda x: x["data_ora"])
json.dump(P, open("piano.json", "w"), ensure_ascii=False, indent=1)
from collections import Counter
ids = Counter(x["id"] for x in P)
print(len(P), dict(Counter(x["tipo"] for x in P)), "doppioni:", [k for k, v in ids.items() if v > 1])
