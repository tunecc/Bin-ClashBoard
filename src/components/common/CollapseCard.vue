<template>
  <div
    :class="`collapse ${isExpanded ? 'collapse-open' : 'collapse-close'}`"
    @transitionend="handlerTransitionEnd"
  >
    <div
      class="collapse-title overflow-hidden pr-4"
      :class="[!disableCollapse && 'cursor-pointer']"
      @click="!disableCollapse && (showCollapse = !showCollapse)"
    >
      <slot name="title" />
      <slot
        v-if="!isExpanded"
        name="preview"
      />
    </div>
    <div class="collapse-content !p-0">
      <div
        v-if="shouldRenderContent"
        class="px-4 pt-0 pb-4 max-md:px-3 max-md:pt-0 max-md:pb-3"
        :class="[
          contentScrollable && 'max-h-108 overflow-y-auto',
          contentScrollable && SCROLLABLE_PARENT_CLASS,
          !isExpanded && 'opacity-0',
        ]"
      >
        <slot name="content" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { provideCollapseTransition } from '@/composables/use-collapse-transition'
import { SCROLLABLE_PARENT_CLASS } from '@/helper/utils'
import { collapseGroupMap } from '@/store/settings'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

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
    if (!props.forceOpen) {
      collapseGroupMap.value[props.name] = value
    }
  },
})

const isExpanded = computed(() => props.disableCollapse || showCollapse.value)
const showContent = ref(isExpanded.value)
const transitioning = ref(false)
provideCollapseTransition(transitioning)

let transitionTimer: ReturnType<typeof setTimeout> | undefined

const clearTransitionTimer = () => {
  if (transitionTimer) {
    clearTimeout(transitionTimer)
    transitionTimer = undefined
  }
}

const finishTransition = () => {
  clearTransitionTimer()
  transitioning.value = false
  if (!isExpanded.value) {
    showContent.value = false
  }
}

const startTransition = () => {
  clearTransitionTimer()
  transitioning.value = true
  transitionTimer = setTimeout(finishTransition, 300)
}

watch(showCollapse, (value, previous) => {
  if (value) {
    showContent.value = true
  }
  if (value !== previous) {
    startTransition()
  }
})

watch(
  () => props.disableCollapse,
  (value) => {
    if (value) {
      showContent.value = true
      clearTransitionTimer()
      transitioning.value = false
    }
  },
  { immediate: true },
)

const shouldRenderContent = computed(() => props.disableCollapse || showContent.value)

const handlerTransitionEnd = (event: TransitionEvent) => {
  if (event.target !== event.currentTarget) return
  if (event.propertyName && event.propertyName !== 'grid-template-rows') return
  finishTransition()
}

onBeforeUnmount(clearTransitionTimer)
</script>
