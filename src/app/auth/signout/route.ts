import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { SIGN_IN_PATH } from "@/lib/auth/routes";

export async function POST(request: Request) {
  const { origin } = new URL(request.url);

  try {
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut();
  } catch (error) {
    console.error("Sign-out failed", error);
  }

  return NextResponse.redirect(`${origin}${SIGN_IN_PATH}`, { status: 303 });
}
