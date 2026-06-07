import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "./config";
import { api } from "./api";
import { SUPPORTED_LANGUAGES } from "@avd/shared-types";

const langSel = document.getElementById("targetLanguage") as HTMLSelectElement;
langSel.innerHTML = SUPPORTED_LANGUAGES.map((l) => `<option value="${l.code}">${l.name}</option>`).join("");

async function init() {
  const s = await loadSettings();
  (document.getElementById("apiBaseUrl") as HTMLInputElement).value = s.apiBaseUrl;
  langSel.value = s.targetLanguage;
  (document.getElementById("preserveBackgroundAudio") as HTMLSelectElement).value = s.preserveBackgroundAudio ? "true" : "false";
  if (s.accessToken) {
    await api.init();
    try {
      const voices = await api.listVoices(s.targetLanguage);
      const voiceSel = document.getElementById("voice") as HTMLSelectElement;
      voiceSel.innerHTML = voices.map((v) => `<option value="${v.id}" ${v.id === s.voiceId ? "selected" : ""}>${v.name}${v.premium ? " (Pro)" : ""}</option>`).join("");
    } catch (err) {
      document.getElementById("status")!.textContent = (err as Error).message;
    }
  } else {
    document.getElementById("status")!.textContent = "Sign in from the popup to fetch voices.";
  }
}

document.getElementById("save")!.addEventListener("click", async () => {
  const patch: Partial<typeof DEFAULT_SETTINGS> = {
    apiBaseUrl: (document.getElementById("apiBaseUrl") as HTMLInputElement).value.trim(),
    targetLanguage: langSel.value,
    preserveBackgroundAudio: (document.getElementById("preserveBackgroundAudio") as HTMLSelectElement).value === "true",
    voiceId: (document.getElementById("voice") as HTMLSelectElement).value || null,
  };
  await saveSettings(patch);
  document.getElementById("status")!.textContent = "Saved.";
});

document.getElementById("reset")!.addEventListener("click", async () => {
  await saveSettings(DEFAULT_SETTINGS);
  init();
});

init();
