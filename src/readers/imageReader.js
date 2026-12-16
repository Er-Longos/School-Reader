import { createWorker } from 'tesseract.js';

export async function readImage(file, onProgress = () => {}) {
  const worker = await createWorker('ita', 1, {
    workerPath: '/tesseract/worker.min.js',
    corePath: '/tesseract/tesseract-core-simd-lstm.wasm.js',
    langPath: '/tesseract/lang',
    gzip: true,
    logger: status => {
      if (status.status === 'recognizing text') onProgress(Math.round((status.progress || 0) * 100));
    }
  });
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: '6',
      preserve_interword_spaces: '1'
    });
    return (await worker.recognize(file)).data.text;
  } finally {
    await worker.terminate();
  }
}
