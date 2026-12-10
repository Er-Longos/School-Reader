const IMPORTANT = /\b(?:oggetto|si comunica|si informa|è previsto|è convocat[oa]|si svolgerà|si terrà|entro|scadenza|termine|consegna|pagamento|iscrizione|riunione|incontro|visita|uscita|gita|assemblea|colloquio|esame|verifica|prova|interrogazione|documenti|portare|presentare|compilare|prenotare|partecipare|annullat[oa]|sospes[oa]|inizio|fine|orario|partenza|rientro|autorizzazione|adesione)\b/i;
const DATE_OR_TIME = /\b(?:\d{1,2}[/.\-]\d{1,2}(?:[/.\-]\d{2,4})?|\d{1,2}\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)|ore\s+\d{1,2}(?::\d{2})?)\b/i;
const AUDIENCE_ONLY = /(?:^(?:destinatari|classi interessate|rivolta a|a tutti gli alunni|a tutti gli studenti|a tutti i docenti|tutti i docenti)\b|interessat[ei]\s+delle\s+seguenti\s+classi|docenti\s+delle\s+classi)/i;
const months = ['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'];

function shortenComplete(value, limit = 125) {
  const clean = value.replace(/\s+/g, ' ').replace(/^[\s•–—-]+|[\s•–—-]+$/g, '').trim();
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit);
  const boundary = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('; '), cut.lastIndexOf(': '), cut.lastIndexOf(', '));
  return boundary >= 55 ? cut.slice(0, boundary).replace(/[,:;\s]+$/, '') : '';
}

function eventPoint(event, text) {
  const subject = text.match(/^\s*oggetto\s*:\s*([^\r\n]+)/im)?.[1]
    ?.replace(/\ba\.s\.\s*\d{4}\/\d{4}\b/i, '')
    .replace(/\s*[-–]\s*/g, ' · ')
    .replace(/[\s.]+$/, '')
    .trim();
  if (!event) return subject ? shortenComplete(subject, 100) : '';
  const [year, month, day] = event.date.split('-').map(Number);
  const date = `${day} ${months[month - 1]} ${year}`;
  const range = event.context.match(/(?:dalle\s+ore\s*)?(\d{1,2}[:. ]\d{2})\s*(?:alle\s+ore|[-–])\s*(\d{1,2}[:. ]\d{2})/i);
  const time = range ? `${range[1].replace('.', ':')}–${range[2].replace('.', ':')}` : event.time;
  const title = subject || (event.title && event.title !== 'Impegno scolastico' ? event.title : 'Impegno scolastico');
  return [title, date, time].filter(Boolean).join(' · ');
}

export function extractKeyPoints(text, maxPoints = 3, primaryEvent = null) {
  const eventSummary = eventPoint(primaryEvent, text);
  const candidates = text
    .replace(/\r/g, '')
    .split(/\n+/)
    .flatMap(line => line.split(/(?<=[.!?])\s+/))
    .map(sentence => sentence.replace(/\s+/g, ' ').trim())
    .filter(sentence => sentence.length >= 20 && !AUDIENCE_ONLY.test(sentence) && !/^\s*oggetto\s*:/i.test(sentence))
    .filter(sentence => !(eventSummary && sentence.length > 125 && /\b(?:si comunica|si informa)\b/i.test(sentence)));

  const ranked = candidates.map((sentence, index) => {
    const point = sentence
      .replace(/\b[1-5]\s*(?:°|º|ª|\^)?\s*[A-Z]\b/gi, '')
      .replace(/\b(?:a\s+)?(?:tutti gli alunni|tutti gli studenti|tutti i docenti|tutte le classi|le classi|la classe)\b[^,.;]*/gi, '')
      .replace(/\s+/g, ' ')
      .replace(/^[,;:.\s-]+|[,;:.\s-]+$/g, '')
      .trim();
    const score = (IMPORTANT.test(sentence) ? 4 : 0) + (DATE_OR_TIME.test(sentence) ? 2 : 0) + Math.min(Math.floor(sentence.length / 100), 2);
    return { point: shortenComplete(point), score, index };
  }).filter(item => item.score > 0 && item.point);

  const chosen = eventSummary ? [eventSummary] : [];
  const seen = new Set(chosen.map(point => point.toLocaleLowerCase('it-IT')));
  for (const item of ranked.sort((a, b) => b.score - a.score || a.index - b.index)) {
    const key = item.point.toLocaleLowerCase('it-IT');
    if (seen.has(key)) continue;
    seen.add(key);
    chosen.push(item.point);
    if (chosen.length === maxPoints) break;
  }
  return chosen.slice(0, maxPoints);
}
