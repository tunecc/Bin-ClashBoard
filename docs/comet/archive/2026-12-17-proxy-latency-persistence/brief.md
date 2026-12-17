# 目标

解释并修复 Fork 面板与官方 zashboard 在“新开网页后节点延迟显示”上的差异：官方 zashboard v3.30.0 重新打开页面时能立即显示节点最近一次延迟，Fork 每次打开节点延迟标签都是灰色（空），看不到之前的历史。修复 Fork 的延迟历史读取逻辑，使刷新或新开页面时在独立延迟测试开启/关闭两种情况下都能像原版一样立即展示 Mihomo 内核 `/proxies` 返回的最近延迟历史，不新增打开页面时自动测速或后台扫描。

# 背景与事实

- 官方源码 `/Users/tune/Develop/zashboard/zashboard`（v3.30.0）不会在打开代理页时自动发起延迟测速：`ProxiesPage.vue` 只调用 `fetchProxies()` 读取 `/proxies`，延迟测试只在点击节点、分组闪电按钮或“测速全部”时触发。
- 原版新开页面能显示延迟，是因为 Mihomo 内核在 `/proxies` 响应中保存了节点最近一次测速/健康检查的 `history`（`time`、`delay`）；原版 `src/assembly/proxies/state.ts` 的 `getHistoryByName` / `readHistory` 直接读取该历史。开启“独立延迟测试”时优先读取 `proxy.extra[testUrl].history`，但节点没有 `extra` 时回退到 `nowNode.history`，不会丢弃内核已有历史。
- Fork `src/store/proxies.ts` 的 `getHistoryByName` 在 `independentLatencyTest && !isSingBox` 时，无论节点是否已有 `extra` 都直接创建 `proxyNode.extra = {}` 和空的 `extra[testUrl].history` 并返回空数组，导致内核 `/proxies` 返回的 `history` 被丢弃；刷新后所有节点延迟标签显示为空（灰色）。该分支还缺少原版的 `groupName` 前置条件。
- 因此该差异不是 Fork 缺少自动后台扫描，而是 Fork 的延迟历史读取在独立延迟测试场景下没有按原版回退到内核历史。

# 范围

## 目录结构

### 修改

- `src/store/proxies.ts`：修正延迟历史解析逻辑，使其在独立延迟测试开启时优先使用对应 URL 的 `extra` 历史、缺失时回退内核 `history`，并在关闭独立延迟测试或未指定分组时读取内核默认历史；保持手动测速、整组测速、tooltip 历史与排序/过滤使用同一解析结果。
- `docs/comet/changes/proxy-latency-persistence/`：本 change 的 Comet 正式产物。

### 新建

- 按需新增最小自动化测试或验证脚本，覆盖 `extra` 优先、`extra` 缺失回退内核 `history`、无 `groupName`/独立测试关闭读取默认 `history` 等分支；若现有测试体系无法直接覆盖前端 store，则通过隔离浏览器验证并记录结果。

## 明确不建 / 不做

- 不新增打开代理页时自动发起延迟测速或后台定时扫描；不改变原版“展示内核已有历史”的行为语义。
- 不修改延迟测试 URL、测速模式、超时、节点诊断面板、代理页布局/文件夹等既有功能。
- 不修改官方源码目录，仅以官方源码作为行为参考。

# 非目标

- 不把“新开页面立即有延迟”实现为打开页面时自动测速；原版并非如此。
- 不持久化节点延迟历史到 localStorage/IndexedDB（除非后续另行提出）；本 change 仅对齐原版读取内核历史的行为。
- 不改变 sing-box 或非 Mihomo 内核的既有延迟读取语义。

# 验收示例

- A1：能明确说明原版新开页面不自动测速，显示的是内核 `/proxies` 返回的 `history`，并定位 Fork 丢弃该历史的代码位置。
- A2：独立延迟测试开启且节点没有 `extra` 历史时，刷新/新开页面后节点延迟标签显示内核 `/proxies` 返回的最近 `history` 延迟，不再为空白灰色。
- A3：独立延迟测试开启且节点存在当前测试 URL 对应的 `extra[url].history` 时，优先显示该 `extra` 历史；独立延迟测试关闭或调用未提供 `groupName` 时读取内核默认 `history`。
- A4：页面加载只读取 `/proxies` 等既有数据，不自动请求 `/delay` 或 provider healthcheck；手动单节点/整组延迟测试、历史 tooltip、延迟排序与“隐藏不可用节点”等既有行为保持可用。
- A5：`pnpm type-check`、`pnpm build`、现有服务端测试通过，并在隔离环境浏览器中验证刷新/新开页面后延迟显示符合上述场景。
