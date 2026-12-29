import React, { createContext, useEffect, useLayoutEffect, useRef, useState } from "react";

import Settings from "../views/Settings";

/** The desktop toolbars open the same settings over the current view. Browser toolbars have their own sound switches. */
export const OpenDesktopSettings = createContext<(() => void) | null>(null);

export default function DesktopSettings({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let pending: ReturnType<typeof setTimeout>;
    const onKey = (event: KeyboardEvent) => {
      // The B button of a gamepad sends Escape without a physical key code and keeps its Back action.
      if (event.key !== "Escape" || !event.code || event.repeat || event.isComposing || event.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "search" && target.value) return;
      if (target instanceof HTMLSelectElement && target.matches(":open")) return;
      // A round can still take this key, for instance to finish moving a tank.
      pending = setTimeout(() => {
        if (!event.defaultPrevented) setOpen(true);
      });
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(pending);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, [open]);

  const close = () => setOpen(false);
  return (
    <OpenDesktopSettings.Provider value={() => setOpen(true)}>
      {children}
      {open && (
        <dialog
          ref={dialog}
          className="page-over desktop-settings"
          aria-label="Settings"
          aria-modal="true"
          onCancel={(event) => {
            event.preventDefault();
            close();
          }}
          onClick={(event) => event.target === event.currentTarget && close()}
          onKeyDown={(event) => {
            // Game shortcuts listen on the window. Keys in the dialog belong to its controls.
            event.stopPropagation();
            if (event.key === "Escape") {
              event.preventDefault();
              if (!event.repeat) close();
            }
          }}
        >
          <Settings onClose={close} />
        </dialog>
      )}
    </OpenDesktopSettings.Provider>
  );
}
