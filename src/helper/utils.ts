import { MIN_PROXY_CARD_WIDTH } from '@/constant'
import { getManagedStorageSnapshot } from '@/helper/persistentStorage'
import type { Backend } from '@/types'
import { useMediaQuery } from '@vueuse/core'
import dayjs from 'dayjs'
import prettyBytes, { type Options } from 'pretty-bytes'

const SENSITIVE_EXPORT_KEYS = ['setup/api-list', 'setup/active-uuid']

export const isPreferredDark = useMediaQuery('(prefers-color-scheme: dark)')
export const isMiddleScreen = useMediaQuery('(max-width: 768px)')
export const isPWA = (() => {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone
})()

export const prettyBytesHelper = (bytes: number, opts?: Options) => {
  return prettyBytes(Number.isFinite(bytes) ? bytes : 0, {
    binary: false,
    ...opts,
  })
}

export const prettySpeedHelper = (bytes: number, opts?: Options) => {
  const value = Number.isFinite(bytes) ? bytes : 0
  const maximumFractionDigits = opts?.maximumFractionDigits ?? 1

  return value < 1000
    ? `${(value / 1000).toFixed(maximumFractionDigits)} kB`
    : prettyBytesHelper(value, { maximumFractionDigits, ...opts })
}

export const fromNow = (timestamp: string) => {
  return dayjs(timestamp).fromNow()
}

export const exportSettings = (options: { desensitized?: boolean } = {}) => {
  const settings = getManagedStorageSnapshot()

  if (options.desensitized) {
    SENSITIVE_EXPORT_KEYS.forEach((key) => {
      delete settings[key]
    })
  }

  const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'bin-clashboard-settings'
  a.click()
  URL.revokeObjectURL(url)
}

export const getHostFromBackend = (end: { host: string; port: string }) => {
  const host = end.host.includes(':') && !end.host.startsWith('[') ? `[${end.host}]` : end.host

  return `${host}:${end.port}`
}

export const getUrlFromBackend = (end: Omit<Backend, 'uuid'>) => {
  return `${end.protocol}://${getHostFromBackend(end)}${end.secondaryPath || ''}`
}

export const shouldUseServerProxy = (end: Omit<Backend, 'uuid'> | Backend | null | undefined) => {
  void end

  return true
}

export const getBackendProbeUrl = (end: Omit<Backend, 'uuid'>) => getUrlFromBackend(end)

export const getLabelFromBackend = (end: Omit<Backend, 'uuid'>) => {
  return end.label || getHostFromBackend(end)
}

export const getMinCardWidth = () => MIN_PROXY_CARD_WIDTH

export const SCROLLABLE_PARENT_CLASS = 'scrollable-parent'

export const scrollIntoCenter = (el: HTMLElement) => {
  const scrollableParent = findScrollableParent(el)

  if (!scrollableParent) return

  const elRect = el.getBoundingClientRect()
  const parentRect = scrollableParent.getBoundingClientRect()

  if (elRect.top >= parentRect.top && elRect.bottom <= parentRect.bottom) return

  const parentTop = scrollableParent.offsetTop
  const childTop = el.offsetTop

  const centerOffset =
    childTop - parentTop - scrollableParent.clientHeight / 2 + el.clientHeight / 2

  scrollableParent.scrollTo({
    top: centerOffset,
    behavior: 'smooth',
  })
}

export const findScrollableParent = (el: HTMLElement | null): HTMLElement | null => {
  const parent = el?.parentElement

  if (
    parent?.classList.contains(SCROLLABLE_PARENT_CLASS) &&
    parent.scrollHeight > parent.clientHeight
  ) {
    return parent
  }

  return parent ? findScrollableParent(parent) : null
}

const getProtocolFromQuery = (query: URLSearchParams) => {
  const protocol = query.get('protocol')

  if (protocol === 'http' || protocol === 'https') {
    return protocol
  }
  if (query.get('http')) {
    return 'http'
  }
  if (query.get('https')) {
    return 'https'
  }

  return window.location.protocol.replace(':', '')
}

const getUrlQuery = () => {
  const query = new URLSearchParams(window.location.search)

  new URLSearchParams(location.hash.match(/\?.*$/)?.[0]).forEach((value, key) =>
    query.set(key, value),
  )

  return query
}

const getBackendFromQuery = (
  query: URLSearchParams,
  host: string,
  port: string,
): Omit<Backend, 'uuid'> => ({
  protocol: getProtocolFromQuery(query),
  secondaryPath: query.get('secondaryPath') || '',
  host,
  port,
  password: query.get('secret') || '',
  label: query.get('label') || '',
  disableUpgradeCore:
    query.get('disableUpgradeCore') === '1' || query.get('disableUpgradeCore') === 'core',
})

export const getBackendFromUrl = () => {
  const query = getUrlQuery()

  if (!query.has('hostname')) return null

  return getBackendFromQuery(query, query.get('hostname') as string, query.get('port') as string)
}

export const getOriginBackend = () => {
  const { protocol, hostname, port } = window.location

  if (protocol !== 'http:' && protocol !== 'https:') return null

  return {
    ...getBackendFromQuery(getUrlQuery(), hostname, port || (protocol === 'https:' ? '443' : '80')),
    protocol: protocol.slice(0, -1),
  }
}
