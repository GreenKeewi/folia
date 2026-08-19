// src/app/(app)/layout.tsx
import { getCurrentUser } from "@/lib/supabase/server";
import { AppShell } from "@/components/shell/app-shell";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  return <AppShell userEmail={user?.email ?? ""}>{children}</AppShell>;
}
