import { allowedMedia, bounded, official, type Media } from "./share";

const unavailable = "官方页未提供可直接读取的公开媒体，作品可能受限或已失效。";
export class ShareError extends Error {}

function preview(html: string, id: string): Media {
  // Read only inert page data. Do not execute the site's scripts or contact its
  // player API. A paywalled recording must never be used as a preview fallback.
  const raw = html.match(
    /_ROUTER_DATA\s*=\s*(\{[\s\S]*?\})\s*(?:;\s*(?:function|<\/script>)|<\/script>)/,
  )?.[1];
  const page = raw && JSON.parse(raw).loaderData?.track_page;
  const track = page?.audioWithLyricsOption;
  if (
    !track ||
    page.track_id !== id ||
    track.track_id !== id ||
    track.hasCopyright !== true ||
    track.status_code !== 0
  )
    throw new ShareError(unavailable);
  const clip = track.trackInfo?.preview;
  const seconds = track.offsetDuration;
  if (
    !clip?.vid ||
    track.vid !== clip.vid ||
    track.vid === track.trackInfo.vid ||
    track.encrypt !== false ||
    !Number.isFinite(seconds) ||
    seconds < 1.5 ||
    seconds > 90 ||
    !(Math.abs(clip.duration / 1000 - seconds) < 0.1) ||
    !(Math.abs(track.previewEnd - track.previewStart - seconds) < 0.1) ||
    !allowedMedia(track.url, "汽水音乐")
  )
    throw new ShareError(
      "汽水音乐未提供可直接读取的独立公开试听，不会读取会员或加密音源。",
    );
  const title = [track.trackName, track.artistName]
    .filter((t) => typeof t === "string")
    .join(" · ")
    .slice(0, 60);
  return {
    platform: "汽水音乐",
    title: title || "汽水音乐",
    media: track.url,
    seconds,
  };
}

function video(html: string): Media {
  // Only explicit public Open Graph media; no private state, guessed endpoints,
  // or resolving a generic recommendations page as the requested work.
  const tags = new Map<string, string>();
  for (const [tag] of html.matchAll(/<meta\s[^>]{1,5000}>/gi)) {
    const property = tag.match(/\bproperty\s*=\s*["'](og:[\w:]+)["']/i)?.[1];
    const value = tag.match(/\bcontent\s*=\s*["']([^"']+)["']/i)?.[1];
    if (property && value) tags.set(property, value.replaceAll("&amp;", "&"));
  }
  const media =
    tags.get("og:video:secure_url") ||
    tags.get("og:video") ||
    tags.get("og:audio");
  if (!media || !allowedMedia(media, "抖音")) throw new ShareError(unavailable);
  return {
    platform: "抖音",
    title: tags.get("og:title")?.slice(0, 60) || "抖音作品",
    media,
  };
}

export async function resolveShare(link: string, get = fetch): Promise<Media> {
  const info = official(link);
  if (!info || info.url !== link)
    throw new ShareError("只接受抖音作品或汽水音乐的官方分享链接。");
  const signal = AbortSignal.timeout(12000);
  let url = info.url;
  for (let i = 0; i < 4; i++) {
    const response = await get(url, {
      redirect: "manual",
      credentials: "omit",
      signal,
      headers: { Accept: "text/html" },
    });
    const next = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && next) {
      await response.body?.cancel();
      const target = official(new URL(next, url).href);
      if (!target || target.platform !== info.platform || target.url === url)
        throw new ShareError(unavailable);
      url = target.url;
      continue;
    }
    if (
      response.status !== 200 ||
      !/^text\/html\b/i.test(response.headers.get("content-type") || "")
    ) {
      await response.body?.cancel();
      throw new ShareError(unavailable);
    }
    const html = await (await bounded(response, 2 * 1024 * 1024)).text();
    const final = new URL(url);
    if (info.platform === "汽水音乐" && final.hostname === "music.douyin.com")
      return preview(html, final.searchParams.get("track_id")!);
    if (info.platform === "抖音" && final.hostname !== "v.douyin.com")
      return video(html);
    break;
  }
  throw new ShareError(unavailable);
}
