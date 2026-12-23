
"use client";

import { NotificationProvider } from "@/lib/hooks/useUnreadNotifications";
import { toast } from "@/lib/toast";

import { useCallback, useState } from "react";
import type { ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

import Sidebar from "./Sidebar";
import Header from "./Header";
import MobileNav from "./MobileNav";
import ExplorePanel from "./ExplorePanel";
import CreatePostModal from "../posts/CreatePostModal";
import FloatingLetter from "@/components/letters/FloatingLetter";

export default function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isCreatePostOpen, setIsCreatePostOpen] = useState(false);

  const toggleSidebar = () => {
    setSidebarCollapsed((previous) => !previous);
  };

  const openCreatePost = useCallback(() => {
    setIsCreatePostOpen(true);
  }, []);

  const closeCreatePost = useCallback(() => {
    setIsCreatePostOpen(false);
  }, []);

  const handlePostPublished = useCallback(() => {
    setIsCreatePostOpen(false);

    toast.success(
      "Your post was submitted successfully and is awaiting moderation."
    );

    router.push("/home");
    router.refresh();
  }, [router]);

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors duration-200">
      <NotificationProvider>
      {/* Desktop Sidebar */}
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggle={toggleSidebar}
        onCreatePost={openCreatePost}
      />

      {/* Main Dashboard Content */}
      <div
        className={`min-h-screen lg:transition-[padding] lg:duration-300 ${
          sidebarCollapsed ? "lg:pl-20" : "lg:pl-64"
        }`}
      >
        <div className="flex min-h-screen">
          {/* Main Content */}
          <div className="min-w-0 flex-1 bg-background">
            <Header />

            <main
              className={`mx-auto w-full px-4 pb-28 pt-7 transition-[max-width] duration-300 sm:px-7 lg:px-9 lg:pb-10 ${
                sidebarCollapsed ? "max-w-6xl" : "max-w-4xl"
              }`}
            >
              <div key={pathname} className="route-enter">
                {children}
              </div>
            </main>
          </div>

          {/* Right Explore Panel */}
          <aside className="hidden w-[400px] shrink-0 border-l border-theme bg-background xl:block">
            <div className="sticky top-0 h-screen overflow-y-auto">
              <ExplorePanel />
            </div>
          </aside>
        </div>
      </div>

      {/* Mobile Navigation */}
      <MobileNav onCreatePost={openCreatePost} />

      {/* Unread anonymous letters */}
      <FloatingLetter />

      {/* Create Post Modal */}
      {isCreatePostOpen && (
        <CreatePostModal
          onClose={closeCreatePost}
          onPublished={handlePostPublished}
        />
      )}
      </NotificationProvider>
    </div>
  );
}
