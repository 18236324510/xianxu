export type Platform = "抖音" | "汽水音乐";
export type Media = {
  platform: Platform;
  title: string;
  media: string;
  seconds?: number;
};

// Rebuild every URL, including redirects. Never forward tracking query strings,
// sharer identifiers, fragments, arbitrary paths, credentials or ports.
export function official(input: string) {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port)
    return;
  const { hostname, pathname } = url;
  let platform: Platform;
  let path = pathname;
  if (
    (hostname === "v.douyin.com" && /^\/[a-zA-Z0-9_-]{4,40}\/?$/.test(path)) ||
    (hostname === "www.iesdouyin.com" &&
      /^\/share\/video\/\d{6,22}\/?$/.test(path)) ||
    (hostname === "www.douyin.com" && /^\/video\/\d{6,22}\/?$/.test(path))
  )
    platform = "抖音";
  else if (
    hostname === "qishui.douyin.com" &&
    /^\/s\/[a-zA-Z0-9_-]{4,40}\/?$/.test(path)
  )
    platform = "汽水音乐";
  else if (hostname === "music.douyin.com" && path === "/qishui/share/track") {
    const id = url.searchParams.get("track_id");
    if (!id || !/^\d{6,22}$/.test(id)) return;
    platform = "汽水音乐";
    path += "?track_id=" + id;
  } else return;
  if (hostname === "v.douyin.com" || hostname === "qishui.douyin.com")
    path = path.replace(/\/?$/, "/");
  return { platform, url: `https://${hostname}${path}` };
}

export function pasted(text: string) {
  const links =
    text
      .slice(0, 4096)
      .match(/https:\/\/[^\s<>"'()[\]，。；：！？、【】（）]+/gi) ?? [];
  for (const link of links) {
    const info = official(link.replace(/[.,;!]+$/, ""));
    if (info) return info;
  }
}

// Only anonymous, browser-readable media advertised on an official page.
// No endpoint accepts a client-supplied CDN URL.
export function allowedMedia(raw: string, platform: Platform) {
  try {
    const u = new URL(raw);
    const host =
      platform === "汽水音乐"
        ? /^v\d+[-a-z0-9]*-luna\.douyinvod\.com$/
        : /^v\d+[-a-z0-9]*\.douyinvod\.com$/;
    return (
      raw.length <= 4096 &&
      !u.username &&
      !u.password &&
      !u.port &&
      u.protocol === "https:" &&
      host.test(u.hostname)
    );
  } catch {
    return false;
  }
}

export async function bounded(response: Response, limit: number) {
  const reader = response.body?.getReader();
  if (!reader) throw Error("没有收到有效内容。");
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let total = 0;
  try {
    if (Number(response.headers.get("content-length")) > limit)
      throw Error("内容过大，已停止读取。");
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) throw Error("内容过大，已停止读取。");
      chunks.push(value);
    }
    return new Blob(chunks);
  } finally {
    await reader.cancel().catch(() => {});
  }
}
