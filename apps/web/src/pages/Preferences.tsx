import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrapError } from "../lib/api";
import { SUPPORTED_LANGUAGES, type MePreferences } from "@avd/shared-types";

export function Preferences() {
  const qc = useQueryClient();
  const prefs = useQuery({
    queryKey: ["preferences"],
    queryFn: async () => (await api.get<MePreferences>("/me/preferences")).data,
  });
  const [form, setForm] = useState<MePreferences | null>(null);
  useEffect(() => {
    if (prefs.data) setForm(prefs.data);
  }, [prefs.data]);

  const save = useMutation({
    mutationFn: async (body: Partial<MePreferences>) => (await api.patch<MePreferences>("/me/preferences", body)).data,
    onSuccess: (data) => {
      qc.setQueryData(["preferences"], data);
      setForm(data);
    },
  });

  if (!form) return <div className="text-gray-400 text-sm">Loading…</div>;
  return (
    <div className="card max-w-xl space-y-4">
      <h1 className="text-lg font-semibold">Preferences</h1>
      <div>
        <div className="label">Default target language</div>
        <select className="input" value={form.defaultTargetLanguage} onChange={(e) => setForm({ ...form, defaultTargetLanguage: e.target.value })}>
          {SUPPORTED_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
        </select>
      </div>
      <div>
        <div className="label">Default source language</div>
        <select className="input" value={form.defaultSourceLanguage} onChange={(e) => setForm({ ...form, defaultSourceLanguage: e.target.value })}>
          {SUPPORTED_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
        </select>
      </div>
      <div>
        <div className="label">Playback rate ({form.playbackRate.toFixed(2)}x)</div>
        <input type="range" min={0.5} max={2} step={0.05} value={form.playbackRate} onChange={(e) => setForm({ ...form, playbackRate: Number(e.target.value) })} className="w-full" />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={form.preserveBackgroundAudio} onChange={(e) => setForm({ ...form, preserveBackgroundAudio: e.target.checked })} />
        Preserve background audio (Pro)
      </label>
      <button className="btn" disabled={save.isPending} onClick={() => save.mutate(form)}>
        {save.isPending ? "Saving…" : "Save"}
      </button>
      {save.error && <div className="text-rose-400 text-sm">{unwrapError(save.error)}</div>}
      {save.isSuccess && <div className="text-emerald-400 text-sm">Saved.</div>}
    </div>
  );
}
