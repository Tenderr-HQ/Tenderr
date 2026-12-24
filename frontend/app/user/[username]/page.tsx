"use client";

import { reportFailure } from "@/lib/toast";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import {
  Lock,
  ArrowLeft,
} from "lucide-react";

import CompanionControls from "@/components/companions/companion-controls";
import { getCachedMe, getPublicProfile } from "@/lib/api/accounts";

import PublicProfilePosts from "@/components/profile/PublicProfilePosts";
import ProfileStandWith from "@/components/profile/ProfileStandWith";
import ProfileHeader, { ProfileNavigation } from "@/components/profile/ProfileHeader";
import OrnderSpinner from "@/components/ui/OrnderSpinner";
import type { PublicUserDto } from "@/lib/api/types";

const profileSections = ["Posts", "About"] as const;

export default function PublicProfilePage() {
  const { username } = useParams<{ username: string }>();
  const handle = username.replace(/^(?:@|%40)/, "");
  return <PublicProfile key={handle} username={handle} />;
}

function PublicProfile({ username }: { username: string }) {
  const router = useRouter();

  // ---------- Profile state ----------

  const [viewerId, setViewerId] = useState<string>();
  const [user, setUser] = useState<PublicUserDto | null>(null);

  const [activeTab, setActiveTab] =
    useState<(typeof profileSections)[number]>("Posts");

  // ---------- Loading and error state ----------

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // =====================================================
  // FETCH PROFILE
  // =====================================================

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function fetchProfile() {
      if (!username) {
        reportFailure(setError, "Invalid username.");
        setLoading(false);

        return;
      }

      try {
        // Feed author links can use this legacy route. Send the account
        // owner to the normal profile page instead of the follow view.
        try {
          const me = await getCachedMe();
          if (!active) return;
          setViewerId(me.id);
          if (me.username === username) {
            router.replace("/profile");
            return;
          }
        } catch {
          if (active) setViewerId(undefined);
        }

        if (!active) return;
        const profile = await getPublicProfile(username, controller.signal);
        if (!active) return;
        if (profile.username !== username || !profile.id || typeof profile.is_private !== "boolean" ||
            profile.has_blocked_me || profile.blocked_by_me) {
          setError("This profile is unavailable.");
          return;
        }
        setUser(profile);
      } catch (err) {
        if (active && (err as { status?: number })?.status === 403) {
          setError("This profile is private or unavailable.");
          return;
        }
        if (active) {
          reportFailure(setError,
            "We couldn't load this profile. Please try again."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    fetchProfile();

    return () => {
      active = false;
      controller.abort();
    };
  }, [username, router]);

  // =====================================================
  // PROFILE DISPLAY DATA
  // =====================================================

  const displayName =
    user?.display_name ||
    user?.username ||
    username;

  // =====================================================
  // LOADING STATE
  // =====================================================

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-4xl items-center justify-center">
        <div className="text-center">
          <OrnderSpinner size={40} label="Loading profile" className="mx-auto text-purple-500" />

          <p className="mt-4 text-sm text-gray-400">
            Loading profile...
          </p>
        </div>
      </div>
    );
  }

  // =====================================================
  // ERROR STATE
  // =====================================================

  if (error || !user) {
    return (
      <div className="mx-auto max-w-4xl py-16 text-center">
        <p role="alert" className="mb-4">{error}</p>
        <button className="mr-4 underline" onClick={() => window.location.reload()}>Try again</button>

        <Link
          href="/home"
          className="mt-5 inline-flex items-center gap-2 text-sm text-purple-400 hover:text-purple-300"
        >
          <ArrowLeft size={16} />
          Back to Home
        </Link>
      </div>
    );
  }

  // =====================================================
  // MAIN PROFILE UI
  // =====================================================

  return (
    <div className="mx-auto max-w-4xl space-y-5 text-foreground">

      <ProfileHeader
        name={displayName}
        username={user.username}
        avatarUrl={user.avatar_url}
        bio={user.bio}
        verified={user.is_verified_admin}
        actions={viewerId && viewerId !== user.id && !user.has_blocked_me && !user.blocked_by_me ? (
          <div key={user.id} className="flex flex-wrap items-center gap-2">
            {!user.is_private && <ProfileStandWith person={user} />}
            <CompanionControls username={user.username} relationship={user.companion_status} />
          </div>
        ) : undefined}
        details={user.is_private ? (
          <span className="inline-flex items-center gap-1.5">
            <Lock size={15} aria-hidden="true" /> Private profile
          </span>
        ) : undefined}
        navigation={<ProfileNavigation items={profileSections} active={activeTab} onChange={setActiveTab} />}
      />

      {/* =================================================
          POSTS TAB
      ================================================= */}

      <div hidden={activeTab !== "Posts"} className="space-y-4">

          {user.is_private ? (

            <div className="rounded-2xl border border-theme bg-surface px-5 py-12 text-center">

              <Lock
                size={28}
                className="mx-auto text-purple-400"
              />

              <h2 className="mt-4 font-semibold text-foreground">
                This account is private
              </h2>

              <p className="mt-2 text-sm text-muted">
                Posts from this account aren&apos;t publicly available.
              </p>

            </div>

          ) : !viewerId ? (
            <div className="py-12 text-center">
              <p role="alert">We couldn&apos;t verify your account to load posts.</p>
              <button className="mt-2 underline" onClick={() => window.location.reload()}>Try again</button>
            </div>
          ) : (
            <PublicProfilePosts username={user.username} />
          )}
      </div>

      {/* =================================================
          ABOUT TAB
      ================================================= */}

      {activeTab === "About" && (

        <section className="rounded-2xl border border-theme bg-surface p-5 sm:p-7">

          <h2 className="text-base font-bold text-foreground">
            About {displayName}
          </h2>

          <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-muted">
            {user.bio || "This user hasn't added a bio yet."}
          </p>

          <div className="mt-6 space-y-4 border-t border-theme pt-5">

            <div>
              <p className="text-xs text-muted">
                Username
              </p>

              <p className="mt-1 text-sm text-muted">
                @{user.username}
              </p>
            </div>

            <div>
              <p className="text-xs text-muted">
                Account visibility
              </p>

              <p className="mt-1 text-sm text-muted">
                {user.is_private ? "Private" : "Public"}
              </p>
            </div>

          </div>

        </section>

      )}

    </div>
  );
}
