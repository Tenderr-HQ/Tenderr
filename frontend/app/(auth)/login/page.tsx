"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";
import { GoogleLogin, useGoogleOneTapLogin } from "@react-oauth/google";

import AuthModeToggle from "@/components/auth/AuthModeToggle";
import GoogleAuthStatusModal from "@/components/auth/GoogleAuthStatusModal";
import LoadingSpinner from "@/components/ui/LoadingSpinner";
import {
  login,
  loginWithOAuth,
} from "@/lib/api/auth";
import { toApiError } from "@/lib/api/errors";

// Shared styles (same look on every field)
const labelClass =
  "block text-[11px] font-medium text-gray-600 dark:text-gray-300";

const iconClass =
  "pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 transition-colors group-focus-within:text-purple-600 dark:group-focus-within:text-purple-400";

const inputClass =
  "h-10 w-full rounded-lg border border-gray-200 bg-gray-50/60 pl-9 pr-3 text-[13px] text-gray-900 outline-none transition-all placeholder:text-gray-400 hover:border-gray-300 focus:border-purple-500 focus:bg-white focus:ring-[3px] focus:ring-purple-500/15 dark:border-white/10 dark:bg-white/[0.04] dark:text-white dark:hover:border-white/20 dark:focus:border-purple-400 dark:focus:bg-white/[0.06]";

const eyeButtonClass =
  "absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-gray-400 transition hover:text-purple-600 dark:hover:text-purple-400";


type GoogleOneTapProps = {
  onSuccess: (credential?: string) => void | Promise<void>;
  disabled: boolean;
};

// Keep the One Tap hook inside a component that is only mounted
// when GoogleOAuthProvider is available.
function GoogleOneTap({ onSuccess, disabled }: GoogleOneTapProps) {
  useGoogleOneTapLogin({
    onSuccess: (response) => {
      void onSuccess(response.credential);
    },
    onError: () => {
      // One Tap may be unavailable or dismissed; the regular button remains usable.
    },
    disabled,
    cancel_on_tap_outside: true,
  });

  return null;
}

export default function LoginPage() {
  const router = useRouter();
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [googleAuthStage, setGoogleAuthStage] = useState<"idle" | "loading" | "success">("idle");
  const googleLoading = googleAuthStage !== "idle";
  const googleRedirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [error, setError] = useState("");

  const googleButtonContainerRef = useRef<HTMLDivElement>(null);
  const [googleButtonWidth, setGoogleButtonWidth] = useState(0);

  useEffect(() => {
    const element = googleButtonContainerRef.current;

    if (!element) return;

    const observer = new ResizeObserver(([entry]) => {
      setGoogleButtonWidth(
        Math.min(400, Math.max(200, Math.floor(entry.contentRect.width)))
      );
    });

    observer.observe(element);

    return () => {
      observer.disconnect();
      if (googleRedirectTimerRef.current) {
        clearTimeout(googleRedirectTimerRef.current);
      }
    };
  }, []);

  // EMAIL LOGIN
  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setLoading(true);

    try {
      const { user } = await login({
        email: email.trim(),
        password,
      });

      router.replace(user.is_email_verified === false ? "/verify-email" : "/home");
      router.refresh();
    } catch (err: unknown) {
      const apiError = toApiError(err);
      setError(apiError.message);
    } finally {
      setLoading(false);
    }
  }

  // GOOGLE LOGIN
  async function handleGoogleSuccess(credential?: string) {
    if (googleLoading) return;

    if (!credential) {
      setError(
        "Google authentication did not return a valid credential."
      );
      return;
    }

    setError("");
    setGoogleAuthStage("loading");

    try {
      await loginWithOAuth({
        provider: "google",
        id_token: credential,
      });

      setGoogleAuthStage("success");
      googleRedirectTimerRef.current = setTimeout(() => {
        router.replace("/home");
        router.refresh();
      }, 1100);
    } catch (err: unknown) {
      const apiError = toApiError(err);
      setGoogleAuthStage("idle");
      setError(apiError.message);
    }
  }

  return (
    <main className="min-h-screen bg-[#f6f5fb] dark:bg-[#0b0910]">
      {googleClientId && (
        <GoogleOneTap
          onSuccess={handleGoogleSuccess}
          disabled={googleLoading}
        />
      )}
      <div className="grid min-h-screen lg:grid-cols-[1fr_1fr]">

        {/* LEFT BRANDING PANEL */}
        <section className="relative hidden min-h-screen overflow-hidden bg-gradient-to-br from-[#1d1038] via-[#150b2b] to-[#0d0719] lg:flex lg:flex-col lg:justify-between">

          {/* BACKGROUND DECORATION */}
          <div className="absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full bg-purple-600/30 blur-[110px]" />
          <div className="absolute -bottom-32 -right-24 h-[420px] w-[420px] rounded-full bg-fuchsia-500/20 blur-[110px]" />

          {/* SUBTLE GRID */}
          <div
            className="absolute inset-0 opacity-[0.07]"
            style={{
              backgroundImage:
                "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)",
              backgroundSize: "44px 44px",
              maskImage:
                "radial-gradient(ellipse at center, black 30%, transparent 75%)",
              WebkitMaskImage:
                "radial-gradient(ellipse at center, black 30%, transparent 75%)",
            }}
          />

          {/* LARGE LOGO WATERMARK */}
          <div className="absolute inset-0 flex items-center justify-center">
            <Image
              src="/OrnderLogo.png"
              alt=""
              width={650}
              height={650}
              priority
              className="h-[55%] w-[55%] object-contain opacity-[0.09]"
            />
          </div>

          {/* TOP BRAND */}
          <div className="relative z-10 flex items-center gap-2.5 px-10 pt-8 xl:px-14">
            <Image
              src="/OrnderLogo.png"
              alt="Ornder logo"
              width={36}
              height={36}
              priority
              className="h-8 w-8 object-contain"
            />

            <span className="text-lg font-semibold tracking-tight text-white">
              Ornder
            </span>
          </div>

          {/* BRAND MESSAGE */}
          <div className="relative z-10 max-w-xl px-10 pb-14 xl:px-14 xl:pb-16">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-[11px] font-medium text-purple-200 backdrop-blur-md">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-purple-400 opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-purple-400" />
              </span>
              Your voice matters
            </div>

            <h1 className="text-3xl font-semibold leading-[1.15] tracking-tight text-white xl:text-4xl">
              A place where
              <span className="block bg-gradient-to-r from-purple-300 via-fuchsia-300 to-violet-300 bg-clip-text text-transparent">
                your voice
              </span>
              finds its people.
            </h1>

            <p className="mt-4 max-w-sm text-[13px] leading-6 text-white/55">
              Express yourself freely, share your thoughts, and
              connect with people who understand your story.
            </p>

            <div className="mt-8 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-white/60">
              <ShieldCheck size={14} className="text-purple-300" />
              <span>Your space. Your voice. Your story.</span>
            </div>
          </div>

          {/* BOTTOM FOOTER */}
          <div className="relative z-10 px-10 pb-6 text-[11px] text-white/30 xl:px-14">
            © {new Date().getFullYear()} Ornder. All rights reserved.
          </div>
        </section>

        {/* RIGHT LOGIN PANEL */}
        <section className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-8 sm:px-8 lg:px-10">

          {/* SOFT GLOW BEHIND CARD */}
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-[360px] w-[360px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-purple-500/10 blur-[100px] dark:bg-purple-600/10" />

          <div className="relative w-full max-w-[400px]">

            {/* MOBILE BRAND */}
            <div className="mb-6 flex items-center justify-center gap-2.5 lg:hidden">
              <Image
                src="/OrnderLogo.png"
                alt="Ornder logo"
                width={36}
                height={36}
                priority
                className="h-8 w-8 object-contain"
              />

              <span className="text-lg font-semibold tracking-tight text-foreground">
                Ornder
              </span>
            </div>

            {/* AUTH CARD */}
            <div className="rounded-2xl border border-black/[0.05] bg-white/90 p-5 shadow-[0_24px_70px_-20px_rgba(60,30,120,0.18)] backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#14101d]/90 sm:p-6">

              {/* AUTH TOGGLE */}
              <AuthModeToggle active="login" />

              <div className="auth-fade-in">

                {/* HEADING */}
                <div className="mb-5 mt-5">
                  <p className="mb-1 text-xs font-medium text-purple-600 dark:text-purple-400">
                    Welcome back
                  </p>

                  <h2 className="text-xl font-semibold tracking-tight text-gray-950 dark:text-white">
                    Sign in to Ornder
                  </h2>

                  <p className="mt-1 text-[13px] leading-5 text-gray-500 dark:text-gray-400">
                    Pick up where you left off. Your community is waiting.
                  </p>
                </div>

                {/* ERROR */}
                {error && (
                  <div
                    role="alert"
                    className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-400"
                  >
                    {error}
                  </div>
                )}

                {/* GOOGLE SIGN IN */}
                <div className="mb-4">
                  <div
                    ref={googleButtonContainerRef}
                    className="relative flex w-full justify-center overflow-hidden rounded-lg"
                    aria-busy={googleLoading}
                  >
                    {googleClientId ? googleButtonWidth > 0 && (
                      <div
                        className={`w-full max-w-[400px] overflow-hidden transition-opacity ${
                          googleLoading
                            ? "pointer-events-none opacity-30"
                            : "opacity-100"
                        }`}
                      >
                        <GoogleLogin
                          onSuccess={(response) =>
                            handleGoogleSuccess(response.credential)
                          }
                          onError={() => {
                            setGoogleAuthStage("idle");
                            setError(
                              "Google sign-in failed. Please try again."
                            );
                          }}
                          theme="outline"
                          size="large"
                          shape="rectangular"
                          text="signin_with"
                          width={String(googleButtonWidth)}
                          logo_alignment="left"
                          useOneTap={false}
                        />
                      </div>
                    ) : (
                      <p className="py-2 text-center text-xs text-gray-400">
                        Google sign-in is temporarily unavailable.
                      </p>
                    )}

                    {googleLoading && (
                      <div
                        className="absolute inset-0 z-10 flex items-center justify-center gap-2.5 rounded-lg bg-white/90 backdrop-blur-sm dark:bg-[#14101d]/90"
                        role="status"
                        aria-live="polite"
                      >
                        <LoadingSpinner size="sm" />
                        <span className="text-[13px] font-medium text-foreground">
                          Signing in with Google...
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* DIVIDER */}
                <div className="mb-4 flex items-center gap-3">
                  <div className="h-px flex-1 bg-gradient-to-r from-transparent to-gray-200 dark:to-white/10" />

                  <span className="text-[11px] text-gray-400">
                    or continue with email
                  </span>

                  <div className="h-px flex-1 bg-gradient-to-l from-transparent to-gray-200 dark:to-white/10" />
                </div>

                {/* LOGIN FORM */}
                <form
                  onSubmit={handleSubmit}
                  className="space-y-3"
                >

                  {/* EMAIL */}
                  <div>
                    <label htmlFor="email" className={`${labelClass} mb-1`}>
                      Email address
                    </label>

                    <div className="group relative">
                      <Mail size={15} className={iconClass} />

                      <input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        autoComplete="email"
                        required
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {/* PASSWORD */}
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label htmlFor="password" className={labelClass}>
                        Password
                      </label>

                      <Link
                        href="/forgot-password"
                        className="text-[11px] font-medium text-purple-600 transition hover:text-purple-700 hover:underline dark:text-purple-400"
                      >
                        Forgot password?
                      </Link>
                    </div>

                    <div className="group relative">
                      <LockKeyhole size={15} className={iconClass} />

                      <input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        required
                        className={`${inputClass} pr-9`}
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setShowPassword(!showPassword)
                        }
                        aria-label={
                          showPassword
                            ? "Hide password"
                            : "Show password"
                        }
                        className={eyeButtonClass}
                      >
                        {showPassword ? (
                          <EyeOff size={15} />
                        ) : (
                          <Eye size={15} />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* SUBMIT */}
                  <button
                    type="submit"
                    disabled={loading || googleLoading}
                    className="group mt-1 flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-purple-600 to-violet-600 px-4 text-[13px] font-semibold text-white shadow-md shadow-purple-600/25 transition-all duration-200 hover:from-purple-500 hover:to-violet-500 hover:shadow-lg hover:shadow-purple-600/30 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loading ? (
                      <LoadingSpinner size="sm" />
                    ) : (
                      <>
                        Sign in
                        <ArrowRight
                          size={15}
                          className="transition-transform group-hover:translate-x-0.5"
                        />
                      </>
                    )}
                  </button>
                </form>

                {/* SECURITY */}
                <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-gray-400">
                  <ShieldCheck size={13} className="text-purple-500" />
                  <span>Your account and information are protected.</span>
                </div>

                {/* FOOTER */}
                <p className="mt-2.5 text-center text-[11px] leading-5 text-gray-400">
                  By continuing, you agree to our{" "}
                  <Link
                    href="/help/terms"
                    className="font-medium text-purple-600 hover:underline dark:text-purple-400"
                  >
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/help/privacy-policy"
                    className="font-medium text-purple-600 hover:underline dark:text-purple-400"
                  >
                    Privacy Policy
                  </Link>.
                </p>

              </div>
            </div>

            {/* BOTTOM NOTE */}
            <p className="mt-4 text-center text-[11px] text-gray-400">
              Your space. Your voice. Your story.
            </p>

          </div>
        </section>
      </div>
      <GoogleAuthStatusModal stage={googleAuthStage} />
    </main>
  );
}
