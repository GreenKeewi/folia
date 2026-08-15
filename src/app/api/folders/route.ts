import { createServerSupabaseClient, getCurrentUser } from "@/lib/supabase/server";
import { createFolder } from "@/lib/notes/queries";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Please sign in." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const { name } = (body ?? {}) as Record<string, unknown>;
  if (typeof name !== "string" || !name.trim()) {
    return Response.json({ error: "Give the folder a name." }, { status: 400 });
  }

  try {
    const supabase = await createServerSupabaseClient();
    const folder = await createFolder(supabase, { userId: user.id, name: name.trim() });
    return Response.json({ folder });
  } catch (error) {
    console.error("Folder creation failed", error);
    return Response.json(
      { error: "We couldn't create that folder. Please try again." },
      { status: 500 },
    );
  }
}
