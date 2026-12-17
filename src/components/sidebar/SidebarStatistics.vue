<template>
  <div
    class="sidebar-stats-grid grid w-full grid-cols-2 gap-x-3 gap-y-4 rounded-[10px] px-3.5 py-4"
  >
    <div
      v-for="item in sidebarStatGrid"
      :key="item.key"
      class="flex min-w-0 flex-col gap-2"
    >
      <span
        class="text-base-content/60 min-w-0 truncate text-[11px] leading-none"
        @mouseenter="checkTruncation"
        >{{ $t(item.label) }}</span
      >
      <span class="text-base-content/85 truncate text-sm leading-none tabular-nums">
        {{ item.value }}{{ item.unit ? ` ${item.unit}` : '' }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { sidebarStatGrid } from '@/helper/sidebarStats'
import { checkTruncation } from '@/helper/tooltip'
</script>

<style scoped>
.sidebar-stats-grid {
  background-color: color-mix(in oklch, var(--color-base-100) 50%, var(--color-base-200));
}
</style>
