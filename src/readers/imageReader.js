import { createWorker, OEM, PSM } from 'tesseract.js';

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

export async function readImage(file, onProgress = () => {}) {
  const worker = await createLocalOcr(onProgress);
  try { return (await worker.recognize(file)).data.text.trim(); }
  finally { await worker.terminate(); }
}
