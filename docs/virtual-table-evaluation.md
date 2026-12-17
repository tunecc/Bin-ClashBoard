# VirtualTable 统一评估报告

> 评估对象：官方 `zashboard` 的 `src/components/common/VirtualTable.vue` 与 Fork `Bin-ClashBoard` 现有表格/列表实现。
> 结论仅作为后续演进依据；本次 change 不迁移 Rules、Logs、Overview、Connections 的表格实现。

## 1. 结论摘要

- **不建议在本轮直接统一替换**。Fork 各页面已经基于 `@tanstack/vue-table` / `@tanstack/vue-virtual` 形成了贴合自身交互的实现，强行迁移到官方 `VirtualTable` 会丢失现有能力或需要先把 `VirtualTable` 扩展成新的通用组件。
- **可优先复用/对齐的仅是样式与基础行为**：表头吸顶、表体斑马纹、空状态、行点击、右键复制、`tableSize` 映射、排序状态持久化。这些可以在各页面逐步对齐，不要求先抽出统一表格组件。
- **真正适合抽取统一抽象的只有 Logs / Rules 这类“虚拟滚动卡片列表”**。它们目前共用 `VirtualScroller.vue`，但业务形态是可变高度卡片而非表格；即使统一，也应继续保留 `VirtualScroller` 的 `measureElement` 动态高度能力，不能套用官方固定行高的 `<table>`。
- **Connections 表格应保持独立实现**。它包含列宽拖拽、列固定（pinning）、分组/展开、列顺序、右键复制、GeoIP 列和搜索高亮，官方 `VirtualTable` 目前不具备这些能力。
- **Overview 的 ConnectionHistory 是轻量聚合表**，复用 `VirtualTable` 的收益有限，且其列定义依赖聚合类型动态生成，保持现状更稳妥。

## 2. 现有实现盘点

| 页面/组件 | 当前实现 | 数据与滚动方式 | 关键能力 |
| --- | --- | --- | --- |
| Rules (`RulesPage.vue`) | `VirtualScroller` + `RuleCard`（另有非虚拟滚动分支） | `renderRules`，`estimateSize = 84`，`measureElement` 动态测量 | 规则搜索/过滤、规则集 provider、规则命中卡片、展开动画样式 |
| Logs (`LogsPage.vue`) | `VirtualScroller` + `LogsCard` | `renderLogs`，`estimateSize = 64`（移动端 96） | 日志过滤、正则隐藏、搜索高亮 |
| Connections (`ConnectionTable.vue`) | 自定义 TanStack Table + `@tanstack/vue-virtual` | 固定行高 36，手动 `translateY` 虚拟行 | 列宽拖拽/列顺序、列固定、分组展开、排序持久化、右键复制、GeoIP 列、搜索高亮 |
| Overview ConnectionHistory (`ConnectionHistory.vue`) | 内联 TanStack Table + `@tanstack/vue-virtual` | 固定行高 36，聚合数据 | 按来源/目标/进程/出站聚合、排序持久化、统计卡片、清理历史 |
| Connections 卡片列表 (`ConnectionCardList.vue`) | `VirtualScroller` + `ConnectionCard` | 可变高度卡片 | 移动端/卡片模式 |
| Proxies (`ProxiesContent.vue`) | `useVirtualizer` 自定义布局 | 代理组/节点列表 | 代理组过滤、搜索高亮、策略组展开动画 |

## 3. 官方 `VirtualTable` 能力

官方 `VirtualTable.vue` 是一个基于 TanStack Table + TanStack Virtual 的表格封装：

- 固定 `estimateSize`（默认 36）与 `overscan`（默认 24），通过 `paddingTop` / `paddingBottom` 撑开滚动高度。
- 表头 `sticky top-0`、斑马纹、`table-xs` / `table-sm` 映射、`table-glass` 与背景模糊样式。
- 排序状态通过 `sortingKey` 持久化，支持 `initialSorting`。
- 支持 `columnVisibility`、`rowClass`、`tableClass`、`rowClick`。
- 空数据展示 `noData`。
- 单元格右键复制（字符串/数字），支持 `meta.noCellTitle` 控制 `title`。
- 不支持：列宽拖拽、列固定、列分组/展开、行多选、动态行高（未调用 `measureElement`）、自定义虚拟行样式、单元格级右键菜单。

## 4. 与 Fork 现有实现的差异

### 4.1 Rules / Logs

- Fork 使用 `VirtualScroller`，已包含 `measureElement` 动态高度测量、页面 padding 处理、空内容提示。
- 官方 `VirtualTable` 面向表格行，固定行高，不能直接承载 `RuleCard` / `LogsCard` 的卡片布局。
- 本次已为 Rules/Logs 卡片补上搜索高亮（`HighlightText`），与官方搜索高亮行为对齐，但不改变列表/虚拟滚动实现。

### 4.2 Connections

- Fork `ConnectionTable.vue` 已经使用 TanStack Table，并额外实现：
  - `tableWidthMode`（自动/手动宽度）与列宽拖拽；
  - Host/SniffHost 列固定；
  - 按列分组、展开/折叠；
  - 列顺序、排序、列宽、分组、展开状态持久化；
  - 右键复制、行点击详情、搜索高亮、GeoIP 列。
- 官方 `VirtualTable` 的固定行高虚拟化无法直接覆盖手动列宽与分组场景；迁移会带来明显功能回退风险。

### 4.3 Overview ConnectionHistory

- 已是 TanStack Table + 虚拟滚动，列定义随聚合类型动态变化，交互简单。
- 与官方 `VirtualTable` 的差异主要在样式与排序持久化 key；复用封装收益低，且会引入跨页面耦合。

## 5. 收益、成本与风险

### 潜在收益

- 统一表头、空状态、排序图标、行悬停/斑马纹等基础视觉。
- 减少各页面重复的 TanStack Virtual 配置代码（约几十行/页）。
- 统一排序持久化与右键复制的实现。

### 成本与风险

- **功能回退风险高**：Connections 的列宽/固定/分组/展开能力官方组件没有，需大幅扩展 `VirtualTable` 才能迁移。
- **动态高度不匹配**：Rules/Logs 使用卡片布局和 `measureElement`，官方固定行高表格无法直接替代。
- **行为差异**：官方 `VirtualTable` 的右键复制、空状态文案、单元格 `title` 规则与 Fork 现有实现不完全一致，需要逐页验收。
- **回归面大**：四个页面涉及排序持久化 key、列可见性、响应式尺寸、移动端布局与无障碍交互，迁移需要完整回归测试。
- **收益有限**：Fork 已复用 TanStack 生态，重复代码主要是少量配置与样式，抽取收益不足以抵消迁移成本。

## 6. 推荐顺序

1. **保持现状，不做迁移**（本轮已确认范围）。
2. 如后续继续收敛，可按以下低风险顺序：
   - 先抽取共享的表格样式类/常量（表头 sticky、空状态、排序图标、table size 映射），不改变 DOM 与虚拟化逻辑；
   - 再评估将 Overview ConnectionHistory 切换到共享表格封装（其列和交互最简单）；
   - Rules / Logs 继续使用 `VirtualScroller`，仅统一空状态、卡片间距与测量逻辑；
   - Connections 保持独立实现，最多复用共享样式与单元格复制工具函数；
   - 最后再评估是否需要扩展 `VirtualTable` 支持动态行高、列宽拖拽与列固定，只有明确需要跨页面复用时才推进。

## 7. 后续验证建议

若未来推进统一，至少覆盖：

- Rules / Logs 大量数据滚动时的行高测量、滚动位置与过滤后重排；
- Connections 手动列宽拖拽、列固定、分组展开、排序与列顺序持久化；
- Overview ConnectionHistory 聚合类型切换后的列定义与排序；
- 移动端布局、`prefers-reduced-motion`、键盘/屏幕阅读器基础可用性；
- 表格背景模糊、透明主题与自定义 CSS 下的视觉一致性。
