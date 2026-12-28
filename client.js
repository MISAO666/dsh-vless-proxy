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
      ".vlx-foot{display:flex;flex-direction:column;gap:5px;padding:0 2px;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.65}",
      ".vlx-foot b{color:var(--dsw-alias-label-primary);font-weight:600}",
      "@media(max-width:560px){.vlx-card{padding:13px}.vlx-title{font-size:18px}.vlx-actions .vlx-btn{flex:1 1 auto}.vlx-node-row{flex-direction:column;align-items:stretch}.vlx-node-actions{justify-content:flex-start}}",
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
        !server.loaded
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
