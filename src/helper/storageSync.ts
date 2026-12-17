type StorageSnapshot = Record<string, string>

const snapshotsEqual = (left: StorageSnapshot, right: StorageSnapshot) => {
  const leftKeys = Object.keys(left)

  if (leftKeys.length !== Object.keys(right).length) {
    return false
  }

  return leftKeys.every(
    (key) => Object.prototype.hasOwnProperty.call(right, key) && left[key] === right[key],
  )
}

export type StorageSyncTimers = {
  setTimeout: (callback: () => void, delay: number) => number
  clearTimeout: (handle: number) => void
}

export type StorageSyncQueueOptions = {
  readSnapshot: () => StorageSnapshot
  saveSnapshot: (
    snapshot: StorageSnapshot,
    options: { keepalive: boolean },
  ) => Promise<StorageSnapshot | void>
  onSaved?: (snapshot: StorageSnapshot) => void
  onError?: (error: unknown) => void
  delayMs?: number
  retryDelayMs?: number
  maxRetryDelayMs?: number
  timers?: StorageSyncTimers
}

export type StorageSyncQueue = {
  notifyChange: (options?: { immediate?: boolean }) => void
  syncNow: (options?: { keepalive?: boolean }) => Promise<void>
  flush: (options?: { keepalive?: boolean }) => void
  retryNow: () => void
  markPending: () => void
  isDirty: () => boolean
  dispose: () => void
}

const defaultTimers: StorageSyncTimers = {
  setTimeout: (callback, delay) => globalThis.setTimeout(callback, delay) as unknown as number,
  clearTimeout: (handle) => globalThis.clearTimeout(handle),
}

export const createStorageSyncQueue = (options: StorageSyncQueueOptions): StorageSyncQueue => {
  const delayMs = options.delayMs ?? 400
  const initialRetryDelayMs = options.retryDelayMs ?? 2000
  const maxRetryDelayMs = options.maxRetryDelayMs ?? 30000
  const timers = options.timers ?? defaultTimers

  let dirty = false
  let disposed = false
  let inFlight: Promise<void> | null = null
  let debounceTimer: number | undefined
  let retryTimer: number | undefined
  let retryDelay = initialRetryDelayMs
  let keepaliveNext = false
  let lastSavedSnapshot: StorageSnapshot | null = null

  const clearDebounce = () => {
    if (debounceTimer !== undefined) {
      timers.clearTimeout(debounceTimer)
      debounceTimer = undefined
    }
  }

  const clearRetry = () => {
    if (retryTimer !== undefined) {
      timers.clearTimeout(retryTimer)
      retryTimer = undefined
    }
  }

  const scheduleRetry = () => {
    if (retryTimer !== undefined || disposed) return

    const delay = retryDelay
    retryDelay = Math.min(retryDelay * 2, maxRetryDelayMs)
    retryTimer = timers.setTimeout(() => {
      retryTimer = undefined
      if (dirty && !inFlight && !disposed) {
        void start(false).catch(() => {})
      }
    }, delay)
  }

  const run = async () => {
    try {
      while (dirty && !disposed) {
        dirty = false
        const snapshot = options.readSnapshot()

        if (lastSavedSnapshot && snapshotsEqual(snapshot, lastSavedSnapshot)) {
          continue
        }

        const keepalive = keepaliveNext
        keepaliveNext = false

        try {
          const savedSnapshot = (await options.saveSnapshot(snapshot, { keepalive })) ?? snapshot
          retryDelay = initialRetryDelayMs
          clearRetry()
          lastSavedSnapshot = savedSnapshot
          options.onSaved?.(savedSnapshot)
        } catch (error) {
          dirty = true
          options.onError?.(error)
          scheduleRetry()
          throw error
        }
      }
    } finally {
      inFlight = null
    }
  }

  const start = (keepalive = false) => {
    if (keepalive) {
      keepaliveNext = true
    }

    if (inFlight) {
      return inFlight
    }

    clearDebounce()

    if (!dirty || disposed) {
      return Promise.resolve()
    }

    const promise = run()
    inFlight = promise
    return promise
  }

  const notifyChange = ({ immediate = false }: { immediate?: boolean } = {}) => {
    if (disposed) return

    dirty = true

    if (immediate) {
      clearRetry()
      keepaliveNext = true
      if (!inFlight) {
        void start(true).catch(() => {})
      }
      return
    }

    if (inFlight) {
      return
    }

    clearRetry()
    clearDebounce()
    debounceTimer = timers.setTimeout(() => {
      debounceTimer = undefined
      if (dirty && !inFlight && !disposed) {
        void start(false).catch(() => {})
      }
    }, delayMs)
  }

  const syncNow = async ({ keepalive = false }: { keepalive?: boolean } = {}) => {
    if (disposed) return

    dirty = true
    if (keepalive) {
      keepaliveNext = true
    }
    clearDebounce()
    clearRetry()

    while (!disposed) {
      if (inFlight) {
        try {
          await inFlight
        } catch {
          // The previous attempt already scheduled a retry; this caller retries now.
        }
        continue
      }

      if (!dirty) {
        return
      }

      await start(keepalive)
      if (!dirty) {
        return
      }
    }
  }

  const flush = ({ keepalive = true }: { keepalive?: boolean } = {}) => {
    if (disposed || !dirty) return

    if (keepalive) {
      keepaliveNext = true
    }
    clearDebounce()
    clearRetry()

    if (inFlight) {
      // Wait for the in-flight request; the loop sends the latest snapshot next.
      return
    }

    void start(keepalive).catch(() => {})
  }

  const retryNow = () => {
    if (disposed || !dirty || inFlight) return

    clearDebounce()
    clearRetry()
    void start(true).catch(() => {})
  }

  const markPending = () => {
    if (disposed) return

    dirty = true
    if (!inFlight && debounceTimer === undefined && retryTimer === undefined) {
      scheduleRetry()
    }
  }

  const dispose = () => {
    disposed = true
    clearDebounce()
    clearRetry()
  }

  return {
    notifyChange,
    syncNow,
    flush,
    retryNow,
    markPending,
    isDirty: () => dirty,
    dispose,
  }
}
