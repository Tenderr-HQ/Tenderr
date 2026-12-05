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
  Pencil,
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

        <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Settings
        </h1>

        <p className="mt-2 text-sm text-muted">
          Customize your Tenderr experience and manage your account.
        </p>
      </div>

      {/* Account overview */}
      <div className="mt-8 flex items-center gap-4 rounded-2xl border border-theme bg-gradient-to-br from-purple-500/10 via-surface to-surface p-5 shadow-sm">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-purple-500 to-purple-700 text-xl font-bold text-white ring-2 ring-purple-500/30 ring-offset-2 ring-offset-transparent">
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
              <BadgeCheck
                className="h-4 w-4 shrink-0 text-purple-500 [&>path:last-child]:stroke-white"
                fill="currentColor"
              />
            )}
          </div>

          <p className="mt-1 truncate text-sm text-muted">
            {username}
          </p>
        </div>

        <Link
          href="/settings/edit-profile"
          className="flex shrink-0 items-center gap-1.5 rounded-xl border border-theme bg-surface px-3.5 py-2 text-xs font-semibold text-foreground shadow-sm outline-none transition-all duration-200 hover:-translate-y-0.5 hover:border-purple-500 hover:bg-purple-500/10 hover:text-purple-500 focus-visible:ring-2 focus-visible:ring-purple-500/60"
        >
          <Pencil size={13} />
          Edit profile
        </Link>
      </div>

      {/* Settings groups */}
      <div className="mt-10 space-y-10">
        {settingsGroups.map((group) => (
          <section key={group.title}>
            <div className="mb-4 px-1">
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                {group.title}
              </h2>

              <p className="mt-1 text-xs text-muted">
                {group.description}
              </p>
            </div>

            <div className="overflow-hidden rounded-2xl border border-theme bg-surface shadow-sm">
              {group.items.map((item, index) => {
                const Icon = item.icon;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`group flex items-center gap-4 p-4 outline-none transition-colors duration-200 hover:bg-surface-elevated focus-visible:bg-surface-elevated focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-purple-500/60 sm:p-5 ${
                      index !== group.items.length - 1
                        ? "border-b border-theme"
                        : ""
                    }`}
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-500/10 text-purple-500 ring-1 ring-inset ring-purple-500/20 transition-all duration-200 group-hover:bg-gradient-to-br group-hover:from-purple-500 group-hover:to-purple-700 group-hover:text-white group-hover:shadow-lg group-hover:shadow-purple-600/25">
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

                    <ChevronRight className="h-5 w-5 shrink-0 text-muted transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-purple-500" />
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <p className="mt-12 text-center text-xs text-muted">
        Tenderr · A space where your voice matters.
      </p>
    </div>
  );
}