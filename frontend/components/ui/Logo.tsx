
import Image from "next/image";
import Link from "next/link";

type LogoProps = {
  size?: "small" | "medium" | "large";
  href?: string;
};

export default function Logo({
  size = "medium",
  href = "/home",
}: LogoProps) {
  const sizes = {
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

      <span
        className={`font-bold tracking-tight text-foreground transition-colors duration-200 ${sizes[size].text}`}
      >
        Ornder
      </span>
    </Link>
  );
}