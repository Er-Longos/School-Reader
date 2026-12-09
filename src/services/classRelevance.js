const ALL_AUDIENCES = /\b(?:a\s+)?(?:tutte\s+le\s+classi|tutti\s+gli\s+alunni|tutti\s+gli\s+studenti|tutti\s+i\s+docenti|tutto\s+il\s+personale\s+docente|tutta\s+la\s+scuola|tutte\s+le\s+sezioni|l'intero\s+istituto|intero\s+istituto)\b/i;

export function normalizeClass(value = '') {
  return value.toUpperCase().replace(/°|º|ª|\^/g, '').replace(/\s+/g, '').replace(/[^0-9A-Z]/g, '');
}

export function analyzeClassRelevance(text, selectedClass) {
  if (!normalizeClass(selectedClass)) return { state: 'unconfigured', classes: [] };
  const allAudience = text.match(ALL_AUDIENCES);
  if (allAudience) return { state: 'relevant', classes: [], reason: `Circolare rivolta a ${allAudience[0]}` };
  const found = new Set([...text.matchAll(/\b([1-5])\s*(?:°|º|ª|\^)?\s*([A-Z])\b/gi)].map(m => `${m[1]}${m[2].toUpperCase()}`));
  if (!found.size) return { state: 'verify', classes: [], reason: 'Destinatari non specificati con chiarezza' };
  const current = normalizeClass(selectedClass);
  return found.has(current)
    ? { state: 'relevant', classes: [...found], reason: `Riguarda la classe ${current}` }
    : { state: 'not-relevant', classes: [...found], reason: `Destinatari: ${[...found].join(', ')}` };
}
