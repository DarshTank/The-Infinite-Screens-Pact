"use client";

const KEY = "pact.deviceId";

/** A stable random id for this browser / installed PWA. */
export function deviceId(): string {
  if (typeof window === "undefined") return "";
  let id = localStorage.getItem(KEY);
  if (!id || !/^[a-z0-9-]{8,64}$/.test(id)) {
    id = `c-${crypto.randomUUID().slice(0, 18)}`;
    localStorage.setItem(KEY, id);
  }
  return id;
}

export function platformLabel(): string {
  if (typeof navigator === "undefined") return "web";
  const ua = navigator.userAgent;
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches;
  const os = /Android/i.test(ua)
    ? "android"
    : /iPhone|iPad/i.test(ua)
      ? "ios"
      : /Windows/i.test(ua)
        ? "windows"
        : /Mac/i.test(ua)
          ? "mac"
          : /Linux/i.test(ua)
            ? "linux"
            : "web";
  return `${os}${standalone ? "-pwa" : ""}`;
}

/** Short haptic confirmation on Android. */
export function buzz(ms = 18) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* unsupported */
  }
}
