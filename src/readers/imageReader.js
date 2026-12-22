import { createWorker, OEM, PSM } from 'tesseract.js';
import { ocrScale, stretchContrast } from './imagePrep.js';

export async function createLocalOcr(onProgress = () => {}) {
  const worker = await createWorker('ita', OEM.TESSERACT_ONLY, {
    workerPath: '/tesseract/worker.min.js',
    corePath: '/tesseract',
    // Isola i dati del motore classico da quelli LSTM delle vecchie versioni.
    langPath: '/tesseract/lang',
    cachePath: 'school-reader-ocr-classic-v1',
    gzip: true,
    logger: status => {
      if (status.status === 'recognizing text') onProgress(Math.round((status.progress || 0) * 100));
    }
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: '1' });
    return worker;
  } catch (error) {
    await worker.terminate();
    throw error;
  }
}

// Tesseract lavora bene con testo alto almeno ~20 px. Gli screenshot da telefono
// sono piccoli (es. 600 px di larghezza): vengono ingranditi e portati in scala
// di grigi con contrasto esteso, senza modificare il file originale.
export async function prepareImage(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const scale = ocrScale(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    const gray = new Uint8ClampedArray(canvas.width * canvas.height);
    for (let i = 0, j = 0; i < image.data.length; i += 4, j++) {
      gray[j] = image.data[i] * 0.299 + image.data[i + 1] * 0.587 + image.data[i + 2] * 0.114;
    }
    const stretched = stretchContrast(gray);
    for (let i = 0, j = 0; i < image.data.length; i += 4, j++) {
      image.data[i] = image.data[i + 1] = image.data[i + 2] = stretched[j];
      image.data[i + 3] = 255;
    }
    context.putImageData(image, 0, 0);
    return canvas;
  } catch {
    return file; // se la preparazione fallisce si prova comunque con il file originale
  } finally {
    bitmap?.close?.();
  }
}

export async function readImage(file, onProgress = () => {}) {
  const worker = await createLocalOcr(onProgress);
  try {
    const source = await prepareImage(file);
    try { return (await worker.recognize(source)).data.text.trim(); }
    finally { if (source instanceof HTMLCanvasElement) source.width = source.height = 0; }
  } finally { await worker.terminate(); }
}
