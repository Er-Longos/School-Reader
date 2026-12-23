import { normalizeClass, readClassCodes } from './classRelevance.js';
import { extractNoticeSubject } from './noticeTitle.js';

const months = { gennaio: '01', febbraio: '02', marzo: '03', aprile: '04', maggio: '05', giugno: '06', luglio: '07', agosto: '08', settembre: '09', ottobre: '10', novembre: '11', dicembre: '12' };
const ACTIVITY = /\b(riunione|incontro|visita|uscita|gita|assemblea|colloquio|esame|verifica|interrogazione|scadenza|prova(?:\s+preselettiva)?|consegna|pagamento|iscrizione|scrutinio|spettacolo|laboratorio|open\s*day|consigli? di classe|sospensione delle lezioni|ritrovo|partenza|rientro)\b(?:\s+(?:preselettiva|scritta|orale|pratica|didattica|d'istruzione|scolastica|con le famiglie|di classe|della classe|per le classi|per gli alunni|per i docenti|dell'istituto))?/i;
const ACTION_HINT = /\b(?:si svolgerà|si terrà|è convocat[oa]|sono convocat[ei]|entro|scadenza|appuntamento|parteciperanno|inizio|termine|consegna|ritrovo|partenza|rientro)\b/i;
const MAX_EXTRA_EVENTS = 4;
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

function lineAt(text, index) {
  const start = text.lastIndexOf('\n', index) + 1;
  const end = text.indexOf('\n', index);
  return text.slice(start, end < 0 ? text.length : end).replace(/\s+/g, ' ').trim();
}

function isIssuedDate(text, index) {
  if (index > 700) return false;
  const line = lineAt(text, index);
  return /^(?:prot(?:ocollo)?\b|data\s*:|circolare\s+(?:n\.?\s*\d+|del)\b)/i.test(line)
    || /^[A-ZÀ-Ö][a-zà-öø-ÿ' -]+,\s*\d{1,2}\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\s+\d{4}$/i.test(line)
    // "Rimini, 12/12/2026": luogo e data di emissione in formato numerico
    || /^[A-ZÀ-Ö][A-Za-zà-öø-ÿ' -]+,\s*(?:il\s+)?\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(line);
}

function validDate(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function referenceDate(text, fallback) {
  const head = text.slice(0, 700);
  const pattern = new RegExp(
    `\\b(?:(\\d{4})-(\\d{2})-(\\d{2})|(\\d{1,2})[/.](\\d{1,2})[/.](\\d{4})|(\\d{1,2})\\s+(${Object.keys(months).join('|')})\\s+(\\d{4}))\\b`, 'gi'
  );
  for (const match of head.matchAll(pattern)) {
    if (!isIssuedDate(text, match.index)) continue;
    const year = Number(match[1] || match[6] || match[9]);
    const month = Number(match[2] || match[5] || months[match[8]?.toLowerCase()]);
    const day = Number(match[3] || match[4] || match[7]);
    if (validDate(year, month, day)) return { year, month };
  }
  return { year: fallback.getFullYear(), month: fallback.getMonth() + 1 };
}

function validTime(hour, minute) {
  return Number(hour) >= 0 && Number(hour) < 24 && Number(minute) >= 0 && Number(minute) < 60;
}

function sentenceAround(text, index) {
  const before = text.slice(0, index);
  const after = text.slice(index);
  const start = Math.max(before.lastIndexOf('\n'), before.lastIndexOf('. '), before.lastIndexOf('! '), before.lastIndexOf('? ')) + 1;
  const ending = after.search(/[.!?](?=\s|$)/);
  const end = ending < 0 ? text.length : index + ending + 1;
  return text.slice(start, end).replace(/\s+/g, ' ').trim();
}


const MONTHS = Object.keys(months).join('|');
const WEEKDAY = '(?:luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)';
const MONTH_NAMES = Object.keys(months);

function isoDate(year, month, day) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// "dal 7 al 19 gennaio 2027", "dall'11 al 18 febbraio 2027",
// "da giovedì 24 dicembre a mercoledì 6 gennaio": periodi con inizio e fine.
function extractRanges(text, reference) {
  const flat = text.replace(/\s+/g, ' ');
  const pattern = new RegExp(
    `\\b(?:dal|dall['’]|da)\\s*(?:${WEEKDAY}\\s+)?(\\d{1,2})(?:\\s+(${MONTHS}))?(?:\\s+(\\d{4}))?\\s+(?:al|all['’]|a)\\s*(?:${WEEKDAY}\\s+)?(\\d{1,2})\\s+(${MONTHS})(?:\\s+(\\d{4}))?`, 'gi');
  const found = [];
  for (const m of flat.matchAll(pattern)) {
    const endMonth = Number(months[m[5].toLowerCase()]);
    const startMonth = m[2] ? Number(months[m[2].toLowerCase()]) : endMonth;
    const rollover = reference.month >= 9 && endMonth <= 8 && endMonth < reference.month;
    const endYear = m[6] ? Number(m[6]) : reference.year + Number(rollover);
    const startYear = m[3] ? Number(m[3]) : (startMonth > endMonth ? endYear - 1 : endYear);
    const start = isoDate(startYear, startMonth, Number(m[1]));
    const end = isoDate(endYear, endMonth, Number(m[4]));
    if (!validDate(startYear, startMonth, Number(m[1])) || !validDate(endYear, endMonth, Number(m[4])) || end <= start) continue;
    const label = `${Number(m[4])} ${MONTH_NAMES[endMonth - 1]} ${endYear}`;
    found.push({ date: start, endDate: end, context: sentenceAround(flat, m.index), label });
  }
  return found;
}

// Se la frase della data non ha un orario, usa il primo "ore 7:52" del testo
// (tipico degli elenchi "Programma").
function firstProgramTime(text) {
  const match = /\bore\s*(\d{1,2})[:.](\d{2})\b/i.exec(text);
  return match && validTime(match[1], match[2]) ? `${match[1].padStart(2, '0')}:${match[2]}` : '';
}

// Una tabella oraria con date e fasce (es. calendario dei consigli di classe)
// elenca le classi una per una: in quel caso decide la tabella, non le frasi
// generiche come "tutte le classi".
export function hasScheduleTable(text) {
  const flat = String(text).replace(/\s+/g, ' ');
  const weekday = '(?:luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)';
  const first = new RegExp('\\b\\d{1,2}[/.]\\d{1,2}[/.]\\d{2,4}\\s+' + weekday + '(?=\\s|$)', 'i').exec(flat);
  return Boolean(first) && /\d{1,2}[.:]\d{2}\s*[-–]\s*\d{1,2}[.:]\d{2}/.test(flat.slice(first.index));
}

function extractScheduleEvents(text, selectedValue) {
  const normalizedTarget = normalizeClass(selectedValue);
  const weekday = '(?:luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)';
  const flat = text.replace(/\s+/g, ' ');
  const headings = [...flat.matchAll(new RegExp('\\b(\\d{1,2}[/.]\\d{1,2}[/.]\\d{2,4})\\s+' + weekday + '(?=\\s|$)', 'gi'))];
  if (!headings.length || !/\d{1,2}[.:]\d{2}\s*[-–]\s*\d{1,2}[.:]\d{2}/.test(flat.slice(headings[0].index))) return null;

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
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (!validDate(year, month, day)) continue;
    const date = String(year).padStart(4, '0') + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
    for (const row of block.matchAll(rowPattern)) {
      if (!validTime(row[1], row[2]) || !validTime(row[3], row[4])) continue;
      const codes = readClassCodes(row[5], { tableRow: true });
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

// Alcuni PDF spezzano le parole in fondo ("19 gennai o 2027"): dopo un giorno
// riattacchiamo le ultime 1-2 lettere del nome del mese.
export function repairSplitMonths(text) {
  let out = String(text ?? '');
  for (const month of Object.keys(months)) {
    for (const cut of [month.length - 1, month.length - 2]) {
      out = out.replace(new RegExp(`(\\d{1,2}\\s+)(${month.slice(0, cut)})[ \\t]+(${month.slice(cut)})(?![a-zà-ÿ])`, 'gi'), '$1$2$3');
    }
  }
  return out;
}

export function extractEvents(text, selectedValue = '', importedAt = new Date()) {
  text = repairSplitMonths(text);
  const scheduleEvents = extractScheduleEvents(text, selectedValue);
  if (scheduleEvents !== null) return scheduleEvents;
  const candidates = [];
  const reference = referenceDate(text, importedAt);
  const add = (match, day, month, year) => {
    if (isIssuedDate(text, match.index)) return;
    const rollover = reference.month >= 9 && month <= 8 && month < reference.month;
    const finalYear = year ? (year < 100 ? 2000 + year : year) : reference.year + Number(rollover);
    if (!validDate(finalYear, month, day)) return;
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
  // Un giorno/mese numerico senza anno è comune nelle circolari. La barra
  // evita di scambiare per data gli orari scritti con il punto.
  for (const m of text.matchAll(/(?<![\d/.\-])\b(\d{1,2})\/(\d{1,2})\b(?![/.\-]\d)/g)) {
    add(m, Number(m[1]), Number(m[2]), null);
  }
  const italian = new RegExp(`\\b(\\d{1,2})\\s+(${Object.keys(months).join('|')})(?:\\s+(\\d{4}))?\\b`, 'gi');
  for (const m of text.matchAll(italian)) {
    add(m, Number(m[1]), Number(months[m[2].toLowerCase()]), m[3] ? Number(m[3]) : null);
  }

  for (const candidate of candidates) {
    const range = candidate.context.match(/\b(?:dalle\s+(?:ore\s*)?)?(\d{1,2})[:.](\d{2})\s*(?:alle\s+(?:ore\s*)?|[-–])\s*(\d{1,2})[:.](\d{2})\b/i);
    if (range && validTime(range[1], range[2]) && validTime(range[3], range[4])) {
      candidate.time = `${range[1].padStart(2, '0')}:${range[2]}`;
      candidate.endTime = `${range[3].padStart(2, '0')}:${range[4]}`;
      continue;
    }
    const times = [...candidate.context.matchAll(/\b(?:ore|alle|dalle)\s*(\d{1,2})(?:[:.](\d{2}))?\b/gi)]
      .filter(m => validTime(m[1], m[2] || '00'))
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
  const subject = extractNoticeSubject(text);
  const toEvent = (item, extra = {}) => {
    const activity = item.context.match(ACTIVITY);
    return {
      date: item.date,
      time: item.time || '',
      endTime: item.endTime || '',
      context: item.context,
      title: activity ? activity[0].replace(/[.,;:!?]+$/, '') : 'Impegno scolastico',
      description: shortDescription(item.context),
      ...extra
    };
  };
  const main = toEvent(event);
  if (subject) main.title = subject;
  if (event.deadline) main.type = 'deadline';
  if (!main.time) main.time = firstProgramTime(text);
  // Periodi ("dal 7 al 19 gennaio"): se iniziano nella data principale ne
  // completano la descrizione, altrimenti diventano eventi a parte.
  const rangeEvents = [];
  for (const range of extractRanges(text, reference)) {
    const note = `fino al ${range.label}`;
    if (range.date === main.date && !main.endDate) {
      main.endDate = range.endDate;
      main.description = [main.description, note].filter(Boolean).join(' · ');
    } else {
      rangeEvents.push({ date: range.date, endDate: range.endDate, time: '', endTime: '', context: range.context,
        title: subject || 'Periodo', description: note, type: 'range' });
    }
  }
  // Oltre all'impegno principale vengono proposte le altre date che hanno
  // un contesto chiaro: scadenze ("entro il ...") o attività riconoscibili.
  const extras = unique.slice(1)
    .filter(item => item.date !== event.date || item.deadline !== event.deadline)
    .filter(item => item.deadline || ACTIVITY.test(item.context))
    .slice(0, MAX_EXTRA_EVENTS)
    .map(item => {
      if (!item.deadline) return toEvent(item, { type: 'extra' });
      const what = item.context.match(ACTIVITY);
      const verb = item.context.match(/\b(?:consegnare|inviare|restituire|compilare|presentare|versare|caricare|comunicare)\s+[^,.;]{3,50}?(?=\s+(?:entro|non oltre)\b)/i);
      const label = what ? what[0].replace(/[.,;:!?]+$/, '') : verb ? verb[0].trim() : (subject || 'Impegno scolastico');
      return toEvent(item, { type: 'deadline', title: `Scadenza: ${label}` });
    });
  const taken = new Set([main.date, ...extras.map(item => item.date)]);
  const all = [main, ...extras, ...rangeEvents.filter(item => !taken.has(item.date))];
  return all.sort((a, b) => a === main ? -1 : b === main ? 1 : a.date.localeCompare(b.date));
}
