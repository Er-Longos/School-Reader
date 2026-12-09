import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const publicDir = join(root, 'public', 'tesseract');
const coreDir = join(root, 'node_modules', 'tesseract.js-core');
const worker = join(root, 'node_modules', 'tesseract.js', 'dist', 'worker.min.js');
const language = join(root, 'node_modules', '@tesseract.js-data', 'ita', '4.0.0', 'ita.traineddata.gz');

mkdirSync(join(publicDir, 'lang'), { recursive: true });
copyFileSync(worker, join(publicDir, 'worker.min.js'));
copyFileSync(join(coreDir, 'tesseract-core-simd-lstm.wasm.js'), join(publicDir, 'tesseract-core-simd-lstm.wasm.js'));
copyFileSync(join(coreDir, 'tesseract-core-simd-lstm.wasm'), join(publicDir, 'tesseract-core-simd-lstm.wasm'));
copyFileSync(language, join(publicDir, 'lang', 'ita.traineddata.gz'));
console.log('OCR locale pronto (worker, motore e modello italiano).');
