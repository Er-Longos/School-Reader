const ALL_CLASS_AUDIENCE = /\b(?:a\s+)?(?:tutte\s+le\s+classi|tutti\s+gli\s+alunni|tutti\s+gli\s+studenti|tutta\s+la\s+scuola|tutte\s+le\s+sezioni|l'intero\s+istituto|intero\s+istituto)\b/i;
const TEACHER_AUDIENCE = /\b(?:a\s+)?(?:tutti\s+i\s+docenti|tutto\s+il\s+personale\s+docente|ai\s+docenti|per\s+i\s+docenti|docenti)\b/i;

export function normalizeClass(value = '') {
  const normalized = value.toUpperCase().replace(/°|º|ª|\^/g, '').replace(/\s+/g, '').replace(/[^0-9A-Z]/g, '');
  if (/^(?:DOCENTI|INSEGNANTI|PROFESSORI)$/.test(normalized)) return 'DOCENTI';
  return normalized;
}

export function analyzeClassRelevance(text, selectedClass) {
  const current = normalizeClass(selectedClass);
  if (!current) return { state: 'unconfigured', classes: [] };

  const allClasses = text.match(ALL_CLASS_AUDIENCE);
  const teachers = text.match(TEACHER_AUDIENCE);
  if (teachers) return { state: 'relevant', classes: [], reason: 'Comunicazione rivolta a tutti i docenti' };
  if (allClasses) return { state: 'relevant', classes: [], reason: `Comunicazione rivolta a ${allClasses[0]}` };

  const found = new Set([...text.toUpperCase().matchAll(/\b([1-5])\s*(?:°|º|ª|\^)?\s*([A-Z])\b/g)].map(m => `${m[1]}${m[2]}`));
  if (!found.size) return { state: 'verify', classes: [], reason: 'Destinatari non specificati con chiarezza' };

  const matches = current.length === 1 && /^[1-5]$/.test(current)
    ? [...found].some(code => code.startsWith(current))
    : found.has(current);
  return matches
    ? { state: 'relevant', classes: [...found], reason: current.length === 1 ? `Riguarda le classi del ${current}° anno` : `Riguarda la classe ${current}` }
    : { state: 'not-relevant', classes: [...found], reason: `Destinatari: ${[...found].join(', ')}` };
}
