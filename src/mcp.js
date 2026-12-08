/**
 * Streamable HTTP MCP Server (JSON-RPC 2.0) for x402 LaunchKit.
 */

import { runDeepAudit, runFastCheck } from "./auditor.js";
import { PRICING, SERVICE_ID, SERVICE_VERSION } from "./config.js";
import { buildPaymentRequiredBody, extractPaymentHeader, verifyAndSettleX402 } from "./x402.js";

export const MCP_TOOLS = [
  {
    name: "quick_x402_mcp_check",
    description:
      "FREE. Run a fast 5-point discovery check on a public URL (/.well-known/x402.json, /openapi.json, /llms.txt, HTTPS, and Glama connector backlink).",
    annotations: {
      title: "Quick x402 & MCP Discovery Check",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "Public HTTPS origin or URL to inspect" },
      },
      required: ["url"],
      additionalProperties: false,
    },
  },
  {
    name: "deep_x402_mcp_audit",
    description:
      "PAID ($0.01 USDC on Base via x402). Run a full 10-point x402scan + Remote MCP + Glama readiness audit, probing 402-first compliance, Bazaar schema, and MCP initialize/tools/list.",
    annotations: {
      title: "Deep 10-Point x402 & MCP Readiness Audit",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "Public HTTPS origin or URL to audit" },
      },
      required: ["url"],
      additionalProperties: false,
    },
  },
];

function okJsonRpc(id, result) {
  return { status: 200, body: { jsonrpc: "2.0", id: id ?? null, result } };
}

function errJsonRpc(id, code, message, data = undefined, httpStatus = 200) {
  return {
    status: httpStatus,
    body: {
      jsonrpc: "2.0",
      id: id ?? null,
      error: { code, message, ...(data !== undefined ? { data } : {}) },
    },
  };
}

export async function handleMcpRequest({ body, headers, baseUrl }) {
  if (!body || typeof body !== "object" || body.jsonrpc !== "2.0" || !body.method) {
    return errJsonRpc(body?.id, -32600, "Invalid JSON-RPC 2.0 Request", undefined, 400);
  }

  const { id, method, params } = body;

  if (method === "initialize") {
    return okJsonRpc(id, {
      protocolVersion: "2024-11-05",
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: SERVICE_ID, version: SERVICE_VERSION },
    });
  }

  if (method === "notifications/initialized" || method === "ping") {
    return okJsonRpc(id, {});
  }

  if (method === "tools/list") {
    return okJsonRpc(id, { tools: MCP_TOOLS });
  }

  if (method === "tools/call") {
    const toolName = params?.name;
    const args = params?.arguments || {};
    const meta = params?._meta || null;

    if (toolName === "quick_x402_mcp_check") {
      try {
        const data = await runFastCheck(args.url);
        return okJsonRpc(id, {
          content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
          structuredContent: data,
        });
      } catch (err) {
        return errJsonRpc(id, -32602, err.message);
      }
    }

    if (toolName === "deep_x402_mcp_audit") {
      const resourceUrl = `${baseUrl}/api/audit-deep`;
      const paymentPayload = extractPaymentHeader(headers, meta);
      if (!paymentPayload) {
        const reqBody = buildPaymentRequiredBody({
          amountAtomic: PRICING.deepAuditAtomic,
          resourceUrl,
          description: "10-point x402 & Remote MCP readiness audit",
        });
        return errJsonRpc(id, 402, "Payment Required ($0.01 USDC on Base via x402)", reqBody, 200);
      }
      const settled = await verifyAndSettleX402({
        paymentPayload,
        amountAtomic: PRICING.deepAuditAtomic,
        resourceUrl,
        description: "10-point x402 & Remote MCP readiness audit",
      });
      if (!settled.ok) {
        return errJsonRpc(id, 402, "x402 Payment verification failed", settled, 200);
      }
      try {
        const data = await runDeepAudit(args.url);
        return okJsonRpc(id, {
          content: [{ type: "text", text: JSON.stringify({ ...data, x402_settlement: settled.settlement }, null, 2) }],
          structuredContent: { ...data, x402_settlement: settled.settlement },
        });
      } catch (err) {
        return errJsonRpc(id, -32602, err.message);
      }
    }

    return errJsonRpc(id, -32601, `Unknown tool: ${toolName}`);
  }

  return errJsonRpc(id, -32601, `Method not found: ${method}`);
}
