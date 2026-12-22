const ALL_PUPILS = /\b(?:a\s+)?(?:alle\s+studentesse\s+e\s+(?:agli\s+)?studenti(?!\s+(?:interessat|(?:delle|della|del|di)\b))|tutte\s+le\s+classi|tutti\s+gli\s+alunni|tutti\s+gli\s+studenti|tutta\s+la\s+scuola|tutte\s+le\s+sezioni|l'intero\s+istituto|intero\s+istituto)\b/i;
const TEACHERS = /\b(?:a\s+)?(?:tutti\s+i\s+docenti|tutto\s+il\s+personale\s+docente|al\s+personale\s+scolastico|ai\s+docenti|per\s+i\s+docenti|docenti)\b/i;
const STUDENT_SCOPE = /\b(?:student(?:i|esse)|alunn[ie]|class[ei])\b/i;
const NUMBERS = { I: '1', II: '2', III: '3', IV: '4', V: '5' };
const PREFIX = /\bclass[ei]\b[ \t]*[:.\-–]?[ \t]*/gi;
const PREFIX_CODE = /^([1-5]|IV|III|II|V|I|S)[ \t]*[°ºª^]?[ \t]*([A-Z])(?:[ \t]*[-–][ \t]*([A-Z]))?(?![\p{L}\p{N}])/u;

function clean(value = '') {
  return String(value).replace(/[°ºª^]/g, '').normalize('NFKC').toLocaleUpperCase('it-IT').replace(/\s/g, '').replace(/[^0-9A-Z]/g, '');
}

export function normalizeClass(value = '') {
  const normalized = clean(value);
  // VI è V + sezione I, non un sesto anno. I singoli codici numerici restano validi.
  const roman = /^(IV|III|II|V|I)([A-Z])$/.exec(normalized);
  return roman ? NUMBERS[roman[1]] + roman[2] : normalized;
}

function inferTarget(value) {
  const normalized = normalizeClass(value);
  if (/^(DOCENTI|INSEGNANTI|PROFESSORI)$/.test(normalized)) return { type: 'teachers', value: normalized };
  if (/^[1-5]$/.test(normalized)) return { type: 'year', value: normalized };
  if (/^[A-Z]$/.test(normalized)) return { type: 'section', value: normalized };
  return { type: 'class', value: normalized };
}

function addCode(found, match, allowOcr) {
  const [, prefix, first, last] = match;
  const year = NUMBERS[prefix] || (prefix === 'S' ? (allowOcr ? '5' : null) : prefix);
  if (!year) return;
  if (!last || first > last) { found.add(year + first); return; }
  for (let char = first.charCodeAt(0); char <= last.charCodeAt(0); char++) found.add(year + String.fromCharCode(char));
}

function scanExplicitList(line, found) {
  // Le parole in minuscolo non sono codici in prosa. In una riga di elenco
  // effettiva, si tollera scambio di maiuscole e il prefisso OCR S → 5.
  const items = line.trim().split(/\s*(?:[,;–•]|\s+e\s+)\s*/i).filter(Boolean);
  const tokens = items.map(part => /^([1-5]|IV|III|II|V|I|S)[ \t]*[°ºª^]?[ \t]*([A-Z])(?:[ \t]*[-–][ \t]*([A-Z]))?[.!'’]?$/.exec(part.toUpperCase()));
  const count = tokens.filter(Boolean).length;
  const listShape = items.length >= 2 && count >= 2 && count >= Math.ceil(items.length * 0.6)
    && items.every(part => part.length <= 9);
  if (!listShape) return false;
  tokens.filter(Boolean).forEach(match => addCode(found, match, true));
  return true;
}

export function readClassCodes(text, { tableRow = false } = {}) {
  const source = String(text ?? '');
  const explicit = new Set();
  const numeric = new Set();
  const lines = source.split(/\r?\n/);
  let inList = false;
  for (const line of lines) {
    if (!line.trim()) continue;
    const prompts = [...line.matchAll(PREFIX)];
    if (prompts.length) {
      inList = false;
      for (const prompt of prompts) {
        let rest = line.slice(prompt.index + prompt[0].length).trim();
        if (!rest) { inList = true; continue; }
        if (scanExplicitList(rest, explicit)) { inList = true; continue; }
        let match = PREFIX_CODE.exec(rest);
        if (!match) continue;
        while (match) {
          const following = rest.slice(match[0].length);
          const separator = /^(?:\s*[,;]\s*|\s+e\s+|\s+o\s+)/i.exec(following);
          const tail = following.trim();
          addCode(explicit, match, Boolean(separator || /^[.!'’]?$/.test(tail)));
          if (!separator) { if (!tail || /^[.!'’]$/.test(tail)) inList = true; break; }
          rest = following.slice(separator[0].length);
          match = PREFIX_CODE.exec(rest);
        }
      }
    } else if (inList) {
      if (!scanExplicitList(line, explicit)) {
        const match = PREFIX_CODE.exec(line.trim());
        if (match && /^[.!'’]?$/.test(line.trim().slice(match[0].length).trim())) addCode(explicit, match, true);
        else inList = false;
      }
    }
  }

  if (tableRow) {
    const row = source.trim();
    if (!scanExplicitList(row, explicit)) {
      for (const match of row.matchAll(/\b([1-5]|IV|III|II|V|I)[ \t]*[°ºª^]?[ \t]*([A-Z])(?:[ \t]*[-–][ \t]*([A-Z]))?(?![\p{L}\p{N}])/gu)) {
        addCode(explicit, match, false);
      }
    }
  }
  // Solo lettere maiuscole, oppure minuscole attaccate al numero ("5i"):
  // "linee 4 e 11" non è la classe 4E.
  for (const match of source.matchAll(/\b([1-5])(?:[ \t]*[°ºª^]?[ \t]*([A-Z])|([a-z]))(?:[ \t]*[-–][ \t]*([A-Z]))?(?![\p{L}\p{N}])/gu)) {
    addCode(numeric, [match[0], match[1], (match[2] || match[3]).toUpperCase(), match[4]], false);
  }
  return explicit.size >= 1 ? explicit : numeric;
}

export function analyzeClassRelevance(text, selectedValue) {
  const target = inferTarget(selectedValue);
  if (!target.value) return { state: 'unconfigured', classes: [] };
  if (target.type === 'teachers') {
    return TEACHERS.test(text)
      ? { state: 'relevant', classes: [], reason: 'Comunicazione rivolta ai docenti' }
      : { state: 'not-relevant', classes: [], reason: 'Non risultano destinatari docenti' };
  }

  const found = readClassCodes(text);
  if (ALL_PUPILS.test(text)) return { state: 'relevant', classes: [...found], reason: 'Comunicazione rivolta a tutti gli alunni' };
  if (!found.size) {
    return TEACHERS.test(text) && !STUDENT_SCOPE.test(text)
      ? { state: 'not-relevant', classes: [], reason: 'Comunicazione rivolta ai docenti' }
      : { state: 'verify', classes: [], reason: 'Destinatari non specificati con chiarezza' };
  }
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
