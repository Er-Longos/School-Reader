// Descrizione breve estrattiva e deterministica.
// Seleziona frasi complete della circolare con regole trasparenti:
// non inventa testo e non taglia mai una frase a metà parola.

import {
  bodyParagraphs,
  cleanInline,
  extractSubject,
  isBoilerplate,
  splitSentences
} from './textNormalizer.js';

const ACTION = /\b(?:entro|scadenza|consegnare|consegna|presentare|compilare|inviare|pagare|versare|iscrizione|adesione|autorizzazione|portare|prenotare|partecipare|parteciperanno|si svolgerà|si terrà|avrà luogo|è convocat[oa]|sono convocat[ei]|ritrovo|partenza|rientro|sospes[oa]|annullat[oa]|inizio|termine)\b/i;
const ACTIVITY = /\b(?:uscita|visita|gita|riunione|incontro|assemblea|consiglio|colloquio|esame|verifica|prova|laboratorio|open day|scrutinio|adozione|programmazione|spettacolo)\b/i;
const DATE_OR_TIME = /\b(?:\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?|\d{1,2}\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)(?:\s+\d{4})?|ore\s+\d{1,2}(?:[:.]\d{2})?)\b/i;
const PLACE = /\b(?:presso|aula|palestra|laboratorio|biblioteca|auditorium|sede|piazzale|tecnopolo)\b/i;
const GENERIC = /\b(?:per ulteriori informazioni|si invitano .* prendere visione|si prega di|in allegato alla presente|come da circolare|si ricorda che|si fa presente che)\b/i;
const AUDIENCE_ONLY = /^(?:ai|agli|alle|a tutti|a tutte|destinatari|classi interessate)\b/i;
const STOPWORDS = new Set('il lo la i gli le un una uno di a da in con su per tra fra che e o del della dei degli delle al alla ai agli nel nella sul sulla è sono sarà saranno viene vengono'.split(' '));

function cleanSentence(sentence) {
  let clean = cleanInline(sentence)
    .replace(/^(?:con la presente\s+)?(?:si comunica|si informa|si avvisa|si rende noto|si comunica altresì)\s+che\s+/i, '')
    .replace(/^(?:si comunica|si informa|si avvisa)\s*:\s*/i, '')
    .replace(/^oggetto\s*:\s*/i, '')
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
  const common = [...first].filter(word => second.has(word)).length;
  return common / Math.min(first.size, second.size);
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

function candidateSentences(text) {
  const subject = extractSubject(text);
  const subjectTokens = tokens(subject);
  const sentences = bodyParagraphs(text)
    .flatMap(paragraph => splitSentences(paragraph))
    .map(cleanSentence)
    .filter(sentence => sentence.length >= 28)
    .filter(sentence => !isBoilerplate(sentence))
    .filter(sentence => !AUDIENCE_ONLY.test(sentence))
    .filter(sentence => !/^(?:il dirigente|la dirigente|cordiali saluti|distinti saluti)\b/i.test(sentence))
    .filter(sentence => overlap(sentence, subject) < 0.92 || ACTION.test(sentence) || DATE_OR_TIME.test(sentence));

  return sentences.map((sentence, index) => {
    const sentenceTokens = tokens(sentence);
    const subjectOverlap = [...subjectTokens].filter(word => sentenceTokens.has(word)).length;
    let score = 0;
    if (ACTION.test(sentence)) score += 6;
    if (DATE_OR_TIME.test(sentence)) score += 4;
    if (ACTIVITY.test(sentence)) score += 3;
    if (PLACE.test(sentence)) score += 2;
    if (/\b[1-5]\s*[°ºª]?\s*[A-Z]\b/.test(sentence)) score += 1;
    if (/\b(?:docenti|alunni|studenti|famiglie|genitori)\b/i.test(sentence)) score += 1;
    score += Math.min(subjectOverlap, 3);
    score += Math.max(0, 3 - index * 0.35); // le informazioni principali sono di solito all'inizio
    if (sentence.length >= 60 && sentence.length <= 240) score += 2;
    if (sentence.length > 340) score -= 3;
    if (GENERIC.test(sentence)) score -= 5;
    if (/\b(?:telefono|e-?mail|pec|sito web|www\.)\b/i.test(sentence)) score -= 5;
    return { sentence: usefulClause(sentence), original: sentence, score, index };
  }).filter(item => item.sentence && item.score >= 4);
}

function chooseSentences(text, maxSentences = 3, maxChars = 340) {
  const ranked = candidateSentences(text)
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const chosen = [];
  let total = 0;
  for (const item of ranked) {
    if (chosen.some(existing => overlap(existing.sentence, item.sentence) > 0.62)) continue;
    if (chosen.length && total + item.sentence.length + 1 > maxChars) continue;
    chosen.push(item);
    total += item.sentence.length + 1;
    if (chosen.length >= maxSentences) break;
  }
  // Ordine originale: la descrizione resta naturale e facile da verificare.
  return chosen.sort((a, b) => a.index - b.index).map(item => item.sentence);
}

export function extractBriefDescription(text, primaryEvent = null) {
  const sentences = chooseSentences(text, 3, 340);
  if (sentences.length) return sentences.join(' ');

  const subject = extractSubject(text);
  if (subject && primaryEvent?.date) {
    const [year, month, day] = primaryEvent.date.split('-').map(Number);
    const date = new Intl.DateTimeFormat('it-IT', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
    }).format(new Date(Date.UTC(year, month - 1, day)));
    return `${subject}. Data individuata: ${date}${primaryEvent.time ? `, ore ${primaryEvent.time}` : ''}.`;
  }
  if (subject) return `${subject}. Apri il testo completo per verificare i dettagli.`;
  return 'Non è stato possibile individuare una descrizione affidabile: controlla il testo completo.';
}

export function extractKeyPoints(text, maxPoints = 3, primaryEvent = null) {
  const sentences = chooseSentences(text, maxPoints, 420);
  if (sentences.length) return sentences;
  const description = extractBriefDescription(text, primaryEvent);
  return description ? [description] : [];
}

export function extractActionSentence(text) {
  return candidateSentences(text)
    .filter(item => /\b(?:entro|scadenza|consegnare|presentare|compilare|inviare|pagare|versare|portare|autorizzazione|adesione|iscrizione)\b/i.test(item.sentence))
    .sort((a, b) => b.score - a.score || a.index - b.index)[0]?.sentence || '';
}
