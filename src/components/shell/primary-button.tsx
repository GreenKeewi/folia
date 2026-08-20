import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

const BASE_CLASSES =
  "inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-b from-sage-600 to-sage-800 text-sm font-medium text-white shadow-[0_1px_0_0_rgba(255,255,255,0.25)_inset,0_8px_20px_-6px_rgba(63,83,59,0.55)] transition-[transform,box-shadow,background] duration-200 ease-out hover:from-sage-700 hover:to-sage-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70";

const FULL_PADDING_CLASSES = "px-5 py-2.5";
// Fixed square footprint so the icon keeps its size instead of being
// squeezed by leftover horizontal padding meant for icon+label content.
const ICON_ONLY_CLASSES = "h-10 w-10 shrink-0 p-0";

type SharedProps = {
  /** Render as a fixed-size square icon button (no text padding). */
  iconOnly?: boolean;
};

type ButtonVariant = { as?: "button" } & SharedProps &
  ButtonHTMLAttributes<HTMLButtonElement>;
type LinkVariant = { as: "a"; href: string } & SharedProps &
  AnchorHTMLAttributes<HTMLAnchorElement>;

export type PrimaryButtonProps = (ButtonVariant | LinkVariant) & {
  children: ReactNode;
};

export function PrimaryButton(props: PrimaryButtonProps) {
  const { children, className, iconOnly, ...rest } = props;
  const sizeClasses = iconOnly ? ICON_ONLY_CLASSES : FULL_PADDING_CLASSES;
  const classes = `${BASE_CLASSES} ${sizeClasses} ${className ?? ""}`.trim();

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
