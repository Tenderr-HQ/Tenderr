
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  UserRound,
  ShieldCheck,
  LockKeyhole,
  Eye,
  MonitorSmartphone,
  Bell,
  Palette,
  Languages,
  Database,
  LifeBuoy,
  ChevronRight,
  BadgeCheck,
} from "lucide-react";

import { getMe } from "@/lib/api/accounts";
import type { MeDto } from "@/lib/api/types";

type SettingsItem = {
  title: string;
  description: string;
  href: string;
  icon: React.ElementType;
};

type SettingsGroup = {
  title: string;
  description: string;
  items: SettingsItem[];
};

const settingsGroups: SettingsGroup[] = [
  {
    title: "Account",
    description: "Manage your personal account information.",
    items: [
      {
        icon: UserRound,
        title: "Edit profile",
        description: "Update your name, username, bio and profile picture.",
        href: "/settings/edit-profile",
      },
      {
        icon: ShieldCheck,
        title: "Account security",
        description: "Manage your email address and account security.",
        href: "/settings/account-security",
      },
      {
        icon: LockKeyhole,
        title: "Change password",
        description: "Update your account password.",
        href: "/settings/change-password",
      },
    ],
  },
  {
    title: "Privacy and security",
    description: "Control your privacy and account access.",
    items: [
      {
        icon: Eye,
        title: "Privacy settings",
        description: "Manage your profile visibility and privacy preferences.",
        href: "/settings/privacy",
      },
      {
        icon: ShieldCheck,
        title: "Security settings",
        description: "Manage login alerts and security preferences.",
        href: "/settings/security",
      },
      {
        icon: MonitorSmartphone,
        title: "Active sessions",
        description: "Review devices currently signed into your account.",
        href: "/settings/active-sessions",
      },
    ],
  },
  {
    title: "Notifications",
    description: "Choose how Tenderr keeps you updated.",
    items: [
      {
        icon: Bell,
        title: "Notification preferences",
        description: "Manage email and push notification preferences.",
        href: "/settings/notifications",
      },
    ],
  },
  {
    title: "Appearance and language",
    description: "Personalize how Tenderr looks and feels.",
    items: [
      {
        icon: Palette,
        title: "Appearance",
        description: "Customize your theme and font size.",
        href: "/settings/appearance",
      },
      {
        icon: Languages,
        title: "Language",
        description: "Choose your preferred language.",
        href: "/settings/language",
      },
    ],
  },
  {
    title: "Data and storage",
    description: "Manage your information and account data.",
    items: [
      {
        icon: Database,
        title: "Data and storage",
        description: "Manage saved drafts, anonymous history and data exports.",
        href: "/settings/data-storage",
      },
    ],
  },
  {
    title: "Support",
    description: "Get help when you need it.",
    items: [
      {
        icon: LifeBuoy,
        title: "Help and support",
        description: "Find answers, support contacts and useful resources.",
        href: "/settings/help",
      },
    ],
  },
];

export default function SettingsPage() {
  const [user, setUser] = useState<MeDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function loadUser() {
      try {
        const profile = await getMe();

        if (mounted) {
          setUser(profile);
        }
      } catch (error) {
        console.error("Unable to load account information:", error);
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    loadUser();

    return () => {
      mounted = false;
    };
  }, []);

  const displayName =
    user?.display_name || user?.username || "Your Account";

  const username = user?.username
    ? `@${user.username}`
    : "Your profile";

  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <div className="mx-auto max-w-4xl pb-10 text-foreground transition-colors duration-200">
      {/* Heading */}
      <div>
        <p className="text-sm font-medium text-purple-500">
          Manage your account
        </p>

        <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">
          Settings
        </h1>

        <p className="mt-2 text-sm text-muted">
          Customize your Tenderr experience and manage your account.
        </p>
      </div>

      {/* Account overview */}
      <div className="mt-8 flex items-center gap-4 rounded-2xl border border-theme bg-surface p-5">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-purple-500/30 bg-purple-600 text-xl font-bold text-white">
          {user?.avatar_url ? (
            <img
              src={user.avatar_url}
              alt={`${displayName}'s profile`}
              className="h-full w-full object-cover"
            />
          ) : (
            initials || "U"
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-base font-semibold text-foreground">
              {loading ? "Loading account..." : displayName}
            </h2>

            {user?.is_verified_admin && (
              <BadgeCheck className="h-4 w-4 shrink-0 text-purple-500" />
            )}
          </div>

          <p className="mt-1 truncate text-sm text-muted">
            {username}
          </p>
        </div>

        <Link
          href="/settings/edit-profile"
          className="shrink-0 text-xs font-semibold text-purple-500 transition hover:text-purple-400"
        >
          Edit profile
        </Link>
      </div>

      {/* Settings groups */}
      <div className="mt-9 space-y-9">
        {settingsGroups.map((group) => (
          <section key={group.title}>
            <div className="mb-4">
              <h2 className="text-base font-semibold text-foreground">
                {group.title}
              </h2>

              <p className="mt-1 text-xs text-muted">
                {group.description}
              </p>
            </div>

            <div className="overflow-hidden rounded-2xl border border-theme bg-surface">
              {group.items.map((item, index) => {
                const Icon = item.icon;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-4 p-5 transition hover:bg-surface-elevated ${
                      index !== group.items.length - 1
                        ? "border-b border-theme"
                        : ""
                    }`}
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-500/10 text-purple-500">
                      <Icon className="h-5 w-5" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-foreground">
                        {item.title}
                      </h3>

                      <p className="mt-1 text-xs leading-5 text-muted">
                        {item.description}
                      </p>
                    </div>

                    <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <p className="mt-10 text-center text-xs text-muted">
        Tenderr · A space where your voice matters.
      </p>
    </div>
  );
}