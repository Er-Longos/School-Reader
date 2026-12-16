// Archivio locale IndexedDB: documenti e impegni manuali restano sul dispositivo.

const DB_NAME = 'school-reader';
const DB_VERSION = 2;
const DOCUMENTS = 'documents';
const MANUAL_EVENTS = 'manualEvents';

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DOCUMENTS)) db.createObjectStore(DOCUMENTS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(MANUAL_EVENTS)) db.createObjectStore(MANUAL_EVENTS, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function write(storeName, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => { db.close(); resolve(value); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

async function list(storeName) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName).objectStore(storeName).getAll();
    request.onsuccess = () => { db.close(); resolve(request.result); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

async function remove(storeName, id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export const saveDocument = doc => write(DOCUMENTS, doc);
export async function listDocuments() {
  return (await list(DOCUMENTS)).sort((a, b) => b.createdAt - a.createdAt);
}
export const deleteDocument = id => remove(DOCUMENTS, id);

export const saveManualEvent = event => write(MANUAL_EVENTS, event);
export async function listManualEvents() {
  return (await list(MANUAL_EVENTS)).sort((a, b) => `${a.date}${a.time || ''}`.localeCompare(`${b.date}${b.time || ''}`));
}
export const deleteManualEvent = id => remove(MANUAL_EVENTS, id);
