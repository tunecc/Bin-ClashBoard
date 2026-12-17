# Design

## Context

`getHistoryByName(proxyName, groupName?)` 在独立延迟测试开启且非 sing-box、传入了 `groupName` 时读取 `proxyNode.extra[getTestUrl(groupName)].history`；其他情况读取 `getNowProxyNodeName(proxyName).history`。但 `setHistory` 与 `testLatencyOneByOneWithTip` 没有 `groupName`，所有前端写入都落到默认历史。自定义规则参数批量测速还以 `'domain-rule-param'` 作为 scopeName 并按 URL 合并节点，无法直接映射到展示侧的分组名校验。

## Goals / Non-Goals

**Goals:**

- 前端批量测速写入位置与 `LatencyTag` 读取位置完全一致。
- 独立延迟测试关闭或 sing-box 时行为不变。
- 用纯函数回归测试锁定分桶规则。

**Non-Goals:**

- 不改动读取侧的既有回退行为，不做官方 `readHistory` 纯读重构。
- 不改动单节点 `proxyLatencyTest` 依赖内核回写的方式。

## Decisions

- 抽取 `resolveLatencyHistory` 纯函数到 `src/helper/latencyHistory.ts`，`getHistoryByName` 与 `setHistory` 共用，避免读写分桶规则漂移。
- `setHistory(proxyName, delay, groupName?)` 对齐官方签名，通过 `getHistoryByName(proxyName, groupName)` 写入。
- `testLatencyOneByOneWithTip` 增加可选 `groupName` 尾参数并透传给 `setHistory`；`proxyNodesLatencyTest` 的 options 增加 `groupName`，未显式提供时默认使用 `scopeName`；`proxyGroupLatencyTest` 的 Dashboard 分支传入 `proxyGroupName`。
- 自定义规则参数批量测速不再只按 URL 合并，而是按 `(groupName, url)` 分组；调用 `proxyNodesLatencyTest` 时显式传 `groupName`（组选项为策略组名，节点选项为 `undefined`），对应展示侧 `LatencyTag` 的 `groupName`。

## Risks / Trade-offs

- [自定义规则参数批量测速分组变多] → 原本相同 URL 的组选项与节点选项会被拆成多次请求；请求数增加有限，但保证显示一致。
- [读取侧重构影响现有行为] → 纯函数保持原分桶、回退与创建空桶语义，由回归测试覆盖。
