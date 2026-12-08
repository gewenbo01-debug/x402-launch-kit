/**
 * Machine Discovery & Programmatic SEO Metadata:
 * /.well-known/x402.json, /openapi.json, /llms.txt, /robots.txt, /sitemap.xml
 */

import { LAUNCH_GUIDES } from "./auditor.js";
import {
  BASE_USDC_ADDRESS,
  ENS_NAME,
  PAYMENT_PORTAL,
  PAYPAL_ME,
  PAY_TO_ADDRESS,
  PRICING,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "./config.js";

export function buildX402Catalog(baseUrl) {
  return {
    version: 2,
    service: SERVICE_NAME,
    description:
      "Live 10-point x402 & Remote MCP Readiness Auditor, Bazaar Schema Validator, and $29 Sovereign Boilerplate Kit.",
    wallet: PAY_TO_ADDRESS,
    ens: ENS_NAME,
    human_payment_portal: PAYMENT_PORTAL,
    paypal: PAYPAL_ME,
    mcp_endpoint: `${baseUrl}/mcp`,
    resources: [`${baseUrl}/api/audit-deep`],
    endpoints: [
      {
        path: "/api/audit-fast",
        method: "GET",
        pricing: "free",
        description: "Quick 5-point x402, OpenAPI, llms.txt & Glama backlink check for any public URL.",
      },
      {
        path: "/api/audit-deep",
        method: "GET",
        pricing: {
          scheme: "exact",
          network: "eip155:8453",
          asset: BASE_USDC_ADDRESS,
          amountAtomic: PRICING.deepAuditAtomic,
          amountUsd: "0.01",
          payTo: PAY_TO_ADDRESS,
        },
        description:
          "Full 10-point x402 + Remote MCP audit: probes 402-first, PAYMENT-REQUIRED header, Bazaar schema, OpenAPI x-payment-info, and MCP initialize/tools/list.",
      },
      {
        path: "/api/verify-tx",
        method: "POST",
        pricing: "free",
        description: "Verify a $29+ Base/Polygon/Ethereum USDC payment txHash on-chain and unlock the LaunchKit ZIP download.",
      },
    ],
  };
}

export function buildOpenApiSpec(baseUrl) {
  return {
    openapi: "3.1.0",
    info: {
      title: `${SERVICE_NAME} API`,
      version: SERVICE_VERSION,
      description: "Live x402 & MCP Readiness Auditor, Bazaar Schema Validator & On-Chain Kit Fulfillment API.",
      "x-guidance":
        "Use FREE GET /api/audit-fast?url=https://... for quick discovery checks. Use PAID GET /api/audit-deep?url=https://... ($0.01 Base USDC via x402) for a full 10-point MCP + 402 + Bazaar readiness audit.",
      contact: {
        name: `GeWenbo (${ENS_NAME})`,
        url: PAYMENT_PORTAL,
      },
    },
    servers: [{ url: baseUrl }],
    paths: {
      "/api/health": {
        get: {
          operationId: "healthCheck",
          summary: "Health check",
          security: [],
          responses: { 200: { description: "OK" } },
        },
      },
      "/api/audit-fast": {
        get: {
          operationId: "fastAuditUrl",
          summary: "Free 5-point x402 & AI-discovery check",
          security: [],
          parameters: [
            { name: "url", in: "query", required: true, schema: { type: "string" } },
          ],
          responses: {
            200: { description: "Fast readiness score and check breakdown" },
            400: { description: "Invalid or blocked URL" },
          },
        },
      },
      "/api/audit-deep": {
        get: {
          operationId: "deepAuditUrl",
          summary: "Paid x402 10-point x402scan + MCP + Glama readiness audit ($0.01 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.01", currency: "USD" },
          },
          parameters: [
            { name: "url", in: "query", required: true, schema: { type: "string" } },
          ],
          responses: {
            200: { description: "Full 10-point readiness report & remediation steps" },
            402: { description: "x402 Payment Required" },
          },
        },
      },
      "/api/verify-tx": {
        post: {
          operationId: "verifyKitPaymentTx",
          summary: "Verify on-chain $29+ USDC txHash and return ZIP download token",
          security: [],
          responses: {
            200: { description: "Signed X402KIT-PRO token and ZIP downloadUrl" },
            402: { description: "No matching USDC transfer >= $29" },
          },
        },
      },
      "/mcp": {
        post: {
          operationId: "mcpStreamableHttp",
          summary: "Streamable HTTP MCP JSON-RPC 2.0 endpoint",
          security: [],
          responses: { 200: { description: "JSON-RPC 2.0 MCP response" } },
        },
      },
    },
  };
}

export function buildLlmsTxt(baseUrl) {
  const guideLinks = Object.keys(LAUNCH_GUIDES)
    .map((slug) => `- ${baseUrl}/guides/${slug}`)
    .join("\n");
  return `# ${SERVICE_NAME}
> Live 10-Point x402 & Remote MCP Readiness Auditor, Bazaar Validator & Sovereign Launch Kit.

## Live Endpoints
- Interactive Auditor & Kit Storefront: ${baseUrl}/
- Free Quick Check: ${baseUrl}/api/audit-fast?url=https://chainpulse-x402.vercel.app
- Paid Deep 10-Point Audit ($0.01 Base USDC via x402): ${baseUrl}/api/audit-deep
- Remote MCP Endpoint (Streamable HTTP): ${baseUrl}/mcp
- On-Chain $29 LaunchKit ZIP Verifier: POST ${baseUrl}/api/verify-tx
- Direct Payment Portal ($29 / ¥199): ${PAYMENT_PORTAL} | ${PAYPAL_ME}

## Reference Live x402 + MCP Services
- ChainPulse x402 (EVM Security Intel): https://chainpulse-x402.vercel.app
- AgentRead x402 (URL-to-Markdown & DNS/TLS Probe): https://agentread-x402.vercel.app
- PayRail Radar (SaaS Payment Rail Calculator): https://payrail-radar.vercel.app

## Launch Guides
${guideLinks}
`;
}

export function buildRobotsTxt(baseUrl) {
  return `User-agent: *\nAllow: /\n\nSitemap: ${baseUrl}/sitemap.xml\n`;
}

export function buildSitemapXml(baseUrl) {
  const urls = ["/", ...Object.keys(LAUNCH_GUIDES).map((s) => `/guides/${s}`)];
  const entries = urls
    .map(
      (u) => `  <url>
    <loc>${baseUrl}${u}</loc>
    <changefreq>weekly</changefreq>
    <priority>${u === "/" ? "1.0" : "0.8"}</priority>
  </url>`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>`;
}
