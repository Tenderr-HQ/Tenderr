import { Suspense } from "react";
import CommunityDetail from "@/components/communities/v2/community-detail";
import { Loading } from "@/components/communities/v2/shared";

export default function Page(props: PageProps<"/communities/[slug]">) {
  return <Suspense fallback={<Loading />}><Route {...props} /></Suspense>;
}

async function Route({ params }: PageProps<"/communities/[slug]">) {
  const { slug } = await params;
  return <CommunityDetail key={slug} slug={slug} />;
}
