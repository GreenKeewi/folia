"use client";

import Link from "next/link";
import { Search01Icon, Mic01Icon, Settings01Icon, SidebarLeftIcon } from "hugeicons-react";
import { Logo } from "@/components/logo";
import { PrimaryButton } from "./primary-button";
import { TagChip } from "./tag-chip";

export interface SidebarTag {
  id: string;
  label: string;
}

export interface SidebarProps {
  tags: SidebarTag[];
  selectedTagIds: string[];
  onToggleTag: (tagId: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
  userEmail: string;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

export function Sidebar({
  tags,
  selectedTagIds,
  onToggleTag,
  search,
  onSearchChange,
  userEmail,
  collapsed,
  onToggleCollapsed,
}: SidebarProps) {
  return (
    <aside
      className={`flex h-full flex-col justify-between rounded-[var(--radius-shell)] border border-border-default bg-canvas-raised/90 p-4 shadow-sm transition-[width] duration-200 ease-out ${
        collapsed ? "w-[72px]" : "w-64"
      }`}
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between">
          {!collapsed && <Logo href="/notes" />}
          <button
            type="button"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={onToggleCollapsed}
            className="grid h-8 w-8 place-items-center rounded-full text-stone-400 transition-colors duration-200 ease-out hover:bg-sage-50 hover:text-sage-700"
          >
            <SidebarLeftIcon size={18} />
          </button>
        </div>

        <PrimaryButton
          as="a"
          href="/record"
          aria-label="New note"
          className="w-full"
        >
          <Mic01Icon size={16} />
          {!collapsed && "New note"}
        </PrimaryButton>

        {!collapsed && (
          <>
            <div className="relative">
              <Search01Icon
                size={16}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-400"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search notes…"
                aria-label="Search notes"
                className="w-full rounded-full border border-border-default bg-white py-2 pr-3 pl-9 text-sm text-stone-800 shadow-sm transition-colors duration-200 ease-out placeholder:text-stone-400 focus:border-sage-400 focus:outline-none"
              />
            </div>

            <div
              role="group"
              aria-label="Filter by tag"
              className="flex flex-wrap gap-1.5"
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
          </>
        )}
      </div>

      <div className="flex flex-col gap-3 border-t border-border-default pt-3">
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
