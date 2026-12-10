const months = { gennaio: '01', febbraio: '02', marzo: '03', aprile: '04', maggio: '05', giugno: '06', luglio: '07', agosto: '08', settembre: '09', ottobre: '10', novembre: '11', dicembre: '12' };
const ACTIVITY = /\b(riunione|incontro|visita|uscita|gita|assemblea|colloquio|esame|verifica|interrogazione|scadenza|prova(?:\s+preselettiva)?|consegna|pagamento|iscrizione|scrutinio|spettacolo|laboratorio|open\s*day|consiglio di classe|sospensione delle lezioni)\b(?:\s+(?:preselettiva|scritta|orale|pratica|didattica|d'istruzione|scolastica|con le famiglie|di classe|della classe|per le classi|per gli alunni|per i docenti|dell'istituto))?/i;
const ACTION_HINT = /\b(?:si svolgerà|si terrà|è convocat[oa]|sono convocat[ei]|entro|scadenza|appuntamento|parteciperanno|inizio|termine|consegna)\b/i;

function shortDescription(context) {
  const clean = context.replace(/\s+/g, ' ').trim();
  const activity = clean.match(ACTIVITY);
  if (!activity) return '';
  const tail = clean.slice(activity.index + activity[0].length);
  const place = tail.match(/\b(?:presso|all'interno di|in(?!\s+oggetto\b)|al|alla)\s+([^,.;!?]{2,38})/i);
  return place ? place[0].replace(/[.,;:!?]+$/, '').trim().slice(0, 48) : '';
}

function sentenceAround(text, index) {
  const before = text.slice(0, index);
  const after = text.slice(index);
  const start = Math.max(before.lastIndexOf('\n'), before.lastIndexOf('. '), before.lastIndexOf('! '), before.lastIndexOf('? ')) + 1;
  const ending = after.search(/[.!?](?=\s|$)/);
  const end = ending < 0 ? text.length : index + ending + 1;
  return text.slice(start, end).replace(/\s+/g, ' ').trim();
}

export function extractEvents(text) {
  const candidates = [];
  const add = (match, date) => {
    candidates.push({ date, position: match.index, context: sentenceAround(text, match.index) });
  };
  for (const re of [/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/g, /\b(\d{4})-(\d{2})-(\d{2})\b/g]) {
    for (const m of text.matchAll(re)) {
      const date = m[0].length === 10 && m[1].length === 4 ? `${m[1]}-${m[2]}-${m[3]}` : `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      add(m, date);
    }
  }
  const italian = new RegExp(`\\b(\\d{1,2})\\s+(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)(?:\\s+(\\d{4}))?\\b`, 'gi');
  for (const m of text.matchAll(italian)) add(m, `${m[3] || new Date().getFullYear()}-${months[m[2].toLowerCase()]}-${m[1].padStart(2, '0')}`);

  const times = [...text.matchAll(/\b(?:ore\s*)?(\d{1,2})[:.](\d{2})\b/gi)];
  for (const time of times) {
    const nearest = candidates.filter(event => Math.abs(event.position - time.index) < 140)
      .sort((a, b) => Math.abs(a.position - time.index) - Math.abs(b.position - time.index))[0];
    if (nearest && !nearest.time) nearest.time = `${time[1].padStart(2, '0')}:${time[2]}`;
  }

  const unique = [...new Map(candidates.map(event => [event.date, event])).values()];
  if (!unique.length) return [];
  // Propose only the strongest date for a document; keep the full text visible
  // so the user can check any other dates before adding the appointment.
  unique.sort((a, b) => {
    const score = event => (ACTIVITY.test(event.context) ? 3 : 0) + (ACTION_HINT.test(event.context) ? 2 : 0) + (event.time ? 1 : 0);
    return score(b) - score(a) || a.position - b.position;
  });
  const event = unique[0];
  const activity = event.context.match(ACTIVITY);
  return [{ date: event.date, time: event.time || '', context: event.context, title: activity ? activity[0].replace(/[.,;:!?]+$/, '').slice(0, 62) : 'Impegno scolastico', description: shortDescription(event.context) }];
}
