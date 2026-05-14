"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { getSupabase } from "@/lib/supabase";
import type { Participant } from "@/lib/types";
import Wheel from "@/components/Wheel";

const SPIN_DURATION_MS = 5200;
const SPIN_TURNS = 5;

export default function HomePage() {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<Participant | null>(null);
  const [joinUrl, setJoinUrl] = useState("");
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const rafRef = useRef<number | null>(null);

  const fetchAll = useCallback(async () => {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from("participants")
      .select("*")
      .order("created_at", { ascending: true });
    if (error) {
      console.error(error);
      return;
    }
    setParticipants((data ?? []) as Participant[]);
  }, []);

  useEffect(() => {
    const supabase = getSupabase();
    fetchAll();
    const channel = supabase
      .channel("participants-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "participants" },
        () => fetchAll()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchAll]);

  useEffect(() => {
    const base =
      process.env.NEXT_PUBLIC_APP_URL ||
      (typeof window !== "undefined" ? window.location.origin : "");
    setJoinUrl(`${base.replace(/\/$/, "")}/join`);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const active = participants.filter((p) => !p.eliminated);
  const eliminated = participants
    .filter((p) => p.eliminated)
    .sort((a, b) => (b.eliminated_at ?? "").localeCompare(a.eliminated_at ?? ""));

  async function spin() {
    if (spinning || active.length === 0) return;
    setSpinning(true);
    setWinner(null);

    const winnerIdx = Math.floor(Math.random() * active.length);
    const winnerParticipant = active[winnerIdx];
    const slice = (Math.PI * 2) / active.length;
    const start = rotation;
    const TAU = Math.PI * 2;

    const currentMod = ((start % TAU) + TAU) % TAU;
    const baseTarget =
      (((-Math.PI / 2 - (winnerIdx + 0.5) * slice) % TAU) + TAU) % TAU;
    let delta = baseTarget - currentMod;
    if (delta < 0) delta += TAU;
    const totalDelta = SPIN_TURNS * TAU + delta;
    const finalRot = start + totalDelta;

    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / SPIN_DURATION_MS);
      const eased = 1 - Math.pow(1 - p, 3);
      setRotation(start + totalDelta * eased);
      if (p < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setRotation(finalRot);
        setWinner(winnerParticipant);
        setSpinning(false);
        getSupabase()
          .from("participants")
          .update({
            eliminated: true,
            eliminated_at: new Date().toISOString(),
          })
          .eq("id", winnerParticipant.id)
          .then(({ error }) => {
            if (error) console.error("eliminate failed", error);
          });
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }

  async function addName(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || adding || spinning) return;
    setAdding(true);
    const { error } = await getSupabase()
      .from("participants")
      .insert({ name: trimmed });
    setAdding(false);
    if (error) {
      console.error(error);
      return;
    }
    setNewName("");
  }

  async function removeOne(id: string) {
    if (spinning) return;
    const { error } = await getSupabase().from("participants").delete().eq("id", id);
    if (error) console.error(error);
  }

  async function resetWheel() {
    if (spinning) return;
    const ok = window.confirm(
      "Reset the wheel? This deletes ALL names (active and eliminated)."
    );
    if (!ok) return;
    const { error } = await getSupabase()
      .from("participants")
      .delete()
      .not("id", "is", null);
    if (error) console.error(error);
    setWinner(null);
    setRotation(0);
  }

  async function restoreEliminations() {
    if (spinning) return;
    const ok = window.confirm(
      "Bring all eliminated names back onto the wheel? (Keeps the list, just un-eliminates them.)"
    );
    if (!ok) return;
    const ids = eliminated.map((p) => p.id);
    if (ids.length === 0) return;
    const { error } = await getSupabase()
      .from("participants")
      .update({ eliminated: false, eliminated_at: null })
      .in("id", ids);
    if (error) console.error(error);
    setWinner(null);
  }

  return (
    <main className="min-h-screen p-4 sm:p-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="text-3xl font-bold tracking-tight">Spin the Wheel</h1>
          <p className="text-slate-400 text-sm">
            {active.length} active · {eliminated.length} eliminated
          </p>
        </header>

        <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
          <section className="flex flex-col items-center gap-6">
            <div className="relative">
              <Wheel names={active.map((p) => p.name)} rotation={rotation} size={520} />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={spin}
                disabled={spinning || active.length === 0}
                className="rounded-full bg-emerald-500 px-8 py-3 text-lg font-bold text-slate-900 shadow-lg transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {spinning ? "Spinning…" : "SPIN"}
              </button>
              <button
                onClick={restoreEliminations}
                disabled={spinning || eliminated.length === 0}
                className="rounded-full border border-slate-600 px-4 py-3 text-sm text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Restore eliminated
              </button>
              <button
                onClick={resetWheel}
                disabled={spinning || participants.length === 0}
                className="rounded-full border border-red-700 px-4 py-3 text-sm text-red-300 transition hover:bg-red-950 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Reset wheel
              </button>
            </div>

            {winner && (
              <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-8 py-4 text-center">
                <div className="text-xs uppercase tracking-widest text-emerald-300">
                  Winner
                </div>
                <div className="text-3xl font-bold text-emerald-100">{winner.name}</div>
              </div>
            )}
          </section>

          <aside className="space-y-6">
            <div className="rounded-2xl bg-slate-800/60 p-4">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
                Scan to join
              </h2>
              <div className="flex flex-col items-center gap-3">
                <div className="rounded-xl bg-white p-3">
                  {joinUrl ? (
                    <QRCodeSVG value={joinUrl} size={180} />
                  ) : (
                    <div className="h-[180px] w-[180px]" />
                  )}
                </div>
                {joinUrl && (
                  <a
                    href={joinUrl}
                    className="break-all text-center text-xs text-slate-400 underline-offset-2 hover:underline"
                  >
                    {joinUrl}
                  </a>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-800/60 p-4">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
                Add a name
              </h2>
              <form onSubmit={addName} className="flex gap-2">
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  maxLength={40}
                  placeholder="Type a name…"
                  disabled={spinning}
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none ring-emerald-500/40 focus:ring-2 disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={adding || spinning || newName.trim().length === 0}
                  className="rounded-lg bg-emerald-500 px-3 py-2 text-sm font-semibold text-slate-900 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Add
                </button>
              </form>
            </div>

            <div className="rounded-2xl bg-slate-800/60 p-4">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
                On the wheel ({active.length})
              </h2>
              {active.length === 0 ? (
                <p className="text-sm text-slate-500">No one has joined yet.</p>
              ) : (
                <ul className="space-y-1">
                  {active.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between rounded-lg px-2 py-1 hover:bg-slate-700/40"
                    >
                      <span className="truncate">{p.name}</span>
                      <button
                        onClick={() => removeOne(p.id)}
                        disabled={spinning}
                        className="ml-2 text-xs text-slate-400 hover:text-red-300 disabled:opacity-30"
                        title="Remove"
                        aria-label={`Remove ${p.name}`}
                      >
                        ✕
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {eliminated.length > 0 && (
              <div className="rounded-2xl bg-slate-800/60 p-4">
                <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
                  Eliminated ({eliminated.length})
                </h2>
                <ol className="space-y-1 text-sm">
                  {eliminated.map((p, i) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between rounded-lg px-2 py-1 text-slate-400"
                    >
                      <span className="truncate">
                        <span className="mr-2 text-slate-500">{i + 1}.</span>
                        {p.name}
                      </span>
                      <button
                        onClick={() => removeOne(p.id)}
                        disabled={spinning}
                        className="ml-2 text-xs text-slate-500 hover:text-red-300 disabled:opacity-30"
                        title="Delete forever"
                        aria-label={`Delete ${p.name}`}
                      >
                        ✕
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
