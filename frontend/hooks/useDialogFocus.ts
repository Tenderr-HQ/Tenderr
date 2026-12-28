import { useEffect, useRef } from "react";

export function useDialogFocus<T extends HTMLElement>(open: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    const previous = document.activeElement;
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = "hidden";
    if (dialog instanceof HTMLDialogElement) dialog.showModal();
    const controls = () => Array.from(dialog.querySelectorAll<HTMLElement>(
      'a[href],button,input,textarea,select,[tabindex]'
    )).filter(item => item.tabIndex >= 0 && !item.matches(":disabled") && item.getClientRects().length);
    function trap(event: KeyboardEvent) {
      if (event.key !== "Tab" || !dialog) return;
      const items = controls();
      const first = items[0] ?? dialog;
      const last = items.at(-1) ?? dialog;
      if (!dialog.contains(document.activeElement) || document.activeElement === dialog ||
          document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    (controls()[0] ?? dialog).focus({ preventScroll: true });
    document.addEventListener("keydown", trap);
    return () => {
      document.removeEventListener("keydown", trap);
      if (dialog instanceof HTMLDialogElement) dialog.close();
      html.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);
  return ref;
}
