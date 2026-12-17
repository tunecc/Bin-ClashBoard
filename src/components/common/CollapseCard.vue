<template>
  <div
    ref="placeholderRef"
    class="collapse-motion-placeholder"
  >
    <div
      ref="cardRef"
      v-bind="$attrs"
      class="group collapse-motion collapse"
      :class="expanded && 'collapse-motion-open'"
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
import { SCROLLABLE_PARENT_CLASS } from '@/helper/utils'
import { collapseGroupMap } from '@/store/settings'
import { computed } from 'vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    name: string
    contentScrollable?: boolean
    disableCollapse?: boolean
    forceOpen?: boolean
  }>(),
  {
    contentScrollable: true,
    disableCollapse: false,
    forceOpen: false,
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
</script>
