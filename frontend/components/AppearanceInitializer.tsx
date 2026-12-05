
"use client";

import { useEffect } from "react";

export default function AppearanceInitializer() {
  useEffect(() => {
    try {
      const stored = localStorage.getItem(
        "tenderr-appearance-settings"
      );

      if (!stored) return;

      const settings = JSON.parse(stored);

      const root = document.documentElement;

      if (
        ["light", "dark", "system"].includes(settings.theme)
      ) {
        root.dataset.theme = settings.theme;
      }

      if (
        ["small", "medium", "large"].includes(settings.font_size)
      ) {
        root.dataset.fontSize = settings.font_size;
      }

      if (typeof settings.reduce_motion === "boolean") {
        root.dataset.reduceMotion = String(
          settings.reduce_motion
        );
      }
    } catch (error) {
      console.error("Unable to restore appearance settings:", error);
    }
  }, []);

  return null;
}
