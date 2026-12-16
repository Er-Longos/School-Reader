# Relazione tecnica - School Reader

> Bozza da copiare nel Google Doc e personalizzare con nome, classe, link GitHub, link Vercel e screenshot dell'app.

## 1. Contesto e problematica

L'Istituto Belluzzi da Vinci comunica circolari e impegni soprattutto tramite PDF pubblicati su Argo e messaggi Gmail. Per docenti e studenti questo comporta tre problemi: i documenti sono sparsi, le informazioni importanti (data, orario, luogo, scadenza, destinatari) non sono immediatamente visibili e gli impegni devono essere ricopiati a mano nel calendario.

School Reader è una web app calendar in formato PWA che importa circolari e comunicazioni, ne estrae le informazioni principali con regole locali senza AI e le presenta in una scheda leggibile e in un calendario mensile.

## 2. Obiettivi

- Ridurre il tempo necessario per capire una circolare.
- Distinguere evento e scadenza.
- Controllare se una comunicazione riguarda la propria classe o i docenti.
- Consultare gli impegni in calendario ed esportarli in formato `.ics`.
- Funzionare anche offline e senza inviare i documenti a server esterni.

## 3. Tecnologie utilizzate

- HTML, CSS e JavaScript.
- Vite per sviluppo e build.
- vite-plugin-pwa e Workbox per manifest, service worker, cache e installazione.
- PDF.js per i PDF con testo selezionabile.
- Tesseract.js con modello italiano per OCR di immagini, screenshot e PDF scannerizzati.
- Mammoth.js per i documenti DOCX.
- IndexedDB per salvare documenti e impegni manuali sul dispositivo.
- Formato iCalendar `.ics` per Google Calendar e altri calendari.
- GitHub per il codice e Vercel per la pubblicazione.

Non vengono usati servizi di intelligenza artificiale, API di riepilogo o token: l'elaborazione è deterministica e avviene nel browser.

## 4. Architettura

L'app è divisa in moduli con responsabilità separate:

- **Lettori** (`src/readers/`): trasformano PDF, immagini, DOCX, HTML e testo in testo semplice. I lettori più pesanti vengono caricati solo quando servono.
- **Normalizzazione** (`textNormalizer.js`): corregge a capo e spazi, ricompone l'oggetto su più righe ed estrae destinatari e allegati.
- **Descrizione breve** (`summaryExtractor.js`): seleziona frasi complete con un punteggio basato su azione, data, attività, luogo e oggetto.
- **Date e impegni** (`dateExtractor.js`): riconosce date italiane e numeriche, orari, intervalli, luoghi, eventi, scadenze e tabelle dei consigli di classe.
- **Analisi circolare** (`circolareAnalyzer.js`): unisce i risultati in una scheda strutturata.
- **Pertinenza** (`classRelevance.js`): confronta destinatari e classi con il profilo scelto dall'utente.
- **Calendario ed esportazione** (`main.js`, `calendarExport.js`): vista mensile, prossimi impegni, correzione manuale ed export `.ics`.
- **Archivio locale** (`storage.js`): documenti e impegni manuali in IndexedDB.

## 5. Descrizione breve senza AI

La prima versione tagliava la descrizione a 125 caratteri e poteva perdere le informazioni giuste. La versione migliorata:

1. esclude intestazione, protocollo, contatti, firme e formule generiche;
2. ricompone le righe spezzate dal PDF o dall'OCR;
3. assegna un punteggio alle frasi complete in base a azione richiesta, data/orario, attività, luogo, destinatari e parole dell'oggetto;
4. sceglie fino a tre frasi non duplicate, per circa 340 caratteri;
5. per le frasi troppo lunghe seleziona clausole complete, senza tagliare parole;
6. conserva classi e destinatari, perché sono informazioni essenziali.

Il risultato è estrattivo: le frasi provengono dalla circolare originale e possono essere verificate nel testo completo mostrato nell'app.

## 6. Calendario e gestione degli impegni

Ogni documento può generare più impegni e scadenze. La data del protocollo non viene scambiata per l'evento; “entro il...” viene classificato come scadenza, mentre riunioni, uscite, assemblee e consigli sono eventi. Gli orari di ritrovo e rientro possono completare l'evento anche se si trovano nella frase successiva.

La vista calendario mostra il mese, il numero di impegni per giorno, gli impegni del giorno selezionato e i prossimi impegni. L'utente può aggiungere o correggere manualmente un impegno ed esportare uno o più eventi `.ics`.

## 7. PWA e privacy

Il manifest e il service worker rendono l'app installabile e utilizzabile offline dopo il primo caricamento. Anche worker OCR, motore WebAssembly e modello italiano vengono messi in cache.

I documenti non vengono caricati su un server applicativo: restano nel browser e in IndexedDB. Vercel consegna soltanto i file statici dell'app.

## 8. Test effettuati

Sono presenti test automatici (`npm test`) su:

- oggetto su due righe, destinatari e descrizione completa;
- distinzione tra data del protocollo, scadenza ed evento;
- frase molto lunga senza taglio a metà parola;
- tabella dei consigli di classe con intervalli come `3A-C`;
- anno implicito per una data di gennaio citata in una circolare di dicembre.

La build di produzione (`npm run build`) genera manifest PWA e service worker.

## 9. Limiti e possibili sviluppi

- Il collegamento diretto ad Argo/Gmail richiederebbe API e credenziali ufficiali della scuola; attualmente si importano file o testo incollato.
- Il formato Word `.doc` deve essere convertito in `.docx` o PDF.
- OCR e regole possono sbagliare su documenti irregolari: sono previsti testo completo, avviso “da verificare” e correzione manuale.
- Sviluppi futuri: account istituzionali, sincronizzazione tra dispositivi, notifiche, integrazione ufficiale con Argo/Google Calendar e pannello per la segreteria.

## 10. Link e consegne

- Repository GitHub: [inserire link]
- App pubblicata su Vercel: [inserire link]
- Video dimostrativo (max 2 minuti): [inserire link]
