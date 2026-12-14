"use client";

import { useSyncExternalStore } from "react";
import { Toaster } from "sonner";

const desktop = "(min-width: 64rem)";

function subscribe(update: () => void) {
  const query = window.matchMedia(desktop);
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}

export default function Notifications() {
  const wide = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(desktop).matches,
    () => false
  );

  return (
    <Toaster
      position={wide ? "bottom-left" : "top-center"}
      theme="system"
      richColors
      closeButton
      duration={4500}
      visibleToasts={3}
      offset={wide ? 24 : { top: "calc(16px + env(safe-area-inset-top))" }}
      mobileOffset={{ top: "calc(16px + env(safe-area-inset-top))", left: 20, right: 20 }}
    />
  );
}
