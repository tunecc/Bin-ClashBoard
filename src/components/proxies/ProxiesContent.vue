<script setup lang="ts">
import { useCalculateMaxProxies } from '@/composables/proxiesScroll'
import { useCollapseTransition } from '@/composables/use-collapse-transition'
import { PROXY_CARD_SIZE, PROXY_TAB_TYPE } from '@/constant'
import { scrollNodeIntoViewKey } from '@/helper/proxies-scroll'
import {
  buildProxyCategoryGroups,
  getProxyCategoryCollapseKey,
  getProxyCategoryOrderKey,
  isProxyCategoryEnabled,
  sortProxyCategoryGroups,
} from '@/helper/proxyCategory'
import { getProxyGridColumns } from '@/helper/proxyLayout'
import { SCROLLABLE_PARENT_CLASS, scrollIntoCenter } from '@/helper/utils'
import { handlerProxySelect, proxiesTabShow, proxyNodesLatencyTest } from '@/store/proxies'
import {
  minProxyCardWidth,
  providerProxyCategoryCollapseMap,
  providerProxyCategoryOrderMap,
  proxyCardSize,
} from '@/store/settings'
import { Bars3Icon } from '@heroicons/vue/24/outline'
import { useVirtualizer } from '@tanstack/vue-virtual'
import { useElementSize, useResizeObserver } from '@vueuse/core'
import { computed, nextTick, onBeforeUnmount, provide, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Draggable from 'vuedraggable'
import LatencyTag from './LatencyTag.vue'
import ProxyCategorySection from './ProxyCategorySection.vue'
import ProxyNodeCard from './ProxyNodeCard.vue'
import ProxyNodeGrid from './ProxyNodeGrid.vue'
import ProxyPreview from './ProxyPreview.vue'

const emit = defineEmits<{
  select: [nodeName: string]
}>()

const props = defineProps<{
  name: string
  now?: string
  renderProxies: string[]
  allProxies?: string[]
  renderAll?: boolean
  providerCategoryEnabled?: boolean
  providerCategoryWildcard?: string
  // Explicit page scroller for cards rendered outside their own scroll container.
  scrollElement?: HTMLElement | null
}>()

const { maxProxies } = useCalculateMaxProxies(
  props.renderProxies.length,
  props.renderProxies.indexOf(props.now ?? ''),
)
const { t } = useI18n()
const proxies = computed(() => {
  if (props.renderAll) {
    return props.renderProxies
  }

  return props.renderProxies.slice(0, maxProxies.value)
})

watch(
  [() => props.name, () => props.now, () => props.renderProxies.length],
  () => {
    if (props.renderAll || !props.now) return

    const activeIndex = props.renderProxies.indexOf(props.now)
    if (activeIndex >= 0) {
      maxProxies.value = Math.max(maxProxies.value, activeIndex + 12)
    }
  },
  { immediate: true },
)

const shouldShowProviderCategories = computed(() => {
  return (
    proxiesTabShow.value === PROXY_TAB_TYPE.PROVIDER &&
    isProxyCategoryEnabled(
      props.allProxies ?? props.renderProxies,
      props.providerCategoryWildcard ?? '',
      Boolean(props.providerCategoryEnabled),
    )
  )
})

const proxyCategories = computed(() => {
  return buildProxyCategoryGroups(
    proxies.value,
    props.providerCategoryWildcard ?? '',
    t('other'),
    props.allProxies ?? props.renderProxies,
  )
})

const proxyCategoryOrderKey = computed(() => {
  return getProxyCategoryOrderKey(props.name, props.providerCategoryWildcard ?? '')
})

const orderedProxyCategories = computed({
  get: () => {
    return sortProxyCategoryGroups(
      proxyCategories.value,
      providerProxyCategoryOrderMap.value[proxyCategoryOrderKey.value] ?? [],
    )
  },
  set: (newOrder) => {
    providerProxyCategoryOrderMap.value[proxyCategoryOrderKey.value] = newOrder.map(
      ({ name }) => name,
    )
  },
})

const isCategoryCollapsed = (categoryName: string) => {
  const key = getProxyCategoryCollapseKey(props.name, categoryName)
  return providerProxyCategoryCollapseMap.value[key] ?? false
}

const toggleCategoryCollapsed = (categoryName: string) => {
  const key = getProxyCategoryCollapseKey(props.name, categoryName)
  providerProxyCategoryCollapseMap.value[key] = !isCategoryCollapsed(categoryName)
}

const categoryLatencyTestingMap = ref<Record<string, boolean>>({})

const isCategoryLatencyTesting = (categoryName: string) => {
  return categoryLatencyTestingMap.value[categoryName] ?? false
}

const handlerCategoryLatencyTest = async (categoryName: string, categoryProxies: string[]) => {
  if (isCategoryLatencyTesting(categoryName)) return

  categoryLatencyTestingMap.value[categoryName] = true
  try {
    await proxyNodesLatencyTest(props.name, categoryProxies, {
      displayName: `${props.name} / ${categoryName}`,
      keyName: `${props.name}::${categoryName}`,
    })
  } finally {
    categoryLatencyTestingMap.value[categoryName] = false
  }
}

const selectProxy = (nodeName: string) => {
  emit('select', nodeName)
  handlerProxySelect(props.name, nodeName)
}

const GAP = 8

const rootRef = ref<HTMLElement | null>(null)
const categoryRootRef = ref<HTMLElement | null>(null)
const scrollEl = ref<HTMLElement | null>(null)
const scrollMargin = ref(0)
const { width } = useElementSize(rootRef)

const columns = computed(() => getProxyGridColumns(width.value, minProxyCardWidth.value, GAP))
const rowCount = computed(() => Math.ceil(proxies.value.length / columns.value))
const estimatedCardHeight = computed(() =>
  proxyCardSize.value === PROXY_CARD_SIZE.SMALL ? 48 : 60,
)

const estimateRowHeight = (rowIndex: number) =>
  rowIndex === rowCount.value - 1 ? estimatedCardHeight.value : estimatedCardHeight.value + GAP

const measureRowHeight = (element: Element, entry: ResizeObserverEntry | undefined) => {
  const box = entry?.borderBoxSize?.[0]

  return box ? Math.round(box.blockSize) : (element as HTMLElement).offsetHeight
}

const collapseTransitioning = useCollapseTransition()
const overscan = computed(() => (collapseTransitioning?.value ? 0 : 3))

const rowVirtualizer = useVirtualizer(
  computed(() => ({
    count: rowCount.value,
    getScrollElement: () => scrollEl.value,
    estimateSize: estimateRowHeight,
    measureElement: measureRowHeight,
    scrollMargin: scrollMargin.value,
    overscan: overscan.value,
  })),
)

const virtualRows = computed(() => rowVirtualizer.value.getVirtualItems())
const totalSize = computed(() => rowVirtualizer.value.getTotalSize())
const topSpacer = computed(() => {
  const first = virtualRows.value[0]

  return first ? first.start - scrollMargin.value : 0
})
const bottomSpacer = computed(() => {
  const last = virtualRows.value[virtualRows.value.length - 1]

  return Math.max(0, totalSize.value - (last ? last.end - scrollMargin.value : 0))
})

const rowNodes = (rowIndex: number) =>
  proxies.value.slice(rowIndex * columns.value, (rowIndex + 1) * columns.value)

const measuredRows = new WeakSet<Element>()
const measureRow = (el: Element | null) => {
  if (!el || measuredRows.has(el)) return

  measuredRows.add(el)
  nextTick(() => {
    if (el.isConnected) {
      rowVirtualizer.value.measureElement(el)
    }
  })
}

const offsetInScroller = (el: HTMLElement, scroller: HTMLElement) =>
  el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop

const syncScrollMargin = () => {
  const root = rootRef.value
  const scroller = scrollEl.value

  if (!root || !scroller) return

  scrollMargin.value = offsetInScroller(root, scroller)
}

let userScrolledSinceAlign = false
let interactionScroller: HTMLElement | null = null

const markUserScroll = () => {
  userScrolledSinceAlign = true
}

const unbindScrollerInteraction = () => {
  if (!interactionScroller) return

  interactionScroller.removeEventListener('wheel', markUserScroll)
  interactionScroller.removeEventListener('touchstart', markUserScroll)
  interactionScroller = null
}

const resolveScroller = (root: HTMLElement | null) => {
  if (props.scrollElement) {
    return props.scrollElement
  }

  return root ? (root.closest(`.${SCROLLABLE_PARENT_CLASS}`) as HTMLElement | null) : null
}

const bindScrollerInteraction = (scroller: HTMLElement | null) => {
  unbindScrollerInteraction()

  if (!scroller) return

  interactionScroller = scroller
  scroller.addEventListener('wheel', markUserScroll, { passive: true })
  scroller.addEventListener('touchstart', markUserScroll, { passive: true })
}

watch(
  [rootRef, () => props.scrollElement],
  ([root]) => {
    bindScrollerInteraction(null)

    if (!root) {
      scrollEl.value = null
      return
    }

    const scroller = resolveScroller(root)

    scrollEl.value = scroller
    bindScrollerInteraction(scroller)
    nextTick(syncScrollMargin)
  },
  { immediate: true, flush: 'post' },
)

const rowElement = (rowIndex: number) =>
  rootRef.value?.querySelector<HTMLElement>(`[data-index="${rowIndex}"]`) ?? null

const checkRow = (rowIndex: number): 'missing' | 'visible' | 'off' => {
  const scroller = scrollEl.value
  const row = rowElement(rowIndex)

  if (!scroller || !row) return 'missing'

  const top = offsetInScroller(row, scroller)

  return top >= scroller.scrollTop - 1 &&
    top + row.offsetHeight <= scroller.scrollTop + scroller.clientHeight + 1
    ? 'visible'
    : 'off'
}

const centerRow = (rowIndex: number) => {
  const scroller = scrollEl.value
  const row = rowElement(rowIndex)

  if (!scroller || !row) return

  const top = offsetInScroller(row, scroller) - (scroller.clientHeight - row.offsetHeight) / 2

  scroller.scrollTo({
    top: Math.max(0, Math.min(scroller.scrollHeight - scroller.clientHeight, top)),
    behavior: 'instant',
  })
}

const CORRECT_TIMEOUT = 600
let correctFrame = 0
let releaseAbort: (() => void) | undefined

const cancelCorrect = () => {
  if (correctFrame) cancelAnimationFrame(correctFrame)
  correctFrame = 0
  releaseAbort?.()
  releaseAbort = undefined
}

const correctRow = (rowIndex: number) => {
  const scroller = scrollEl.value

  if (!scroller) return

  const deadline = performance.now() + CORRECT_TIMEOUT
  let stable = 0

  const abort = () => cancelCorrect()

  scroller.addEventListener('wheel', abort, { once: true, passive: true })
  scroller.addEventListener('touchstart', abort, { once: true, passive: true })
  releaseAbort = () => {
    scroller.removeEventListener('wheel', abort)
    scroller.removeEventListener('touchstart', abort)
  }

  const step = () => {
    correctFrame = 0

    const state = checkRow(rowIndex)

    if (state === 'visible') {
      if (++stable >= 2) {
        cancelCorrect()
        return
      }
    } else {
      stable = 0
      if (state === 'off') centerRow(rowIndex)
    }

    if (performance.now() > deadline) {
      cancelCorrect()
      return
    }

    correctFrame = requestAnimationFrame(step)
  }

  correctFrame = requestAnimationFrame(step)
}

const scrollNodeIntoView = (name: string) => {
  cancelCorrect()

  const rawIndex = props.renderProxies.indexOf(name)

  if (rawIndex < 0) return

  if (!rootRef.value || !scrollEl.value || !width.value) {
    const card = categoryRootRef.value
      ? Array.from(categoryRootRef.value.querySelectorAll<HTMLElement>('[data-proxy-name]')).find(
          (el) => el.dataset.proxyName === name,
        )
      : null

    if (card) scrollIntoCenter(card)
    return
  }

  if (!props.renderAll && rawIndex >= proxies.value.length) {
    const nextMax = Math.max(maxProxies.value, rawIndex + 12)

    if (nextMax > maxProxies.value) {
      maxProxies.value = nextMax
      nextTick(() => scrollNodeIntoView(name))
    }

    return
  }

  const index = proxies.value.indexOf(name)

  if (index < 0) return

  const scroller = scrollEl.value
  const rowIndex = Math.floor(index / columns.value)
  const state = checkRow(rowIndex)

  if (state === 'visible') return

  if (state === 'off') {
    centerRow(rowIndex)
  } else {
    const offsetInfo = rowVirtualizer.value.getOffsetForIndex(rowIndex, 'start')

    if (offsetInfo) {
      const row = rowElement(rowIndex)
      const rowHeight = row?.offsetHeight ?? estimateRowHeight(rowIndex)
      const centered = offsetInfo[0] - (scroller.clientHeight - rowHeight) / 2
      const maxOffset = Math.max(0, scroller.scrollHeight - scroller.clientHeight)

      scroller.scrollTo({
        top: Math.max(0, Math.min(maxOffset, centered)),
        behavior: 'instant',
      })
    } else {
      rowVirtualizer.value.scrollToIndex(rowIndex, { align: 'center' })
    }
  }

  correctRow(rowIndex)
}

provide(scrollNodeIntoViewKey, scrollNodeIntoView)

const alignActiveRow = () => {
  if (props.now) scrollNodeIntoView(props.now)
}

let pendingAlign = true

watch(
  [() => virtualRows.value.length > 0 && Boolean(width.value), () => props.name],
  ([ready], previous) => {
    if (previous && previous[1] !== props.name) {
      pendingAlign = true
      userScrolledSinceAlign = false
    }

    if (!ready || !pendingAlign) return

    pendingAlign = false
    alignActiveRow()
  },
  { immediate: true, flush: 'post' },
)

watch(
  () => collapseTransitioning?.value,
  (value, previous) => {
    if (!previous && value) {
      userScrolledSinceAlign = false
      return
    }

    if (previous && !value) {
      if (!userScrolledSinceAlign) {
        alignActiveRow()
      }
      userScrolledSinceAlign = false
    }
  },
)

defineExpose({ syncScrollMargin })

useResizeObserver(scrollEl, syncScrollMargin)

onBeforeUnmount(() => {
  cancelCorrect()
  unbindScrollerInteraction()
})
</script>

<template>
  <div
    v-if="shouldShowProviderCategories"
    ref="categoryRootRef"
    class="flex flex-col gap-3"
  >
    <Draggable
      v-model="orderedProxyCategories"
      :animation="150"
      ghost-class="provider-category-ghost"
      handle=".provider-category-drag-handle"
      item-key="name"
    >
      <template #item="{ element, index }">
        <ProxyCategorySection
          :title="element.name"
          :title-meta="`(${element.availableCount}/${element.totalCount})`"
          :show-divider="index > 0"
          :collapsed="isCategoryCollapsed(element.name)"
          @toggle="toggleCategoryCollapsed(element.name)"
        >
          <template #handle>
            <button
              type="button"
              class="provider-category-drag-handle text-base-content/35 hover:text-base-content/55 hover:bg-base-200/70 flex h-7 w-7 cursor-grab items-center justify-center rounded-lg transition active:cursor-grabbing"
              @click.stop
            >
              <Bars3Icon class="h-4 w-4" />
            </button>
          </template>
          <template #action>
            <div @click.stop>
              <LatencyTag
                :class="'bg-base-200/50 hover:bg-base-200 z-10 cursor-pointer'"
                :loading="isCategoryLatencyTesting(element.name)"
                @click.stop="handlerCategoryLatencyTest(element.name, element.proxies)"
              />
            </div>
          </template>
          <template #collapsed>
            <ProxyPreview
              :nodes="element.proxies"
              :now="now"
              :group-name="name"
              :force-dots="true"
              @nodeclick="selectProxy"
            />
          </template>
          <ProxyNodeGrid>
            <ProxyNodeCard
              v-for="node in element.proxies"
              :key="node"
              :name="node"
              :group-name="name"
              :active="node === now"
              @click.stop="selectProxy(node)"
            />
          </ProxyNodeGrid>
        </ProxyCategorySection>
      </template>
    </Draggable>
  </div>
  <div
    v-else
    class="min-w-0"
  >
    <div
      ref="rootRef"
      class="min-w-0"
    >
      <div :style="{ height: `${topSpacer}px` }" />
      <div
        v-for="row in virtualRows"
        :key="row.key.toString()"
        :data-index="row.index"
        :ref="(el) => measureRow(el as Element | null)"
        class="grid min-w-0 gap-2"
        :class="row.index < rowCount - 1 && 'pb-2'"
        :style="{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }"
      >
        <ProxyNodeCard
          v-for="node in rowNodes(row.index)"
          :key="node"
          :name="node"
          :group-name="name"
          :active="node === now"
          @click.stop="selectProxy(node)"
        />
      </div>
      <div :style="{ height: `${bottomSpacer}px` }" />
    </div>
  </div>
</template>

<style scoped>
.provider-category-ghost {
  opacity: 0.55;
}
</style>
