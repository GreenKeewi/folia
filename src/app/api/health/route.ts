export const dynamic = "force-dynamic";

/**
 * Liveness probe for container platforms (devpush, Fly, Docker healthcheck).
 * Deliberately unauthenticated and dependency-free: answers 200 with a JSON
 * body as long as the Next.js server process is up.
 */
export async function GET() {
  return Response.json(
    { status: "ok", service: "folia-web", timestamp: new Date().toISOString() },
    { headers: { "cache-control": "no-store" } },
  );
}
