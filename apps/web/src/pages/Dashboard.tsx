import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, unwrapError } from "../lib/api";
import type { SubmitVideoRequest, VideoSummary, VideoStatus } from "@avd/shared-types";
import { SUPPORTED_LANGUAGES } from "@avd/shared-types";

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    PENDING: "badge-pending",
    QUEUED: "badge-pending",
    PROCESSING: "badge-processing",
    AWAITING_CHUNKS: "badge-processing",
    READY: "badge-ready",
    STREAMING: "badge-ready",
    COMPLETED: "badge-ready",
    FAILED: "badge-failed",
    CANCELLED: "badge-failed",
    RATE_LIMITED: "badge-pending",
  };
  return <span className={`badge ${map[status] ?? "badge-pending"}`}>{status.toLowerCase().replace(/_/g, " ")}</span>;
}

export function Dashboard() {
  const qc = useQueryClient();
  const [url, setUrl] = useState("");
  const [target, setTarget] = useState("bn");
  const [voiceId, setVoiceId] = useState<string | undefined>(undefined);

  const { data: videos, isLoading } = useQuery({
    queryKey: ["videos"],
    queryFn: async () => (await api.get<VideoSummary[]>("/videos")).data,
  });

  const { data: voices } = useQuery({
    queryKey: ["voices", target],
    queryFn: async () => (await api.get<Array<{ id: string; name: string; language: string; premium: boolean }>>(`/voices?language=${target}`)).data,
  });

  const submit = useMutation({
    mutationFn: async (body: SubmitVideoRequest) => (await api.post<{ videoId: string; jobId: string }>("/videos/submit", body)).data,
    onSuccess: () => {
      setUrl("");
      qc.invalidateQueries({ queryKey: ["videos"] });
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!url) return;
    let platform: "youtube" | "bilibili" = "youtube";
    if (/bilibili\.com|b23\.tv/.test(url)) platform = "bilibili";
    submit.mutate({ url, platform, targetLanguage: target, voiceId });
  }

  return (
    <div className="space-y-8">
      <section className="card">
        <h2 className="text-lg font-semibold">Dub a new video</h2>
        <p className="text-sm text-gray-400 mt-1">Paste a YouTube or Bilibili URL. We'll detect subtitles and dub in seconds.</p>
        <form onSubmit={onSubmit} className="mt-4 grid md:grid-cols-[1fr_180px_220px_auto] gap-3">
          <input className="input md:col-span-1" placeholder="https://www.youtube.com/watch?v=…" value={url} onChange={(e) => setUrl(e.target.value)} />
          <select className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>{l.name}</option>
            ))}
          </select>
          <select className="input" value={voiceId ?? ""} onChange={(e) => setVoiceId(e.target.value || undefined)}>
            <option value="">Default voice</option>
            {voices?.map((v) => (
              <option key={v.id} value={v.id}>{v.name}{v.premium ? " (Pro)" : ""}</option>
            ))}
          </select>
          <button className="btn" type="submit" disabled={submit.isPending}>
            {submit.isPending ? "Submitting…" : "Dub video"}
          </button>
        </form>
        {submit.error && <div className="text-rose-400 text-sm mt-2">{unwrapError(submit.error)}</div>}
      </section>

      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold">Your videos</h2>
        </div>
        {isLoading && <div className="text-gray-400 text-sm">Loading…</div>}
        {!isLoading && (videos?.length ?? 0) === 0 && (
          <div className="card text-center text-gray-400 text-sm py-12">No videos yet. Paste a URL above to get started.</div>
        )}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {videos?.map((v) => (
            <VideoCard key={v.id} video={v} />
          ))}
        </div>
      </section>
    </div>
  );
}

function VideoCard({ video }: { video: VideoSummary }) {
  const { data: status } = useQuery({
    queryKey: ["status", video.id],
    queryFn: async () => (await api.get<VideoStatus>(`/videos/${video.id}/status`)).data,
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      if (!s) return 3000;
      if (s === "READY" || s === "STREAMING" || s === "COMPLETED" || s === "FAILED") return false;
      return 3000;
    },
  });
  return (
    <Link to={`/videos/${video.id}`} className="card hover:bg-bg-card/80 transition-colors block">
      <div className="aspect-video rounded-md bg-black/40 overflow-hidden flex items-center justify-center text-gray-500 text-xs">
        {video.thumbnailUrl ? <img src={video.thumbnailUrl} alt={video.title} className="w-full h-full object-cover" /> : "No thumbnail"}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <span className="text-[10px] uppercase tracking-wider text-gray-400">{video.platform}</span>
        {status && <StatusBadge status={status.status} />}
      </div>
      <div className="mt-1 text-sm font-medium line-clamp-2">{video.title}</div>
      {status && status.chunksTotal > 0 && (
        <div className="mt-2 h-1.5 rounded-full bg-white/5 overflow-hidden">
          <div className="h-full bg-accent transition-all" style={{ width: `${status.progress}%` }} />
        </div>
      )}
    </Link>
  );
}
