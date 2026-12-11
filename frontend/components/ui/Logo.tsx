
import Image from "next/image";
import Link from "next/link";

type LogoProps = {
  size?: "compact" | "small" | "medium" | "large";
  href?: string;
  showName?: boolean;
};

export default function Logo({
  size = "medium",
  href = "/home",
  showName = true,
}: LogoProps) {
  const sizes = {
    compact: {
      icon: "h-5 w-5",
      text: "text-base",
    },
    small: {
      icon: "h-8 w-8",
      text: "text-lg",
    },
    medium: {
      icon: "h-10 w-10",
      text: "text-xl",
    },
    large: {
      icon: "h-12 w-12",
      text: "text-2xl",
    },
  };

  return (
    <Link
      href={href}
      aria-label="Ornder home"
      className="inline-flex items-center gap-2.5"
    >
      <Image
        src="/OrnderLogo.png"
        alt="Ornder logo"
        width={48}
        height={48}
        priority
        className={`${sizes[size].icon} shrink-0 object-contain`}
      />

      {showName && (
        <span
          className={`font-bold tracking-tight text-foreground transition-colors duration-200 ${sizes[size].text}`}
        >
          Ornder
        </span>
      )}
    </Link>
  );
}
