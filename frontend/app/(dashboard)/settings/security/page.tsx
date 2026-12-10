
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ShieldCheck,
  Smartphone,
  Mail,
  Info,
  LockKeyhole,
} from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import {
  getSecuritySettings,
  updateSecuritySettings,
} from "@/lib/api/settings";

import type { SecuritySettingsDto } from "@/lib/api/types";

type SecurityKey = keyof SecuritySettingsDto;

type SecurityToggleProps = {
  settings: SecuritySettingsDto;
  saving: SecurityKey | null;
  settingKey: SecurityKey;
  title: string;
  description: string;
  icon: typeof ShieldCheck;
  onToggle: (key: SecurityKey) => void;
};

function SecurityToggle({
  settings,
  saving,
  settingKey,
  title,
  description,
  icon: Icon,
  onToggle,
}: SecurityToggleProps) {
  const enabled = settings[settingKey];

  return (
    <div className="flex items-center gap-4 border-b border-theme p-5 last:border-b-0">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-500/10 text-purple-500">
        <Icon className="h-5 w-5" />
      </div>

      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        <p className="mt-1 text-xs leading-5 text-muted">{description}</p>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={title}
        disabled={saving !== null}
        onClick={() => onToggle(settingKey)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
          enabled ? "bg-purple-600" : "bg-surface-elevated border border-theme"
        } disabled:cursor-not-allowed disabled:opacity-50`}
      >
        <span
          className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
            enabled ? "left-6" : "left-1"
          }`}
        />
      </button>
    </div>
  );
}

export default function SecuritySettingsPage() {
  const [settings, setSettings] = useState<SecuritySettingsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<SecurityKey | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let mounted = true;

    async function loadSettings() {
      try {
        const data = await getSecuritySettings();

        if (mounted) {
          setSettings(data);
        }
      } catch {
        if (mounted) {
          setError("Unable to load security settings. Please try again.");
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

  async function handleToggle(key: SecurityKey) {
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
      const patch: Partial<SecuritySettingsDto> = {
        [key]: newValue,
      };

      const updated = await updateSecuritySettings(patch);

      setSettings(updated);
      setSuccess("Your security preferences have been saved.");
    } catch {
      setSettings((current) =>
        current ? { ...current, [key]: previousValue } : current
      );

      setError("Unable to save your changes. Please try again.");
    } finally {
      setSaving(null);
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
        <p className="text-sm font-medium text-purple-500">
          Protect your account
        </p>

        <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">
          Security
        </h1>

        <p className="mt-2 text-sm leading-6 text-muted">
          Manage your account security preferences and login alerts.
        </p>
      </div>

      {loading ? (
        <div className="mt-8 flex items-center justify-center gap-3 rounded-2xl border border-theme bg-surface p-10 text-sm text-muted">
          <OrnderSpinner size={22} label="Loading security settings" className="text-purple-500" />
          Loading security settings...
        </div>
      ) : settings ? (
        <>
          <section className="mt-8">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-500">
                <LockKeyhole className="h-5 w-5" />
              </div>

              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Account protection
                </h2>
                <p className="text-xs text-muted">
                  Manage additional security preferences.
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-theme bg-surface">
              <SecurityToggle
                settings={settings}
                saving={saving}
                onToggle={handleToggle}
                settingKey="two_factor_enabled"
                title="Two-factor authentication"
                description="Save your preference for an additional verification step when signing in."
                icon={ShieldCheck}
              />
            </div>

            <div className="mt-3 flex gap-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-4">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />

              <p className="text-xs leading-5 text-muted">
                Two-factor authentication is not yet enforced by the
                backend during login. Enabling this preference alone
                does not add an extra verification step to sign-in.
              </p>
            </div>
          </section>

          <section className="mt-9">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-500">
                <Mail className="h-5 w-5" />
              </div>

              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Login notifications
                </h2>
                <p className="text-xs text-muted">
                  Stay informed about activity on your account.
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-theme bg-surface">
              <SecurityToggle
                settings={settings}
                saving={saving}
                onToggle={handleToggle}
                settingKey="login_alerts"
                title="New login alerts"
                description="Receive an email when a new login is detected from an IP address."
                icon={Smartphone}
              />
            </div>
          </section>
        </>
      ) : (
        <div className="mt-8 rounded-2xl border border-theme bg-surface p-6 text-sm text-muted">
          Security settings are currently unavailable.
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
        <p className="mt-3 text-xs text-muted">
          Saving your changes...
        </p>
      )}

      <div className="mt-6 flex gap-3 rounded-xl border border-theme bg-surface p-4">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted" />

        <p className="text-xs leading-5 text-muted">
          Keep your account credentials private. If you notice
          suspicious activity, secure your email account and change
          your password.
        </p>
      </div>
    </div>
  );
}
