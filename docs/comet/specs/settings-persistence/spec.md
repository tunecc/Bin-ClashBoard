# 设置与页面状态持久化

## Requirement: local-first-settings-merge

客户端启动时从 localStorage 读取本地受管快照（`config/`、`setup/`），从 `/api/storage` 读取远端受管快照，并读取本机上次成功同步基线 `base`，按以下规则合并：

- 对 `config/*` 键：若本地值相对 `base` 发生变化，保留本地值；否则若远端值相对 `base` 发生变化，采用远端值；若仅一侧存在该键，则采用存在侧的值；若双方都相对 `base` 变化且不一致，本地值优先。
- 首次没有 `base` 时：本地存在的 `config/*` 键优先保留，本地缺失的键从远端补齐。
- 对 `setup/*` 键：继续遵循后端子持久化规则（远端后端列表非空时权威、本地有效 `setup/active-uuid` 优先、远端列表为空时回退本地有效列表）。
- 单侧存在（本地有远端无，或远端有本地无）的 `config/*` 键保留存在侧的值，不得因远端缺失而删除本地键。
- 合并结果写回 localStorage；只有构建该结果时才清理无效的旧受管键（旧认证键、无效 active-uuid）。远端与本机仅存在受管键差异时不保留服务器自有键到 localStorage。
- 合并后的快照与远端不一致时写回 `/api/storage`；保存成功后更新本地 `base` 为已保存快照，保存失败不更新 `base`。

### Scenario: 本地修改优先于远端旧值

- 给定本地 `config/provider-proxy-category-feature-enabled` 为 `false`、`base` 为 `true`，远端仍为 `true`；
- 当启动应用；
- 则本地保持 `false`，且合并快照回写远端为 `false`。
验收：A2、A4

### Scenario: 本地未修改时采用远端更新

- 给定本地与 `base` 的 `config/default-theme` 相同，远端已更新为新的值；
- 当启动应用；
- 则采用远端新值并更新本地 `base`。
验收：A5

### Scenario: 双方冲突时本地优先

- 给定本地与远端都相对 `base` 修改了同一 `config/*` 键且值不同；
- 当启动应用；
- 则保留本地值并回写远端。
验收：A5

### Scenario: 首次升级无基线时保留本地设置

- 给定本地已有 `config/connection-sort-key` 为 `download`，不存在同步基线，远端已有旧值 `default` 以及本地缺失的其他键；
- 当启动应用；
- 则保留本地 `download`，补齐本地缺失的远端键，并回写合并结果。
验收：A1、A4、A5

## Requirement: reliable-setting-write-sync

- 统一 `useStorage` 包装层在受管键值变化时通知持久化层调度同步，不依赖覆盖 `localStorage.setItem` 才能生效；原有的本地存储写入监听可作为兼容兜底，但补丁安装失败或赋值抛错不影响本地持久化与后续同步。统一包装默认使用 `writeDefaults: false`，首次访问页面不批量写入默认值。
- 同步机制在应用启动时即安装，与 `/api/storage` 拉取结果解耦；启动时 `/api/storage` 拉取失败、401 未登录或补丁不可用都不得清空或回退本地快照，仍需启用写入通知；服务恢复/登录后的写入与下次启动的三方合并能保留本地修改并补同步。
- 同一客户端对 `/api/storage` 的保存请求串行执行（同一时间最多一个在途请求）；在途期间产生的新修改合并为最新快照，在当前请求完成后发送；旧请求不得晚到覆盖较新快照。保存失败时保留待同步状态并保持基线不变，在页面恢复可见、网络恢复或后续写入时自动重试补同步到最新快照。
- 页面卸载、隐藏或离开时（`beforeunload`、`pagehide`、`visibilitychange`）将待同步快照写出；继续遵守约 60KB 的 keepalive 阈值和 `setup/api-list`、`setup/active-uuid` 的立即同步语义。
- 常见设置键（连接表格排序 `config/table-sorting`、设备/卡片排序 `config/connection-sort-key`/`config/connection-sort-asc`、`config/provider-proxy-category-feature-enabled`、`config/independent-latency-test` 及所有其他 `config/*`）在本地修改后刷新均保持。

### Scenario: 刷新保持开关和排序

- 给定用户关闭「按通配符分类」与「独立延迟测试」并把连接页排序设为下载速度优先；
- 当等待同步或立即刷新页面（包括远端仍保存旧值、PUT 失败或离线场景）；
- 则刷新后三项状态均保持，不被远端旧值覆盖。
验收：A1、A2、A3、A4、A6

### Scenario: 服务恢复后补同步

- 给定 `/api/storage` 暂时不可用期间用户修改了设置；
- 当页面仍可使用且服务恢复后；
- 则本地设置刷新后保留，且恢复后的同步将合并后的快照写回远端。
验收：A6

### Scenario: 连续保存不乱序覆盖且失败可重试

- 给定同一客户端在短时间内连续修改多个设置，或在前一个保存请求尚未返回时又产生新修改；
- 当保存请求按顺序完成或中途失败后页面恢复可见/网络恢复；
- 则服务端最终保存的是最新快照，旧快照不会覆盖新值；失败期间本地设置保留，恢复后自动补同步。
验收：A10

### Scenario: 拉取失败或补丁不可用时仍同步

- 给定应用启动时 `/api/storage` 拉取失败或 `localStorage.setItem` 补丁无法安装，或用户首次访问后进入各页面；
- 当用户修改设置并在之后刷新/登录/服务恢复；
- 则本地修改仍持久化并触发同步，不被默认值或远端旧值回退。
验收：A11

## Requirement: import-settings-baseline

- 通过文件、URL 或自动导入设置时，规范化并且仅应用受管前缀 `config/`、`setup/` 的键，忽略非受管键。
- 导入保存到服务端成功后，将本地同步基线更新为已保存快照；若保存失败，基线不推进，下次启动按本地优先合并仍保留本地导入值，不被远端旧快照覆盖。

### Scenario: 导入设置保存失败仍保留本地值

- 给定用户导入一份设置后 `/api/storage` 保存失败；
- 当刷新或重启应用；
- 则本地仍保留导入值并优先于远端旧值，后续同步成功时写回。
验收：A12

## Requirement: server-managed-storage-scope

- `PUT /api/storage` 仅替换客户端受管前缀 `config/`、`setup/` 中的键；请求 entries 中的非受管键被忽略；非受管服务器自有行（包括 `rule-provider-cache/source-metadata` 和背景图存储键）不得被删除或覆盖。
- 客户端应用远端快照时只处理受管前缀键，不将服务器自有键写入 localStorage。
- `GET /api/storage` 保持兼容读取，不因本能力破坏既有调用。

### Scenario: 保存设置不误删服务器数据

- 给定服务端数据库存在 `rule-provider-cache/source-metadata` 与背景图行；
- 当客户端 `PUT /api/storage` 提交只包含 `config/`、`setup/` 键的快照（或夹带非受管键）；
- 则受管键按快照替换，服务器自有行保持原值，非受管键不会新增覆盖。
验收：A7

## Requirement: backend-selection-regression

- 既有 `docs/comet/specs/backend-persistence/spec.md` 定义的远端后端列表权威、本地有效 active 优先、远端为空回退本地列表、立即同步、keepalive 阈值与 401 不清空选择行为在本变更后继续成立；相关单元测试保持通过并适配新的三方合并流程。

### Scenario: 后端选择既有行为保持

- 给定现有 `storage-snapshot.test.mjs` 中的后端选择场景；
- 当运行服务端单元测试；
- 则全部既有断言通过。
验收：A8

## Requirement: domain-table-sort-persistence

- 代理域名分组视图的列排序状态（`sortKey`、`sortDirection`）持久化到 localStorage `config/` 键，刷新后恢复；切换自定义分组时既有排序重置规则继续生效。

### Scenario: 代理域名表格排序刷新保持

- 给定用户在代理域名分组视图点击列头设置排序；
- 当刷新页面；
- 则排序键与升降序与刷新前一致；切换到自定义分组时仍按既有规则重置。
验收：A9

## 非目标

- 搜索框文本、弹窗开关、临时展开/分页状态、`sessionStorage` 对话框状态不持久化。
- 不实现与内核 `/storage/zashboard` 的设置同步功能。
