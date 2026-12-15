"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import NotificationInbox from "../NotificationInbox";

export default function NotificationPreview({ children, label, desktop = false }: {
  children: ReactNode; label: string; desktop?: boolean;
}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const path = usePathname();

  useEffect(() => {
    const element = panel.current;
    const close = () => element?.hidePopover();
    close();
    const layout = window.matchMedia("(min-width: 1024px)");
    layout.addEventListener("change", close);
    return () => layout.removeEventListener("change", close);
  }, [path]);

  return (
    <>
      <button type="button" popoverTarget={id} aria-label={label} aria-expanded={open}
        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-elevated hover:text-foreground">
        {children}
      </button>
      <div id={id} ref={panel} popover="auto" aria-label="Recent notifications" role="region"
        onToggle={event => setOpen(event.currentTarget.matches(":popover-open"))}
        onClick={event => {
          if ((event.target as Element).closest("a")) panel.current?.hidePopover();
        }}
        className={`fixed inset-auto top-16 m-0 max-h-[calc(100dvh-5rem)] w-[min(24rem,calc(100vw-1rem))] overflow-auto rounded-xl border border-theme bg-background p-3 text-foreground shadow-xl ${desktop ? "left-64" : "right-2"}`}>
        {open && <NotificationInbox preview />}
      </div>
    </>
  );
}
