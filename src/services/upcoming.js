// "Prossimi impegni": elenco ordinato con conto alla rovescia.
const DAY = 86_400_000;
const toDay = iso => Date.UTC(...iso.split('-').map((value, index) => index === 1 ? Number(value) - 1 : Number(value)));

export function daysFrom(today, iso) {
  return Math.round((toDay(iso) - toDay(today)) / DAY);
}

export function countdownLabel(days, ongoing = false) {
  if (ongoing) return 'in corso';
  if (days === 0) return 'oggi';
  if (days === 1) return 'domani';
  if (days === -1) return 'ieri';
  return days > 0 ? `tra ${days} giorni` : `${-days} giorni fa`;
}

export function upcomingActivities(activities, today, horizonDays = 30, limit = 8) {
  return activities
    .map(activity => {
      const start = daysFrom(today, activity.date);
      const end = activity.endDate ? daysFrom(today, activity.endDate) : start;
      return { activity, days: start, ongoing: start < 0 && end >= 0 };
    })
    .filter(item => (item.days >= 0 && item.days <= horizonDays) || item.ongoing)
    .sort((a, b) => a.activity.date.localeCompare(b.activity.date) || (a.activity.time || '').localeCompare(b.activity.time || ''))
    .slice(0, limit)
    .map(item => ({ ...item, label: countdownLabel(item.days, item.ongoing) }));
}
