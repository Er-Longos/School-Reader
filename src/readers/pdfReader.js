import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createLocalOcr } from './imageReader.js';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

function extractPageText(items) {
  let text = '';
  let previous;
  for (const item of items) {
    if (typeof item.str !== 'string' || !item.transform) continue;
    const value = item.str.replace(/\s+/g, ' ');
    const [x, y] = item.transform.slice(4, 6);
    if (previous && !text.endsWith('\n')) {
      const rowChanged = Math.abs(y - previous.y) > Math.max(2.5, (item.height || 0) * 0.4) || x < previous.x - 6;
      if (rowChanged) text += '\n';
      else if (x - (previous.x + previous.width) > Math.max(1, (item.height || 0) * 0.12) && !/\s$/.test(text) && !/^\s/.test(value)) text += ' ';
    }
    text += value;
    if (item.hasEOL && !text.endsWith('\n')) text += '\n';
    previous = { x, y, width: item.width || 0 };
  }
  return text.replace(/[ \t]+\n/g, '\n').trim();
}

function textQuality(text) {
  return (text.match(/\p{L}/gu) || []).length - 4 * (text.match(/[�□■◆]/g) || []).length;
}

export async function readPdf(file, onProgress = () => {}) {
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  const pages = [];
  let worker;
  let pageNumber = 0;
  try {
    const pdf = await task.promise;
    for (pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      let text = extractPageText((await page.getTextContent()).items);
      if (textQuality(text) < 35 || text.replace(/\s/g, '').length < 45 || /[�□■◆]{2,}/.test(text)) {
        const canvas = document.createElement('canvas');
        try {
          onProgress({ page: pageNumber });
          worker ||= await createLocalOcr(percent => onProgress({ page: pageNumber, percent }));
          const dimensions = page.getViewport({ scale: 1 });
          const scale = Math.min(2.5, 2500 / Math.max(dimensions.width, dimensions.height));
          const viewport = page.getViewport({ scale });
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
          const ocr = (await worker.recognize(canvas)).data.text.trim();
          if (textQuality(ocr) > textQuality(text)) text = ocr;
        } catch (error) {
          if (!text.trim()) throw new Error(`OCR non riuscito alla pagina ${pageNumber}.`, { cause: error });
        } finally {
          canvas.width = canvas.height = 0;
        }
      }
      pages.push(text);
      page.cleanup();
    }
    return pages.join('\n\n');
  } finally {
    try { if (worker) await worker.terminate(); }
    finally { await task.destroy(); }
  }
}
