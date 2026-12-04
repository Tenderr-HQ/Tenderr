
"use client";

import { useState } from "react";
import type { ReactNode } from "react";

import Sidebar from "./Sidebar";
import Header from "./Header";
import MobileNav from "./MobileNav";
import ExplorePanel from "./ExplorePanel";

export default function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const toggleSidebar = () => {
    setSidebarCollapsed((previous) => !previous);
  };

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors duration-200">
      {/* Left sidebar */}
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggle={toggleSidebar}
      />

      {/* Centre and right sections */}
      <div
        className={`min-h-screen transition-[padding] duration-300 ${
          sidebarCollapsed ? "lg:pl-20" : "lg:pl-64"
        }`}
      >
        <div className="flex min-h-screen">
          {/* Main content */}
          <div className="min-w-0 flex-1 bg-background">
            <Header />

            <main
              className={`mx-auto w-full px-4 pb-28 pt-7 transition-[max-width] duration-300 sm:px-7 lg:px-9 lg:pb-10 ${
                sidebarCollapsed ? "max-w-6xl" : "max-w-4xl"
              }`}
            >
              {children}
            </main>
          </div>

          {/* Right Explore section */}
          <aside className="hidden w-[400px] shrink-0 border-l border-theme bg-background xl:block">
            <div className="sticky top-0 h-screen overflow-y-auto">
              <ExplorePanel />
            </div>
          </aside>
        </div>
      </div>

      {/* Mobile navigation */}
      <MobileNav />
    </div>
  );
}
