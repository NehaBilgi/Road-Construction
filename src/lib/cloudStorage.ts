import { supabase, isSupabaseConfigured } from '../supabaseClient';

/**
 * Shared cross-device persistence for Construction Pro's localStorage modules.
 *
 * Key guarantees:
 * 1. Only actually changed keys are pushed to Supabase (no-op writes from React
 *    mounts or switching the active site never clobber another device's data).
 * 2. Site catalog keys (siteSheets, projects, deletedSiteIds) are merged safely
 *    using deletedSiteIds as tombstones so concurrent creations/deletions on two
 *    devices do not erase each other.
 * 3. Writes flush immediately on site changes, tab hide, pagehide, and unload.
 * 4. Remote updates arrive live via Supabase Realtime, focus/online/visibility
 *    re-pulls, and a lightweight 15s fallback poll, updating React immediately.
 * 5. Sync state is exposed so the UI can show real connectivity/error status.
 */
const STORAGE_TABLE = 'app_storage';
const PENDING_KEYS_STORAGE = 'CONSTRUCTION_PRO_CLOUD_PENDING_KEYS';
const DELETED_SITES_KEY = 'CONSTRUCTION_PRO_DELETED_SITE_IDS_V7';
const SITE_SHEETS_KEY = 'CONSTRUCTION_PRO_ERP_STORAGE_V7_SITE_SHEETS';
const PROJECTS_KEY = 'CONSTRUCTION_PRO_ERP_STORAGE_V7_PROJECTS';

export const CLOUD_SYNC_EVENT = 'construction-pro:cloud-sync';

export type CloudSyncState = 'disabled' | 'syncing' | 'synced' | 'offline' | 'error';

export interface CloudSyncStatus {
  state: CloudSyncState;
  lastSyncedAt: string | null;
  pendingCount: number;
  errorMessage: string | null;
  realtimeConnected: boolean;
}

const PRIORITY_KEYS = new Set<string>([
  SITE_SHEETS_KEY,
  PROJECTS_KEY,
  DELETED_SITES_KEY
]);

const MERGE_SITE_KEYS = new Set<string>([
  SITE_SHEETS_KEY,
  PROJECTS_KEY,
  DELETED_SITES_KEY
]);

const pendingWrites = new Map<string, number>();
const pendingValues = new Map<string, string | null>();
const lastSyncedValues = new Map<string, string | null>();
const bypassMergeKeys = new Set<string>();
const statusListeners = new Set<(status: CloudSyncStatus) => void>();

let installed = false;
let initialized = false;
let pullInFlight: Promise<string[]> | null = null;
let realtimeSubscribed = false;
let realtimeTimer: number | null = null;
let pollTimer: number | null = null;
let bootLocalEntries: Array<{ storage_key: string; value: unknown }> | null = null;

// Captured raw Storage methods so internal cloud writes never trigger scheduleSave
const storageProto = typeof window !== 'undefined' ? Storage.prototype : null;
const rawSetItem = storageProto ? storageProto.setItem : null;
const rawRemoveItem = storageProto ? storageProto.removeItem : null;

let currentStatus: CloudSyncStatus = {
  state: isSupabaseConfigured ? (typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'syncing') : 'disabled',
  lastSyncedAt: null,
  pendingCount: 0,
  errorMessage: isSupabaseConfigured ? null : 'Supabase URL/key not configured for this deployment.',
  realtimeConnected: false
};

const emitStatus = (patch: Partial<CloudSyncStatus>) => {
  currentStatus = {
    ...currentStatus,
    ...patch,
    pendingCount: getPendingKeys().length
  };
  for (const listener of statusListeners) {
    try {
      listener(currentStatus);
    } catch {
      // ignore listener errors
    }
  }
};

export const getCloudStatus = (): CloudSyncStatus => ({ ...currentStatus });

export const subscribeCloudStatus = (listener: (status: CloudSyncStatus) => void): (() => void) => {
  statusListeners.add(listener);
  listener(getCloudStatus());
  return () => {
    statusListeners.delete(listener);
  };
};

// Device-local auth, theme, and active selection must stay per-browser so
// switching sites or logging in on one laptop never disrupts another device.
const isPrivateBrowserKey = (key: string) =>
  key.includes('_USER_ACCOUNTS') ||
  key.endsWith('_USER') ||
  key.endsWith('_AUTH') ||
  key.endsWith('_SELECTED_SITE') ||
  key.endsWith('_SELECTED_PROJ') ||
  key.startsWith('CONSTRUCTION_PRO_DATA_VERSION') ||
  key.startsWith('CONSTRUCTION_PRO_CLOUD_PENDING') ||
  key === 'CONSTRUCTION_PRO_THEME';

const isSyncableKey = (key: string) =>
  !isPrivateBrowserKey(key) && !key.startsWith('SUPABASE_');

const parseStoredValue = (value: string): unknown => {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

const writeLocalRaw = (key: string, value: string | null) => {
  if (typeof window === 'undefined') return;
  if (value === null) {
    rawRemoveItem?.call(window.localStorage, key);
  } else {
    rawSetItem?.call(window.localStorage, key, value);
  }
};

const dispatchCloudSync = (keys: string[]) => {
  if (typeof window === 'undefined' || keys.length === 0) return;
  window.dispatchEvent(new CustomEvent(CLOUD_SYNC_EVENT, { detail: { keys } }));
};

const getSyncableLocalEntries = () => {
  const entries: Array<{ storage_key: string; value: unknown }> = [];
  if (typeof window === 'undefined') return entries;
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (!key || !isSyncableKey(key)) continue;
    const value = window.localStorage.getItem(key);
    if (value !== null) {
      entries.push({ storage_key: key, value: parseStoredValue(value) });
    }
  }
  return entries;
};

/**
 * Snapshot pre-existing localStorage before React mounts default INITIAL_* data
 * so an empty Supabase table is never seeded with accidental mount defaults.
 */
export const captureBootLocalSnapshot = () => {
  if (bootLocalEntries !== null || typeof window === 'undefined') return;
  bootLocalEntries = getSyncableLocalEntries();
};

const getPendingKeys = (): string[] => {
  if (typeof window === 'undefined') return [];
  const raw = window.localStorage.getItem(PENDING_KEYS_STORAGE);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((key) => typeof key === 'string') : [];
  } catch {
    return [];
  }
};

const setPending = (key: string, pending: boolean) => {
  if (typeof window === 'undefined') return;
  const keys = new Set(getPendingKeys());
  if (pending) keys.add(key);
  else keys.delete(key);
  writeLocalRaw(PENDING_KEYS_STORAGE, JSON.stringify([...keys]));
  emitStatus({});
};

const parseStringArray = (raw: unknown): string[] => {
  if (Array.isArray(raw)) return raw.filter((id): id is string => typeof id === 'string');
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  }
  return [];
};

const parseObjectArray = (raw: unknown): any[] => {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

const mergeDeletedIds = (localVal: unknown, cloudVal: unknown): string[] => {
  return Array.from(new Set([...parseStringArray(cloudVal), ...parseStringArray(localVal)]));
};

const mergeSiteSheets = (localVal: unknown, cloudVal: unknown, deletedIds: Set<string>): any[] => {
  const merged = new Map<string, any>();
  for (const sheet of parseObjectArray(cloudVal)) {
    if (sheet?.siteId && !deletedIds.has(sheet.siteId)) {
      merged.set(sheet.siteId, sheet);
    }
  }
  for (const sheet of parseObjectArray(localVal)) {
    if (sheet?.siteId && !deletedIds.has(sheet.siteId)) {
      merged.set(sheet.siteId, sheet);
    }
  }
  return Array.from(merged.values());
};

const mergeProjects = (localVal: unknown, cloudVal: unknown, deletedIds: Set<string>): any[] => {
  const merged = new Map<string, any>();
  for (const proj of parseObjectArray(cloudVal)) {
    if (!proj?.id) continue;
    merged.set(proj.id, {
      ...proj,
      sites: (Array.isArray(proj.sites) ? proj.sites : []).filter((s: any) => s?.id && !deletedIds.has(s.id))
    });
  }
  for (const proj of parseObjectArray(localVal)) {
    if (!proj?.id) continue;
    const existing = merged.get(proj.id);
    const siteMap = new Map<string, any>();
    for (const s of existing?.sites || []) {
      if (s?.id && !deletedIds.has(s.id)) siteMap.set(s.id, s);
    }
    for (const s of Array.isArray(proj.sites) ? proj.sites : []) {
      if (s?.id && !deletedIds.has(s.id)) siteMap.set(s.id, s);
    }
    merged.set(proj.id, {
      ...(existing || {}),
      ...proj,
      sites: Array.from(siteMap.values())
    });
  }
  return Array.from(merged.values());
};

const mergeKeyWithCloud = async (
  key: string,
  localRaw: string
): Promise<{ mergedValue: unknown; mergedRaw: string; changedLocally: boolean }> => {
  const fallbackVal = parseStoredValue(localRaw);
  if (!supabase || !MERGE_SITE_KEYS.has(key) || bypassMergeKeys.has(key)) {
    return { mergedValue: fallbackVal, mergedRaw: localRaw, changedLocally: false };
  }

  const keysToFetch = key === DELETED_SITES_KEY ? [DELETED_SITES_KEY] : [key, DELETED_SITES_KEY];
  const { data, error } = await supabase
    .from(STORAGE_TABLE)
    .select('storage_key,value')
    .in('storage_key', keysToFetch);

  if (error || !data) {
    return { mergedValue: fallbackVal, mergedRaw: localRaw, changedLocally: false };
  }

  const cloudByKey = new Map<string, unknown>();
  for (const row of data) {
    cloudByKey.set(row.storage_key, row.value);
  }

  const localDeletedRaw = window.localStorage.getItem(DELETED_SITES_KEY);
  const deletedIdsList = mergeDeletedIds(
    key === DELETED_SITES_KEY ? fallbackVal : localDeletedRaw,
    cloudByKey.get(DELETED_SITES_KEY)
  );
  const deletedSet = new Set(deletedIdsList);

  let mergedValue: unknown = fallbackVal;
  if (key === DELETED_SITES_KEY) {
    mergedValue = deletedIdsList;
  } else if (key === SITE_SHEETS_KEY && cloudByKey.has(SITE_SHEETS_KEY)) {
    mergedValue = mergeSiteSheets(fallbackVal, cloudByKey.get(SITE_SHEETS_KEY), deletedSet);
  } else if (key === PROJECTS_KEY && cloudByKey.has(PROJECTS_KEY)) {
    mergedValue = mergeProjects(fallbackVal, cloudByKey.get(PROJECTS_KEY), deletedSet);
  } else if (key === SITE_SHEETS_KEY) {
    mergedValue = parseObjectArray(fallbackVal).filter((s: any) => s?.siteId && !deletedSet.has(s.siteId));
  } else if (key === PROJECTS_KEY) {
    mergedValue = parseObjectArray(fallbackVal).map((p: any) => ({
      ...p,
      sites: (Array.isArray(p?.sites) ? p.sites : []).filter((s: any) => s?.id && !deletedSet.has(s.id))
    }));
  }

  const mergedRaw = JSON.stringify(mergedValue);
  return { mergedValue, mergedRaw, changedLocally: mergedRaw !== localRaw };
};

const saveKey = async (key: string, value: string | null): Promise<boolean> => {
  if (!supabase || !isSyncableKey(key)) return false;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    emitStatus({ state: 'offline', errorMessage: 'Offline — changes saved locally and will sync when back online.' });
    return false;
  }

  emitStatus({ state: 'syncing', errorMessage: null });

  if (value === null) {
    const { error } = await supabase
      .from(STORAGE_TABLE)
      .delete()
      .eq('storage_key', key);
    if (error) {
      console.error(`Supabase delete failed for ${key}`, error);
      emitStatus({ state: 'error', errorMessage: error.message || `Failed deleting ${key}` });
      return false;
    }
    lastSyncedValues.set(key, null);
    pendingValues.delete(key);
    bypassMergeKeys.delete(key);
    setPending(key, false);
    emitStatus({ state: 'synced', lastSyncedAt: new Date().toISOString(), errorMessage: null });
    return true;
  }

  const { mergedValue, mergedRaw, changedLocally } = await mergeKeyWithCloud(key, value);

  const { error } = await supabase.from(STORAGE_TABLE).upsert(
    {
      storage_key: key,
      value: mergedValue,
      updated_at: new Date().toISOString()
    },
    { onConflict: 'storage_key' }
  );

  if (error) {
    console.error(`Supabase save failed for ${key}`, error);
    emitStatus({ state: 'error', errorMessage: error.message || `Failed saving ${key}` });
    return false;
  }

  lastSyncedValues.set(key, mergedRaw);
  pendingValues.delete(key);
  bypassMergeKeys.delete(key);
  setPending(key, false);

  if (changedLocally) {
    writeLocalRaw(key, mergedRaw);
    dispatchCloudSync([key]);
  }

  emitStatus({ state: 'synced', lastSyncedAt: new Date().toISOString(), errorMessage: null });
  return true;
};

/**
 * Mark a key so the next cloud save replaces cloud state directly instead of
 * merging with previous deleted IDs / sites (used on explicit Reset to Sample).
 */
export const markNextSaveAsReplace = (keys: string[]) => {
  for (const key of keys) {
    bypassMergeKeys.add(key);
  }
};

const scheduleSave = (key: string, value: string | null) => {
  if (!isSyncableKey(key)) return;

  // Ignore no-op writes (such as React mounting or unrelated state changes) so
  // an idle device can never clobber newer data written by another device.
  if (lastSyncedValues.has(key) && lastSyncedValues.get(key) === value) {
    return;
  }

  pendingValues.set(key, value);
  setPending(key, true);

  const previous = pendingWrites.get(key);
  if (previous) window.clearTimeout(previous);

  const delay = PRIORITY_KEYS.has(key) ? 0 : 150;
  const timer = window.setTimeout(() => {
    pendingWrites.delete(key);
    void saveKey(key, pendingValues.has(key) ? pendingValues.get(key)! : value);
  }, delay);

  pendingWrites.set(key, timer);
};

export const flushCloudWrites = async (): Promise<void> => {
  if (!supabase || !isSupabaseConfigured) return;

  // Cancel active debounce timers and snapshot keys to push immediately
  const keysToFlush = new Set<string>(getPendingKeys());
  for (const [key, timer] of pendingWrites.entries()) {
    window.clearTimeout(timer);
    pendingWrites.delete(key);
    keysToFlush.add(key);
  }

  // Always save deletedSiteIds before siteSheets/projects so tombstones win
  const orderedKeys = [...keysToFlush].sort((a, b) => {
    if (a === DELETED_SITES_KEY) return -1;
    if (b === DELETED_SITES_KEY) return 1;
    if (PRIORITY_KEYS.has(a) && !PRIORITY_KEYS.has(b)) return -1;
    if (!PRIORITY_KEYS.has(a) && PRIORITY_KEYS.has(b)) return 1;
    return a.localeCompare(b);
  });

  for (const key of orderedKeys) {
    const val = pendingValues.has(key) ? pendingValues.get(key)! : window.localStorage.getItem(key);
    await saveKey(key, val);
  }
};

/**
 * Pulls latest shared data from Supabase and updates localStorage + mounted UI
 * without requiring a full page reload.
 */
export const pullCloudUpdates = async (): Promise<string[]> => {
  if (!isSupabaseConfigured || !supabase) return [];
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    emitStatus({ state: 'offline', errorMessage: 'Offline — showing local data.' });
    return [];
  }
  if (pullInFlight) return pullInFlight;

  pullInFlight = (async () => {
    const { data, error } = await supabase
      .from(STORAGE_TABLE)
      .select('storage_key,value')
      .order('storage_key');

    if (error) {
      console.error('Supabase pull failed', error);
      emitStatus({ state: 'error', errorMessage: error.message || 'Unable to load shared data from Supabase.' });
      return [];
    }

    const pendingSet = new Set(getPendingKeys());
    const cloudMap = new Map<string, unknown>();
    for (const row of data || []) {
      if (row.storage_key && isSyncableKey(row.storage_key)) {
        cloudMap.set(row.storage_key, row.value);
      }
    }

    const changedKeys: string[] = [];
    const cloudDeleted = cloudMap.has(DELETED_SITES_KEY) ? cloudMap.get(DELETED_SITES_KEY) : [];
    const localDeleted = parseStringArray(window.localStorage.getItem(DELETED_SITES_KEY));
    const mergedDeletedSet = new Set(
      pendingSet.has(DELETED_SITES_KEY) ? mergeDeletedIds(localDeleted, cloudDeleted) : parseStringArray(cloudDeleted)
    );

    for (const [key, cloudValue] of cloudMap.entries()) {
      const cloudRaw = JSON.stringify(cloudValue);
      const localRaw = window.localStorage.getItem(key);

      if (pendingSet.has(key)) {
        // For site catalog keys, merge cloud updates into local pending state
        // so both devices' sites survive concurrent edits.
        if (MERGE_SITE_KEYS.has(key) && localRaw !== null && !bypassMergeKeys.has(key)) {
          let mergedVal: unknown = parseStoredValue(localRaw);
          if (key === DELETED_SITES_KEY) {
            mergedVal = Array.from(mergedDeletedSet);
          } else if (key === SITE_SHEETS_KEY) {
            mergedVal = mergeSiteSheets(mergedVal, cloudValue, mergedDeletedSet);
          } else if (key === PROJECTS_KEY) {
            mergedVal = mergeProjects(mergedVal, cloudValue, mergedDeletedSet);
          }
          const mergedRaw = JSON.stringify(mergedVal);
          if (mergedRaw !== localRaw) {
            writeLocalRaw(key, mergedRaw);
            pendingValues.set(key, mergedRaw);
            changedKeys.push(key);
          }
        }
        continue;
      }

      if (localRaw !== cloudRaw) {
        writeLocalRaw(key, cloudRaw);
        changedKeys.push(key);
      }
      lastSyncedValues.set(key, cloudRaw);
    }

    // Remove keys that were deleted from cloud (only if we previously synced them)
    for (const [knownKey] of [...lastSyncedValues.entries()]) {
      if (pendingSet.has(knownKey)) continue;
      if (!cloudMap.has(knownKey) && window.localStorage.getItem(knownKey) !== null) {
        writeLocalRaw(knownKey, null);
        lastSyncedValues.delete(knownKey);
        changedKeys.push(knownKey);
      }
    }

    emitStatus({ state: 'synced', lastSyncedAt: new Date().toISOString(), errorMessage: null });
    if (changedKeys.length > 0) {
      dispatchCloudSync(changedKeys);
    }
    return changedKeys;
  })();

  try {
    return await pullInFlight;
  } finally {
    pullInFlight = null;
  }
};

export const syncNow = async (): Promise<void> => {
  await flushCloudWrites();
  await pullCloudUpdates();
};

/**
 * Loads shared data on startup. If the Supabase table is empty, migrates only
 * pre-existing browser data captured BEFORE React mounted its initial defaults.
 */
export const hydrateLocalStorageFromCloud = async (): Promise<'cloud' | 'local' | 'disabled'> => {
  captureBootLocalSnapshot();
  if (!isSupabaseConfigured || !supabase) {
    emitStatus({
      state: 'disabled',
      errorMessage: 'Supabase environment variables (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) are missing.'
    });
    return 'disabled';
  }

  emitStatus({ state: 'syncing', errorMessage: null });

  const initialPendingKeys = getPendingKeys();
  const initialPendingValues = new Map(
    initialPendingKeys.map((key) => [key, window.localStorage.getItem(key)])
  );

  const { data, error } = await supabase
    .from(STORAGE_TABLE)
    .select('storage_key,value')
    .order('storage_key');

  if (error) {
    console.error('Supabase hydration failed; using local browser data', error);
    emitStatus({
      state: navigator.onLine ? 'error' : 'offline',
      errorMessage: error.message || 'Could not reach Supabase app_storage table.'
    });
    return 'local';
  }

  if (!data || data.length === 0) {
    const localEntries = bootLocalEntries ?? getSyncableLocalEntries();
    if (localEntries.length > 0) {
      const { error: migrationError } = await supabase
        .from(STORAGE_TABLE)
        .upsert(
          localEntries.map((entry) => ({
            ...entry,
            updated_at: new Date().toISOString()
          })),
          { onConflict: 'storage_key' }
        );
      if (migrationError) {
        console.error('Initial local data migration failed', migrationError);
        emitStatus({ state: 'error', errorMessage: migrationError.message });
        return 'local';
      }
      for (const entry of localEntries) {
        lastSyncedValues.set(entry.storage_key, JSON.stringify(entry.value));
      }
      for (const key of initialPendingKeys) setPending(key, false);
      emitStatus({ state: 'synced', lastSyncedAt: new Date().toISOString(), errorMessage: null });
      return 'cloud';
    }
    emitStatus({ state: 'synced', lastSyncedAt: new Date().toISOString(), errorMessage: null });
    return 'local';
  }

  const cloudKeys = new Set<string>();
  const changedKeys: string[] = [];

  for (const row of data) {
    if (!row.storage_key || !isSyncableKey(row.storage_key)) continue;
    cloudKeys.add(row.storage_key);
    const cloudRaw = JSON.stringify(row.value);
    const prevRaw = window.localStorage.getItem(row.storage_key);
    lastSyncedValues.set(row.storage_key, cloudRaw);
    if (!initialPendingValues.has(row.storage_key) && prevRaw !== cloudRaw) {
      writeLocalRaw(row.storage_key, cloudRaw);
      changedKeys.push(row.storage_key);
    }
  }

  // Remove stale non-pending local records so a device cannot mix old local
  // data from an unrelated workspace into the shared cloud snapshot.
  for (const entry of getSyncableLocalEntries()) {
    if (!cloudKeys.has(entry.storage_key) && !initialPendingValues.has(entry.storage_key)) {
      writeLocalRaw(entry.storage_key, null);
      changedKeys.push(entry.storage_key);
    }
  }

  // Replay genuine offline/unsent writes safely (site catalog keys merge instead
  // of blindly clobbering newer sites created on another device).
  const orderedPending = [...initialPendingValues.entries()].sort(([a], [b]) => {
    if (a === DELETED_SITES_KEY) return -1;
    if (b === DELETED_SITES_KEY) return 1;
    return a.localeCompare(b);
  });
  for (const [key, value] of orderedPending) {
    if (value !== lastSyncedValues.get(key)) {
      await saveKey(key, value);
    } else {
      setPending(key, false);
    }
  }

  initialized = true;
  emitStatus({ state: 'synced', lastSyncedAt: new Date().toISOString(), errorMessage: null });
  if (changedKeys.length > 0) {
    dispatchCloudSync(changedKeys);
  }
  return 'cloud';
};

const setupRealtimeAndPolling = () => {
  if (!supabase || realtimeSubscribed) return;
  realtimeSubscribed = true;

  try {
    supabase
      .channel('construction-pro-app-storage')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: STORAGE_TABLE },
        () => {
          if (realtimeTimer) window.clearTimeout(realtimeTimer);
          realtimeTimer = window.setTimeout(() => {
            realtimeTimer = null;
            void pullCloudUpdates();
          }, 120);
        }
      )
      .subscribe((status) => {
        emitStatus({ realtimeConnected: status === 'SUBSCRIBED' });
      });
  } catch (err) {
    console.warn('Supabase realtime subscription unavailable; falling back to polling', err);
  }

  // Lightweight fallback poll so updates propagate even if Realtime is disabled
  // on the Supabase table.
  pollTimer = window.setInterval(() => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible' && navigator.onLine) {
      void pullCloudUpdates();
    }
  }, 15000);
};

/**
 * Mirrors future genuine localStorage mutations to Supabase and listens for
 * cross-device updates.
 */
export const installCloudStorageSync = () => {
  if (installed || !isSupabaseConfigured || !supabase || !storageProto || !rawSetItem || !rawRemoveItem) return;
  installed = true;

  const originalSetItem = rawSetItem;
  const originalRemoveItem = rawRemoveItem;
  const originalClear = storageProto.clear;

  storageProto.setItem = function setItem(key: string, value: string) {
    originalSetItem.call(this, key, value);
    if (this === window.localStorage) scheduleSave(key, value);
  };

  storageProto.removeItem = function removeItem(key: string) {
    originalRemoveItem.call(this, key);
    if (this === window.localStorage) scheduleSave(key, null);
  };

  storageProto.clear = function clear() {
    const keys = getSyncableLocalEntries().map((entry) => entry.storage_key);
    originalClear.call(this);
    if (this === window.localStorage) {
      for (const key of keys) scheduleSave(key, null);
    }
  };

  window.addEventListener('online', () => {
    emitStatus({ state: 'syncing', errorMessage: null });
    void syncNow();
  });

  window.addEventListener('offline', () => {
    emitStatus({ state: 'offline', errorMessage: 'Offline — changes will sync when back online.' });
  });

  window.addEventListener('focus', () => {
    if (initialized) void pullCloudUpdates();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      void flushCloudWrites();
    } else if (document.visibilityState === 'visible' && initialized) {
      void pullCloudUpdates();
    }
  });

  window.addEventListener('pagehide', () => {
    void flushCloudWrites();
  });

  window.addEventListener('beforeunload', () => {
    void flushCloudWrites();
  });

  setupRealtimeAndPolling();
  void flushCloudWrites();
};

export const __cleanupCloudSyncForDebug = () => {
  if (pollTimer) window.clearInterval(pollTimer);
  pollTimer = null;
};
