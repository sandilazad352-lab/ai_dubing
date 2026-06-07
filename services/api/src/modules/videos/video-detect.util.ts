import { VideoPlatformEnum } from "@avd/shared-types";

export function detectPlatform(url: string): VideoPlatformEnum {
  const u = url.toLowerCase();
  if (u.includes("youtube.com") || u.includes("youtu.be")) return VideoPlatformEnum.YOUTUBE;
  if (u.includes("bilibili.com") || u.includes("b23.tv")) return VideoPlatformEnum.BILIBILI;
  if (u.includes("udemy.com")) return VideoPlatformEnum.UDEMY;
  if (u.includes("coursera.org")) return VideoPlatformEnum.COURSERA;
  if (u.includes("vimeo.com")) return VideoPlatformEnum.VIMEO;
  if (u.includes("twitch.tv")) return VideoPlatformEnum.TWITCH;
  if (u.includes("netflix.com")) return VideoPlatformEnum.NETFLIX;
  if (u.includes("disneyplus.com")) return VideoPlatformEnum.DISNEY_PLUS;
  if (u.includes("primevideo.com") || u.includes("amazon.com/gp/video")) return VideoPlatformEnum.PRIME_VIDEO;
  return VideoPlatformEnum.UNKNOWN;
}

export function extractVideoId(url: string, platform: VideoPlatformEnum): string | null {
  try {
    const parsed = new URL(url);
    switch (platform) {
      case VideoPlatformEnum.YOUTUBE: {
        if (parsed.hostname.includes("youtu.be")) {
          return parsed.pathname.replace(/^\//, "") || null;
        }
        const v = parsed.searchParams.get("v");
        if (v) return v;
        const m = parsed.pathname.match(/\/(shorts|embed)\/([^/?#]+)/);
        if (m) return m[2];
        return null;
      }
      case VideoPlatformEnum.BILIBILI: {
        const m = parsed.pathname.match(/\/video\/(BV[a-zA-Z0-9]+)/);
        if (m) return m[1];
        return parsed.searchParams.get("bvid") || null;
      }
      case VideoPlatformEnum.VIMEO: {
        const m = parsed.pathname.match(/\/(\d+)/);
        return m ? m[1] : null;
      }
      case VideoPlatformEnum.TWITCH: {
        const m = parsed.pathname.match(/\/videos\/(\d+)/);
        return m ? m[1] : null;
      }
      default:
        return parsed.pathname.split("/").filter(Boolean).pop() ?? null;
    }
  } catch {
    return null;
  }
}

export interface VideoMetadata {
  title: string;
  description?: string;
  thumbnailUrl: string;
  durationSec: number;
  language?: string;
}

/**
 * Best-effort metadata fetch. For Phase 1 (YouTube + Bilibili) we use the public
 * oEmbed endpoints, which avoid requiring an API key. For unsupported platforms
 * we return null and let the caller fall back to a placeholder.
 */
export async function fetchVideoMetadata(url: string, platform: VideoPlatformEnum): Promise<VideoMetadata | null> {
  try {
    if (platform === VideoPlatformEnum.YOUTUBE) {
      const oembed = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`;
      const r = await fetch(oembed);
      if (!r.ok) return null;
      const j = (await r.json()) as Record<string, unknown>;
      return {
        title: String(j.title ?? "Untitled"),
        thumbnailUrl: String(j.thumbnail_url ?? ""),
        durationSec: 0,
      };
    }
    if (platform === VideoPlatformEnum.BILIBILI) {
      // Bilibili does not have a public oEmbed for arbitrary videos. Use the
      // view-api endpoint as a best-effort; network errors are swallowed.
      const bvid = extractVideoId(url, platform);
      if (!bvid) return null;
      const api = `https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`;
      const r = await fetch(api, { headers: { "User-Agent": "Mozilla/5.0" } });
      if (!r.ok) return null;
      const j = (await r.json()) as { data?: { title?: string; pic?: string; desc?: string; duration?: number } };
      const d = j.data;
      if (!d) return null;
      return {
        title: d.title ?? "Untitled",
        thumbnailUrl: d.pic ?? "",
        description: d.desc,
        durationSec: d.duration ?? 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}
