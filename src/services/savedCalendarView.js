import { CATEGORIES } from './categories.js';
import { activityKey, dedupeActivities, activitiesCovering, collectSavedActivities, dateKey, initialAgendaMonth, lastDay, monthGrid, overlapsMonth, periodColor, shiftMonth, sortActivities } from './savedAgenda.js';

const formatMonth = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const formatDay = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long', timeZone: 'UTC' });
const dateValue = iso => new Date(`${iso}T12:00:00Z`);
const categoryLabel = Object.fromEntries(CATEGORIES.map(category => [category.id, category.label]));
const weekdays = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

export function makeSavedCalendar(root, { escape, onOpen, onExport, onSave, onRemove }) {
  root.innerHTML = `
    <header class="agenda-header">
      <div><h2 id="agenda-title">Calendario delle attività</h2>
      <p>Salva gli impegni sul sito oppure esportali per il calendario del telefono.</p></div>
      <button class="agenda-control" type="button" data-agenda-action="today">Oggi</button>
    </header>
    <div class="agenda-toolbar">
      <div class="agenda-modes" role="group" aria-label="Impegni da mostrare">
        <button class="agenda-control" type="button" data-agenda-action="saved" aria-pressed="false">Salvati <span id="agenda-saved-count"></span></button>
        <button class="agenda-control" type="button" data-agenda-action="notices" aria-pressed="false">Dalle circolari</button>
      </div>
      <div class="agenda-item-actions">
        <button class="agenda-control" type="button" data-agenda-action="download-all">Scarica tutti (.ics)</button>
      </div>
    </div>
    <p id="agenda-message" class="agenda-message" role="status"></p>
    <div class="agenda-layout">
      <div class="agenda-month">
        <div class="agenda-month-bar">
          <button class="agenda-control" type="button" data-agenda-action="prev" aria-label="Mese precedente">‹</button>
          <h3 id="agenda-month-label" aria-live="polite"></h3>
          <button class="agenda-control" type="button" data-agenda-action="next" aria-label="Mese successivo">›</button>
        </div>
        <div class="agenda-grid" aria-labelledby="agenda-month-label">
          ${weekdays.map(day => `<span class="agenda-weekday">${day}</span>`).join('')}
          <div class="agenda-days" id="agenda-days"></div>
        </div>
      </div>
      <div class="agenda-list">
        <div class="agenda-list-header">
          <h3 id="agenda-list-title" aria-live="polite">Impegni del mese</h3>
          <button class="agenda-control" type="button" data-agenda-action="reset" hidden>Tutto il mese</button>
        </div>
        <div id="agenda-items"></div>
      </div>
    </div>
    <details class="agenda-import-help">
      <summary>Come importare sul telefono</summary>
      <p><strong>iPhone:</strong> apri il file .ics con un’app compatibile. Puoi anche allegarlo a una mail e aprirlo da Mail per importarlo in Calendario.</p>
      <p><strong>Google Calendar:</strong> importa il file da <a href="https://support.google.com/calendar/answer/37118?hl=it" target="_blank" rel="noopener noreferrer">Impostazioni → Importazione ed esportazione</a> sul computer. Gli eventi compariranno sul telefono con lo stesso account.</p>
      <p>Il sito non sincronizza gli eventi automaticamente: l’import crea una copia nel calendario scelto.</p>
    </details>`;
  let month = null;
  let day = null;
  let mode = null;
  let suggestions = [];
  let saved = [];
  let sourceIds = new Set();
  let activities = [];
  let visible = [];
  const query = selector => root.querySelector(selector);
  const daysEl = query('#agenda-days');
  const label = query('#agenda-month-label');
  const rowsEl = query('#agenda-items');
  const listTitle = query('#agenda-list-title');
  const reset = query('[data-agenda-action="reset"]');

  function render() {
    activities = mode === 'saved' ? saved : suggestions;
    const savedKeys = new Set(saved.map(activityKey));
    query('#agenda-saved-count').textContent = saved.length ? `(${saved.length})` : '';
    for (const action of ['saved', 'notices']) {
      query(`[data-agenda-action="${action}"]`).setAttribute('aria-pressed', String(mode === action));
    }
    query('[data-agenda-action="download-all"]').disabled = !activities.length;
    label.textContent = formatMonth.format(dateValue(`${month}-01`));
    const today = dateKey();
    const monthEvents = activities.filter(event => overlapsMonth(event, month));
    const byDate = new Map();
    for (const date of monthGrid(month)) {
      if (!date) continue;
      const covering = activitiesCovering(monthEvents, date);
      if (covering.length) byDate.set(date, covering);
    }
    if (!byDate.has(day)) day = null;
    daysEl.innerHTML = monthGrid(month).map(date => {
      if (!date) return '<span class="agenda-slot" aria-hidden="true"></span>';
      const number = Number(date.slice(-2));
      const current = date === today ? ' aria-current="date"' : '';
      const covering = byDate.get(date);
      if (!covering) return `<span class="agenda-slot"${current}>${number}</span>`;
      const count = covering.length;
      const periods = covering.filter(event => lastDay(event) > event.date);
      const bars = periods.slice(0, 3).map(event => `<i class="agenda-bar p${periodColor(event)}${event.date === date ? ' start' : ''}${lastDay(event) === date ? ' end' : ''}"></i>`).join('');
      const label = `${formatDay.format(dateValue(date))}, ${count} ${count === 1 ? 'impegno' : 'impegni'}${periods.length ? ', di cui in un periodo' : ''}`;
      return `<button class="agenda-slot has-activity${periods.length ? ' has-period' : ''}" type="button" data-day="${date}" aria-pressed="${date === day}"${current} aria-label="${escape(label)}">${number}<span class="agenda-count" aria-hidden="true">${count}</span><span class="agenda-bars" aria-hidden="true">${bars}</span></button>`;
    }).join('');

    listTitle.textContent = day ? formatDay.format(dateValue(day)) : 'Impegni del mese';
    reset.hidden = !day;
    visible = day ? activitiesCovering(monthEvents, day) : monthEvents;
    rowsEl.innerHTML = visible.length ? `<ul class="agenda-items">${visible.map((event, index) => {
      const hour = event.time ? `${escape(event.time)}${event.endTime ? `–${escape(event.endTime)}` : ''}` : 'Orario non indicato';
      const period = lastDay(event) > event.date;
      return `<li class="agenda-item${period ? ` period p${periodColor(event)}` : ''}"><p class="agenda-when"><time datetime="${event.date}">${escape(formatDay.format(dateValue(event.date)))}</time>${event.endDate ? ` → <time datetime="${event.endDate}">${escape(formatDay.format(dateValue(event.endDate)))}</time>` : ''} <span>${hour}</span></p>
        <p class="agenda-event-title">${period ? '<span class="kind kind-range">Periodo</span> ' : ''}${event.category && categoryLabel[event.category] ? `<span class="kind kind-${escape(event.category)}">${escape(categoryLabel[event.category])}</span> ` : ''}${escape(event.title)}</p>
        ${event.description ? `<p class="agenda-place">${escape(event.description)}</p>` : ''}
        <div class="agenda-item-actions">${sourceIds.has(event.sourceId) ? `<button type="button" class="agenda-control" data-agenda-open="${index}" aria-label="Apri la circolare: ${escape(event.sourceTitle)}">Apri circolare</button>` : ''}
        ${mode === 'saved' ? `<button type="button" class="agenda-control" data-agenda-remove="${index}">Rimuovi dai salvati</button>` : `<button type="button" class="agenda-control" data-agenda-save="${index}" ${savedKeys.has(activityKey(event)) ? 'disabled' : ''}>${savedKeys.has(activityKey(event)) ? 'Già salvato' : 'Salva nel calendario'}</button>`}
        <button type="button" class="agenda-control" data-agenda-export="${index}" aria-label="Scarica .ics: ${escape(event.title)}">Scarica .ics</button></div></li>`;
    }).join('')}</ul>` : `<p class="empty">${activities.length ? 'Non ci sono impegni in questo mese. Usa le frecce per cambiare mese.' : (mode === 'saved' ? 'Non hai ancora salvato impegni. Apri una circolare o passa a “Dalle circolari” per aggiungerli.' : 'Non ci sono ancora impegni da mostrare. Apri una circolare con una data o controlla il destinatario selezionato.')}</p>`;
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || !root.contains(button)) return;
    if (button.dataset.day) {
      day = day === button.dataset.day ? null : button.dataset.day;
      const focus = button.dataset.day;
      render();
      query(`[data-day="${focus}"]`)?.focus({ preventScroll: true });
    } else if (button.dataset.agendaOpen !== undefined) {
      const activity = visible[Number(button.dataset.agendaOpen)];
      if (activity) onOpen(activity.sourceId);
    } else if (button.dataset.agendaSave !== undefined || button.dataset.agendaRemove !== undefined) {
      const activity = visible[Number(button.dataset.agendaSave ?? button.dataset.agendaRemove)];
      if (activity) (button.dataset.agendaSave !== undefined ? onSave : onRemove)(activity);
    } else if (button.dataset.agendaExport !== undefined) {
      const activity = visible[Number(button.dataset.agendaExport)];
      if (activity) onExport(activity);
    } else if (button.dataset.agendaAction) {
      const action = button.dataset.agendaAction;
      if (action === 'download-all') {
        if (activities.length) onExport(activities, true);
        return;
      }
      if (action === 'saved' || action === 'notices') {
        mode = action;
        month = initialAgendaMonth(mode === 'saved' ? saved : suggestions);
      }
      if (action === 'today') month = dateKey().slice(0, 7);
      if (action === 'prev' || action === 'next') month = shiftMonth(month, action === 'prev' ? -1 : 1);
      const oldDay = day;
      day = null;
      render();
      if (action === 'reset' && oldDay) query(`[data-day="${oldDay}"]`)?.focus({ preventScroll: true });
    }
  });

  return {
    message(text) {
      query('#agenda-message').textContent = text;
    },
    update(documents, target, savedEvents, { addedId, activated } = {}) {
      sourceIds = new Set(documents.map(doc => doc.id));
      suggestions = collectSavedActivities(documents, target);
      saved = dedupeActivities(sortActivities(savedEvents));
      mode ??= saved.length ? 'saved' : 'notices';
      const added = addedId && suggestions.find(activity => activity.sourceId === addedId);
      if (activated || (added && !saved.length)) {
        mode = activated ? 'saved' : 'notices';
        month = (activated || added).date.slice(0, 7);
        day = null;
      }
      month ??= initialAgendaMonth(mode === 'saved' ? saved : suggestions);
      render();
    }
  };
}
