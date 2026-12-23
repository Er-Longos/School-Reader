# School Reader

PWA per leggere le circolari del Belluzzi da Vinci, trovare le informazioni principali e trasferire gli impegni al calendario. Vercel serve l’app, non elabora né riceve i documenti.

## Come si usa

1. Scarica una circolare da Argo o da Gmail e aprila in School Reader.
2. Indica un destinatario (per esempio `2B` o `Docenti`). L’app mostra l’oggetto della circolare, i passaggi principali, il testo completo e le date riconosciute.
3. Controlla la data sul documento. Premi **Aggiungi al calendario** per tenerlo sul sito, oppure **Scarica .ics** per importarlo in un’altra app calendario.

In fondo alla pagina c’è un unico **calendario**: contiene gli impegni che aggiungi dalle circolari con **Aggiungi al calendario**, e restano disponibili anche se elimini la circolare originale. I periodi (per esempio “dal 7 al 19 gennaio”) compaiono su tutti i giorni con lo stesso colore. Usa le frecce per cambiare mese e seleziona un giorno evidenziato per vedere gli impegni. **Scarica tutti (.ics)** esporta tutto il calendario in un unico file, anche se gli impegni sono su più mesi.

Su iPhone puoi importare un .ics anche aprendolo da Mail. Per Google Calendar, importa il file da **Impostazioni → Importazione ed esportazione** sul computer; gli impegni vengono sincronizzati sul telefono con lo stesso account. School Reader non sincronizza automaticamente i calendari esterni.

Argo e Gmail sono fonti dei file: questa versione non accede agli account, non legge automaticamente la posta e non sincronizza il calendario. Per il portale scolastico si può aggiungere un link alla PWA HTTPS; questa versione non modifica il portale.

## Formati e lettura senza servizi di IA

| Formato | Lettura |
| --- | --- |
| PDF con testo selezionabile | PDF.js, mantenendo le righe del testo |
| PDF scannerizzato, PNG, JPG, WEBP, BMP | OCR classico in italiano (Tesseract.js, modalità `OEM.TESSERACT_ONLY`, non LSTM), nel browser |
| Word `.docx` | Mammoth.js, mantenendo il testo delle celle; per i vecchi file `.doc` serve una conversione |
| TXT, MD, HTML | Lettura locale; per HTML si estrae solo testo, senza aprire collegamenti o caricare immagini |

Titolo, sintesi, destinatari e date sono ricavati con regole JavaScript. L’anno scritto nella data di un evento prevale; se manca, si usa come riferimento la data della circolare o, se non riconosciuta, quella d’importazione. Questa è una stima: controllare sempre date, orari e sigle. Scansioni poco nitide, scrittura a mano e impaginazioni complesse possono dare risultati incompleti.

## PWA, dati e pubblicazione

La PWA include un manifest e un service worker. Dopo il primo caricamento online e il completamento della cache, funzionano offline anche PDF.js e l’OCR. Il browser conserva sul dispositivo testo e metadati in IndexedDB; il pulsante **Elimina** rimuove il documento dall’archivio. I documenti non si sincronizzano tra dispositivi.

```bash
npm ci
npm test
npm run dev
npm run build
npm run preview
```

Per provare il funzionamento offline usare il **build** con `npm run preview`, non il server di sviluppo. Aprire l’app online, attendere il service worker, disattivare la rete e provarne la riapertura, l’importazione di un’immagine e l’esportazione calendario.

Su Vercel: preset Vite, comando `npm run build`, cartella di output `dist`. I push sul ramo della PR generano una preview separata dalla produzione.

## File principali

- `src/main.js`: interfaccia, importazione e visualizzazione.
- `src/readers/`: PDF, immagini, Word e testo.
- `src/services/`: oggetto, sintesi, destinatari, date ed esportazione ICS.
- `src/database/storage.js`: archivio locale.
- `vite.config.js`: manifest e cache della PWA.
- `test/circolari.test.js`: casi di regressione con circolari fittizie.


## Funzioni principali

- Lettura di PDF, immagini (OCR con preparazione automatica degli screenshot), DOCX, TXT, MD e HTML, anche più file insieme.
- Parsing a regole (nessuna AI): date, orari, luoghi, scadenze, periodi e tabelle dei turni.
- Pertinenza per classe, anno, sezione o docenti, con motivazione.
- Categorie degli impegni, ricerca nei documenti, "Prossimi impegni" con conto alla rovescia.
- Modifica degli eventi, inserimento manuale, calendario e export `.ics` (anche periodi di più giorni).
- Backup e ripristino dei dati in JSON, installazione come PWA, uso offline.
- CI con GitHub Actions (`npm test` e `npm run build`).

Documentazione: [`docs/ARCHITETTURA.md`](docs/ARCHITETTURA.md) e [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md).
