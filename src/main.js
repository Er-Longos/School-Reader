import './styles/style.css';
import { readPdf } from './readers/pdfReader.js';
import { readImage } from './readers/imageReader.js';
import { readDocx } from './readers/docxReader.js';
import { readText } from './readers/textReader.js';
import { extractEvents } from './services/dateExtractor.js';
import { noticeTitle } from './services/noticeTitle.js';
import { extractKeyPoints } from './services/summaryExtractor.js';
import { analyzeClassRelevance } from './services/classRelevance.js';
import { makeSavedCalendar } from './services/savedCalendarView.js';
import { canShareCalendar, downloadCalendarArchive, shareCalendarArchive } from './services/calendarExport.js';
import { fromNoticeEvent } from './services/savedAgenda.js';
import { saveDocument, listDocuments, deleteDocument, listCalendarActivities, saveCalendarActivity, removeCalendarActivity } from './database/storage.js';

const app = document.querySelector('#app');
app.innerHTML = `<main class="shell"><header class="top"><div class="brand"><img src="/icons/app.svg" alt=""><div><h1>School Reader</h1><p>Le comunicazioni scolastiche, anche offline</p></div></div><div class="top-actions"><button class="theme-toggle" id="theme-toggle" type="button" aria-pressed="false" title="Attiva tema scuro"><span class="theme-icon" aria-hidden="true">☾</span><span class="theme-label">Tema scuro</span></button><div class="status" id="status">● Pronto</div></div></header><section class="class-profile" aria-labelledby="class-title"><div class="class-profile-copy"><h2 id="class-title">Destinatari da controllare</h2><label for="class-input">Classe, sezione, anno o destinatari</label></div><input id="class-input" type="text" maxlength="24" placeholder="Inserisci i destinatari" autocomplete="off" aria-describedby="class-help"><span id="class-help">Scrivi il destinatario direttamente. Il tipo viene riconosciuto automaticamente.</span></section><section class="drop" id="drop"><h2>Apri una circolare o uno screenshot</h2><p>PDF, immagini, DOCX, TXT, MD e HTML</p><button class="button" id="choose">Scegli un file</button><input id="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.bmp,.docx,.txt,.md,.html,.htm" hidden><p class="hint">I file restano sul tuo dispositivo. Nessun caricamento online.</p></section><div class="notice" id="notice" role="status"></div><section class="layout"><aside class="panel"><h2>Documenti salvati</h2><div class="list" id="list"></div></aside><article class="panel" id="viewer"><h2>Anteprima</h2><p class="empty">Scegli un file: qui vedrai il testo estratto e le date individuate.</p></article></section><section class="panel agenda" id="saved-calendar" aria-labelledby="agenda-title"></section></main>`;
const $ = s => document.querySelector(s);
const status = $('#status');
const say = message => { $('#notice').textContent = message; };
const classInput = $('#class-input');
const CLASS_KEY = 'school-reader.class';
const THEME_KEY = 'school-reader.theme';
const storageGet = key => { try { return localStorage.getItem(key) || ''; } catch { return ''; } };
const storageSet = (key, value) => { try { localStorage.setItem(key, value); } catch { /* il documento deve aprirsi anche senza salvataggio locale */ } };
let selectedClass = storageGet(CLASS_KEY);
let currentDoc = null;
let savedDocs = [];
let calendarEntries = [];
let viewerActivities = [];
let isReading = false;
classInput.value = selectedClass;
const themeButton = $('#theme-toggle');
function setTheme(theme) {
  const dark = theme === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeButton.setAttribute('aria-pressed', String(dark));
  themeButton.title = dark ? 'Attiva tema chiaro' : 'Attiva tema scuro';
  themeButton.innerHTML = dark
    ? '<span class="theme-icon" aria-hidden="true">☀</span><span class="theme-label">Tema chiaro</span>'
    : '<span class="theme-icon" aria-hidden="true">☾</span><span class="theme-label">Tema scuro</span>';
}
setTheme(storageGet(THEME_KEY) || 'light');
themeButton.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  storageSet(THEME_KEY, next);
  setTheme(next);
});

const calendar = makeSavedCalendar($('#saved-calendar'), {
  escape: escapeHtml,
  onOpen: id => {
    const document = savedDocs.find(doc => doc.id === id);
    if (document) {
      showDoc(document, true);
      $('#viewer h2').focus({ preventScroll: true });
    }
  },
  onExport: exportEvents,
  onSave: saveActivity,
  onRemove: removeActivity,
  onShare: shareActivities,
  shareAvailable: canShareCalendar()
});
async function refreshList(addedId) {
  let docs = [];
  try { docs = await listDocuments(); } catch { docs = []; }
  savedDocs = docs;
  calendar.update(savedDocs, selectedClass, calendarEntries, { addedId });
  $('#list').innerHTML = docs.length ? docs.map(d => `<div class="doc" data-id="${d.id}"><strong>${escapeHtml(noticeTitle(d.text, d.name))}</strong><small>${new Date(d.createdAt).toLocaleDateString('it-IT')}</small></div>`).join('') : '<p class="empty">I documenti che apri compariranno qui.</p>';
  $('#list').querySelectorAll('.doc').forEach(el => el.onclick = () => showDoc(docs.find(d => d.id === el.dataset.id), true));
}

function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

function calendarMessage(message) {
  say(message);
  calendar.message(message);
}

function exportEvents(input, archive = false) {
  const events = Array.isArray(input) ? input : [input];
  downloadCalendarArchive(events, archive);
  calendarMessage(archive ? `File .ics scaricato: ${events.length} ${events.length === 1 ? 'impegno' : 'impegni'}.`
    : 'Evento .ics scaricato. Puoi importarlo nella tua app calendario.');
}

async function shareActivities(events) {
  try { await shareCalendarArchive(events, true); }
  catch (error) {
    if (error?.name !== 'AbortError') calendarMessage('Condivisione non disponibile. Usa “Scarica tutti (.ics)”.');
  }
}

function syncSaveButtons() {
  const ids = new Set(calendarEntries.map(entry => entry.id));
  $('#viewer').querySelectorAll('[data-save-event]').forEach(button => {
    const saved = ids.has(viewerActivities[Number(button.dataset.saveEvent)]?.id);
    button.disabled = saved;
    button.textContent = saved ? 'Salvato nel calendario' : 'Salva nel calendario';
  });
}

async function saveActivity(activity) {
  try {
    await saveCalendarActivity(activity);
    calendarEntries = [...calendarEntries.filter(entry => entry.id !== activity.id), activity];
    calendar.update(savedDocs, selectedClass, calendarEntries, { activated: activity });
    syncSaveButtons();
    calendarMessage('Impegno salvato nel calendario del sito.');
  } catch (error) {
    calendarMessage(`Impossibile salvare l’impegno. ${error.message || 'Riprova.'}`);
  }
}

async function removeActivity(activity) {
  try {
    await removeCalendarActivity(activity.id);
    calendarEntries = calendarEntries.filter(entry => entry.id !== activity.id);
    calendar.update(savedDocs, selectedClass, calendarEntries);
    syncSaveButtons();
    calendarMessage('Impegno rimosso dal calendario del sito.');
  } catch (error) {
    calendarMessage(`Impossibile rimuovere l’impegno. ${error.message || 'Riprova.'}`);
  }
}

function showDoc(doc, scrollToViewer = false) {
  currentDoc = doc;
  const title = noticeTitle(doc.text, doc.name);
  let events = [];
  let relevance = { state: 'verify' };
  let keyPoints = [];
  try {
    events = extractEvents(doc.text, selectedClass, new Date(doc.createdAt));
    relevance = events.some(event => event.type === 'schedule') ? { state: 'relevant' } : analyzeClassRelevance(doc.text, selectedClass);
    keyPoints = relevance.state === 'not-relevant' ? [] : extractKeyPoints(doc.text, 3, events[0]);
  } catch {
    // Anche se l'analisi fallisce, titolo e testo completo devono restare visibili.
    events = [];
    keyPoints = [];
  }
  const badge = relevance.state === 'relevant' ? '<p class="relevance relevant">✓ Pertinente</p>' : relevance.state === 'not-relevant' ? '<p class="relevance not-relevant">Non pertinente</p>' : relevance.state === 'unconfigured' ? '<p class="relevance verify">Inserisci un destinatario</p>' : '<p class="relevance verify">Destinatari da verificare</p>';
  viewerActivities = events.map(event => fromNoticeEvent(event, doc));
  const eventCards = events.map((e, i) => `<div class="event"><div><b>${escapeHtml(e.date)}${e.time ? ` · ${escapeHtml(e.time)}${e.endTime ? `–${escapeHtml(e.endTime)}` : ''}` : ''}</b><br><strong>${escapeHtml(e.title || "Impegno scolastico")}</strong>${e.description ? `<br>${escapeHtml(e.description)}` : ""}</div><div class="calendar-event-actions"><button type="button" class="agenda-control" data-save-event="${i}">Salva nel calendario</button><button type="button" class="ics-button" data-event="${i}">Scarica .ics</button></div></div>`).join('');
  $('#viewer').innerHTML = `<div class="reader-title"><div><h2 tabindex="-1">${escapeHtml(title)}</h2><p class="source-filename">${escapeHtml(doc.name)}</p></div><button class="delete" id="delete">Elimina</button></div>${badge}${keyPoints.length ? `<section class="key-points"><h3>Informazioni principali</h3><ul>${keyPoints.map(point => `<li>${escapeHtml(point)}</li>`).join('')}</ul></section>` : ''}<details class="full-text"><summary>Testo completo</summary><div class="text">${escapeHtml(doc.text || 'Nessun testo estratto.')}</div></details>${events.length ? `<div class="events"><p class="hint">Verifica data e ora nel testo prima di esportare.</p>${eventCards}</div>` : '<p class="empty">Nessuna data o orario riconosciuto.</p>'}`;
  if (scrollToViewer) $('#viewer').scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('#viewer').querySelectorAll('[data-event]').forEach(button => button.onclick = () => {
    exportEvents(viewerActivities[Number(button.dataset.event)]);
  });
  $('#viewer').querySelectorAll('[data-save-event]').forEach(button => button.onclick = async () => {
    button.disabled = true;
    const activity = viewerActivities[Number(button.dataset.saveEvent)];
    if (activity) await saveActivity(activity);
    syncSaveButtons();
  });
  syncSaveButtons();
  $('#delete').onclick = async () => { try { await deleteDocument(doc.id); } catch { say('Impossibile eliminare il documento. Riprova.'); return; } currentDoc = null; $('#viewer').innerHTML='<h2>Anteprima</h2><p class="empty">Documento eliminato.</p>'; await refreshList(); };
}

classInput.addEventListener('input', () => {
  selectedClass = classInput.value.trim();
  storageSet(CLASS_KEY, selectedClass);
  if (currentDoc) showDoc(currentDoc);
  calendar.update(savedDocs, selectedClass, calendarEntries);
});

async function openFile(file) {
  if (!file || isReading) return;
  isReading = true;
  const ext = file.name.split('.').pop().toLowerCase();
  const button = $('#choose'); button.disabled = true;
  status.textContent = '● Lettura in corso'; say(`Apro ${file.name}…`);
  try {
    let text;
    if (ext === 'pdf') text = await readPdf(file, ({ page, percent }) => say(`OCR pagina ${page}${percent === undefined ? '…' : `: ${percent}%`}`));
    else if (['png','jpg','jpeg','webp','bmp'].includes(ext)) text = await readImage(file, p => say(`OCR in corso: ${p}%`));
    else if (ext === 'docx') text = await readDocx(file);
    else if (['txt','md','html','htm'].includes(ext)) text = await readText(file);
    else if (ext === 'doc') throw new Error('Il vecchio formato Word .doc non è supportato: salva una copia .docx.');
    else throw new Error('Formato non supportato.');
    if (!text?.trim()) throw new Error('Non è stato trovato testo. Prova con un file più nitido o con il PDF originale.');
    const doc = { id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`, name: file.name, type: file.type || ext, text: text || '', createdAt: Date.now() };
    showDoc(doc, true);
    let saved = true;
    try { await saveDocument(doc); await refreshList(doc.id); } catch { saved = false; }
    say(`${saved ? 'Documento salvato solo su questo dispositivo.' : 'Documento aperto, ma non salvato su questo dispositivo.'} ${doc.text.length ? `${doc.text.length} caratteri estratti.` : 'Non è stato trovato testo.'}`);
  } catch (error) { say(`Errore: ${error.message}`); }
  finally { isReading = false; button.disabled = false; updateConnection(); }
}

$('#choose').onclick = () => $('#file').click();
$('#file').onchange = e => { openFile(e.target.files[0]); e.target.value=''; };
const drop = $('#drop');
drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); openFile(e.dataTransfer.files[0]); };
const updateConnection = () => { if (!isReading) status.textContent = navigator.onLine ? '● Online' : '● Offline'; };
window.addEventListener('online', updateConnection);
window.addEventListener('offline', updateConnection);
updateConnection();
try { calendarEntries = await listCalendarActivities(); }
catch (error) { calendarMessage(`Archivio del calendario non disponibile. ${error.message || ''}`); }
await refreshList();
