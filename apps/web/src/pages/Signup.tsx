import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, unwrapError } from "../lib/api";
import { useAuthStore } from "../stores/auth";
import type { AuthResponse } from "@avd/shared-types";

export function Signup() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const setSession = useAuthStore((s) => s.setSession);
  const navigate = useNavigate();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.post<AuthResponse>("/auth/signup", { email, password, name });
      setSession(res.data);
      navigate("/dashboard");
    } catch (err) {
      setError(unwrapError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-6">
      <form onSubmit={onSubmit} className="card w-full max-w-sm space-y-4">
        <h1 className="text-xl font-semibold">Create your account</h1>
        <div>
          <div className="label">Name</div>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <div className="label">Email</div>
          <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <div className="label">Password</div>
          <input className="input" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <div className="text-rose-400 text-sm">{error}</div>}
        <button className="btn w-full" disabled={loading}>{loading ? "Creating…" : "Create account"}</button>
        <div className="text-sm text-gray-400 text-center">
          Have an account? <Link to="/login" className="text-accent">Sign in</Link>
        </div>
      </form>
    </div>
  );
}
