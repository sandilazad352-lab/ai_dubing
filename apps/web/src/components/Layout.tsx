import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuthStore } from "../stores/auth";

export function Layout() {
  const user = useAuthStore((s) => s.user);
  const clear = useAuthStore((s) => s.clear);
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-white/5 bg-bg-soft/60 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center gap-8">
          <Link to="/dashboard" className="font-semibold tracking-tight text-lg">AVD</Link>
          <nav className="flex gap-1 text-sm">
            {[
              { to: "/dashboard", label: "Dashboard" },
              { to: "/preferences", label: "Preferences" },
              { to: "/billing", label: "Billing" },
            ].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `px-3 py-1.5 rounded-md ${isActive ? "bg-white/10 text-white" : "text-gray-400 hover:text-white hover:bg-white/5"}`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="text-gray-400 hidden sm:inline">{user?.email}</span>
            <span className="badge bg-white/5 text-gray-300 border border-white/10">{user?.tier ?? "FREE"}</span>
            <button
              className="btn-ghost"
              onClick={() => {
                clear();
                navigate("/");
              }}
            >
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8">
        <Outlet />
      </main>
      <footer className="text-center text-xs text-gray-500 py-4">
        AI Video Dubbing — {new Date().getFullYear()}
      </footer>
    </div>
  );
}
