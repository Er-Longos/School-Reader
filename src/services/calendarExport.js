const encoder = new TextEncoder();
const MIME = 'text/calendar;charset=utf-8';

function escapeIcs(value = '') {
  return String(value).replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function foldIcsLine(line) {
  if (encoder.encode(line).length <= 75) return line;
  const folded = [];
  let part = '';
  let byteLength = 0;
  for (const character of line) {
    const n = encoder.encode(character).length;
    if (byteLength + n > 75 && part) {
      folded.push(part);
      part = ' ';
      byteLength = 1;
    }
    part += character;
    byteLength += n;
  }
  folded.push(part);
  return folded.join('\r\n');
}

const pad = value => String(value).padStart(2, '0');
function nextDay(isoDate) {
  const date = new Date(`${isoDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10).replaceAll('-', '');
}

function eventLines(event, stamp) {
  const uid = `${event.id ? encodeURIComponent(String(event.id)) : crypto.randomUUID()}@school-reader.local`;
  const summary = escapeIcs(event.title || 'Impegno scolastico');
  const description = escapeIcs(event.description || '');
  const date = event.date.replaceAll('-', '');
  let times;
  if (event.time) {
    const [hour, minute] = event.time.split(':').map(Number);
    const startMinutes = hour * 60 + minute;
    const endMinutes = event.endTime
      ? event.endTime.split(':').map(Number).reduce((h, m) => h * 60 + m)
      : startMinutes + 30;
    const rollover = endMinutes >= 1440 || endMinutes < startMinutes;
    const endDate = rollover ? nextDay(event.date) : date;
    times = [`DTSTART;TZID=Europe/Rome:${date}T${pad(hour)}${pad(minute)}00`,
      `DTEND;TZID=Europe/Rome:${endDate}T${pad(Math.floor(endMinutes / 60) % 24)}${pad(endMinutes % 60)}00`];
  } else {
    times = [`DTSTART;VALUE=DATE:${date}`, `DTEND;VALUE=DATE:${nextDay(event.date)}`];
  }
  return ['BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${stamp}`, ...times, `SUMMARY:${summary}`, `DESCRIPTION:${description}`, 'END:VEVENT'];
}

export function createCalendarArchive(events) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//School Reader//IT', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:School Reader',
    'BEGIN:VTIMEZONE', 'TZID:Europe/Rome', 'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT', 'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD', 'END:VTIMEZONE',
    ...events.flatMap(event => eventLines(event, stamp)), 'END:VCALENDAR'
  ].map(foldIcsLine).join('\r\n') + '\r\n';
  return new Blob([ics], { type: MIME });
}

export function createCalendarFile({ event, description = '' }) {
  return createCalendarArchive([{ ...event, description: description || event.description }]);
}

const fileName = count => count === 1 ? 'impegno-school-reader.ics' : 'calendario-school-reader.ics';
export function downloadCalendarArchive(events, archive = false) {
  const url = URL.createObjectURL(createCalendarArchive(events));
  const link = document.createElement('a');
  link.href = url;
  link.download = archive ? 'calendario-school-reader.ics' : fileName(events.length);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15_000);
}

export function canShareCalendar() {
  if (!globalThis.navigator?.share || !navigator.canShare || !globalThis.File) return false;
  try { return navigator.canShare({ files: [new File([''], 'calendario.ics', { type: 'text/calendar' })] }); }
  catch { return false; }
}

export function shareCalendarArchive(events, archive = false) {
  const name = archive ? 'calendario-school-reader.ics' : fileName(events.length);
  const file = new File([createCalendarArchive(events)], name, { type: 'text/calendar' });
  return navigator.share({ files: [file], title: 'School Reader' });
}
