import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { Text, Pressable, AccessibilityInfo } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { font, useTheme } from "@/theme";
import { ApiError } from "@/api/client";

const Feedback = createContext<(message: string) => void>(() => {});
export const useToast = () => useContext(Feedback);
export function errorText(error: unknown) {
  if (!(error instanceof ApiError))
    return "Unable to complete this action. Please try again.";
  return error.retryAfter
    ? "Try again in " + error.retryAfter + " seconds."
    : error.message;
}
export function FeedbackProvider({ children }: PropsWithChildren) {
  const [message, show] = useState("");
  const { bottom } = useSafeAreaInsets();
  const c = useTheme();
  useEffect(() => {
    if (!message) return;
    AccessibilityInfo.announceForAccessibility?.(message);
    const timeout = setTimeout(() => show(""), 4500);
    return () => clearTimeout(timeout);
  }, [message]);
  return (
    <Feedback.Provider value={show}>
      {children}
      {!!message && (
        <Pressable
          accessibilityRole="alert"
          accessibilityHint="Tap to dismiss"
          onPress={() => show("")}
          style={{
            position: "absolute",
            bottom: bottom + 86,
            zIndex: 1000,
            left: 16,
            right: 16,
            backgroundColor: c.text,
            padding: 16,
            borderRadius: 14,
          }}
        >
          <Text style={{ color: c.surface, fontFamily: font.medium }}>
            {message}
          </Text>
        </Pressable>
      )}
    </Feedback.Provider>
  );
}
