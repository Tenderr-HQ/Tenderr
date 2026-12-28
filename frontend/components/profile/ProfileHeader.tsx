import type { ReactNode } from "react";
import { Feather, Users, UserRound } from "lucide-react";
import ProfilePortrait from "./ProfilePortrait";
import "./profile.css";
import VerifiedAdminBadge from "@/components/identity/VerifiedAdminBadge";

export default function ProfileHeader({
  name,
  username,
  avatarUrl,
  bio,
  verified,
  actions,
  details,
  navigation,
}: {
  name: string;
  username: string;
  avatarUrl: string | null;
  bio: string;
  verified: boolean;
  actions?: ReactNode;
  details?: ReactNode;
  navigation: ReactNode;
}) {
  const initials = name.trim().split(/\s+/).slice(0, 2)
    .map((word) => Array.from(word)[0]).join("").toUpperCase();

  return (
    <section aria-labelledby="profile-name" className="ornder-profile">
      <div className="ornder-profile-identity">
        <ProfilePortrait username={username} initials={initials} avatarUrl={avatarUrl} />
        <div className="min-w-0">
          <div className="ornder-profile-heading flex items-center gap-2">
            <h1 id="profile-name" className="ornder-profile-name">{name}</h1>
            {verified && <span className="inline-flex shrink-0"><VerifiedAdminBadge size={20} /></span>}
          </div>
          {username && <p className="mt-1.5 break-all text-sm font-medium text-muted">@{username}</p>}
          {bio && <p className="mt-4 whitespace-pre-wrap break-words text-[1rem] leading-relaxed">{bio}</p>}
          {details && <div className="ornder-profile-details mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">{details}</div>}
          {actions && <div className="ornder-profile-actions mt-5">{actions}</div>}
        </div>
      </div>
      {navigation}
    </section>
  );
}

export function ProfileNavigation<T extends string>({
  items,
  active,
  onChange,
}: {
  items: readonly T[];
  active: T;
  onChange: (item: T) => void;
}) {
  return (
    <nav aria-label="Profile sections" className="ornder-profile-tabs">
      {items.map(item => {
        const Icon = item === "Posts" ? Feather : item === "Communities" ? Users : UserRound;
        return (
          <button key={item} type="button" onClick={() => onChange(item)}
            aria-pressed={item === active}
            className="focus-visible:outline-2 focus-visible:outline-purple-500">
            <Icon size={16} aria-hidden="true" />
            {item}
          </button>
        );
      })}
    </nav>
  );
}
