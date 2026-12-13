import type { ReactNode } from "react";
import Image from "next/image";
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
    <section aria-labelledby="profile-name" className="overflow-hidden rounded-3xl border border-theme bg-surface shadow-sm">
      <div
        aria-hidden="true"
        className="relative h-36 overflow-hidden bg-[radial-gradient(ellipse_at_72%_25%,#7b42b0_0%,transparent_54%),linear-gradient(112deg,#241332_4%,#462271_60%,#362157)] sm:h-48"
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle,#ede0ff40_1px,transparent_1.5px)] bg-size-[22px_22px] [mask-image:linear-gradient(110deg,transparent_35%,black)]" />
        <div className="absolute -right-14 -top-36 h-[27rem] w-[23rem] rotate-[32deg] rounded-[45%] border border-white/20" />
        <div className="absolute -right-24 -top-32 h-[27rem] w-[23rem] rotate-[32deg] rounded-[45%] border border-white/15" />
        <div className="absolute -right-34 -top-28 h-[27rem] w-[23rem] rotate-[32deg] rounded-[45%] border border-white/10" />
      </div>

      <div className="relative grid px-4 pb-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-x-4 sm:px-7 sm:pb-6">
        <div className="-mt-11 grid size-24 place-items-center overflow-hidden rounded-full border-[5px] border-[var(--surface)] bg-gradient-to-br from-violet-500 to-purple-800 text-2xl font-semibold text-white shadow-md sm:-mt-14 sm:size-28 sm:text-3xl">
          {avatarUrl ? <Image src={avatarUrl} alt="" width={112} height={112} unoptimized className="size-full object-cover" /> : <span aria-hidden="true">{initials}</span>}
        </div>

        <div className="mt-3 min-w-0 sm:col-span-2">
          <div className="flex items-start gap-2">
            <h1 id="profile-name" className="min-w-0 break-words text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{name}</h1>
            {verified && <span className="mt-1.5 inline-flex shrink-0"><VerifiedAdminBadge size={19} /></span>}
          </div>
          {username && <p className="mt-0.5 break-all text-sm text-muted">@{username}</p>}
          {bio && <p className="mt-3 max-w-xl whitespace-pre-wrap break-words text-sm leading-6 text-foreground">{bio}</p>}
          {details && <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">{details}</div>}
        </div>

        {actions && <div className="mt-4 min-w-0 sm:col-start-2 sm:row-start-1 sm:mt-0 sm:pt-3">{actions}</div>}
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
    <nav aria-label="Profile sections" className="flex overflow-x-auto border-t border-theme px-2 sm:px-4">
      {items.map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => onChange(item)}
          aria-pressed={item === active}
          className={`relative min-h-12 shrink-0 px-3 text-sm font-semibold transition hover:bg-purple-500/5 hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-purple-500 sm:px-5 ${
            item === active ? "text-foreground" : "text-muted"
          }`}
        >
          {item}
          {item === active && <span aria-hidden="true" className="absolute inset-x-3 bottom-0 h-0.5 rounded-t bg-violet-500 sm:inset-x-5" />}
        </button>
      ))}
    </nav>
  );
}
