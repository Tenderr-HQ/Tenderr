
"use client";

import Logo from "../ui/Logo";

export default function Header() {
  return (
    <header className="sticky top-0 z-30 flex h-[68px] items-center border-b border-theme bg-background/90 px-4 text-foreground backdrop-blur-xl transition-colors duration-200 lg:hidden">
      <Logo size="small" />
    </header>
  );
}
