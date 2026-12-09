
"use client";

import { useLayoutEffect } from "react";
import { usePathname } from "next/navigation";

const STORAGE_KEY = "Ornder-appearance-settings";

function isAuthRoute(pathname: string) {
  return (
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname === "/signup" ||
    pathname.startsWith("/signup/")
  );
}

export default function AppearanceController() {
  const pathname = usePathname();

  useLayoutEffect(() => {
    const root = document.documentElement;

    if (isAuthRoute(pathname)) {
      root.dataset.authPage = "true";

      delete root.dataset.theme;
      delete root.dataset.fontSize;
      delete root.dataset.reduceMotion;

      return;
    }

    delete root.dataset.authPage;

    try {
      const saved = localStorage.getItem(STORAGE_KEY);

      if (!saved) {
        delete root.dataset.theme;
        delete root.dataset.fontSize;
        delete root.dataset.reduceMotion;
        return;
      }

      const settings = JSON.parse(saved);

      if (["light", "dark", "system"].includes(settings.theme)) {
        root.dataset.theme = settings.theme;
      } else {
        delete root.dataset.theme;
      }

      if (["small", "medium", "large"].includes(settings.font_size)) {
        root.dataset.fontSize = settings.font_size;
      } else {
        delete root.dataset.fontSize;
      }

      root.dataset.reduceMotion = String(
        Boolean(settings.reduce_motion)
      );
    } catch (error) {
      console.error("Unable to load appearance preferences:", error);
    }
  }, [pathname]);

  return null;
}
