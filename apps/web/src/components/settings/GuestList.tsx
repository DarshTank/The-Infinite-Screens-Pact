"use client";

import { Trash2, UserPlus } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { personForEmail } from "@/config/pact";
import { firebase } from "@/lib/firebase";
import { addGuest, guestProblem, listenGuests, removeGuest, type Guest } from "@/lib/guests";
import { useSession } from "@/lib/session";

/**
 * The owner's guest list. Only the owner sees this section, and the security
 * rules let only the owner read or change /allow, so hiding it is not the guard.
 */
export function GuestList() {
  const { room } = useSession();
  const [guests, setGuests] = useState<Guest[] | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);

  useEffect(
    () =>
      listenGuests(firebase().db, setGuests, (e) =>
        setError(`Could not load the guest list: ${e.message}`),
      ),
    [],
  );

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(null), 4000);
    return () => clearTimeout(t);
  }, [armed]);

  const joined = new Set(Object.values(room.members ?? {}).map((m) => m.email?.toLowerCase()));
  const count = guests?.length ?? 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const taken = (guests ?? []).map((g) => g.email);
    const problem =
      guestProblem(email, name, taken) ??
      ((await personForEmail(email.trim())) ? "That account is already in the pact." : null);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    try {
      await addGuest(firebase().db, email, name);
      setEmail("");
      setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (g: Guest) => {
    if (armed !== g.key) {
      setArmed(g.key);
      return;
    }
    setArmed(null);
    setError(null);
    try {
      await removeGuest(firebase().db, g, room.members);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <section className="mb-10" aria-labelledby="guest-list-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="guest-list-title" className="label text-sm text-tungsten">
          Guest list
        </h2>
        <p className="label text-[11px] text-celluloid-dim" aria-live="polite">
          {guests === null ? (
            "Loading…"
          ) : (
            <>
              <span className="timecode text-base text-celluloid">{count}</span>{" "}
              {count === 1 ? "guest" : "guests"} allowed
            </>
          )}
        </p>
      </div>
      <p className="mt-1 text-sm text-celluloid-dim">
        Only you see this. A guest can sign in with Google and take a seat when Darsh&apos;s or
        Hitarth&apos;s is empty. Removing someone locks them out at once.
      </p>

      <ul className="mt-4 flex flex-col divide-y divide-[var(--rule)] border-y border-rule">
        {guests?.length === 0 ? (
          <li className="py-4 text-sm text-celluloid-dim">No guests yet.</li>
        ) : null}
        {guests?.map((g) => {
          const isArmed = armed === g.key;
          return (
            <li key={g.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2">
                  {g.name}
                  <span
                    className={`label rounded-full px-2 py-0.5 text-[10px] ${
                      joined.has(g.email)
                        ? "bg-grade-sync/15 text-grade-sync"
                        : "bg-celluloid-dim/10 text-celluloid-dim"
                    }`}
                  >
                    {joined.has(g.email) ? "Joined" : "Not signed in yet"}
                  </span>
                </p>
                <p className="truncate font-mono text-xs text-celluloid-dim">{g.email}</p>
              </div>
              <button
                type="button"
                onClick={() => remove(g)}
                onBlur={() => setArmed((a) => (a === g.key ? null : a))}
                aria-label={isArmed ? `Tap again to remove ${g.name}` : `Remove ${g.name}`}
                className={
                  isArmed
                    ? "label flex min-h-11 items-center gap-2 rounded-full border border-grade-break/60 px-4 text-[11px] text-grade-break"
                    : "grid size-11 place-items-center rounded-full text-celluloid-dim hover:text-grade-break"
                }
              >
                <Trash2 size={isArmed ? 14 : 18} aria-hidden />
                {isArmed ? <span>Remove?</span> : null}
              </button>
            </li>
          );
        })}
      </ul>

      <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-3" noValidate>
        <label className="flex min-w-[14rem] flex-[2] flex-col gap-1 text-xs text-celluloid-dim">
          Google account
          <input
            type="email"
            inputMode="email"
            autoComplete="off"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@gmail.com"
            className="min-h-12 rounded-lg border border-rule bg-transparent px-3 font-mono text-sm text-celluloid placeholder:text-celluloid-dim/50 focus:border-tungsten focus:outline-none"
          />
        </label>
        <label className="flex min-w-[10rem] flex-1 flex-col gap-1 text-xs text-celluloid-dim">
          Name in the booth
          <input
            type="text"
            required
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Their name"
            className="min-h-12 rounded-lg border border-rule bg-transparent px-3 text-sm text-celluloid placeholder:text-celluloid-dim/50 focus:border-tungsten focus:outline-none"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="label flex min-h-12 items-center gap-2 rounded-full bg-tungsten px-5 text-xs text-ink disabled:opacity-60"
        >
          <UserPlus size={16} aria-hidden /> {busy ? "Adding…" : "Add guest"}
        </button>
      </form>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-grade-break">
          {error}
        </p>
      ) : null}
    </section>
  );
}
