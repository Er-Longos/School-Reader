import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCircolare } from '../src/services/circolareAnalyzer.js';
import { extractEvents } from '../src/services/dateExtractor.js';

const uscita = `ISTITUTO TECNICO STATALE BELLUZZI DA VINCI
Via esempio 1, 47921 Rimini - Tel. 0541 000000
Prot. n. 1234 Rimini, 10 dicembre 2026
Ai docenti
Agli alunni delle classi 3A e 3B
OGGETTO: Uscita didattica al Tecnopolo
di Rimini - classi 3A e 3B
Si comunica che lunedì 14 dicembre 2026 le classi 3A e 3B parteciperanno a un'uscita didattica presso il Tecnopolo di Rimini. Il ritrovo è previsto alle ore 8:30 in Piazzale Fada e il rientro alle ore 12:52. Gli alunni dovranno consegnare l'autorizzazione firmata entro il 12 dicembre 2026. Per ulteriori informazioni contattare la segreteria.
Allegati: modulo di autorizzazione; programma della giornata
Il Dirigente Scolastico
Prof. Mario Rossi`;

test('oggetto su due righe, destinatari e descrizione completa', () => {
  const result = analyzeCircolare(uscita, '3A');
  assert.equal(result.subject, 'Uscita didattica al Tecnopolo di Rimini - classi 3A e 3B');
  assert.match(result.recipients, /docenti/i);
  assert.match(result.recipients, /3A/);
  assert.match(result.description, /classi 3A e 3B parteciperanno/);
  assert.match(result.description, /autorizzazione firmata entro il 12 dicembre 2026\./);
  assert.ok(result.description.length <= 340);
  assert.doesNotMatch(result.description, /segreteria|Dirigente|Prot\./i);
});

test('distingue evento e scadenza e non usa la data del protocollo', () => {
  const events = extractEvents(uscita, '3A');
  assert.deepEqual(events.map(event => [event.date, event.type]), [
    ['2026-12-12', 'deadline'],
    ['2026-12-14', 'event']
  ]);
  assert.equal(events[1].time, '08:30');
  assert.equal(events[1].endTime, '12:52');
  assert.match(events[1].place, /Tecnopolo|Piazzale Fada/i);
});

test('frase molto lunga: sceglie clausole complete senza tagliare parole', () => {
  const text = `OGGETTO: Adozione libri di testo a.s. 2026/2027
Si comunica ai docenti che, per consentire alla segreteria di predisporre gli elenchi definitivi e di verificare la disponibilità dei testi presso i fornitori, le proposte di adozione dei libri di testo dovranno essere inserite nel portale entro il 20 gennaio 2027, indicando codice ISBN, titolo, autore e prezzo aggiornato, mentre eventuali variazioni successive dovranno essere motivate per iscritto e approvate dal collegio docenti.`;
  const result = analyzeCircolare(text, 'docenti');
  assert.match(result.description, /20 gennaio 2027/);
  assert.ok(result.description.length <= 340);
  assert.match(result.description, /[.!?]$/);
  assert.equal(result.deadline?.date, '2027-01-20');
});

test('calendario consigli: espande gli intervalli di classi e include i docenti', () => {
  const text = `OGGETTO: Consigli di classe
14/12/2026 lunedì
15.00 - 16.00 3A-C
16.00 - 17.00 4A
15/12/2026 martedì
15.00 - 16.00 3B`;
  const forClass = extractEvents(text, '3B');
  assert.equal(forClass.length, 2);
  assert.deepEqual(forClass[0].classes, ['3A', '3B', '3C']);
  const forTeachers = extractEvents(text, 'docenti');
  assert.equal(forTeachers.length, 3);
});

test('anno implicito dopo una circolare di dicembre', () => {
  const text = `Prot. n. 9 Rimini, 16 dicembre 2026
OGGETTO: Assemblea di istituto
L'assemblea si terrà il 20 gennaio alle ore 9:00 in auditorium.`;
  const events = extractEvents(text, 'docenti');
  assert.equal(events[0].date, '2027-01-20');
  assert.equal(events[0].time, '09:00');
});
