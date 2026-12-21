import { ref, type InjectionKey, type Ref } from 'vue'

export type ScrollProxyNodeIntoView = (name: string) => void

export const scrollNodeIntoViewKey: InjectionKey<ScrollProxyNodeIntoView> =
  Symbol('scrollNodeIntoView')

// The element that actually scrolls the proxy page. Cards that render outside their own
// scroll container (for example provider cards) rely on it instead of an ancestor lookup.
export const proxiesScrollerKey: InjectionKey<Ref<HTMLElement | null>> = Symbol('proxiesScroller')

export const highlightedProxyNode = ref('')

let highlightTimer: ReturnType<typeof setTimeout> | undefined

export const highlightProxyNode = (name: string) => {
  highlightedProxyNode.value = name
  clearTimeout(highlightTimer)
  highlightTimer = setTimeout(() => {
    if (highlightedProxyNode.value === name) {
      highlightedProxyNode.value = ''
    }
  }, 1500)
}
