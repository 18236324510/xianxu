// Loopback development server for the same two routes as the hosted edition.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import share from "../api/share";

createServer(async (req, res) => {
  if (req.url === "/api/share") return share(req, res);
  if (req.url !== "/" || req.method !== "GET") {
    res.writeHead(404).end();
    return;
  }
  try {
    const page = await readFile(
      new URL("../public/index.html", import.meta.url),
    );
    res
      .writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      })
      .end(page);
  } catch {
    res.writeHead(503).end("Run npm run build first");
  }
}).listen(8182, "127.0.0.1");
