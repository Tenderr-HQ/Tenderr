
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Languages,
  Check,
  Info,
} from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import {
  getLanguageSettings,
  updateLanguageSettings,
} from "@/lib/api/settings";

import type {
  LanguageCode,
  LanguageSettingsDto,
} from "@/lib/api/types";

const languages: {
  value: LanguageCode;
  label: string;
  native: string;
  description: string;
  direction?: "rtl" | "ltr";
}[] = [
  {
    value: "en",
    label: "English",
    native: "English",
    description: "Use Ornder in English.",
  },
  {
    value: "ar",
    label: "Arabic",
    native: "العربية",
    description: "Use Ornder in Arabic.",
    direction: "rtl",
  },
  {
    value: "es",
    label: "Spanish",
    native: "Español",
    description: "Usa Ornder en español.",
  },
  {
    value: "fr",
    label: "French",
    native: "Français",
    description: "Utilisez Ornder en français.",
  },
  {
    value: "pt",
    label: "Portuguese",
    native: "Português",
    description: "Use o Ornder em português.",
  },
  {
    value: "sw",
    label: "Swahili",
    native: "Kiswahili",
    description: "Tumia Ornder kwa Kiswahili.",
  },
];

export default function LanguageSettingsPage() {
  const [settings, setSettings] =
    useState<LanguageSettingsDto | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let mounted = true;

    async function loadLanguageSettings() {
      try {
        const data = await getLanguageSettings();

        if (mounted) {
          setSettings(data);
        }
      } catch {
        if (mounted) {
          setError(
            "Unable to load your language preference. Please try again."
          );
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    loadLanguageSettings();

    return () => {
      mounted = false;
    };
  }, []);

  async function handleLanguageChange(language: LanguageCode) {
    if (!settings || saving || settings.language === language) return;

    const previousSettings = settings;

    setSettings({ language });
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await updateLanguageSettings(language);

      setSettings(response);
      setSuccess("Your language preference has been saved.");
    } catch {
      setSettings(previousSettings);
      setError("Unable to save your language preference. Please try again.");
    } finally {
      setSaving(false);
    }
  }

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
          Speak your language
        </p>

        <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">
          Language
        </h1>

        <p className="mt-2 text-sm leading-6 text-muted">
          Choose your preferred language for using Ornder.
        </p>
      </div>

      {loading ? (
        <div className="mt-8 flex items-center justify-center gap-3 rounded-2xl border border-theme bg-surface p-10 text-sm text-muted">
          <OrnderSpinner size={22} label="Loading language settings" className="text-purple-400" />
          Loading language preferences...
        </div>
      ) : settings ? (
        <section className="mt-8">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-400">
              <Languages className="h-5 w-5" />
            </div>

            <div>
              <h2 className="text-base font-semibold text-foreground">
                Available languages
              </h2>
              <p className="text-xs text-muted">
                Select your preferred language.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {languages.map((language) => {
              const selected = settings.language === language.value;

              return (
                <button
                  key={language.value}
                  type="button"
                  disabled={saving}
                  onClick={() => handleLanguageChange(language.value)}
                  className={`flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    selected
                      ? "border-purple-500 bg-purple-500/[0.08]"
                      : "border-theme bg-surface hover:border-purple-500/40"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-foreground">
                        {language.label}
                      </h3>

                      {language.value === "ar" && (
                        <span className="rounded-full bg-purple-500/10 px-2 py-0.5 text-[10px] font-medium text-purple-400">
                          RTL
                        </span>
                      )}
                    </div>

                    <p
                      dir={language.direction || "ltr"}
                      className="mt-1 text-sm text-muted"
                    >
                      {language.native}
                    </p>

                    <p className="mt-2 text-xs text-muted">
                      {language.description}
                    </p>
                  </div>

                  {selected && (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-purple-600 text-white">
                      <Check size={14} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      ) : (
        <div className="mt-8 rounded-2xl border border-theme bg-surface p-6 text-sm text-muted">
          Language settings are currently unavailable.
        </div>
      )}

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
        <p className="mt-3 flex items-center gap-2 text-xs text-muted">
          <OrnderSpinner size={16} label="Saving language preference" className="text-current" />
          Saving your language preference...
        </p>
      )}

      <div className="mt-6 flex gap-3 rounded-xl border border-theme bg-surface p-4">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted" />

        <p className="text-xs leading-5 text-muted">
          Your language preference is saved to your account. Ornder&apos;s
          internationalization provider will use this preference to apply
          translations across the interface.
        </p>
      </div>
    </div>
  );
}
