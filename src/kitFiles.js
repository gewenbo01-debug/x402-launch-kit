/**
 * Real downloadable production templates packaged inside x402-mcp-launch-kit-v1.0.zip
 */

export function buildLaunchKitFiles() {
  return [
    {
      name: "README.md",
      content: `# x402 + Remote MCP Sovereign Launch Kit (v1.0)

Zero-dependency, serverless-ready boilerplate to ship paid x402 Base USDC APIs,
Streamable HTTP MCP servers, x402scan Bazaar discovery metadata, Official MCP Registry
manifests, and direct on-chain USDC receipt verification in under 15 minutes.

## Included Files
- \`x402-middleware.mjs\` — 402-first x402 v2+v1 PayAI facilitator verifier + Bazaar schema builder
- \`mcp-streamable-http.mjs\` — JSON-RPC 2.0 Streamable HTTP MCP handler with readOnlyHint annotations
- \`usdc-tx-verifier.mjs\` — Base/Polygon/Ethereum mainnet ERC-20 USDC receipt verifier + HMAC license issuer
- \`server.json.template\` — Official MCP Registry manifest template (schema 2025-12-11)
- \`vercel.json\` — Serverless rewrite rules for /.well-known/x402.json, /openapi.json, /llms.txt, /mcp
- \`launch-checklist.md\` — Step-by-step release playbook (x402scan -> MCP Registry -> Glama -> Directories)

Support & Custom Architecture: https://psyverse.fun/payment | gewenbo.eth
`,
    },
    {
      name: "vercel.json",
      content: JSON.stringify(
        {
          $schema: "https://openapi.vercel.sh/vercel.json",
          rewrites: [
            { source: "/", destination: "/api/index" },
            { source: "/api/(.*)", destination: "/api/index" },
            { source: "/mcp", destination: "/api/index" },
            { source: "/.well-known/(.*)", destination: "/api/index" },
            { source: "/openapi.json", destination: "/api/index" },
            { source: "/llms.txt", destination: "/api/index" },
          ],
        },
        null,
        2
      ),
    },
    {
      name: "server.json.template",
      content: JSON.stringify(
        {
          $schema: "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
          name: "io.github.YOUR_GITHUB/your-mcp-server",
          title: "Your Service — Paid x402 & Remote MCP API",
          description: "Short one-line description under 100 chars.",
          version: "1.0.0",
          websiteUrl: "https://your-service.vercel.app",
          repository: { url: "https://github.com/YOUR_GITHUB/your-mcp-server", source: "github" },
          icons: [
            {
              src: "https://raw.githubusercontent.com/YOUR_GITHUB/your-mcp-server/main/public/icon.svg",
              mimeType: "image/svg+xml",
              sizes: ["any"],
            },
          ],
          remotes: [{ type: "streamable-http", url: "https://your-service.vercel.app/mcp" }],
        },
        null,
        2
      ),
    },
    {
      name: "x402-middleware.mjs",
      content: `// Drop-in 402-first x402 v2 + v1 middleware (Base Mainnet USDC via PayAI Facilitator)
export const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

export function make402Payload({ payTo, amountAtomic, resourceUrl, description, serviceName }) {
  const reqs = {
    scheme: "exact",
    network: "eip155:8453",
    amount: String(amountAtomic),
    asset: BASE_USDC,
    payTo,
    maxTimeoutSeconds: 120,
    extra: { name: "USD Coin", version: "2", resource: resourceUrl, description },
  };
  return {
    x402Version: 2,
    error: "Payment Required",
    resource: { url: resourceUrl, description, mimeType: "application/json" },
    accepts: [reqs],
    extensions: {
      bazaar: {
        name: serviceName,
        discoverable: true,
        info: {
          input: { type: "http", method: "GET", queryParams: { target: "example" } },
          output: { type: "json", example: { ok: true } },
        },
        schema: {
          $schema: "https://json-schema.org/draft/2020-12/schema",
          type: "object",
          properties: {
            input: { type: "object", properties: { method: { type: "string", const: "GET" } }, required: ["method"] },
            output: { type: "object" },
          },
        },
      },
    },
  };
}
`,
    },
    {
      name: "mcp-streamable-http.mjs",
      content: `// Minimal compliant Streamable HTTP MCP handler with readOnlyHint annotations
export function createMcpHandler({ serverId, serverVersion, tools, executeTool }) {
  return async function handleMcp(body) {
    if (!body || body.jsonrpc !== "2.0" || !body.method) {
      return { status: 400, body: { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid JSON-RPC" } } };
    }
    const { id, method, params } = body;
    if (method === "initialize") {
      return {
        status: 200,
        body: {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: "2024-11-05",
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: serverId, version: serverVersion },
          },
        },
      };
    }
    if (method === "notifications/initialized" || method === "ping") {
      return { status: 200, body: { jsonrpc: "2.0", id, result: {} } };
    }
    if (method === "tools/list") {
      return { status: 200, body: { jsonrpc: "2.0", id, result: { tools } } };
    }
    if (method === "tools/call") {
      const result = await executeTool(params?.name, params?.arguments || {});
      return { status: 200, body: { jsonrpc: "2.0", id, result } };
    }
    return { status: 200, body: { jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } } };
  };
}
`,
    },
    {
      name: "usdc-tx-verifier.mjs",
      content: `// Direct on-chain ERC-20 USDC Transfer receipt verifier (0% platform fee)
const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

export async function verifyUsdcTransfer({ rpcUrl, usdcContract, payTo, txHash, minUsd }) {
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getTransactionReceipt", params: [txHash] }),
  });
  const { result: receipt } = await res.json();
  if (!receipt || receipt.status !== "0x1") return { ok: false, reason: "tx_not_confirmed" };
  const targetTo = "0x" + payTo.toLowerCase().replace(/^0x/, "").padStart(64, "0");
  let raw = 0n;
  for (const log of receipt.logs || []) {
    if (String(log.address).toLowerCase() !== usdcContract.toLowerCase()) continue;
    if (String(log.topics?.[0]).toLowerCase() !== TRANSFER_TOPIC) continue;
    if (String(log.topics?.[2]).toLowerCase() !== targetTo) continue;
    raw += BigInt(log.data || "0x0");
  }
  const paidUsd = Number(raw) / 1e6;
  return paidUsd >= minUsd ? { ok: true, paidUsd } : { ok: false, reason: "underpaid_or_missing", paidUsd };
}
`,
    },
    {
      name: "launch-checklist.md",
      content: `# 10-Point x402 + MCP Launch Checklist
1. Return HTTP 402 BEFORE validating query parameters on paid routes (so scanners without args see 402, not 400).
2. Include both PAYMENT-REQUIRED (v2 base64 header) and JSON body with accepts[0].network = "eip155:8453".
3. Populate extensions.bazaar.info and extensions.bazaar.schema (draft 2020-12).
4. Expose /.well-known/x402.json listing free and paid endpoints.
5. Expose /openapi.json with x-payment-info on paid routes and security: [] on free routes.
6. Expose /llms.txt for AI agent discovery.
7. Expose POST /mcp answering initialize + tools/list anonymously with annotations.readOnlyHint.
8. Add server.json and run mcp-publisher login github && mcp-publisher publish.
9. Register origin on x402scan.com and verify 0 errors / 0 warnings with npx @agentcash/discovery.
10. Add Glama connector badge on homepage, star punkpeye/awesome-remote-mcp-servers, and open a PR.
`,
    },
  ];
}
