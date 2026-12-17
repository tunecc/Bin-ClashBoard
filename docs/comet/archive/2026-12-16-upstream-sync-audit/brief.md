# 目标

对 `Zephyruso/zashboard`（官方 zashboard）自当前 fork 共同基点以来的全部更新进行审计，产出并落实一份可执行的同步计划：明确缺失的版本/提交数量、逐版本收益与风险判断、推荐同步策略、分批范围、验证与回滚方式。用户已确认策略与范围：按提交/主题选择性移植，不整分支合并；Phase 1 全部执行；Phase 2 全部执行（含移植官方可配置键盘快捷键）；同时调整日志与连接页导航/布局；Phase 3 单独立项。

## 背景与事实

- 共同基点：`42bde0ab`（官方 `v2.7.0`，2026-03-12）。
- 官方最新 `main`：`a35833ee`（2026-11-27）；本地遗留引用 `zeph/verify` 指向同一提交，不是独立的上游分支；上游当前没有 `verify` 分支。
- 官方在基点之后有 43 个 release（`v2.8.0` 至 `v3.30.0`）及 `v3.30.0` 之后 7 个未发布提交，共 368 个提交；当前分支有 160 个提交，未包含任何这些上游提交。
- 当前 fork 基于 `Fourgetu/Bin-ClashBoard`（其上游 AnGe-ClashBoard 停在 2026-07-31 的 `v2.06`），并包含本 fork 的代理文件夹/标签等定制；不能直接整分支合并官方 `main`。
- 审计报告已产出：`docs/zashboard-upstream-sync-plan.md`。

## 用户已确认的决定

1. **策略**：按提交/主题选择性移植，不整分支合并官方 `main`。
2. **Phase 1：全部执行**
   - a. 依赖安全升级（`axios`、`dompurify`、`vue` 升到修复版本）。
   - b. IPv6 主机加方括号（`394bfb49`）。
   - c. 清空 active backend 时停止连接/日志/统计的 WebSocket 流（`66763518`）。
   - d. 延迟测试过滤 reject 等不可测 outbound（`703bd01c` + `2111ee13`）。
   - e. `ProxiesPage` 空 ref 防护（`4b0f0f14`）。
   - f. 源 IP IPv6 zone 归一化（`686234ab`）。
   - g. 连接历史有界裁剪 + 正确域名归并（`ceb8dd0a` + `ce87647f` 概念，按当前 `src/store/connHistory.ts` 改写；已授权在必要时引入 `tldts`）。
3. **Phase 2：全部执行（含键盘快捷键移植）**
   - 同源自动连接后端（`63cb0e04`，需适配当前 SetupPage/SSH 配置流程）。
   - 设置覆盖确认弹窗（`2fa74942`、`6ad150fc`、`af704c21`）。
   - 自定义 CSS（`1da5989d`）。
   - 代理节点搜索模式/测速模式（`ef8d3ee2`、`64241eec`）。
   - 后端可达性与连接诊断改进（`43e471f7`，拆小项适配当前后端 UI/SSH 配置）。
   - 代理链钻取弹窗（`36bed494`）。
   - 连接/日志搜索历史等独立小功能（`e900d800` 等）。
   - 键盘快捷键：移植官方最终版本（`a35833ee`）的可配置快捷键与设置面板。
4. **键盘快捷键：全部移植（以官方最终版本为准）**
   - 动作与默认键：`B` 展开/收起侧边栏、`H` 切换“管理隐藏代理组”、`P`/`N` 切换上/下一个后端、`1`～`6` 按 `renderRoutes` 顺序切换页面；上游 v3.20.0 已移除的 `S`（打开后端设置）不恢复。
   - 新增配置面板（快捷键列表、按键录入、Backspace/Delete 清空、重复冲突提示、单项重置、全部重置、失效配置清理），存储键 `config/keyboard-shortcuts`；`useKeyboard` 替换当前仅数字键的实现；输入框/文本域/contentEditable 和带修饰键的输入不误触发。
   - `src/store/setup.ts` 增加 `switchActiveBackend(direction)`，多后端循环切换，单后端不切换；页面快捷键顺序与新 `renderRoutes`（含独立日志页）一致。
5. **日志与连接页界面调整**
   - 日志从连接页内嵌标签分离为左侧栏独立入口（与官方一致）：`/logs` 直接渲染 `LogsPage` 并加入 `renderRoutes`（连接之后、规则之前）；连接页移除日志标签与内嵌 `LogsPage`；日志筛选/级别/暂停/下载/清空/搜索历史保持可用。
   - 连接页顶部标签只保留「连接」「路由」，顺序为 连接在左、路由在右。
   - 连接工作区默认视图改为表格（`config/connection-workspace-view` 默认 `classic`）；视图切换按钮顺序改为 表格在左、卡片在右。
   - 仅卡片视图（`workspaceView === 'devices'`）显示「按终端 / 按目标」分组切换，且该模块位于「表格 / 卡片」视图切换模块的右侧。
6. **Phase 3：不默认执行**（v3.26.0 代理虚拟滚动/折叠动画；未发布移动端代理面板动画），后续单独立项评估。
7. **明确不跟随**：v3.0.0 破坏性主题重设计；v3.23.0 移除 sing-box；Earth/HonkStats/dae；v3.30.0 关闭连接并入 All 标签；上游已移除的 `S` 快捷键。

## 范围

### 新建

- `docs/zashboard-upstream-sync-plan.md`：完整审计报告与同步计划（版本逐项判断、推荐批次、验证与回滚；已记录键盘快捷键移植决定与导航/连接页界面调整）。

### 修改（实现阶段）

- Phase 1/2 对应的应用代码、测试、配置与依赖（按计划逐项独立提交/分支并验证）：
  - 依赖与 lockfile：`package.json`、`pnpm-lock.yaml`
  - 基础工具/存储：`src/helper/utils.ts`、`src/helper/sourceip.ts`、`src/store/connections.ts`、`src/store/logs.ts`、`src/store/overview.ts`、`src/store/proxies.ts`、`src/store/connHistory.ts`、`src/views/HomePage.vue`、`src/views/ProxiesPage.vue`
  - Phase 2：`src/views/SetupPage.vue`、`src/helper/autoImportSettings.ts`、`src/components/common/ImportSettings.vue`、`src/components/common/`（确认弹窗等）、`src/components/settings/`（自定义 CSS、可达性/诊断、测速方式）、代理搜索与测速相关 store/composable/组件、代理链弹窗、搜索历史等
  - 键盘快捷键与界面调整：`src/helper/keyboard.ts`（新建）、`src/composables/keyboard.ts`、`src/store/settings.ts`、`src/store/setup.ts`、`src/components/settings/KeyboardShortcutsSettings.vue`（新建）、`src/components/settings/GeneralSettings.vue`、`src/config/settingsItems.ts`、`src/i18n/*.ts`、`src/router/index.ts`、`src/helper/index.ts`、`src/views/LogsPage.vue`、`src/views/ConnectionsPage.vue`、`src/store/connectionWorkspace.ts`
- Comet 正式产物（`docs/comet/changes/upstream-sync-audit/`）。

### 明确不建 / 不做

- 不执行 `git merge`/`rebase` 官方 `main` 或整分支 cherry-pick。
- 不恢复上游已移除的 `S` 打开后端设置快捷键；不引入官方 v3 的其他 UI 重设计。
- 不提交或推送任何远端分支（除非后续单独授权）。

## 非目标

- 不恢复/重建官方旧主题、不引入官方 v3 的 UI 重构。
- 除本次明确要求的日志独立入口、连接页标签顺序、默认表格视图、视图切换顺序及卡片分组切换位置外，不改变当前 fork 已有的代理文件夹、标签顺序、内部滚动、右键测速范围、节点诊断、SSH 配置、连接工作台其他行为（Phase 2 的小功能按兼容方式接入）。
- 不评估 AnGe-ClashBoard 之外的第三方 fork。
- Phase 3 大型重构不在本次实施范围。

## 验收示例

- A1：计划文档准确记录基线关系：`42bde0ab`（v2.7.0，2026-03-12）、官方 `main` `a35833ee`（2026-11-27）、43 个 release（v2.8.0–v3.30.0）、368 个官方提交（含 v3.30.0 后 7 个）、当前分支 160 个提交，且上游提交未进入当前分支。
- A2：计划文档逐版本（v2.8.0–v3.30.0 全部 43 个版本，并说明 v3.30.0 后 7 个未发布提交）给出“优先/可选/跳过”判断和理由，并说明与当前 fork 的适配关系。
- A3：计划文档给出 Phase 1/2/3 分批范围、涉及的目标文件、验证方式与回滚策略，并列出不跟随的版本/功能。
- A4：计划文档包含“键盘快捷键调查与决定”，列出当前 fork 的数字键页面切换和官方可配置快捷键，并明确移植官方最终版快捷键（`B`/`H`/`P`/`N`/`1`～`6` 与设置面板；不恢复已移除的 `S`）。
- A5：Phase 1 全部完成并验证：依赖安全升级（`axios`、`dompurify`、`vue` 版本满足计划要求且 lockfile 同步）；IPv6 后端地址在 URL/标签中带方括号；清空 active backend 时 connections/logs/overview 流停止；整组/全部延迟测试过滤 reject 等不可测出站；`ProxiesPage` 空 ref 不抛错；源 IP IPv6 zone 归一化；连接历史有界且域名归并正确（`tldts` 或等价实现）；类型检查、构建、服务端测试通过。
- A6：Phase 2 全部完成并验证：同源自动连接后端；设置覆盖确认弹窗；自定义 CSS；代理节点搜索模式/测速模式；后端可达性与连接诊断改进；代理链钻取弹窗；连接/日志搜索历史等；与当前 SSH/节点诊断/文件夹/标签定制兼容，类型检查、构建、服务端测试通过。
- A7：官方最终版键盘快捷键已移植并验证：`src/composables/keyboard.ts` 支持可配置快捷键面板与 `B`/`H`/`P`/`N`/`1`～`6` 动作（不恢复 `S`）；`src/helper/keyboard.ts` 提供动作定义、默认键、组合键归一化与失效配置清理；`src/store/setup.ts` 提供 `switchActiveBackend`（多后端循环、单后端不切换）；设置页快捷键面板可录入/清空/重置快捷键并提示重复冲突；存储键为 `config/keyboard-shortcuts`；输入框/文本域/contentEditable 不触发；`docs/zashboard-upstream-sync-plan.md` 与 brief 已更新为移植决定。
- A8：实现按计划逐项提交，未执行官方 `main` 的整分支 merge/rebase；每项均有明确提交与验证记录。
- A9：日志已从连接页内嵌标签分离到左侧栏独立入口（与官方一致）：`/logs` 直接渲染 `LogsPage` 并出现在 `renderRoutes`/左侧栏（及移动端 dock）中；连接页不再显示日志标签与内嵌日志；日志筛选、级别、暂停、下载、清空、搜索历史保持可用。
- A10：连接页顶部标签只保留「连接」「路由」，顺序为 连接（左）→ 路由（右）；日志标签移除后路由诊断与连接列表仍正常。
- A11：连接工作区默认使用表格视图（`workspaceView` 默认 `classic`）；视图切换按钮顺序为 表格（左）→ 卡片（右）。
- A12：仅当连接视图为卡片时显示「按终端 / 按目标」分组切换，且该分组切换模块位于「表格 / 卡片」视图切换模块的右侧；表格视图下不显示分组切换。
