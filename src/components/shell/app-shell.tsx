// src/components/shell/app-shell.tsx
"use client";

import { useState } from "react";
import { Sidebar } from "./sidebar";

export interface AppShellProps {
  userEmail: string;
  children: React.ReactNode;
}

export function AppShell({ userEmail, children }: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);

  return (
    <div className="folia-grain-bg min-h-dvh w-full">
      <div className="mx-auto flex min-h-dvh w-full max-w-[1400px] gap-4 p-4">
        <Sidebar
          tags={[]}
          selectedTagIds={selectedTagIds}
          onToggleTag={(id) =>
            setSelectedTagIds((prev) =>
              prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id],
            )
          }
          search={search}
          onSearchChange={setSearch}
          userEmail={userEmail}
          collapsed={collapsed}
          onToggleCollapsed={() => setCollapsed((v) => !v)}
        />
        <main className="min-w-0 flex-1 rounded-[var(--radius-shell)] border border-border-default bg-canvas-raised/60 p-6 shadow-sm">
          {children}
        </main>
      </div>
    </div>
  );
}
