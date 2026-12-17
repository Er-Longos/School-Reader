import { collectSavedActivities, dateKey, initialAgendaMonth, monthGrid, shiftMonth } from './savedAgenda.js';

const formatMonth = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const formatDay = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long', timeZone: 'UTC' });
const dateValue = iso => new Date(`${iso}T12:00:00Z`);
const weekdays = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

export function makeSavedCalendar(root, { escape, onOpen, onExport }) {
  root.innerHTML = `
    <header class="agenda-header">
      <div><h2 id="agenda-title">Calendario delle attività</h2>
      <p>Gli impegni delle circolari salvate su questo dispositivo.</p></div>
      <button class="agenda-control" type="button" data-agenda-action="today">Oggi</button>
    </header>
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
    </div>`;
  let month = null;
  let day = null;
  let activities = [];
  let visible = [];
  const query = selector => root.querySelector(selector);
  const daysEl = query('#agenda-days');
  const label = query('#agenda-month-label');
  const rowsEl = query('#agenda-items');
  const listTitle = query('#agenda-list-title');
  const reset = query('[data-agenda-action="reset"]');

  function render() {
    label.textContent = formatMonth.format(dateValue(`${month}-01`));
    const today = dateKey();
    const monthEvents = activities.filter(event => event.date.startsWith(month));
    const byDate = new Map();
    for (const event of monthEvents) byDate.set(event.date, (byDate.get(event.date) || 0) + 1);
    if (!byDate.has(day)) day = null;
    daysEl.innerHTML = monthGrid(month).map(date => {
      if (!date) return '<span class="agenda-slot" aria-hidden="true"></span>';
      const number = Number(date.slice(-2));
      const current = date === today ? ' aria-current="date"' : '';
      const count = byDate.get(date);
      if (!count) return `<span class="agenda-slot"${current}>${number}</span>`;
      return `<button class="agenda-slot has-activity" type="button" data-day="${date}" aria-pressed="${date === day}"${current} aria-label="${escape(formatDay.format(dateValue(date)))}, ${count} ${count === 1 ? 'impegno' : 'impegni'}">${number}<span class="agenda-count" aria-hidden="true">${count}</span></button>`;
    }).join('');

    listTitle.textContent = day ? formatDay.format(dateValue(day)) : 'Impegni del mese';
    reset.hidden = !day;
    visible = day ? monthEvents.filter(event => event.date === day) : monthEvents;
    rowsEl.innerHTML = visible.length ? `<ul class="agenda-items">${visible.map((event, index) => {
      const hour = event.time ? `${escape(event.time)}${event.endTime ? `–${escape(event.endTime)}` : ''}` : 'Orario non indicato';
      return `<li class="agenda-item"><p class="agenda-when"><time datetime="${event.date}">${escape(formatDay.format(dateValue(event.date)))}</time> <span>${hour}</span></p>
        <p class="agenda-event-title">${escape(event.title)}</p>
        ${event.description ? `<p class="agenda-place">${escape(event.description)}</p>` : ''}
        <div class="agenda-item-actions"><button type="button" class="agenda-control" data-agenda-open="${index}" aria-label="Apri la circolare: ${escape(event.sourceTitle)}">Apri circolare</button>
        <button type="button" class="agenda-control" data-agenda-export="${index}" aria-label="Scarica .ics: ${escape(event.title)}">Scarica .ics</button></div></li>`;
    }).join('')}</ul>` : `<p class="empty">${activities.length ? 'Non ci sono impegni in questo mese. Usa le frecce per cambiare mese.' : 'Non ci sono ancora impegni da mostrare. Apri una circolare con una data o controlla il destinatario selezionato.'}</p>`;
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
    } else if (button.dataset.agendaExport !== undefined) {
      const activity = visible[Number(button.dataset.agendaExport)];
      if (activity) onExport(activity);
    } else if (button.dataset.agendaAction) {
      const action = button.dataset.agendaAction;
      if (action === 'today') month = dateKey().slice(0, 7);
      if (action === 'prev' || action === 'next') month = shiftMonth(month, action === 'prev' ? -1 : 1);
      const oldDay = day;
      day = null;
      render();
      if (action === 'reset' && oldDay) query(`[data-day="${oldDay}"]`)?.focus({ preventScroll: true });
    }
  });

  return {
    update(documents, target, addedId) {
      activities = collectSavedActivities(documents, target);
      const added = addedId && activities.find(activity => activity.sourceId === addedId);
      if (added) {
        month = added.date.slice(0, 7);
        day = null;
      }
      month ??= initialAgendaMonth(activities);
      render();
    }
  };
}
