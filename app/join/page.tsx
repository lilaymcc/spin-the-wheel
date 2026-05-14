"use client";

import { useState } from "react";
import { getSupabase } from "@/lib/supabase";

export default function JoinPage() {
  const [name, setName] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [joinedName, setJoinedName] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setStatus("submitting");
    setError(null);

    const { error: insertError } = await getSupabase()
      .from("participants")
      .insert({ name: trimmed });

    if (insertError) {
      setStatus("error");
      setError(insertError.message);
      return;
    }
    setJoinedName(trimmed);
    setName("");
    setStatus("success");
  }

  function addAnother() {
    setStatus("idle");
    setJoinedName(null);
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <h1 className="mb-2 text-center text-3xl font-bold">You're on the wheel</h1>
        <p className="mb-8 text-center text-slate-400">
          Type your name to join the spin.
        </p>

        {status === "success" && joinedName ? (
          <div className="space-y-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-6 text-center">
            <div className="text-xs uppercase tracking-widest text-emerald-300">
              You're in
            </div>
            <div className="text-2xl font-bold text-emerald-100">{joinedName}</div>
            <p className="text-sm text-slate-300">
              Your name is now on the wheel. Good luck!
            </p>
            <button
              onClick={addAnother}
              className="rounded-full border border-slate-500 px-4 py-2 text-sm text-slate-200 transition hover:bg-slate-800"
            >
              Add another name
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">
                Your name
              </span>
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={40}
                placeholder="e.g. Alex"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-lg outline-none ring-emerald-500/40 focus:ring-2"
              />
            </label>
            <button
              type="submit"
              disabled={status === "submitting" || name.trim().length === 0}
              className="w-full rounded-full bg-emerald-500 py-3 text-lg font-bold text-slate-900 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {status === "submitting" ? "Joining…" : "Join the wheel"}
            </button>
            {status === "error" && error && (
              <p className="text-center text-sm text-red-400">{error}</p>
            )}
          </form>
        )}
      </div>
    </main>
  );
}
