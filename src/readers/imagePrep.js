// Funzioni pure per preparare gli screenshot prima dell'OCR.
const TARGET_WIDTH = 1900;
const MAX_SIDE = 5200;

export function ocrScale(width, height) {
  if (!width || !height || width >= TARGET_WIDTH) return 1;
  return Math.max(1, Math.min(4, TARGET_WIDTH / width, MAX_SIDE / Math.max(width, height)));
}

export function stretchContrast(gray) {
  const histogram = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) histogram[gray[i]]++;
  const cut = gray.length * 0.01;
  let low = 0, high = 255, sum = 0;
  for (; low < 255; low++) { sum += histogram[low]; if (sum > cut) break; }
  sum = 0;
  for (; high > 0; high--) { sum += histogram[high]; if (sum > cut) break; }
  if (high - low < 32) return gray;
  const out = new Uint8ClampedArray(gray.length);
  const range = high - low;
  for (let i = 0; i < gray.length; i++) out[i] = Math.max(0, Math.min(255, ((gray[i] - low) * 255) / range));
  return out;
}
