import { timingSafeEqual } from "crypto";
import { createServiceRoleClient } from "@/lib/supabase/server";

/**
 * Hard-deletes every archived note whose retention window has elapsed
 * (`scheduled_delete_at < now()`). Triggered daily by Vercel Cron (see
 * vercel.json); no user session exists in a cron run, so this is the one
 * notes consumer that legitimately uses the service-role client.
 *
 * Auth mirrors the waitlist-invite webhook's shape (constant-time secret
 * comparison) but reads the standard Authorization: Bearer header that
 * Vercel Cron attaches automatically when CRON_SECRET is set — with no
 * secret configured the route refuses every request rather than running
 * open. GET and POST behave identically: Vercel Cron invokes endpoints
 * with GET, POST keeps the endpoint curlable for manual sweeps.
 *
 * The delete deliberately requires `archived_at` to be set as defense in
 * depth: a restored note should never carry a deadline (unarchiveNote
 * clears it), but if one ever does — through old data or a future bug —
 * the sweep still must not hard-delete an active note.
 */

function verifySecret(header: string | null): boolean {
  const expected = process.env.CRON_SECRET;
  const provided = header?.replace(/^Bearer\s+/i, "");
  if (!expected || !provided) return false;

  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;

  return timingSafeEqual(a, b);
}

async function sweep(request: Request) {
  if (!verifySecret(request.headers.get("authorization"))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let supabase;
  try {
    supabase = createServiceRoleClient();
  } catch (error) {
    console.error("Could not create the service-role client", error);
    return Response.json({ error: "Sweep failed." }, { status: 500 });
  }

  const nowIso = new Date().toISOString();

  const { error, count } = await supabase
    .from("notes")
    .delete({ count: "exact" })
    .lt("scheduled_delete_at", nowIso)
    .not("scheduled_delete_at", "is", null)
    .not("archived_at", "is", null);

  if (error) {
    console.error("Archive sweep failed", error);
    return Response.json({ error: "Sweep failed." }, { status: 500 });
  }

  return Response.json({ deleted: count ?? 0 });
}

export async function GET(request: Request) {
  return sweep(request);
}

export async function POST(request: Request) {
  return sweep(request);
}
