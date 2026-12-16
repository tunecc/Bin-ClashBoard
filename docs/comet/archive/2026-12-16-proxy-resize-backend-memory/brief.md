# 目标

1. **代理节点在窗口缩放与移动端布局中的表现对齐原版 zashboard**：参考 `/Users/tune/Develop/zashboard/zashboard`（仅作实现参考），解决窗口缩放时节点列表生硬重排、移动端仍显示桌面节点网格、移动端分组面板展开/收起时列表 reflow 的问题。
2. **记住上次使用的后端配置**：修复关闭面板/网页后重新打开时，后端选择被重置为列表第一个后端的问题；对齐原版“上次选择的后端在下次打开时仍然生效”的行为，同时保留本 Fork 的服务端配置快照能力。

# 范围

## 目录结构

### 新建

- `src/components/common/PanelReveal.vue`：从原版移植的移动端分组面板揭示动画组件，基于固定面板几何 + clip/transform WAAPI 动画，避免动画过程中内容列表 reflow；在 Fork 中适配遮罩层，保留 reduced-motion 处理。
- `src/helper/panelMotion.ts`：移植原版 `panel-motion.ts` 的采样/缓动函数，为 `PanelReveal` 提供运动轨迹。
- `src/components/proxies/ProxyGroupHeaderForMobile.vue`：适配 Fork 字段（隐藏分组、延迟测试、当前节点、流量、图标等）的移动端分组头部，供折叠卡片与展开面板共用。
- `src/helper/storageSnapshot.ts`：从 `persistentStorage.ts` 抽出的纯函数快照稳定化/合并逻辑，便于 Node 测试覆盖；负责本地与远端 `setup/api-list`、`setup/active-uuid` 的优先级合并。
- `server/test/storage-snapshot.test.mjs`：覆盖后端选择记忆、快照合并与回退规则的单元测试。
- `server/test/proxy-layout.test.mjs`：覆盖代理渲染项在移动端展开为移动卡片的纯逻辑测试。

### 修改

- `src/views/ProxiesPage.vue`：中间屏幕（`<=768px`）且双列代理组设置开启时，所有代理组（包括 `nodeBlock` 节点组）统一走移动端分组卡片，而不是让节点组绕过 `renderComponent` 继续渲染内联桌面节点网格；桌面端保持现有双列/单列容器与文件夹逻辑。
- `src/components/proxies/ProxyGroupForMobile.vue`：改用 `PanelReveal` + `ProxyGroupHeaderForMobile` 替代现有 `transition-[width,transform,max-height]` 与 `cardStyle` 动画；保留 Fork 的隐藏分组、延迟测试、节点选择、规则穿透、provider 分组等行为；面板内容宽度在打开/关闭期间保持稳定，不随动画宽度变化触发布局重排。
- `src/components/proxies/ProxiesContent.vue`、`src/components/proxies/ProxyNodeGrid.vue`、`src/components/proxies/ProxyEmbeddedGroup.vue`：普通节点网格按原版 `ProxiesContent` 的方式，根据容器实测宽度计算列数并对行使用 `@tanstack/vue-virtual` 虚拟化，只渲染可见行及 overscan；展开分组时节点列表随容器宽度实时更新列数，滚动容器由嵌入组正确提供；保留 provider 分类分组与拖拽排序等 Fork 行为。
- `src/helper/persistentStorage.ts`：启动同步不再用远端快照直接覆盖本地有效的 `setup/active-uuid`；改用 `storageSnapshot.ts` 合并规则，并在合并结果与远端不同时回写远端；`beforeunload`/防抖同步保持现有 `keepalive` 行为。
- `src/store/setup.ts`：`activeUuid` 存储不写入默认空值；删除当前激活后端时按原版语义切换到剩余列表的首个后端或清空；提供统一的后端激活入口。
- `src/api/index.ts`：401 处理不再清空已记住的 `activeUuid`（对齐原版保留当前后端并进入编辑流程）。
- `src/components/settings/BackendSwitch.vue`：点击新增后端不再把 `activeUuid` 置空，避免未提交就丢失上次选择；保留新增成功后设为新后端的逻辑。

### 明确不建

- 不引入新的第三方依赖（复用已有 `@tanstack/vue-virtual`、Vue、VueUse）。
- 不改动服务端 `/api/storage` 接口协议与 SQLite 表结构。
- 不新增项目文档、不修改 README 或更新日志（除非后续归档流程要求）。

# 关键决定

- 窗口缩放问题以原版实现为准：移动端所有分组统一为移动卡片 + `PanelReveal` 无 reflow 动画；桌面节点网格采用原版实测宽度列计算与行虚拟化，而不是继续用 CSS `auto-fill` 全量渲染。
- 后端记忆以“浏览器本地有效选择优先”为原则：若本地 `setup/active-uuid` 在 `setup/api-list` 中有效，则启动时保留该选择并同步到服务端；本地缺失/失效时采用远端有效选择；两者均无效时才回退到列表第一个后端。这样即使服务端快照陈旧也不会把用户已选后端重置为第一个。
- 401、打开新增后端表单等非“用户切换后端”动作不得擦除已记住的后端；只有用户主动切换、成功新增后端或删除当前后端时才更新/回退选择。
- 保留 Fork 既有功能（节点组内嵌展示、文件夹、provider 分类、节点诊断/延迟测试等），不因对齐原版布局而删除。

# 非目标

- 不改动移动端以外的其他页面布局（Overview、Connections、Logs、Rules、Settings）。
- 不移植原版服务端/其他页面功能，不改变代理组分类规则（`classifyProxyGroups`）。
- 不调整延迟测试数值动画、节点卡片视觉样式或主题。
- 不实现跨浏览器/跨设备共享同一“当前后端”的强一致同步；各客户端按本地记忆并写回服务端快照即可。

# 验收示例

- A1：在宽度 `<=768px` 且开启双列代理组时打开代理页，节点组与策略组都显示为移动端分组卡片，页面中不直接渲染内联节点卡片网格；宽度恢复到 `>768px` 后恢复桌面代理组卡片与节点网格。
- A2：移动端点击任一分组卡片（包括节点组），面板通过 `PanelReveal` 平滑展开；展开与收起动画过程中，面板内节点列表的宽度与列布局保持稳定，不出现节点随动画 reflow/跳动；再次点击或点击遮罩可收起并回到源卡片位置。
- A3：桌面端展开一个包含大量节点（如 180 个）的分组并连续缩放窗口，节点列数按容器宽度重新计算并即时重排，仅渲染可见行及 overscan 节点；已展开内容不会收起或卸载，缩放过程保持流畅。
- A4：使用两个后端配置，在侧边栏或设置中选择第二个后端并正常使用后关闭页面/浏览器，再重新打开时仍激活第二个后端（下拉框与当前会话均指向第二个后端），不会回到列表第一个后端。
- A5：本地已记住有效第二个后端、服务端快照仍为第一个后端（或缺失 `setup/active-uuid`）时启动，应用保留第二个后端作为当前后端，并把该选择同步回服务端快照。
- A6：本地没有有效选择（或指向已删除后端）时启动，优先使用服务端快照中的有效 `active-uuid`；服务端也无有效值时回退到后端列表第一个后端。
- A7：当前后端返回 401 或用户点击“新增后端”进入 Setup 页后取消，不丢失已记住的当前后端；删除当前激活后端时切换到剩余后端列表的第一个（无剩余则为空）。
- A8：后端快照合并逻辑与移动端分组渲染项展开逻辑具备自动化单元测试，并在 `node --test` 下通过；相关 TypeScript 类型检查与构建通过。
