/**
 * HTTP Router for x402 LaunchKit (Vercel Serverless + Node HTTP).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LAUNCH_GUIDES, runDeepAudit, runFastCheck } from "./auditor.js";
import { DEFAULT_PUBLIC_ORIGIN, PRICING, SERVICE_ID, SERVICE_VERSION } from "./config.js";
import { buildLlmsTxt, buildOpenApiSpec, buildRobotsTxt, buildSitemapXml, buildX402Catalog } from "./discovery.js";
import { handleMcpRequest } from "./mcp.js";
import { renderGuidePage, renderHomePage } from "./pages.js";
import { buildZipBuffer, verifyKitToken, verifyOnChainUsdcOrder } from "./txVerifier.js";
import { buildPaymentRequiredBody, encodeBase64Json, extractPaymentHeader, verifyAndSettleX402 } from "./x402.js";

const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <rect width="128" height="128" rx="28" fill="#0B1120"/>
  <rect x="8" y="8" width="112" height="112" rx="22" stroke="#22D3EE" stroke-width="4" stroke-opacity="0.65"/>
  <path d="M36 46L58 64L36 82" stroke="#22D3EE" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M64 82H92" stroke="#34D399" stroke-width="8" stroke-linecap="round"/>
  <circle cx="88" cy="44" r="10" fill="#34D399"/>
</svg>`;

const OG_IMAGE_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public/og.png");

function getBaseUrl(req) {
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  if (!host) return DEFAULT_PUBLIC_ORIGIN;
  const proto = req.headers["x-forwarded-proto"] || (String(host).startsWith("127.0.0.1") || String(host).startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

function sendJson(res, status, data, extraHeaders = {}, isHead = false) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, PAYMENT-SIGNATURE, X-PAYMENT",
    "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    ...extraHeaders,
  });
  res.end(isHead ? undefined : JSON.stringify(data, null, 2));
}

function sendText(res, status, body, contentType = "text/plain; charset=utf-8", isHead = false) {
  res.writeHead(status, {
    "Content-Type": contentType,
    "Access-Control-Allow-Origin": "*",
  });
  res.end(isHead ? undefined : body);
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

export async function handleNodeRequest(req, res) {
  const rawMethod = String(req.method || "GET").toUpperCase();
  if (rawMethod === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, PAYMENT-SIGNATURE, X-PAYMENT",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    });
    return res.end();
  }
  const isHead = rawMethod === "HEAD";
  const method = isHead ? "GET" : rawMethod;

  const baseUrl = getBaseUrl(req);
  const reqUrl = new URL(req.url || "/", baseUrl);
  const path = reqUrl.pathname;

  if (path === "/api/health" && method === "GET") {
    return sendJson(res, 200, { ok: true, service: SERVICE_ID, version: SERVICE_VERSION, timestamp: new Date().toISOString() }, {}, isHead);
  }

  if (path === "/icon.svg" && method === "GET") {
    return sendText(res, 200, ICON_SVG, "image/svg+xml; charset=utf-8", isHead);
  }

  if (path === "/og.png" && method === "GET" && fs.existsSync(OG_IMAGE_PATH)) {
    res.writeHead(200, { "Content-Type": "image/png", "Access-Control-Allow-Origin": "*" });
    return res.end(isHead ? undefined : fs.readFileSync(OG_IMAGE_PATH));
  }

  if (path === "/.well-known/x402.json" || path === "/.well-known/x402") {
    return sendJson(res, 200, buildX402Catalog(baseUrl), {}, isHead);
  }

  if (path === "/openapi.json") {
    return sendJson(res, 200, buildOpenApiSpec(baseUrl), {}, isHead);
  }

  if (path === "/llms.txt") {
    return sendText(res, 200, buildLlmsTxt(baseUrl), "text/plain; charset=utf-8", isHead);
  }

  if (path === "/robots.txt") {
    return sendText(res, 200, buildRobotsTxt(baseUrl), "text/plain; charset=utf-8", isHead);
  }

  if (path === "/sitemap.xml") {
    return sendText(res, 200, buildSitemapXml(baseUrl), "application/xml; charset=utf-8", isHead);
  }

  if (path === "/" && method === "GET") {
    return sendText(res, 200, renderHomePage(baseUrl), "text/html; charset=utf-8", isHead);
  }

  if (path.startsWith("/guides/") && method === "GET") {
    const slug = path.replace(/^\/guides\//, "").replace(/\/$/, "");
    if (!LAUNCH_GUIDES[slug]) {
      return sendJson(res, 404, { error: "Guide not found", available: Object.keys(LAUNCH_GUIDES) }, {}, isHead);
    }
    return sendText(res, 200, renderGuidePage(slug, baseUrl), "text/html; charset=utf-8", isHead);
  }

  if (path === "/api/audit-fast" && method === "GET") {
    const targetUrl = reqUrl.searchParams.get("url");
    if (!targetUrl) {
      return sendJson(res, 400, { error: "Missing ?url=https://... query parameter" });
    }
    try {
      const report = await runFastCheck(targetUrl);
      return sendJson(res, 200, report);
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  // 402-first compliance: inspect payment header BEFORE checking ?url= parameter
  if (path === "/api/audit-deep" && (method === "GET" || rawMethod === "POST")) {
    const resourceUrl = `${baseUrl}/api/audit-deep`;
    const paymentPayload = extractPaymentHeader(req.headers);
    if (!paymentPayload) {
      const body402 = buildPaymentRequiredBody({
        amountAtomic: PRICING.deepAuditAtomic,
        resourceUrl,
        description: "10-point x402scan + Remote MCP + Glama readiness audit",
      });
      return sendJson(res, 402, body402, { "PAYMENT-REQUIRED": encodeBase64Json(body402) }, isHead);
    }

    const bodyParams = rawMethod === "POST" ? await readJsonBody(req).catch(() => ({})) : {};
    const targetUrl = bodyParams.url || reqUrl.searchParams.get("url");
    if (!targetUrl) {
      return sendJson(res, 400, { error: "Missing ?url=https://... query parameter" });
    }

    const settled = await verifyAndSettleX402({
      paymentPayload,
      amountAtomic: PRICING.deepAuditAtomic,
      resourceUrl,
      description: "10-point x402scan + Remote MCP + Glama readiness audit",
    });
    if (!settled.ok) {
      const body402 = buildPaymentRequiredBody({
        amountAtomic: PRICING.deepAuditAtomic,
        resourceUrl,
        description: "10-point x402scan + Remote MCP + Glama readiness audit",
      });
      return sendJson(res, 402, { ...body402, settlement_error: settled }, { "PAYMENT-REQUIRED": encodeBase64Json(body402) });
    }

    try {
      const report = await runDeepAudit(targetUrl);
      const receiptHeader = encodeBase64Json({
        success: true,
        payer: settled.settlement?.payer || null,
        settlement: settled.settlement,
      });
      return sendJson(
        res,
        200,
        { ...report, x402_settlement: settled.settlement },
        { "PAYMENT-RESPONSE": receiptHeader, "X-PAYMENT-RESPONSE": receiptHeader }
      );
    } catch (err) {
      return sendJson(res, 400, { error: err.message, x402_settlement: settled.settlement });
    }
  }

  if (path === "/api/verify-tx" && method === "POST") {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, 400, { ok: false, reason: "invalid_json_body" });
    }
    const result = await verifyOnChainUsdcOrder({
      chain: body.chain || "base",
      txHash: body.txHash || "",
      minUsdc: PRICING.kitUsd,
    });
    return sendJson(res, result.status, result);
  }

  if (path === "/api/verify-token" && method === "GET") {
    const token = reqUrl.searchParams.get("token") || "";
    const verified = verifyKitToken(token);
    return sendJson(res, verified.valid ? 200 : 400, verified);
  }

  if (path === "/api/download-kit" && method === "GET") {
    const token = reqUrl.searchParams.get("token") || "";
    const verified = verifyKitToken(token);
    if (!verified.valid) {
      return sendJson(res, 402, {
        ok: false,
        reason: verified.reason,
        message: "Valid $29 X402KIT-PRO token required. Pay USDC on Base/Polygon/Ethereum and submit txHash to POST /api/verify-tx.",
      });
    }
    const zipBuffer = buildZipBuffer();
    res.writeHead(200, {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="x402-mcp-launch-kit-v1.0.zip"',
      "Content-Length": String(zipBuffer.length),
      "Access-Control-Allow-Origin": "*",
    });
    return res.end(zipBuffer);
  }

  if (path === "/mcp") {
    if (method === "GET") {
      return sendJson(res, 200, {
        name: SERVICE_ID,
        version: SERVICE_VERSION,
        transport: "streamable-http",
        protocolVersion: "2024-11-05",
        endpoint: `${baseUrl}/mcp`,
      });
    }
    if (method === "POST") {
      let body;
      try {
        body = await readJsonBody(req);
      } catch {
        return sendJson(res, 400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
      }
      const mcpRes = await handleMcpRequest({ body, headers: req.headers, baseUrl });
      return sendJson(res, mcpRes.status, mcpRes.body);
    }
  }

  return sendJson(res, 404, { error: "Not Found", path });
}
