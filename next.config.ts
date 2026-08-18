import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Container-friendly server bundle for the folia image (see Dockerfile).
  // `next dev` keeps full local dev behavior; `next build` emits
  // .next/standalone with a self-contained server.js.
  output: "standalone",
};

export default nextConfig;
