
import CommunitiesHub from "@/components/communities/v2/hub";
import { communitiesV2Enabled } from "@/lib/api/communities-v2";
import CommunityList from "@/components/communities/community-list";
import { Users } from "lucide-react";

export default function CommunitiesPage() {
  if (communitiesV2Enabled) return <CommunitiesHub directory={<CommunityList />} />;
  return (
    <div className="mx-auto w-full max-w-5xl text-foreground transition-colors duration-200">
      {/* Page heading */}
      <div className="mb-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-500/10">
            <Users size={22} className="text-purple-500" />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-foreground">
              Communities
            </h1>

            <p className="mt-1 text-sm text-muted">
              Find your people. Discover your community.
            </p>
          </div>
        </div>
      </div>

      {/* Introduction */}
      <div className="mb-8 rounded-2xl border border-purple-500/15 bg-surface p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-foreground">
          You don&apos;t have to go through it alone.
        </h2>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
          Discover communities built around shared experiences,
          support and understanding. Connect with people who
          understand what you&apos;re going through.
        </p>
      </div>

      {/* Community list */}
      <CommunityList />
    </div>
  );
}
