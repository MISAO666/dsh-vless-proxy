// dsh-vless-proxy — browser client for the VLESS API proxy settings section.
// React comes from the DSH browser module table; no Harness Client package is
// imported. All styling uses host theme tokens and is scoped to this component.
window.__ModuleLoader__.load({
  id: "dsh-vless-proxy",
  factory(require) {
    const React = require("react");
    const h = React.createElement;
    const { useEffect, useState } = React;

    const NS = "vless-proxy";
    const API = "/_dsh/vless-proxy";
    const TRAFFIC_API = `${API}/traffic`;
    const HEADER = "X-DSH-VLESS-Proxy";

    const zh = {
      nav: "VLESS API 代理",
      kicker: "DSH 插件",
      title: "VLESS API 代理",
      subtitle: "让 DSH 发起的模型与公网 API 请求经 VLESS 节点发出。内核在首次启用时按需下载，节点凭据只保存在本机。",
      statusTitle: "连接状态",
      statusOff: "已关闭 · API 请求直连",
      statusOffDetail: "开启后，DSH Host 进程的公网 HTTP(S) API 请求会改走所选 VLESS 节点。",
      statusStarting: "正在启动 VLESS 引擎…",
      statusStartingDetail: "正在准备本地回环入口，稍后会自动开始转发。",
      statusPreparing: "正在准备 Xray-core…",
      statusPreparingDetail: "首次启用需要下载并校验内核；之后的启动会直接使用本机缓存。",
      statusRunning: "VLESS 代理运行中",
      statusRunningDetail: "{remark} · {endpoint} · {security}/{network}",
      statusError: "VLESS 代理未运行",
      statusErrorDetail: "已启用但引擎不可用；为避免流量泄漏，公网 API 请求会失败而不会回退直连。",
      badgeOff: "未启用",
      badgeStarting: "启动中",
      badgeRunning: "运行中",
      badgeError: "错误",
      coreLine: "内核 Xray-core {version} · {state}",
      coreMissing: "尚未下载（首次启用或测试时自动获取）",
      coreReady: "已就绪（{source}）",
      coreDownloading: "下载中",
      coreError: "准备失败",
      sourceCache: "本机缓存",
      sourceDownload: "刚刚下载并校验",
      sourceEnv: "环境变量指定",
      progressAria: "Xray-core 下载进度",
      downloadingMirror: "正在通过加速源 gh-proxy 下载内核… {percent}",
      downloadingGeneric: "正在下载内核… {percent}",
      fallbackOfficial: "加速源不可用，正在回退到官方 GitHub 下载… {percent}",
      extractingCore: "下载完成，正在校验并解压内核…",
      configTitle: "节点与连接",
      enable: "启用 VLESS API 代理",
      enableHint: "关闭或卸载插件后会恢复直连并停止 Xray-core。",
      nodeSelect: "当前使用的节点",
      nodeSelectHint: "切换节点后点击“保存并应用”，引擎会重启到新节点。",
      nodeSelectNewHint: "粘贴的新节点保存后会追加到已保存列表；保存后可在上方选择要使用的节点。",
      selectNoneHint: "保存节点后可在这里切换；第一行会默认启用。",
      nodesSaved: "已保存 {count} 个节点。输入框留空即可保留；粘贴新链接会增量追加，不会覆盖旧节点。",
      nodesNone: "尚未保存节点。请在下方粘贴至少一行 vless:// 分享链接。",
      nodesTextLabel: "新增 VLESS 节点",
      nodesTextHint: "每行一个 vless:// 链接，保存时追加到节点列表；重复节点会自动去重。支持 TCP、WebSocket、gRPC、HTTPUpgrade、XHTTP，以及 TLS / REALITY。",
      nodesPlaceholder: "vless://UUID@服务器地址:端口?security=reality&sni=...&pbk=...&sid=...&flow=xtls-rprx-vision#节点名称",
      nodeManagerTitle: "节点管理",
      nodeManagerHint: "删除只移除对应节点；若删除的是当前节点会自动切换到相邻节点，删除最后一个节点会同时关闭代理。",
      nodeActiveTag: "当前使用",
      deleteNode: "删除",
      confirmDelete: "确认删除",
      cancel: "取消",
      deleting: "正在删除…",
      nodeDeleted: "节点已删除。",
      deleteFailed: "删除节点失败：{error}",
      advanced: "高级选项",
      bypassLabel: "直连绕过列表",
      bypassHint: "每行或逗号分隔。支持主机名、域名后缀（如 example.com 或 .internal）和 IP；本机地址默认绕过。",
      probeUrlLabel: "连通性测试地址",
      probeUrlHint: "“测试节点”会经所选节点访问该地址并显示延迟。默认 Cloudflare trace 还会显示出口 IP；若节点屏蔽该域名，可改成其他 HTTPS 地址。",
      mirrorLabel: "内核下载加速源",
      mirrorHint: "默认 https://gh-proxy.com/ 。加速源失败时会自动尝试官方 GitHub；下载后始终校验 SHA-256。",
      save: "保存并应用",
      saving: "正在保存并启动…",
      test: "测试节点",
      testing: "正在测试节点…",
      reload: "重新读取",
      saved: "已保存并应用。",
      loadFailed: "无法连接设置服务：{error}",
      saveFailed: "保存失败：{error}",
      testFailed: "节点测试未通过：{error}",
      testOk: "节点可用 · 延迟 {ms} ms · 出口 IP {ip} · HTTP {status}",
      testOkNoIp: "节点可用 · 延迟 {ms} ms · HTTP {status}",
      testingHint: "正在经节点访问测试地址；首次使用可能需要先下载内核。",
      diagnostics: "诊断日志",
      footerTitle: "代理范围",
      footerScope: "仅代理 DSH Host 进程发起的公网 HTTP(S) API 请求（模型调用、模型发现等）。右侧浏览器页面与 web_fetch 工具不走此代理。",
      footerSafety: "节点链接中的 UUID、公钥等凭据不会由设置接口回传，也不会写入诊断日志；配置文件位于本机 DSH 数据目录。",
      tabProxy: "代理设置",
      tabTraffic: "流量记录",
      trafficSubtitle: "统计经 VLESS 代理转发的 API 请求，自动保留最近 7 天。仅记录元数据，不保存请求头、请求体或响应体。",
      trafficLoading: "正在加载流量记录…",
      trafficRefresh: "刷新",
      trafficRefreshing: "刷新中…",
      trafficUpdated: "更新于 {time}",
      trafficAuto: "每 5 秒自动刷新",
      statRequests: "请求数",
      statSuccess: "成功率",
      statUpload: "上行流量",
      statDownload: "下行流量",
      statRequestsSub: "成功 {success} · 失败 {errors}",
      statSuccessSub: "{success} / {requests} 次成功",
      statUploadSub: "请求体字节",
      unknownUploadNote: "其中 {count} 个流式请求的上行字节未知",
      statDownloadSub: "响应体字节（含流式）",
      trafficNoData: "—",
      chartTitle: "近 7 天流量趋势",
      chartSubtitle: "按天汇总上行 / 下行字节",
      legendUpload: "上行",
      legendDownload: "下行",
      chartEmpty: "近 7 天暂无代理请求记录",
      chartRequests: "{count} 次请求",
      chartTotal: "合计 {total}",
      hostsTitle: "目标主机 Top 5",
      hostsSubtitle: "按总流量排序",
      hostsEmpty: "暂无目标主机数据",
      hostRequests: "{count} 次请求",
      hostError: "失败 {count}",
      logsTitle: "请求记录",
      logsCount: "显示 {shown} / {total} 条",
      logsHint: "保留最近 7 天；列表最多加载最近 {limit} 条，统计和图表覆盖全部记录。",
      logsTruncated: "仅显示最近 {shown} 条，共 {total} 条。",
      filterPlaceholder: "筛选主机、路径、方法或状态…",
      filterAll: "全部",
      filterOk: "成功",
      filterErr: "失败",
      logsEmpty: "暂无流量记录。启用 VLESS 代理并发送 API 请求后，这里会出现记录。",
      logsNoMatch: "没有符合筛选条件的记录。",
      clearTraffic: "清空记录",
      confirmClear: "确认清空",
      clearing: "正在清空…",
      cleared: "流量记录已清空。",
      clearFailed: "清空失败：{error}",
      trafficLoadFailed: "加载流量记录失败：{error}",
      durationLabel: "耗时",
      streamingLabel: "流式响应",
      uploadLabel: "上行",
      downloadLabel: "下行",
      totalLabel: "总流量",
      nodeLabel: "节点",
      timeLabel: "时间",
      urlLabel: "URL",
      errorLabel: "错误",
      statusSuccess: "成功",
      statusFailed: "失败",
      unknownNode: "未知节点",
      unknownValue: "未知",
    };

    const en = {
      nav: "VLESS API proxy",
      kicker: "DSH plugin",
      title: "VLESS API proxy",
      subtitle: "Route DSH model and public API requests through a VLESS node. The engine downloads on demand at first use; node credentials stay on this machine.",
      statusTitle: "Connection",
      statusOff: "Off · API requests go direct",
      statusOffDetail: "When enabled, public HTTP(S) API requests from the DSH Host process use the selected VLESS node.",
      statusStarting: "Starting the VLESS engine…",
      statusStartingDetail: "Preparing the loopback entry point. Forwarding begins automatically when it is ready.",
      statusPreparing: "Preparing Xray-core…",
      statusPreparingDetail: "First use downloads and verifies the engine. Later starts reuse the local cache.",
      statusRunning: "VLESS proxy is running",
      statusRunningDetail: "{remark} · {endpoint} · {security}/{network}",
      statusError: "VLESS proxy is not running",
      statusErrorDetail: "It is enabled but unavailable. Public API requests fail closed instead of leaking directly.",
      badgeOff: "Off",
      badgeStarting: "Starting",
      badgeRunning: "Running",
      badgeError: "Error",
      coreLine: "Engine Xray-core {version} · {state}",
      coreMissing: "not downloaded yet (fetched on first enable or test)",
      coreReady: "ready ({source})",
      coreDownloading: "downloading",
      coreError: "preparation failed",
      sourceCache: "local cache",
      sourceDownload: "freshly downloaded and verified",
      sourceEnv: "set by environment variable",
      progressAria: "Xray-core download progress",
      downloadingMirror: "Downloading the engine through the gh-proxy mirror… {percent}",
      downloadingGeneric: "Downloading the engine… {percent}",
      fallbackOfficial: "Mirror unavailable; falling back to official GitHub… {percent}",
      extractingCore: "Download complete; verifying and extracting the engine…",
      configTitle: "Node and connection",
      enable: "Enable VLESS API proxy",
      enableHint: "Disabling or unloading the plugin restores direct fetch and stops Xray-core.",
      nodeSelect: "Active node",
      nodeSelectHint: "Pick a node, then Save and apply. The engine restarts on the new node.",
      nodeSelectNewHint: "New links are appended to the saved list when you save; choose the active node above afterwards.",
      selectNoneHint: "Save a node to switch here; the first line becomes active by default.",
      nodesSaved: "{count} saved node(s). Leave the box empty to keep them; pasted links are appended incrementally and never replace existing nodes.",
      nodesNone: "No saved nodes yet. Paste at least one vless:// share link below.",
      nodesTextLabel: "Add VLESS nodes",
      nodesTextHint: "One vless:// link per line; saved links are appended and duplicates are ignored. Supports TCP, WebSocket, gRPC, HTTPUpgrade, XHTTP, and TLS / REALITY.",
      nodesPlaceholder: "vless://UUID@server:port?security=reality&sni=...&pbk=...&sid=...&flow=xtls-rprx-vision#Node name",
      nodeManagerTitle: "Node management",
      nodeManagerHint: "Delete removes only that node. Deleting the active node selects a neighbour; deleting the last node also disables the proxy.",
      nodeActiveTag: "Active",
      deleteNode: "Delete",
      confirmDelete: "Confirm delete",
      cancel: "Cancel",
      deleting: "Deleting…",
      nodeDeleted: "Node deleted.",
      deleteFailed: "Could not delete node: {error}",
      advanced: "Advanced options",
      bypassLabel: "Direct bypass list",
      bypassHint: "One per line or comma separated. Hostnames, domain suffixes (example.com or .internal), and IPs; loopback is bypassed by default.",
      probeUrlLabel: "Connectivity test URL",
      probeUrlHint: "Test node fetches this URL through the selected node and reports latency. The default Cloudflare trace also reports the exit IP; change it to another HTTPS URL if your node blocks that host.",
      mirrorLabel: "Engine download mirror",
      mirrorHint: "Defaults to https://gh-proxy.com/ . If the mirror fails, official GitHub is tried automatically; downloads are always SHA-256 verified.",
      save: "Save and apply",
      saving: "Saving and starting…",
      test: "Test node",
      testing: "Testing node…",
      reload: "Reload",
      saved: "Saved and applied.",
      loadFailed: "Cannot reach the settings service: {error}",
      saveFailed: "Save failed: {error}",
      testFailed: "Node test failed: {error}",
      testOk: "Node reachable · {ms} ms · exit IP {ip} · HTTP {status}",
      testOkNoIp: "Node reachable · {ms} ms · HTTP {status}",
      testingHint: "Fetching the test URL through the node. The engine may download first.",
      diagnostics: "Diagnostic log",
      footerTitle: "Scope",
      footerScope: "Only public HTTP(S) API requests made by the DSH Host process (model calls, discovery, and similar). The browser pane and the web_fetch tool do not use this proxy.",
      footerSafety: "Credentials such as UUID and public keys are never returned by the settings API or written to diagnostic logs. The config file lives in the local DSH data directory.",
      tabProxy: "Proxy settings",
      tabTraffic: "Traffic",
      trafficSubtitle: "Usage for API requests forwarded through VLESS, retained for the last seven days. Metadata only: headers, request bodies, and response bodies are never stored.",
      trafficLoading: "Loading traffic records…",
      trafficRefresh: "Refresh",
      trafficRefreshing: "Refreshing…",
      trafficUpdated: "Updated {time}",
      trafficAuto: "Refreshes every 5 seconds",
      statRequests: "Requests",
      statSuccess: "Success rate",
      statUpload: "Upload",
      statDownload: "Download",
      statRequestsSub: "{success} succeeded · {errors} failed",
      statSuccessSub: "{success} / {requests} succeeded",
      statUploadSub: "Request body bytes",
      unknownUploadNote: "{count} streamed upload(s) have unknown byte length",
      statDownloadSub: "Response bytes, including streams",
      trafficNoData: "—",
      chartTitle: "Seven-day traffic",
      chartSubtitle: "Daily upload and download bytes",
      legendUpload: "Upload",
      legendDownload: "Download",
      chartEmpty: "No proxied requests in the last seven days",
      chartRequests: "{count} requests",
      chartTotal: "Total {total}",
      hostsTitle: "Top 5 target hosts",
      hostsSubtitle: "Sorted by total traffic",
      hostsEmpty: "No target host data yet",
      hostRequests: "{count} requests",
      hostError: "{count} failed",
      logsTitle: "Request records",
      logsCount: "Showing {shown} of {total}",
      logsHint: "Retained for seven days. The list loads up to the latest {limit}; totals and charts cover every retained record.",
      logsTruncated: "Showing the latest {shown} of {total} records.",
      filterPlaceholder: "Filter by host, path, method, or status…",
      filterAll: "All",
      filterOk: "Success",
      filterErr: "Failed",
      logsEmpty: "No traffic yet. Enable the VLESS proxy and make an API request to see records here.",
      logsNoMatch: "No records match the current filters.",
      clearTraffic: "Clear records",
      confirmClear: "Confirm clear",
      clearing: "Clearing…",
      cleared: "Traffic records cleared.",
      clearFailed: "Could not clear traffic: {error}",
      trafficLoadFailed: "Could not load traffic: {error}",
      durationLabel: "Duration",
      streamingLabel: "Streaming response",
      uploadLabel: "Upload",
      downloadLabel: "Download",
      totalLabel: "Total traffic",
      nodeLabel: "Node",
      timeLabel: "Time",
      urlLabel: "URL",
      errorLabel: "Error",
      statusSuccess: "Success",
      statusFailed: "Failed",
      unknownNode: "Unknown node",
      unknownValue: "Unknown",
    };

    const css = [
      ".vlx-root{display:flex;flex-direction:column;gap:14px;max-width:860px;width:100%;color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.55}",
      ".vlx-head{padding:2px 0 2px}",
      ".vlx-kicker{font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:var(--dsw-alias-brand-primary);font-weight:650}",
      ".vlx-title{font-size:20px;line-height:1.3;font-weight:650;margin:3px 0 5px;color:var(--dsw-alias-label-primary)}",
      ".vlx-subtitle{margin:0;color:var(--dsw-alias-label-secondary);font-size:13px}",
      ".vlx-card{display:flex;flex-direction:column;gap:14px;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;padding:16px;background:var(--dsw-alias-bg-layer-1)}",
      ".vlx-card-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}",
      ".vlx-card-title{margin:0;font-size:14px;font-weight:650;color:var(--dsw-alias-label-primary)}",
      ".vlx-status{display:flex;align-items:flex-start;gap:10px}",
      ".vlx-dot{flex:none;width:10px;height:10px;border-radius:50%;margin-top:6px;background:var(--dsw-alias-state-idle-primary)}",
      ".vlx-dot.running{background:var(--dsw-alias-state-success-primary)}",
      ".vlx-dot.starting{background:var(--dsw-alias-state-warn-primary);animation:vlxPulse 1.25s ease-in-out infinite}",
      ".vlx-dot.error{background:var(--dsw-alias-state-error-primary)}",
      "@keyframes vlxPulse{0%,100%{opacity:.45}50%{opacity:1}}",
      ".vlx-status-main{min-width:0;display:flex;flex-direction:column;gap:3px}",
      ".vlx-status-title{font-size:14px;font-weight:650;color:var(--dsw-alias-label-primary)}",
      ".vlx-status-detail{font-size:12px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}",
      ".vlx-badge{display:inline-flex;align-items:center;white-space:nowrap;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;padding:2px 10px;font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2)}",
      ".vlx-badge.running{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 45%,transparent)}",
      ".vlx-badge.starting{color:var(--dsw-alias-state-warn-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,transparent)}",
      ".vlx-badge.error{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,transparent)}",
      ".vlx-progress{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border-radius:10px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2)}",
      ".vlx-progress-text{font-size:12px;color:var(--dsw-alias-label-secondary)}",
      ".vlx-track{height:6px;border-radius:999px;background:var(--dsw-alias-bg-base);overflow:hidden}",
      ".vlx-fill{height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary);transition:width .25s ease}",
      ".vlx-fill.indeterminate{width:35%;animation:vlxSlide 1.3s ease-in-out infinite}",
      "@keyframes vlxSlide{0%{transform:translateX(-120%)}100%{transform:translateX(330%)}}",
      ".vlx-alert{border-radius:10px;padding:9px 12px;font-size:12px;line-height:1.55;border:1px solid transparent;overflow-wrap:anywhere}",
      ".vlx-alert.ok{color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 10%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 30%,transparent)}",
      ".vlx-alert.err{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 30%,transparent)}",
      ".vlx-alert.info{color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2)}",
      ".vlx-core{font-size:11.5px;color:var(--dsw-alias-label-secondary)}",
      ".vlx-form{display:flex;flex-direction:column;gap:13px}",
      ".vlx-field{display:flex;flex-direction:column;gap:6px;min-width:0}",
      ".vlx-label{font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary)}",
      ".vlx-hint{font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-secondary)}",
      ".vlx-input,.vlx-select,.vlx-textarea{box-sizing:border-box;width:100%;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:10px;font:inherit;font-size:13px;outline:none;transition:border-color .14s,box-shadow .14s}",
      ".vlx-input,.vlx-select{height:34px;padding:0 10px}",
      ".vlx-select{padding-right:28px}",
      ".vlx-textarea{min-height:118px;padding:9px 10px;resize:vertical;font-family:ui-monospace,'Cascadia Code',Consolas,monospace;font-size:12px;line-height:1.6}",
      ".vlx-input:focus,.vlx-select:focus,.vlx-textarea:focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,transparent)}",
      ".vlx-input:disabled,.vlx-select:disabled,.vlx-textarea:disabled{opacity:.55;cursor:not-allowed}",
      ".vlx-toggle{display:flex;align-items:flex-start;gap:10px;cursor:pointer}",
      ".vlx-toggle input{flex:none;width:17px;height:17px;margin:2px 0 0;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}",
      ".vlx-toggle-text{display:flex;flex-direction:column;gap:2px}",
      ".vlx-toggle-title{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}",
      ".vlx-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding-top:2px}",
      ".vlx-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:34px;padding:0 14px;border-radius:10px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;font-weight:600;cursor:pointer;transition:background .14s,border-color .14s,color .14s,opacity .14s}",
      ".vlx-btn:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent)}",
      ".vlx-btn.primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}",
      ".vlx-btn.primary:hover:not(:disabled){color:var(--dsw-alias-bg-base);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 88%,var(--dsw-alias-label-primary))}",
      ".vlx-btn:disabled{opacity:.5;cursor:not-allowed}",
      ".vlx-btn.small{height:28px;padding:0 10px;font-size:11.5px;border-radius:8px}",
      ".vlx-btn.danger{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,var(--dsw-alias-border-l2))}",
      ".vlx-btn.danger:hover:not(:disabled){color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent)}",
      ".vlx-node-manager{display:flex;flex-direction:column;gap:8px}",
      ".vlx-manager-head{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}",
      ".vlx-manager-title{font-size:12.5px;font-weight:650;color:var(--dsw-alias-label-primary)}",
      ".vlx-node-list{display:flex;flex-direction:column;gap:6px}",
      ".vlx-node-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-base)}",
      ".vlx-node-row.active{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,var(--dsw-alias-border-l2));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,var(--dsw-alias-bg-base))}",
      ".vlx-node-main{min-width:0;display:flex;flex-direction:column;gap:2px}",
      ".vlx-node-name{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}",
      ".vlx-node-tag{display:inline-flex;align-items:center;border-radius:999px;padding:1px 7px;font-size:10px;font-weight:600;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,transparent)}",
      ".vlx-node-meta{font-size:11px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;font-family:var(--dsw-font-mono,ui-monospace,'Cascadia Code',Consolas,monospace)}",
      ".vlx-node-actions{display:flex;gap:6px;flex:none;flex-wrap:wrap;justify-content:flex-end;align-items:center}",
      ".vlx-advanced{border-top:1px solid var(--dsw-alias-border-l2);padding-top:12px}",
      ".vlx-advanced summary{cursor:pointer;font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-secondary);user-select:none}",
      ".vlx-advanced summary:hover{color:var(--dsw-alias-label-primary)}",
      ".vlx-advanced-body{display:flex;flex-direction:column;gap:13px;padding-top:12px}",
      ".vlx-log{margin:0;padding:10px 12px;border-radius:10px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);font-family:ui-monospace,'Cascadia Code',Consolas,monospace;font-size:11px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere;max-height:190px;overflow:auto}",
      ".vlx-details{border-top:1px solid var(--dsw-alias-border-l2);padding-top:11px}",
      ".vlx-details summary{cursor:pointer;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary)}",
      ".vlx-details .vlx-log{margin-top:9px}",
      ".vlx-tabs{display:flex;gap:2px;border-bottom:1px solid var(--dsw-alias-border-l2);margin-top:-2px}",
      ".vlx-tab{appearance:none;border:none;background:none;cursor:pointer;font:inherit;font-size:13px;padding:8px 15px;color:var(--dsw-alias-label-secondary);border-bottom:2px solid transparent;margin-bottom:-1px;transition:color .14s,border-color .14s}",
      ".vlx-tab:hover{color:var(--dsw-alias-label-primary)}",
      ".vlx-tab.on{color:var(--dsw-alias-label-primary);font-weight:650;border-bottom-color:var(--dsw-alias-brand-primary)}",
      ".vlx-traffic{display:flex;flex-direction:column;gap:14px}",
      ".vlx-traffic-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:2px 2px 0}",
      ".vlx-traffic-heading{display:flex;flex-direction:column;gap:4px;min-width:0}",
      ".vlx-traffic-heading h3{margin:0;font-size:15px;font-weight:650;color:var(--dsw-alias-label-primary)}",
      ".vlx-traffic-heading p{margin:0;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary)}",
      ".vlx-traffic-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
      ".vlx-traffic-meta{font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap}",
      ".vlx-stat-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px}",
      ".vlx-stat{position:relative;display:flex;flex-direction:column;gap:3px;padding:12px 13px 11px 15px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1);overflow:hidden;min-width:0}",
      ".vlx-stat::before{content:'';position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--vlx-stat-color,var(--dsw-alias-brand-primary))}",
      ".vlx-stat.upload{--vlx-stat-color:var(--dsw-alias-state-warn-primary)}",
      ".vlx-stat.download{--vlx-stat-color:var(--dsw-alias-brand-primary)}",
      ".vlx-stat.success{--vlx-stat-color:var(--dsw-alias-state-success-primary)}",
      ".vlx-stat-label{font-size:11px;color:var(--dsw-alias-label-secondary)}",
      ".vlx-stat-value{font-size:20px;line-height:1.2;font-weight:650;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}",
      ".vlx-stat-sub{font-size:10.5px;color:var(--dsw-alias-label-secondary);line-height:1.45;overflow-wrap:anywhere}",
      ".vlx-traffic-grid{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(0,1fr);gap:10px}",
      ".vlx-chart-card{display:flex;flex-direction:column;gap:10px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;padding:13px 14px;background:var(--dsw-alias-bg-layer-1);min-width:0}",
      ".vlx-chart-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap}",
      ".vlx-chart-title{font-size:12.5px;font-weight:650;color:var(--dsw-alias-label-primary)}",
      ".vlx-chart-sub{font-size:10.5px;color:var(--dsw-alias-label-secondary)}",
      ".vlx-chart-legend{display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:10.5px;color:var(--dsw-alias-label-secondary)}",
      ".vlx-legend-item{display:inline-flex;align-items:center;gap:5px}",
      ".vlx-legend-dot{display:inline-block;width:8px;height:8px;border-radius:3px}",
      ".vlx-legend-dot.upload{background:var(--dsw-alias-state-warn-primary)}",
      ".vlx-legend-dot.download{background:var(--dsw-alias-brand-primary)}",
      ".vlx-chart-bars{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:7px;align-items:stretch;height:172px;padding-top:3px}",
      ".vlx-day-col{display:flex;flex-direction:column;align-items:center;gap:5px;min-width:0;height:100%}",
      ".vlx-day-value{font-size:9.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap;min-height:13px;font-variant-numeric:tabular-nums}",
      ".vlx-day-track{flex:1;width:100%;max-width:34px;display:flex;align-items:flex-end;background:color-mix(in srgb,var(--dsw-alias-border-l2) 32%,transparent);border-radius:7px;overflow:hidden}",
      ".vlx-day-stack{width:100%;display:flex;flex-direction:column;border-radius:6px 6px 3px 3px;overflow:hidden;transition:height .25s ease}",
      ".vlx-day-seg{width:100%;display:block}",
      ".vlx-day-seg.upload{background:var(--dsw-alias-state-warn-primary)}",
      ".vlx-day-seg.download{background:var(--dsw-alias-brand-primary)}",
      ".vlx-day-label{font-size:10px;color:var(--dsw-alias-label-secondary);white-space:nowrap;font-variant-numeric:tabular-nums}",
      ".vlx-host-list{display:flex;flex-direction:column;gap:9px}",
      ".vlx-host-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 8px;align-items:center}",
      ".vlx-host-name{font-family:var(--dsw-font-mono,ui-monospace,'Cascadia Code',Consolas,monospace);font-size:11px;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".vlx-host-value{font-size:10.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap;font-variant-numeric:tabular-nums}",
      ".vlx-host-track{grid-column:1/-1;height:7px;border-radius:999px;background:var(--dsw-alias-bg-base);overflow:hidden}",
      ".vlx-host-fill{height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary);transition:width .3s ease}",
      ".vlx-chart-empty{display:flex;align-items:center;justify-content:center;min-height:120px;border:1px dashed var(--dsw-alias-border-l2);border-radius:10px;padding:20px;text-align:center;font-size:11.5px;color:var(--dsw-alias-label-secondary)}",
      ".vlx-logs-card{display:flex;flex-direction:column;gap:11px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;padding:13px 14px;background:var(--dsw-alias-bg-layer-1);min-width:0}",
      ".vlx-logs-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}",
      ".vlx-logs-title{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}",
      ".vlx-logs-title b{font-size:12.5px;font-weight:650;color:var(--dsw-alias-label-primary)}",
      ".vlx-logs-title span{font-size:10.5px;color:var(--dsw-alias-label-secondary)}",
      ".vlx-log-filters{display:flex;gap:7px;align-items:center;flex-wrap:wrap}",
      ".vlx-filter-input,.vlx-filter-select{box-sizing:border-box;height:30px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:0 9px;font:inherit;font-size:11.5px;outline:none}",
      ".vlx-filter-input{flex:1 1 190px;min-width:0}",
      ".vlx-filter-input:focus,.vlx-filter-select:focus{border-color:var(--dsw-alias-brand-primary)}",
      ".vlx-traffic-list{display:flex;flex-direction:column;gap:5px}",
      ".vlx-traffic-item{border:1px solid var(--dsw-alias-border-l2);border-left:3px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-base);overflow:hidden}",
      ".vlx-traffic-item.ok{border-left-color:var(--dsw-alias-state-success-primary)}",
      ".vlx-traffic-item.err{border-left-color:var(--dsw-alias-state-error-primary)}",
      ".vlx-traffic-summary{appearance:none;box-sizing:border-box;width:100%;border:none;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;display:grid;grid-template-columns:58px 48px minmax(0,1fr) 46px 66px 72px;gap:8px;align-items:center;padding:8px 10px}",
      ".vlx-traffic-summary:hover,.vlx-traffic-summary:focus-visible{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,transparent);outline:none}",
      ".vlx-traffic-time{font-size:10.5px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;white-space:nowrap}",
      ".vlx-traffic-method{display:inline-flex;align-items:center;justify-content:center;font-size:9.5px;font-weight:700;letter-spacing:.03em;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);border-radius:5px;padding:1px 5px;white-space:nowrap}",
      ".vlx-traffic-target{display:flex;flex-direction:column;gap:1px;min-width:0}",
      ".vlx-traffic-host{font-size:11.5px;font-weight:600;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".vlx-traffic-path{font-size:10px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--dsw-font-mono,ui-monospace,'Cascadia Code',Consolas,monospace)}",
      ".vlx-traffic-status{font-size:11px;font-weight:650;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}",
      ".vlx-traffic-status.ok{color:var(--dsw-alias-state-success-primary)}",
      ".vlx-traffic-status.err{color:var(--dsw-alias-state-error-primary)}",
      ".vlx-traffic-metric{font-size:10.5px;color:var(--dsw-alias-label-secondary);text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}",
      ".vlx-traffic-detail{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px 14px;padding:11px 12px 12px;border-top:1px dashed var(--dsw-alias-border-l2);background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 60%,transparent)}",
      ".vlx-detail-row{display:flex;flex-direction:column;gap:2px;min-width:0}",
      ".vlx-detail-row.full{grid-column:1/-1}",
      ".vlx-detail-label{font-size:10px;color:var(--dsw-alias-label-secondary)}",
      ".vlx-detail-value{font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}",
      ".vlx-detail-value.mono{font-family:var(--dsw-font-mono,ui-monospace,'Cascadia Code',Consolas,monospace);font-size:10.5px}",
      ".vlx-detail-value.err{color:var(--dsw-alias-state-error-primary)}",
      ".vlx-traffic-empty{display:flex;align-items:center;justify-content:center;min-height:110px;padding:22px;text-align:center;border:1px dashed var(--dsw-alias-border-l2);border-radius:10px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.65}",
      ".vlx-traffic-note{font-size:10.5px;color:var(--dsw-alias-label-secondary);line-height:1.55}",
      ".vlx-foot{display:flex;flex-direction:column;gap:5px;padding:0 2px;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.65}",
      ".vlx-foot b{color:var(--dsw-alias-label-primary);font-weight:600}",
      "@media(max-width:760px){.vlx-stat-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.vlx-traffic-grid{grid-template-columns:minmax(0,1fr)}}",
      "@media(max-width:560px){.vlx-card{padding:13px}.vlx-title{font-size:18px}.vlx-actions .vlx-btn{flex:1 1 auto}.vlx-node-row{flex-direction:column;align-items:stretch}.vlx-node-actions{justify-content:flex-start}.vlx-traffic-summary{grid-template-columns:52px 46px minmax(0,1fr) 44px}.vlx-traffic-metric{display:none}.vlx-traffic-detail{grid-template-columns:minmax(0,1fr)}.vlx-chart-bars{gap:3px}}",
    ].join("");

    function format(template, vars) {
      return String(template).replace(/\{(\w+)\}/g, (_, key) => (vars && vars[key] !== undefined ? String(vars[key]) : ""));
    }

    async function requestJson(url, options) {
      let response;
      try {
        response = await fetch(url, options);
      } catch (error) {
        throw new Error(String((error && error.message) || error));
      }
      let body;
      try { body = await response.json(); } catch { throw new Error(`HTTP ${response.status}`); }
      if (!response.ok || !body || body.ok === false) throw new Error(String((body && body.error) || `HTTP ${response.status}`));
      return body;
    }

    function formatBytes(bytes) {
      const value = Number(bytes);
      if (!Number.isFinite(value) || value <= 0) return "0 B";
      if (value < 1024) return `${Math.round(value)} B`;
      const units = ["KB", "MB", "GB", "TB"];
      let amount = value / 1024;
      let unit = 0;
      while (amount >= 1024 && unit < units.length - 1) { amount /= 1024; unit += 1; }
      const digits = amount >= 100 ? 0 : amount >= 10 ? 1 : 2;
      return `${amount.toFixed(digits)} ${units[unit]}`;
    }

    function formatDuration(ms) {
      const value = Math.max(0, Number(ms) || 0);
      if (value < 1000) return `${Math.round(value)} ms`;
      return `${(value / 1000).toFixed(value < 10000 ? 2 : 1)} s`;
    }

    function formatClock(ts) {
      if (!ts) return "—";
      try {
        return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
      } catch { return "—"; }
    }

    function formatDateTime(ts) {
      try {
        return new Date(ts).toLocaleString([], { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
      } catch { return String(ts || ""); }
    }

    function TrafficPanel({ t }) {
      const [state, setState] = useState({ loaded: false, error: "", data: null });
      const [refreshing, setRefreshing] = useState(false);
      const [filter, setFilter] = useState("");
      const [statusFilter, setStatusFilter] = useState("all");
      const [expandedId, setExpandedId] = useState(null);
      const [clearConfirm, setClearConfirm] = useState(false);
      const [clearing, setClearing] = useState(false);
      const [feedback, setFeedback] = useState(null);
      const aliveRef = React.useRef(true);
      const busyRef = React.useRef(false);
      const loadSeqRef = React.useRef(0);

      async function load(manual) {
        if (busyRef.current) return;
        busyRef.current = true;
        const seq = loadSeqRef.current + 1;
        loadSeqRef.current = seq;
        if (manual) { setRefreshing(true); setFeedback(null); }
        try {
          const next = await requestJson(`${TRAFFIC_API}?days=7&limit=300`, { method: "GET", cache: "no-store" });
          if (aliveRef.current && seq === loadSeqRef.current) setState({ loaded: true, error: "", data: next });
        } catch (error) {
          if (aliveRef.current && seq === loadSeqRef.current) setState((old) => ({ ...old, loaded: true, error: String((error && error.message) || error) }));
        } finally {
          if (seq === loadSeqRef.current) busyRef.current = false;
          if (manual && aliveRef.current) setRefreshing(false);
        }
      }

      useEffect(() => {
        aliveRef.current = true;
        load(false);
        const timer = setInterval(() => load(false), 5000);
        return () => { aliveRef.current = false; clearInterval(timer); };
      }, []);

      async function clearTraffic() {
        if (clearing) return;
        setClearing(true);
        setFeedback(null);
        try {
          const cleared = await requestJson(TRAFFIC_API, {
            method: "POST",
            headers: { "Content-Type": "application/json", [HEADER]: "1" },
            body: JSON.stringify({ action: "clearTraffic" }),
          });
          if (!aliveRef.current) return;
          // Invalidate any poll that started before the clear, and adopt the
          // fresh empty aggregate returned by the same request.
          loadSeqRef.current += 1;
          busyRef.current = false;
          setState({ loaded: true, error: "", data: cleared });
          setClearConfirm(false);
          setExpandedId(null);
          setFeedback({ kind: "ok", text: t("cleared") });
        } catch (error) {
          if (aliveRef.current) setFeedback({ kind: "err", text: format(t("clearFailed"), { error: String((error && error.message) || error) }) });
        } finally {
          if (aliveRef.current) setClearing(false);
        }
      }

      if (!state.loaded && !state.error) {
        return h("section", { className: "vlx-traffic", id: "vlx-panel-traffic", role: "tabpanel", "aria-labelledby": "vlx-tab-traffic" },
          h("div", { className: "vlx-traffic-head" },
            h("div", { className: "vlx-traffic-heading" },
              h("h3", null, t("tabTraffic")),
              h("p", null, t("trafficSubtitle"))
            )
          ),
          h("div", { className: "vlx-chart-empty", role: "status" }, t("trafficLoading"))
        );
      }

      const data = state.data || {
        generatedAt: null, windowDays: 7, summary: { requests: 0, success: 0, errors: 0, successRate: null, uploadBytes: 0, downloadBytes: 0, totalBytes: 0, uploadUnknownRequests: 0 },
        daily: [], hosts: [], entries: [], totalEntries: 0, truncated: false, limit: 300,
      };
      const summary = data.summary || {};
      const requests = Number(summary.requests) || 0;
      const success = Number(summary.success) || 0;
      const errors = Number(summary.errors) || 0;
      const uploadBytes = Number(summary.uploadBytes) || 0;
      const downloadBytes = Number(summary.downloadBytes) || 0;
      const unknownUploads = Number(summary.uploadUnknownRequests) || 0;
      const rate = summary.successRate === null || summary.successRate === undefined ? t("trafficNoData") : `${Math.round(Number(summary.successRate) * 1000) / 10}%`;
      const stats = [
        { key: "requests", label: t("statRequests"), value: requests.toLocaleString(), sub: format(t("statRequestsSub"), { success, errors }), tone: "" },
        { key: "success", label: t("statSuccess"), value: rate, sub: format(t("statSuccessSub"), { success, requests }), tone: "success" },
        { key: "upload", label: t("statUpload"), value: formatBytes(uploadBytes), sub: `${t("statUploadSub")}${unknownUploads > 0 ? ` · ${format(t("unknownUploadNote"), { count: unknownUploads })}` : ""}`, tone: "upload" },
        { key: "download", label: t("statDownload"), value: formatBytes(downloadBytes), sub: t("statDownloadSub"), tone: "download" },
      ];
      const daily = Array.isArray(data.daily) ? data.daily : [];
      const maxDay = Math.max(1, ...daily.map((day) => Number(day.totalBytes) || 0));
      const hasChartData = daily.some((day) => Number(day.requests) > 0);
      const hosts = (Array.isArray(data.hosts) ? data.hosts : []).slice(0, 5);
      const maxHost = Math.max(1, ...hosts.map((host) => Number(host.totalBytes) || Number(host.requests) || 0));
      const entries = Array.isArray(data.entries) ? data.entries : [];
      const needle = filter.trim().toLowerCase();
      const filtered = entries.filter((entry) => {
        if (statusFilter === "ok" && !entry.ok) return false;
        if (statusFilter === "err" && entry.ok) return false;
        if (!needle) return true;
        return `${entry.method} ${entry.host} ${entry.path} ${entry.status} ${entry.node || ""} ${entry.error || ""}`.toLowerCase().includes(needle);
      });

      const detailRow = (label, value, options) => {
        const opts = options || {};
        return h("div", { className: `vlx-detail-row${opts.full ? " full" : ""}` },
          h("span", { className: "vlx-detail-label" }, label),
          h("span", { className: `vlx-detail-value${opts.mono ? " mono" : ""}${opts.error ? " err" : ""}` }, value)
        );
      };

      return h("section", { className: "vlx-traffic", id: "vlx-panel-traffic", role: "tabpanel", "aria-labelledby": "vlx-tab-traffic" },
        h("div", { className: "vlx-traffic-head" },
          h("div", { className: "vlx-traffic-heading" },
            h("h3", null, t("tabTraffic")),
            h("p", null, t("trafficSubtitle"))
          ),
          h("div", { className: "vlx-traffic-tools" },
            h("span", { className: "vlx-traffic-meta" }, data.generatedAt ? format(t("trafficUpdated"), { time: formatClock(data.generatedAt) }) : t("trafficAuto")),
            h("button", { type: "button", className: "vlx-btn small", disabled: refreshing || clearing, onClick: () => load(true) }, refreshing ? t("trafficRefreshing") : t("trafficRefresh")),
            clearConfirm
              ? h(React.Fragment, null,
                h("button", { type: "button", className: "vlx-btn small", disabled: clearing, onClick: () => setClearConfirm(false) }, t("cancel")),
                h("button", { type: "button", className: "vlx-btn small danger", disabled: clearing, onClick: clearTraffic }, clearing ? t("clearing") : t("confirmClear"))
              )
              : h("button", { type: "button", className: "vlx-btn small danger", disabled: requests === 0 || clearing || refreshing, onClick: () => { setClearConfirm(true); setFeedback(null); } }, t("clearTraffic"))
          )
        ),
        feedback ? h("div", { className: `vlx-alert ${feedback.kind}`, role: feedback.kind === "err" ? "alert" : "status" }, feedback.text) : null,
        state.error ? h("div", { className: "vlx-alert err", role: "alert" }, format(t("trafficLoadFailed"), { error: state.error })) : null,
        h("div", { className: "vlx-stat-grid" },
          stats.map((stat) => h("div", { key: stat.key, className: `vlx-stat ${stat.tone}` },
            h("span", { className: "vlx-stat-label" }, stat.label),
            h("strong", { className: "vlx-stat-value" }, stat.value),
            h("span", { className: "vlx-stat-sub" }, stat.sub)
          ))
        ),
        h("div", { className: "vlx-traffic-grid" },
          h("div", { className: "vlx-chart-card" },
            h("div", { className: "vlx-chart-head" },
              h("div", null,
                h("div", { className: "vlx-chart-title" }, t("chartTitle")),
                h("div", { className: "vlx-chart-sub" }, t("chartSubtitle"))
              ),
              h("div", { className: "vlx-chart-legend" },
                h("span", { className: "vlx-legend-item" }, h("span", { className: "vlx-legend-dot upload" }), t("legendUpload")),
                h("span", { className: "vlx-legend-item" }, h("span", { className: "vlx-legend-dot download" }), t("legendDownload"))
              )
            ),
            hasChartData
              ? h("div", { className: "vlx-chart-bars" },
                daily.map((day) => {
                  const total = Number(day.totalBytes) || 0;
                  const up = Number(day.uploadBytes) || 0;
                  const down = Number(day.downloadBytes) || 0;
                  const height = total > 0 ? Math.max(3, Math.min(100, (total / maxDay) * 100)) : 0;
                  const upPct = total > 0 ? (up / total) * 100 : 0;
                  const downPct = total > 0 ? (down / total) * 100 : 0;
                  const dayLabel = `${day.date} · ${format(t("chartRequests"), { count: Number(day.requests) || 0 })} · ${t("legendUpload")} ${formatBytes(up)} · ${t("legendDownload")} ${formatBytes(down)} · ${format(t("chartTotal"), { total: formatBytes(total) })}`;
                  return h("div", { key: day.date, className: "vlx-day-col", role: "img", "aria-label": dayLabel, title: `${day.date} · ${format(t("chartRequests"), { count: Number(day.requests) || 0 })} · ${format(t("chartTotal"), { total: formatBytes(total) })}` },
                    h("span", { className: "vlx-day-value" }, total > 0 ? formatBytes(total) : ""),
                    h("div", { className: "vlx-day-track" },
                      total > 0 ? h("div", { className: "vlx-day-stack", style: { height: `${height}%` } },
                        up > 0 ? h("span", { className: "vlx-day-seg upload", style: { height: `${upPct}%` } }) : null,
                        down > 0 ? h("span", { className: "vlx-day-seg download", style: { height: `${downPct}%` } }) : null
                      ) : null
                    ),
                    h("span", { className: "vlx-day-label" }, String(day.date || "").slice(5))
                  );
                })
              )
              : h("div", { className: "vlx-chart-empty" }, t("chartEmpty"))
          ),
          h("div", { className: "vlx-chart-card" },
            h("div", { className: "vlx-chart-head" },
              h("div", null,
                h("div", { className: "vlx-chart-title" }, t("hostsTitle")),
                h("div", { className: "vlx-chart-sub" }, t("hostsSubtitle"))
              )
            ),
            hosts.length > 0
              ? h("div", { className: "vlx-host-list" },
                hosts.map((host) => {
                  const metric = Number(host.totalBytes) || Number(host.requests) || 0;
                  const width = Math.max(2, Math.min(100, (metric / maxHost) * 100));
                  return h("div", { key: host.host, className: "vlx-host-row", title: `${host.host} · ${format(t("hostRequests"), { count: host.requests })}${host.errors ? ` · ${format(t("hostError"), { count: host.errors })}` : ""}` },
                    h("span", { className: "vlx-host-name" }, host.host),
                    h("span", { className: "vlx-host-value" }, `${formatBytes(host.totalBytes)} · ${format(t("hostRequests"), { count: host.requests })}`),
                    h("div", { className: "vlx-host-track" }, h("div", { className: "vlx-host-fill", style: { width: `${width}%` } }))
                  );
                })
              )
              : h("div", { className: "vlx-chart-empty" }, t("hostsEmpty"))
          )
        ),
        h("div", { className: "vlx-logs-card" },
          h("div", { className: "vlx-logs-head" },
            h("div", { className: "vlx-logs-title" },
              h("b", null, t("logsTitle")),
              h("span", null, format(t("logsCount"), { shown: filtered.length, total: Number(data.totalEntries) || entries.length }))
            ),
            h("div", { className: "vlx-log-filters" },
              h("input", { className: "vlx-filter-input", type: "search", value: filter, placeholder: t("filterPlaceholder"), "aria-label": t("filterPlaceholder"), onChange: (event) => setFilter(event.target.value) }),
              h("select", { className: "vlx-filter-select", value: statusFilter, "aria-label": t("logsTitle"), onChange: (event) => setStatusFilter(event.target.value) },
                h("option", { value: "all" }, t("filterAll")),
                h("option", { value: "ok" }, t("filterOk")),
                h("option", { value: "err" }, t("filterErr"))
              )
            )
          ),
          h("div", { className: "vlx-traffic-note" },
            format(t("logsHint"), { limit: Number(data.limit) || 300 }),
            data.truncated ? ` ${format(t("logsTruncated"), { shown: entries.length, total: Number(data.totalEntries) || entries.length })}` : ""
          ),
          filtered.length > 0
            ? h("div", { className: "vlx-traffic-list" },
              filtered.map((entry) => {
                const open = expandedId === entry.id;
                const total = (Number(entry.uploadBytes) || 0) + (Number(entry.downloadBytes) || 0);
                return h("div", { key: entry.id, className: `vlx-traffic-item ${entry.ok ? "ok" : "err"}` },
                  h("button", { type: "button", className: "vlx-traffic-summary", "aria-expanded": open ? "true" : "false", onClick: () => setExpandedId(open ? null : entry.id) },
                    h("span", { className: "vlx-traffic-time" }, formatClock(entry.ts)),
                    h("span", { className: "vlx-traffic-method" }, entry.method),
                    h("span", { className: "vlx-traffic-target" },
                      h("span", { className: "vlx-traffic-host" }, entry.host || entry.url || "—"),
                      h("span", { className: "vlx-traffic-path" }, entry.path || "/")
                    ),
                    h("span", { className: `vlx-traffic-status ${entry.ok ? "ok" : "err"}` }, entry.status ? String(entry.status) : t("statusFailed")),
                    h("span", { className: "vlx-traffic-metric" }, formatDuration(entry.durationMs)),
                    h("span", { className: "vlx-traffic-metric" }, formatBytes(total))
                  ),
                  open ? h("div", { className: "vlx-traffic-detail" },
                    detailRow(t("timeLabel"), formatDateTime(entry.ts)),
                    detailRow(t("statusLabel"), `${entry.status || "—"} · ${entry.ok ? t("statusSuccess") : t("statusFailed")}`),
                    detailRow(t("urlLabel"), entry.url || "—", { full: true, mono: true }),
                    detailRow(t("nodeLabel"), entry.node || t("unknownNode")),
                    detailRow(t("durationLabel"), formatDuration(entry.durationMs)),
                    detailRow(t("uploadLabel"), entry.uploadUnknown ? t("unknownValue") : formatBytes(entry.uploadBytes)),
                    detailRow(t("downloadLabel"), formatBytes(entry.downloadBytes)),
                    detailRow(t("totalLabel"), formatBytes(total)),
                    entry.streaming ? detailRow(t("streamingLabel"), "SSE / text/event-stream") : null,
                    entry.error ? detailRow(t("errorLabel"), entry.error, { full: true, mono: true, error: true }) : null
                  ) : null
                );
              })
            )
            : h("div", { className: "vlx-traffic-empty" }, needle || statusFilter !== "all" ? t("logsNoMatch") : t("logsEmpty"))
        )
      );
    }

    function PhaseBadge({ phase, t }) {
      const label = phase === "running" ? t("badgeRunning") : phase === "starting" ? t("badgeStarting") : phase === "error" ? t("badgeError") : t("badgeOff");
      return h("span", { className: `vlx-badge ${phase}` }, label);
    }

    function Progress({ core, t }) {
      if (!core || core.phase !== "downloading") return null;
      const extracting = typeof core.message === "string" && /extracting/i.test(core.message);
      const official = core.source === "official";
      const percent = typeof core.percent === "number" ? core.percent : null;
      let text;
      if (extracting) text = t("extractingCore");
      else if (official) text = format(t("fallbackOfficial"), { percent: percent === null ? "" : `${percent}%` });
      else if (core.source === "mirror") text = format(t("downloadingMirror"), { percent: percent === null ? "" : `${percent}%` });
      else text = format(t("downloadingGeneric"), { percent: percent === null ? "" : `${percent}%` });
      return h("div", { className: "vlx-progress", role: "status", "aria-live": "polite" },
        h("div", { className: "vlx-progress-text" }, text),
        h("div", { className: "vlx-track", role: "progressbar", "aria-label": t("progressAria"), "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": percent === null ? undefined : percent },
          h("div", { className: `vlx-fill${percent === null ? " indeterminate" : ""}`, style: percent === null ? undefined : { width: `${Math.max(0, Math.min(100, percent))}%` } })
        )
      );
    }

    function Section({ t }) {
      const [form, setForm] = useState({
        enabled: false, selectedNode: 0, nodesText: "",
        bypassHosts: "localhost, 127.0.0.1, ::1, [::1], .local",
        probeUrl: "https://www.cloudflare.com/cdn-cgi/trace",
        downloadMirror: "https://gh-proxy.com/",
      });
      const [server, setServer] = useState({ loaded: false, error: "", data: null });
      const [busy, setBusy] = useState("");
      const [feedback, setFeedback] = useState(null);
      const [probe, setProbe] = useState({ running: false, result: null, error: "" });
      const [deleteTarget, setDeleteTarget] = useState(null);
      const [tab, setTab] = useState("proxy");
      const aliveRef = React.useRef(true);
      const probeSeqRef = React.useRef(0);

      function resetProbe() {
        // Invalidate any in-flight probe response and clear stale feedback.
        probeSeqRef.current += 1;
        setProbe({ running: false, result: null, error: "" });
      }

      function syncForm(data) {
        const value = data && data.value ? data.value : {};
        setForm({
          enabled: Boolean(value.enabled),
          selectedNode: Number(value.selectedNode) || 0,
          nodesText: "",
          bypassHosts: Array.isArray(value.bypassHosts) ? value.bypassHosts.join(", ") : "",
          probeUrl: value.probeUrl || "https://www.cloudflare.com/cdn-cgi/trace",
          downloadMirror: value.downloadMirror || "https://gh-proxy.com/",
        });
      }

      useEffect(() => {
        aliveRef.current = true;
        let busyLoading = false;
        async function refresh(initial) {
          if (busyLoading) return;
          busyLoading = true;
          try {
            const data = await requestJson(API, { method: "GET", cache: "no-store" });
            if (!aliveRef.current) return;
            setServer({ loaded: true, error: "", data });
            if (initial) syncForm(data);
          } catch (error) {
            if (!aliveRef.current) return;
            setServer((old) => ({ loaded: true, error: String((error && error.message) || error), data: old.data }));
          } finally {
            busyLoading = false;
          }
        }
        refresh(true);
        const timer = setInterval(() => refresh(false), 1200);
        return () => { aliveRef.current = false; clearInterval(timer); };
      }, []);

      const data = server.data;
      const engine = data && data.engine ? data.engine : { phase: "off", core: { phase: "missing", version: "v26.12.22" }, logs: [], node: null };
      const nodes = data && Array.isArray(data.nodes) ? data.nodes : [];
      const phase = engine.phase || "off";
      const core = engine.core || { phase: "missing", version: "v26.12.22" };
      const draftNodes = form.nodesText.trim() !== "";
      const selected = Number.isInteger(Number(form.selectedNode)) ? Number(form.selectedNode) : 0;
      const locked = Boolean(busy) || probe.running;

      function update(field, value) {
        resetProbe();
        setDeleteTarget(null);
        setForm((old) => ({ ...old, [field]: value }));
        setFeedback(null);
      }

      function onTabKeyDown(event) {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const next = tab === "proxy" ? "traffic" : "proxy";
        setTab(next);
        if (typeof document !== "undefined") {
          const target = document.getElementById(`vlx-tab-${next}`);
          if (target && typeof target.focus === "function") target.focus();
        }
      }

      async function save() {
        if (busy || probe.running) return;
        resetProbe();
        setDeleteTarget(null);
        setBusy("save");
        setFeedback(null);
        try {
          const payload = {
            action: "save",
            enabled: Boolean(form.enabled),
            selectedNode: Number(form.selectedNode) || 0,
            nodesText: form.nodesText,
            bypassHosts: form.bypassHosts,
            probeUrl: form.probeUrl,
            downloadMirror: form.downloadMirror,
          };
          const next = await requestJson(API, {
            method: "POST",
            headers: { "Content-Type": "application/json", [HEADER]: "1" },
            body: JSON.stringify(payload),
          });
          if (!aliveRef.current) return;
          setServer({ loaded: true, error: "", data: next });
          syncForm(next);
          setFeedback({ kind: "ok", text: t("saved") });
        } catch (error) {
          if (aliveRef.current) setFeedback({ kind: "err", text: format(t("saveFailed"), { error: String((error && error.message) || error) }) });
        } finally {
          if (aliveRef.current) setBusy("");
        }
      }

      async function testNode() {
        if (probe.running || busy) return;
        setDeleteTarget(null);
        const seq = probeSeqRef.current + 1;
        probeSeqRef.current = seq;
        setProbe({ running: true, result: null, error: "" });
        try {
          const payload = {
            action: "test",
            nodesText: form.nodesText,
            selectedNode: Number(form.selectedNode) || 0,
            probeUrl: form.probeUrl,
            downloadMirror: form.downloadMirror,
          };
          const response = await requestJson(API, {
            method: "POST",
            headers: { "Content-Type": "application/json", [HEADER]: "1" },
            body: JSON.stringify(payload),
          });
          const result = response.result || {};
          if (!aliveRef.current || seq !== probeSeqRef.current) return;
          if (result.ok) setProbe({ running: false, result, error: "" });
          else setProbe({ running: false, result: null, error: String(result.error || "probe failed") });
        } catch (error) {
          if (aliveRef.current && seq === probeSeqRef.current) setProbe({ running: false, result: null, error: String((error && error.message) || error) });
        }
      }

      async function reload() {
        if (busy || probe.running) return;
        resetProbe();
        setDeleteTarget(null);
        setBusy("load");
        try {
          const next = await requestJson(API, { method: "GET", cache: "no-store" });
          if (!aliveRef.current) return;
          setServer({ loaded: true, error: "", data: next });
          syncForm(next);
          setFeedback(null);
        } catch (error) {
          if (aliveRef.current) setFeedback({ kind: "err", text: format(t("loadFailed"), { error: String((error && error.message) || error) }) });
        } finally {
          if (aliveRef.current) setBusy("");
        }
      }

      async function deleteNode(index) {
        if (busy || probe.running) return;
        resetProbe();
        setBusy("delete");
        setFeedback(null);
        try {
          const next = await requestJson(API, {
            method: "POST",
            headers: { "Content-Type": "application/json", [HEADER]: "1" },
            body: JSON.stringify({ action: "deleteNode", index }),
          });
          if (!aliveRef.current) return;
          setServer({ loaded: true, error: "", data: next });
          setForm((old) => ({
            ...old,
            enabled: Boolean(next.value && next.value.enabled),
            selectedNode: Number(next.value && next.value.selectedNode) || 0,
          }));
          setDeleteTarget(null);
          setFeedback({ kind: "ok", text: t("nodeDeleted") });
        } catch (error) {
          if (aliveRef.current) setFeedback({ kind: "err", text: format(t("deleteFailed"), { error: String((error && error.message) || error) }) });
        } finally {
          if (aliveRef.current) setBusy("");
        }
      }

      const probePreparing = probe.running && core.phase === "downloading";
      const displayPhase = (phase === "off" || phase === "error") && probePreparing ? "starting" : phase;
      let statusTitle = t("statusOff");
      let statusDetail = t("statusOffDetail");
      if (displayPhase === "running") {
        statusTitle = t("statusRunning");
        statusDetail = engine.node
          ? format(t("statusRunningDetail"), { remark: engine.node.remark, endpoint: engine.node.endpoint, security: engine.node.security, network: engine.node.network })
          : t("statusRunning");
      } else if (displayPhase === "starting") {
        const downloading = core.phase === "downloading";
        statusTitle = downloading ? t("statusPreparing") : t("statusStarting");
        statusDetail = downloading ? t("statusPreparingDetail") : t("statusStartingDetail");
      } else if (displayPhase === "error") {
        statusTitle = t("statusError");
        statusDetail = t("statusErrorDetail");
      }

      let coreState = t("coreMissing");
      if (core.phase === "ready") coreState = format(t("coreReady"), { source: t(core.source === "download" ? "sourceDownload" : core.source === "env" ? "sourceEnv" : "sourceCache") });
      else if (core.phase === "downloading") coreState = t("coreDownloading");
      else if (core.phase === "error") coreState = t("coreError");
      const coreLine = format(t("coreLine"), { version: core.version || "v26.12.22", state: coreState });

      const testText = probe.running
        ? t("testingHint")
        : probe.error
          ? format(t("testFailed"), { error: probe.error })
          : probe.result && probe.result.ok
            ? probe.result.exitIp
              ? format(t("testOk"), { ms: probe.result.latencyMs, ip: probe.result.exitIp, status: probe.result.status })
              : format(t("testOkNoIp"), { ms: probe.result.latencyMs, status: probe.result.status })
            : "";
      const testKind = probe.running ? "info" : probe.error ? "err" : "ok";

      const logs = Array.isArray(engine.logs) ? engine.logs : [];

      return h("div", { className: "vlx-root" },
        h("style", null, css),
        h("header", { className: "vlx-head" },
          h("div", { className: "vlx-kicker" }, t("kicker")),
          h("h2", { className: "vlx-title" }, t("title")),
          h("p", { className: "vlx-subtitle" }, t("subtitle"))
        ),
        h("div", { className: "vlx-tabs", role: "tablist", "aria-label": t("title"), onKeyDown: onTabKeyDown },
          h("button", { id: "vlx-tab-proxy", type: "button", role: "tab", "aria-selected": tab === "proxy" ? "true" : "false", "aria-controls": "vlx-panel-proxy", tabIndex: tab === "proxy" ? 0 : -1, className: `vlx-tab${tab === "proxy" ? " on" : ""}`, onClick: () => setTab("proxy") }, t("tabProxy")),
          h("button", { id: "vlx-tab-traffic", type: "button", role: "tab", "aria-selected": tab === "traffic" ? "true" : "false", "aria-controls": "vlx-panel-traffic", tabIndex: tab === "traffic" ? 0 : -1, className: `vlx-tab${tab === "traffic" ? " on" : ""}`, onClick: () => setTab("traffic") }, t("tabTraffic"))
        ),
        tab === "traffic"
          ? h(TrafficPanel, { t })
          : h("div", { id: "vlx-panel-proxy", role: "tabpanel", "aria-labelledby": "vlx-tab-proxy", style: { display: "contents" } }, !server.loaded
          ? h("div", { className: "vlx-alert info", role: "status" }, t("statusStarting"))
          : server.error && !data
            ? h("div", { className: "vlx-alert err", role: "alert" }, format(t("loadFailed"), { error: server.error }))
            : h(React.Fragment, null,
              h("section", { className: "vlx-card", "aria-label": t("statusTitle") },
                h("div", { className: "vlx-card-head" },
                  h("h3", { className: "vlx-card-title" }, t("statusTitle")),
                  h(PhaseBadge, { phase: displayPhase, t })
                ),
                h("div", { className: "vlx-status", role: "status", "aria-live": "polite" },
                  h("span", { className: `vlx-dot ${displayPhase}`, "aria-hidden": "true" }),
                  h("div", { className: "vlx-status-main" },
                    h("div", { className: "vlx-status-title" }, statusTitle),
                    h("div", { className: "vlx-status-detail" }, statusDetail)
                  )
                ),
                core.phase === "downloading" ? h(Progress, { core, t }) : null,
                h("div", { className: "vlx-core" }, coreLine),
                phase === "error" && engine.error ? h("div", { className: "vlx-alert err" }, engine.error) : null,
                logs.length > 0
                  ? h("details", { className: "vlx-details" },
                    h("summary", null, t("diagnostics")),
                    h("pre", { className: "vlx-log" }, logs.slice(-12).join("\n"))
                  )
                  : null
              ),
              h("section", { className: "vlx-card", "aria-label": t("configTitle") },
                h("div", { className: "vlx-card-head" },
                  h("h3", { className: "vlx-card-title" }, t("configTitle"))
                ),
                h("div", { className: "vlx-form" },
                  h("label", { className: "vlx-toggle" },
                    h("input", { type: "checkbox", role: "switch", "aria-checked": form.enabled ? "true" : "false", checked: form.enabled, disabled: locked, onChange: (event) => update("enabled", event.target.checked) }),
                    h("span", { className: "vlx-toggle-text" },
                      h("span", { className: "vlx-toggle-title" }, t("enable")),
                      h("span", { className: "vlx-hint" }, t("enableHint"))
                    )
                  ),
                  h("div", { className: "vlx-field" },
                    h("label", { className: "vlx-label", htmlFor: "vlx-node-select" }, t("nodeSelect")),
                    h("select", {
                      id: "vlx-node-select", className: "vlx-select", value: String(selected),
                      disabled: draftNodes || nodes.length === 0 || locked,
                      onChange: (event) => update("selectedNode", Number(event.target.value)),
                    },
                      nodes.length === 0 ? h("option", { value: "0" }, t("nodesNone")) : null,
                      nodes.map((node) => h("option", { key: `${node.index}-${node.endpoint}`, value: String(node.index) },
                        `${node.remark} · ${node.endpoint} · ${node.security}/${node.network}${node.flow ? ` · ${node.flow}` : ""}`
                      ))
                    ),
                    h("div", { className: "vlx-hint" }, draftNodes ? t("nodeSelectNewHint") : nodes.length > 0 ? t("nodeSelectHint") : t("selectNoneHint"))
                  ),
                  nodes.length > 0
                    ? h("div", { className: "vlx-node-manager" },
                      h("div", { className: "vlx-manager-head" },
                        h("span", { className: "vlx-manager-title" }, t("nodeManagerTitle"))
                      ),
                      h("div", { className: "vlx-node-list" },
                        nodes.map((node) => {
                          const isActive = node.index === (Number(data && data.value ? data.value.selectedNode : 0) || 0);
                          const confirming = deleteTarget === node.index;
                          return h("div", { key: `${node.index}-${node.endpoint}`, className: `vlx-node-row${isActive ? " active" : ""}` },
                            h("div", { className: "vlx-node-main" },
                              h("div", { className: "vlx-node-name" },
                                node.remark,
                                isActive ? h("span", { className: "vlx-node-tag" }, t("nodeActiveTag")) : null
                              ),
                              h("div", { className: "vlx-node-meta" }, `${node.endpoint} · ${node.security}/${node.network}${node.flow ? ` · ${node.flow}` : ""}`)
                            ),
                            h("div", { className: "vlx-node-actions" },
                              confirming
                                ? h(React.Fragment, null,
                                  h("button", { type: "button", className: "vlx-btn small", disabled: locked, onClick: () => setDeleteTarget(null) }, t("cancel")),
                                  h("button", { type: "button", className: "vlx-btn small danger", disabled: locked, onClick: () => deleteNode(node.index) }, busy === "delete" ? t("deleting") : t("confirmDelete"))
                                )
                                : h("button", { type: "button", className: "vlx-btn small danger", disabled: locked, onClick: () => { setDeleteTarget(node.index); setFeedback(null); } }, t("deleteNode"))
                            )
                          );
                        })
                      ),
                      h("div", { className: "vlx-hint" }, t("nodeManagerHint"))
                    )
                    : null,
                  h("div", { className: "vlx-field" },
                    h("label", { className: "vlx-label", htmlFor: "vlx-nodes" }, t("nodesTextLabel")),
                    h("textarea", {
                      id: "vlx-nodes", className: "vlx-textarea", value: form.nodesText,
                      placeholder: t("nodesPlaceholder"), spellCheck: false, autoComplete: "off",
                      disabled: locked,
                      onChange: (event) => {
                        const value = event.target.value;
                        resetProbe();
                        setDeleteTarget(null);
                        setForm((old) => ({ ...old, nodesText: value }));
                        setFeedback(null);
                      },
                    }),
                    h("div", { className: "vlx-hint" }, nodes.length > 0 ? format(t("nodesSaved"), { count: nodes.length }) : t("nodesNone")),
                    h("div", { className: "vlx-hint" }, t("nodesTextHint"))
                  ),
                  h("details", { className: "vlx-advanced" },
                    h("summary", null, t("advanced")),
                    h("div", { className: "vlx-advanced-body" },
                      h("div", { className: "vlx-field" },
                        h("label", { className: "vlx-label", htmlFor: "vlx-bypass" }, t("bypassLabel")),
                        h("input", { id: "vlx-bypass", className: "vlx-input", type: "text", value: form.bypassHosts, disabled: locked, spellCheck: false, onChange: (event) => update("bypassHosts", event.target.value) }),
                        h("div", { className: "vlx-hint" }, t("bypassHint"))
                      ),
                      h("div", { className: "vlx-field" },
                        h("label", { className: "vlx-label", htmlFor: "vlx-probe-url" }, t("probeUrlLabel")),
                        h("input", { id: "vlx-probe-url", className: "vlx-input", type: "url", value: form.probeUrl, disabled: locked, spellCheck: false, onChange: (event) => update("probeUrl", event.target.value) }),
                        h("div", { className: "vlx-hint" }, t("probeUrlHint"))
                      ),
                      h("div", { className: "vlx-field" },
                        h("label", { className: "vlx-label", htmlFor: "vlx-mirror" }, t("mirrorLabel")),
                        h("input", { id: "vlx-mirror", className: "vlx-input", type: "url", value: form.downloadMirror, disabled: locked, spellCheck: false, onChange: (event) => update("downloadMirror", event.target.value) }),
                        h("div", { className: "vlx-hint" }, t("mirrorHint"))
                      )
                    )
                  ),
                  h("div", { className: "vlx-actions" },
                    h("button", { type: "button", className: "vlx-btn primary", disabled: Boolean(busy) || probe.running, onClick: save }, busy === "save" ? t("saving") : t("save")),
                    h("button", { type: "button", className: "vlx-btn", disabled: Boolean(busy) || probe.running, onClick: testNode }, probe.running ? t("testing") : t("test")),
                    h("button", { type: "button", className: "vlx-btn", disabled: Boolean(busy) || probe.running, onClick: reload }, t("reload"))
                  ),
                  feedback ? h("div", { className: `vlx-alert ${feedback.kind}`, role: feedback.kind === "err" ? "alert" : "status" }, feedback.text) : null,
                  server.error && data ? h("div", { className: "vlx-alert err", role: "status" }, format(t("loadFailed"), { error: server.error })) : null,
                  testText ? h("div", { className: `vlx-alert ${testKind}`, role: testKind === "err" ? "alert" : "status", "aria-live": "polite" }, testText) : null
                )
              ),
              h("div", { className: "vlx-foot" },
                h("div", null, h("b", null, `${t("footerTitle")} · `), t("footerScope")),
                h("div", null, t("footerSafety"))
              )
            )
          )
      );
    }

    return {
      inject: ["slots", "locale"],
      apply(ctx) {
        const t = ctx.locale.bind(NS);
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), "dsh-vless-proxy: section dictionaries");
        ctx.slots.inject("settings.section", () => ctx.slots.register({
          name: "settings.section",
          id: "vless-proxy",
          order: 41,
          label: () => t("nav"),
          locale: NS,
          inject: () => ({ t }),
        }, Section));
      },
    };
  },
});
