// 连接诊断。
//
// 本 fork 的控制器请求都经同源服务端代理（/api/controller）转发，浏览器侧不会遇到
// 跨域或混合内容拦截；代理连不上内核时会返回 502/504，其余不透明错误按离线/不可达归类。
import { i18n } from '@/i18n'

export type ProbeFailureKind = 'unauthorized' | 'http' | 'timeout' | 'network'

export type ProbeResult =
  | { ok: true; latency: number; version?: string }
  | {
      ok: false
      latency: number
      kind: ProbeFailureKind
      message: string
      status?: number
    }

export type ConnectionDiagnosis =
  | 'offline'
  | 'corsBlocked'
  | 'mixedContent'
  | 'mixedContentOrUnreachable'
  | 'unreachable'

const DIAGNOSIS_MESSAGE_KEY: Record<ConnectionDiagnosis, string> = {
  offline: 'diagnosisOffline',
  corsBlocked: 'diagnosisCorsBlocked',
  mixedContent: 'diagnosisMixedContent',
  mixedContentOrUnreachable: 'diagnosisMixedContentOrUnreachable',
  unreachable: 'diagnosisUnreachable',
}

export const isOpaqueNetworkError = (message: string) =>
  message.includes('Failed to fetch') ||
  message.includes('Load failed') ||
  message.includes('NetworkError') ||
  message.includes('Network Error')

export const isLoopbackHost = (hostname: string) =>
  hostname === 'localhost' ||
  hostname.endsWith('.localhost') ||
  hostname === '[::1]' ||
  hostname === '::1' ||
  /^127(\.\d{1,3}){3}$/.test(hostname)

export const diagnoseConnection = async (
  _url: string,
  signal?: AbortSignal,
): Promise<ConnectionDiagnosis> => {
  if (!navigator.onLine) return 'offline'
  if (signal?.aborted) return 'unreachable'

  return 'unreachable'
}

export const describeProbeFailure = async (
  failure: { kind: ProbeFailureKind; message: string; status?: number },
  url: string,
  signal?: AbortSignal,
): Promise<string> => {
  const t = i18n.global.t

  switch (failure.kind) {
    case 'unauthorized':
      return t('diagnosisUnauthorized')
    case 'http':
      if (failure.status && [502, 503, 504].includes(failure.status)) {
        return `${failure.message} — ${t('diagnosisUnreachable')}`
      }
      return `${failure.message} — ${t('diagnosisBadEndpoint')}`
    case 'timeout':
      return t('diagnosisTimeout')
    default: {
      const diagnosis = await diagnoseConnection(url, signal)
      return t(DIAGNOSIS_MESSAGE_KEY[diagnosis])
    }
  }
}

export const describeConnectionError = async (
  message: string,
  url: string,
  signal?: AbortSignal,
): Promise<string> => {
  if (!isOpaqueNetworkError(message)) return message

  const diagnosis = await diagnoseConnection(url, signal)
  return i18n.global.t(DIAGNOSIS_MESSAGE_KEY[diagnosis])
}
