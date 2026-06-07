// Popup UI: lets the user pick a target language and voice, see auth state,
// and trigger dubbing for the current tab. The popup runs in the extension
// context with limited chrome.* APIs.

import { api } from "./api";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "./config";
import { EXTENSION_MESSAGE_TYPE, SUPPORTED_LANGUAGES, type RequestDubbingPayload } from "@avd/shared-types";

const root = document.getElementById("root")!;

async function render() {
  const settings = await loadSettings();
  if (!settings.accessToken) {
    renderAuth(settings);
    return;
  }
  renderControls(settings);
}

function renderAuth(settings: typeof DEFAULT_SETTINGS) {
  root.innerHTML = `
    <div class="auth">
      <label>API URL</label>
      <input id="apiUrl" value="${settings.apiBaseUrl}" />
      <label>Email</label>
      <input id="email" type="email" placeholder="you@example.com" />
      <label>Password</label>
      <input id="password" type="password" placeholder="••••••••" />
      <div class="row">
        <button id="loginBtn">Sign in</button>
        <button id="signupBtn" class="secondary">Sign up</button>
      </div>
      <div class="status" id="authStatus"></div>
      <div class="divider"></div>
      <a href="options.html" target="_blank" style="color:#9ca3af;font-size:12px;">Open settings</a>
    </div>
  `;
  const status = document.getElementById("authStatus")!;
  const setStatus = (msg: string, kind: "info" | "error" | "success" = "info") => {
    status.textContent = msg;
    status.className = `status ${kind === "info" ? "" : kind}`;
  };
  document.getElementById("loginBtn")!.addEventListener("click", async () => {
    const apiUrl = (document.getElementById("apiUrl") as HTMLInputElement).value;
    const email = (document.getElementById("email") as HTMLInputElement).value;
    const password = (document.getElementById("password") as HTMLInputElement).value;
    setStatus("Signing in…");
    await saveSettings({ apiBaseUrl: apiUrl });
    await api.init();
    try {
      const res = await api.request<{ tokens: { accessToken: string; refreshToken: string } }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      await saveSettings({ accessToken: res.tokens.accessToken, refreshToken: res.tokens.refreshToken });
      setStatus("Signed in", "success");
      setTimeout(render, 600);
    } catch (err) {
      setStatus((err as Error).message, "error");
    }
  });
  document.getElementById("signupBtn")!.addEventListener("click", async () => {
    const apiUrl = (document.getElementById("apiUrl") as HTMLInputElement).value;
    const email = (document.getElementById("email") as HTMLInputElement).value;
    const password = (document.getElementById("password") as HTMLInputElement).value;
    setStatus("Creating account…");
    await saveSettings({ apiBaseUrl: apiUrl });
    await api.init();
    try {
      const res = await api.request<{ tokens: { accessToken: string; refreshToken: string } }>("/auth/signup", {
        method: "POST",
        body: JSON.stringify({ email, password, name: email.split("@")[0] }),
      });
      await saveSettings({ accessToken: res.tokens.accessToken, refreshToken: res.tokens.refreshToken });
      setStatus("Account created", "success");
      setTimeout(render, 600);
    } catch (err) {
      setStatus((err as Error).message, "error");
    }
  });
}

function renderControls(settings: typeof DEFAULT_SETTINGS) {
  root.innerHTML = `
    <div>
      <label>Target language</label>
      <select id="lang">
        ${SUPPORTED_LANGUAGES.map((l) => `<option value="${l.code}" ${l.code === settings.targetLanguage ? "selected" : ""}>${l.name}</option>`).join("")}
      </select>
      <label>Voice</label>
      <select id="voice"><option value="">Loading…</option></select>
      <div class="row" style="margin-top:12px;">
        <button id="dubBtn">Dub this video</button>
        <button id="signOut" class="secondary">Sign out</button>
      </div>
      <div class="status" id="status"></div>
    </div>
  `;
  const status = document.getElementById("status")!;
  const setStatus = (msg: string, kind: "info" | "error" | "success" = "info") => {
    status.textContent = msg;
    status.className = `status ${kind === "info" ? "" : kind}`;
  };

  // Load voices
  api
    .listVoices(settings.targetLanguage)
    .then((voices) => {
      const sel = document.getElementById("voice") as HTMLSelectElement;
      sel.innerHTML = voices
        .map((v) => `<option value="${v.id}" ${v.id === settings.voiceId ? "selected" : ""}>${v.name}${v.premium ? " (Pro)" : ""}</option>`)
        .join("");
    })
    .catch((err) => setStatus(err.message, "error"));

  document.getElementById("lang")!.addEventListener("change", async (e) => {
    const value = (e.target as HTMLSelectElement).value;
    await saveSettings({ targetLanguage: value });
  });

  document.getElementById("voice")!.addEventListener("change", async (e) => {
    const value = (e.target as HTMLSelectElement).value;
    await saveSettings({ voiceId: value });
  });

  document.getElementById("dubBtn")!.addEventListener("click", async () => {
    setStatus("Submitting video…");
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      setStatus("No active tab", "error");
      return;
    }
    const langSel = document.getElementById("lang") as HTMLSelectElement;
    const voiceSel = document.getElementById("voice") as HTMLSelectElement;
    const payload: RequestDubbingPayload = {
      videoId: "",
      platform: "",
      targetLanguage: langSel.value,
      voiceId: voiceSel.value || undefined,
    };
    chrome.tabs.sendMessage(tab.id, { type: EXTENSION_MESSAGE_TYPE, kind: "request_dubbing", payload });
    // Also tell the background to submit (which holds the real videoId).
    chrome.runtime.sendMessage({ type: EXTENSION_MESSAGE_TYPE, kind: "request_dubbing", payload });
    setStatus("Dubbing started. Audio will mix in shortly.", "success");
  });

  document.getElementById("signOut")!.addEventListener("click", async () => {
    await saveSettings({ accessToken: null, refreshToken: null });
    render();
  });
}

render();
