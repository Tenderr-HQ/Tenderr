
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import DashboardLayout from "../../components/layout/DashboardLayout";
import AppearanceInitializer from "../../components/AppearanceInitializer";

const ACCESS_COOKIE =
  process.env.JWT_ACCESS_COOKIE || "unheard_access";

const REFRESH_COOKIE =
  process.env.JWT_REFRESH_COOKIE || "unheard_refresh";

export default async function DashboardRootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const cookieStore = await cookies();

  const accessToken = cookieStore.get(ACCESS_COOKIE)?.value;
  const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;

  // No authentication cookies: redirect to login.
  if (!accessToken && !refreshToken) {
    redirect("/login");
  }

  return (
    <>
      <AppearanceInitializer />

      <DashboardLayout>
        {children}
      </DashboardLayout>
    </>
  );
}
