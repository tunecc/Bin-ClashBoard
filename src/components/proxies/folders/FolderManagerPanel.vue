<template>
  <aside
    v-if="!isMiddleScreen"
    class="bg-base-100 m-3 flex flex-col overflow-hidden rounded-xl"
    :class="folderManagerOpen ? 'w-80' : 'w-0'"
  >
    <FolderManagerContent v-if="folderManagerOpen" />
  </aside>

  <DialogWrapper
    v-else
    v-model="folderManagerOpen"
    :title="$t('folder_manage')"
    no-padding
    box-class="!max-w-full"
  >
    <FolderManagerContent />
  </DialogWrapper>
</template>

<script setup lang="ts">
import DialogWrapper from '@/components/common/DialogWrapper.vue'
import { isMiddleScreen } from '@/helper/utils'
import { folderManagerOpen } from '@/store/proxy-folders'
import FolderManagerContent from './FolderManagerContent.vue'
</script>
