"use client";

import { Check } from "lucide-react";

type GoogleAuthStatusModalProps = {
  stage: "idle" | "loading" | "success";
};

export default function GoogleAuthStatusModal({
  stage,
}: GoogleAuthStatusModalProps) {
  if (stage === "idle") return null;

  const isSuccess = stage === "success";

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#090611]/75 px-5 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-live="polite"
      aria-label={isSuccess ? "Welcome in" : "Signing you in"}
    >
      <div className="flex w-full max-w-[320px] flex-col items-center rounded-3xl border border-white/10 bg-[#171121]/95 px-8 py-10 text-center shadow-[0_25px_100px_rgba(0,0,0,0.5)] animate-[authModalIn_300ms_ease-out]">
        <div
          className={`flex h-[68px] w-[68px] items-center justify-center rounded-full transition-all duration-500 ease-out ${
            isSuccess
              ? "scale-100 border border-black bg-black shadow-[0_0_35px_rgba(0,0,0,0.35)]"
              : "scale-100 border-[4px] border-purple-400/20 border-t-purple-400 border-r-fuchsia-400 bg-purple-500/10 shadow-[0_0_35px_rgba(147,51,234,0.2)] animate-spin"
          }`}
        >
          {isSuccess && (
            <Check
              size={32}
              strokeWidth={3}
              className="animate-[authCheckIn_350ms_ease-out] text-white"
            />
          )}
        </div>

        <h2 className="mt-6 text-lg font-semibold tracking-tight text-white">
          {isSuccess ? "Welcome in!" : "Signing you in..."}
        </h2>

        <p className="mt-2 text-[13px] leading-5 text-white/50">
          {isSuccess
            ? "Taking you to your Ornder space."
            : "Just a moment while we get things ready."}
        </p>
      </div>

      <style jsx>{`
        @keyframes authModalIn {
          from {
            opacity: 0;
            transform: translateY(10px) scale(0.97);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @keyframes authCheckIn {
          from {
            opacity: 0;
            transform: scale(0.5);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }
      `}</style>
    </div>
  );
}
