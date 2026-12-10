const IMPORTANT = /\b(?:adozione|programmazione|segnalazione|oggetto|si comunica|si informa|è previsto|è convocat[oa]|si svolgerà|si terrà|entro|scadenza|termine|consegna|pagamento|iscrizione|riunione|incontro|visita|uscita|gita|assemblea|colloquio|esame|verifica|prova|interrogazione|documenti|portare|presentare|compilare|prenotare|partecipare|annullat[oa]|sospes[oa]|inizio|fine|orario|partenza|rientro|autorizzazione|adesione)\b/i;
const DATE_OR_TIME = /\b(?:\d{1,2}[/.\-]\d{1,2}(?:[/.\-]\d{2,4})?|\d{1,2}\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)|ore\s+\d{1,2}(?::\d{2})?)\b/i;
const AUDIENCE_ONLY = /(?:^(?:destinatari|classi\s+[ivx]+\s*:|classi interessate|rivolta a|a tutti gli alunni|a tutti gli studenti|a tutti i docenti|tutti i docenti|i consigli di classe sono convocati)\b|interessat[ei]\s+delle\s+seguenti\s+classi|docenti\s+delle\s+classi)/i;
const months = ['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'];

function shortenComplete(value, limit = 125) {
  const clean = value.replace(/\s+/g, ' ').replace(/^[\s•–—-]+|[\s•–—-]+$/g, '').trim();
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit);
  const boundary = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '), cut.lastIndexOf('; '));
  return boundary >= 55 ? cut.slice(0, boundary + 1).trim() : '';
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
  const time = event.endTime ? `${event.time}–${event.endTime}` : range ? `${range[1].replace('.', ':')}–${range[2].replace('.', ':')}` : event.time;
  const title = event.type === 'schedule' ? event.title : subject || (event.title && event.title !== 'Impegno scolastico' ? event.title : 'Impegno scolastico');
  return [title, date, time].filter(Boolean).join(' · ');
}

function mergeWrappedLines(text) {
  const lines = text.replace(/\r/g, '').split(/\n+/).map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const merged = [];
  const dangling = /\b(?:a|ad|al|alla|all'|agli|ai|da|dal|dalla|dalle|di|del|della|dell'|dei|degli|delle|in|nel|nella|sul|sulla|sull'|con|per|tra|fra|che|e|o|il|lo|la|i|gli|le|un|una|d'istruzione|art)\s*$/i;
  for (const line of lines) {
    const previous = merged.at(-1) || '';
    const continues = previous && !/[.!?]$/.test(previous) && (dangling.test(previous) || /[-–—,:;]$/.test(previous) || /^[a-zà-öø-ÿ]/.test(line));
    if (continues) merged[merged.length - 1] += ' ' + line;
    else merged.push(line);
  }
  return merged;
}

export function extractKeyPoints(text, maxPoints = 3, primaryEvent = null) {
  const eventSummary = eventPoint(primaryEvent, text);
  if (primaryEvent?.type === 'schedule') return eventSummary ? [eventSummary] : [];
  const candidates = mergeWrappedLines(text)
    .flatMap(line => line.split(/(?<=[.!?])\s+/))
    .map(sentence => sentence.replace(/\s+/g, ' ').trim())
    .filter(sentence => sentence.length >= 20 && /[.!?;]$/.test(sentence) && !AUDIENCE_ONLY.test(sentence) && !/^\s*oggetto\s*:/i.test(sentence))
    .filter(sentence => !(eventSummary && sentence.length > 125 && /\b(?:si comunica|si informa)\b/i.test(sentence)));

  const ranked = candidates.map((sentence, index) => {
    const point = sentence
      .replace(/^\d{4}\/\d{4}[;,:-]\s*[-–]?\s*/, '')
      .replace(/\b[1-5]\s*(?:°|º|ª|\^)?\s*[A-Z]\b/gi, '')
      .replace(/\b(?:a\s+)?(?:tutti gli alunni|tutti gli studenti|tutti i docenti|tutte le classi|le classi|la classe)\b[^,.;]*/gi, '')
      .replace(/\s+/g, ' ')
      .replace(/^[,;:.\s-]+|[,;:.\s-]+$/g, '')
      .trim();
    const score = (IMPORTANT.test(sentence) ? 4 : 0) + (DATE_OR_TIME.test(sentence) ? 2 : 0) + Math.min(Math.floor(sentence.length / 100), 2);
    return { point: shortenComplete(point), score, index };
  }).filter(item => item.score > 0 && item.point && !/\b(?:a|ad|al|alla|all'|dal|dalla|di|del|della|dell'|dei|degli|delle|in|nel|nella|sul|sulla|sull'|con|per|che|il|la|le|gli|un|una)\s*$/i.test(item.point));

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
