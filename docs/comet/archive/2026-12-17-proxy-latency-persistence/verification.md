---
generated_from_state_version: 6
---

# 验证

## 当前结果

- 结果: **验收通过，需要你确认**
- 验证情况: **已在实现会话中完成验收**
- 目标周期: 1
- 迭代: 1
- 验证器尝试次数: 1
- 完成时间: 2026-12-17T08:33:45.558Z
- 摘要: 候选实现已修复 getHistoryByName 的延迟历史读取：独立延迟测试仅在存在 groupName 时读取 extra，无 extra 回退内核 history，关闭独立测试或未传 groupName 读取默认 history。原版与 Fork 均无自动节点测速；本次未新增任何自动扫描或 /delay 请求。A1–A5 均有代码核对、命令输出或隔离浏览器证据支持。

## 验收

| 编号 | 结果 | 来源 | 验收项 | 原因 |
| --- | --- | --- | --- | --- |
| A1 | passed | brief.md | A1：能明确说明原版新开页面不自动测速，显示的是内核 `/proxies` 返回的 `history`，并定位 Fork 丢弃该历史的代码位置。 | 已核对 brief.md「背景与事实」及原版 zashboard/src/assembly/proxies/state.ts：原版 ProxiesPage 只调用 fetchProxies() 读取 /proxies，不自动测速；新开页面的延迟来自内核返回的 history。Fork 原 getHistoryByName 在独立延迟测试下无条件创建空 extra[testUrl].history 并丢弃内核 history，位置为 src/store/proxies.ts:212。 |
| A2 | passed | brief.md | A2：独立延迟测试开启且节点没有 `extra` 历史时，刷新/新开页面后节点延迟标签显示内核 `/proxies` 返回的最近 `history` 延迟，不再为空白灰色。 | 隔离浏览器验证：独立延迟测试开启，节点无 extra 时 NodeA 显示内核 history 123ms、NodeC 显示 321ms；刷新页面后仍显示 123/789/321，不再空白灰色。 |
| A3 | passed | brief.md | A3：独立延迟测试开启且节点存在当前测试 URL 对应的 `extra[url].history` 时，优先显示该 `extra` 历史；独立延迟测试关闭或调用未提供 `groupName` 时读取内核默认 `history`。 | 隔离浏览器验证：独立延迟测试开启时 NodeB 显示 extra[当前URL] 的 789ms 而非默认 456ms；关闭独立测试后 NodeB 显示默认 history 456ms。代码中仅当 groupName 存在且 independentLatencyTest 开启且非 sing-box 时才走 extra 分支，否则读取默认 history。 |
| A4 | passed | brief.md | A4：页面加载只读取 `/proxies` 等既有数据，不自动请求 `/delay` 或 provider healthcheck；手动单节点/整组延迟测试、历史 tooltip、延迟排序与“隐藏不可用节点”等既有行为保持可用。 | 页面加载期间 mock 请求日志只有 /version、/configs、/proxies、/providers/proxies 等，无 /delay 或 healthcheck。手动点击 NodeB 延迟检测请求 /proxies/NodeB/delay 并更新为 555ms；整组测试请求各节点 /delay 成功；历史 tooltip 显示 444ms。renderProxies 的延迟排序与隐藏不可用节点仍调用 getLatencyByName(name, groupName)，路径未改。 |
| A5 | passed | brief.md | A5：`pnpm type-check`、`pnpm build`、现有服务端测试通过，并在隔离环境浏览器中验证刷新/新开页面后延迟显示符合上述场景。 | corepack pnpm run type-check 通过；corepack pnpm run build 成功（1479 modules）；node --test --test-skip-pattern="isolated Mihomo probe" server/test/*.test.mjs 120/120 通过；隔离浏览器验证 A2/A3/A4 场景均符合预期。 |

## 检查

| Agent 报告的检查 | 结果 | 执行与证据 |
| --- | --- | --- |
| pnpm type-check | passed | corepack pnpm run type-check 通过，无类型错误。 |
| pnpm build | passed | corepack pnpm run build 成功，1479 modules transformed，生成 dist。 |
| server tests (skip macOS Linux-ELF Mihomo probe) | passed | node --test --test-skip-pattern="isolated Mihomo probe" server/test/*.test.mjs：120 tests / 120 pass / 0 fail。 |
| isolated browser verification | passed | 隔离 server(2412)+mock controller(2411) 用浏览器验证：独立延迟测试开启且节点无 extra 时 NodeA 显示内核 history 123ms（NodeC 321ms）；节点有当前 URL 的 extra 时 NodeB 显示 789ms 而非默认 456ms；刷新页面后仍显示 123/789/321；关闭独立测试后 NodeB 显示默认 history 456ms。页面加载请求日志无 /delay 或 healthcheck；手动点击 NodeB 延迟检测请求 /proxies/NodeB/delay 并更新为 555ms，整组测试请求各节点 /delay 成功，历史 tooltip 显示 444ms。 |

### Builder 报告的证据

以下为 Builder 报告，不等同于 Runtime 检查凭据或独立验收结果。

- pnpm type-check: passed — corepack pnpm run type-check 通过，无类型错误。
- pnpm build: passed — corepack pnpm run build 成功，1479 modules transformed，生成 dist。
- server tests (skip macOS Linux-ELF Mihomo probe): passed — node --test --test-skip-pattern="isolated Mihomo probe" server/test/*.test.mjs：120 tests / 120 pass / 0 fail。
- isolated browser verification: passed — 隔离 server(2412)+mock controller(2411) 用浏览器验证：独立延迟测试开启且节点无 extra 时 NodeA 显示内核 history 123ms（NodeC 321ms）；节点有当前 URL 的 extra 时 NodeB 显示 789ms 而非默认 456ms；刷新页面后仍显示 123/789/321；关闭独立测试后 NodeB 显示默认 history 456ms。页面加载请求日志无 /delay 或 healthcheck；手动点击 NodeB 延迟检测请求 /proxies/NodeB/delay 并更新为 555ms，整组测试请求各节点 /delay 成功，历史 tooltip 显示 444ms。
- 已知限制: corepack pnpm run deploy:devboard 构建成功，但本机访问 http://192.168.3.22:2048 在 10 秒后连接超时，无法验证开发板部署；该失败属于外部环境不可达，与本次改动无关。

## 阻塞项

- **user**: Verification passed; user acceptance is required before Archive. — next: `await-user`

## 风险与跳过的工作

- corepack pnpm run deploy:devboard 构建成功，但 http://192.168.3.22:2048 连接超时（10s），未能验证开发板部署；属外部环境不可达，与本次逻辑无关。

## 之前的迭代

| 目标周期 | 迭代 | 尝试 | 结果 | 未解决项 | 摘要 | 完成时间 |
| ---: | ---: | ---: | --- | --- | --- | --- |
| 1 | 1 | 1 | pass | — | 候选实现已修复 getHistoryByName 的延迟历史读取：独立延迟测试仅在存在 groupName 时读取 extra，无 extra 回退内核 history，关闭独立测试或未传 groupName 读取默认 history。原版与 Fork 均无自动节点测速；本次未新增任何自动扫描或 /delay 请求。A1–A5 均有代码核对、命令输出或隔离浏览器证据支持。 | 2026-12-17T08:33:45.558Z |



## 结论

候选实现已修复 getHistoryByName 的延迟历史读取：独立延迟测试仅在存在 groupName 时读取 extra，无 extra 回退内核 history，关闭独立测试或未传 groupName 读取默认 history。原版与 Fork 均无自动节点测速；本次未新增任何自动扫描或 /delay 请求。A1–A5 均有代码核对、命令输出或隔离浏览器证据支持。
