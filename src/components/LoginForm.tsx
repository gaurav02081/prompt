"use client";

import { useState } from "react";
import { useClock } from "./useClock";

export default function LoginForm({ demoEmail, demoPassword }: { demoEmail: string; demoPassword: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const now = useClock();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (res.ok) window.location.reload();
    else {
      setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Sign in failed.");
      setBusy(false);
    }
  }

  const time = now ? now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M/i, "") : "";
  const date = now ? now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }) : "";

  return (
    <main id="main" className="flex min-h-screen flex-col items-center justify-between px-6 py-10 text-center">
      <section aria-label="Clock" className="mt-6 select-none drop-shadow-[0_2px_20px_rgba(0,0,0,0.35)]">
        <p className="text-xl font-medium text-white/85" suppressHydrationWarning>
          {date || " "}
        </p>
        <p className="text-[6.5rem] font-semibold leading-none tracking-tight text-white/95 md:text-[8.5rem]" suppressHydrationWarning>
          {time || " "}
        </p>
        <h1 className="mt-6 text-lg font-medium text-white/90">
          <span className="font-bold">YearWise</span> · your year, reflected honestly
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-white/70">
          Gemini turns your notes, calendar and CSVs into evidence-backed insights, a realistic plan and a privacy-safe story.
        </p>
      </section>

      <form onSubmit={submit} className="window-in mb-4 flex w-full max-w-xs flex-col items-center" aria-describedby="demo-creds">
        <div
          aria-hidden="true"
          className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-white/40 to-white/10 text-4xl shadow-2xl ring-1 ring-white/30 backdrop-blur-xl"
        >
          🪞
        </div>
        <p className="mt-3 text-lg font-semibold">Demo User</p>

        <label htmlFor="email" className="sr-only">
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          className="glass mt-4 w-full rounded-full px-4 py-2 text-center text-sm text-white placeholder:text-white/60"
        />
        <label htmlFor="password" className="sr-only">
          Password
        </label>
        <div className="relative mt-2 w-full">
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter Password"
            className="glass w-full rounded-full px-4 py-2 pr-10 text-center text-sm text-white placeholder:text-white/60"
          />
          <button
            type="submit"
            disabled={busy}
            aria-label="Sign in"
            className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/25 text-white hover:bg-white/40 disabled:opacity-50"
          >
            {busy ? "…" : "→"}
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-3 rounded-full bg-black/40 px-3 py-1 text-sm text-rose-200">
            {error}
          </p>
        )}

        <div id="demo-creds" className="glass mt-5 w-full rounded-2xl p-3 text-xs text-white/80">
          <p className="font-semibold text-white">Demo account</p>
          <p className="mt-1">
            <code>{demoEmail}</code> · <code>{demoPassword}</code>
          </p>
          <button
            type="button"
            onClick={() => {
              setEmail(demoEmail);
              setPassword(demoPassword);
            }}
            className="mt-2 rounded-full bg-white/20 px-3 py-1 font-medium text-white hover:bg-white/30"
          >
            Fill demo credentials
          </button>
        </div>
      </form>
    </main>
  );
}
