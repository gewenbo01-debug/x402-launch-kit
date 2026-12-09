/**
 * HTML Storefront, Interactive Live Grader & Programmatic SEO Guides for x402 LaunchKit.
 */

import { LAUNCH_GUIDES } from "./auditor.js";
import { ENS_NAME, PAYMENT_PORTAL, PAYPAL_ME, PAY_TO_ADDRESS, PRICING, SERVICE_NAME } from "./config.js";

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderHomePage(baseUrl) {
  const guideCards = Object.entries(LAUNCH_GUIDES)
    .map(
      ([slug, g]) => `
      <a class="card" href="/guides/${escapeHtml(slug)}">
        <h3>${escapeHtml(g.title)}</h3>
        <p>${escapeHtml(g.summary)}</p>
        <span class="tag">Read Guide →</span>
      </a>`
    )
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${SERVICE_NAME} — Fix Broken 402 &amp; MCP Discovery Headers (100/100 Grader + $29 Kit)</title>
  <meta name="description" content="Audit any public x402 API or Remote MCP server in seconds. Validate 402-first headers, Bazaar schemas, /llms.txt, and MCP initialize handshakes." />
  <meta name="author" content="Gewenbo" />
  <link rel="canonical" href="${escapeHtml(baseUrl)}/" />
  <meta property="og:title" content="x402 LaunchKit — 100/100 x402 &amp; MCP Readiness Grader" />
  <meta property="og:description" content="Audit any public x402 API or Remote MCP server in seconds." />
  <meta property="og:url" content="${escapeHtml(baseUrl)}/" />
  <meta property="og:site_name" content="Psyverse" />
  <meta property="og:type" content="website" />
  <meta property="og:image" content="https://x402-kit.psyverse.fun/og.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content="https://x402-kit.psyverse.fun/og.png" />
  <meta name="theme-color" content="#070b14" />
  <link rel="icon" href="/icon.svg" type="image/svg+xml" />
  <script defer src="https://dashboard.psyverse.fun/tracker.js"></script>
  <style>
    :root { --bg:#070b14; --panel:#0f172a; --border:#1e293b; --text:#e2e8f0; --muted:#94a3b8; --cyan:#22d3ee; --green:#34d399; --amber:#fbbf24; }
    * { box-sizing: border-box; }
    body { margin:0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background:var(--bg); color:var(--text); line-height:1.6; }
    .wrap { max-width: 1020px; margin: 0 auto; padding: 52px 20px 72px; }
    .pill { display:inline-block; padding:4px 12px; border-radius:999px; background:rgba(34,211,238,0.12); color:var(--cyan); font-size:12px; font-weight:600; border:1px solid rgba(34,211,238,0.3); }
    h1 { font-size: clamp(28px, 4vw, 44px); margin: 14px 0 10px; letter-spacing: -0.02em; }
    .sub { color: var(--muted); max-width: 720px; margin-bottom: 28px; }
    .box { background: var(--panel); border: 1px solid var(--border); border-radius: 16px; padding: 24px; margin-bottom: 28px; }
    .row { display:flex; gap:12px; flex-wrap:wrap; }
    input[type=text], select { flex:1; min-width:240px; padding:12px 14px; border-radius:10px; border:1px solid var(--border); background:#020617; color:var(--text); font-size:15px; }
    button, .btn { padding:12px 18px; border-radius:10px; border:0; background:linear-gradient(135deg, #06b6d4, #10b981); color:#042f2e; font-weight:700; font-size:14px; cursor:pointer; text-decoration:none; display:inline-flex; align-items:center; gap:8px; }
    .btn-outline { background:transparent; border:1px solid var(--border); color:var(--text); }
    .presets { margin-top:12px; display:flex; gap:8px; flex-wrap:wrap; font-size:12px; color:var(--muted); }
    .preset { background:#020617; border:1px solid var(--border); color:var(--cyan); padding:4px 10px; border-radius:8px; cursor:pointer; }
    .grid { display:grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap:16px; margin-top:16px; }
    .card { display:block; background:#020617; border:1px solid var(--border); border-radius:12px; padding:18px; color:inherit; text-decoration:none; }
    .card:hover { border-color: var(--cyan); }
    .card h3 { margin:0 0 8px; font-size:16px; }
    .card p { margin:0 0 10px; font-size:13px; color:var(--muted); }
    .tag { font-size:12px; color:var(--green); font-weight:600; }
    pre { background:#020617; border:1px solid var(--border); border-radius:10px; padding:14px; overflow:auto; font-size:12px; color:#a5f3fc; }
    .grade { font-size:36px; font-weight:800; color:var(--green); }
    .check-row { display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--border); font-size:14px; }
    .ok { color:var(--green); } .fail { color:#f87171; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size:13px; word-break:break-all; }
    footer { margin-top:48px; padding-top:20px; border-top:1px solid var(--border); color:var(--muted); font-size:13px; display:flex; justify-content:space-between; flex-wrap:wrap; gap:12px; }
    footer a { color:var(--cyan); text-decoration:none; }
  </style>
</head>
<body>
<div class="wrap">
  <span class="pill">Stop Losing x402 &amp; MCP Approvals · 6 Live Services Tested · $29 Kit</span>
  <h1>Ship 100/100 x402scan &amp; MCP Registry Ready APIs on Your First Deploy.</h1>
  <p class="sub">Most first-time x402 endpoints fail discovery or lose listing approvals over missing 402-first headers, <strong>so</strong> agents never find or pay them. After 40 hours auditing 6 live Vercel deployments across 10 launch tests, we packaged the exact free grader and $29 Production LaunchKit ZIP.</p>

  <div class="box">
    <h2 style="margin-top:0">1. Live Free Readiness Grader</h2>
    <div class="row">
      <input id="auditUrl" type="text" value="https://chainpulse.psyverse.fun" placeholder="https://your-service.psyverse.fun" />
      <button onclick="runFastAudit()">Run Live Check</button>
    </div>
    <div class="presets">
      <span>Reference 100/100 live endpoints:</span>
      <span class="preset" onclick="setPreset('https://chainpulse.psyverse.fun')">ChainPulse x402</span>
      <span class="preset" onclick="setPreset('https://agentread.psyverse.fun')">AgentRead x402</span>
      <span class="preset" onclick="setPreset('https://payrail.psyverse.fun')">PayRail Radar</span>
    </div>
    <div id="auditResult" style="margin-top:18px; display:none;"></div>
  </div>

  <div class="box">
    <h2 style="margin-top:0">2. Get the x402 + MCP Sovereign LaunchKit ($${PRICING.kitUsd} USD / ¥${PRICING.kitCny})</h2>
    <p class="sub" style="margin-bottom:16px">Includes 7 production files in an instant downloadable <code>.zip</code>: 402-first Bazaar middleware, Streamable HTTP MCP handler with <code>readOnlyHint</code> annotations, Base/Polygon/ETH USDC receipt verifier, <code>server.json</code> template, and launch checklist.</p>
    <div class="grid" style="margin-bottom:18px">
      <div class="card">
        <h3>Pay On-Chain (0% Platform Fee)</h3>
        <p>Send <strong>$${PRICING.kitUsd} USDC</strong> on Base, Polygon, or Ethereum to:</p>
        <div class="mono" style="color:var(--cyan)">${PAY_TO_ADDRESS}</div>
        <p style="margin-top:8px;font-size:12px">ENS: <strong>${ENS_NAME}</strong></p>
      </div>
      <div class="card">
        <h3>Fiat / Card / WeChat / Alipay</h3>
        <p>Prefer PayPal, Alipay, or WeChat Pay? Settle instantly via our sovereign checkout portals and receive your download token:</p>
        <div class="row" style="margin-top:8px">
          <a class="btn" href="${PAYMENT_PORTAL}" target="_blank" rel="noopener">WeChat / Alipay / Portal</a>
          <a class="btn btn-outline" href="${PAYPAL_ME}" target="_blank" rel="noopener">PayPal.me ($${PRICING.kitUsd})</a>
        </div>
      </div>
    </div>
    <div class="row">
      <select id="txChain" style="max-width:170px">
        <option value="base">Base USDC</option>
        <option value="polygon">Polygon USDC</option>
        <option value="ethereum">Ethereum USDC</option>
      </select>
      <input id="txHash" type="text" placeholder="Paste 0x... USDC txHash ($29+) to unlock instant ZIP download" />
      <button onclick="verifyTx()">Verify &amp; Download ZIP</button>
    </div>
    <div id="txResult" style="margin-top:14px;"></div>
  </div>

  <div class="box">
    <h2 style="margin-top:0">3. Machine &amp; Agent Interfaces (x402 + MCP)</h2>
    <p class="sub" style="margin-bottom:12px">AI agents can connect over Streamable HTTP MCP (<code>${escapeHtml(baseUrl)}/mcp</code>) or call the paid 10-point audit endpoint (<code>${escapeHtml(baseUrl)}/api/audit-deep</code>, $0.01 Base USDC).</p>
    <pre>curl -i "${escapeHtml(baseUrl)}/api/audit-deep?url=https://example.com"
# Returns HTTP 402 + PAYMENT-REQUIRED + extensions.bazaar schema</pre>
  </div>

  <h2>4. x402 &amp; MCP Implementation Guides</h2>
  <div class="grid">${guideCards}</div>

  <footer>
    <div>
      Built by <a href="https://github.com/gewenbo01-debug/x402-launch-kit" target="_blank" rel="noopener">gewenbo01-debug/x402-launch-kit</a> ·
      <a href="https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/x402-launch-kit" target="_blank" rel="noopener">Glama MCP Connector</a>
    </div>
    <div>
      <a href="/openapi.json">OpenAPI</a> · <a href="/.well-known/x402.json">x402.json</a> · <a href="/llms.txt">llms.txt</a> · <a href="${PAYMENT_PORTAL}">Payment Portal</a>
    </div>
  </footer>
</div>

<script>
function setPreset(u) {
  document.getElementById('auditUrl').value = u;
  runFastAudit();
}
async function runFastAudit() {
  const url = document.getElementById('auditUrl').value.trim();
  const el = document.getElementById('auditResult');
  el.style.display = 'block';
  el.innerHTML = '<p style="color:#94a3b8">Probing endpoints...</p>';
  try {
    const res = await fetch('/api/audit-fast?url=' + encodeURIComponent(url));
    const data = await res.json();
    if (!res.ok) {
      el.innerHTML = '<p class="fail">Error: ' + (data.error || res.status) + '</p>';
      return;
    }
    const rows = data.checks.map(c =>
      '<div class="check-row"><span>' + (c.passed ? '<span class="ok">PASS</span>' : '<span class="fail">FAIL</span>') + ' · ' + c.label + '</span><span style="color:#94a3b8">' + c.detail + '</span></div>'
    ).join('');
    el.innerHTML = '<div style="display:flex;align-items:center;gap:16px;margin-bottom:10px"><div class="grade">' + data.grade + ' (' + data.score + '/100)</div><div><strong>' + data.targetOrigin + '</strong><br><span style="color:#94a3b8;font-size:13px">MCP guess: ' + data.mcpEndpointGuess + '</span></div></div>' + rows;
  } catch (e) {
    el.innerHTML = '<p class="fail">Request failed: ' + e.message + '</p>';
  }
}
async function verifyTx() {
  const chain = document.getElementById('txChain').value;
  const txHash = document.getElementById('txHash').value.trim();
  const out = document.getElementById('txResult');
  out.innerHTML = '<span style="color:#94a3b8">Verifying on-chain receipt...</span>';
  try {
    const res = await fetch('/api/verify-tx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chain, txHash })
    });
    const data = await res.json();
    if (data.ok) {
      out.innerHTML = '<p class="ok">Verified ' + data.amountUsdc + ' USDC on ' + data.chain + '!</p><a class="btn" href="' + data.downloadUrl + '">Download x402-mcp-launch-kit-v1.0.zip</a>';
    } else {
      out.innerHTML = '<p class="fail">Verification failed: ' + (data.reason || res.status) + '</p>';
    }
  } catch (e) {
    out.innerHTML = '<p class="fail">Error: ' + e.message + '</p>';
  }
}
</script>
</body>
</html>`;
}

export function renderGuidePage(slug, baseUrl) {
  const g = LAUNCH_GUIDES[slug];
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: g.faq.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(g.title)} | ${SERVICE_NAME}</title>
  <meta name="description" content="${escapeHtml(g.summary)}" />
  <link rel="canonical" href="${escapeHtml(baseUrl)}/guides/${escapeHtml(slug)}" />
  <meta property="og:site_name" content="Psyverse" />
  <script type="application/ld+json">${JSON.stringify(faqSchema)}</script>
  <script defer src="https://dashboard.psyverse.fun/tracker.js"></script>
  <style>
    body { margin:0; font-family:ui-sans-serif,system-ui,sans-serif; background:#070b14; color:#e2e8f0; line-height:1.7; }
    .wrap { max-width:800px; margin:0 auto; padding:52px 20px; }
    a { color:#22d3ee; }
    .card { background:#0f172a; border:1px solid #1e293b; border-radius:14px; padding:22px; margin:20px 0; }
    li { margin-bottom:10px; }
  </style>
</head>
<body>
<div class="wrap">
  <p><a href="/">← Back to ${SERVICE_NAME} Grader</a></p>
  <h1>${escapeHtml(g.title)}</h1>
  <p style="color:#94a3b8">${escapeHtml(g.summary)}</p>
  <div class="card">
    <h2>Production Checklist</h2>
    <ul>${g.checklist.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
  </div>
  <div class="card">
    <h2>FAQ</h2>
    ${g.faq.map((f) => `<h3>${escapeHtml(f.q)}</h3><p style="color:#cbd5e1">${escapeHtml(f.a)}</p>`).join("")}
  </div>
  <div class="card">
    <h2>Ship Faster with x402 LaunchKit ($${PRICING.kitUsd})</h2>
    <p>Download all 7 verified templates or run the live grader on <a href="/">the LaunchKit homepage</a>.</p>
  </div>
</div>
</body>
</html>`;
}
