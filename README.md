# dsh-vless-proxy

DeepSeek Harness 的独立 VLESS API 代理插件：让 DSH Host 进程发起的公网 HTTP(S) API 请求（模型调用、模型发现等）通过 VLESS 节点发出。插件本身只带轻量 JavaScript 代码，**不内置内核二进制**；安装完成后首次启用或测试节点时，才下载官方 Xray-core。

## 安装

插件已发布到 npm：[`dsh-vless-proxy`](https://www.npmjs.com/package/dsh-vless-proxy)，源码仓库为 <https://github.com/MISAO666/dsh-vless-proxy>。包内只有轻量 JavaScript 代码，**不包含 Xray 内核二进制**。

### 方式一：从 npm 安装（推荐）

```bash
dsh plugin --profile desktop add dsh-vless-proxy
```

需要固定版本时：

```bash
dsh plugin --profile desktop add dsh-vless-proxy@0.1.0
```

`desktop` 是桌面版 profile；其他 profile 请替换成实际名称。安装成功后，`dsh-vless-proxy` 会写入 profile 的依赖和 `dsh.profile.bundles`，由 DSH 自动启用 bundle。若 DSH 正在运行且没有热加载新插件，重启一次应用或 `dsh web` 进程。

### 方式二：直接从 GitHub 安装

公开仓库不需要 GitHub 登录、PAT、SSH key 或配置 GCM，也无需先 clone：

```bash
dsh plugin --profile desktop add github:MISAO666/dsh-vless-proxy
```

需要可复现地固定提交时，可以在仓库地址后加完整的 40 位提交哈希：

```bash
dsh plugin --profile desktop add github:MISAO666/dsh-vless-proxy#<完整提交哈希>
```

安装完成后打开 **设置 → VLESS API 代理**。插件包内没有 `xray.exe`、ZIP 或缓存目录；内核在首次启用或测试节点时按需下载。

### 安装排错

- npm 镜像偶尔会有同步延迟；可先运行 `npm view dsh-vless-proxy version --registry=https://registry.npmjs.org` 确认官方源版本。若当前镜像尚未同步，安装时临时指定官方源：`dsh plugin --profile desktop add dsh-vless-proxy@0.1.0 --registry=https://registry.npmjs.org`。
- 公开库不需要认证；若出现 `ERR_PNPM_GIT_RESOLVE_FAILED` 或 `could not resolve host`，请检查当前网络/代理能否访问 GitHub，以及本机是否安装了 Git。
- 可先运行 `git ls-remote https://github.com/MISAO666/dsh-vless-proxy.git` 验证网络与 Git；正常会直接输出 `refs/heads/main`，无需登录。
- 安装的是 GitHub 默认分支的最新提交；更新时重新执行带 `#<完整提交哈希>` 的安装命令，或由 DSH 插件管理器更新。本地 `link:` 目录只用于开发调试，不是面向用户的安装方式。

## 内核下载策略

- 默认下载源前缀：`https://gh-proxy.com/`。实际请求为
  `https://gh-proxy.com/https://github.com/XTLS/Xray-core/releases/download/v26.12.22/<官方资产>`。
- 加速源失败时自动回退官方 GitHub；仍失败则报告下载错误。
- 下载完成后，先校验发布 ZIP 的 SHA-256（Windows x64 为
  `911102b2e68f91e38c44a54081657c25c586a1f4119a809b68e24c2e382a369d`，其余五个平台同样内置官方摘要），再检查 ZIP 条目 CRC，最后只解压 `xray.exe` / `xray`。
- 缓存位置：`$DSH_HOME/vless-proxy/core/v26.12.22/<平台>/`；未设置 `DSH_HOME` 时为 `~/.dsh/vless-proxy/...`。
- 可在设置页 **高级选项** 修改加速源前缀；也支持用环境变量 `DSH_VLESS_XRAY` 指向兼容 v26.12.22 配置格式的本地 Xray 可执行文件。
- 自动下载覆盖 Windows x64 / arm64、Linux x64 / arm64、macOS x64 / arm64。其他架构请用 `DSH_VLESS_XRAY`。

## 使用

1. 打开 **设置 → VLESS API 代理**。
2. 在 **新增 VLESS 节点** 粘贴一行或多行 `vless://...` 分享链接。保存时新节点会**增量追加**到已有列表，重复节点自动去重，旧节点不会被覆盖；输入框留空即可保留当前列表。
3. 在 **节点管理** 查看所有已保存节点，并逐个删除。删除当前节点会自动切到相邻节点；删除最后一个节点会同时关闭代理。删除操作立即保存并重启/停止引擎。
4. 点击 **测试节点**：插件临时启动一个独立 Xray 进程，经所选节点访问测试地址，返回 HTTP 状态与耗时。测试不会保存配置。
5. 勾选 **启用 VLESS API 代理**，选择节点，点击 **保存并应用**。
6. 状态卡变为“VLESS 代理运行中”后，后续 DSH Host API 请求即通过所选节点。停用或卸载插件会恢复原始 `fetch` 并终止 Xray 子进程。

首次使用若本机没有缓存，状态卡会显示下载进度。下载使用独立于全局 `fetch` 的传输，不会绕回尚未启动的代理形成循环。

### 流量记录（最近 7 天）

设置页顶部有 **代理设置 / 流量记录** 两个标签。**流量记录** 页面参考常见网络代理面板布局，提供：

- **汇总卡片**：请求数、成功/失败数、成功率、上行流量、下行流量；
- **近 7 天流量趋势**：按天汇总上行与下行字节的柱状图；
- **目标主机 Top 5**：按总流量排序，显示请求数、失败数和横向占比条；
- **请求记录列表**：时间、方法、主机/路径、状态、耗时、总流量；点击一条记录可展开查看完整 URL、节点、上下行字节数、是否 SSE 流式响应及错误；支持关键词和成功/失败筛选；
- **清空记录**：二次确认后清空全部本地流量记录；
- 页面打开时每 5 秒自动刷新，也可手动刷新。

记录范围与隐私：

- 仅统计实际由本插件经 VLESS 转发的请求；未启用、直连、绕过列表、探测节点和 `web_fetch` 等不进入统计。
- 持久化到 `$DSH_HOME/vless-proxy/traffic/YYYY-MM-DD.jsonl`（默认 `~/.dsh/vless-proxy/traffic/`），按滚动 7×24 小时保留；启动、跨天和查询时清理过期记录与旧日文件。
- 上行字节数来自实际发送的请求体；下行字节数在调用方消费响应流时逐块累计，SSE 流式输出同样计数，不会为统计而额外缓冲响应。
- 只保存元数据；**不保存请求头、请求体、响应体或节点凭据**，URL 会去掉 userinfo、查询参数和 fragment，避免把 `?key=` 等敏感值写入日志。
- 失败请求（连接失败、HTTP 非 2xx、流中断/取消）会以失败状态记录，错误文本限制长度并清理控制字符。
- 记录在本机生成，不上传；清空只影响本地流量文件，不影响节点配置。

## 支持范围

### 已支持

- 分享链接：标准 VLESS URI，含 `encryption=none`、UUID、IPv4 / IPv6 / 域名、端口、`#备注`。
- 传输：TCP、WebSocket、gRPC、HTTPUpgrade、XHTTP；`flow=xtls-rprx-vision`。
- 安全层：无加密传输（由 Xray 限制为私有地址/本地测试）、TLS、REALITY（`pbk`、`sid`、`spx`、`sni`、`fp`）。
- TLS 新版证书校验参数：`pcs`（叶子证书 SHA-256 固定，可逗号分隔多个）和 `vcn`（附加校验名称）。
- 本地入口只监听 `127.0.0.1` 随机空闲端口，使用无认证 HTTP 代理入站；只有插件内部的 `undici` `ProxyAgent` 连接它，不修改 Windows 系统代理或全局环境变量。
- 请求体：字符串、JSON、Buffer、URLSearchParams、Blob、FormData、Request 输入及常见流式响应；模型 SSE 流式输出已实测。
- 绕过：默认 `localhost`、`127.0.0.1`、`::1`、`[::1]`、`.local`；可配置主机名、域名后缀、IP 或 `*`。

### 明确不做 / 当前限制

- **不是全局 VPN**。只包装 DSH Host 的 `globalThis.fetch`。右侧 Electron 浏览器页面、`web_fetch` 工具、系统其他程序、终端命令均不在本插件的代理范围内。
- **启用后失败关闭**：节点连不上、内核未就绪或配置错误时，匹配的公网 API 请求会报错，不会偷偷回退直连。停用插件即可恢复直连。
- Xray-core v26.12.22 已移除 TLS `allowInsecure` 和旧式 `settings.vnext` 配置。插件不会输出不安全的 `allowInsecure`；自签证书节点请用新版 `pcs` 固定证书（或使用受信任证书）。旧的 `vnext` 本地 Xray 不兼容。
- 仅 TCP 类传输；不含 UDP、XTLS 旧 flow、KCP/QUIC、TUIC/Hysteria 等协议。未知/不支持的分享链接参数会在保存或测试前给出明确校验错误。
- 不自动测速或故障转移；节点失效后由状态页的 **测试节点** 定位，切换节点并保存即可重启引擎。
- 连接测试默认访问 `https://www.cloudflare.com/cdn-cgi/trace`，会经节点返回 HTTP 状态、延迟和出口 IP。部分节点会主动屏蔽百度/QQ 等国内目标，因此这些地址不适合作为通用测试目标；若节点屏蔽 Cloudflare，可在高级选项改成其他可访问的 HTTPS 地址。v0.1.0/v0.1.1 保存的旧默认百度地址会在升级后自动迁移到 Cloudflare，明确保存的自定义地址不会被覆盖。
- 自动下载仅针对固定版本 `v26.12.22`；升级插件版本时需要重新下载对应内核。

## 配置与安全

配置保存在 `$DSH_HOME/vless-proxy.json`（默认 `~/.dsh/vless-proxy.json`），原子写入并尽量设为仅当前用户可读写。运行中的临时 Xray 配置在 `$DSH_HOME/vless-proxy/run/`，停止后删除；流量元数据在 `$DSH_HOME/vless-proxy/traffic/`。

| 字段 | 默认 | 说明 |
|---|---|---|
| `configVersion` | `2` | 配置结构版本，用于迁移旧默认值 |
| `enabled` | `false` | 总开关；启用时至少需要一个有效节点 |
| `selectedNode` | `0` | 节点数组下标 |
| `nodes` | `[]` | 原始 `vless://` 链接（含凭据，只保存在本机配置） |
| `bypassHosts` | 本机回环 + `.local` | 直连主机/后缀 |
| `probeUrl` | `https://www.cloudflare.com/cdn-cgi/trace` | 测试节点访问的地址 |
| `downloadMirror` | `https://gh-proxy.com/` | 下载加速源 URL 前缀；失败回退官方 GitHub |

设置接口 `/_dsh/vless-proxy` 与流量接口 `/_dsh/vless-proxy/traffic` 与 DSH 同源，带 Host 白名单、Origin 校验、自定义请求头防 CSRF、256 KiB 请求体上限和 `Cache-Control: no-store`。GET 只返回节点备注、地址、端口、传输类型及脱敏后的流量元数据；**不回传 UUID、REALITY 公钥、原始 URI**。引擎日志会脱敏 UUID 与公钥，只保留最近 60 行。

VLESS 节点由你自行提供并承担信任与合规责任；插件不会内置公共节点、不会上传节点列表到第三方服务。下载镜像只接收对应版本的公开 Xray 发布文件路径，不接收节点配置。

## 工作方式

1. `index.js` 安装进程内 `fetch` 包装器。停用、绕过命中、非 HTTP(S)、本机绕过列表或无法解析的 URL 均原样交给原始 `fetch`。
2. 匹配的公网 API 请求等待引擎就绪后，被规范化为外部 `undici` 请求并通过本机 `ProxyAgent` 发给 Xray 的 HTTP 入站。
3. Xray 根据 `lib/xray-config.js` 生成的配置，经所选 VLESS 节点建立 TCP 隧道；目标 HTTPS 仍在端到端 TLS 内。
4. 状态与测试接口由 `lib/routes.js` 提供；`lib/engine.js` 串行管理下载、子进程、端口探测、重启与退出清理。

## 自动发布到 npm

仓库包含 [`.github/workflows/publish.yml`](.github/workflows/publish.yml)。每次推送到 `main`（或手动运行 workflow）时：

1. GitHub Actions 在 Node 24 上执行 `npm ci` 与 `npm test`；
2. 测试通过后读取 `package.json` 的版本，并查询 npm 官方源是否已存在该版本；
3. 版本未变化时跳过发布；版本是新的时，通过 **npm Trusted Publishing（GitHub OIDC）** 自动执行 `npm publish --provenance --access public`；
4. 如果 npm 当前只给该 Trusted Publisher 授予 `npm stage publish` 权限，工作流会自动回退到 `npm stage publish --provenance`，把新版本放入暂存区，等待维护者在 npm 网站用 Passkey 批准后公开。

发布使用短期 OIDC 身份，不需要在 GitHub Secrets 中保存 npm token，也不使用会绕过 2FA 的长期令牌。首次启用前，需要在 npm 包的 **Settings → Trusted Publisher** 添加 GitHub Actions：

| 字段 | 值 |
|---|---|
| Owner / Organization | `MISAO666` |
| Repository | `dsh-vless-proxy` |
| Workflow filename | `publish.yml` |
| Environment | 留空（与 workflow 一致） |

新绑定的 Trusted Publisher 会显示 **Pending validation**，npm 要求在截止时间前用该配置成功发布一次以完成验证。权限显示 `npm stage publish` 时，首次发布可能进入暂存区，需要维护者批准；若之后 npm 允许直接发布，工作流会自动直接发布，无需修改。

以后发布新版本的流程：

```bash
npm version patch --no-git-tag-version
git add package.json package-lock.json
git commit -m "release: v0.1.1"
git push origin main
```

把 `patch` 换成 `minor` / `major` 可按需提升版本。若只修改代码而不改版本，测试仍会运行，但 npm 会跳过已存在的版本，避免覆盖已发布内容。

## 开发与测试

```bash
npm install
npm test
```

测试不需要公网或真实节点：`tests/engine.integration.test.mjs` 启动本机第二个 Xray 作为 VLESS 服务端和本机 HTTP/SSE 目标，验证普通 TCP、TLS（证书固定）、POST、Request 输入、流式 SSE、临时探测、节点停止后失败关闭、直连仍可用以及引擎清理。若本机尚无已下载内核，请先启用一次插件，或设置 `DSH_VLESS_XRAY` 指向 Xray v26.12.22 可执行文件；否则该集成测试会明确跳过。

本次交付实测（2026-12-28）：

- `npm test`：全部单元与本地 VLESS 集成测试通过。
- v0.3.0：新增 7 天流量记录与可视化页面，42 项测试覆盖流式上下行字节统计、JSONL 持久化与过期清理、URL/错误脱敏、未知流式上传提示、清空 CSRF 防护和真实 VLESS SSE 记账。运行中的 DSH Desktop 插件已在真实模型请求中记录 11 条 `POST api.openkodo.ai/v1/chat/completions`、`HTTP 200`、`text/event-stream` 记录，包含各请求的上行/下行字节、耗时和节点，并写入按日 JSONL 文件。
- v0.2.0：默认测试地址改为 Cloudflare trace，并自动迁移旧版默认百度地址；REALITY 节点实测经默认测试返回 `HTTP 200` 和出口 IP。节点输入改为增量追加并去重；**节点管理** 可逐个删除，删除当前节点自动调整选择，删除最后一个节点自动停用代理。
- 在运行中的 DSH Desktop 插件上实测：保留原有 `HK-IX` 节点后追加第二个 REALITY 节点得到 2 个节点；测试第二个节点返回 `HTTP 200`、延迟约 327 ms、出口 IP `142.91.102.220`；追加并删除临时第三节点后恢复为原来的两个节点。接口响应未回传任何 UUID、公钥或原始链接。
- npm 官方源已发布 `dsh-vless-proxy@0.1.0`；在全新隔离 profile 中执行 `dsh plugin --profile vless-npm-install-test add dsh-vless-proxy@0.1.0 --registry=https://registry.npmjs.org` 安装成功，依赖为 `0.1.0`，bundle 自动加入 `dsh.profile.bundles`，Host 入口可正常导入，安装副本不包含 `vendor/`、`tests/` 或内核二进制。
- 在禁用 Git 全局配置和凭据助手的隔离环境中，对全新 DSH profile 执行 `dsh plugin --profile vless-git-install-test add github:MISAO666/dsh-vless-proxy`，已从公开 GitHub 仓库匿名安装成功；profile 依赖记录为 `github:MISAO666/dsh-vless-proxy`，锁文件固定到 GitHub codeload 的 `main` 提交，bundle 自动加入 `dsh.profile.bundles`。安装副本包含 `client.js`、`lib/` 和运行时依赖，不包含内核二进制。
- 生产下载函数通过 `gh-proxy.com` 下载 17,059,899 字节 ZIP，SHA-256 与官方发布元数据一致，解压出 36,195,328 字节 `xray.exe`。
- 在运行中的 DSH Desktop 设置页完成：输入本地测试节点 → **测试节点** 返回 `HTTP 200` → 启用并保存 → 状态为运行中 → DSH 下一次真实模型请求在测试 VLESS 服务端日志中出现 `accepted tcp:api.openkodo.ai:443`，模型流式响应正常。随后已删除测试节点、停用插件并清理测试服务端。

## 许可证

插件代码：MIT，见 [LICENSE](LICENSE)。第三方组件说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。Xray-core 为独立上游项目，按其 MPL-2.0 许可分发。
