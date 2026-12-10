
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Monitor,
  Sun,
  Moon,
  Type,
  Eye,
  Check,
  Info,
} from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import {
  getAppearanceSettings,
  updateAppearanceSettings,
} from "@/lib/api/settings";

import type {
  AppearanceSettingsDto,
  Theme,
  FontSize,
} from "@/lib/api/types";

type AppearanceKey = keyof AppearanceSettingsDto;

const themes: {
  value: Theme;
  label: string;
  description: string;
  icon: typeof Sun;
}[] = [
  {
    value: "light",
    label: "Light",
    description: "A bright and clean appearance.",
    icon: Sun,
  },
  {
    value: "dark",
    label: "Dark",
    description: "A darker appearance that's easier on the eyes in low light.",
    icon: Moon,
  },
  {
    value: "system",
    label: "System",
    description: "Follow your device's appearance settings.",
    icon: Monitor,
  },
];

const fontSizes: {
  value: FontSize;
  label: string;
  sample: string;
}[] = [
  {
    value: "small",
    label: "Small",
    sample: "Aa",
  },
  {
    value: "medium",
    label: "Medium",
    sample: "Aa",
  },
  {
    value: "large",
    label: "Large",
    sample: "Aa",
  },
];

function applyAppearance(settings: AppearanceSettingsDto) {
  const root = document.documentElement;

  root.dataset.theme = settings.theme;
  root.dataset.fontSize = settings.font_size;
  root.dataset.reduceMotion = String(settings.reduce_motion);

  localStorage.setItem(
    "Ornder-appearance-settings",
    JSON.stringify(settings)
  );
}

export default function AppearanceSettingsPage() {
  const [settings, setSettings] =
    useState<AppearanceSettingsDto | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<AppearanceKey | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let mounted = true;

    async function loadSettings() {
      try {
        const data = await getAppearanceSettings();

        if (mounted) {
          setSettings(data);
          applyAppearance(data);
        }
      } catch {
        if (mounted) {
          setError(
            "Unable to load appearance settings. Please try again."
          );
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

  async function saveSetting(
    key: AppearanceKey,
    value: AppearanceSettingsDto[AppearanceKey]
  ) {
    if (!settings || saving) return;

    const previousSettings = settings;

    const updatedSettings = {
      ...settings,
      [key]: value,
    } as AppearanceSettingsDto;

    // Apply immediately for a responsive experience.
    setSettings(updatedSettings);
    applyAppearance(updatedSettings);

    setSaving(key);
    setError("");
    setSuccess("");

    try {
      const patch: Partial<AppearanceSettingsDto> = {
        [key]: value,
      };

      const response = await updateAppearanceSettings(patch);

      setSettings(response);
      applyAppearance(response);

      setSuccess("Your appearance preferences have been saved.");
    } catch {
      // Restore the previous preference if saving fails.
      setSettings(previousSettings);
      applyAppearance(previousSettings);

      setError("Unable to save your changes. Please try again.");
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
        <p className="text-sm font-medium text-purple-400">
          Make Ornder yours
        </p>

        <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">
          Appearance
        </h1>

        <p className="mt-2 text-sm leading-6 text-muted">
          Customize how Ornder looks and feels when you use it.
        </p>
      </div>

      {loading ? (
        <div className="mt-8 flex items-center justify-center gap-3 rounded-2xl border border-theme bg-surface p-10 text-sm text-muted">
          <OrnderSpinner size={22} label="Loading appearance settings" className="text-purple-400" />
          Loading appearance settings...
        </div>
      ) : settings ? (
        <>
          {/* Theme */}
          <section className="mt-8">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-400">
                <Monitor className="h-5 w-5" />
              </div>

              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Theme
                </h2>
                <p className="text-xs text-muted">
                  Choose how Ornder appears on your device.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {themes.map((theme) => {
                const Icon = theme.icon;
                const selected = settings.theme === theme.value;

                return (
                  <button
                    key={theme.value}
                    type="button"
                    disabled={saving !== null}
                    onClick={() => saveSetting("theme", theme.value)}
                    className={`relative rounded-2xl border p-5 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
                      selected
                        ? "border-purple-500 bg-purple-500/[0.08]"
                        : "border-theme bg-surface hover:border-purple-500/40"
                    }`}
                  >
                    {selected && (
                      <span className="absolute right-4 top-4 flex h-5 w-5 items-center justify-center rounded-full bg-purple-600 text-white">
                        <Check size={12} />
                      </span>
                    )}

                    <Icon className="mb-4 h-6 w-6 text-purple-400" />

                    <h3 className="text-sm font-semibold text-foreground">
                      {theme.label}
                    </h3>

                    <p className="mt-1 text-xs leading-5 text-muted">
                      {theme.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Font size */}
          <section className="mt-9">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-400">
                <Type className="h-5 w-5" />
              </div>

              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Font size
                </h2>
                <p className="text-xs text-muted">
                  Adjust text size for comfortable reading.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {fontSizes.map((font) => {
                const selected = settings.font_size === font.value;

                return (
                  <button
                    key={font.value}
                    type="button"
                    disabled={saving !== null}
                    onClick={() => saveSetting("font_size", font.value)}
                    className={`rounded-2xl border p-5 transition disabled:cursor-not-allowed disabled:opacity-60 ${
                      selected
                        ? "border-purple-500 bg-purple-500/[0.08]"
                        : "border-theme bg-surface hover:border-purple-500/40"
                    }`}
                  >
                    <span
                      className={`block font-semibold text-foreground ${
                        font.value === "small"
                          ? "text-lg"
                          : font.value === "medium"
                            ? "text-2xl"
                            : "text-3xl"
                      }`}
                    >
                      {font.sample}
                    </span>

                    <span className="mt-2 block text-xs text-muted">
                      {font.label}
                    </span>

                    {selected && (
                      <span className="mt-3 inline-flex items-center gap-1 text-xs text-purple-400">
                        <Check size={13} />
                        Selected
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <p className="mt-3 text-xs leading-5 text-muted">
              Your selected font size also controls the reading size of posts.
            </p>
          </section>

          {/* Accessibility */}
          <section className="mt-9">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-400">
                <Eye className="h-5 w-5" />
              </div>

              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Accessibility
                </h2>
                <p className="text-xs text-muted">
                  Adjust motion effects across the interface.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-theme bg-surface p-5">
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-foreground">
                  Reduce motion
                </h3>

                <p className="mt-1 text-xs leading-5 text-muted">
                  Reduce animations and movement throughout the interface.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={settings.reduce_motion}
                aria-label="Reduce motion"
                disabled={saving !== null}
                onClick={() =>
                  saveSetting(
                    "reduce_motion",
                    !settings.reduce_motion
                  )
                }
                className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                  settings.reduce_motion
                    ? "bg-purple-600"
                    : "bg-gray-500"
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <span
                  className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
                    settings.reduce_motion ? "left-6" : "left-1"
                  }`}
                />
              </button>
            </div>
          </section>
        </>
      ) : (
        <div className="mt-8 rounded-2xl border border-theme bg-surface p-6 text-sm text-muted">
          Appearance settings are currently unavailable.
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="mt-5 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-500">
          {error}
        </div>
      )}

      {/* Success */}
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
          Your preferences are saved to your account and restored when you
          reopen Ornder. Font-size preferences also apply to post content.
        </p>
      </div>
    </div>
  );
}
