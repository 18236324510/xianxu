import type { IncomingMessage, ServerResponse } from "node:http";
import { resolveShare, ShareError } from "../src/resolve";

// This public endpoint only returns a validated public media reference.
// No upstream cookies, media relay, account state or server-side storage.
let active = 0;
let quota = 30;
let resetAt = 0;
export default async function share(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Vary", "Origin");
  function send(status: number, result: unknown) {
    res.statusCode = status;
    res.end(JSON.stringify(result));
  }
  const origin = req.headers.origin;
  // Vercel supplies these deployment-owned hosts; never allow arbitrary *.vercel.app.
  const hosts = [process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
    .filter((host): host is string => Boolean(host));
  const deploymentOrigin = hosts.some((host) => origin === `https://${host}`);
  if (origin === "null" || origin === "https://18236324510.github.io") {
    // Offline and GitHub Pages editions send only the normalized public URL.
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "POST");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") return send(204, null);
  } else if (
    !deploymentOrigin &&
    origin !== "https://xianxu.apps.grok.bot" &&
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin ?? "")
  )
    return send(403, { error: "请从弦序打开。" });
  if (req.method !== "POST") return send(405, { error: "仅支持 POST。" });
  if (
    !/^application\/json(?:;|$)/i.test(req.headers["content-type"] ?? "") ||
    Number(req.headers["content-length"]) > 1024
  )
    return send(400, { error: "请求格式错误。" });
  if (Date.now() > resetAt) {
    quota = 30;
    resetAt = Date.now() + 60000;
  }
  if (active >= 5 || quota <= 0)
    return send(429, { error: "当前查询较多，请稍后再试。" });
  let link;
  try {
    let input = req.body;
    if (input === undefined) {
      let text = "";
      for await (const chunk of req) {
        text += chunk;
        if (text.length > 1024) throw Error();
      }
      input = text;
    }
    link = (typeof input === "string" ? JSON.parse(input) : input)?.url;
    if (typeof link !== "string" || link.length > 300) throw Error();
  } catch {
    return send(400, { error: "无效的分享链接。" });
  }
  active++;
  quota--;
  try {
    send(200, await resolveShare(link));
  } catch (e) {
    send(422, {
      error:
        e instanceof ShareError
          ? e.message
          : "暂时无法读取官方分享页，请稍后再试或换用本地文件。",
    });
  } finally {
    active--;
  }
}
