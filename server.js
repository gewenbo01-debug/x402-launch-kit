import http from "node:http";
import { handleNodeRequest } from "./src/router.js";

const PORT = Number(process.env.PORT || 3402);

const server = http.createServer((req, res) => {
  handleNodeRequest(req, res);
});

server.listen(PORT, () => {
  console.log(`x402 LaunchKit listening on http://127.0.0.1:${PORT}`);
});
