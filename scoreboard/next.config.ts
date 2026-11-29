import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Everything is served by our own server (offline-capable, FR-027).
  images: { remotePatterns: [], unoptimized: true },
};

export default nextConfig;
