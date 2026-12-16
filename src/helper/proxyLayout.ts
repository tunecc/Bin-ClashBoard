import type { ProxyRenderItem } from './proxyFolders'

export const DEFAULT_PROXY_CARD_MIN_WIDTH = 130
export const LEGACY_PROXY_CARD_MIN_WIDTH = 145

export type MobileProxyRenderItem = {
  type: 'group' | 'nodeGroup'
  key: string
  name: string
}

export const buildMobileProxyRenderItems = (
  items: readonly ProxyRenderItem[],
): MobileProxyRenderItem[] => {
  const result: MobileProxyRenderItem[] = []

  for (const item of items) {
    if (item.type === 'group') {
      result.push({ type: 'group', key: item.key, name: item.name })
      continue
    }

    item.names.forEach((name) => {
      result.push({
        type: 'nodeGroup',
        key: `mobile:${item.key}:${name}`,
        name,
      })
    })
  }

  return result
}

export const getProxyGridColumns = (width: number, minCardWidth: number, gap = 8) => {
  if (!width || !minCardWidth) {
    return 1
  }

  return Math.max(1, Math.floor((width + gap) / (minCardWidth + gap)))
}

export const migrateProxyCardMinWidth = (
  storedValue: string | null,
  alreadyMigrated: boolean,
): number | null => {
  if (alreadyMigrated || storedValue === null) {
    return null
  }

  return Number(storedValue) === LEGACY_PROXY_CARD_MIN_WIDTH ? DEFAULT_PROXY_CARD_MIN_WIDTH : null
}
