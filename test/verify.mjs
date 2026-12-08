import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

import { runDeepAudit, runFastCheck, validatePayment402Payload } from "../src/auditor.js";
import { handleNodeRequest } from "../src/router.js";
import { assertSafePublicUrl, isPrivateIp } from "../src/ssrf.js";
import {
  buildZipBuffer,
  extractUsdcTransferToRecipient,
  issueKitToken,
  verifyKitToken,
} from "../src/txVerifier.js";
import { BASE_USDC_ADDRESS, PAY_TO_ADDRESS } from "../src/config.js";

async function runTests() {
  // 1. SSRF Guard tests
  assert.equal(isPrivateIp("127.0.0.1"), true);
  assert.equal(isPrivateIp("10.0.0.5"), true);
  assert.equal(isPrivateIp("169.254.169.254"), true);
  assert.equal(isPrivateIp("192.168.1.1"), true);
  assert.equal(isPrivateIp("::1"), true);
  assert.equal(isPrivateIp("8.8.8.8"), false);

  for (const bad of [
    "http://localhost:3000",
    "http://127.0.0.1/admin",
    "http://169.254.169.254/latest/meta-data",
    "http://10.1.2.3",
    "ftp://example.com",
    "https://user:pass@example.com",
  ]) {
    await assert.rejects(() => assertSafePublicUrl(bad, { resolveDns: false }));
  }
  const okUrl = await assertSafePublicUrl("https://chainpulse-x402.vercel.app", { resolveDns: false });
  assert.equal(okUrl.origin, "https://chainpulse-x402.vercel.app");

  // 2. ZIP builder + real OS zip check
  const zipBuf = buildZipBuffer();
  assert.equal(zipBuf.subarray(0, 4).toString("hex"), "504b0304");
  const tmpZip = path.join(os.tmpdir(), `x402-kit-test-${Date.now()}.zip`);
  fs.writeFileSync(tmpZip, zipBuf);
  const pyOut = execFileSync(
    "python3",
    ["-c", `import zipfile; z=zipfile.ZipFile('${tmpZip}'); assert z.testzip() is None; print(len(z.namelist()))`],
    { encoding: "utf8" }
  ).trim();
  assert.equal(pyOut, "7");
  fs.unlinkSync(tmpZip);

  // 3. HMAC Token & ERC-20 receipt parser
  const tok = issueKitToken({
    payer: "0x1111111111111111111111111111111111111111",
    chain: "base",
    txHash: "0x" + "a".repeat(64),
    amountUsdc: 29,
  });
  assert.equal(verifyKitToken(tok).valid, true);
  assert.equal(verifyKitToken(tok + "tamper").valid, false);

  const paddedTo = "0x" + PAY_TO_ADDRESS.toLowerCase().replace(/^0x/, "").padStart(64, "0");
  const paddedFrom = "0x" + "1".repeat(64);
  const receipt = {
    status: "0x1",
    logs: [
      {
        address: BASE_USDC_ADDRESS,
        topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", paddedFrom, paddedTo],
        data: "0x" + (29_000_000n).toString(16),
      },
    ],
  };
  const parsed = extractUsdcTransferToRecipient(receipt, BASE_USDC_ADDRESS, PAY_TO_ADDRESS, 6);
  assert.equal(parsed.matched, true);
  assert.equal(parsed.amountUsdc, 29);

  // 4. Mocked Auditor 100/100 check
  const sample402 = {
    x402Version: 2,
    accepts: [{ scheme: "exact", network: "eip155:8453", asset: BASE_USDC_ADDRESS, payTo: PAY_TO_ADDRESS, amount: "10000" }],
    extensions: { bazaar: { info: { input: {}, output: {} }, schema: { type: "object" } } },
  };
  const b64Header = Buffer.from(JSON.stringify(sample402), "utf8").toString("base64");
  const v402 = validatePayment402Payload({ status: 402, headers: { "payment-required": b64Header }, json: sample402 });
  assert.equal(v402.valid402, true);
  assert.equal(v402.hasBazaar, true);

  const mockFetch = async (u) => {
    if (u.endsWith("/")) return { status: 200, latencyMs: 10, headers: {}, text: "<a href='https://glama.ai/mcp/connectors/test'>Glama</a>", json: null };
    if (u.includes("/.well-known/x402")) return { status: 200, latencyMs: 10, headers: {}, text: "{}", json: { resources: ["https://mock.example/api/paid"], mcp_endpoint: "https://mock.example/mcp" } };
    if (u.endsWith("/openapi.json")) return { status: 200, latencyMs: 10, headers: {}, text: "{}", json: { openapi: "3.1.0", paths: { "/api/paid": { get: { "x-payment-info": {} } } } } };
    if (u.endsWith("/llms.txt")) return { status: 200, latencyMs: 10, headers: {}, text: "# Mock Service Guide\nFull documentation here.", json: null };
    if (u.endsWith("/mcp")) return { status: 200, latencyMs: 10, headers: {}, text: "{}", json: { result: { serverInfo: { name: "mock" }, tools: [{ name: "t1", annotations: { readOnlyHint: true } }] } } };
    if (u.endsWith("/api/paid")) return { status: 402, latencyMs: 10, headers: { "payment-required": b64Header }, text: JSON.stringify(sample402), json: sample402 };
    return { status: 200, latencyMs: 10, headers: {}, text: "ok", json: null };
  };
  const fastRes = await runFastCheck("https://mock.example", { fetchImpl: mockFetch, resolveDns: false });
  assert.equal(fastRes.score, 100);
  const deepRes = await runDeepAudit("https://mock.example", { fetchImpl: mockFetch, resolveDns: false });
  assert.equal(deepRes.score, 100);
  assert.equal(deepRes.x402scanReady, true);
  assert.equal(deepRes.mcpReady, true);

  // 5. Full HTTP server integration test
  const server = http.createServer((req, res) => handleNodeRequest(req, res));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    for (const p of ["/", "/api/health", "/icon.svg", "/.well-known/x402.json", "/openapi.json", "/llms.txt", "/robots.txt", "/sitemap.xml", "/guides/x402-payment-required-checklist"]) {
      const r = await fetch(`${base}${p}`);
      assert.equal(r.status, 200, `Expected 200 on ${p}`);
    }

    // 402-first check without query params
    const r402 = await fetch(`${base}/api/audit-deep`);
    assert.equal(r402.status, 402);
    assert.ok(r402.headers.get("payment-required"));
    const body402 = await r402.json();
    assert.ok(body402.extensions?.bazaar?.schema);

    // Download ZIP protection & valid download
    const badDl = await fetch(`${base}/api/download-kit?token=bad`);
    assert.equal(badDl.status, 402);
    const goodDl = await fetch(`${base}/api/download-kit?token=${encodeURIComponent(tok)}`);
    assert.equal(goodDl.status, 200);
    assert.equal(goodDl.headers.get("content-type"), "application/zip");
    const dlBuf = Buffer.from(await goodDl.arrayBuffer());
    assert.equal(dlBuf.subarray(0, 4).toString("hex"), "504b0304");

    // MCP initialize & tools/list
    const mcpInit = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
    });
    assert.equal(mcpInit.status, 200);
    const initJson = await mcpInit.json();
    assert.equal(initJson.result.serverInfo.name, "x402-launch-kit");

    const mcpTools = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
    });
    const toolsJson = await mcpTools.json();
    assert.equal(toolsJson.result.tools.length, 2);
    assert.equal(toolsJson.result.tools[0].annotations.readOnlyHint, true);

    console.log("ALL_TESTS_PASSED");
  } finally {
    server.close();
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
