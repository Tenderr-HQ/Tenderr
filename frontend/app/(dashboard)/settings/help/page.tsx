
"use client";

import { reportFailure } from "@/lib/toast";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  LifeBuoy,
  Mail,
  HelpCircle,
  FileText,
  ShieldCheck,
  Phone,
  ExternalLink,
  AlertTriangle,
} from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import { getHelpSupport } from "@/lib/api/settings";
import type { HelpSupportDto } from "@/lib/api/types";

function resourceUrl(value?: string | null) {
  if (value && /^(?:https?:\/\/|\/(?![\\/]))/i.test(value) && !/[\u0000-\u001f]/.test(value)) return value;
}

export default function HelpSupportPage() {
  const [data, setData] = useState<HelpSupportDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;

    async function loadHelpSupport() {
      try {
        const response = await getHelpSupport();

        if (mounted) {
          setData(response);
        }
      } catch {
        if (mounted) {
          reportFailure(setError, "Unable to load help and support information. Please try again.");
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    loadHelpSupport();

    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-3xl pb-10">
      <Link
        href="/settings"
        className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-foreground"
      >
        <ArrowLeft size={17} />
        Back to settings
      </Link>

      <div className="mt-7">
        <p className="text-sm font-medium text-purple-400">
          We&apos;re here to help
        </p>

        <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">
          Help & Support
        </h1>

        <p className="mt-2 text-sm leading-6 text-muted">
          Find answers, contact our support team, and access important
          resources whenever you need them.
        </p>
      </div>

      {loading ? (
        <div className="mt-8 flex items-center justify-center gap-3 rounded-2xl border border-theme bg-surface p-10 text-sm text-muted">
          <OrnderSpinner size={22} label="Loading help resources" className="text-purple-400" />
          Loading support information...
        </div>
      ) : error ? (
        <button type="button" className="my-4 font-semibold text-purple-500 underline" onClick={() => window.location.reload()}>Try again</button>
      ) : data ? (
        <>
          {/* Contact support */}
          <section className="mt-8">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-400">
                <LifeBuoy className="h-5 w-5" />
              </div>

              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Contact support
                </h2>
                <p className="text-xs text-muted">
                  Need assistance? Get in touch with us.
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-theme bg-surface p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-400">
                  <Mail className="h-5 w-5" />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">
                    Email support
                  </p>
                  <p className="mt-1 break-all text-xs text-muted">
                    {data.support_email}
                  </p>
                </div>
              </div>

              <a
                href={`mailto:${data.support_email}`}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-purple-700"
              >
                <Mail className="h-4 w-4" />
                Send us an email
              </a>
            </div>
          </section>

          {/* Help resources */}
          <section className="mt-9">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-400">
                <HelpCircle className="h-5 w-5" />
              </div>

              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Helpful resources
                </h2>
                <p className="text-xs text-muted">
                  Find answers and learn more about Ornder.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <a
                href={resourceUrl(data.faq_url)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-4 rounded-2xl border border-theme bg-surface p-5 transition hover:border-purple-500/40"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-400">
                  <HelpCircle className="h-5 w-5" />
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-foreground">
                    Frequently asked questions
                  </h3>
                  <p className="mt-1 text-xs text-muted">
                    Find answers to common questions.
                  </p>
                </div>

                <ExternalLink className="h-4 w-4 shrink-0 text-muted" />
              </a>

              <a
                href={resourceUrl(data.terms_url)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-4 rounded-2xl border border-theme bg-surface p-5 transition hover:border-purple-500/40"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-400">
                  <FileText className="h-5 w-5" />
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-foreground">
                    Terms of service
                  </h3>
                  <p className="mt-1 text-xs text-muted">
                    Understand the terms of using Ornder.
                  </p>
                </div>

                <ExternalLink className="h-4 w-4 shrink-0 text-muted" />
              </a>

              <a
                href={resourceUrl(data.privacy_url)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-4 rounded-2xl border border-theme bg-surface p-5 transition hover:border-purple-500/40"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-400">
                  <ShieldCheck className="h-5 w-5" />
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-foreground">
                    Privacy policy
                  </h3>
                  <p className="mt-1 text-xs text-muted">
                    Learn how your personal information is handled.
                  </p>
                </div>

                <ExternalLink className="h-4 w-4 shrink-0 text-muted" />
              </a>
            </div>
          </section>

          {/* Crisis resources */}
          <section className="mt-9">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10 text-red-400">
                <AlertTriangle className="h-5 w-5" />
              </div>

              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Crisis support
                </h2>
                <p className="text-xs text-muted">
                  Support resources available in different regions.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-red-500/20 bg-surface p-5">
              <p className="text-sm leading-6 text-muted">
                If you or someone you know is going through a difficult
                situation, these resources may help you find support.
              </p>

              {data.crisis_resources.length > 0 ? (
                <div className="mt-5 space-y-3">
                  {data.crisis_resources.map((resource, index) => (
                    <div
                      key={`${resource.name}-${index}`}
                      className="rounded-xl border border-theme bg-background p-4"
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-500/10 text-red-400">
                          <Phone className="h-4 w-4" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-semibold text-foreground">
                            {resource.name}
                          </h3>

                          <p className="mt-1 text-xs text-muted">
                            {resource.region}
                          </p>

                          {resource.phone && (
                            <a
                              href={`tel:${resource.phone}`}
                              className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-purple-400 hover:text-purple-300"
                            >
                              <Phone className="h-3.5 w-3.5" />
                              {resource.phone}
                            </a>
                          )}

                          {resource.url && (
                            <a
                              href={resourceUrl(resource.url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-2 flex items-center gap-1 text-xs text-muted transition hover:text-purple-400"
                            >
                              Visit resource
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-muted">
                  No crisis resources are currently available.
                </p>
              )}
            </div>
          </section>
        </>
      ) : (
        <div className="mt-8 rounded-2xl border border-theme bg-surface p-6 text-sm text-muted">
          Help and support information is currently unavailable.
        </div>
      )}

      <div className="mt-6 flex gap-3 rounded-xl border border-theme bg-surface p-4">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-muted" />

        <p className="text-xs leading-5 text-muted">
          Your wellbeing matters to us. Ornder provides access to
          support resources, but it is not a replacement for
          professional or emergency assistance.
        </p>
      </div>
    </div>
  );
}
