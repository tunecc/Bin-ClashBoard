# 目标

同步官方 zashboard 的“策略组重新打开时自动定位到当前选中节点”行为：策略组的选中节点由 Mihomo 内核在 `/proxies` 的 `now` 字段保存；官方在策略组展开、内容就绪、切换策略组以及折叠/面板动画结束后，按当前 `now` 将组内滚动容器定位到选中节点所在行。Fork 当前只依赖 `ProxyNodeCard` 在挂载时调用 `scrollIntoCenter`，在虚拟列表中目标节点尚未挂载时不会触发，导致重新打开大策略组后停留在顶部，看不到当前选中节点。本次将官方定位机制同步到 Fork，并保留 Fork 现有的虚拟列表、渐进加载、按提供商分组与 provider 分类分组等能力。

# 背景与事实

- 官方并非在前端 localStorage 记录选中节点：选中状态来自 Mihomo 内核 `/proxies` 返回的每个策略组 `now` 字段；官方前端只是读取 `proxyGroup.now` 并滚动定位。
- 官方 `src/components/proxies/ProxiesContent.vue` 实现：
  - `scrollNodeIntoView(name)` 在 `props.renderProxies` 中查找目标索引，换算为虚拟列表行号；用真实 DOM 几何 `checkRow` 判断目标行 `missing / visible / off`。
  - 目标行 `off` 时用 `behavior: 'instant'` 居中；`missing`（虚拟列表尚未渲染）时调用 `rowVirtualizer.scrollToIndex(rowIndex, { align: 'center' })`；随后 `correctRow` 用 rAF 在最多 600ms 内校正直到行连续 2 帧可见，监听 `wheel`/`touchstart` 立即取消，避免抢用户手动滚动。
  - `alignActiveRow()` 按 `props.now` 定位；在虚拟行就绪且宽度已测量后执行，`props.name` 变化时重置待定位标记以支持切换策略组；折叠/面板过渡结束时再次执行。
  - 通过 `provide(scrollNodeIntoViewKey, scrollNodeIntoView)` 供节点卡片复用。
- 官方 `ProxyNodeCard.vue` 注入 `scrollNodeIntoViewKey`；右键测速后若按延迟排序，会高亮目标节点并在 `nextTick()` 后调用 `scrollNodeIntoView`，不再依赖 `onMounted` 的 `scrollIntoCenter`。
- 官方通过 `useCollapseTransition` / `provideCollapseTransition` 将折叠或面板动画状态提供给 `ProxiesContent`：`CollapseCard` 在折叠动画期间提供状态，`PanelReveal` 提供 `animating` 状态，过渡结束后重新对齐当前选中节点。
- Fork 现状与缺口：
  - Fork `src/components/proxies/ProxiesContent.vue` 已使用 `@tanstack/vue-virtual` 行虚拟化和 `useCalculateMaxProxies` 渐进加载，但没有官方的 `scrollNodeIntoView` / `alignActiveRow` / `correctRow` / 过渡监听，也没有 `provide(scrollNodeIntoViewKey)`。
  - Fork `src/components/proxies/ProxyNodeCard.vue` 在 `onMounted` 时若 `active` 则延迟 300ms 调用 `scrollIntoCenter(cardRef)`；目标节点所在行未进入虚拟列表视口时卡片根本不会挂载，因此不会触发。右键测速后同样只调用 `scrollIntoCenter(cardRef)`。
  - Fork `src/components/common/CollapseCard.vue` 使用 daisyUI `collapse` 与 `transitionend`，没有提供折叠过渡状态；`src/components/common/PanelReveal.vue` 已有 `animating` 状态但未提供该上下文。
  - Fork 另有 `groupProxiesByProvider` 路径（`ProxiesByProvider.vue`，非虚拟化的按提供商分组网格）与 provider 分类分组路径；同步时需一并保证这些路径不因移除 `ProxyNodeCard` 的挂载滚动而回退。
- 上游参考提交 `cb15575`（`feat: scroll to the active node on expand and fix node scroll positioning`）即为此行为。

# 范围

## 目录结构

### 修改

- `src/components/proxies/ProxiesContent.vue`：同步官方选中节点行定位与滚动校正逻辑，适配 Fork 的虚拟列表、`maxProxies` 渐进加载、`renderAll` 与 provider 分类分组模板；在内容就绪、分组切换和折叠过渡结束时定位 `props.now`，并向下提供 `scrollNodeIntoView`。
- `src/components/proxies/ProxyNodeCard.vue`：接入 `scrollNodeIntoView`，移除 `onMounted` 的 `scrollIntoCenter` 兜底；右键测速后按延迟排序时改为在排序后调用 `scrollNodeIntoView` 并保留高亮提示，避免与新的定位逻辑重复或冲突。
- `src/components/proxies/ProxiesByProvider.vue`：保证 `groupProxiesByProvider` 非虚拟化路径在策略组展开/重新打开时也能定位当前选中节点，不破坏现有按提供商分组、折叠、测速与选择行为。
- `src/components/common/CollapseCard.vue`：基于现有 daisyUI 折叠与 `transitionend` 提供折叠过渡状态，供内部 `ProxiesContent` 在展开动画结束后重新对齐；保留现有折叠样式和 `showContent` 卸载行为。
- `src/components/common/PanelReveal.vue`：将已有 `animating` 状态通过统一上下文提供给移动端面板内的 `ProxiesContent`。
- `src/composables/proxiesScroll.ts`：在策略组切换或当前选中节点变化时，确保渐进加载范围覆盖当前选中节点（如实现需要），不破坏原有无限加载/窗口缩放行为。

### 新建

- `src/composables/use-collapse-transition.ts`：同步官方的 `provideCollapseTransition` / `useCollapseTransition` 过渡上下文。
- `src/helper/proxies-scroll.ts`：同步 `scrollNodeIntoViewKey` 及延迟测速高亮共享状态（或等价的共享定位辅助），供 `ProxiesContent` 与 `ProxyNodeCard` 使用。

### 明确不建 / 不做

- 不把策略组选中节点改为前端 localStorage/IndexedDB 持久化；选中状态仍以内核 `/proxies` 返回的 `now` 为准。
- 不引入官方整套折叠动画/样式（`useCollapseMotion`、官方 `CollapseCard` CSS）或改动 Fork 现有 daisyUI 折叠与 `PanelReveal` 动画；只补充定位所需的过渡状态上下文。
- 不修改官方源码目录，不修改延迟测速、搜索过滤、隐藏分组、文件夹/标签、拖拽排序、provider 分类分组与虚拟列表/渐进加载的既有语义。
- 不新增“记住上次滚动条位置”功能；定位依据是当前选中节点所在行，而非上次滚动位置。

# 非目标

- 不改变 Mihomo 内核保存策略组选中节点的机制，也不新增选中节点的前端持久化。
- 不改变策略组选择请求、后端切换、代理页文件夹/标签、搜索过滤、节点延迟测速和 provider 分类/拖拽/折叠功能。
- 不要求完全照搬官方折叠动画或视觉样式；只同步选中节点自动定位的用户可见行为及必要的定位辅助。
- 不在当前节点被搜索/过滤/隐藏而从渲染列表移除时强行滚动到不存在的位置。

# 验收示例

- A1：桌面端在「代理」标签展开任一策略组，或收起后重新打开时，如果当前选中节点所在行不在组内滚动容器的可视区域，列表自动滚动使该行进入可视区域并尽量居中；目标行原本可见时保持当前滚动位置不跳动。
- A2：大策略组中当前选中节点位于虚拟列表初始未渲染的较远行（包括超过首屏/渐进加载初始范围）时，重新展开策略组仍能正确定位到该节点所在行，而不是停留在列表顶部。
- A3：移动端点击策略组卡片打开面板，以及关闭后再次打开时，同样定位到当前选中节点；面板打开动画结束后位置仍保持正确，不出现错误跳动或空白偏移。
- A4：自动定位进行中用户主动使用滚轮或触摸滚动时，立即停止自动校正，不抢夺用户滚动；选中节点被搜索/过滤/隐藏而不在渲染列表时不做无意义滚动且不报错。
- A5：在同一内容实例内切换策略组（如连锁/嵌套弹窗导致 `name`/`now` 变化）时，重新对齐到新策略组的当前选中节点；`groupProxiesByProvider` 按提供商分组的非虚拟化路径展开/重新打开时也能定位当前选中节点。
- A6：右键节点测速后，在按延迟升序/降序排序使节点位置变化时，列表定位到该节点并保留高亮提示；不出现旧 `scrollIntoCenter` 与新定位重复滚动。
- A7：保留 Fork 既有虚拟列表、渐进加载、窗口缩放列数重排、provider 分类分组/拖拽/折叠、延迟测速与节点选择行为；`pnpm type-check`、`pnpm build`、现有服务端测试通过，并在隔离浏览器中验证桌面端与移动端重新打开策略组的定位效果。
