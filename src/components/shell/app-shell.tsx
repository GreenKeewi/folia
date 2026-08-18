// src/components/shell/app-shell.tsx
"use client";

import { useState } from "react";
import { Sidebar } from "./sidebar";

export interface AppShellProps {
  userEmail: string;
  tags: { id: string; label: string }[];
  children: React.ReactNode;
}

export function AppShell({ userEmail, tags, children }: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);

  return (
    <div className="folia-grain-bg h-dvh w-full overflow-hidden">
      <div className="mx-auto flex h-full w-full max-w-[1400px] gap-4 p-4">
        <Sidebar
          tags={tags}
          selectedTagIds={selectedTagIds}
          onToggleTag={(id) =>
            setSelectedTagIds((prev) =>
              prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id],
            )
          }
          userEmail={userEmail}
          collapsed={collapsed}
          onToggleCollapsed={() => setCollapsed((v) => !v)}
        />
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto rounded-[var(--radius-shell)] border border-border-default bg-canvas-raised/60 p-6 shadow-sm">
          {children}
        </main>
      </div>
    </div>
  );
}
