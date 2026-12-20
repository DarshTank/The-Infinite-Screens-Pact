import type { NextConfig } from "next";

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@pact/protocol"],
  /**
   * Serve Firebase's auth handler from our own domain so sign-in works in
   * Chrome and the installed PWA despite third-party storage blocking. On
   * Vercel, set NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN to the app's own domain.
   */
  async rewrites() {
    if (!projectId) return [];
    return [
      {
        source: "/__/auth/:path*",
        destination: `https://${projectId}.firebaseapp.com/__/auth/:path*`,
      },
    ];
  },
};

export default nextConfig;
