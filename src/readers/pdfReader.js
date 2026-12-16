import * as pdfjs from 'pdfjs-dist';
import { createWorker } from 'tesseract.js';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

function extractPageText(items) {
  const parts = [];
  let previousY = null;
  for (const item of items) {
    const value = String(item.str || '').replace(/\s+/g, ' ').trim();
    if (!value) continue;
    const y = Number(item.transform?.[5]);
    if (previousY !== null && Number.isFinite(y) && Math.abs(y - previousY) > 2.5) parts.push('\n');
    else if (parts.length && !String(parts.at(-1)).endsWith(' ') && !String(parts.at(-1)).endsWith('\n')) parts.push(' ');
    parts.push(value);
    previousY = Number.isFinite(y) ? y : previousY;
  }
  return parts.join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/\bO\s+GGETTO\s*:/gi, 'OGGETTO:').trim();
}

function needsOcr(text) {
  if (text.replace(/\s/g, '').length < 45) return true;
  const letters = (text.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/g) || []).length;
  const weird = (text.match(/[�□■◆]/g) || []).length;
  return letters < 35 || weird > Math.max(8, letters * 0.08);
}

export async function readPdf(file) {
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  let ocrWorker;
  try {
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    let text = extractPageText(content.items);
    if (needsOcr(text)) {
      ocrWorker ||= await createWorker('ita', 1, {
        workerPath: '/tesseract/worker.min.js',
        corePath: '/tesseract/tesseract-core-simd-lstm.wasm.js',
        langPath: '/tesseract/lang',
        gzip: true
      });
      await ocrWorker.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
      const ocrText = (await ocrWorker.recognize(canvas)).data.text.trim();
      if (ocrText.length > text.length) text = ocrText;
    }
    pages.push(text);
  }
  } finally {
    if (ocrWorker) await ocrWorker.terminate();
  }
  return pages.join('\n\n');
}
