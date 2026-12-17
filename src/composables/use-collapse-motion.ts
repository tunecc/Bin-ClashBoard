import { provideCollapseTransition } from '@/composables/use-collapse-transition'
import { computed, nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue'

type Phase = 'idle' | 'preparing' | 'animating' | 'settling'

const waitFrames = async (count: number, signal: AbortSignal) => {
  for (let i = 0; i < count; i++) {
    signal.throwIfAborted()
    await new Promise<void>((resolve, reject) => {
      const abort = () => {
        cancelAnimationFrame(frame)
        reject(signal.reason)
      }
      const frame = requestAnimationFrame(() => {
        signal.removeEventListener('abort', abort)
        resolve()
      })

      signal.addEventListener('abort', abort, { once: true })
    })
  }
  signal.throwIfAborted()
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

export const useCollapseMotion = (open: Ref<boolean>) => {
  const placeholderRef = ref<HTMLDivElement>()
  const cardRef = ref<HTMLDivElement>()
  const headerRef = ref<HTMLDivElement>()
  const bodyRef = ref<HTMLDivElement>()
  const previewRef = ref<HTMLDivElement>()
  const contentRef = ref<HTMLDivElement>()

  const phase = ref<Phase>('idle')
  const expanded = ref(open.value)
  const transitioning = computed(() => phase.value === 'preparing' || phase.value === 'animating')
  const showContent = computed(() => transitioning.value || expanded.value)
  const showPreview = computed(() => transitioning.value || !expanded.value)

  provideCollapseTransition(computed(() => phase.value !== 'idle'))

  let operation: AbortController | undefined

  const clearInlineStyles = () => {
    if (bodyRef.value) bodyRef.value.style.height = ''
    if (previewRef.value) previewRef.value.style.opacity = ''
    if (contentRef.value) contentRef.value.style.opacity = ''
  }

  const settleImmediately = (value: boolean) => {
    operation?.abort()
    phase.value = 'idle'
    expanded.value = value
    clearInlineStyles()
  }

  watch(open, async (value) => {
    const body = bodyRef.value
    if (!body) {
      expanded.value = value
      return
    }

    if (prefersReducedMotion()) {
      settleImmediately(value)
      return
    }

    const fromHeight = getComputedStyle(body).height
    const fromPreview = previewRef.value ? getComputedStyle(previewRef.value).opacity : '0'
    const fromContent = contentRef.value ? getComputedStyle(contentRef.value).opacity : '0'
    const contentReady = phase.value === 'animating'

    if (previewRef.value) previewRef.value.style.opacity = fromPreview
    if (contentRef.value) contentRef.value.style.opacity = fromContent
    operation?.abort()
    operation = new AbortController()
    const { signal } = operation
    const animations: Animation[] = []
    const cancelAnimations = () => animations.forEach((animation) => animation.cancel())
    signal.addEventListener('abort', cancelAnimations, { once: true })

    try {
      phase.value = 'preparing'
      body.style.height = fromHeight
      await nextTick()
      if (!contentReady) await waitFrames(value ? 2 : 1, signal)
      signal.throwIfAborted()

      const content = contentRef.value
      const preview = previewRef.value
      const targetHeight = value
        ? (content?.offsetHeight ?? 0) +
          (content ? parseFloat(getComputedStyle(content).marginTop) || 0 : 0)
        : (preview?.offsetHeight ?? 0)
      const style = getComputedStyle(body)
      const duration = style.getPropertyValue('--collapse-motion-duration').trim() || '0.26s'
      const durationMs = parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000)
      const timing = {
        duration: Number.isFinite(durationMs) ? durationMs : 260,
        easing: style.getPropertyValue('--collapse-motion-ease').trim() || 'ease',
        fill: 'both' as const,
      }

      if (timing.duration === 0) {
        signal.throwIfAborted()
        settleImmediately(value)
        return
      }

      phase.value = 'animating'
      expanded.value = value
      body.style.height = `${targetHeight}px`
      animations.push(body.animate({ height: [fromHeight, `${targetHeight}px`] }, timing))
      if (preview) {
        animations.push(preview.animate({ opacity: [fromPreview, value ? '0' : '1'] }, timing))
        preview.style.opacity = ''
      }
      if (content) {
        animations.push(content.animate({ opacity: [fromContent, value ? '1' : '0'] }, timing))
        content.style.opacity = ''
      }
      await Promise.all(animations.map((animation) => animation.finished))
      signal.throwIfAborted()

      phase.value = 'settling'
      body.style.height = ''
      await nextTick()
      signal.throwIfAborted()
      cancelAnimations()

      await waitFrames(2, signal)
      phase.value = 'idle'
    } catch (error) {
      if (!signal.aborted) throw error
    } finally {
      signal.removeEventListener('abort', cancelAnimations)
      cancelAnimations()
    }
  })

  onBeforeUnmount(() => {
    operation?.abort()
  })

  return {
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
  }
}
