import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { SubtitleCue, SubtitleSourceEnum } from "@avd/shared-types";

@Injectable()
export class SubtitlesService {
  private readonly logger = new Logger(SubtitlesService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Phase-1 subtitle detection for YouTube + Bilibili.
   * YouTube exposes timedtext tracks via the public timedtext endpoint.
   * Bilibili subtitles are served through its API and may require a
   * user-specific cookie; for the MVP we attempt a best-effort fetch.
   * Returns parsed cues or null if unavailable.
   */
  async detectAndLoad(videoId: string, language: string): Promise<SubtitleCue[] | null> {
    const video = await this.prisma.video.findUnique({ where: { id: videoId } });
    if (!video) return null;
    switch (video.platform) {
      case "YOUTUBE":
        return this.loadYouTube(video.externalId, language);
      case "BILIBILI":
        return this.loadBilibili(video.externalId, language);
      default:
        return null;
    }
  }

  async transcribeFromVideo(videoId: string, language: string): Promise<SubtitleCue[]> {
    // In production this would extract audio and call Deepgram / Whisper.
    // For MVP we record a placeholder ASR track and return an empty array
    // (the orchestrator handles the failure path gracefully).
    this.logger.warn(`transcribeFromVideo: ASR provider not configured, returning empty cues for video ${videoId}`);
    return [];
  }

  async persistTrack(videoId: string, language: string, source: SubtitleSourceEnum, cues: SubtitleCue[]) {
    const track = await this.prisma.subtitleTrack.create({
      data: { videoId, language, source, isCurrent: true },
    });
    await this.persistVersion(track.id, cues, { isUserEdited: false, label: `initial-${source.toLowerCase()}` });
    return track;
  }

  async persistVersion(trackId: string, cues: SubtitleCue[], opts: { isUserEdited: boolean; label?: string; createdById?: string }) {
    const last = await this.prisma.subtitleVersion.findFirst({
      where: { trackId },
      orderBy: { version: "desc" },
    });
    const version = (last?.version ?? 0) + 1;
    return this.prisma.subtitleVersion.create({
      data: {
        trackId,
        version,
        cues: cues as unknown as object,
        isUserEdited: opts.isUserEdited,
        label: opts.label,
        createdById: opts.createdById,
      },
    });
  }

  async getCurrentVersion(trackId: string) {
    return this.prisma.subtitleVersion.findFirst({
      where: { trackId },
      orderBy: { version: "desc" },
    });
  }

  async listTracksForVideo(videoId: string) {
    return this.prisma.subtitleTrack.findMany({
      where: { videoId },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
      orderBy: { createdAt: "desc" },
    });
  }

  // ---- private helpers ---------------------------------------------------

  private async loadYouTube(externalId: string, language: string): Promise<SubtitleCue[] | null> {
    // YouTube timedtext listing. v3 API is not needed for the public list endpoint.
    const lang = language && language !== "auto" ? language : "en";
    const listUrl = `https://www.youtube.com/api/timedtext?type=list&v=${encodeURIComponent(externalId)}`;
    try {
      const r = await fetch(listUrl, { headers: { "User-Agent": "Mozilla/5.0" } });
      if (!r.ok) return null;
      const xml = await r.text();
      const tracks = Array.from(xml.matchAll(/<track id="([^"]+)"[^>]*lang_code="([^"]+)"/g));
      if (!tracks.length) return null;
      // Prefer the requested language; otherwise fall back to first available.
      const preferred = tracks.find((t) => t[2] === lang) ?? tracks[0];
      const trackId = preferred[1];
      const fmtUrl = `https://www.youtube.com/api/timedtext?v=${encodeURIComponent(externalId)}&lang=${encodeURIComponent(preferred[2])}&id=${trackId}&fmt=json3`;
      const fr = await fetch(fmtUrl);
      if (!fr.ok) return null;
      const json = (await fr.json()) as { events?: Array<{ tStartMs?: number; dDurationMs?: number; segs?: Array<{ utf8?: string }> }> };
      if (!json.events) return null;
      const cues: SubtitleCue[] = [];
      let i = 0;
      for (const ev of json.events) {
        const text = (ev.segs ?? []).map((s) => s.utf8 ?? "").join("").trim();
        if (!text) continue;
        cues.push({
          index: i++,
          startMs: ev.tStartMs ?? 0,
          endMs: (ev.tStartMs ?? 0) + (ev.dDurationMs ?? 2000),
          text,
        });
      }
      return cues.length ? cues : null;
    } catch (e) {
      this.logger.warn(`loadYouTube failed: ${(e as Error).message}`);
      return null;
    }
  }

  private async loadBilibili(externalId: string, language: string): Promise<SubtitleCue[] | null> {
    // Bilibili requires a player cookie for most subtitle endpoints. For the
    // MVP we attempt a public API and fall back to null. Production deployments
    // should plug in a worker that can authenticate against the player.
    try {
      const api = `https://api.bilibili.com/x/player/v2?bvid=${encodeURIComponent(externalId)}&cid=1`;
      const r = await fetch(api, { headers: { "User-Agent": "Mozilla/5.0" } });
      if (!r.ok) return null;
      const j = (await r.json()) as { data?: { subtitles?: Array<{ id: number; lan: string; ai_type?: number; subtitle_url?: string }> } };
      const subs = j.data?.subtitles ?? [];
      const target = subs.find((s) => s.lan === language) ?? subs[0];
      if (!target?.subtitle_url) return null;
      const subUrl = target.subtitle_url.startsWith("//") ? `https:${target.subtitle_url}` : target.subtitle_url;
      const sr = await fetch(subUrl);
      if (!sr.ok) return null;
      const body = (await sr.json()) as { body?: Array<{ from?: number; to?: number; content?: string }> };
      const cues: SubtitleCue[] = (body.body ?? []).map((b, idx) => ({
        index: idx,
        startMs: Math.round((b.from ?? 0) * 1000),
        endMs: Math.round((b.to ?? 0) * 1000),
        text: (b.content ?? "").trim(),
      }));
      return cues.length ? cues : null;
    } catch (e) {
      this.logger.warn(`loadBilibili failed: ${(e as Error).message}`);
      return null;
    }
  }
}
