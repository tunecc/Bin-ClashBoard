import { ref } from 'vue'

export type BackendConnectionStatus = 'idle' | 'probing' | 'connected' | 'failed'

export const backendConnectionStatus = ref<BackendConnectionStatus>('idle')
export const backendConnectionLatency = ref(0)
export const backendConnectionMessage = ref('')
export const backendConnectionUuid = ref('')

// 用户点重试并重新连上后端后递增，HomePage 监听它重建当前后端的数据流。
export const backendSessionToken = ref(0)
export const requestBackendSessionReload = () => {
  backendSessionToken.value++
}
