import type { SessionState } from '../types/pronote';

const DB_NAME = 'pronote-plus-offline';
const DB_VERSION = 1;
const STORE_PAGES = 'cached_pages';
const STORE_META = 'meta';

export interface CachedPageRecord<T = unknown> {
  key: string;
  label: string;
  category: string;
  savedAt: string;
  sizeBytes: number;
  data: T;
}

export interface OfflineSchoolMeta {
  schoolName: string;
  pronoteUrl: string;
  lastSavedAt: string;
  sessionSnapshot: Omit<SessionState, 'sessionToken'>;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB non disponible'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PAGES)) {
        db.createObjectStore(STORE_PAGES, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Erreur IndexedDB'));
  });
}

export async function saveCachedPage<T>(
  key: string,
  label: string,
  category: string,
  data: T
): Promise<void> {
  try {
    const db = await openDB();
    const json = JSON.stringify(data);
    const record: CachedPageRecord<T> = {
      key,
      label,
      category,
      savedAt: new Date().toISOString(),
      sizeBytes: new Blob([json]).size,
      data,
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PAGES, 'readwrite');
      tx.objectStore(STORE_PAGES).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage errors gracefully
  }
}

export async function getCachedPage<T>(key: string): Promise<CachedPageRecord<T> | null> {
  try {
    const db = await openDB();
    const result = await new Promise<CachedPageRecord<T> | null>((resolve, reject) => {
      const tx = db.transaction(STORE_PAGES, 'readonly');
      const req = tx.objectStore(STORE_PAGES).get(key);
      req.onsuccess = () => resolve((req.result as CachedPageRecord<T>) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function listCachedPages(): Promise<Array<Omit<CachedPageRecord, 'data'>>> {
  try {
    const db = await openDB();
    const records = await new Promise<CachedPageRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PAGES, 'readonly');
      const req = tx.objectStore(STORE_PAGES).getAll();
      req.onsuccess = () => resolve((req.result as CachedPageRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return records
      .map(({ key, label, category, savedAt, sizeBytes }) => ({
        key,
        label,
        category,
        savedAt,
        sizeBytes,
      }))
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  } catch {
    return [];
  }
}

export async function clearAllCachedPages(): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_PAGES, STORE_META], 'readwrite');
      tx.objectStore(STORE_PAGES).clear();
      tx.objectStore(STORE_META).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function saveOfflineProfile(session: SessionState, pronoteUrl: string): Promise<void> {
  try {
    const db = await openDB();
    const { sessionToken: _omitted, ...snapshot } = session;
    const payload: OfflineSchoolMeta = {
      schoolName: session.activeResource.establishmentName,
      pronoteUrl,
      lastSavedAt: new Date().toISOString(),
      sessionSnapshot: snapshot,
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put({ key: 'profile', ...payload });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function getOfflineProfile(): Promise<OfflineSchoolMeta | null> {
  try {
    const db = await openDB();
    const res = await new Promise<(OfflineSchoolMeta & { key: string }) | null>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('profile');
      req.onsuccess = () => resolve((req.result as OfflineSchoolMeta & { key: string }) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return res;
  } catch {
    return null;
  }
}

export interface SavedRefreshCredentials {
  url: string;
  kind: number;
  username: string;
  token: string;
  deviceUUID: string;
  navigatorIdentifier?: string;
  savedAt: string;
}

export async function saveRefreshToken(creds: Omit<SavedRefreshCredentials, 'savedAt'>): Promise<void> {
  try {
    const db = await openDB();
    const payload: SavedRefreshCredentials = {
      ...creds,
      savedAt: new Date().toISOString(),
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put({ key: 'refresh_token', ...payload });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function getRefreshToken(): Promise<SavedRefreshCredentials | null> {
  try {
    const db = await openDB();
    const res = await new Promise<(SavedRefreshCredentials & { key: string }) | null>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('refresh_token');
      req.onsuccess = () => resolve((req.result as SavedRefreshCredentials & { key: string }) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!res || !res.token || !res.username || !res.url) return null;
    return res;
  } catch {
    return null;
  }
}

export async function clearRefreshToken(): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).delete('refresh_token');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}
