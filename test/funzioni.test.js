import test from 'node:test';
import assert from 'node:assert/strict';
import { categorize } from '../src/services/categories.js';
import { upcomingActivities, daysFrom, countdownLabel } from '../src/services/upcoming.js';
import { filterDocuments } from '../src/services/search.js';
import { createBackup, parseBackup } from '../src/services/backup.js';
import { createCalendarArchive } from '../src/services/calendarExport.js';
import { fromNoticeEvent, activitiesCovering, overlapsMonth, periodColor } from '../src/services/savedAgenda.js';

test('categorie: parole chiave per tipo di impegno', () => {
  assert.equal(categorize('Visita al Tecnopolo di Rimini').id, 'trip');
  assert.equal(categorize('Convocazione Consigli di Classe').id, 'meeting');
  assert.equal(categorize('Sospensione attività didattiche – Festività natalizie').id, 'closure');
  assert.equal(categorize('consegnare le programmazioni entro il 10 gennaio').id, 'deadline');
  assert.equal(categorize('Qualcosa di vario').id, 'other');
});

test('prossimi impegni: ordine, orizzonte e conto alla rovescia', () => {
  const list = [
    { id: 'a', date: '2026-12-30', title: 'A' }, { id: 'b', date: '2026-12-22', title: 'B' },
    { id: 'c', date: '2026-12-01', title: 'passato' }, { id: 'd', date: '2027-03-01', title: 'lontano' },
    { id: 'e', date: '2026-12-20', endDate: '2027-01-06', title: 'in corso' }
  ];
  const result = upcomingActivities(list, '2026-12-22', 30);
  assert.deepEqual(result.map(item => item.activity.id), ['e', 'b', 'a']);
  assert.equal(result[0].label, 'in corso');
  assert.equal(result[1].label, 'oggi');
  assert.equal(result[2].label, 'tra 8 giorni');
  assert.equal(daysFrom('2026-12-31', '2027-01-01'), 1);
  assert.equal(countdownLabel(1), 'domani');
});

test('ricerca: ignora accenti e maiuscole e richiede tutte le parole', () => {
  const docs = [{ id: 1, name: 'a.pdf', text: 'Visita al Tecnopolo di Rimini' }, { id: 2, name: 'b.pdf', text: 'Sospensione attività didattiche' }];
  assert.deepEqual(filterDocuments(docs, 'ATTIVITA didattiche').map(doc => doc.id), [2]);
  assert.deepEqual(filterDocuments(docs, 'tecnopolo rimini').map(doc => doc.id), [1]);
  assert.equal(filterDocuments(docs, '').length, 2);
});

test('backup: round trip e rifiuto di file non validi', () => {
  const docs = [{ id: 'd1', name: 'x.pdf', text: 'ciao', createdAt: 1 }];
  const acts = [{ id: 'a1', date: '2027-01-07', title: 'Evento' }, { id: 'rotto', date: 'ieri', title: 'x' }];
  const restored = parseBackup(createBackup(docs, acts));
  assert.equal(restored.documents.length, 1);
  assert.equal(restored.activities.length, 1);
  assert.equal(restored.skipped, 1);
  assert.throws(() => parseBackup('non json'), /non è un backup valido/);
  assert.throws(() => parseBackup('{"app":"altro"}'), /non è un backup di School Reader/);
});

test('ICS: un periodo diventa un evento di più giorni a giornata intera', async () => {
  const text = await createCalendarArchive([{ id: 'p', date: '2026-12-24', endDate: '2027-01-06', time: '', title: 'Sospensione' }]).text();
  assert.match(text, /DTSTART;VALUE=DATE:20261224/);
  assert.match(text, /DTEND;VALUE=DATE:20270107/);
});

test('fromNoticeEvent aggiunge categoria e fine periodo', () => {
  const doc = { id: 'd', name: 'c302.pdf', text: 'OGGETTO: Sospensione attività didattiche' };
  const activity = fromNoticeEvent({ date: '2026-12-24', endDate: '2027-01-06', title: 'Sospensione attività didattiche' }, doc);
  assert.equal(activity.category, 'closure');
  assert.equal(activity.endDate, '2027-01-06');
});

test('un periodo copre ogni giorno, anche a cavallo di due mesi', () => {
  const period = { id: 'p', date: '2026-12-24', endDate: '2027-01-06', title: 'Sospensione' };
  const single = { id: 's', date: '2026-12-31', title: 'Evento' };
  const all = [period, single];
  assert.deepEqual(activitiesCovering(all, '2026-12-24').map(item => item.id), ['p']);
  assert.deepEqual(activitiesCovering(all, '2026-12-31').map(item => item.id), ['p', 's']);
  assert.deepEqual(activitiesCovering(all, '2027-01-06').map(item => item.id), ['p']);
  assert.deepEqual(activitiesCovering(all, '2027-01-07'), []);
  assert.equal(overlapsMonth(period, '2026-12'), true);
  assert.equal(overlapsMonth(period, '2027-01'), true);
  assert.equal(overlapsMonth(period, '2027-02'), false);
  assert.equal(periodColor(period), periodColor({ ...period }));
});

test('nome file .ics con data e ora di download', async () => {
  const { fileName } = await import('../src/services/calendarExport.js');
  const d = new Date(2026, 11, 23, 8, 14, 5);
  assert.equal(fileName(1, false, d), 'impegno-school-reader_2026-12-23_08-14-05.ics');
  assert.equal(fileName(3, false, d), 'calendario-school-reader_2026-12-23_08-14-05.ics');
  assert.equal(fileName(1, true, d), 'calendario-school-reader_2026-12-23_08-14-05.ics');
});

test('impegni uguali da file diversi sono lo stesso impegno', async () => {
  const { activityKey, dedupeActivities } = await import('../src/services/savedAgenda.js');
  const a = { id: 'x1', title: 'Visita al Tecnopolo', date: '2026-12-14', time: '07:52', endTime: '' };
  const b = { id: 'x2', title: 'visita al  Tecnopolo!', date: '2026-12-14', time: '07:52', endTime: '' };
  const c = { id: 'x3', title: 'Visita al Tecnopolo', date: '2026-12-15', time: '07:52', endTime: '' };
  assert.equal(activityKey(a), activityKey(b));
  assert.notEqual(activityKey(a), activityKey(c));
  assert.deepEqual(dedupeActivities([a, b, c]).map(x => x.id), ['x1', 'x3']);
});

test('un impegno salvato si allinea alla circolare riletta (periodo ora riconosciuto)', async () => {
  const { refreshSavedFromSources } = await import('../src/services/savedAgenda.js');
  const saved = [{ id: 'a', title: 'Lavori', date: '2027-01-07', description: '', category: 'info' },
    { id: 'edited-1', title: 'Mio', date: '2027-01-08' }];
  const suggestions = [{ id: 'a', title: 'Lavori', date: '2027-01-07', endDate: '2027-01-19', description: 'fino al 19 gennaio 2027', category: 'info' },
    { id: 'edited-1', title: 'Altro', date: '2027-01-08', endDate: '2027-01-09' }];
  const { entries, changed } = refreshSavedFromSources(saved, suggestions);
  assert.equal(changed.length, 1);
  assert.equal(entries[0].endDate, '2027-01-19');
  assert.equal(entries[1].title, 'Mio');
  assert.equal(refreshSavedFromSources(entries, suggestions).changed.length, 0);
});
