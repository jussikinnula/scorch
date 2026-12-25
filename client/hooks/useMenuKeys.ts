import { RefObject, useEffect } from "react";

/** The entries of a menu that can be gone to: those marked as its entries, not those that cannot be chosen now. */
export function menuEntries(menu: HTMLElement): HTMLElement[] {
  return Array.from(menu.querySelectorAll<HTMLElement>("[data-menu-entry]")).filter(
    (entry) => !(entry as HTMLButtonElement).disabled && entry.getAttribute("aria-disabled") !== "true"
  );
}

const STEPS: Record<string, number | "first" | "last"> = {
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1,
  Home: "first",
  End: "last"
};

/**
 * The arrows of a keyboard or of the remote of a TV go from one entry of a menu to the next (issue 427), and Enter
 * chooses one, as on any button or link. Where nothing has the focus yet, as when the page has just opened, the first
 * arrow goes to the first entry: a remote has no Tab to start with. Outside the menu, e.g. in the boxes of a code,
 * the arrows do what they do there.
 */
export function useMenuKeys(menu: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const step = STEPS[event.key];
      const root = menu.current;
      // Under a dialog the menu has no keys
      if (step === undefined || !root || root.closest("[inert]")) return;
      const active = document.activeElement;
      const idle = !active || active === document.body || active === document.documentElement;
      const onEntry = active instanceof HTMLElement && root.contains(active) && active.hasAttribute("data-menu-entry");
      if (!idle && !onEntry) return;
      const entries = menuEntries(root);
      if (entries.length === 0) return;
      const at = onEntry ? entries.indexOf(active as HTMLElement) : -1;
      let next: number;
      if (step === "first") next = 0;
      else if (step === "last") next = entries.length - 1;
      else if (at < 0) next = 0;
      // At either end it stays, rather than going round: on a remote the end of the list is then felt
      else next = Math.min(entries.length - 1, Math.max(0, at + step));
      event.preventDefault();
      entries[next].focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);
}
