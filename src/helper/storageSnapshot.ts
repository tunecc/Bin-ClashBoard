export const BACKEND_LIST_KEY = 'setup/api-list'
export const ACTIVE_UUID_KEY = 'setup/active-uuid'
export const LEGACY_ACCESS_AUTH_KEY = 'config/access-password-authenticated'
export const STORAGE_KEEPALIVE_BODY_LIMIT_BYTES = 60 * 1024

export type StorageSnapshot = Record<string, string>

export const shouldUseStorageKeepalive = (body: string) => {
  return new TextEncoder().encode(body).byteLength <= STORAGE_KEEPALIVE_BODY_LIMIT_BYTES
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
