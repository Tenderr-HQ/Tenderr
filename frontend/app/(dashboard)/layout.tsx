"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import DashboardLayout from "@/components/layout/DashboardLayout";
import AppearanceInitializer from "@/components/AppearanceInitializer";
import OrnderSpinner from "@/components/ui/OrnderSpinner";
import { getCachedMe } from "@/lib/api/accounts";
import { ApiError } from "@/lib/api/errors";
import { requireLogin } from "@/lib/api/session-client";
import { toast } from "@/lib/toast";

// This layout renders no private data before Django validates the session.
// The /api/ request also receives the narrow refresh cookie on direct page loads.
export default function DashboardRootLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<"checking" | "ready" | "retry">("checking");
  useEffect(() => {
    let active = true;
    void getCachedMe().then(me => {
      if (!active) return;
      if (!me?.id || typeof me.is_email_verified !== "boolean") throw new Error();
      if (!me.is_email_verified) router.replace("/verify-email");
      else setState("ready");
    }).catch(error => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 401) return requireLogin(false);
      toast.error("Unable to check your session. Please try again.");
      setState("retry");
    });
    return () => { active = false; };
  }, [router]);

  if (state === "checking") return <OrnderSpinner label="Checking your session" />;
  if (state === "retry") return <button className="m-6 underline" onClick={() => location.reload()}>Try again</button>;
  return <><AppearanceInitializer /><DashboardLayout>{children}</DashboardLayout></>;
}
