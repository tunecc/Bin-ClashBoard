# Tasks

## 1. 复现与回归测试

- [x] 1.1 新增 `server/test/latency-history.test.mjs`，覆盖独立测试开启/关闭、sing-box、缺失 `extra` 回退与写桶规则；在实现前运行 `node --test server/test/latency-history.test.mjs` 确认失败

## 2. 分桶逻辑与写入路径修复

- [x] 2.1 新增 `src/helper/latencyHistory.ts` 纯函数 `resolveLatencyHistory`，并让 `getHistoryByName` 复用它，保持读取行为不变；运行回归测试通过
- [x] 2.2 为 `setHistory`、`testLatencyOneByOneWithTip`、`proxyNodesLatencyTest`、`proxyGroupLatencyTest` 透传 `groupName`，使独立测试下写入 `extra[url].history`；运行回归测试与 `corepack pnpm run type-check` 验证
- [x] 2.3 调整 `ProxiesCtrl.tsx` 与 `ProxyDomainGroupView.vue` 的自定义规则参数批量测速按 `(groupName, url)` 分组并显式传 `groupName`；运行 `corepack pnpm run type-check` 验证

## 3. 集成验证

- [x] 3.1 运行 `corepack pnpm run type-check`、`corepack pnpm run build`、`node --test --test-skip-pattern="isolated Mihomo" server/test/*.test.mjs`，并按项目要求运行 `corepack pnpm run deploy:devboard` 记录实际结果
