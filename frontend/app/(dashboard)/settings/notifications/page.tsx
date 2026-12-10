
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  Mail,
  MessageCircle,
  Heart,
  Smartphone,
  Info,
} from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import {
  getNotificationSettings,
  updateNotificationSettings,
} from "@/lib/api/settings";

import type { NotificationSettingsDto } from "@/lib/api/types";

type NotificationKey = keyof NotificationSettingsDto;

const notificationOptions: {
  key: NotificationKey;
  title: string;
  description: string;
  icon: typeof Bell;
  category: "email" | "push";
}[] = [
  {
    key: "email_comments",
    title: "Comments",
    description: "Receive an email when someone comments on your posts.",
    icon: MessageCircle,
    category: "email",
  },
  {
    key: "email_letters",
    title: "Letters",
    description: "Receive an email when someone sends you a letter.",
    icon: Mail,
    category: "email",
  },
  {
    key: "email_digest",
    title: "Daily email digest",
    description:
      "Receive a daily summary of comments and letters instead of individual emails.",
    icon: Bell,
    category: "email",
  },
  {
    key: "push_comments",
    title: "Comments",
    description: "Get push notifications when someone comments on your posts.",
    icon: MessageCircle,
    category: "push",
  },
  {
    key: "push_letters",
    title: "Letters",
    description: "Get push notifications when someone sends you a letter.",
    icon: Mail,
    category: "push",
  },
];

export default function NotificationSettingsPage() {
  const [settings, setSettings] =
    useState<NotificationSettingsDto | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<NotificationKey | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let mounted = true;

    async function loadSettings() {
      try {
        const data = await getNotificationSettings();

        if (mounted) {
          setSettings(data);
        }
      } catch {
        if (mounted) {
          setError("Unable to load notification settings. Please try again.");
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    loadSettings();

    return () => {
      mounted = false;
    };
  }, []);

  async function handleToggle(key: NotificationKey) {
    if (!settings || saving) return;

    const previousValue = settings[key];
    const newValue = !previousValue;

    setSettings((current) =>
      current ? { ...current, [key]: newValue } : current
    );

    setSaving(key);
    setError("");
    setSuccess("");

    try {
      const updated = await updateNotificationSettings({
        [key]: newValue,
      });

      setSettings(updated);
      setSuccess("Your notification preferences have been saved.");
    } catch {
      setSettings((current) =>
        current ? { ...current, [key]: previousValue } : current
      );

      setError("Unable to save your changes. Please try again.");
    } finally {
      setSaving(null);
    }
  }

  const renderNotification = (
    option: (typeof notificationOptions)[number]
  ) => {
    if (!settings) return null;

    const Icon = option.icon;
    const checked = settings[option.key];

    const disabled =
      saving !== null ||
      (option.category === "email" &&
        option.key !== "email_digest" &&
        settings.email_digest);

    return (
      <div
        key={option.key}
        className="flex items-center gap-4 border-b border-theme p-5 last:border-b-0"
      >
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-500/10 text-purple-500">
          <Icon className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-foreground">
            {option.title}
          </h3>

          <p className="mt-1 text-xs leading-5 text-muted">
            {option.description}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={option.title}
          disabled={disabled}
          onClick={() => handleToggle(option.key)}
          className={`relative h-6 w-11 shrink-0 rounded-full transition ${
            checked
              ? "bg-purple-600"
              : "border border-theme bg-surface-elevated"
          } disabled:cursor-not-allowed disabled:opacity-40`}
        >
          <span
            className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
              checked ? "left-6" : "left-1"
            }`}
          />
        </button>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-3xl pb-10">
      {/* Back navigation */}
      <Link
        href="/settings"
        className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-foreground"
      >
        <ArrowLeft size={17} />
        Back to settings
      </Link>

      {/* Heading */}
      <div className="mt-7">
        <p className="text-sm font-medium text-purple-500">
          Stay connected
        </p>

        <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">
          Notifications
        </h1>

        <p className="mt-2 text-sm leading-6 text-muted">
          Choose how you want Ornder to keep you updated.
          You are in control of your notifications.
        </p>
      </div>

      {loading ? (
        <div className="mt-8 flex items-center justify-center gap-3 rounded-2xl border border-theme bg-surface p-10 text-sm text-muted">
          <OrnderSpinner size={22} label="Loading notification settings" className="text-purple-500" />
          Loading notification preferences...
        </div>
      ) : settings ? (
        <>
          {/* Email notifications */}
          <section className="mt-8">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-500">
                <Mail className="h-5 w-5" />
              </div>

              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Email notifications
                </h2>
                <p className="text-xs text-muted">
                  Updates delivered to your email address.
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-theme bg-surface">
              {notificationOptions
                .filter((option) => option.category === "email")
                .map(renderNotification)}
            </div>

            {settings.email_digest && (
              <p className="mt-3 text-xs text-muted">
                Individual email notifications are disabled while Daily
                Digest is active.
              </p>
            )}
          </section>

          {/* Push notifications */}
          <section className="mt-9">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-500">
                <Smartphone className="h-5 w-5" />
              </div>

              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Push notifications
                </h2>
                <p className="text-xs text-muted">
                  Notifications delivered to your device.
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-theme bg-surface">
              {notificationOptions
                .filter((option) => option.category === "push")
                .map(renderNotification)}
            </div>
          </section>

          {/* In-app notifications */}
          <section className="mt-9">
            <div className="rounded-2xl border border-purple-500/15 bg-purple-500/[0.05] p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-500/10 text-purple-500">
                  <Heart className="h-5 w-5" />
                </div>

                <div className="flex-1">
                  <h3 className="text-sm font-semibold text-foreground">
                    In-app notifications
                  </h3>

                  <p className="mt-1 text-xs leading-5 text-muted">
                    In-app notifications are always enabled so you can
                    stay informed while using Ornder.
                  </p>

                  <span className="mt-3 inline-flex items-center gap-2 rounded-full bg-green-500/10 px-3 py-1 text-[11px] font-medium text-green-600">
                    <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
                    Always active
                  </span>
                </div>
              </div>
            </div>
          </section>
        </>
      ) : (
        <div className="mt-8 rounded-2xl border border-theme bg-surface p-6 text-sm text-muted">
          Notification settings are currently unavailable.
        </div>
      )}

      {/* Feedback */}
      {error && (
        <div className="mt-5 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-500">
          {error}
        </div>
      )}

      {success && (
        <div className="mt-5 rounded-xl border border-green-500/20 bg-green-500/10 p-4 text-sm text-green-600">
          {success}
        </div>
      )}

      {saving && (
        <p className="mt-3 text-xs text-muted">
          Saving your changes...
        </p>
      )}

      {/* Information */}
      <div className="mt-6 flex gap-3 rounded-xl border border-theme bg-surface p-4">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted" />

        <p className="text-xs leading-5 text-muted">
          Your notification preferences are saved to your account and
          apply across supported Ornder devices.
        </p>
      </div>
    </div>
  );
}
