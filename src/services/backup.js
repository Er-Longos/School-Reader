// Backup e ripristino dei dati locali (IndexedDB) in un file JSON.
export const BACKUP_VERSION = 1;

export function createBackup(documents, activities, now = new Date()) {
  return JSON.stringify({ app: 'school-reader', version: BACKUP_VERSION, exportedAt: now.toISOString(), documents, activities }, null, 2);
}

export function parseBackup(json) {
  let data;
  try { data = JSON.parse(json); } catch { throw new Error('Il file non è un backup valido (JSON non leggibile).'); }
  if (data?.app !== 'school-reader' || !Array.isArray(data.documents) || !Array.isArray(data.activities)) {
    throw new Error('Il file non è un backup di School Reader.');
  }
  const documents = data.documents.filter(doc => doc && typeof doc.id === 'string' && typeof doc.text === 'string' && typeof doc.name === 'string');
  const activities = data.activities.filter(item => item && typeof item.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date || '') && typeof item.title === 'string');
  return { documents, activities, skipped: data.documents.length + data.activities.length - documents.length - activities.length };
}
