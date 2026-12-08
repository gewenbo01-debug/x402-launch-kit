/**
 * Live 10-Point x402 + Remote MCP Readiness Auditor & Programmatic SEO Guides.
 */

import { assertSafePublicUrl } from "./ssrf.js";

const FETCH_TIMEOUT_MS = 6500;

async function safeFetch(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const started = Date.now();
  try {
    const res = await fetch(url, {
      ...options,
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "x402-LaunchKit-Auditor/1.0 (+https://x402-launch-kit-omega.vercel.app)",
        ...(options.headers || {}),
      },
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return {
      ok: true,
      status: res.status,
      latencyMs: Date.now() - started,
      headers: Object.fromEntries(res.headers.entries()),
      text,
      json,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      latencyMs: Date.now() - started,
      headers: {},
      text: "",
      json: null,
      error: err.name === "AbortError" ? "timeout" : err.message,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function gradeFromScore(score) {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  if (score >= 40) return "D";
  return "F";
}

export function validatePayment402Payload({ status, headers, json }) {
  const issues = [];
  if (status !== 402) {
    issues.push(`Expected HTTP 402 without payment header, got HTTP ${status}`);
  }
  const paymentRequiredHeader = headers?.["payment-required"] || headers?.["PAYMENT-REQUIRED"];
  let headerDecoded = null;
  if (paymentRequiredHeader) {
    try {
      headerDecoded = JSON.parse(Buffer.from(paymentRequiredHeader, "base64").toString("utf8"));
    } catch {
      issues.push("PAYMENT-REQUIRED header is present but not valid base64 JSON");
    }
  } else {
    issues.push("Missing PAYMENT-REQUIRED header (required by x402 v2 clients)");
  }

  const body = json || headerDecoded;
  if (!body || !Array.isArray(body.accepts) || body.accepts.length === 0) {
    issues.push("Missing accepts[] array in 402 PaymentRequired payload");
  } else {
    const req0 = body.accepts[0];
    if (!req0.network) issues.push("accepts[0].network missing (expected eip155:8453)");
    if (!req0.payTo) issues.push("accepts[0].payTo missing");
    if (!req0.asset) issues.push("accepts[0].asset missing");
  }

  const bazaar = body?.extensions?.bazaar;
  const hasBazaar = Boolean(bazaar && bazaar.info && bazaar.schema);
  if (!hasBazaar) {
    issues.push("Missing extensions.bazaar.info or extensions.bazaar.schema (needed for x402scan & Bazaar discovery)");
  }

  return {
    valid402: status === 402 && Boolean(body?.accepts?.length),
    hasHeader: Boolean(headerDecoded),
    hasBazaar,
    acceptsCount: Array.isArray(body?.accepts) ? body.accepts.length : 0,
    issues,
  };
}

export async function runFastCheck(rawUrl, { fetchImpl = safeFetch, resolveDns = true } = {}) {
  const parsed = await assertSafePublicUrl(rawUrl, { resolveDns });
  const origin = parsed.origin;

  const [homeRes, x402JsonRes, x402AltRes, openApiRes, llmsRes] = await Promise.all([
    fetchImpl(`${origin}/`),
    fetchImpl(`${origin}/.well-known/x402.json`),
    fetchImpl(`${origin}/.well-known/x402`),
    fetchImpl(`${origin}/openapi.json`),
    fetchImpl(`${origin}/llms.txt`),
  ]);

  const x402Manifest = x402JsonRes.status === 200 && x402JsonRes.json ? x402JsonRes : x402AltRes;
  const hasX402Manifest = x402Manifest.status === 200 && Boolean(x402Manifest.json);
  const hasOpenApi = openApiRes.status === 200 && Boolean(openApiRes.json?.openapi || openApiRes.json?.paths);
  const hasLlmsTxt = llmsRes.status === 200 && llmsRes.text.trim().length > 20;
  const hasGlamaBacklink = homeRes.status === 200 && homeRes.text.includes("glama.ai/mcp/connectors");

  const checks = [
    { id: "https_origin", label: "HTTPS Origin Reachable", weight: 20, passed: parsed.protocol === "https:" && homeRes.status === 200, detail: `HTTP ${homeRes.status} (${homeRes.latencyMs}ms)` },
    { id: "well_known_x402", label: "/.well-known/x402(.json) Discovery", weight: 20, passed: hasX402Manifest, detail: hasX402Manifest ? `${(x402Manifest.json?.resources || []).length} resource(s) declared` : `HTTP ${x402JsonRes.status}` },
    { id: "openapi_spec", label: "/openapi.json Spec", weight: 20, passed: hasOpenApi, detail: hasOpenApi ? `OpenAPI ${openApiRes.json?.openapi || "ok"}` : `HTTP ${openApiRes.status}` },
    { id: "llms_txt", label: "/llms.txt Agent Guide", weight: 20, passed: hasLlmsTxt, detail: hasLlmsTxt ? `${llmsRes.text.length} bytes` : `HTTP ${llmsRes.status}` },
    { id: "glama_backlink", label: "Glama Connector Backlink", weight: 20, passed: hasGlamaBacklink, detail: hasGlamaBacklink ? "Found glama.ai/mcp/connectors link" : "Not found on /" },
  ];

  const score = checks.reduce((acc, c) => acc + (c.passed ? c.weight : 0), 0);

  return {
    mode: "fast",
    targetOrigin: origin,
    score,
    grade: gradeFromScore(score),
    checks,
    discoveredResources: x402Manifest.json?.resources || [],
    mcpEndpointGuess: x402Manifest.json?.mcp_endpoint || `${origin}/mcp`,
  };
}

export async function runDeepAudit(rawUrl, { fetchImpl = safeFetch, resolveDns = true } = {}) {
  const fast = await runFastCheck(rawUrl, { fetchImpl, resolveDns });
  const origin = fast.targetOrigin;

  const mcpUrl = fast.mcpEndpointGuess || `${origin}/mcp`;
  const [mcpInitRes, mcpToolsRes, robotsRes, sitemapRes, openApiRes] = await Promise.all([
    fetchImpl(mcpUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "x402-LaunchKit", version: "1.0.0" } },
      }),
    }),
    fetchImpl(mcpUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
    }),
    fetchImpl(`${origin}/robots.txt`),
    fetchImpl(`${origin}/sitemap.xml`),
    fetchImpl(`${origin}/openapi.json`),
  ]);

  const mcpInitOk = mcpInitRes.status === 200 && Boolean(mcpInitRes.json?.result?.serverInfo);
  const tools = mcpToolsRes.json?.result?.tools || [];
  const mcpToolsOk = mcpToolsRes.status === 200 && Array.isArray(tools) && tools.length > 0;
  const hasAnnotations = mcpToolsOk && tools.some((t) => t.annotations && typeof t.annotations.readOnlyHint === "boolean");

  // Check OpenAPI x-payment-info
  const pathsObj = openApiRes.json?.paths || {};
  let hasXPaymentInfo = false;
  for (const pathVal of Object.values(pathsObj)) {
    for (const op of Object.values(pathVal || {})) {
      if (op && op["x-payment-info"]) hasXPaymentInfo = true;
    }
  }

  // Probe first discovered paid resource (or guess from OpenAPI paths with x-payment-info)
  let paidProbeTarget = fast.discoveredResources[0] || null;
  if (!paidProbeTarget) {
    for (const [p, pathVal] of Object.entries(pathsObj)) {
      for (const op of Object.values(pathVal || {})) {
        if (op && op["x-payment-info"]) {
          paidProbeTarget = `${origin}${p}`;
          break;
        }
      }
      if (paidProbeTarget) break;
    }
  }

  let probe402 = {
    testedUrl: paidProbeTarget,
    valid402: false,
    hasHeader: false,
    hasBazaar: false,
    issues: paidProbeTarget ? [] : ["No paid x402 resource discovered in /.well-known/x402.json or /openapi.json"],
  };

  if (paidProbeTarget) {
    // Re-check SSRF on discovered resource URL before probing
    await assertSafePublicUrl(paidProbeTarget, { resolveDns });
    const pRes = await fetchImpl(paidProbeTarget);
    probe402 = {
      testedUrl: paidProbeTarget,
      ...validatePayment402Payload(pRes),
    };
  }

  const deepChecks = [
    ...fast.checks.map((c) => ({ ...c, weight: Math.round(c.weight / 2) })), // 50 pts from fast checks
    { id: "mcp_initialize", label: "MCP Streamable HTTP initialize", weight: 12, passed: mcpInitOk, detail: mcpInitOk ? `serverInfo: ${mcpInitRes.json.result.serverInfo.name}` : `HTTP ${mcpInitRes.status}` },
    { id: "mcp_tools_list", label: "MCP tools/list + readOnlyHint", weight: 10, passed: mcpToolsOk, detail: mcpToolsOk ? `${tools.length} tool(s), annotations=${hasAnnotations}` : `HTTP ${mcpToolsRes.status}` },
    { id: "openapi_x_payment", label: "OpenAPI x-payment-info Metadata", weight: 8, passed: hasXPaymentInfo, detail: hasXPaymentInfo ? "x-payment-info declared" : "Missing x-payment-info on paid routes" },
    { id: "x402_first_probe", label: "402-First + PAYMENT-REQUIRED Header", weight: 10, passed: probe402.valid402 && probe402.hasHeader, detail: probe402.testedUrl ? `${probe402.testedUrl} -> valid402=${probe402.valid402}, header=${probe402.hasHeader}` : "No paid route found" },
    { id: "bazaar_schema", label: "x402scan extensions.bazaar Schema", weight: 10, passed: probe402.hasBazaar, detail: probe402.hasBazaar ? "extensions.bazaar.info & schema valid" : "Missing Bazaar schema" },
  ];

  const score = deepChecks.reduce((acc, c) => acc + (c.passed ? c.weight : 0), 0);
  const remediation = [];
  for (const c of deepChecks) {
    if (!c.passed) {
      remediation.push(`Fix [${c.id}]: ${c.label} (${c.detail})`);
    }
  }
  for (const issue of probe402.issues) {
    remediation.push(`402 Probe: ${issue}`);
  }
  if (!hasAnnotations && mcpToolsOk) {
    remediation.push("Tip: Add annotations: { readOnlyHint: true } on read-only MCP tools to earn an 'A' rating on Glama.");
  }
  if (robotsRes.status !== 200 || sitemapRes.status !== 200) {
    remediation.push("SEO Tip: Add /robots.txt and /sitemap.xml for search & AI crawler indexing.");
  }

  return {
    mode: "deep",
    targetOrigin: origin,
    score,
    grade: gradeFromScore(score),
    x402scanReady: probe402.valid402 && probe402.hasHeader && probe402.hasBazaar,
    mcpReady: mcpInitOk && mcpToolsOk,
    glamaDirectoryReady: mcpInitOk && mcpToolsOk && fast.checks.find((c) => c.id === "glama_backlink")?.passed === true,
    checks: deepChecks,
    paidEndpointProbe: probe402,
    mcpSummary: {
      endpoint: mcpUrl,
      toolCount: tools.length,
      toolNames: tools.map((t) => t.name),
      hasReadOnlyHints: hasAnnotations,
    },
    remediation,
  };
}

export const LAUNCH_GUIDES = {
  "x402-payment-required-checklist": {
    title: "x402 HTTP 402-First Checklist: How to Pass x402scan & AgentCash Discovery",
    summary: "Why unauthenticated requests without query parameters must return HTTP 402 (never HTTP 400) before parameter validation.",
    checklist: [
      "Check PAYMENT-SIGNATURE / X-PAYMENT headers BEFORE validating req.query or req.body.",
      "Return HTTP 402 with both base64-encoded PAYMENT-REQUIRED header and JSON body.",
      "Include accepts[0] with scheme: 'exact', network: 'eip155:8453', and Base USDC 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913.",
      "Populate extensions.bazaar.info.input/output and extensions.bazaar.schema (JSON Schema draft 2020-12).",
    ],
    faq: [
      { q: "Why did x402scan fail my endpoint with HTTP 400?", a: "Scanners probe paid URLs with zero query parameters. If your code validates parameters before checking payment headers, it returns 400 instead of 402." },
      { q: "Which header does x402 v2 use?", a: "Servers send PAYMENT-REQUIRED (base64 JSON) on 402 responses, and clients send PAYMENT-SIGNATURE (or legacy X-PAYMENT)." },
    ],
  },
  "mcp-streamable-http-server-guide": {
    title: "Remote MCP Streamable HTTP Guide: Passing Glama & Awesome Remote MCP CI",
    summary: "How to implement anonymous initialize + tools/list on POST /mcp and get rated 'A' on Glama.",
    checklist: [
      "Serve JSON-RPC 2.0 on POST /mcp without requiring OAuth for initialize and tools/list.",
      "Include annotations: { readOnlyHint: true, destructiveHint: false } on read-only tools.",
      "Add a Glama connector badge backlink on your service homepage before opening a directory PR.",
      "Publish server.json to registry.modelcontextprotocol.io using mcp-publisher.",
    ],
    faq: [
      { q: "Can an MCP server expose both free and x402 paid tools?", a: "Yes. Answer initialize and tools/list anonymously, run free tools directly, and return JSON-RPC error code 402 with x402 requirements on paid tools when no payment signature is present." },
      { q: "Why does Glama ask for a website backlink?", a: "Directories verify domain ownership and prevent spam by checking that your public product homepage links back to your Glama connector page." },
    ],
  },
  "x402scan-bazaar-schema-guide": {
    title: "x402 Bazaar Schema Guide: Zero-Warning @agentcash/discovery Setup",
    summary: "Exact OpenAPI x-payment-info and extensions.bazaar payload shapes that eliminate discovery warnings.",
    checklist: [
      "Serve /.well-known/x402.json listing every paid resource URL in resources[].",
      "Add x-payment-info on paid routes in /openapi.json and security: [] on free routes.",
      "Provide concrete input queryParams examples and output JSON examples inside extensions.bazaar.info.",
    ],
    faq: [
      { q: "How do I test x402 discovery locally before deploying?", a: "Run npx @agentcash/discovery against your local or preview URL and verify 0 errors and 0 warnings." },
      { q: "Does /.well-known/x402 work as well as /.well-known/x402.json?", a: "Serving identical JSON on both /.well-known/x402 and /.well-known/x402.json ensures compatibility with all scanners." },
    ],
  },
  "official-mcp-registry-publish-guide": {
    title: "Official MCP Registry Publish Guide: server.json & mcp-publisher CLI",
    summary: "Step-by-step guide to publishing remote Streamable HTTP MCP servers under io.github.<username>.",
    checklist: [
      "Use schema https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json.",
      "Keep description concise (<= 100 chars) and point icons[0].src to a raw GitHub SVG or public icon.svg.",
      "Authenticate with mcp-publisher login github --token $(gh auth token) and run mcp-publisher publish.",
    ],
    faq: [
      { q: "How long until Glama picks up a newly published server.json?", a: "Glama periodically syncs from registry.modelcontextprotocol.io, typically within hours to a day." },
      { q: "What happens if mcp-publisher returns 401 Unauthorized?", a: "Your registry JWT expired; refresh it with mcp-publisher login github --token $(gh auth token)." },
    ],
  },
};
