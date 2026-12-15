"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { clearCachedMe, getMe, rememberVerifiedViewer } from "@/lib/api/accounts";
import { ApiError } from "@/lib/api/errors";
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
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void getMe(signal).then(me => {
      if (signal.aborted) return;
      if (!me?.id || typeof me.is_email_verified !== "boolean") throw new Error();
      if (!me.is_email_verified) {
        clearCachedMe();
        router.replace("/verify-email");
        return;
      }
      rememberVerifiedViewer(me);
      setState("ready");
    }).catch(error => {
      if (signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) return requireLogin(false);
      toast.error("Unable to check your session. Please try again.");
      setState("retry");
    });
    return () => controller.abort();
  }, [router]);

  if (state === "checking") return <OrnderSpinner label="Checking your session" />;
  if (state === "retry") return <button className="m-6 underline" onClick={() => location.reload()}>Try again</button>;
  return children;
}
