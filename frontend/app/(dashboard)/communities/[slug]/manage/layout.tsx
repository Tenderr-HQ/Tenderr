import { Suspense } from "react";
import { ManageLayout } from "@/components/communities/v2/manage";
import { Loading } from "@/components/communities/v2/shared";

export default function Layout({ children }: LayoutProps<"/communities/[slug]/manage">) {
  return <Suspense fallback={<Loading />}><ManageLayout>{children}</ManageLayout></Suspense>;
}
