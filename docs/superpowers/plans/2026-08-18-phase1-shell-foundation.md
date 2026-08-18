# Phase 1: Shell & Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the persistent app shell (collapsible sidebar + gradient
background layout) that every post-auth page will live inside, and land
the sitewide visual foundation (border contrast, sage-accent button
system, chip component) that later phases build on.

**Architecture:** New composable, variant-driven components under
`src/components/shell/` (no shadcn dependency — hand-rolled but with a
props API shaped like one). A new `(app)` route group
(`src/app/(app)/layout.tsx`) wraps the existing `/notes` and `/record`
routes so both render inside the shared shell without changing their
URLs. `gallery.tsx` loses its folder sidebar/mobile-select UI but keeps
all folder data-fetching code untouched (folders stay queryable, just
not shown).

**Tech Stack:** Next.js 16 (App Router), React 19, Tailwind v4
(`@theme` in `globals.css`), Vitest + Testing Library + user-event.

**Spec:** `docs/superpowers/specs/2026-08-18-post-auth-redesign-design.md`
(Global decisions + Phase 1 section)

## Global Constraints

- No shadcn/ui dependency; components are hand-rolled but variant/props-driven.
- Add `hugeicons-react` for new shell UI only; do not touch `src/components/icons.tsx` usages elsewhere.
- Folders: remove from UI only. Do not touch `folders` table, `folder_id` column, or `/api/folders`.
- All accent/interactive color comes from the existing `sage` Tailwind scale — no new hue.
- Primary buttons use: `bg-gradient-to-b from-sage-600 to-sage-800`, inset top highlight + soft sage shadow, `hover:from-sage-700 hover:to-sage-900`, `active:scale-[0.98]`, `focus-visible:outline-sage-700` (copied from `src/components/waitlist-form.tsx:88-94`).
- Darken currently-too-faint borders (`border-stone-200/80` etc.) for contrast — light mode only, no dark mode.
- Background: smooth grainy sage gradient behind the whole shell; every discrete region (sidebar, main panel, cards) gets generous `rounded-2xl`+ radius so it reads as its own component.
- `New Note` in the sidebar links to `/record` for now (Phase 3 changes this once inline recording lands on the note page — do not build note-creation-on-click in this phase).

---

### Task 1: Global style tokens — gradient background, darker borders, radius scale

**Files:**
- Modify: `src/app/globals.css`

**Interfaces:**
- Produces: CSS custom properties `--color-border` (darkened default border color), `.folia-grain-bg` utility class (gradient + grain background), `--radius-shell` custom property for large-section radius, consumed by Tasks 2–5.

- [ ] **Step 1: Add darkened border token and grain-gradient background utility to `@theme`/global rules**

Add to the `@theme` block in `src/app/globals.css` (after the existing `--color-canvas-raised` line):

```css
  --color-border-default: #c9d1c4; /* darkened from stone-200/80 for contrast */
  --radius-shell: 1.5rem;
```

Then, after the existing `body` rule, add:

```css
/* ── App shell background: smooth grainy sage gradient ─────────────── */

.folia-grain-bg {
  position: relative;
  background:
    radial-gradient(120% 140% at 10% 0%, var(--color-sage-100) 0%, transparent 55%),
    radial-gradient(140% 120% at 100% 100%, var(--color-sage-50) 0%, transparent 60%),
    var(--color-canvas);
}

.folia-grain-bg::before {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0.05;
  mix-blend-mode: overlay;
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>");
  background-size: 220px 220px;
}
```

- [ ] **Step 2: Verify visually**

Run: `npm run dev` (already running at `http://localhost:3000`), navigate to `/notes`, confirm no console/build errors. This step has no automated test — CSS-only addition, verified in Task 4/5's rendered component tests and manually in browser.

- [ ] **Step 3: Commit**

```bash
git add src/app/globals.css
git commit -m "style: add grain-gradient background and darker border token"
```

---

### Task 2: `PrimaryButton` component (sage-gradient accent button)

**Files:**
- Create: `src/components/shell/primary-button.tsx`
- Test: `src/components/shell/primary-button.test.tsx`

**Interfaces:**
- Produces: `PrimaryButton` — a component accepting all standard `<button>` or `<a>` props via a `as` discriminated union:
  ```ts
  type PrimaryButtonProps =
    | ({ as?: "button" } & React.ButtonHTMLAttributes<HTMLButtonElement>)
    | ({ as: "a"; href: string } & React.AnchorHTMLAttributes<HTMLAnchorElement>);
  export function PrimaryButton(props: PrimaryButtonProps): JSX.Element;
  ```
  Consumed by Task 4 (Sidebar's New Note button) and later phases wherever a primary CTA is needed.

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/shell/primary-button.test.tsx
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PrimaryButton } from "./primary-button";

describe("PrimaryButton", () => {
  it("renders a button by default with sage-gradient classes", () => {
    render(<PrimaryButton>New note</PrimaryButton>);
    const button = screen.getByRole("button", { name: "New note" });
    expect(button).toHaveClass("from-sage-600");
    expect(button).toHaveClass("to-sage-800");
  });

  it("renders as a link when as='a' with the given href", () => {
    render(
      <PrimaryButton as="a" href="/record">
        New note
      </PrimaryButton>,
    );
    const link = screen.getByRole("link", { name: "New note" });
    expect(link).toHaveAttribute("href", "/record");
    expect(link).toHaveClass("from-sage-600");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/shell/primary-button.test.tsx`
Expected: FAIL — `Cannot find module './primary-button'`

- [ ] **Step 3: Write minimal implementation**

```tsx
// src/components/shell/primary-button.tsx
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

const BASE_CLASSES =
  "inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-b from-sage-600 to-sage-800 px-5 py-2.5 text-sm font-medium text-white shadow-[0_1px_0_0_rgba(255,255,255,0.25)_inset,0_8px_20px_-6px_rgba(63,83,59,0.55)] transition-[transform,box-shadow,background] duration-200 ease-out hover:from-sage-700 hover:to-sage-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70";

type ButtonVariant = { as?: "button" } & ButtonHTMLAttributes<HTMLButtonElement>;
type LinkVariant = { as: "a"; href: string } & AnchorHTMLAttributes<HTMLAnchorElement>;

export type PrimaryButtonProps = (ButtonVariant | LinkVariant) & {
  children: ReactNode;
};

export function PrimaryButton(props: PrimaryButtonProps) {
  const { children, className, ...rest } = props;
  const classes = `${BASE_CLASSES} ${className ?? ""}`.trim();

  if (rest.as === "a") {
    const { as: _as, ...anchorProps } = rest as LinkVariant;
    return (
      <a className={classes} {...anchorProps}>
        {children}
      </a>
    );
  }

  const { as: _as, ...buttonProps } = rest as ButtonVariant;
  return (
    <button type="button" className={classes} {...buttonProps}>
      {children}
    </button>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/shell/primary-button.test.tsx`
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add src/components/shell/primary-button.tsx src/components/shell/primary-button.test.tsx
git commit -m "feat: add PrimaryButton with sage-gradient accent style"
```

---

### Task 3: `TagChip` component (selectable, optional dropdown)

**Files:**
- Create: `src/components/shell/tag-chip.tsx`
- Test: `src/components/shell/tag-chip.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  export interface TagChipProps {
    label: string;
    selected: boolean;
    onToggle: () => void;
    /** Optional dropdown content, e.g. a date-range sub-filter. Rendered
     * below the chip when open. Chip shows a caret affordance when present. */
    dropdown?: React.ReactNode;
  }
  export function TagChip(props: TagChipProps): JSX.Element;
  ```
  Consumed by Task 4 (Sidebar's filter chip list) and Phase 2 (notes list filtering).

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/shell/tag-chip.test.tsx
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TagChip } from "./tag-chip";

describe("TagChip", () => {
  it("renders the label and reflects selected state via aria-pressed", () => {
    render(<TagChip label="Math" selected={false} onToggle={() => {}} />);
    const chip = screen.getByRole("button", { name: "Math" });
    expect(chip).toHaveAttribute("aria-pressed", "false");
  });

  it("calls onToggle when clicked", async () => {
    const onToggle = vi.fn();
    render(<TagChip label="Math" selected={false} onToggle={onToggle} />);
    await userEvent.click(screen.getByRole("button", { name: "Math" }));
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("shows dropdown content only when provided and expanded", async () => {
    render(
      <TagChip
        label="Date"
        selected={false}
        onToggle={() => {}}
        dropdown={<div>Last 7 days</div>}
      />,
    );
    expect(screen.queryByText("Last 7 days")).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("Expand Date filter"));
    expect(screen.getByText("Last 7 days")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/shell/tag-chip.test.tsx`
Expected: FAIL — `Cannot find module './tag-chip'`

- [ ] **Step 3: Write minimal implementation**

```tsx
// src/components/shell/tag-chip.tsx
"use client";

import { useState } from "react";

export interface TagChipProps {
  label: string;
  selected: boolean;
  onToggle: () => void;
  dropdown?: React.ReactNode;
}

export function TagChip({ label, selected, onToggle, dropdown }: TagChipProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="inline-flex flex-col">
      <span className="inline-flex items-center gap-1">
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={selected}
          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage-600 ${
            selected
              ? "border-sage-700 bg-sage-700 text-white"
              : "border-border-default bg-white text-stone-600 hover:border-sage-400 hover:text-sage-800"
          }`}
        >
          {label}
        </button>
        {dropdown && (
          <button
            type="button"
            aria-label={`Expand ${label} filter`}
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            className="grid h-5 w-5 place-items-center rounded-full text-stone-400 transition-colors duration-200 ease-out hover:text-sage-700"
          >
            <span aria-hidden>{expanded ? "▴" : "▾"}</span>
          </button>
        )}
      </span>
      {dropdown && expanded && (
        <div className="folia-fade mt-1.5 rounded-xl border border-border-default bg-white p-2 shadow-sm">
          {dropdown}
        </div>
      )}
    </div>
  );
}
```

Note: `border-border-default` requires Tailwind to resolve the
`--color-border-default` token from Task 1 as a border color utility —
Tailwind v4 auto-generates `border-{name}` from any `--color-*`
custom property, so no extra config is needed since the token is named
`--color-border-default`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/shell/tag-chip.test.tsx`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/components/shell/tag-chip.tsx src/components/shell/tag-chip.test.tsx
git commit -m "feat: add TagChip with optional dropdown sub-filter"
```

---

### Task 4: Install Hugeicons and add `Sidebar` component

**Files:**
- Modify: `package.json` (add dependency)
- Create: `src/components/shell/sidebar.tsx`
- Test: `src/components/shell/sidebar.test.tsx`

**Interfaces:**
- Consumes: `PrimaryButton` (Task 2), `TagChip` (Task 3).
- Produces:
  ```ts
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
  export function Sidebar(props: SidebarProps): JSX.Element;
  ```
  Consumed by Task 5 (`AppShell`).

- [ ] **Step 1: Add the Hugeicons dependency**

Run: `npm install hugeicons-react`

- [ ] **Step 2: Write the failing test**

```tsx
// src/components/shell/sidebar.test.tsx
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Sidebar } from "./sidebar";

const TAGS = [
  { id: "t1", label: "Math" },
  { id: "t2", label: "Archived" },
];

describe("Sidebar", () => {
  it("renders New Note as a link to /record", () => {
    render(
      <Sidebar
        tags={TAGS}
        selectedTagIds={[]}
        onToggleTag={() => {}}
        search=""
        onSearchChange={() => {}}
        userEmail="a@b.com"
        collapsed={false}
        onToggleCollapsed={() => {}}
      />,
    );
    expect(screen.getByRole("link", { name: /new note/i })).toHaveAttribute(
      "href",
      "/record",
    );
  });

  it("renders a chip per tag and calls onToggleTag when clicked", async () => {
    const onToggleTag = vi.fn();
    render(
      <Sidebar
        tags={TAGS}
        selectedTagIds={[]}
        onToggleTag={onToggleTag}
        search=""
        onSearchChange={() => {}}
        userEmail="a@b.com"
        collapsed={false}
        onToggleCollapsed={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Archived" }));
    expect(onToggleTag).toHaveBeenCalledWith("t2");
  });

  it("links Settings to /settings and shows the user's email", () => {
    render(
      <Sidebar
        tags={[]}
        selectedTagIds={[]}
        onToggleTag={() => {}}
        search=""
        onSearchChange={() => {}}
        userEmail="a@b.com"
        collapsed={false}
        onToggleCollapsed={() => {}}
      />,
    );
    expect(screen.getByRole("link", { name: /settings/i })).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(screen.getByText("a@b.com")).toBeInTheDocument();
  });

  it("calls onToggleCollapsed when the collapse button is clicked", async () => {
    const onToggleCollapsed = vi.fn();
    render(
      <Sidebar
        tags={[]}
        selectedTagIds={[]}
        onToggleTag={() => {}}
        search=""
        onSearchChange={() => {}}
        userEmail="a@b.com"
        collapsed={false}
        onToggleCollapsed={onToggleCollapsed}
      />,
    );
    await userEvent.click(screen.getByLabelText(/collapse sidebar/i));
    expect(onToggleCollapsed).toHaveBeenCalledOnce();
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/components/shell/sidebar.test.tsx`
Expected: FAIL — `Cannot find module './sidebar'`

- [ ] **Step 4: Write minimal implementation**

```tsx
// src/components/shell/sidebar.tsx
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

        <PrimaryButton as="a" href="/record" className="w-full">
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

            <div className="flex flex-wrap gap-1.5" aria-label="Filter by tag">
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
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/components/shell/sidebar.test.tsx`
Expected: PASS (4 tests)

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json src/components/shell/sidebar.tsx src/components/shell/sidebar.test.tsx
git commit -m "feat: add collapsible Sidebar shell component"
```

---

### Task 5: `AppShell` layout wrapper

**Files:**
- Create: `src/components/shell/app-shell.tsx`
- Test: `src/components/shell/app-shell.test.tsx`

**Interfaces:**
- Consumes: `Sidebar` (Task 4).
- Produces:
  ```ts
  export interface AppShellProps {
    userEmail: string;
    children: React.ReactNode;
  }
  export function AppShell(props: AppShellProps): JSX.Element;
  ```
  Consumed by Task 6 (`(app)/layout.tsx`). `AppShell` owns the
  sidebar's collapsed/search/tag-selection UI state internally (Phase 2
  wires real tag data and filtering behavior in; Phase 1 renders an
  empty tag list by default since chip filtering logic isn't built
  yet).

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/shell/app-shell.test.tsx
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AppShell } from "./app-shell";

describe("AppShell", () => {
  it("renders the sidebar and the page content", () => {
    render(
      <AppShell userEmail="a@b.com">
        <p>Page content</p>
      </AppShell>,
    );
    expect(screen.getByRole("link", { name: /new note/i })).toBeInTheDocument();
    expect(screen.getByText("Page content")).toBeInTheDocument();
  });

  it("applies the grain-gradient background wrapper", () => {
    const { container } = render(
      <AppShell userEmail="a@b.com">
        <p>Page content</p>
      </AppShell>,
    );
    expect(container.querySelector(".folia-grain-bg")).not.toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/shell/app-shell.test.tsx`
Expected: FAIL — `Cannot find module './app-shell'`

- [ ] **Step 3: Write minimal implementation**

```tsx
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/shell/app-shell.test.tsx`
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add src/components/shell/app-shell.tsx src/components/shell/app-shell.test.tsx
git commit -m "feat: add AppShell layout wrapper with gradient background"
```

---

### Task 6: Wire `AppShell` into a shared `(app)` route group layout

**Files:**
- Create: `src/app/(app)/layout.tsx`
- Move: `src/app/notes/` → `src/app/(app)/notes/` (all files, `git mv`)
- Move: `src/app/record/` → `src/app/(app)/record/` (all files, `git mv`)
- Modify: `src/app/notes/page.tsx` (now at new path) — no code change needed, only location
- Test: `src/app/(app)/layout.test.tsx`

**Interfaces:**
- Consumes: `AppShell` (Task 5), `getCurrentUser` from `@/lib/supabase/server`.
- Produces: every route under `(app)/` renders inside `AppShell`
  automatically via Next.js layout nesting. Route URLs are unchanged
  (`/notes`, `/notes/[noteId]`, `/record`) because route groups
  (parenthesized segments) don't appear in the URL.

- [ ] **Step 1: Move the route folders**

Run:
```bash
git mv src/app/notes src/app/temp-notes
git mv src/app/record src/app/temp-record
mkdir -p "src/app/(app)"
git mv src/app/temp-notes "src/app/(app)/notes"
git mv src/app/temp-record "src/app/(app)/record"
```

(Two-step move avoids shell parenthesis-escaping issues with a direct
`git mv src/app/notes "src/app/(app)/notes"` on some shells.)

- [ ] **Step 2: Write the failing test for the new layout**

```tsx
// src/app/(app)/layout.test.tsx
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: vi.fn(async () => ({ email: "a@b.com" })),
}));

import AppLayout from "./layout";

describe("(app) layout", () => {
  it("wraps children in the AppShell sidebar", async () => {
    const ui = await AppLayout({ children: <p>Inner page</p> });
    render(ui);
    expect(screen.getByRole("link", { name: /new note/i })).toBeInTheDocument();
    expect(screen.getByText("Inner page")).toBeInTheDocument();
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run "src/app/(app)/layout.test.tsx"`
Expected: FAIL — `Cannot find module './layout'`

- [ ] **Step 4: Write the minimal layout implementation**

```tsx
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
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run "src/app/(app)/layout.test.tsx"`
Expected: PASS

- [ ] **Step 6: Run the full test suite to catch import-path breakage from the move**

Run: `npm run test`
Expected: PASS. If any test file references the old `src/app/notes/...`
or `src/app/record/...` path directly (rather than via `@/` aliases),
update that import path to the new `(app)` location.

- [ ] **Step 7: Manually verify routing is unchanged**

With `npm run dev` running, visit `http://localhost:3000/notes` and
`http://localhost:3000/record` — both should load at the same URLs as
before, now inside the sidebar shell.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "refactor: move notes and record routes under (app) shared shell layout"
```

---

### Task 7: Remove folder sidebar/mobile-select UI from `gallery.tsx`

**Files:**
- Modify: `src/components/notes/gallery.tsx:296-403` (remove the mobile `<select>` block and the `<aside>` folders block; keep the `folderId` state, `defaultFetchNotes`, and all data-fetching logic untouched since Phase 2 still needs folder-scoped fetch capability until it's replaced by tag filtering)
- Modify: `src/components/notes/gallery.test.tsx` (remove/update assertions that rely on the folder sidebar UI existing)

**Interfaces:**
- Consumes: nothing new.
- Produces: `NotesGallery` renders without any folder UI, but its props
  (`folders`, `onCreateFolder`) remain in the type signature unchanged
  so `gallery-page.tsx` doesn't need to change in this phase (Phase 2
  will remove the props once tag filtering fully replaces folder
  fetching).

- [ ] **Step 1: Update the existing test file to drop folder-UI assertions**

Read `src/components/notes/gallery.test.tsx` in full first (it's not
reproduced here since it's being edited, not created). Remove any
`it(...)` blocks that assert on folder sidebar buttons (e.g. "renders
folders" or `getByRole("button", { name: "Lectures" })`-style
assertions) or the mobile `<select id="folder-select">`. Keep all
other tests (note rendering, search, delete) as-is.

- [ ] **Step 2: Run the test file to confirm it currently reflects folder UI (sanity check before the code change)**

Run: `npx vitest run src/components/notes/gallery.test.tsx`
Expected: some tests may currently reference folder UI and will fail
once Step 4 removes it — that's expected; Step 1 already removed those
assertions, so this run should PASS against the *old* component code
(confirming the test file itself is valid) before you touch
`gallery.tsx`.

- [ ] **Step 3: Remove the folder UI blocks from `gallery.tsx`**

In `src/components/notes/gallery.tsx`, delete:
- The mobile `<select id="folder-select">` block (originally lines
  300-320).
- The `<aside className="hidden w-52 shrink-0 sm:block" aria-label="Folders">` block (originally lines 323-403), including its "New folder" create-form logic inline in JSX — but leave `handleCreateFolder`, `creatingFolder`, `newFolderName`, `folderList` state declarations in place unused-import-safe (they're still used by the `onCreateFolder` prop plumbing which Phase 2 will address; if `tsc`/`eslint` flags them as unused after removal, remove the now-dead state alongside the JSX in this same step rather than leaving lint errors).
- Change the wrapping `<div className="mt-8 flex gap-10">` to a plain fragment/div without the now-empty flex-gap layout (the notes list becomes full width): replace with `<div className="mt-8">`.
- Remove the `<AppHeader />` render (top nav is now redundant with the sidebar) — delete the import and the JSX usage.

- [ ] **Step 4: Run the test suite for this file**

Run: `npx vitest run src/components/notes/gallery.test.tsx`
Expected: PASS

- [ ] **Step 5: Run `npm run lint` to catch unused-variable fallout**

Run: `npm run lint`
Expected: no errors from `gallery.tsx`. Fix any reported unused
variables from removed folder state by deleting them.

- [ ] **Step 6: Manually verify in the browser**

Visit `http://localhost:3000/notes` — confirm the page shows the note
grid full-width inside the new shell, no folder sidebar, no duplicate
header nav.

- [ ] **Step 7: Commit**

```bash
git add src/components/notes/gallery.tsx src/components/notes/gallery.test.tsx
git commit -m "refactor: remove folder sidebar UI from notes gallery, keep folder data layer"
```

---

### Task 8: Darken faint borders sitewide

**Files:**
- Modify: `src/components/notes/gallery.tsx` (remaining border utilities)
- Modify: `src/components/app-header.tsx`
- Modify: `src/app/(app)/notes/[noteId]/*` (note detail view borders — read the file first, then update)

**Interfaces:**
- Consumes: `--color-border-default` token (Task 1).
- Produces: no new interface — a find/replace pass.

- [ ] **Step 1: Find all faint border utilities**

Run: `grep -rn "border-stone-200/80\|border-stone-200\b" src/components src/app --include="*.tsx" | grep -v test`

- [ ] **Step 2: Replace with `border-border-default`**

For each match from Step 1, replace `border-stone-200/80` or
`border-stone-200` with `border-border-default`. Do this with the Edit
tool file-by-file (not a blind sed) so you can confirm each match is a
structural border (card, input, nav) and not something intentionally
subtle (e.g. a divider meant to stay faint — none identified in the
Task 1 grep scope, but verify visually per file).

- [ ] **Step 3: Run the full test suite**

Run: `npm run test`
Expected: PASS (className changes don't affect test assertions unless
a test explicitly checks for `border-stone-200`, which would need
updating to `border-border-default` if found).

- [ ] **Step 4: Manually verify contrast in the browser**

Visit `/notes` and `/notes/[an existing noteId]`, confirm card and
input borders now read clearly against the canvas/gradient background.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "style: darken faint borders sitewide for contrast"
```

---

## Self-Review Notes (for the plan author)

- **Spec coverage:** Sidebar (Task 4), collapsible (Task 4/5), tag
  chips with dropdown (Task 3), New Note button styled per waitlist
  button (Task 2/4), Settings entry point stubbed as a link (Task 4 —
  the `/settings` page itself doesn't exist until Phase 4, so this link
  will 404 until then; that's expected and out of scope here), account
  info shown (Task 4), gradient background + sectioned radius (Task 1,
  5), darkened borders (Task 1, 8), folders hidden not deleted (Task
  7), Hugeicons for new UI only (Task 4), sage-only accents (Task 2, 3,
  4 all pull from `sage-*`).
- **Deferred to Phase 2:** live tag data (currently `AppShell` passes
  an empty `tags` array — Phase 2 fetches real tags and wires filtering
  into the notes query), Archived-as-a-chip.
- **Deferred to Phase 3:** New Note creating-and-navigating-to-a-note
  behavior (stays as a link to `/record` in this phase).
- **Deferred to Phase 4:** `/settings` page content.
