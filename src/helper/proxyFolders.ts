export const VIRTUAL_ALL = '__all__'
export const VIRTUAL_UNCAT = '__uncat__'

export const BUILTIN_STRATEGY_ID = 'builtin-strategy'
export const BUILTIN_NODES_ID = 'builtin-nodes'

export type FolderRule =
  | { type: 'auto'; value: 'nodeOnly' | 'hasGroup' }
  | { type: 'regex'; pattern: string }
  | { type: 'excludeRegex'; pattern: string }

export interface Folder {
  id: string
  name: string
  icon?: string
  order: number
  rules: FolderRule[]
  manualIncludes: string[]
}

export interface FolderState {
  folders: Folder[]
  activeId: string
  seeded: boolean
}

export type FolderMatchContext = {
  groupNames: readonly string[]
  groupMembers: Readonly<Record<string, readonly string[] | undefined>>
}

export const createDefaultFolderState = (): FolderState => ({
  folders: [],
  activeId: VIRTUAL_ALL,
  seeded: false,
})

export const createBuiltinFolders = (): Folder[] => [
  {
    id: BUILTIN_STRATEGY_ID,
    name: 'folder_builtin_strategy',
    order: 0,
    rules: [{ type: 'auto', value: 'hasGroup' }],
    manualIncludes: [],
  },
  {
    id: BUILTIN_NODES_ID,
    name: 'folder_builtin_nodes',
    order: 1,
    rules: [{ type: 'auto', value: 'nodeOnly' }],
    manualIncludes: [],
  },
]

export const isNodeOnlyGroup = (groupName: string, context: FolderMatchContext): boolean => {
  const members = context.groupMembers[groupName]
  if (!members || members.length === 0) return false
  const groupSet = new Set(context.groupNames)
  return !members.some((member) => groupSet.has(member))
}

export const matchFolderRule = (
  groupName: string,
  rule: FolderRule,
  context: FolderMatchContext,
): boolean => {
  if (rule.type === 'auto') {
    return rule.value === 'nodeOnly'
      ? isNodeOnlyGroup(groupName, context)
      : !isNodeOnlyGroup(groupName, context)
  }
  if (rule.type === 'regex' || rule.type === 'excludeRegex') {
    if (!rule.pattern) return false
    try {
      return new RegExp(rule.pattern).test(groupName)
    } catch {
      return false
    }
  }
  return false
}

export const matchFolderRules = (
  groupName: string,
  rules: readonly FolderRule[],
  context: FolderMatchContext,
): boolean => {
  const includes = rules.filter((rule) => rule.type === 'auto' || rule.type === 'regex')
  const excludes = rules.filter((rule) => rule.type === 'excludeRegex')
  if (!includes.some((rule) => matchFolderRule(groupName, rule, context))) return false
  return !excludes.some((rule) => matchFolderRule(groupName, rule, context))
}

export const folderMatchesGroup = (
  folder: Folder,
  groupName: string,
  context: FolderMatchContext,
): boolean => {
  if (folder.manualIncludes.includes(groupName)) return true
  return matchFolderRules(groupName, folder.rules, context)
}

export const buildFolderGroups = (
  groupNames: readonly string[],
  folders: readonly Folder[],
  groupMembers: Readonly<Record<string, readonly string[] | undefined>>,
): { byFolder: Record<string, string[]>; uncategorized: string[] } => {
  const context: FolderMatchContext = { groupNames, groupMembers }
  const byFolder: Record<string, string[]> = {}
  const uncategorized: string[] = []
  const sortedFolders = [...folders].sort((a, b) => a.order - b.order)

  for (const folder of sortedFolders) {
    byFolder[folder.id] = []
  }

  for (const groupName of groupNames) {
    let matched = false
    for (const folder of sortedFolders) {
      if (folderMatchesGroup(folder, groupName, context)) {
        byFolder[folder.id].push(groupName)
        matched = true
      }
    }
    if (!matched) {
      uncategorized.push(groupName)
    }
  }

  return { byFolder, uncategorized }
}

export type ProxyRenderItem =
  | { type: 'group'; key: string; name: string }
  | { type: 'nodeBlock'; key: string; names: string[] }

export const buildProxyRenderItems = (
  groups: readonly string[],
  isPolicyGroup: (name: string) => boolean,
): ProxyRenderItem[] => {
  return groups.map((name) => {
    if (isPolicyGroup(name)) {
      return {
        type: 'group',
        key: `group:${name}`,
        name,
      }
    }

    return {
      type: 'nodeBlock',
      key: `nodeBlock:${name}`,
      names: [name],
    }
  })
}
