# 目标

修复后端配置中「规则源 SSH」保存后服务端未落库、规则页仍提示未配置 SSH 的问题，确保填写并检测通过的 SSH 端口、OpenClash/Nikki 插件、SSH 账号和密码在保存后立即写入服务端持久化存储，重开弹窗、刷新页面和规则源同步都能读到同一份配置；同时避免服务端把 SSH 检测失败误报成“未配置 SSH”。

# 范围

## 目录结构

### 修改

- `server/index.mjs`
  - 扩展 `PUT /api/openwrt-rule-source/config`，支持通过 `backendUuid` 指定要更新的后端（缺省仍为当前 active 后端），按后端 UUID 将 `ruleSourcePlugin`、`ruleSourceSshPort`、`ruleSourceSshUsername`、`ruleSourceSshPassword` 写入 SQLite `setup/api-list`，并在响应中返回该后端的脱敏配置。
  - `readActiveBackendConfig()` 兼容旧数据中的数字类型 `port`（归一化为字符串判断），避免 active 后端因字段类型被误判为不存在。
  - `assertRuleSourceReadyForSync()` 区分“未配置 SSH”和“已配置但 SSH/规则源检测失败”：未配置时继续返回现有引导文案；检测失败时返回包含真实失败原因的独立错误，不再复用“未配置 SSH”的提示。
  - 补充服务端测试导出入口。
- `src/components/settings/EditBackendModal.vue`
  - 保存时先更新本地后端配置，再显式调用 `PUT /api/openwrt-rule-source/config`（携带当前编辑后端 UUID 和表单中的 SSH 字段）并等待服务端成功响应；服务端保存成功后才提示“后端配置保存成功”并关闭弹窗；失败时提示保存失败、保留弹窗与已填内容。
- `src/views/SetupPage.vue`
  - 新增后端提交时，将表单中的规则源 SSH 字段随新后端 UUID 显式写入服务端，确保首次添加的后端也能立即被规则源同步读取。
- `src/store/setup.ts`
  - `addBackend` 返回新增后端的 UUID（或提供等价获取方式），供 SetupPage 完成服务端 SSH 配置落库。
- `src/helper/persistentStorage.ts`（按需）
  - 如需等待当前快照同步结果，补充可等待的同步入口；保持现有 `setup/api-list` / `setup/active-uuid` 立即同步、400ms 防抖与快照合并规则不变。
- `server/test/rule-source-ssh.test.mjs`（新建）
  - 覆盖按后端 UUID 保存/读取 SSH 配置、数字类型 `port` 兼容、未配置与检测失败错误区分。

### 明确不建

- 不改变规则源 SSH 的检测实现（SSH 连接、OpenClash/Nikki 探测、配置路径解析）。
- 不改变规则源同步流程、规则源缓存结构或规则页 UI。
- 不重构后端配置的整体存储格式、不新增依赖、不修改历史归档 change。

# 关键决定

- SSH 配置以 `PUT /api/openwrt-rule-source/config` 作为显式服务端落库入口，不再仅依赖 `useStorage` 触发的前端整包快照异步同步；即使快照同步延迟、失败或被旧快照覆盖，保存成功的 SSH 字段也已写入服务端 SQLite 的对应后端。
- 编辑任意后端时按 `backendUuid` 精确更新该后端，避免 SetupPage 编辑非 active 后端时误写到 active 后端。
- 服务端规则源同步错误保留两种语义：`RULE_SOURCE_SSH_REQUIRED` 仅用于确实缺少 host/username/password；已配置但 SSH 连接或规则源检测失败时返回带真实原因的检测失败错误（本地化文案包含原始错误），便于用户判断是密码、网络还是插件检测问题。
- 保存成功的判定以服务端显式落库成功为准；本地 `updateBackend` 仍保留用于前端状态更新，但不再在服务端落库失败时显示成功提示。

# 非目标

- 不修改规则源同步的 SSH 命令、探测逻辑或远程文件读写方式。
- 不解决跨浏览器标签页快照冲突的完整同步协议（仅保证 SSH 配置显式落库并可在刷新后读回）。
- 不改变后端连通性探测（`probeBackend`）和可达性指示器行为。
- 不处理与规则源 SSH 配置保存无关的其他设置项。

# 验收示例

- A1：在“设置 - 后端 - 修改后端配置”的“规则源 SSH”中填写端口、OpenClash/Nikki、SSH 账号和密码，检测通过后点击保存，服务端 SQLite 的 `setup/api-list` 中对应后端立即写入 `ruleSourcePlugin`、`ruleSourceSshPort`、`ruleSourceSshUsername`、`ruleSourceSshPassword`；刷新页面或重新打开弹窗后这些字段仍保留，`GET /api/openwrt-rule-source/config` 返回 `configured: true` 且字段与填写值一致。
- A2：点击保存后，只有服务端 SSH 配置落库成功才提示“后端配置保存成功”并关闭弹窗；服务端接口返回失败时提示保存失败，弹窗保持打开且表单内容不丢失。
- A3：在配置页新增带规则源 SSH 字段的后端并提交后，新后端 UUID 对应的 SSH 字段同样立即写入服务端，`GET /api/openwrt-rule-source/config` 可读取到已配置状态。
- A4：服务端 `readActiveBackendConfig` 能识别旧数据中 `port` 为数字类型的 active 后端；SSH 字段缺失时规则源同步返回现有 SSH 配置引导文案，SSH 字段已配置但连接/检测失败时返回包含真实失败原因的检测失败提示，不误报为“未配置 SSH”。
- A5：保存 SSH 配置后进入规则页触发规则源同步，不再提示“规则源同步需要先配置 SSH 账号和密码”；若实际检测失败，提示中包含具体失败原因（如认证失败、连接超时、插件未检测到）。
- A6：`server/test/rule-source-ssh.test.mjs` 覆盖按后端 UUID 保存/读取 SSH 配置、数字 port 兼容与错误区分并通过；`corepack pnpm run type-check`、`corepack pnpm run build`、`node --test --test-skip-pattern="isolated Mihomo probe" server/test/*.test.mjs` 通过，并在本地服务与浏览器中验证保存、刷新、重开弹窗和规则页提示。
