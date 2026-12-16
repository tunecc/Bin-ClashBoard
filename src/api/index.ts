import { ROUTE_NAME } from '@/constant'
import type { ProbeFailureKind, ProbeResult } from '@/helper/connectivity'
import { describeProbeFailure } from '@/helper/connectivity'
import { showNotification } from '@/helper/notification'
import { getBackendProbeUrl, getUrlFromBackend, shouldUseServerProxy } from '@/helper/utils'
import router from '@/router'
import {
  ACCESS_PASSWORD_REQUIRED_CODE,
  fetchServerApi,
  markServerAuthenticationRequired,
} from '@/store/auth'
import {
  backendConnectionLatency,
  backendConnectionMessage,
  backendConnectionStatus,
  backendConnectionUuid,
} from '@/store/backendConnection'
import { autoUpgradeCore, checkUpgradeCore } from '@/store/settings'
import { activeBackend, activeUuid } from '@/store/setup'
import type {
  Backend,
  Config,
  DNSQuery,
  NodeRank,
  Proxy,
  ProxyProvider,
  Rule,
  RuleProvider,
} from '@/types'
import axios, { AxiosError } from 'axios'
import { debounce } from 'lodash'
import ReconnectingWebSocket from 'reconnectingwebsocket'
import { computed, nextTick, ref, watch } from 'vue'

axios.interceptors.request.use((config) => {
  if (shouldUseServerProxy(activeBackend.value)) {
    config.baseURL = '/api/controller'
    config.headers['x-zashboard-target-base'] = getUrlFromBackend(activeBackend.value!)
    config.headers['x-zashboard-target-secret'] = activeBackend.value?.password || ''
    delete config.headers['Authorization']
  } else {
    config.baseURL = getUrlFromBackend(activeBackend.value!)
    config.headers['Authorization'] = 'Bearer ' + activeBackend.value?.password
  }
  return config
})

const ignoreNotificationUrls = ['/delay', '/healthcheck', '/weights']

// Proxy restarts temporarily make the backend unavailable; avoid misleading error toasts then.
export const suppressBackendErrorToasts = ref(false)

axios.interceptors.response.use(
  null,
  (
    error: AxiosError<{
      code?: string
      message: string
    }>,
  ) => {
    const responseStatus = error.response?.status ?? error.status
    const responseCode = error.response?.data?.code

    if (responseStatus === 401 && responseCode === ACCESS_PASSWORD_REQUIRED_CODE) {
      markServerAuthenticationRequired()
      return Promise.reject(error)
    }

    if (responseStatus === 401 && activeUuid.value) {
      const currentBackendUuid = activeUuid.value
      activeUuid.value = null
      router.push({
        name: ROUTE_NAME.setup,
        query: { editBackend: currentBackendUuid },
      })
      nextTick(() => {
        showNotification({ content: 'unauthorizedTip' })
      })
    } else if (!ignoreNotificationUrls.some((url) => error.config?.url?.endsWith(url))) {
      const errorMessage = error.response?.data?.message || error.message

      if (!suppressBackendErrorToasts.value) {
        showNotification({
          key: errorMessage,
          content: `${error.config?.url} \n${errorMessage}`,
          type: 'alert-error',
        })
      }
      return Promise.reject(error)
    }

    return error
  },
)

export const version = ref()
export const isCoreUpdateAvailable = ref(false)
export const fetchVersionAPI = () => {
  return axios.get<{ version: string }>('/version')
}
export const isSingBox = computed(() => version.value?.includes('sing-box'))
export const zashboardVersion = ref(__APP_VERSION__)
const UI_RELEASES_API = 'https://api.github.com/repos/Fourgetu/Bin-ClashBoard/releases/latest'

let activeBackendProbeGeneration = 0

// 探测当前后端并刷新版本 / 升级状态。探测状态写入 store/backendConnection,
// 供全局连接失败提示层与重试流程使用。
export const probeActiveBackend = async () => {
  const backend = activeBackend.value
  const current = ++activeBackendProbeGeneration

  if (!backend) {
    backendConnectionUuid.value = ''
    backendConnectionStatus.value = 'idle'
    backendConnectionLatency.value = 0
    backendConnectionMessage.value = ''
    version.value = ''
    isCoreUpdateAvailable.value = false
    return
  }

  const uuid = backend.uuid
  backendConnectionUuid.value = uuid
  backendConnectionStatus.value = 'probing'
  backendConnectionLatency.value = 0
  backendConnectionMessage.value = ''
  version.value = ''
  isCoreUpdateAvailable.value = false

  const result = await probeBackend(backend, 8000)

  if (current !== activeBackendProbeGeneration || activeUuid.value !== uuid) return

  if (!result.ok) {
    const message = await describeProbeFailure(result, getBackendProbeUrl(backend))
    if (current !== activeBackendProbeGeneration || activeUuid.value !== uuid) return
    backendConnectionStatus.value = 'failed'
    backendConnectionLatency.value = 0
    backendConnectionMessage.value = message
    return
  }

  backendConnectionStatus.value = 'connected'
  backendConnectionLatency.value = result.latency
  backendConnectionMessage.value = ''
  version.value = result.version || ''

  if (isSingBox.value || !checkUpgradeCore.value || backend.disableUpgradeCore) return

  // 版本更新检查不阻塞连接状态；失败不影响已建立的后端连接
  void (async () => {
    try {
      const available = await fetchBackendUpdateAvailableAPI()
      if (current !== activeBackendProbeGeneration || activeUuid.value !== uuid) return
      isCoreUpdateAvailable.value = available

      if (available && autoUpgradeCore.value) {
        await upgradeCoreAPI('auto')
      }
    } catch {
      // ignore update check failures
    }
  })()
}

watch(
  activeBackend,
  () => {
    void probeActiveBackend()
  },
  { immediate: true },
)

export const fetchProxiesAPI = () => {
  return axios.get<{ proxies: Record<string, Proxy> }>('/proxies')
}

export const selectProxyAPI = (proxyGroup: string, name: string) => {
  return axios.put(`/proxies/${encodeURIComponent(proxyGroup)}`, { name })
}

export const deleteFixedProxyAPI = (proxyGroup: string) => {
  return axios.delete(`/proxies/${encodeURIComponent(proxyGroup)}`)
}

export const fetchProxyLatencyAPI = (proxyName: string, url: string, timeout: number) => {
  return axios.get<{ delay: number }>(`/proxies/${encodeURIComponent(proxyName)}/delay`, {
    params: {
      url,
      timeout,
    },
  })
}

export const fetchProxyProviderLatencyAPI = (
  providerName: string,
  proxyName: string,
  url: string,
  timeout: number,
) => {
  return axios.get<{ delay: number }>(
    `/providers/proxies/${encodeURIComponent(providerName)}/${encodeURIComponent(proxyName)}/healthcheck`,
    {
      params: {
        url,
        timeout,
      },
    },
  )
}

export const fetchProxyGroupLatencyAPI = (proxyName: string, url: string, timeout: number) => {
  return axios.get<Record<string, number>>(`/group/${encodeURIComponent(proxyName)}/delay`, {
    params: {
      url,
      timeout,
    },
  })
}

export const fetchSmartWeightsAPI = () => {
  return axios.get<{
    message: string
    weights: Record<string, NodeRank[]>
  }>(`/group/weights`)
}

// deprecated
export const fetchSmartGroupWeightsAPI = (proxyName: string) => {
  return axios.get<{
    message: string
    weights: NodeRank[]
  }>(`/group/${encodeURIComponent(proxyName)}/weights`)
}

export const flushSmartGroupWeightsAPI = () => {
  return axios.post(`/cache/smart/flush`)
}

export const fetchProxyProviderAPI = () => {
  return axios.get<{ providers: Record<string, ProxyProvider> }>('/providers/proxies')
}

export const updateProxyProviderAPI = (name: string) => {
  return axios.put(`/providers/proxies/${encodeURIComponent(name)}`)
}

export const proxyProviderHealthCheckAPI = (name: string) => {
  return axios.get<Record<string, number>>(
    `/providers/proxies/${encodeURIComponent(name)}/healthcheck`,
    {
      timeout: 15000,
    },
  )
}

export const fetchRulesAPI = () => {
  return axios.get<{ rules: Rule[] }>('/rules')
}

export const toggleRuleDisabledAPI = (data: Record<number, boolean>) => {
  return axios.patch(`/rules/disable`, data)
}

export const toggleRuleDisabledSingBoxAPI = (uuid: string) => {
  return axios.put(`/rules/${encodeURIComponent(uuid)}`)
}

export const fetchRuleProvidersAPI = () => {
  return axios.get<{ providers: Record<string, RuleProvider> }>('/providers/rules')
}

export const updateRuleProviderAPI = (name: string) => {
  return axios.put(`/providers/rules/${encodeURIComponent(name)}`)
}

export const blockConnectionByIdAPI = (id: string) => {
  return axios.delete(`/connections/smart/${id}`)
}

export const disconnectByIdAPI = (id: string) => {
  return axios.delete(`/connections/${id}`)
}

export const disconnectAllAPI = () => {
  return axios.delete('/connections')
}

export const getConfigsAPI = () => {
  return axios.get<Config>('/configs')
}

export const patchConfigsAPI = (configs: Record<string, string | boolean | object | number>) => {
  return axios.patch('/configs', configs)
}

export const flushFakeIPAPI = () => {
  return axios.post('/cache/fakeip/flush')
}

export const flushDNSCacheAPI = () => {
  return axios.post('/cache/dns/flush')
}

export const reloadConfigsAPI = () => {
  return axios.put('/configs?reload=true', { path: '', payload: '' })
}

export const upgradeUIAPI = () => {
  return axios.post('/upgrade/ui')
}

export const updateGeoDataAPI = () => {
  return axios.post('/configs/geo')
}

export const upgradeCoreAPI = (type: 'release' | 'alpha' | 'auto') => {
  const url = type === 'auto' ? '/upgrade' : `/upgrade?channel=${type}`

  return axios.post(url)
}

export const restartCoreAPI = () => {
  return axios.post('/restart')
}

export const queryDNSAPI = (params: { name: string; type: string }) => {
  return axios.get<DNSQuery>('/dns/query', {
    params,
  })
}

const createWebSocket = <T>(url: string, searchParams?: Record<string, string>) => {
  const backend = activeBackend.value!
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost'
  const resurl = new URL(`/api/controller-ws/${url}`, currentOrigin)

  resurl.protocol = resurl.protocol === 'https:' ? 'wss:' : 'ws:'
  resurl.searchParams.append('targetBase', getUrlFromBackend(backend))

  if (backend?.password) {
    resurl.searchParams.append('secret', backend.password)
  }

  if (searchParams) {
    Object.entries(searchParams).forEach(([key, value]) => {
      resurl.searchParams.append(key, value)
    })
  }

  const data = ref<T>()
  const websocket = new ReconnectingWebSocket(resurl.toString())

  const close = () => {
    websocket.close()
  }

  const messageHandler = ({ data: message }: { data: string }) => {
    data.value = JSON.parse(message)
  }

  websocket.onmessage = url === 'logs' ? messageHandler : debounce(messageHandler, 100)

  return {
    data,
    close,
  }
}

export const fetchConnectionsAPI = <T>() => {
  return createWebSocket<T>('connections')
}

export const fetchLogsAPI = <T>(params: Record<string, string> = {}) => {
  return createWebSocket<T>('logs', params)
}

export const fetchMemoryAPI = <T>() => {
  return createWebSocket<T>('memory')
}

export const fetchTrafficAPI = <T>() => {
  return createWebSocket<T>('traffic')
}

// 连通性探测。打的就是面板实际在用的那条 API(/version),所以它通了就是真通了。
// 失败时区分「密码不对 / 端点不对 / 超时 / 不透明网络错误」四类,由 helper/connectivity
// 的 describeProbeFailure 翻译成给用户看的一句话。
export const probeBackend = async (
  backend: Backend,
  timeout: number = 10000,
  signal?: AbortSignal,
): Promise<ProbeResult> => {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeout)
  const onAbort = () => controller.abort()

  if (signal?.aborted) {
    controller.abort()
  } else {
    signal?.addEventListener('abort', onAbort, { once: true })
  }

  const startAt = Date.now()
  const latency = () => Date.now() - startAt

  try {
    const headers: Record<string, string> = {}
    let url = `${getUrlFromBackend(backend)}/version`

    if (shouldUseServerProxy(backend)) {
      url = '/api/controller/version'
      headers['x-zashboard-target-base'] = getUrlFromBackend(backend)
      headers['x-zashboard-target-secret'] = backend.password || ''
    } else {
      headers['Authorization'] = `Bearer ${backend.password}`
    }

    const res = await fetchServerApi(url, {
      method: 'GET',
      headers,
      signal: controller.signal,
    })

    if (res.ok) {
      const data = await res.json().catch((error) => {
        if (controller.signal.aborted) throw error
        return null
      })

      if (typeof data?.version === 'string' && data.version.length > 0) {
        return { ok: true, latency: latency(), version: data.version }
      }

      return {
        ok: false,
        latency: latency(),
        kind: 'http',
        status: res.status,
        message: 'Invalid Clash API version response',
      }
    }

    const status = res.status
    // 同源服务端代理在上游不可达时返回 502/503/504,归入网络不可达而非端点错误
    const kind: ProbeFailureKind =
      status === 401 ? 'unauthorized' : [502, 503, 504].includes(status) ? 'network' : 'http'

    return {
      ok: false,
      latency: latency(),
      kind,
      status,
      message: `HTTP ${status}`,
    }
  } catch (e) {
    // 外部取消(切走了 / 组件卸载)不是失败,但调用方已经不看结果了,归入超时即可。
    return {
      ok: false,
      latency: latency(),
      kind: controller.signal.aborted ? 'timeout' : 'network',
      message: e instanceof Error ? e.message : String(e),
    }
  } finally {
    clearTimeout(timeoutId)
    signal?.removeEventListener('abort', onAbort)
  }
}

export const isBackendAvailable = async (backend: Backend, timeout: number = 10000) => {
  const result = await probeBackend(backend, timeout)
  return result.ok
}

const CACHE_DURATION = 1000 * 60 * 60

interface CacheEntry<T> {
  timestamp: number
  version: string
  data: T
}

const normalizeVersionLabel = (version: string) => {
  return version.trim().replace(/^v/i, '')
}

const parseVersionParts = (version: string) => {
  return normalizeVersionLabel(version)
    .split('.')
    .map((part) => {
      const match = /^(\d+)/.exec(part.trim())

      return match ? Number.parseInt(match[1], 10) : 0
    })
}

const compareDisplayVersions = (currentVersion: string, nextVersion: string) => {
  const current = parseVersionParts(currentVersion)
  const next = parseVersionParts(nextVersion)
  const length = Math.max(current.length, next.length)

  for (let index = 0; index < length; index++) {
    const currentPart = current[index] ?? 0
    const nextPart = next[index] ?? 0

    if (nextPart !== currentPart) {
      return nextPart - currentPart
    }
  }

  return 0
}

export const getDisplayAppVersion = (versionText: string) => {
  return normalizeVersionLabel(versionText)
}

async function fetchWithLocalCache<T>(url: string, version: string): Promise<T> {
  const cacheKey = 'cache/' + url
  const cacheRaw = localStorage.getItem(cacheKey)

  if (cacheRaw) {
    try {
      const cache: CacheEntry<T> = JSON.parse(cacheRaw)
      const now = Date.now()

      if (now - cache.timestamp < CACHE_DURATION && cache.version === version) {
        return cache.data
      } else {
        localStorage.removeItem(cacheKey)
      }
    } catch (e) {
      console.warn('Failed to parse cache for', url, e)
    }
  }

  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Fetch failed: ${response.status} ${response.statusText}`)
  }

  const data: T = await response.json()
  const newCache: CacheEntry<T> = {
    timestamp: Date.now(),
    version,
    data,
  }

  localStorage.setItem(cacheKey, JSON.stringify(newCache))
  return data
}

export const fetchIsUIUpdateAvailable = async () => {
  try {
    const { tag_name } = await fetchWithLocalCache<{ tag_name: string }>(
      UI_RELEASES_API,
      zashboardVersion.value,
    )

    return Boolean(tag_name && compareDisplayVersions(zashboardVersion.value, tag_name) < 0)
  } catch (error) {
    if (error instanceof Error && error.message.includes('404')) {
      return false
    }

    throw error
  }
}

const check = async (url: string, versionNumber: string) => {
  const { assets } = await fetchWithLocalCache<{ assets: { name: string }[] }>(url, versionNumber)
  const alreadyLatest = assets.some(({ name }) => name.includes(versionNumber))

  return !alreadyLatest
}

export const fetchBackendUpdateAvailableAPI = async () => {
  const match = /(alpha-smart|alpha|beta|meta)-?(\w+)/.exec(version.value)

  if (!match) {
    const { tag_name } = await fetchWithLocalCache<{ tag_name: string }>(
      'https://api.github.com/repos/MetaCubeX/mihomo/releases/latest',
      version.value,
    )

    return Boolean(tag_name && !tag_name.endsWith(version.value))
  }

  const channel = match[1],
    versionNumber = match[2]

  if (channel === 'meta')
    return await check(
      'https://api.github.com/repos/MetaCubeX/mihomo/releases/latest',
      versionNumber,
    )
  if (channel === 'alpha')
    return await check(
      'https://api.github.com/repos/MetaCubeX/mihomo/releases/tags/Prerelease-Alpha',
      versionNumber,
    )
  if (channel === 'alpha-smart')
    return await check(
      'https://api.github.com/repos/vernesong/mihomo/releases/tags/Prerelease-Alpha',
      versionNumber,
    )

  return false
}
