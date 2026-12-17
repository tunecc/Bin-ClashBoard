export const BACKEND_LIST_KEY = 'setup/api-list'
export const ACTIVE_UUID_KEY = 'setup/active-uuid'
export const LEGACY_ACCESS_AUTH_KEY = 'config/access-password-authenticated'
export const STORAGE_KEEPALIVE_BODY_LIMIT_BYTES = 60 * 1024

export const MANAGED_STORAGE_PREFIXES = ['config/', 'setup/'] as const

export type StorageSnapshot = Record<string, string>

export const shouldUseStorageKeepalive = (body: string) => {
  return new TextEncoder().encode(body).byteLength <= STORAGE_KEEPALIVE_BODY_LIMIT_BYTES
}

export const isManagedStorageKey = (key: string) => {
  if (key === LEGACY_ACCESS_AUTH_KEY) {
    return false
  }

  return MANAGED_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix))
}

export const filterManagedStorageSnapshot = (
  snapshot: Record<string, unknown>,
): StorageSnapshot => {
  const filtered: StorageSnapshot = {}

  Object.entries(snapshot || {}).forEach(([key, value]) => {
    if (!isManagedStorageKey(key) || typeof value !== 'string') {
      return
    }

    filtered[key] = value
  })

  return filtered
}

export const snapshotsEqual = (left: StorageSnapshot, right: StorageSnapshot) => {
  const leftKeys = Object.keys(left)

  if (leftKeys.length !== Object.keys(right).length) {
    return false
  }

  return leftKeys.every(
    (key) => Object.prototype.hasOwnProperty.call(right, key) && left[key] === right[key],
  )
}

const parseBackendList = (value?: string) => {
  if (!value) {
    return []
  }

  try {
    const parsed = JSON.parse(value)

    if (!Array.isArray(parsed)) {
      return []
    }

    return parsed.filter(
      (item) =>
        item && typeof item === 'object' && typeof item.uuid === 'string' && item.uuid.length > 0,
    ) as { uuid: string }[]
  } catch {
    return []
  }
}

const pickValidActiveUuid = (
  backendList: { uuid: string }[],
  ...candidates: (string | undefined)[]
) => {
  for (const candidate of candidates) {
    if (candidate && backendList.some((backend) => backend.uuid === candidate)) {
      return candidate
    }
  }

  return backendList[0]?.uuid
}

export const stabilizeManagedStorageSnapshot = (
  snapshot: StorageSnapshot,
  fallbackSnapshot: StorageSnapshot = {},
) => {
  const stabilized = { ...snapshot }
  delete stabilized[LEGACY_ACCESS_AUTH_KEY]
  const importedBackendList = parseBackendList(stabilized[BACKEND_LIST_KEY])
  const fallbackBackendList = parseBackendList(fallbackSnapshot[BACKEND_LIST_KEY])
  const fallbackActiveUuid = fallbackSnapshot[ACTIVE_UUID_KEY]

  if (importedBackendList.length === 0 && fallbackBackendList.length > 0) {
    stabilized[BACKEND_LIST_KEY] = fallbackSnapshot[BACKEND_LIST_KEY]

    const activeUuid = pickValidActiveUuid(
      fallbackBackendList,
      fallbackActiveUuid,
      stabilized[ACTIVE_UUID_KEY],
    )

    if (activeUuid) {
      stabilized[ACTIVE_UUID_KEY] = activeUuid
    } else {
      delete stabilized[ACTIVE_UUID_KEY]
    }

    return stabilized
  }

  if (importedBackendList.length === 0) {
    delete stabilized[ACTIVE_UUID_KEY]
    return stabilized
  }

  const activeUuid = pickValidActiveUuid(
    importedBackendList,
    fallbackActiveUuid,
    stabilized[ACTIVE_UUID_KEY],
  )

  if (activeUuid) {
    stabilized[ACTIVE_UUID_KEY] = activeUuid
  } else {
    delete stabilized[ACTIVE_UUID_KEY]
  }

  return stabilized
}

export type ManagedStorageMergeInput = {
  local: StorageSnapshot
  remote: StorageSnapshot
  base: StorageSnapshot | null
}

const mergeConfigSnapshots = (
  local: StorageSnapshot,
  remote: StorageSnapshot,
  base: StorageSnapshot | null,
) => {
  const merged: StorageSnapshot = {}
  const keys = new Set([
    ...Object.keys(local),
    ...Object.keys(remote),
    ...(base ? Object.keys(base) : []),
  ])

  keys.forEach((key) => {
    if (!key.startsWith('config/') || !isManagedStorageKey(key)) {
      return
    }

    const localValue = local[key]
    const remoteValue = remote[key]

    if (localValue === undefined && remoteValue === undefined) {
      return
    }

    if (localValue === undefined) {
      merged[key] = remoteValue as string
      return
    }

    if (remoteValue === undefined) {
      merged[key] = localValue
      return
    }

    if (base === null) {
      merged[key] = localValue
      return
    }

    const baseValue = base[key]
    const localChanged = localValue !== baseValue
    const remoteChanged = remoteValue !== baseValue

    if (localChanged) {
      merged[key] = localValue
      return
    }

    if (remoteChanged) {
      merged[key] = remoteValue
      return
    }

    merged[key] = localValue
  })

  return merged
}

const mergeSetupSnapshots = (local: StorageSnapshot, remote: StorageSnapshot) => {
  const remoteSetup: StorageSnapshot = {}
  const localSetup: StorageSnapshot = {}

  Object.entries(remote).forEach(([key, value]) => {
    if (key.startsWith('setup/') && isManagedStorageKey(key)) {
      remoteSetup[key] = value
    }
  })

  Object.entries(local).forEach(([key, value]) => {
    if (key.startsWith('setup/') && isManagedStorageKey(key)) {
      localSetup[key] = value
    }
  })

  const merged = stabilizeManagedStorageSnapshot(remoteSetup, localSetup)

  Object.entries(localSetup).forEach(([key, value]) => {
    if (key !== BACKEND_LIST_KEY && key !== ACTIVE_UUID_KEY && !(key in merged)) {
      merged[key] = value
    }
  })

  return filterManagedStorageSnapshot(merged)
}

export const mergeManagedStorageSnapshot = ({
  local,
  remote,
  base,
}: ManagedStorageMergeInput): StorageSnapshot => {
  const filteredLocal = filterManagedStorageSnapshot(local)
  const filteredRemote = filterManagedStorageSnapshot(remote)
  const filteredBase = base === null ? null : filterManagedStorageSnapshot(base)

  return {
    ...mergeConfigSnapshots(filteredLocal, filteredRemote, filteredBase),
    ...mergeSetupSnapshots(filteredLocal, filteredRemote),
  }
}
