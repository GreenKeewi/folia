import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, createServerSupabaseClient } from "@/lib/supabase/server";
import { SIGN_IN_PATH } from "@/lib/auth/routes";
import { AppHeader } from "@/components/app-header";
import { getUserSettings } from "@/lib/settings/queries";
import { SettingsFormSection } from "@/components/settings/settings-form-section";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect(SIGN_IN_PATH);
  }

  const supabase = await createServerSupabaseClient();
  const settings = await getUserSettings(supabase, user.id);

  return (
    <main className="mx-auto w-full max-w-2xl px-6 pb-24 pt-6 sm:pt-10">
      <AppHeader />

      <div className="mt-8">
        <h1 className="font-serif text-2xl text-stone-900">Settings</h1>
        <p className="mt-2 text-sm text-stone-500">Signed in as {user.email}</p>

        <div className="mt-8">
          <SettingsFormSection
            initialRetentionDays={settings.archiveRetentionDays}
            initialSummaryMode={settings.defaultSummaryMode}
          />
        </div>

        <div className="mt-10 border-t border-border-default pt-6">
          <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400">
            Developer
          </h2>
          <Link
            href="/format-blocks"
            className="mt-2 inline-block text-sm text-stone-500 underline decoration-stone-300 underline-offset-2 transition-colors duration-150 ease-out hover:text-sage-700"
          >
            View block formatting vocabulary
          </Link>
        </div>
      </div>
    </main>
  );
}
