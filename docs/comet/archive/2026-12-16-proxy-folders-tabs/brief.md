# 目标

将 Bin-ClashBoard 代理页现有的四个主标签「策略 / 域名 / 节点 / 订阅」调整为三个主标签「代理 / 代理提供商 / 域名」（域名标签位于最右侧），并把原「策略」与「节点」标签合并到「代理」标签中；在「代理」标签内容区引入与上游 zashboard 一致的、用户可手动控制的代理文件夹模块（吸顶文件夹栏「全部 / 策略组 / 节点组 / … / 未分类」与「管理文件夹」面板），用于对代理分组（策略组与节点组）进行分组、过滤与排序。

# 范围

- 主标签枚举、标签文案与数量、默认标签、旧标签持久化值迁移。
- 「代理」标签内统一展示策略组与节点组：按与上游 zashboard 一致的分组顺序（当前可见分组列表顺序，即控制器 `GLOBAL.all` 顺序，`GLOBAL` 末尾）交错渲染，不再先策略组后节点组；策略组保持现有卡片渲染，节点组保持现有分组块（ProxyGroupUnit / ProxyEmbeddedGroup）渲染并位于其顺序位置。
- 从上游 zashboard 移植文件夹数据模型、匹配规则、文件夹栏、管理面板与编辑器，并适配本仓库的 store、组合式函数、原生 select 与 i18n。
- 新增「文件夹模式」设置（自动 / 开启 / 关闭），默认自动（分组数超过 20 启用）。
- 保持搜索、排序、延迟测试、折叠全部、模式选择、域名分组、代理提供商刷新等现有能力。
- 分组展开后的节点区域与上游 zashboard 一致：使用固定最大高度的内部垂直滚动容器（`max-h-108 overflow-y-auto`），初始仅显示可视区域，全部节点可通过向下滚动查看，不随节点数量撑高页面。
- 延迟测试触发范围收紧：右键仅在单个节点卡片上触发该节点测速；分组标题、分组空白、节点间隙等非节点区域右键不触发测速；整组测速只能通过点击分组闪电图标触发。
- 节点卡片延迟检测面板悬停延迟：节点卡片延迟数字按钮悬停 500ms 后才打开节点检测面板，悬停未满即移出则取消；点击延迟数字、键盘聚焦或按 ArrowDown 仍立即打开。

## 目录结构

### 新建

- `src/helper/proxyFolders.ts`：文件夹与规则类型、纯匹配函数（自动规则 hasGroup/nodeOnly、正则、排除正则、手动加入、未分类分组、按文件夹聚合），不依赖浏览器与 Vue，便于单测。
- `src/store/proxy-folders.ts`：文件夹状态（`useStorage('config/proxy-folders', …, localStorage, { mergeDefaults: true })`）、内置文件夹种子（策略组 hasGroup、节点组 nodeOnly）、增删改与排序、管理面板开关（sessionStorage `cache/folder-manager-open`）。
- `src/components/proxies/folders/FolderTopBar.vue`：吸顶文件夹栏，展示「全部」、各文件夹、「未分类」（数量为 0 时隐藏）及「管理文件夹」按钮。
- `src/components/proxies/folders/FolderManagerPanel.vue`：桌面端侧边面板，窄屏使用 DialogWrapper。
- `src/components/proxies/folders/FolderManagerContent.vue`：文件夹列表（拖拽排序、编辑入口）与新建文件夹输入。
- `src/components/proxies/folders/FolderEditor.vue`：文件夹名称、删除确认、规则编辑、自动匹配预览、手动加入分组勾选列表。
- `src/components/proxies/folders/FolderItem.vue`：文件夹栏与列表中的文件夹条目（图标、名称、数量、选中态）。
- `src/components/proxies/folders/folder-name.ts`：内置文件夹名称的 i18n 显示转换。
- `server/test/proxy-folders.test.mjs`：文件夹匹配纯函数的单元测试。

### 修改

- `src/constant/index.ts`：`PROXY_TAB_TYPE` 改为 `PROXIES = 'proxies'`、`PROVIDER = 'proxyProvider'`、`DOMAIN = 'domainGroup'`（枚举顺序即标签顺序：代理 → 代理提供商 → 域名）；新增 `FOLDER_MODE`（auto/on/off）与 `FOLDER_MODE_AUTO_THRESHOLD = 20`。
- `src/store/proxies.ts`：默认标签改为 `PROXIES`；加载时把旧值 `policyGroup` / `nodeGroup` 归一化为 `PROXIES`。
- `src/store/settings.ts`：新增 `proxyFolderMode`（`config/proxy-folder-mode-setting`，默认 `FOLDER_MODE.AUTO`）。
- `src/composables/proxies.ts`：导出代理标签分组全集、文件夹分组结果与计数、当前文件夹过滤、是否启用文件夹模式、统一渲染项；`getRenderGroups` 按新标签与文件夹过滤；`proxyRenderItems` 按当前可见分组列表顺序生成渲染项（不再策略组优先或合并节点组到末尾），策略组生成 `group` 项、节点组生成单组 `nodeBlock` 项；保留 `policyGroups` / `nodeGroups` 供渲染类型判断、图标设置与域名规则参数使用。
- `src/views/ProxiesPage.vue`：三标签布局；代理标签显示文件夹栏、文件夹管理面板与渲染项（策略组卡片 + 节点组块，支持双列，顺序保持 `proxyRenderItems` 顺序并按索引奇偶分列）；滚动位置按新标签保存恢复；自动刷新候选按当前可见分组计算。
- `src/components/sidebar/ProxiesCtrl.tsx`：三标签与数量（代理 = 分组全集数量、域名 = 域名分组数、代理提供商 = 提供商数）；模式选择在代理标签显示；折叠全部目标覆盖当前可见策略组与节点组嵌入块；域名标签控制栏保持。
- `src/composables/swipe.ts`：适配新的 `PROXY_TAB_TYPE` 枚举值（代码随枚举自动生效，核对无旧值引用）。
- `src/components/settings/ProxiesSettings.vue`：在代理样式分组新增「文件夹模式」下拉设置（自动/开启/关闭）。
- `src/components/proxies/ProxyGroup.vue`：启用 CollapseCard 的节点内容内部滚动（移除 `content-scrollable=false`）；移除分组根部的整组右键测速，保留闪电图标点击触发整组测速。
- `src/components/proxies/ProxyEmbeddedGroup.vue`：展开后的节点区域增加固定最大高度内部滚动容器与 `SCROLLABLE_PARENT_CLASS`；移除分组根部的整组右键测速，保留闪电图标点击触发整组测速。
- `src/components/proxies/ProxyGroupForMobile.vue`：移除卡片上的整组右键测速，保留闪电图标点击触发整组测速与既有内部滚动。
- `src/components/proxies/ProxyNodeCard.vue`：保持单个节点卡片的右键测速不变。
- `src/components/proxies/NodeDiagnosticsBadge.vue`：节点卡片延迟数字按钮的悬停打开增加 500ms 延迟，悬停期间移出取消待打开定时器；点击延迟数字、键盘聚焦与 ArrowDown 仍立即打开面板，保留既有 250ms 关闭缓冲与延迟重测行为。
- `src/config/settingsItems.ts`：在代理设置分类注册 `proxySettings.proxyFolderMode` 项，使其出现在设置可见性对话框。
- `src/i18n/zh.ts`、`src/i18n/en.ts`、`src/i18n/zh-tw.ts`、`src/i18n/ru.ts`：更新 `proxyProvider` 文案为「代理提供商」并补齐文件夹相关文案（沿用上游翻译）。
- `src/assets/main.css`：补充文件夹栏所需的玻璃/吸顶样式适配（如缺少 `overlay-glass` 等工具类时）。

### 删除

- 无独立删除文件；`PROXY_TAB_TYPE.POLICY` / `PROXY_TAB_TYPE.NODE` 枚举值及其专属分支在修改中移除。

### 明确不建

- 不引入上游的虚拟滚动（VirtualColumn / @tanstack/vue-virtual）与上游 ProxiesCtrl 重构（SegmentedControl、权限能力判断等）；节点区域通过固定最大高度滚动容器承载全部节点。
- 不修改域名分组逻辑、代理提供商卡片与分类逻辑、节点诊断/风险评估的服务端探测逻辑、数据来源与面板内容，以及服务端 API 与数据库；仅调整节点卡片延迟数字按钮的悬停打开触发时机。
- 不修改 `IconSettings.vue` 中基于 `policyGroups` / `nodeGroups` 的图标设置行为。

# 决策

- **标签合并**：旧「策略」与「节点」标签合并为「代理」标签，展示代理页当前可用的全部分组（沿用 `getCurrentProxyGroups` 语义：尊重 `displayGlobalByMode`、`manageGlobalNode` 与隐藏分组设置）；原策略组用 `ProxyGroup`/`ProxyGroupForMobile` 卡片渲染，原节点组用 `ProxyGroupUnit` 分组块（单个 `ProxyEmbeddedGroup`）渲染，保持既有视觉与交互。
- **分组顺序**：与上游 zashboard 一致，代理标签直接沿用当前可见分组列表顺序（`renderGroups`，即 `proxyGroupList` / 控制器 `GLOBAL.all` 顺序，`GLOBAL` 位于末尾），不再把策略组统一排在节点组之前，也不再按父子关系合并节点组块；文件夹过滤、搜索与双列布局仅过滤或分配列，不改变该相对顺序。官方 zashboard 中 `renderProxiesPageItems` 直接返回过滤后的分组列表，本决策与其对齐。
- **标签文案**：`proxies` 显示「代理」（沿用现有文案），`domainGroup` 显示「域名」，`proxyProvider` 改为「代理提供商」（en: Proxy provider，zh-tw: 代理提供商，ru: Провайдер прокси）。
- **标签顺序**：主标签栏固定顺序为 代理 → 代理提供商 → 域名，域名标签位于最右侧；枚举与标签渲染顺序按此调整，计数、默认标签与旧值迁移逻辑不变。
- **计数一致**：「代理」标签数量与文件夹栏「全部」数量都等于代理页当前可见分组全集的数量；内置文件夹默认「策略组」（auto hasGroup）与「节点组」（auto nodeOnly）按上游语义基于分组成员是否包含子分组自动归类，因此与旧「策略/节点」分类计数可能不同，这是上游文件夹模块的预期行为。
- **文件夹匹配全集**：文件夹匹配、计数与过滤使用「代理」标签的分组全集（与「全部」展示一致）；内置文件夹名称走 i18n，删除后不自动重建（seeded 标记保留）。
- **文件夹模式**：沿用上游 `proxyFolderMode` 设置（自动/开启/关闭，默认自动，自动阈值 20 按代理标签分组全集数量判断）；关闭时隐藏文件夹栏且不按文件夹过滤。
- **旧标签迁移**：持久化的 `cache/proxies-tab-show` 为 `policyGroup` 或 `nodeGroup` 时自动回落为 `proxies`，`domainGroup` / `proxyProvider` 保留。
- **编辑器控件**：上游 FolderEditor 使用 `SelectInput`，本仓库无该组件，改用原生 `<select>`；删除按钮文案使用现有 `deleteAction` 键。
- **实现位置**：文件夹状态与 CRUD 放 `src/store/proxy-folders.ts`；纯匹配函数放 `src/helper/proxyFolders.ts`；全集、计数、过滤与渲染项推导放 `src/composables/proxies.ts`，避免 store 与 composable 循环依赖。
- **悬停打开延迟**：节点卡片延迟数字按钮（`NodeDiagnosticsBadge`）的悬停打开延迟取 500ms（由实现选定）；鼠标移出时取消尚未触发的打开定时器并沿用 250ms 关闭缓冲；点击延迟数字、键盘聚焦与 ArrowDown 保持立即打开；分组标题 `LatencyTag` 历史延迟记录 tooltip 的约 1000ms 悬停延迟保持不变。

# 非目标

- 不移植上游 zashboard 的 dae / honk / Earth 等其它上游改动，不引入虚拟滚动。
- 不改变域名分组（`ProxyDomainGroupView`）的展示、搜索、添加规则与重启逻辑。
- 不改变代理提供商（`ProxyProvider`）的展示、分类、刷新与自动刷新逻辑。
- 不改变单个节点的右键延迟测试、节点诊断面板内容与探测逻辑、规则穿透等既有组件行为，仅调整节点卡片延迟数字按钮的悬停打开延迟；整组延迟测试改为仅由分组闪电图标点击触发，不再由分组区域右键触发。
- 不新增后端接口、数据库表或服务端配置。

# 约束与不变量

- 不修改服务端 `server/` 目录（测试文件除外）与既有 API。
- 文件夹配置持久化键为 `config/proxy-folders`，管理面板开关为 sessionStorage `cache/folder-manager-open`，文件夹模式为 `config/proxy-folder-mode-setting`。
- 自动规则语义：`nodeOnly` 表示分组的 `all` 非空且所有成员都不是分组（节点全集内无子分组）；否则视为 `hasGroup`。
- 规则组合语义：包含规则（auto 或 regex）至少命中一条，且不命中任何 excludeRegex 规则时才算规则匹配；无效正则视为不匹配；手动加入与规则匹配为并集；既不手动加入也不匹配任何规则的已展示分组归入「未分类」。
- 文件夹栏与面板需适配桌面端与窄屏（`isMiddleScreen`）；文件夹栏在代理标签内容区顶部吸顶显示。
- 节点卡片延迟数字按钮的悬停打开延迟为 500ms，悬停不足 500ms 移出不打开面板；点击、键盘聚焦与 ArrowDown 立即打开；关闭缓冲保持 250ms。
- 所有新增界面文案需同时提供 zh、en、zh-tw、ru 四种语言，且类型检查通过。

# 验收示例

- 代理页主标签只显示「代理」「代理提供商」「域名」三项且顺序固定（域名在最右侧），不再出现「策略」「节点」「订阅」标签。
- 「代理」标签数量等于当前可见代理分组全集数量，并与文件夹栏「全部」数量一致；「域名」与「代理提供商」数量分别等于域名分组数与代理提供商数。
- 点击「域名」显示原有域名分组页面及其搜索、添加规则、重启操作；点击「代理提供商」显示原有提供商列表及全部更新按钮。
- 已保存的旧标签值 `policyGroup` 或 `nodeGroup` 在加载后自动回落为「代理」标签并正常显示内容，`domainGroup` 与 `proxyProvider` 保持原选择。
- 文件夹模式启用时，「代理」标签内容区顶部显示吸顶文件夹栏，包含「全部」、内置「策略组」「节点组」及用户新建的文件夹（显示名称与数量，当前项高亮）；「未分类」仅在有未归类分组时显示。
- 点击文件夹栏中的文件夹后，「代理」标签只显示该文件夹匹配的分组；「全部」显示全部分组；策略组与节点组按当前可见分组列表顺序交错显示（与官方 zashboard 一致），策略组以策略组卡片显示，节点组以节点组分组块显示，不再先策略组后节点组。
- 「管理文件夹」按钮可打开管理区（桌面端侧边面板、窄屏对话框），支持新建、重命名、删除前确认、拖拽排序；新建或删除后文件夹栏立即更新。
- 文件夹编辑器支持自动（包含子组/仅含节点）、正则、排除正则三类规则的添加与删除，显示规则自动匹配预览，并支持搜索与勾选/取消手动加入的分组；手动加入与规则匹配取并集，排除正则优先生效，无效正则不匹配任何分组。
- 文件夹配置与当前选中文件夹刷新后保留；管理面板开关在会话内保留；当前选中文件夹不存在时自动回到「全部」。
- 代理设置中提供「文件夹模式」（自动/开启/关闭，默认自动）：自动时分组数超过 20 显示文件夹栏，关闭时隐藏文件夹栏并显示全部分组，开启时始终显示；该项出现在设置可见性列表中。
- 文件夹过滤下，代理页搜索、排序、延迟测试、折叠全部、模式选择与自动刷新仍可用；折叠全部与自动刷新仅作用于当前可见分组；域名与代理提供商标签的既有操作不受影响。
- 类型检查、前端构建、现有服务端测试与新增文件夹匹配测试全部通过。
- 策略组与节点组展开后，节点区域为固定最大高度的内部垂直滚动容器（初始只显示可视区域），所有节点可通过滚动向下查看，页面高度不随分组节点数无限增长。
- 分组顺序与官方 zashboard 一致：在「全部」或任一文件夹中，所有分组按当前可见分组列表（控制器 `GLOBAL.all`）顺序渲染，策略组与节点组按原顺序交错，`GLOBAL`（若显示）位于末尾；双列布局按该顺序奇偶分配到左右列。
- 右键点击仅单个节点卡片触发该节点测速；右键点击分组标题、分组空白、节点间隙等非节点区域不触发任何测速；整组测速仅通过点击分组闪电图标触发，且不会误触折叠/展开。
- 节点卡片延迟数字按钮悬停 500ms 后才打开节点检测面板，悬停未满 500ms 移出不打开；点击延迟数字、键盘聚焦或按 ArrowDown 立即打开并保持原有测速与关闭行为。
