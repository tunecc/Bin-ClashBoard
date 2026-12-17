# 目标

参考官方 zashboard（`/Users/tune/Develop/zashboard/zashboard`，3.30.0）的左侧栏与连接页标签实现，将 Fork 的左侧导航 UI、切换动画和连接页状态标签升级为官方样式与动效：

- 左侧栏导航改为官方 `NavMenu`：带滑动胶囊指示器（`.nav-indicator`），点击导航项时图标播放对应动效，折叠态仅显示图标并在悬停时显示右侧 tooltip。
- 左侧栏折叠/展开使用官方宽度与内边距过渡曲线，过渡结束后重新同步指示器位置；折叠态统计卡片改为官方紧凑纵向卡片样式。
- 连接页状态标签（活跃 / 已关闭）改用官方 `SegmentedControl` 风格：`nav-item` 按钮、滑动指示器、选中项显示连接计数。

# 范围

## 目录结构

### 新建

- `src/components/common/NavMenu.vue`：从官方移植的导航菜单组件，适配 Fork 的 `ROUTE_ICON_MAP`、`useTooltip` 和路由；负责渲染 `.nav-menu` / `.nav-item`、滑动 `.nav-indicator`、图标动效 class 与折叠态 tooltip，并通过 resize observer 与暴露的 `syncIndicator` 保持指示器对齐。
- `src/components/common/SegmentedControl.vue`：从官方移植的横向分段标签控件，支持 `v-model`、`options`（label / count / icon / suffixIcon）、`block` 模式、滑动 `.nav-indicator` 与 `reselect` 事件。
- `src/helper/sidebarStats.ts`：从官方 `sidebar-stats.ts` 适配 Fork 数据源（`activeConnections`、`downloadSpeed`、`uploadSpeed`、`memory`、`downloadTotal`、`uploadTotal`），提供折叠态 `sidebarStatItems`、展开态 `sidebarStatGrid` 与 tooltip 文案 `statTipOf`；同时在 `src/helper/utils.ts` 补充 `prettySpeedHelper`。

### 修改

- `src/components/sidebar/SideBar.vue`：用 `NavMenu` 替换 daisyUI `ul.menu` 列表；外层容器采用官方 `transition-[width,padding] duration-320 ease-[cubic-bezier(0.34,0.1,0.2,1)]` 与 `@transitionend` 同步指示器；保持 Fork 的折叠统计开关、`OverviewCarousel` 显示条件和后端/版本区域。
- `src/components/sidebar/VerticalInfos.vue`：改用官方 `sidebar-stats-card` / `sidebar-stat-cell` 结构、图标、数值、单位与总量，并保留 Fork 的 tooltip 交互。
- `src/components/sidebar/SidebarButtons.vue`：按钮样式对齐官方 `btn btn-circle btn-sm`，保留 Fork 的后端选择弹窗与折叠切换行为。
- `src/components/sidebar/CommonCtrl.vue`：展开态统计改用官方 `SidebarStatistics` 2 列网格卡片，保留下方 `BackendSwitch`、`SidebarButtons` 与 `BackendVersion`。
- `src/components/sidebar/ConnectionTabs.vue`：改用 `SegmentedControl` 渲染 `CONNECTION_TAB_TYPE`（活跃 / 已关闭），保留选中项计数与 `horizental` 属性映射到 `block` 的行为。
- `src/assets/main.css`：补充官方全局 `.nav-menu` / `.nav-item` / `.nav-indicator` / `.nav-item-count` 基础样式，以及 `.nav-indicator-ready` 过渡、`.nav-item` 颜色过渡和 `prefers-reduced-motion` 处理。

### 明确不建

- 不改动其他页面的 daisyUI `tabs-box` 标签（代理页、规则页、设置页、连接工作区顶部「连接 / 路由」标签与视图切换按钮）。
- 不改动连接数据逻辑、`CONNECTION_TAB_TYPE` 枚举值、连接设置面板、路由结构或后端配置。
- 不引入新依赖；不修改官方参考目录。
- 不修改此前已归档 change 的历史文件。

# 关键决定

- 左侧导航与连接页标签都沿用官方同一套 `.nav-menu` / `.nav-item` / `.nav-indicator` 视觉与动画机制：指示器用 `translate3d` + width/height 过渡，在激活项变化、侧栏折叠和容器尺寸变化时重新测量；首次渲染通过 `requestAnimationFrame` 添加 `nav-indicator-ready`，避免初始跳入。
- 图标动效按官方 `ICON_MOTION` 映射（代理 Globe → `motion-spin-y`、连接 ArrowsRightLeft → `motion-swap`、日志 DocumentText → `motion-flip`、规则 Swatch → `motion-fan`、设置 Cog6Tooth → `motion-gear`、概览 CubeTransparent → `motion-cube`），点击时添加 `is-playing`，`animationend` 后移除；`prefers-reduced-motion` 下不播放。
- 侧栏折叠态导航项为 40×40 图标按钮，悬停 tooltip 使用 Fork 现有 `useTooltip` 的 `placement: 'right'`。
- 连接页保持 Fork 现有「活跃 / 已关闭」两个标签语义，仅将外观与切换动画对齐官方 `SegmentedControl`；选中标签显示 `renderConnections / connections` 计数，未选中不显示计数，与官方一致。
- 折叠态与展开态统计卡片采用官方紧凑样式，数据仍来自 Fork 现有 store；速度格式采用官方 `prettySpeedHelper`（小于 1000 时显示 kB/s 小数），内存仍使用二进制单位。

# 非目标

- 不改变路由切换动画（`slide-left` / `slide-right` / `fade`）和移动端 dock。
- 不重构代理页、连接页、设置页的布局与功能。
- 不引入跨设备同步、设置项持久化变更或新的快捷键。
- 不处理与导航/连接标签无关的样式或逻辑。

# 验收示例

- A1：左侧栏导航渲染 `.nav-menu` 与 `.nav-item`，激活项带 `aria-current="page"`，`.nav-indicator` 位于激活项位置并带 `nav-indicator-ready`；切换路由后指示器通过 CSS 过渡移动到新项，位置与尺寸匹配激活项。
- A2：点击导航项时对应图标添加 `is-playing` 并播放对应 keyframes 动画（代理旋转、连接左右移动、日志翻转、规则扇动、设置齿轮旋转、概览立方体），动画结束后移除 class；开启 `prefers-reduced-motion` 时不播放动画。
- A3：侧栏折叠时导航项为 40×40 图标按钮，悬停显示右侧名称 tooltip；折叠/展开使用 320ms 官方曲线过渡，过渡结束后指示器重新对齐；折叠态统计卡片按官方纵向卡片显示连接数、下载/上传速度与总量、内存。
- A4：连接页状态标签渲染为 `role="tablist"` 的 `.nav-menu.nav-menu-horizontal`，两个标签为 `.nav-item` 且选中项 `aria-selected="true"`；选中项显示连接计数，指示器带过渡并随切换/容器尺寸变化移动到当前标签；点击同一标签不重复切换。
- A5：`corepack pnpm run type-check`、`corepack pnpm run build`、`node --test --test-skip-pattern="isolated Mihomo probe" server/test/*.test.mjs` 通过，并在隔离浏览器中验证上述指示器位置、动效 class 与连接标签切换。
