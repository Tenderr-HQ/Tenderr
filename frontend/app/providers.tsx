
"use client";

import NextImage from "next/image";
import { subscribeToSessionChanges } from "@/lib/api/session-client";
import { GoogleOAuthProvider } from "@react-oauth/google";
import OrnderSpinner from "@/components/ui/OrnderSpinner";
import {
  useEffect,
  useLayoutEffect,
  useState,
} from "react";

const SPLASH_KEY = "ornder-initial-splash-completed";

function OrnderSplashScreen({
  exiting,
}: {
  exiting: boolean;
}) {
  return (
    <div
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#090611] transition-opacity duration-500 ease-in-out motion-reduce:transition-none ${
        exiting
          ? "pointer-events-none opacity-0"
          : "opacity-100"
      }`}
      aria-label="Loading Ornder"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center">
        <NextImage width={176} height={176} loading="eager"
          src="/OrnderLogo.png"
          alt="Ornder"
          className="h-20 w-20 object-contain sm:w-44"
        />

        <OrnderSpinner size={38} label="Loading Ornder" className="mt-10 text-purple-400" />
      </div>
    </div>
  );
}

export default function Providers({
  children,
}: {
  children: React.ReactNode;
}) {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  const [showSplash, setShowSplash] = useState(true);
  const [exiting, setExiting] = useState(false);
  const [splashChecked, setSplashChecked] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeToSessionChanges();
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", restore);
    return () => {
      unsubscribe?.();
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  // Check whether the initial splash has already completed.
  useLayoutEffect(() => {
    try {
      const completed =
        sessionStorage.getItem(SPLASH_KEY) === "true";

      if (completed) {
        // Restore the session-only splash preference after hydration.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setShowSplash(false);
      }
    } catch {
      // Continue if sessionStorage is unavailable.
    }

    setSplashChecked(true);
  }, []);

  // Show the splash only on the first application load
  // in the current browser tab session.
  useEffect(() => {
    if (!splashChecked || !showSplash) {
      return;
    }

    let isMounted = true;
    let exitTimer: number | undefined;

    let minimumTimer: number | undefined;

    const minimumDisplayTime = new Promise<void>((resolve) => {
      minimumTimer = window.setTimeout(resolve, 700);
    });

    const pageReady = new Promise<void>((resolve) => {
      if (document.readyState === "complete") {
        resolve();
      } else {
        window.addEventListener(
          "load",
          () => resolve(),
          { once: true }
        );
      }
    });

    Promise.all([
      minimumDisplayTime,
      pageReady,
    ]).then(() => {
      if (!isMounted) return;

      setExiting(true);

      exitTimer = window.setTimeout(() => {
        if (!isMounted) return;

        try {
          sessionStorage.setItem(SPLASH_KEY, "true");
        } catch {
          // Continue if sessionStorage is unavailable.
        }

        setShowSplash(false);
      }, 500);
    });

    return () => {
      isMounted = false;

      if (minimumTimer !== undefined) {
        window.clearTimeout(minimumTimer);
      }

      if (exitTimer !== undefined) {
        window.clearTimeout(exitTimer);
      }
    };
  }, [splashChecked, showSplash]);

  // Keep the application rendered for Next.js navigation.
  const app = clientId ? (
    <GoogleOAuthProvider clientId={clientId}>
      {children}
    </GoogleOAuthProvider>
  ) : (
    children
  );

  return (
    <>
      {app}

      {(!splashChecked || showSplash) && (
        <OrnderSplashScreen exiting={exiting} />
      )}
    </>
  );
}
