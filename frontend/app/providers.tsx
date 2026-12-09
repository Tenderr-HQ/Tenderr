
"use client";

import { GoogleOAuthProvider } from "@react-oauth/google";
import { useEffect, useState } from "react";

function OrnderSplashScreen({ exiting }: { exiting: boolean }) {
  return (
    <div
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#090611] transition-opacity duration-500 ease-in-out motion-reduce:transition-none ${
        exiting ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      aria-label="Loading Ornder"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center">
        <img
          src="/OrnderLogo.png"
          alt="Ornder"
          className="h-20 w-20 object-contain sm:w-44"
        />

        <div className="mt-10 h-9 w-9 animate-spin rounded-full border-[3px] border-purple-400/20 border-t-purple-500 border-r-fuchsia-400 motion-reduce:animate-none" />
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

  useEffect(() => {
    let isMounted = true;

    const minimumDisplayTime = new Promise<void>((resolve) => {
      window.setTimeout(resolve, 1500);
    });

    const pageReady = new Promise<void>((resolve) => {
      if (document.readyState === "complete") {
        resolve();
      } else {
        window.addEventListener("load", () => resolve(), { once: true });
      }
    });

    Promise.all([minimumDisplayTime, pageReady]).then(() => {
      if (!isMounted) return;

      setExiting(true);

      window.setTimeout(() => {
        if (isMounted) {
          setShowSplash(false);
        }
      }, 500);
    });

    return () => {
      isMounted = false;
    };
  }, []);

  const app = clientId ? (
    <GoogleOAuthProvider clientId={clientId}>
      {children}
    </GoogleOAuthProvider>
  ) : (
    children
  );

  if (!clientId) {
    console.error("Google OAuth Client ID is missing.");
  }

  return (
    <>
      {app}
      {showSplash && <OrnderSplashScreen exiting={exiting} />}
    </>
  );
}
