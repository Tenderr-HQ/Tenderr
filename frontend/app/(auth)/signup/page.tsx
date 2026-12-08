
"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  User,
  AtSign,
} from "lucide-react";
import { GoogleLogin } from "@react-oauth/google";

import AuthModeToggle from "@/components/auth/AuthModeToggle";
import LoadingSpinner from "@/components/ui/LoadingSpinner";
import {
  register,
  loginWithOAuth,
} from "@/lib/api/auth";
import { toApiError } from "@/lib/api/errors";

export default function SignupPage() {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");

  // Google button responsive width
  const googleButtonContainerRef = useRef<HTMLDivElement>(null);
  const [googleButtonWidth, setGoogleButtonWidth] = useState(0);

  useEffect(() => {
    const element = googleButtonContainerRef.current;

    if (!element) return;

    const observer = new ResizeObserver(([entry]) => {
      setGoogleButtonWidth(
        Math.round(entry.contentRect.width)
      );
    });

    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  // GOOGLE AUTHENTICATION
  async function handleGoogleSuccess(credential?: string) {
    if (googleLoading) return;

    if (!credential) {
      setError(
        "Google authentication did not return a valid credential."
      );
      return;
    }

    setError("");
    setGoogleLoading(true);

    try {
      await loginWithOAuth({
        provider: "google",
        id_token: credential,
      });

      router.replace("/home");
      router.refresh();
    } catch (err: unknown) {
      const apiError = toApiError(err);
      setError(apiError.message);
    } finally {
      setGoogleLoading(false);
    }
  }

  // EMAIL SIGNUP
  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Your passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      await register({
        full_name: fullName.trim(),
        username: username.trim(),
        email: email.trim(),
        password,
        password_confirm: confirmPassword,
      });

      router.replace("/home");
      router.refresh();
    } catch (err: unknown) {
      const apiError = toApiError(err);
      setError(apiError.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-background">
      <div className="grid min-h-screen lg:grid-cols-2">

        {/* LEFT SIDE */}
        <section className="relative hidden overflow-hidden bg-purple-950 lg:flex lg:items-end">
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{
              backgroundImage:
                "url('https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1400&q=85')",
            }}
          />

          <div className="absolute inset-0 bg-gradient-to-br from-purple-950/90 via-purple-900/65 to-black/80" />

          <div className="relative z-10 max-w-xl p-12 xl:p-16">
            <div className="mb-8 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 text-xl font-bold text-white backdrop-blur">
                T
              </div>

              <span className="text-2xl font-bold tracking-tight text-white">
                Tenderr
              </span>
            </div>

            <h1 className="text-4xl font-bold leading-tight text-white xl:text-5xl">
              Your voice deserves to be heard.
            </h1>

            <p className="mt-5 max-w-md text-base leading-7 text-white/75">
              Join a community where you can express yourself,
              share your thoughts, and connect with people who
              understand.
            </p>

            <div className="mt-10 flex items-center gap-3 text-sm text-white/60">
              <ShieldCheck size={18} />
              <span>Your space. Your voice. Your story.</span>
            </div>
          </div>
        </section>

        {/* RIGHT SIDE */}
        <section className="flex min-h-screen items-start justify-center px-5 py-10 sm:px-8">
          <div className="w-full max-w-md pt-4 sm:pt-8">

            {/* MOBILE BRAND */}
            <div className="mb-8 flex items-center justify-center gap-3 lg:hidden">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-600 text-lg font-bold text-white">
                T
              </div>

              <span className="text-2xl font-bold tracking-tight text-foreground">
                Tenderr
              </span>
            </div>

            {/* TOGGLE */}
            <AuthModeToggle active="signup" />

            {/* ANIMATED CONTENT */}
            <div className="auth-fade-in">

              {/* HEADING */}
              <div className="mb-7">
                <h2 className="text-3xl font-bold tracking-tight text-foreground">
                  Create your account
                </h2>

                <p className="mt-2 text-sm leading-6 text-muted">
                  Join Tenderr and give your thoughts a place to belong.
                </p>
              </div>

              {/* ERROR */}
              {error && (
                <div
                  role="alert"
                  className="mb-5 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-500"
                >
                  {error}
                </div>
              )}

              {/* GOOGLE SIGNUP */}
              <div className="mb-6">
                <div
                  ref={googleButtonContainerRef}
                  className="relative flex w-full justify-center"
                  aria-busy={googleLoading}
                >
                  {googleButtonWidth > 0 && (
                    <div
                      className={`w-full transition-opacity ${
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
                          setGoogleLoading(false);
                          setError(
                            "Google sign-up failed. Please try again."
                          );
                        }}
                        theme="outline"
                        size="large"
                        shape="rectangular"
                        text="continue_with"
                        width={String(googleButtonWidth)}
                        logo_alignment="center"
                        useOneTap={false}
                      />
                    </div>
                  )}

                  {/* GOOGLE LOADING OVERLAY */}
                  {googleLoading && (
                    <div
                      className="absolute inset-0 z-10 flex items-center justify-center gap-3 rounded-xl bg-surface/90 backdrop-blur-sm"
                      role="status"
                      aria-live="polite"
                    >
                      <LoadingSpinner size="sm" />

                      <span className="text-sm font-medium text-foreground">
                        Creating your account...
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* DIVIDER */}
              <div className="mb-6 flex items-center gap-4">
                <div className="h-px flex-1 bg-theme" />

                <span className="text-xs font-medium uppercase tracking-wider text-muted">
                  Or sign up with email
                </span>

                <div className="h-px flex-1 bg-theme" />
              </div>

              {/* SIGNUP FORM */}
              <form
                onSubmit={handleSubmit}
                className="space-y-4"
              >

                {/* FULL NAME + USERNAME */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">

                  {/* FULL NAME */}
                  <div>
                    <label
                      htmlFor="fullName"
                      className="mb-2 block text-sm font-medium text-foreground"
                    >
                      Full name
                    </label>

                    <div className="relative">
                      <User
                        size={18}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
                      />

                      <input
                        id="fullName"
                        type="text"
                        value={fullName}
                        onChange={(e) =>
                          setFullName(e.target.value)
                        }
                        placeholder="Your name"
                        autoComplete="name"
                        required
                        className="w-full rounded-xl border border-theme bg-surface py-3.5 pl-11 pr-3 text-base text-foreground outline-none transition placeholder:text-muted/60 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/15"
                      />
                    </div>
                  </div>

                  {/* USERNAME */}
                  <div>
                    <label
                      htmlFor="username"
                      className="mb-2 block text-sm font-medium text-foreground"
                    >
                      Username
                    </label>

                    <div className="relative">
                      <AtSign
                        size={18}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
                      />

                      <input
                        id="username"
                        type="text"
                        value={username}
                        onChange={(e) =>
                          setUsername(e.target.value)
                        }
                        placeholder="username"
                        autoComplete="username"
                        required
                        className="w-full rounded-xl border border-theme bg-surface py-3.5 pl-11 pr-3 text-base text-foreground outline-none transition placeholder:text-muted/60 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/15"
                      />
                    </div>
                  </div>
                </div>

                {/* EMAIL */}
                <div>
                  <label
                    htmlFor="email"
                    className="mb-2 block text-sm font-medium text-foreground"
                  >
                    Email address
                  </label>

                  <div className="relative">
                    <Mail
                      size={18}
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
                    />

                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      required
                      className="w-full rounded-xl border border-theme bg-surface py-3.5 pl-11 pr-4 text-base text-foreground outline-none transition placeholder:text-muted/60 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/15"
                    />
                  </div>
                </div>

                {/* PASSWORD + CONFIRM PASSWORD */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">

                  {/* PASSWORD */}
                  <div>
                    <label
                      htmlFor="password"
                      className="mb-2 block text-sm font-medium text-foreground"
                    >
                      Password
                    </label>

                    <div className="relative">
                      <LockKeyhole
                        size={18}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
                      />

                      <input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) =>
                          setPassword(e.target.value)
                        }
                        placeholder="Minimum 8 characters"
                        autoComplete="new-password"
                        required
                        className="w-full rounded-xl border border-theme bg-surface py-3.5 pl-11 pr-11 text-base text-foreground outline-none transition placeholder:text-muted/60 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/15"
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
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted transition hover:text-foreground"
                      >
                        {showPassword ? (
                          <EyeOff size={18} />
                        ) : (
                          <Eye size={18} />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* CONFIRM PASSWORD */}
                  <div>
                    <label
                      htmlFor="confirmPassword"
                      className="mb-2 block text-sm font-medium text-foreground"
                    >
                      Confirm password
                    </label>

                    <div className="relative">
                      <LockKeyhole
                        size={18}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
                      />

                      <input
                        id="confirmPassword"
                        type={
                          showConfirmPassword ? "text" : "password"
                        }
                        value={confirmPassword}
                        onChange={(e) =>
                          setConfirmPassword(e.target.value)
                        }
                        placeholder="Repeat password"
                        autoComplete="new-password"
                        required
                        className="w-full rounded-xl border border-theme bg-surface py-3.5 pl-11 pr-11 text-base text-foreground outline-none transition placeholder:text-muted/60 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/15"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setShowConfirmPassword(
                            !showConfirmPassword
                          )
                        }
                        aria-label={
                          showConfirmPassword
                            ? "Hide password"
                            : "Show password"
                        }
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted transition hover:text-foreground"
                      >
                        {showConfirmPassword ? (
                          <EyeOff size={18} />
                        ) : (
                          <Eye size={18} />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* SUBMIT */}
                <button
                  type="submit"
                  disabled={loading || googleLoading}
                  aria-label={loading ? "Loading" : undefined}
                  className="mt-2 flex h-12 w-full items-center justify-center rounded-xl bg-purple-600 px-5 text-sm font-semibold text-white shadow-lg shadow-purple-600/20 transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {loading ? (
                    <LoadingSpinner size="sm" />
                  ) : (
                    "Create account"
                  )}
                </button>
              </form>

              {/* SECURITY */}
              <div className="mt-7 flex items-center justify-center gap-2 text-xs text-muted">
                <ShieldCheck size={15} />
                <span>Your information is kept secure.</span>
              </div>

              {/* FOOTER */}
              <p className="mt-6 text-center text-xs leading-6 text-muted">
                By creating an account, you agree to our{" "}
                <Link
                  href="/help/terms"
                  className="font-medium text-purple-500 hover:underline"
                >
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link
                  href="/help/privacy-policy"
                  className="font-medium text-purple-500 hover:underline"
                >
                  Privacy Policy
                </Link>
                .
              </p>

            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
