import { useEffect, useState } from "react";
import {
  AppState,
  Platform,
  View,
  Text,
  TextInput,
  Pressable,
} from "react-native";
import { Link, router, useLocalSearchParams } from "expo-router";
import Eye from "lucide-react-native/icons/eye";
import EyeOff from "lucide-react-native/icons/eye-off";
import Mail from "lucide-react-native/icons/mail";
import LockKeyhole from "lucide-react-native/icons/lock-keyhole";
import UserRound from "lucide-react-native/icons/user-round";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import { session } from "@/auth/native";
import { useSession } from "@/hooks/useSession";
import { ThemeChoice } from "@/components/ThemeChoice";
import Providers from "@/components/Providers";
import { validate } from "@/auth/validation";
import { errorText, useToast } from "@/providers/Feedback";
import { baseURL } from "@/config";
import { font, useTheme } from "@/theme";
import { Page, Panel, Brand, Action } from "@/components/Kit";

const modes = {
  login: ["Welcome back", "Sign in to Ornder", "Sign in"],
  signup: [
    "Create your account",
    "Join Ornder and give your thoughts a place to belong.",
    "Sign up",
  ],
  forgot: [
    "Forgot password?",
    "Enter your account email to request a reset link.",
    "Send reset link",
  ],
  reset: [
    "Reset password",
    "Use the token from your password reset link.",
    "Reset password",
  ],
  verify: [
    "Verify your email",
    "Open the link in your inbox, then check your verification status.",
    "Check verification",
  ],
} as const;

function Field({
  label,
  value,
  change,
  password = false,
  email = false,
}: {
  label: string;
  value: string;
  change: (text: string) => void;
  password?: boolean;
  email?: boolean;
}) {
  const [shown, toggle] = useState(false);
  const [focus, setFocus] = useState(false);
  const c = useTheme();
  const Icon = password ? LockKeyhole : email ? Mail : UserRound;
  const Toggle = shown ? EyeOff : Eye;
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontFamily: font.medium, fontSize: 13, color: c.text }}>
        {label}
      </Text>
      <View
        className="flex-row items-center gap-2"
        style={{
          backgroundColor: c.background,
          borderColor: focus ? c.primary : c.border,
          borderWidth: 1,
          borderRadius: 13,
          paddingLeft: 12,
        }}
      >
        <Icon size={18} color={c.muted} />
        <TextInput
          accessibilityLabel={label}
          maxLength={
            email
              ? 254
              : label === "Username"
                ? 30
                : label === "Full name"
                  ? 120
                  : undefined
          }
          value={value}
          onChangeText={change}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          style={{
            minWidth: 0,
            flex: 1,
            minHeight: 50,
            color: c.text,
            fontFamily: font.regular,
            fontSize: 15,
            paddingRight: 8,
          }}
          placeholder={email ? "you@example.com" : label}
          placeholderTextColor={c.muted}
          secureTextEntry={password && !shown}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType={email ? "email-address" : "default"}
          autoComplete={email ? "email" : password ? "password" : "off"}
        />
        {password && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shown ? "Hide password" : "Show password"}
            onPress={() => toggle(!shown)}
            className="h-12 w-12 items-center justify-center"
          >
            <Toggle color={c.muted} size={18} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

export default function Auth({ mode }: { mode: keyof typeof modes }) {
  const c = useTheme();
  const toast = useToast();
  const status = useSession().status;
  const params = useLocalSearchParams<{ token?: string }>();
  const [token, setToken] = useState(
    typeof params.token === "string" ? params.token : "",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [username, setUsername] = useState("");
  const [fullName, setName] = useState("");
  const [problem, setProblem] = useState("");
  const [remaining, setRemaining] = useState(session.resendRemaining);
  const available = !!baseURL && (Platform.OS !== "web" || __DEV__);
  useEffect(() => {
    if (mode !== "verify" || status !== "verify") return;
    const tick = () => {
      if (AppState.currentState === "active") void session.check();
    };
    const interval = setInterval(tick, 30000);
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") tick();
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [mode, status]);
  useEffect(() => {
    if (mode === "verify" && status === "ready" && !token) {
      toast("Your email is verified.");
      router.replace("/home");
    }
  }, [mode, status, toast, token]);
  useEffect(() => {
    if (!remaining) return;
    const timeout = setTimeout(
      () => setRemaining(session.resendRemaining()),
      1000,
    );
    return () => clearTimeout(timeout);
  }, [remaining]);
  const [title, description, label] = modes[mode];
  const link = {
    fontFamily: font.medium,
    fontSize: 14,
    color: c.accent,
    paddingVertical: 8,
  };
  async function submit() {
    const issue = validate(mode, {
      email,
      password,
      confirm,
      fullName,
      username,
      token,
    });
    setProblem(issue);
    if (issue) return toast(issue);
    try {
      await send();
    } catch (error) {
      setProblem(errorText(error));
      throw error;
    }
  }
  async function send() {
    const address = email.trim();
    if ((mode === "reset" || mode === "signup") && password !== confirm)
      return toast("Passwords must match.");
    switch (mode) {
      case "login":
        await session.signIn("login", { email: address, password });
        if (session.snapshot().status === "ready") toast("Welcome back.");
        break;
      case "signup":
        await session.signIn("register", {
          email: address,
          password,
          password_confirm: confirm,
          full_name: fullName.trim(),
          username: username.trim(),
        });
        toast("Account created. Check your inbox.");
        break;
      case "forgot":
        await session.recover(address);
        toast("If that email exists, a reset link has been sent.");
        break;
      case "reset":
        await session.resetPassword(token.trim(), password, confirm);
        toast("Password reset. Sign in again.");
        router.replace("/login");
        break;
      case "verify":
        if (token) {
          await session.verify(token);
          setToken("");
          toast("Email verified.");
        } else {
          await session.check();
          if (session.snapshot().status === "verify")
            return toast(
              "Please open the verification link in your inbox first.",
            );
        }
        router.replace("/");
    }
  }
  return (
    <Page>
      <Brand />
      <Panel>
        <View style={{ gap: 6 }}>
          <Text
            accessibilityRole="header"
            style={{
              fontFamily: font.bold,
              fontSize: 26,
              letterSpacing: -0.8,
              color: c.text,
            }}
          >
            {title}
          </Text>
          <Text
            style={{
              fontFamily: font.regular,
              fontSize: 14,
              lineHeight: 21,
              color: c.muted,
            }}
          >
            {mode === "verify" && status === "verify"
              ? "We sent a verification link to " +
                session.emailHint() +
                ". " +
                description
              : description}
          </Text>
        </View>
        {mode === "signup" && (
          <>
            <Field label="Full name" value={fullName} change={setName} />
            <Field label="Username" value={username} change={setUsername} />
          </>
        )}
        {mode === "reset" && !params.token && (
          <Field label="Reset token" value={token} change={setToken} />
        )}
        {["login", "signup", "forgot"].includes(mode) && (
          <Field email label="Email address" value={email} change={setEmail} />
        )}
        {["login", "signup", "reset"].includes(mode) && (
          <Field
            password
            label="Password"
            value={password}
            change={setPassword}
          />
        )}
        {(mode === "signup" || mode === "reset") && (
          <Field
            password
            label="Confirm password"
            value={confirm}
            change={setConfirm}
          />
        )}
        {mode === "login" && (
          <Link
            href="/forgot-password"
            style={{ ...link, alignSelf: "flex-end" }}
          >
            Forgot password?
          </Link>
        )}
        {!!problem && (
          <Text accessibilityRole="alert" style={{ color: c.text }}>
            {problem}
          </Text>
        )}
        {!available && (
          <Text accessibilityRole="alert" style={{ color: c.muted }}>
            Development setup required. Configure EXPO_PUBLIC_API_URL to connect
            to Django.
          </Text>
        )}
        <Action
          disabled={
            !available ||
            (["login", "forgot", "signup"].includes(mode) && !email.trim()) ||
            (["login", "reset", "signup"].includes(mode) && !password) ||
            ((mode === "reset" || mode === "signup") && !confirm) ||
            (mode === "signup" && (!username.trim() || !fullName.trim()))
          }
          label={mode === "verify" && token ? "Verify email" : label}
          onPress={submit}
        />
        {(mode === "login" || mode === "signup") && <Providers />}
        {mode === "verify" && status === "verify" && (
          <>
            <Action
              secondary
              disabled={remaining > 0}
              label={
                remaining > 0
                  ? "Resend in " + remaining + "s"
                  : "Resend verification email"
              }
              onPress={async () => {
                try {
                  await session.resend();
                } finally {
                  setRemaining(session.resendRemaining());
                }
                toast("Check your inbox.");
              }}
            />
            <Action
              secondary
              label="Sign out and switch account"
              onPress={async () => {
                await session.logout();
                toast("Signed out.");
                router.replace("/");
              }}
            />
          </>
        )}
        {status === "guest" && (
          <Link
            style={{ ...link, textAlign: "center" }}
            href={mode === "login" ? "/signup" : "/login"}
            replace
          >
            {mode === "login" ? "New to Ornder? Sign up" : "Back to sign in"}
          </Link>
        )}
      </Panel>
      <ThemeChoice />
      <View className="flex-row items-center justify-center gap-2">
        <ShieldCheck size={16} color={c.muted} />
        <Text
          style={{
            flexShrink: 1,
            fontFamily: font.regular,
            color: c.muted,
            fontSize: 12,
          }}
        >
          Your account and information are protected.
        </Text>
      </View>
    </Page>
  );
}
