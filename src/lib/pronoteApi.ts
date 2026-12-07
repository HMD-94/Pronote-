import { getCachedPage, saveCachedPage } from './offlineCache';

export interface CachedFetchResult<T> {
  data: T;
  fromCache: boolean;
  savedAt: string;
}

export async function safeReadJson<T = Record<string, unknown>>(res: globalThis.Response): Promise<T> {
  const text = await res.text();
  if (!text) {
    return {} as T;
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    if (res.status === 502 || res.status === 504) {
      throw new Error(
        `Le serveur ou portail ENT a mis trop de temps à répondre (HTTP ${res.status}). Réessayez ou utilisez l’onglet « QR Code (ENT) ».`
      );
    }
    throw new Error(
      `Réponse HTML inattendue du serveur (HTTP ${res.status || '?'}). Si vous êtes derrière un portail ENT ou proxy, utilisez l’onglet « QR Code (ENT) ».`
    );
  }
}

export async function fetchWithOfflineCache<T>(
  options: {
    endpoint: string;
    cacheKey: string;
    cacheLabel: string;
    cacheCategory: string;
    sessionToken: string | null;
    offlineMode: boolean;
    /** Appelé tout de suite avec la copie locale (si elle existe), avant la réponse du serveur */
    onCached?: (cached: CachedFetchResult<T>) => void;
  }
): Promise<CachedFetchResult<T>> {
  const { endpoint, cacheKey, cacheLabel, cacheCategory, sessionToken, offlineMode, onCached } = options;

  const tryReadCache = async (): Promise<CachedFetchResult<T> | null> => {
    const cached = await getCachedPage<T>(cacheKey);
    if (cached) {
      return {
        data: cached.data,
        fromCache: true,
        savedAt: cached.savedAt,
      };
    }
    return null;
  };

  if (offlineMode || !sessionToken || !navigator.onLine) {
    const cached = await tryReadCache();
    if (cached) return cached;
    throw new Error('Page non encore sauvegardée pour la consultation hors-ligne.');
  }

  // Affichage instantané : on montre la copie locale pendant que le serveur répond
  if (onCached) {
    tryReadCache()
      .then((c) => {
        if (c) onCached(c);
      })
      .catch(() => {});
  }

  try {
    const res = await fetch(endpoint, {
      headers: {
        Authorization: `Bearer ${sessionToken}`,
      },
    });

    if (!res.ok) {
      const errBody = await safeReadJson<{ error?: string }>(res).catch(() => ({} as { error?: string }));
      if (res.status >= 500) {
        const cached = await tryReadCache();
        if (cached) return cached;
      }
      throw new Error(errBody.error || `Erreur serveur (${res.status})`);
    }

    const data = await safeReadJson<T>(res);
    await saveCachedPage(cacheKey, cacheLabel, cacheCategory, data);
    return {
      data,
      fromCache: false,
      savedAt: new Date().toISOString(),
    };
  } catch (err) {
    const cached = await tryReadCache();
    if (cached) return cached;
    throw err;
  }
}

export async function postPronoteAction<T = { ok: boolean }>(
  endpoint: string,
  sessionToken: string | null,
  body?: unknown
): Promise<T> {
  if (!sessionToken) {
    throw new Error('Connexion requise pour effectuer cette action.');
  }
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const payload = await safeReadJson<T & { error?: string }>(res);
  if (!res.ok) {
    throw new Error(payload.error || `Erreur (${res.status})`);
  }
  return payload;
}
