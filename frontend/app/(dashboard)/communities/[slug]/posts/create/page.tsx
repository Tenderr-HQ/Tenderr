import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Loading } from "@/components/communities/v2/shared";

export default function Page(props: PageProps<"/communities/[slug]/posts/create">) {
  return <Suspense fallback={<Loading />}><Route {...props} /></Suspense>;
}

async function Route({ params }: PageProps<"/communities/[slug]/posts/create">) {
  const { slug } = await params;
  return redirect('/communities/' + encodeURIComponent(slug) + '/create?kind=post');
}
