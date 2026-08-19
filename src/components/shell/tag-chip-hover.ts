/**
 * Distance-falloff hover lift for a horizontal .t-avatar-group (see
 * transitions-dev's "avatar group hover"). Setting transition-timing-function
 * inline BEFORE writing --shift/--scale-active is what gives a clean ease-in
 * on hover and a bouncy spring on the mouseleave return, without a second
 * transition declaration.
 */
export function attachAvatarGroupHover(container: HTMLElement): () => void {
  const avatars = Array.from(container.querySelectorAll<HTMLElement>(".t-avatar"));
  const cs = getComputedStyle(document.documentElement);
  const num = (name: string, fallback: number) => {
    const v = parseFloat(cs.getPropertyValue(name));
    return Number.isFinite(v) ? v : fallback;
  };
  const ease = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;

  function setShifts(activeIdx: number | null, phase: "in" | "out") {
    const lift = num("--avatar-lift", -4);
    const falloff = num("--avatar-falloff", 0.45);
    const scale = num("--avatar-scale", 1.05);
    const tf =
      phase === "out"
        ? ease("--avatar-ease-out", "cubic-bezier(0.34, 3.85, 0.64, 1)")
        : ease("--avatar-ease-in", "cubic-bezier(0.22, 1, 0.36, 1)");

    avatars.forEach((el, i) => {
      el.style.transitionTimingFunction = tf;
      if (activeIdx == null) {
        el.style.setProperty("--shift", "0px");
        el.style.setProperty("--scale-active", "1");
        return;
      }
      const d = Math.abs(i - activeIdx);
      el.style.setProperty("--shift", (lift * Math.pow(falloff, d)).toFixed(3) + "px");
      el.style.setProperty("--scale-active", i === activeIdx ? String(scale) : "1");
    });
  }

  const enterHandlers = avatars.map((_, i) => () => setShifts(i, "in"));
  avatars.forEach((el, i) => el.addEventListener("mouseenter", enterHandlers[i]));
  const leaveHandler = () => setShifts(null, "out");
  container.addEventListener("mouseleave", leaveHandler);

  return () => {
    avatars.forEach((el, i) => el.removeEventListener("mouseenter", enterHandlers[i]));
    container.removeEventListener("mouseleave", leaveHandler);
  };
}
