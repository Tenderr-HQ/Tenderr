"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { Toaster } from "sonner";

import { toast, focusInvalid } from "@/lib/toast";
import OrnderSpinner from "./ui/OrnderSpinner";

const desktop = "(min-width: 48rem)";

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

  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = host.current!;
    const parent = element.parentElement!;
    // Native modal dialogs make everything outside them inert, including live regions.
    function place() {
      const target = Array.from(document.querySelectorAll("dialog:modal")).at(-1) ?? parent;
      if (target !== element.parentElement) target.appendChild(element);
    }
    const observer = new MutationObserver(records => {
      if (!element.isConnected || records.some(record => record.target instanceof HTMLDialogElement)) place();
    });
    observer.observe(document.body, { childList: true, subtree: true, attributeFilter: ["open"] });
    place();

    let pending: number | undefined;
    function invalid(event: Event) {
      const field = event.target;
      if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) return;
      event.preventDefault();
      if (pending !== undefined) return;
      // A browser may flush microtasks between invalid events in one submission.
      pending = window.setTimeout(() => {
        pending = undefined;
        if (!field.isConnected || field.validity.valid) return;
        focusInvalid(field);
        toast.error(field.validity.valueMissing ? "Please complete all required fields."
          : field.type === "email" ? "Enter a valid email address." : field.validationMessage);
      });
    }
    document.addEventListener("invalid", invalid, true);
    try {
      const reason = sessionStorage.getItem("ornder:auth-feedback");
      sessionStorage.removeItem("ornder:auth-feedback");
      if (reason === "expired") toast.error("Session expired. Please log in again.");
      if (reason === "logout") toast.success("You have signed out.");
    } catch { /* Storage disabled */ }
    return () => {
      window.clearTimeout(pending);
      observer.disconnect();
      document.removeEventListener("invalid", invalid, true);
      if (element.parentElement !== parent) parent.appendChild(element);
    };
  }, []);

  return (
    <div className="contents"><div ref={host} className="contents">
      <Toaster
        position={wide ? "bottom-right" : "top-center"}
        closeButton expand visibleToasts={3} gap={12}
        offset={24}
        mobileOffset={16}
        toastOptions={{ closeButtonAriaLabel: "Dismiss notification" }}
        icons={{ loading: <OrnderSpinner size="sm" /> }}
      />
    </div></div>
  );
}
