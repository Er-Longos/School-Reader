function escapeIcs(value = '') {
  return value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function foldIcsLine(line) {
  const folded = [];
  let part = '';
  let byteLength = 0;
  for (const character of line) {
    const characterBytes = new TextEncoder().encode(character).length;
    if (byteLength + characterBytes > 75 && part) {
      folded.push(part);
      part = ` ${character}`;
      byteLength = 1 + characterBytes;
    } else {
      part += character;
      byteLength += characterBytes;
    }
  }
  folded.push(part);
  return folded.join('\r\n');
}

function pad(value) { return String(value).padStart(2, '0'); }
function nextDay(isoDate) {
  const date = new Date(`${isoDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10).replaceAll('-', '');
}

export function createCalendarFile({ event, documentName, description = '' }) {
  const uid = `${crypto.randomUUID()}@school-reader.local`;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const summary = escapeIcs(event.title || 'Impegno scolastico');
  const details = escapeIcs(description || event.description || '');
  const date = event.date.replaceAll('-', '');
  let timeLines;
  if (event.time) {
    const [hour, minute] = event.time.split(':').map(Number);
    const [endHourValue, endMinuteValue] = event.endTime ? event.endTime.split(':').map(Number) : [hour, minute + 30];
    const endMinute = endMinuteValue;
    const endHour = endHourValue + Math.floor(endMinute / 60);
    const rollover = endHour >= 24 || endHour * 60 + endMinute % 60 < hour * 60 + minute;
    const endDate = rollover ? nextDay(event.date) : date;
    timeLines = `DTSTART;TZID=Europe/Rome:${date}T${pad(hour)}${pad(minute)}00\r\nDTEND;TZID=Europe/Rome:${endDate}T${pad(endHour % 24)}${pad(endMinute % 60)}00`;
  } else {
    timeLines = `DTSTART;VALUE=DATE:${date}\r\nDTEND;VALUE=DATE:${nextDay(event.date)}`;
  }
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//School Reader//IT', 'CALSCALE:GREGORIAN',
    'BEGIN:VTIMEZONE', 'TZID:Europe/Rome', 'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT', 'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD', 'END:VTIMEZONE',
    'BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${stamp}`, ...timeLines.split('\r\n'), `SUMMARY:${summary}`, `DESCRIPTION:${details}`, 'END:VEVENT', 'END:VCALENDAR'
  ].map(foldIcsLine).join('\r\n');
  return new Blob([ics], { type: 'text/calendar;charset=utf-8' });
}

export function downloadCalendarEvent(payload) {
  const url = URL.createObjectURL(createCalendarFile(payload));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'impegno-school-reader.ics';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
