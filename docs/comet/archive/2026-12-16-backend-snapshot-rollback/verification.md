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
- 完成时间: 2026-12-16T17:34:46.060Z
- 摘要: 全部 6 项验收通过：远端后端列表权威与本地有效 active 优先的合并规则、本地旧列表不覆盖远端、立即同步保留及 60KB keepalive 大小保护、/api/storage 撤销 no-store、probeBackend 初始化顺序修复与错误层切换均通过测试、类型检查、构建和隔离浏览器验证。

## 验收

| 编号 | 结果 | 来源 | 验收项 | 原因 |
| --- | --- | --- | --- | --- |
| A1 | passed | brief.md | A1：两个后端中第一个不可用、第二个可用时，用户切换到第二个后端后立即刷新或关闭重开，当前后端、下拉框与数据请求保持第二个后端，不回到第一个不可用后端。 | 隔离 CDP 中首后端 bad1 不可用切换到 good2 后约 157ms 远端 active=good2；reload 后 local/remote active 均为 good2。 |
| A2 | passed | brief.md | A2：远端列表包含两个后端且远端 active 为第一个，本地 `setup/active-uuid` 为第二个且第二个在远端列表中有效时启动，结果保留远端列表并使用本地第二个后端，同时把 active 回写服务端快照。 | 远端列表 [bad1,good2] active=bad1、本地 active=good2 启动后保留 good2，并把远端 active 回写为 good2。 |
| A3 | passed | brief.md | A3：本地保存的列表与远端列表不同（例如本地旧列表或缺少远端新后端）、或本地 active 在远端列表中不存在时启动，以远端列表为准，本地旧列表不会覆盖远端列表；远端 active 无效时回退远端列表第一个；远端列表为空时使用本地有效列表与选择。 | 本地旧列表/old active 启动后被远端列表覆盖、active=good2，远端列表未变；远端列表仅 [good2] 时本地 bad1 active 回退 good2；远端为空时使用本地列表与 good2 并同步远端。 |
| A4 | passed | brief.md | A4：切换当前后端或修改后端列表后无需等待 400ms 防抖即可同步 `/api/storage`；`GET /api/storage` 不再由本 change 添加 `Cache-Control: no-store`；请求体小于约 60KB 时使用 `keepalive: true`，超过时使用普通请求且仍能同步成功。 | 切换后立即写远端，无 400ms 延迟；GET /api/storage 无 no-store 头；小快照 keepalive=true，70KB 快照 keepalive=false 且远端同步成功。 |
| A5 | passed | brief.md | A5：首后端不可用时连接探测正常执行，控制台无 `Cannot access ... before initialization` 异常，页面显示 `BackendConnectionError` 提示层并可从错误层切换到可用后端，切换后刷新仍保持可用后端。 | 首后端不可用时错误层显示并可从错误层切换到 Good Two，控制台无 Cannot access/ReferenceError 异常，刷新后保持 good2。 |
| A6 | passed | brief.md | A6：后端快照合并、立即同步保护相关测试与既有测试在 `node --test` 下通过；TypeScript 类型检查、构建与隔离环境浏览器验证通过。 | node --test 113 项通过，vue-tsc 类型检查通过，Vite/PWA 构建通过，隔离 CDP 验证通过。 |

## 检查

| Agent 报告的检查 | 结果 | 执行与证据 |
| --- | --- | --- |
| server-unit-tests | passed | node --test --test-skip-pattern="isolated Mihomo probe" server/test/*.test.mjs; 113 tests pass, 0 fail（storage-snapshot 12 项，覆盖远端列表权威、本地有效 active 优先、本地旧列表不覆盖远端、远端为空使用本地、keepalive 60KB/UTF-8 阈值）。 |
| type-check | passed | corepack pnpm run type-check; vue-tsc --build --force 通过。 |
| production-build | passed | corepack pnpm run build 与 deploy:devboard 的 vite build/PWA generateSW 成功（dist/assets/index-70u2FK2y.js）。 |
| cdp-rollback-verification | passed | 隔离 server 2055 + headless Chrome CDP：A1/A5 首后端不可用时错误层显示 Good Two 切换按钮，无 ReferenceError/Cannot access 异常；点击切换后约 157ms remote active=good2 且立即同步 keepalive=true，reload 后 local/remote active=good2。A4 70KB 大快照请求 bodyBytes=75282、keepalive=false，远端保存 70000 字节且同步成功；GET /api/storage 无 Cache-Control/no-store，仅 ETag。A2 远端 active=bad1 本地 active=good2 启动后均 good2。A3 本地旧列表/old active 不覆盖远端列表；本地 active 不在远端列表时回退远端 active；远端为空时使用本地列表并同步。 |

### Builder 报告的证据

以下为 Builder 报告，不等同于 Runtime 检查凭据或独立验收结果。

- server-unit-tests: passed — cd /Users/tune/Develop/zashboard/Bin-ClashBoard/.worktrees/proxy-resize-backend-memory; node --test --test-skip-pattern="isolated Mihomo probe" server/test/*.test.mjs; 113 tests pass, 0 fail（storage-snapshot 12 项，新增远端列表权威、本地旧列表不覆盖远端、远端列表为空用本地、keepalive 大小阈值与 UTF-8 字节统计用例）。
- type-check: passed — cd /Users/tune/Develop/zashboard/Bin-ClashBoard/.worktrees/proxy-resize-backend-memory; corepack pnpm run type-check; vue-tsc --build --force 通过。
- production-build: passed — cd /Users/tune/Develop/zashboard/Bin-ClashBoard/.worktrees/proxy-resize-backend-memory; corepack pnpm run build 与 deploy:devboard 的 vite build/PWA generateSW 成功（生成 dist/assets/index-70u2FK2y.js）。
- cdp-rollback-verification: passed — 隔离 server 2055 + headless Chrome 9225 CDP：A5 首后端 bad1 不可用时错误层出现 Good Two 切换按钮，控制台无 ReferenceError/Cannot access 异常；切换后约 157ms remote active=good2，立即同步请求 keepalive=true bodyBytes=5257；reload 后 local/remote active 均 good2。A4 70KB 大快照请求 bodyBytes=75282 时 keepalive=false，远端保存 70000 字节且 active=good2；GET /api/storage 无 Cache-Control/no-store（仅 ETag）。A2 远端 active=bad1、本地 active=good2 启动后 local/remote 均 good2。A3 本地旧列表/old active 对比远端 good2+bad1 列表，启动后本地被远端列表覆盖为 remote list、active=good2，远端未被本地旧列表覆盖；远端列表仅 [good2] 时本地 bad1 active 回退 good2；远端为空时使用本地列表与 good2 并同步远端。
- 已知限制: 开发板 192.168.3.22:2048 当前网络不可达，deploy:devboard 构建成功但 curl 验证 Connection timed out after 10006 milliseconds；需在可达环境重新执行部署验证。
- 已知限制: macOS 上完整 server 测试跳过 isolated Mihomo probe（Linux ELF 环境限制，本项目既有）。

## 阻塞项

- **user**: Verification passed; user acceptance is required before Archive. — next: `await-user`

## 风险与跳过的工作

- 开发板 192.168.3.22:2048 当前网络不可达，deploy:devboard 构建成功但 curl 验证 Connection timed out after 10006 milliseconds；需在可达环境重新执行部署验证。
- macOS 上完整 server 测试跳过 isolated Mihomo probe（Linux ELF 环境限制，本项目既有）。

## 之前的迭代

| 目标周期 | 迭代 | 尝试 | 结果 | 未解决项 | 摘要 | 完成时间 |
| ---: | ---: | ---: | --- | --- | --- | --- |
| 1 | 1 | 1 | pass | — | 全部 6 项验收通过：远端后端列表权威与本地有效 active 优先的合并规则、本地旧列表不覆盖远端、立即同步保留及 60KB keepalive 大小保护、/api/storage 撤销 no-store、probeBackend 初始化顺序修复与错误层切换均通过测试、类型检查、构建和隔离浏览器验证。 | 2026-12-16T17:34:46.060Z |



## 结论

全部 6 项验收通过：远端后端列表权威与本地有效 active 优先的合并规则、本地旧列表不覆盖远端、立即同步保留及 60KB keepalive 大小保护、/api/storage 撤销 no-store、probeBackend 初始化顺序修复与错误层切换均通过测试、类型检查、构建和隔离浏览器验证。
