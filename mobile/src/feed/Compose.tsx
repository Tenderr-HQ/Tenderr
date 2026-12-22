import { useState } from "react";
import { Text, TextInput, View, Switch, Pressable } from "react-native";
import { useTheme, font } from "@/theme";

export function Draft({
  text,
  set,
  limit,
  label,
}: {
  text: string;
  set: (value: string) => void;
  limit: number;
  label: string;
}) {
  const c = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <TextInput
        accessibilityLabel={label}
        multiline
        textAlignVertical="top"
        placeholder={label}
        placeholderTextColor={c.muted}
        value={text}
        onChangeText={set}
        maxLength={limit}
        style={{
          padding: 14,
          borderColor: c.border,
          borderWidth: 1,
          borderRadius: 14,
          color: c.text,
          fontFamily: font.regular,
          fontSize: 16,
          lineHeight: 23,
          minHeight: limit === 2000 ? 160 : 94,
          backgroundColor: c.surface,
        }}
      />
      <Text style={{ color: c.muted, textAlign: "right" }}>
        {text.length}/{limit}
      </Text>
    </View>
  );
}
export function Toggle({
  label,
  value,
  set,
}: {
  label: string;
  value: boolean;
  set: (value: boolean) => void;
}) {
  const c = useTheme();
  return (
    <View
      style={{
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
      }}
    >
      <Text style={{ color: c.text, flex: 1 }}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={set}
        trackColor={{ true: c.primary, false: c.border }}
      />
    </View>
  );
}
export function Choice<T extends string>({
  label,
  options,
  value,
  set,
}: {
  label: string;
  options: Record<T, string>;
  value?: T;
  set: (v: T) => void;
}) {
  const c = useTheme(),
    [open, show] = useState(false);
  return (
    <View
      style={{
        borderColor: c.border,
        borderWidth: 1,
        borderRadius: 14,
        overflow: "hidden",
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: open }}
        onPress={() => show(!open)}
        style={{
          padding: 14,
          flexDirection: "row",
          justifyContent: "space-between",
        }}
      >
        <Text style={{ color: value ? c.text : c.muted, flexShrink: 1 }}>
          {value ? options[value] : label}
        </Text>
        <Text style={{ color: c.accent }}>{open ? "−" : "⌄"}</Text>
      </Pressable>
      {open &&
        (Object.keys(options) as T[]).map((k) => (
          <Pressable
            key={k}
            accessibilityRole="radio"
            accessibilityState={{ checked: value === k }}
            style={{
              padding: 14,
              backgroundColor: k === value ? c.elevated : c.surface,
            }}
            onPress={() => {
              set(k);
              show(false);
            }}
          >
            <Text style={{ color: c.text }}>{options[k]}</Text>
          </Pressable>
        ))}
    </View>
  );
}
