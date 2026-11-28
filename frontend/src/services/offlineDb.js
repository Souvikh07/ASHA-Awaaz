const DB_NAME = 'asha-awaaz-db';
const DB_VERSION = 1;
const STORE_QUEUE = 'syncQueue';
const STORE_DRAFT = 'drafts';
const STORE_CACHE = 'cache';

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return resolve(null);
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'localId' });
      }
      if (!db.objectStoreNames.contains(STORE_DRAFT)) {
        db.createObjectStore(STORE_DRAFT, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_CACHE)) {
        db.createObjectStore(STORE_CACHE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore(storeName, mode, fn) {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = fn(store);
    tx.oncomplete = () => resolve(req ? req.result : null);
    tx.onerror = () => reject(tx.error);
  });
}

export async function enqueueOfflineItem(item) {
  return withStore(STORE_QUEUE, 'readwrite', (s) => s.put(item));
}

export async function getOfflineQueue() {
  const res = await withStore(STORE_QUEUE, 'readonly', (s) => s.getAll());
  return Array.isArray(res) ? res : [];
}

export async function removeOfflineItem(localId) {
  return withStore(STORE_QUEUE, 'readwrite', (s) => s.delete(localId));
}

export async function saveDraftLocally(draftState) {
  try {
    localStorage.setItem('asha_awaaz_active_draft', JSON.stringify(draftState));
  } catch {
    // ignore storage quota errors
  }
  return withStore(STORE_DRAFT, 'readwrite', (s) => s.put({ key: 'active', data: draftState, updatedAt: Date.now() }));
}

export async function loadDraftLocally() {
  try {
    const ls = localStorage.getItem('asha_awaaz_active_draft');
    if (ls) return JSON.parse(ls);
  } catch {
    // fallback to indexedDB
  }
  const row = await withStore(STORE_DRAFT, 'readonly', (s) => s.get('active'));
  return row ? row.data : null;
}

export async function clearDraftLocally() {
  try {
    localStorage.removeItem('asha_awaaz_active_draft');
  } catch {
    // ignore
  }
  return withStore(STORE_DRAFT, 'readwrite', (s) => s.delete('active'));
}

export async function cacheBeneficiaries(list) {
  return withStore(STORE_CACHE, 'readwrite', (s) => s.put({ key: 'beneficiaries', data: list }));
}

export async function getCachedBeneficiaries() {
  const row = await withStore(STORE_CACHE, 'readonly', (s) => s.get('beneficiaries'));
  return row ? row.data : [];
}
