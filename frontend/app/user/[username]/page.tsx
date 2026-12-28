"use client";

import { isPublicProfile } from "@/lib/api/profile-privacy";
import { flushSync } from "react-dom";

import { useLayoutEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import {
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

  const [user, setUser] = useState<PublicUserDto | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "unavailable" | "error">("loading");
  const [activeTab, setActiveTab] =
    useState<(typeof profileSections)[number]>("Posts");

  // Next can restore a previously hidden route with its React state intact.
  // Clear it before paint and require fresh permission on every activation.
  useLayoutEffect(() => {
    let current: AbortController | undefined;
    function invalidate() {
      current?.abort();
      current = undefined;
      setUser(null);
      setState("loading");
    }

    async function check() {
      invalidate();
      if (document.hidden) return;
      const controller = new AbortController();
      current = controller;
      const { signal } = controller;
      try {
        const me = await getCachedMe();
        if (signal.aborted) return;
        if (me.username === username) {
          router.replace("/profile");
          return;
        }
        const profile = await getPublicProfile(username, signal);
        if (signal.aborted) return;
        if (!isPublicProfile(profile, username)) {
          setState("unavailable");
          return;
        }
        if (profile.id === me.id) {
          router.replace("/profile");
          return;
        }
        setUser(profile);
        setState("ready");
      } catch (error) {
        if (!signal.aborted) {
          const status = (error as { status?: number })?.status;
          setState(status === 403 || status === 404 ? "unavailable" : "error");
        }
      }
    }

    function conceal() {
      flushSync(invalidate);
    }
    function resume() {
      if (!current && !document.hidden) void check();
    }
    // Switching between two visible windows may not fire visibilitychange.
    let blurred = false;
    function blur() { blurred = true; }
    function focus() {
      if (blurred && !document.hidden) void check();
      blurred = false;
    }
    function visibility() {
      blurred = false;
      if (document.hidden) conceal();
      else resume();
    }
    function refresh() { void check(); }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) resume();
    }
    void check();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("blur", blur);
    window.addEventListener("focus", focus);
    window.addEventListener("pagehide", conceal);
    window.addEventListener("pageshow", restore);
    window.addEventListener("ornder:profile-privacy", refresh);
    window.addEventListener("ornder:session-change", refresh);
    return () => {
      current?.abort();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("blur", blur);
      window.removeEventListener("focus", focus);
      window.removeEventListener("pagehide", conceal);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("ornder:profile-privacy", refresh);
      window.removeEventListener("ornder:session-change", refresh);
    };
  }, [username, router]);

  if (state === "loading") {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-4xl items-center justify-center">
        <OrnderSpinner size={40} label="Loading profile" className="text-purple-500" />
      </div>
    );
  }

  if (state !== "ready" || !user) {
    return (
      <div className="mx-auto max-w-4xl py-16 text-center">
        <h1 className="mb-4 text-xl font-semibold">
          {state === "error" ? "Unable to load profile" : "Profile not available"}
        </h1>
        {state === "error" && (
          <button className="mr-4 underline" onClick={() => window.location.reload()}>Try again</button>
        )}
        <Link href="/home" className="inline-flex items-center gap-2 rounded-full bg-purple-600 px-5 py-3 text-white">
          <ArrowLeft size={16} />
          Back to Home
        </Link>
      </div>
    );
  }

  const displayName = user.display_name || user.username;
  // =====================================================
  // MAIN PROFILE UI
  // =====================================================

  return (
    <div className="mx-auto max-w-4xl space-y-5 text-foreground">

      <ProfileHeader
        name={displayName}
        username={user.username}
        avatarUrl={user.avatar_url}
        bio={user.bio ?? ""}
        verified={user.is_verified_admin}
        actions={
          <div key={user.id} className="flex flex-wrap items-center gap-2">
            <ProfileStandWith person={user} />
            <CompanionControls username={user.username} relationship={user.companion_status} />
          </div>
        }
        navigation={<ProfileNavigation items={profileSections} active={activeTab} onChange={setActiveTab} />}
      />

      {/* =================================================
          POSTS TAB
      ================================================= */}

      <div hidden={activeTab !== "Posts"} className="space-y-4">

        <PublicProfilePosts username={user.username} />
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
                Public
              </p>
            </div>

          </div>

        </section>

      )}

    </div>
  );
}
