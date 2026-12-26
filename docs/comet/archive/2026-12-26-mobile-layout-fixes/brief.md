# 目标

修复 Bin-ClashBoard 在移动端（视口宽度 ≤768px，使用提供的 `bin-clashboard-settings.json` 配置）出现的显示问题：代理页文件夹顶栏错位遮挡、移动端双列分组卡片头部徽标溢出与节点名硬裁切、固定顶部工具栏内容透出，以及代理提供商高卡片入场动画导致的整块空白。

## 事实调查结论

- 复现环境：目标实例 `http://192.168.8.5:9094/`（构建自当前 HEAD `c5ea7516`），配置使用用户提供的 `bin-clashboard-settings.json`（`two-columns=true`、`proxy-folder-mode-setting=auto`、`scroll-animation-effect=true`、`proxy-card-size=small`、`language=zh-TW` 等）；以 393×852、375×812 的移动端 UA 与触摸模拟在无头 Chrome 中复现。
- 文件夹顶栏（`src/components/proxies/folders/FolderTopBar.vue`）移动端内联 `top: ctrlsBottom - 1`（约 101px）。而代理页滚动容器在移动端已有 `padding-top = ctrlsBottom`（`usePaddingForViews`）；实测 sticky 最小位置 = 滚动容器 padding-top + 内联 top，导致顶栏初始渲染在 y≈203px，与第一行分组卡片（y=166..260）重叠；滚动后顶栏停在 y≈203px，而固定工具条底部在 102px，中间约 100px 区域内容从顶栏上方穿过。
- 移动端双列分组卡片宽 184px，卡片内宽 167px；头部元信息行（`ProxyGroupHeaderForMobile.vue`）内容 `SELECTOR · 112/259`（约 126px）+ `域名穿透` 按钮（61px）+ 间距超过行宽，导致按钮溢出卡片并被 `overflow-hidden` 裁切、同时压住右上角 40×40 分组图标；当前节点名（`ProxyGroupNow.vue` → `ProxyName.vue`）在 `overflow-hidden whitespace-nowrap` 容器中被硬裁切，无省略号。
- 移动端 `.ctrls-bar`（`src/assets/main.css`）背景为从 `base-100` 到 10% 透明的渐变；滚动时下方内容会从工具条底部/控件间透出（代理、规则、日志、设置页面均可见半行文字）。
- `src/composables/bouncein.ts` 在移动端为卡片初始添加 `scale-85 opacity-0`，由 `useElementVisibility` 判断进入视口后切换为 `bounce-in`。代理提供商默认展开的 `Pt`（182 个节点，布局高度约 12355px）初始可见态被缩放后视觉矩形顶部落到 y≈1154（超出 852 视口），观察器始终判定不可见，卡片保持透明，在首屏留下约 935px 空白直到用户滚动约 300px。
- 既有能力 `proxy-layout` 只约定了移动卡片渲染方式与面板动画；本次新增移动端显示约束，建立新能力 `mobile-layout` 的完整目标规范：`specs/mobile-layout/spec.md`。

# 范围

## 目录结构

### 修改

- `src/components/proxies/folders/FolderTopBar.vue`：修正移动端 sticky `top`，不再叠加固定工具条高度（与滚动容器已有 padding-top 匹配），保留 `isStuck` 视觉切换与桌面端 `-1px` 行为。
- `src/components/proxies/ProxyGroupHeaderForMobile.vue`：双列折叠卡片中隐藏「域名穿透」文字按钮（展开面板头部 `displayContent` 与单列/桌面卡片仍显示）；元信息行允许省略号截断，避免越过分组图标区域。
- `src/components/proxies/ProxyGroupNow.vue`、`src/components/proxies/ProxyName.vue`：移动端当前节点名支持省略号截断（不影响桌面与其他调用方）。
- `src/assets/main.css`：移动端 `.ctrls-bar` 使用不透明背景，滚动时内容不穿透工具条。
- `src/composables/bouncein.ts`：高度超过视口的高卡片跳过入场隐藏态（不添加 `scale-85 opacity-0`），使其进入视口/首屏即正常显示；短卡片保留滚动入场动画。
- `docs/comet/changes/mobile-layout-fixes/`：本 change 的 brief、完整目标规格 `specs/mobile-layout/spec.md` 与验收产物。

### 明确不建

- 不新增移动端专用组件或新依赖。
- 不修改 `/api/storage` 与配置结构，不改动 `bin-clashboard-settings.json`。

# 非目标

- 不改变桌面端（>768px）布局、动画与样式。
- 不调整端口 320px 及以下超窄屏的工具栏换行策略。
- 不修改代理提供商/provider 数据、节点虚拟列表、测速、连接/日志/规则/设置的功能逻辑与文案。
- 不重新设计设置页移动端仅图标菜单、连接页表格横向滚动等既有交互。
- 不改动 `docs/comet/specs/proxy-layout/spec.md` 中既有约定。

# 决策与约束

- 移动端断点沿用 `isMiddleScreen`（`max-width: 768px`）。
- 双列小卡片不承载「域名穿透」文字按钮，与现有下载速度字段的 `!twoColumnProxyGroup || displayContent` 显隐规则一致；展开面板头部继续提供入口。
- 高卡片判定使用元素布局高度与当前视口高度比较（`offsetHeight >= innerHeight` 视为高卡片），不引入额外配置项。
- 验证方式：在 worktree 中构建并启动本地服务（沿用上传配置，后端仍指向 `192.168.8.2:9090`），以移动端 UA 在 393×852、375×812 下核对；无头浏览器截图结果仅作证据，不写入工作区。
- `AGENTS.md` 要求的 `corepack pnpm run deploy:devboard` 目标 `http://192.168.3.22:2048` 当前网络不可达；`192.168.8.5:9094` 无 SSH 凭据。完成后按规则尝试并如实报告部署结果，亲测实例更新方式留待用户确认。

# 验收示例

- A1：移动端代理页文件夹顶栏在页面顶部（scrollTop=0）位于固定工具条下方、保留正常间距且不遮挡第一行分组卡片；向下滚动后吸附在固定工具条正下方（约 101px 处），不出现约 100px 空隙或内容从其上方穿过；桌面端行为不变。
- A2：移动端双列分组卡片头部不再溢出或裁切：类型/计数元信息在空间不足时以省略号截断且不越过右上角分组图标；「域名穿透」按钮在双列折叠卡片中不显示，但在展开面板头部、单列移动卡片与桌面卡片中仍显示且可打开弹窗。
- A3：移动端分组卡片当前节点名称过长时以省略号截断，不再无提示硬裁切。
- A4：移动端固定顶部工具栏（代理、规则、日志、设置等页面）背景不透明，滚动时内容不从工具条控件间透出；桌面端工具栏样式不变。
- A5：代理提供商标签移动端展开的高卡片（高度超过视口，如 `Pt`）进入视口/首屏即正常显示，不再整块透明或留下大段空白；普通短卡片的滚动入场动画保留。
- A6：`corepack pnpm run type-check` 与 `corepack pnpm run build` 通过，并在本地运行实例以移动端 UA（393×852 与 375×812）完成 A1–A5 的浏览器核对。
