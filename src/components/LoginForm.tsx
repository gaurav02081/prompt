"use client";

import { useState } from "react";

export default function LoginForm({ demoEmail, demoPassword }: { demoEmail: string; demoPassword: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
    if (res.ok) window.location.reload();
    else {
      setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Sign in failed.");
      setBusy(false);
    }
  }

  return (
    <main id="main" className="mx-auto flex min-h-screen max-w-5xl flex-col items-center justify-center gap-10 px-6 py-12 md:flex-row">
      <section className="max-w-md">
        <p className="text-sm font-semibold uppercase tracking-widest text-amber-300">YearWise</p>
        <h1 className="mt-2 text-4xl font-bold leading-tight">Your year, reflected honestly.</h1>
        <p className="mt-4 text-slate-300">
          Bring journal notes, calendar exports and CSVs. Gemini finds patterns, turning points and blind spots, ties every insight to evidence, admits when evidence is thin, then turns it into a realistic plan and a privacy-safe story you can share.
        </p>
      </section>
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl" aria-describedby="demo-creds">
        <h2 className="text-xl font-semibold">Sign in</h2>
        <label htmlFor="email" className="mt-4 block text-sm font-medium">Email</label>
        <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2" />
        <label htmlFor="password" className="mt-3 block text-sm font-medium">Password</label>
        <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2" />
        {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
        <button type="submit" disabled={busy} className="mt-5 w-full rounded-lg bg-amber-300 px-4 py-2 font-semibold text-slate-950 hover:bg-amber-200 disabled:opacity-60">
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <div id="demo-creds" className="mt-4 rounded-lg bg-slate-800/60 p-3 text-sm text-slate-300">
          <p className="font-medium text-slate-100">Demo account</p>
          <p>Email: <code>{demoEmail}</code></p>
          <p>Password: <code>{demoPassword}</code></p>
          <button type="button" onClick={() => { setEmail(demoEmail); setPassword(demoPassword); }} className="mt-2 text-amber-300 underline">
            Fill demo credentials
          </button>
        </div>
      </form>
    </main>
  );
}
