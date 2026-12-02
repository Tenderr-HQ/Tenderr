
"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { getPublicProfile } from "@/lib/api/accounts";
import type { PublicUserDto } from "@/lib/api/types";

export default function PublicProfilePage() {
  const params = useParams();
  const username = params.username as string;

  const [profile, setProfile] = useState<PublicUserDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!username) return;

    const fetchProfile = async () => {
      try {
        setLoading(true);
        setError("");

        const data = await getPublicProfile(username);
        setProfile(data);
      } catch (err) {
        console.error("Failed to load profile:", err);
        setError("We couldn't load this profile. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [username]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-gray-500">Loading profile...</p>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
        <h2 className="text-xl font-semibold text-white">
          Profile unavailable
        </h2>
        <p className="text-sm text-gray-500">
          {error || "This profile could not be found."}
        </p>
        <Link
          href="/home"
          className="text-sm font-medium text-purple-400 hover:text-purple-300"
        >
          Back to home
        </Link>
      </div>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#15151f]">
        {/* Profile banner */}
        <div className="h-32 bg-gradient-to-r from-purple-950 via-purple-800 to-indigo-950 sm:h-44" />

        <div className="px-5 pb-7 sm:px-8">
          {/* Avatar */}
          <div className="-mt-14 mb-5 flex items-end justify-between sm:-mt-16">
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={`${profile.display_name}'s profile picture`}
                className="h-28 w-28 rounded-full border-4 border-[#15151f] bg-[#222230] object-cover sm:h-32 sm:w-32"
              />
            ) : (
              <div className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-[#15151f] bg-purple-900 text-3xl font-bold text-white sm:h-32 sm:w-32">
                {profile.display_name?.charAt(0)?.toUpperCase() || "?"}
              </div>
            )}
          </div>

          {/* Profile information */}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-white">
                {profile.display_name}
              </h1>

              {profile.is_verified_admin && (
                <span className="rounded-full bg-purple-500/15 px-2.5 py-1 text-xs font-medium text-purple-300">
                  Verified Admin
                </span>
              )}
            </div>

            <p className="mt-1 text-sm text-gray-400">
              @{profile.username}
            </p>

            {profile.bio ? (
              <p className="mt-5 max-w-xl whitespace-pre-wrap text-sm leading-7 text-gray-300">
                {profile.bio}
              </p>
            ) : (
              <p className="mt-5 text-sm italic text-gray-500">
                No bio yet.
              </p>
            )}
          </div>

          {/* Privacy status */}
          {profile.is_private && (
            <div className="mt-7 rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <h2 className="font-semibold text-white">
                This account is private
              </h2>
              <p className="mt-1 text-sm text-gray-400">
                Some profile information and activity are not available
                to you.
              </p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}