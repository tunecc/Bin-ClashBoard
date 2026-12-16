# 目标

纠正上一轮基于 Safari 旧页面缓存误判所做的过度修正：恢复 Fork 后端快照合并为“远端后端列表权威、本地有效 active 优先”，撤销 `/api/storage` 新增的 `Cache-Control: no-store`，同时保留立即同步、首后端不可用探测初始化修复及其它既有修复。

保留立即同步时补充 keepalive 大小保护：受管存储快照较小时继续使用 `keepalive: true`，超过安全阈值时改用普通请求，避免浏览器 keepalive 请求体限制导致大快照同步失败。

# 范围

## 目录结构

### 修改

- `src/helper/storageSnapshot.ts`：移除“本地后端列表直接覆盖远端列表”分支，恢复合并规则：
  - 远端后端列表非空时以远端列表为准；本地 `setup/active-uuid` 在远端列表中有效时优先保留，否则使用远端有效 active，否则回退远端列表第一个；
  - 远端列表为空且本地列表有效时使用本地列表，优先本地有效 active，其次远端有效 active，最后列表第一个；
  - 远端列表和本地列表都为空或无效时移除 active。
- `src/helper/persistentStorage.ts`：保留 `setup/api-list` 与 `setup/active-uuid` 的立即同步；为立即同步增加 keepalive 大小保护：请求体小于等于约 60KB 时继续 `keepalive: true`，超过时以 `keepalive: false` 发送，请求仍正常完成。
- `server/index.mjs`：移除 `GET /api/storage` 新增的 `Cache-Control: no-store` 响应头；其它接口既有缓存头不动。
- `server/test/storage-snapshot.test.mjs`：将上一轮 3 个“本地列表覆盖远端列表”的测试改为远端列表权威预期，补充 validate 远端列表非空时本地列表不覆盖远端、本地有效 active 在远端列表中仍优先、远端列表为空时使用本地列表等回归用例。
- `src/api/index.ts`：保留 `probeBackend` 定义前移（消除暂时性死区）；顺手将留在旧位置的连通性探测注释移到 `probeBackend` 附近，不改变探测行为。
- `docs/comet/specs/backend-persistence/spec.md`（通过本 change 的 `specs/backend-persistence/delta.yaml` 生成）：更新 `local-backend-selection-authority` 与 `verification-checks`，删除本地列表权威和 `Cache-Control: no-store` 要求，写入远端列表权威、本地有效 active 优先、立即同步及 keepalive 大小保护。

### 明确不建

- 不回退第一轮已完成的代理布局、移动端 PanelReveal 动画、桌面虚拟化网格改动。
- 不移除立即同步逻辑。
- 不移除 `probeBackend` 初始化顺序修复与 `BackendConnectionError` 可切换入口。
- 不回退后端记忆边界修复：401 不清空 active、打开新增后端不清空 active、删除当前后端回退第一个、`useStorage` 不写默认空值。
- 不修改已归档的 `docs/comet/archive/` 历史记录。
- 不改变 `/api/storage` 接口协议、SQLite 存储格式或新增版本号/冲突合并机制。

# 关键决定

- 服务端快照中的 `setup/api-list` 是后端列表的共享权威来源：远端列表非空时，本地旧列表不得覆盖远端列表，避免多浏览器/旧缓存把已删除后端复活或覆盖新列表。
- 本地 `setup/active-uuid` 只在远端列表中有效时优先保留；这解决服务端 active 滞后时刷新回退到第一个后端的问题，同时不牺牲列表一致性。
- 立即同步保留，主要用于缩短新增/删除/编辑后端列表后立即刷新的同步窗口；只切换 active 时本地优先合并也能在刷新后保住选择。
- `/api/storage` 的 `no-store` 是针对 Safari 旧页面缓存误判加的，`/api/storage` 本身不是问题来源，因此撤销。
- keepalive 只用于安全大小内的快照请求，避免受管存储（如较长自定义 CSS 或多个后端配置）超过浏览器 keepalive 请求体限制后每次同步都失败。

# 非目标

- 不实现跨浏览器/跨设备强一致冲突合并或版本控制。
- 不处理与后端选择持久化无关的代理布局、动画、连接、设置页面逻辑。
- 不修改原版 zashboard 目录或向上游同步。
- 不修改已归档 change 的 brief、verification 与历史快照。

# 验收示例

- A1：两个后端中第一个不可用、第二个可用时，用户切换到第二个后端后立即刷新或关闭重开，当前后端、下拉框与数据请求保持第二个后端，不回到第一个不可用后端。
- A2：远端列表包含两个后端且远端 active 为第一个，本地 `setup/active-uuid` 为第二个且第二个在远端列表中有效时启动，结果保留远端列表并使用本地第二个后端，同时把 active 回写服务端快照。
- A3：本地保存的列表与远端列表不同（例如本地旧列表或缺少远端新后端）、或本地 active 在远端列表中不存在时启动，以远端列表为准，本地旧列表不会覆盖远端列表；远端 active 无效时回退远端列表第一个；远端列表为空时使用本地有效列表与选择。
- A4：切换当前后端或修改后端列表后无需等待 400ms 防抖即可同步 `/api/storage`；`GET /api/storage` 不再由本 change 添加 `Cache-Control: no-store`；请求体小于约 60KB 时使用 `keepalive: true`，超过时使用普通请求且仍能同步成功。
- A5：首后端不可用时连接探测正常执行，控制台无 `Cannot access ... before initialization` 异常，页面显示 `BackendConnectionError` 提示层并可从错误层切换到可用后端，切换后刷新仍保持可用后端。
- A6：后端快照合并、立即同步保护相关测试与既有测试在 `node --test` 下通过；TypeScript 类型检查、构建与隔离环境浏览器验证通过。
