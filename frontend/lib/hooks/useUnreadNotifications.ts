
"use client";

import { useCallback, useEffect, useState } from "react";
import { getUnreadCount } from "@/lib/api/notifications";

export function useUnreadNotifications() {
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const response = await getUnreadCount();
      setUnreadCount(response.count);
    } catch (error) {
      console.error("Unable to load unread notification count:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUnreadCount();

    const interval = window.setInterval(() => {
      void refreshUnreadCount();
    }, 60_000);

    return () => window.clearInterval(interval);
  }, [refreshUnreadCount]);

  return {
    unreadCount,
    setUnreadCount,
    refreshUnreadCount,
    loading,
  };
}
