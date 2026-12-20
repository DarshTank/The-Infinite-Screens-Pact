"use client";

import { DEFAULT_SETTINGS, type PactRoom, type Settings } from "@pact/protocol";
import { onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { guestPerson, personForEmail, type Person } from "@/config/pact";
import { deviceId, platformLabel } from "./device";
import { firebase, googleProvider, missingFirebaseConfig } from "./firebase";
import { lookupGuest } from "./guests";
import {
  ensureMember,
  listenConnected,
  listenRoom,
  listenServerOffset,
  registerControllerPresence,
} from "./room";

export type SessionStatus = "loading" | "signed-out" | "private" | "member" | "misconfigured";

interface SessionValue {
  status: SessionStatus;
  user: User | null;
  me: Person | null;
  room: PactRoom;
  /** Everyone in the room keyed by uid: the two members by email hash, anyone else as a guest. */
  peopleByUid: Record<string, Person>;
  settings: Settings;
  /** Firebase server time estimate: Date.now() + .info/serverTimeOffset. */
  serverNow: () => number;
  connected: boolean;
  online: boolean;
  deviceId: string;
  error: string | null;
  signIn: () => Promise<void>;
  signOutNow: () => Promise<void>;
  /** Called by /private once it has shown its message. */
  acknowledgePrivate: () => void;
}

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>(() =>
    missingFirebaseConfig().length ? "misconfigured" : "loading",
  );
  const [user, setUser] = useState<User | null>(null);
  const [me, setMe] = useState<Person | null>(null);
  const [room, setRoom] = useState<PactRoom>({});
  const [connected, setConnected] = useState(false);
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
  const [error, setError] = useState<string | null>(null);
  const offsetRef = useRef(0);
  const [devId] = useState(() => deviceId());
  const [peopleByUid, setPeopleByUid] = useState<Record<string, Person>>({});

  const members = room.members;
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        Object.entries(members ?? {}).map(
          // The rules only let members and listed guests register, so anyone
          // who is not one of the two is a guest, under the name they joined with.
          async ([uid, m]) =>
            [uid, (await personForEmail(m.email)) ?? guestPerson(m.name)] as const,
        ),
      );
      if (cancelled) return;
      const map: Record<string, Person> = {};
      for (const [uid, p] of entries) if (p) map[uid] = p;
      setPeopleByUid(map);
    })();
    return () => {
      cancelled = true;
    };
  }, [members]);

  // Auth state → who is this?
  useEffect(() => {
    if (status === "misconfigured") return;
    const { auth } = firebase();
    return onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (!u) {
        setMe(null);
        setStatus((s) => (s === "private" ? "private" : "signed-out"));
        return;
      }
      const person = u.emailVerified
        ? ((await personForEmail(u.email)) ?? (await lookupGuest(firebase().db, u.email)))
        : null;
      if (!person) {
        // Not one of the pact: never show room data; sign it out.
        setMe(null);
        setStatus("private");
        await signOut(auth);
        return;
      }
      setMe(person);
      setStatus("member");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Member: profile, presence, live room, clock.
  useEffect(() => {
    if (status !== "member" || !user || !me || !devId) return;
    const { db } = firebase();
    ensureMember(db, user, me.letterboxd.url, me.guest ? me.name : undefined).catch((e: Error) =>
      setError(e.message),
    );
    const stops = [
      registerControllerPresence(db, user.uid, devId, platformLabel()),
      listenRoom(
        db,
        (r) => {
          setRoom(r);
          setError(null);
        },
        (e) => setError(e.message),
      ),
      listenServerOffset(db, (o) => (offsetRef.current = o)),
      listenConnected(db, setConnected),
    ];
    return () => stops.forEach((s) => s());
  }, [status, user, me, devId]);

  const signIn = useCallback(async () => {
    setError(null);
    try {
      await signInWithPopup(firebase().auth, googleProvider());
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") {
        setError(e instanceof Error ? e.message : String(e));
      }
    }
  }, []);

  const signOutNow = useCallback(async () => {
    await signOut(firebase().auth);
    setRoom({});
  }, []);

  const acknowledgePrivate = useCallback(() => {
    setStatus((s) => (s === "private" ? "signed-out" : s));
  }, []);

  const serverNow = useCallback(() => Date.now() + offsetRef.current, []);

  const value = useMemo<SessionValue>(
    () => ({
      status,
      user,
      me,
      room,
      peopleByUid,
      settings: room.settings ?? DEFAULT_SETTINGS,
      serverNow,
      connected,
      online,
      deviceId: devId,
      error,
      signIn,
      signOutNow,
      acknowledgePrivate,
    }),
    [
      status,
      user,
      me,
      room,
      peopleByUid,
      serverNow,
      connected,
      online,
      devId,
      error,
      signIn,
      signOutNow,
      acknowledgePrivate,
    ],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const v = useContext(SessionContext);
  if (!v) throw new Error("useSession outside SessionProvider");
  return v;
}
