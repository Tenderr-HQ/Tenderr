"use client";

import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

export default function ViewportModal({ children, trigger, dismiss, label }: {
  children: ReactNode;
  trigger: RefObject<HTMLDivElement | null>;
  dismiss: () => void;
  label: string;
}) {
  const overlay = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = overlay.current!;
    const opener = trigger.current?.querySelector("button");
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = "hidden";
    const controls = () => root.querySelectorAll<HTMLElement>(
      "section :is(button, select, textarea, input):enabled, section a[href]"
    );
    function focusFirst() {
      (controls()[0] ?? root).focus({ preventScroll: true });
    }
    function contain(event: FocusEvent) {
      if (!root.contains(event.target as Node)) focusFirst();
    }
    function cycle(event: KeyboardEvent) {
      if (event.key !== "Tab") return;
      const items = Array.from(controls());
      const index = items.findIndex(item => item === document.activeElement);
      if (index < 0 || index === (event.shiftKey ? 0 : items.length - 1)) {
        event.preventDefault();
        (items[event.shiftKey ? items.length - 1 : 0] ?? root).focus();
      }
    }
    focusFirst();
    document.addEventListener("focusin", contain);
    document.addEventListener("keydown", cycle);
    return () => {
      document.removeEventListener("focusin", contain);
      document.removeEventListener("keydown", cycle);
      html.style.overflow = overflow;
      opener?.focus({ preventScroll: true });
    };
  }, [trigger]);

  return createPortal(
    <div ref={overlay} tabIndex={-1} className="fixed inset-0 z-[200] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
      <button type="button" tabIndex={-1} aria-label={label} onClick={dismiss} className="absolute inset-0" />
      {children}
    </div>,
    document.body
  );
}
