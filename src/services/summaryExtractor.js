// Informazioni principali estratte con regole locali.
// Le frasi restano complete: niente tagli a metà e niente rimozione
// di classi o destinatari che rompa il senso della frase.

const ACTION = /\b(?:entro|scadenza|consegnare|consegna|presentare|compilare|inviare|pagare|versare|iscrizione|adesione|autorizzazione|portare|prenotare|partecipare|parteciperanno|si svolgerà|si terrà|avrà luogo|è convocat[oa]|sono convocat[ei]|ritrovo|partenza|rientro|sospes[oa]|annullat[oa]|inizio|termine)\b/i;
const ACTIVITY = /\b(?:uscita|visita|gita|riunione|incontro|assemblea|consiglio|colloquio|esame|verifica|prova|laboratorio|open day|scrutinio|adozione|programmazione|spettacolo)\b/i;
const DATE_OR_TIME = /\b(?:\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?|\d{1,2}\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)(?:\s+\d{4})?|ore\s+\d{1,2}(?:[:.]\d{2})?)\b/i;
const PLACE = /\b(?:presso|aula|palestra|laboratorio|biblioteca|auditorium|sede|piazzale)\b/i;
const GENERIC = /\b(?:per ulteriori informazioni|prendere visione|si prega di|in allegato alla presente|come da circolare)\b/i;
const BOILERPLATE = /^(?:ministero|repubblica italiana|istituto|liceo|scuola|prot(?:ocollo)?\.?|pagina\s+\d+|il dirigente scolastico|la dirigente scolastica|il preside|cordiali saluti|distinti saluti)\b|\b(?:codice meccanografico|codice fiscale|tel\.?|telefono|e-?mail|pec)\s*[:.]/i;
const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const STOPWORDS = new Set('il lo la i gli le un una uno di a da in con su per tra fra che e o del della dei degli delle al alla ai agli nel nella sul sulla è sono sarà saranno'.split(' '));

function cleanInline(value = '') {
  return String(value)
    .normalize('NFKC')
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/[‘’]/g, "'")
    .replace(/\bO\s+GGETTO\s*:/gi, 'OGGETTO:')
    .replace(/\s+/g, ' ')
    .replace(/ +([,.;:!?])/g, '$1')
    .trim();
}

function linesOf(text) {
  return String(text).replace(/\r/g, '').split('\n').map(line => cleanInline(line)).filter(Boolean);
}

function extractSubject(text) {
  const lines = linesOf(text);
  const index = lines.findIndex(line => /^oggetto\s*[:\-]?\s*/i.test(line));
  if (index < 0) return '';
  const parts = [lines[index].replace(/^oggetto\s*[:\-]?\s*/i, '').trim()];
  // L'oggetto va spesso a capo: raccogli anche le righe successive,
  // fermandoti quando inizia il corpo della circolare.
  for (let i = index + 1; i < Math.min(lines.length, index + 4); i += 1) {
    const line = lines[i];
    if (!line || BOILERPLATE.test(line)) break;
    if (/^(?:si comunica|si informa|si avvisa|con la presente|ai docenti|agli alunni|alle classi|destinatari|data|luogo|allegat[oi]|il dirigente|la dirigente)\b/i.test(line)) break;
    if (/[.!?]$/.test(parts.at(-1)) || line.length > 130) break;
    parts.push(line);
  }
  return cleanInline(parts.join(' '))
    .replace(/\ba\.?\s*s\.?\s*\d{4}\s*\/\s*\d{4}\b/gi, '')
    .replace(/[\s.]+$/, '')
    .trim();
}

function eventPoint(event, text) {
  const subject = extractSubject(text);
  if (!event) return subject;
  const [year, month, day] = event.date.split('-').map(Number);
  const date = `${day} ${MONTHS[month - 1]} ${year}`;
  const range = event.context?.match(/(?:dalle\s+ore\s*)?(\d{1,2}[:.]\d{2})\s*(?:alle\s+ore|[-–])\s*(\d{1,2}[:.]\d{2})/i);
  const time = event.endTime ? `${event.time}–${event.endTime}`
    : range ? `${range[1].replace('.', ':')}–${range[2].replace('.', ':')}` : event.time;
  const title = event.type === 'schedule' ? event.title
    : subject || (event.title && event.title !== 'Impegno scolastico' ? event.title : 'Impegno scolastico');
  return [title, date, time].filter(Boolean).join(' · ');
}

function bodyLines(text) {
  const lines = String(text).replace(/\r/g, '').split('\n').map(line => cleanInline(line));
  const subjectIndex = lines.findIndex(line => /^oggetto\b/i.test(line));
  const subject = extractSubject(text).toLocaleLowerCase('it-IT');
  const result = [];
  for (let i = subjectIndex >= 0 ? subjectIndex + 1 : 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^(?:il dirigente scolastico|la dirigente scolastica|il preside|cordiali saluti|distinti saluti)\b/i.test(line)) break;
    if (!line || BOILERPLATE.test(line)) continue;
    if (subjectIndex >= 0 && i <= subjectIndex + 3 && subject.includes(line.toLocaleLowerCase('it-IT'))) continue;
    result.push(line);
  }
  return result;
}

function mergeWrappedLines(lines) {
  const merged = [];
  const dangling = /\b(?:a|ad|al|alla|all'|agli|ai|da|dal|dalla|dalle|di|del|della|dell'|dei|degli|delle|in|nel|nella|sul|sulla|sull'|con|per|tra|fra|che|e|o|il|lo|la|i|gli|le|un|una)\s*$/i;
  for (const line of lines) {
    const previous = merged.at(-1) || '';
    const continues = previous && !/[.!?]$/.test(previous)
      && (dangling.test(previous) || /[-–—,:;]$/.test(previous) || /^[a-zà-öø-ÿ]/.test(line)
        || (previous.length < 95 && !/^(?:ai|agli|alle|oggetto|destinatari|data|luogo)\b/i.test(line)));
    if (continues) merged[merged.length - 1] += ` ${line}`;
    else merged.push(line);
  }
  return merged;
}

function splitSentences(text) {
  const protectedText = cleanInline(text)
    .replace(/(\d)\.(\d)/g, '$1\u0001$2')
    .replace(/\b(?:dott|prof|sig|n|art|pag|tel|es|ecc|a\.s|d\.lgs|p\.c)\./gi, match => match.replace(/\./g, '\u0001'));
  return protectedText
    .split(/(?<=[.!?])\s+(?=[A-ZÀ-ÖØ-Þ0-9"“])/)
    .map(sentence => sentence.replace(/\u0001/g, '.').trim())
    .filter(Boolean);
}

function cleanSentence(sentence) {
  let clean = cleanInline(sentence)
    .replace(/^(?:con la presente\s+)?(?:si comunica|si informa|si avvisa|si rende noto)(?:\s+(?:ai docenti|agli alunni|alle classi|a tutti gli alunni|a tutti i docenti))?\s+che,?\s+/i, '')
    .trim();
  if (clean) clean = clean.charAt(0).toLocaleUpperCase('it-IT') + clean.slice(1);
  if (clean && !/[.!?]$/.test(clean)) clean += '.';
  return clean;
}

function tokens(value) {
  return new Set(cleanInline(value).toLocaleLowerCase('it-IT')
    .replace(/[^a-zà-öø-ÿ0-9 ]/gi, ' ')
    .split(/\s+/)
    .filter(word => word.length > 3 && !STOPWORDS.has(word)));
}

function overlap(a, b) {
  const first = tokens(a);
  const second = tokens(b);
  if (!first.size || !second.size) return 0;
  return [...first].filter(word => second.has(word)).length / Math.max(first.size, second.size);
}

function usefulClause(sentence, limit = 300) {
  if (sentence.length <= limit) return sentence;
  const clauses = sentence.split(/(?<=[,;:])\s+/).map(clause => clause.trim()).filter(Boolean);
  let best = '';
  let bestScore = -Infinity;
  for (let start = 0; start < clauses.length; start += 1) {
    let candidate = '';
    for (let end = start; end < clauses.length; end += 1) {
      candidate = candidate ? `${candidate} ${clauses[end]}` : clauses[end];
      if (candidate.length > limit) break;
      const score = (ACTION.test(candidate) ? 6 : 0)
        + (DATE_OR_TIME.test(candidate) ? 4 : 0)
        + (ACTIVITY.test(candidate) ? 3 : 0)
        + (PLACE.test(candidate) ? 2 : 0)
        + Math.min(candidate.length / 80, 2)
        - (start > 0 ? 1 : 0);
      if (candidate.length >= 55 && score > bestScore) {
        best = candidate;
        bestScore = score;
      }
    }
  }
  if (!best) return '';
  best = best.replace(/[,;:]+$/, '').trim();
  if (!/[.!?]$/.test(best)) best += '.';
  return best.charAt(0).toLocaleUpperCase('it-IT') + best.slice(1);
}

export function extractKeyPoints(text, maxPoints = 3, primaryEvent = null) {
  const eventSummary = eventPoint(primaryEvent, text);
  if (primaryEvent?.type === 'schedule') return eventSummary ? [eventSummary] : [];

  const subject = extractSubject(text);
  const subjectTokens = tokens(subject);
  const candidates = mergeWrappedLines(bodyLines(text))
    .flatMap(line => splitSentences(line))
    .map(cleanSentence)
    .filter(sentence => sentence.length >= 28 && !BOILERPLATE.test(sentence))
    .filter(sentence => !/^(?:ai|agli|alle|a tutti|a tutte|destinatari|classi interessate)\b/i.test(sentence))
    .map((sentence, index) => {
      const sentenceTokens = tokens(sentence);
      let score = 0;
      if (ACTION.test(sentence)) score += 6;
      if (DATE_OR_TIME.test(sentence)) score += 4;
      if (ACTIVITY.test(sentence)) score += 3;
      if (PLACE.test(sentence)) score += 2;
      if (/\b[1-5]\s*[°ºª]?\s*[A-Z]\b/.test(sentence)) score += 1;
      score += Math.min([...subjectTokens].filter(word => sentenceTokens.has(word)).length, 3);
      score += Math.max(0, 3 - index * 0.35);
      if (sentence.length >= 60 && sentence.length <= 240) score += 2;
      if (sentence.length > 340) score -= 3;
      if (GENERIC.test(sentence)) score -= 5;
      return { point: usefulClause(sentence), score, index };
    })
    .filter(item => item.point && item.score >= 4)
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const chosen = eventSummary ? [{ point: eventSummary, index: -1 }] : [];
  for (const item of candidates) {
    if (chosen.some(existing => overlap(existing.point, item.point) > 0.62)) continue;
    chosen.push(item);
    if (chosen.length >= maxPoints) break;
  }
  return chosen
    .sort((a, b) => a.index - b.index)
    .map(item => item.point)
    .slice(0, maxPoints);
}
