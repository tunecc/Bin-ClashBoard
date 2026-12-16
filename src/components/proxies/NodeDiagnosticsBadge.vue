<template>
  <div
    class="bg-base-100 text-base-content ml-1 flex h-5 shrink-0 items-center rounded-full text-xs tabular-nums"
    @click.stop
  >
    <button
      ref="anchor"
      type="button"
      class="grid h-full min-w-8 place-items-center rounded-full px-1.5 outline-offset-2"
      :class="getColorForLatency(latency)"
      :aria-label="`${name} 延迟 ${latency > 0 ? latency + ' 毫秒' : '未测得'}，节点检测`"
      aria-haspopup="dialog"
      aria-controls="node-diagnostics-popover"
      :aria-expanded="diagnosticsAnchor === anchor && Boolean(nodeDiagnostics)"
      title="悬停查看详情，点击重新检测延迟"
      @mouseenter="scheduleOpen"
      @mouseleave="handleMouseLeave"
      @focus="open"
      @blur="scheduleNodeDiagnosticsClose"
      @click.stop="refreshLatency"
      @keydown.down.prevent="focusPanel"
      @keydown.esc.stop.prevent="closeNodeDiagnostics"
    >
      <Transition name="latency-state">
        <span
          v-if="latencyState === 'loading'"
          class="latency-state loading loading-dots loading-xs"
        />
        <BoltIcon
          v-else-if="latencyState === 'empty'"
          class="latency-state size-3"
        />
        <div
          v-else
          ref="latencyRef"
          class="latency-state"
        >
          {{ latency }}
        </div>
      </Transition>
    </button>
  </div>
</template>
<script setup lang="ts">
import { NOT_CONNECTED } from '@/constant'
import { getColorForLatency } from '@/helper'
import {
  checkNode,
  closeNodeDiagnostics,
  diagnosticsAnchor,
  isNodeLatencyPending,
  keepNodeDiagnosticsOpen,
  nodeDiagnostics,
  openNodeDiagnostics,
  scheduleNodeDiagnosticsClose,
} from '@/store/diagnostics'
import { getLatencyByName } from '@/store/proxies'
import { BoltIcon } from '@heroicons/vue/24/outline'
import { CountUp } from 'countup.js'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'

const HOVER_OPEN_DELAY_MS = 500
const props = defineProps<{ name: string; groupName?: string; loading?: boolean }>()
const anchor = ref<HTMLButtonElement>()
const latencyRef = ref<HTMLElement | null>(null)
const latency = computed(() => getLatencyByName(props.name, props.groupName))
const testingLatency = computed(() => isNodeLatencyPending(props.name))

type LatencyState = 'loading' | 'empty' | 'value'
const latencyState = computed<LatencyState>(() => {
  if (props.loading || testingLatency.value) return 'loading'
  if (latency.value === NOT_CONNECTED || !latency.value) return 'empty'
  return 'value'
})

let countUp: CountUp | null = null
let shownLatency = latency.value

const createCountUp = (el: HTMLElement) => {
  countUp = new CountUp(el, shownLatency, {
    duration: 1,
    separator: '',
    enableScrollSpy: false,
    startVal: shownLatency,
  })

  return countUp
}

watch(
  latencyRef,
  (el) => {
    countUp = null

    if (!el || latencyState.value !== 'value' || latency.value === shownLatency) return

    createCountUp(el).update(latency.value)
    shownLatency = latency.value
  },
  { flush: 'post' },
)

watch(latency, (value) => {
  const el = latencyRef.value

  if (!el || latencyState.value !== 'value') return

  const instance = countUp ?? createCountUp(el)

  instance.update(value)
  shownLatency = value
})

let hoverOpenTimer: ReturnType<typeof setTimeout> | undefined
function clearHoverOpenTimer() {
  if (hoverOpenTimer !== undefined) {
    clearTimeout(hoverOpenTimer)
    hoverOpenTimer = undefined
  }
}
function open() {
  clearHoverOpenTimer()
  if (anchor.value) openNodeDiagnostics(props.name, props.groupName, anchor.value)
}
function scheduleOpen() {
  keepNodeDiagnosticsOpen()
  clearHoverOpenTimer()
  hoverOpenTimer = setTimeout(() => {
    hoverOpenTimer = undefined
    open()
  }, HOVER_OPEN_DELAY_MS)
}
function handleMouseLeave() {
  clearHoverOpenTimer()
  scheduleNodeDiagnosticsClose()
}
function refreshLatency() {
  open()
  void checkNode(props.name, props.groupName, 'latency', true)
}
async function focusPanel() {
  open()
  await nextTick()
  document.getElementById('node-diagnostics-popover')?.focus()
}
onBeforeUnmount(() => {
  clearHoverOpenTimer()
  countUp = null
  if (diagnosticsAnchor.value === anchor.value) closeNodeDiagnostics()
})
</script>

<style scoped>
.latency-state {
  grid-area: 1 / 1;
}

.latency-state-enter-active,
.latency-state-leave-active {
  transition:
    opacity 0.2s ease-out,
    scale 0.2s cubic-bezier(0.32, 0.72, 0, 1);
}

.latency-state-enter-from,
.latency-state-leave-to {
  opacity: 0;
  scale: 0.6;
}

.latency-state-leave-active {
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  .latency-state-enter-active,
  .latency-state-leave-active {
    transition: none;
  }
}
</style>
