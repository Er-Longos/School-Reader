import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeClass, analyzeClassRelevance } from '../src/services/classRelevance.js';
import { extractEvents } from '../src/services/dateExtractor.js';
import { collectSavedActivities } from '../src/services/savedAgenda.js';

test('VI, Vi, V I e 5I sono la stessa classe', () => {
  for (const form of ['VI','Vi','V I','V° I','5i','5ª I']) assert.equal(normalizeClass(form),'5I');
  assert.equal(normalizeClass('IV B'),'4B');
  assert.equal(normalizeClass('I'),'I');
});
test('Un oggetto OCR con Classi VH e VI riconosce le due quinte', () => {
  const notice = "Att Classi VH e VI ' di FSL/Orientamento\nL’uscita si terrà il 14 dicembre 2026.";
  assert.deepEqual(analyzeClassRelevance(notice,'Vi'), { state:'relevant', classes:['5H','5I'], reason:'Riguarda la classe 5I' });
  assert.equal(analyzeClassRelevance(notice,'5A').state,'not-relevant');
  const docs = [{ id:'x', text:notice, name:'circolare.png', createdAt:Date.UTC(2026,11,12) }];
  assert.equal(collectSavedActivities(docs,'VI')[0]?.date,'2026-12-14');
});
test('Un elenco di destinatari OCR corregge SI in 5I senza indovinare 56', () => {
  const notice = 'Alle studentesse e agli studenti delle\nseguenti classi:\n1F, IG, 1H, 1L, ZA, ZC\n\n43, 4D, 4F, 4L\n\nSA, so, 56, SI, SH\nAi docenti delle classi';
  assert.equal(analyzeClassRelevance(notice,'Vi').state,'relevant');
  assert.ok(analyzeClassRelevance(notice,'Vi').classes.includes('5I'));
  assert.ok(!analyzeClassRelevance(notice,'Vi').classes.includes('5G'));
});
test('Le lettere “Si” e “si” nel testo normale non diventano 5I', () => {
  for (const notice of ['Si comunica che la visita è confermata.', 'Alle classi si comunica una variazione.', 'Prossime classi SI COMUNICA la chiusura.']) {
    assert.equal(analyzeClassRelevance(notice,'VI').state,'verify');
  }
});
test('Le classi romane nei turni usano lo stesso abbinamento', () => {
  const notice = 'OGGETTO: Consigli di classe\n20/03/2026 venerdì\n14.00 - 15.00 VH, VI\n15.00 - 16.00 3A';
  assert.equal(extractEvents(notice,'Vi')[0]?.time,'14:00');
});

test('gli screenshot piccoli vengono ingranditi per l’OCR', async () => {
  const { ocrScale } = await import('../src/readers/imagePrep.js');
  assert.ok(Math.abs(ocrScale(610, 1328) - 1900 / 610) < 1e-9);
  assert.equal(ocrScale(2400, 3000), 1);
  assert.equal(ocrScale(100, 100), 4);
});
