import './styles/style.css';
import { readPdf } from './readers/pdfReader.js';
import { readImage } from './readers/imageReader.js';
import { readDocx } from './readers/docxReader.js';
import { readText } from './readers/textReader.js';
import { extractEvents } from './services/dateExtractor.js';
import { analyzeClassRelevance, normalizeClass } from './services/classRelevance.js';
import { downloadCalendarEvent } from './services/calendarExport.js';
import { saveDocument, listDocuments, deleteDocument } from './database/storage.js';

const app = document.querySelector('#app');
app.innerHTML = `<main class="shell"><header class="top"><div class="brand"><img src="/icons/app.svg" alt=""><div><h1>School Reader</h1><p>Le comunicazioni scolastiche, anche offline</p></div></div><div class="top-actions"><button class="theme-toggle" id="theme-toggle" type="button" aria-pressed="false" title="Attiva tema scuro"><span class="theme-icon" aria-hidden="true">☾</span><span class="theme-label">Tema scuro</span></button><div class="status" id="status">● Pronto</div></div></header><section class="class-profile" aria-labelledby="class-title"><div class="class-profile-copy"><h2 id="class-title">Destinatari da controllare</h2><label for="target-type">Tipo di destinatario</label><select class="class-profile-select" id="target-type"><option value="teachers">Docenti</option><option value="class">Classe precisa</option><option value="section">Sezione</option><option value="year">Anno</option></select></div><input id="class-input" type="text" maxlength="12" placeholder="Inserisci il destinatario" autocomplete="off" aria-describedby="class-help"><span id="class-help">Scegli il tipo di destinatario e inserisci il valore. La preferenza resta su questo dispositivo.</span></section><section class="drop" id="drop"><h2>Apri una circolare o uno screenshot</h2><p>PDF, immagini, DOCX, TXT, MD e HTML</p><button class="button" id="choose">Scegli un file</button><input id="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.bmp,.docx,.txt,.md,.html,.htm" hidden><p class="hint">I file restano sul tuo dispositivo. Nessun caricamento online.</p></section><div class="notice" id="notice" role="status"></div><section class="layout"><aside class="panel"><h2>Documenti salvati</h2><div class="list" id="list"></div></aside><article class="panel" id="viewer"><h2>Anteprima</h2><p class="empty">Scegli un file: qui vedrai il testo estratto e le date individuate.</p></article></section></main>`;
const $ = s => document.querySelector(s);
const status = $('#status');
const say = message => { $('#notice').textContent = message; };
const classInput = $('#class-input');
const CLASS_KEY = 'school-reader.class';
const CLASS_TYPE_KEY = 'school-reader.target-type';
const THEME_KEY = 'school-reader.theme';
let selectedClass = localStorage.getItem(CLASS_KEY) || '';
let targetType = localStorage.getItem(CLASS_TYPE_KEY) || (selectedClass && normalizeClass(selectedClass) !== 'DOCENTI' ? 'class' : 'teachers');
let currentDoc = null;
classInput.value = selectedClass;
const targetTypeInput = $('#target-type');
targetTypeInput.value = targetType;
function updateTargetInput() {
  const teachers = targetType === 'teachers';
  classInput.disabled = teachers;
  classInput.placeholder = teachers ? 'Valore non richiesto' : 'Inserisci il destinatario';
  $('#class-help').textContent = teachers ? 'Per i docenti non serve un valore. La preferenza resta su questo dispositivo.' : 'Inserisci il valore per la tipologia scelta. La preferenza resta su questo dispositivo.';
}
updateTargetInput();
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
setTheme(localStorage.getItem(THEME_KEY) || 'light');
themeButton.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem(THEME_KEY, next);
  setTheme(next);
});

async function refreshList() {
  const docs = await listDocuments();
  $('#list').innerHTML = docs.length ? docs.map(d => `<div class="doc" data-id="${d.id}"><strong>${escapeHtml(d.name)}</strong><small>${new Date(d.createdAt).toLocaleDateString('it-IT')}</small></div>`).join('') : '<p class="empty">I documenti che apri compariranno qui.</p>';
  $('#list').querySelectorAll('.doc').forEach(el => el.onclick = () => showDoc(docs.find(d => d.id === el.dataset.id)));
}

function escapeHtml(value) { return value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

function showDoc(doc) {
  currentDoc = doc;
  const events = extractEvents(doc.text);
  const relevance = analyzeClassRelevance(doc.text, selectedClass, targetType);
  const badge = relevance.state === 'relevant' ? `<p class="relevance relevant">✓ ${escapeHtml(relevance.reason)}</p>` : relevance.state === 'not-relevant' ? `<p class="relevance not-relevant">Non risulta indirizzata ai destinatari selezionati. ${escapeHtml(relevance.reason)}</p>` : relevance.state === 'unconfigured' ? '<p class="relevance verify">Inserisci i destinatari in alto per controllare la circolare.</p>' : `<p class="relevance verify">Da verificare: ${escapeHtml(relevance.reason)}.</p>`;
  const eventCards = events.map((e, i) => `<div class="event"><div><b>${escapeHtml(e.date)}${e.time ? ` · ${escapeHtml(e.time)}` : ''}</b><br><strong>${escapeHtml(e.title || "Impegno scolastico")}</strong>${e.description ? `<br>${escapeHtml(e.description)}` : ""}</div>${relevance.state === 'relevant' ? `<button class="ics-button" data-event="${i}">Aggiungi al calendario</button>` : ''}</div>`).join('');
  $('#viewer').innerHTML = `<div class="reader-title"><h2>${escapeHtml(doc.name)}</h2><button class="delete" id="delete">Elimina</button></div>${badge}${events.length ? `<div class="events">${eventCards}</div>` : '<p class="empty">Nessuna data o orario riconosciuto.</p>'}<div class="text">${escapeHtml(doc.text || 'Nessun testo estratto.')}</div>`;
  $('#viewer').querySelectorAll('[data-event]').forEach(button => button.onclick = () => {
    const event = events[Number(button.dataset.event)];
    const description = event.description || '';
    downloadCalendarEvent({ event, documentName: doc.name, description });
    say('Evento .ics scaricato. Aprilo o importalo nel calendario usando il tuo profilo istituzionale.');
  });
  $('#delete').onclick = async () => { await deleteDocument(doc.id); $('#viewer').innerHTML='<h2>Anteprima</h2><p class="empty">Documento eliminato.</p>'; await refreshList(); };
}

targetTypeInput.addEventListener('change', () => {
  targetType = targetTypeInput.value;
  updateTargetInput();
  localStorage.setItem(CLASS_TYPE_KEY, targetType);
  if (currentDoc) showDoc(currentDoc);
});

classInput.addEventListener('input', () => {
  selectedClass = classInput.value.trim();
  localStorage.setItem(CLASS_KEY, selectedClass);
  if (currentDoc) showDoc(currentDoc);
});

async function openFile(file) {
  if (!file) return;
  const ext = file.name.split('.').pop().toLowerCase();
  const button = $('#choose'); button.disabled = true;
  status.textContent = '● Lettura in corso'; say(`Apro ${file.name}…`);
  try {
    let text;
    if (ext === 'pdf') text = await readPdf(file);
    else if (['png','jpg','jpeg','webp','bmp'].includes(ext)) text = await readImage(file, p => say(`OCR in corso: ${p}%`));
    else if (ext === 'docx') text = await readDocx(file);
    else if (['txt','md','html','htm'].includes(ext)) text = await readText(file);
    else throw new Error('Formato non supportato.');
    const doc = { id: crypto.randomUUID(), name: file.name, type: file.type || ext, text, createdAt: Date.now() };
    await saveDocument(doc); await refreshList(); showDoc(doc);
    say(`Documento salvato solo su questo dispositivo. ${text.length ? `${text.length} caratteri estratti.` : 'Non è stato trovato testo.'}`);
  } catch (error) { say(`Errore: ${error.message}`); }
  finally { button.disabled = false; status.textContent = '● Pronto'; }
}

$('#choose').onclick = () => $('#file').click();
$('#file').onchange = e => { openFile(e.target.files[0]); e.target.value=''; };
const drop = $('#drop');
drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); openFile(e.dataTransfer.files[0]); };
const updateConnection = () => { status.textContent = navigator.onLine ? '● Online' : '● Offline'; };
window.addEventListener('online', updateConnection);
window.addEventListener('offline', updateConnection);
updateConnection();
await refreshList();
