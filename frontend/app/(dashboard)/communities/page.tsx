
import CommunityList from "@/components/communities/community-list";
import { Users } from "lucide-react";

export default function CommunitiesPage() {
  return (
    <div className="mx-auto w-full max-w-5xl">
      {/* Page heading */}
      <div className="mb-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-500/15">
            <Users size={22} className="text-purple-400" />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-white">
              Communities
            </h1>
            <p className="mt-1 text-sm text-white/45">
              Find your people. Discover your community.
            </p>
          </div>
        </div>
      </div>

      {/* Introduction */}
      <div className="mb-8 rounded-2xl border border-purple-500/15 bg-gradient-to-r from-purple-900/20 to-[#15101f] p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-white">
          You don't have to go through it alone.
        </h2>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-white/55">
          Discover communities built around shared experiences,
          support and understanding. Connect with people who
          understand what you're going through.
        </p>
      </div>

      {/* Community list */}
      <CommunityList />
    </div>
  );
}
