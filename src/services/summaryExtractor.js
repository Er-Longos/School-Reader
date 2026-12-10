const IMPORTANT = /\b(?:si comunica|si informa|è previsto|è convocat[oa]|si svolgerà|si terrà|entro|scadenza|termine|consegna|pagamento|iscrizione|riunione|incontro|visita|uscita|gita|assemblea|colloquio|esame|verifica|interrogazione|documenti|portare|presentare|compilare|prenotare|partecipare|annullat[oa]|sospes[oa]|inizio|fine|orario|partenza|rientro|autorizzazione|adesione)\b/i;
const DATE_OR_TIME = /\b(?:\d{1,2}[/.\-]\d{1,2}(?:[/.\-]\d{2,4})?|\d{1,2}\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)|ore\s+\d{1,2}(?::\d{2})?)\b/i;
const AUDIENCE_ONLY = /(?:^(?:destinatari|classi interessate|rivolta a|a tutti gli alunni|a tutti gli studenti|a tutti i docenti|tutti i docenti)\b|interessat[ei]\s+delle\s+seguenti\s+classi|docenti\s+delle\s+classi)/i;

function shorten(value, limit = 125) {
  const clean = value.replace(/\s+/g, ' ').replace(/^[\s•–—-]+|[\s•–—-]+$/g, '').trim();
  if (clean.length <= limit) return clean;
  const fragment = clean.slice(0, limit - 1);
  const boundary = fragment.lastIndexOf(' ');
  return `${fragment.slice(0, boundary > 70 ? boundary : fragment.length).replace(/[,:;\s]+$/, '')}…`;
}

export function extractKeyPoints(text, maxPoints = 3) {
  const candidates = text
    .replace(/\r/g, '')
    .split(/\n+/)
    .flatMap(line => line.split(/(?<=[.!?])\s+/))
    .map(sentence => sentence.replace(/\s+/g, ' ').trim())
    .filter(sentence => sentence.length >= 20 && !AUDIENCE_ONLY.test(sentence));

  const ranked = candidates.map((sentence, index) => {
    let point = sentence
      .replace(/\b[1-5]\s*(?:°|º|ª|\^)?\s*[A-Z]\b/gi, '')
      .replace(/\b(?:a\s+)?(?:tutti gli alunni|tutti gli studenti|tutti i docenti|tutte le classi|le classi|la classe)\b[^,.;]*/gi, '')
      .replace(/\s+/g, ' ')
      .replace(/^[,;:.\s-]+|[,;:.\s-]+$/g, '')
      .trim();
    if (point.length < 16) point = sentence;
    const score = (IMPORTANT.test(sentence) ? 4 : 0) + (DATE_OR_TIME.test(sentence) ? 2 : 0) + Math.min(Math.floor(sentence.length / 100), 2);
    return { point: shorten(point), score, index };
  }).filter(item => item.score > 0);

  const chosen = [];
  const seen = new Set();
  for (const item of ranked.sort((a, b) => b.score - a.score || a.index - b.index)) {
    const key = item.point.toLocaleLowerCase('it-IT');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    chosen.push(item.point);
    if (chosen.length === maxPoints) break;
  }
  return chosen;
}
