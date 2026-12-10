"use client";

import { useEffect, useState } from "react";
import { Clock3 } from "lucide-react";

function formatCountdown(seconds: number) {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  const remainingSeconds = seconds % 60;

  if (days) return `${days}d ${hours}h remaining`;
  if (hours) return `${hours}h ${minutes}m remaining`;
  if (minutes) return `${minutes}m ${remainingSeconds}s remaining`;
  return `${remainingSeconds}s remaining`;
}

export default function DiscussionCountdown({
  seconds,
  active = true,
  className = "",
}: {
  seconds: number;
  active?: boolean;
  className?: string;
}) {
  const [remaining, setRemaining] = useState(Math.max(0, seconds));

  useEffect(() => {
    if (!active || remaining <= 0) return;

    const timer = window.setInterval(() => {
      setRemaining((current) => Math.max(0, current - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [active, remaining]);

  return (
    <span
      className={`inline-flex items-center gap-1.5 ${className}`}
      aria-live="polite"
    >
      <Clock3 size={14} />
      {remaining > 0 ? formatCountdown(remaining) : "Ended"}
    </span>
  );
}
