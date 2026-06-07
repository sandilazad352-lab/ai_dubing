import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { api, unwrapError } from "../lib/api";
import { useState } from "react";
import type { DubbingChunk, SubtitleCue, SubtitleTrack, VideoStatus, VoiceProfile } from "@avd/shared-types";

export function VideoDetail() {
  const { id } = useParams();
  const qc = useQueryClient();

  const status = useQuery({
    queryKey: ["status", id],
    queryFn: async () => (await api.get<VideoStatus>(`/videos/${id}/status`)).data,
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      if (!s) return 3000;
      if (s === "READY" || s === "STREAMING" || s === "COMPLETED" || s === "FAILED") return 5000;
      return 2000;
    },
  });

  const tracks = useQuery({
    queryKey: ["subtitles", id],
    queryFn: async () => (await api.get<Array<SubtitleTrack & { versions: Array<{ id: string; version: number; cues: SubtitleCue[]; isUserEdited: boolean; label: string | null }> }> | SubtitleTrack[]>(`/videos/${id}/subtitles`)).data,
  });

  const chunks = useQuery({
    queryKey: ["chunks", id],
    queryFn: async () => (await api.get<DubbingChunk[]>(`/videos/${id}/chunks`)).data,
    enabled: !!status.data && (status.data.status === "READY" || status.data.status === "STREAMING" || status.data.status === "COMPLETED"),
    refetchInterval: 5000,
  });

  const voices = useQuery({
    queryKey: ["voices"],
    queryFn: async () => (await api.get<VoiceProfile[]>(`/voices`)).data,
  });

  const [editing, setEditing] = useState(false);
  const [editedCues, setEditedCues] = useState<SubtitleCue[]>([]);

  function startEditing() {
    const track = Array.isArray(tracks.data) ? tracks.data[0] : undefined;
    if (!track) return;
    const v = (track as { versions?: Array<{ cues: SubtitleCue[] }> }).versions?.[0];
    if (!v) return;
    setEditedCues(v.cues);
    setEditing(true);
  }

  return (
    <div className="space-y-6">
      <div className="card flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold">Video {id?.slice(0, 8)}</h1>
          <div className="text-sm text-gray-400 mt-1">
            {status.data ? (
              <>
                Status: <span className="text-white">{status.data.status}</span> · {status.data.chunksReady}/{status.data.chunksTotal} chunks
              </>
            ) : (
              "Loading…"
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-ghost" onClick={() => qc.invalidateQueries({ queryKey: ["status", id] })}>Refresh</button>
          {status.data?.jobId && (
            <a className="btn" href={`/api/v1/videos/${id}/audio-stream`} target="_blank" rel="noreferrer">Open stream</a>
          )}
        </div>
      </div>

      {status.data?.status === "FAILED" && (
        <div className="card border-rose-500/30 text-rose-300 text-sm">
          Processing failed: {status.data.errorMessage ?? "Unknown error"}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="card">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Subtitles</h2>
            <button className="btn-ghost" onClick={startEditing}>Edit</button>
          </div>
          {editing ? (
            <SubtitleEditor cues={editedCues} onChange={setEditedCues} onClose={() => setEditing(false)} videoId={id!} />
          ) : (
            <SubtitleView tracks={tracks.data} />
          )}
        </div>
        <div className="card">
          <h2 className="font-semibold">Audio chunks</h2>
          <ChunkList chunks={chunks.data} />
        </div>
      </div>

      <div className="card">
        <h2 className="font-semibold">Voices</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-2">
          {voices.data?.slice(0, 9).map((v) => (
            <div key={v.id} className="rounded-md border border-white/5 p-3 text-sm">
              <div className="font-medium">{v.name} {v.premium && <span className="ml-1 text-[10px] text-amber-300">PRO</span>}</div>
              <div className="text-xs text-gray-400">{v.language} · {v.gender} · {v.style}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SubtitleView({ tracks }: { tracks: unknown }) {
  if (!tracks || !Array.isArray(tracks) || tracks.length === 0) {
    return <div className="text-sm text-gray-400 mt-3">No subtitles available yet.</div>;
  }
  const first = tracks[0] as { versions?: Array<{ cues: SubtitleCue[]; isUserEdited: boolean; version: number; label: string | null }> };
  const version = first.versions?.[0];
  if (!version) return <div className="text-sm text-gray-400 mt-3">No versions.</div>;
  return (
    <div className="mt-3 max-h-96 overflow-y-auto pr-2 space-y-1 text-sm">
      {version.cues.slice(0, 200).map((c) => (
        <div key={c.index} className="grid grid-cols-[80px_1fr] gap-3">
          <span className="text-gray-500 tabular-nums text-xs">{formatTime(c.startMs)}</span>
          <span>{c.translatedText ?? c.text}</span>
        </div>
      ))}
    </div>
  );
}

function SubtitleEditor({ cues, onChange, onClose, videoId }: { cues: SubtitleCue[]; onChange: (c: SubtitleCue[]) => void; onClose: () => void; videoId: string }) {
  async function save() {
    try {
      const tracks = await api.get<Array<{ id: string }>>(`/videos/${videoId}/subtitles`);
      const trackId = tracks.data[0]?.id;
      if (!trackId) return;
      await api.post(`/videos/${videoId}/subtitles/edit`, { trackId, cues });
      onClose();
    } catch (err) {
      alert(unwrapError(err));
    }
  }
  return (
    <div className="mt-3 space-y-2">
      <textarea
        className="input font-mono text-xs h-64"
        value={JSON.stringify(cues, null, 2)}
        onChange={(e) => {
          try {
            onChange(JSON.parse(e.target.value));
          } catch {
            // ignore parse errors while typing
          }
        }}
      />
      <div className="flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn" onClick={save}>Save</button>
      </div>
    </div>
  );
}

function ChunkList({ chunks }: { chunks: DubbingChunk[] | undefined }) {
  if (!chunks) return <div className="text-sm text-gray-400 mt-2">No chunks yet.</div>;
  if (chunks.length === 0) return <div className="text-sm text-gray-400 mt-2">No chunks generated.</div>;
  return (
    <div className="mt-3 max-h-72 overflow-y-auto pr-2 text-sm space-y-1">
      {chunks.map((c) => (
        <div key={c.id} className="grid grid-cols-[60px_1fr_80px] gap-3 items-center">
          <span className="text-gray-500 text-xs">#{c.index}</span>
          <span className="text-gray-400">{formatTime(c.startMs)} → {formatTime(c.endMs)}</span>
          <span className={`text-xs ${c.status === "READY" || c.status === "CACHED" ? "text-emerald-300" : c.status === "FAILED" ? "text-rose-300" : "text-gray-400"}`}>
            {c.status.toLowerCase()}
          </span>
        </div>
      ))}
    </div>
  );
}

function formatTime(ms: number) {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}
