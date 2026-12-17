const DB_NAME = 'school-reader';
const STORE = 'documents';
const ACTIVITIES = 'calendarActivities';

function openRequest(version) {
  return new Promise((resolve, reject) => {
    const request = version ? indexedDB.open(DB_NAME, version) : indexedDB.open(DB_NAME);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: 'id' });
      }
      if (!request.result.objectStoreNames.contains(ACTIVITIES)) {
        request.result.createObjectStore(ACTIVITIES, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onblocked = () => reject(new Error('Chiudi le altre schede di School Reader e riprova.'));
    request.onerror = () => reject(request.error);
  });
}

async function openDb() {
  const db = await openRequest();
  if (db.objectStoreNames.contains(ACTIVITIES)) return db;
  // Mantiene gli archivi esistenti, anche quelli già creati con la versione 2.
  const next = db.version + 1;
  db.close();
  try { return await openRequest(next); }
  catch (error) {
    if (error?.name !== 'VersionError') throw error;
    return openRequest();
  }
}

async function activityStore(mode, operation) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ACTIVITIES, mode);
    const request = operation(tx.objectStore(ACTIVITIES));
    tx.oncomplete = () => { db.close(); resolve(request.result); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('Operazione annullata.')); };
  });
}
export const listCalendarActivities = () => activityStore('readonly', store => store.getAll());
export const saveCalendarActivity = activity => activityStore('readwrite', store => store.put(activity));
export const removeCalendarActivity = id => activityStore('readwrite', store => store.delete(id));

export async function saveDocument(doc) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(doc);
    tx.oncomplete = () => { db.close(); resolve(doc); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function listDocuments() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).getAll();
    req.onsuccess = () => { db.close(); resolve(req.result.sort((a,b) => b.createdAt-a.createdAt)); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function deleteDocument(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}
