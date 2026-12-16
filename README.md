# School Reader

Web app calendar in formato **PWA** per l'Istituto Belluzzi da Vinci: aiuta docenti e studenti a leggere circolari e comunicazioni, capire subito le informazioni principali e consultare impegni e scadenze in un calendario.

I documenti vengono elaborati **nel browser** e salvati in IndexedDB sul dispositivo. La lettura e la descrizione breve **non usano AI, API esterne o token**: sono regole JavaScript deterministiche, verificabili nel codice e nei test.

## Funzioni

- Importazione di più file: PDF, PNG/JPG/WEBP/BMP, DOCX, TXT, MD e HTML.
- Incolla del testo di una mail Gmail o di una comunicazione copiata da Argo.
- PDF con testo selezionabile tramite PDF.js; OCR italiano locale con Tesseract.js per immagini, screenshot e PDF scannerizzati.
- Scheda strutturata della circolare: oggetto, destinatari, descrizione breve, quando, dove, scadenza, azione richiesta e allegati.
- Descrizione breve con frasi complete (massimo circa 340 caratteri): non taglia le parole e non rimuove classi/destinatari rompendo le frasi.
- Riconoscimento separato di **impegni** e **scadenze**, con orari, intervalli, luogo e segnalazione “da verificare” quando la data è incerta.
- Controllo di pertinenza per classe, anno, sezione o docenti.
- Calendario mensile, prossimi impegni, impegni manuali e correzione manuale dei dati estratti.
- Esportazione `.ics` di un impegno o di tutti gli impegni futuri, importabile in Google Calendar.
- Ricerca nei documenti salvati, tema chiaro/scuro, funzionamento offline e installazione come PWA.
- Esempio incorporato per provare subito l'app durante la presentazione.

## Come viene costruita la descrizione breve

1. Il testo viene normalizzato: a capo, spazi, oggetto su più righe e frequenti errori OCR.
2. Vengono esclusi intestazione, protocollo, contatti, firme e formule generiche.
3. Ogni frase completa riceve un punteggio in base a azione richiesta, data/orario, attività, luogo, destinatari e parole dell'oggetto.
4. Vengono scelte fino a tre frasi complete e non duplicate, rimesse nell'ordine originale.
5. Se una frase è troppo lunga, vengono selezionate clausole complete contenenti azione e data; non viene mai tagliata a metà parola.

## Limiti dichiarati

- Non esiste un collegamento diretto ad Argo o Gmail: servirebbero API/credenziali della scuola. Per questo l'app importa file oppure testo incollato.
- Il vecchio formato Word `.doc` non è leggibile in modo affidabile nel browser: va salvato come `.docx` o PDF.
- OCR ed estrazione con regole possono sbagliare su documenti molto irregolari; per questo testo completo, correzione manuale e avviso “da verificare” restano sempre disponibili.

## Avvio e verifiche

```bash
npm install
npm run dev
npm test
npm run build
```

La build pubblicabile viene creata in `dist/`. Su Vercel usare preset **Vite**, comando `npm run build` e output `dist`.

## Struttura principale

- `src/main.js`: interfaccia, calendario, importazione e coordinamento.
- `src/readers/`: lettori PDF, immagini/OCR, DOCX e testo/HTML, caricati solo quando servono.
- `src/services/textNormalizer.js`: pulizia del testo, oggetto, destinatari e allegati.
- `src/services/summaryExtractor.js`: descrizione breve estrattiva senza AI.
- `src/services/dateExtractor.js`: impegni, scadenze, orari e luoghi.
- `src/services/circolareAnalyzer.js`: scheda strutturata della circolare.
- `src/services/classRelevance.js`: pertinenza per classe/docenti.
- `src/services/calendarExport.js`: esportazione iCalendar `.ics`.
- `src/database/storage.js`: archivio locale IndexedDB.
- `tests/`: casi di prova automatici.
- `docs/RELAZIONE-TECNICA.md`: bozza pronta da copiare nel Google Doc.
- `docs/SCALETTA-VIDEO.md`: scaletta per il video di massimo 2 minuti.

## Ritorno alla versione precedente

La versione originale è il commit `ef127c7655790c1e2f2d857d7ee430d6fe42b5c2`. Le migliorie sono sviluppate su un branch separato (`miglioramento-circolari`) e il branch `backup/originale-2026-12-16` conserva il punto di partenza: finché le modifiche non vengono unite a `main`, la versione precedente resta intatta e ripristinabile.
