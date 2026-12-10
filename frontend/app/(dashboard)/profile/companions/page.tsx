
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  getMyCompanions,
  getPendingCompanionRequests,
  respondToCompanion,
} from "@/lib/api/accounts";
import type { CompanionItem } from "@/lib/api/types";

type ActiveTab = "companions" | "requests";

export default function CompanionsPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("companions");

  const [companions, setCompanions] = useState<CompanionItem[]>([]);
  const [requests, setRequests] = useState<CompanionItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");

  const fetchCompanions = useCallback(async () => {
    try {
      setError("");

      const [companionsResponse, requestsResponse] = await Promise.all([
        getMyCompanions(),
        getPendingCompanionRequests(),
      ]);

      setCompanions(companionsResponse.results);
      setRequests(requestsResponse.results);
    } catch {
      setError("We couldn't load your companions. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Intentional async fetch on mount; state is updated after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchCompanions();
  }, [fetchCompanions]);

  async function handleResponse(
    companionId: number,
    action: "accept" | "decline"
  ) {
    try {
      setActionLoading(companionId);
      setActionError("");

      await respondToCompanion(companionId, action);

      await fetchCompanions();
    } catch {
      setActionError(
        `We couldn't ${action} this companion request. Please try again.`
      );
    } finally {
      setActionLoading(null);
    }
  }

  function getDisplayName(item: CompanionItem) {
    return item.peer.display_name || item.peer.username;
  }

  function getInitials(name: string) {
    return name
      .trim()
      .split(/\s+/)
      .map((part) => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleDateString("en-US", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  return (
    <div className="mx-auto max-w-4xl">
      {/* Page heading */}
      <div className="mb-7">
        <Link
          href="/profile"
          className="mb-4 inline-flex items-center gap-2 text-sm text-gray-400 transition hover:text-purple-400"
        >
          ← Back to profile
        </Link>

        <h1 className="text-2xl font-bold text-white">
          Companions
        </h1>

        <p className="mt-2 text-sm leading-6 text-gray-400">
          Meaningful connections begin with mutual agreement.
          Manage the people you&apos;ve connected with here.
        </p>
      </div>

      {/* Statistics */}
      <div className="mb-7 grid grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#2b2038] bg-[#15101e] p-5">
          <p className="text-2xl font-bold text-white">
            {companions.length}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            Accepted companions
          </p>
        </div>

        <div className="rounded-2xl border border-[#2b2038] bg-[#15101e] p-5">
          <p className="text-2xl font-bold text-purple-400">
            {requests.length}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            Pending requests
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-7 border-b border-white/[0.07]">
        <button
          onClick={() => setActiveTab("companions")}
          className={`relative pb-3 text-sm font-medium transition ${
            activeTab === "companions"
              ? "text-purple-400"
              : "text-gray-500 hover:text-white"
          }`}
        >
          My Companions ({companions.length})

          {activeTab === "companions" && (
            <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-purple-500" />
          )}
        </button>

        <button
          onClick={() => setActiveTab("requests")}
          className={`relative pb-3 text-sm font-medium transition ${
            activeTab === "requests"
              ? "text-purple-400"
              : "text-gray-500 hover:text-white"
          }`}
        >
          Requests ({requests.length})

          {activeTab === "requests" && (
            <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-purple-500" />
          )}
        </button>
      </div>

      {/* Content */}
      <div className="mt-5 space-y-4">
        {actionError && (
          <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-400">
            {actionError}
          </div>
        )}

        {loading ? (
          [1, 2, 3].map((item) => (
            <div
              key={item}
              className="ornder-skeleton rounded-2xl border border-[#2b2038] bg-[#15101e] p-5"
            >
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-full bg-[#30243c]" />
                <div className="flex-1">
                  <div className="h-4 w-32 rounded bg-[#30243c]" />
                  <div className="mt-3 h-3 w-24 rounded bg-[#30243c]" />
                </div>
              </div>
            </div>
          ))
        ) : error ? (
          <div className="rounded-2xl border border-[#2b2038] bg-[#15101e] p-8 text-center">
            <p className="text-sm text-red-400">{error}</p>

            <button
              onClick={() => {
                setLoading(true);
                fetchCompanions();
              }}
              className="mt-4 rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-700"
            >
              Try again
            </button>
          </div>
        ) : activeTab === "companions" ? (
          companions.length === 0 ? (
            <div className="rounded-2xl border border-[#2b2038] bg-[#15101e] px-5 py-12 text-center">
              <div className="text-4xl">🤝</div>

              <h2 className="mt-4 text-lg font-semibold text-white">
                No companions yet
              </h2>

              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-gray-400">
                Your companion connections will appear here once
                both people have accepted the request.
              </p>

              <Link
                href="/search"
                className="mt-5 inline-flex rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-700"
              >
                Discover people
              </Link>
            </div>
          ) : (
            companions.map((item) => {
              const name = getDisplayName(item);

              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#2b2038] bg-[#15101e] p-5"
                >
                  <div className="flex min-w-0 items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-purple-600 text-sm font-bold text-white">
                      {item.peer.avatar_url ? (
                        <img
                          src={item.peer.avatar_url}
                          alt={name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        getInitials(name)
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {name}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        @{item.peer.username}
                      </p>

                      <p className="mt-1 text-xs text-gray-600">
                        Connected {formatDate(item.created_at)}
                      </p>
                    </div>
                  </div>

                  <span className="rounded-full bg-green-500/10 px-3 py-1.5 text-xs font-medium text-green-400">
                    Companion
                  </span>
                </div>
              );
            })
          )
        ) : requests.length === 0 ? (
          <div className="rounded-2xl border border-[#2b2038] bg-[#15101e] px-5 py-12 text-center">
            <div className="text-4xl">✉️</div>

            <h2 className="mt-4 text-lg font-semibold text-white">
              No pending requests
            </h2>

            <p className="mt-2 text-sm text-gray-400">
              When someone requests to become your companion,
              you&apos;ll find their request here.
            </p>
          </div>
        ) : (
          requests.map((item) => {
            const name = getDisplayName(item);
            const busy = actionLoading === item.id;

            return (
              <div
                key={item.id}
                className="rounded-2xl border border-[#2b2038] bg-[#15101e] p-5"
              >
                <div className="flex items-center gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-purple-600 text-sm font-bold text-white">
                    {item.peer.avatar_url ? (
                      <img
                        src={item.peer.avatar_url}
                        alt={name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      getInitials(name)
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">
                      {name}
                    </p>

                    <p className="mt-1 text-xs text-gray-500">
                      @{item.peer.username}
                    </p>

                    <p className="mt-1 text-xs text-gray-600">
                      Requested {formatDate(item.created_at)}
                    </p>
                  </div>

                  <span className="rounded-full bg-purple-500/10 px-3 py-1.5 text-xs font-medium text-purple-300">
                    Pending
                  </span>
                </div>

                <div className="mt-5 flex gap-3 border-t border-white/[0.07] pt-4">
                  <button
                    onClick={() => handleResponse(item.id, "accept")}
                    disabled={busy}
                    className="flex-1 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {busy ? "Please wait..." : "Accept"}
                  </button>

                  <button
                    onClick={() => handleResponse(item.id, "decline")}
                    disabled={busy}
                    className="flex-1 rounded-xl border border-[#49345e] px-4 py-2.5 text-sm font-semibold text-gray-300 transition hover:border-red-500/50 hover:bg-red-500/10 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Decline
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
