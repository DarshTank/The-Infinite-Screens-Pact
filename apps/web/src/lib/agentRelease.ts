/** Where the agent-release workflow publishes. GitHub resolves /latest/ itself. */
export const AGENT_REPO =
  process.env.NEXT_PUBLIC_AGENT_REPO || "DarshTank/The-Infinite-Screens-Pact";
export const AGENT_ASSETS = {
  installer: "ScreensPactSetup.exe",
  portable: "ScreensPactAgent.exe",
  checksums: "SHA256SUMS.txt",
} as const;
export type AgentFlavor = keyof typeof AGENT_ASSETS;
export const releasesUrl = `https://github.com/${AGENT_REPO}/releases/latest`;
export const assetUrl = (f: AgentFlavor) => `${releasesUrl}/download/${AGENT_ASSETS[f]}`;
