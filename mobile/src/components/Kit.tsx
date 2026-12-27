import { useRef, useState, type PropsWithChildren } from "react";
import {
  View,
  ScrollView,
  Text,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import { font, useTheme } from "@/theme";
import { useToast, errorText } from "@/providers/Feedback";

export function Brand() {
  const c = useTheme();
  return (
    <View className="flex-row items-center justify-center gap-2">
      <Image
        source={require("../../assets/OrnderLogo.png")}
        style={{ width: 42, height: 42 }}
        contentFit="contain"
      />
      <Text
        style={{
          fontFamily: font.bold,
          color: c.text,
          fontSize: 27,
          letterSpacing: -1,
        }}
      >
        Ornder
      </Text>
    </View>
  );
}

export function Page({ children }: PropsWithChildren) {
  const c = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            padding: 20,
            paddingBottom: 48,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View
            style={{
              width: "100%",
              maxWidth: 456,
              alignSelf: "center",
              gap: 24,
            }}
          >
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Panel({ children }: PropsWithChildren) {
  const c = useTheme();
  return (
    <View
      style={{
        backgroundColor: c.surface,
        borderColor: c.border,
        borderWidth: 1,
        borderRadius: 22,
        padding: 22,
        gap: 17,
      }}
    >
      {children}
    </View>
  );
}

export function Action({
  label,
  onPress,
  disabled = false,
  secondary = false,
}: {
  label: string;
  onPress: () => Promise<unknown> | void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const c = useTheme();
  async function run() {
    if (lock.current || disabled) return;
    lock.current = true;
    setBusy(true);
    try {
      await onPress();
    } catch (error) {
      toast(errorText(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={busy || disabled}
      accessibilityState={{ busy, disabled: busy || disabled }}
      onPress={run}
      style={({ pressed }) => ({
        opacity: disabled ? 0.5 : pressed ? 0.75 : 1,
      })}
    >
      <LinearGradient
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        colors={secondary ? [c.elevated, c.elevated] : ["#9333ea", "#7e22ce"]}
        style={{
          borderRadius: 14,
          minHeight: 50,
          flexDirection: "row",
          justifyContent: "center",
          alignItems: "center",
          gap: 8,
          padding: 10,
        }}
      >
        {busy ? (
          <ActivityIndicator color={secondary ? c.text : "white"} />
        ) : (
          <>
            <Text
              style={{
                color: secondary ? c.text : "white",
                fontFamily: font.bold,
                fontSize: 15,
              }}
            >
              {label}
            </Text>
            {!secondary && <ArrowRight size={18} color="white" />}
          </>
        )}
      </LinearGradient>
    </Pressable>
  );
}
