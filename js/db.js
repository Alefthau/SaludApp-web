// Base persistente en el navegador (IndexedDB). Cada registro de cada colección
// se guarda tal cual, por su id, conservando los campos que la web no edita.
// Nada sale del equipo: no hay red ni servidor.

import { recordKey } from './backup.js';

const DB_NAME = 'saludapp-web';
const DB_VERSION = 1;
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('records')) db.createObjectStore('records', { keyPath: ['collection', 'key'] });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'name' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(store, mode, fn) {
  return openDb().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const os = t.objectStore(store);
    let result;
    Promise.resolve(fn(os)).then(r => { result = r; }, reject);
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Transacción cancelada'));
  }));
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Todas las colecciones: { nombre: [registros] } */
export async function getAllCollections() {
  const rows = await tx('records', 'readonly', os => reqToPromise(os.getAll()));
  const out = {};
  for (const row of rows || []) {
    if (!out[row.collection]) out[row.collection] = [];
    out[row.collection].push(row.record);
  }
  return out;
}

export async function putRecord(collection, record) {
  const key = recordKey(collection, record);
  await tx('records', 'readwrite', os => reqToPromise(os.put({ collection, key, record })));
  return key;
}

export async function putRecords(items) {
  // items: [{collection, record}]
  await tx('records', 'readwrite', os => {
    for (const { collection, record } of items) {
      os.put({ collection, key: recordKey(collection, record), record });
    }
  });
}

export async function deleteRecord(collection, record) {
  const key = recordKey(collection, record);
  await tx('records', 'readwrite', os => reqToPromise(os.delete([collection, key])));
}

export async function getMeta(name, fallback = null) {
  const row = await tx('meta', 'readonly', os => reqToPromise(os.get(name)));
  return row ? row.value : fallback;
}

export async function setMeta(name, value) {
  await tx('meta', 'readwrite', os => reqToPromise(os.put({ name, value })));
}

export async function clearAllData() {
  await tx('records', 'readwrite', os => reqToPromise(os.clear()));
  await tx('meta', 'readwrite', os => reqToPromise(os.clear()));
}

/** Pide al navegador que no borre la base por falta de espacio, si puede. */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch { /* sin permiso: se sigue igual */ }
  return false;
}

export async function storageEstimate() {
  try {
    if (navigator.storage?.estimate) return await navigator.storage.estimate();
  } catch { /* no disponible */ }
  return null;
}
