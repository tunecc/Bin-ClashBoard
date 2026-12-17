# 目标

修复刷新页面后用户设置与界面状态被重置的问题，并对照官方 zashboard（`/Users/tune/Develop/zashboard/zashboard` 只读参考）梳理持久化差异：

- 连接页表格排序状态（如调整为下载速度优先）刷新后保持。
- 「按通配符分类」关闭后刷新保持关闭。
- 「独立延迟测试」关闭后刷新保持关闭。
- 不再因为服务端旧快照回写导致 `config/`、`setup/` 下的其他设置被静默回退；排查并一并修复其他确实会丢失的用户可见持久化状态。
- 保留既有「后端选择持久化」行为（远端后端列表权威、本地有效 active 优先、立即同步与 keepalive 保护）。

## 调查结论（对照官方）

1. 上述三项设置在 Fork 中**已经通过 `useStorage` 写入 localStorage**（`config/table-sorting`、`config/connection-sort-key`/`config/connection-sort-asc`、`config/provider-proxy-category-feature-enabled`、`config/independent-latency-test`）；官方同样用 `useStorage` 持久化连接表排序、连接排序方向、独立延迟测试等，并以 localStorage 为最终依据。
2. 丢失根因在 Fork 自有的 `/api/storage` 同步层，而非这三项设置本身：
   - `initializePersistentStorage()` 每次启动都无条件用远端快照整体替换本地 `config/`+`setup/` 快照（remote-wins）。只要本地修改尚未成功 PUT（PUT 失败/401/网络抖动、卸载前防抖未完成、多设备或旧标签页提交旧快照），下次刷新就会把本地改动整体抹掉并恢复远端旧值；用户看到的就是这些开关/排序「刷新后又回来」。
   - 写入同步依赖在运行时改写 `localStorage.setItem` 打补丁并 400ms 防抖；在补丁不生效或被绕过的环境（部分 WebView/Safari/脚本直写）本地修改永远不会同步到服务端，却仍会被下次启动的 remote-wins 覆盖。
   - 服务端 `replaceSnapshot()` 使用 `DELETE FROM app_storage WHERE key != '__background_image__'` 后整体插入客户端快照，会误删服务器自有行（如 `rule-provider-cache/source-metadata`），并允许任一旧客户端快照覆盖全部受管键。
   - 官方做法是本地优先、从不静默用远端快照覆盖本地；其核心设置同步（`syncSettingsFromCore`）带哈希去重与用户确认，未确认不会覆盖本地设置。
3. 其他排查结论：
   - `ProxyDomainGroupView` 的表格列排序 `sortKey`/`sortDirection` 是普通 `ref`，刷新后丢失（属于应持久化的表格状态）。
   - 连接页设备视图筛选、搜索框文本、弹窗/设置面板开关、分页展开态、`sessionStorage` 对话框状态等与官方一致，属于刻意不持久化的临时 UI 状态。
   - 其余 `config/` 设置（主题、语言、侧栏、代理页排序/折叠/通配符映射、连接表格列宽/分组/固定、独立延迟测试等）都已有 `useStorage` 定义，统一受本次同步层修复保护。
4. 进一步排查发现的同源缺陷（本次一并修复）：
   - **同步写入可乱序**：普通 400ms 防抖保存与立即保存未串行化，前一个 PUT 晚到会覆盖后一个较新快照，刷新后看到旧值。
   - **同步机制可能根本没装上**：`installStoragePatch()` 只在 `/api/storage` 拉取成功后的 `try` 块末尾执行；启动拉取失败、401、或某些 WebView/Safari 中给 `localStorage.setItem` 赋值失败/无效时，本次会话的修改永远不会同步，下次启动却被旧远端快照覆盖。
   - **默认值回写污染**：Fork 的 `useStorage` 使用默认 `writeDefaults: true`，首次进入页面会批量写入默认值并触发同步（官方包装为 `writeDefaults: false`），可能在同步未完成时把默认设置写回服务端。
   - **服务端误删自有数据 + 客户端存储被污染**：服务端 `PUT /api/storage` 清空除背景图外的 `app_storage` 全表，每次同步都会删掉 `rule-provider-cache/source-metadata` 等服务器自有行；客户端 `replaceLocalSnapshot` 还会把远端返回的非受管键（含该元数据）原样写入 localStorage。
   - **卸载/失败后的补同步不可靠**：`beforeunload` 只在存在防抖定时器时保存；有在途请求或保存失败后没有可靠重试，离线/网络抖动时可能长时间停留在“仅本地”状态，直到下一次恰巧有写入才补同步。

# 范围

## 持久化架构调整

- 启动合并改为三方合并（本地快照 + 远端快照 + 上次成功同步基线 `base`）：
  - `config/*` 键：本地相对 `base` 有改动则保留本地；本地未改而远端相对 `base` 有改动则采用远端；仅一侧存在的键补齐；双方都改时本地优先，保证不丢本地设置。
  - 首次升级无 `base` 时：本地已有的 `config/*` 键优先保留，本地缺失的键从远端补齐；随后回写合并结果。
  - `setup/*`（`setup/api-list`、`setup/active-uuid`）继续遵循现有 `backend-persistence` 规则：远端列表权威、本地有效 active 优先、远端为空回退本地有效列表。
- 同步写入不再只依赖 `localStorage.setItem` 打补丁：新增与官方风格一致的 `useStorage` 包装层（`writeDefaults: false`），对受管键的写入直接通知持久化层调度同步；保留必要的 localStorage 补丁作为兼容兜底，但同步/合并正确性不依赖补丁成功。
- 启动时即使 `/api/storage` 拉取失败，也安装同步机制并保持本地快照为权威，不回退远端；成功保存后才更新本地 `base`，失败时下次启动仍以本地已修改值胜出。
- 卸载/隐藏时可靠刷新待同步快照（`beforeunload`、`pagehide`、`visibilitychange`），继续遵守 keepalive 60KB 阈值与立即同步键保护。
- 同步写入改为单队列串行：同一时间最多一个 PUT 在途，在途期间的新修改合并为最新快照待前一个完成后发送；保存失败保留待同步状态并安排重试（`online`/恢复可见/定时重试），确保不会由旧请求晚到覆盖新设置。
- 同步机制安装与 `/api/storage` 拉取解耦：无论拉取/认证/补丁赋值是否成功都启用统一写入通知；补丁赋值失败不影响本地持久化与同步。统一包装默认 `writeDefaults: false`，避免首次访问批量写默认值。
- 服务端 `PUT /api/storage` 只整体替换客户端受管前缀 `config/`、`setup/` 的键（校验并忽略非受管键），保留服务器自有行（如 `rule-provider-cache/source-metadata`、背景图键）；客户端只把受管键应用到 localStorage。
- 导入设置（文件/URL/自动导入）继续只应用受管键，成功保存后更新同步基线；保存失败时下次启动仍以本地导入值为准，不回退远端旧值。

## 其他页面状态

- `ProxyDomainGroupView` 表格列排序状态（`sortKey`、`sortDirection`）改为持久化（`config/` 键），刷新后保持；切换分组时的既有排序重置规则保留。

## 目录结构

### 修改

- `src/helper/storageSnapshot.ts`：新增三方合并、基线快照读写辅助及受管键过滤的纯函数，供启动合并、服务端范围约束测试复用。
- `src/helper/persistentStorage.ts`：改为三方合并启动流程、成功保存后更新 base、失败时本地优先、可靠卸载刷新、导出同步通知入口；不再依赖 setItem 补丁才能同步。
- `src/composables/useStorage.ts`（新建）：统一 `useStorage` 包装，使用 `writeDefaults: false` 并在受管键变化时通知持久化层。
- `src/store/*.ts`、`src/components/connections/ConnectionTable.vue`、`src/components/overview/ConnectionHistory.vue`、`src/components/proxies/ProxyPenetrationSection.vue`、`src/views/SettingsPage.vue`、`src/helper/autoImportSettings.ts` 等原先直接从 `@vueuse/core` 引入 `useStorage` 的位置：改用统一包装。
- `server/index.mjs`：`PUT /api/storage` 限定为只替换受管 `config/`、`setup/` 键并保留服务器自有行；`GET /api/storage` 行为保持兼容。
- `src/components/proxies/ProxyDomainGroupView.vue`：持久化表格列排序状态。
- `server/test/storage-snapshot.test.mjs`：补充三方合并、本地优先、远端更新采用、失败后本地保留、首次无基线策略、服务端受管范围约束等回归测试；保留并适配既有后端选择测试。

### 新建

- `src/composables/useStorage.ts`：受管存储写入通知包装层。
- `docs/comet/changes/settings-persistence-fix/specs/settings-persistence/spec.md`：本次完整目标规格。

### 明确不建

- 不为搜索框文本、弹窗开关、临时展开/分页状态、`sessionStorage` 对话框状态增加跨刷新持久化（与官方一致）。
- 不改动官方参考仓库 `/Users/tune/Develop/zashboard/zashboard`。
- 不引入新的第三方依赖或额外存储后端。

# 关键决定

1. **本地优先的三方合并**：解决刷新丢失的关键；远端只提供本地未改动的更新与本地缺失键，绝不静默把本地已有修改覆盖为旧值。
2. **成功保存后才推进 base**：PUT 失败或离线期间 base 保持上次同步状态，确保下次启动仍能识别本地修改并优先保留。
3. **UI 写入直连同步**：统一 `useStorage` 包装通知同步，不把正确性建立在可被环境阻止的 `localStorage.setItem` monkey patch 上。
4. **服务端受管前缀替换**：避免客户端快照误删服务器数据（规则缓存元数据等），并杜绝非受管键注入。
5. **保留后端选择语义**：`backend-persistence` 的远端列表权威等既有行为不变，仅把其他 `config/*` 改为本地优先。
6. **表格排序与官方对齐持久化**：连接页两类排序继续使用既有 `config/` 键；补上 `ProxyDomainGroupView` 列排序的持久化。
7. **串行同步队列与失败重试**：杜绝同一客户端在途 PUT 乱序覆盖；失败不推进基线并在恢复时补同步。
8. **同步安装不依赖远端拉取与 monkey patch**：拉取失败、认证未完成或补丁拦截不可用/抛错时仍能本地保存并在之后同步；包装层默认不写默认值。

# 非目标

- 不实现官方「从内核下载/上传设置（/storage/zashboard）」功能；仅借鉴其本地优先、不静默覆盖的原则。
- 不改变搜索框、弹窗、提示、暂停状态等临时交互状态的生命周期。
- 不重构代理页、连接工作台或设置页的既有布局与视觉。
- 不修改后端连接探测、规则查询、延迟历史分桶等无关逻辑。

# 验收示例

- A1：连接页表格排序偏好（经典表格点击列头排序，例如下载速度降序；以及按设备卡片视图的排序键与升降序）在刷新页面后保持，不恢复默认排序。
- A2：「按通配符分类」关闭后刷新或重新打开面板仍保持关闭；重新开启后刷新仍保持开启。
- A3：「独立延迟测试」关闭后刷新或重新打开面板仍保持关闭；重新开启后刷新仍保持开启。
- A4：本地已修改但尚未同步、或服务端仍是旧快照值时，刷新页面不会用远端旧值覆盖本地 `config/`/`setup/` 设置；本地修改保留并在同步恢复后写入服务端。
- A5：启动合并按三方语义处理：本地未修改的键采用远端更新，本地已修改的键保留本地修改，缺失键从对端补齐；双方冲突时本地优先，不互相清空设置。
- A6：`/api/storage` 不可用或保存失败时，设置仍保存在本机且刷新后保留；服务恢复后能自动补同步，不出现回退。
- A7：服务端 `PUT /api/storage` 只替换受管前缀 `config/`、`setup/` 的键并保留服务器自有行（如 `rule-provider-cache/source-metadata`、背景图键）；客户端忽略非受管键，不将其写入 localStorage。
- A8：既有后端选择持久化行为不回退：远端列表权威、本地有效 active 优先、远端为空回退本地有效列表、立即同步与 keepalive 大小保护均保持通过。
- A9：代理域名分组表格的列排序状态在刷新后保持，且分组切换时的既有排序重置规则不变。
- A10：同一客户端连续触发保存（含防抖保存、立即保存、卸载刷新）时 PUT 串行执行，较旧快照不会晚到覆盖较新快照；保存失败后保持待同步状态，在页面恢复可见/网络恢复或后续写入时自动补同步到最新快照。
- A11：即使启动时 `/api/storage` 拉取失败、未登录或 `localStorage` 补丁无法安装，本地设置写入仍保存在本机并触发同步；登录/服务恢复后不会丢失本地修改；首次访问不会因 `writeDefaults` 把默认设置批量覆盖已有同步设置。
- A12：通过文件、URL 或自动导入应用设置时仅应用受管键并在保存成功后更新同步基线；若保存失败，下次启动仍保留本地导入值，不被远端旧快照覆盖。
