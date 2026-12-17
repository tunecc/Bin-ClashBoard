# 目标

按用户确认的优先级，把官方 zashboard 尚未同步的高价值能力收纳到 Fork，并补齐代理组展开动画：

1. 代理组内联过滤 + 搜索高亮。
2. 连接页 GeoIP / ASN / 反查 DNS。
3. 设置页设置项搜索。
4. 评估 `VirtualTable` 统一（仅输出评估报告，不迁移表格实现）。
5. 桌面策略组与节点组展开/收起动画，并保持上一轮已同步的当前选中节点自动定位。

# 背景与事实

- Fork 当前已有全局代理搜索（`proxiesFilter`）、`proxySearchMode` / `proxyProviderSearchMode`、按提供商分组、provider 分类分组、代理文件夹、虚拟列表、渐进加载和移动端 `PanelReveal` 动画；没有官方 `ProxyGroupFilter` 组内过滤、`HighlightText` 高亮组件和官方折叠动画。
- 官方 `ProxyGroupFilter.vue` 通过 `proxyGroupFilterMap` 持久化每个策略组的过滤词，支持 `Regex` 占位提示、清空与失焦隐藏；`use-render-proxy-list.ts` 在全局搜索之后、排序之前应用组内过滤。
- 官方 `HighlightText.vue` + `getSearchTextParts()` 把命中片段渲染为 `<mark>`；官方在连接表格/卡片、规则、日志和连接链路中的代理名使用高亮。按用户选择，Fork 额外在代理页节点卡片名称与分组名称上高亮。
- 官方连接页 GeoIP 使用本地 `mmdb-lib` 读取 MMDB 国家/ASN 库，经 IndexedDB 分块缓存并支持配置数据库 URL；官方反查 DNS 通过内核 `/dns/query` 查询 PTR，结果按后端与 IP 缓存，默认关闭 `resolveClientHostname`。Fork 当前只有 `api/geoip.ts` 远程 IP 信息接口和来源 IP 标签，没有本地 MMDB、ASN 列和反查 DNS。
- 官方 `SettingsSearch.vue` 在设置项元数据（`section`、`keywords`、`searchEntries`）上搜索，支持键盘导航、隐藏设置项提示进入自定义、选择后跳转并闪烁高亮目标设置项。Fork 当前有 `SettingsVisibilityDialog` 的显示/隐藏与分类排序，但没有设置搜索。
- 官方 `CollapseCard.vue` + `use-collapse-motion.ts` 使用 JS 动画高度与透明度，在展开/收起时保持卡片浮动与内容交叉淡入淡出，并遵循 `prefers-reduced-motion`；官方 `VirtualColumn.vue` 使用 `createVirtualRowShift` 处理虚拟列中下方卡片位移。Fork 的 `CollapseCard` 仍是 daisyUI `collapse` CSS 过渡，`ProxyEmbeddedGroup` 直接 `v-if` 切换；Fork 代理页当前不使用 `VirtualColumn`。
- 官方 `VirtualTable.vue` 基于 `@tanstack/vue-table` + `@tanstack/vue-virtual`，用于 Rules、Logs、Overview 连接历史、HonkStats；Fork 的 Rules/Logs 使用 `VirtualScroller` + 卡片，Connections 使用自建虚拟表格，Overview 连接历史使用内联 `useVueTable` + `useVirtualizer` 表格。

# 范围

## 决策

- **交付结构**：使用单个 Native Change，按用户给出的优先级顺序推进。原因：组内过滤、搜索高亮与展开动画共享代理/连接组件；搜索高亮与连接页 GeoIP 都会修改连接表格/卡片；按顺序交付避免跨子任务共享文件冲突，且当前没有并行推进需求。
- **Q1 VirtualTable**：仅评估报告，不迁移 Rules/Logs/Overview/Connections 表格实现。评估内容覆盖官方 `VirtualTable` 与 Fork 各表格的能力差异、迁移收益、改造成本、性能/交互风险、推荐顺序，并形成可读报告。
- **Q2 搜索高亮**：覆盖官方范围（连接表格/卡片、规则卡片/提供商、日志卡片、连接链路代理名）并额外覆盖代理页节点卡片名称与分组名称。
- **Q3 展开动画**：覆盖桌面策略组卡片（`CollapseCard`）与节点组（`ProxyEmbeddedGroup`）；移动端保留已有 `PanelReveal` 动画。由于 Fork 代理页不使用 `VirtualColumn`，不引入官方虚拟列行位移依赖，改为适配 Fork 正常流式布局的平滑高度/透明度动画。
- **Q4 GeoIP**：采用官方本地 MMDB 方案，新增 `mmdb-lib` 依赖，IndexedDB 分块缓存国家/ASN 库，支持配置国家库与 ASN 库 URL；新增反查 DNS 开关（默认关闭，经 `/dns/query` 查询 PTR）；保留 Fork 现有连接详情远程 IP 信息接口作为补充，不替换它。

## 目录结构

### 修改

- `src/components/proxies/ProxyGroup.vue`、`src/components/proxies/ProxyGroupHeaderForMobile.vue`、`src/components/proxies/ProxyEmbeddedGroup.vue`：在策略组/节点组标题接入组内过滤入口，并保留现有大图标/紧凑/移动端布局与操作。
- `src/components/proxies/ProxiesContent.vue`、`src/components/proxies/ProxiesByProvider.vue`、`src/components/proxies/ProxyNodeCard.vue`、`src/components/proxies/ProxyName.vue`：接入高亮、组内过滤后的渲染列表、展开动画过渡与当前选中节点定位协调。
- `src/composables/renderProxies.ts`、`src/composables/proxySearch.ts`、`src/helper/search.ts`、`src/store/settings.ts`：新增 `proxyGroupFilterMap` 持久化、组内过滤匹配、`getSearchTextParts` 和有效高亮关键词。
- `src/components/common/CollapseCard.vue`、`src/composables/use-collapse-transition.ts`、新建的折叠动画 composable/辅助：为桌面策略组与节点组提供高度/透明度动画、`prefers-reduced-motion` 支持，并继续向内部提供过渡状态。
- `src/components/connections/ConnectionTable.vue`、`src/components/connections/ConnectionCard.tsx`、`src/components/connections/ConnectionDetails.vue`、`src/components/connections/ConnectionCardList.vue`、`src/store/connections.ts`、`src/helper/sourceip.ts`：新增 GeoIP 列/卡片项、ASN/国家展示、反查 DNS 来源 IP 展示、搜索高亮、连接筛选与响应式刷新。
- `src/api/index.ts` 或新建 `src/api/connection-geoip.ts` / `connection-geoip-database.ts`、`src/helper/mmdb.ts`、`src/helper/geoip-chunk-store.ts`、`src/helper/reverse-dns.ts`、`src/constant/index.ts`、`src/i18n/*.ts`：GeoIP 数据库读取/缓存、PTR 查询、默认数据库 URL、GeoIP 枚举与文案。
- `src/components/settings/GeneralSettings.vue`、`src/components/settings/ConnectionsSettings.vue`、`src/config/settingsItems.ts`：新增 GeoIP 数据库 URL 设置与反查 DNS 开关，并注册到设置项可见性列表。
- `src/components/settings/SettingsMenu.vue`、`src/views/SettingsPage.vue`、`src/components/settings/SettingsVisibilityDialog.vue`、`src/components/settings/*`、`src/config/settingsItems.ts`：设置搜索入口、结果列表、键盘选择、跳转定位、目标闪烁高亮与隐藏项提示。
- `src/components/rules/RuleCard.vue`、`src/components/rules/RuleProvider.vue`、`src/components/logs/LogsCard.vue`、`src/components/sidebar/ProxiesCtrl.tsx`（按需）：接入高亮/过滤相关交互，保持既有搜索、规则查询、日志过滤行为。

### 新建

- `src/components/common/HighlightText.vue`：官方高亮组件。
- `src/components/proxies/ProxyGroupFilter.vue`：组内过滤输入组件。
- `src/components/settings/SettingsSearch.vue`：设置项搜索组件。
- `src/composables/use-collapse-motion.ts`（及必要的节点组动画辅助）：适配 Fork 的折叠动画逻辑。
- `src/helper/mmdb.ts`、`src/helper/geoip-chunk-store.ts`、`src/helper/reverse-dns.ts`、`src/api/connection-geoip.ts`、`src/api/connection-geoip-database.ts`：本地 GeoIP/ASN/反查 DNS 实现。
- `docs/virtual-table-evaluation.md`：VirtualTable 统一评估报告（仅评估，不改表格实现）。

### 明确不建 / 不做

- 不修改官方源码目录 `/Users/tune/Develop/zashboard/zashboard`。
- 不迁移 Rules/Logs/Overview/Connections 表格到官方 `VirtualTable`；只在评估报告中给出建议。
- 不引入 DAE 原生支持、EarthGlobe、HonkStats 等本轮未要求的功能。
- 不改变 Fork 保留 sing-box 支持、代理文件夹、双列布局、虚拟列表/渐进加载、provider 分类分组、移动端 `PanelReveal` 等既有能力。
- 不引入官方虚拟列 `VirtualColumn` / `virtual-row-shift` 依赖；Fork 代理页保持正常流式布局。
- 不替换 Fork 现有连接详情远程 IP 信息接口。

# 非目标

- 不改变内核侧代理选择、连接管理、规则匹配和 DNS 解析本身的行为。
- 不把策略组选中节点或组内过滤改为内核状态；组内过滤仅保存在前端本地存储。
- 不改变官方搜索正则语义（空格分词、多 token 全部命中、无效正则降级）。
- 不新增与本次优先级无关的概览页展示型组件。
- 不修改后端服务端数据库结构或新增服务端接口；GeoIP 数据库与反查 DNS 均通过现有浏览器/内核能力完成。

# 验收示例

- A1：桌面端每个策略组和节点组标题提供组内过滤入口；输入关键词后仅显示匹配成员，支持正则/空格多 token 匹配、清空和 Escape 重置；过滤状态按组独立持久化；与全局搜索、隐藏不可用节点、排序、虚拟列表/渐进加载、provider 分组及代理文件夹协同工作，不破坏当前选中节点定位。
- A2：搜索/组内过滤命中的文本在连接表格/卡片、规则卡片/提供商、日志卡片、连接链路代理名，以及代理页节点卡片名称和分组名称中高亮显示匹配片段；清空关键词后恢复普通文本；无效正则或特殊字符不导致页面报错。
- A3：连接页表格与卡片支持 GeoIP 列/项，展示目标 IP 解析出的国家/地区与 ASN/组织；GeoIP 数据来自本地 MMDB（国家库与 ASN 库可配置 URL，IndexedDB 分块缓存并支持失效回退），未启用或加载失败时不阻塞连接列表；Fork 原有连接详情远程 IP 信息仍可用。
- A4：连接设置提供反查 DNS 开关（默认关闭）；开启后连接页来源 IP 优先显示 PTR 主机名，失败/超时/关闭时回退原始 IP 或现有来源标签；反查结果按后端与 IP 缓存，切换后端或修改设置后刷新，且不阻塞连接渲染。
- A5：设置页提供搜索入口，输入关键词按设置项标签、所属分类、分组标题和关键词匹配；结果显示所属分类并支持上下键、Enter、Escape；点击/回车跳转到目标分类并滚动定位到具体设置项，目标设置项短暂闪烁高亮；隐藏设置项可提示进入设置自定义；无结果有明确提示。
- A6：桌面策略组与节点组展开/收起具有平滑高度与透明度过渡动画，预览与内容交叉淡入淡出，动画期间布局不异常跳动；遵循 `prefers-reduced-motion: reduce`（直接呈现最终状态）；动画结束后当前选中节点定位保持正确；移动端 `PanelReveal` 动画与既有交互不回退。
- A7：提供 `docs/virtual-table-evaluation.md`，覆盖官方 `VirtualTable` 与 Fork Rules、Logs、Overview 连接历史、Connections 现有实现的对比，说明迁移收益、成本、风险、推荐顺序与最终建议；本轮不修改这些表格实现。
- A8：保留 Fork 既有代理页、连接页、规则/日志、设置页、后端切换、文件夹/标签与 provider 分类等功能；`pnpm type-check`、`pnpm build`、现有服务端测试通过，并在隔离浏览器中验证关键交互；按项目规则执行 `deploy:devboard` 并报告结果（网络不可达时如实记录为环境限制）。
