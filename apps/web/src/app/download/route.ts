import { NextResponse } from "next/server";
import { AGENT_ASSETS, assetUrl, type AgentFlavor } from "@/lib/agentRelease";

export const dynamic = "force-dynamic";

/** GET /download[?flavor=portable|checksums] → the newest agent build on GitHub Releases. */
export function GET(req: Request) {
  const requested = new URL(req.url).searchParams.get("flavor");
  const flavor: AgentFlavor =
    requested && requested in AGENT_ASSETS ? (requested as AgentFlavor) : "installer";
  return NextResponse.redirect(assetUrl(flavor), 302);
}
