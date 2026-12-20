"use client";

import { useEffect } from "react";

const KEY = "pact.wakeLock";
export const wakeLockWanted = () =>
  typeof window !== "undefined" && localStorage.getItem(KEY) === "on";
export const setWakeLockWanted = (on: boolean) => localStorage.setItem(KEY, on ? "on" : "off");
export const wakeLockSupported = () => typeof navigator !== "undefined" && "wakeLock" in navigator;

/** Keep the screen awake while mounted, if the user turned it on in Settings. */
export function useWakeLock() {
  useEffect(() => {
    if (!wakeLockWanted() || !wakeLockSupported()) return;
    let sentinel: WakeLockSentinel | null = null;
    const acquire = async () => {
      try {
        sentinel = await navigator.wakeLock.request("screen");
      } catch {
        /* denied or hidden */
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release().catch(() => undefined);
    };
  }, []);
}
