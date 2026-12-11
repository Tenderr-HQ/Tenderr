import { Suspense } from "react";
import { redirect } from "next/navigation";
import CommunityPostDetail from "@/components/communities/v2/post-detail";
import { Loading } from "@/components/communities/v2/shared";
import { communitiesV2Enabled } from "@/lib/api/communities-v2";

export default function PostPage(props: PageProps<"/communities/posts/[id]">) {
  if (!communitiesV2Enabled) redirect("/communities");
  return <Suspense fallback={<Loading />}><PostRoute {...props} /></Suspense>;
}

async function PostRoute({ params, searchParams }: PageProps<"/communities/posts/[id]">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const slug = typeof query.community === "string" && /^[\w-]+$/.test(query.community) ? query.community : undefined;
  const kind = query.kind === "article" || query.kind === "post" ? query.kind : undefined;
  const communityId = typeof query.communityId === "string" ? query.communityId : undefined;
  return <CommunityPostDetail key={id} id={encodeURIComponent(id)} slug={slug} kind={kind} communityId={communityId} />;
}
