// Normalizzazione deterministica del testo estratto da PDF, Word e OCR.
// Non usa AI: corregge solo spazi, a capo e alcuni errori OCR frequenti.

const BOILERPLATE = [
  /^(?:ministero|repubblica italiana|istituto|liceo|scuola)\b.*$/i,
  /\b(?:codice meccanografico|codice fiscale|partita iva)\b/i,
  /\b(?:tel\.?|telefono|fax|e-?mail|pec)\s*[:.]/i,
  /^(?:via|viale|piazza|piazzale|corso)\b.*\b\d{5}\b.*$/i,
  /^prot(?:ocollo)?\.?\s*(?:n\.?|numero)?\s*[\d/.-]+/i,
  /^(?:pagina|pag\.)\s*\d+(?:\s*(?:di|\/)\s*\d+)?$/i,
  /^(?:il dirigente scolastico|il preside|la dirigente scolastica)\s*$/i,
  /^(?:cordiali saluti|distinti saluti|con osservanza)\b/i,
  /\bfirma (?:digitale|autografa)\b/i,
  /\bdocumento informatico firmato digitalmente\b/i,
  /\bai sensi (?:del|della|dell')\s*(?:d\.?lgs|decreto|regolamento)\b/i,
  /\btrattamento dei dati personali\b.*\bprivacy\b/i
];

const LABEL_START = /^(?:oggetto|destinatari|data|luogo|orario|allegat[oi]|si comunica|si informa|si avvisa|con la presente|ai docenti|agli alunni|alle classi|ai genitori|al personale|p\.?\s*c\.?|il dirigente|la dirigente|cordiali saluti)\b/i;

export function normalizeDocumentText(value = '') {
  return String(value)
    .normalize('NFKC')
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\bO\s+GGETTO\s*:/gi, 'OGGETTO:')
    .replace(/\bOGGETT0\s*:/gi, 'OGGETTO:')
    .replace(/(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{2,4})/g, '$1/$2/$3')
    .replace(/(\d{1,2}\/\d{1,2}\/)([0-9O]{4})\b/g, (_, prefix, year) => prefix + year.replace(/O/g, '0'))
    .replace(/([a-zà-öø-ÿ])-\s*\n\s*([a-zà-öø-ÿ])/gi, '$1$2')
    .replace(/[ \t]+/g, ' ')
    .replace(/ +([,.;:!?])/g, '$1')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function cleanInline(value = '') {
  return normalizeDocumentText(value)
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s•·–—-]+|[\s•·–—-]+$/g, '')
    .trim();
}

export function documentLines(text) {
  return normalizeDocumentText(text)
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);
}

export function isBoilerplate(line = '') {
  const clean = cleanInline(line);
  if (!clean) return true;
  if (/^[-_=*.\s]{3,}$/.test(clean)) return true;
  return BOILERPLATE.some(pattern => pattern.test(clean));
}

function cleanSubject(value) {
  return cleanInline(value)
    .replace(/^circolare\s*(?:n\.?|numero)?\s*\d+\s*[-–—:]\s*/i, '')
    .replace(/\ba\.?\s*s\.?\s*\d{4}\s*\/\s*\d{4}\b/gi, '')
    .replace(/\s+[-–—]\s*$/, '')
    .replace(/[\s.]+$/, '')
    .trim();
}

export function extractSubject(text) {
  const lines = documentLines(text);
  const index = lines.findIndex(line => /^oggetto\s*[:\-]?\s*/i.test(line));

  if (index >= 0) {
    const parts = [lines[index].replace(/^oggetto\s*[:\-]?\s*/i, '').trim()];
    // L'oggetto nelle circolari va spesso a capo: continua finché la riga
    // successiva non è una nuova etichetta o l'inizio del corpo del testo.
    for (let i = index + 1; i < Math.min(lines.length, index + 4); i += 1) {
      const line = lines[i];
      if (!line || isBoilerplate(line) || LABEL_START.test(line)) break;
      if (/^(?:si|in data|il giorno|entro|dalle|alle|ore)\b/i.test(line)) break;
      if (/[.!?]$/.test(parts.at(-1))) break;
      if (line.length > 130) break;
      parts.push(line);
      if (/[.!?]$/.test(line)) break;
    }
    const subject = cleanSubject(parts.join(' '));
    if (subject) return subject;
  }

  const activity = /\b(?:circolare|uscita|visita|riunione|assemblea|consiglio|colloqui|esame|verifica|iscrizione|adozione|scadenza|sospensione|open day|gita|laboratorio|prova|incontro)\b/i;
  const candidate = lines.slice(0, 18).find(line => {
    const clean = cleanInline(line);
    return clean.length >= 12 && clean.length <= 120 && activity.test(clean)
      && !isBoilerplate(clean) && !/^(?:ai|agli|alle|a tutti|destinatari)\b/i.test(clean);
  });
  return candidate ? cleanSubject(candidate) : '';
}

export function extractRecipients(text) {
  const lines = documentLines(text);
  const subjectIndex = lines.findIndex(line => /^oggetto\b/i.test(line));
  const header = lines.slice(0, subjectIndex >= 0 ? subjectIndex + 5 : 14);
  const recipients = [];

  for (const line of header) {
    const clean = cleanInline(line);
    const explicit = clean.match(/^(?:destinatari|rivolta a|indirizzata a)\s*:\s*(.+)$/i)?.[1];
    if (explicit) recipients.push(explicit);
    else if (/^(?:ai|agli|alle|a tutti|a tutte|al personale|alla componente)\b/i.test(clean) && clean.length <= 110) {
      recipients.push(clean.replace(/^(?:ai|agli|alle|a)\s+/i, ''));
    }
  }

  const unique = [...new Set(recipients.map(item => cleanInline(item).replace(/[.;]+$/, '')).filter(Boolean))];
  if (unique.length) return unique.slice(0, 4).join('; ');

  const opening = cleanInline(lines.slice(0, 20).join(' '));
  if (/\btutti i docenti\b/i.test(opening)) return 'Tutti i docenti';
  if (/\b(?:tutti gli alunni|tutti gli studenti|tutte le classi)\b/i.test(opening)) return 'Tutti gli alunni';
  const classes = [...new Set([...opening.toLocaleUpperCase('it-IT').matchAll(/\b([1-5])\s*[°ºª]?\s*([A-Z])\b/g)].map(match => `${match[1]}${match[2]}`))];
  return classes.length ? `Classi ${classes.join(', ')}` : '';
}

export function extractAttachments(text) {
  const lines = documentLines(text);
  const found = [];
  for (const line of lines) {
    const match = cleanInline(line).match(/\ballegat[oi]\s*(?::|-)?\s*(.+)$/i);
    if (!match) continue;
    const value = match[1].replace(/[.;]+$/, '').trim();
    if (value && value.length <= 160 && !/^(?:alla presente|al presente)$/i.test(value)) found.push(value);
  }
  return [...new Set(found)].slice(0, 4);
}

const DANGLING = /\b(?:a|ad|al|alla|all'|agli|ai|da|dal|dalla|dalle|di|del|della|dell'|dei|degli|delle|in|nel|nella|sul|sulla|sull'|con|per|tra|fra|che|e|o|il|lo|la|i|gli|le|un|una|uno)\s*$/i;

export function mergeWrappedLines(lines) {
  const merged = [];
  for (const rawLine of lines) {
    const line = cleanInline(rawLine);
    if (!line) continue;
    const previous = merged.at(-1) || '';
    const isListItem = /^(?:[-•*]|\d+[.)])\s+/.test(line);
    const continues = previous && !isListItem && !/[.!?]$/.test(previous)
      && (DANGLING.test(previous) || /[-–—,:;]$/.test(previous)
        || /^[a-zà-öø-ÿ]/.test(line)
        || (previous.length < 95 && !/^(?:ai|agli|alle|oggetto|destinatari|data|luogo)\b/i.test(line)));
    if (continues) merged[merged.length - 1] = `${previous} ${line}`;
    else merged.push(line);
  }
  return merged;
}

export function bodyParagraphs(text) {
  const normalized = normalizeDocumentText(text);
  const lines = normalized.split('\n').map(line => line.trim());
  const subjectIndex = lines.findIndex(line => /^oggetto\b/i.test(line));
  const start = subjectIndex >= 0 ? subjectIndex + 1 : 0;
  const bodyLines = [];

  for (let i = start; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^(?:il dirigente scolastico|la dirigente scolastica|il preside)\b/i.test(line)) break;
    if (/^(?:cordiali saluti|distinti saluti)\b/i.test(line)) break;
    if (!line) {
      bodyLines.push('');
      continue;
    }
    if (isBoilerplate(line)) continue;
    if (subjectIndex >= 0 && i <= subjectIndex + 3 && extractSubject(text).toLocaleLowerCase('it-IT').includes(cleanInline(line).toLocaleLowerCase('it-IT'))) {
      // Salta le righe di continuazione dell'oggetto già raccolte.
      if (i > subjectIndex) continue;
    }
    bodyLines.push(line);
  }

  return bodyLines.join('\n')
    .split(/\n{2,}/)
    .map(paragraph => mergeWrappedLines(paragraph.split('\n')).join(' '))
    .map(cleanInline)
    .filter(Boolean);
}

const ABBREVIATIONS = /\b(?:dott|prof|sig|sig\.ra|n|art|pag|tel|es|ecc|a\.s|d\.lgs|c\.a|p\.c)\./gi;

export function splitSentences(text) {
  const protectedText = cleanInline(text)
    .replace(/(\d)\.(\d)/g, '$1\u0001$2')
    .replace(ABBREVIATIONS, match => match.replace(/\./g, '\u0001'));
  return protectedText
    .split(/(?<=[.!?])\s+(?=[A-ZÀ-ÖØ-Þ0-9"“])/)
    .map(sentence => sentence.replace(/\u0001/g, '.').trim())
    .filter(Boolean);
}
