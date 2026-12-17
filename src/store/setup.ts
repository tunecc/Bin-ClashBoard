import { useStorage } from '@/composables/useStorage'
import type { Backend } from '@/types'
import { isEqual, omit } from 'lodash'
import { v4 as uuid } from 'uuid'
import { computed } from 'vue'
import { fetchServerApi } from './auth'
import { sourceIPLabelList } from './settings'

export const backendList = useStorage<Backend[]>('setup/api-list', [], undefined, {
  writeDefaults: false,
})
export const activeUuid = useStorage<string>('setup/active-uuid', '', undefined, {
  writeDefaults: false,
})
export const activeBackend = computed(() =>
  backendList.value.find((backend) => backend.uuid === activeUuid.value),
)

export const switchActiveBackend = (direction: 1 | -1) => {
  if (backendList.value.length < 2) {
    return null
  }

  const currentIndex = backendList.value.findIndex((backend) => backend.uuid === activeUuid.value)
  const startIndex = currentIndex >= 0 ? currentIndex : 0
  const nextIndex = (startIndex + direction + backendList.value.length) % backendList.value.length
  const nextBackend = backendList.value[nextIndex]

  if (!nextBackend) {
    return null
  }

  activeUuid.value = nextBackend.uuid
  return nextBackend
}

export const addBackend = (backend: Omit<Backend, 'uuid'>) => {
  const currentEnd = backendList.value.find((end) => {
    return isEqual(omit(end, 'uuid'), backend)
  })

  if (currentEnd) {
    activeUuid.value = currentEnd.uuid
    return currentEnd.uuid
  }

  const id = uuid()

  backendList.value.push({
    ...backend,
    uuid: id,
  })
  activeUuid.value = id
  return id
}

export type RuleSourceSshConfigInput = {
  host: string
  port: string
  username: string
  password: string
  plugin: string
}

export const saveBackendRuleSourceSshConfig = async (
  backendUuid: string,
  backend: Backend,
  config: RuleSourceSshConfigInput,
) => {
  const response = await fetchServerApi('/api/openwrt-rule-source/config', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      backendUuid,
      backend: {
        ...backend,
        uuid: backendUuid,
      },
      config,
    }),
  })
  const data = (await response.json().catch(() => null)) as {
    message?: string
  } | null

  if (!response.ok) {
    throw new Error(data?.message || `Failed to save rule source SSH config: ${response.status}`)
  }

  return data
}

export const updateBackend = (uuid: string, backend: Omit<Backend, 'uuid'>) => {
  const index = backendList.value.findIndex((end) => end.uuid === uuid)
  if (index !== -1) {
    backendList.value[index] = {
      ...backend,
      uuid,
    }
  }
}

export const removeBackend = (uuid: string) => {
  const wasActive = activeUuid.value === uuid
  backendList.value = backendList.value.filter((end) => end.uuid !== uuid)

  if (wasActive) {
    activeUuid.value = backendList.value[0]?.uuid ?? ''
  }
  sourceIPLabelList.value.forEach((label) => {
    if (label.scope && label.scope.includes(uuid)) {
      label.scope = label.scope.filter((scope) => scope !== uuid)
      if (!label.scope.length) {
        delete label.scope
      }
    }
  })
}
