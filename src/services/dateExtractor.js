const months = { gennaio: '01', febbraio: '02', marzo: '03', aprile: '04', maggio: '05', giugno: '06', luglio: '07', agosto: '08', settembre: '09', ottobre: '10', novembre: '11', dicembre: '12' };

function conciseDescription(context, maxLength = 150) {
  const clean = context.replace(/\s+/g, ' ').replace(/^[\s:;,.–-]+|[\s:;,.–-]+$/g, '').trim();
  if (clean.length <= maxLength) return clean;
  const usefulPart = clean.split(/\s+[—–;:]\s+/)[0].trim();
  if (usefulPart.length >= 35 && usefulPart.length <= maxLength) return usefulPart;
  const cut = clean.slice(0, maxLength - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > 80 ? lastSpace : cut.length).replace(/[\s,;:.!?-]+$/, '')}…`;
}

export function extractEvents(text) {
  const found = [];
  const getContext = match => {
    const before = text.slice(0, match.index);
    const afterStart = match.index + match[0].length;
    const after = text.slice(afterStart);
    const previousSentence = [...before.matchAll(/[.!?](?=\s+[A-ZÀ-Ü])/g)].at(-1);
    const nextSentence = after.match(/[.!?](?=\s+[A-ZÀ-Ü]|\s*$)/);
    const lineStart = text.lastIndexOf('\n', match.index - 1) + 1;
    const lineEnd = text.indexOf('\n', afterStart);
    const start = previousSentence ? previousSentence.index + 1 : lineStart;
    const end = nextSentence ? afterStart + nextSentence.index + 1 : lineEnd === -1 ? text.length : lineEnd;
    return text.slice(start, end).replace(/\s+/g, ' ').trim();
  };
  const add = (match, date, time = '') => {
    const context = getContext(match);
    found.push({ date, time, context, description: conciseDescription(context) });
  };
  for (const re of [/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/g, /\b(\d{4})-(\d{2})-(\d{2})\b/g]) {
    for (const m of text.matchAll(re)) {
      const date = m[0].length === 10 && m[1].length === 4 ? `${m[1]}-${m[2]}-${m[3]}` : `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      add(m, date);
    }
  }
  const italian = new RegExp(`\\b(\\d{1,2})\\s+(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)(?:\\s+(\\d{4}))?\\b`, 'gi');
  for (const m of text.matchAll(italian)) add(m, `${m[3] || new Date().getFullYear()}-${months[m[2].toLowerCase()]}-${m[1].padStart(2, '0')}`);
  for (const m of text.matchAll(/\b(?:ore\s*)?(\d{1,2})[:.](\d{2})\b/gi)) {
    const nearest = found.filter(e => Math.abs(text.indexOf(e.context) - m.index) < 120).sort((a,b) => Math.abs(text.indexOf(a.context)-m.index)-Math.abs(text.indexOf(b.context)-m.index))[0];
    if (nearest && !nearest.time) nearest.time = `${m[1].padStart(2, '0')}:${m[2]}`;
  }
  return [...new Map(found.map(e => [`${e.date}|${e.time}`, e])).values()].sort((a,b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
}
