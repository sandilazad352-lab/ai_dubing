import { Link } from "react-router-dom";
import { useAuthStore } from "../stores/auth";

export function Landing() {
  const token = useAuthStore((s) => s.accessToken);
  return (
    <div className="min-h-screen flex flex-col">
      <header className="px-6 py-4 flex items-center max-w-6xl mx-auto w-full">
        <span className="font-semibold text-lg">AVD</span>
        <div className="ml-auto flex items-center gap-3">
          {token ? (
            <Link to="/dashboard" className="btn">Go to dashboard</Link>
          ) : (
            <>
              <Link to="/login" className="btn-ghost">Sign in</Link>
              <Link to="/signup" className="btn">Get started</Link>
            </>
          )}
        </div>
      </header>
      <main className="flex-1 max-w-6xl mx-auto w-full px-6 grid md:grid-cols-2 gap-12 items-center">
        <div>
          <h1 className="text-4xl md:text-6xl font-semibold tracking-tight leading-tight">
            Watch any video<br /> in <span className="text-accent">your</span> language.
          </h1>
          <p className="text-gray-400 text-lg mt-6 max-w-md">
            AI Video Dubbing translates and dubs online videos in near real time,
            with timing that stays in sync through play, pause, and seek.
          </p>
          <div className="mt-8 flex gap-3">
            <Link to="/signup" className="btn">Start free</Link>
            <a href="https://chrome.google.com/webstore" className="btn-ghost">Install extension</a>
          </div>
          <ul className="mt-10 space-y-2 text-sm text-gray-400">
            <li>• YouTube and Bilibili support at launch</li>
            <li>• 15 languages and counting</li>
            <li>• Premium voices, speaker detection, background audio preservation</li>
          </ul>
        </div>
        <div className="card relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-accent/20 via-transparent to-transparent" />
          <div className="relative">
            <div className="aspect-video rounded-lg bg-black/40 flex items-center justify-center text-gray-500 text-sm">
              ▶ Demo video
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
              <div className="card !p-3 text-center"><div className="text-gray-400">Source</div><div>English</div></div>
              <div className="card !p-3 text-center"><div className="text-gray-400">Target</div><div>日本語</div></div>
              <div className="card !p-3 text-center"><div className="text-gray-400">Voice</div><div>Hana</div></div>
            </div>
          </div>
        </div>
      </main>
      <footer className="text-center text-xs text-gray-500 py-6">AI Video Dubbing © {new Date().getFullYear()}</footer>
    </div>
  );
}
