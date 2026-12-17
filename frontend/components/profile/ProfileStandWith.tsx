"use client";

import { useEffect, useRef, useState } from "react";
import { Heart } from "lucide-react";
import type { PublicUserDto } from "@/lib/api/types";
import UnityBadge, { unityLabel } from "@/components/identity/UnityBadge";
import { useStandWith } from "@/components/posts/StandWith";

export default function ProfileStandWith({ person }: { person: PublicUserDto }) {
  const state = useStandWith(person.username, person);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const item = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    item.current?.focus();
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  if (!state.eligible) return null;
  return <div ref={root} className="relative shrink-0"
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
    <button ref={trigger} type="button" aria-disabled={state.pending}
      aria-label={state.active ? unityLabel : undefined}
      aria-haspopup={state.active ? "menu" : undefined}
      aria-expanded={state.active ? open : undefined}
      className={`peer inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl focus-visible:outline-2 focus-visible:outline-purple-500 ${state.active ? "" : "border border-theme px-3 text-sm font-semibold hover:bg-surface-elevated"}`}
      onClick={() => {
        if (state.pending) return;
        if (state.active) setOpen(!open);
        else void state.toggle();
      }}
      onKeyDown={event => {
        if (state.active && !state.pending && event.key === "ArrowDown") {
          event.preventDefault();
          setOpen(true);
        }
      }}>
      {state.active ? <UnityBadge size={24} /> : <><Heart size={16} className="text-purple-500" aria-hidden />Stand With</>}
    </button>
    {state.active && !open && <span role="tooltip" className="pointer-events-none absolute bottom-full left-0 z-20 hidden w-max rounded-lg bg-foreground px-2 py-1 text-xs text-background peer-hover:block peer-focus:block sm:left-auto sm:right-0">{unityLabel}</span>}
    {state.active && open && <div role="menu" aria-label={unityLabel}
      className="absolute bottom-full left-0 z-20 w-max rounded-xl border border-theme bg-surface p-1 shadow-lg sm:left-auto sm:right-0">
      <button ref={item} type="button" role="menuitem"
        className="min-h-11 rounded-lg px-3 text-sm hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-purple-500"
        onClick={() => {
          setOpen(false);
          trigger.current?.focus();
          void state.toggle();
        }}>Stop standing with</button>
    </div>}
  </div>;
}
