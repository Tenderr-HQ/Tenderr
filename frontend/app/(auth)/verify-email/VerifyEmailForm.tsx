"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { EmailFlowButton, EmailFlowCard, EmailFlowLink } from "@/components/auth/EmailFlowCard";
import OrnderSpinner from "@/components/ui/OrnderSpinner";
import { clearCachedMe, getMe, checkViewer, handOffViewer } from "@/lib/api/accounts";
import { logout, resendVerificationEmail, verifyEmail } from "@/lib/api/auth";
import { fallbackSeconds, verificationInterval, rateMessage } from "@/lib/api/rate-limit";
import { ApiError, toApiError, transientReadDelay } from "@/lib/api/errors";
import type { MeDto } from "@/lib/api/types";
import { toast } from "@/lib/toast";

type LinkState = "none" | "verified" | "invalid" | "unavailable";
type View = { status: "checking" | "waiting" | "signed-out" | "retry" | "paused" | "complete"; me?: MeDto };
const success = "Email verified successfully.";

function masked(email: string) {
  const [name, domain] = (email || "").split("@");
  if (!name || !domain) return "your email address";
  return name[0] + "***@" + domain[0] + "***" + (domain.includes(".") ? domain.slice(domain.lastIndexOf(".")) : "");
}

async function currentUser(signal?: AbortSignal, reuse = false) {
  try {
    const me = await (signal && reuse ? checkViewer(signal) : getMe(signal));
    if (!me?.id || typeof me.is_email_verified !== "boolean") throw new Error("Invalid verification status");
    return me;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return undefined;
    throw error;
  }
}

// A public email link never authenticates this browser. Snapshot the session
// independently so only a confirmed transition for that viewer can auto-continue.
async function consumeLink(token: string) {
  const before = await currentUser().catch(() => undefined);
  try {
    await verifyEmail(token);
    return { before, link: "verified" as const };
  } catch (error) {
    return { before, link: toApiError(error).status === 400 ? "invalid" as const : "unavailable" as const };
  }
}

export default function VerifyEmailForm() {
  const token = useSearchParams().get("token")?.trim() ?? "";
  return <VerificationFlow key={token} token={token} />;
}

function VerificationFlow({ token }: { token: string }) {
  const router = useRouter();
  const linkRequest = useRef<ReturnType<typeof consumeLink> | null>(null);
  const [link, setLink] = useState<LinkState>("none");
  const [view, setView] = useState<View>({ status: "checking" });
  const [attempt, setAttempt] = useState(0);
  const [resending, setResending] = useState(false);
  const [limitedUntil, setLimitedUntil] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const sending = useRef(false);
  const switching = useRef(false);
  const expectedId = useRef<string | undefined>(undefined);
  const recheck = useRef<() => void>(() => {});
  const stop = useRef<() => void>(() => {});
  const cooldownEnd = useRef(0);

  useEffect(() => {
    let stopped = false;
    let busy = false;
    let timer: number | undefined;
    let failures = 0;
    let warned = false;
    let retryAt = 0;
    let checks = 0;
    let channel: BroadcastChannel | undefined;
    let outcome: LinkState = "none";
    const controller = new AbortController();

    function finish() {
      stopped = true;
      window.clearTimeout(timer);
      controller.abort();
      channel?.close();
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("ornder:session-change", finish);
    }
    stop.current = finish;

    function schedule(ms: number) {
      window.clearTimeout(timer);
      if (!stopped && !document.hidden) timer = window.setTimeout(check, Math.min(ms, 2147483647));
    }

    function wake() {
      window.clearTimeout(timer);
      if (!document.hidden && !busy && !stopped) void check();
    }
    recheck.current = wake;

    async function check() {
      if (stopped || busy || document.hidden) return;
      if (retryAt > Date.now()) return schedule(retryAt - Date.now());
      busy = true;
      try {
        const me = await currentUser(controller.signal, !checks && !token);
        if (stopped) return;
        if (!me || (expectedId.current && expectedId.current !== me.id)) {
          finish();
          clearCachedMe();
          if (expectedId.current && !me) toast.warning("Your session expired. Please sign in again.");
          if (!me && outcome === "verified") toast.success(success);
          if (me) window.location.replace("/verify-email");
          else setView({ status: "signed-out" });
          return;
        }
        if (me.is_email_verified) {
          const transitioned = expectedId.current === me.id;
          if (transitioned) channel?.postMessage("check");
          finish();
          handOffViewer(me);
          if (transitioned || outcome === "verified") toast.success(success);
          if (!token || transitioned) {
            router.replace("/home");
          } else {
            // The link response has no identity. A pre-existing verified
            // session may belong to someone else, so offer an explicit choice.
            setView({ status: "complete", me });
          }
          return;
        }
        if (!checks && outcome === "verified") toast.info("Link accepted. This account is still awaiting verification.");
        failures = 0;
        warned = false;
        expectedId.current = me.id;
        setView({ status: "waiting", me });
        setLimitedUntil(0);
        checks++;
        retryAt = Date.now() + verificationInterval;
        schedule(verificationInterval);
      } catch (error) {
        if (stopped) return;
        const throttled = error instanceof ApiError && error.isRateLimited;
        const delay = throttled
          ? (error.retryAfter ?? fallbackSeconds) * 1000
          : transientReadDelay(error, ++failures, verificationInterval, 4);
        if (delay === null) {
          finish();
          setLimitedUntil(0);
          setView({ status: "paused" });
          toast.error("Unable to check your session. Please try again.");
          return;
        }
        retryAt = Date.now() + delay;
        if (throttled) {
          if (!warned) toast.warning(rateMessage);
          warned = true;
          setLimitedUntil(retryAt);
        } else {
          setLimitedUntil(0);
          if (failures === 1) toast.warning("Unable to check verification right now. We'll retry automatically.");
        }
        if (!expectedId.current) setView({ status: "retry" });
        schedule(delay);
      } finally { busy = false; }
    }

    window.addEventListener("ornder:session-change", finish);
    async function start() {
      if (token) {
        linkRequest.current ??= consumeLink(token);
        const result = await linkRequest.current;
        if (stopped) return;
        outcome = result.link;
        if (result.before?.is_email_verified === false) expectedId.current = result.before.id;
        setLink(outcome);
        if (outcome === "invalid") toast.error("Invalid or expired verification link.");
        else if (outcome === "unavailable") toast.error("Unable to verify your email. Please try again.");
      }
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel("ornder-email-verification");
        channel.onmessage = wake;
      }
      document.addEventListener("visibilitychange", wake);
      window.addEventListener("focus", wake);
      wake();
    }
    void start();
    return finish;
  }, [attempt, router, token]);

  useEffect(() => {
    if (!remaining) return;
    const id = window.setTimeout(() => setRemaining(Math.max(0, Math.ceil((cooldownEnd.current - Date.now()) / 1000))), 1000);
    return () => window.clearTimeout(id);
  }, [remaining]);

  async function resend() {
    if (sending.current || switching.current || cooldownEnd.current > Date.now()) return;
    sending.current = true;
    setResending(true);
    let seconds = 60;
    try {
      const outcome = await resendVerificationEmail();
      if (switching.current) return;
      if (outcome === "sent") toast.success("Verification email requested. Check your inbox.");
      else recheck.current();
    } catch (error) {
      const { status, retryAfter } = toApiError(error);
      if (status === 429) {
        seconds = Math.max(seconds, retryAfter ?? 60);
        toast.warning("Too many requests. Please wait before requesting another email.");
      } else if (status === 401) {
        recheck.current();
      } else toast.error("We couldn't send a new link. Please try again.");
    } finally {
      cooldownEnd.current = Date.now() + seconds * 1000;
      setRemaining(seconds);
      sending.current = false;
      setResending(false);
    }
  }

  async function switchAccount() {
    if (switching.current) return;
    switching.current = true;
    setLeaving(true);
    stop.current();
    try { await logout(); }
    catch {
      toast.error("Unable to sign out. Please try again.");
      switching.current = false;
      setLeaving(false);
      setAttempt(n => n + 1);
    }
  }

  if (view.status === "checking") {
    return <EmailFlowCard title={token ? "Verifying your email" : "Checking your session"} description="Please wait a moment." tone="loading" />;
  }

  const waiting = view.status === "waiting";
  const verifiedLink = link === "verified";
  const title = waiting ? "Verify your email" : verifiedLink ? "Email verified" : "Email verification";
  const description = waiting
    ? "Check the inbox for " + masked(view.me?.email ?? "") + ". Open your Ornder verification link on any device. This page will continue automatically once this account is verified."
    : view.status === "paused" ? "Check your session again or switch accounts."
    : view.status === "retry" ? "Keep this page open while we reconnect."
    : view.status === "complete" ? "You are signed in as " + masked(view.me?.email ?? "") + "."
    : verifiedLink ? "Sign in to use Ornder on this device. If you have a verification page open elsewhere, it will continue automatically."
    : "Sign in to check your account or request a new verification link.";

  return (
    <EmailFlowCard title={title} description={description} tone={verifiedLink && !waiting ? "success" : "default"}>
      <div className="space-y-4">
        {view.status === "paused" && <EmailFlowButton type="button" onClick={() => {
          setView({ status: "checking" });
          setAttempt(n => n + 1);
        }}>Check session again</EmailFlowButton>}
        {!!limitedUntil && <p className="text-sm text-muted">Verification checks resume at {new Date(limitedUntil).toLocaleString()}.</p>}
        {waiting && <>
          <div role="status" className="flex items-center gap-2 text-sm text-muted">
            <OrnderSpinner size="sm" label="Waiting" /> Waiting for verification
          </div>
          <EmailFlowButton type="button" pending={resending} disabled={remaining > 0 || leaving} onClick={resend}>
            {remaining ? "Resend in " + remaining + "s" : "Resend verification email"}
          </EmailFlowButton>
        </>}
        {link === "unavailable" && <EmailFlowButton type="button" onClick={() => {
          linkRequest.current = null;
          setView({ status: "checking" });
          setAttempt(n => n + 1);
        }}>Try link again</EmailFlowButton>}
        {view.status === "complete" && <EmailFlowLink href="/home">Continue to Ornder</EmailFlowLink>}
        {view.status === "signed-out" ? <EmailFlowLink href="/login">Go to login</EmailFlowLink> :
          <button type="button" disabled={leaving || resending} onClick={switchAccount}
            className="min-h-11 w-full text-sm font-medium text-foreground underline underline-offset-4 disabled:opacity-60">
            Back to login or switch accounts
          </button>}
      </div>
    </EmailFlowCard>
  );
}
