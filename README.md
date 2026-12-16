# School Reader

Lettore PWA offline-first per circolari e documenti scolastici. Il progetto elabora i file nel browser e conserva testo e metadati in IndexedDB: non carica documenti su server.

## Formati nella prima versione

- PDF con testo selezionabile: PDF.js
- PNG, JPG, WEBP, BMP e screenshot: Tesseract.js OCR in italiano
- DOCX: Mammoth.js
- TXT, MD e HTML: lettura nativa del browser

Le date in formato numerico e italiano e gli orari `HH:MM` sono riconosciuti da regole JavaScript. Le informazioni principali usano frasi complete della circolare, ricomponendo anche l’oggetto quando va a capo. Worker OCR, motore WebAssembly e modello italiano vengono copiati nel build e messi nella cache PWA. Per PDF scannerizzati, il lettore prova prima il testo incorporato e applica OCR alle pagine prive di testo o con testo illeggibile.

## Avvio

```bash
npm install
npm run dev
```

Per generare il sito statico: `npm run build`; i file pubblicabili sono in `dist/`.

## File principali

- `index.html`: pagina iniziale dell’app.
- `vite.config.js`: build Vite, service worker e manifest PWA.
- `src/main.js`: interfaccia, import file e coordinamento.
- `src/readers/`: estrattori per PDF, immagini, DOCX e testo.
- `src/services/dateExtractor.js`: regole locali per date e orari.
- `src/database/storage.js`: archivio locale IndexedDB.
- `src/styles/style.css`: stile adattabile a mobile e desktop.

## Vercel

Collega la repository GitHub `School-Reader` a Vercel e usa il preset Vite, comando `npm run build` e cartella di output `dist`. L’hosting consegna i file dell’app; i documenti degli utenti vengono elaborati nel browser.
