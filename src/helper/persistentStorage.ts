import { fetchServerApi, serverAccessPasswordEnabled, serverAuthenticated } from '@/store/auth'
import {
  ACTIVE_UUID_KEY,
  BACKEND_LIST_KEY,
  filterManagedStorageSnapshot,
  isManagedStorageKey,
  mergeManagedStorageSnapshot,
  shouldUseStorageKeepalive,
  snapshotsEqual,
  stabilizeManagedStorageSnapshot,
  type StorageSnapshot,
} from './storageSnapshot'
import { createStorageSyncQueue } from './storageSync'

export { stabilizeManagedStorageSnapshot }

const STORAGE_API_URL = '/api/storage'
const SYNC_DELAY_MS = 400
const SYNC_BASE_STORAGE_KEY = 'zashboard:storage-sync-base'

const IMMEDIATE_SYNC_KEYS = new Set([BACKEND_LIST_KEY, ACTIVE_UUID_KEY])

let patchInstalled = false
let listenersInstalled = false
let suppressingWriteNotifications = false
// Set only after the remote snapshot has been read and merged for this page load.
// Until then a local-only snapshot must never replace the shared one.
let remoteMerged = false
let remoteLoadInFlight: Promise<void> | null = null

const readLocalSnapshot = (): StorageSnapshot => {
  const snapshot: StorageSnapshot = {}

  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index)

    if (!key || !isManagedStorageKey(key)) continue

    const value = localStorage.getItem(key)

    if (value !== null) {
      snapshot[key] = value
    }
  }

  return snapshot
}

export const getManagedStorageSnapshot = () => {
  return readLocalSnapshot()
}

export const normalizeManagedStorageSnapshot = (snapshot: Record<string, unknown>) => {
  return filterManagedStorageSnapshot(snapshot)
}

const readBaselineSnapshot = (): StorageSnapshot | null => {
  try {
    const raw = localStorage.getItem(SYNC_BASE_STORAGE_KEY)

    if (!raw) return null

    const parsed = JSON.parse(raw)

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null
    }

    return filterManagedStorageSnapshot(parsed as Record<string, unknown>)
  } catch {
    return null
  }
}

const writeBaselineSnapshot = (snapshot: StorageSnapshot) => {
  try {
    localStorage.setItem(
      SYNC_BASE_STORAGE_KEY,
      JSON.stringify(filterManagedStorageSnapshot(snapshot)),
    )
  } catch (error) {
    console.warn('Failed to persist storage sync baseline', error)
  }
}

const replaceLocalSnapshot = (snapshot: StorageSnapshot) => {
  const managedSnapshot = filterManagedStorageSnapshot(snapshot)
  const previousSnapshot = readLocalSnapshot()

  suppressingWriteNotifications = true
  try {
    Object.keys(previousSnapshot).forEach((key) => {
      if (!(key in managedSnapshot)) {
        localStorage.removeItem(key)
      }
    })

    Object.entries(managedSnapshot).forEach(([key, value]) => {
      if (previousSnapshot[key] !== value || localStorage.getItem(key) !== value) {
        localStorage.setItem(key, value)
      }
    })
  } finally {
    suppressingWriteNotifications = false
  }
}

export const applyManagedStorageSnapshot = (snapshot: StorageSnapshot) => {
  replaceLocalSnapshot(snapshot)
}

const fetchRemoteSnapshot = async () => {
  const response = await fetchServerApi(STORAGE_API_URL, {
    headers: {
      Accept: 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error(`Failed to fetch persisted storage: ${response.status}`)
  }

  const data = (await response.json()) as {
    entries?: Record<string, unknown>
  }

  return filterManagedStorageSnapshot(data.entries || {})
}

const saveRemoteSnapshot = async (
  snapshot: StorageSnapshot,
  options: {
    keepalive?: boolean
  } = {},
) => {
  const managedSnapshot = filterManagedStorageSnapshot(snapshot)
  const body = JSON.stringify({ entries: managedSnapshot })
  const keepalive = Boolean(options.keepalive) && shouldUseStorageKeepalive(body)
  const response = await fetchServerApi(STORAGE_API_URL, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body,
    keepalive,
  })

  if (!response.ok) {
    throw new Error(`Failed to save persisted storage: ${response.status}`)
  }

  return managedSnapshot
}

const syncQueue = createStorageSyncQueue({
  readSnapshot: readLocalSnapshot,
  saveSnapshot: async (snapshot, { keepalive }) => {
    return saveRemoteSnapshot(snapshot, { keepalive })
  },
  // The shared snapshot is only replaced once this page load merged the remote one,
  // so a browser that failed to load it cannot wipe other clients' settings.
  isCommitAllowed: () => remoteMerged,
  onSaved: (savedSnapshot) => {
    writeBaselineSnapshot(savedSnapshot)
  },
  onError: (error) => {
    console.warn('Failed to sync persisted storage', error)
  },
  delayMs: SYNC_DELAY_MS,
})

export const persistManagedStorageSnapshot = async (snapshot: Record<string, string>) => {
  const normalizedSnapshot = normalizeManagedStorageSnapshot(snapshot)

  if (!snapshotsEqual(readLocalSnapshot(), normalizedSnapshot)) {
    replaceLocalSnapshot(normalizedSnapshot)
  }

  syncQueue.notifyChange()
  await syncQueue.syncNow()
}

export const notifyManagedStorageChange = (key: string) => {
  if (!isManagedStorageKey(key)) return

  if (IMMEDIATE_SYNC_KEYS.has(key)) {
    syncQueue.notifyChange({ immediate: true })
    return
  }

  syncQueue.notifyChange()
}

const syncKeyChange = (key: string) => {
  if (suppressingWriteNotifications) return

  notifyManagedStorageChange(key)
}

const flushPendingStorage = (keepalive: boolean) => {
  syncQueue.flush({ keepalive })
}

const installStorageListeners = () => {
  if (listenersInstalled) return

  listenersInstalled = true

  window.addEventListener('beforeunload', () => {
    flushPendingStorage(true)
  })

  window.addEventListener('pagehide', () => {
    flushPendingStorage(true)
  })

  window.addEventListener('online', () => {
    void retryRemoteMerge()
  })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushPendingStorage(true)
      return
    }

    void retryRemoteMerge()
  })
}

const installStoragePatch = () => {
  if (patchInstalled) return

  patchInstalled = true

  try {
    const nativeSetItem = localStorage.setItem.bind(localStorage)
    const nativeRemoveItem = localStorage.removeItem.bind(localStorage)
    const nativeClear = localStorage.clear.bind(localStorage)

    try {
      localStorage.setItem = ((key: string, value: string) => {
        nativeSetItem(key, value)
        syncKeyChange(key)
      }) as typeof localStorage.setItem
    } catch (error) {
      console.warn('Unable to patch localStorage.setItem for storage sync', error)
    }

    try {
      localStorage.removeItem = ((key: string) => {
        nativeRemoveItem(key)
        syncKeyChange(key)
      }) as typeof localStorage.removeItem
    } catch (error) {
      console.warn('Unable to patch localStorage.removeItem for storage sync', error)
    }

    try {
      localStorage.clear = (() => {
        return () => {
          const hadManagedEntries = Object.keys(readLocalSnapshot()).length > 0

          nativeClear()

          if (hadManagedEntries) {
            syncQueue.notifyChange()
          }
        }
      })() as typeof localStorage.clear
    } catch (error) {
      console.warn('Unable to patch localStorage.clear for storage sync', error)
    }
  } catch (error) {
    console.warn('Unable to install storage sync patch', error)
  }
}

const setupStorageSync = () => {
  installStoragePatch()
  installStorageListeners()
}

const syncRemoteSnapshot = async () => {
  const remoteSnapshot = await fetchRemoteSnapshot()
  const localSnapshot = readLocalSnapshot()
  const baseSnapshot = readBaselineSnapshot()
  const mergedSnapshot = mergeManagedStorageSnapshot({
    local: localSnapshot,
    remote: remoteSnapshot,
    base: baseSnapshot,
  })

  replaceLocalSnapshot(mergedSnapshot)
  remoteMerged = true

  if (!snapshotsEqual(mergedSnapshot, remoteSnapshot)) {
    try {
      syncQueue.markPending()
      await syncQueue.syncNow()
    } catch (error) {
      console.warn('Failed to sync merged persisted storage', error)
    }
  } else {
    writeBaselineSnapshot(mergedSnapshot)
  }

  // Local edits made before the remote snapshot arrived stay pending; send the merged result.
  if (syncQueue.isDirty()) {
    syncQueue.retryNow()
  }
}

const retryRemoteMerge = async () => {
  if (remoteMerged || remoteLoadInFlight) return

  await loadRemoteSnapshot()
}

const loadRemoteSnapshot = async () => {
  if (remoteMerged) return
  if (remoteLoadInFlight) return remoteLoadInFlight

  if (serverAccessPasswordEnabled.value && !serverAuthenticated.value) {
    return
  }

  remoteLoadInFlight = (async () => {
    try {
      await syncRemoteSnapshot()
    } catch (error) {
      console.warn(
        'Persistent storage backend unavailable, falling back to browser storage only',
        error,
      )

      if (Object.keys(readLocalSnapshot()).length > 0) {
        syncQueue.markPending()
      }
    } finally {
      remoteLoadInFlight = null
    }
  })()

  return remoteLoadInFlight
}

const initializePersistentStorage = async () => {
  setupStorageSync()

  await loadRemoteSnapshot()
}

export { initializePersistentStorage }
