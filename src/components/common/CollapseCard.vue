<template>
  <div
    ref="placeholderRef"
    class="collapse-motion-placeholder"
  >
    <div
      ref="cardRef"
      v-bind="$attrs"
      class="group collapse-motion collapse"
      :class="[
        expanded && 'collapse-motion-open',
        stickyHeader && 'collapse-motion-sticky',
        stuck && 'collapse-motion-stuck',
      ]"
    >
      <div
        ref="headerRef"
        class="collapse-motion-header relative overflow-hidden px-4 pt-4 pr-4"
        :class="[!disableCollapse && 'cursor-pointer']"
        @click="!disableCollapse && (showCollapse = !showCollapse)"
      >
        <slot name="title" />
      </div>
      <div
        ref="bodyRef"
        class="collapse-motion-body"
        :class="transitioning && 'collapse-motion-body-transitioning'"
      >
        <div
          v-if="showPreview"
          ref="previewRef"
          class="collapse-motion-preview px-4 pb-4 max-md:px-3 max-md:pb-3"
        >
          <slot name="preview" />
        </div>
        <div
          v-if="showContent"
          ref="contentRef"
          class="collapse-motion-content mt-2 px-4 pt-0 pb-4 max-md:px-3 max-md:pt-0 max-md:pb-3"
          :class="[
            contentScrollable && 'max-h-108 overflow-y-auto',
            contentScrollable && SCROLLABLE_PARENT_CLASS,
          ]"
        >
          <slot name="content" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useCollapseMotion } from '@/composables/use-collapse-motion'
import { proxiesScrollerKey } from '@/helper/proxies-scroll'
import { SCROLLABLE_PARENT_CLASS } from '@/helper/utils'
import { collapseGroupMap } from '@/store/settings'
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    name: string
    contentScrollable?: boolean
    disableCollapse?: boolean
    forceOpen?: boolean
    stickyHeader?: boolean
  }>(),
  {
    contentScrollable: true,
    disableCollapse: false,
    forceOpen: false,
    stickyHeader: false,
  },
)

const showCollapse = computed({
  get() {
    return Boolean(props.forceOpen || collapseGroupMap.value[props.name])
  },
  set(value) {
    if (!props.forceOpen && !props.disableCollapse) {
      collapseGroupMap.value[props.name] = value
    }
  },
})

const isExpanded = computed(() => props.disableCollapse || showCollapse.value)

const {
  placeholderRef,
  cardRef,
  headerRef,
  bodyRef,
  previewRef,
  contentRef,
  expanded,
  transitioning,
  showContent,
  showPreview,
} = useCollapseMotion(isExpanded)

const stuck = ref(false)
const pageScroller = inject(proxiesScrollerKey, null)
let stickyFrame = 0
let stickyObserver: ResizeObserver | undefined
let stickyScroller: HTMLElement | null = null

const clearStickyFrame = () => {
  if (stickyFrame) cancelAnimationFrame(stickyFrame)
  stickyFrame = 0
}

const syncStickyTop = () => {
  stickyFrame = 0

  const header = headerRef.value
  const scroller = stickyScroller

  if (!props.stickyHeader || !header || !scroller) return

  const scrollerTop = scroller.getBoundingClientRect().top
  const headerTop = header.getBoundingClientRect().top

  stuck.value = headerTop <= scrollerTop + 1
}

const scheduleStickySync = () => {
  if (!props.stickyHeader || stickyFrame) return
  stickyFrame = requestAnimationFrame(syncStickyTop)
}

const bindStickyScroller = () => {
  stickyScroller?.removeEventListener('scroll', scheduleStickySync)

  stickyScroller =
    pageScroller?.value ??
    (cardRef.value?.closest(`.${SCROLLABLE_PARENT_CLASS}`) as HTMLElement | null)

  if (!stickyScroller) {
    stickyObserver?.disconnect()
    stickyObserver = undefined
    stuck.value = false
    return
  }

  stickyScroller.addEventListener('scroll', scheduleStickySync, { passive: true })

  stickyObserver?.disconnect()

  if (typeof ResizeObserver !== 'undefined') {
    stickyObserver = new ResizeObserver(scheduleStickySync)
    stickyObserver.observe(stickyScroller)
  }

  scheduleStickySync()
}

onMounted(() => {
  if (props.stickyHeader) bindStickyScroller()
})

watch(
  () => props.stickyHeader,
  (value) => {
    if (value) {
      bindStickyScroller()
      return
    }

    stickyScroller?.removeEventListener('scroll', scheduleStickySync)
    stickyScroller = null
    stickyObserver?.disconnect()
    stickyObserver = undefined
    stuck.value = false
  },
)

onBeforeUnmount(() => {
  clearStickyFrame()
  stickyScroller?.removeEventListener('scroll', scheduleStickySync)
  stickyObserver?.disconnect()
})
</script>
