"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { checkViewer, handOffViewer } from "@/lib/api/accounts";
import { fallbackSeconds, rateMessage } from "@/lib/api/rate-limit";
import { logout } from "@/lib/api/auth";
import { ApiError, transientReadDelay } from "@/lib/api/errors";
import { requireLogin } from "@/lib/api/session-client";
import { toast } from "@/lib/toast";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

const publicPages = new Set(["/", "/login", "/signup", "/forgot-password", "/reset-password", "/verify-email", "/help"]);

// Default to protected, including pages outside the dashboard route group.
export default function VerificationGate({ children }: { children: ReactNode }) {
  const path = usePathname();
  if (publicPages.has(path) || path.startsWith("/help/")) return children;
  return <VerifiedSession>{children}</VerifiedSession>;
}

function VerifiedSession({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<"checking" | "ready" | "retry">("checking");
  const [until, setUntil] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number | undefined;
    let failures = 0;
    function check() {
      void checkViewer(signal).then(me => {
        if (signal.aborted) return;
        if (!me?.id || typeof me.is_email_verified !== "boolean") throw new Error();
        if (!me.is_email_verified) {
          handOffViewer(me);
          router.replace("/verify-email");
          return;
        }
        setState("ready");
      }).catch(error => {
        if (signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) return requireLogin(false);
        if (error instanceof ApiError && error.status === 429) {
          const delay = (error.retryAfter ?? fallbackSeconds) * 1000;
          setUntil(Date.now() + delay);
          toast.warning(rateMessage);
          timer = window.setTimeout(check, Math.min(delay, 2147483647));
          return;
        }
        const backoff = transientReadDelay(error, ++failures, 1000, 2);
        if (backoff !== null) {
          timer = window.setTimeout(check, backoff);
          return;
        }
        setUntil(0);
        toast.error("Unable to check your session. Please try again.");
        setState("retry");
      });
    }
    check();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [router]);

  if (until && state !== "ready") return (
    <main className="mx-auto max-w-md p-6 text-foreground">
      <h1 className="font-semibold">Waiting to check your session</h1>
      <p className="my-3 text-sm text-muted">We will try again automatically at {new Date(until).toLocaleString()}.</p>
      <button className="underline" onClick={() => logout().catch(() => toast.error("Unable to sign out. Please try again."))}>Switch accounts</button>
    </main>
  );
  if (state === "checking") return <OrnderSpinner label="Checking your session" />;
  if (state === "retry") return <button className="m-6 underline" onClick={() => location.reload()}>Try again</button>;
  return children;
}
