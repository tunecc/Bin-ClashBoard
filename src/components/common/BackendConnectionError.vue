<template>
  <!-- 连不上后端时,面板上的每一页都是空的 —— 与其让用户对着空页面猜,
       不如直接把「哪个后端、为什么、怎么办」摆在最前面。 -->
  <Transition name="connection-error">
    <div
      v-if="visible && activeBackend"
      class="bg-base-200/80 fixed inset-0 z-[100000] flex items-center justify-center overflow-auto p-4 backdrop-blur-sm"
    >
      <div
        class="border-base-content/10 bg-base-100 flex w-96 max-w-full flex-col gap-3 rounded-xl border px-6 py-5 shadow-lg"
      >
        <div class="flex items-start gap-3">
          <span
            class="bg-error/10 text-error flex h-10 w-10 flex-none items-center justify-center rounded-lg"
          >
            <ExclamationTriangleIcon class="h-5 w-5" />
          </span>
          <div class="min-w-0 flex-1">
            <h1 class="text-base font-medium">{{ $t('backendUnreachable') }}</h1>
            <div class="text-base-content/60 truncate text-sm">{{ label }}</div>
            <div
              v-if="url !== label"
              class="text-base-content/40 truncate text-xs"
            >
              {{ url }}
            </div>
          </div>
        </div>

        <div class="bg-error/10 text-error rounded-lg px-3 py-2 text-xs leading-5 break-all">
          {{ detail || $t('backendConnectionFailed') }}
        </div>

        <div class="flex gap-2">
          <button
            class="btn btn-primary btn-sm flex-1"
            :disabled="isRetrying"
            @click="retry"
          >
            <span
              v-if="isRetrying"
              class="loading loading-spinner loading-xs"
            ></span>
            {{ isRetrying ? $t('backendConnecting') : $t('retry') }}
          </button>
          <button
            class="btn btn-sm flex-1"
            @click="showEditModal = true"
          >
            {{ $t('editBackendTitle') }}
          </button>
        </div>

        <template v-if="otherBackends.length">
          <div class="divider my-0 text-xs">{{ $t('switchToAnotherBackend') }}</div>
          <div class="-mr-2 flex max-h-48 flex-col gap-1 overflow-y-auto pr-2">
            <button
              v-for="backend in otherBackends"
              :key="backend.uuid"
              class="hover:bg-base-200 flex items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors"
              @click="switchTo(backend)"
            >
              <ServerIcon class="text-base-content/40 h-4 w-4 flex-none" />
              <span class="min-w-0 flex-1 truncate text-sm">
                {{ getLabelFromBackend(backend) }}
              </span>
              <ChevronRightIcon class="text-base-content/30 h-4 w-4 flex-none" />
            </button>
          </div>
          <button
            class="btn btn-ghost btn-sm"
            :disabled="isSwitching"
            @click="switchToReachableBackend"
          >
            <span
              v-if="isSwitching"
              class="loading loading-spinner loading-sm"
            ></span>
            {{ $t('autoSwitchBackend') }}
          </button>
        </template>

        <button
          class="btn btn-ghost btn-sm"
          @click="manageBackends"
        >
          {{ $t('backend') }}
        </button>
      </div>
    </div>
  </Transition>

  <EditBackendModal
    v-model="showEditModal"
    :default-backend-uuid="activeUuid || ''"
  />
</template>

<script setup lang="ts">
import { probeActiveBackend, probeBackend } from '@/api'
import EditBackendModal from '@/components/settings/EditBackendModal.vue'
import { ROUTE_NAME } from '@/constant'
import { showNotification } from '@/helper/notification'
import { getBackendProbeUrl, getLabelFromBackend } from '@/helper/utils'
import router from '@/router'
import {
  backendConnectionMessage,
  backendConnectionStatus,
  backendConnectionUuid,
  requestBackendSessionReload,
} from '@/store/backendConnection'
import { activeBackend, activeUuid, backendList } from '@/store/setup'
import type { Backend } from '@/types'
import { ChevronRightIcon, ExclamationTriangleIcon, ServerIcon } from '@heroicons/vue/24/outline'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

const AUTO_SWITCH_TIMEOUT = 8000

const showEditModal = ref(false)
const isSwitching = ref(false)
const detail = ref('')

const isRetrying = computed(
  () =>
    backendConnectionUuid.value === activeUuid.value && backendConnectionStatus.value === 'probing',
)

// 失败一次就一直摆着,直到真的连上或换了后端 —— 点重试的瞬间探测状态会回到
// probing,若跟着它走,页面会先整个消失再弹回来,像是自己好了。
const failed = ref(false)

watch(
  [() => backendConnectionStatus.value, () => backendConnectionUuid.value],
  ([status, uuid]) => {
    if (status === 'failed' && uuid === activeUuid.value) {
      failed.value = true
      return
    }
    if (status === 'connected' || status === 'idle' || uuid !== activeUuid.value) {
      failed.value = false
    }
  },
  { immediate: true },
)

watch(activeUuid, () => {
  failed.value = false
  detail.value = ''
})

// 编辑弹窗自己会实时探测,盖在它上面只会挡路;
// Setup 页本来就是管理后端的地方,不必再盖一层。
const route = useRoute()
const visible = computed(
  () =>
    failed.value &&
    !showEditModal.value &&
    ![ROUTE_NAME.setup, ROUTE_NAME.login].includes(route.name as ROUTE_NAME),
)

const label = computed(() => (activeBackend.value ? getLabelFromBackend(activeBackend.value) : ''))
const url = computed(() => (activeBackend.value ? getBackendProbeUrl(activeBackend.value) : ''))

const otherBackends = computed(() =>
  backendList.value.filter((backend) => backend.uuid !== activeUuid.value),
)

watch(
  backendConnectionMessage,
  (message) => {
    if (backendConnectionUuid.value !== activeUuid.value) return
    detail.value = message
  },
  { immediate: true },
)

const switchTo = (backend: Backend) => {
  activeUuid.value = backend.uuid
}

const retry = async () => {
  await probeActiveBackend()
  if (backendConnectionStatus.value === 'connected' && activeUuid.value) {
    requestBackendSessionReload()
  }
}

// 一个个试太慢,同时打出去,谁先通用谁。
const switchToReachableBackend = async () => {
  if (isSwitching.value) return
  isSwitching.value = true

  try {
    const others = otherBackends.value
    const reachable =
      others.length === 0
        ? null
        : await new Promise<(typeof others)[number] | null>((resolve) => {
            let remaining = others.length
            others.forEach(async (backend) => {
              const result = await probeBackend(backend, AUTO_SWITCH_TIMEOUT)
              if (result.ok) {
                resolve(backend)
                return
              }
              remaining--
              if (remaining === 0) resolve(null)
            })
          })

    if (reachable) {
      activeUuid.value = reachable.uuid
    } else {
      showNotification({ content: 'noReachableBackend', type: 'alert-error' })
    }
  } finally {
    isSwitching.value = false
  }
}

const manageBackends = () => {
  router.push({ name: ROUTE_NAME.setup })
}
</script>

<style scoped>
.connection-error-enter-active,
.connection-error-leave-active {
  transition: opacity 0.2s ease;
}

.connection-error-enter-from,
.connection-error-leave-to {
  opacity: 0;
}
</style>
