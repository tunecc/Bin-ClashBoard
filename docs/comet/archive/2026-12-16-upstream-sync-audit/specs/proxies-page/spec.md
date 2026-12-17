# 代理页标签与代理文件夹

## 主标签结构

### Requirement: 代理页只保留三个主标签
代理页顶部主标签栏只显示「代理」「代理提供商」「域名」三个标签，顺序固定为 代理 → 代理提供商 → 域名（域名位于最右侧）；不再显示「策略」「节点」「订阅」标签。标签文案来自 i18n：`proxies`、`domainGroup`、`proxyProvider`（zh: 代理/域名/代理提供商；en: Proxies/Domain group/Proxy provider；zh-tw: 代理/域名/代理提供商；ru: Прокси/Группа доменов/Провайдер прокси）。

#### Scenario: 标签栏仅显示三个标签
- **Given** 代理页已加载并获取到代理分组、域名分组与代理提供商数据
- **When** 用户查看主标签栏
- **Then** 标签栏只渲染三个标签，依次为「代理 (N)」「代理提供商 (K)」「域名 (M)」
- **And** 不出现「策略」「节点」「订阅」标签
- 验收：A1

### Requirement: 标签数量
「代理」标签数量等于代理标签当前可见分组全集（`getCurrentProxyGroups` 语义：尊重 `displayGlobalByMode`、隐藏分组设置）的数量，并与文件夹栏「全部」数量一致；「域名」数量等于域名分组数；「代理提供商」数量等于代理提供商列表长度。

#### Scenario: 标签数量与数据一致
- **Given** 当前可见代理分组全集为 31 项、域名分组 15 项、代理提供商 3 项
- **When** 代理页渲染主标签栏与文件夹栏
- **Then** 「代理」标签显示 (31)、「代理提供商」显示 (3)、「域名」显示 (15)
- **And** 文件夹栏「全部」显示 31
- 验收：A2

### Requirement: 域名与代理提供商标签保持既有行为
切换到「域名」标签时显示原有域名分组页面（`ProxyDomainGroupView`）及其搜索、添加规则、重启操作；切换到「代理提供商」标签时显示原有提供商列表（`ProxyProvider`）及全部更新按钮；两者的既有控制栏与渲染逻辑不变。

#### Scenario: 域名与提供商标签
- **Given** 代理页已加载
- **When** 用户点击「域名」标签
- **Then** 显示域名分组页面及域名搜索、添加规则、重启控制
- **When** 用户点击「代理提供商」标签
- **Then** 显示代理提供商列表及全部更新按钮
- 验收：A3

### Requirement: 旧标签持久化值迁移
持久化的 `cache/proxies-tab-show` 若为旧值 `policyGroup` 或 `nodeGroup`，加载时归一化为 `proxies`；`domainGroup` 与 `proxyProvider` 保留原值。默认标签为 `proxies`。

#### Scenario: 旧标签值回落为代理
- **Given** localStorage 中 `cache/proxies-tab-show` 为 `policyGroup` 或 `nodeGroup`
- **When** 应用加载代理页
- **Then** 当前标签为「代理」并正常显示内容
- **And** 若存储值为 `domainGroup` 或 `proxyProvider`，则保持对应标签
- 验收：A4

## 代理标签内容与渲染

### Requirement: 代理标签统一展示策略组与节点组
「代理」标签展示当前可见分组全集：策略组使用 `ProxyGroup`（中屏双列时 `ProxyGroupForMobile`）卡片渲染，节点组使用 `ProxyGroupUnit` 分组块（含单个 `ProxyEmbeddedGroup`）渲染，所有分组按其当前可见分组列表顺序交错显示，不再将节点组统一排在策略组之后；支持现有双列布局设置（`twoColumnProxyGroup`，仅桌面端）。

#### Scenario: 策略组与节点组同屏渲染
- **Given** 当前可见分组中既有策略组也有节点组
- **When** 用户位于「代理」标签且文件夹为「全部」
- **Then** 策略组以卡片显示，节点组以 `ProxyGroupUnit` 分组块显示，且两者按当前可见分组列表顺序交错排列
- 验收：A6

### Requirement: 分组顺序与官方 zashboard 一致
代理标签内所有分组（策略组与节点组）的渲染顺序直接沿用当前可见分组列表顺序（`renderGroups`，即 `proxyGroupList` / 控制器 `GLOBAL.all` 顺序，`GLOBAL` 若显示位于末尾），仅按当前文件夹过滤，不再按策略组/节点组重新排序或把节点组合并到末尾。文件夹切换、搜索过滤保持该相对顺序；双列布局按渲染项索引奇偶分配到左右列，不改变顺序。

#### Scenario: 全部与文件夹中的分组保持控制器顺序
- **Given** 控制器分组顺序中策略组与节点组交错
- **When** 用户在「全部」或任一文件夹中查看代理分组
- **Then** 渲染项顺序等于当前可见分组列表顺序，不出现「先全部策略组再节点组」的重排
- **And** 若显示 `GLOBAL`，其位于分组列表末尾
- **And** 双列布局按该顺序的索引奇偶分配到左右列
- 验收：A29

### Requirement: 分组节点区域内部滚动
策略组卡片（`ProxyGroup`）与节点组块（`ProxyEmbeddedGroup`）展开后，节点区域使用固定最大高度（`max-h-108`，约 27rem）的内部垂直滚动容器；初始仅显示可视区域内的节点，全部节点可通过向下滚动查看，页面高度不随分组节点数量无限增长。移动端（`ProxyGroupForMobile`）保持同样的内部滚动行为。

#### Scenario: 长节点列表在固定高度内滚动
- **Given** 某个策略组或节点组包含超过一屏可视数量的节点
- **When** 用户展开该分组
- **Then** 节点区域高度不超过固定最大高度，出现内部垂直滚动，页面不被全部节点撑高
- **When** 用户在该节点区域内向下滚动
- **Then** 可以访问该分组的全部节点
- 验收：A13

### Requirement: 延迟测试触发范围
右键延迟测试仅作用于单个节点卡片（`ProxyNodeCard`）：在节点卡片上右键触发该节点的延迟测试。在分组标题、分组空白、节点间隙、分组容器等非节点区域右键不触发整组或任何节点的延迟测试。整组延迟测试只能通过点击分组标题区域的闪电图标（`LatencyTag`）触发；点击闪电图标触发整组延迟测试，且不触发展开/折叠分组或打开移动端面板。

#### Scenario: 右键仅测试单个节点
- **Given** 代理页显示一个展开的策略组
- **When** 用户在某个节点卡片上右键
- **Then** 仅触发该节点的延迟测试
- **When** 用户在分组标题、分组空白或节点之间的间隙上右键
- **Then** 不触发整组延迟测试，也不触发任何节点延迟测试
- **When** 用户点击分组标题区域的闪电图标
- **Then** 触发整组延迟测试，且分组展开/折叠状态不变
- 验收：A14

### Requirement: 节点延迟检测面板悬停延迟
节点卡片上的延迟数字按钮（`NodeDiagnosticsBadge`）在鼠标悬停时延迟 500ms 后才打开节点检测面板；悬停不足 500ms 即移出时取消打开，不显示面板。鼠标移出后沿用既有 250ms 关闭缓冲。点击延迟数字仍立即打开面板并触发该节点延迟重测；键盘聚焦（Tab）或按下 ArrowDown 立即打开面板。分组标题 `LatencyTag` 的历史延迟记录 tooltip 保持悬停约 1000ms 显示不变。

#### Scenario: 悬停延迟打开与移出取消
- **Given** 代理页显示节点卡片且节点检测面板未打开
- **When** 鼠标移入节点卡片延迟数字按钮并停留 500ms
- **Then** 节点检测面板打开并锚定到该按钮
- **When** 鼠标移入后不足 500ms 即移出
- **Then** 不打开节点检测面板
- **When** 用户点击该按钮，或通过键盘聚焦/按下 ArrowDown
- **Then** 立即打开节点检测面板，点击同时触发该节点延迟重测
- 验收：A31

### Requirement: 既有代理操作在文件夹过滤下保持可用
代理页搜索（`proxiesFilter`）、排序、延迟测试全部、折叠全部、模式选择（`modeSelect`，在代理标签显示）与自动刷新保持可用。折叠全部的目标与自动刷新候选分组仅覆盖当前可见分组；域名与代理提供商标签的既有操作不受影响。

#### Scenario: 文件夹过滤下的既有操作
- **Given** 用户选中某个文件夹过滤代理分组
- **When** 用户执行搜索、排序、延迟测试、折叠全部或修改模式
- **Then** 操作作用于当前显示的分组且结果正确
- **And** 自动刷新只针对当前可见分组安排
- 验收：A11

## 代理文件夹

### Requirement: 文件夹数据模型与持久化
文件夹状态持久化在 localStorage 键 `config/proxy-folders`，结构为 `{ folders: Folder[], activeId: string, seeded: boolean }`；`Folder` 包含 `id`、`name`、`icon?`、`order`、`rules`、`manualIncludes`；`FolderRule` 为 `{type:'auto', value:'nodeOnly'|'hasGroup'}`、`{type:'regex', pattern}` 或 `{type:'excludeRegex', pattern}`。首次使用时写入内置文件夹：`builtin-strategy`（名称 `folder_builtin_strategy`，规则 auto hasGroup）与 `builtin-nodes`（名称 `folder_builtin_nodes`，规则 auto nodeOnly），并标记 `seeded: true`。管理面板开关持久化在 sessionStorage `cache/folder-manager-open`。当前选中文件夹不存在时自动回到虚拟「全部」。

#### Scenario: 首次种子与刷新保留
- **Given** localStorage 中没有文件夹配置
- **When** 首次打开代理页并刷新页面
- **Then** 文件夹栏包含内置「策略组」「节点组」文件夹
- **And** 用户新建、重命名、排序后的文件夹及当前选中项在刷新后保留
- **And** 若当前选中文件夹被删除或不存在，则回到「全部」
- 验收：A9

### Requirement: 文件夹匹配规则
匹配全集为代理标签当前可见分组全集。自动规则 `nodeOnly`：分组的 `all` 非空且其成员中没有任何成员属于该全集（即仅含节点）；否则为 `hasGroup`。`regex` 与 `excludeRegex` 对分组名称执行 `new RegExp(pattern).test(groupName)`，无效正则或空 pattern 视为不匹配。规则组合：至少一条包含规则（auto 或 regex）命中且没有任何 `excludeRegex` 命中时规则匹配。手动加入（`manualIncludes`）与规则匹配取并集；既未手动加入也不匹配任何规则的已展示分组归入「未分类」。文件夹计数为匹配该文件夹的分组数量。

#### Scenario: 自动、正则与排除规则
- **Given** 分组 `Main` 的成员包含子分组 `HK Manual`，分组 `HK Manual` 的成员均为节点
- **When** 使用内置策略组（auto hasGroup）与节点组（auto nodeOnly）文件夹
- **Then** `Main` 归入策略组，`HK Manual` 归入节点组
- **When** 文件夹添加正则 `^HK` 与排除正则 `Manual$`
- **Then** `HK Manual` 不匹配该文件夹，名称以 HK 开头且不以 Manual 结尾的分组匹配
- **When** 正则 pattern 为非法表达式
- **Then** 该规则不匹配任何分组
- **When** 分组被手动加入文件夹
- **Then** 即使不满足规则也归入该文件夹
- 验收：A8

### Requirement: 吸顶文件夹栏
文件夹模式启用且位于「代理」标签时，内容区顶部显示吸顶文件夹栏：依次显示「全部」（虚拟项，数量为分组全集数）、按 `order` 排序的各文件夹（图标、名称、数量、当前高亮）以及有未分类分组时显示的「未分类」（数量为未分类分组数）；右侧为「管理文件夹」按钮。内置文件夹名称通过 `folder_builtin_*` i18n 键显示。点击文件夹后「代理」标签只显示匹配该文件夹的分组，点击「全部」显示全部分组。

#### Scenario: 文件夹栏显示与切换
- **Given** 文件夹模式启用且当前位于「代理」标签
- **When** 用户查看内容区顶部
- **Then** 显示「全部」、内置「策略组」「节点组」及用户文件夹，各项显示名称与数量，当前项高亮
- **And** 仅当存在未分类分组时显示「未分类」
- **When** 用户点击某文件夹
- **Then** 内容区只显示该文件夹匹配的分组
- **When** 用户点击「全部」
- **Then** 内容区显示全部分组
- 验收：A5

### Requirement: 文件夹管理面板与编辑器
点击「管理文件夹」按钮切换管理区：桌面端为侧边面板（`FolderManagerPanel`，宽度随开关变化），窄屏（`isMiddleScreen`）为 `DialogWrapper` 对话框。面板列出文件夹（可拖拽排序、显示数量、编辑按钮）与底部新建文件夹输入（空名称不可创建）。编辑器支持：修改名称（内置名称显示为翻译文本）、删除文件夹（先 `confirm` 确认，文案含文件夹名）、添加/删除规则、切换规则类型（auto/regex/excludeRegex）与自动规则值（hasGroup/nodeOnly）、输入正则 pattern、显示自动匹配预览（数量与名称徽标，无匹配提示）、搜索与勾选/取消手动加入分组（手动加入数量显示）。新建或删除后文件夹栏立即更新。

#### Scenario: 管理、新建、编辑与删除
- **Given** 文件夹模式启用
- **When** 用户点击「管理文件夹」
- **Then** 桌面端显示侧边面板，窄屏显示对话框
- **When** 用户输入名称并新建文件夹
- **Then** 文件夹栏立即出现该文件夹
- **When** 用户在编辑器中修改名称、增删规则或勾选手动加入
- **Then** 预览与文件夹数量立即更新，文件夹栏同步更新
- **When** 用户删除文件夹并确认
- **Then** 文件夹从列表与文件夹栏移除，若当前选中则回到「全部」
- 验收：A7

### Requirement: 文件夹模式设置
代理设置中提供「文件夹模式」下拉设置（`proxyFolderMode`，存储键 `config/proxy-folder-mode-setting`，默认 `FOLDER_MODE.AUTO`），选项为自动/开启/关闭，并注册到 `SETTINGS_CATEGORIES` 代理分类（`proxySettings.proxyFolderMode`）以便出现在设置可见性列表。自动模式下代理标签分组全集数量大于 20（`FOLDER_MODE_AUTO_THRESHOLD`）时启用文件夹模式；开启时始终启用；关闭时隐藏文件夹栏且不按文件夹过滤。

#### Scenario: 文件夹模式自动、开启与关闭
- **Given** 文件夹模式为自动
- **When** 分组全集数量大于 20
- **Then** 显示文件夹栏并按文件夹过滤
- **When** 分组全集数量不超过 20
- **Then** 隐藏文件夹栏并显示全部分组
- **When** 文件夹模式设为开启
- **Then** 始终显示文件夹栏
- **When** 文件夹模式设为关闭
- **Then** 隐藏文件夹栏并显示全部分组
- 验收：A10

## 检查

### Requirement: 构建与测试通过
`pnpm type-check`、`pnpm build`、`pnpm test`（现有服务端测试与新增 `server/test/proxy-folders.test.mjs` 文件夹匹配测试）全部通过。

#### Scenario: 项目检查通过
- **Given** 实现完成
- **When** 运行类型检查、前端构建与服务端测试
- **Then** 所有命令成功退出
- 验收：A12
