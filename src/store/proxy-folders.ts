import { useStorage } from '@/composables/useStorage'
import {
  BUILTIN_NODES_ID,
  BUILTIN_STRATEGY_ID,
  VIRTUAL_ALL,
  VIRTUAL_UNCAT,
  createBuiltinFolders,
  createDefaultFolderState,
  type Folder,
  type FolderState,
} from '@/helper/proxyFolders'
import { v4 as uuid } from 'uuid'
import { computed, watch } from 'vue'

export const folderState = useStorage<FolderState>(
  'config/proxy-folders',
  createDefaultFolderState(),
  localStorage,
  {
    mergeDefaults: true,
  },
)

const seedDefaultFolders = () => {
  if (folderState.value.seeded) return
  folderState.value.folders = createBuiltinFolders()
  folderState.value.seeded = true
}

seedDefaultFolders()

export const folders = computed({
  get: () => folderState.value.folders,
  set: (value) => {
    folderState.value.folders = value
  },
})

export const activeFolderId = computed({
  get: () => folderState.value.activeId,
  set: (value) => {
    folderState.value.activeId = value
  },
})

const isVirtualFolderId = (id: string) => id === VIRTUAL_ALL || id === VIRTUAL_UNCAT

watch(
  folders,
  (list) => {
    const id = folderState.value.activeId
    if (isVirtualFolderId(id)) return
    if (!list.some((folder) => folder.id === id)) {
      folderState.value.activeId = VIRTUAL_ALL
    }
  },
  { immediate: true },
)

export const createFolder = (name: string): Folder => {
  const folder: Folder = {
    id: uuid(),
    name,
    order: folderState.value.folders.length,
    rules: [],
    manualIncludes: [],
  }
  folderState.value.folders.push(folder)
  return folder
}

export const removeFolder = (id: string) => {
  folderState.value.folders = folderState.value.folders.filter((folder) => folder.id !== id)
  if (folderState.value.activeId === id) {
    folderState.value.activeId = VIRTUAL_ALL
  }
}

export const updateFolder = (id: string, patch: Partial<Omit<Folder, 'id'>>) => {
  const folder = folderState.value.folders.find((item) => item.id === id)
  if (!folder) return
  Object.assign(folder, patch)
}

export const reorderFolders = (ids: string[]) => {
  const map = new Map(folderState.value.folders.map((folder) => [folder.id, folder]))
  const next: Folder[] = []
  ids.forEach((id, index) => {
    const folder = map.get(id)
    if (folder) {
      folder.order = index
      next.push(folder)
      map.delete(id)
    }
  })
  for (const folder of map.values()) {
    folder.order = next.length
    next.push(folder)
  }
  folderState.value.folders = next
}

export const addGroupToFolder = (groupName: string, folderId: string) => {
  const folder = folderState.value.folders.find((item) => item.id === folderId)
  if (!folder) return
  if (!folder.manualIncludes.includes(groupName)) {
    folder.manualIncludes.push(groupName)
  }
}

export const removeManualInclude = (groupName: string, folderId: string) => {
  const folder = folderState.value.folders.find((item) => item.id === folderId)
  if (!folder) return
  folder.manualIncludes = folder.manualIncludes.filter((name) => name !== groupName)
}

export const folderManagerOpen = useStorage('cache/folder-manager-open', false, sessionStorage)

export { BUILTIN_NODES_ID, BUILTIN_STRATEGY_ID, VIRTUAL_ALL, VIRTUAL_UNCAT }
