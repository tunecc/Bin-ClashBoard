import { disconnectAllAPI, disconnectByIdAPI } from '@/api'
import { useCtrlsBar } from '@/composables/useCtrlsBar'
import {
  ROUTE_NAME,
  SEARCH_HISTORY_LIMIT,
  SETTINGS_MENU_KEY,
  SORT_DIRECTION,
  SORT_TYPE,
} from '@/constant'
import { useTooltip } from '@/helper/tooltip'
import {
  activeConnections,
  connectionFilter,
  connectionSortDirection,
  connectionSortType,
  isClosedConnection,
  isClosedOnlyView,
  isPaused,
  quickFilterEnabled,
  quickFilterRegex,
  renderConnections,
  searchHiddenColumns,
} from '@/store/connections'
import { connectionSearchHistory, useConnectionCard } from '@/store/settings'
import {
  ArrowDownCircleIcon,
  ArrowUpCircleIcon,
  FunnelIcon,
  LinkIcon,
  LinkSlashIcon,
  PauseIcon,
  PlayIcon,
  QuestionMarkCircleIcon,
  WrenchScrewdriverIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline'
import { defineComponent, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import DialogWrapper from '../common/DialogWrapper.vue'
import FloatingTextInput from '../common/FloatingTextInput.vue'
import ConnectionCardSettings from '../settings/ConnectionCardSettings.vue'
import TableSettings from '../settings/TableSettings.vue'
import ConnectionTabs from './ConnectionTabs.vue'
import SourceIPFilter from './SourceIPFilter.vue'

const handlerClickCloseAll = () => {
  const targets = renderConnections.value.filter((conn) => !isClosedConnection(conn))

  if (!targets.length) {
    return
  }

  if (targets.length === activeConnections.value.length) {
    disconnectAllAPI()
    return
  }

  targets.forEach((conn) => {
    disconnectByIdAPI(conn.id)
  })
}

export default defineComponent({
  name: 'ConnectionCtrl',
  components: {
    FloatingTextInput,
    ConnectionTabs,
    SourceIPFilter,
  },
  setup() {
    const { t } = useI18n()
    const router = useRouter()
    const settingsModel = ref(false)
    const { showTip, updateTip } = useTooltip()
    const { isLargeCtrlsBar } = useCtrlsBar(useConnectionCard.value ? 860 : 720)

    return () => {
      const sortForCards = (
        <div
          class={`flex items-center gap-1 text-sm ${isLargeCtrlsBar.value ? 'w-auto' : 'w-full'}`}
        >
          <span class="shrink-0">{t('sortBy')}</span>
          <div class={`join flex-1 ${isLargeCtrlsBar.value ? 'min-w-46' : ''}`}>
            <select
              class="join-item select select-sm flex-1"
              v-model={connectionSortType.value}
            >
              {(Object.values(SORT_TYPE) as string[]).map((opt) => (
                <option
                  key={opt}
                  value={opt}
                >
                  {t(opt) || opt}
                </option>
              ))}
            </select>
            <button
              class="btn join-item btn-sm"
              onClick={() => {
                connectionSortDirection.value =
                  connectionSortDirection.value === SORT_DIRECTION.ASC
                    ? SORT_DIRECTION.DESC
                    : SORT_DIRECTION.ASC
              }}
            >
              {connectionSortDirection.value === SORT_DIRECTION.ASC ? (
                <ArrowUpCircleIcon class="h-4 w-4" />
              ) : (
                <ArrowDownCircleIcon class="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      )

      const settingsModal = (
        <>
          <button
            class="btn btn-circle btn-sm"
            onClick={() => (settingsModel.value = true)}
          >
            <WrenchScrewdriverIcon class="h-4 w-4" />
          </button>
          <DialogWrapper
            v-model={settingsModel.value}
            title={t('connectionSettings')}
            boxClass="connection-settings-modal"
          >
            <div class="flex flex-col gap-3 text-sm">
              <div class="settings-grid">
                <div class="setting-item">
                  <div class="setting-item-label shrink-0!">{t('hideConnectionRegex')}</div>
                  <FloatingTextInput
                    class="w-32 max-w-64 flex-1"
                    v-model={quickFilterRegex.value}
                  />
                </div>
                <div class="setting-item">
                  <div class="setting-item-label flex items-center gap-2">
                    <span>{t('hideConnection')}</span>
                    <div
                      onMouseenter={(e) =>
                        showTip(e, t('hideConnectionTip'), {
                          appendTo: 'parent',
                        })
                      }
                    >
                      <QuestionMarkCircleIcon class="h-4 w-4" />
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    class="toggle"
                    v-model={quickFilterEnabled.value}
                  />
                </div>
                {useConnectionCard.value ? <ConnectionCardSettings /> : <TableSettings />}
              </div>
              <button
                class="btn btn-block"
                onClick={() => {
                  settingsModel.value = false
                  router.push({
                    name: ROUTE_NAME.settings,
                    query: { scrollTo: SETTINGS_MENU_KEY.connections },
                  })
                }}
              >
                {t('moreSettings')}
              </button>
            </div>
          </DialogWrapper>
        </>
      )

      const searchScopeLabel = () =>
        searchHiddenColumns.value ? t('searchHiddenColumns') : t('searchVisibleColumns')
      const searchInput = (
        <div class={['relative w-32 min-w-0 flex-1', isLargeCtrlsBar.value && 'max-w-80']}>
          <button
            class="btn btn-circle btn-ghost btn-xs absolute top-1/2 left-1 z-20 h-6 min-h-6 w-6 -translate-y-1/2 p-0"
            aria-label={searchScopeLabel()}
            aria-pressed={searchHiddenColumns.value}
            onClick={() => {
              searchHiddenColumns.value = !searchHiddenColumns.value
              updateTip(searchScopeLabel())
            }}
            onMouseenter={(e) => showTip(e, searchScopeLabel())}
          >
            <FunnelIcon
              class={`h-3.5 w-3.5 ${
                searchHiddenColumns.value ? 'text-primary fill-primary/40' : 'opacity-50'
              }`}
            />
          </button>
          <FloatingTextInput
            v-model={connectionFilter.value}
            placeholder={`${t('search')} | Regex`}
            clearable={true}
            menus={connectionSearchHistory.value}
            menusDeleteable={true}
            menuHistoryLimit={SEARCH_HISTORY_LIMIT}
            onUpdate:menus={(val) => (connectionSearchHistory.value = val)}
            class={['w-full pl-7', !isLargeCtrlsBar.value && 'join-item']}
          />
        </div>
      )

      const buttons = (
        <>
          <button
            class="btn btn-circle btn-sm"
            onClick={() => {
              quickFilterEnabled.value = !quickFilterEnabled.value
              updateTip(quickFilterEnabled.value ? t('showConnection') : t('hideConnection'))
            }}
            onMouseenter={(e) =>
              showTip(e, quickFilterEnabled.value ? t('showConnection') : t('hideConnection'), {
                appendTo: 'parent',
              })
            }
          >
            {quickFilterEnabled.value ? (
              <LinkSlashIcon class="h-4 w-4" />
            ) : (
              <LinkIcon class="h-4 w-4" />
            )}
          </button>
          <button
            class="btn btn-circle btn-sm"
            onClick={() => {
              isPaused.value = !isPaused.value
            }}
          >
            {isPaused.value ? <PlayIcon class="h-4 w-4" /> : <PauseIcon class="h-4 w-4" />}
          </button>
          <button
            class="btn btn-circle btn-sm"
            disabled={isClosedOnlyView.value}
            onClick={handlerClickCloseAll}
          >
            <XMarkIcon class="h-4 w-4" />
          </button>
        </>
      )

      const content = !isLargeCtrlsBar.value ? (
        <div class="flex flex-wrap items-center gap-2 p-2">
          <div class="flex w-full min-w-0 items-center justify-between gap-2">
            <div class="min-w-0 flex-1">
              <ConnectionTabs />
            </div>
            {!useConnectionCard.value && (
              <div class="flex shrink-0 items-center gap-1">
                {settingsModal}
                {buttons}
              </div>
            )}
          </div>
          {useConnectionCard.value && (
            <div class="flex w-full items-center gap-2">
              {sortForCards}
              {settingsModal}
              {buttons}
            </div>
          )}
          <div class="join w-full">
            <SourceIPFilter class="join-item w-40" />
            {searchInput}
          </div>
        </div>
      ) : (
        <div class="flex items-center gap-2 p-2">
          <ConnectionTabs />
          {useConnectionCard.value && sortForCards}
          <SourceIPFilter class="w-40" />
          <div class="flex flex-1">{searchInput}</div>
          {settingsModal}
          {buttons}
        </div>
      )

      return <div class="ctrls-bar">{content}</div>
    }
  },
})
