const DB_NAME = 'almacen_refacciones_local_db';
const DB_VERSION = 1;

export type StoreName = 'sparePartsRequests' | 'serviceOrders' | 'servicePhotos';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('sparePartsRequests')) {
        db.createObjectStore('sparePartsRequests', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('serviceOrders')) {
        db.createObjectStore('serviceOrders', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('servicePhotos')) {
        db.createObjectStore('servicePhotos', { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error('No se pudo abrir el almacenamiento local.'));
  });
}

export async function getAllFromStore<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error || new Error('Error al leer datos locales.'));
  });
}

export async function getByIdFromStore<T>(
  storeName: StoreName,
  id: string
): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(id);
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
    req.onerror = () => reject(req.error || new Error('Error al leer registro local.'));
  });
}

export async function putInStore<T>(storeName: StoreName, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Error al guardar en dispositivo.'));
  });
}

export async function deleteFromStore(storeName: StoreName, id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Error al eliminar registro local.'));
  });
}

export async function putManyInStores(ops: Array<{
  storeName: StoreName;
  type: 'put' | 'delete';
  value?: unknown;
  id?: string;
}>): Promise<void> {
  const db = await openDb();
  const stores = Array.from(new Set(ops.map((o) => o.storeName)));
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite');
    for (const op of ops) {
      const store = tx.objectStore(op.storeName);
      if (op.type === 'put' && op.value !== undefined) {
        store.put(op.value);
      } else if (op.type === 'delete' && op.id) {
        store.delete(op.id);
      }
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Error al actualizar datos locales.'));
  });
}
