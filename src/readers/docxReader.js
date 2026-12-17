import mammoth from 'mammoth/mammoth.browser';
import { textFromHtml } from './textReader.js';

export async function readDocx(file) {
  const result = await mammoth.convertToHtml(
    { arrayBuffer: await file.arrayBuffer() },
    { convertImage: mammoth.images.imgElement(() => Promise.resolve({})) }
  );
  return textFromHtml(result.value);
}
