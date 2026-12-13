import Image from "next/image";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { ArrowLeft, CircleAlert, CircleCheck, Mail } from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

export const emailInputClass =
  "min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-4 text-base text-foreground outline-none transition focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/25 disabled:opacity-70";

const buttonClass =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-purple-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-65";

export function EmailFlowCard({ title, description, tone = "default", children }: {
  title: string;
  description: string;
  tone?: "default" | "loading" | "success" | "error";
  children?: ReactNode;
}) {
  const Icon = tone === "success" ? CircleCheck : tone === "error" ? CircleAlert : Mail;

  return (
    <div className="grid min-h-dvh place-items-center bg-background bg-[radial-gradient(ellipse_at_top,var(--primary-soft),transparent_65%)] px-4 py-8 sm:px-6">
      <section aria-labelledby="email-flow-title" className="w-full max-w-md overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-xl shadow-black/10">
        <div className="h-1 bg-gradient-to-r from-purple-700 via-violet-500 to-fuchsia-500" aria-hidden="true" />
        <div className="px-6 py-7 sm:px-9 sm:py-9">
          <div className="mb-8 flex items-center gap-2 text-base font-semibold text-foreground">
            <Image src="/OrnderLogo.png" alt="" width={32} height={32} />
            Ornder
          </div>
          <div role={tone === "error" ? "alert" : "status"} aria-atomic="true">
            <div className="mb-4 grid size-12 place-items-center rounded-2xl bg-[var(--primary-soft)] text-foreground">
              {tone === "loading" ? <OrnderSpinner size="sm" /> : <Icon size={22} aria-hidden="true" />}
            </div>
            <h1 id="email-flow-title" className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{title}</h1>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{description}</p>
          </div>
          {children && <div className="mt-6">{children}</div>}
        </div>
      </section>
    </div>
  );
}

export function EmailFlowButton({ pending, children, ...props }: ComponentProps<"button"> & { pending?: boolean }) {
  return (
    <button {...props} className={buttonClass} disabled={props.disabled || pending}>
      {pending && <OrnderSpinner size="sm" />}
      {children}
    </button>
  );
}

export function EmailFlowLink({ href, children, onNavigate }: {
  href: string;
  children: ReactNode;
  onNavigate?: ComponentProps<typeof Link>["onNavigate"];
}) {
  return <Link href={href} className={buttonClass} prefetch={false} onNavigate={onNavigate}>{children}</Link>;
}

export function BackToLogin() {
  return (
    <Link href="/login" className="mt-5 inline-flex min-h-10 items-center gap-2 rounded text-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[var(--primary)]">
      <ArrowLeft size={16} aria-hidden="true" /> Back to login
    </Link>
  );
}

export function EmailFlowError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-4 py-3 text-sm text-foreground">
      {children}
    </p>
  );
}
