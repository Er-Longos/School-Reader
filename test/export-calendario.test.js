import test from 'node:test';
import assert from 'node:assert/strict';
import { createCalendarArchive, createCalendarFile } from '../src/services/calendarExport.js';
import { fromNoticeEvent } from '../src/services/savedAgenda.js';

const doc = { id: 'notice-1', name: 'circolare.pdf', text: 'Oggetto: Biblioteca' };
const event = { date: '2027-01-20', time: '09:30', endTime: '10:15', title: 'Biblioteca' };

test('L’identificativo dell’impegno è stabile e non dipende dal nome del file', async () => {
  const a = fromNoticeEvent(event, doc);
  const b = fromNoticeEvent(event, { ...doc, name: 'rinominata.pdf' });
  assert.equal(a.id, b.id);
  assert.notEqual(a.id, fromNoticeEvent({ ...event, date:'2027-01-21' }, doc).id);
  const one = await createCalendarFile({ event:a }).text();
  const bulk = await createCalendarArchive([a, fromNoticeEvent({ ...event, date:'2027-01-21' }, doc)]).text();
  assert.equal(one.match(/^UID:.*$/m)[0], bulk.match(/^UID:.*$/m)[0]);
  assert.match(one, /DTSTART;TZID=Europe\/Rome:20270120T093000/);
  assert.match(one, /DTEND;TZID=Europe\/Rome:20270120T101500/);
});

test('Il file con più impegni contiene un solo calendario e un evento per impegno', async () => {
  const allDay = fromNoticeEvent({ date:'2027-01-31', title:'Termine, iscrizione; sì' }, doc);
  const timed = fromNoticeEvent({ ...event, title: 'Presentazione ' + 'è'.repeat(67), description:'Aula 1\r\nRiga 2' }, doc);
  const blob = createCalendarArchive([allDay,timed]);
  const raw = await blob.text();
  assert.match(blob.type, /^text\/calendar/);
  assert.equal([...raw.matchAll(/BEGIN:VCALENDAR/g)].length, 1);
  assert.equal([...raw.matchAll(/BEGIN:VEVENT/g)].length, 2);
  assert.ok(raw.endsWith('END:VCALENDAR\r\n'));
  assert.ok(raw.split('\r\n').every(line => new TextEncoder().encode(line).length <= 75));
  assert.match(raw, /DTSTART;VALUE=DATE:20270131\r\nDTEND;VALUE=DATE:20270201/);
  assert.match(raw, /SUMMARY:Termine\\, iscrizione\\; sì/);
  assert.match(raw, /DESCRIPTION:Aula 1\\nRiga 2/);
});
