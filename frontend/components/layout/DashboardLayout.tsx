
"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CheckCircle2, X } from "lucide-react";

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
  const [toast, setToast] = useState("");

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

    setToast(
      "Your post was submitted successfully and is awaiting moderation."
    );

    router.push("/home");
    router.refresh();
  }, [router]);

  // Automatically dismiss toast after 4.5 seconds.
  useEffect(() => {
    if (!toast) return;

    const timeout = window.setTimeout(() => {
      setToast("");
    }, 4500);

    return () => window.clearTimeout(timeout);
  }, [toast]);

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors duration-200">
      {/* Desktop Sidebar */}
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggle={toggleSidebar}
        onCreatePost={openCreatePost}
      />

      {/* Main Dashboard Content */}
      <div
        className={`min-h-screen transition-[padding] duration-300 ${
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

      {/* Success Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="
            fixed top-4 left-1/2 z-[200]
            flex w-[calc(100%-2rem)] max-w-md
            -translate-x-1/2
            items-start gap-3 rounded-2xl
            border border-[#6746A0]/60
            bg-[#21133B] p-4 text-white
            shadow-2xl shadow-[#8B5CF6]/20
            animate-in fade-in slide-in-from-top-3 duration-300

            sm:top-auto sm:bottom-6 sm:left-auto sm:right-6
            sm:translate-x-0
          "
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#8B5CF6]/15">
            <CheckCircle2
              size={20}
              className="text-[#8B5CF6]"
            />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">
              Post submitted!
            </p>

            <p className="mt-1 text-xs leading-5 text-[#C4B5FD]">
              {toast}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setToast("")}
            aria-label="Dismiss notification"
            className="
              flex h-7 w-7 shrink-0 items-center justify-center
              rounded-full text-[#C4B5FD] transition
              hover:bg-[#30204B] hover:text-white
            "
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
