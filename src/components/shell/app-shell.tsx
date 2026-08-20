// src/components/shell/app-shell.tsx
"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "./sidebar";
import { useMediaQuery } from "@/components/record/use-media-query";

export interface AppShellProps {
  userEmail: string;
  children: React.ReactNode;
}

export function AppShell({ userEmail, children }: AppShellProps) {
  const isMobile = useMediaQuery("(max-width: 639px)");
  const [collapsed, setCollapsed] = useState(false);
  const [userToggled, setUserToggled] = useState(false);

  useEffect(() => {
    if (isMobile && !userToggled) {
      setCollapsed(true);
    }
  }, [isMobile, userToggled]);

  return (
    <div className="folia-grain-bg h-dvh w-full overflow-hidden">
      <div className="mx-auto flex h-full w-full max-w-[1400px] gap-4 p-4">
        <Sidebar
          userEmail={userEmail}
          collapsed={collapsed}
          onToggleCollapsed={() => {
            setUserToggled(true);
            setCollapsed((v) => !v);
          }}
        />
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto rounded-[var(--radius-shell)] border border-border-default bg-canvas-raised/60 p-6 shadow-sm">
          {children}
        </main>
      </div>
    </div>
  );
}
