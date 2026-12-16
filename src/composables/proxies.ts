import { isSingBox } from '@/api'
import { FOLDER_MODE, FOLDER_MODE_AUTO_THRESHOLD, GLOBAL, PROXY_TAB_TYPE } from '@/constant'
import { isHiddenGroup } from '@/helper'
import { getDomainGroupNames, getDomainGroupRuleSetOptions } from '@/helper/proxyDomainGroups'
import {
  buildFolderGroups,
  buildProxyRenderItems,
  matchFolderRules,
  VIRTUAL_ALL,
  VIRTUAL_UNCAT,
  type Folder,
  type FolderMatchContext,
  type ProxyRenderItem,
} from '@/helper/proxyFolders'
import { classifyProxyGroups } from '@/helper/proxyGroupClassification'
import { fetchServerApi } from '@/store/auth'
import { configs } from '@/store/config'
import { proxiesTabShow, proxyGroupList, proxyMap, proxyProviederList } from '@/store/proxies'
import { activeFolderId, folders } from '@/store/proxy-folders'
import { rules } from '@/store/rules'
import {
  customGlobalNode,
  displayGlobalByMode,
  manageHiddenGroup,
  proxyFolderMode,
} from '@/store/settings'
import { isEmpty } from 'lodash'
import { computed, ref } from 'vue'
import {
  isProxyNodeSearchMode,
  matchProxySearchKeyword,
  proxyGroupContainsMatchingNode,
  proxyProviderContainsMatchingNode,
  proxySearchKeyword,
} from './proxySearch'

const filterGroups = (all: string[], respectHiddenGroups = true) => {
  if (!proxySearchKeyword.value) {
    if (!respectHiddenGroups || manageHiddenGroup.value) {
      return all
    }

    return all.filter((name) => !isHiddenGroup(name))
  }

  const matchesGroup = isProxyNodeSearchMode.value
    ? proxyGroupContainsMatchingNode
    : (name: string) => matchProxySearchKeyword(name)

  return all.filter(matchesGroup)
}

const getCurrentProxyGroups = () => {
  if (displayGlobalByMode.value) {
    if (configs.value?.mode.toUpperCase() === GLOBAL) {
      return filterGroups(
        [
          isSingBox.value && proxyMap.value[customGlobalNode.value]
            ? customGlobalNode.value
            : GLOBAL,
        ],
        false,
      )
    }

    return filterGroups(proxyGroupList.value)
  }

  return filterGroups([...proxyGroupList.value, GLOBAL])
}

export const allProxyGroups = computed(() => {
  if (isEmpty(proxyMap.value)) {
    return []
  }

  return getCurrentProxyGroups()
})

const folderMatchContext = computed<FolderMatchContext>(() => {
  const groupNames = allProxyGroups.value

  return {
    groupNames,
    groupMembers: Object.fromEntries(
      groupNames.map((name) => [name, proxyMap.value[name]?.all || []]),
    ),
  }
})

export const folderGroups = computed(() =>
  buildFolderGroups(allProxyGroups.value, folders.value, folderMatchContext.value.groupMembers),
)

export const folderCount = (id: string) => {
  if (id === VIRTUAL_ALL) {
    return allProxyGroups.value.length
  }

  if (id === VIRTUAL_UNCAT) {
    return folderGroups.value.uncategorized.length
  }

  return folderGroups.value.byFolder[id]?.length ?? 0
}

export const getFolderRuleMatchedGroups = (folder: Folder) => {
  const context = folderMatchContext.value

  return allProxyGroups.value.filter((name) => matchFolderRules(name, folder.rules, context))
}

export const isProxyFolderModeActive = computed(() => {
  switch (proxyFolderMode.value) {
    case FOLDER_MODE.ON:
      return true
    case FOLDER_MODE.OFF:
      return false
    default:
      return allProxyGroups.value.length > FOLDER_MODE_AUTO_THRESHOLD
  }
})

export const groupsInActiveFolder = computed<Set<string> | null>(() => {
  if (!isProxyFolderModeActive.value) {
    return null
  }

  const id = activeFolderId.value

  if (id === VIRTUAL_ALL) {
    return null
  }

  const list =
    id === VIRTUAL_UNCAT
      ? folderGroups.value.uncategorized
      : (folderGroups.value.byFolder[id] ?? [])

  return new Set(list)
})

const getVisibleProxyGroups = () => {
  const groups = allProxyGroups.value
  const filter = groupsInActiveFolder.value

  if (!filter) {
    return groups
  }

  return groups.filter((name) => filter.has(name))
}

const getRenderGroups = () => {
  if (isEmpty(proxyMap.value)) {
    return []
  }

  if (proxiesTabShow.value === PROXY_TAB_TYPE.PROVIDER) {
    const names = proxyProviederList.value.map((group) => group.name)

    if (!proxySearchKeyword.value) {
      return names
    }

    const matchesProvider = isProxyNodeSearchMode.value
      ? proxyProviderContainsMatchingNode
      : (name: string) => matchProxySearchKeyword(name)

    return names.filter(matchesProvider)
  }

  if (proxiesTabShow.value === PROXY_TAB_TYPE.DOMAIN) {
    return []
  }

  if (proxiesTabShow.value === PROXY_TAB_TYPE.PROXIES) {
    return getVisibleProxyGroups()
  }

  return allProxyGroups.value
}

const proxyGroupClassification = computed(() => {
  const groupNames = allProxyGroups.value

  return classifyProxyGroups({
    groupNames,
    groupMembers: Object.fromEntries(
      groupNames.map((name) => [name, proxyMap.value[name]?.all || []]),
    ),
    ruleProxyNames: rules.value.map((rule) => rule.proxy),
  })
})

const isPolicyGroup = (name: string) => {
  return proxyGroupClassification.value.policyGroups.includes(name)
}

export const disableProxiesPageScroll = ref(false)
export const isProxiesPageMounted = ref(false)
export const domainGroupSelectedName = ref('')
export const domainGroupSelectedProvider = ref('')
export const domainGroupSearch = ref('')
export const domainRuleConfigChanged = ref(false)
export const domainRulesReloadRevision = ref(0)
export const customDomainGroupsEnabled = ref(false)
export const policyGroups = computed(() => proxyGroupClassification.value.policyGroups)
export const domainGroups = computed(() =>
  getDomainGroupNames(rules.value, policyGroups.value, customDomainGroupsEnabled.value),
)
export const domainGroupProviderNames = computed(() =>
  getDomainGroupRuleSetOptions(domainGroupSelectedName.value, rules.value),
)
export const nodeGroups = computed(() => proxyGroupClassification.value.nodeGroups)
export const selectableProxyGroups = computed(() => getCurrentProxyGroups())

export type { ProxyRenderItem }

export const proxyRenderItems = computed<ProxyRenderItem[]>(() => {
  if (proxiesTabShow.value !== PROXY_TAB_TYPE.PROXIES) {
    return []
  }

  return buildProxyRenderItems(renderGroups.value, isPolicyGroup)
})

export const renderGroups = computed(() => {
  const groups = getRenderGroups()

  if (isProxiesPageMounted.value) {
    return groups
  }

  return groups.slice(0, 16)
})

export const fetchCustomDomainGroupsStatus = async () => {
  customDomainGroupsEnabled.value = false

  try {
    const response = await fetchServerApi('/api/proxy-domain-custom-sections')

    if (!response.ok) {
      return
    }

    const data = (await response.json().catch(() => null)) as { enabled?: boolean } | null
    customDomainGroupsEnabled.value = Boolean(data?.enabled)
  } catch {
    // The feature is unavailable without the optional OpenWrt rule source.
  }
}
