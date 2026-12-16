# 目标

修复 Fork 面板“配置了两个后端、当前切到可用后端后，刷新页面又回到第一个不可用后端”的问题，并对齐原版 zashboard 对当前后端选择的本地记忆语义；同时修复首后端不可用时连接探测初始化失败导致错误提示/切换入口不可用的问题。

## 已确认调查结论

- 原版 zashboard 不使用服务端存储快照：`setup/api-list` 与 `setup/active-uuid` 直接读写浏览器 localStorage，刷新后始终信任本地已选择的后端。
- Fork 增加了 `/api/storage` 服务端快照同步。此前实现把服务端 `setup/api-list` 当作权威列表：一旦服务端快照滞后（缺少本地新选/新增的后端）或与本地不一致，本地有效的 `setup/active-uuid` 会被判为无效并回退到列表第一个后端。
- Fork 的 `setup/active-uuid` / `setup/api-list` 变更采用 400ms 延迟同步，`/api/storage` 响应也没有 `no-store` 缓存控制；刷新过快或浏览器缓存可能读到旧快照。
- Fork 的 `src/api/index.ts` 在模块顶部 `watch(activeBackend, ..., { immediate: true })` 立即调用 `probeActiveBackend()`，但其内部引用的 `const probeBackend` 定义在文件后部，存在暂时性死区，构建后触发 `ReferenceError: Cannot access ... before initialization`，导致探测失败且连接错误提示层无法出现，用户看不到“切换到其他后端”的入口。

# 范围

## 目录结构

### 修改
- `src/helper/storageSnapshot.ts`：调整快照合并规则——本地后端列表存在且本地 `active-uuid` 在本地列表中有效时，完整保留本地 `setup/api-list` 与 `setup/active-uuid` 并覆盖服务端旧值；仅当本地无有效列表/选择时才使用服务端有效值，再回退列表第一个。
- `src/helper/persistentStorage.ts`：后端列表或当前后端变更时立即同步服务端快照（避免 400ms 延迟窗口），保持初始化合并与写回逻辑。
- `src/api/index.ts`：修正 `probeBackend` 与 `probeActiveBackend` / 立即 `watch` 的初始化顺序，消除暂时性死区错误，使不可用后端能进入 failed 状态并展示 `BackendConnectionError`。
- `server/index.mjs`：为 `GET /api/storage` 增加 `Cache-Control: no-store`，避免浏览器缓存旧后端快照。
- `server/test/storage-snapshot.test.mjs`：补充本地列表优先、服务端列表滞后/缺失所选后端、本地缺失回退服务端、两边都无效回退第一个等回归用例。

### 新建
- 无新增生产文件；如需要可新增测试辅助函数。

### 明确不建
- 不重构原版全部 `useStorage` 包装器或调整无关设置项默认值逻辑。
- 不改变后端增删改、排序与 401 跳转编辑等已确认语义。
- 不引入新的服务端接口或存储格式。

# 关键决定

- 后端列表与当前后端选择以“本地有效选择优先”为原则，与用户此前确认的“本地有效 active 优先”一致，并扩展到本地 `setup/api-list`：本地有有效列表且 active 指向其中任一项时，本地列表与选择一起保留，不能被滞后的服务端列表覆盖。
- 本地无有效选择时，才使用服务端快照中有效的 `setup/api-list` 与 `active-uuid`；两边都无效才回退本地/服务端列表的第一个后端。
- 保留服务端快照用于跨浏览器/清空本地后的记忆；服务端写入只作为同步副本，不反向覆盖本地有效选择。
- 首后端不可用时必须能正常显示连接错误层并可切换其他后端；这依赖 `probeActiveBackend` 正常执行。

# 非目标

- 不处理与后端记忆无关的代理布局、动画和虚拟化。
- 不改动后端连接密码、SSH 规则源等配置字段结构。
- 不改变原版 zashboard 目录或向上游同步。

# 验收示例

- A1：两个后端中第一个不可用、第二个可用时，在侧边栏/设置或错误提示层切换到第二个后端后立即刷新页面（含快速刷新、关闭后重新打开），下拉框、当前会话与数据请求仍指向第二个后端，不会回到第一个不可用后端。
- A2：本地已保存有效后端列表与 `setup/active-uuid`（如选中第二个后端），服务端快照仍为旧值（active 为第一个或 `setup/api-list` 缺少第二个后端）时启动，应用保留本地列表与第二个后端选择，并把本地有效列表和选择同步回服务端快照。
- A3：本地没有有效后端列表/选择（或 active 指向已删除后端）时启动，继续使用服务端快照中的有效 `active-uuid`；服务端也无效时回退到后端列表第一个后端。
- A4：切换当前后端后无需等待防抖即可在服务端 `/api/storage` 看到更新后的 `setup/active-uuid`，且 `GET /api/storage` 响应带 `Cache-Control: no-store`，刷新不会读到浏览器缓存的旧快照。
- A5：当前后端不可用时，连接探测正常执行并显示 `BackendConnectionError` 提示层（包含切换到其他后端/自动切换可用后端入口），控制台无 `Cannot access ... before initialization` 异常；通过该入口切换到可用后端后刷新仍保持可用后端。
- A6：后端快照合并新增回归用例与原有用例全部在 `node --test` 下通过；`vue-tsc` 类型检查与 Vite 构建通过；隔离环境浏览器验证经 CDP 通过。
