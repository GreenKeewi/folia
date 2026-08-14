import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { SIGN_IN_PATH } from "@/lib/auth/routes";

// Branches on the session, so it must never be prerendered — without Supabase
// env vars at build time the lookup would bake in an unauthenticated result.
export const dynamic = "force-dynamic";

export default async function RecordPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect(SIGN_IN_PATH);
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 py-16 text-center">
      <h1 className="font-serif text-3xl text-stone-900">
        Record screen coming soon
      </h1>
      <p className="mt-3 text-sm text-stone-600">Signed in as {user.email}</p>

      <form action="/auth/signout" method="post" className="mt-8">
        <button
          type="submit"
          className="h-11 rounded-xl border border-stone-300/80 bg-white/80 px-5 text-sm font-medium text-stone-700 transition hover:border-sage-500 hover:text-sage-800"
        >
          Sign out
        </button>
      </form>
    </main>
  );
}
