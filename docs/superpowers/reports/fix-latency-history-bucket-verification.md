# 验证

## 当前结果

- 结果: **验收通过**
- 验证模式: light（hotfix 默认 direct/direct/off）
- 候选范围: 相对 `077c4718` 的工作区改动：`src/store/proxies.ts`、`src/helper/latencyHistory.ts`、`src/components/sidebar/ProxiesCtrl.tsx`、`src/components/proxies/ProxyDomainGroupView.vue`、`server/test/latency-history.test.mjs`
- 摘要: 独立延迟测试开启时，批量测速与整组 Dashboard 测速按 `groupName` 写入 `extra[getTestUrl(groupName)].history`；自定义规则参数批量测速按 `(groupName, url)` 分桶并显式传 `groupName`；读取逻辑复用同一纯函数且行为保持不变。

## 验收

| 编号 | 结果 | 验收项 | 原因 |
| --- | --- | --- | --- |
| A1 | passed | 独立延迟测试开启且传入分组名时，成功或失败结果写入 `extra[getTestUrl(groupName)].history`，不写入默认 `history`。 | `setHistory(proxyName, delay, groupName?)` 调用 `getHistoryByName(proxyName, groupName)`，经 `resolveLatencyHistory` 走 extra 桶；`server/test/latency-history.test.mjs` 覆盖成功与失败两例。 |
| A2 | passed | 独立延迟测试关闭、内核为 sing-box 或未传 `groupName` 时写入默认 `history`，行为不变。 | `usesIndependentLatencyBucket` 仅在 `groupName && independentLatencyTest && !isSingBox` 时进入 extra 分支；对应测试通过。 |
| A3 | passed | `proxyNodesLatencyTest`、`proxyGroupLatencyTest`、`testLatencyOneByOneWithTip` 透传 `groupName`；未显式传时 `proxyNodesLatencyTest` 默认使用 `scopeName`。 | 源码核对：`proxyNodesLatencyTest` 以 `'groupName' in options` 区分显式传 `undefined` 与缺省；`proxyGroupLatencyTest` 的 Dashboard 分支传入 `proxyGroupName`。 |
| A4 | passed | 自定义规则参数批量测速按展示侧分组语义分桶：组选项写 `extra[url].history`，节点选项写默认历史。 | `ProxiesCtrl.tsx` 与 `ProxyDomainGroupView.vue` 由按 URL 合并改为按 `(groupName, url)` 分组，并向 `proxyNodesLatencyTest` 显式传 `groupName`，与 `LatencyTag` 的 `groupName` 一致。 |
| A5 | passed | `getHistoryByName` 读取兼容：缺节点返回空、无 `extra` 回退当前节点默认历史、缺桶创建空桶。 | `resolveLatencyHistory` 保持原分支；回归测试覆盖无 `extra` 回退、缺节点、空桶创建。 |

## 检查

<!-- comet-check-results -->

| 检查 | 结果 | 说明 |
| --- | --- | --- |
| node --test server/test/latency-history.test.mjs | passed | 8 pass / 0 fail；修复前因 src/helper/latencyHistory.ts 缺失失败，修复后通过 |
| corepack pnpm run type-check | passed | vue-tsc --build --force 退出码 0 |
| corepack pnpm run build | passed | vite build 成功，PWA 预缓存 26 entries；同命令链路的 deploy:devboard 构建成功但开发板 http://192.168.3.22:2048 探测 10005ms 超时，属外部网络环境限制，已在回复中向用户报告 |
| node --test --test-skip-pattern="isolated Mihomo" server/test/*.test.mjs | passed | 128 pass / 0 fail / 0 skipped（macOS 跳过 Linux ELF Mihomo probe） |

<!-- /comet-check-results -->

## 独立审查

- `review_mode: off`（hotfix 预设默认），跳过独立代码审查；完成所需检查与源码逐项核对。

## 已接受偏差 / 风险

- `corepack pnpm run deploy:devboard` 的构建成功，但访问开发板 `http://192.168.3.22:2048` 10 秒超时（exit 28），属外部网络环境限制，未能确认开发板提供新入口资源；本地 `corepack pnpm run build` 与 `dist` 产物正常。
- macOS 下跳过 Linux ELF Mihomo probe（沿用项目既有跳过方式）。

## 结论

修复满足 proposal、spec 与 tasks 要求，回归测试、类型检查、构建与现有服务端测试通过，可进入归档。
