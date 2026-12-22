# 目标

代理页向下滚动、代理提供商卡片的 sticky header 进入悬浮（stuck）状态时，卡片顶部仍要呈现可见的圆角矩形：顶部左右角保持项目统一的 `--app-radius-panel` 面板圆角，不再表现为从上边缘直接铺开的直角带状边缘。

# 范围

## 目录结构

### 修改

- `src/assets/main.css`：为 `.collapse-motion-sticky.collapse-motion-stuck > .collapse-motion-header` 增加与连接页设置悬浮窗一致的表层轮廓（细边框，必要时配合阴影），让顶部圆角在 stuck 状态可见；保持圆角值、定位与层级不变。
- `docs/comet/changes/sticky-header-top-radius/`：本 change 的 brief、验收与正式规格产物。

### 关联能力

- `proxy-layout`：沿用 `docs/comet/specs/proxy-layout/spec.md` 中「悬浮面板与代理提供商顶部圆角」的既有约定。

# 非目标

- 不改变 sticky header 的 `position`、`top`、`z-index`、尺寸与钉住/取消钉住时机。
- 不改变点击、折叠、滚动、节点虚拟列表、拖拽排序等交互行为。
- 不调整 `--app-radius-panel` 等全局圆角变量，也不修改连接页设置悬浮窗。
- 不改变非 stuck 状态下的代理提供商卡片外观；新增轮廓只在 stuck 状态出现。

# 决策与约束

- 根因：stuck 时 header 贴在滚动容器顶部，顶部圆角切角区域露出的是卡片内容区的 `base-100` 背景，与 header 同色；header 顶部没有可见边界，圆角在视觉上退化为直角。
- 处理：沿用连接页设置悬浮窗的表层语言（`bg-base-100` + 细边框 + 阴影），为 stuck header 增加低对比度 1px 边框，使顶部圆弧轮廓可见。
- 边框宽度常驻 1px 但默认透明，进入 stuck 时淡入，避免布局跳动；与既有底部发丝线/阴影合并，不出现双线。
- 不改变滚动容器顶部裁切，也不改变 header 与内容的前后层级。

# 验收示例

- 在代理提供商标签下向下滚动，使代理提供商卡片 header 进入 stuck 悬浮状态时，header 顶部左右角仍为使用 `--app-radius-panel` 的可见圆角矩形，顶部不再呈直角边缘。
- 新增轮廓只在 stuck 状态可见；退出 stuck 后恢复当前外观，不影响非 sticky 的代理提供商卡片和其他 CollapseCard。
- sticky 钉住、层级、点击、折叠、滚动与节点虚拟列表行为保持不变。
- 项目构建与类型检查通过，并在实际浏览器中完成 stuck 状态顶部圆角可见性的视觉核对。
