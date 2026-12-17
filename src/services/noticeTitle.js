const SUBJECT = /^(?:o\s*g\s*g\s*e\s*t\s*t\s*o|ogget[tf]o|subject)\s*(?:[:：–—-]\s*|$)/i;
const LEAD = /^(?:(?:il|lo|la|l['’]|i|gli|le|una?)\s*\S.*?\s+)?(?:si (?:svolgerà|terrà)|(?:è|sono) convocat[oaie]|avrà luogo)(?=$|[\s:,.])/i;
const BODY = /^(?:si (?:comunica|informa|avvisa|ricorda|rende noto)|con la presente|(?:ai|agli|alle|a tutti|al)\s+(?:docenti|studenti|alunni|classi|famiglie|personale|dirigente|genitori)|(?:destinatari|data|luogo|orario|allegati?)\s*[:：]|(?:il|la) dirigente|prot(?:ocollo)?\b|(?:pag(?:ina)?\.?\s+\d+)|circolare\s+(?:n\.?|numero)\s*\d)/i;

function subjectLabel(line) {
  const match = SUBJECT.exec(line);
  if (match) return match[0];
  const prefix = /^([\p{L}0'’\s]{5,15})\s*[:：]\s*/u.exec(line);
  if (!prefix) return null;
  const normalized = prefix[1].toUpperCase().replace(/\s/g, '').replace(/['’][IL]/g, 'T').replace(/0/g, 'O');
  return normalized === 'OGGETTO' ? prefix[0] : null;
}

export const isNoticeSubjectLine = line => subjectLabel(line) !== null;

export function extractNoticeSubject(text) {
  const lines = String(text ?? '').split(/\r?\n/).map(line => line.normalize('NFKC').replace(/\s+/g, ' ').trim());
  const start = lines.findIndex(line => subjectLabel(line) !== null);
  if (start < 0) return '';
  const first = lines[start].slice(subjectLabel(lines[start]).length).trim();
  const parts = first ? [first] : [];
  for (const line of lines.slice(start + 1, start + 7)) {
    if (!line) continue;
    if (parts.length >= 4) break;
    if (BODY.test(line) || LEAD.test(line) || /[.!?]$/.test(parts.at(-1) || '') || line.length > 130) break;
    if (parts.join(' ').length + line.length > 210) break;
    if (/[-\u00ad]$/.test(parts.at(-1) || '') && /^[a-zà-öø-ÿ]/.test(line)) parts[parts.length - 1] = parts.at(-1).slice(0, -1) + line;
    else parts.push(line);
  }
  return parts.join(' ').replace(/\s+/g, ' ').replace(/[\s.]+$/, '').trim();
}

export function noticeTitle(text, filename) {
  return extractNoticeSubject(text) || String(filename || '').replace(/\.(?:pdf|docx|png|jpe?g|webp|bmp|txt|md|html?)$/i, '') || 'Documento scolastico';
}
