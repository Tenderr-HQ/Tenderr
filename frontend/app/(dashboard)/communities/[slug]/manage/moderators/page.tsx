import { Suspense } from "react";
import { ManageMembers } from "@/components/communities/v2/manage";
import { Loading } from "@/components/communities/v2/shared";

export default function Page(props: PageProps<"/communities/[slug]/manage/moderators">) {
  return <Suspense fallback={<Loading />}><Route {...props} /></Suspense>;
}

async function Route({ params }: PageProps<"/communities/[slug]/manage/moderators">) {
  const { slug } = await params;
  return <ManageMembers slug={slug} moderators />;
}
