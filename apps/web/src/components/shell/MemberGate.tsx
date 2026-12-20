"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { WarmUp } from "@/components/cinema/ProjectorGlow";
import { useSession } from "@/lib/session";

/** Renders children only for a signed-in member of the pact; everyone else is sent away. */
export function MemberGate({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (status === "signed-out" || status === "misconfigured") router.replace("/");
    if (status === "private") router.replace("/private");
  }, [status, router]);
  if (status !== "member") return <WarmUp />;
  return <>{children}</>;
}
