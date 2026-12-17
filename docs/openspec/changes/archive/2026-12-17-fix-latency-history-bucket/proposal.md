# Proposal

## Why

独立延迟测试开启时，Fork 的批量测速写入路径 `setHistory` 缺少 `groupName` 参数，测速结果始终写入节点默认 `history`，而界面按 `getHistoryByName(name, groupName)` 从 `extra[getTestUrl(groupName)].history` 读取。导致分类、整组、逐个与自定义规则参数批量测速后延迟标签不更新，失败时的 `NOT_CONNECTED` 也写入错误位置。

## What Changes

- `setHistory` 增加 `groupName` 参数，按与 `getHistoryByName` 相同的分桶规则写入延迟历史。
- `testLatencyOneByOneWithTip`、`proxyNodesLatencyTest`、`proxyGroupLatencyTest` 透传写入分组的 `groupName`。
- 自定义规则参数批量测速按展示分组（组选项使用策略组名，节点选项使用默认历史）分别写入，而不是只按 URL 合并。
- 独立延迟测试关闭或内核为 sing-box 时保持原有默认 `history` 行为。

## Capabilities

### New Capabilities

- `proxy-latency-history`: 代理延迟历史的读取与写入分桶规则，保证独立延迟测试下的写入位置与界面展示读取位置一致。

### Modified Capabilities

## Impact

- `src/store/proxies.ts`
- `src/helper/latencyHistory.ts`（抽取可测试的纯分桶解析逻辑）
- `src/components/sidebar/ProxiesCtrl.tsx`
- `src/components/proxies/ProxyDomainGroupView.vue`
- `server/test/latency-history.test.mjs`（新增回归测试）
