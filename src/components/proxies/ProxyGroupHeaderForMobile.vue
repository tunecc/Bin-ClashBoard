<template>
  <div
    v-if="proxyGroup"
    class="relative flex h-18 shrink-0 flex-col justify-between"
  >
    <div
      class="text-md truncate"
      :class="proxyGroup.icon && 'pr-10'"
    >
      <HighlightText
        :text="proxyGroup.name"
        :filter="highlightFilter"
      />
    </div>
    <div
      class="text-base-content/40 flex min-w-0 items-center gap-2 truncate text-[11px]"
      :class="proxyGroup.icon && 'pr-12'"
    >
      <span class="min-w-0 truncate tracking-wider whitespace-nowrap uppercase tabular-nums">
        {{ proxyGroup.type }} · {{ proxiesCount }}
      </span>
      <button
        v-if="displayContent || !twoColumnProxyGroup"
        type="button"
        class="btn btn-xs bg-base-200 border-base-200 text-base-content/80 hover:bg-base-300 hover:border-base-300 h-5 min-h-5 shrink-0 cursor-pointer px-2 text-[11px] font-medium shadow-none"
        @click.stop="openRulePenetrationDialog"
      >
        {{ t('domainPenetration') }}
      </button>
      <ProxyGroupFilter
        v-if="displayContent && proxyGroup"
        ref="filterRef"
        :group-name="proxyGroup.name"
      />
      <button
        v-else-if="proxyGroup"
        type="button"
        class="btn btn-circle btn-ghost btn-xs text-base-content/60 hover:text-base-content h-6 min-h-6 w-6 shrink-0 p-0 transition-colors duration-200"
        :aria-label="t('search')"
        @click.stop="emit('open-filter')"
      >
        <MagnifyingGlassIcon class="h-3.5 w-3.5" />
      </button>
    </div>
    <div class="flex items-center">
      <div class="flex min-w-0 flex-1 items-center gap-1 truncate">
        <button
          v-if="manageHiddenGroup"
          class="btn btn-circle btn-xs z-10"
          @click.stop="handlerGroupToggle"
        >
          <EyeIcon
            v-if="!hiddenGroup"
            class="h-3 w-3"
          />
          <EyeSlashIcon
            v-else
            class="h-3 w-3"
          />
        </button>
        <ProxyGroupNow
          :name="proxyGroup.name"
          :mobile="true"
        />
      </div>
      <div
        v-if="!twoColumnProxyGroup || displayContent"
        class="text-base-content/40 mr-2 min-w-12 shrink-0 text-right text-xs tabular-nums"
      >
        {{ prettyBytesHelper(downloadTotal) }}/s
      </div>
      <LatencyTag
        :class="twMerge('bg-base-200/40 hover:bg-base-200/70 z-10')"
        :loading="isLatencyTesting"
        :name="proxyGroup.now"
        :group-name="proxyGroup.name"
        @click.stop="emit('latency-test')"
      />
    </div>
    <ProxyIcon
      v-if="proxyGroup?.icon"
      :icon="proxyGroup.icon"
      :size="40"
      :margin="0"
      class="absolute top-0 right-0"
    />
  </div>
</template>

<script setup lang="ts">
import { getProxyHighlightFilter } from '@/composables/proxySearch'
import { isHiddenGroup } from '@/helper'
import { prettyBytesHelper } from '@/helper/utils'
import { activeConnections } from '@/store/connections'
import { hiddenGroupMap, proxyMap } from '@/store/proxies'
import { openProxyGroupRulePenetrationDialog } from '@/store/proxyGroupRulePenetration'
import { manageHiddenGroup, twoColumnProxyGroup } from '@/store/settings'
import { EyeIcon, EyeSlashIcon, MagnifyingGlassIcon } from '@heroicons/vue/24/outline'
import { twMerge } from 'tailwind-merge'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import HighlightText from '../common/HighlightText.vue'
import LatencyTag from './LatencyTag.vue'
import ProxyGroupFilter from './ProxyGroupFilter.vue'
import ProxyGroupNow from './ProxyGroupNow.vue'
import ProxyIcon from './ProxyIcon.vue'

const props = defineProps<{
  name: string
  proxiesCount: string
  isLatencyTesting: boolean
  displayContent: boolean
}>()

const emit = defineEmits<{
  'latency-test': []
  'open-filter': []
}>()

const { t } = useI18n()
const proxyGroup = computed(() => proxyMap.value[props.name])
const filterRef = ref<InstanceType<typeof ProxyGroupFilter> | null>(null)
const highlightFilter = computed(() => getProxyHighlightFilter(props.name))

const downloadTotal = computed(() => {
  return activeConnections.value
    .filter((conn) => conn.chains.includes(props.name))
    .reduce((total, conn) => total + conn.downloadSpeed, 0)
})

const hiddenGroup = computed({
  get: () => Boolean(isHiddenGroup(props.name)),
  set: (value: boolean) => {
    hiddenGroupMap.value[props.name] = value
  },
})

const handlerGroupToggle = () => {
  hiddenGroup.value = !hiddenGroup.value
}

const openRulePenetrationDialog = () => {
  openProxyGroupRulePenetrationDialog(props.name)
}

defineExpose({
  openFilter: () => filterRef.value?.openInput(),
})
</script>
