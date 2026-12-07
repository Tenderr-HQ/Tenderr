
import type { Metadata } from "next";
import Script from "next/script";
import Providers from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Tenderr — A space where your voice matters",
    template: "%s | Tenderr",
  },
  description:
    "A space where your voice matters. Share your thoughts, connect with others and feel heard.",
};

const appearanceScript = `
(function () {
  try {
    const saved = localStorage.getItem("tenderr-appearance-settings");

    if (!saved) return;

    const settings = JSON.parse(saved);
    const root = document.documentElement;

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

        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
