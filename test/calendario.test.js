import test from 'node:test';
import assert from 'node:assert/strict';
import { shiftMonth, monthGrid, collectSavedActivities, initialAgendaMonth } from '../src/services/savedAgenda.js';

test('La griglia comincia dal lunedì e include il giorno bisestile', () => {
  const dates = monthGrid('2028-02');
  assert.equal(dates[0], null);
  assert.equal(dates[1], '2028-02-01');
  assert.ok(dates.includes('2028-02-29'));
  assert.equal(dates.length % 7, 0);
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2027-01', -1), '2026-12');
});
test('L’agenda usa soltanto le circolari salvate e ordina gli impegni', () => {
  const entries = [
    { id:'b', name:'b.pdf', createdAt:1769000000000, text:'Oggetto: Riunione\nLa riunione sarà il 20 marzo 2026 alle ore 09:00.' },
    { id:'a', name:'a.docx', createdAt:1769000000000, text:'Oggetto: Biblioteca\nLa visita sarà il 19 marzo 2026 alle 08:15.' },
    { id:'none', name:'c.png', createdAt:1769000000000, text:'Oggetto: Saluti' }
  ];
  const events = collectSavedActivities(entries);
  assert.deepEqual(events.map(event => [event.sourceId,event.date,event.time]), [['a','2026-03-19','08:15'],['b','2026-03-20','09:00']]);
  assert.equal(collectSavedActivities(entries.slice(1)).length, 1);
  assert.equal(initialAgendaMonth(events, '2026-02-05'), '2026-03');
  assert.equal(initialAgendaMonth(events, '2026-04-05'), '2026-03');
  assert.equal(initialAgendaMonth([], '2026-04-05'), '2026-04');
});
test('I turni di altre classi non entrano nella propria agenda', () => {
  const doc = { id:'turni', name:'turni.docx', createdAt:1769000000000, text:'OGGETTO: Consigli di classe\n20/03/2026 venerdì\n14.00 - 15.00 2A-C\n15.00 - 16.00 3A' };
  const events = collectSavedActivities([doc], '2B');
  assert.equal(events.length, 1);
  assert.equal(events[0].time, '14:00');
  assert.equal(collectSavedActivities([doc], '2D').length, 0);
});
