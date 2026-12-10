
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Search,
  UserRound,
} from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import {
  getPrivacySettings,
  updatePrivacySettings,
} from "@/lib/api/settings";

import type { PrivacySettingsDto } from "@/lib/api/types";

type PrivacyKey = keyof PrivacySettingsDto;

const privacyOptions: {
  key: PrivacyKey;
  title: string;
  description: string;
  icon: typeof UserRound;
}[] = [
  {
    key: "is_profile_private",
    title: "Private account",
    description:
      "Make your profile private and limit the information other people can see.",
    icon: EyeOff,
  },
  {
    key: "show_in_search",
    title: "Show profile in search",
    description:
      "Allow other users to discover your profile through Ornder search.",
    icon: Search,
  },
  {
    key: "allow_profile_views",
    title: "Allow profile views",
    description:
      "Allow other users to open and view your public profile.",
    icon: Eye,
  },
];

export default function PrivacySettingsPage() {
  const [settings, setSettings] = useState<PrivacySettingsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<PrivacyKey | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let mounted = true;

    async function loadSettings() {
      try {
        const data = await getPrivacySettings();

        if (mounted) {
          setSettings(data);
        }
      } catch {
        if (mounted) {
          setError("Unable to load your privacy settings. Please try again.");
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

  async function handleToggle(key: PrivacyKey) {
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
      const updated = await updatePrivacySettings({
        [key]: newValue,
      });

      setSettings(updated);
      setSuccess("Your privacy settings have been saved.");
    } catch {
      setSettings((current) =>
        current ? { ...current, [key]: previousValue } : current
      );

      setError("Unable to save this change. Please try again.");
    } finally {
      setSaving(null);
    }
  }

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
          Privacy and security
        </p>

        <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">
          Privacy settings
        </h1>

        <p className="mt-2 text-sm leading-6 text-muted">
          Control how your profile appears and how other people discover
          and view your account on Ornder.
        </p>
      </div>

      {/* Settings */}
      <div className="mt-8 overflow-hidden rounded-2xl border border-theme bg-surface">
        {loading ? (
          <div className="flex items-center justify-center gap-3 p-10 text-sm text-muted">
            <OrnderSpinner size={22} label="Loading privacy settings" className="text-purple-500" />
            Loading privacy settings...
          </div>
        ) : settings ? (
          privacyOptions.map((option, index) => {
            const Icon = option.icon;
            const checked = settings[option.key];

            return (
              <div
                key={option.key}
                className={`flex items-center gap-4 p-5 ${
                  index !== privacyOptions.length - 1
                    ? "border-b border-theme"
                    : ""
                }`}
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-500/10 text-purple-500">
                  <Icon className="h-5 w-5" />
                </div>

                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-semibold text-foreground">
                    {option.title}
                  </h2>

                  <p className="mt-1 text-xs leading-5 text-muted">
                    {option.description}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  aria-label={option.title}
                  disabled={saving !== null}
                  onClick={() => handleToggle(option.key)}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    checked ? "bg-purple-600" : "bg-surface-elevated border border-theme"
                  }`}
                >
                  <span
                    className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
                      checked ? "left-6" : "left-1"
                    }`}
                  />
                </button>
              </div>
            );
          })
        ) : (
          <div className="p-6 text-sm text-muted">
            Privacy settings are currently unavailable.
          </div>
        )}
      </div>

      {/* Feedback */}
      {error && (
        <p className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-500">
          {error}
        </p>
      )}

      {success && (
        <p className="mt-4 rounded-xl border border-green-500/20 bg-green-500/10 p-4 text-sm text-green-600">
          {success}
        </p>
      )}

      {saving && (
        <p className="mt-3 text-xs text-muted">
          Saving your changes...
        </p>
      )}

      {/* Information */}
      <div className="mt-6 rounded-xl border border-purple-500/15 bg-purple-500/[0.05] p-4">
        <div className="flex gap-3">
          <UserRound className="mt-0.5 h-5 w-5 shrink-0 text-purple-500" />

          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Your privacy matters
            </h3>

            <p className="mt-1 text-xs leading-5 text-muted">
              Changes to your privacy settings may affect how your profile
              and posts appear to other people across Ornder.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
