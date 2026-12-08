import { handleNodeRequest } from "../src/router.js";

export default async function handler(req, res) {
  return handleNodeRequest(req, res);
}
