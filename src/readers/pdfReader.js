import * as pdfjs from 'pdfjs-dist';
import { createWorker } from 'tesseract.js';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

function extractPageText(items) {
  const parts = [];
  let previousY = null;
  let previousX = null;
  for (const item of items) {
    const value = String(item.str || '').replace(/\s+/g, ' ').trim();
    if (!value) continue;
    const x = Number(item.transform?.[4]);
    const y = Number(item.transform?.[5]);
    if (previousY !== null && Number.isFinite(y) && Math.abs(y - previousY) > 2.5) {
      parts.push('\n');
    } else if (parts.length && !String(parts.at(-1)).endsWith(' ') && !String(parts.at(-1)).endsWith('\n')) {
      // Colonne/tabelle: separa celle lontane sulla stessa riga.
      const gap = Number.isFinite(x) && Number.isFinite(previousX) ? x - previousX : 0;
      parts.push(gap > 55 ? '  ' : ' ');
    }
    parts.push(value);
    previousY = Number.isFinite(y) ? y : previousY;
    previousX = Number.isFinite(x) ? x + Number(item.width || 0) : previousX;
  }
  return parts.join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\bO\s+GGETTO\s*:/gi, 'OGGETTO:')
    .trim();
}

function needsOcr(text) {
  if (text.replace(/\s/g, '').length < 45) return true;
  const letters = (text.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/g) || []).length;
  const weird = (text.match(/[�□■◆]/g) || []).length;
  return letters < 35 || weird > Math.max(8, letters * 0.08);
}

export async function readPdf(file, onProgress = () => {}) {
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  let ocrWorker;
  try {
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      let text = extractPageText(content.items);
      if (needsOcr(text)) {
        ocrWorker ||= await createWorker('ita', 1, {
          workerPath: '/tesseract/worker.min.js',
          corePath: '/tesseract/tesseract-core-simd-lstm.wasm.js',
          langPath: '/tesseract/lang',
          gzip: true,
          logger: status => {
            if (status.status === 'recognizing text') {
              const pageProgress = ((i - 1) + (status.progress || 0)) / pdf.numPages;
              onProgress(Math.round(pageProgress * 100));
            }
          }
        });
        await ocrWorker.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
        const ocrText = (await ocrWorker.recognize(canvas)).data.text.trim();
        if (ocrText.length > text.length) text = ocrText;
      } else {
        onProgress(Math.round((i / pdf.numPages) * 100));
      }
      pages.push(text);
    }
  } finally {
    if (ocrWorker) await ocrWorker.terminate();
  }
  return pages.join('\n\n');
}
