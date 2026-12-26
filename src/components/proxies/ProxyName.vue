<template>
  <div
    class="flex items-center select-text"
    :class="truncate ? 'min-w-0' : 'shrink-0'"
  >
    <ProxyIcon
      v-if="icon"
      :icon="icon"
      :margin="iconMargin"
      :size="iconSize"
    />
    <span :class="truncate && 'min-w-0 truncate'">
      <HighlightText
        v-if="filter"
        :text="name"
        :filter="filter"
      />
      <template v-else>{{ name }}</template>
      <template v-if="dialerProxy">
        (
        <HighlightText
          v-if="filter"
          :text="dialerProxy"
          :filter="filter"
        />
        <template v-else>{{ dialerProxy }}</template>
        )
      </template>
    </span>
  </div>
</template>

<script setup lang="ts">
import HighlightText from '@/components/common/HighlightText.vue'
import { proxyMap } from '@/store/proxies'
import { computed } from 'vue'
import ProxyIcon from './ProxyIcon.vue'

const props = withDefaults(
  defineProps<{
    name: string
    iconSize?: number
    iconMargin?: number
    filter?: string
    truncate?: boolean
  }>(),
  {
    iconSize: 16,
    iconMargin: 4,
    filter: '',
    truncate: false,
  },
)

const node = computed(() => proxyMap.value[props.name])
const icon = computed(() => {
  return node.value?.icon
})
const dialerProxy = computed(() => {
  return node.value?.['dialer-proxy']
})
</script>
