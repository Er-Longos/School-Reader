const ALL_PUPILS = /\b(?:a\s+)?(?:tutte\s+le\s+classi|tutti\s+gli\s+alunni|tutti\s+gli\s+studenti|tutta\s+la\s+scuola|tutte\s+le\s+sezioni|l'intero\s+istituto|intero\s+istituto)\b/i;
const TEACHERS = /\b(?:a\s+)?(?:tutti\s+i\s+docenti|tutto\s+il\s+personale\s+docente|ai\s+docenti|per\s+i\s+docenti|docenti)\b/i;

export function normalizeClass(value = '') {
  return value.toLocaleUpperCase('it-IT').replace(/°|º|ª|\^/g, '').replace(/\s+/g, '').replace(/[^0-9A-Z]/g, '');
}

function inferTarget(value) {
  const normalized = normalizeClass(value);
  if (/^(DOCENTI|INSEGNANTI|PROFESSORI)$/.test(normalized)) return { type: 'teachers', value: normalized };
  if (/^[1-5]$/.test(normalized)) return { type: 'year', value: normalized };
  if (/^[A-Z]$/.test(normalized)) return { type: 'section', value: normalized };
  return { type: 'class', value: normalized };
}

export function analyzeClassRelevance(text, selectedValue) {
  const target = inferTarget(selectedValue);
  if (!target.value) return { state: 'unconfigured', classes: [] };

  if (target.type === 'teachers') {
    return TEACHERS.test(text)
      ? { state: 'relevant', classes: [], reason: 'Comunicazione rivolta ai docenti' }
      : { state: 'not-relevant', classes: [], reason: 'Non risultano destinatari docenti' };
  }
  if (ALL_PUPILS.test(text)) return { state: 'relevant', classes: [], reason: 'Comunicazione rivolta a tutti gli alunni' };
  if (TEACHERS.test(text)) return { state: 'not-relevant', classes: [], reason: 'Comunicazione rivolta ai docenti, non alla classe selezionata' };

  const found = new Set([...text.toLocaleUpperCase('it-IT').matchAll(/\b([1-5])\s*(?:°|º|ª|\^)?\s*([A-Z])\b/g)].map(m => `${m[1]}${m[2]}`));
  if (!found.size) return { state: 'verify', classes: [], reason: 'Destinatari non specificati con chiarezza' };
  const matches = target.type === 'year'
    ? [...found].some(code => code.startsWith(target.value))
    : target.type === 'section'
      ? [...found].some(code => code.endsWith(target.value))
      : found.has(target.value);
  const labels = { year: `Riguarda le classi dell'anno ${target.value}`, section: `Riguarda la sezione ${target.value}`, class: `Riguarda la classe ${target.value}` };
  return matches
    ? { state: 'relevant', classes: [...found], reason: labels[target.type] }
    : { state: 'not-relevant', classes: [...found], reason: `Destinatari: ${[...found].join(', ')}` };
}
