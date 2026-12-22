# School Reader – architettura

App web statica (PWA), senza backend e **senza AI**: la lettura dei documenti usa librerie
deterministiche e l'interpretazione del testo è fatta con regole JavaScript (regex e euristiche).

```mermaid
flowchart LR
  F[File: PDF / DOCX / immagine / TXT] --> R[Reader]
  R -->|PDF con testo| P[pdf.js]
  R -->|PDF scansionato o immagine| O[Preparazione immagine + Tesseract OCR]
  R -->|DOCX| M[mammoth]
  P & O & M --> T[Testo]
  T --> A[Parsing a regole]
  A --> E[Eventi: date, orari, luoghi, scadenze, periodi]
  A --> C[Pertinenza per classe]
  A --> K[Titolo, punti chiave, categoria]
  E & C & K --> U[Interfaccia]
  U --> D[(IndexedDB)]
  U --> I[Export .ics]
  U --> B[Backup / ripristino JSON]
```

## Moduli principali

| Modulo | Responsabilità |
|---|---|
| `readers/*` | Estrazione del testo dai file. Lettori caricati solo quando servono (lazy). |
| `readers/imagePrep.js` | Ingrandimento e contrasto degli screenshot piccoli prima dell'OCR. |
| `services/dateExtractor.js` | Date, orari, periodi ("dal 7 al 19 gennaio"), scadenze, tabelle dei turni; scarta la data di emissione. |
| `services/classRelevance.js` | Pertinenza rispetto a classe, anno, sezione o docenti; numeri romani ed errori OCR. |
| `services/categories.js` | Categoria dell'impegno (uscita, riunione, scadenza, sospensione…). |
| `services/noticeTitle.js`, `summaryExtractor.js` | Titolo e informazioni principali. |
| `services/upcoming.js` | "Prossimi impegni" con conto alla rovescia. |
| `services/search.js` | Ricerca nei documenti salvati (ignora accenti e maiuscole). |
| `services/backup.js` | Backup e ripristino JSON con validazione. |
| `services/calendarExport.js` | File `.ics` (VTIMEZONE Europe/Rome, eventi di più giorni). |
| `database/storage.js` | IndexedDB: documenti e impegni. |

## Requisiti → dove sono soddisfatti

| # | Requisito | Dove |
|---|---|---|
| R1 | Leggere PDF, Word, immagini | `readers/` |
| R2 | Nessuna AI | OCR Tesseract classico + regole JS (`services/`) |
| R3 | Estrarre date, orari, luoghi | `dateExtractor.js` |
| R4 | Calendario degli impegni | `savedCalendarView.js`, `upcoming.js` |
| R5 | Filtrare per classe | `classRelevance.js` |
| R6 | Gestione manuale degli eventi | form "Aggiungi evento a mano", pulsante "Modifica" |
| R7 | Esportare nel calendario del telefono | `calendarExport.js` |
| R8 | PWA installabile e offline | `vite.config.js` (manifest, service worker) |
| R9 | Dati solo sul dispositivo | IndexedDB, backup JSON |
| R10 | Pubblicazione GitHub/Vercel con CI | `.github/workflows/ci.yml`, Vercel |

## Test

`npm test` esegue i test automatici con `node:test` su parsing, pertinenza, OCR, categorie,
ricerca, backup ed export. Le circolari di prova includono testi reali dell'istituto.
