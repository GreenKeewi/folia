import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Container-friendly server bundle for the folia image (see Dockerfile).
  // `next dev` keeps full local dev behavior; `next build` emits
  // .next/standalone with a self-contained server.js.
  output: "standalone",
  experimental: {
    // proxy.ts (our renamed middleware) runs on /api/notes/upload and, by
    // default, only forwards the first 10MB of the request body — silently
    // truncating larger audio uploads before the route handler ever sees
    // them. Match this to MAX_UPLOAD_BYTES in src/lib/audio/upload-file.ts
    // (itself capped at 50MB by this project's Supabase Storage tier) plus
    // headroom for the multipart envelope.
    proxyClientMaxBodySize: "55mb",
  },
};

export default nextConfig;
