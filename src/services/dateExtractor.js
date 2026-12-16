const months = { gennaio: '01', febbraio: '02', marzo: '03', aprile: '04', maggio: '05', giugno: '06', luglio: '07', agosto: '08', settembre: '09', ottobre: '10', novembre: '11', dicembre: '12' };
const ACTIVITY = /\b(riunione|incontro|visita|uscita|gita|assemblea|colloquio|esame|verifica|interrogazione|scadenza|prova(?:\s+preselettiva)?|consegna|pagamento|iscrizione|scrutinio|spettacolo|laboratorio|open\s*day|consigli? di classe|sospensione delle lezioni|ritrovo|partenza|rientro)\b(?:\s+(?:preselettiva|scritta|orale|pratica|didattica|d'istruzione|scolastica|con le famiglie|di classe|della classe|per le classi|per gli alunni|per i docenti|dell'istituto))?/i;
const ACTION_HINT = /\b(?:si svolgerà|si terrà|è convocat[oa]|sono convocat[ei]|entro|scadenza|appuntamento|parteciperanno|inizio|termine|consegna|ritrovo|partenza|rientro)\b/i;
const DEADLINE_HINT = /\b(?:entro|scadenza|termine ultimo|non oltre)\b/i;

function shortDescription(context) {
  const clean = context.replace(/\s+/g, ' ').trim();
  const place = clean.match(/\bluogo\s*:\s*([^,.;!?]{2,70})/i)
    || clean.match(/\bpresso\s+(?:il\s+|la\s+|lo\s+|l')?[A-ZÀ-ÖØ-Þ][^,.;!?]{2,70}/)
    || clean.match(/\bpresso\s+(?:il\s+|la\s+|lo\s+|l')?(?:aula|sede|palestra|laboratorio|biblioteca|auditorium)\b[^,.;!?]{0,60}/i)
    || clean.match(/\b(?:aula|palestra|laboratorio|biblioteca|auditorium|sede)\s+([^,.;!?]{2,70})/i)
    || clean.match(/\b(?:ritrovo|partenza|appuntamento)\b[^,.;!?]*?\b(?:in|a)\s+([^,.;!?]{2,70})/i);
  if (!place) return '';
  let value = place[0]
    .replace(/\s+(?:alle|dalle)\s+(?:ore\s*)?\d{1,2}(?:[:.]\d{2})?.*$/i, '')
    .replace(/[.,;:!?]+$/, '')
    .trim();
  if (value.length > 72) value = value.slice(0, value.lastIndexOf(' ', 72)).trim();
  return value;
}

function extractSubject(text) {
  const lines = text.replace(/\r/g, '').split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const index = lines.findIndex(line => /^oggetto\s*[:\-]?\s*/i.test(line));
  if (index < 0) return '';
  const parts = [lines[index].replace(/^oggetto\s*[:\-]?\s*/i, '').trim()];
  for (let i = index + 1; i < Math.min(lines.length, index + 4); i++) {
    const line = lines[i];
    if (/^(?:si comunica|si informa|si avvisa|con la presente|ai docenti|agli alunni|alle classi|destinatari|data|luogo|allegat[oi])\b/i.test(line)) break;
    if (/[.!?]$/.test(parts.at(-1)) || line.length > 130) break;
    parts.push(line);
  }
  return parts.join(' ').replace(/\ba\.?\s*s\.?\s*\d{4}\s*\/\s*\d{4}\b/gi, '').replace(/[\s.]+$/, '').trim();
}

function lineAt(text, index) {
  const start = text.lastIndexOf('\n', index) + 1;
  const end = text.indexOf('\n', index);
  return text.slice(start, end < 0 ? text.length : end).replace(/\s+/g, ' ').trim();
}

function isIssuedDate(text, index) {
  if (index > 700) return false;
  const line = lineAt(text, index);
  return /\b(?:prot(?:ocollo)?\.?\s*(?:n\.?|numero)?|data\s*:|circolare\s+(?:n|del))\b/i.test(line)
    || /^[A-ZÀ-Ö][a-zà-öø-ÿ' -]+,\s*\d{1,2}\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\s+\d{4}$/i.test(line);
}

function issuedYear(text) {
  const head = text.slice(0, 700);
  const match = head.match(/\b\d{1,2}\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\s+(\d{4})\b/i)
    || head.match(/\b\d{1,2}[/.]\d{1,2}[/.](\d{4})\b/);
  return match ? Number(match[1]) : new Date().getFullYear();
}

function sentenceAround(text, index) {
  const before = text.slice(0, index);
  const after = text.slice(index);
  const start = Math.max(before.lastIndexOf('\n'), before.lastIndexOf('. '), before.lastIndexOf('! '), before.lastIndexOf('? ')) + 1;
  const ending = after.search(/[.!?](?=\s|$)/);
  const end = ending < 0 ? text.length : index + ending + 1;
  return text.slice(start, end).replace(/\s+/g, ' ').trim();
}


function extractScheduleEvents(text, selectedValue) {
  const normalizedTarget = String(selectedValue || '').toLocaleUpperCase('it-IT').replace(/°|º|ª|\^/g, '').replace(/\s+/g, '').replace(/[^0-9A-Z]/g, '');
  const weekday = '(?:luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)';
  const flat = text.replace(/\s+/g, ' ');
  const headings = [...flat.matchAll(new RegExp('\\b(\\d{1,2}[/.]\\d{1,2}[/.]\\d{2,4})\\s+' + weekday + '(?=\\s|$)', 'gi'))];
  if (!headings.length) return null;

  const isTeacher = /^(?:DOCENTI|INSEGNANTI|PROFESSORI)$/.test(normalizedTarget);
  const isYear = /^[1-5]$/.test(normalizedTarget);
  const isSection = /^[A-Z]$/.test(normalizedTarget);
  const codeTarget = /^([1-5])([A-Z])$/.exec(normalizedTarget);
  if (!isTeacher && !isYear && !isSection && !codeTarget) return [];

  const events = [];
  const rowPattern = /(\d{1,2})[.:](\d{2})\s*[-–]\s*(\d{1,2})[.:](\d{2})([\s\S]*?)(?=\s+\d{1,2}[.:]\d{2}\s*[-–]\s*\d{1,2}[.:]\d{2}(?:\s|$)|$)/g;
  for (let i = 0; i < headings.length; i++) {
    const heading = headings[i];
    const blockEnd = headings[i + 1]?.index ?? flat.length;
    const block = flat.slice(heading.index, blockEnd);
    const [day, month, rawYear] = heading[1].split(/[/.]/).map(Number);
    let year = rawYear < 100 ? 2000 + rawYear : rawYear;
    const weekdayText = heading[0].match(/[a-zà-ù]+$/i)?.[0].toLocaleLowerCase('it-IT').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const weekdayNames = ['domenica', 'lunedi', 'martedi', 'mercoledi', 'giovedi', 'venerdi', 'sabato'];
    const expectedWeekday = weekdayNames.indexOf(weekdayText);
    if (expectedWeekday >= 0 && new Date(Date.UTC(year, month - 1, day)).getUTCDay() !== expectedWeekday) {
      const correction = [year - 1, year + 1].find(candidate => new Date(Date.UTC(candidate, month - 1, day)).getUTCDay() === expectedWeekday);
      if (correction) year = correction;
    }
    const date = String(year).padStart(4, '0') + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
    for (const row of block.matchAll(rowPattern)) {
      const codes = new Set();
      for (const code of row[5].toLocaleUpperCase('it-IT').matchAll(/\b([1-5])\s*([A-Z])(?:\s*[-–]\s*([A-Z]))?\b/g)) {
        const last = code[3] ? code[3].charCodeAt(0) : code[2].charCodeAt(0);
        for (let letter = code[2].charCodeAt(0); letter <= last; letter++) codes.add(code[1] + String.fromCharCode(letter));
      }
      const matches = isTeacher || (isYear ? [...codes].some(code => code.startsWith(normalizedTarget))
        : isSection ? [...codes].some(code => code.endsWith(normalizedTarget))
          : [...codes].includes(normalizedTarget));
      if (!matches) continue;
      const subjectBits = [];
      if (/adozione libri di testo/i.test(text)) subjectBits.push('Adozione libri di testo');
      if (/documento del 15 maggio/i.test(text)) subjectBits.push('Documento del 15 maggio');
      events.push({
        date,
        time: row[1].padStart(2, '0') + ':' + row[2],
        endTime: row[3].padStart(2, '0') + ':' + row[4],
        title: /consigli?\s+di\s+classe/i.test(text) ? 'Consiglio di classe' : 'Impegno scolastico',
        description: subjectBits.join('; '),
        context: row[1] + '.' + row[2] + ' - ' + row[3] + '.' + row[4] + ' ' + [...codes].join(' '),
        classes: [...codes],
        type: 'schedule'
      });
    }
  }
  return events;
}

export function extractEvents(text, selectedValue = '') {
  const scheduleEvents = extractScheduleEvents(text, selectedValue);
  if (scheduleEvents !== null) return scheduleEvents;
  const candidates = [];
  const referenceYear = issuedYear(text);
  const add = (match, day, month, year) => {
    if (isIssuedDate(text, match.index)) return;
    let finalYear = year ? (year < 100 ? 2000 + year : year) : referenceYear;
    if (!year && month <= 8 && new Date().getMonth() + 1 >= 9) finalYear += 1;
    const dateObject = new Date(Date.UTC(finalYear, month - 1, day));
    if (dateObject.getUTCFullYear() !== finalYear || dateObject.getUTCMonth() !== month - 1 || dateObject.getUTCDate() !== day) return;
    const context = sentenceAround(text, match.index);
    const after = text.slice(match.index);
    const ending = after.search(/[.!?](?=\s|$)/);
    const nextSentence = ending >= 0 ? sentenceAround(text, match.index + ending + 2) : '';
    const expandedContext = nextSentence && /\b(?:ritrovo|partenza|rientro|inizio|termine|ore|orario)\b/i.test(nextSentence)
      && !/\b\d{1,2}(?:[/.]\d{1,2}|\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre))\b/i.test(nextSentence)
      ? `${context} ${nextSentence}` : context;
    candidates.push({
      date: `${finalYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      position: match.index,
      context: expandedContext,
      deadline: DEADLINE_HINT.test(context)
    });
  };
  for (const m of text.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/g)) {
    add(m, Number(m[1]), Number(m[2]), Number(m[3]));
  }
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    add(m, Number(m[3]), Number(m[2]), Number(m[1]));
  }
  const italian = new RegExp(`\\b(\\d{1,2})\\s+(${Object.keys(months).join('|')})(?:\\s+(\\d{4}))?\\b`, 'gi');
  for (const m of text.matchAll(italian)) {
    add(m, Number(m[1]), Number(months[m[2].toLowerCase()]), m[3] ? Number(m[3]) : null);
  }

  for (const candidate of candidates) {
    const range = candidate.context.match(/\b(?:dalle\s+(?:ore\s*)?)?(\d{1,2})[:.](\d{2})\s*(?:alle\s+(?:ore\s*)?|[-–])\s*(\d{1,2})[:.](\d{2})\b/i);
    if (range) {
      candidate.time = `${range[1].padStart(2, '0')}:${range[2]}`;
      candidate.endTime = `${range[3].padStart(2, '0')}:${range[4]}`;
      continue;
    }
    const times = [...candidate.context.matchAll(/\b(?:ore|alle|dalle)\s*(\d{1,2})(?:[:.](\d{2}))?\b/gi)]
      .map(m => `${m[1].padStart(2, '0')}:${m[2] || '00'}`);
    if (times.length) candidate.time = times[0];
    if (times.length > 1 && /\b(?:rientro|termine|fine)\b/i.test(candidate.context)) candidate.endTime = times.at(-1);
  }

  const unique = [...new Map(candidates.map(event => [`${event.date}|${event.deadline}`, event])).values()];
  if (!unique.length) return [];
  // Come nella versione iniziale viene proposto un impegno principale;
  // la scadenza resta nelle informazioni principali se c'è anche un evento.
  unique.sort((a, b) => {
    const score = event => (ACTIVITY.test(event.context) ? 3 : 0)
      + (ACTION_HINT.test(event.context) ? 2 : 0)
      + (event.time ? 1 : 0)
      - (event.deadline ? 4 : 0);
    return score(b) - score(a) || a.position - b.position;
  });
  const event = unique[0];
  const subject = extractSubject(text);
  const activity = event.context.match(ACTIVITY);
  return [{
    date: event.date,
    time: event.time || '',
    endTime: event.endTime || '',
    context: event.context,
    title: subject && subject.length <= 95 ? subject
      : activity ? activity[0].replace(/[.,;:!?]+$/, '') : 'Impegno scolastico',
    description: shortDescription(event.context)
  }];
}
