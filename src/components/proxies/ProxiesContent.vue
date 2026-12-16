<script setup lang="ts">
import { useCalculateMaxProxies } from '@/composables/proxiesScroll'
import { PROXY_CARD_SIZE, PROXY_TAB_TYPE } from '@/constant'
import {
  buildProxyCategoryGroups,
  getProxyCategoryCollapseKey,
  getProxyCategoryOrderKey,
  isProxyCategoryEnabled,
  sortProxyCategoryGroups,
} from '@/helper/proxyCategory'
import { getProxyGridColumns } from '@/helper/proxyLayout'
import { SCROLLABLE_PARENT_CLASS } from '@/helper/utils'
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
import { computed, nextTick, ref, watch } from 'vue'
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

const rowVirtualizer = useVirtualizer(
  computed(() => ({
    count: rowCount.value,
    getScrollElement: () => scrollEl.value,
    estimateSize: estimateRowHeight,
    measureElement: measureRowHeight,
    scrollMargin: scrollMargin.value,
    overscan: 3,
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

watch(
  rootRef,
  (root) => {
    if (!root) {
      scrollEl.value = null
      return
    }

    scrollEl.value = root.closest(`.${SCROLLABLE_PARENT_CLASS}`) as HTMLElement | null
    nextTick(syncScrollMargin)
  },
  { immediate: true, flush: 'post' },
)

useResizeObserver(scrollEl, syncScrollMargin)
</script>

<template>
  <div
    v-if="shouldShowProviderCategories"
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
