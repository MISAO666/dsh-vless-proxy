// Hostname matching for the per-plugin bypass list. Loopback destinations are
// bypassed by default so Host-local calls never enter the remote VLESS tunnel.

function normalizeHost(hostname) {
  let host = String(hostname || "").trim().toLowerCase();
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  while (host.endsWith(".") && host.length > 1) host = host.slice(0, -1);
  return host;
}

function looksLikeIp(host) {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":");
}

/**
 * Rules: exact hostname, domain suffix (example.com also covers its subdomains),
 * leading-dot suffix (.example.com), or "*" for everything.
 */
export function shouldBypassHost(hostname, rules) {
  const host = normalizeHost(hostname);
  if (!host || !Array.isArray(rules)) return false;
  for (const raw of rules) {
    let rule = normalizeHost(raw);
    if (!rule) continue;
    if (rule === "*") return true;
    if (rule.startsWith("*.")) rule = rule.slice(1);
    if (rule.startsWith(".")) {
      const bare = rule.slice(1);
      if (host === bare || host.endsWith(rule)) return true;
      continue;
    }
    if (host === rule) return true;
    if (!looksLikeIp(host) && !looksLikeIp(rule) && host.endsWith(`.${rule}`)) return true;
  }
  return false;
}
