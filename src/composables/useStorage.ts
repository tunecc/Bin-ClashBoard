import {
  useStorage as useVueUseStorage,
  type StorageLike,
  type UseStorageOptions,
} from '@vueuse/core'
import { toValue, watch, type MaybeRefOrGetter } from 'vue'

import { notifyManagedStorageChange } from '@/helper/persistentStorage'

export const useStorage = <T>(
  key: MaybeRefOrGetter<string>,
  defaults: MaybeRefOrGetter<T>,
  storage?: StorageLike,
  options?: UseStorageOptions<T>,
) => {
  const targetStorage = storage ?? window.localStorage
  const state = useVueUseStorage<T>(key, defaults, targetStorage, {
    ...options,
    writeDefaults: false,
  })

  if (targetStorage === window.localStorage) {
    watch(
      state,
      () => {
        notifyManagedStorageChange(toValue(key))
      },
      { deep: true, flush: 'sync' },
    )
  }

  return state
}
