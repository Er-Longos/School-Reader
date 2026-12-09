import * as pdfjs from 'pdfjs-dist';
import { createWorker } from 'tesseract.js';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export async function readPdf(file) {
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  let ocrWorker;
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    let text = content.items.map(item => item.str).join(' ').trim();
    if (!text) {
      ocrWorker ||= await createWorker('ita', 1, {
        workerPath: '/tesseract/worker.min.js',
        corePath: '/tesseract/tesseract-core-simd-lstm.wasm.js',
        langPath: '/tesseract/lang',
        gzip: true
      });
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
      text = (await ocrWorker.recognize(canvas)).data.text.trim();
    }
    pages.push(text);
  }
  if (ocrWorker) await ocrWorker.terminate();
  return pages.join('\n\n');
}
