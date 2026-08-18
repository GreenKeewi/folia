// src/app/(app)/layout.tsx
import { createServerSupabaseClient, getCurrentUser } from "@/lib/supabase/server";
import { listTagLabels } from "@/lib/notes/queries";
import { AppShell } from "@/components/shell/app-shell";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  const supabase = await createServerSupabaseClient();
  const labels = await listTagLabels(supabase);
  const tags = labels.map((label) => ({ id: label, label }));

  return (
    <AppShell userEmail={user?.email ?? ""} tags={tags}>
      {children}
    </AppShell>
  );
}
