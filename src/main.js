import './styles/style.css';
import { analyzeCircolare } from './services/circolareAnalyzer.js';
import { analyzeClassRelevance } from './services/classRelevance.js';
import { formatEventDate } from './services/dateExtractor.js';
import { normalizeDocumentText } from './services/textNormalizer.js';
import { downloadCalendarEvent, downloadCalendarEvents } from './services/calendarExport.js';
import {
  deleteDocument,
  deleteManualEvent,
  listDocuments,
  listManualEvents,
  saveDocument,
  saveManualEvent
} from './database/storage.js';

const SAMPLE = `ISTITUTO TECNICO STATALE BELLUZZI DA VINCI
Prot. n. 1234 Rimini, 10 dicembre 2026
Ai docenti
Agli alunni delle classi 3A e 3B
OGGETTO: Uscita didattica al Tecnopolo
di Rimini - classi 3A e 3B
Si comunica che lunedì 14 dicembre 2026 le classi 3A e 3B parteciperanno a un'uscita didattica presso il Tecnopolo di Rimini. Il ritrovo è previsto alle ore 8:30 in Piazzale Fada e il rientro alle ore 12:52. Gli alunni dovranno consegnare l'autorizzazione firmata entro il 12 dicembre 2026.
Allegati: modulo di autorizzazione; programma della giornata
Il Dirigente Scolastico`;

const app = document.querySelector('#app');
app.innerHTML = `
<main class="shell">
  <header class="top">
    <div class="brand">
      <img src="/icons/app.svg" alt="">
      <div>
        <h1>School Reader</h1>
        <p>Circolari e impegni scolastici, anche offline</p>
      </div>
    </div>
    <div class="top-actions">
      <button class="secondary-button" id="install" type="button" hidden>Installa app</button>
      <button class="theme-toggle" id="theme-toggle" type="button" aria-pressed="false"></button>
      <div class="status" id="status">● Pronto</div>
    </div>
  </header>

  <section class="class-profile" aria-labelledby="class-title">
    <div class="class-profile-copy">
      <h2 id="class-title">Chi deve ricevere le circolari?</h2>
      <label for="class-input">Classe, anno, sezione o “docenti”</label>
    </div>
    <input id="class-input" type="text" maxlength="24" placeholder="Es. 3A oppure docenti" autocomplete="off">
    <span>Serve per evidenziare le circolari pertinenti e filtrare il calendario. Esempi: 3A, 3, A, docenti.</span>
  </section>

  <section class="drop" id="drop">
    <h2>Apri circolari e impegni</h2>
    <p>PDF, immagini/screenshot, DOCX, TXT, MD e HTML. Puoi selezionare più file.</p>
    <div class="button-row">
      <button class="button" id="choose" type="button">Scegli i file</button>
      <button class="secondary-button" id="sample" type="button">Prova con un esempio</button>
    </div>
    <input id="file" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.bmp,.docx,.doc,.txt,.md,.html,.htm" hidden>
    <p class="hint">I documenti restano sul tuo dispositivo: lettura e descrizione avvengono nel browser, senza AI e senza caricamento online.</p>
    <details class="paste-box">
      <summary>Incolla il testo di una mail o di una circolare</summary>
      <label for="paste-title">Titolo</label>
      <input id="paste-title" type="text" placeholder="Es. Circolare uscita didattica">
      <label for="paste-text">Testo</label>
      <textarea id="paste-text" rows="7" placeholder="Incolla qui il testo ricevuto via Gmail o copiato da Argo…"></textarea>
      <button class="button" id="paste-save" type="button">Analizza il testo</button>
    </details>
  </section>

  <div class="notice" id="notice" role="status" aria-live="polite"></div>

  <section class="panel calendar-panel" aria-labelledby="calendar-title">
    <div class="section-heading">
      <div>
        <h2 id="calendar-title">Calendario degli impegni</h2>
        <p>Eventi e scadenze riconosciuti nelle circolari pertinenti, più quelli aggiunti a mano.</p>
      </div>
      <button class="secondary-button" id="export-all" type="button">Esporta tutti (.ics)</button>
    </div>
    <div class="calendar-toolbar">
      <button class="icon-button" id="prev-month" type="button" aria-label="Mese precedente">‹</button>
      <strong id="month-label"></strong>
      <button class="secondary-button" id="today" type="button">Oggi</button>
      <button class="icon-button" id="next-month" type="button" aria-label="Mese successivo">›</button>
    </div>
    <div class="calendar-grid" id="calendar-grid" aria-label="Calendario mensile"></div>
    <div class="calendar-events" id="calendar-events"></div>

    <details class="manual-box" id="manual-box">
      <summary>Aggiungi o correggi un impegno a mano</summary>
      <form id="manual-form" class="manual-form">
        <label>Titolo<input id="manual-title" required maxlength="120" placeholder="Es. Consiglio di classe 3A"></label>
        <label>Data<input id="manual-date" type="date" required></label>
        <label>Ora inizio<input id="manual-time" type="time"></label>
        <label>Ora fine<input id="manual-end-time" type="time"></label>
        <label>Luogo<input id="manual-place" maxlength="100" placeholder="Es. Aula 12"></label>
        <label class="wide">Descrizione<textarea id="manual-description" rows="3" maxlength="600"></textarea></label>
        <button class="button" type="submit">Salva impegno</button>
      </form>
    </details>
  </section>

  <section class="layout">
    <aside class="panel">
      <h2>Documenti salvati</h2>
      <label class="search-label" for="search">Cerca</label>
      <input id="search" class="search" type="search" placeholder="Oggetto, classe, parola…">
      <div class="list" id="list"></div>
    </aside>
    <article class="panel" id="viewer">
      <h2>Anteprima</h2>
      <p class="empty">Scegli un file: qui vedrai descrizione breve, informazioni principali, impegni e testo completo.</p>
    </article>
  </section>
</main>`;

const $ = selector => document.querySelector(selector);
const status = $('#status');
const notice = $('#notice');
const classInput = $('#class-input');
const CLASS_KEY = 'school-reader.class';
const THEME_KEY = 'school-reader.theme';

let selectedClass = localStorage.getItem(CLASS_KEY) || '';
let documents = [];
let manualEvents = [];
let currentDoc = null;
let currentEvents = [];
let calendarEvents = [];
let calendarMonth = new Date();
calendarMonth.setDate(1);
let selectedDate = isoToday();
let installPrompt = null;

classInput.value = selectedClass;

function isoToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function say(message) { notice.textContent = message; }

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[character]));
}

function setTheme(theme) {
  const dark = theme === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const button = $('#theme-toggle');
  button.setAttribute('aria-pressed', String(dark));
  button.title = dark ? 'Attiva tema chiaro' : 'Attiva tema scuro';
  button.innerHTML = dark
    ? '<span class="theme-icon" aria-hidden="true">☀</span><span class="theme-label">Tema chiaro</span>'
    : '<span class="theme-icon" aria-hidden="true">☾</span><span class="theme-label">Tema scuro</span>';
}
setTheme(localStorage.getItem(THEME_KEY) || 'light');
$('#theme-toggle').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem(THEME_KEY, next);
  setTheme(next);
});

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  $('#install').hidden = false;
});
$('#install').addEventListener('click', async () => {
  if (!installPrompt) return;
  await installPrompt.prompt();
  installPrompt = null;
  $('#install').hidden = true;
});

function analyzedDocuments() {
  return documents.map(doc => ({
    doc,
    analysis: analyzeCircolare(doc.text, selectedClass),
    relevance: analyzeClassRelevance(doc.text, selectedClass)
  }));
}

function collectCalendarEvents() {
  const fromDocuments = analyzedDocuments()
    .filter(({ relevance }) => relevance.state !== 'not-relevant')
    .flatMap(({ doc, analysis }) => analysis.events.map(event => ({
      ...event,
      source: doc.name,
      documentId: doc.id,
      description: analysis.description
    })));
  const manual = manualEvents.map(event => ({ ...event, source: 'Aggiunto a mano', manual: true }));
  return [...fromDocuments, ...manual]
    .sort((a, b) => `${a.date}${a.time || ''}`.localeCompare(`${b.date}${b.time || ''}`));
}

function eventTypeLabel(event) {
  if (event.type === 'deadline') return 'Scadenza';
  if (event.type === 'schedule') return 'Orario';
  if (event.manual) return 'Manuale';
  return 'Impegno';
}

function eventCard(event, index, scope) {
  return `<div class="event">
    <div>
      <span class="event-type">${escapeHtml(eventTypeLabel(event))}</span>
      <b>${escapeHtml(formatEventDate(event))}</b>
      <strong>${escapeHtml(event.title || 'Impegno scolastico')}</strong>
      ${event.place ? `<span>📍 ${escapeHtml(event.place)}</span>` : ''}
      ${event.source ? `<small>Fonte: ${escapeHtml(event.source)}</small>` : ''}
      ${event.needsReview ? '<small class="review">Data da verificare nel testo completo.</small>' : ''}
    </div>
    <div class="event-actions">
      <button class="ics-button" type="button" data-ics="${scope}:${index}">Calendario .ics</button>
      <button class="small-button" type="button" data-correct="${scope}:${index}">Correggi</button>
      ${event.documentId ? `<button class="small-button" type="button" data-open-doc="${escapeHtml(event.documentId)}">Apri circolare</button>` : ''}
      ${event.manual ? `<button class="small-button danger" type="button" data-delete-manual="${escapeHtml(event.id)}">Elimina</button>` : ''}
    </div>
  </div>`;
}

function bindEventButtons(container) {
  container.querySelectorAll('[data-ics]').forEach(button => {
    button.onclick = () => {
      const [scope, rawIndex] = button.dataset.ics.split(':');
      const event = (scope === 'calendar' ? calendarEvents : currentEvents)[Number(rawIndex)];
      if (!event) return;
      downloadCalendarEvent({ event, documentName: event.source || currentDoc?.name || '', description: event.description || '' });
      say('Evento .ics scaricato: aprilo o importalo nel calendario del tuo profilo istituzionale.');
    };
  });
  container.querySelectorAll('[data-correct]').forEach(button => {
    button.onclick = () => {
      const [scope, rawIndex] = button.dataset.correct.split(':');
      const event = (scope === 'calendar' ? calendarEvents : currentEvents)[Number(rawIndex)];
      if (!event) return;
      $('#manual-title').value = event.title || '';
      $('#manual-date').value = event.date || '';
      $('#manual-time').value = event.time || '';
      $('#manual-end-time').value = event.endTime || '';
      $('#manual-place').value = event.place || '';
      $('#manual-description').value = event.description || event.context || '';
      $('#manual-box').open = true;
      $('#manual-box').scrollIntoView({ behavior: 'smooth', block: 'center' });
      say('Controlla i dati e salva: creerò un impegno manuale corretto, senza modificare la circolare originale.');
    };
  });
  container.querySelectorAll('[data-open-doc]').forEach(button => {
    button.onclick = () => {
      const doc = documents.find(item => item.id === button.dataset.openDoc);
      if (doc) showDoc(doc);
    };
  });
  container.querySelectorAll('[data-delete-manual]').forEach(button => {
    button.onclick = async () => {
      await deleteManualEvent(button.dataset.deleteManual);
      await refreshData();
      say('Impegno manuale eliminato.');
    };
  });
}

function renderCalendar() {
  calendarEvents = collectCalendarEvents();
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  $('#month-label').textContent = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' })
    .format(calendarMonth);
  const firstDay = new Date(year, month, 1);
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']
    .map(day => `<div class="calendar-weekday">${day}</div>`);
  for (let i = 0; i < mondayOffset; i += 1) cells.push('<div class="calendar-day empty-day"></div>');
  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const count = calendarEvents.filter(event => event.date === iso).length;
    cells.push(`<button type="button" class="calendar-day${iso === selectedDate ? ' selected' : ''}${iso === isoToday() ? ' today' : ''}" data-date="${iso}" aria-label="${day}, ${count} impegni">
      <span>${day}</span>${count ? `<small>${count}</small>` : ''}
    </button>`);
  }
  $('#calendar-grid').innerHTML = cells.join('');
  $('#calendar-grid').querySelectorAll('[data-date]').forEach(button => {
    button.onclick = () => { selectedDate = button.dataset.date; renderCalendar(); };
  });

  const selected = calendarEvents
    .map((event, index) => ({ event, index }))
    .filter(({ event }) => event.date === selectedDate);
  const upcoming = calendarEvents
    .map((event, index) => ({ event, index }))
    .filter(({ event }) => event.date >= isoToday())
    .slice(0, 6);
  const shown = selected.length ? selected : upcoming;
  $('#calendar-events').innerHTML = shown.length
    ? `<h3>${selected.length ? 'Impegni del giorno selezionato' : 'Prossimi impegni'}</h3>
       <div class="events">${shown.map(({ event, index }) => eventCard(event, index, 'calendar')).join('')}</div>`
    : '<p class="empty">Nessun impegno in calendario. Apri una circolare o aggiungine uno a mano.</p>';
  bindEventButtons($('#calendar-events'));
}

function renderList() {
  const query = $('#search').value.trim().toLocaleLowerCase('it-IT');
  const items = analyzedDocuments().filter(({ doc, analysis }) => {
    if (!query) return true;
    return `${doc.name} ${analysis.subject} ${analysis.description} ${doc.text}`
      .toLocaleLowerCase('it-IT').includes(query);
  });
  $('#list').innerHTML = items.length ? items.map(({ doc, analysis, relevance }) => `
    <button type="button" class="doc${currentDoc?.id === doc.id ? ' active' : ''}" data-id="${escapeHtml(doc.id)}">
      <strong>${escapeHtml(analysis.subject || doc.name)}</strong>
      <span>${escapeHtml(analysis.description)}</span>
      <small>${new Date(doc.createdAt).toLocaleDateString('it-IT')} · ${escapeHtml(relevance.reason || 'Destinatari da verificare')}</small>
    </button>`).join('')
    : '<p class="empty">Nessun documento trovato. I documenti che apri compariranno qui.</p>';
  $('#list').querySelectorAll('.doc').forEach(element => {
    element.onclick = () => showDoc(documents.find(doc => doc.id === element.dataset.id));
  });
}

async function refreshData() {
  [documents, manualEvents] = await Promise.all([listDocuments(), listManualEvents()]);
  renderList();
  renderCalendar();
}

function showDoc(doc) {
  if (!doc) return;
  currentDoc = doc;
  const analysis = analyzeCircolare(doc.text, selectedClass);
  const relevance = analyzeClassRelevance(doc.text, selectedClass);
  currentEvents = analysis.events.map(event => ({ ...event, source: doc.name, documentId: doc.id, description: analysis.description }));
  const badgeClass = relevance.state === 'relevant' ? 'relevant'
    : relevance.state === 'not-relevant' ? 'not-relevant' : 'verify';
  const badgeText = relevance.state === 'relevant' ? `✓ ${relevance.reason}`
    : relevance.state === 'not-relevant' ? relevance.reason
      : relevance.state === 'unconfigured' ? 'Inserisci classe o “docenti” per controllare la pertinenza'
        : relevance.reason;

  $('#viewer').innerHTML = `
    <div class="reader-title">
      <div>
        <p class="eyebrow">Circolare / documento</p>
        <h2>${escapeHtml(analysis.subject || doc.name)}</h2>
        <small class="document-name">${escapeHtml(doc.name)}</small>
      </div>
      <button class="delete" id="delete" type="button">Elimina</button>
    </div>
    <p class="relevance ${badgeClass}">${escapeHtml(badgeText)}</p>

    <section class="brief">
      <h3>Descrizione breve</h3>
      <p>${escapeHtml(analysis.description)}</p>
      <small>Frasi complete selezionate con regole locali, senza AI. Verifica sempre date e scadenze nel testo completo.</small>
    </section>

    <dl class="facts">
      ${analysis.recipients ? `<div><dt>Destinatari</dt><dd>${escapeHtml(analysis.recipients)}</dd></div>` : ''}
      ${analysis.mainEvent ? `<div><dt>Quando</dt><dd>${escapeHtml(formatEventDate(analysis.mainEvent))}</dd></div>` : ''}
      ${analysis.place ? `<div><dt>Dove</dt><dd>${escapeHtml(analysis.place)}</dd></div>` : ''}
      ${analysis.deadline ? `<div><dt>Scadenza</dt><dd>${escapeHtml(formatEventDate(analysis.deadline))}</dd></div>` : ''}
      ${analysis.attachments.length ? `<div><dt>Allegati</dt><dd>${escapeHtml(analysis.attachments.join('; '))}</dd></div>` : ''}
    </dl>

    ${analysis.keyPoints.length ? `<section class="key-points"><h3>Informazioni principali</h3><ul>${analysis.keyPoints.map(point => `<li>${escapeHtml(point)}</li>`).join('')}</ul></section>` : ''}
    ${currentEvents.length ? `<h3>Impegni e scadenze individuati</h3><div class="events">${currentEvents.map((event, index) => eventCard(event, index, 'doc')).join('')}</div>` : '<p class="empty">Nessuna data o scadenza riconosciuta con sicurezza. Puoi aggiungere l’impegno a mano dal calendario.</p>'}
    <details class="full-text"><summary>Testo completo estratto</summary><div class="text">${escapeHtml(doc.text || 'Nessun testo estratto.')}</div></details>`;

  bindEventButtons($('#viewer'));
  $('#delete').onclick = async () => {
    await deleteDocument(doc.id);
    currentDoc = null;
    $('#viewer').innerHTML = '<h2>Anteprima</h2><p class="empty">Documento eliminato.</p>';
    await refreshData();
  };
  renderList();
}

classInput.addEventListener('input', () => {
  selectedClass = classInput.value.trim();
  localStorage.setItem(CLASS_KEY, selectedClass);
  renderList();
  renderCalendar();
  if (currentDoc) showDoc(currentDoc);
});
$('#search').addEventListener('input', renderList);

async function saveTextDocument(name, rawText, type = 'text/plain') {
  const text = normalizeDocumentText(rawText);
  const doc = { id: crypto.randomUUID(), name, type, text, createdAt: Date.now() };
  await saveDocument(doc);
  await refreshData();
  showDoc(doc);
  return doc;
}

async function readFile(file) {
  const extension = file.name.split('.').pop().toLowerCase();
  // I lettori pesanti (PDF, OCR, Word) si caricano solo quando servono:
  // la prima schermata resta più leggera, soprattutto da telefono.
  if (extension === 'pdf') {
    const { readPdf } = await import('./readers/pdfReader.js');
    return readPdf(file, progress => say(`Lettura PDF ${file.name}: ${progress}%`));
  }
  if (['png', 'jpg', 'jpeg', 'webp', 'bmp'].includes(extension)) {
    const { readImage } = await import('./readers/imageReader.js');
    return readImage(file, progress => say(`OCR italiano ${file.name}: ${progress}%`));
  }
  if (extension === 'docx') {
    const { readDocx } = await import('./readers/docxReader.js');
    return readDocx(file);
  }
  if (extension === 'doc') {
    throw new Error('Il vecchio formato .doc non è leggibile nel browser: salvalo come .docx o PDF e riprova.');
  }
  if (['txt', 'md', 'html', 'htm'].includes(extension)) {
    const { readText } = await import('./readers/textReader.js');
    return readText(file);
  }
  throw new Error('Formato non supportato.');
}

async function openFiles(files) {
  const selected = [...files];
  if (!selected.length) return;
  const button = $('#choose');
  button.disabled = true;
  status.textContent = '● Lettura in corso';
  const errors = [];
  let lastDoc = null;
  try {
    for (const file of selected) {
      try {
        say(`Apro ${file.name}…`);
        const text = await readFile(file);
        lastDoc = await saveTextDocument(file.name, text, file.type || file.name.split('.').pop());
      } catch (error) {
        errors.push(`${file.name}: ${error.message}`);
      }
    }
    if (lastDoc) showDoc(lastDoc);
    say(errors.length
      ? `Completato con ${errors.length} errore/i. ${errors.join(' ')}`
      : `${selected.length} documento/i salvato/i solo su questo dispositivo.`);
  } finally {
    button.disabled = false;
    updateConnection();
  }
}

$('#choose').onclick = () => $('#file').click();
$('#file').onchange = event => {
  openFiles(event.target.files);
  event.target.value = '';
};
$('#sample').onclick = async () => {
  const existing = documents.find(doc => doc.name === 'Esempio circolare uscita didattica.txt');
  if (existing) showDoc(existing);
  else await saveTextDocument('Esempio circolare uscita didattica.txt', SAMPLE);
  say('Esempio caricato: controlla descrizione breve, scadenza e calendario.');
};
$('#paste-save').onclick = async () => {
  const text = $('#paste-text').value.trim();
  if (!text) { say('Incolla prima il testo della mail o della circolare.'); return; }
  const title = $('#paste-title').value.trim() || `Testo incollato ${new Date().toLocaleDateString('it-IT')}`;
  await saveTextDocument(title, text);
  $('#paste-text').value = '';
  say('Testo analizzato e salvato solo su questo dispositivo.');
};

const drop = $('#drop');
drop.ondragover = event => { event.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = event => {
  event.preventDefault();
  drop.classList.remove('over');
  openFiles(event.dataTransfer.files);
};

$('#prev-month').onclick = () => { calendarMonth.setMonth(calendarMonth.getMonth() - 1); renderCalendar(); };
$('#next-month').onclick = () => { calendarMonth.setMonth(calendarMonth.getMonth() + 1); renderCalendar(); };
$('#today').onclick = () => {
  calendarMonth = new Date();
  calendarMonth.setDate(1);
  selectedDate = isoToday();
  renderCalendar();
};
$('#export-all').onclick = () => {
  const upcoming = calendarEvents.filter(event => event.date >= isoToday());
  if (!upcoming.length) { say('Non ci sono impegni futuri da esportare.'); return; }
  downloadCalendarEvents(upcoming.map(event => ({
    event,
    documentName: event.source || '',
    description: event.description || ''
  })));
  say(`${upcoming.length} impegni esportati in un unico file .ics.`);
};

$('#manual-form').addEventListener('submit', async event => {
  event.preventDefault();
  const manual = {
    id: crypto.randomUUID(),
    title: $('#manual-title').value.trim(),
    date: $('#manual-date').value,
    time: $('#manual-time').value,
    endTime: $('#manual-end-time').value,
    place: $('#manual-place').value.trim(),
    description: $('#manual-description').value.trim(),
    type: 'manual',
    createdAt: Date.now()
  };
  if (!manual.title || !manual.date) return;
  await saveManualEvent(manual);
  selectedDate = manual.date;
  calendarMonth = new Date(`${manual.date}T12:00:00`);
  calendarMonth.setDate(1);
  event.target.reset();
  await refreshData();
  say('Impegno salvato nel calendario locale.');
});

function updateConnection() {
  status.textContent = navigator.onLine ? '● Online' : '● Offline';
}
window.addEventListener('online', updateConnection);
window.addEventListener('offline', updateConnection);
updateConnection();
await refreshData();
