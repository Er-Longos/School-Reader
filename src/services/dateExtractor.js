// Estrazione deterministica di impegni e scadenze.
// Regole JavaScript locali: nessuna AI, nessuna chiamata di rete.

import { cleanInline, documentLines, extractSubject, normalizeDocumentText, splitSentences } from './textNormalizer.js';

const MONTHS = {
  gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6,
  luglio: 7, agosto: 8, settembre: 9, ottobre: 10, novembre: 11, dicembre: 12
};
const MONTH_NAMES = Object.keys(MONTHS);
const WEEKDAY = '(?:luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)';
const ACTIVITY = /\b(consigli?\s+di\s+classe|riunione|incontro|visita(?:\s+didattica)?|uscita(?:\s+didattica)?|gita|assemblea|colloqui(?:\s+con\s+le\s+famiglie)?|esame|verifica|interrogazione|prova(?:\s+preselettiva|\s+scritta|\s+orale|\s+pratica)?|scrutinio|spettacolo|laboratorio|open\s*day|sospensione\s+delle\s+lezioni|inizio\s+delle\s+lezioni|termine\s+delle\s+lezioni|ritrovo|partenza|rientro)\b/i;
const DEADLINE_HINT = /\b(?:entro|scadenza|termine\s+ultimo|non\s+oltre|da\s+consegnare|consegnare|presentare|compilare|inviare|pagare|versare|iscrizion[ei]|adesione|autorizzazione)\b/i;
const EVENT_HINT = /\b(?:si\s+svolgerà|si\s+terrà|è\s+convocat[oa]|sono\s+convocat[ei]|parteciperanno|avrà\s+luogo|è\s+previst[oa]|ritrovo|partenza|rientro|inizio|appuntamento)\b/i;

function pad(value) { return String(value).padStart(2, '0'); }

function validDate(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function isoDate(year, month, day) {
  return validDate(year, month, day) ? `${year}-${pad(month)}-${pad(day)}` : '';
}

function referenceDate(text) {
  const lines = documentLines(text).slice(0, 12).join(' ');
  const italian = lines.match(new RegExp(`\\b(\\d{1,2})\\s+(${MONTH_NAMES.join('|')})\\s+(\\d{4})\\b`, 'i'));
  if (italian) return new Date(Date.UTC(Number(italian[3]), MONTHS[italian[2].toLowerCase()] - 1, Number(italian[1])));
  const numeric = lines.match(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/);
  if (numeric) return new Date(Date.UTC(Number(numeric[3]), Number(numeric[2]) - 1, Number(numeric[1])));
  return new Date();
}

function inferYear(month, day, reference) {
  let year = reference.getUTCFullYear();
  const candidate = Date.UTC(year, month - 1, day);
  const referenceTime = Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth(), reference.getUTCDate());
  // Una circolare di dicembre che cita "20 gennaio" parla quasi sempre
  // del gennaio successivo; lo stesso vale per l'anno scolastico.
  if (candidate < referenceTime - 45 * 24 * 60 * 60 * 1000) year += 1;
  return year;
}

function sentenceAt(text, index) {
  const before = text.slice(0, index);
  const after = text.slice(index);
  const starts = [before.lastIndexOf('\n'), before.lastIndexOf('. '), before.lastIndexOf('! '), before.lastIndexOf('? '), before.lastIndexOf('; ')];
  const start = Math.max(...starts) + 1;
  const ending = after.search(/[.!?](?=\s|$)/);
  const end = ending < 0 ? text.length : index + ending + 1;
  return cleanInline(text.slice(start, end));
}

function contextWithNextSentence(text, index, context) {
  const after = text.slice(index);
  const ending = after.search(/[.!?](?=\s|$)/);
  if (ending < 0) return context;
  const rest = after.slice(ending + 1).trim();
  const next = splitSentences(rest)[0] || '';
  const hasAnotherDate = /\b(?:\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?|\d{1,2}\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre))\b/i.test(next);
  return next && !hasAnotherDate && /\b(?:ritrovo|partenza|rientro|inizio|termine|ore|orario)\b/i.test(next)
    ? `${context} ${next}` : context;
}

function extractTimes(context) {
  const range = context.match(/\b(?:dalle\s+(?:ore\s*)?)?(\d{1,2})[:.](\d{2})\s*(?:alle\s+(?:ore\s*)?|[-–—])\s*(\d{1,2})[:.](\d{2})\b/i);
  if (range) {
    return {
      time: `${pad(range[1])}:${range[2]}`,
      endTime: `${pad(range[3])}:${range[4]}`
    };
  }
  const times = [...context.matchAll(/\b(?:ore|h\.?|alle|dalle)\s*(\d{1,2})(?:[:.](\d{2}))?\b/gi)]
    .map(match => ({ hour: Number(match[1]), minute: Number(match[2] || 0), index: match.index }))
    .filter(time => time.hour <= 23 && time.minute <= 59);
  if (!times.length) {
    const bare = [...context.matchAll(/\b(\d{1,2})[:.](\d{2})\b/g)]
      .map(match => ({ hour: Number(match[1]), minute: Number(match[2]), index: match.index }))
      .filter(time => time.hour <= 23 && time.minute <= 59);
    times.push(...bare);
  }
  if (!times.length) return { time: '', endTime: '' };
  const first = times[0];
  const last = times.at(-1);
  return {
    time: `${pad(first.hour)}:${pad(first.minute)}`,
    endTime: times.length > 1 && /\b(?:rientro|termine|fine|alle)\b/i.test(context)
      ? `${pad(last.hour)}:${pad(last.minute)}` : ''
  };
}

function extractPlace(context) {
  const patterns = [
    /\bluogo\s*:\s*([^.;!?]+)/i,
    /\bpresso\s+(?:il\s+|la\s+|lo\s+|l'|i\s+|le\s+)?([^,.;!?]+)/i,
    /\b(?:aula|palestra|laboratorio|biblioteca|auditorium|sede)\s+([^,.;!?]+)/i,
    /\b(?:ritrovo|partenza|appuntamento)\s+(?:è\s+previsto\s+)?(?:alle\s+ore\s*\d{1,2}(?:[:.]\d{2})?\s+)?(?:in|a|presso)\s+([^,.;!?]+)/i,
    /\bsi\s+(?:svolgerà|terrà)\s+(?:in|a|presso|nell'aula|nella|nel|al|alla)\s+([^,.;!?]+)/i
  ];
  for (const pattern of patterns) {
    const match = context.match(pattern);
    if (!match) continue;
    let place = cleanInline(match[0])
      .replace(/\s+(?:il|lo|la)?\s*(?:giorno\s+)?(?:\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?|\d{1,2}\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)(?:\s+\d{4})?).*$/i, '')
      .replace(/\s+(?:alle|dalle)\s+(?:ore\s*)?\d{1,2}(?:[:.]\d{2})?.*$/i, '')
      .replace(/[.;!?]+$/, '')
      .trim();
    if (place.length > 72) {
      const cut = place.slice(0, 72);
      const boundary = Math.max(cut.lastIndexOf(' - '), cut.lastIndexOf(' con '), cut.lastIndexOf(' per '));
      place = (boundary > 28 ? cut.slice(0, boundary) : cut.slice(0, cut.lastIndexOf(' '))).trim();
    }
    if (place.length >= 4 && !/\b(?:oggetto|data|orario)\b/i.test(place)) return place;
  }
  return '';
}

function titleFor(text, context, type) {
  const subject = extractSubject(text)
    .replace(/\s*[-–—]\s*(?:\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?|\d{1,2}\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)(?:\s+\d{4})?)\s*$/i, '')
    .trim();
  if (subject && subject.length <= 95) return type === 'deadline' && !/scadenza|consegna|iscrizione/i.test(subject)
    ? `Scadenza: ${subject}` : subject;
  const activity = context.match(ACTIVITY)?.[0];
  if (activity) return activity.charAt(0).toLocaleUpperCase('it-IT') + activity.slice(1);
  return type === 'deadline' ? 'Scadenza scolastica' : 'Impegno scolastico';
}

function lineAt(text, index) {
  const start = text.lastIndexOf('\n', index) + 1;
  const end = text.indexOf('\n', index);
  return cleanInline(text.slice(start, end < 0 ? text.length : end));
}

function classify(context, position, text) {
  const clean = cleanInline(context);
  const line = lineAt(text, position);
  const header = position < 700;
  // La riga del protocollo contiene la data di emissione, anche se la frase
  // successiva (con l'evento vero) è molto vicina nel testo estratto.
  if (header && /\b(?:prot(?:ocollo)?\.?\s*(?:n\.?|numero)?|data\s*:|circolare\s+(?:n|del))\b/i.test(line)) return 'issued';
  if (header && /^[A-ZÀ-Ö][a-zà-öø-ÿ' -]+,\s*\d{1,2}\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\s+\d{4}$/i.test(line)) return 'issued';
  if (header && /\b(?:prot(?:ocollo)?|rimini\s*,|data\s*:|circolare\s+(?:n|del))\b/i.test(clean)
      && !EVENT_HINT.test(line) && !DEADLINE_HINT.test(line)) return 'issued';
  if (/\ba\.?\s*s\.?\s*\d{4}\s*\/\s*\d{4}\b/i.test(clean) && !EVENT_HINT.test(clean)) return 'ignore';
  if (DEADLINE_HINT.test(clean) && /\b(?:entro|scadenza|termine|non\s+oltre)\b/i.test(clean)) return 'deadline';
  if (EVENT_HINT.test(clean) || ACTIVITY.test(clean)) return 'event';
  if (DEADLINE_HINT.test(clean)) return 'deadline';
  return 'date';
}

function expandClassRange(year, first, last) {
  if (!last) return [`${year}${first}`];
  const codes = [];
  for (let code = first.charCodeAt(0); code <= last.charCodeAt(0); code += 1) {
    codes.push(`${year}${String.fromCharCode(code)}`);
  }
  return codes;
}

function extractScheduleEvents(text, selectedValue) {
  const normalizedTarget = String(selectedValue || '').toLocaleUpperCase('it-IT')
    .replace(/[°ºª^]/g, '').replace(/[^0-9A-Z]/g, '');
  const flat = cleanInline(text);
  const headings = [...flat.matchAll(new RegExp(`\\b(\\d{1,2})[/.](\\d{1,2})[/.](\\d{2,4})\\s+(${WEEKDAY})(?=\\s|$)`, 'gi'))];
  if (!headings.length) return null;

  const isTeacher = /^(?:DOCENTI|INSEGNANTI|PROFESSORI)$/.test(normalizedTarget);
  const isYear = /^[1-5]$/.test(normalizedTarget);
  const isSection = /^[A-Z]$/.test(normalizedTarget);
  const codeTarget = /^([1-5])([A-Z])$/.exec(normalizedTarget);
  if (!isTeacher && !isYear && !isSection && !codeTarget) return [];

  const subject = extractSubject(text);
  const events = [];
  const rowPattern = /(\d{1,2})[.:](\d{2})\s*[-–—]\s*(\d{1,2})[.:](\d{2})([\s\S]*?)(?=\s+\d{1,2}[.:]\d{2}\s*[-–—]\s*\d{1,2}[.:]\d{2}(?:\s|$)|$)/g;

  for (let i = 0; i < headings.length; i += 1) {
    const heading = headings[i];
    const block = flat.slice(heading.index, headings[i + 1]?.index ?? flat.length);
    let year = Number(heading[3]) < 100 ? 2000 + Number(heading[3]) : Number(heading[3]);
    const month = Number(heading[2]);
    const day = Number(heading[1]);
    const weekdayText = heading[4].toLocaleLowerCase('it-IT').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const weekdayNames = ['domenica', 'lunedi', 'martedi', 'mercoledi', 'giovedi', 'venerdi', 'sabato'];
    const expectedWeekday = weekdayNames.indexOf(weekdayText);
    if (expectedWeekday >= 0 && new Date(Date.UTC(year, month - 1, day)).getUTCDay() !== expectedWeekday) {
      const correction = [year - 1, year + 1].find(candidate => new Date(Date.UTC(candidate, month - 1, day)).getUTCDay() === expectedWeekday);
      if (correction) year = correction;
    }
    const date = isoDate(year, month, day);
    if (!date) continue;

    for (const row of block.matchAll(rowPattern)) {
      const codes = new Set();
      for (const code of row[5].toLocaleUpperCase('it-IT').matchAll(/\b([1-5])\s*([A-Z])(?:\s*[-–—]\s*([A-Z]))?\b/g)) {
        expandClassRange(code[1], code[2], code[3]).forEach(item => codes.add(item));
      }
      const matches = isTeacher || (isYear ? [...codes].some(code => code.startsWith(normalizedTarget))
        : isSection ? [...codes].some(code => code.endsWith(normalizedTarget))
          : codes.has(normalizedTarget));
      if (!matches) continue;
      events.push({
        date,
        time: `${pad(row[1])}:${row[2]}`,
        endTime: `${pad(row[3])}:${row[4]}`,
        title: subject || (/consigli?\s+di\s+classe/i.test(text) ? 'Consiglio di classe' : 'Impegno scolastico'),
        description: codes.size ? `Classi: ${[...codes].join(', ')}` : '',
        place: extractPlace(flat),
        context: cleanInline(row[0]),
        classes: [...codes],
        type: 'schedule',
        confidence: 'alta',
        needsReview: false
      });
    }
  }
  return events;
}

export function extractEvents(text, selectedValue = '') {
  const normalized = normalizeDocumentText(text);
  const scheduleEvents = extractScheduleEvents(normalized, selectedValue);
  if (scheduleEvents !== null) return scheduleEvents;

  const reference = referenceDate(normalized);
  const mentions = [];
  const addMention = (index, day, month, year, raw) => {
    const finalYear = year ? (year < 100 ? 2000 + year : year) : inferYear(month, day, reference);
    const date = isoDate(finalYear, month, day);
    if (!date) return;
    const context = sentenceAt(normalized, index);
    mentions.push({ date, index, raw, context, expandedContext: contextWithNextSentence(normalized, index, context) });
  };

  for (const match of normalized.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/g)) {
    addMention(match.index, Number(match[1]), Number(match[2]), Number(match[3]), match[0]);
  }
  for (const match of normalized.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    addMention(match.index, Number(match[3]), Number(match[2]), Number(match[1]), match[0]);
  }
  const italian = new RegExp(`\\b(?:${WEEKDAY}\\s+)?(\\d{1,2})\\s+(${MONTH_NAMES.join('|')})(?:\\s+(\\d{4}))?\\b`, 'gi');
  for (const match of normalized.matchAll(italian)) {
    addMention(match.index, Number(match[1]), MONTHS[match[2].toLowerCase()], match[3] ? Number(match[3]) : null, match[0]);
  }
  // "14 e 15 dicembre 2026": aggiunge anche il primo giorno.
  const pair = new RegExp(`\\b(\\d{1,2})\\s+e\\s+(\\d{1,2})\\s+(${MONTH_NAMES.join('|')})(?:\\s+(\\d{4}))?\\b`, 'gi');
  for (const match of normalized.matchAll(pair)) {
    addMention(match.index, Number(match[1]), MONTHS[match[3].toLowerCase()], match[4] ? Number(match[4]) : null, match[0]);
  }

  const events = [];
  for (const mention of mentions) {
    const type = classify(mention.context, mention.index, normalized);
    if (type === 'issued' || type === 'ignore') continue;
    const { time, endTime } = extractTimes(mention.expandedContext);
    const place = extractPlace(mention.context) || extractPlace(mention.expandedContext);
    const eventType = type === 'date' ? 'event' : type;
    const confidence = (EVENT_HINT.test(mention.context) || DEADLINE_HINT.test(mention.context)) && ACTIVITY.test(mention.context)
      ? 'alta' : (EVENT_HINT.test(mention.context) || DEADLINE_HINT.test(mention.context) || ACTIVITY.test(mention.context) ? 'media' : 'bassa');
    events.push({
      date: mention.date,
      time,
      endTime,
      title: titleFor(normalized, mention.context, eventType),
      description: place,
      place,
      context: mention.expandedContext,
      type: eventType,
      confidence,
      needsReview: confidence === 'bassa'
    });
  }

  const unique = [];
  for (const event of events.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))) {
    const existing = unique.find(item => item.date === event.date
      && item.type === event.type
      && item.title.toLocaleLowerCase('it-IT') === event.title.toLocaleLowerCase('it-IT')
      && (!item.time || !event.time || item.time === event.time));
    if (existing) {
      // La stessa data può comparire nell'oggetto e nel corpo: conserva
      // la versione con più dettagli (orario, luogo, contesto).
      if (!existing.time && event.time) Object.assign(existing, event);
      else {
        existing.endTime ||= event.endTime;
        existing.place ||= event.place;
        existing.description ||= event.description;
      }
      continue;
    }
    unique.push(event);
  }
  return unique.slice(0, 10);
}

export function formatEventDate(event) {
  if (!event?.date) return '';
  const [year, month, day] = event.date.split('-').map(Number);
  const date = new Intl.DateTimeFormat('it-IT', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
  }).format(new Date(Date.UTC(year, month - 1, day)));
  const time = event.time ? `, ore ${event.time}${event.endTime ? `–${event.endTime}` : ''}` : '';
  return `${date}${time}`;
}

export function extractIssuedDate(text) {
  const reference = referenceDate(text);
  return reference.toISOString().slice(0, 10);
}

export { splitSentences };
