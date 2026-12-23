import './styles/style.css';
import { readText } from './readers/textReader.js';
import { extractEvents, hasScheduleTable } from './services/dateExtractor.js';
import { noticeTitle } from './services/noticeTitle.js';
import { extractKeyPoints } from './services/summaryExtractor.js';
import { analyzeClassRelevance } from './services/classRelevance.js';
import { makeSavedCalendar } from './services/savedCalendarView.js';
import { downloadCalendarArchive } from './services/calendarExport.js';
import { fromNoticeEvent, collectSavedActivities, dateKey, activityKey, dedupeActivities, refreshSavedFromSources } from './services/savedAgenda.js';
import { CATEGORIES } from './services/categories.js';
import { upcomingActivities } from './services/upcoming.js';
import { filterDocuments } from './services/search.js';
import { createBackup, parseBackup } from './services/backup.js';
import { saveDocument, listDocuments, deleteDocument, listCalendarActivities, saveCalendarActivity, removeCalendarActivity } from './database/storage.js';

const app = document.querySelector('#app');
app.innerHTML = `<main class="shell"><header class="top"><div class="brand"><img src="/icons/app.svg" alt=""><div><h1>School Reader</h1><p>Le comunicazioni scolastiche, anche offline</p></div></div><div class="top-actions"><button class="theme-toggle" id="theme-toggle" type="button" aria-pressed="false" title="Attiva tema scuro"><span class="theme-icon" aria-hidden="true">☾</span><span class="theme-label">Tema scuro</span></button><button class="theme-toggle" id="install" type="button" hidden><span class="theme-icon" aria-hidden="true">⤓</span><span class="theme-label">Installa</span></button><div class="status" id="status">● Pronto</div></div></header><section class="class-profile" aria-labelledby="class-title"><div class="class-profile-copy"><h2 id="class-title">Destinatari da controllare</h2><label for="class-input">Classe, sezione, anno o destinatari</label></div><input id="class-input" type="text" maxlength="24" placeholder="Inserisci i destinatari" autocomplete="off" aria-describedby="class-help"><span id="class-help">Scrivi il destinatario, per esempio 5I o VI, oppure Docenti.</span></section><section class="drop" id="drop"><div class="drop-icon" aria-hidden="true"><svg viewBox="0 0 48 48" width="46" height="46" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 6h14l10 10v24a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/><path d="M28 6v10h10"/><path d="M24 36V24m0 0-5 5m5-5 5 5"/></svg></div><h2>Apri una circolare o uno screenshot</h2><p>PDF, immagini, DOCX, TXT, MD e HTML · puoi scegliere più file insieme</p><button class="button" id="choose">Scegli un file</button><input id="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.bmp,.docx,.txt,.md,.html,.htm" multiple hidden><p class="hint">I file restano sul tuo dispositivo. Nessun caricamento online.</p></section><section class="samples" aria-labelledby="samples-title"><h2 id="samples-title">Non hai un file a portata di mano?</h2><p>Prova subito con due circolari vere, già incluse nell’app (funzionano anche offline):</p><div class="sample-buttons"><button type="button" class="agenda-control" data-sample="C302-sospensione-attivita-festivita-natalizie.pdf" data-name="C302 Sospensione attività didattiche - Festività natalizie.pdf">C302 · Festività natalizie</button><button type="button" class="agenda-control" data-sample="C306-lavori-RFI-viabilita-dal-7-gennaio.pdf" data-name="C306 Lavori RFI e modifiche alla viabilità dal 7 gennaio.pdf">C306 · Lavori RFI e viabilità</button></div></section><div class="notice" id="notice" role="status"></div><section class="panel upcoming" id="upcoming" aria-labelledby="upcoming-title"></section><section class="layout"><aside class="panel"><h2>Documenti salvati</h2><input id="search" class="search" type="search" placeholder="Cerca nelle circolari…" aria-label="Cerca nei documenti salvati" autocomplete="off"><div class="list" id="list"></div><div class="data-actions"><button type="button" class="agenda-control" id="backup-export">Esporta backup</button><button type="button" class="agenda-control" id="backup-import">Ripristina</button><input id="backup-file" type="file" accept=".json,application/json" hidden></div></aside><article class="panel" id="viewer"><h2>Anteprima</h2><p class="empty">Scegli un file: qui vedrai il testo estratto e le date individuate.</p></article></section><section class="panel agenda" id="saved-calendar" aria-labelledby="agenda-title"></section></main>`;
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
  onRemove: removeActivity
});
// Allinea gli impegni salvati a ciò che la circolare dice oggi, così il calendario riflette sempre ciò che dice la circolare.
async function syncSavedWithDocuments() {
  try {
    const { entries, changed } = refreshSavedFromSources(calendarEntries, collectSavedActivities(savedDocs, selectedClass));
    for (const entry of changed) await saveCalendarActivity(entry);
    if (changed.length) calendarEntries = entries;
  } catch { /* se qualcosa va storto restano gli impegni salvati com'erano */ }
}
async function refreshList(addedId) {
  let docs = [];
  try { docs = await listDocuments(); } catch { docs = []; }
  savedDocs = docs;
  await syncSavedWithDocuments();
  calendar.update(savedDocs, selectedClass, calendarEntries, { addedId });
  renderList();
  renderUpcoming();
}

function renderList() {
  const docs = filterDocuments(savedDocs, $('#search').value, doc => noticeTitle(doc.text, doc.name));
  $('#list').innerHTML = docs.length ? docs.map(d => `<div class="doc" data-id="${d.id}"><strong>${escapeHtml(noticeTitle(d.text, d.name))}</strong><small>${new Date(d.createdAt).toLocaleDateString('it-IT')}</small></div>`).join('') : (savedDocs.length ? '<p class="empty">Nessun documento corrisponde alla ricerca.</p>' : '<p class="empty">I documenti che apri compariranno qui.</p>');
  $('#list').querySelectorAll('.doc').forEach(el => el.onclick = () => showDoc(docs.find(d => d.id === el.dataset.id), true));
}

const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map(category => [category.id, category.label]));
const categoryBadge = id => id && CATEGORY_LABEL[id] ? `<span class="kind kind-${escapeHtml(id)}">${escapeHtml(CATEGORY_LABEL[id])}</span>` : '';

function renderUpcoming() {
  const root = $('#upcoming');
  const items = upcomingActivities(dedupeActivities(calendarEntries), dateKey(), 45, 6);
  root.innerHTML = `<div class="upcoming-head"><h2 id="upcoming-title">Prossimi impegni</h2><span class="pill">${items.length ? `${items.length} in arrivo` : 'nessuno'}</span></div>` + (items.length
    ? `<ol class="timeline">${items.map(({ activity, label, ongoing }, index) => `<li class="timeline-item${ongoing ? ' is-now' : ''}" style="--i:${index}"><span class="when">${escapeHtml(label)}</span><div><strong>${escapeHtml(activity.title)}</strong><small>${escapeHtml(activity.date)}${activity.endDate ? ` → ${escapeHtml(activity.endDate)}` : ''}${activity.time ? ` · ${escapeHtml(activity.time)}` : ''} ${categoryBadge(activity.category)}</small></div></li>`).join('')}</ol>`
    : '<p class="empty">Aggiungi al calendario le date delle circolari: gli impegni dei prossimi giorni compariranno qui con il conto alla rovescia.</p>');
}

function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15_000);
}

$('#backup-export').onclick = () => {
  download(`school-reader-backup-${dateKey()}.json`, createBackup(savedDocs, calendarEntries), 'application/json');
  say(`Backup scaricato: ${savedDocs.length} documenti e ${calendarEntries.length} impegni.`);
};
$('#backup-import').onclick = () => $('#backup-file').click();
$('#backup-file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    const { documents, activities, skipped } = parseBackup(await file.text());
    for (const doc of documents) await saveDocument(doc);
    for (const activity of activities) await saveCalendarActivity(activity);
    calendarEntries = await listCalendarActivities();
    await refreshList();
    say(`Backup ripristinato: ${documents.length} documenti e ${activities.length} impegni${skipped ? ` (${skipped} voci non valide ignorate)` : ''}.`);
  } catch (error) { say(`Ripristino non riuscito. ${error.message}`); }
};
$('#search').addEventListener('input', renderList);

let installPrompt = null;
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; $('#install').hidden = false; });
window.addEventListener('appinstalled', () => { installPrompt = null; $('#install').hidden = true; say('App installata.'); });
$('#install').onclick = async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; $('#install').hidden = true; };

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

function syncSaveButtons() {
  const ids = new Set(calendarEntries.map(activityKey));
  $('#viewer').querySelectorAll('[data-save-event]').forEach(button => {
    const current = viewerActivities[Number(button.dataset.saveEvent)];
    const saved = !!current && ids.has(activityKey(current));
    button.disabled = saved;
    button.textContent = saved ? 'Aggiunto al calendario' : 'Aggiungi al calendario';
  });
  const all = $('#save-all');
  if (all) {
    const missing = viewerActivities.filter(activity => !ids.has(activityKey(activity))).length;
    all.disabled = missing === 0;
    all.textContent = missing === 0 ? 'Tutti gli impegni sono nel calendario'
      : `Aggiungi tutti al calendario (${missing})`;
  }
}

// Lo stato "salvato" viene sempre riletto dal database, così non può restare indietro rispetto a ciò che c'è davvero.
async function reloadEntries(fallback) {
  try { return await listCalendarActivities(); } catch { return fallback; }
}

async function saveActivity(activity) {
  if (calendarEntries.some(entry => activityKey(entry) === activityKey(activity))) {
    calendarMessage('Questo impegno è già nel calendario: non l’ho aggiunto di nuovo.');
    syncSaveButtons();
    return;
  }
  try {
    await saveCalendarActivity(activity);
    calendarEntries = await reloadEntries([...calendarEntries.filter(entry => entry.id !== activity.id), activity]);
    calendar.update(savedDocs, selectedClass, calendarEntries, { activated: activity });
    syncSaveButtons();
    renderUpcoming();
    calendarMessage('Impegno aggiunto al calendario.');
  } catch (error) {
    calendarMessage(`Impossibile salvare l’impegno. ${error.message || 'Riprova.'}`);
  }
}

// Aggiunge in un colpo solo tutti gli impegni della circolare (es. periodo di gennaio e di febbraio).
async function saveAllActivities(activities) {
  const known = new Set(calendarEntries.map(activityKey));
  const fresh = activities.filter(activity => !known.has(activityKey(activity)));
  if (!fresh.length) { calendarMessage('Tutti gli impegni sono già nel calendario.'); syncSaveButtons(); return; }
  try {
    for (const activity of fresh) await saveCalendarActivity(activity);
    calendarEntries = await reloadEntries([...calendarEntries, ...fresh]);
    calendar.update(savedDocs, selectedClass, calendarEntries, { activated: fresh[0] });
    syncSaveButtons();
    renderUpcoming();
    calendarMessage(`${fresh.length === 1 ? 'Impegno aggiunto' : `${fresh.length} impegni aggiunti`} al calendario.`);
  } catch (error) {
    calendarMessage(`Impossibile aggiungere gli impegni. ${error.message || 'Riprova.'}`);
  }
}

async function removeActivity(activity) {
  try {
    const key = activityKey(activity);
    // Toglie anche eventuali copie uguali già salvate in precedenza.
    for (const entry of calendarEntries.filter(entry => activityKey(entry) === key)) await removeCalendarActivity(entry.id);
    calendarEntries = await reloadEntries(calendarEntries.filter(entry => activityKey(entry) !== key));
    calendar.update(savedDocs, selectedClass, calendarEntries);
    syncSaveButtons();
    renderUpcoming();
    calendarMessage('Impegno rimosso dal calendario.');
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
    if (events.some(event => event.type === 'schedule')) relevance = { state: 'relevant' };
    else if (hasScheduleTable(doc.text) && selectedClass) relevance = { state: 'not-relevant' };
    else relevance = analyzeClassRelevance(doc.text, selectedClass);
    keyPoints = relevance.state === 'not-relevant' ? [] : extractKeyPoints(doc.text, 3, events[0]);
  } catch {
    // Anche se l'analisi fallisce, titolo e testo completo devono restare visibili.
    events = [];
    keyPoints = [];
  }
  const reason = relevance.reason ? ` <small>${escapeHtml(relevance.reason)}</small>` : '';
  const badge = relevance.state === 'relevant' ? `<p class="relevance relevant">✓ Pertinente${reason}</p>` : relevance.state === 'not-relevant' ? `<p class="relevance not-relevant">Non pertinente${reason}</p>` : relevance.state === 'unconfigured' ? '<p class="relevance verify">Inserisci un destinatario</p>' : '<p class="relevance verify">Destinatari da verificare</p>';
  viewerActivities = events.map(event => fromNoticeEvent(event, doc));
  $('#viewer').innerHTML = `<div class="reader-title"><div><h2 tabindex="-1">${escapeHtml(title)}</h2><p class="source-filename">${escapeHtml(doc.name)}</p></div><button class="delete" id="delete">Elimina</button></div>${badge}${keyPoints.length ? `<section class="key-points"><h3>Informazioni principali</h3><ul>${keyPoints.map(point => `<li>${escapeHtml(point)}</li>`).join('')}</ul></section>` : ''}<details class="full-text"><summary>Testo completo</summary><div class="text">${escapeHtml(doc.text || 'Nessun testo estratto.')}</div></details>${events.length ? `<div class="events"><p class="hint">Verifica data e ora nel testo prima di esportare. Se qualcosa non torna, usa “Modifica”.</p>${events.length > 1 ? '<button type="button" class="agenda-control save-all" id="save-all"></button>' : ''}<div id="event-list"></div></div>` : '<p class="empty">Nessuna data o orario riconosciuto. Se la circolare ha una data, aggiungila con “Aggiungi un evento a mano” sotto il calendario.</p>'}`;
  renderEventCards(doc, events);
  const saveAll = $('#save-all');
  if (saveAll) saveAll.onclick = async () => { saveAll.disabled = true; await saveAllActivities(viewerActivities); syncSaveButtons(); };
  syncSaveButtons();
  if (scrollToViewer) $('#viewer').scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('#delete').onclick = async () => { try { await deleteDocument(doc.id); } catch { say('Impossibile eliminare il documento. Riprova.'); return; } currentDoc = null; $('#viewer').innerHTML='<h2>Anteprima</h2><p class="empty">Documento eliminato.</p>'; await refreshList(); };
}

const short = (value, max = 170) => value.length > max ? `${value.slice(0, max).trim()}…` : value;
const KIND_LABEL = { deadline: 'Scadenza', extra: 'Altra data', range: 'Periodo' };

function eventCardHtml(event, activity, i, editing) {
  if (editing) {
    return `<form class="event event-edit" data-edit-form="${i}"><div class="edit-grid">
      <label>Titolo<input name="title" required maxlength="120" value="${escapeHtml(activity.title)}"></label>
      <label>Data<input name="date" type="date" required value="${escapeHtml(activity.date)}"></label>
      <label>Inizio<input name="time" type="time" value="${escapeHtml(activity.time)}"></label>
      <label>Fine<input name="endTime" type="time" value="${escapeHtml(activity.endTime)}"></label>
      <label class="wide">Luogo / note<input name="description" maxlength="160" value="${escapeHtml(activity.description)}"></label></div>
      <div class="calendar-event-actions"><button type="submit" class="agenda-control">Applica</button><button type="button" class="agenda-control" data-cancel-edit="${i}">Annulla</button></div></form>`;
  }
  const isPeriod = Boolean(activity.endDate && activity.endDate > activity.date);
  const kind = (KIND_LABEL[event.type] ? `<span class="kind kind-${event.type}">${KIND_LABEL[event.type]}</span> ` : (isPeriod ? '<span class="kind kind-range">Periodo</span> ' : '')) + (activity.category && !KIND_LABEL[event.type] ? categoryBadge(activity.category) + ' ' : '');
  const when = `${escapeHtml(activity.date)}${isPeriod ? ` → ${escapeHtml(activity.endDate)}` : ''}${activity.time ? ` · ${escapeHtml(activity.time)}${activity.endTime ? `–${escapeHtml(activity.endTime)}` : ''}` : ''}`;
  const quote = event.context && event.type !== 'schedule' ? `<br><small class="evidence">Dal testo: “${escapeHtml(short(event.context))}”</small>` : '';
  return `<div class="event"><div>${kind}<b>${when}</b><br><strong>${escapeHtml(activity.title || 'Impegno scolastico')}</strong>${activity.description ? `<br>${escapeHtml(activity.description)}` : ''}${quote}</div><div class="calendar-event-actions"><button type="button" class="agenda-control" data-save-event="${i}">Aggiungi al calendario</button><button type="button" class="agenda-control" data-edit-event="${i}">Modifica</button><button type="button" class="ics-button" data-event="${i}">Scarica .ics</button></div></div>`;
}

function renderEventCards(doc, events, editingIndex = -1) {
  const list = $('#event-list');
  if (!list) return;
  list.innerHTML = events.map((event, i) => eventCardHtml(event, viewerActivities[i], i, i === editingIndex)).join('');
  list.querySelectorAll('[data-event]').forEach(button => button.onclick = () => exportEvents(viewerActivities[Number(button.dataset.event)]));
  list.querySelectorAll('[data-save-event]').forEach(button => button.onclick = async () => {
    button.disabled = true;
    const activity = viewerActivities[Number(button.dataset.saveEvent)];
    if (activity) await saveActivity(activity);
    syncSaveButtons();
  });
  syncSaveButtons();
  list.querySelectorAll('[data-edit-event]').forEach(button => button.onclick = () => renderEventCards(doc, events, Number(button.dataset.editEvent)));
  list.querySelectorAll('[data-cancel-edit]').forEach(button => button.onclick = () => renderEventCards(doc, events));
  list.querySelectorAll('[data-edit-form]').forEach(form => form.onsubmit = e => {
    e.preventDefault();
    const i = Number(form.dataset.editForm);
    const data = Object.fromEntries(new FormData(form));
    if (data.endTime && data.time && data.endTime <= data.time) { say('L’ora di fine deve essere dopo quella di inizio.'); return; }
    const old = viewerActivities[i];
    const edited = { ...old, title: data.title.trim() || old.title, date: data.date, time: data.time || '', endTime: data.time ? (data.endTime || '') : '', description: data.description.trim() };
    edited.id = JSON.stringify([doc.id, edited.date, edited.time, edited.endTime, events[i].type || 'notice', 'edited', i]);
    viewerActivities[i] = edited;
    say('Evento modificato: ricordati di salvarlo nel calendario.');
    renderEventCards(doc, events);
  });
  syncSaveButtons();
}

function setupManualForm() {
  const section = document.createElement('section');
  section.className = 'panel manual';
  section.innerHTML = `<details><summary>Aggiungi un evento a mano</summary>
    <form id="manual-form" class="edit-grid manual-grid">
      <label>Titolo<input name="title" required maxlength="120" placeholder="Es. Verifica di matematica"></label>
      <label>Data<input name="date" type="date" required></label>
      <label>Inizio<input name="time" type="time"></label>
      <label>Fine<input name="endTime" type="time"></label>
      <label class="wide">Luogo / note<input name="description" maxlength="160"></label>
      <div class="wide"><button type="submit" class="agenda-control">Aggiungi al calendario</button></div>
    </form></details>`;
  $('#saved-calendar').before(section);
  const form = section.querySelector('form');
  form.onsubmit = async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (data.endTime && (!data.time || data.endTime <= data.time)) { calendarMessage('L’ora di fine deve essere dopo quella di inizio.'); return; }
    const activity = {
      id: `manual-${globalThis.crypto?.randomUUID?.() || Date.now()}`,
      date: data.date, time: data.time || '', endTime: data.endTime || '',
      title: data.title.trim(), description: data.description.trim(),
      sourceId: 'manual', sourceName: 'Inserito a mano', sourceTitle: 'Inserito a mano'
    };
    await saveActivity(activity);
    form.reset();
  };
}

classInput.addEventListener('input', () => {
  selectedClass = classInput.value.trim();
  storageSet(CLASS_KEY, selectedClass);
  if (currentDoc) showDoc(currentDoc);
  calendar.update(savedDocs, selectedClass, calendarEntries);
  renderUpcoming();
});

async function openFile(file) {
  if (!file || isReading) return;
  isReading = true;
  const ext = file.name.split('.').pop().toLowerCase();
  const button = $('#choose'); button.disabled = true; $('#drop').classList.add('busy'); status.classList.add('busy');
  status.textContent = '● Lettura in corso'; say(`Apro ${file.name}…`);
  try {
    let text;
    if (ext === 'pdf') text = await (await import('./readers/pdfReader.js')).readPdf(file, ({ page, percent }) => say(`OCR pagina ${page}${percent === undefined ? '…' : `: ${percent}%`}`));
    else if (['png','jpg','jpeg','webp','bmp'].includes(ext)) text = await (await import('./readers/imageReader.js')).readImage(file, p => say(`OCR in corso: ${p}%`));
    else if (ext === 'docx') text = await (await import('./readers/docxReader.js')).readDocx(file);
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
  finally { isReading = false; button.disabled = false; $('#drop').classList.remove('busy'); status.classList.remove('busy'); updateConnection(); }
}

$('#choose').onclick = () => $('#file').click();
async function openFiles(list) {
  const files = [...list || []];
  for (let i = 0; i < files.length; i++) {
    if (files.length > 1) say(`File ${i + 1} di ${files.length}: ${files[i].name}`);
    await openFile(files[i]);
  }
  if (files.length > 1) say(`${files.length} file elaborati. L’ultimo è aperto in anteprima, gli altri sono nei documenti salvati.`);
}
document.querySelectorAll('[data-sample]').forEach(button => button.onclick = async () => {
  if (isReading) return;
  try {
    const response = await fetch(`/esempi/${button.dataset.sample}`);
    if (!response.ok) throw new Error('esempio non disponibile');
    const blob = await response.blob();
    await openFiles([new File([blob], button.dataset.name, { type: 'application/pdf' })]);
  } catch (error) { say(`Impossibile aprire l’esempio. ${error.message}`); }
});
$('#file').onchange = e => { const files = [...e.target.files]; e.target.value = ''; openFiles(files); };
const drop = $('#drop');
drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); openFiles(e.dataTransfer.files); };
const updateConnection = () => {
  status.classList.toggle('offline', !navigator.onLine);
  if (!isReading) status.textContent = navigator.onLine ? '● Online' : '● Offline';
};
window.addEventListener('online', updateConnection);
window.addEventListener('offline', updateConnection);
updateConnection();
try { calendarEntries = await listCalendarActivities(); }
catch (error) { calendarMessage(`Archivio del calendario non disponibile. ${error.message || ''}`); }
await refreshList();
setupManualForm();
