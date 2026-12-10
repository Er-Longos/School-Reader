const ALL_PUPILS = /\b(?:a\s+)?(?:tutte\s+le\s+classi|tutti\s+gli\s+alunni|tutti\s+gli\s+studenti|tutta\s+la\s+scuola|tutte\s+le\s+sezioni|l'intero\s+istituto|intero\s+istituto)\b/i;
const TEACHERS = /\b(?:a\s+)?(?:tutti\s+i\s+docenti|tutto\s+il\s+personale\s+docente|ai\s+docenti|per\s+i\s+docenti|docenti)\b/i;

export function normalizeClass(value = '') {
  return value.toLocaleUpperCase('it-IT').replace(/°|º|ª|\^/g, '').replace(/\s+/g, '').replace(/[^0-9A-Z]/g, '');
}

export function analyzeClassRelevance(text, selectedValue, targetType = 'class') {
  if (targetType === 'teachers') {
    return TEACHERS.test(text)
      ? { state: 'relevant', classes: [], reason: 'Comunicazione rivolta ai docenti' }
      : { state: 'not-relevant', classes: [], reason: 'Non risultano destinatari docenti' };
  }
  const current = normalizeClass(selectedValue);
  if (!current) return { state: 'unconfigured', classes: [] };
  if (ALL_PUPILS.test(text)) return { state: 'relevant', classes: [], reason: 'Comunicazione rivolta a tutti gli alunni' };
  if (TEACHERS.test(text)) return { state: 'not-relevant', classes: [], reason: 'Comunicazione rivolta ai docenti, non alla classe selezionata' };

  // Uppercase the source first: the class letter must end a word, so a date
  // such as "5 maggio" cannot be mistaken for class 5M.
  const found = new Set([...text.toLocaleUpperCase('it-IT').matchAll(/\b([1-5])\s*(?:°|º|ª|\^)?\s*([A-Z])\b/g)].map(m => `${m[1]}${m[2]}`));
  if (!found.size) return { state: 'verify', classes: [], reason: 'Destinatari non specificati con chiarezza' };

  let matches;
  if (targetType === 'year') matches = [...found].some(code => code.startsWith(current));
  else if (targetType === 'section') matches = [...found].some(code => code.endsWith(current));
  else matches = found.has(current);

  const labels = { year: `Riguarda le classi dell'anno ${current}`, section: `Riguarda la sezione ${current}`, class: `Riguarda la classe ${current}` };
  return matches
    ? { state: 'relevant', classes: [...found], reason: labels[targetType] || labels.class }
    : { state: 'not-relevant', classes: [...found], reason: `Destinatari: ${[...found].join(', ')}` };
}
