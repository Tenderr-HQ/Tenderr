import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ManageLayout } from "@/components/communities/v2/manage";
import { Loading } from "@/components/communities/v2/shared";
import { communitiesV2Enabled } from "@/lib/api/communities-v2";

export default function Layout(props: LayoutProps<"/communities/[slug]/manage">) {
  return <Suspense fallback={<Loading />}><ProtectedLayout {...props} /></Suspense>;
}

async function ProtectedLayout({ children, params }: LayoutProps<"/communities/[slug]/manage">) {
  if (!communitiesV2Enabled) {
    const { slug } = await params;
    redirect(`/communities/${encodeURIComponent(slug)}`);
  }
  return <ManageLayout>{children}</ManageLayout>;
}
