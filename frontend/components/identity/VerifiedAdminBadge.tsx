import { BadgeCheck } from "lucide-react";

interface VerifiedAdminBadgeProps {
  size?: number;
  className?: string;
}

/** Shared verified-admin mark used on profiles and post authors. */
export default function VerifiedAdminBadge({
  size = 20,
  className = "",
}: VerifiedAdminBadgeProps) {
  return (
    <BadgeCheck
      size={size}
      className={`shrink-0 text-purple-500 [&>path:last-child]:stroke-white ${className}`}
      fill="currentColor"
      aria-label="Verified account"
    />
  );
}
