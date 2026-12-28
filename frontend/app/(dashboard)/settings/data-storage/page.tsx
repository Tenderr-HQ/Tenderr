
"use client";

import { useDialogFocus } from "@/hooks/useDialogFocus";
import { getCachedMe } from "@/lib/api/accounts";
import { toast, reportFailure } from "@/lib/toast";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Database,
  FileDown,
  Trash2,
  ShieldCheck,
  AlertTriangle,
  X,
} from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import {
  getDataStorageSettings,
  updateDataStorageSettings,
  requestDataExport,
  scheduleAccountDeletion,
  cancelAccountDeletion,
} from "@/lib/api/settings";

import type { DataStorageSettingsDto } from "@/lib/api/types";

type StorageKey = "auto_save_drafts" | "keep_anonymous_history";

export default function DataStorageSettingsPage() {
  const [settings, setSettings] =
    useState<DataStorageSettingsDto | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<StorageKey | null>(null);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const dialog = useDialogFocus<HTMLDivElement>(showDeleteDialog);
  const [username, setUsername] = useState("");
  const [confirmationUsername, setConfirmationUsername] = useState("");

  const confirmed = !!username && confirmationUsername.trim() === username;
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;

    async function loadSettings() {
      try {
        const data = await getDataStorageSettings();

        if (mounted) {
          setSettings(data);
        }
      } catch {
        if (mounted) {
          reportFailure(setError, "Unable to load data and storage settings.");
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void getCachedMe().then(me => {
      if (mounted) setUsername(me.username);
    }).catch(() => { if (mounted) setUsername(""); });
    loadSettings();

    return () => {
      mounted = false;
    };
  }, []);

  async function handleToggle(key: StorageKey) {
    if (!settings || saving) return;

    const previousSettings = settings;
    const nextValue = !settings[key];

    setSettings({
      ...settings,
      [key]: nextValue,
    });

    setSaving(key);
    const feedback = toast.loading("Saving your changes...", "settings:data-storage");
    setError("");

    try {
      const updated = await updateDataStorageSettings({
        auto_save_drafts:
          key === "auto_save_drafts"
            ? nextValue
            : settings.auto_save_drafts,
        keep_anonymous_history:
          key === "keep_anonymous_history"
            ? nextValue
            : settings.keep_anonymous_history,
      });

      setSettings(updated);
      toast.success("Your storage preferences have been saved.", feedback);
    } catch {
      setSettings(previousSettings);
      toast.error("Unable to save your changes. Please try again.", feedback);
    } finally {
      setSaving(null);
    }
  }

  async function handleExport() {
    if (exporting) return;

    setExporting(true);
    setError("");

    try {
      const result = await requestDataExport();
      if (!result.export_requested_at) throw Error("Missing export timestamp");
      setSettings(current => current && { ...current, export_requested_at: result.export_requested_at });
      toast.success("Your data request has been recorded.");
    } catch {
      toast.error("Unable to request your data export. Please try again.");
    } finally {
      setExporting(false);
    }
  }

  async function handleDeleteAccount() {
    if (!settings || deleting || !confirmed) return;

    setDeleting(true);
    setError("");

    try {
      const result = await scheduleAccountDeletion();
      if (!result.delete_scheduled_at) throw Error("Invalid deletion response");
      setSettings(current => current && { ...current, delete_scheduled_at: result.delete_scheduled_at });

      setShowDeleteDialog(false);
      setConfirmationUsername("");

      toast.success(
        "Your account deletion has been scheduled. You can cancel it before the scheduled date."
      );
    } catch {
      toast.error(
        "Unable to schedule account deletion. Please try again."
      );
    } finally {
      setDeleting(false);
    }
  }

  async function handleCancelDeletion() {
    if (cancelling) return;

    setCancelling(true);
    setError("");

    try {
      const result = await cancelAccountDeletion();
      if (result.delete_scheduled_at !== null) throw Error("Invalid deletion response");
      setSettings(current => current && { ...current, delete_scheduled_at: result.delete_scheduled_at });

      toast.success("Your scheduled account deletion has been cancelled.");
    } catch {
      toast.error(
        "Unable to cancel account deletion. Please try again."
      );
    } finally {
      setCancelling(false);
    }
  }

  function formatDate(date: string | null) {
    if (!date) return "Not available";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "Not available";
    }

    return parsedDate.toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  const hasScheduledDeletion = Boolean(settings?.delete_scheduled_at);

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
          Your information, your control
        </p>

        <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">
          Data & Storage
        </h1>

        <p className="mt-2 text-sm leading-6 text-muted">
          Manage how Ornder stores your information and control
          what happens to your account data.
        </p>
      </div>

      {loading ? (
        <div className="mt-8 flex items-center justify-center gap-3 rounded-2xl border border-theme bg-surface p-10 text-sm text-muted">
          <OrnderSpinner size={22} label="Loading data settings" className="text-purple-400" />
          Loading data settings...
        </div>
      ) : settings ? (
        <>
          {/* Storage preferences */}
          <section className="mt-8">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-400">
                <Database className="h-5 w-5" />
              </div>

              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Storage preferences
                </h2>
                <p className="text-xs text-muted">
                  Control how your content and activity are stored.
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-theme bg-surface">
              <div className="flex items-center gap-4 border-b border-theme p-5">
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-foreground">
                    Auto-save drafts
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    Automatically save your unfinished posts as drafts.
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.auto_save_drafts}
                  aria-label="Auto-save drafts"
                  disabled={saving !== null || exporting || deleting || cancelling}
                  onClick={() => handleToggle("auto_save_drafts")}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                    settings.auto_save_drafts
                      ? "bg-purple-600"
                      : "bg-gray-500"
                  } disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  <span
                    className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
                      settings.auto_save_drafts ? "left-6" : "left-1"
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center gap-4 p-5">
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-foreground">
                    Keep anonymous history
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    Keep a history of your anonymous activity.
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.keep_anonymous_history}
                  aria-label="Keep anonymous history"
                  disabled={saving !== null || exporting || deleting || cancelling}
                  onClick={() => handleToggle("keep_anonymous_history")}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                    settings.keep_anonymous_history
                      ? "bg-purple-600"
                      : "bg-gray-500"
                  } disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  <span
                    className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
                      settings.keep_anonymous_history
                        ? "left-6"
                        : "left-1"
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>

          {/* Export data */}
          <section className="mt-9">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-400">
                <FileDown className="h-5 w-5" />
              </div>

              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Download your data
                </h2>
                <p className="text-xs text-muted">
                  Request a copy of your Ornder data.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-theme bg-surface p-5">
              <h3 className="text-sm font-semibold text-foreground">
                Request data export
              </h3>

              <p className="mt-2 text-xs leading-5 text-muted">
                You can record a request for your data. Archive delivery is currently unavailable.
              </p>

              {settings.export_requested_at && (
                <p className="mt-3 text-xs text-muted">
                  Last export request:{" "}
                  <span className="font-medium text-foreground">
                    {formatDate(settings.export_requested_at)}
                  </span>
                </p>
              )}

              <button
                type="button"
                onClick={handleExport}
                disabled={exporting || saving !== null || deleting || cancelling}
                className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {exporting ? (
                  <OrnderSpinner size={18} label="Requesting export" className="text-current" />
                ) : (
                  <FileDown className="h-4 w-4" />
                )}
                {exporting ? "Requesting..." : "Request my data"}
              </button>
            </div>
          </section>

          {/* Account deletion */}
          <section className="mt-9">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10 text-red-400">
                <Trash2 className="h-5 w-5" />
              </div>

              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Delete account
                </h2>
                <p className="text-xs text-muted">
                  Manage your account deletion request.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-red-500/20 bg-surface p-5">
              {hasScheduledDeletion ? (
                <>
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />

                    <div>
                      <h3 className="text-sm font-semibold text-red-400">
                        Account deletion scheduled
                      </h3>

                      <p className="mt-2 text-xs leading-5 text-muted">
                        Your account is scheduled for deletion on:
                      </p>

                      <p className="mt-2 text-sm font-semibold text-foreground">
                        {formatDate(settings.delete_scheduled_at)}
                      </p>

                      <p className="mt-3 text-xs leading-5 text-muted">
                        You can cancel this request before the scheduled
                        deletion date.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleCancelDeletion}
                    disabled={cancelling || saving !== null || exporting}
                    className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl border border-theme px-5 py-3 text-sm font-semibold text-foreground transition hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {cancelling && (
                      <OrnderSpinner size={18} label="Updating account deletion" className="text-current" />
                    )}
                    {cancelling
                      ? "Cancelling..."
                      : "Cancel deletion request"}
                  </button>
                </>
              ) : (
                <>
                  <h3 className="text-sm font-semibold text-foreground">
                    Permanently delete your account
                  </h3>

                  <p className="mt-2 text-xs leading-5 text-muted">
                    Scheduling account deletion starts a 30-day
                    deletion period. You can cancel the request
                    before the scheduled date.
                  </p>

                  <button
                    type="button"
                    disabled={!username || saving !== null || exporting}
                    onClick={() => setShowDeleteDialog(true)}
                    className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-red-500/10 px-5 py-3 text-sm font-semibold text-red-500 transition hover:bg-red-500/20"
                  >
                    <Trash2 className="h-4 w-4" />
                    {username ? "Schedule account deletion" : "Username unavailable"}
                  </button>
                </>
              )}
            </div>
          </section>
        </>
      ) : null}

      {error && <button type="button" className="my-4 text-sm font-semibold underline" onClick={() => window.location.reload()}>Try again</button>}

      <div className="mt-6 flex gap-3 rounded-xl border border-theme bg-surface p-4">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
        <p className="text-xs leading-5 text-muted">
          Your data preferences are managed through your account.
          Review any export or deletion confirmation carefully before
          proceeding.
        </p>
      </div>

      {/* Delete confirmation dialog */}
      {showDeleteDialog && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-4">
          <div
            ref={dialog} tabIndex={-1}
            onKeyDown={event => {
              if (event.key === "Escape" && !deleting) {
                setShowDeleteDialog(false);
                setConfirmationUsername("");
              }
            }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-red-500/20 bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-500/10 text-red-400">
                <AlertTriangle className="h-5 w-5" />
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowDeleteDialog(false);
                  setConfirmationUsername("");
                }}
                disabled={deleting}
                aria-label="Close dialog"
                className="rounded-lg p-2 text-muted transition hover:bg-surface-elevated hover:text-foreground"
              >
                <X size={18} />
              </button>
            </div>

            <h2
              id="delete-dialog-title"
              className="mt-5 text-xl font-bold text-foreground"
            >
              Schedule account deletion?
            </h2>

            <p className="mt-3 text-sm leading-6 text-muted">
              Your account will be scheduled for deletion after
              30 days. You can cancel the request before the
              scheduled date.
            </p>

            <label
              htmlFor="confirm-username"
              className="mt-6 block text-sm font-medium text-foreground"
            >
              Type {username} to confirm
            </label>

            <input
              id="confirm-username"
              type="text"
              autoComplete="off"
              value={confirmationUsername}
              onChange={(event) =>
                setConfirmationUsername(event.target.value)
              }
              placeholder="Your username"
              className="mt-2 w-full rounded-xl border border-theme bg-background px-4 py-3 text-sm text-foreground outline-none transition placeholder:text-muted focus:border-purple-500"
            />

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowDeleteDialog(false);
                  setConfirmationUsername("");
                }}
                disabled={deleting}
                className="rounded-xl border border-theme px-5 py-3 text-sm font-semibold text-foreground transition hover:bg-surface-elevated disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={
                  deleting ||
                  !confirmed
                }
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deleting && (
                  <OrnderSpinner size={18} label="Scheduling account deletion" className="text-current" />
                )}
                {deleting
                  ? "Scheduling..."
                  : "Confirm deletion"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
