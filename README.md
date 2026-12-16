# Bin-ClashBoard

本仓库是 [Fourgetu/Bin-ClashBoard](https://github.com/Fourgetu/Bin-ClashBoard) 的 Fork，基于上游 `v2.06-17`（`021f9249`）维护，当前版本为 `v2.06-18`。以下只列出本 Fork 相对上游的改动；未列出的功能与上游一致。

## 本次更新（v2.06-18）

本版本汇总自上游 `v2.06-17` 以来的 Fork 更新，详细说明见 [CHANGELOG.md](./CHANGELOG.md) 和 [.github/release-notes/v2.06-18.md](./.github/release-notes/v2.06-18.md)。

### 代理页

- 主标签调整为「代理 / 代理提供商 / 域名」，策略组与节点组统一放入「代理」页；加入官方文件夹栏、文件夹管理与自定义规则。
- 展开分组后显示全部节点并在固定最大高度内滚动；窗口缩放时保持已展开内容挂载并实时重新布局。
- 节点延迟数字改为 CountUp 平滑跳动动画，并补充加载 / 空值 / 数值切换过渡；节点检测悬停 500ms 后打开面板，右键测速仅作用于单个节点卡片。
- 搜索框支持「节点搜索 / 策略组搜索」切换与正则；新增测速方式设置（面板控制 / 核心控制）；当前节点为代理组时可打开代理链钻取弹窗。

### 连接、日志与设置

- 日志分离为左侧栏独立页面；连接页只保留「连接 / 路由」标签，默认表格视图，视图切换顺序为表格在左、卡片在右。
- 连接、日志及卡片视图搜索支持最近搜索历史（最多 20 条）与删除记录。
- 移植官方可配置键盘快捷键与设置面板（`B` / `H` / `P` / `N` / `1`～`6`，支持按键录入、冲突提示与重置）。
- 新增自定义 CSS；导入设置覆盖本地配置前增加确认弹窗，并支持「不再提示，以后自动应用」。

### 后端连接与上游同步

- Setup 页与编辑后端弹窗实时探测后端可达性并显示分类原因；首次 Setup 自动尝试同源后端与默认地址；新增全局连接失败提示层，支持重试、编辑后端与切换可用后端。
- 移植官方 Phase 1/2 修复：IPv6 后端地址方括号、清空后端时停止数据流、延迟测试过滤 `reject` 出站、源 IP IPv6 zone 归一化、连接历史有界裁剪与 `tldts` 域名归并、代理页空引用防护。
- 升级依赖：`axios` `1.22.0`、`dompurify` `3.5.1`、`vue` `3.5.47`，新增 `tldts` `7.6.9`。

## 相对上游的改动

- **代理页标签**：顶部主标签由上游的「策略 / 域名 / 节点 / 订阅」调整为「代理 / 代理提供商 / 域名」，顺序为代理 → 代理提供商 → 域名；策略组和节点组统一放入「代理」页。
- **代理文件夹**：加入官方文件夹栏（全部 / 策略组 / 节点组 / 自定义文件夹 / 管理文件夹），支持自定义文件夹、过滤与排序；分组按当前可见顺序交错渲染，不再先渲染全部策略组再渲染节点组。
- **分组节点展示**：每个策略组和节点组显示全部节点，内容区使用固定最大高度并内部滚动，不撑高页面；桌面双列和移动端弹层保持一致。
- **右键测速范围**：右键测速只作用于单个节点卡片；右键分组标题、空白区域或节点间隙不会触发整组测速。整组测速只能点击分组标题的闪电图标。
- **移动端节点数量**：修复移动端策略组弹层只渲染前 24 个节点的问题，改为渲染全部节点。
- **节点检测悬停**：节点卡片延迟检测按钮悬停 500ms 后打开检测面板；未满 500ms 移出则取消打开，已打开面板移出保留 250ms 关闭缓冲。点击延迟数字、键盘聚焦或按 ArrowDown 立即打开；点击延迟数字仍会触发该节点延迟重测。分组标题历史延迟 tooltip 保持约 1000ms 延迟。
- **测试**：新增 `server/test/proxy-folders.test.mjs`，覆盖文件夹过滤与分组渲染顺序。
- **日志与连接页**：日志从连接页分离为左侧栏独立页面；连接页标签调整为「连接 / 路由」，默认表格视图，视图切换顺序为表格在左、卡片在右；卡片视图的分组切换位于视图切换右侧。
- **设置增强**：新增自定义 CSS、可配置键盘快捷键（`B` / `H` / `P` / `N` / `1`～`6`）、测速方式（面板控制 / 核心控制）、节点/策略组搜索模式切换，以及导入设置覆盖前确认弹窗。
- **搜索历史**：连接、日志与卡片视图搜索支持最多 20 条最近搜索历史，可删除记录。
- **代理链钻取**：当前节点为代理组时可点击打开代理链弹窗，查看完整链路并切换查看下级分组。
- **后端连接诊断**：Setup 与编辑后端弹窗实时探测后端可达性并显示分类原因；首次 Setup 自动尝试同源后端与默认地址；新增全局连接失败提示层。
- **上游同步修复**：依赖安全升级（`axios`、`dompurify`、`vue`、`tldts`）；IPv6 后端地址加方括号；清空当前后端时停止连接/日志/统计流；延迟测试过滤 `reject` 等不可测出站；源 IP IPv6 zone 归一化；连接历史有界裁剪与可注册域名归并；代理页空引用防护。

## Docker Compose

镜像由 `.github/workflows/docker-image.yml` 在推送到 `main` 或 `v*` 标签时自动构建并推送到 `ghcr.io/tunecc/bin-clashboard`，支持 `linux/amd64`、`linux/arm64`、`linux/arm/v7`。

在部署目录创建 `compose.yaml`：

```yaml
services:
  bin-clashboard:
    image: ghcr.io/tunecc/bin-clashboard:latest
    container_name: bin-clashboard
    restart: unless-stopped
    ports:
      - "2048:2048"
    volumes:
      - ./data:/app/data
```

启动或更新：

```bash
docker compose pull
docker compose up -d
```

访问 `http://<服务器IP>:2048`，数据保存在部署目录的 `./data`（数据库为 `data/zashboard.sqlite`）。更新时保留 `./data` 即可无损升级。

### 可选：挂载 Clash Mi / Mihomo 数据目录

节点检测需要读取客户端配置时，可将数据目录只读挂载到容器的 `/app/clashmi`：

```yaml
services:
  bin-clashboard:
    image: ghcr.io/tunecc/bin-clashboard:latest
    container_name: bin-clashboard
    restart: unless-stopped
    ports:
      - "2048:2048"
    volumes:
      - ./data:/app/data
      - type: bind
        source: /path/to/clashmi
        target: /app/clashmi
        read_only: true
        bind:
          create_host_path: false
```

修改 `source` 为实际的 Clash Mi / Mihomo 数据目录后重新执行 `docker compose up -d`。如果 GHCR 镜像包为私有，需要先在 GitHub Packages 将包设为 Public，或执行 `docker login ghcr.io` 后再拉取镜像。
