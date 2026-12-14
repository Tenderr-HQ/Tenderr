import { Suspense } from "react";
import CommunityPostDetail from "@/components/communities/v2/post-detail";
import { Loading } from "@/components/communities/v2/shared";

export default function PostPage(props: PageProps<"/communities/posts/[id]">) {
  return <Suspense fallback={<Loading />}><PostRoute {...props} /></Suspense>;
}

async function PostRoute({ params, searchParams }: PageProps<"/communities/posts/[id]">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const slug = typeof query.community === "string" && /^[\w-]+$/.test(query.community) ? query.community : undefined;
  const kind = query.kind === "article" || query.kind === "post" ? query.kind : undefined;
  const communityId = typeof query.communityId === "string" ? query.communityId : undefined;
  return <CommunityPostDetail key={id} id={encodeURIComponent(id)} slug={slug} kind={kind} communityId={communityId} />;
}
