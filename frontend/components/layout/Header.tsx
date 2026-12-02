
"use client";

import Logo from "../ui/Logo";

export default function Header() {
  return (
    <header className="sticky top-0 z-30 flex h-[68px] items-center border-b border-white/[0.07] bg-[#0d0914]/90 px-4 backdrop-blur-xl lg:hidden">
      <Logo size="small" />
    </header>
  );
}