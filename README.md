# x402 LaunchKit

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-gewenbo01-debug-x402-launch-kit-d62d497b/badge.svg)](https://www.tensorblock.co/mcp/servers/github-gewenbo01-debug-x402-launch-kit-d62d497b)

Live 10-point **x402 & Remote MCP Readiness Grader**, Bazaar schema validator, programmatic launch guides, and a downloadable **$29 Production LaunchKit ZIP** unlocked via on-chain Base/Polygon/Ethereum USDC receipt verification.

## Endpoints

- `GET /` — Interactive live readiness grader & $29 LaunchKit checkout
- `GET /api/audit-fast?url=https://...` — Free 5-point discovery check (`/.well-known/x402.json`, `/openapi.json`, `/llms.txt`, HTTPS, Glama backlink)
- `GET /api/audit-deep?url=https://...` — Paid **$0.01 USDC (Base x402)** 10-point audit (402-first probe, `PAYMENT-REQUIRED` header decode, `extensions.bazaar` schema, OpenAPI `x-payment-info`, MCP `initialize` + `tools/list`)
- `POST /mcp` — Streamable HTTP MCP server (`quick_x402_mcp_check` free, `deep_x402_mcp_audit` paid)
- `POST /api/verify-tx` + `GET /api/download-kit?token=...` — On-chain USDC ($29+) verification & instant ZIP delivery

## Quick Test

```bash
npm test
```

## Sovereign Payment & Support
- Payment Portal: https://psyverse.fun/payment
- PayPal: https://paypal.me/gewenbo888
- Wallet / ENS: `gewenbo.eth` (`0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C`)
