import { Suspense } from "react";
import { ManageOverview } from "@/components/communities/v2/manage";
import { Loading } from "@/components/communities/v2/shared";

export default function Page(props: PageProps<"/communities/[slug]/manage/analytics">) {
  return <Suspense fallback={<Loading />}><Route {...props} /></Suspense>;
}

async function Route({ params }: PageProps<"/communities/[slug]/manage/analytics">) {
  const { slug } = await params;
  return <ManageOverview slug={slug} />;
}
