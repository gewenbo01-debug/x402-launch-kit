/**
 * x402 Payment Required (v2 + v1) verification and settlement via PayAI Facilitator on Base Mainnet.
 */

import { BASE_USDC_ADDRESS, FACILITATOR_URL, PAYMENT_PORTAL, PAY_TO_ADDRESS } from "./config.js";

export function buildPaymentRequirements({ amountAtomic, resourceUrl, description }) {
  return {
    scheme: "exact",
    network: "eip155:8453",
    amount: String(amountAtomic),
    asset: BASE_USDC_ADDRESS,
    payTo: PAY_TO_ADDRESS,
    maxTimeoutSeconds: 120,
    extra: {
      name: "USD Coin",
      version: "2",
      resource: resourceUrl,
      description,
    },
  };
}

export function buildPaymentRequiredBody({ amountAtomic, resourceUrl, description, bazaarMeta = null }) {
  const requirements = buildPaymentRequirements({ amountAtomic, resourceUrl, description });
  const priceUsd = (Number(amountAtomic) / 1e6).toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
  const queryParams = bazaarMeta?.queryParams || {
    url: "https://chainpulse-x402.vercel.app",
  };
  const outputExample = bazaarMeta?.outputExample || {
    targetOrigin: "https://chainpulse-x402.vercel.app",
    score: 95,
    grade: "A",
    x402scanReady: true,
    mcpReady: true,
  };

  return {
    x402Version: 2,
    error: "Payment Required",
    message: `This endpoint requires $${priceUsd} USDC on Base (eip155:8453) via x402.`,
    resource: {
      url: resourceUrl,
      description,
      mimeType: "application/json",
    },
    accepts: [requirements],
    extensions: {
      bazaar: {
        name: "x402 LaunchKit",
        discoverable: true,
        category: "developer-tools",
        tags: ["x402", "mcp", "audit", "bazaar", "x402scan", "validator", "base-usdc"],
        info: {
          input: {
            type: "http",
            method: "GET",
            queryParams,
            headers: {
              "PAYMENT-SIGNATURE": "x402 EIP-3009 USDC payment signature (Base mainnet)",
            },
          },
          output: {
            type: "json",
            example: outputExample,
          },
        },
        schema: {
          $schema: "https://json-schema.org/draft/2020-12/schema",
          type: "object",
          properties: {
            input: {
              type: "object",
              properties: {
                method: { type: "string", const: "GET" },
                queryParams: bazaarMeta?.querySchema || {
                  type: "object",
                  properties: {
                    url: { type: "string", description: "Public origin or service URL to audit" },
                  },
                  required: ["url"],
                },
              },
              required: ["method", "queryParams"],
            },
            output: {
              type: "object",
              properties: {
                type: { type: "string", const: "json" },
                example: { type: "object" },
              },
            },
          },
        },
      },
    },
    human_fallback: {
      payment_portal: PAYMENT_PORTAL,
      ens: "gewenbo.eth",
      wallet: PAY_TO_ADDRESS,
      note: "For the $29 x402+MCP LaunchKit Source Bundle or manual billing, visit psyverse.fun/payment.",
    },
  };
}

export function encodeBase64Json(obj) {
  return Buffer.from(JSON.stringify(obj), "utf8").toString("base64");
}

export function extractPaymentHeader(headers, meta = null) {
  const rawV2 = headers["payment-signature"] || headers["PAYMENT-SIGNATURE"];
  const rawV1 = headers["x-payment"] || headers["X-PAYMENT"];
  const metaPay = meta?.["x402/payment"];
  const raw = rawV2 || rawV1 || (typeof metaPay === "string" ? metaPay : null);

  if (metaPay && typeof metaPay === "object") return metaPay;
  if (!raw || typeof raw !== "string") return null;

  try {
    const decoded = Buffer.from(raw.trim(), "base64").toString("utf8");
    return JSON.parse(decoded);
  } catch {
    try {
      return JSON.parse(raw.trim());
    } catch {
      return { __malformed: true };
    }
  }
}

export async function verifyAndSettleX402({ paymentPayload, amountAtomic, resourceUrl, description }) {
  if (!paymentPayload || paymentPayload.__malformed) {
    return { ok: false, reason: "malformed_payment_header" };
  }

  const requirements = buildPaymentRequirements({ amountAtomic, resourceUrl, description });
  const version = Number(paymentPayload.x402Version || 2);
  const normalizedPayload =
    version === 2 && !paymentPayload.accepted
      ? { ...paymentPayload, accepted: requirements }
      : paymentPayload;

  const facilitatorBody = {
    x402Version: version,
    paymentPayload: normalizedPayload,
    paymentRequirements:
      version === 1
        ? {
            scheme: "exact",
            network: "base",
            maxAmountRequired: String(amountAtomic),
            resource: resourceUrl,
            description,
            mimeType: "application/json",
            payTo: PAY_TO_ADDRESS,
            maxTimeoutSeconds: 120,
            asset: BASE_USDC_ADDRESS,
            extra: { name: "USD Coin", version: "2" },
          }
        : requirements,
  };

  try {
    const verifyRes = await fetch(`${FACILITATOR_URL}/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "x402-LaunchKit/1.0" },
      body: JSON.stringify(facilitatorBody),
    });
    const verifyJson = await verifyRes.json().catch(() => ({}));
    if (!verifyRes.ok || !verifyJson.isValid) {
      return {
        ok: false,
        reason: verifyJson.invalidReason || `verify_http_${verifyRes.status}`,
        detail: verifyJson,
      };
    }

    const settleRes = await fetch(`${FACILITATOR_URL}/settle`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "x402-LaunchKit/1.0" },
      body: JSON.stringify(facilitatorBody),
    });
    const settleJson = await settleRes.json().catch(() => ({}));
    if (!settleRes.ok || settleJson.success === false) {
      return {
        ok: false,
        reason: settleJson.errorReason || `settle_http_${settleRes.status}`,
        detail: settleJson,
      };
    }

    return {
      ok: true,
      settlement: {
        settled: true,
        network: settleJson.network || "eip155:8453",
        transaction: settleJson.transaction || settleJson.txHash || null,
        payer: settleJson.payer || verifyJson.payer || null,
        facilitator: FACILITATOR_URL,
      },
    };
  } catch (err) {
    return {
      ok: false,
      reason: "facilitator_unreachable",
      detail: err.message,
    };
  }
}
