const DB_NAME = 'school-reader';
const STORE = 'documents';

function openRequest(version) {
  return new Promise((resolve, reject) => {
    const request = version ? indexedDB.open(DB_NAME, version) : indexedDB.open(DB_NAME);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function openDb() {
  try {
    return await openRequest(1);
  } catch (error) {
    // Una precedente anteprima può aver creato il database in versione 2:
    // in quel caso lo riapriamo alla sua versione, senza perdere i documenti.
    if (error?.name !== 'VersionError') throw error;
    return openRequest();
  }
}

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
