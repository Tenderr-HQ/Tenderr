import type { ReactNode } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import AppearanceInitializer from "@/components/AppearanceInitializer";

export default function DashboardRootLayout({ children }: { children: ReactNode }) {
  return <><AppearanceInitializer /><DashboardLayout>{children}</DashboardLayout></>;
}
