import VerificationGate from "@/components/auth/VerificationGate";
import Notifications from "@/components/Notifications";

import type { Metadata } from "next";
import Script from "next/script";
import Providers from "./providers";
import AppearanceController from "@/components/AppearanceController";
import "./globals.css";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: {
    default: "Ornder — A space where your voice matters",
    template: "%s | Ornder",
  },
  description:
    "A space where your voice matters. Share your thoughts, connect with others and feel heard.",
  icons: {
    icon: "/ornderlogo.jpeg",
  },
};

const appearanceScript = `
(function () {
  try {
    const pathname = window.location.pathname;

    const isAuthRoute =
      pathname === "/login" ||
      pathname.startsWith("/login/") ||
      pathname === "/signup" ||
      pathname.startsWith("/signup/");

    const root = document.documentElement;

    if (isAuthRoute) {
      delete root.dataset.theme;
      delete root.dataset.fontSize;
      delete root.dataset.reduceMotion;
      return;
    }

    const saved = localStorage.getItem("Ornder-appearance-settings");

    if (!saved) return;

    const settings = JSON.parse(saved);

    if (["light", "dark", "system"].includes(settings.theme)) {
      root.dataset.theme = settings.theme;
    }

    if (["small", "medium", "large"].includes(settings.font_size)) {
      root.dataset.fontSize = settings.font_size;
    }

    root.dataset.reduceMotion = String(
      Boolean(settings.reduce_motion)
    );
  } catch (error) {
    console.error("Unable to load appearance preferences:", error);
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Script
          id="appearance-settings"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: appearanceScript,
          }}
        />

        <Providers>
          <Suspense fallback={null}>
            <AppearanceController />
          </Suspense>

          <Suspense fallback={null}>
            <VerificationGate>{children}</VerificationGate>
          </Suspense>
          <Notifications />
        </Providers>
      </body>
    </html>
  );
}
