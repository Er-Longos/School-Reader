import { extractEvents } from './dateExtractor.js';
import { analyzeClassRelevance } from './classRelevance.js';
import { noticeTitle } from './noticeTitle.js';
import { categorize } from './categories.js';

const pad = value => String(value).padStart(2, '0');
export const monthKey = (year, month) => `${year}-${pad(month)}`;
export const dateKey = (date = new Date()) => `${monthKey(date.getFullYear(), date.getMonth() + 1)}-${pad(date.getDate())}`;

export function shiftMonth(month, offset) {
  const [year, value] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, value - 1 + offset, 1));
  return monthKey(date.getUTCFullYear(), date.getUTCMonth() + 1);
}

export function monthGrid(month) {
  const [year, value] = month.split('-').map(Number);
  const blanks = (new Date(Date.UTC(year, value - 1, 1)).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, value, 0)).getUTCDate();
  const dates = Array.from({ length: Math.ceil((blanks + length) / 7) * 7 }, (_, index) => {
    const day = index - blanks + 1;
    return day > 0 && day <= length ? `${month}-${pad(day)}` : null;
  });
  return dates;
}

export function fromNoticeEvent(event, doc) {
  const sourceTitle = noticeTitle(doc.text, doc.name);
  const title = event.title || sourceTitle;
  const time = event.time || '';
  const endTime = event.endTime || '';
  const id = JSON.stringify([doc.id, event.date, time, endTime, event.type || 'notice']);
  const category = event.type === 'deadline' ? { id: 'deadline' }
    : categorize(sourceTitle, title, event.description, event.context);
  return { id, date: event.date, ...(event.endDate ? { endDate: event.endDate } : {}), time, endTime, title,
    description: event.description || '', category: category.id,
    sourceId: doc.id, sourceName: doc.name, sourceTitle };
}

// Due impegni sono "lo stesso" se hanno stesso titolo, date e orari, anche se vengono da file diversi
// (per esempio la stessa circolare aperta due volte).
export const activityKey = activity => [
  String(activity.title ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(),
  activity.date, activity.endDate || '', activity.time || '', activity.endTime || ''
].join('|');

export function dedupeActivities(activities) {
  const seen = new Set();
  return activities.filter(activity => { const key = activityKey(activity); return seen.has(key) ? false : (seen.add(key), true); });
}

// Gli impegni salvati sono una copia: se la circolare di origine viene riletta con regole
// migliori (es. un periodo prima non riconosciuto), la copia salvata si allinea.
// Quelli modificati a mano ("edited") o creati a mano non si toccano.
const SYNC_FIELDS = ['endDate', 'description', 'title', 'category'];
export function refreshSavedFromSources(saved, suggestions) {
  const byId = new Map(suggestions.map(activity => [activity.id, activity]));
  const changed = [];
  const entries = saved.map(entry => {
    const fresh = byId.get(entry.id);
    if (!fresh || String(entry.id).includes('edited')) return entry;
    if (SYNC_FIELDS.every(field => (entry[field] || '') === (fresh[field] || ''))) return entry;
    const updated = { ...entry, ...Object.fromEntries(SYNC_FIELDS.map(field => [field, fresh[field] || ''])) };
    if (!fresh.endDate) delete updated.endDate;
    changed.push(updated);
    return updated;
  });
  return { entries, changed };
}

export const sortActivities = events => [...events].sort((a, b) => a.date.localeCompare(b.date) ||
  (a.time || '').localeCompare(b.time || '') || a.title.localeCompare(b.title, 'it-IT'));

export function collectSavedActivities(documents, selected = '') {
  const events = [];
  for (const doc of documents) {
    if (!doc?.text) continue;
    const matches = extractEvents(doc.text, selected, new Date(doc.createdAt));
    if (!matches.length) continue;
    // Per le tabelle vale il turno riconosciuto, che espande anche 2A-C a 2B.
    if (!matches.some(activity => activity.type === 'schedule')
      && analyzeClassRelevance(doc.text, selected).state === 'not-relevant') continue;
    for (const activity of matches) events.push(fromNoticeEvent(activity, doc));
  }
  return dedupeActivities(sortActivities(events));
}

export function initialAgendaMonth(events, today = dateKey()) {
  const thisMonth = today.slice(0, 7);
  if (events.some(event => event.date.startsWith(thisMonth))) return thisMonth;
  return (events.find(event => event.date >= today) || events.at(-1))?.date.slice(0, 7) || thisMonth;
}

// Un impegno copre ogni giorno tra la data di inizio e la fine (se è un periodo).
export const lastDay = activity => activity.endDate && activity.endDate > activity.date ? activity.endDate : activity.date;
export const coversDate = (activity, iso) => iso >= activity.date && iso <= lastDay(activity);
export const activitiesCovering = (activities, iso) => activities.filter(activity => coversDate(activity, iso));
export const overlapsMonth = (activity, month) => activity.date <= `${month}-31` && lastDay(activity) >= `${month}-01`;

// Colore stabile (0-5) per ogni periodo, uguale su tutti i giorni.
export function periodColor(activity, palette = 6) {
  let hash = 0;
  for (const char of String(activity.id)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % palette;
}
