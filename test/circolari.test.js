import test from 'node:test';
import assert from 'node:assert/strict';
import { extractNoticeSubject, noticeTitle } from '../src/services/noticeTitle.js';
import { analyzeClassRelevance } from '../src/services/classRelevance.js';
import { extractEvents } from '../src/services/dateExtractor.js';
import { extractKeyPoints } from '../src/services/summaryExtractor.js';
import { createCalendarFile } from '../src/services/calendarExport.js';

const febbraio = 'Prot. n. 14 del 10 febbraio 2026\nOGGETTO: Visita alla biblioteca\nSi comunica che la visita si svolgerà il 20 marzo presso la biblioteca.\nIl ritrovo è alle ore 09:00.';
const date = (text, target = '') => extractEvents(text, target, new Date(2026, 11, 17))[0];

test('La data di protocollo è il riferimento, anche riaprendo la circolare mesi dopo', () => {
  assert.equal(date(febbraio).date, '2026-03-20');
  assert.equal(extractEvents(febbraio, '', new Date(2028, 1, 1))[0].date, '2026-03-20');
});
test('Un evento di gennaio dopo un protocollo di dicembre passa all’anno successivo', () => {
  const notice = 'Data: 10/12/2026\nOggetto: Biblioteca\nLa visita si svolgerà il 20 gennaio.';
  assert.equal(date(notice).date, '2027-01-20');
  assert.equal(date(notice.replace('20 gennaio', '20 gennaio 2026')).date, '2026-01-20');
});
test('Senza protocollo si usa la data d’importazione e non la prima data di un evento', () => {
  const notice = 'Visita il 20 marzo.\nIncontro il 5 aprile 2024.';
  assert.equal(date(notice).date, '2027-03-20');
});
test('Oggetto su più righe, seguito da destinatari e testo', () => {
  const notice = 'O G G E T T O : Visita al museo\ndelle classi seconde\nAlle famiglie\nSi comunica che la visita è confermata.';
  assert.equal(extractNoticeSubject(notice), 'Visita al museo delle classi seconde');
  assert.equal(noticeTitle('Testo senza oggetto', 'circolare-14.docx'), 'circolare-14');
});
test('La sintesi mantiene scadenza, titolo completo e orario', () => {
  const notice = 'Prot. 12 del 4 febbraio 2026\nOGGETTO: Visita al museo\ndelle classi 2A e 2B\nSi comunica che la visita si svolgerà il 20 marzo presso il museo.\nIl ritrovo è alle 08:15 e il rientro è alle 13:30.\nConsegnare l’autorizzazione firmata entro il 16 marzo.';
  const event = date(notice);
  assert.equal(event.title, 'Visita al museo delle classi 2A e 2B');
  assert.equal(event.time, '08:15');
  assert.equal(event.endTime, '13:30');
  assert.match(extractKeyPoints(notice, 3, event).join(' '), /autorizzazione.*16 marzo/i);
});
test('La tabella dei consigli conserva l’intervallo di classi e la data scritta', () => {
  const notice = 'OGGETTO: Consigli di classe\n20/03/2026 giovedì\n14.00 - 15.00 2A-C\n15.00 - 16.00 3A';
  assert.equal(date(notice, '2B').date, '2026-03-20');
  assert.equal(date(notice, '2B').time, '14:00');
  assert.equal(date(notice, '2D'), undefined);
});
test('Una data impossibile viene scartata', () => {
  assert.equal(date('La visita si svolgerà il 31 febbraio 2026.'), undefined);
});
test('Export ICS: l’orario di fine a cavallo di mezzanotte cade il giorno seguente', async () => {
  const file = createCalendarFile({ event: { date: '2026-12-31', time: '23:45', title: 'Riunione' } });
  assert.match(await file.text(), /DTEND;TZID=Europe\/Rome:20270101T001500/);
});
test('La data numerica senza anno è riconosciuta senza scambiare l’ora per una data', () => {
  const notice = 'Prot. 12 del 4 febbraio 2026\nIncontro il 20/03 alle 08.15.';
  assert.equal(date(notice).date, '2026-03-20');
  assert.equal(date(notice).time, '08:15');
});
test('La ricomposizione tollera l’apostrofo e gli spazi spuri dell’OCR', () => {
  const notice = "OGGE'ITO: Visita alla biblioteca\n\ndelle classi seconde\n\nSi comunica che la visita si svolgerà il 20 marzo.";
  assert.equal(extractNoticeSubject(notice), 'Visita alla biblioteca delle classi seconde');
});
test('La sintesi di una scansione non ripete l’oggetto OCR e conserva la scadenza', () => {
  const notice = febbraio.replace('OGGETTO: Visita alla biblioteca', "OGGE'ITO: Visita alla biblioteca\n\ndelle classi seconde\n")
    + '\n\nConsegnare l’autorizzazione entro il 16 marzo.';
  const points = extractKeyPoints(notice, 3, date(notice)).join(' ');
  assert.doesNotMatch(points, /OGGE'ITO/);
  assert.match(points, /autorizzazione.*16 marzo/i);
});
test('La prima frase del corpo non finisce nel titolo', () => {
  const notice = 'Oggetto: Biblioteca\nLa visita si svolgerà il 20 marzo alle ore 09:00.';
  assert.equal(extractNoticeSubject(notice), 'Biblioteca');
});

test('una circolare può produrre più eventi: attività principale e scadenza', () => {
  const text = `Circolare n. 91 - Rimini, 14 dicembre 2026
Oggetto: Convocazione Collegio Docenti
I docenti sono convocati per il giorno 20 dicembre 2026 alle ore 15.00 presso l'aula magna per il collegio docenti. Si ricorda di consegnare le programmazioni entro il 10 gennaio 2027.`;
  const events = extractEvents(text, 'Docenti', new Date(2026, 11, 15));
  assert.equal(events.length, 2);
  assert.equal(events[0].date, '2026-12-20');
  assert.equal(events[0].time, '15:00');
  assert.equal(events[1].date, '2027-01-10');
  assert.equal(events[1].type, 'deadline');
  assert.match(events[1].title, /^Scadenza: consegnare le programmazioni/);
});

test('la data di protocollo non diventa un evento aggiuntivo', () => {
  const text = `Prot. 1234 del 12 dicembre 2026
Oggetto: Uscita didattica
Le classi 5I parteciperanno all'uscita didattica il giorno 18 gennaio 2027 alle ore 8.30.`;
  const events = extractEvents(text, '5I', new Date(2026, 11, 15));
  assert.equal(events.length, 1);
  assert.equal(events[0].date, '2027-01-18');
});

test('con una tabella dei turni decide la tabella, non "tutte le classi"', async () => {
  const { hasScheduleTable } = await import('../src/services/dateExtractor.js');
  const text = `Alle famiglie e agli alunni
I Consigli di Classe sono convocati. o.d.g: tutte le classi: proposte di nuove adozioni.
05/05/25 lunedì
14.45 - 15.45 5A 5C-D 5G 5J
17.45 - 18.45 5E 5I`;
  assert.equal(hasScheduleTable(text), true);
  assert.equal(extractEvents(text, '5I', new Date(2025, 3, 29)).length, 1);
  assert.equal(extractEvents(text, 'Z', new Date(2025, 3, 29)).length, 0);
  assert.equal(extractEvents(text, '2B', new Date(2025, 3, 29)).length, 0);
  assert.equal(hasScheduleTable('Uscita didattica il 18 gennaio alle ore 8.30.'), false);
});

test('la data di emissione numerica dopo la città non è un evento', () => {
  const text = `CIRCOLARE N. 295
Rimini, 12/12/2026
Agli studenti delle classi VH, VI
Si comunica che gli alunni parteciperanno all'uscita il 14 dicembre alle ore 8.30.`;
  const events = extractEvents(text, '5I', new Date(2026, 11, 22));
  assert.equal(events[0].date, '2026-12-14');
  assert.ok(events.every(event => event.date !== '2026-12-12'));
});

const C302 = "CIRCOLARE N. 302\nRimini, 19/12/2026\nAlle studentesse e agli studenti\nLoro genitori/tutori/affidatari\nAl personale scolastico\nBacheca\nOGGETTO: Sospensione attività didattiche – Festività natalizie\nSi comunica che, in concomitanza con le festività natalizie, le attività didattiche saranno\nsospese da giovedì 24 dicembre a mercoledì 6 gennaio, per riprendere regolarmente giovedì 7\ngennaio.\nGli uffici di segreteria resteranno aperti, con orario 8.30 – 9.30 e 12.00 – 13.30, nei\nseguenti giorni:\n- 28-29-30 dicembre e 4-5 gennaio.\nSi coglie l’occasione per augurare a tutti Buone Feste.\nIL DIRIGENTE SCOLASTICO\nBarbara Cappellini";
const C306 = "DIRIGENTE SCOLASTICO: Barbara Cappellini DSGA e responsabile del procedimento: dott. Luciano Laurenzi\nPratica istruita da: team gestione permessi alunni prof.ssa Michela Lepore e prof.ssa Tina Tricarico\nCircolare no. 306\nRimini, 21/12/2026\nAi docenti\nAlle studentesse e studenti interessati\nAi loro genitori/tutori/affidatari\nAll’Ufficio Didattica\nAl DSGA\nBacheca\nOGGETTO: Lavori RFI e modifiche temporanee alla viabilità a partire dal 7 gennaio 2027\nSi informano le famiglie che, a partire dal 7 gennaio 2027, saranno introdotte alcune\nmodifiche temporanee alla viabilità, che interesseranno in particolare le linee autobus 4 e\n11.\nI periodi interessati dalle variazioni sono i seguenti:\n● Dal 7 al 19 gennaio 2027\n● Dall’11 al 18 febbraio 2027\nPer conoscere nel dettaglio le modifiche previste, si invitano le famiglie a consultare\nattentamente le informazioni disponibili ai seguenti link:\n● COMUNE: https://www.comune.rimini.it/novita/notizie/rfi-al-i-lavori-di-rinnovo-dei-\nponti-ferroviari-sul-porto-canale-di-rimini\n● START ROMAGNA: https://www.startromagna.it/news/rimini-chiusura-del-ponte-di-\nferro/\nSi raccomanda alle famiglie di prendere attenta visione del materiale informativo\ncondiviso, al fine di organizzare per tempo gli spostamenti e tenere conto delle eventuali\nvariazioni dei percorsi e degli orari.\nRingraziamo per la collaborazione.\nIL DIRIGENTE SCOLASTICO\nBarbara Cappellini";

test('circolare reale C302: sospensione con periodo, valida per tutti', () => {
  const events = extractEvents(C302, '5I', new Date(2026, 11, 22));
  assert.equal(events[0].date, '2026-12-24');
  assert.equal(events[0].endDate, '2027-01-06');
  assert.match(events[0].description, /fino al 6 gennaio 2027/);
  assert.equal(analyzeClassRelevance(C302, '5I').state, 'relevant');
  assert.equal(analyzeClassRelevance(C302, 'Docenti').state, 'relevant');
});

test('circolare reale C306: "linee 4 e 11" non è la classe 4E e i due periodi diventano eventi', () => {
  const events = extractEvents(C306, '5I', new Date(2026, 11, 22));
  assert.deepEqual(events.map(event => event.date), ['2027-01-07', '2027-02-11']);
  assert.equal(events[1].type, 'range');
  assert.notEqual(analyzeClassRelevance(C306, '4E').state, 'relevant');
  assert.equal(analyzeClassRelevance(C306, '5I').state, 'verify');
});

test('l\'orario del programma completa la data della circolare', () => {
  const text = `Circolare n. 295
Rimini, 12/12/2026
Agli studenti delle classi VH, VI
Si comunica che gli alunni parteciperanno all'uscita Lunedì 14 Dicembre.
Programma
ore 7:52-8:30: ingresso in classe
ore 10.00 briefing`;
  const [event] = extractEvents(text, '5I', new Date(2026, 11, 22));
  assert.equal(event.date, '2026-12-14');
  assert.equal(event.time, '07:52');
});

test('periodo con il mese spezzato dal PDF ("gennai o") viene riconosciuto', async () => {
  const { repairSplitMonths } = await import('../src/services/dateExtractor.js');
  const text = `Circolare no. 306
Rimini, 21/12/2026
OGGETTO: Lavori RFI e modifiche temporanee alla viabilità a partire dal 7 gennaio 2027
Si informano le famiglie che, a partire dal 7 gennaio 2027, saranno introdotte alcune modifiche temporanee alla viabilità.
I periodi interessati dalle variazioni sono i seguenti:
● Dal 7 al 19 gennai o 2027
● Dall’11 al 18 febbraio 2027`;
  assert.match(repairSplitMonths(text), /19 gennaio 2027/);
  const events = extractEvents(text, '5I', new Date('2026-12-23'));
  assert.equal(events.length, 2);
  assert.deepEqual([events[0].date, events[0].endDate], ['2027-01-07', '2027-01-19']);
  assert.deepEqual([events[1].date, events[1].endDate], ['2027-02-11', '2027-02-18']);
});
