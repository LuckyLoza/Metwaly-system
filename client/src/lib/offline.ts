export type OfflineOperationType =
  | "addProduct"
  | "addCustomer"
  | "addExpense"
  | "addService"
  | "addMovement"
  | "addSale";

export type OfflineOperation = {
  id: string;
  type: OfflineOperationType;
  payload: unknown;
  createdAt: string;
};

const DB_NAME = "almutawaly-offline";
const DB_VERSION = 1;
const SNAPSHOT_STORE = "snapshot";
const OUTBOX_STORE = "outbox";
const SNAPSHOT_KEY = "store-data";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) db.createObjectStore(SNAPSHOT_STORE);
      if (!db.objectStoreNames.contains(OUTBOX_STORE)) db.createObjectStore(OUTBOX_STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveLocalSnapshot(snapshot: unknown) {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  const tx = db.transaction(SNAPSHOT_STORE, "readwrite");
  tx.objectStore(SNAPSHOT_STORE).put(snapshot, SNAPSHOT_KEY);
  await transactionDone(tx);
  db.close();
}

export async function loadLocalSnapshot<T>() {
  if (typeof indexedDB === "undefined") return undefined as T | undefined;
  const db = await openDb();
  const value = await requestResult<T | undefined>(db.transaction(SNAPSHOT_STORE).objectStore(SNAPSHOT_STORE).get(SNAPSHOT_KEY));
  db.close();
  return value;
}

export async function enqueueOfflineOperation(type: OfflineOperationType, payload: unknown) {
  if (typeof indexedDB === "undefined") return;
  const operation: OfflineOperation = { id: crypto.randomUUID(), type, payload, createdAt: new Date().toISOString() };
  const db = await openDb();
  const tx = db.transaction(OUTBOX_STORE, "readwrite");
  tx.objectStore(OUTBOX_STORE).put(operation);
  await transactionDone(tx);
  db.close();
}

export async function listOfflineOperations() {
  if (typeof indexedDB === "undefined") return [] as OfflineOperation[];
  const db = await openDb();
  const values = await requestResult<OfflineOperation[]>(db.transaction(OUTBOX_STORE).objectStore(OUTBOX_STORE).getAll());
  db.close();
  return values.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function removeOfflineOperations(ids: string[]) {
  if (!ids.length || typeof indexedDB === "undefined") return;
  const db = await openDb();
  const tx = db.transaction(OUTBOX_STORE, "readwrite");
  const store = tx.objectStore(OUTBOX_STORE);
  ids.forEach(id => store.delete(id));
  await transactionDone(tx);
  db.close();
}

export function isNetworkFailure(error: unknown) {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return ["failed to fetch", "network", "offline", "load failed", "fetch failed"].some(token => message.includes(token));
}

function transactionDone(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}
