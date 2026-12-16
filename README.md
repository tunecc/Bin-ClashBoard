# Bin-ClashBoard

本仓库是 [Fourgetu/Bin-ClashBoard](https://github.com/Fourgetu/Bin-ClashBoard) 的 Fork，基于上游 `v2.06-17`（`021f9249`）维护。以下只列出本 Fork 相对上游的改动；未列出的功能与上游一致。

## 相对上游的改动

- **代理页标签**：顶部主标签由上游的「策略 / 域名 / 节点 / 订阅」调整为「代理 / 代理提供商 / 域名」，顺序为代理 → 代理提供商 → 域名；策略组和节点组统一放入「代理」页。
- **代理文件夹**：加入官方文件夹栏（全部 / 策略组 / 节点组 / 自定义文件夹 / 管理文件夹），支持自定义文件夹、过滤与排序；分组按当前可见顺序交错渲染，不再先渲染全部策略组再渲染节点组。
- **分组节点展示**：每个策略组和节点组显示全部节点，内容区使用固定最大高度并内部滚动，不撑高页面；桌面双列和移动端弹层保持一致。
- **右键测速范围**：右键测速只作用于单个节点卡片；右键分组标题、空白区域或节点间隙不会触发整组测速。整组测速只能点击分组标题的闪电图标。
- **移动端节点数量**：修复移动端策略组弹层只渲染前 24 个节点的问题，改为渲染全部节点。
- **节点检测悬停**：节点卡片延迟检测按钮悬停 500ms 后打开检测面板；未满 500ms 移出则取消打开，已打开面板移出保留 250ms 关闭缓冲。点击延迟数字、键盘聚焦或按 ArrowDown 立即打开；点击延迟数字仍会触发该节点延迟重测。分组标题历史延迟 tooltip 保持约 1000ms 延迟。
- **测试**：新增 `server/test/proxy-folders.test.mjs`，覆盖文件夹过滤与分组渲染顺序。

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
