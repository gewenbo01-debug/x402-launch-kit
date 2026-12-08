/**
 * Real On-Chain EVM USDC Transfer Receipt Verifier + HMAC-SHA256 Token Issuer
 * + Zero-Dependency Pure-Node ZIP Builder for x402 LaunchKit ($29).
 */

import crypto from "node:crypto";
import { EVM_USDC_CHAINS, LICENSE_SIGNING_SECRET, PAY_TO_ADDRESS, PRICING } from "./config.js";
import { buildLaunchKitFiles } from "./kitFiles.js";

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

// Standard IEEE 802.3 CRC-32 table for valid ZIP headers
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZipBuffer(files = buildLaunchKitFiles(), rootDir = "x402-mcp-launch-kit/") {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(`${rootDir}${file.name}`, "utf8");
    const dataBuf = Buffer.from(file.content, "utf8");
    const crc = crc32(dataBuf);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0); // Local file header signature
    local.writeUInt16LE(20, 4); // Version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 flag
    local.writeUInt16LE(0, 8); // Method 0 (Store)
    local.writeUInt16LE(0, 10); // Mod time
    local.writeUInt16LE(0x5421, 12); // Mod date
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0); // Central directory signature
    central.writeUInt16LE(20, 4); // Version made by
    central.writeUInt16LE(20, 6); // Version needed
    central.writeUInt16LE(0x0800, 8); // UTF-8 flag
    central.writeUInt16LE(0, 10); // Method 0 (Store)
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x5421, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(dataBuf.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    localParts.push(local, dataBuf);
    centralParts.push(central);
    offset += local.length + dataBuf.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // End of central directory signature
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

export function isValidTxHash(hash) {
  return typeof hash === "string" && /^0x[0-9a-fA-F]{64}$/.test(hash.trim());
}

export function issueKitToken({ payer, chain, txHash, amountUsdc }) {
  const payload = {
    product: "x402-mcp-launch-kit",
    tier: "pro-bundle",
    payer: String(payer || "").toLowerCase(),
    chain,
    txHash: String(txHash || "").toLowerCase(),
    amountUsdc,
    issuedAt: new Date().toISOString(),
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", LICENSE_SIGNING_SECRET).update(encoded).digest("base64url");
  return `X402KIT-PRO.${encoded}.${sig}`;
}

export function verifyKitToken(token) {
  if (typeof token !== "string" || !token.startsWith("X402KIT-PRO.")) {
    return { valid: false, reason: "invalid_format" };
  }
  const parts = token.split(".");
  if (parts.length !== 3) return { valid: false, reason: "invalid_segments" };
  const [, encoded, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", LICENSE_SIGNING_SECRET).update(encoded).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: "bad_signature" };
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    return { valid: true, payload };
  } catch {
    return { valid: false, reason: "corrupt_payload" };
  }
}

export function extractUsdcTransferToRecipient(receipt, usdcContract, recipient, decimals = 6) {
  if (!receipt || receipt.status !== "0x1" || !Array.isArray(receipt.logs)) {
    return { matched: false, reason: "tx_not_confirmed_or_reverted" };
  }
  const targetToken = usdcContract.toLowerCase();
  const targetTo = "0x" + recipient.toLowerCase().replace(/^0x/, "").padStart(64, "0");

  let totalRaw = 0n;
  let sender = null;
  for (const log of receipt.logs) {
    if (!log || String(log.address || "").toLowerCase() !== targetToken) continue;
    const topics = log.topics || [];
    if (topics.length < 3) continue;
    if (String(topics[0]).toLowerCase() !== TRANSFER_TOPIC) continue;
    if (String(topics[2]).toLowerCase() !== targetTo) continue;
    const val = BigInt(log.data || "0x0");
    if (val > 0n) {
      totalRaw += val;
      sender = "0x" + String(topics[1]).slice(-40);
    }
  }

  if (totalRaw === 0n) {
    return { matched: false, reason: "no_matching_usdc_transfer_to_launchkit_wallet" };
  }
  const amountUsdc = Number(totalRaw) / 10 ** decimals;
  return { matched: true, sender, amountUsdc, rawAtomic: totalRaw.toString() };
}

async function rpcGetReceipt(rpcUrl, txHash) {
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "x402-LaunchKit/1.0" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "eth_getTransactionReceipt",
      params: [txHash],
    }),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const data = await res.json();
  return data.result || null;
}

export async function verifyOnChainUsdcOrder({ chain = "base", txHash, minUsdc = PRICING.kitUsd }) {
  const chainKey = String(chain || "base").toLowerCase();
  const cfg = EVM_USDC_CHAINS[chainKey];
  if (!cfg) {
    return { ok: false, status: 400, reason: "unsupported_chain", supported: Object.keys(EVM_USDC_CHAINS) };
  }
  if (!isValidTxHash(txHash)) {
    return { ok: false, status: 400, reason: "invalid_tx_hash_format" };
  }

  try {
    const receipt = await rpcGetReceipt(cfg.rpc, txHash.trim());
    if (!receipt) {
      return { ok: false, status: 404, reason: "tx_not_found_on_chain", chain: cfg.name };
    }
    const parsed = extractUsdcTransferToRecipient(receipt, cfg.usdc, PAY_TO_ADDRESS, cfg.decimals);
    if (!parsed.matched) {
      return { ok: false, status: 402, reason: parsed.reason, chain: cfg.name };
    }
    if (parsed.amountUsdc < minUsdc) {
      return {
        ok: false,
        status: 402,
        reason: "underpaid_usdc_amount",
        paidUsdc: parsed.amountUsdc,
        requiredUsdc: minUsdc,
        chain: cfg.name,
      };
    }

    const token = issueKitToken({
      payer: parsed.sender,
      chain: chainKey,
      txHash: txHash.trim(),
      amountUsdc: parsed.amountUsdc,
    });

    return {
      ok: true,
      status: 200,
      chain: cfg.name,
      txHash: txHash.trim(),
      explorerUrl: `${cfg.explorer}${txHash.trim()}`,
      payer: parsed.sender,
      recipient: PAY_TO_ADDRESS,
      amountUsdc: parsed.amountUsdc,
      token,
      downloadUrl: `/api/download-kit?token=${encodeURIComponent(token)}`,
    };
  } catch (err) {
    return { ok: false, status: 502, reason: "rpc_verification_error", detail: err.message };
  }
}
