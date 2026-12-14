import { Suspense } from "react";
import CreateCommunityContent from "@/components/communities/v2/create-content";
import { Loading } from "@/components/communities/v2/shared";

export default function CreatePage(props: PageProps<"/communities/[slug]/create">) {
  return <Suspense fallback={<Loading />}><CreateRoute {...props} /></Suspense>;
}

async function CreateRoute({ params, searchParams }: PageProps<"/communities/[slug]/create">) {
  const { slug } = await params;
  const query = await searchParams;
  return <CreateCommunityContent slug={slug} kind={query.kind === "article" ? "article" : "post"} />;
}
