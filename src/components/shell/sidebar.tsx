"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mic01Icon, Settings01Icon, SidebarLeftIcon } from "hugeicons-react";
import { IconArchive, IconUpload } from "@/components/icons";
import { Logo } from "@/components/logo";
import { PrimaryButton } from "./primary-button";
import { UploadAudioButton } from "@/components/notes/upload-audio-button";
import { requestCreateDraftNote } from "@/lib/notes/client";

export interface SidebarProps {
  userEmail: string;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

export function Sidebar({
  userEmail,
  collapsed,
  onToggleCollapsed,
}: SidebarProps) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);

  const handleNewNote = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const { noteId } = await requestCreateDraftNote();
      router.push(`/notes/${noteId}?record=1`);
    } catch {
      setCreating(false);
    }
  };

  return (
    <aside
      className={`flex h-full flex-col justify-between rounded-[var(--radius-shell)] border border-border-default bg-canvas-raised/90 p-4 shadow-sm transition-[width] duration-200 ease-out ${
        collapsed ? "w-[72px]" : "w-64"
      }`}
    >
      <div className="flex flex-col gap-5">
        <div className={`flex ${collapsed ? "justify-center" : "px-1"}`}>
          <Logo href="/notes" iconOnly={collapsed} />
        </div>

        <PrimaryButton
          type="button"
          aria-label="New note"
          iconOnly={collapsed}
          disabled={creating}
          onClick={handleNewNote}
          className={collapsed ? "mx-auto" : "w-full"}
        >
          <Mic01Icon size={16} />
          {!collapsed && "New note"}
        </PrimaryButton>

        <UploadAudioButton>
          {({ uploading, onClick }) => (
            <button
              type="button"
              aria-label="Upload audio"
              disabled={uploading}
              onClick={onClick}
              className={`inline-flex items-center justify-center gap-2 rounded-full border border-border-default text-sm font-medium text-stone-600 transition-colors duration-200 ease-out hover:border-sage-300 hover:bg-sage-50 hover:text-sage-800 disabled:cursor-not-allowed disabled:opacity-60 ${
                collapsed ? "mx-auto h-10 w-10 shrink-0 p-0" : "w-full px-5 py-2.5"
              }`}
            >
              <IconUpload className="size-4" />
              {!collapsed && (uploading ? "Uploading…" : "Upload audio")}
            </button>
          )}
        </UploadAudioButton>
      </div>

      <div className="flex flex-col gap-1 border-t border-border-default pt-3">
        <button
          type="button"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={onToggleCollapsed}
          className={`grid h-8 items-center rounded-lg text-stone-400 transition-colors duration-200 ease-out hover:bg-sage-50 hover:text-sage-700 ${
            collapsed ? "w-8 place-items-center justify-self-center" : "grid-cols-[1rem_1fr] gap-2 px-2"
          }`}
        >
          <SidebarLeftIcon size={16} />
          {!collapsed && <span className="text-sm">Collapse</span>}
        </button>
        <Link
          href="/archive"
          aria-label="Archive"
          className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-stone-600 transition-colors duration-200 ease-out hover:bg-sage-50 hover:text-sage-800"
        >
          <IconArchive className="size-4" />
          {!collapsed && "Archive"}
        </Link>
        <Link
          href="/settings"
          aria-label="Settings"
          className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-stone-600 transition-colors duration-200 ease-out hover:bg-sage-50 hover:text-sage-800"
        >
          <Settings01Icon size={16} />
          {!collapsed && "Settings"}
        </Link>
        {!collapsed && (
          <p className="truncate px-2 text-xs text-stone-400">{userEmail}</p>
        )}
      </div>
    </aside>
  );
}
