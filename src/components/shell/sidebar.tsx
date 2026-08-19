"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Mic01Icon, Settings01Icon, SidebarLeftIcon } from "hugeicons-react";
import { Logo } from "@/components/logo";
import { PrimaryButton } from "./primary-button";
import { TagChip } from "./tag-chip";
import { attachAvatarGroupHover } from "./tag-chip-hover";

export interface SidebarTag {
  id: string;
  label: string;
}

export interface SidebarProps {
  tags: SidebarTag[];
  selectedTagIds: string[];
  onToggleTag: (tagId: string) => void;
  userEmail: string;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

export function Sidebar({
  tags,
  selectedTagIds,
  onToggleTag,
  userEmail,
  collapsed,
  onToggleCollapsed,
}: SidebarProps) {
  const tagGroupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = tagGroupRef.current;
    if (!el) return;
    return attachAvatarGroupHover(el);
  }, [tags, collapsed]);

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
          as="a"
          href="/record"
          aria-label="New note"
          iconOnly={collapsed}
          className={collapsed ? "mx-auto" : "w-full"}
        >
          <Mic01Icon size={16} />
          {!collapsed && "New note"}
        </PrimaryButton>

        {!collapsed && (
          <div
            ref={tagGroupRef}
            role="group"
            aria-label="Filter by tag"
            className="t-avatar-group flex flex-wrap gap-1.5"
          >
            {tags.map((tag) => (
              <TagChip
                key={tag.id}
                label={tag.label}
                selected={selectedTagIds.includes(tag.id)}
                onToggle={() => onToggleTag(tag.id)}
              />
            ))}
          </div>
        )}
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
